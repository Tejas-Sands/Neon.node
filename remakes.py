"""Remake winners: a post that clearly beat the account's usual views proves
an audience exists for that topic, so it is made again a few days later with
one thing changed (new seed -> new hook/look; for people-types episodes the
winning trait is kept and its partner swapped).

Pure functions ONLY — never import main (same rule as format_packs.py).

This is deliberately conservative. Per-post views on a small account are
noise, so a winner must clear BOTH a multiple of the trailing median AND an
absolute floor. With the floor at its default the feature stays dormant on a
low-reach account and switches itself on when reach returns. The floor may
be raised freely; lowering it lets noise pick the topics.
"""

REMAKE_RATIO = 2.0          # winner >= this multiple of the trailing median
REMAKE_MIN_VIEWS = 100      # ...and at least this many views (absolute)
REMAKE_MIN_AGE_H = 96       # remake 4-7 days after the original aired
REMAKE_MAX_AGE_H = 168
REMAKE_MEDIAN_WINDOW = 60   # measured posts the median is taken over
REMAKE_MIN_MEASURED = 5     # no median from fewer measured posts than this


def _median(vals):
    s = sorted(vals)
    n = len(s)
    if not n:
        return 0.0
    mid = n // 2
    return float(s[mid]) if n % 2 else (s[mid - 1] + s[mid]) / 2.0


def find_remake_candidate(entries, now_ts, views_of,
                          min_views=REMAKE_MIN_VIEWS, ratio=REMAKE_RATIO):
    """The best not-yet-remade winner in the 4-7 day window, or None.

    entries   post-ledger entries (oldest first, as stored).
    now_ts    unix seconds (ledger `ts` is epoch seconds — compare numerically).
    views_of  entry -> views (number) or None when unmeasured.
    """
    measured = []
    for e in entries or []:
        v = views_of(e)
        if isinstance(v, (int, float)) and v > 0:
            measured.append((e, float(v)))
    if len(measured) < REMAKE_MIN_MEASURED:
        return None
    median = _median([v for _, v in measured[-REMAKE_MEDIAN_WINDOW:]])
    threshold = max(float(min_views), ratio * median)

    already = {str(((e or {}).get("topic") or {}).get("remake_of") or "")
               for e in entries or []}
    best, best_views = None, -1.0
    for e, v in measured:
        topic = e.get("topic") or {}
        if topic.get("remake_of"):
            continue                      # never remake a remake
        session = str(e.get("session") or "")
        if not session or session in already:
            continue                      # one remake per winner
        ts = e.get("ts") or 0
        if not isinstance(ts, (int, float)):
            continue
        age_h = (now_ts - ts) / 3600.0
        if not (REMAKE_MIN_AGE_H <= age_h <= REMAKE_MAX_AGE_H):
            continue
        is_people = bool((topic.get("people") or {}).get("virtue"))
        if not is_people and not (topic.get("title") and topic.get("url")):
            continue                      # a news remake needs its article
        if v >= threshold and v > best_views:
            best, best_views = e, v
    if best is None:
        return None
    return {"entry": best, "views": best_views, "median": median,
            "threshold": threshold}


def remake_story_candidate(entry):
    """A news winner as a topic-engine candidate dict (the shape
    filter_and_pick_story returns), flagged `_remake` so the caller resolves
    title/url from it directly instead of the live frontpage."""
    topic = entry.get("topic") or {}
    return {
        "title": topic.get("title", ""),
        "subject": topic.get("subject", ""),
        "url": topic.get("url", ""),
        "source": topic.get("source") or "hn",
        "sources": topic.get("sources") or [],
        "_hn_id": None,
        "_score": float(topic.get("viral_score") or 0.0),
        "_remake": True,
    }
