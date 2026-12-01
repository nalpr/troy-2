import { $ } from "bun";
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { pages, type PageDef } from "../src/site";
import { cssTokens, hex, neon } from "../src/style/tokens";

/**
 * Builds every page in src/site.ts into docs/<id>/ (GitHub Pages: /docs) and the hub into docs/.
 * Page HTML is generated from the one declarative PageDef — no per-page boilerplate files.
 */
const gen = ".gen"; // rebuildable
rmSync(gen, { recursive: true, force: true });
mkdirSync("docs", { recursive: true });

const icon = (g: string) =>
  `data:image/svg+xml,<svg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 100 100%27><rect width=%27100%27 height=%27100%27 fill=%27%2305040a%27/><text x=%2750%27 y=%2772%27 font-size=%2766%27 text-anchor=%27middle%27>${encodeURIComponent(g)}</text></svg>`;

function html(p: PageDef) {
  return `<!doctype html>
<html lang="en" data-page="${p.id}" style="--accent: ${hex(neon[p.accent])}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" />
    <meta name="theme-color" content="#05040a" />
    <title>TROY·2 // ${p.title.toUpperCase()}</title>
    <link rel="icon" href="${icon(p.favicon)}" />
    <style>${cssTokens()}</style>
    <link rel="stylesheet" href="../../src/style/troy.css" />
    <script type="module" src="../../src/${p.dir}/main.ts"></script>
  </head>
  <body>
    <div id="world"></div>
  </body>
</html>
`;
}

for (const p of pages as readonly PageDef[]) {
  mkdirSync(`${gen}/${p.id}`, { recursive: true });
  writeFileSync(`${gen}/${p.id}/index.html`, html(p));
  rmSync(`docs/${p.id}`, { recursive: true, force: true });
  await $`bun build ./${gen}/${p.id}/index.html --target=browser --outdir=./docs/${p.id} --minify`.quiet();
  for (const a of p.assets ?? []) cpSync(`src/${p.dir}/${a}`, `docs/${p.id}/${a}`, { recursive: true });
}

// Hub: one angular frame per page, generated from the same list.
const cards = pages
  .map(
    (p, i) => `      <a class="card ${p.kind}" href="./${p.id}/" style="--c: ${hex(neon[p.accent])}; --i: ${i}" aria-label="${p.title}: ${p.law}">
        <span class="no">${String(i).padStart(2, "0")}</span>
        <span class="glyphs" aria-hidden="true">${[...new Intl.Segmenter().segment(p.glyphs)].map(({ segment: g }) => g).map((g, k) => `<b style="--k:${k}">${g}</b>`).join("")}</span>
        <span class="name">${p.title.toUpperCase()}</span>
        <span class="law">${p.law}</span>
      </a>`,
  )
  .join("\n");
writeFileSync(
  "docs/index.html",
  `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="theme-color" content="#05040a" />
    <title>TROY·2</title>
    <link rel="icon" href="${icon("🦁")}" />
    <style>${cssTokens()}</style>
    <link rel="stylesheet" href="./hub.css" />
  </head>
  <body>
    <header>
      <h1 data-text="TROY·2">TROY<i>·</i>2</h1>
      <p class="sub">final-beast // ${pages.length} worlds</p>
    </header>
    <main class="grid">
${cards}
    </main>
    <footer><a href="https://github.com/nalpr/final-beast">final-beast</a> · pixi 8 · effect · xstate</footer>
  </body>
</html>
`,
);
cpSync("src/style/hub.css", "docs/hub.css");
writeFileSync("docs/.nojekyll", "");
console.log(`built docs/: hub + ${pages.map((p) => p.id).join(" ")}`);
