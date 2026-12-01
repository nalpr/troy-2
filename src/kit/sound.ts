/** Tiny Web Audio voice (browser built-in, no library). Quiet by default, kid-safe levels. */
let ctx: AudioContext | undefined;
let master: GainNode | undefined;
let muted = localStorage.getItem("troy2-muted") === "1";

export function unlock() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.22;
    const limiter = ctx.createDynamicsCompressor();
    master.connect(limiter).connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume();
}
window.addEventListener("pointerdown", unlock, { capture: true, passive: true });

export const isMuted = () => muted;
export function setMuted(on: boolean) {
  muted = on;
  localStorage.setItem("troy2-muted", on ? "1" : "0");
  if (master && ctx) master.gain.setTargetAtTime(on ? 0 : 0.22, ctx.currentTime, 0.05);
}

export function tone(
  freq: number,
  opts: { dur?: number; type?: OscillatorType; gain?: number; slide?: number; delay?: number } = {},
) {
  if (!ctx || !master || muted) return;
  const t = ctx.currentTime + (opts.delay ?? 0);
  const dur = opts.dur ?? 0.25;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = opts.type ?? "triangle";
  osc.frequency.setValueAtTime(freq, t);
  if (opts.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq * opts.slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.5, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

export function noise(dur = 0.12, gain = 0.25, high = 4000) {
  if (!ctx || !master || muted) return;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = high;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(master);
  src.start();
}

export const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);
export const pentatonic = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
export const boop = (pitch = 1) => tone(520 * pitch, { dur: 0.18, type: "sine", slide: 1.6, gain: 0.4 });
export const pop = () => tone(300, { dur: 0.12, type: "square", slide: 3, gain: 0.18 });
export const clunk = () => {
  tone(90, { dur: 0.2, type: "square", slide: 0.5, gain: 0.35 });
  noise(0.08, 0.3, 1800);
};
export const cheer = () => [0, 4, 7, 12].forEach((n, i) => tone(midi(72 + n), { dur: 0.22, delay: i * 0.07, gain: 0.3 }));
