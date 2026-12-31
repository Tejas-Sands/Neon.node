"""Fill-in form for motion news scripts: the model answers short questions, code builds the scenes.

A small model fills this in on the first try far more often than it follows the
full script prompt (16 of 16 usable first drafts against 5 of 16, 2026-12-31),
and it writes every line in several lengths, so a line that measures too long is
swapped, not rewritten. Pure: no network, no clock, no randomness. The caller
runs the result through the same cleaner and quality gate as any other script.
"""
import json
import re

# What the renderer's big moves understand (src/remotion/motion/engine/moves).
ACTIONS = ("explode", "grow", "reveal", "compare", "collapse", "calm")

# Letters, not words: the channel voice took 1.53 s + 0.05 s a letter over 35
# measured lines. The opening has 4 s; one that runs over is swapped for its
# shorter version.
HOOK_LETTERS = 46
LINE_LETTERS = 72  # aimed at, not a limit: about 5 s, so six scenes fill 24 to 36 s

SYSTEM = """You fill in a form for a 30-second news video. You only answer with strict JSON.
Copy facts from the ARTICLE only. Never invent a person, quote or number, and never claim more than the article says: keep "may", "some" and "in a test". Use everyday words a 12-year-old knows."""

_RULES = """HOW TO FILL IT IN
what_happened: one plain sentence: who did what, and what is true. If the story corrects a rumour, say what is really true.
surprise: the one true detail that would make a stranger say "wait, what?".
{cover}small_line: the exact product, company or place name, max 6 words. It must contain the SUBJECT's name.
hook_say: 3 DIFFERENT spoken openings, 6 to 9 words each. It follows the cover like a friend leaning in: it adds the detail that makes the cover personal, strange or urgent, and leaves the reason for later. A statement, never an order, never the cover again. Say "you" or "your" only when it is truly about the viewer: hackers stole the company's code, not "your code".
  cover "Robot vacuums now grow arms", hook_say "This one picks up your socks before it cleans."
  cover "One password opens 9 million routers", hook_say "There is a fair chance yours is one of them."
  cover "This bug hid for 26 years", hook_say "It hands your whole computer to a stranger."
beats: exactly {beats}. Each adds something new.
kind: number = one surprising figure (put the digits and unit in "number"; never a year, version or date). versus = two things (left and right are names, max 3 words; left_note and right_note say the difference, max 5 words). list = 3 items, max 4 words each. fact = anything else. Neighbours must differ. Leave out the fields a kind does not use.
title: 2 to 4 words. label: max 5 words, a detail that is not in title or say.
say: 3 versions of one spoken sentence, each a complete sentence that is true on its own. First: the bare fact, about 8 words. Second: the fact plus one detail from the article, about 13 words. Third: the fact plus two details, about 17 words. Never pad with empty words. The article may say "we" or "our": use the company's name instead. Talk about the thing, not the viewer: a say never starts with "You".
Read your 4 says in order: they tell one story, like a friend explaining it. Use "it" once the thing is named. Write every number in digits: 100, not one hundred. Say what a hard word means.
key_word: the one word that matters most, copied exactly from every version of say.
hook_action, action: what happens in that sentence. explode = breaks, launches or shocks. grow = gets bigger, faster or more. reveal = something hidden comes out. compare = one thing against another. collapse = falls, fails or shrinks. calm = none of these.
payoff_say: 3 versions in the same way: the answer to the opening and what it means for the viewer. It says "you" or "your"."""

_COVER = """cover: 3 DIFFERENT claims, each built on the surprise and true to what_happened. 3 to 6 everyday words with a verb. A stranger reads it before any sound. A bare name says nothing: "Matic Droid" is a label, "Robot vacuums now grow arms" is a claim. Never start with You can now, New, Meet, Introducing, How, Why or The.
"""

_BEAT = ('{"kind": "number", "title": "", "label": "", "number": "", "say": ["", "", ""], "key_word": "", "action": ""}',
         '{"kind": "versus", "title": "", "left": "", "left_note": "", "right": "", "right_note": "", "say": ["", "", ""], "key_word": "", "action": ""}',
         '{"kind": "list", "title": "", "items": ["", "", ""], "say": ["", "", ""], "key_word": "", "action": ""}',
         '{"kind": "fact", "title": "", "label": "", "say": ["", "", ""], "key_word": "", "action": ""}')

_FIGURE = re.compile(r"\d|\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|(thir|four|fif|six|seven|eigh|nine)teen|"
                     r"(twen|thir|for|fif|six|seven|eigh|nine)ty|hundred|thousand|million|billion|trillion|half|double|twice)\b", re.I)
