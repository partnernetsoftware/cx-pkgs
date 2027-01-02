// The metafile of a build, as JSON and as a report to read.  After src/bundler/linker_context/MetafileBuilder.rs of Bun 1.5.0 (MIT).
const q = s => JSON.stringify(s), list = (l, pad, f) => l.map(x => "\n" + pad + f(x)).join(",");
// inputs: [{ path, bytes, imports, format }], outputs: [{ path, bytes, inputs, imports, exports, entryPoint, cssBundle }]
function json({ inputs, outputs }) {
  const input = f => {
    const one = i => "{\n          \"path\": " + q(i.path) + ",\n          \"kind\": " + q(i.kind) + (i.original === undefined || i.entryPoint === undefined && i.original === i.path ? "" : ",\n          \"original\": " + q(i.original)) + (i.entryPoint === undefined ? "" : ",\n          \"entryPoint\": " + q(i.entryPoint)) + (i.external ? ",\n          \"external\": true" : "") + (i.with ? ",\n          \"with\": { " + Object.entries(i.with).map(([k, v]) => q(k) + ": " + q(v)).join(", ") + " }" : "") + "\n        }";
    return q(f.path) + ": {\n      \"bytes\": " + f.bytes + ",\n      \"imports\": [" + (f.bare ? "" : list([...new Set(f.imports.map(one))], "        ", x => x) + "\n      ") + "]" + (f.format ? ",\n      \"format\": " + q(f.format) : "") + "\n    }";
  };
  const output = o => q(o.path) + ": {\n      \"bytes\": " + o.bytes + ",\n      \"inputs\": {" + list(o.inputs, "        ", ([p, n]) => q(p) + ": {\n          \"bytesInOutput\": " + n + "\n        }") + "\n      },\n      \"imports\": [" + list(o.imports, "        ", i => "{\n          \"path\": " + q(i.path) + ",\n          \"kind\": " + q(i.kind) + (i.external ? ",\n          \"external\": true" : "") + "\n        }") + "\n      ],\n      \"exports\": [" + list(o.exports, "        ", q) + (o.exports.length ? "\n      ]" : "]") + (o.entryPoint === undefined ? "" : ",\n      \"entryPoint\": " + q(o.entryPoint)) + (o.cssBundle === undefined ? "" : ",\n      \"cssBundle\": " + q(o.cssBundle)) + "\n    }";
  return "{\n  \"inputs\": {" + list(inputs, "    ", input) + "\n  },\n  \"outputs\": {" + list(outputs, "    ", output) + "\n  }\n}\n";
}
const size = n => { if (n === 0) return "0 KB"; if (n < 512) return n + " bytes"; const m = Math.min(Math.floor(Math.floor(Math.log2(n)) / 9), 8), v = n / 1000 ** m; return m ? v.toFixed(Math.abs(v - Math.trunc(v)) <= 0.1 ? 1 : 2) + " " + " KMGTPEZY"[m] + "B" : (v / 1000).toFixed(2) + " KB"; };
const target = i => i.entryPoint !== undefined ? [i.entryPoint, false] : [i.path, i.external === true];
function markdown(text) {
  const { inputs, outputs } = JSON.parse(text), ins = Object.entries(inputs), outs = Object.entries(outputs), out = [], p = (...l) => { for (const s of l) out.push(s); };
  const bytes = new Map(), by = new Map(), files = [], loads = o => o.imports.filter(i => i.external === undefined), sum = { esm: 0, cjs: 0, json: 0 };
  p("# Bundle Analysis Report", "", "This report helps identify bundle size issues, dependency bloat, and optimization opportunities.", "", "## Table of Contents", "", "- [Quick Summary](#quick-summary)", "- [Largest Modules by Output Contribution](#largest-modules-by-output-contribution)", "- [Entry Point Analysis](#entry-point-analysis)", "- [Dependency Chains](#dependency-chains)", "- [Full Module Graph](#full-module-graph)", "- [Raw Data for Searching](#raw-data-for-searching)", "", "---", "", "## Quick Summary", "");
  for (const [, o] of outs) for (const [f, i] of Object.entries(o.inputs)) bytes.set(f, (bytes.get(f) ?? 0) + i.bytesInOutput);
  let external = 0, packages = 0, packageBytes = 0;
  for (const [path, f] of ins) {
    const own = path.includes("node_modules"), n = bytes.get(path) ?? 0;
    if (own) { packages++; packageBytes += n; }
    if (f.format in sum) sum[f.format]++;
    files.push({ path, n, own, format: f.format ?? "" });
    for (const i of f.imports) {
      const [to, out] = target(i);
      if (out) { external++; continue; }
      let k = Object.hasOwn(inputs, to) ? to : undefined;
      if (k === undefined) for (const [name] of ins) {
        if (to.endsWith(name) && (to.length === name.length || to[to.length - name.length - 1] === "/")) { k = name; break; }
        if (to.includes("..") && to.slice(to.lastIndexOf("/") + 1) === name.slice(name.lastIndexOf("/") + 1) && name.endsWith(to.replace(/^(\.\.\/)*(\.\/)*/, ""))) { k = name; break; }
      }
      if (k !== undefined) { if (!by.has(k)) by.set(k, []); by.get(k).push(path); }
    }
  }
  const met = new Set(outs.flatMap(([, o]) => loads(o).map(i => i.path)));
  let total = 0, entries = 0, chunks = 0;
  for (const [path, o] of outs) { total += o.bytes; if (o.entryPoint !== undefined) entries++; else if (met.has(path)) chunks++; }
  p("| Metric | Value |", "|--------|-------|", "| Total output size | " + size(total) + " |", "| Input modules | " + ins.length + " |");
  if (entries) p("| Entry points | " + entries + " |");
  if (chunks) p("| Code-split chunks | " + chunks + " |");
  if (packages) p("| node_modules contribution | " + packages + " files (" + size(packageBytes) + ") |");
  if (sum.esm) p("| ESM modules | " + sum.esm + " |");
  if (sum.cjs) p("| CommonJS modules | " + sum.cjs + " |");
  if (sum.json) p("| JSON files | " + sum.json + " |");
  if (external) p("| External imports | " + external + " |");
  p("", "## Largest Modules by Output Contribution", "", "Modules sorted by bytes contributed to the output bundle. Large modules may indicate bloat.", "", "| Output Bytes | % of Total | Module | Format |", "|--------------|------------|--------|--------|");
  files.sort((a, b) => b.n - a.n);
  for (const f of files.slice(0, 20)) if (f.n) p("| " + size(f.n) + " | " + (total ? f.n / total * 100 : 0).toFixed(1) + "% | `" + f.path + "` | " + (f.format || "-") + " |");
  const rest = files.slice(20).filter(f => f.n).length;
  if (rest) p("", "*...and " + rest + " more modules with output contribution*");
  p("", "## Entry Point Analysis", "", "Each entry point and the total code it loads (including shared chunks).", "");
  for (const [path, o] of outs) {
    if (o.entryPoint === undefined) continue;
    p("### Entry: `" + o.entryPoint + "`", "", "**Output file**: `" + path + "`", "**Bundle size**: " + size(o.bytes));
    if (o.cssBundle !== undefined) p("**CSS bundle**: `" + o.cssBundle + "`");
    if (o.exports.length) p("**Exports**: " + o.exports.slice(0, 10).map(x => "`" + x + "`").join(", ") + (o.exports.length > 10 ? " ...+" + (o.exports.length - 10) + " more" : ""));
    loads(o).forEach((i, n) => { if (!n) p("", "**Loads these chunks** (code-splitting):"); const b = outputs[i.path]?.bytes; p("- `" + i.path + "` (" + (b === undefined ? "" : size(b) + ", ") + i.kind + ")"); });
    const own = Object.entries(o.inputs).sort((a, b) => b[1].bytesInOutput - a[1].bytesInOutput);
    if (own.length) { p("", "**Bundled modules** (sorted by contribution):", "", "| Bytes | Module |", "|-------|--------|"); for (const [f, i] of own.slice(0, 15)) p("| " + size(i.bytesInOutput) + " | `" + f + "` |"); if (own.length > 15) p("", "*...and " + (own.length - 15) + " more modules*"); }
    p("");
  }
  p("## Dependency Chains", "", "For each module, shows what files import it. Use this to understand why a module is included.", "");
  const often = [...by].sort((a, b) => b[1].length - a[1].length);
  if (often.length) {
    p("### Most Commonly Imported Modules", "", "Modules imported by many files. Extracting these to shared chunks may help.", "", "| Import Count | Module | Imported By |", "|--------------|--------|-------------|");
    for (const [f, l] of often.slice(0, 15)) { if (l.length < 2) break; p("| " + l.length + " | `" + f + "` | " + l.slice(0, 3).map(x => "`" + x + "`").join(", ") + (l.length > 3 ? "+" + (l.length - 3) + " more" : "") + " |"); }
  }
  p("", "## Full Module Graph", "", "Complete dependency information for each module.", "");
  for (const [path, f] of ins.slice().sort((a, b) => Buffer.compare(Buffer.from(a[0]), Buffer.from(b[0])))) {
    p("### `" + path + "`", "");
    if (bytes.get(path) > 0) p("- **Output contribution**: " + size(bytes.get(path)));
    if (f.format !== undefined) p("- **Format**: " + f.format);
    const l = by.get(path);
    p(l ? "- **Imported by** (" + l.length + " files):" + l.slice(0, 5).map(x => " `" + x + "`").join("") + (l.length > 5 ? " +" + (l.length - 5) + " more" : "") : "- **Imported by**: (entry point or orphan)");
    if (f.imports.length) {
      p("- **Imports**:");
      for (const i of f.imports) {
        const [to, out] = target(i), n = out ? 0 : bytes.get(to) ?? 0;
        p("  - `" + to + "` (" + i.kind + (out ? ", **external**" : n ? ", contributes " + size(n) : "") + (i.original === undefined ? "" : ", specifier: `" + i.original + "`") + ")");
        if (i.with?.type !== undefined) p("    - with type: `" + i.with.type + "`");
      }
    }
    p("");
  }
  p("## Raw Data for Searching", "", "This section contains raw, grep-friendly data. Use these patterns:", "- `[MODULE:` - Find all modules", "- `[OUTPUT_BYTES:` - Find output contribution for each module", "- `[IMPORT:` - Find all import relationships", "- `[IMPORTED_BY:` - Find reverse dependencies", "- `[ENTRY:` - Find entry points", "- `[EXTERNAL:` - Find external imports", "- `[NODE_MODULES:` - Find node_modules files", "", "### All Modules", "", "```");
  for (const f of files) { p("[MODULE: " + f.path + "]"); if (f.n) p("[OUTPUT_BYTES: " + f.path + " = " + f.n + " bytes]"); if (f.format) p("[FORMAT: " + f.path + " = " + f.format + "]"); if (f.own) p("[NODE_MODULES: " + f.path + "]"); }
  p("```", "", "### All Imports", "", "```");
  for (const [path, f] of ins) for (const i of f.imports) { const [to, out] = target(i); p(out ? "[EXTERNAL: " + path + " imports " + to + "]" : "[IMPORT: " + path + " -> " + to + "]"); }
  p("```", "", "### Reverse Dependencies (Imported By)", "", "```");
  for (const [to, l] of by) for (const f of l) p("[IMPORTED_BY: " + to + " <- " + f + "]");
  p("```", "", "### Entry Points", "", "```");
  for (const [path, o] of outs) if (o.entryPoint !== undefined) p("[ENTRY: " + o.entryPoint + " -> " + path + " (" + o.bytes + " bytes)]");
  p("```", "");
  if (packages) { p("### node_modules Summary", "", "```"); for (const f of files) if (f.own && f.n) p("[NODE_MODULES: " + f.path + " (contributes " + f.n + " bytes)]"); p("```"); }
  return out.join("\n") + "\n";
}
return { json, markdown };
