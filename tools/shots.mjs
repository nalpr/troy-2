// Headless proof + screenshots: node shots.mjs [team] — serves docs/ and drives each team.
import { chromium } from "/home/box/.npm/_npx/9833c18b2d85bc59/node_modules/playwright-core/index.mjs";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
const root = new URL("../docs", import.meta.url).pathname;
const out = "/workspace/troy-2-shots";
fs.mkdirSync(out, { recursive: true });
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => {
  let p = path.join(root, decodeURIComponent(q.url.split("?")[0]));
  if (p.endsWith("/")) p += "index.html";
  fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { "content-type": types[path.extname(p)] || "application/octet-stream" }); r.end(d); } });
}).listen(8811);
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const w = (ms) => new Promise((r) => setTimeout(r, ms));
const only = process.argv[2];
const errs = [];
const phone = { viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
const desk = { viewport: { width: 1440, height: 900 } };
const evidencePath = new URL("../catalog/evidence.json", import.meta.url).pathname;
const evidence = process.env.EVIDENCE === "fresh" || !fs.existsSync(evidencePath) ? {} : JSON.parse(fs.readFileSync(evidencePath, "utf8"));
async function page(opts) {
  const ctx = await browser.newContext(opts);
  await ctx.exposeBinding("__evidence", ({ page: pg }, reason) => {
    const id = new URL(pg.url()).pathname.split("/").filter(Boolean)[0] ?? "hub";
    const set = new Set(evidence[id] ?? []); set.add(String(reason)); evidence[id] = [...set].sort();
  });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errs.push(String(e.stack).slice(0, 600)));
  p.on("console", (m) => m.type() === "error" && errs.push(m.text().slice(0, 400)));
  return p;
}
const T = (p, f, ...a) => p.evaluate(([f, a]) => { const t = window.__troy; return typeof t[f] === "function" ? t[f](...a) : t[f]; }, [f, a]);
async function drag(p, a, b, steps = 14) { await p.mouse.move(a.x, a.y); await p.mouse.down(); await w(80); await p.mouse.move(b.x, b.y, { steps }); await w(250); await p.mouse.up(); await w(500); }
async function tap(p, a) { await p.mouse.move(a.x, a.y); await p.mouse.down(); await w(60); await p.mouse.up(); await w(120); }
const log = (...a) => console.log(...a);
const shot = (p, n) => p.screenshot({ path: `${out}/${n}.png` });

if (!only || only === "hub" || only === "all") {
  const p = await page(desk); await p.goto("http://localhost:8811/"); await w(800); await shot(p, "00-hub-desktop");
  const q = await page(phone); await q.goto("http://localhost:8811/"); await w(800); await shot(q, "00-hub-phone");
}
const teams = (await import("./shots-teams.mjs")).default;
for (const [name, run] of Object.entries(teams)) {
  if (only && only !== name && only !== "all") continue;
  try { await run({ page, T, drag, tap, w, log, shot }); } catch (e) { errs.push(`${name}: ${e.stack}`); }
}
fs.writeFileSync(evidencePath, JSON.stringify(Object.fromEntries(Object.entries(evidence).sort()), null, 1) + "\n");
log("errors:", errs.length ? errs : "none");
await browser.close(); srv.close();
