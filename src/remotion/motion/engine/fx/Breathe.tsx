// engine/fx/Breathe.tsx — breathing type: a word thickens while it is spoken.
// A stroke in the text's own colour, painted under the fill, adds weight
// without touching advance widths, so text fitted by engine/text.ts stays
// fitted. Wrap whole words only (never letters: Pain Point 6).
import React from "react";

export const Breathe: React.FC<{ amount: number; children: React.ReactNode }> = ({ amount, children }) => (
  <span style={{ WebkitTextStroke: `${Math.max(0, amount) * 0.03}em currentColor`, paintOrder: "stroke fill" }}>{children}</span>
);
