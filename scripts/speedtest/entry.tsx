// scripts/speedtest/entry.tsx — Task 1 of the round-2 plan: throwaway
// compositions that measure what real 3D, a WebGL shader and motion blur
// cost per frame under CI-like settings (4 cores, software GL). Results:
// docs/superpowers/specs/2026-12-11-speed-gates.md. Not part of any render.
import React from "react";
import {
  AbsoluteFill,
  Composition,
  continueRender,
  delayRender,
  interpolate,
  registerRoot,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { CameraMotionBlur } from "@remotion/motion-blur";

const W = 1080;
const H = 1920;
const N = 150;

// An Instrument-like scene: big fitted headline, a moving card with a shadow,
// a soft background gradient. The CSS baseline the others are compared to.
const CssScene: React.FC = () => {
  const f = useCurrentFrame();
  const x = interpolate(f % 50, [0, 12, 50], [-700, 0, 0], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ background: "radial-gradient(120% 70% at 50% 40%, #1d2733, #07090c 70%)" }}>
      <div style={{ position: "absolute", top: 420, left: 90, right: 90, font: "900 150px/0.95 sans-serif", color: "#e9f1ff", textShadow: "0 0 40px #2ee8ff66" }}>
        A NEW CHIP RESET THE CHARTS
      </div>
      <div
        style={{
          position: "absolute", top: 1120, left: 90, width: 900, height: 360, borderRadius: 28,
          background: "#ff5a2c", boxShadow: "0 30px 80px #0009", transform: `translateX(${x}px)`,
          font: "800 140px/360px sans-serif", color: "#111", textAlign: "center",
        }}
      >
        118
      </div>
    </AbsoluteFill>
  );
};

const ThreeScene: React.FC = () => {
  const f = useCurrentFrame();
  const t = f / 30;
  return (
    <AbsoluteFill style={{ background: "linear-gradient(#eceef2, #cfd3db)" }}>
      <ThreeCanvas width={W} height={H} camera={{ position: [0, 0.6, 6 - t * 0.4], fov: 40 }}>
        <ambientLight intensity={0.4} />
        <directionalLight position={[3, 5, 4]} intensity={2.2} />
        <directionalLight position={[-4, 2, -2]} intensity={0.8} color="#9fc8ff" />
        <mesh rotation={[0.35, t * 0.9, 0.1]}>
          <torusKnotGeometry args={[1, 0.34, 220, 32]} />
          <meshStandardMaterial color="#c9d1db" metalness={0.9} roughness={0.2} />
        </mesh>
        <mesh position={[0, -1.9, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[20, 20]} />
          <meshStandardMaterial color="#d9dce3" roughness={0.9} />
        </mesh>
      </ThreeCanvas>
    </AbsoluteFill>
  );
};

const FRAG = `#version 300 es
precision highp float;
uniform vec2 res; uniform float t; out vec4 o;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int k=0;k<3;k++){v+=a*n(p);p*=2.03;a*=.5;}return v;}
void main(){vec2 uv=gl_FragCoord.xy/res;vec2 p=uv*vec2(3.,5.3);
  float w=fbm(p+vec2(t*.15,-t*.1)+fbm(p*1.7-t*.05)*1.4);
  vec3 c=mix(vec3(.05,.07,.12),vec3(1.,.35,.17),smoothstep(.35,.8,w));
  c=mix(c,vec3(.18,.9,1.),smoothstep(.62,.9,w)*.6);o=vec4(c,1.);}`;
const VERT = `#version 300 es
in vec2 p; void main(){gl_Position=vec4(p,0.,1.);}`;

const ShaderScene: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ref = React.useRef<HTMLCanvasElement>(null);
  const [handle] = React.useState(() => delayRender("shader frame"));
  React.useEffect(() => {
    const cv = ref.current!;
    const gl = cv.getContext("webgl2", { preserveDrawingBuffer: true });
    if (!gl) throw new Error("no webgl2");
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
      return s;
    };
    const pr = gl.createProgram()!;
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(pr);
    gl.useProgram(pr);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.viewport(0, 0, W, H);
    gl.uniform2f(gl.getUniformLocation(pr, "res"), W, H);
    gl.uniform1f(gl.getUniformLocation(pr, "t"), f / fps);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.finish();
    continueRender(handle);
  }, [f, fps, handle]);
  return <canvas ref={ref} width={W} height={H} style={{ width: W, height: H }} />;
};

const BlurScene: React.FC = () => (
  <CameraMotionBlur samples={6} shutterAngle={180}>
    <CssScene />
  </CameraMotionBlur>
);

const Root: React.FC = () => (
  <>
    <Composition id="Css" component={CssScene} width={W} height={H} fps={30} durationInFrames={N} />
    <Composition id="Three" component={ThreeScene} width={W} height={H} fps={30} durationInFrames={N} />
    <Composition id="Shader" component={ShaderScene} width={W} height={H} fps={30} durationInFrames={N} />
    <Composition id="Blur" component={BlurScene} width={W} height={H} fps={30} durationInFrames={N} />
  </>
);

registerRoot(Root);
