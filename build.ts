import { $ } from "bun";
import { cpSync, rmSync, writeFileSync, mkdirSync } from "node:fs";

/** Builds the hub and the three teams as static pages under docs/ (GitHub Pages: /docs). */
rmSync("docs", { recursive: true, force: true });
mkdirSync("docs", { recursive: true });
for (const team of ["parade", "caravan", "nest"]) {
  await $`bun build ./src/${team}/index.html --target=browser --outdir=./docs/${team} --minify`;
}
cpSync("src/hub", "docs", { recursive: true });
writeFileSync("docs/.nojekyll", "");
console.log("built docs/ (hub + parade + caravan + nest)");
