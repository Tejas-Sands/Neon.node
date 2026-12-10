#!/usr/bin/env python3
"""Measure real glyph advances for every face in the motion engine.

    python3 scripts/measure-fonts.py [--cache DIR] [--only KEY ...]

Dev-time only (needs fonttools + brotli; never runs in the render pipeline).
Reads src/remotion/motion/engine/faces.ts, downloads each face's latin woff2
from the URL @remotion/google-fonts would load at render time, instantiates
variable fonts at the face's weight, and writes

    src/remotion/motion/engine/fontMetrics.ts

The line fitter (engine/text.ts) sums these advances instead of guessing an
average letter width, which is what lets five different type families share
one fitter without any text overflowing or splitting.

A face whose weight/style the package does not offer fails loudly.
"""
import argparse
import json
import subprocess
import sys
import urllib.request
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parent.parent
FACES_TS = ROOT / "src/remotion/motion/engine/faces.ts"
OUT_TS = ROOT / "src/remotion/motion/engine/fontMetrics.ts"

# Printable ASCII, Latin-1 letters/signs, and the typographic marks scripts
# actually contain. Anything else falls back to the face's default advance.
CHARSET = (
    "".join(chr(c) for c in range(0x20, 0x7F))
    + "".join(chr(c) for c in range(0xA1, 0x100) if c != 0xAD)
    + "–—‘’“”…•€™−↑↓"
)

RESOLVE_JS = r"""
const { FACES } = require("./src/remotion/motion/engine/faces.ts");
const out = [];
for (const [key, f] of Object.entries(FACES)) {
  let url = null, have = [];
  try {
    const info = require("@remotion/google-fonts/" + f.module).getInfo();
    const table = info.fonts[f.italic ? "italic" : "normal"] || {};
    have = Object.keys(table);
    url = (table[String(f.weight)] || {}).latin || null;
  } catch (err) { have = ["<module missing: " + String(err.message).split("\n")[0] + ">"]; }
  out.push({ key, module: f.module, weight: f.weight, italic: f.italic, url, have });
}
console.log(JSON.stringify(out));
"""


def resolve_faces():
    res = subprocess.run(
        ["npx", "--yes", "tsx@latest", "-e", RESOLVE_JS],
        cwd=ROOT, capture_output=True, text=True,
    )
    if res.returncode != 0:
        sys.exit(f"could not read faces.ts:\n{res.stderr[-2000:]}")
    return json.loads(res.stdout.strip().splitlines()[-1])


def fetch(url: str, cache: Path) -> Path:
    name = url.rsplit("/", 1)[-1]
    if not name.endswith(".woff2"):
        name += ".woff2"
    dest = cache / name
    if not dest.exists():
        req = urllib.request.Request(url, headers={"User-Agent": "font-metrics"})
        with urllib.request.urlopen(req, timeout=60) as r:
            dest.write_bytes(r.read())
    return dest


def measure(path: Path, weight: int):
    font = TTFont(str(path))
    notes = []
    if "fvar" in font:
        axes = {a.axisTag: a for a in font["fvar"].axes}
        loc = {}
        for tag, a in axes.items():
            if tag == "wght":
                loc[tag] = max(a.minValue, min(a.maxValue, float(weight)))
            else:
                loc[tag] = a.defaultValue
                notes.append(f"{tag}={a.defaultValue:g}")
        font = instancer.instantiateVariableFont(font, loc, inplace=False)
    upm = font["head"].unitsPerEm
    cmap = font.getBestCmap()
    hmtx = font["hmtx"].metrics

    def adv(ch):
        g = cmap.get(ord(ch))
        return None if g is None else hmtx[g][0] / upm

    a = [adv(ch) for ch in CHARSET]
    upper = [adv(c) for c in "ABCDEFGHIJKLMNOPQRSTUVWXYZ"]
    upper = [x for x in upper if x is not None]
    digits = [x for x in (adv(c) for c in "0123456789") if x is not None]
    os2 = font["OS/2"]
    hhea = font["hhea"]
    cap = getattr(os2, "sCapHeight", 0) or 0
    xh = getattr(os2, "sxHeight", 0) or 0
    if not cap:
        cap = 0.7 * upm
    if not xh:
        xh = 0.5 * upm
    return {
        "a": [-1 if x is None else round(x * 1000) for x in a],
        # Unknown glyphs render in a fallback font: assume a wide letter.
        "def": round(max(upper) if upper else 0.7, 3),
        "dig": round(max(digits) if digits else 0.6, 3),
        "cap": round(cap / upm, 3),
        "xh": round(xh / upm, 3),
        "asc": round(hhea.ascent / upm, 3),
        "desc": round(abs(hhea.descent) / upm, 3),
    }, notes


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default=str(ROOT / "out/font-cache"))
    args = ap.parse_args()
    cache = Path(args.cache)
    cache.mkdir(parents=True, exist_ok=True)

    faces = resolve_faces()
    missing = [f for f in faces if not f["url"]]
    if missing:
        for f in missing:
            style = "italic" if f["italic"] else "normal"
            print(f"NOT OFFERED {f['key']}: {f['module']} {style} has weights {', '.join(f['have']) or 'none'}", file=sys.stderr)
        return 1

    table = {}
    for f in faces:
        path = fetch(f["url"], cache)
        table[f["key"]], notes = measure(path, f["weight"])
        got = sum(1 for x in table[f["key"]]["a"] if x >= 0)
        print(f"{f['key']:<26} {got}/{len(CHARSET)} glyphs" + (f"  (axes pinned: {', '.join(notes)})" if notes else ""))

    lines = [
        "// GENERATED by scripts/measure-fonts.py — do not edit by hand.",
        "// Real glyph advances (thousandths of an em) for every face in faces.ts,",
        "// measured from the same font files the renderer loads. -1 = the face",
        "// has no such glyph (the fitter then uses `def`).",
        "export interface RawFaceMetrics {",
        "  /** Advance per CHARSET character, thousandths of an em; -1 = missing. */",
        "  a: number[];",
        "  /** Advance assumed for a character outside CHARSET or missing, em. */",
        "  def: number;",
        "  /** Widest digit, em (the width of every digit under tabular-nums). */",
        "  dig: number;",
        "  /** Cap height, x-height, ascender, descender — em. */",
        "  cap: number;",
        "  xh: number;",
        "  asc: number;",
        "  desc: number;",
        "}",
        "",
        f"export const CHARSET = {json.dumps(CHARSET, ensure_ascii=True)};",
        "",
        "export const FONT_METRICS: Record<string, RawFaceMetrics> = {",
    ]
    for key in sorted(table):
        m = table[key]
        lines.append(
            f"  {json.dumps(key)}: {{ a: [{','.join(str(x) for x in m['a'])}], def: {m['def']}, dig: {m['dig']}, "
            f"cap: {m['cap']}, xh: {m['xh']}, asc: {m['asc']}, desc: {m['desc']} }},"
        )
    lines.append("};")
    OUT_TS.write_text("\n".join(lines) + "\n")
    print(f"wrote {OUT_TS.relative_to(ROOT)} ({len(table)} faces)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
