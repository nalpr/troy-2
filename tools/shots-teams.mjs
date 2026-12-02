const base = "http://localhost:8811";
const teams = {
  async parade({ page, T, drag, tap, w, log, shot }) {
    const p = await page({ viewport: { width: 1440, height: 900 } });
    await p.goto(`${base}/parade/`); await w(1200); await shot(p, "10-parade-intro");
    await p.click(".play", { force: true }); await w(2600); await shot(p, "11-parade-overview");
    log("parade start", await T(p, "state"), await T(p, "camera"));
    await T(p, "focus"); await w(1200); await shot(p, "12-parade-focus");
    const s0 = await T(p, "state");
    await drag(p, await T(p, "screen", "m5"), { ...(await T(p, "screen", "m5")), x: (await T(p, "screen", "m5")).x + 220 });
    const s1 = await T(p, "state"); log("stretch end", s0.spacing, "->", s1.spacing, s1.xs);
    await shot(p, "13-parade-stretched");
    await tap(p, await T(p, "screen", "m2")); await w(150); const hop = await T(p, "state"); log("hop ys", hop.ys); await shot(p, "14-parade-hop");
    await w(3000); log("marched", (await T(p, "state")).xs);
    // Touching is not belonging: drop a friend right against the band, then into the front slot.
    await T(p, "approach", "meadow"); await w(1400);
    const v0 = await T(p, "camera");
    const f0 = await T(p, "screen", "f0"); const m3 = await T(p, "screen", "m3");
    await drag(p, f0, { x: m3.x + 10, y: m3.y + 20 }); await w(400);
    log("friend touching band → joined?", (await T(p, "state")).joined);
    await shot(p, "15-parade-touching");
    const slot = await T(p, "slot"); const f0b = await T(p, "screen", "f0");
    await drag(p, f0b, { x: slot.x, y: slot.y + 30 }, 20); await w(900);
    const js = await T(p, "state"); log("friend in slot → joined", js.joined, js.xs);
    await shot(p, "16-parade-joined");
    await T(p, "approach", "night"); await w(1300); await shot(p, "17-parade-night-area");
    await T(p, "ret"); await w(1300); const v1 = await T(p, "camera");
    log("return exact:", JSON.stringify(v0.view) === JSON.stringify(v1.view), v0.view, v1.view);
  },
};
teams.caravan = async ({ page, T, drag, tap, w, log, shot }) => {
  const p = await page({ viewport: { width: 1440, height: 900 } });
  await p.goto(`${base}/caravan/`); await w(1000); await shot(p, "20-caravan-intro");
  await p.click(".play", { force: true }); await w(3000); await shot(p, "21-caravan-overview");
  log("caravan", await T(p, "state"));
  await T(p, "focus"); await w(1500); await shot(p, "22-caravan-focus");
  const before = await T(p, "state");
  const a = await T(p, "screen", "t2");
  await drag(p, a, { x: a.x + 80, y: a.y - 200 });
  const mid = await T(p, "state"); log("dragged wagon: engine moved", before.engine, "->", mid.engine, "gaps", mid.gaps);
  await shot(p, "23-caravan-yank");
  await w(2500); log("back on rails", await T(p, "state"));
  // Couple a loose wagon: bring it to the tail (touching), then tap the glowing hitch.
  await T(p, "approach", "snow"); await w(1500);
  const lw = await T(p, "screen", "l1");
  let tail = await T(p, "tailRear");
  await drag(p, lw, { x: tail.x - 30, y: tail.y - 30 }, 20);
  await w(700);
  log("touching tail → cars", (await T(p, "state")).cars, "hitch", await T(p, "hitch"));
  const tl = await T(p, "tailRear"); const lw2 = await T(p, "screen", "l1");
  await shot(p, "24-caravan-hitch-glows");
  let h = await T(p, "hitch");
  if (!h) { await drag(p, lw2, { x: tl.x - 40, y: tl.y }, 20); await w(600); h = await T(p, "hitch"); }
  if (h) { await tap(p, h); await w(900); }
  const c = await T(p, "state"); log("after hitch tap", c.cars, c.couplings, "gaps", c.gaps);
  await T(p, "focus"); await w(1300); await shot(p, "25-caravan-coupled");
  await w(2500); await shot(p, "26-caravan-running");
  const u = await T(p, "unhitch"); await tap(p, u); await w(900);
  log("after unhitch", (await T(p, "state")).cars, (await T(p, "state")).loose);
  await shot(p, "27-caravan-uncoupled");
};

