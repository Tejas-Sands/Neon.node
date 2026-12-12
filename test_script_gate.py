#!/usr/bin/env python3
"""
Script Insight Gate — Regression Tests
======================================
Locks the behaviour of the deterministic script vagueness gate
(_script_vagueness_reasons), the breakthrough-vs-advice topic scoring
(score_virality / _ADVICE_TITLE_RE), and the insight-arc prompt contracts.

WHY THIS FILE EXISTS
--------------------
Auto videos shipped with vague topics and generic "do this, do that" advice
content. The fix has three legs — advice-penalized topic scoring, an insight
arc in every script prompt, and a hard/soft script gate that re-asks and (on
auto channels) aborts rather than posting a platitude video. Like the caption
gate before it (test_caption_gate.py), the failure mode returns the moment the
checks are verified ad hoc instead of pinned — this file is the pin.

HARD reasons abort auto channels after all retries; SOFT reasons only trigger
a corrective re-ask. Every ACCEPT case below must therefore stay hard-clean —
a false hard-positive costs one of the day's posting slots.

Usage:
  python test_script_gate.py          # run all, exit 0/1
  python test_script_gate.py -v       # verbose: print reasons per case
"""

import copy
import inspect
import sys

import main

VERBOSE = "-v" in sys.argv


def scene(type_="split", title="", text="", subtitle="", voiceover="", **kw):
    s = {"type": type_, "title": title, "text": text, "subtitle": subtitle,
         "voiceover": voiceover, "searchQuery": "tech abstract", "durationInFrames": 150}
    s.update(kw)
    return s


# --- Scripts that must trip a HARD reason ------------------------------------
# name -> (script, source_prompt, topic_meta)
REJECT_HARD = {
    # Two platitude phrases, zero numbers anywhere -> H1.
    "platitude video": (
        {"scenes": [
            scene("hero", "THE AI SHIFT", "everything is different",
                  voiceover="AI is changing everything about how we work."),
            scene("split", "NEW TOOLS", "smarter workflows",
                  voiceover="These tools make your life easier every single day."),
            scene("split", "THE FUTURE", "it is coming",
                  voiceover="The workplace of tomorrow will look nothing like today."),
            scene("cta", "GET READY", "adapt now",
                  voiceover="The ones who adapt early will win."),
        ]}, "", None),

    # The short-arm failure mode, documented deliberately: the SAME 4-scene
    # shape with its figures removed and one platitude left in. number_scenes
    # drops to 0, so H1 escalates that single phrase to HARD. This is why the
    # LENGTH block in build_hn_news_prompt must keep telling the model that at
    # least TWO scenes carry a real figure — the fix is upstream in the prompt,
    # never a weakening of H1.
    "short script that lost its numbers": (
        {"scenes": [
            scene("hero", "CLOUDFLARE EDGE CACHE", "faster cold starts",
                  voiceover="Cloudflare's edge cache just made cold starts dramatically quicker."),
            scene("split", "HOW IT WORKS", "workers stay resident",
                  voiceover="It keeps compiled workers resident instead of rebuilding them each request."),
            scene("split", "WHY NOW", "the shift is here",
                  voiceover="This will change everything about how teams ship at the edge."),
            scene("split", "WHO IT HITS", "every workers API",
                  voiceover="Every API running on workers gets that speedup without a redeploy."),
        ]}, "", {"subject": "Cloudflare edge cache"}),

    # >=50% imperative mid scenes + no subject + no numbers -> H3.
    "generic productivity advice": (
        {"scenes": [
            scene("hero", "DEEP WORK", "your focus is broken",
                  voiceover="Your workday is quietly falling apart."),
            scene("split", "BLOCK IT", "calendar first",
                  voiceover="Start time-blocking your calendar every single morning."),
            scene("split", "ONE THING", "no context switching",
                  voiceover="Stop multitasking — batch similar work together instead."),
            scene("split", "PROTECT IT", "guard the hours",
                  voiceover="Remember to guard your focus and take real breaks."),
            scene("cta", "OWN YOUR DAY", "focus wins",
                  voiceover="Win the morning and the day follows."),
        ]}, "", None),

    # Known subject never named in the hook -> H2.
    "subject never named in hook": (
        {"scenes": [
            scene("hero", "MODEL LEAK", "the weights are out",
                  voiceover="A huge AI model just leaked overnight."),
            scene("metric", "SIZE", "671B parameters",
                  voiceover="The leaked checkpoint weighs in at six hundred seventy one billion parameters."),
            scene("split", "WHY IT MATTERS", "open weights",
                  voiceover="Anyone can now fine-tune it locally without a license."),
        ]}, "", {"subject": "DeepSeek V4"}),

    # Single platitude hit in a numbers-free script -> H1 (single-hit rule).
    "one game-changer, zero numbers": (
        {"scenes": [
            scene("hero", "TINY COMPILER", "embedded first",
                  voiceover="This tiny compiler is a game changer for embedded work."),
            scene("split", "SMALL FOOTPRINT", "fits anywhere",
                  voiceover="It compiles straight to bare metal with no runtime attached."),
            scene("split", "WHO NEEDS IT", "firmware teams",
                  voiceover="Firmware teams get modern tooling on ancient chips."),
        ]}, "", None),
}

