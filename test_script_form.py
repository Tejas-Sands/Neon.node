"""The fill-in script form: the model answers short questions, code builds the scenes."""
import copy
import inspect
import json
import os
import re
import unittest
from unittest.mock import patch

import main
import script_form as sf
from retention import RetentionError

ARTICLE = (
    "Nine million home routers can be opened with one password. Researchers at the lab found the same admin "
    "password written into the firmware of every unit. Attackers may use it to join a router to a botnet. "
    "Version 2.4 of the firmware gives every device its own key. The maker shipped 9 million units since 2021. "
    "The old firmware kept one shared key, and the new firmware makes a separate key for each router. "
    "Owners install the update from the settings page. The router restarts once and keeps its settings. ")
STORY = {"title": "Hardcoded password found in home routers", "body": ARTICLE, "send_to": True,
         "plan": {"subject": "home router password", "angle": "One password opens every router.",
                  "insight": "Owners who update get their own key.", "source_excerpt": "", "facts": ["9 million units since 2021"]}}
FORM = {
    "cover": ["New router update", "One password opens 9 million routers", "Your router shares its password"],
    "small_line": "Home router password flaw",
    "hook_say": ["You can now update your home router firmware.", "9 million home routers share one password.",
                 "Researchers found that 40 million home routers all share the very same admin password."],
    "hook_action": "reveal",
    "beats": [
        {"kind": "number", "title": "Same password", "label": "routers shipped", "number": "9 million",
         "say": ["The maker shipped nine million units.",
                 "The maker has shipped 9 million units since 2021, and your router may be one.",
                 "The maker has shipped 9 million units since 2021, and your router may be one of the many units with the very same password in its firmware."],
         "key_word": "million", "action": "grow"},
        {"kind": "versus", "title": "Old and new", "left": "Old firmware", "left_note": "one shared key",
         "right": "New firmware", "right_note": "a separate key",
         "say": ["The old firmware kept one shared key for everyone.",
                 "The old firmware kept one shared key, and the new firmware makes a separate key for each router."],
         "key_word": "separate", "action": "compare"},
        {"kind": "list", "title": "The update", "items": ["Open settings", "Install 2.4", "Restart once"],
         "say": ["Owners install version 2.4 from the settings page, and the router restarts once."],
         "key_word": "banana", "action": "dance"},
        {"kind": "poem", "title": "The risk", "label": "a botnet", "say": ["Attackers may use the password to join your router to a botnet."],
         "key_word": "botnet", "action": "collapse"}],
    "payoff_title": "Your own key", "payoff_say": ["Version 2.4 of the firmware gives every device its own key."],
    "send_to": "Send this to the friend who fixes your wifi."}


def build(form=FORM, story=STORY):
    return sf.build_script(copy.deepcopy(form), story, main._ground_facts)


