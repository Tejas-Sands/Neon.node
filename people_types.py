"""People-types pack: curated "rare kind of person" briefs.

Pure data + pure functions ONLY (same rule as format_packs.py): this module
must never import main.

Why curated instead of LLM-written: the format lives or dies on one sentence
(a virtue paired with a lovable flaw) and small models write that sentence
badly. Every spoken line here is hand-written and composed deterministically,
so a people-types video invents nothing: no named people, no quotes, no
numbers presented as fact. It is observational humour about a TYPE, which is
why this pack is exempt from the news concreteness contract by construction
rather than by weakening the script gate (the gate still runs on the draft;
main.apply_pack_postprocess then replaces the scenes with this brief).

Budgets the gate enforces on a hook, pinned by test_people_types.py:
  hook voiceover <= 4 words   -> every `adj` is at most 2 words, and the
                                 virtue is spoken without its adverb
  hook title     <= 4 words   -> "The <name> <noun>"
  hook text      <= 8 words
"""

PEOPLE_PACK = "people-types"
SERIES_LABEL = "RARE TYPES"

# id -> virtue. adj: <=2 words, completes "is both ___". noun: the type's
# name noun. tell: one observed behaviour. label: on-screen label (never a
# copy of the tell — Pain Point 7). pro: "the <skill> of a <serious job>".
VIRTUES = {
    "organized": {
        "adj": "wildly organized", "noun": "Planner",
        "tell": "Their calendar is color-coded three months out, and they actually follow it.",
        "label": "Color-coded, months ahead",
        "pro": "the planning of an air traffic controller",
        "query": "person writing in planner at desk",
    },
    "generous": {
        "adj": "endlessly generous", "noun": "Giver",
        "tell": "They will drive across town to bring you soup you never asked for.",
        "label": "Soup, unprompted",
        "pro": "the heart of a night-shift nurse",
        "query": "friend bringing food to front door",
    },
    "focused": {
        "adj": "deeply focused", "noun": "Finisher",
        "tell": "Give them a deadline and the work shows up early, checked twice.",
        "label": "Early. Checked twice.",
        "pro": "the focus of a surgeon",
        "query": "person working intently on laptop",
    },
    "curious": {
        "adj": "endlessly curious", "noun": "Researcher",
        "tell": "One question at dinner and they have read the whole internet by dessert.",
        "label": "Researched by dessert",
        "pro": "the curiosity of a detective",
        "query": "person reading on phone late at night",
    },
    "calm": {
        "adj": "unshakably calm", "noun": "Rock",
        "tell": "When everything goes wrong, they are the one quietly fixing it.",
        "label": "Quiet in a crisis",
        "pro": "the nerves of a bomb technician",
        "query": "calm person cooking in busy kitchen",
    },
    "honest": {
        "adj": "brutally honest", "noun": "Truth-Teller",
        "tell": "Ask how the haircut looks and you get the real answer, kindly.",
        "label": "Kind, never fake",
        "pro": "the honesty of a good doctor",
        "query": "two friends talking honestly at cafe",
    },
    "loyal": {
        "adj": "fiercely loyal", "noun": "Loyalist",
        "tell": "They saw you on your worst day and showed up the next morning anyway.",
        "label": "Shows up anyway",
        "pro": "the loyalty of a guide dog",
        "query": "friend hugging friend at doorstep",
    },
    "observant": {
        "adj": "sharply observant", "noun": "Noticer",
        "tell": "They clock a new haircut, a bad mood and a white lie in one glance.",
        "label": "Misses nothing",
        "pro": "the eyes of a customs officer",
        "query": "person watching people in a cafe",
    },
    "patient": {
        "adj": "impossibly patient", "noun": "Teacher",
        "tell": "They will explain the same thing again and again without a single sigh.",
        "label": "No sighing, ever",
        "pro": "the patience of a kindergarten teacher",
        "query": "person patiently teaching someone at table",
    },
    "frugal": {
        "adj": "seriously frugal", "noun": "Saver",
        "tell": "They know the price of everything and will wait weeks for it to drop.",
        "label": "Waits for the price drop",
        "pro": "the discipline of an accountant in tax season",
        "query": "person comparing prices in supermarket",
    },
    "capable": {
        "adj": "quietly capable", "noun": "Fixer",
        "tell": "Leaky tap, dead router, wobbly shelf: sorted before you finish describing it.",
        "label": "Already fixed it",
        "pro": "the hands of a ship's engineer",
        "query": "person repairing something at home with tools",
    },
    "thoughtful": {
        "adj": "deeply thoughtful", "noun": "Rememberer",
        "tell": "They remember the name of your dog, your boss and your dentist.",
        "label": "Remembers your dentist",
        "pro": "the memory of a great hotel concierge",
        "query": "person writing a birthday card",
    },
}