# --- Scripts that must stay HARD-clean ---------------------------------------
# name -> (script, source_prompt, topic_meta, allow_soft)
ACCEPT = {
    # Concrete tech story modeled on few-shot Example 1.
    "concrete tech script": (
        {"scenes": [
            scene("hero", "MEET HYPERAPI", "20ms, not 200ms", "your gateway is the bottleneck",
                  voiceover="Your gateway is the bottleneck — HyperAPI just cut latency tenfold."),
            scene("comparison", "THE DIFFERENCE", "200ms", secondaryText="20ms",
                  voiceover="Where old gateways burn two hundred milliseconds per request, it answers in twenty."),
            scene("list", "ZERO SETUP TAX", "Auto-scaling|Edge cache|Zero-config SSL",
                  voiceover="None of it needs configuring — scaling, caching and certificates switch on at deploy."),
            scene("cta", "PUT IT IN FRONT", "free tier, no card",
                  voiceover="Drop it in front of your API today — the free tier needs no credit card."),
        ]}, "", {"subject": "HyperAPI"}, False),

    # Policy story with no stats: concrete and numberless must still ship.
    "no-stats policy story": (
        {"scenes": [
            scene("hero", "THE BAN IS LAW", "real-time face scans", "public spaces",
                  voiceover="The EU AI Act now bans real-time face scanning in public spaces."),
            scene("split", "WHAT CHANGED", "biometric surveillance",
                  voiceover="Live biometric surveillance by police now needs a court order per deployment."),
            scene("split", "WHO IT HITS", "vendors first",
                  voiceover="Vendors selling scanning systems in Europe must recertify under the act."),
            scene("split", "WHY IT MATTERS", "precedent set",
                  voiceover="If you sell scanning systems in Europe, this is the first outright AI-category ban."),
        ]}, "The EU AI Act entered into force with a ban on real-time biometric identification.",
        {"subject": "EU AI Act"}, False),

    # Spelled-out numbers count as numbers (few-shot voiceover convention).
    "spelled-numbers-only script": (
        {"scenes": [
            scene("hero", "THE SALT BATTERY", "no lithium inside",
                  voiceover="A battery built on table-salt chemistry just survived three thousand charges."),
            scene("split", "HOW IT SURVIVES", "sodium swaps in",
                  voiceover="Its electrode keeps sodium ions from cracking the structure as they cycle."),
            scene("split", "THE RETENTION", "capacity holds",
                  voiceover="It kept ninety two percent of its capacity across the whole endurance test."),
            scene("split", "WHY IT MATTERS", "grid storage first",
                  voiceover="Cheap cells that refuse to die are exactly what your solar farm needs at night."),
        ]}, "", None, False),

    # A subject-specific imperative CTA is exempt from the advice check.
    "imperative cta": (
        {"scenes": [
            scene("hero", "STOP SCROLLING", "agents shipped",
                  voiceover="Eight background agents — Cursor just put them in your repository."),
            scene("metric", "PARALLEL RUNS", "8 at once",
                  voiceover="It runs eight isolated agents in parallel on one repository."),
            scene("split", "HOW IT WORKS", "worktree per agent",
                  voiceover="Each agent gets its own checkout, so edits never collide."),
            scene("cta", "TRY IT", "on your own repo",
                  voiceover="Try it on your own repo today and watch the queue drain."),
        ]}, "", {"subject": "Cursor"}, False),

    # A single stray platitude in an otherwise number-rich script downgrades
    # to SOFT — a re-ask, never an abort.
    "single platitude with numbers is soft": (
        {"scenes": [
            scene("hero", "POSTGRES 18", "3x faster upserts",
                  voiceover="Postgres eighteen makes upserts three times faster out of the box."),
            scene("split", "THE MECHANISM", "btree fastpath",
                  voiceover="A new btree fastpath skips the second index descent — a real game changer."),
            scene("metric", "THE NUMBER", "3x",
                  voiceover="Benchmarks show writes finishing in a third of the time."),
        ]}, "", {"subject": "Postgres 18"}, True),

    # THE SHORT-ARM PIN. facts-explainer runs a 20-30s band = 4-5 scenes at
    # ~47 words total. Fewer scenes means fewer places to carry a figure, and
    # H1 escalates a SINGLE stray platitude to HARD the moment number_scenes
    # hits 0 — which on an auto channel with no pack rebuild raises and SKIPS
    # THE POSTING SLOT. A well-formed short script must be hard-clean, or the
    # short arm silently costs posts instead of measuring anything.
    "short-arm 4-scene script": (
        {"scenes": [
            scene("hero", "CLOUDFLARE EDGE CACHE", "9ms cold starts",
                  voiceover="Cloudflare's edge cache just cut cold-start latency to nine milliseconds."),
            scene("split", "HOW IT WORKS", "workers stay resident",
                  voiceover="It keeps compiled workers resident in memory instead of rebuilding them on every request."),
            scene("metric", "THE DROP", "200ms to 9ms",
                  voiceover="That takes cold starts from two hundred milliseconds down to nine."),
            scene("split", "WHO IT HITS", "every workers API",
                  voiceover="If your API runs on workers, it gets that speedup without a single redeploy."),
        ]}, "Cloudflare shipped an edge cache cutting cold starts from 200ms to 9ms "
            "by keeping compiled workers resident.",
        {"subject": "Cloudflare edge cache"}, False),
}