class ScriptFormTests(unittest.TestCase):
    def scenes(self, story=STORY, form=FORM):
        """The scenes production would use: through the same cleaner as any script."""
        script, notes = build(form, story)
        parsed = main.parse_and_validate_script(json.dumps(script), "form-test", source_prompt=story["body"])
        sf.attach_notes(parsed["scenes"], notes)
        return parsed["scenes"]

    def test_the_specific_opening_beats_the_bland_and_the_invented_one(self):
        hook = self.scenes()[0]
        self.assertEqual(hook["title"], "One password opens 9 million routers")
        self.assertEqual(hook["voiceover"], "9 million home routers share one password.")
        self.assertEqual(hook["text"], "Home router password flaw")

    def test_the_story_checkers_cover_is_used_and_not_asked_for_again(self):
        def with_cover(text):
            return dict(STORY, plan=dict(STORY["plan"], display_title=text))
        good = with_cover("9 million routers share one password")
        form = {k: v for k, v in FORM.items() if k != "cover"}
        self.assertEqual(self.scenes(good, form)[0]["title"], "9 million routers share one password")
        self.assertIn('COVER: "9 million routers share one password"', sf.form_prompt(good, "", []))
        self.assertNotIn('"cover"', sf.form_prompt(good, "", []))
        for unusable in ("", "Router flaw", "How one password opens routers"):
            with self.subTest(unusable):
                self.assertIn('"cover"', sf.form_prompt(with_cover(unusable), "", []))
                self.assertEqual(self.scenes(with_cover(unusable))[0]["title"], "One password opens 9 million routers")

    def test_the_articles_figures_are_handed_over(self):
        body = "In 2021 the firm sold 9 million units. Prices fell 12.5% to $49 in stores. Version 2.4 is out. No figure here."
        text = sf.form_prompt(dict(STORY, body=body), "", [])
        figures = next(line for line in text.splitlines() if line.startswith("FIGURES IN THE ARTICLE"))
        for part in ("sold 9 million units", "fell 12.5% to $49"):
            self.assertIn(part, figures)
        self.assertNotIn("2021 the firm", figures)
        self.assertNotIn("FIGURES", sf.form_prompt(dict(STORY, body="No figure at all."), "", []))

    def test_a_figure_in_words_counts_and_you_can_is_bland(self):
        form = dict(FORM, hook_say=["You can lose it in 9 seconds.", "Attackers may join your router today.",
                                    "Nine million units have it."])
        self.assertEqual(self.scenes(form=form)[0]["voiceover"], "Nine million units have it.")

    def test_the_spoken_opening_adds_to_the_cover_and_is_never_an_order(self):
        form = dict(FORM, hook_say=["One password opens 9 million routers now.", "See how routers share one password.",
                                    "Your router may share its password."])
        self.assertEqual(self.scenes(form=form)[0]["voiceover"], "Your router may share its password.")

    def test_each_answer_lands_in_the_fields_its_layout_reads(self):
        _, number, versus, steps, plain, payoff = self.scenes()
        self.assertEqual((number["type"], number["text"], number["secondaryText"]), ("metric", "9 million", "Routers shipped"))
        self.assertEqual([versus[k] for k in ("type", "leftLabel", "text", "rightLabel", "secondaryText")],
                         ["comparison", "Old firmware", "One shared key", "New firmware", "A separate key"])
        self.assertEqual((steps["type"], steps["listItems"]), ("list", ["Open settings", "Install 2.4", "Restart once"]))
        self.assertEqual((plain["type"], plain["text"]), ("split", "A botnet"))
        self.assertEqual(payoff["text"], "Your own key")
        self.assertNotIn("Untitled", json.dumps(self.scenes()))
        self.assertTrue(payoff["voiceover"].endswith("its own key. Send this to the friend who fixes your wifi."))

    def test_the_longest_line_that_fits_is_spoken_and_the_shorter_ones_are_kept(self):
        number = self.scenes()[1]
        self.assertEqual(number["voiceover"], FORM["beats"][0]["say"][1])
        self.assertEqual(number["_lines"], FORM["beats"][0]["say"][:1])

    def test_the_closing_line_stays_whole_beside_the_send_line(self):
        form = dict(FORM, payoff_say=["How every single router gets its key.", "Your router gets its own key once you install version 2.4.",
                                      "Your router gets its own key once you install version 2.4, so one leaked password no longer opens them all."])
        self.assertEqual(self.scenes(form=form)[-1]["voiceover"],
                         "Your router gets its own key once you install version 2.4. Send this to the friend who fixes your wifi.")

    def test_a_closing_line_that_speaks_to_the_viewer_wins(self):
        form = dict(FORM, payoff_say=["Every router gets a key of its own once version 2.4 is installed.", "Your router gets its own key."])
        self.assertTrue(self.scenes(form=form)[-1]["voiceover"].startswith("Your router gets its own key."))

    def test_a_wind_up_is_cut_and_the_middle_version_is_spoken(self):
        beat = dict(FORM["beats"][0], say=["It weighs 9 million pounds.", "You can see that the dome weighs 9 million pounds and sits on a railroad.",
                                           "You will find that the dome weighs 9 million pounds and sits on a railroad with 36 wheeled trolleys that turn it slowly all the way around in 90 seconds."])
        number = self.scenes(form=dict(FORM, beats=[beat, *FORM["beats"][1:]]))[1]
        self.assertEqual(number["voiceover"], "The dome weighs 9 million pounds and sits on a railroad.")
        self.assertEqual(number["_lines"], ["It weighs 9 million pounds."])

    def test_a_hint_or_key_word_passes_only_when_it_means_something(self):
        scenes = self.scenes()
        self.assertEqual([s.get("moveHint") for s in scenes], ["reveal", "grow", "compare", None, "collapse", None])
        self.assertEqual([s.get("keyWord") for s in scenes], [None, "million", "separate", None, "botnet", None])

    def test_the_built_script_passes_the_real_quality_gate(self):
        excerpt = "Version 2.4 of the firmware gives every device its own key."
        story = dict(STORY, plan=dict(STORY["plan"], source_excerpt=excerpt))
        scenes = self.scenes(story)
        self.assertEqual((scenes[1]["type"], scenes[1]["text"]), ("split", excerpt))
        for topic, made in ((STORY, self.scenes()), (story, scenes)):
            hard, soft = main._script_vagueness_reasons({"scenes": made}, topic["body"], dict(topic["plan"], title=topic["title"]),
                                                        format_pack="motion-explainer")
            self.assertEqual((hard, soft), ([], []))

    def test_an_unusable_form_is_refused_so_the_next_model_is_asked(self):
        for broken in ({}, {"scenes": []}, dict(FORM, beats=FORM["beats"][:1]), dict(FORM, hook_say=[]), dict(FORM, beats="no")):
            with self.subTest(broken=str(broken)[:40]), self.assertRaises(ValueError):
                sf.check_form(json.dumps(broken))
        sf.check_form(json.dumps(FORM))

    def test_the_question_carries_the_story_the_learned_opening_and_the_last_complaint(self):
        text = sf.form_prompt(STORY, "SHOCK-STAT: open on the number", ["the opening is a bare name"])
        for part in (ARTICLE[:80], "SHOCK-STAT", "a bare name", "9 million units since 2021", "send_to"):
            self.assertIn(part, text)
        self.assertNotIn('"send_to"', sf.form_prompt(dict(STORY, send_to=False), "SHOCK-STAT", []))


