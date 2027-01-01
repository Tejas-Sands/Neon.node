// styles/desktop/pixels.tsx — everything drawn in real pixels: wallpaper,
// cursor, toy programs, and objects turned into pixel art.
import React from "react";
import { mix, parseColor } from "../../engine/color";
import { ICONS } from "../../engine/icons";
import { SOLIDS } from "../../engine/library/objects";
import { hash } from "../../engine/rng";
import { ALERT, type DesktopLook, type Toy } from "./look";

/** The notched outline of a chunky pixel box, as box-shadow layers. */
export const outline = (c: string, t: number) => `0 ${-t}px 0 ${c}, 0 ${t}px 0 ${c}, ${-t}px 0 0 ${c}, ${t}px 0 0 ${c}`;

/** A canvas of w x h fat pixels, repainted whenever `deps` change. */
const Pixels: React.FC<{ w: number; h: number; css?: React.CSSProperties; paint: (ctx: CanvasRenderingContext2D) => void; deps: React.DependencyList }> = ({ w, h, css, paint, deps }) => {
  const ref = React.useRef<HTMLCanvasElement>(null);
  React.useLayoutEffect(() => {
    const ctx = ref.current?.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    paint(ctx);
  }, deps);
  return <canvas ref={ref} width={w} height={h} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", imageRendering: "pixelated", ...css }} />;
};

/** Size of a wallpaper pixel, px. */
const PX = 9;
export const Wallpaper: React.FC<{ look: DesktopLook; f: number }> = ({ look, f }) => {
  const { palette: p, mark } = look;
  const cell = 8 * PX * 1.5;
  const d = mark.flatMap((row, y) => Array.from({ length: 8 }, (_, x) => ((row >> (7 - x)) & 1 ? `M${x} ${y}h1v1h-1z` : ""))).join("");
  // It crawls a whole pixel at a time.
  const step = Math.floor(f / 6) * (PX / 3);
  return (
    <svg width={1080} height={1920} style={{ position: "absolute", inset: 0, background: p.ground }} shapeRendering="crispEdges">
      <pattern id="desktop-wall" width={12} height={12} patternUnits="userSpaceOnUse" patternTransform={`translate(${step % cell} ${step % cell}) scale(${PX})`}>
        <path d={d} fill={p.dot} />
      </pattern>
      <rect width={1080} height={1920} fill="url(#desktop-wall)" />
    </svg>
  );
};

const ARROW = ["1", "11", "1o1", "1oo1", "1ooo1", "1oooo1", "1ooooo1", "1oooooo1", "1ooooooo1", "1oooooooo1", "1ooooo11111", "1oo1oo1", "1o11oo1", "11  1oo1", "1   1oo1", "     11"];
export const Cursor: React.FC<{ size: number; fill: string; edge: string }> = ({ size, fill, edge }) => (
  <svg width={size * (11 / 16)} height={size} viewBox="0 0 11 16" shapeRendering="crispEdges" style={{ display: "block", overflow: "visible" }}>
    <path d={ARROW.map((r, y) => [...r].map((c, x) => (c === " " ? "" : `M${x + 1} ${y + 1}h1v1h-1z`)).join("")).join("")} fill="rgba(0,0,0,0.3)" />
    {(["o", "1"] as const).map((k) => <path key={k} d={ARROW.map((r, y) => [...r].map((c, x) => (c === k ? `M${x} ${y}h1.02v1.02h-1.02z` : "")).join("")).join("")} fill={k === "o" ? fill : edge} />)}
  </svg>
);

/** An object as pixel art: its silhouette on a 30-pixel grid, lit from above,
 * shaded below, with a dark outline. */
export const PixelObject: React.FC<{ look: DesktopLook; id: string; size: number; color: string }> = ({ look, id, size, color }) => {
  const N = size < 130 ? 22 : 30;
  const edge = look.palette.onPanel;
  const solid = SOLIDS[id];
  const g = size * 0.9;
  return (
    <div style={{ position: "absolute", left: (size - g) / 2, top: (size - g) / 2, width: g, height: g }}>
      <Pixels
        w={N}
        h={N}
        deps={[id, N, color, edge]}
        paint={(ctx) => {
          ctx.save();
          ctx.translate(2, 2);
          ctx.scale((N - 4) / 24, (N - 4) / 24);
          ctx.lineWidth = N < 30 ? 2.9 : 2.3;
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          for (const d of solid ?? ICONS[id] ?? ICONS.node) {
            if (solid) ctx.fill(new Path2D(d));
            else ctx.stroke(new Path2D(d));
          }
          ctx.restore();
          const img = ctx.getImageData(0, 0, N, N);
          const on = Array.from({ length: N * N }, (_, i) => img.data[i * 4 + 3] > 105);
          const at = (x: number, y: number) => x >= 0 && y >= 0 && x < N && y < N && on[y * N + x];
          const base = parseColor(color);
          const light = parseColor(mix(color, "#ffffff", 0.55));
          const shade = parseColor(mix(color, edge, 0.3));
          const dark = parseColor(edge);
          for (let y = 0; y < N; y++)
            for (let x = 0; x < N; x++) {
              const c = at(x, y) ? (!at(x, y - 1) ? light : !at(x, y + 1) ? shade : base) : at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1) ? dark : null;
              const o = (y * N + x) * 4;
              if (c) [img.data[o], img.data[o + 1], img.data[o + 2]] = [c[0], c[1], c[2]];
              img.data[o + 3] = c ? 255 : 0;
            }
          ctx.putImageData(img, 0, 0);
        }}
      />
    </div>
  );
};

