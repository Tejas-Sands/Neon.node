"""People-types pack, send closer, series label and winner remakes.

Run: python3 test_people_types.py   (exit 1 on any failure)
"""
import os
import random
import sys

os.environ.setdefault("ENABLE_SCRIPT_GATE", "true")

import format_packs
import people_types as pt
import remakes
import main

FAILS = []


def check(name, cond, detail=""):
    if cond:
        print(f"  ok   {name}")
    else:
        FAILS.append(name)
        print(f"  FAIL {name} {detail}")


print("== people-types: curated pool budgets ==")
pairs = pt.all_pairs()
check("pool is large enough to run for years", len(pairs) >= 100, str(len(pairs)))
check("excluded pairs never offered", not (set(pairs) & set(pt._EXCLUDED)))
# The opening has 4 s. The channel voice took 4.5-5.3 s over the old 12-word
# line, and 3.8 s over "A rare mix: thoughtful and relentlessly sarcastic."
worst_hook = max(len(pt.build_people_brief(*p)["hook_vo"].split()) for p in pairs)
check("every hook voiceover <= 4 words, so it fits the 4 s opening", worst_hook <= 4, str(worst_hook))
check("every type name <= 4 words",
      all(len(pt.build_people_brief(*p)["type_name"].split()) <= 4 for p in pairs))
check("every hook text <= 8 words",
      all(len(pt.build_people_brief(*p)["hook_text"].split()) <= 8 for p in pairs))
check("unknown / excluded pair -> None",
      pt.build_people_brief("nope", "late") is None
      and pt.build_people_brief("organized", "chaotic") is None)

print("== people-types: every episode clears the script gate ==")
bad = []
for p in pairs:
    brief = pt.build_people_brief(*p)
    script = {"scenes": pt.people_scenes(brief)}
    hard, soft = main._script_vagueness_reasons(
        script, source_prompt="", topic_meta=pt.people_topic_meta(brief),
        format_pack=pt.PEOPLE_PACK)
    if hard:
        bad.append((p, hard))
check("no hard gate reason on any curated episode", not bad, str(bad[:2]))

print("== people-types: the length repair never rewrites hand-written copy ==")
asked = []
real_llm, main.query_llm_with_failover = main.query_llm_with_failover, lambda **kw: asked.append(kw) or "{}"
brief = pt.build_people_brief("calm", "late")
scenes = pt.people_scenes(brief)
try:
    main._revise_retention_copy(scenes, {0: 3}, "", "people-test", pt.PEOPLE_PACK, brief=brief)
    reason = "accepted"
except Exception as error:
    reason = f"{type(error).__name__}: {error}"
main.query_llm_with_failover = real_llm
check("no model is asked", not asked)
check("it says why", reason.startswith("RetentionError") and "hand-written" in reason, reason)
check("the copy is untouched", scenes == pt.people_scenes(brief))

print("== people-types: no fabrication surface ==")
import re
blob = " ".join(
    " ".join(str(s.get(k) or "") for k in ("title", "text", "voiceover", "ctaText"))
    for p in pairs for s in pt.people_scenes(pt.build_people_brief(*p)))
blob = " ".join(blob.split())
check("no digits presented as fact anywhere in the pool", not re.search(r"\d", blob))
check("no quotes attributed to anyone", '"' not in blob and "said" not in blob.lower())
scrubbed = main._scrub_fabricated_people(blob, "", "test", "people_pool")
check("fabrication scrub leaves the whole pool untouched", scrubbed == blob)

print("== people-types: on-screen labels never restate the narration ==")
dup = []
for p in pairs:
    for s in pt.people_scenes(pt.build_people_brief(*p)):
        txt, vo = str(s.get("text") or "").lower().strip(" ."), str(s.get("voiceover") or "").lower()
        if txt and txt in vo:
            dup.append((p, txt))
check("no label is a verbatim slice of its voiceover", not dup, str(dup[:2]))

print("== people-types: pair picking ==")
rnd = random.Random(7)
used = []
seen = set()
for _ in range(len(pairs)):
    pick = pt.pick_pair(rnd, used)
    seen.add(pick)
    used.append(pick)
check("never repeats a pair until the pool is exhausted", len(seen) == len(pairs))
check("exhausted pool still returns a pair", pt.pick_pair(rnd, used) in pairs)
kept = {pt.pick_pair(random.Random(i), [("calm", "late")], keep_virtue="calm") for i in range(40)}
check("keep_virtue holds the trait and swaps the partner",
      all(v == "calm" for v, _ in kept) and ("calm", "late") not in kept)
