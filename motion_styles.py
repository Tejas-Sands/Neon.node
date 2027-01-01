"""Which motion-graphics style a video renders in. Pure: no network, no
persistence, and nothing imported from main.

The render side (src/remotion/motion/) has twenty-one styles. This module picks one
per video from a seeded stream so a channel's posts rotate through distinct
looks, leaning toward the style that suits the topic and, once there is
enough measured performance, toward the styles that do better.

The guardrails are the same ones every learned choice in this pipeline has
(see the feedback loop in main.py) and must not be weakened here:

  - cold start (stats is None) uses no learned signal at all
  - an epsilon slice of picks stays uniform over the eligible styles
  - a learned multiplier is clamped to [0.5, 2.0]
  - a bucket with fewer than `min_bucket` scored posts counts as 1.0

The render never depends on this module being right: an unknown style id
renders as Instrument.
"""
import re
from typing import Any, Dict, List, Optional, Tuple

# Order is the registry order everywhere (draws iterate it, so it is part of
# the seed contract: append new styles at the end).
STYLES = ("instrument", "blueprint", "paper", "poster", "terminal", "glass",
          "neon", "sketch", "transit", "isometric", "dither",
          "brutal", "comic", "riso", "chrome", "studio",
          "tiles", "liquid", "papercut", "deco", "desktop")

# Packs that may only use some styles. people-types copy is warm and
# personal; a technical HUD, a drafting sheet, a console, a transit map, a
# toy diagram, a dithered print, liquid metal, a 3D studio, a gilded hall or
# an old computer fights it.
PACK_STYLES = {"people-types": ("paper", "poster", "glass", "neon", "sketch",
                                "brutal", "comic", "riso",
                                "tiles", "liquid", "papercut")}

LEDGER_PREFIX = "motion:"

WEIGHT_MIN = 1.0
WEIGHT_MAX = 1.8
LEARNED_MIN = 0.5
LEARNED_MAX = 2.0


def ledger_label(style: str) -> str:
    """The post ledger's `style_pack` value for a motion render."""
    return LEDGER_PREFIX + style


def enabled_styles(env_value: Optional[str]) -> tuple:
    """MOTION_STYLES: a comma list restricting the rotation. Unknown ids are
    dropped; empty or all-invalid means every style (a typo never empties the
    rotation)."""
    wanted = {part.strip().lower() for part in str(env_value or "").split(",")}
    chosen = tuple(s for s in STYLES if s in wanted)
    return chosen or STYLES


# ── Topic affinity ───────────────────────────────────────────────────────────
# A soft lean, never a lock: every weight stays in [1.0, 1.8] and an
# unmatched topic is neutral. Keywords are a transparent proxy matched on
# whole words in the TRUSTED topic title/subject, never on model output.
_AFFINITY = (
    ("security", {"terminal": 1.8, "instrument": 1.4, "dither": 1.5, "desktop": 1.5}, (
        "vulnerability", "vulnerabilities", "cve", "exploit", "exploits",
        "zero-day", "breach", "breached", "data breach", "hack", "hacked",
        "hacker", "hackers", "malware", "ransomware", "spyware", "phishing",
        "scam", "scams", "scammers", "password", "passwords", "passkey",
        "passkeys", "encryption", "backdoor", "botnet", "security",
        "cyberattack", "attackers", "privacy",
    )),
    ("science", {"blueprint": 1.8, "instrument": 1.4, "isometric": 1.4, "studio": 1.4, "papercut": 1.4}, (
        "space", "nasa", "moon", "mars", "jupiter", "saturn", "asteroid",
        "asteroids", "telescope", "webb", "satellite", "satellites", "rocket",
        "rockets", "orbit", "spacex", "starship", "spaceflight", "rover",
        "galaxy", "galaxies", "planet", "planets", "black hole", "physics",
        "physicists", "quantum", "fusion", "reactor", "superconductor",
        "solar", "energy storage", "genome", "dna", "crispr", "scientists",
        "researchers", "discovery", "discovers", "ocean", "oceans", "climate",
        "earthquake",
    )),
    ("money", {"paper": 1.8, "poster": 1.5, "brutal": 1.4, "transit": 1.3, "deco": 1.5}, (
        "valuation", "funding", "raises", "raised", "ipo", "acquisition",
        "acquires", "acquired", "merger", "billion", "million", "revenue",
        "profit", "profits", "earnings", "stocks", "shares", "stock price",
        "layoffs", "lawsuit", "sues", "sued", "antitrust", "fined", "tariff",
        "tariffs", "price", "prices", "pricing", "investors", "investment",
        "startup", "startups",
    )),
    ("consumer", {"glass": 1.8, "neon": 1.6, "chrome": 1.5, "poster": 1.4, "paper": 1.3, "liquid": 1.5}, (
        "iphone", "android", "phone", "phones", "smartphone", "smartphones",
        "whatsapp", "gmail", "instagram", "youtube", "tiktok", "browser",
        "browsers", "chrome", "safari", "app", "apps", "laptop", "laptops",
        "macbook", "ipad", "tablet", "earbuds", "airpods", "headphones",
        "smartwatch", "apple watch", "streaming", "netflix", "spotify",
        "subscription", "subscriptions", "wi-fi", "wifi", "camera", "photos",
        "playstation", "xbox", "nintendo", "gaming", "battery life",
    )),
    ("builders", {"instrument": 1.6, "terminal": 1.5, "isometric": 1.4, "blueprint": 1.3, "dither": 1.3, "desktop": 1.4}, (
        "ai", "llm", "llms", "gpt", "language model", "ai model", "neural",
        "gpu", "gpus", "chip", "chips", "cpu", "processor", "processors",
        "semiconductor", "semiconductors", "nvidia", "tsmc", "amd", "intel",
        "transistor", "transistors", "compiler", "linux", "kernel", "python",
        "rust", "javascript", "typescript", "api", "sdk", "open source",
        "open-source", "github", "developer", "developers", "programming",
        "database", "postgres", "kubernetes", "docker", "benchmark",
        "benchmarks", "inference", "datacenter", "data center",
    )),
)
_AFFINITY_RE = {
    name: re.compile(r"(?<!\w)(?:" + "|".join(re.escape(t) for t in terms) + r")(?!\w)", re.I)
    for name, _, terms in _AFFINITY
}
_AFFINITY_WEIGHTS = {name: weights for name, weights, _ in _AFFINITY}

