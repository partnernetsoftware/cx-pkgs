// bun:test: the layout of snapshots (pretty_format.rs of Bun) and the snapshot files. Loaded by js/test.js at the first use.
// Gives {format(value), oneLine(value), match(value, hint)}; N.T is described in js/test.js.
const T = N.T;
const { cls, isA } = N.load("equal")(N, G);
const format = (v, pad = "") => {
  const p2 = pad + "  ";
  if (typeof v === "string") return '"' + v.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
  if (v === null || typeof v !== "object") return typeof v === "function" ? "[Function" + (v.name ? ": " + v.name : "") + "]" : Object.is(v, -0) ? "-0" : typeof v === "bigint" ? v + "n" : String(v);
  if (v[isA]) return String(v);
  const c = cls(v);
  if (c === 1) return v.length ? "[\n" + Array.from(v, x => p2 + format(x, p2) + ",\n").join("") + pad + "]" : "[]";
  if (c === 3) return "[" + v.name + ": " + v.message + "]";
  if (c === 8) return v.toISOString();
  if (c === 15) return String(v);
  if (c === 9) return v.size ? "Map {\n" + [...v].map(([k, x]) => p2 + format(k, p2) + " => " + format(x, p2) + ",\n").join("") + pad + "}" : "Map {}";
  if (c === 10) return v.size ? "Set {\n" + [...v].map(x => p2 + format(x, p2) + ",\n").join("") + pad + "}" : "Set {}";
  const ks = Object.keys(v).sort(), n = Object.getPrototypeOf(v) === null ? "" : v.constructor?.name, h = n && n !== "Object" ? n + " " : "";
  return ks.length ? h + "{\n" + ks.map(k => p2 + '"' + k + '": ' + format(v[k], p2) + ",\n").join("") + pad + "}" : h + "{}";
};
const oneLine = v => format(v).replace(/\n\s*/g, " ").replace(/, ([\]}])/g, " $1").replace(/([\[{]) /g, "$1");
const files = new Map();
const strip = s => { const l = s.split("\n"); if (l.length < 2 || l[0].trim() !== "") return s; l.shift(); if (l[l.length - 1].trim() === "") l.pop(); const n = Math.min(...l.filter(x => x.trim()).map(x => /^\s*/.exec(x)[0].length)); return l.map(x => x.slice(n)).join("\n"); };
const load = file => { let s = files.get(file); if (!s) { s = { data: {}, counts: new Map() }; files.set(file, s); try { const m = N.builtin("fs"), i = file.lastIndexOf("/"); const t = m.readFileSync(file.slice(0, i) + "/__snapshots__" + file.slice(i) + ".snap", "utf8"); new Function("exports", t)(s.data); } catch {} } return s; };
const match = (v, hint) => {
  const s = T.cur, f = load(s ? s.file : T.file), n = (s ? s.name : "") + (hint ? ": " + hint : ""), k = (f.counts.get(n) ?? 0) + 1;
  f.counts.set(n, k);
  const want = f.data[n + " " + k];
  T.snap.total++;
  if (want === undefined) { T.snap.passed++; return { pass: true }; }
  const t = strip(want), g = format(v), ok = g === t || g.trim() === t.trim();
  if (ok) T.snap.passed++; else T.snap.failed++;
  return { pass: ok, expected: t };
};
return { format, oneLine, match };