teams.nest = async ({ page, T, drag, tap, w, log, shot }) => {
  const p = await page({ viewport: { width: 1440, height: 900 } });
  await p.goto(`${base}/nest/`); await w(1000); await shot(p, "30-nest-intro");
  await p.click(".play", { force: true }); await w(3000); await shot(p, "31-nest-overview");
  await T(p, "approach", "meadow"); await w(1500);
  log("nest camera", await T(p, "camera"));
  await shot(p, "32-nest-meadow");
  await T(p, "ret"); await w(1300); // lasso from the overview so the loop fits on screen
  // Lasso: hold still on empty ground, then draw a loop around the meadow puffs.
  const st = await T(p, "state");
  const ids = [4, 5, 6, 7];
  const pts = ids.map((i) => st.pos[i]);
  const cx = pts.reduce((a, q) => a + q[0], 0) / 4, cy = pts.reduce((a, q) => a + q[1], 0) / 4;
  const r = Math.max(...pts.map((q) => Math.hypot(q[0] - cx, q[1] - cy))) + 130;
  const ring = []; for (let k = 0; k <= 24; k++) ring.push(await T(p, "world2screen", cx + Math.cos(k / 24 * 6.283) * r, cy + Math.sin(k / 24 * 6.283) * r));
  await p.mouse.move(ring[0].x, ring[0].y); await p.mouse.down(); await w(600);
  for (const q of ring.slice(1)) { await p.mouse.move(q.x, q.y, { steps: 2 }); await w(15); }
  await shot(p, "33-nest-lasso-drawing");
  await p.mouse.up(); await w(800);
  const fam = await T(p, "state"); log("families", fam.families, "camera after lasso", await T(p, "camera"));
  await shot(p, "34-nest-family");
  const f0 = fam.families[0];
  if (f0) {
    const a = await T(p, "screen", "p" + f0[0]);
    await drag(p, a, { x: a.x + 150, y: a.y + 40 });
    await w(300); await shot(p, "35-nest-carried");
    await w(2500); log("after rally", (await T(p, "state")).families, (await T(p, "state")).lastLeave);
    await shot(p, "36-nest-rally");
    await tap(p, await T(p, "screen", "p" + f0[1])); await w(200); await shot(p, "37-nest-chord");
    const b = await T(p, "screen", "p" + f0[2]);
    await drag(p, b, { x: b.x < 700 ? b.x + 650 : b.x - 650, y: b.y }, 24); await w(600);
    log("carried far away → families", (await T(p, "state")).families, (await T(p, "state")).lastLeave);
    await shot(p, "38-nest-left-family");
  }
  await T(p, "ret"); await w(1200); log("return", await T(p, "camera"));
};
teams.phone = async ({ page, T, w, log, shot }) => {
  for (const team of ["parade", "caravan", "nest"]) {
    const p = await page({ viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    await p.goto(`${base}/${team}/`); await w(900); await shot(p, `4${team[0]}-phone-${team}-intro`);
    await p.tap(".play", { force: true }); await w(2800);
    await shot(p, `4${team[0]}-phone-${team}-overview`);
    // Two-finger pinch out in the middle, through CDP touch events.
    const cdp = await p.context().newCDPSession(p);
    const c = { x: 206, y: 430 };
    const t = (d) => [{ x: c.x - d, y: c.y, id: 1 }, { x: c.x + d, y: c.y, id: 2 }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: t(30) });
    for (let d = 30; d <= 150; d += 10) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: t(d) }); await w(20); }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await w(1700);
    log(team, "after pinch", await T(p, "camera"));
    await shot(p, `4${team[0]}-phone-${team}-pinched`);
  }
};
teams.r2caravan = async ({ page, T, drag, tap, w, log, shot }) => {
  const p = await page({ viewport: { width: 1440, height: 900 } });
  await p.goto(`${base}/caravan/?skip`); await w(3500);
  await T(p, "approach", "snow"); await w(1500);
  await shot(p, "r2-caravan-yard");
  // Taken cell: drop the middle wagon onto the left wagon's cell → OccupancyRejected.
  const a = await T(p, "screen", "l1");
  await p.evaluate(() => window.__troy.ret());
  await w(1200);
  const a2 = await T(p, "screen", "l1"); const target = await T(p, "cellScreen", -4, 0);
  await drag(p, a2, target, 20); await w(250);
  await shot(p, "r2-caravan-refused");
  await w(1200);
  log("refused:", (await T(p, "state")).yard, (await T(p, "state")).feelings);
  const a3 = await T(p, "screen", "l1"); const free = await T(p, "cellScreen", 1, 1);
  await drag(p, a3, { x: free.x + 15, y: free.y - 10 }, 20); await w(1500);
  log("parked:", (await T(p, "state")).yard);
  await T(p, "focus"); await w(1500); await shot(p, "r2-caravan-creature");
  void a;
};