class AskTests(unittest.TestCase):
    def test_the_form_is_asked_first_and_its_reply_becomes_a_script(self):
        with patch.object(main, "query_llm_with_failover", return_value=json.dumps(FORM)) as asked:
            raw, notes = main._ask_script_form(STORY, "SHOCK-STAT: open on the number", ["too vague"], "form-test")
        request = asked.call_args.kwargs
        self.assertTrue(request["json_format"] and request["reuse_session_model"])
        self.assertLess(len(request["system_prompt"]) + len(request["user_prompt"]), 9000)
        self.assertIn("too vague", request["user_prompt"])
        self.assertEqual(len(json.loads(raw)["scenes"]), len(notes))
        with self.assertRaises(ValueError):
            request["validate_response"]('{"scenes": []}')

    def test_the_notes_survive_the_copy_made_for_the_renderer(self):
        copied = re.search(r'for field in (\["leftLabel".*?\])', inspect.getsource(main._execute_render_unlocked)).group(1)
        self.assertLessEqual({"_lines", "moveHint", "keyWord"}, set(json.loads(copied)))

    def test_the_hook_family_is_handed_over_and_still_learned_from(self):
        meta = {}
        main.build_variety_directive(7, True, meta_out=meta, format_pack="motion-explainer")
        self.assertTrue(meta["hook_type"].startswith("MOTION-"))
        self.assertTrue(meta["hook_brief"].startswith(meta["hook_type"].removeprefix("MOTION-") + ":"))


