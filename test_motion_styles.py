#!/usr/bin/env python3
"""
Motion Style Selection — Regression Tests
=========================================
Locks the contract of motion_styles.py (which motion-graphics style a video
renders in) and of main.resolve_motion_style (when a style is chosen at all):

  - the pick is a pure function of the seed and its inputs
  - the style posted last is never picked again while alternatives exist
  - people-types episodes only ever get the warm styles (paper, poster,
    glass, neon, sketch, brutal, comic, riso)
  - learned preference is clamped to [0.5, 2.0] and the epsilon slice stays
    uniform, so no style can be starved or run away with the rotation
  - MOTION_ONLY=false, or a manual render with no override, changes nothing

Usage:
  python test_motion_styles.py          # run all, exit 0/1
  python test_motion_styles.py -v       # verbose
"""

import os
import random
import re
import sys
from collections import Counter

import motion_styles as ms

VERBOSE = "-v" in sys.argv

FAILURES = []


def check(name, cond, detail=""):
    if cond:
        if VERBOSE:
            print(f"  PASS  {name}")
    else:
        FAILURES.append(name)
        print(f"  FAIL  {name}" + (f" — {detail}" if detail else ""))


ALL = ms.STYLES
N = len(ALL)
ROUND1 = ("instrument", "blueprint", "paper", "poster", "terminal", "glass")
BATCH1 = ("neon", "sketch", "transit", "isometric", "dither")
BATCH2 = ("brutal", "comic", "riso", "chrome", "studio")
WORLDS = ("tiles", "liquid", "papercut", "deco", "desktop")
WARM = ("paper", "poster", "glass", "neon", "sketch", "brutal", "comic", "riso",
        "tiles", "liquid", "papercut")
KW = dict(enabled=ALL, epsilon=0.2, min_bucket=3)


def draw(n, pack="motion-explainer", topic=None, recent=(), stats=None, seed0=1000, **over):
    kw = dict(KW)
    kw.update(over)
    picks, modes = Counter(), Counter()
    for i in range(n):
        style, mode = ms.pick_motion_style(
            random.Random(seed0 + i), pack, topic, list(recent), stats, **kw)
        picks[style] += 1
        modes[mode] += 1
    return picks, modes


# --- The registry ------------------------------------------------------------
check("append-only: the round-1 six keep their places", ALL[:6] == ROUND1, f"{ALL}")
check("twenty-one styles: each batch appended in order", ALL == ROUND1 + BATCH1 + BATCH2 + WORLDS, f"{ALL}")
_ids = re.search(r"STYLE_IDS = \[([^\]]+)\]", open("src/remotion/motion/engine/types.ts", encoding="utf-8").read())
check("the render side has exactly these styles", set(re.findall(r'"(\w+)"', _ids.group(1))) == set(ALL))
check("people-types is limited to the warm styles",
      ms.PACK_STYLES == {"people-types": WARM}, f"{ms.PACK_STYLES}")
check("ledger label", ms.ledger_label("paper") == "motion:paper")

# --- enabled_styles ----------------------------------------------------------
check("enabled: unset means all", ms.enabled_styles(None) == ALL)
check("enabled: empty means all", ms.enabled_styles("  ") == ALL)
check("enabled: unknown ids are dropped", ms.enabled_styles("paper,bogus") == ("paper",),
      f"{ms.enabled_styles('paper,bogus')}")
check("enabled: all-invalid means all twenty-one", ms.enabled_styles("bogus") == ALL and len(ALL) == 21)
check("enabled: registry order, case and spaces forgiven",
      ms.enabled_styles(" Glass , instrument,glass ") == ("instrument", "glass"),
      f"{ms.enabled_styles(' Glass , instrument,glass ')}")

# --- Determinism -------------------------------------------------------------
a = [ms.pick_motion_style(random.Random(s), "motion-explainer", {"title": "A new chip"},
                          ["glass"], None, **KW) for s in range(200)]
b = [ms.pick_motion_style(random.Random(s), "motion-explainer", {"title": "A new chip"},
                          ["glass"], None, **KW) for s in range(200)]