def run_gate_cases():
    failures = []
    for name, (script, src, meta) in REJECT_HARD.items():
        before = copy.deepcopy(script)
        hard, soft = main._script_vagueness_reasons(script, src, meta)
        if VERBOSE:
            print(f"[REJECT] {name}: hard={hard} soft={soft}")
        if not hard:
            failures.append(f"REJECT '{name}': expected a HARD reason, got none (soft={soft})")
        if script != before:
            failures.append(f"REJECT '{name}': gate MUTATED the script")
    for name, (script, src, meta, allow_soft) in ACCEPT.items():
        before = copy.deepcopy(script)
        hard, soft = main._script_vagueness_reasons(script, src, meta)
        if VERBOSE:
            print(f"[ACCEPT] {name}: hard={hard} soft={soft}")
        if hard:
            failures.append(f"ACCEPT '{name}': unexpected HARD reason(s): {hard}")
        if not allow_soft and soft:
            failures.append(f"ACCEPT '{name}': unexpected SOFT reason(s): {soft}")
        if allow_soft and not soft:
            failures.append(f"ACCEPT '{name}': expected a SOFT reason, got none")
        if script != before:
            failures.append(f"ACCEPT '{name}': gate MUTATED the script")
    return failures


def run_scorer_cases():
    failures = []

    def cand(title):
        return {"title": title, "meta": "", "engagement": 100, "comments": 50, "age_hours": 5.0}

    news = main.score_virality(cand("OpenAI releases GPT-6 with 10x context window"))
    listicle = main.score_virality(cand("10 VS Code tips to boost your productivity"))
    if not news > listicle:
        failures.append(f"scorer: breakthrough title ({news:.2f}) must outrank listicle ({listicle:.2f})")

    # Regression pin for the ask-hn multiplier bug: 1.2 used to BOOST Ask HN.
    base = main.score_virality(cand("Is AI killing the developer job market?"))
    askhn = main.score_virality(cand("Ask HN: Is AI killing the developer job market?"))
    if not askhn < base:
        failures.append(f"scorer: 'Ask HN:' prefix must LOWER the score (base={base:.2f}, askhn={askhn:.2f})")

    # The flat advice penalty must catch kw==0 listicles VIRAL_NEGATIVES can't.
    for t in ("10 productivity tips for remote developers",
              "How to structure your Go project",
              "Why you should quit VS Code",
              "Ask HN: favorite hardware?",
              "Thoughts on microservices"):
        if not main._ADVICE_TITLE_RE.search(t):
            failures.append(f"_ADVICE_TITLE_RE must match advice title: {t!r}")
    for t in ("OpenAI releases 3 new tools for agents",
              "Zig 0.14 released",
              "How we cut S3 costs by 90%",
              "Postgres 17 ships builtin sharding"):
        if main._ADVICE_TITLE_RE.search(t):
            failures.append(f"_ADVICE_TITLE_RE must NOT match news title: {t!r}")

    for mult in main.VIRAL_NEGATIVES.values():
        if mult >= 1.0:
            failures.append("VIRAL_NEGATIVES must all be < 1.0 (multipliers; >=1.0 is a boost)")
            break

    # Keyword attribution feeds topic ranking, captions and the performance
    # learner. Substring matches used to turn Fastmail into AI, software into
    # war, and ProvenMetal into Meta — three real production-ledger failures.
    false_positive_cases = {
        "Fastmail offers EU data region": {"ai"},
        "Software rendering in 500 lines of C++": {"war"},
        "Launch HN: ProvenMetal makes circuit boards": {"meta"},
        "Kill the cookie banner": {"ban"},
    }
    for title, forbidden in false_positive_cases.items():
        got = set(main._extract_topic_keywords(title))
        leaked = got & forbidden
        if leaked:
            failures.append(f"keyword matcher false-positive for {title!r}: {sorted(leaked)}")

    true_positive_cases = {
        "OpenAI releases GPT-6": {"ai", "openai", "gpt", "releas"},
        "AI agents find a vulnerability": {"ai", "agent", "vulnerab"},
        "Google launches an open-source model": {"google", "launch", "open-sourc", "model"},
    }
    for title, required in true_positive_cases.items():
        got = set(main._extract_topic_keywords(title))
        missing = required - got
        if missing:
            failures.append(f"keyword matcher missed {title!r}: {sorted(missing)}")

    if main.score_virality(cand("Fastmail offers EU data region")) != \
            main.score_virality(cand("Postmark offers EU data region")):
        failures.append("score_virality still gives Fastmail a false AI boost")

    previous_stats = main.get_feedback_stats
    main.get_feedback_stats = lambda: {"keywords": {"ai": {"m": 2.0, "n": 3}}}
    try:
        if main._feedback_keyword_bonus("Fastmail offers EU data region") != 0.0:
            failures.append("feedback learner still treats Fastmail as AI")
        if main._feedback_keyword_bonus("OpenAI releases GPT-6") <= 0.0:
            failures.append("feedback learner no longer recognizes OpenAI as AI")
    finally:
        main.get_feedback_stats = previous_stats
    return failures


