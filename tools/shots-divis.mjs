// Headless proof + screenshots for Divis: node shots-divis.mjs → /workspace/troy-2-shots/divis-*
import { chromium } from "/home/box/.npm/_npx/9833c18b2d85bc59/node_modules/playwright-core/index.mjs";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
const root = new URL("../docs", import.meta.url).pathname;
const out = "/workspace/troy-2-shots";
fs.mkdirSync(out, { recursive: true });
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
const srv = http.createServer((q, r) => {
  let p = path.join(root, decodeURIComponent(q.url.split("?")[0]));
  if (p.endsWith("/")) p += "index.html";
  fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { "content-type": types[path.extname(p)] || "application/octet-stream" }); r.end(d); } });
}).listen(8812);
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const w = (ms) => new Promise((r) => setTimeout(r, ms));
const errs = [];
const log = (...a) => console.log(...a.map((x) => (typeof x === "string" ? x : JSON.stringify(x))));
async function page(opts) {
  const p = await (await browser.newContext(opts)).newPage();
  p.on("pageerror", (e) => errs.push(String(e.stack).slice(0, 600)));
  p.on("console", (m) => m.type() === "error" && errs.push(m.text().slice(0, 400)));
  return p;
}
const T = (p, f, ...a) => p.evaluate(([f, a]) => { const t = window.__troy; return typeof t[f] === "function" ? t[f](...a) : t[f]; }, [f, a]);
async function drag(p, a, b, steps = 16) { await p.mouse.move(a.x, a.y); await p.mouse.down(); await w(90); await p.mouse.move(b.x, b.y, { steps }); await w(250); await p.mouse.up(); await w(700); }
async function tap(p, a) { await p.mouse.move(a.x, a.y); await p.mouse.down(); await w(60); await p.mouse.up(); await w(150); }
const shot = (p, n) => p.screenshot({ path: `${out}/divis-${n}.png` });
const crew = ["dedivi", "lodivi", "odivi-carrier", "cudivi", "divis", "de", "odivi", "tidivi"];

const p = await page({ viewport: { width: 1440, height: 900 } });
await p.goto("http://localhost:8812/divis/"); await w(1500); await shot(p, "00-intro");
await p.click(".play", { force: true }); await w(3200); await shot(p, "01-street");
await T(p, "approach", "loop"); await w(1500); await shot(p, "02-loop-empty");
const v0 = await T(p, "camera");
// Zoom out so street and loop are both on screen.
await p.evaluate(() => document.querySelector(".all").click()); await w(1500);
// Wrong seat: LODiVi into LOOK's seat → refused (role). Then right seats.
await drag(p, await T(p, "screen", "lodivi"), await T(p, "screen", "seat0")); await w(300);
log("wrong seat", (await T(p, "state")).seats, (await T(p, "state")).feelings);
await shot(p, "03-wrong-seat-refused");
for (const [k, id] of crew.entries()) { await drag(p, await T(p, "screen", id), await T(p, "screen", "seat" + k)); }
await w(800);
// Taken seat: drag De onto PRINT seat (taken by DiViS) → occupied.
await drag(p, await T(p, "screen", "de"), await T(p, "screen", "seat4")); await w(300);
log("taken seat", (await T(p, "state")).seats, (await T(p, "state")).feelings);
await shot(p, "04-taken-refused");
await w(1500);
const st = await T(p, "state"); log("seats", st.seats);
if (st.seats.some((s, i) => s !== i)) { await T(p, "seatAll"); await w(1500); }
await T(p, "approach", "loop"); await w(1400); await shot(p, "05-loop-full");
await w(6000); await shot(p, "06-loop-running"); log("loop", (await T(p, "state")).loop);
await w(26000); log("after laps", (await T(p, "state")).loop, (await T(p, "state")).prints);
await tap(p, await T(p, "screen", "de")); await w(250); await shot(p, "07-de-wobble");
await T(p, "approach", "shelf"); await w(1500); await shot(p, "08-shelf");
const pr = (await T(p, "state")).prints;
if (pr.length >= 2) {
  // Taken cell refusal, then a gap and a join → connected set.
  await drag(p, await T(p, "screen", "p1"), await T(p, "screen", "p0")); log("shelf taken", (await T(p, "state")).feelings.slice(-1), (await T(p, "state")).prints);
  await drag(p, await T(p, "screen", "p1"), await T(p, "screen", "cell3,3")); log("moved apart", (await T(p, "state")).prints, "sets", (await T(p, "state")).sets);
  await drag(p, await T(p, "screen", "p1"), await T(p, "screen", "cell1,0")); log("rejoined", (await T(p, "state")).prints, "sets", (await T(p, "state")).sets);
  await shot(p, "09-shelf-set");
}
await T(p, "ret"); await w(1500); const v1 = await T(p, "camera"); log("return", v1);
const ph = await page({ viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
await ph.goto("http://localhost:8812/divis/?skip"); await w(3500); await ph.screenshot({ path: `${out}/divis-10-phone.png` });
log("errors", errs);
await browser.close(); srv.close();
