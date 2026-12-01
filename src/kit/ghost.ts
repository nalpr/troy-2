import type { PointData } from "pixi.js";

/**
 * Wordless hints: a ghost hand that performs a gesture over the live World. Steps are screen
 * points; `down` presses, otherwise the hand hovers. It hides on the first real touch and comes
 * back with the next hint after a quiet spell.
 */
export type Step = Readonly<{ at: PointData; down?: boolean; ms?: number; pinch?: number }>;
export type Hint = () => readonly Step[] | undefined;

const hand = `<svg viewBox="0 0 64 64" width="64" height="64"><path d="M24 6c3 0 5 2 5 5v17l2-1V20c0-3 2-5 5-5s5 2 5 5v9l2-1c0-3 2-5 5-5s5 2 5 5v14c0 10-7 18-17 18h-4c-6 0-11-3-14-8L9 38c-2-3-1-6 2-7s5 0 7 2l1 2V11c0-3 2-5 5-5z" fill="#05040a" style="stroke: var(--accent)" stroke-width="2.5" stroke-linejoin="round"/></svg>`;

export function ghost(hints: readonly Hint[], idleMs = 9000) {
  const el = document.createElement("div");
  el.className = "ghost";
  el.innerHTML = `<div class="ring"></div>${hand}`;
  const twin = el.cloneNode(true) as HTMLDivElement;
  document.body.append(el, twin);
  let index = 0;
  let running = false;
  let token = 0;
  let idle: number | undefined;
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const place = (node: HTMLElement, at: PointData, down: boolean) => {
    node.style.transform = `translate(${at.x - 18}px, ${at.y - 6}px) scale(${down ? 0.86 : 1})`;
    node.classList.toggle("down", down);
  };
  async function perform(steps: readonly Step[], mine: number) {
    el.classList.add("on");
    for (let loop = 0; loop < 3 && mine === token; loop++) {
      el.style.transition = "none";
      place(el, steps[0]!.at, false);
      await wait(350);
      for (const s of steps) {
        if (mine !== token) return;
        el.style.transition = `transform ${s.ms ?? 600}ms cubic-bezier(.45,.05,.35,1)`;
        place(el, s.at, Boolean(s.down));
        if (s.pinch) {
          twin.classList.add("on");
          twin.style.transition = el.style.transition;
          place(twin, { x: s.at.x + s.pinch, y: s.at.y + s.pinch * 0.4 }, true);
        } else twin.classList.remove("on");
        await wait(s.ms ?? 600);
      }
      await wait(700);
    }
    el.classList.remove("on");
    twin.classList.remove("on");
  }
  async function next() {
    if (running) return;
    for (let tries = 0; tries < hints.length; tries++) {
      const steps = hints[index % hints.length]!();
      index++;
      if (steps?.length) {
        running = true;
        const mine = ++token;
        await perform(steps, mine);
        running = false;
        if (mine === token) schedule();
        return;
      }
    }
  }
  function schedule(ms = idleMs) {
    clearTimeout(idle);
    idle = window.setTimeout(next, ms);
  }
  window.addEventListener(
    "pointerdown",
    (e) => {
      if (!e.isTrusted) return;
      token++;
      running = false;
      el.classList.remove("on");
      twin.classList.remove("on");
      schedule();
    },
    { capture: true },
  );
  return { start: (ms = 600) => schedule(ms), next };
}
