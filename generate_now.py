import os
import random
import sys
import time
import uuid
from main import (
    RenderRequest,
    PipelineConfig,
    TelegramConfig,
    InstagramConfig,
    FacebookConfig,
    _execute_render_unlocked,
    _build_env_youtube_config,
    _hn_to_candidates,
    _gather_ci_candidates,
    get_hacker_news_frontpage,
    build_hn_news_prompt,
    extract_article_body,
    filter_and_pick_story,
    load_topic_history,
    plan_story_angle,
    record_topic_use,
    send_telegram_message,
    render_status_store,
    PROCESSED_NEWS_FILE,
    AUTO_CHANNEL_PREFIXES,
    _derive_seed,
    _extract_topic_keywords,
    _normalize_subject,
    collect_ledger_metrics,
    _feedback_weighted_choice,
    get_feedback_stats,
    load_post_ledger,
    _entry_perf_snapshot,
    _assign_experiment,
)
from format_packs import build_pack_prompt, resolve_pack
from main import plan_pack_brief
from people_types import (
    PEOPLE_PACK, build_people_brief, people_topic_meta, pick_pair,
    used_pairs_from_ledger,
)
from remakes import (
    REMAKE_MIN_VIEWS, find_remake_candidate, remake_story_candidate,
)

# How an experiment arm changes what gets generated. An EXPERIMENT name with no
# entry here is TAG-ONLY: the arm is recorded in the ledger and reported in the
# weekly digest, but generation is untouched (that is the `era:` mode, used to
# mark a before/after boundary when a change ships to 100%).
EXPERIMENT_APPLIERS = {
    "runtime": {"short": "facts-explainer", "long": "legacy-news"},
}


def _flag(name: str, default: str = "true") -> bool:
    return (os.environ.get(name) or default).strip().lower() in ("1", "true", "yes")


def _ledger_views(entry: dict):
    """IG views an entry is scored on (snap72 rules), or None when unmeasured."""
    snap = _entry_perf_snapshot(entry, "instagram") or {}
    v = snap.get("views") or snap.get("reach")
    return v if isinstance(v, (int, float)) and v > 0 else None


def _find_remake(ledger_entries: list, now_ts: float):
    """A winner worth making again (remakes.py rules), or None. Never raises:
    a remake is an optimisation, a failure here must not cost the slot."""
    if not _flag("REMAKE_WINNERS"):
        return None
    try:
        floor = int(os.environ.get("REMAKE_MIN_VIEWS") or REMAKE_MIN_VIEWS)
        return find_remake_candidate(
            ledger_entries, now_ts, _ledger_views,
            min_views=max(floor, REMAKE_MIN_VIEWS))
    except Exception as e:
        print(f"[Remake] skipped: {e}")
        return None


def _build_env_instagram_config():
    """InstagramConfig from env vars (official Graph API only — the TOS-safe path)."""
    if os.environ.get("ENABLE_INSTAGRAM_AUTOPOST", "").strip().lower() != "true":
        return None
    biz_id = os.environ.get("INSTAGRAM_TECH_BUSINESS_ACCOUNT_ID") or os.environ.get("INSTAGRAM_BUSINESS_ACCOUNT_ID")
    token = os.environ.get("FB_ACCESS_TOKEN_TECH") or os.environ.get("FB_ACCESS_TOKEN")
    if not (biz_id and token):
        print("Instagram autopost enabled but Graph API creds missing; skipping IG.")
        return None
    return InstagramConfig(
        enabled=True,
        method="official",
        instagram_business_account_id=biz_id,
        fb_access_token=token,
        auto_generate_caption=True,
    )


def _build_env_facebook_config():
    """FacebookConfig from env vars (official Reels Publishing API only)."""
    if os.environ.get("ENABLE_FACEBOOK_AUTOPOST", "").strip().lower() != "true":
        return None
    page_id = os.environ.get("FB_PAGE_ID", "").strip()
    token = (os.environ.get("FB_PAGE_ACCESS_TOKEN", "").strip()
             or os.environ.get("FB_ACCESS_TOKEN", "").strip())
    if not (page_id and token):
        print("Facebook autopost enabled but FB_PAGE_ID / token missing; skipping FB.")
        return None
    return FacebookConfig(
        enabled=True,
        page_id=page_id,
        access_token=token,
        auto_generate_caption=True,
    )