def run_prompt_pins():
    failures = []
    if "INSIGHT, NOT INSTRUCTIONS" not in main.SYSTEM_PROMPT:
        failures.append("SYSTEM_PROMPT lost rule 14c (INSIGHT, NOT INSTRUCTIONS)")
    news_prompt = main.build_hn_news_prompt("t", "body", seed=1)
    if "HOW it actually works" not in news_prompt:
        failures.append("build_hn_news_prompt lost the insight-arc contract")
    if any("This changes everything" in p for p in main.HOOK_PATTERNS):
        failures.append("HOOK_PATTERNS teaches the banned 'This changes everything' template again")
    # No hook template may teach a phrase the platitude gate would then reject:
    # a pattern that trips _PLATITUDE_RES burns retries on every video it's
    # drawn for.
    for p in main.HOOK_PATTERNS:
        for rx in main._PLATITUDE_RES:
            if rx.search(p):
                failures.append(f"HOOK_PATTERNS entry matches platitude regex {rx.pattern!r}: {p!r}")
    hook_families = {p.split(":", 1)[0] for p in main.HOOK_PATTERNS}
    approved_families = {"SHOCK-STAT", "BROKEN-ASSUMPTION", "STAKES-REVEAL"}
    if hook_families != approved_families:
        failures.append(
            f"hook chooser must use only the three grounded families; got {sorted(hook_families)}")

    previous_patterns = main.HOOK_PATTERNS
    previous_epoch = main.current_style_epoch
    main.HOOK_PATTERNS = ["A: one", "B: two", "C: three"]
    main.current_style_epoch = lambda: 1
    try:
        try:
            epoch_options = main._epoch_hook_options()
        except ValueError as exc:
            failures.append(f"epoch hook weighting crashes with a three-family pool: {exc}")
        else:
            if set(epoch_options) != set(main.HOOK_PATTERNS):
                failures.append("epoch hook weighting invented an option outside the configured pool")
    finally:
        main.HOOK_PATTERNS = previous_patterns
        main.current_style_epoch = previous_epoch
    if "Plant ONE specific open loop" not in news_prompt:
        failures.append("build_hn_news_prompt lost the scene-1 open-loop instruction")
    if "closing the open loop planted in scene 1" not in news_prompt:
        failures.append("build_hn_news_prompt's conclusion no longer resolves the scene-1 open loop")
    viral = main.build_viral_topic_prompt({
        "subject": "SaltCell", "angle": "a", "hook": "h",
        "insight": "grid storage gets cheaper", "facts": [], "format": "news"})
    if "WHY IT MATTERS" not in viral or "grid storage gets cheaper" not in viral:
        failures.append("build_viral_topic_prompt drops the insight payoff bullet")
    ranker_src = inspect.getsource(main._llm_rank_and_angle)
    if "explainer|hot-take|news|comparison" not in ranker_src or "news|listicle" in ranker_src:
        failures.append("_llm_rank_and_angle re-offers the 'listicle' format in its JSON schema")
    return failures