check("same seed and inputs give the same pick", a == b)
check("different seeds give different styles", len({s for s, _ in a}) >= 4, f"{Counter(s for s, _ in a)}")

# --- Cold start --------------------------------------------------------------
picks, modes = draw(3000)
check("cold start: mode is cold", set(modes) == {"cold"}, f"{modes}")
check("cold start: every style appears", set(picks) == set(ALL), f"{picks}")
check("cold start, neutral topic: roughly even",
      all(0.66 / N < picks[s] / 3000 < 1.38 / N for s in ALL), f"{picks}")

# --- Anti-repeat -------------------------------------------------------------
picks, _ = draw(2000, recent=["poster", "glass"])
check("the style posted last is never repeated", picks["poster"] == 0, f"{picks}")
check("the one before it is halved, not removed",
      0 < picks["glass"] < 0.75 * (sum(picks[s] for s in ALL if s not in ("poster", "glass")) / (N - 2)),
      f"{picks}")
picks, _ = draw(2000, recent=["poster", "glass"], stats={"styles": {}}, epsilon=1.0)
check("anti-repeat holds in the explore slice too", picks["poster"] == 0, f"{picks}")
picks, _ = draw(200, recent=["paper"], enabled=("paper",))
check("a single eligible style may repeat", picks == Counter({"paper": 200}), f"{picks}")
picks, _ = draw(500, recent=["royal-violet", "bogus"])
check("unknown recent names are harmless", set(picks) == set(ALL), f"{picks}")

# --- Pack eligibility --------------------------------------------------------
warm = set(WARM)
picks, _ = draw(2000, pack="people-types")
check("people-types only gets the warm eleven", set(picks) == warm, f"{picks}")
picks, _ = draw(2000, pack="people-types", enabled=("instrument", "terminal", "blueprint"))
check("people-types stays warm even when those styles are disabled", set(picks) <= warm and picks,
      f"{picks}")
picks, _ = draw(2000, pack="people-types", enabled=("instrument", "glass"))
check("people-types honours the enabled list where it can", set(picks) == {"glass"}, f"{picks}")
picks, _ = draw(2000, pack="people-types", stats={"styles": {"motion:terminal": {"n": 50, "m": 2.0}}},
                epsilon=1.0)
check("people-types stays warm under exploration", set(picks) <= warm, f"{picks}")
picks, _ = draw(1500, pack="quiz-reveal")
check("other packs may use every style", set(picks) == set(ALL), f"{picks}")
picks, _ = draw(1500, pack=None)
check("no pack name: every style", set(picks) == set(ALL), f"{picks}")

# --- Pins and the enabled list ----------------------------------------------
picks, modes = draw(300, pinned="terminal")
check("a pinned style always wins", picks == Counter({"terminal": 300}) and set(modes) == {"pinned"},
      f"{picks} {modes}")
picks, modes = draw(600, pinned="nope")
check("an unknown pin is ignored", len(picks) > 1 and "pinned" not in modes, f"{picks} {modes}")
picks, modes = draw(600, pinned="")
check("an empty pin is ignored", len(picks) > 1 and "pinned" not in modes, f"{picks} {modes}")
picks, _ = draw(1000, enabled=("paper", "glass"))
check("only enabled styles are drawn", set(picks) == {"paper", "glass"}, f"{picks}")

# --- Learned weights ---------------------------------------------------------
runaway = {"styles": {"motion:glass": {"n": 40, "m": 50.0}}}
picks, modes = draw(6000, stats=runaway, epsilon=0.0)
share = picks["glass"] / 6000
check("learned mode is reported", set(modes) == {"learned"}, f"{modes}")
check("a runaway multiplier is clamped to 2x", 0.80 * 2 / (N + 1) < share < 1.19 * 2 / (N + 1),
      f"share={share:.3f} (2/(N+1)={2 / (N + 1):.3f})")
