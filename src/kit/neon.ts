import { Effect } from "effect";
import { Container, GraphicsPath, type Graphics, type Texture } from "pixi.js";
import { makeTextureAssets, paintSurface, pattern, rectContour, repeat, linear, surface, type Face } from "../engine";
import { base, hex, neon } from "../style/tokens";
import type { Rect } from "./camera";
import { frames, value } from "./motor";
import { motion } from "../style/tokens";

/**
 * The cyber look, drawn by final-beast: every line here is a `surface` (or a repaint with
 * `paintSurface`), backdrops are repeat `pattern` textures from `makeTextureAssets`, area
 * frames are `rectContour`s, ticks are `repeat(linear)`. CSS only styles the HTML chrome.
 */
export const svgUrl = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`;

/** A grid cell with a bright cross at its corner: tiles into the cyber floor. */
export const gridUrl = (color: number, cell = 80) =>
  svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${cell}" height="${cell}"><rect width="${cell}" height="${cell}" fill="${hex(base.void)}"/>` +
      `<path d="M${cell - 0.5} 0V${cell}M0 ${cell - 0.5}H${cell}" stroke="${hex(base.grid)}" stroke-width="1"/>` +
      `<path d="M${cell - 6} ${cell - 0.5}h11M${cell - 0.5} ${cell - 6}v11" stroke="${hex(color)}" stroke-opacity=".55" stroke-width="1.4"/></svg>`,
  );
/** CRT scanlines: one dark line every 4px. */
export const scanUrl = svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><rect y="3" width="4" height="1" fill="#000" fill-opacity=".38"/></svg>`);

export type Skin = Readonly<{ grid: Texture; scan: Texture }>;
/** Load the page's floor textures (outside any World edit, as final-beast requires). */
export const loadSkin = (accent: number) =>
  Effect.gen(function* () {
    const assets = yield* makeTextureAssets();
    const [grid, scan] = yield* Effect.all([assets.pattern(gridUrl(accent)), assets.pattern(scanUrl)], { concurrency: 2 });
    current = { grid, scan };
    return current;
  });
let current: Skin | undefined;
/** The skin loaded by this page's prepare step (backdrops read it). */
export const skin = () => current;

/** Sharp angular contour: a rectangle with two cut corners. */
export function chamfer(r: Rect, cut = 28) {
  const { x, y, w, h } = r;
  return new GraphicsPath().poly([x + cut, y, x + w, y, x + w, y + h - cut, x + w - cut, y + h, x, y + h, x, y + cut], true);
}

/** A thin glowing line: a wide faint halo surface under a crisp core surface. */
export function glow(contour: GraphicsPath, color: number, width = 2, fill?: number, fillAlpha = 0.12) {
  const node = new Container({ eventMode: "none" });
  const halo = surface(contour, { outline: { color, width: width * 6, alpha: 0.13, join: "miter" } });
  const core = surface(contour, { ...(fill === undefined ? {} : { fill: { color: fill, alpha: fillAlpha } }), outline: { color, width, alpha: 0.95, join: "miter" } });
  node.addChild(halo, core);
  return { node, halo, core, contour };
}

/** Repaint a glow in another colour (refusal flash, lit state) — same nodes, new paint. */
export function repaintGlow(g: { halo: Graphics; core: Graphics; contour: GraphicsPath }, color: number, width = 2, fill?: number, fillAlpha = 0.12) {
  paintSurface(g.halo, g.contour, { outline: { color, width: width * 6, alpha: 0.13, join: "miter" } });
  paintSurface(g.core, g.contour, { ...(fill === undefined ? {} : { fill: { color: fill, alpha: fillAlpha } }), outline: { color, width, alpha: 0.95, join: "miter" } });
}

/** The floor: void + accent-ticked grid pattern + scanlines over the whole world rect. */
export function floor(all: Rect, skin: Skin | undefined = current) {
  const root = new Container({ eventMode: "none" });
  const r: Face = { x: all.x - 2000, y: all.y - 2000, width: all.w + 4000, height: all.h + 4000 };
  root.addChild(surface(rectContour(r), { fill: skin ? pattern(skin.grid) : { color: base.void } }));
  if (skin) root.addChild(surface(rectContour(r), { fill: pattern(skin.scan) }));
  return root;
}

/** An area's frame: a chamfered glow line with tick marks along its top edge. */
export function areaFrame(rect: Rect, color: number, inset = 24) {
  const r = { x: rect.x + inset, y: rect.y + inset, w: rect.w - inset * 2, h: rect.h - inset * 2 };
  const g = glow(chamfer(r, 40), color, 2);
  g.node.alpha = 0.55;
  const ticks = value(
    repeat(value(linear({ x: r.x + 60, y: r.y + 14 }, { x: 22, y: 0 }, Math.max(1, Math.floor((r.w - 120) / 22)))), ({ index }) =>
      surface(rectContour({ x: 0, y: 0, width: 2, height: index % 5 ? 6 : 14 }), { fill: { color, alpha: 0.5 } }),
    ),
  );
  g.node.addChild(ticks.root);
  breathing.push(g.halo);
  return g;
}
/** The world breathes: every area frame's halo swells and fades on one slow clock. */
const breathing: Graphics[] = [];
frames((t) => {
  const k = 0.55 + 0.45 * Math.sin((t / motion.breathe) * Math.PI * 2);
  for (const h of breathing) if (!h.destroyed) h.alpha = k;
}, true);

export { base, neon };
