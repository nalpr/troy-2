import { $ } from "bun";
import { cpSync, rmSync, writeFileSync, mkdirSync } from "node:fs";

/** Builds the hub and the three teams as static pages under docs/ (GitHub Pages: /docs). */
// Only our own folders are rebuilt: other teams (e.g. docs/divis) build themselves.
mkdirSync("docs", { recursive: true });
for (const team of ["parade", "caravan", "nest", "mix", "beast"]) {
  rmSync(`docs/${team}`, { recursive: true, force: true });
  if (!(await Bun.file(`src/${team}/index.html`).exists())) continue;
  await $`bun build ./src/${team}/index.html --target=browser --outdir=./docs/${team} --minify`;
}
cpSync("src/hub", "docs", { recursive: true });  // hub files only (index.html, hub.css)
writeFileSync("docs/.nojekyll", "");
console.log("built docs/ (hub + parade + caravan + nest)");