starved = {"styles": {"motion:glass": {"n": 40, "m": 0.0}}}
picks, _ = draw(6000, stats=starved, epsilon=0.0)
share = picks["glass"] / 6000
check("a collapsed multiplier is clamped to 0.5x", 0.66 * 0.5 / (N - 0.5) < share < 1.43 * 0.5 / (N - 0.5),
      f"share={share:.3f} (0.5/(N-0.5)={0.5 / (N - 0.5):.3f})")
thin = {"styles": {"motion:glass": {"n": 2, "m": 50.0}}}
picks, _ = draw(6000, stats=thin, epsilon=0.0)
share = picks["glass"] / 6000
check("a bucket under the minimum sample count is neutral", 0.78 / N < share < 1.26 / N, f"share={share:.3f}")
legacy = {"styles": {"glass": {"n": 40, "m": 50.0}, "royal-violet": {"n": 40, "m": 50.0}}}
picks, _ = draw(6000, stats=legacy, epsilon=0.0)
share = picks["glass"] / 6000
check("only motion:<id> buckets are read", 0.78 / N < share < 1.26 / N, f"share={share:.3f}")
broken = {"styles": {"motion:glass": {"n": 40, "m": "not a number"}, "motion:paper": None}}
picks, _ = draw(600, stats=broken, epsilon=0.0)
check("a malformed bucket is neutral, not fatal", set(picks) == set(ALL), f"{picks}")

# --- Epsilon floor -----------------------------------------------------------
picks, modes = draw(3000, stats=starved, epsilon=1.0)
check("epsilon=1: every pick explores", set(modes) == {"explore"}, f"{modes}")
check("epsilon=1: every eligible style appears, evenly",
      all(0.72 / N < picks[s] / 3000 < 1.32 / N for s in ALL), f"{picks}")
picks, modes = draw(6000, stats=starved, epsilon=0.2)
check("the explore slice is about epsilon", 0.16 < modes["explore"] / 6000 < 0.24, f"{modes}")
check("a starved style keeps at least its epsilon share", picks["glass"] / 6000 > 0.2 / N * 0.8,
      f"{picks['glass'] / 6000:.3f}")

# --- Topic affinity ----------------------------------------------------------
neutral = ms.topic_weights(None)
check("no topic: every weight is 1.0", neutral == {s: 1.0 for s in ALL}, f"{neutral}")
check("unmatched topic: every weight is 1.0",
      ms.topic_weights({"title": "Something happened somewhere"}) == {s: 1.0 for s in ALL})
sec = ms.topic_weights({"title": "Critical vulnerability in OpenSSH lets attackers run code"})
check("security favours terminal over paper", sec["terminal"] > sec["paper"], f"{sec}")
check("security favours instrument too", sec["instrument"] > 1.0, f"{sec}")
space = ms.topic_weights({"title": "Webb telescope spots a new galaxy"})
check("space favours blueprint", space["blueprint"] > space["glass"] and space["blueprint"] > 1.0, f"{space}")
money = ms.topic_weights({"title": "Startup raises $2 billion at a record valuation"})
check("money favours paper and poster", money["paper"] > 1.0 and money["poster"] > 1.0
      and money["paper"] > money["terminal"], f"{money}")
phone = ms.topic_weights({"title": "The new iPhone battery lasts two days"})
check("consumer tech favours glass", phone["glass"] > phone["terminal"] and phone["glass"] > 1.0, f"{phone}")
dev = ms.topic_weights({"title": "New GPU chip doubles LLM inference speed"})
check("AI and chips lean instrument", dev["instrument"] > dev["paper"] and dev["instrument"] > 1.0, f"{dev}")
pill = ms.topic_weights({"title": "Something happened", "growth": {"pillar": "protect-yourself"}})
check("the growth pillar is read", pill["terminal"] > 1.0, f"{pill}")
for label, w in (("security", sec), ("space", space), ("money", money), ("phone", phone), ("dev", dev),
                 ("mixed", ms.topic_weights({"title": "iPhone security flaw costs Apple a billion dollar chip deal in space"}))):
    check(f"weights stay inside [1.0, 1.8] ({label})",
          set(w) == set(ALL) and all(1.0 <= v <= 1.8 for v in w.values()), f"{w}")