teams.r2parade = async ({ page, T, drag, tap, w, log, shot }) => {
  const p = await page({ viewport: { width: 1440, height: 900 } });
  await p.goto(`${base}/parade/?skip`); await w(3500);
  await T(p, "focus"); await w(1500);
  // Grab by the instrument: lift (world feedback swapped).
  const g = await T(p, "grip", 2);
  await p.mouse.move(g.x, g.y); await p.mouse.down(); await w(120); await p.mouse.move(g.x + 60, g.y - 30, { steps: 8 }); await w(400);
  await shot(p, "r2-parade-instrument-grab");
  await p.mouse.up(); await w(500);
  const s0 = await T(p, "state");
  await T(p, "lineUp"); await w(1200);
  const s1 = await T(p, "state");
  await T(p, "focus"); await w(1300);
  await shot(p, "r2-parade-lined-up");
  log("line up: friends joined", s1.joined, "feelings", await T(p, "feelings"));
  await T(p, "lineUp"); await w(500);
  await shot(p, "r2-parade-refuses-zigzag");
  log("zigzag refused →", await T(p, "feelings"), "spacing still equal", (await T(p, "state")).xs);
  // double-tap on empty sky
  await p.mouse.click(700, 120); await w(120); await p.mouse.click(700, 120); await w(800);
  log("double tap → feelings", await T(p, "feelings"));
  void s0; void drag; void tap;
};

