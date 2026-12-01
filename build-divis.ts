import { $ } from "bun";
import { cpSync, rmSync } from "node:fs";

/** Divis builds itself (build.ts leaves docs/divis alone). */
rmSync("docs/divis", { recursive: true, force: true });
await $`bun build ./src/divis/index.html --target=browser --outdir=./docs/divis --minify`;
cpSync("src/divis/art", "docs/divis/art", { recursive: true });
console.log("built docs/divis");