check("same seed -> same pick", pt.pick_pair(random.Random(3), []) == pt.pick_pair(random.Random(3), []))
check("ledger pairs read back",
      pt.used_pairs_from_ledger([{"topic": {"people": {"virtue": "calm", "flaw": "late"}}},
                                 {"topic": {"title": "news"}}, {}]) == [("calm", "late")])

print("== people-types: registry + post-processor ==")
cfg = format_packs.resolve_pack(pt.PEOPLE_PACK)
check("pack registered with a brief (rebuild always available)", cfg["brief"] == "people")
check("pack ends without an outro card", cfg["outro"] is False and cfg["loop_ending"] is True)
brief = pt.build_people_brief("frugal", "impulsive")
draft = {"scenes": [{"type": "hero", "text": "model wrote something else", "voiceover": "x"}]}
main.apply_pack_postprocess(draft, cfg, brief, "test")
check("post-processor installs the curated scenes verbatim", draft["scenes"] == pt.people_scenes(brief))
check("closer carries the send ask and no follow ask",
      "send" in draft["scenes"][-1]["voiceover"].lower()
      and not re.search(r"follow|subscribe", " ".join(str(v) for s in draft["scenes"] for v in s.values()), re.I))
prompt = format_packs.build_pack_prompt(pt.PEOPLE_PACK, brief["type_name"], brief)
check("pack prompt carries every spoken line",
      all(brief[k] in prompt for k in ("hook_vo", "virtue_vo", "flaw_vo", "compare_vo", "closer_vo")))

print("== send closer on news prompts ==")
base = main.build_hn_news_prompt("Example phone ships", "Body text.", seed=11, outro_appended=True)
same = main.build_hn_news_prompt("Example phone ships", "Body text.", seed=11, outro_appended=True, share_ask=False)
on = main.build_hn_news_prompt("Example phone ships", "Body text.", seed=11, outro_appended=True, share_ask=True)
check("share_ask=False is byte-identical to the default", base == same)
check("share_ask=True adds exactly one send instruction", on != base and on.count("send this to a specific kind of person") == 1)
check("send line is ordered after the payoff", "AFTER the payoff" in on)
loop_on = main.build_hn_news_prompt("Example phone ships", "Body text.", seed=11,
                                    outro_appended=True, ending="no-ask", share_ask=True)
check("loop ending no longer claims the payoff is the last line", "ENDS the instant this line lands" not in loop_on)
check("loop ending still bans a follow ask", "no follow/subscribe ask" in loop_on)

print("== send line never costs the closer its time budget ==")
c = {"voiceover": "The lab ships it next month. Send this to the friend still on that phone."}
check("short closer keeps its send line", main.trim_share_line(c) is False and "Send this" in c["voiceover"])
long_payoff = "The lab says its robots now run every experiment overnight and report results by morning, which no rival has matched."
c = {"voiceover": long_payoff + " Send this to the friend still tracking lab automation."}
check("over-budget closer drops ONLY the send sentence",
      main.trim_share_line(c) is True and c["voiceover"] == long_payoff)
c = {"voiceover": long_payoff + " It changes how drugs get tested for everyone watching this today."}
check("a long closer without a send line is left alone", main.trim_share_line(c) is False)
c = {"voiceover": "Send this to the one friend who still refuses to update anything on their phone ever again no matter what."}
check("a closer that is only a send sentence is never emptied", main.trim_share_line(c) is False and c["voiceover"])
check("every people-types closer is inside the budget",
      len(pt.CLOSER_VO.split()) <= main.SHARE_CLOSER_MAX_WORDS)

print("== series label ==")
check("people pack uses its own label",
      main.series_label_for(pt.PEOPLE_PACK, brief, None) == pt.SERIES_LABEL)
check("no topic -> no chip", main.series_label_for("legacy-news", None, None) == "")
check("unclassified topic -> no chip (never invents a series)",
      main.series_label_for("legacy-news", None, {"title": "Quarterly funding round closes"}) == "")
os.environ["GROWTH_STRATEGY"] = "everyday-v1"
check("everyday pillar maps to its series",
      main.series_label_for("legacy-news", None, {"title": "New phishing scam targets Gmail users"}) == "STAY SAFE")
os.environ.pop("GROWTH_STRATEGY", None)

print("== winner remakes ==")
NOW = 2_000_000_000
H = 3600


def entry(session, age_h, views, **topic):
    t = {"title": f"story {session}", "url": f"https://example.com/{session}"}
    t.update(topic)
    return {"session": session, "ts": NOW - age_h * H, "topic": t, "_v": views}