teams.r2nest = async ({ page, T, drag, w, log, shot }) => {
  const p = await page({ viewport: { width: 1440, height: 900 } });
  await p.goto(`${base}/nest/?skip`); await w(3500);
  await T(p, "ret"); await w(1300);
  const lasso = async (ids, pad = 130) => {
    const st = await T(p, "state");
    const pts = ids.map((i) => st.pos[i]);
    const cx = pts.reduce((a, q) => a + q[0], 0) / pts.length, cy = pts.reduce((a, q) => a + q[1], 0) / pts.length;
    const r = Math.max(...pts.map((q) => Math.hypot(q[0] - cx, q[1] - cy))) + pad;
    const ring = []; for (let k = 0; k <= 24; k++) ring.push(await T(p, "world2screen", cx + Math.cos(k / 24 * 6.283) * r, cy + Math.sin(k / 24 * 6.283) * r));
    await p.mouse.move(ring[0].x, ring[0].y); await p.mouse.down(); await w(600);
    for (const q of ring.slice(1)) { await p.mouse.move(q.x, q.y, { steps: 2 }); await w(15); }
    await p.mouse.up(); await w(900);
  };
  for (const pad of [130, 160, 190]) { await lasso([4, 5, 6, 7], pad); if ((await T(p, "state")).families.length) break; }
  const fam = (await T(p, "state")).families;
  log("family", fam, "nests", await T(p, "nests"));
  await T(p, "approach", "meadow"); await w(1500);
  await shot(p, "r2-nest-quilt");
  await T(p, "ret"); await w(1300);
  const f = fam[0];
  await w(4000); // the family gathers
  await T(p, "approach", "meadow"); await w(1400);
  log("gathered nests", await T(p, "nests"));
  await shot(p, "r2-nest-quilt-gathered");
  await T(p, "gather", f); await w(300); // the same family again (the lasso's own path) → mount refused
  log("same family again → feelings", (await T(p, "feelings")).slice(-8), "families", (await T(p, "state")).families);
  await shot(p, "r2-nest-already-family");
  // Stretch: hold one puff far away (still held) → its ground splits → apart
  const a = await T(p, "screen", "p" + f[0]);
  await p.mouse.move(a.x, a.y); await p.mouse.down(); await w(100);
  await p.mouse.move(a.x < 700 ? a.x + 650 : a.x - 650, 160, { steps: 24 }); await w(900);
  await shot(p, "r2-nest-missing-you");
  log("stretched → nests", await T(p, "nests"), "feelings", (await T(p, "feelings")).slice(-6));
  await p.mouse.up(); await w(2500);
  log("after rally nests", await T(p, "nests"));
  void drag;
};

teams.r2mix = async ({ page, T, w, log, shot }) => {
  const p = await page({ viewport: { width: 1440, height: 900 } });
  await p.goto(`${base}/mix/?skip`); await w(3500);
  await shot(p, "r2-mix-platform");
  // Wait until the train crawls along the platform, then carry riders onto seats.
  for (let i = 0; i < 40; i++) { const st = await T(p, "state"); const e = await T(p, "seatScreen", 0); if (e.x > 350 && e.x < 1100 && e.y < 500) break; await w(300); }
  const carry = async (ri, k) => {
    const a = await T(p, "screen", "r" + ri);
    await p.mouse.move(a.x, a.y); await p.mouse.down(); await w(120);
    const b = await T(p, "seatScreen", k);
    await p.mouse.move(b.x, b.y, { steps: 12 }); await w(150);
    const b2 = await T(p, "seatScreen", k);
    await p.mouse.move(b2.x, b2.y, { steps: 3 }); await w(150);
    await p.mouse.up(); await w(700);
  };
  await carry(0, 0);
  await carry(1, 1);
  log("after boarding", (await T(p, "state")).seats);
  await carry(2, 1); // taken seat
  log("taken seat →", (await T(p, "feelings")).slice(-3), (await T(p, "state")).seats);
  await shot(p, "r2-mix-taken-seat");
  await w(4000);
  await T(p, "focus"); await w(1500);
  await shot(p, "r2-mix-riding");
  log("riding", (await T(p, "state")));
  const r = await T(p, "screen", "r0"); await p.mouse.click(r.x, r.y - 10); await w(800);
  log("tap rider → hop off", (await T(p, "state")).seats);
};

