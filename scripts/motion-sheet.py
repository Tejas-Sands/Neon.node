#!/usr/bin/env python3
"""Tile still frames into labelled contact sheets.

    motion-sheet.py <out_dir> <cols> <rows> <png>|<label> [<png>|<label> ...]

Writes <out_dir>/sheet-<k>.png, cols*rows tiles each. Called by
scripts/motion-shots.mjs; dev-time only.
"""
import sys

from PIL import Image, ImageDraw, ImageFont


def main() -> int:
    out_dir, cols, rows = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
    items = [a.rsplit("|", 1) for a in sys.argv[4:]]
    if not items:
        return 0
    try:
        font = ImageFont.load_default(size=20)
    except TypeError:  # Pillow < 10.1
        font = ImageFont.load_default()
    pad, label_h = 8, 28
    per = cols * rows
    for k in range(0, len(items), per):
        chunk = items[k:k + per]
        tiles = [(Image.open(p).convert("RGB"), label) for p, label in chunk]
        tw, th = tiles[0][0].size
        n_rows = (len(tiles) + cols - 1) // cols
        sheet = Image.new(
            "RGB",
            (pad + cols * (tw + pad), pad + n_rows * (th + label_h + pad)),
            (38, 38, 42),
        )
        draw = ImageDraw.Draw(sheet)
        for i, (im, label) in enumerate(tiles):
            x = pad + (i % cols) * (tw + pad)
            y = pad + (i // cols) * (th + label_h + pad)
            draw.text((x + 2, y + 2), label, fill=(235, 235, 235), font=font)
            sheet.paste(im, (x, y + label_h))
        path = f"{out_dir}/sheet-{k // per + 1}.png"
        sheet.save(path)
        print(f"  {path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
