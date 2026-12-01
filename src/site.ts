/**
 * The one declarative definition of every Troy 2 page. tools/build.ts generates each page's
 * HTML boilerplate and the hub from this list; tools/catalog.ts uses it to name who uses what;
 * pages read their accent and intro glyphs from here. Add a page = add one entry + its main.ts.
 */
export type PageDef = Readonly<{
  id: string;
  /** src folder holding main.ts */
  dir: string;
  kind: "team" | "world" | "map";
  title: string;
  /** the one law this page exists to show (hub sub-label, mono, uppercase) */
  law: string;
  /** one accent per page (design tokens, style/tokens.ts) */
  accent: keyof typeof import("./style/tokens").neon;
  /** intro + hub glyphs (wordless) */
  glyphs: string;
  favicon: string;
  /** extra static folders copied next to the built page */
  assets?: readonly string[];
}>;

export const pages = [
  { id: "beast", dir: "worlds/beast", kind: "world", title: "Beast", law: "all laws · one world", accent: "red", glyphs: "🦁🚂🥁🐣👀", favicon: "🦁" },
  { id: "parade", dir: "teams/parade", kind: "team", title: "Parade", law: "line", accent: "acid", glyphs: "🥁🎺🎷", favicon: "🥁" },
  { id: "caravan", dir: "teams/caravan", kind: "team", title: "Caravan", law: "joint", accent: "amber", glyphs: "🚂🐘🐧", favicon: "🚂" },
  { id: "nest", dir: "teams/nest", kind: "team", title: "Nest", law: "family", accent: "cyan", glyphs: "🐣🐥🐤", favicon: "🐣" },
  { id: "divis", dir: "teams/divis", kind: "team", title: "Divis", law: "loop", accent: "magenta", glyphs: "👁♥⌘✂⎙✕◫⟳", favicon: "👁", assets: ["art"] },
  { id: "mix", dir: "worlds/mix", kind: "world", title: "Mix", law: "touch ≠ belong", accent: "violet", glyphs: "🚂🥁🐣", favicon: "🎪" },
  { id: "map", dir: "map", kind: "map", title: "Map", law: "the beast, mapped", accent: "cyan", glyphs: "▦", favicon: "▦" },
] as const satisfies readonly PageDef[];

export type PageId = (typeof pages)[number]["id"];
export const page = (id: PageId): PageDef => pages.find((p) => p.id === id)!;

/** Names every page defines by convention (not duplicates): tools/catalog.ts lists them as the page contract. */
export const conventions = ["play", "backdrop", "all", "areas"] as const;