# growth_strategy.classify_topic pillar -> affinity group.
_PILLAR_GROUP = {
    "before-it-breaks": "security",
    "protect-yourself": "security",
    "know-the-trade-off": "builders",
    "build-with-it": "builders",
    "daily-life": "consumer",
    "world-explained": "science",
}


def topic_weights(topic_meta: Optional[dict]) -> Dict[str, float]:
    """style -> weight in [1.0, 1.8] for this topic; all 1.0 when nothing
    matches. When several groups match, a style takes its highest weight."""
    weights = {s: WEIGHT_MIN for s in STYLES}
    if not isinstance(topic_meta, dict):
        return weights
    text = " ".join(str(topic_meta.get(k) or "") for k in ("title", "subject"))
    groups = {name for name, rx in _AFFINITY_RE.items() if rx.search(text)}
    growth = topic_meta.get("growth")
    pillar = growth.get("pillar") if isinstance(growth, dict) else topic_meta.get("pillar")
    if isinstance(pillar, str) and pillar in _PILLAR_GROUP:
        groups.add(_PILLAR_GROUP[pillar])
    for name in groups:
        for style, w in _AFFINITY_WEIGHTS[name].items():
            weights[style] = max(weights[style], min(WEIGHT_MAX, max(WEIGHT_MIN, float(w))))
    return weights


def recent_styles(ledger_entries: Optional[list], n: int = 2) -> List[str]:
    """Motion styles of the newest posts, newest first. Entries from before
    the motion styles (legacy style-pack names) and unknown ids are skipped."""
    found = []
    for i, e in enumerate(ledger_entries or []):
        if not isinstance(e, dict):
            continue
        label = e.get("style_pack")
        if not isinstance(label, str) or not label.startswith(LEDGER_PREFIX):
            continue
        style = label[len(LEDGER_PREFIX):]
        if style not in STYLES:
            continue
        try:
            ts = float(e.get("ts") or 0)
        except (TypeError, ValueError):
            ts = 0.0
        found.append((ts, i, style))
    found.sort(reverse=True)
    return [style for _, _, style in found[:max(0, int(n))]]


def _learned_multiplier(stats: dict, style: str, min_bucket: int) -> float:
    table = stats.get("styles") if isinstance(stats, dict) else None
    rec = table.get(ledger_label(style)) if isinstance(table, dict) else None
    if not isinstance(rec, dict):
        return 1.0
    try:
        if int(rec.get("n", 0)) < min_bucket:
            return 1.0
        m = float(rec["m"])
    except (KeyError, TypeError, ValueError):
        return 1.0
    if m != m:  # NaN
        return 1.0
    return max(LEARNED_MIN, min(LEARNED_MAX, m))


def pick_motion_style(rnd, pack_name: Optional[str], topic_meta: Optional[dict],
                      recent: Optional[list], stats: Optional[dict], *,
                      enabled: tuple, epsilon: float, min_bucket: int,
                      pinned: Optional[str] = None) -> Tuple[str, str]:
    """Seeded pick. Returns (style, mode), mode in pinned|cold|explore|learned.

    `rnd` is a random.Random the caller seeded for this video. `recent` is
    recent_styles(...) (newest first). `stats` is main.get_feedback_stats():
    None means cold start and no learned signal is read.
    """
    pin = str(pinned or "").strip().lower()
    if pin in STYLES:
        return pin, "pinned"

    allowed = PACK_STYLES.get(str(pack_name or ""), STYLES)
    eligible = [s for s in STYLES if s in allowed and s in (enabled or ())]
    if not eligible:
        # The enabled list excluded everything this pack may use: the pack's
        # rule wins (a warm pack never falls into a technical style).
        eligible = [s for s in STYLES if s in allowed]

    recent = [s for s in (recent or []) if isinstance(s, str)]
    pool = list(eligible)
    if recent and len(pool) > 1 and recent[0] in pool:
        pool.remove(recent[0])

    base = topic_weights(topic_meta)
    weights = [base[s] for s in pool]
    if len(recent) > 1 and recent[1] in pool:
        weights[pool.index(recent[1])] *= 0.5

    if not stats:
        return rnd.choices(pool, weights=weights, k=1)[0], "cold"
    if rnd.random() < epsilon:
        return rnd.choice(pool), "explore"
    weights = [w * _learned_multiplier(stats, s, min_bucket) for w, s in zip(weights, pool)]
    return rnd.choices(pool, weights=weights, k=1)[0], "learned"