_BLAND = re.compile(r"^(you can|now you can|new|meet|introducing|discover|watch|learn|see|get|use|try|run|manage|monitor|find|how|why|what|the|an?)\b", re.I)


def _figures(body):
    """Up to 8 figures of the article with the words around them; bare years are not figures."""
    found = re.findall(r"(?:[^\s.!?]+ )?[$€£]?\b(?!(?:19|20)\d\d\b)\d[\d,.]*%?\S*(?: [^\s.!?]+){0,3}", " ".join(body.split()))
    return "; ".join(dict.fromkeys(f.strip(" .,;:()") for f in found[:8]))


def _checked_cover(story):
    """The story checker's cover line when it can stand as the cover, else ""."""
    cover = _text(story["plan"].get("display_title")).rstrip(".")
    return cover if 3 <= len(cover.split()) <= 6 and not _BLAND.match(cover) else ""


def form_prompt(story, hook, notes=()):
    """The question for one story. `hook` is the learned opening family's line;
    `notes` say what was wrong with the last try."""
    plan = story["plan"]
    facts = "; ".join(str(f) for f in plan.get("facts") or [])
    excerpt = plan.get("source_excerpt")
    cover, figures = _checked_cover(story), _figures(story["body"][:3500])
    parts = [
        f"HEADLINE: {story['title']}",
        f"SUBJECT: {plan['subject']}",
        f"ANGLE: {plan.get('angle', '')}",
        f"PAYOFF: {plan.get('insight', '')}",
        f"CHECKED FACTS: {facts}" if facts else "",
        f"FIGURES IN THE ARTICLE: {figures}. At least two beats must use one." if figures else "",
        f"\nARTICLE:\n{story['body'][:3500]}\n",
        f"STYLE OF OPENING: {hook}\n",
        f'COVER: "{cover}" (already on screen; hook_say follows it)\n' if cover else "",
        _RULES.format(beats=4, cover="" if cover else _COVER),
        f'The FIRST beat is a fact shown with this quote on screen: "{excerpt}" Its say explains what the quote proves without repeating it.' if excerpt else "",
        "send_to: one short sentence, max 8 words, telling the viewer to send this to one specific kind of person the story is for." if story.get("send_to") else "",
        "\nFIX THIS from your last try: " + "; ".join(notes[:3]) if notes else "",
        '\nReturn ONLY this JSON, filled in:\n{"what_happened": "", "surprise": "", ' + ("" if cover else '"cover": ["", "", ""], ') + '"small_line": "", "hook_say": ["", "", ""], "hook_action": "", "beats": ['
        + ", ".join(_BEAT) + '], "payoff_title": "", "payoff_say": ["", "", ""]' + (', "send_to": ""}' if story.get("send_to") else "}"),
    ]
    return "\n".join(p for p in parts if p)


def _text(value):
    return " ".join(value.split()) if isinstance(value, str) else ""


def _versions(value):
    """The written versions of one line, shortest first."""
    value = [value] if isinstance(value, str) else value if isinstance(value, list) else []
    return sorted(dict.fromkeys(filter(None, map(_text, value))), key=len)


_WIND_UP = re.compile(r"^you (can|will|'ll|might|should) (also |now )?(see|read|find|notice|learn|discover|hear)( that)? (?=\w+ \w+)", re.I)


def _unwound(text):
    """"You can see that the dome turns" says "The dome turns" more slowly."""
    rest = _WIND_UP.sub("", text)
    return rest[0].upper() + rest[1:] if rest != text else text


def _letters(text):
    return sum(c.isalnum() for c in text)


def check_form(raw):
    """Raise ValueError when code could not build a video from this reply."""
    try:
        form = json.loads(raw) if isinstance(raw, str) else raw
    except ValueError:
        raise ValueError("form: not JSON") from None
    beats = form.get("beats") if isinstance(form, dict) else None
    if not isinstance(beats, list) or len([b for b in beats if isinstance(b, dict) and _versions(b.get("say"))]) < 3:
        raise ValueError("form: fewer than 3 beats with a spoken line")
    for field in ("hook_say", "payoff_say"):
        if not _versions(form.get(field)):
            raise ValueError(f"form: {field} is empty")
    return form


def _line(value, aim):
    """(spoken line, shorter versions longest first): the one nearest the aim."""
    versions = _versions([_unwound(v) for v in _versions(value)])
    at = min(range(len(versions)), key=lambda i: abs(_letters(versions[i]) - aim))
    return versions[at], versions[:at][::-1]


