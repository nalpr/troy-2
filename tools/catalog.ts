/**
 * bun run catalog — the map of what final-beast offers and what Troy 2 does with it.
 *
 * Reads the vendored engine's real public surface (every `export` in vendor/final-beast/src,
 * minus tests, benches, proofs and its own demo), the members each export carries (class
 * methods, rejection reasons, `kind` variants, treatment keys), then scans our src for uses
 * (named imports through src/engine.ts, SpatialWorld method calls, rejection reasons seen in
 * play — catalog/evidence.json, written by tools/shots.mjs). Attributes every use to the pages
 * that reach it through the import graph (site.ts). Lists kit code that wraps or duplicates
 * engine features. Writes catalog/catalog.json and CATALOG.md. `--check` fails if they are stale.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { conventions, pages } from "../src/site";

const root = resolve(import.meta.dir, "..");
const engineDir = join(root, "vendor/final-beast/src");
const srcDir = join(root, "src");
const rel = (p: string) => relative(root, p);
const read = (p: string) => readFileSync(p, "utf8");
const stripComments = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " ")).replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

// ---------- 1. the engine's public surface ----------
type Member = { name: string; kind: "method" | "reason" | "variant" | "key"; used: boolean; where: string[] };
type Export = {
  name: string;
  module: string;
  line: number;
  kind: "class" | "error" | "function" | "const" | "type" | "interface";
  doc: string;
  exposed: boolean;
  members: Member[];
  uses: { file: string; line: number }[];
  pages: string[];
  status: "used" | "partly" | "unused";
};

const demo = /^(garden-|worlds$|language-room|bridge-span|observation-panel|world-document-controls|batch-a\.browser|pointer-chord\.browser|verify-collision|focus-control$)/;
const engineFiles = readdirSync(engineDir)
  .filter((f) => f.endsWith(".ts") && !/\.(test|bench)\.ts$|proof|^main\.ts$/.test(f) && !demo.test(f.replace(/\.ts$/, "")))
  .sort();

/** The source text of a top-level declaration starting at line i (up to the next top-level statement). */
function block(lines: string[], i: number) {
  const out = [lines[i]!];
  for (let j = i + 1; j < lines.length; j++) {
    const l = lines[j]!;
    if (/^(export |type |const |function |class |interface |\/\*\*|let )/.test(l)) break;
    out.push(l);
  }
  return out.join("\n");
}

const exportsList: Export[] = [];
for (const f of engineFiles) {
  const text = read(join(engineDir, f));
  const lines = text.split("\n");
  const local = new Map<string, string>(); // local type aliases (e.g. Rejection)
  lines.forEach((l, i) => {
    const m = /^type (\w+)\s*=\s*(.*)$/.exec(l);
    if (m) local.set(m[1]!, block(lines, i));
  });
  lines.forEach((l, i) => {
    const m = /^export (?:declare )?(class|function|const|type|interface)\s+(\w+)/.exec(l);
    if (!m) return;
    const body = block(lines, i);
    let kind = m[1] as Export["kind"];
    const members: Member[] = [];
    const add = (name: string, k: Member["kind"]) =>
      !members.some((x) => x.name === name) && members.push({ name, kind: k, used: false, where: [] });
    if (kind === "class" && /TaggedError\(/.test(l)) {
      kind = "error";
      const r = /readonly reason:\s*([^;]+);/.exec(body);
      if (r) {
        const t = r[1]!.trim();
        const src = /^\w+$/.test(t) ? (local.get(t) ?? "") : t;
        for (const lit of src.matchAll(/"(\w+)"/g)) add(lit[1]!, "reason");
      }
    } else if (kind === "class") {
      for (const mm of body.matchAll(/^  (?!private|constructor|readonly|static)(\w+)(?:<[^>]*>)?\(/gm)) add(mm[1]!, "method");
    } else if (kind === "type" || kind === "interface") {
      for (const mm of body.matchAll(/kind:\s*"(\w+)"/g)) add(mm[1]!, "variant");
      if (!members.length) for (const mm of body.matchAll(/(\w+)\?:/g)) add(mm[1]!, "key");
    }
    let doc = "";
    for (let j = i - 1; j >= 0 && /^\s*(\/\*\*|\*|\/\/)/.test(lines[j]!); j--) doc = lines[j]!.replace(/^\s*(\/\*\*|\*\/?|\/\/)\s?/, "") + " " + doc;
    exportsList.push({ name: m[2]!, module: f.replace(/\.ts$/, ""), line: i + 1, kind, doc: doc.replace(/\*\/\s*$/, "").trim(), exposed: false, members, uses: [], pages: [], status: "unused" });
  });
}

// ---------- 2. our src: files, import graph, page reach ----------
function walk(d: string): string[] {
  return readdirSync(d).flatMap((f) => {
    const p = join(d, f);
    return statSync(p).isDirectory() ? walk(p) : /\.ts$/.test(f) ? [p] : [];
  });
}
const files = walk(srcDir).sort();
const door = join(srcDir, "engine.ts");
const imports = new Map<string, string[]>();
for (const f of files) {
  const deps: string[] = [];
  for (const m of read(f).matchAll(/from\s+"(\.[^"]+)"/g)) {
    const p = resolve(dirname(f), m[1]!);
    const cand = [p, `${p}.ts`, join(p, "index.ts")].find((c) => existsSync(c) && statSync(c).isFile());
    if (cand) deps.push(cand);
  }
  imports.set(f, deps);
}
/** Which pages reach a file (a kit file lights every page that imports it). */
const reach = new Map<string, Set<string>>();
for (const p of pages) {
  const entry = join(srcDir, p.dir, "main.ts");
  const seen = new Set<string>();
  const stack = [entry];
  while (stack.length) {
    const f = stack.pop()!;
    if (seen.has(f) || !existsSync(f)) continue;
    seen.add(f);
    for (const d of imports.get(f) ?? []) stack.push(d);
  }
  for (const f of seen) (reach.get(f) ?? reach.set(f, new Set()).get(f)!).add(p.id);
}
const pagesOf = (file: string) => [...(reach.get(file) ?? [])];

// The door: which engine exports src/engine.ts lets in.
const doorText = read(door);
const exposedNames = new Set<string>();
for (const m of doorText.matchAll(/export\s*(?:type\s*)?\{([^}]*)\}\s*from\s*"[^"]*vendor\/final-beast\/src\/([\w-]+)"/g))
  for (const part of m[1]!.split(",")) {
    const n = part.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0]!.trim();
    if (n) exposedNames.add(`${m[2]}:${n}`);
  }
