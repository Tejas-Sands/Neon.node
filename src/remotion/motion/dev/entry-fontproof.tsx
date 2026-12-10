// Dev entry: font proof. For every face in faces.ts, compares the width
// engine/text.ts predicts for a set of hard strings with the width the
// browser actually lays out. A face whose real width exceeds the prediction
// would let fitted text overflow its box, so every row must read OK.
//
//   node scripts/motion-shots.mjs --entry fontproof \
//     --fixture tests/fixtures/motion-explainer.json --seed 1 \
//     --frames 0,1,2,3 --scale 0.6 --cols 2 --rows 1 --out out/motion-dev/fontproof
//
// One page per frame, 20 faces a page. Each row: the face key, the largest
// and smallest measured/predicted ratio (each with its test string's index
// after the #), the verdict,
// and a sample set in the face (so a face that fell back to a system font is
// visible as well as measurable). Dev tool only: it measures the DOM in an
// effect, which no style may do.
import React, { useLayoutEffect, useRef } from "react";
import { AbsoluteFill, Composition, continueRender, delayRender, registerRoot, useCurrentFrame } from "remotion";
import { FACES, type FaceKey } from "../engine/faces";
import { face, faceCss } from "../engine/fonts";
import { textWidth } from "../engine/text";

const PER_PAGE = 20;
const SIZE = 64;
const KEYS = Object.keys(FACES) as FaceKey[];
const PAGES = Math.ceil(KEYS.length / PER_PAGE);

const TESTS: { t: string; tr: number; tab: boolean }[] = [
  { t: "ELECTROENCEPHALOGRAPHIC BREAKTHROUGH", tr: 0, tab: false },
  { t: "The quick brown fox jumps over 13 lazy dogs", tr: 0, tab: false },
  { t: "WAVE AWAY TO TYPE: 1,250,000 — 40% faster", tr: 0, tab: false },
  { t: "9,000,000 routers exposed", tr: 0, tab: true },
  { t: "0123456789 111,111.11 $4.99", tr: 0, tab: true },
  { t: "It’s faster — and €2.5 million cheaper", tr: 0, tab: false },
  { t: "NEON NODE // FILE 01", tr: 0.14, tab: false },
  { t: "minimum illicit fill; WWW MMM @@@ %%%", tr: 0, tab: false },
  { t: "Which planet has the most known moons?", tr: -0.02, tab: false },
  { t: "A) [x] > $ _ # | - = + ? ! & / :", tr: 0, tab: false },
];

const hidden: React.CSSProperties = { position: "absolute", left: 0, top: 0, visibility: "hidden", whiteSpace: "nowrap" };

const Row: React.FC<{ k: FaceKey }> = ({ k }) => {
  const f = face(k);
  return (
    <div data-row={k} style={{ height: 88, display: "flex", alignItems: "center", gap: 18, borderBottom: "1px solid #2a2d36", position: "relative" }}>
      <div style={{ width: 330, fontFamily: "monospace", fontSize: 24, color: "#e8eaf0" }}>{k}</div>
      <div data-result style={{ width: 330, fontFamily: "monospace", fontSize: 22, color: "#8a90a0", whiteSpace: "nowrap" }}>
        measuring
      </div>
      <div style={{ ...faceCss(f), fontSize: 40, color: "#e8eaf0", whiteSpace: "nowrap", overflow: "hidden", flex: 1 }}>Rag 123 WAVE fi</div>
      {/* loaded-font probes: equal widths once the web font is in use */}
      <span data-probe="a" style={{ ...hidden, fontFamily: `${f.family}, monospace`, fontWeight: f.weight, fontStyle: f.style, fontSize: SIZE }}>
        mmmiiiWWW 0123
      </span>
      <span data-probe="b" style={{ ...hidden, fontFamily: `${f.family}, serif`, fontWeight: f.weight, fontStyle: f.style, fontSize: SIZE }}>
        mmmiiiWWW 0123
      </span>
      {TESTS.map((x, i) => (
        <span
          key={i}
          data-test={i}
          data-predicted={textWidth(x.t, f.m, SIZE, x.tr, x.tab)}
          style={{
            ...hidden,
            ...faceCss(f),
            fontSize: SIZE,
            letterSpacing: `${x.tr}em`,
            fontVariantNumeric: x.tab ? "tabular-nums" : "normal",
          }}
        >
          {x.t}
        </span>
      ))}
    </div>
  );
};

const Proof: React.FC = () => {
  const page = Math.min(PAGES - 1, useCurrentFrame());
  const keys = KEYS.slice(page * PER_PAGE, (page + 1) * PER_PAGE);
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const handle = delayRender("font proof", { timeoutInMilliseconds: 110000 });
    const rows = Array.from(root.querySelectorAll<HTMLElement>("[data-row]"));
    const w = (el: Element | null) => (el ? el.getBoundingClientRect().width : 0);
    const loaded = (row: HTMLElement) =>
      Math.abs(w(row.querySelector('[data-probe="a"]')) - w(row.querySelector('[data-probe="b"]'))) < 0.5;
    let tries = 0;
    const measure = () => {
      tries++;
      if (!rows.every(loaded) && tries < 400) {
        window.setTimeout(measure, 150);
        return;
      }
      for (const row of rows) {
        const out = row.querySelector<HTMLElement>("[data-result]");
        if (!out) continue;
        if (!loaded(row)) {
          out.textContent = "FONT NOT LOADED";
          out.style.color = "#ff5d6c";
          continue;
        }
        let max = 0;
        let min = 9;
        let worst = -1;
        let loosest = -1;
        row.querySelectorAll<HTMLElement>("[data-test]").forEach((el) => {
          const ratio = w(el) / Number(el.dataset.predicted);
          if (ratio > max) {
            max = ratio;
            worst = Number(el.dataset.test);
          }
          if (ratio < min) {
            min = ratio;
            loosest = Number(el.dataset.test);
          }
        });
        const ok = max <= 1.0;
        out.textContent = `${max.toFixed(3)}#${worst} ${min.toFixed(3)}#${loosest} ${ok ? "OK" : "FAIL"}`;
        out.style.color = ok ? (min < 0.9 ? "#ffd166" : "#6ee7a8") : "#ff5d6c";
      }
      continueRender(handle);
    };
    measure();
  }, [page]);

  return (
    <AbsoluteFill style={{ background: "#14161c", padding: "60px 40px" }}>
      <div style={{ fontFamily: "monospace", fontSize: 26, color: "#8a90a0", marginBottom: 14 }}>
        font proof — page {page + 1} of {PAGES} — measured / predicted width at {SIZE}px ({TESTS.length} strings)
      </div>
      <div ref={ref}>
        {keys.map((k) => (
          <Row key={k} k={k} />
        ))}
      </div>
    </AbsoluteFill>
  );
};

const Root: React.FC = () => (
  <Composition id="MotionDev" component={Proof} width={1080} height={1920} fps={30} durationInFrames={PAGES} defaultProps={{}} />
);

registerRoot(Root);