check("batch 1 leans: security dither 1.5 (terminal stays 1.8)",
      sec["dither"] == 1.5 and sec["terminal"] == 1.8, f"{sec}")
check("batch 1 leans: science isometric 1.4", space["isometric"] == 1.4, f"{space}")
check("batch 1 leans: money transit 1.3", money["transit"] == 1.3, f"{money}")
check("batch 1 leans: consumer neon 1.6, glass still on top",
      phone["neon"] == 1.6 and phone["glass"] > phone["neon"], f"{phone}")
check("batch 1 leans: builders isometric 1.4, dither 1.3",
      dev["isometric"] == 1.4 and dev["dither"] == 1.3, f"{dev}")
check("batch 2 leans: science studio 1.4", space["studio"] == 1.4, f"{space}")
check("batch 2 leans: money brutal 1.4, paper still on top",
      money["brutal"] == 1.4 and money["paper"] > money["brutal"], f"{money}")
check("batch 2 leans: consumer chrome 1.5, glass still on top",
      phone["chrome"] == 1.5 and phone["glass"] > phone["chrome"], f"{phone}")
check("world leans: desktop security 1.5 and builders 1.4, papercut science 1.4, deco money 1.5, liquid consumer 1.5",
      (sec["desktop"], dev["desktop"], space["papercut"], money["deco"], phone["liquid"]) == (1.5, 1.4, 1.4, 1.5, 1.5))
check("comic, riso and tiles have no lean anywhere",
      all(w.get(st, 1.0) == 1.0 for w in (sec, space, money, phone, dev) for st in ("comic", "riso", "tiles")))
check("sketch has no lean anywhere", all(w.get("sketch", 1.0) == 1.0 for w in (sec, space, money, phone, dev)))
check("every affinity weight is a known style inside [1.0, 1.8]",
      all(st in ALL and 1.0 <= w <= 1.8 for _, ws, _ in ms._AFFINITY for st, w in ws.items()))
check("word boundaries: 'spaceship' is not 'space', 'chipotle' is not 'chip'",
      ms.topic_weights({"title": "Chipotle opens a rainbowspace cafe"}) == {s: 1.0 for s in ALL})
check("a non-dict topic is neutral", ms.topic_weights("a string") == {s: 1.0 for s in ALL})
picks, _ = draw(4000, topic={"title": "Critical vulnerability in OpenSSH"})
check("affinity is a lean, not a lock: every style still appears", set(picks) == set(ALL), f"{picks}")
check("affinity shows up in the draw", picks["terminal"] > picks["paper"], f"{picks}")

# --- recent_styles -----------------------------------------------------------
entries = [
    {"ts": 100, "style_pack": "royal-violet"},
    {"ts": 200, "style_pack": "motion:paper"},
    {"ts": 300, "style_pack": "desert-dune"},
    {"ts": 400, "style_pack": "motion:glass"},
    {"ts": 500, "style_pack": None},
    {"ts": 600, "style_pack": "motion:bogus"},
    {"ts": 700},
    "not a dict",
]
check("recent: newest first, legacy names ignored", ms.recent_styles(entries) == ["glass", "paper"],
      f"{ms.recent_styles(entries)}")
check("recent: n limits the list", ms.recent_styles(entries, 1) == ["glass"])
check("recent: order comes from ts, not list position",
      ms.recent_styles(list(reversed(entries[:4]))) == ["glass", "paper"],
      f"{ms.recent_styles(list(reversed(entries[:4])))}")
check("recent: empty and junk input", ms.recent_styles([]) == [] and ms.recent_styles(None) == [])
check("recent: a ledger with no motion posts", ms.recent_styles(entries[:1] + entries[2:3]) == [])

# --- The module is pure ------------------------------------------------------
src = open(ms.__file__, encoding="utf-8").read()
check("motion_styles imports nothing from main",
      not re.search(r"^\s*(?:import\s+main\b|from\s+main\b)", src, re.M))

# --- main.resolve_motion_style ----------------------------------------------
import main  # noqa: E402  (after the pure-module checks on purpose)