# id -> lovable flaw. name: adjective in the type's name. gremlin: "the
# <trait> of a <silly animal or job>".
FLAWS = {
    "late": {
        "adj": "always late", "name": "Late",
        "tell": "And they still walk in after everyone else, holding a fresh coffee.",
        "label": "Late, with coffee",
        "gremlin": "the punctuality of a house cat",
        "query": "person running late on city street",
    },
    "snacky": {
        "adj": "snack-obsessed", "name": "Snacking",
        "tell": "And no plan of theirs has ever survived a bakery window.",
        "label": "Bakery beats the plan",
        "gremlin": "the willpower of a labrador at a picnic",
        "query": "person looking at pastries in bakery window",
    },
    "chaotic": {
        "adj": "gloriously chaotic", "name": "Chaotic",
        "tell": "And their bag holds a pile of chargers, a single sock and no keys.",
        "label": "Chargers, a sock, no keys",
        "gremlin": "the filing system of a magpie",
        "query": "messy bag contents on table",
    },
    "sarcastic": {
        "adj": "relentlessly sarcastic", "name": "Sarcastic",
        "tell": "And every kind thing they do arrives with a one-line roast.",
        "label": "Kindness, plus a roast",
        "gremlin": "the mouth of a pub quiz host",
        "query": "friends laughing and teasing at table",
    },
    "forgetful": {
        "adj": "hilariously forgetful", "name": "Forgetful",
        "tell": "And they will call you from the shop to ask why they went.",
        "label": "Why am I at the shop?",
        "gremlin": "the short-term memory of a goldfish",
        "query": "confused person standing in supermarket aisle",
    },
    "dramatic": {
        "adj": "wildly dramatic", "name": "Dramatic",
        "tell": "And a slightly cold coffee earns a full retelling with gestures.",
        "label": "Cold coffee, big story",
        "gremlin": "the restraint of a soap opera villain",
        "query": "person telling animated story with hand gestures",
    },
    "stubborn": {
        "adj": "impossibly stubborn", "name": "Stubborn",
        "tell": "And they will walk the long way round before admitting the map was right.",
        "label": "Never asks for directions",
        "gremlin": "the open mind of a toddler at bedtime",
        "query": "person looking at map on phone while walking",
    },
    "competitive": {
        "adj": "absurdly competitive", "name": "Competitive",
        "tell": "And a friendly board game ends with a rulebook and a recount.",
        "label": "Rulebook. Recount.",
        "gremlin": "the chill of a goose guarding a pond",
        "query": "friends playing board game intensely",
    },
    "nosy": {
        "adj": "shamelessly nosy", "name": "Nosy",
        "tell": "And they know the whole street's business before the week is out.",
        "label": "Knows the whole street",
        "gremlin": "the boundaries of a neighborhood cat",
        "query": "person peeking through window blinds",
    },
    "sleepy": {
        "adj": "permanently sleepy", "name": "Sleepy",
        "tell": "And they can fall asleep halfway through their own sentence.",
        "label": "Asleep mid-sentence",
        "gremlin": "the energy of a sloth after lunch",
        "query": "person dozing off on sofa",
    },
    "impulsive": {
        "adj": "wildly impulsive", "name": "Impulsive",
        "tell": "And they once booked a whole trip because the photo looked nice.",
        "label": "Booked it for the photo",
        "gremlin": "the impulse control of a puppy in a sock drawer",
        "query": "person excitedly booking trip on phone",
    },
    "overthinking": {
        "adj": "always overthinking", "name": "Overthinking",
        "tell": "And choosing a restaurant takes most of the evening and a spreadsheet.",
        "label": "Dinner needs a spreadsheet",
        "gremlin": "the decisiveness of a squirrel crossing a road",
        "query": "person scrolling restaurant options on phone",
    },
}

# Pairs whose two "tell" lines flatly contradict each other read as a
# mistake, not a joke.
_EXCLUDED = frozenset((
    ("organized", "chaotic"),
    ("thoughtful", "forgetful"),
    ("calm", "dramatic"),
))

CLOSER_VO = "Know someone like this? Send it to them. And if it's you, welcome."


def all_pairs():
    """Every allowed (virtue_id, flaw_id), in a stable order."""
    return [(v, f) for v in VIRTUES for f in FLAWS if (v, f) not in _EXCLUDED]