teams.r3caravan = async ({ page, T, w, log, shot }) => {
  const p = await page({ viewport: { width: 1440, height: 900 } });
  await p.goto(`${base}/caravan/?skip`); await w(3500);
  await T(p, "approach", "snow"); await w(1500);
  const a = await T(p, "screen", "l1");
  await p.mouse.move(a.x, a.y); await p.mouse.down(); await w(100);
  const c = await T(p, "cellScreen", -4, 0);
  await p.mouse.move(c.x, c.y, { steps: 12 }); await w(300);
  await shot(p, "r3-caravan-cell-taken");
  const c2 = await T(p, "cellScreen", 2, -1);
  await p.mouse.move(c2.x, c2.y, { steps: 8 }); await w(300);
  await shot(p, "r3-caravan-cell-free");
  await p.mouse.up(); await w(800);
  log("yard", (await T(p, "state")).yard);
  await T(p, "focus"); await w(1400);
  await T(p, "peek", "t2"); await w(250);
  await shot(p, "r3-caravan-who-comes");
  log("peek train car → moved", await T(p, "lastPeek"), "of train", (await T(p, "state")).cars);
  await T(p, "peek", "l0"); await w(300);
  log("peek loose wagon → moved", await T(p, "lastPeek"));
  // a real double tap on the engine
  const e = await T(p, "screen", "t0");
  await p.mouse.click(e.x, e.y); await w(120); await p.mouse.click(e.x, e.y); await w(400);
  log("double-tap engine → moved", await T(p, "lastPeek"));
};

teams.r3parade = async ({ page, T, w, log, shot }) => {
  const p = await page({ viewport: { width: 1440, height: 900 } });
  await p.goto(`${base}/parade/?skip`); await w(3500);
  await T(p, "focus"); await w(1500);
  await T(p, "lineUp"); await w(900);
  await T(p, "lineUp"); await w(350);
  await shot(p, "r3-parade-names-the-link");
  log("zig-zag culprit link", await T(p, "culprit"), "feelings", (await T(p, "feelings")).slice(-3));
};
teams.r3nest = async ({ page, T, w, log, shot }) => {
  const p = await page({ viewport: { width: 1440, height: 900 } });
  await p.goto(`${base}/nest/?skip`); await w(3500);
  await T(p, "approach", "meadow"); await w(1500);
  // a real tap on the tulips (empty ground)
  const at = await T(p, "world2screen", -300, 300);
  await p.mouse.click(at.x, at.y); await w(400);
  log("tap tulips →", await T(p, "tulips"));
  for (let i = 0; i < 2; i++) { await T(p, "grow"); await w(300); }
  log("grown →", await T(p, "tulips"));
  await shot(p, "r3-nest-tulips-3072");
  await T(p, "grow"); await w(300);
  log("one more →", await T(p, "tulips"), (await T(p, "feelings")).slice(-1));
  await shot(p, "r3-nest-tulips-refused");
  // lasso around nobody → GestureRejected target
  const c = await T(p, "world2screen", 300, -380);
  await p.mouse.move(c.x + 60, c.y); await p.mouse.down(); await w(600);
  for (let k = 1; k <= 16; k++) { await p.mouse.move(c.x + Math.cos(k / 16 * 6.283) * 60, c.y + Math.sin(k / 16 * 6.283) * 40, { steps: 2 }); await w(15); }
  await p.mouse.up(); await w(300);
  log("empty lasso →", (await T(p, "feelings")).slice(-1));
  await shot(p, "r3-nest-empty-lasso");
  await T(p, "gather", [0,1,2,3,4,5,6,7,8,9,10,11]); await w(2500);
  log("everyone one family →", await T(p, "nests"), (await T(p, "feelings")).slice(-2));
  await T(p, "ret"); await w(1400);
  await shot(p, "r3-nest-too-big");
};

