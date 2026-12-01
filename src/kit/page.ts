import { pages, type PageDef } from "../site";
import { hex, neon } from "../style/tokens";

/** This page's declarative definition (src/site.ts), chosen by the generated <html data-page>. */
export const here = (): PageDef => (pages as readonly PageDef[]).find((p) => p.id === globalThis.document?.documentElement.dataset.page) ?? pages[0];
/** The page's one accent (a number for Pixi). */
export const accent = () => neon[here().accent];
export const accentCss = () => hex(accent());