_saved = {k: os.environ.get(k) for k in ("MOTION_ONLY", "MOTION_STYLE", "MOTION_STYLES")}


def env(**kv):
    for k in ("MOTION_ONLY", "MOTION_STYLE", "MOTION_STYLES"):
        os.environ.pop(k, None)
    for k, v in kv.items():
        os.environ[k] = v


AUTO = dict(session_id="gh-test01", is_auto_channel=True, pack_name="motion-explainer",
            topic_meta={"title": "A new chip"}, theme_overrides=None, video_seed=12345)
MANUAL = dict(AUTO, session_id="manual-1", is_auto_channel=False)

env(MOTION_ONLY="false")
check("MOTION_ONLY=false: an auto session gets no style", main.resolve_motion_style(**AUTO) is None,
      f"{main.resolve_motion_style(**AUTO)}")
check("MOTION_ONLY=false: an explicit override still applies",
      main.resolve_motion_style(**dict(AUTO, theme_overrides={"motionStyle": "paper"})) == "paper")
for off in ("0", "no", "off", "FALSE"):
    env(MOTION_ONLY=off)
    check(f"MOTION_ONLY={off} is off", main.resolve_motion_style(**AUTO) is None)

env()
got = main.resolve_motion_style(**AUTO)
check("default (unset) is ON: an auto session gets a known style", got in ALL, f"{got}")
check("the pick is stable for a seed", main.resolve_motion_style(**AUTO) == got)
seen = {main.resolve_motion_style(**dict(AUTO, video_seed=s)) for s in range(1, 120)}
check("seeds spread across styles", len(seen) >= 4 and seen <= set(ALL), f"{seen}")
env(MOTION_ONLY="true")
check("MOTION_ONLY=true: a known style", main.resolve_motion_style(**AUTO) in ALL)
check("a manual session gets no style", main.resolve_motion_style(**MANUAL) is None,
      f"{main.resolve_motion_style(**MANUAL)}")
check("a manual session with an override gets it",
      main.resolve_motion_style(**dict(MANUAL, theme_overrides={"motionStyle": "glass"})) == "glass")
check("an unknown override is ignored (manual: none)",
      main.resolve_motion_style(**dict(MANUAL, theme_overrides={"motionStyle": "bogus"})) is None)
check("an unknown override is ignored (auto: a picked style)",
      main.resolve_motion_style(**dict(AUTO, theme_overrides={"motionStyle": "bogus"})) in ALL)
check("a non-string override is ignored",
      main.resolve_motion_style(**dict(MANUAL, theme_overrides={"motionStyle": 7})) is None)

env(MOTION_STYLE="terminal")
check("MOTION_STYLE pins every auto render",
      {main.resolve_motion_style(**dict(AUTO, video_seed=s)) for s in range(40)} == {"terminal"})
check("a pin does not reach manual renders", main.resolve_motion_style(**MANUAL) is None)
env(MOTION_STYLES="paper,glass")
check("MOTION_STYLES restricts the rotation",
      {main.resolve_motion_style(**dict(AUTO, video_seed=s)) for s in range(80)} <= {"paper", "glass"})
env()
people = {main.resolve_motion_style(**dict(AUTO, pack_name="people-types", video_seed=s)) for s in range(120)}
check("people-types renders stay warm end to end", people <= warm and people, f"{people}")

_orig_pick = main.pick_motion_style
try:
    def _boom(*a, **k):
        raise RuntimeError("boom")
    main.pick_motion_style = _boom
    check("a failure inside the pick falls back to instrument, never loses the slot",
          main.resolve_motion_style(**AUTO) == "instrument")
finally:
    main.pick_motion_style = _orig_pick

for k, v in _saved.items():
    if v is None:
        os.environ.pop(k, None)
    else:
        os.environ[k] = v

# --- Result ------------------------------------------------------------------
print()
if FAILURES:
    print(f"FAILED: {len(FAILURES)} check(s): " + "; ".join(FAILURES[:8]))
    sys.exit(1)
print("test_motion_styles.py: ALL PASS")