def _repeats(text, other):
    """True when most of the longer words of `text` are already in `other`."""
    words = {w for w in re.findall(r"\w+", text.lower()) if len(w) > 3 or w.isdigit()}
    return bool(words) and len(words & set(re.findall(r"\w+", other.lower()))) / len(words) > 0.6


def _opening(versions, fits, supported, shown=""):
    """The version with the most pull among those that fit and are true."""
    pool = [v for v in versions if fits(v) and supported(v)] or [v for v in versions if fits(v)] or versions[:1]
    return max(pool, key=lambda v: (not _BLAND.match(v), not _repeats(v, shown), bool(_FIGURE.search(v)), len(v)))


def _notes(line, action, key=""):
    out = {}
    if action in ACTIONS:
        out["moveHint"] = action
    key = _text(key).strip(".,:;!?\"'")
    if key and re.search(rf"(?<!\w){re.escape(key)}(?!\w)", line, re.I):
        out["keyWord"] = key
    return out


def _beat(b):
    kind, title, label = b.get("kind"), _text(b.get("title")), _text(b.get("label"))
    items = [t for t in map(_text, b["items"]) if t][:4] if isinstance(b.get("items"), list) else []
    if kind == "number" and re.search(r"\d", _text(b.get("number"))):
        return dict(type="metric", title=title, text=_text(b["number"]), secondaryText=label)
    if kind == "versus" and _text(b.get("left")) and _text(b.get("right")):
        return dict(type="comparison", title=title, leftLabel=_text(b["left"]), text=_text(b.get("left_note")) or _text(b["left"]),
                    rightLabel=_text(b["right"]), secondaryText=_text(b.get("right_note")))
    if kind == "list" and len(items) >= 2:
        return dict(type="list", title=title, text=label or title, listItems=items)
    return dict(type="split", title=title, text=label or title)


def build_script(form, story, ground):
    """(script, notes): the script in the shape every script has, and per scene
    what the script format has no field for (hint, key word, shorter lines).
    `ground(texts, article)` keeps only the texts the article supports."""
    article = f"{story['title']} {story['body']}"

    def supported(text):
        return bool(ground([text], article))

    title = _checked_cover(story) or _opening(
        _versions(form.get("cover")) or [story["title"]], lambda v: 3 <= len(v.split()) <= 6, supported).rstrip(".")
    say = _opening(_versions(form["hook_say"]), lambda v: _letters(v) <= HOOK_LETTERS and len(v.split()) >= 4, supported, title)
    small = " ".join(_text(form.get("small_line")).split()[:8]) or story["plan"]["subject"]
    scenes = [dict(type="hero", title=title, text=small, voiceover=say, durationInFrames=110)]
    shorter = [v for v in _versions(form["hook_say"]) if len(v) < len(say) and supported(v)]
    notes = [dict(_notes(say, form.get("hook_action")), _lines=shorter[::-1])]

    beats = [b for b in form["beats"] if isinstance(b, dict) and _versions(b.get("say"))][:4]
    for i, b in enumerate(beats):
        line, shorter = _line(b["say"], LINE_LETTERS)
        scene = _beat(b)
        if i == 0 and story["plan"].get("source_excerpt"):
            scene = dict(type="split", title=scene["title"], text=story["plan"]["source_excerpt"])
        scenes.append(dict(scene, voiceover=line, durationInFrames=150))
        notes.append(dict(_notes(line, b.get("action"), b.get("key_word")), _lines=shorter))

    send = _text(form.get("send_to")) if story.get("send_to") else ""
    send = f" {send}" if send and len(send.split()) <= 10 else ""
    payoff = _versions(form["payoff_say"])
    payoff = [v for v in payoff if re.search(r"\byou(r|rs)?\b", v, re.I)] or payoff
    line, shorter = _line(payoff, LINE_LETTERS - _letters(send) // 2)
    scenes.append(dict(type="hero", text=_text(form.get("payoff_title")) or title, voiceover=line + send, durationInFrames=150))
    notes.append(dict(_lines=[v + send for v in shorter]))
    for i, s in enumerate(scenes):
        s["searchQuery"] = s["videoQuery"] = story["plan"]["subject"]
        s["textAnimation"] = "fade-up"
        notes[i]["_say"] = s["voiceover"]
    return {"theme": {}, "scenes": scenes}, notes


def attach_notes(scenes, notes):
    """Put each scene's notes back after cleaning, where its line survived as written."""
    if len(scenes) == len(notes):
        for scene, note in zip(scenes, notes):
            if scene.get("voiceover") == note["_say"]:
                scene.update({k: v for k, v in note.items() if k != "_say" and v})