teams.r3divis = async ({ page, T, w, log, shot, drag }) => {
  const p = await page({ viewport: { width: 1440, height: 900 } });
  await p.goto(`${base}/divis/?skip`); await w(3500);
  await T(p, "seatAll"); await w(1500);
  await T(p, "approach", "loop"); await w(1400);
  let carryShot = false, failSeen = false;
  for (let i = 0; i < 70; i++) {
    const c = await T(p, "carry");
    if (!carryShot && c === "walk") { await w(500); await shot(p, "r3-divis-odivi-carries"); carryShot = true; }
    const f = await T(p, "state");
    if (!failSeen && f.feelings.includes("TextureUnavailable")) { failSeen = true; await shot(p, "r3-divis-print-fails"); }
    if (typeof c === "number" && c >= 2) break;
    await w(500);
  }
  log("carries", await T(p, "carry"), "handover pose", await T(p, "handover"), "prints", (await T(p, "state")).prints, "feelings", (await T(p, "state")).feelings);
  await T(p, "lineUp"); await w(800);
  log("lined", await T(p, "lined"), await T(p, "xs"));
  await T(p, "ret"); await w(1400);
  // drag the last div: the line stretches (equal spacing between the two ends)
  const a = await T(p, "screen", "tidivi");
  await drag(p, a, { x: a.x + 120, y: a.y - 60 });
  log("stretched", await T(p, "xs"));
  await shot(p, "r3-divis-crew-line");
  await T(p, "lineUp"); await w(800);
  log("let go", await T(p, "lined"), await T(p, "xs"));
};

teams.dbgdivis = async ({ page, T, w, log }) => {
  const p = await page({ viewport: { width: 1440, height: 900 } });
  await p.goto(`${base}/divis/?skip`); await w(3500);
  await T(p, "seatAll"); await w(1500);
  for (let i = 0; i < 60; i++) { const c = await T(p, "carry"); log(i, c, JSON.stringify(await T(p, "screen", "odivi-carrier")), (await T(p, "state")).loop.at); if (c === 1) break; await w(300); }
};

teams.r3beast = async ({ page, T, w, log, shot, drag }) => {
  const p = await page({ viewport: { width: 1440, height: 900 } });
  await p.goto(`${base}/beast/?skip`); await w(4000);
  await shot(p, "r3-beast-world");
  log("state", await T(p, "state"));
  // drop a div on the stage, then another on the same cell → occupied
  await drag(p, await T(p, "screen", "d1"), await T(p, "cell", 0));
  await drag(p, await T(p, "screen", "d2"), await T(p, "cell", 0));
  log("stage", (await T(p, "state")).cells, (await T(p, "feelings")).slice(-1));
  await p.click(".btn.beast"); await w(700);
  await shot(p, "r3-beast-roar");
  log("roar log", await T(p, "log"), "peek", await T(p, "lastPeek"), "feelings", (await T(p, "feelings")).slice(-6));
  await w(2500);
  // hold the World (a grab) and roar: editWorld is refused busy
  const m = await T(p, "screen", "p0");
  await p.mouse.move(m.x, m.y); await p.mouse.down(); await w(200);
  await p.evaluate(() => window.__troy.roar());
  await w(400);
  log("roar while held →", (await T(p, "log")).slice(-3));
  await p.mouse.up(); await w(1500);
  await p.click(".btn.sleep"); await w(1200);
  log("night reason", await p.evaluate(() => document.querySelector(".night")?.dataset.reason), "canvas", await p.evaluate(() => document.querySelectorAll("canvas").length));
  await shot(p, "r3-beast-asleep");
  await p.click(".night .wake"); await w(3500);
  log("woke: canvas", await p.evaluate(() => document.querySelectorAll("canvas").length), "state", await T(p, "state"));
  await shot(p, "r3-beast-awake");
};

teams.r3phone = async ({ page, T, w, log, shot }) => {
  const ph = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
  const h = await page(ph); await h.goto(`${base}/`); await w(900); await shot(h, "r3-phone-hub");
  log("hub overflow", await h.evaluate(() => document.documentElement.scrollWidth > innerWidth));
  for (const team of (process.env.TEAMS ?? "parade,caravan,nest,divis,mix,beast").split(",")) {
    const p = await page(ph);
    await p.goto(`${base}/${team}/`); await w(900);
    await p.tap(".play", { force: true }); await w(3200);
    await shot(p, `r3-phone-${team}`);
    const tools = await p.evaluate(() => { const r = [...document.querySelectorAll(".hud .btn, .hud .chip")].map((b) => b.getBoundingClientRect()); return { n: r.length, off: r.filter((b) => b.right > innerWidth + 1 || b.bottom > innerHeight + 1 || b.top < 0).length, overlap: r.some((a, i) => r.some((b, j) => i < j && a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2)) }; });
    log(team, "camera", (await T(p, "camera")).view, "hud", tools);
  }
};

