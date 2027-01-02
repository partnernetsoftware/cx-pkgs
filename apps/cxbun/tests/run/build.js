// the bundler: names, CommonJS, tree shaking, loaders, plugins, splitting, the metafile, errors
const fs = require("fs"), path = require("path"), os = require("os");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cxbun-build-")), at = f => path.join(dir, f);
const files = {
  "a.js": `import { x, used } from "./b.js"; import cjs, { n } from "./c.cjs"; import data from "./d.json"; import t from "./t.txt"; const unused = 1; console.log(x, used(), cjs, n, data.k, t); export const out = x;`,
  "b.js": `export const x = "b"; export function used() { return x + y; } export function dropped() {} const y = 2;`,
  "c.cjs": `exports.n = 3; module.exports.m = require("./e.js").default;`,
  "e.js": `export default "é";`,
  "d.json": `{"k": [1, 2]}`, "t.txt": "text\n",
  "p.js": `import v from "virtual:v"; import "./s.css"; console.log(v);`, "s.css": "a { color: red }",
  "l1.js": `import { s } from "./sh.js"; import("./lazy.js").then(m => console.log(m.default, s));`,
  "l2.js": `import { s } from "./sh.js"; console.log(s);`, "sh.js": `export const s = "shared";`, "lazy.js": `export default "lazy";`,
  "bad.js": `import { nope } from "./b.js"; import "./missing.js"; console.log(nope);`,
};
for (const k in files) fs.writeFileSync(at(k), files[k]);
process.chdir(dir);
const show = async r => { for (const o of r.outputs) console.log("--", path.basename(o.path), o.kind, o.loader, "\n" + await o.text()); };
for (const o of [{}, { target: "bun" }, { format: "cjs" }, { format: "iife", minify: { whitespace: true } }]) await show(await Bun.build({ entrypoints: ["./a.js"], ...o }));
const seen = [];
const r = await Bun.build({ entrypoints: ["./p.js"], metafile: true, plugins: [{ name: "v", setup(b) {
  b.onStart(() => { seen.push("start"); });
  b.onResolve({ filter: /^virtual:/ }, a => { seen.push(a.path, a.kind, a.namespace); return { path: "v", namespace: "virtual" }; });
  b.onLoad({ filter: /.*/, namespace: "virtual" }, a => { seen.push(a.path); return { contents: "export default 7", loader: "js" }; });
  b.onEnd(x => { seen.push("end", x.success); });
} }] });
await show(r);
console.log(seen, JSON.stringify(r.metafile));
const s = await Bun.build({ entrypoints: ["./l1.js", "./l2.js"], splitting: true, target: "bun", outdir: "out", naming: { chunk: "c-[name].[ext]" } });
console.log(s.outputs.map(o => path.basename(o.path) + " " + o.kind));
await show({ outputs: s.outputs.slice(0, 2) });
try { await Bun.build({ entrypoints: ["./bad.js"] }); } catch (e) { console.log(e.name, e.message, e.errors.map(x => x.name + ": " + x.message)); }
console.log((await Bun.build({ entrypoints: ["./bad.js"], throw: false })).success);
for (const o of [{}, { entrypoints: 1 }, { entrypoints: ["./a.js"], naming: "[name" }, { entrypoints: ["./a.js"], format: "amd" }]) try { await Bun.build(o); } catch (e) { console.log(e.name, e.message); }
process.chdir("/");
fs.rmSync(dir, { recursive: true });