def run_retention_cases():
    failures = []

    base = {"scenes": [
        scene("hero", "POSTGRES 18", "UPDATES RUN 3X FASTER",
              voiceover="Postgres eighteen just made your busiest updates three times faster."),
        scene("split", "THE MECHANISM", "ONE LESS INDEX WALK",
              voiceover="Its new btree path skips a second index descent on every conflict."),
        scene("metric", "THE RESULT", "3X FASTER",
              voiceover="That removes one full tree walk from each conflicting write."),
        scene("cta", "YOUR TAKEAWAY", "UPGRADES CUT WRITE COST",
              voiceover="For your write-heavy service, the upgrade removes work from every upsert.",
              ctaText="READ THE NOTES"),
    ]}

    windup = copy.deepcopy(base)
    windup["scenes"][0]["voiceover"] = (
        "Today we're looking at Postgres eighteen making your updates three times faster.")
    hard, _ = main._script_vagueness_reasons(
        windup, topic_meta={"subject": "Postgres 18"})
    if not any("wind-up" in reason for reason in hard):
        failures.append(f"retention gate accepted a wind-up hook: {hard}")

    long_hook = copy.deepcopy(base)
    long_hook["scenes"][0]["voiceover"] = (
        "Three times faster writes just landed in Postgres eighteen, and your busiest database gets the payoff immediately.")
    hard, _ = main._script_vagueness_reasons(
        long_hook, topic_meta={"subject": "Postgres 18"})
    if not any("hook voiceover" in reason for reason in hard):
        failures.append(f"retention gate accepted a hook over 12 words: {hard}")

    no_viewer = copy.deepcopy(base)
    for item in no_viewer["scenes"]:
        item["voiceover"] = item["voiceover"].replace("your", "the")
    _, soft = main._script_vagueness_reasons(
        no_viewer, topic_meta={"subject": "Postgres 18"})
    if not any("viewer" in reason for reason in soft):
        failures.append(f"retention gate accepted narration that never addresses the viewer: {soft}")

    unreadable = copy.deepcopy(base)
    unreadable["scenes"][0]["title"] = "POSTGRES EIGHTEEN QUIETLY CHANGES ALL DATABASE WRITES"
    unreadable["scenes"][0]["text"] = "YOUR BUSIEST DATABASE UPDATES NOW RUN THREE TIMES FASTER"
    hard, _ = main._script_vagueness_reasons(
        unreadable, topic_meta={"subject": "Postgres 18"})
    if sum("hook on-screen" in reason for reason in hard) != 2:
        failures.append(f"retention gate missed hook title/text scan limits: {hard}")

    rewardless = copy.deepcopy(base)
    rewardless["scenes"][-1]["voiceover"] = "Follow Neon Node for more tech videos."
    rewardless["scenes"][-1]["ctaText"] = "FOLLOW"
    _, soft = main._script_vagueness_reasons(
        rewardless, topic_meta={"subject": "Postgres 18"})
    if not any("payoff" in reason for reason in soft):
        failures.append(f"retention gate accepted a rewardless closing voiceover: {soft}")
    if not any("CTA button" in reason for reason in soft):
        failures.append(f"retention gate accepted a generic FOLLOW button: {soft}")

    before = copy.deepcopy(base)
    hard, soft = main._script_vagueness_reasons(
        base, topic_meta={"subject": "Postgres 18"})
    if hard or soft:
        failures.append(f"retention gate rejected a clean script: hard={hard}, soft={soft}")
    if base != before:
        failures.append("retention gate mutated the script")

    return failures