teams.r4 = async ({ page, w, shot, log }) => {
  const tag = process.env.TAG ?? "after";
  const list = (process.env.PAGES ?? "hub,parade,caravan,nest,divis,mix,beast,map").split(",");
  for (const [kind, opts] of [["desk", { viewport: { width: 1440, height: 900 } }], ["phone", { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }]]) {
    for (const name of list) {
      const p = await page(opts);
      const r = await p.goto(`${base}/${name === "hub" ? "" : name + "/"}?skip`).catch(() => null);
      if (!r || r.status() >= 400) { log("missing", name); continue; }
      await w(name === "hub" ? 900 : 3800);
      await shot(p, `r4-${tag}-${name}-${kind}`);
      await p.close();
    }
  }
};

teams.r4map = async ({ page, w, shot, log, T, tap }) => {
  for (const [kind, opts] of [["desk", { viewport: { width: 1440, height: 900 } }], ["phone", { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }]]) {
    const p = await page(opts);
    await p.goto(`${base}/map/?skip`); await w(2500);
    log("map tiles", await T(p, "tiles"));
    await shot(p, `r4-after-map-${kind}`);
    await T(p, "select", "nest"); await w(900);
    log("nest lit", (await T(p, "lit")).length);
    await shot(p, `r4-after-map-nest-${kind}`);
    await p.close();
  }
};

teams.r4fx = async ({ page, T, w, log, shot }) => {
  // neon trail: grab a loose wagon and swing it (screenshot while still held)
  const p = await page({ viewport: { width: 1440, height: 900 } });
  await p.goto(`${base}/caravan/?skip`); await w(3500);
  await T(p, "approach", "snow"); await w(1600);
  const a = await T(p, "screen", "l1");
  await p.mouse.move(a.x, a.y); await p.mouse.down(); await w(120);
  for (let k = 0; k <= 16; k++) { await p.mouse.move(a.x + Math.sin(k / 3) * 180 + k * 8, a.y - k * 12); await w(16); }
  await shot(p, "r4-after-fx-trail");
  await p.mouse.up(); await w(300); await p.close();
  // glitch on refusal: Parade's zig-zag line is refused, the culprit pair glitches
  const q = await page({ viewport: { width: 1440, height: 900 } });
  await q.goto(`${base}/parade/?skip`); await q.waitForFunction(() => window.__troy, null, { timeout: 20000 }); await w(1500);
  await T(q, "focus"); await w(1500);
  await T(q, "lineUp"); await w(900);
  await T(q, "lineUp"); await w(90);
  await shot(q, "r4-after-fx-glitch");
  log("feelings", (await T(q, "feelings")).slice(-2));
};

teams.r5smoke = async ({ page, w, shot, log, T }) => {
  for (const [kind, opts] of [["desk", { viewport: { width: 1280, height: 800 } }], ["phone", { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }]]) {
    for (const name of ["hub","parade","caravan","nest","divis","mix","beast","map"]) {
      const p = await page(opts);
      const r = await p.goto(`${base}/${name === "hub" ? "" : name + "/"}?skip`).catch(() => null);
      if (!r || r.status() >= 400) { log("missing", name); continue; }
      await w(name === "hub" ? 800 : 3500);
      const err = await p.evaluate(() => window.__troy ? "ok" : (document.querySelector("canvas") ? "canvas" : "empty"));
      log(kind, name, err);
      await shot(p, `r5-smoke-${name}-${kind}`);
      await p.close();
    }
  }
};

export default teams;
