import { useFrame, type RootState } from "@react-three/fiber";

// Per-frame CPU breakdown for the DBG panel (2026-12-01 phone diagnosis:
// ~700 draws but 6-11 fps, so the remaining cost has to be located on the
// device itself). A build-time Vite transform (vite.config.ts,
// frameTimingPlugin) rewrites every `useFrame(` call in src/ to
// `useTimedFrame("<file>", ...)`, so each file's per-frame callbacks are
// timed under its own name. FrameDriver times the whole frame and PerfProbe
// times gl.render; what is left over ("other") is library work such as the
// Rapier physics step. Tests don't run the transform.
type FrameCb = (state: RootState, delta: number, frame?: unknown) => void;

const scriptMs = new Map<string, number>();
let frames = 0;
let totalMs = 0;
let renderMs = 0;

export function useTimedFrame(label: string, cb: FrameCb, priority?: number) {
  return useFrame((state, delta, frame) => {
    const t = performance.now();
    try {
      cb(state, delta, frame);
    } finally {
      scriptMs.set(label, (scriptMs.get(label) ?? 0) + performance.now() - t);
    }
  }, priority);
}

export function frameBegin(): number {
  return performance.now();
}

export function frameEnd(t0: number): void {
  totalMs += performance.now() - t0;
  frames += 1;
}

export function addRenderMs(ms: number): void {
  renderMs += ms;
}

/** Averages since the last call, per frame, then resets. */
export function takeFrameReport(): string {
  if (frames === 0) return "";
  const per = (v: number) => (v / frames).toFixed(1);
  const scripts = [...scriptMs.values()].reduce((a, b) => a + b, 0);
  const top = [...scriptMs.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([k, v]) => `${k.split("/").pop()} ${per(v)}`)
    .join(" · ");
  const out =
    `cpu ${per(totalMs)} ms/frame · render ${per(renderMs)} · scripts ${per(scripts)} · other ${per(totalMs - renderMs - scripts)}\n` +
    `top ms: ${top}`;
  scriptMs.clear();
  frames = 0;
  totalMs = 0;
  renderMs = 0;
  return out;
}