def run_hook_pull_cases():
    """S6: an abstract opening line earns a SOFT re-ask; real hooks do not.

    Pinned after run gh-2b61ca shipped a paper-abstract sentence as its hook.
    Soft only: it must never cost a posting slot, and brief packs (whose
    scene 1 is a contract) are exempt.
    """
    failures = []
    flat = [
        "Removing hidden vision-language model backdoors instantly changes how we secure multimodal systems.",
        "TrojanMaxxing removes hidden VLM backdoors using weight-space programming.",
    ]
    pulls = [
        "The EU AI Act now bans real-time face scanning in public spaces.",
        "A password of 123456 exposed Danish ID numbers.",
        "Your phone can now check a text for scams.",
        "Why did solar just pass nuclear power worldwide?",
    ]

    def soft_for(vo, pack=None):
        script = {"scenes": [
            scene("hero", "THE STORY", "what happened", voiceover=vo),
            scene("split", "HOW", "the detail", voiceover="It took three days and two engineers to ship."),
            scene("cta", "PAYOFF", "the result", voiceover="That cut the bill by forty percent."),
        ]}
        hard, soft = main._script_vagueness_reasons(script, "", None, format_pack=pack)
        return hard, [r for r in soft if "not a hook" in r]

    for vo in flat:
        hard, soft = soft_for(vo)
        if not soft:
            failures.append(f"S6 missed an abstract hook: {vo!r}")
        if any("hook" in h and "abstract" in h for h in hard):
            failures.append(f"S6 must stay SOFT, got a hard reason for: {vo!r}")
        if soft_for(vo, "facts-explainer")[1] == []:
            failures.append(f"S6 must also cover facts-explainer: {vo!r}")
        for pack in ("quiz-reveal", "data-rankings", "people-types"):
            if soft_for(vo, pack)[1]:
                failures.append(f"S6 must not judge the {pack} scene-1 contract")
    for vo in pulls:
        if soft_for(vo)[1]:
            failures.append(f"S6 flagged a real hook: {vo!r}")
    if "Do NOT restate the headline" not in inspect.getsource(main.build_hn_news_prompt):
        failures.append("build_hn_news_prompt's hook line asks for the headline again")
    return failures