views_of = lambda e: e.get("_v")
quiet = [entry(f"q{i}", 300 + i, 10) for i in range(8)]
check("no measured history -> no remake",
      remakes.find_remake_candidate([entry("a", 120, 500)], NOW, views_of) is None)
check("low-reach account stays dormant (absolute floor)",
      remakes.find_remake_candidate(quiet + [entry("w", 120, 60)], NOW, views_of) is None)
hit = remakes.find_remake_candidate(quiet + [entry("w", 120, 400)], NOW, views_of)
check("clear winner in the 4-7 day window is picked", hit is not None and hit["entry"]["session"] == "w")
check("too fresh (<4 days) is not remade",
      remakes.find_remake_candidate(quiet + [entry("w", 48, 400)], NOW, views_of) is None)
check("too old (>7 days) is not remade",
      remakes.find_remake_candidate(quiet + [entry("w", 200, 400)], NOW, views_of) is None)
done = quiet + [entry("w", 120, 400), entry("r", 2, None, remake_of="w")]
check("a winner is remade once only", remakes.find_remake_candidate(done, NOW, views_of) is None)
check("a remake is never itself remade",
      remakes.find_remake_candidate(quiet + [entry("r", 120, 400, remake_of="x")], NOW, views_of) is None)
check("news winner without an article url is skipped",
      remakes.find_remake_candidate(quiet + [entry("w", 120, 400, url="")], NOW, views_of) is None)
people_hit = remakes.find_remake_candidate(
    quiet + [entry("p", 120, 400, url="", people={"virtue": "calm", "flaw": "late"})], NOW, views_of)
check("people winner needs no url", people_hit is not None)
big = [entry(f"b{i}", 300 + i, 300) for i in range(8)]
check("threshold scales with the median (2x of 300 beats the floor)",
      remakes.find_remake_candidate(big + [entry("w", 120, 400)], NOW, views_of) is None
      and remakes.find_remake_candidate(big + [entry("w", 120, 700)], NOW, views_of) is not None)
cand = remakes.remake_story_candidate(hit["entry"])
check("remake candidate is flagged and carries its article",
      cand["_remake"] is True and cand["url"].endswith("/w") and cand["_hn_id"] is None)

print("== trial reels flag (frozen posting path, additive) ==")
for k in ("IG_TRIAL_REELS", "IG_TRIAL_GRADUATION"):
    os.environ.pop(k, None)
check("flag unset -> no trial_params (posting path unchanged)", main._ig_trial_params() is None)
os.environ["IG_TRIAL_REELS"] = "false"
check("flag false -> no trial_params", main._ig_trial_params() is None)
os.environ["IG_TRIAL_REELS"] = "true"
check("flag on -> auto-graduating trial by default",
      main._ig_trial_params() == '{"graduation_strategy":"SS_PERFORMANCE"}')
os.environ["IG_TRIAL_GRADUATION"] = "manual"
check("MANUAL accepted, case-insensitive",
      main._ig_trial_params() == '{"graduation_strategy":"MANUAL"}')
os.environ["IG_TRIAL_GRADUATION"] = "whatever"
check("unknown strategy falls back, never sent raw",
      main._ig_trial_params() == '{"graduation_strategy":"SS_PERFORMANCE"}')
for k in ("IG_TRIAL_REELS", "IG_TRIAL_GRADUATION"):
    os.environ.pop(k, None)

print("== posting container: AI label (every reel has an AI voice) ==")
# Instagram stopped recommending unlabeled realistic AI audio on 2026-12-02.
# curl is replaced, so nothing here can reach Instagram.
from types import SimpleNamespace
from unittest.mock import patch
sent = []


def refuse(cmd, **kwargs):
    sent.append([cmd[i + 1] for i, part in enumerate(cmd) if part == "-F"])
    return SimpleNamespace(returncode=0, stdout='{"error": {"message": "test refusal"}}', stderr="")


with patch("subprocess.run", side_effect=refuse), patch("time.sleep"):
    try:
        main.post_to_instagram_official("https://example.com/v.mp4", "Caption.", "123", "token")
    except Exception as error:
        check("the test refusal ends the post", "after 3 attempts" in str(error), str(error))
label = "is_ai_generated=true"
check("the label is sent, and kept for the first retry",
      [label in form for form in sent[:2]] == [True, True], str(sent[:1]))
check("the last try drops it, so a label can never cost the slot",
      len(sent) == 3 and label not in sent[2])