def _alert_telegram(text: str, session_id: str):
    """Best-effort Telegram note — must never raise (an alert failing is bad,
    an alert failure killing the run would be worse)."""
    try:
        bot_token = os.environ.get("TELEGRAM_BOT_TOKEN")
        chat_id = os.environ.get("TELEGRAM_CHAT_ID")
        if bot_token and chat_id:
            send_telegram_message(text, bot_token, chat_id, session_id)
    except Exception as tg_err:
        print(f"Could not send Telegram note: {tg_err}")


# Minimum posts per arm before an experiment read-out means anything. Measured
# by resampling the live post-07-28 view distribution (Mann-Whitney, a=0.05):
# at n=20/arm a 3x effect on views is detected ~69% of the time, a 2x effect
# ~35%, and a 1.5x effect ~19%. Below 20 the read is noise dressed as a result.
EXPERIMENT_MIN_N = 20


def _experiment_digest_lines(entries: list, now_ts: float) -> list:
    """Per-arm read-out over a 28-day window, or [] when nothing is tagged.

    Reports MEDIAN views (the pre-registered primary endpoint) and MEDIAN
    ABSOLUTE watch seconds. It deliberately does NOT report watch RATIO: the
    runtime experiment halves the denominator, so wtr is mechanically inflated
    for the short arm and would read as a win no matter what viewers did.
    """
    window = [e for e in entries
              if float(e.get("ts") or 0) >= now_ts - 28 * 86400
              and (e.get("experiment") or {}).get("arm")]
    if not window:
        return []

    def _median(vals):
        s = sorted(vals)
        if not s:
            return None
        mid = len(s) // 2
        return s[mid] if len(s) % 2 else 0.5 * (s[mid - 1] + s[mid])

    by_arm: dict = {}
    for e in window:
        exp = e["experiment"]
        by_arm.setdefault((exp.get("name") or "?", exp["arm"]), []).append(e)

    out = []
    for name in sorted({k[0] for k in by_arm}):
        arms = sorted(k[1] for k in by_arm if k[0] == name)
        out.append(f"\U0001F9EA Experiment “{name}” (28d):")
        thin = False
        for arm in arms:
            rows = by_arm[(name, arm)]
            views, watch, secs = [], [], []
            for e in rows:
                snap = _entry_perf_snapshot(e, "instagram") or {}
                v = snap.get("views")
                if v is None:
                    v = snap.get("reach")
                if isinstance(v, (int, float)):
                    views.append(float(v))
                awt = snap.get("ig_reels_avg_watch_time")
                if isinstance(awt, (int, float)):
                    watch.append(float(awt) / 1000.0)
                d = e.get("video_seconds")
                if isinstance(d, (int, float)):
                    secs.append(float(d))
            mv, mw, ms = _median(views), _median(watch), _median(secs)
            if len(rows) < EXPERIMENT_MIN_N:
                thin = True
            out.append(
                f"  {arm}: n={len(rows)}"
                + (f" · median {int(mv)} views" if mv is not None else " · no views yet")
                + (f" · {mw:.1f}s watched" if mw is not None else "")
                + (f" · {ms:.0f}s long" if ms is not None else "")
                + (f" ({len(views)} measured)" if len(views) != len(rows) else "")
            )
        if thin:
            out.append(f"  ⚠ under {EXPERIMENT_MIN_N}/arm — directional only, "
                       f"do not ship on this.")
    return out


