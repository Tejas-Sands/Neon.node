// styles/liquid/gloss.tsx — an object cast in the video's liquid: its
// silhouette swollen and lit from the top left (SVG lighting on its own soft
// height map).
import React from "react";
import { mix } from "../../engine/color";
import { Silhouette } from "../../engine/world";

/** Names a filter by what it is: the same one defined twice is the same. */
export const Gloss: React.FC<{ id: string; size: number; color: string; f: number }> = ({ id, size, color, f }) => {
  const g = size * 0.84;
  return (
    <svg width={g} height={g} viewBox="0 0 24 24" style={{ position: "absolute", left: (size - g) / 2, top: (size - g) / 2, overflow: "visible" }}>
      <filter id="liquid-gloss" x="-30%" y="-30%" width="160%" height="160%" colorInterpolationFilters="sRGB">
        <feGaussianBlur in="SourceAlpha" stdDeviation="0.75" result="h" />
        <feDiffuseLighting in="h" surfaceScale="3.2" diffuseConstant="1.15" lightingColor="#ffffff" result="d"><feDistantLight azimuth="235" elevation="52" /></feDiffuseLighting>
        <feSpecularLighting in="h" surfaceScale="3.6" specularConstant="1.1" specularExponent="26" lightingColor="#ffffff" result="s"><feDistantLight azimuth="235" elevation="48" /></feSpecularLighting>
        <feComposite in="d" in2="SourceGraphic" operator="arithmetic" k1="0.62" k2="0" k3="0.48" k4="0" result="body" />
        <feComposite in="s" in2="SourceAlpha" operator="in" result="shine" />
        <feComposite in="body" in2="SourceAlpha" operator="in" result="cut" />
        <feMerge><feMergeNode in="cut" /><feMergeNode in="shine" /></feMerge>
      </filter>
      <g transform="translate(0 1.3)" opacity={0.25}><Silhouette id={id} color="#000000" grow={1.4} /></g>
      <Silhouette id={id} color={mix(color, "#000000", 0.35)} grow={1.5} />
      {/* The liquid inside it sloshes. */}
      <g filter="url(#liquid-gloss)" transform={`translate(${(Math.sin(f / 16) * 0.07).toFixed(3)} ${(-0.25 + Math.cos(f / 19) * 0.06).toFixed(3)})`}><Silhouette id={id} color={color} grow={1.1} /></g>
    </svg>
  );
};