const tri = (t: number, n: number) => {
  const q = ((t % (2 * n)) + 2 * n) % (2 * n);
  return q < n ? q : 2 * n - q;
};

/** A toy program: `w` x `h` fat pixels, redrawn on every third frame. */
export const ToyScreen: React.FC<{ look: DesktopLook; toy: Toy; w: number; h: number; f: number }> = ({ look, toy, w, h, f }) => {
  const { palette: p } = look;
  const t = Math.floor(f / 3);
  const bg = "#14141a";
  const a = p.onAccent === "#ffffff" ? mix(p.accent, "#ffffff", 0.45) : p.accent;
  const b = p.onAccent === "#ffffff" ? mix(p.accent2, "#ffffff", 0.35) : p.accent2;
  return (
    <Pixels
      w={w}
      h={h}
      deps={[look, toy, w, h, t]}
      paint={(ctx) => {
        const box = (x: number, y: number, bw: number, bh: number, c: string) => {
          ctx.fillStyle = c;
          ctx.fillRect(Math.round(x), Math.round(y), Math.round(bw), Math.round(bh));
        };
        box(0, 0, w, h, bg);
        if (toy === "levels") {
          for (let x = 1; x < w - 2; x += 4) {
            const v = 0.5 + 0.28 * Math.sin(t * 0.55 + x * 0.5) + 0.22 * Math.sin(t * 0.31 - x * 0.27 + look.kindSalt);
            const top = Math.round((h - 3) * v);
            for (let y = 0; y < top; y += 2) box(x, h - 2 - y, 3, 1, y > h * 0.72 ? ALERT.bg : y > h * 0.45 ? b : a);
          }
        } else if (toy === "snake") {
          // Up and down the field; where it is now is a pure function of t.
          const cols = Math.floor((w - 2) / 2);
          const rows = Math.floor((h - 2) / 4);
          const spot = (n: number): [number, number] => {
            const q = ((n % (cols * rows)) + cols * rows) % (cols * rows);
            const r = Math.floor(q / cols);
            return [1 + 2 * (r % 2 ? cols - 1 - (q % cols) : q % cols), 1 + r * 4];
          };
          const head = t * 1 + (look.kindSalt % 90);
          const meal = Math.floor(head / 23) * 23 + 23;
          for (let k = 16; k >= 0; k--) box(...spot(head - k), 2, 2, k === 0 ? p.panel : a);
          box(...spot(meal), 2, 2, b);
        } else if (toy === "bounce") {
          for (let k = 7; k >= 0; k--) {
            const q = t - k * 2;
            const x = tri(q * 1.3 + look.kindSalt % 50, w - 9);
            const y = tri(q * 0.9, h - 9);
            box(x, y, 9, 9, k ? mix(bg, k % 2 ? a : b, 0.75 - k * 0.08) : p.panel);
            box(x + 1, y + 1, 7, 7, k ? bg : a);
          }
        } else if (toy === "blocks") {
          const cols = Math.floor((w - 1) / 3);
          const rows = Math.floor((h - 1) / 3);
          const done = (t * 1.4) % (cols * rows + 40);
          for (let n = 0; n < cols * rows; n++) {
            const s = hash(look.kindSalt + n, 77);
            const c = n < done ? a : s < 0.35 ? b : s < 0.6 ? p.frame : "#33333d";
            box(1 + (n % cols) * 3, 1 + Math.floor(n / cols) * 3, 2, 2, Math.abs(n - done) < 2 ? "#ffffff" : c);
          }
        } else {
          for (let k = 7; k >= 0; k--) {
            const q = (k + ((t * 0.16) % 1)) / 8;
            const s = q * q * 1.25;
            box(w / 2 - (w * s) / 2, h / 2 - (h * s) / 2, w * s, h * s, (k + Math.floor(t * 0.16)) % 2 ? bg : k % 4 < 2 ? a : b);
          }
        }
      }}
    />
  );
};
