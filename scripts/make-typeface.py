#!/usr/bin/env python3
"""Generate a three.js typeface JSON (for FontLoader / TextGeometry) from one
of the faces in src/remotion/motion/engine/faces.ts, using the SAME font file
the renderer loads (the Google Fonts latin subset, cached in out/font-cache).

    python3 scripts/make-typeface.py Unbounded-900 \\
        src/remotion/motion/styles/studio/typeface-unbounded-900.json

Run at dev time; the output is committed (no runtime fetch). Only the glyphs
the 3D type needs are written (digits, capitals and number signs), so the
file stays small. Variable fonts are pinned to the face's weight first.

Format (three/examples/jsm/loaders/FontLoader.js): each glyph has its advance
`ha`, its x extent, and an outline string `o` of commands in font units
(y up): "m x y", "l x y", "q x y cx cy" (END POINT FIRST, then the control
point) and "b x y c1x c1y c2x c2y".
"""
import importlib.util
import json
import sys
from pathlib import Path

from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parent.parent
CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ%$€£¥.,/+-−×:?!#&'"

_spec = importlib.util.spec_from_file_location("measure_fonts", ROOT / "scripts/measure-fonts.py")
measure_fonts = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(measure_fonts)


class TypefacePen(BasePen):
    """Records a glyph as three.js typeface commands."""

    def __init__(self, glyph_set):
        super().__init__(glyph_set)
        self.cmds = []

    @staticmethod
    def _n(v):
        return str(round(v))

    def _moveTo(self, p):
        self.cmds += ["m", self._n(p[0]), self._n(p[1])]

    def _lineTo(self, p):
        self.cmds += ["l", self._n(p[0]), self._n(p[1])]

    def _qCurveToOne(self, c, p):
        self.cmds += ["q", self._n(p[0]), self._n(p[1]), self._n(c[0]), self._n(c[1])]

    def _curveToOne(self, c1, c2, p):
        self.cmds += ["b", self._n(p[0]), self._n(p[1]), self._n(c1[0]), self._n(c1[1]), self._n(c2[0]), self._n(c2[1])]

    def _closePath(self):
        pass

    def _endPath(self):
        pass


def main() -> int:
    if len(sys.argv) != 3:
        print(__doc__, file=sys.stderr)
        return 2
    key, out = sys.argv[1], Path(sys.argv[2]).resolve()
    faces = {f["key"]: f for f in measure_fonts.resolve_faces()}
    if key not in faces or not faces[key]["url"]:
        sys.exit(f"unknown or unoffered face {key}")
    f = faces[key]
    cache = ROOT / "out/font-cache"
    cache.mkdir(parents=True, exist_ok=True)
    font = TTFont(str(measure_fonts.fetch(f["url"], cache)))
    if "fvar" in font:
        loc = {a.axisTag: (max(a.minValue, min(a.maxValue, float(f["weight"]))) if a.axisTag == "wght" else a.defaultValue) for a in font["fvar"].axes}
        font = instancer.instantiateVariableFont(font, loc, inplace=False)
    upm = font["head"].unitsPerEm
    cmap = font.getBestCmap()
    gs = font.getGlyphSet()
    hmtx = font["hmtx"].metrics
    glyphs = {}
    missing = []
    for ch in CHARS:
        name = cmap.get(ord(ch))
        if name is None:
            missing.append(ch)
            continue
        pen = TypefacePen(gs)
        gs[name].draw(pen)
        # x extent from the outline's points
        pts = []
        i = 0
        while i < len(pen.cmds):
            c = pen.cmds[i]
            n = {"m": 2, "l": 2, "q": 4, "b": 6}[c]
            vals = [int(v) for v in pen.cmds[i + 1 : i + 1 + n]]
            pts += vals[0::2]
            i += 1 + n
        glyphs[ch] = {
            "ha": hmtx[name][0],
            "x_min": min(pts) if pts else 0,
            "x_max": max(pts) if pts else 0,
            "o": " ".join(pen.cmds),
        }
    head = font["head"]
    post = font["post"]
    hhea = font["hhea"]
    data = {
        "glyphs": glyphs,
        "familyName": f["module"],
        "ascender": hhea.ascent,
        "descender": hhea.descent,
        "underlinePosition": post.underlinePosition,
        "underlineThickness": post.underlineThickness,
        "boundingBox": {"yMin": head.yMin, "xMin": head.xMin, "yMax": head.yMax, "xMax": head.xMax},
        "resolution": upm,
        "original_font_information": {"source": f["url"], "face": key, "generator": "scripts/make-typeface.py"},
        "cssFontWeight": str(f["weight"]),
        "cssFontStyle": "italic" if f["italic"] else "normal",
    }
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False) + "\n")
    print(f"{key}: {len(glyphs)} glyphs -> {out.relative_to(ROOT)} ({out.stat().st_size // 1024} KB)" + (f"; missing {''.join(missing)}" if missing else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