check("nothing else in the request changes",
      all([f for f in form if f != label] == ["media_type=REELS", "caption=Caption.", "share_to_feed=true",
          "access_token=token", "video_url=https://example.com/v.mp4"] for form in sent), str(sent[:1]))

print("== stuck uploads: Instagram never finishes processing (2 of 39 in Dec 2026) ==")
import json
import tempfile


def fake_instagram(stuck, final="FINISHED", refuse_label=False):
    """Post a small local file to a pretend Instagram whose first `stuck` uploads never finish."""
    log = SimpleNamespace(forms=[], uploads=[], polls=[], published=[], notes=[], error=None, media=None)

    def curl(cmd, **kwargs):
        url, reply = cmd[-1], {}
        form = [cmd[i + 1] for i, part in enumerate(cmd) if part == "-F"]
        if url.endswith("/sendMessage"):
            log.notes.append(next(part for part in cmd if part.startswith("text=")))
            reply = {"ok": True}
        elif url.endswith("/media") and refuse_label and label in form:
            reply = {"error": {"message": "label refused"}}
        elif url.endswith("/media"):
            log.forms.append(form)
            reply = {"id": f"c{len(log.forms)}", "uri": f"https://rupload.test/c{len(log.forms)}"}
        elif url.startswith("https://rupload.test/"):
            log.uploads.append(url[-2:])
            reply = {"success": True}
        elif url.endswith("/media_publish"):
            log.published += [part for part in form if part.startswith("creation_id=")]
            reply = {"id": "reel"}
        elif "fields=status_code" in url:
            log.polls.append(url.split("?")[0][-2:])
            reply = {"status_code": "IN_PROGRESS" if len(log.forms) <= stuck else final}
        else:
            raise AssertionError(f"unexpected request: {url}")
        return SimpleNamespace(returncode=0, stdout=json.dumps(reply), stderr="")

    keys = {"TELEGRAM_BOT_TOKEN": "bot", "TELEGRAM_CHAT_ID": "chat", "PROXY_WORKER_URL": "",
            "INSTAGRAM_API_BASE_URL": "https://graph.test"}
    with tempfile.NamedTemporaryFile(suffix=".mp4") as video, patch.dict(os.environ, keys), \
            patch("subprocess.run", side_effect=curl), patch("time.sleep"):
        video.write(b"video")
        video.flush()
        try:
            log.media = main.post_to_instagram_official(video.name, "Caption.", "123", "token")
        except Exception as error:
            log.error = str(error)
    return log


ok = fake_instagram(0)
check("a normal post is one upload, one check, one reel, no note",
      (ok.media, ok.uploads, ok.polls, ok.published, ok.notes) == ("reel", ["c1"], ["c1"], ["creation_id=c1"], []), str(ok))
once = fake_instagram(1)
check("stuck once: uploads again after 16 checks (4 min) and publishes only the new one",
      (once.media, once.uploads, once.polls, once.published)
      == ("reel", ["c1", "c2"], ["c1"] * 16 + ["c2"], ["creation_id=c2"]), str(once))
check("stuck once: the second upload is the same post, label included, no note",
      len(once.forms) == 2 and once.forms[0] == once.forms[1] and label in once.forms[1] and once.notes == [], str(once.forms))
twice = fake_instagram(2)
check("stuck twice: the third upload drops only the label",
      len(twice.forms) == 3 and label in twice.forms[1]
      and twice.forms[2] == [f for f in twice.forms[0] if f != label], str(twice.forms))
check("stuck twice: one reel goes live and Telegram asks for the label by hand",
      twice.published == ["creation_id=c3"] and len(twice.notes) == 1 and "AI label" in twice.notes[0], str(twice.notes))
always = fake_instagram(3)
check("always stuck: stops after 3 uploads (12 min), publishes nothing, fails loudly",
      (always.media, len(always.uploads), len(always.polls), always.published, always.notes) == (None, 3, 48, [], [])
      and "Timeout" in (always.error or ""), str(always.error))
bad = fake_instagram(0, final="ERROR")
check("a video Instagram rejects is not uploaded again",
      len(bad.uploads) == 1 and bad.published == [] and "processing failed" in (bad.error or ""), str(bad.error))
unlabeled = fake_instagram(0, refuse_label=True)
check("a refused label also ends in a live reel and a Telegram note",
      unlabeled.media == "reel" and len(unlabeled.notes) == 1, str(unlabeled.notes))

print()
if FAILS:
    print(f"{len(FAILS)} FAILED: {FAILS}")
    sys.exit(1)
print("all people-types / closer / series / remake checks passed")