def _maybe_send_weekly_digest(session_id: str, now=None) -> None:
    """Monday's FIRST run sends a 7-day performance digest to Telegram.

    Fully autonomous reporting (2026-08-09): the ledger already records
    format_pack / voice / hook_type / style_epoch / metrics per post — this
    just reads it back so the channel owner sees what won without opening
    anything. First-run-of-Monday detection is ledger-based (no state file):
    if any entry other than this session was already recorded today, a
    digest went out (or will not be needed). Best-effort end to end — any
    failure logs and returns; a digest must NEVER affect a posting run.
    Kill switch: WEEKLY_DIGEST=false.
    """
    try:
        if os.environ.get("WEEKLY_DIGEST", "true").strip().lower() not in ("1", "true", "yes"):
            return
        import datetime as _dt
        now = now or _dt.datetime.now(_dt.timezone.utc)  # injectable for tests
        if now.weekday() != 0:  # Monday only
            return
        entries = (load_post_ledger() or {}).get("entries", [])

        def _entry_ts(e) -> float:
            try:
                return float(e.get("ts") or 0)  # ledger ts = unix epoch seconds
            except (TypeError, ValueError):
                return 0.0

        def _entry_date(e):
            return _dt.datetime.fromtimestamp(_entry_ts(e), _dt.timezone.utc).date()

        if any(_entry_date(e) == now.date() and e.get("session") != session_id
               for e in entries if _entry_ts(e) > 0):
            return
        week_start_ts = now.timestamp() - 7 * 86400
        week = [e for e in entries if _entry_ts(e) >= week_start_ts]
        if not week:
            return

        packs: dict = {}
        voices: dict = {}
        hooks: dict = {}
        total_views = 0.0
        scored = 0
        best = None
        best_views = -1.0
        for e in week:
            packs[e.get("format_pack") or "legacy-news"] = packs.get(e.get("format_pack") or "legacy-news", 0) + 1
            v = str(e.get("voice") or "?").split("-")[-1]
            v = v.replace("MultilingualNeural", "").replace("Neural", "") or "?"
            voices[v] = voices.get(v, 0) + 1
            h = e.get("hook_type") or "?"
            hooks[h] = hooks.get(h, 0) + 1
            snap = _entry_perf_snapshot(e, "instagram") or {}
            views = snap.get("views") or snap.get("reach") or 0
            if isinstance(views, (int, float)) and views > 0:
                total_views += views
                scored += 1
                if views > best_views:
                    best_views = float(views)
                    best = e

        def _top(d: dict, n: int = 3) -> str:
            return ", ".join(f"{k}×{c}" for k, c in
                             sorted(d.items(), key=lambda kv: -kv[1])[:n])

        lines = [f"\U0001F4CA Weekly digest — {len(week)} posts in the last 7 days"]
        lines.append(f"Formats: {_top(packs)}")
        lines.append(f"Voices: {_top(voices)}")
        lines.append(f"Hooks: {_top(hooks)}")
        if scored:
            lines.append(f"IG views: {int(total_views)} total · avg {int(total_views / scored)} across {scored} measured")
        if best is not None:
            topic = best.get("topic") or {}
            title = topic.get("display_title") or topic.get("title") or "?"
            lines.append(f"\U0001F3C6 Top post: “{title}” — {int(best_views)} views "
                         f"({best.get('format_pack') or 'legacy-news'}, {best.get('hook_type') or '?'} hook)")
        epoch = week[-1].get("style_epoch")
        if epoch is not None:
            lines.append(f"Style epoch: {epoch}")
        lines.extend(_experiment_digest_lines(entries, now.timestamp()))
        _alert_telegram("\n".join(lines)[:3900], session_id)
        print("[Digest] Weekly digest sent.")
    except Exception as digest_err:
        print(f"[Digest] skipped: {digest_err}")