def run_bare_title_cases():
    """S7: a motion hook whose big title is a bare name earns a SOFT re-ask.

    Pinned after run 48974462424 put "MATIC DROID" on the cover and the claim
    in the small line. Soft only, motion-explainer only; a digit never trips.
    """
    failures = []
    meta = {"subject": "Matic Droid robot vacuum", "title": "Matic Droid robot vacuum gets arms"}

    def s7(title, pack="motion-explainer"):
        script = {"scenes": [
            scene("hero", title, "Matic Droid", voiceover="This robot vacuum grows two arms to pick up socks."),
            scene("split", "HOW", "the detail", voiceover="It took three days and two engineers to ship."),
            scene("cta", "PAYOFF", "the result", voiceover="That cut the bill by forty percent."),
        ]}
        hard, soft = main._script_vagueness_reasons(script, "", meta, format_pack=pack)
        return hard, [r for r in soft if "bare name" in r]

    for title in ("MATIC DROID", "Matic Droid Robot Vacuum", "Droid"):
        hard, soft = s7(title)
        if not soft:
            failures.append(f"S7 missed a bare-name title: {title!r}")
        if any("bare name" in h for h in hard):
            failures.append(f"S7 must stay SOFT: {title!r}")
        for pack in (None, "facts-explainer", "quiz-reveal", "data-rankings", "people-types"):
            if s7(title, pack)[1]:
                failures.append(f"S7 must only judge motion-explainer, fired for {pack}")
    for title in ("Robot vacuums now grow arms", "Coffee machine used 1TB", "Apple Erased The Off Switch",
                  "Matic Droid 2", ""):
        if s7(title)[1]:
            failures.append(f"S7 flagged a claim title: {title!r}")
    for p in main.MOTION_HOOK_PATTERNS:
        for rx in main._PLATITUDE_RES:
            if rx.search(p):
                failures.append(f"MOTION_HOOK_PATTERNS entry matches platitude regex {rx.pattern!r}: {p!r}")
    families = {p.split(":", 1)[0] for p in main.MOTION_HOOK_PATTERNS}
    if families != {"SPECIFIC-GAP", "SHOCK-STAT", "BROKEN-ASSUMPTION", "STAKES-REVEAL"}:
        failures.append(f"motion hook families drifted: {sorted(families)}")
    planner = inspect.getsource(main.plan_story_angle)
    if "a CLAIM" not in planner or "Lead with the concrete named thing" in planner:
        failures.append("plan_story_angle's cover line asks for a name again instead of a claim")
    return failures


def main_():
    failures = (run_gate_cases() + run_scorer_cases() + run_prompt_pins()
                + run_retention_cases() + run_hook_pull_cases() + run_bare_title_cases())
    total = len(REJECT_HARD) + len(ACCEPT)
    if failures:
        print(f"\nFAIL — {len(failures)} problem(s):")
        for f in failures:
            print(f"  ✗ {f}")
        sys.exit(1)
    print(f"OK — {total} gate cases + retention + scorer + prompt pins all green.")
    sys.exit(0)


if __name__ == "__main__":
    main_()