def pick_pair(rnd, used_pairs=(), keep_virtue=None):
    """Seeded pick of a pair not aired before.

    `used_pairs` is an iterable of (virtue_id, flaw_id) from the post ledger.
    `keep_virtue` implements "a trait worked: keep it, swap its partner" for
    remakes of a winning episode. When every candidate was already used the
    full allowed set is reused rather than returning nothing (a slot is never
    lost to an exhausted pool).
    """
    used = {tuple(p) for p in used_pairs}
    pool = all_pairs()
    if keep_virtue in VIRTUES:
        pool = [p for p in pool if p[0] == keep_virtue]
    fresh = [p for p in pool if p not in used]
    # Among fresh pairs prefer traits aired least often, so the series does
    # not lean on one virtue while others sit unused.
    candidates = fresh or pool
    if fresh and not keep_virtue:
        counts = {}
        for v, f in used:
            counts[v] = counts.get(v, 0) + 1
            counts[f] = counts.get(f, 0) + 1
        low = min(counts.get(v, 0) + counts.get(f, 0) for v, f in fresh)
        candidates = [p for p in fresh if counts.get(p[0], 0) + counts.get(p[1], 0) == low]
    return rnd.choice(candidates)


def build_people_brief(virtue_id, flaw_id):
    """The full grounded brief for one pair, or None for an unknown pair."""
    v, f = VIRTUES.get(virtue_id), FLAWS.get(flaw_id)
    if v is None or f is None or (virtue_id, flaw_id) in _EXCLUDED:
        return None
    type_name = f"The {f['name']} {v['noun']}"
    return {
        "kind": "people",
        "virtue": virtue_id,
        "flaw": flaw_id,
        "type_name": type_name,
        "series": SERIES_LABEL,
        "hook_vo": f"{v['adj'].split()[-1].capitalize()}, but {f['adj']}.",
        "hook_text": f"{v['adj'].capitalize()}. Also {f['adj']}.",
        "virtue_vo": v["tell"], "virtue_label": v["label"], "virtue_query": v["query"],
        "flaw_vo": f["tell"], "flaw_label": f["label"], "flaw_query": f["query"],
        "compare_vo": f"They have {v['pro']}, and {f['gremlin']}.",
        "compare_label": "Both. At once.",
        "closer_vo": CLOSER_VO,
        "closer_title": "Know one?",
        "closer_text": "They need to see this",
        "closer_cta": "SEND THIS TO THEM",
    }


def people_scenes(brief):
    """The five scenes of an episode, verbatim from the brief."""
    def _sc(query, **kw):
        base = {"searchQuery": query, "videoQuery": query,
                "durationInFrames": 120, "textAnimation": "fade-up"}
        base.update(kw)
        return base

    return [
        _sc(brief["virtue_query"], type="hero", title=brief["type_name"],
            text=brief["hook_text"], voiceover=brief["hook_vo"]),
        _sc(brief["virtue_query"], type="split", title="", text=brief["virtue_label"],
            voiceover=brief["virtue_vo"]),
        _sc(brief["flaw_query"], type="split", title="", text=brief["flaw_label"],
            voiceover=brief["flaw_vo"]),
        _sc(brief["flaw_query"], type="split", title="", text=brief["compare_label"],
            voiceover=brief["compare_vo"]),
        _sc(brief["virtue_query"], type="cta", title=brief["closer_title"],
            text=brief["closer_text"], ctaText=brief["closer_cta"],
            voiceover=brief["closer_vo"]),
    ]


def people_topic_meta(brief):
    """Ledger topic block for an episode. `people` is what dedup and the
    remake picker read back; `keywords` stays empty so an episode never votes
    in the news keyword bucket of the feedback loop."""
    return {
        "title": brief["type_name"],
        "subject": brief["type_name"],
        "url": "",
        "source": "people",
        "keywords": [],
        "viral_score": 0.0,
        "sources": [],
        "display_title": brief["type_name"],
        "angle": "", "insight": "", "source_excerpt": "",
        "judge": "none",
        "people": {"virtue": brief["virtue"], "flaw": brief["flaw"]},
    }


def used_pairs_from_ledger(entries):
    """(virtue, flaw) pairs already aired, from post-ledger entries."""
    out = []
    for e in entries or []:
        p = ((e or {}).get("topic") or {}).get("people") or {}
        if p.get("virtue") and p.get("flaw"):
            out.append((p["virtue"], p["flaw"]))
    return out
