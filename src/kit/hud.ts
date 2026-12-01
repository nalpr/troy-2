import type { Camera, Rect } from "./camera";
import { isMuted, setMuted, unlock } from "./sound";
import { hex, neon } from "../style/tokens";
import { here } from "./page";

const icon = {
  home: `<svg viewBox="0 0 24 24"><path d="M4 20V10l8-6 8 6v10h-5v-6H9v6z"/></svg>`,
  all: `<svg viewBox="0 0 24 24"><path d="M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6"/></svg>`,
  back: `<svg viewBox="0 0 24 24"><path d="M9 4 3 10l6 6M3 10h12a6 6 0 0 1 0 12h-3"/></svg>`,
  sound: `<svg viewBox="0 0 24 24"><path d="M3 9h4l6-5v16l-6-5H3z"/><path class="w" d="M16 8a5 5 0 0 1 0 8M19 5a9 9 0 0 1 0 14"/></svg>`,
};

/** Wordless chrome: icons only (aria-labels for screen readers). */
export function hud(camera: Camera, team: { focus: () => Rect }) {
  const bar = document.createElement("nav");
  bar.className = "hud";
  bar.innerHTML = `
    <a class="btn home" href="../" aria-label="home">${icon.home}</a>
    <div class="chips"></div>
    <div class="tools">
      <button class="btn all" aria-label="see everything">${icon.all}</button>
      <button class="btn back" aria-label="go back">${icon.back}</button>
      <button class="btn sound" aria-label="sound">${icon.sound}</button>
    </div>`;
  document.body.append(bar);
  const chips = bar.querySelector(".chips")!;
  for (const area of camera.areas) {
    const b = document.createElement("button");
    b.className = "chip";
    b.dataset.area = area.id;
    b.style.setProperty("--c", area.color);
    b.textContent = area.icon;
    b.setAttribute("aria-label", area.id);
    b.onclick = () => camera.approach(area);
    chips.append(b);
  }
  const $ = (s: string) => bar.querySelector<HTMLButtonElement>(s)!;
  $(".all").onclick = () => camera.overview();
  void team; // Focus stays a camera verb (ghost hints, tests); its button went: less chrome.
  $(".back").onclick = () => camera.ret();
  const sound = $(".sound");
  const paintSound = () => sound.classList.toggle("off", isMuted());
  sound.onclick = () => {
    unlock();
    setMuted(!isMuted());
    paintSound();
  };
  paintSound();
  const sync = () => {
    $(".back").disabled = !camera.canReturn;
    for (const c of chips.querySelectorAll<HTMLElement>(".chip"))
      c.classList.toggle("on", c.dataset.area === camera.current?.id);
  };
  camera.onChange(sync);
  sync();
  // Less clutter: the chrome fades after a quiet spell and wakes on any touch.
  let quiet = 0;
  const wake = () => {
    document.body.classList.remove("calm");
    clearTimeout(quiet);
    quiet = window.setTimeout(() => document.body.classList.add("calm"), 3200);
  };
  for (const ev of ["pointerdown", "pointermove", "wheel", "keydown"]) window.addEventListener(ev, wake, { passive: true });
  wake();
}

/** Wordless intro card: three big pictures and a play button. */
/** Set when a World restarts in place (no intro the second time). */
export const session = { woke: false };
export function intro(onGo: () => void) {
  const def = here();
  const glyphs = def.glyphs;
  const color = hex(neon[def.accent]);
  const el = document.createElement("div");
  el.className = "intro";
  el.style.setProperty("--c", color);
  el.innerHTML = `<div class="sheet"><div class="glyphs">${[...new Intl.Segmenter().segment(glyphs)].map((g) => g.segment)
    .filter((g) => g.trim())
    .map((g, i) => `<span style="--i:${i}">${g}</span>`)
    .join("")}</div><button class="play" aria-label="play">▶</button></div>`;
  document.body.append(el);
  const go = () => {
    if (el.classList.contains("gone")) return;
    unlock();
    el.classList.add("gone");
    setTimeout(() => el.remove(), 600);
    onGo();
  };
  el.querySelector("button")!.addEventListener("click", go);
  if (session.woke || new URL(location.href).searchParams.has("skip")) go();
  return go;
}