class ScriptLoopTests(unittest.TestCase):
    """The real script loop, stopped as soon as it has chosen a script."""
    class Chosen(Exception):
        pass

    def choose(self, form_replies, prompt_reply=None):
        """(chosen script, form calls, full-prompt calls)"""
        def stop(parsed_script, *args, **kwargs):
            raise self.Chosen(parsed_script)

        replies = iter(form_replies)

        def ask(story, hook, problems, session_id):
            reply = next(replies)
            if isinstance(reply, Exception):
                raise reply
            script, notes = build(reply)
            return json.dumps(script), notes

        story = dict(STORY, body=ARTICLE)
        req = main.RenderRequest(prompt=ARTICLE, format_pack="motion-explainer", story_brief=story,
                                 topic_meta=dict(STORY["plan"], title=STORY["title"]), theme_overrides={"motionStyle": "neon"})
        with patch.dict(os.environ, {"PATH": os.environ["PATH"]}, clear=True), \
                patch.object(main, "_ask_script_form", side_effect=ask) as form, \
                patch.object(main, "query_llm_with_failover", side_effect=[json.dumps(prompt_reply)] * 4 if prompt_reply else AssertionError("full prompt")) as full, \
                patch.object(main, "apply_style_director", side_effect=lambda theme, *a: stop(theme)), \
                patch.object(main, "_script_vagueness_reasons", wraps=main._script_vagueness_reasons) as gate:
            with self.assertRaises(self.Chosen):
                main._execute_render_unlocked(req, "gh-loop-test")
            return gate.call_args_list, form.call_count, full.call_count

    def test_a_clean_form_script_is_used_at_once(self):
        judged, form, full = self.choose([FORM])
        self.assertEqual((form, full), (1, 0))
        self.assertEqual(judged[0].args[0]["_scriptSource"], "form")

    def test_a_minor_note_gets_one_more_form_and_never_the_full_prompt(self):
        plain = json.loads(re.sub(r"\byour\b", "the", json.dumps(FORM), flags=re.I))
        self.assertEqual(self.choose([plain, plain])[1:], (2, 0))

    def test_no_usable_form_falls_back_to_the_full_prompt(self):
        _, form, full = self.choose([ValueError("no model could")], prompt_reply=build()[0])
        self.assertEqual((form, full), (1, 1))


class LineSwapTests(unittest.TestCase):
    """A line that measures too long is swapped for a shorter one the model already wrote."""
    LONG = "The maker has shipped 9 million units since 2021, and your router may be one."

    def scenes(self, lines):
        def scene(kind, title, text, say, **more):
            return dict(type=kind, title=title, text=text, voiceover=say, durationInFrames=120, **more)
        return [scene("hero", "One password opens 9 million routers", "Home router password flaw", "9 million home routers share one password."),
                scene("metric", "Same password", "9 million", self.LONG, _lines=lines),
                scene("hero", "Your own key", "Update today", "Version 2.4 of the firmware gives every device its own key.")]

    def revise(self, scenes, **kw):
        main._revise_retention_copy(scenes, {1: 10}, ARTICLE, "swap-test", "motion-explainer",
                                    topic_meta={"subject": "home router password"}, **kw)

    def test_no_model_is_asked(self):
        scenes = self.scenes(["Your router may be one of 9 million units.", "Your router may be one."])
        with patch.object(main, "query_llm_with_failover", side_effect=AssertionError("model was asked")):
            self.revise(scenes)
        self.assertEqual(scenes[1]["voiceover"], "Your router may be one of 9 million units.")

    def test_a_version_that_drops_a_may_or_changes_a_number_is_not_used(self):
        scenes = self.scenes(["Your router is one of 9 million.", "Your router may be one of 40 million."])
        with patch.object(main, "query_llm_with_failover", side_effect=RetentionError("asked instead")) as asked:
            with self.assertRaises(RetentionError):
                self.revise(scenes)
        self.assertEqual(asked.call_count, 1)
        self.assertEqual(scenes[1]["voiceover"], self.LONG)


if __name__ == "__main__":
    unittest.main()