def main():
    dry_run = "--dry-run" in sys.argv
    if "--collect-only" in sys.argv:
        # Metrics sweep without rendering/posting — used for backfill testing
        # and ad-hoc collection runs.
        print("[Collect-Only] Fetching post metrics only — no render, no posting.")
        try:
            summary = collect_ledger_metrics(session_id="gh-metrics")
            print(f"[Collect-Only] Done: {summary}")
        except Exception as e:
            print(f"[Collect-Only] FAILED: {e}")
            sys.exit(1)
        return
    print("Starting automated video generation via GitHub Actions...")
    if dry_run:
        print("=" * 50)
        print("[DRY-RUN] Story selection + history only — no render, no posting.")
        print("=" * 50)

    # We generate a unique session ID for logging
    session_id = f"gh-{str(uuid.uuid4())[:6]}"

    # Format pack for this run. An explicit FORMAT_PACK env/Variable pin wins
    # (that is how a 12-post format commitment window is run). Unset -> the
    # seeded bandit rotation (2026-08-09, the rotation deferred at the pack
    # launch): a legacy-heavy base mix of all four packs, biased by the
    # ledger's format_packs bucket through the same clamped chooser as voices
    # and hooks — the epsilon floor keeps every pack in rotation, and the
    # [0.5, 2.0] weight clamp means performance can tilt the mix but never
    # collapse it. Brief-less stories degrade quiz/rankings ->
    # facts-explainer automatically further down, so a rotation pick is
    # always safe. Kill switch: FORMAT_PACK_MODE=pin (legacy-news only,
    # pre-rotation behavior) without having to pin a specific pack.
    pinned_pack = (os.environ.get("FORMAT_PACK") or "").strip()
    rotation_mode = (os.environ.get("FORMAT_PACK_MODE") or "rotate").strip().lower()
    # Under MOTION_ONLY a brief-less quiz/rankings/people slot degrades to
    # the motion news shape instead of the footage one.
    motion_only = _flag("MOTION_ONLY")
    degrade_pack = "motion-explainer" if motion_only else "facts-explainer"
    if pinned_pack or rotation_mode != "rotate":
        format_pack = resolve_pack(pinned_pack or None)["name"]
    else:
        pack_mix = (["legacy-news"] * 5 + ["facts-explainer"] * 3
                    + ["data-rankings"] + ["quiz-reveal"])
        # People-types episodes (2026-11-30): one slot in eleven. Kill
        # switch: PEOPLE_PACK=false removes it from the rotation.
        if _flag("PEOPLE_PACK"):
            pack_mix = pack_mix + [PEOPLE_PACK]
        # Motion-explainer (2026-12-06): the news arc as pure motion
        # graphics, two slots. Kill switch: MOTION_PACK=false.
        if _flag("MOTION_PACK"):
            pack_mix = pack_mix + ["motion-explainer"] * 2
        # Motion styles (2026-12-10): every auto post renders as motion
        # graphics (main.resolve_motion_style picks one of six styles), so
        # news slots all take the motion script shape — 24-36s, 5-6 scenes,
        # ends on the payoff — and the 40-55s footage shape leaves the
        # rotation. Quiz, rankings and people episodes keep their slots.
        # Kill switch: MOTION_ONLY=false restores the mix above.
        if motion_only:
            pack_mix = ["motion-explainer"] * 10 + ["data-rankings", "quiz-reveal"]
            if _flag("PEOPLE_PACK"):
                pack_mix = pack_mix + [PEOPLE_PACK]
        pack_rnd = random.Random(_derive_seed(session_id) ^ 0x5F0C4A21)
        format_pack, pack_pick_mode = _feedback_weighted_choice(
            pack_mix, lambda p: p, "format_packs", pack_rnd, get_feedback_stats())
        print(f"[PackRotation] pack={format_pack} ({pack_pick_mode})")

    # An active split OVERRIDES the bandit — deliberately. You cannot A/B a
    # lever while a bandit is reweighting the same lever: the bandit would
    # starve the arm that is losing early and the comparison would measure the
    # bandit, not the format. `era:` specs have no applier entry, so they tag
    # the post and change nothing.
    experiment = _assign_experiment(session_id)
    if experiment:
        arm_pack = EXPERIMENT_APPLIERS.get(experiment["name"], {}).get(experiment["arm"])
        if arm_pack:
            format_pack = resolve_pack(arm_pack)["name"]
        print(f"[Experiment] {experiment['name']}={experiment['arm']} "
              f"({experiment['assign']})"
              + (f" -> pack={format_pack}" if arm_pack else " (tag only)"))

    # Remake a clear winner 4-7 days on (remakes.py). Skipped under an explicit
    # pack pin or an active split: a pin is a commitment window and a split's
    # arms must not be contaminated by a second selection lever.
    try:
        ledger_entries = list((load_post_ledger() or {}).get("entries") or [])
    except Exception as e:
        print(f"[Ledger] unreadable for remake/people dedup (continuing): {e}")
        ledger_entries = []
    remake = None
    if not pinned_pack and rotation_mode == "rotate" and not experiment:
        remake = _find_remake(ledger_entries, time.time())
    remake_story = None
    keep_virtue = None
    if remake:
        r_entry = remake["entry"]
        r_topic = r_entry.get("topic") or {}
        print(f"[Remake] winner {r_entry.get('session')} "
              f"({remake['views']:.0f} views vs median {remake['median']:.0f}, "
              f"threshold {remake['threshold']:.0f}): '{r_topic.get('title', '')[:80]}'")
        if (r_topic.get("people") or {}).get("virtue"):
            if _flag("PEOPLE_PACK"):
                format_pack = PEOPLE_PACK
                keep_virtue = r_topic["people"]["virtue"]
            else:
                remake = None  # the pack is switched off; nothing to remake
        else:
            format_pack = resolve_pack(r_entry.get("format_pack"))["name"]
            remake_story = remake_story_candidate(r_entry)

    # People-types needs no article: its brief is a curated episode. The pair
    # is seeded per session and never repeats one the ledger already aired.
    people_brief = None
    if format_pack == PEOPLE_PACK:
        people_rnd = random.Random(_derive_seed(session_id) ^ 0x3C6EF372)
        pair = pick_pair(people_rnd, used_pairs_from_ledger(ledger_entries),
                         keep_virtue=keep_virtue)
        people_brief = build_people_brief(*pair)
        if people_brief is None:
            print(f"[People] no usable brief — degrading to {degrade_pack}.")
            format_pack = degrade_pack
        else:
            print(f"[People] episode: {people_brief['type_name']} "
                  f"({pair[0]} + {pair[1]})")

    if format_pack != "legacy-news":
        print(f"Format pack: {format_pack}")

    # One try covers EVERYTHING after the session id — story ranking and prompt
    # building crash too (e.g. bad API data), and those failures must reach the
    # Telegram alert below just like render failures.
    try:
        # Multi-source intake (B4): NEWS_SOURCES repo Variable, comma list of
        # hn|hnbest|lobsters|rss. Unset/"hn" = the legacy HN-only path
        # byte-for-byte. Non-HN candidates carry a prefixed uid in _hn_id
        # (lob:<id>, rss:<sha1>), so history dedup and the record_topic_use
        # call in the frozen delivery region work unchanged.
        sources = [s.strip().lower()
                   for s in os.environ.get("NEWS_SOURCES", "hn").split(",") if s.strip()]
        multi_source = sources != ["hn"]

        stories = []
        candidates = []
        if people_brief is not None:
            print("People-types episode — skipping news intake.")
        elif multi_source:
            print(f"Fetching trending topics from sources: {', '.join(sources)}...")
            try:
                candidates, source_counts = _gather_ci_candidates(sources)
            except Exception as e:
                print(f"Multi-source intake failed: {e}")
                candidates, source_counts = [], {s: 0 for s in sources}
            dead = [k for k, v in source_counts.items() if v == 0]
            if dead and len(dead) * 2 > len(source_counts) and not dry_run:
                _alert_telegram(
                    f"⚠️ Topic intake: {len(dead)}/{len(source_counts)} sources "
                    f"returned nothing ({', '.join(dead)}) — running on a thin pool.",
                    session_id,
                )
        else:
            print("Fetching trending topics from Hacker News...")
            try:
                stories = get_hacker_news_frontpage(min_score=100, limit=15)
            except Exception as e:
                print(f"Failed to get HN stories: {e}")
            candidates = _hn_to_candidates(stories)

        best = None
        plan = None
        pack_brief = None
        # Send-it-to-someone closer on news scripts (kill: SHARE_CLOSER=false).
        share_closer = _flag("SHARE_CLOSER")
        closer_tag = None
        if remake_story is not None and not candidates:
            candidates = [remake_story]  # intake is down; the remake still runs
        if people_brief is not None:
            pack_brief = people_brief
            prompt = build_pack_prompt(
                PEOPLE_PACK, people_brief["type_name"], people_brief,
                seed=_derive_seed(session_id))
        elif not candidates:
            print("Could not fetch HackerNews stories. Falling back to default tech prompt.")
            if format_pack in ("quiz-reveal", "data-rankings"):
                # Brief packs need a real article to ground their data —
                # degrade rather than render a quiz with nothing to quiz.
                print(f"[PackBrief] No stories to ground a {format_pack} brief — degrading to {degrade_pack}.")
                format_pack = degrade_pack
            prompt = (
                "Create a fast-paced vertical video about ONE specific, real, currently-relevant developer tool or "
                "product release (pick a concrete named one — e.g. a specific framework version, database feature, or "
                "gadget). Show what it is, how it's used in practice, and one real number that proves it matters. "
                "No generic filler."
            )
        else:
            # Rank real stories by viral potential, EXCLUDING ones recent runs
            # already covered — the history file is committed back to the repo
            # by the workflow, so it survives ephemeral CI runners. Pick mode /
            # freshness / entity-cooldown behavior is flag-gated inside
            # filter_and_pick_story (TOPIC_* repo Variables; defaults legacy).
            history = load_topic_history(PROCESSED_NEWS_FILE)
            print(f"Loaded topic history: {len(history)} previously used stories.")
            rng = random.Random(_derive_seed(session_id))
            if remake_story is not None:
                # Deliberate re-air: dedup/freshness filters would (rightly)
                # reject it, so the winner bypasses the picker.
                best, was_fallback = remake_story, False
            else:
                best, was_fallback = filter_and_pick_story(candidates, history, rng, top_n=5)
            if was_fallback and not dry_run:
                _alert_telegram(
                    "⚠️ Topic dedup fallback: every frontpage story was already "
                    f"used; re-airing least-recent: '{best.get('title', '')[:120]}'",
                    session_id,
                )
            elif not dry_run and 0 < best.get("_fresh_pool", 99) < 3:
                # Early warning BEFORE the LRU fallback ever fires — the pool
                # after dedup/freshness/cooldown is nearly dry.
                _alert_telegram(
                    f"⚠️ Thin topic pool: only {best.get('_fresh_pool')} eligible "
                    "candidate(s) after dedup/freshness/cooldown — tomorrow may "
                    "hit the repeat fallback.",
                    session_id,
                )
            if multi_source:
                # Observability: the ranked shortlist with source/age tags —
                # the only way to sanity-check cross-source scoring from logs.
                ranked = sorted(candidates, key=lambda c: c.get("_score", 0.0), reverse=True)[:8]
                for i, c in enumerate(ranked, 1):
                    srcs = ",".join(c.get("sources") or [c.get("source", "?")])
                    print(f"  #{i} [{srcs}|{float(c.get('age_hours', 0)):.0f}h|"
                          f"{float(c.get('_score', 0)):.2f}] {c.get('title', '')[:80]}")

            def _resolve_pick(b):
                """Title + url for a picked candidate. HN picks match back to
                the raw story dict by id (titles can collide after rewording);
                other sources carry their url on the candidate itself."""
                if b.get("_remake"):
                    return b.get("title", ""), b.get("url", "")
                if not multi_source:
                    st = next(
                        (s for s in stories if str(s.get("id")) == str(b.get("_hn_id"))), None
                    ) or next((s for s in stories if s.get("title") == b["title"]), stories[0])
                    return st.get("title", ""), st.get("url", "")
                return b.get("title", ""), b.get("url", "")

            title, story_url = _resolve_pick(best)
            # Candidates carry no article text — scrape it, exactly like the
            # /render/hn-news endpoint does. Without it the prompt says "No
            # article content available." and the LLM writes thin, headline-only
            # scripts (or invents specifics the fabrication guard then fights).
            body = ""
            try:
                body = extract_article_body(story_url)
            except Exception as e:
                print(f"Article scrape failed (continuing with headline only): {e}")
            print(f"Selected story (virality score {best['_score']:.2f}): '{title}' (article body: {len(body)} chars)")
            if best.get("_remake") and len(body) < 200:
                # The article is gone or unscrapeable: a remake from the
                # headline alone would be a thinner video than the original.
                print("[Remake] article no longer scrapeable — falling back to a fresh pick.")
                best, was_fallback = filter_and_pick_story(candidates, history, rng, top_n=5)
                title, story_url = _resolve_pick(best)
                body = ""
                try:
                    body = extract_article_body(story_url)
                except Exception as e:
                    print(f"Article scrape failed (continuing with headline only): {e}")
                print(f"Selected story (virality score {best['_score']:.2f}): '{title}' (article body: {len(body)} chars)")

            # Editorial judge: turn the picked story into a concrete end-to-end
            # plan (subject/angle/insight + facts copied from the article). A
            # vague-story verdict re-picks once; every failure path degrades to
            # the plain news prompt — the judge can delay a run, never kill it.
            if os.environ.get("CI_TOPIC_JUDGE", "true").strip().lower() == "true":
                repicks = int(os.environ.get("CI_TOPIC_REPICKS", "1"))
                for _round in range(1 + repicks):
                    plan = plan_story_angle(
                        title, body, url=story_url, session_id=session_id)
                    if plan is None:
                        break  # LLM/parse failure — a retry would fail the same way
                    if plan.get("subject"):
                        break  # concrete subject found
                    if _round >= repicks:
                        break  # verdicts exhausted — ship this pick, plain prompt
                    # Vague-story verdict: exclude this pick via a synthetic
                    # history entry (id + norm, same shape record_topic_use
                    # writes) and judge the next-best story instead.
                    history = history + [{
                        "id": str(best.get("_hn_id")) if best.get("_hn_id") is not None else None,
                        "title": best.get("title", ""),
                        "norm": _normalize_subject(best.get("title", "")),
                        "ts": int(time.time()),
                    }]
                    nxt, nxt_fb = filter_and_pick_story(candidates, history, rng, top_n=5)
                    if nxt_fb:
                        break  # nothing fresh left — keep the original pick
                    best, plan = nxt, None
                    title, story_url = _resolve_pick(best)
                    body = ""
                    try:
                        body = extract_article_body(story_url)
                    except Exception as e:
                        print(f"Article scrape failed on re-pick (continuing with headline only): {e}")
                    print(f"[TopicJudge] Re-picked story (virality score {best['_score']:.2f}): "
                          f"'{title}' (article body: {len(body)} chars)")
                if plan is not None and not plan.get("subject"):
                    plan = None  # still vague — current pick ships with today's prompt

            # Brief packs (quiz/rankings): plan the grounded data brief from
            # the SAME scraped article the judge saw. A thin/failed brief
            # DEGRADES the run to facts-explainer — a slot is never lost to
            # an unquizzable story.
            if format_pack in ("quiz-reveal", "data-rankings"):
                pack_brief = plan_pack_brief(
                    format_pack, title, body, plan=plan, session_id=session_id)
                if pack_brief is None:
                    print(f"[PackBrief] No usable {format_pack} brief — degrading to {degrade_pack}.")
                    format_pack = degrade_pack

            # gh- sessions get the branded outro appended, so the closer must
            # not carry its own follow ask (it would play twice back-to-back).
            # Loop-ending packs (LOOP_ENDING + pack bit) instead end on the
            # payoff with NO ask anywhere in the script — the render-side
            # FollowChip is the single follow-ask.
            loop_ending = (
                os.environ.get("LOOP_ENDING", "false").strip().lower() in ("1", "true", "yes")
                and bool(resolve_pack(format_pack)["loop_ending"])
            )
            if pack_brief is not None:
                # Pack prompts carry their own outline + no-ask rules.
                prompt = build_pack_prompt(
                    format_pack, title, pack_brief, seed=_derive_seed(session_id))
            else:
                # Non-legacy packs state their runtime budget up front so the
                # first draft lands in band; legacy passes None and is
                # byte-identical to the pre-2026-08-09 prompt.
                _pack_cfg = resolve_pack(format_pack)
                prompt = build_hn_news_prompt(
                    title, body, seed=_derive_seed(session_id),
                    outro_appended=session_id.startswith(AUTO_CHANNEL_PREFIXES),
                    plan=plan,
                    ending="no-ask" if loop_ending else None,
                    target_sec=_pack_cfg["band"],
                    scene_range=_pack_cfg["scenes"] if _pack_cfg["band"] else None,
                    share_ask=share_closer,
                )
                closer_tag = "send" if share_closer else None

        if dry_run:
            print(f"[DRY-RUN] Format pack: {format_pack}")
            print("\n[DRY-RUN] Prompt that would be rendered:\n" + "-" * 50)
            print(prompt[:2000])
            print("-" * 50)
            if best is not None:
                if plan:
                    print(f"[DRY-RUN] Judge plan: subject='{plan.get('subject')}' "
                          f"angle='{(plan.get('angle') or '')[:80]}' "
                          f"insight='{(plan.get('insight') or '')[:80]}' "
                          f"facts={len(plan.get('facts') or [])}")
                else:
                    print("[DRY-RUN] Judge plan: none (plain news prompt)")
        else:
            # Define the request — Telegram (archive) + Instagram/YouTube from env secrets
            req = RenderRequest(
                prompt=prompt,
                format_pack=format_pack,
                pack_brief=pack_brief,
                story_brief=(
                    {"title": title, "body": body, "plan": plan, "send_to": share_closer}
                    if format_pack == "motion-explainer" and best is not None and plan and body else None
                ),
                topic_meta=(
                    {
                        "title": best.get("title", ""),
                        "subject": ((plan or {}).get("subject")
                                    or best.get("subject", "") or best.get("title", "")),
                        "url": best.get("url", ""),
                        # "hn" preserved for HN picks (ledger continuity);
                        # other sources record their own key (lobsters/rss:*).
                        "source": ("hn" if best.get("source") in (None, "hackernews")
                                   else best.get("source", "hn")),
                        "keywords": _extract_topic_keywords(best.get("title", "")),
                        "viral_score": round(float(best.get("_score", 0.0)), 2),
                        # Additive judge fields — the ledger copies this dict
                        # as-is and the feedback loop reads only "keywords",
                        # so extra keys are inert to both.
                        "sources": best.get("sources") or [],
                        "display_title": (plan or {}).get("display_title", ""),
                        "angle": (plan or {}).get("angle", ""),
                        "insight": (plan or {}).get("insight", ""),
                        "source_excerpt": (plan or {}).get("source_excerpt", ""),
                        "judge": "plan" if plan else "none",
                    }
                    if best is not None else None
                ),
                pipeline=PipelineConfig(
                    quality="standard",
                    outputFormat="mp4",
                    telegram=TelegramConfig(enabled=True),
                    instagram=_build_env_instagram_config(),
                    youtube=_build_env_youtube_config(),
                    facebook=_build_env_facebook_config(),
                )
            )

            # Additive ledger tags (the ledger copies topic_meta as-is; the
            # feedback loop reads only "keywords").
            if people_brief is not None:
                req.topic_meta = people_topic_meta(people_brief)
                closer_tag = "send"
            if req.topic_meta is not None and closer_tag:
                req.topic_meta["closer"] = closer_tag
            if req.topic_meta is not None and remake:
                if people_brief is not None or (best is not None and best.get("_remake")):
                    req.topic_meta["remake_of"] = str(remake["entry"].get("session") or "")

            # Run the generation synchronously. This ensures the GitHub Action
            # stays alive until the video is fully rendered and delivered!
            result = _execute_render_unlocked(req, session_id=session_id, sync_delivery=True)

            # Verify deliveries actually landed. The posting dispatchers swallow
            # their own errors (so one platform's crash never kills a sibling's
            # upload), which means the render returns "success" even when every
            # post silently died — the run must not go green on that.
            st = render_status_store.get(session_id, {})
            attempted = {
                platform: st.get(f"{platform.lower()}_status")
                for platform in ("Instagram", "Telegram", "YouTube", "Facebook")
                if st.get(f"{platform.lower()}_status") is not None
            }
            failed = {
                platform: st.get(f"{platform.lower()}_error") or status
                for platform, status in attempted.items()
                if status not in ("posted", "facebook_posted")
            }
            if failed and len(failed) == len(attempted):
                details = "; ".join(f"{p}: {e}" for p, e in failed.items())
                raise Exception(
                    f"Video rendered but EVERY delivery failed — {details[:600]}"
                )
            if failed:
                detail_lines = "\n".join(f"• {p}: {e}" for p, e in failed.items())
                msg = f"⚠️ Video posted, but some platforms failed:\n{detail_lines}"[:3900]
                print(msg)
                _alert_telegram(msg, session_id)

            print("\n" + "=" * 50)
            print("🎉 PIPELINE COMPLETED SUCCESSFULLY!")
            print(f"Session ID: {result.get('session_id')}")
            print("=" * 50 + "\n")

        # Record history only AFTER success (or in dry-run, where it stands in
        # for the render) — a failed render never burns the story, so the next
        # run can retry it: it never aired.
        if best is not None:
            try:
                record_topic_use(
                    PROCESSED_NEWS_FILE,
                    story_id=best.get("_hn_id"),
                    title=best.get("title", ""),
                    subject=(plan or {}).get("subject", ""),
                    session_id=session_id,
                )
                print(f"Recorded topic use in {PROCESSED_NEWS_FILE}.")
            except Exception as e:
                # The video already went out — the generic "no video was posted"
                # failure alert would lie. Send a precise note and exit cleanly.
                msg = (
                    "⚠️ Video posted OK but topic-history save failed — "
                    f"the next run may repeat this story: {e}"
                )
                print(msg)
                if not dry_run:
                    _alert_telegram(msg, session_id)

        # Collect performance metrics for earlier posts (feedback-loop data).
        # Failure must never fail the run — today's video already went out;
        # like the history save above, alert precisely instead.
        if not dry_run:
            try:
                summary = collect_ledger_metrics(session_id=session_id)
                print(f"Post-metrics collection: {summary}")
            except Exception as e:
                msg = f"⚠️ Video posted OK but metrics collection failed: {e}"
                print(msg)
                _alert_telegram(msg, session_id)
            # Monday's first run also reports last week's numbers (own
            # try/except inside — can never affect the run).
            _maybe_send_weekly_digest(session_id)

    except Exception as e:
        print(f"\n❌ FATAL ERROR: {e}")
        # Best-effort Telegram alert — you watch Telegram, not the Actions
        # dashboard, so a silent red X would go unnoticed for hours.
        _alert_telegram(
            f"❌ Scheduled video generation FAILED (no video was posted):\n{str(e)[:400]}",
            session_id,
        )
        # Exit with error code so GitHub Actions marks the run as Failed
        sys.exit(1)


if __name__ == "__main__":
    main()