for (const e of exportsList) e.exposed = exposedNames.has(`${e.module}:${e.name}`);

// ---------- 3. uses ----------
const byName = new Map(exportsList.filter((e) => e.exposed).map((e) => [e.name, e]));
const spatial = exportsList.find((e) => e.name === "SpatialWorld")!;
const code = new Map(files.map((f) => [f, stripComments(read(f))]));
for (const f of files) {
  if (f === door) continue;
  const text = code.get(f)!;
  const lines = text.split("\n");
  const names = new Map<string, Export>();
  for (const m of text.matchAll(/import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*"(\.[^"]*\/engine)"/g))
    for (const part of m[1]!.split(",")) {
      const [orig, alias] = part.trim().replace(/^type\s+/, "").split(/\s+as\s+/).map((s) => s.trim());
      const e = orig && byName.get(orig);
      if (e) names.set(alias ?? orig!, e);
    }
  // inline import("../engine").X types
  for (const m of text.matchAll(/import\("(\.[^"]*\/engine)"\)\.(\w+)/g)) {
    const e = byName.get(m[2]!);
    if (e) names.set(m[2]!, e);
  }
  lines.forEach((l, i) => {
    if (/^\s*import\b|^\s*\}\s*from|^\s*[\w\s,]+,\s*$/.test(l) && /from\s+"|^\s*\w+,\s*$/.test(l)) return; // import lines
    for (const [local, e] of names)
      if (new RegExp(`(?<![\\w.])${local}\\b`).test(l)) e.uses.push({ file: rel(f), line: i + 1 });
    for (const mm of l.matchAll(/\b(?:space|sw|sp|s)\.(\w+)\s*[<(]/g)) {
      const mem = spatial.members.find((x) => x.name === mm[1]);
      if (mem) {
        mem.used = true;
        mem.where.push(`${rel(f)}:${i + 1}`);
        if (!spatial.uses.some((u) => u.file === rel(f) && u.line === i + 1)) spatial.uses.push({ file: rel(f), line: i + 1 });
      }
    }
    for (const mm of l.matchAll(/kind:\s*"(\w+)"/g))
      for (const e of exportsList)
        for (const mem of e.members)
          if (mem.kind === "variant" && mem.name === mm[1] && e.uses.length) {
            mem.used = true;
            mem.where.push(`${rel(f)}:${i + 1}`);
          }
  });
}
// variant/key members: a type in use whose literal appears in our code (second pass after uses exist)
for (const f of files) {
  if (f === door) continue;
  code.get(f)!.split("\n").forEach((l, i) => {
    for (const e of exportsList)
      for (const mem of e.members) {
        if (mem.kind === "variant" && new RegExp(`kind:\\s*"${mem.name}"`).test(l) && e.exposed) {
          if (!mem.where.includes(`${rel(f)}:${i + 1}`)) mem.where.push(`${rel(f)}:${i + 1}`);
          mem.used = true;
        }
        if (mem.kind === "key" && e.exposed && new RegExp(`(?<![\\w.])${mem.name}\\??:\\s*[{\\w(-]`).test(l)) {
          mem.used = true;
          if (mem.where.length < 3) mem.where.push(`${rel(f)}:${i + 1}`);
        }
      }
  });
}
// reasons: seen in play (catalog/evidence.json from tools/shots.mjs) — refusal is only real when it happened
const evidencePath = join(root, "catalog/evidence.json");
const evidence: Record<string, string[]> = existsSync(evidencePath) ? JSON.parse(read(evidencePath)) : {};
for (const e of exportsList.filter((x) => x.kind === "error")) {
  for (const mem of e.members)
    for (const [pg, rs] of Object.entries(evidence))
      if (rs.includes(mem.name)) {
        mem.used = true;
        mem.where.push(`play:${pg}`);
      }
  if (!e.members.length)
    for (const [pg, rs] of Object.entries(evidence)) if (rs.includes(e.name)) e.uses.push({ file: `play:${pg}`, line: 0 });
}
// ---------- 4. status + page attribution ----------
for (const e of exportsList) {
  const ps = new Set<string>();
  for (const u of e.uses) {
    if (u.file.startsWith("play:")) ps.add(u.file.slice(5));
    else for (const p of pagesOf(join(root, u.file))) ps.add(p);
  }
  for (const m of e.members) for (const w of m.where) if (w.startsWith("play:")) ps.add(w.slice(5));
  e.pages = pages.map((p) => p.id).filter((id) => ps.has(id));
  const anyUse = e.uses.length > 0 || e.members.some((m) => m.used);
  e.status = !anyUse ? "unused" : e.members.length && e.members.some((m) => !m.used) ? "partly" : "used";
}

/** The door must not export a name nothing in src/ uses (Troy 3 pattern). */
const deadDoor = exportsList.filter((e) => e.exposed && e.status === "unused").map((e) => e.name);
if (deadDoor.length) {
  console.error(`src/engine.ts exports unused names: ${deadDoor.join(", ")} — remove them from the door or use them`);
  process.exit(1);
}

// ---------- 5. kit duplicates / wrappers ----------
type Dup = { kind: "wrapper" | "parallel" | "same-name"; file: string; what: string; engine: string; count: number; lines: number[] };
const dups: Dup[] = [];
const rules: { re: RegExp; engine: string; what: string; skip?: RegExp }[] = [
  { re: /new Graphics\([^)]*\)\s*\.(?:rect|roundRect|circle|ellipse|poly|star|moveTo)\b[^;]*\.(?:fill|stroke)\(/, engine: "surface / paintSurface", what: "hand-drawn Graphics shape" },
  { re: /\.(?:on|addEventListener)\(\s*"pointer(?:down|up|tap)"/, engine: "gestureMachine", what: "raw pointer handler", skip: /kit\/(gesture|camera|hud)\.ts$/ },
  { re: /new FillPattern\(|Texture\.from\(|Assets\.load\(/, engine: "makeTextureAssets / pattern", what: "texture loaded by hand" },
  { re: /\.addChild\(\s*new Graphics\(\)\s*\.rect/, engine: "repeat(grid|linear) + surface", what: "inline backdrop rect" },
];
for (const f of files) {
  if (f === door) continue;
  const lines = code.get(f)!.split("\n");
  for (const r of rules) {
    if (r.skip?.test(f)) continue;
    const hits = lines.flatMap((l, i) => (r.re.test(l) ? [i + 1] : []));
    if (hits.length) dups.push({ kind: "parallel", file: rel(f), what: r.what, engine: r.engine, count: hits.length, lines: hits.slice(0, 12) });
  }
}
for (const f of files.filter((f) => f.includes("/kit/"))) {
  const used = exportsList.filter((e) => e.uses.some((u) => u.file === rel(f))).map((e) => e.name);
  if (used.length) dups.push({ kind: "wrapper", file: rel(f), what: `wraps ${used.join(", ")}`, engine: used.join(", "), count: used.length, lines: [] });
}
const decl = new Map<string, string[]>();
for (const f of files) {
  if (f === door) continue;
  for (const m of code.get(f)!.matchAll(/^(?:export )?(?:async )?(?:function\*?|const)\s+(\w+)\s*[=(<]/gm))
    (decl.get(m[1]!) ?? decl.set(m[1]!, []).get(m[1]!)!).push(rel(f));
}
for (const [name, fs] of decl)
  if (new Set(fs).size > 1 && !(conventions as readonly string[]).includes(name))
    dups.push({ kind: "same-name", file: [...new Set(fs)].join(" + "), what: `${name}() defined in ${new Set(fs).size} files`, engine: "—", count: new Set(fs).size, lines: [] });

// ---------- 6. write ----------
const totals = {
  exports: exportsList.length,
  used: exportsList.filter((e) => e.status === "used").length,
  partly: exportsList.filter((e) => e.status === "partly").length,
  unused: exportsList.filter((e) => e.status === "unused").length,
  members: exportsList.reduce((a, e) => a + e.members.length, 0),
  membersUsed: exportsList.reduce((a, e) => a + e.members.filter((m) => m.used).length, 0),
  parallels: dups.filter((d) => d.kind === "parallel").reduce((a, d) => a + d.count, 0),
};
const catalog = {
  engine: "vendor/final-beast (nalpr/final-beast@72337d7)",
  pages: pages.map((p) => ({ id: p.id, kind: p.kind, accent: p.accent, title: p.title, law: p.law })),
  totals,
  exports: exportsList,
  duplicates: dups,
};
const json = JSON.stringify(catalog, null, 1) + "\n";

const mark = { used: "●", partly: "◐", unused: "○" } as const;
const md: string[] = [
  "# CATALOG — final-beast in Troy 2",
  "",
  "_Generated by `bun run catalog` (tools/catalog.ts) from vendor/final-beast's real exports and a scan of src/. Do not edit; `bun run verify` fails when this is stale._",
  "",
  `**${totals.exports} exports** · ● used **${totals.used}** · ◐ partly **${totals.partly}** · ○ unused **${totals.unused}** · members used ${totals.membersUsed}/${totals.members} · hand-rolled parallels ${totals.parallels}`,
  "",
  "Live map: https://nalpr.github.io/troy-2/map/",
  "",
  "## Available to continue (unused or partly used)",
  "",
  ...exportsList
    .filter((e) => e.status !== "used")
    .map((e) => `- ${mark[e.status]} \`${e.name}\` (${e.module}, ${e.kind})${e.exposed ? "" : " — not through src/engine.ts yet"}${e.members.some((m) => !m.used) ? ` — open: ${e.members.filter((m) => !m.used).map((m) => `\`${m.name}\``).join(", ")}` : ""}${e.doc ? ` — ${e.doc.slice(0, 120)}` : ""}`),
  "",
  "## Every export",
  "",
  `| | export | module | kind | pages | members | first uses |`,
  `|---|---|---|---|---|---|---|`,
  ...exportsList.map(
    (e) =>
      `| ${mark[e.status]} | \`${e.name}\` | ${e.module}:${e.line} | ${e.kind} | ${e.pages.join(" ") || "—"} | ${e.members.map((m) => (m.used ? m.name : `~~${m.name}~~`)).join(" ") || "—"} | ${e.uses.slice(0, 3).map((u) => (u.line ? `${u.file}:${u.line}` : u.file)).join("<br>") || "—"}${e.uses.length > 3 ? ` (+${e.uses.length - 3})` : ""} |`,
  ),
  "",
  "~~struck~~ members are offered by the engine and not yet used (reasons count only when seen in play: catalog/evidence.json, written by `node tools/shots.mjs`).",
  "",
  "## Kit and team code next to the engine",
  "",
  "**parallel** = hand-rolled code where an engine feature exists (candidates to move onto the engine); **wrapper** = kit code that only wraps engine calls; **same-name** = one helper defined in several files (candidates to share).",
  "",
  "| kind | where | what | engine | count |",
  "|---|---|---|---|---|",
  ...dups.map((d) => `| ${d.kind} | ${d.file}${d.lines.length ? `:${d.lines.slice(0, 4).join(",")}` : ""} | ${d.what} | ${d.engine} | ${d.count} |`),
  "",
];
const out = md.join("\n");

const check = process.argv.includes("--check");
const files2 = [
  [join(root, "catalog/catalog.json"), json],
  [join(root, "CATALOG.md"), out],
] as const;
if (check) {
  const stale = files2.filter(([p, s]) => !existsSync(p) || read(p) !== s).map(([p]) => rel(p));
  if (stale.length) {
    console.error(`catalog is stale: ${stale.join(", ")} — run \`bun run catalog\``);
    process.exit(1);
  }
  console.log(`catalog fresh: ${totals.used} used · ${totals.partly} partly · ${totals.unused} unused of ${totals.exports}`);
} else {
  for (const [p, s] of files2) writeFileSync(p, s);
  console.log(`catalog: ${totals.exports} exports — ${totals.used} used · ${totals.partly} partly · ${totals.unused} unused; members ${totals.membersUsed}/${totals.members}; parallels ${totals.parallels}`);
}
