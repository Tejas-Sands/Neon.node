// styles/liquid/lamp.tsx — the lava lamp: metaballs, shaded from their own
// height field and painted on a third-size canvas. Plain arithmetic per pixel:
// no WebGL (which a CI runner would emulate for the whole page).
import React from "react";
import { useCurrentFrame } from "remotion";
import { mix, parseColor } from "../../engine/color";
import { hash } from "../../engine/rng";
import { LIT, SHADE, type LiquidLook } from "./look";

const W = 270;
const H = 480;

/** Where blob `n` is at frame f, in canvas px, and its radius. */
function blob(look: LiquidLook, n: number, f: number, v: number) {
  const s = (k: number) => hash(look.kindSalt + v * 977 + n * 13, 300 + k);
  const t = f / 30;
  const wander = (k: number) => Math.sin(t * (0.28 + s(k) * 0.34) + look.phase + s(k + 1) * 6.28);
  return {
    x: W * (0.5 + 0.46 * wander(1) + 0.12 * wander(3)),
    y: H * (0.5 + 0.5 * wander(5) + 0.08 * wander(7)),
    r: W * look.size * (0.06 + s(9) * s(10) * 0.17),
    c: n % 3,
  };
}

export const Lamp: React.FC<{ look: LiquidLook; v?: number; css?: React.CSSProperties }> = ({ look, v = 0, css }) => {
  const f = useCurrentFrame();
  const ref = React.useRef<HTMLCanvasElement>(null);
  React.useLayoutEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const { palette: p } = look;
    const ground = parseColor(p.ground);
    const lit = p.liquids.map((c) => parseColor(mix(c, "#ffffff", LIT)));
    const dim = p.liquids.map((c) => parseColor(mix(c, p.ground, SHADE)));
    const balls = Array.from({ length: look.blobs }, (_, n) => blob(look, n, f, v));
    const img = ctx.createImageData(W, H);
    const d = img.data;
    for (let y = 0, o = 0; y < H; y++) {
      // Glints stay out of the words' rows: there the light is soft.
      const row = (y * 4) / 1920;
      const glint = Math.min(1, Math.max(0, (0.15 - row) * 14, (row - 0.67) * 14));
      for (let x = 0; x < W; x++, o += 4) {
        let field = 0;
        let gx = 0;
        let gy = 0;
        let w0 = 0;
        let w1 = 0;
        let w2 = 0;
        for (const b of balls) {
          const dx = x - b.x;
          const dy = y - b.y;
          const q = (b.r * b.r) / (dx * dx + dy * dy + 1);
          field += q;
          const s = (q * q) / (b.r * b.r);
          gx += dx * s;
          gy += dy * s;
          const w = q * q;
          if (b.c === 0) w0 += w;
          else if (b.c === 1) w1 += w;
          else w2 += w;
        }
        // Edge: 0 outside, 1 inside, about a pixel and a half wide.
        const slope = 2 * Math.hypot(gx, gy) + 1e-6;
        const a = Math.min(1, Math.max(0, (field - 1) / slope / 1.5 + 0.5));
        const sum = w0 + w1 + w2 + 1e-9;
        // The drop's height near its rim; flat on top.
        const rim = Math.min(1, Math.max(0, (field - 1) / 4));
        const tilt = (1 - rim) * (1 - rim);
        const nx = (gx / slope) * 2 * tilt;
        const ny = (gy / slope) * 2 * tilt;
        // Light from the top left.
        const facing = -(nx * 0.55 + ny * 0.83);
        const l = Math.min(1, Math.max(0, 0.55 + facing * 0.9));
        // A glint where the drop leans at the light, a thin one on its far rim.
        const spec = glint * (Math.exp(-((facing - 0.5) ** 2) * 90) * 0.85 + Math.exp(-((facing + 0.62) ** 2) * 60) * 0.3);
        for (let k = 0; k < 3; k++) {
          const hi = (lit[0][k] * w0 + lit[1][k] * w1 + lit[2][k] * w2) / sum;
          const lo = (dim[0][k] * w0 + dim[1][k] * w1 + dim[2][k] * w2) / sum;
          const c = lo + (hi - lo) * l;
          const g = c + (255 - c) * Math.min(0.75, spec);
          d[o + k] = ground[k] + (g - ground[k]) * a;
        }
        d[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [look, f, v]);
  return <canvas ref={ref} width={W} height={H} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", ...css }} />;
};
