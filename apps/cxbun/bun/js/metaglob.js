// import.meta.glob(): what bun/jsrun.cx puts where such a call stands, by the rules of Bun's
// src/js_parser/lower/import_meta_glob.rs. The engine hands over the arguments as they are written and gets text back.
const P = N.builtin("node:path"), fs = N.builtin("node:fs"), Glob = N.builtin("bun").Glob, win = process.platform === "win32";
const LONG = win ? 32767 : 4096, slash = p => win ? p.replaceAll("\\", "/") : p, q = JSON.stringify;
class Bad { constructor(at, text) { this.at = at; this.text = text; } }
const bad = (at, text) => { throw new Bad(at, text); };
// a node is [what, where it stands, its value]
const literal = e => {
  const ops = [];
  let x = e;
  while (x[0] === "unary" && x[2]) { ops.push(x[2]); x = x[3]; }
  let [what, , v] = x;
  for (const o of ops.reverse()) {
    if (o === "-" && what === "number") v = -v;
    else if (o === "+" && what === "number") ;
    else if (o === "!" && (what === "number" || what === "boolean")) { what = "boolean"; v = !v; }
    else return e;
  }
  return [what, e[1], v];
};
const plain = ([kind, key, value], at) => {
  if (kind !== "init" || !key || !value) bad(key?.[1] ?? value?.[1] ?? at, 'Expected the options of "import.meta.glob" to be plain properties');
  if (key[0] !== "string") bad(key[1], 'Expected the name of an "import.meta.glob" option to be a literal, but got ' + key[0]);
  return [key[2], key, literal(value)];
};
const component = (s, more) => Array.from(s, c => c === " " ? "+" : /[A-Za-z0-9;,?:@$\-_.!~*'()|`^]/.test(c) || c === more ? c : encodeURIComponent(c)).join("");
const queryOf = (o, at) => o.map(p => {
  const [name, , [what, where, v]] = plain(p, at);
  if (what !== "string" && what !== "number" && what !== "boolean") bad(where, 'Expected a value of the "import.meta.glob" option "query" to be a string, number or boolean literal, but got ' + what);
  const s = String(v);
  return component(name) + (s && "=" + component(s, "="));
}).join("&");
const KIND = { eager: "a boolean", exhaustive: "a boolean", caseSensitive: "a boolean", import: "a string", base: "a string", as: "a string", query: "a string or an object" };
const optionsOf = ([what, at, list]) => {
  if (what !== "object") bad(at, 'Expected the options of "import.meta.glob" to be an object literal, but got ' + what);
  const o = { eager: false, exhaustive: false, import: "", query: "", base: "", as: "" };
  for (const p of list) {
    const [name, key, [is, where, v]] = plain(p, at);
    if (!Object.hasOwn(KIND, name)) bad(key[1], `Unknown "import.meta.glob" option "${name}"`);
    if (name === "query" && is === "object") { o.query = queryOf(v, where); continue; }
    if (is !== (KIND[name] === "a boolean" ? "boolean" : "string")) bad(where, `Expected the "import.meta.glob" option "${name}" to be ${KIND[name]} literal, but got ${is}`);
    if (name === "caseSensitive") { if (!v) bad(where, 'The "import.meta.glob" option "caseSensitive: false" is not supported'); continue; }
    if (name === "base") {
      if (v && !/^(\/|\.\.?\/)/.test(v)) bad(where, `Expected the "import.meta.glob" option "base" to start with "/", "./" or "../", but got "${v}"`);
      if (v.includes("\0")) bad(where, 'Expected the "import.meta.glob" option "base" without a null byte');
    }
    o[name] = v;
  }
  if (o.as) {
    if (o.query) bad(at, 'The "import.meta.glob" options "as" and "query" cannot be used together');
    if (o.as === "raw" || o.as === "url") {
      if (!["", "default", "*"].includes(o.import)) bad(at, `Expected the "import.meta.glob" option "import" to be "default" or "*" when "as" is "${o.as}", but got "${o.import}"`);
      o.import ||= "default";
    }
    o.query = o.as;
  }
  if (o.query && o.query[0] !== "?") o.query = "?" + o.query;
  if (o.import === "*") o.import = "";
  return o;
};
const classEnd = (s, i) => { let k = i + 1; if (s[k] === "!" || s[k] === "^") k++; if (s[k] === "]") k++; for (; k < s.length; k++) { if (s[k] === "\\") k++; else if (s[k] === "]") return k + 1; } return i + 1; };
const noExtglobs = s => {    // `@(a|b)` means nothing here: its `(` is an ordinary character
  if (!s.includes("(")) return s;
  let out = "";
  for (let i = 0; i < s.length;) {
    const c = s[i], end = c === "\\" ? i + 2 : c === "[" ? classEnd(s, i) : i + 1;
    out += s.slice(i, end);
    i = end;
    if ("@+?*!".includes(c) && s[i] === "(") { out += "[(]"; i++; }
  }
  return out;
};
const magic = s => { for (let i = 0; i < s.length; i++) { if (s[i] === "\\") i++; else if ("*?[{".includes(s[i]) || (i === 0 && s[i] === "!")) return true; } return false; };
const from = (dir, p) => { const r = P.resolve(dir, p); return r.length < LONG ? r : undefined; };
// { dir, name } when no segment is a pattern, else { dir, glob }
const patternOf = (not, dir, text) => {
  const segs = [];
  for (const s of noExtglobs(text).split("/")) { if (s === "" || s === ".") continue; if (s === ".." && segs.length && segs.at(-1) !== "..") segs.pop(); else segs.push(s); }
  const names = [];
  for (let i = 0; i < segs.length; i++) {
    if (magic(segs[i])) { const d = from(dir, names.join("/")); return d === undefined ? d : { not, dir: d, glob: segs.slice(i).join("/") }; }
    names.push(segs[i].replace(/\\([^]?)/g, (_, c) => c || "\\"));
  }
  const d = from(dir, names.slice(0, -1).join("/"));
  return d === undefined ? d : { not, dir: d, name: names.at(-1) ?? "" };
};
const below = (dir, file) => { if (!file.startsWith(dir)) return; const r = file.slice(dir.length); return r === "" || dir === "" || /[\\/]$/.test(dir) ? r : r[0] === "/" || (win && r[0] === "\\") ? r.slice(1) : undefined; };
const matches = (p, file) => { const r = below(p.dir, file); return r !== undefined && (p.glob === undefined ? r === p.name : new Glob(p.glob).match(slash(r).replace(/^\/+/, ""))); };
const find = (list, every, importer, at) => {
  let files = [], shared;
  for (const p of list) {
    if (p.not) continue;
    shared ??= p.dir;
    while (below(shared, p.dir) === undefined) shared = P.dirname(shared);
    if (p.glob === undefined) { const f = P.resolve(p.dir, p.name); if (fs.statSync(f, { throwIfNoEntry: false })?.isFile()) files.push(f); continue; }
    let d;
    try { d = fs.statSync(p.dir, { throwIfNoEntry: false }); } catch {}
    if (!d?.isDirectory()) continue;
    try { for (const f of new Glob(p.glob).scanSync({ cwd: p.dir, dot: every, absolute: true, followSymlinks: true, onlyFiles: true })) if (every || !/[\\/]node_modules[\\/]/.test(f.slice(Math.max(p.dir.length - 1, 0)))) files.push(f); }
    catch (e) { if (e.code !== "ENOENT" && e.code !== "ENOTDIR") bad(at, '"import.meta.glob" could not read a directory: ' + e.message); }
  }
  const skip = Math.max((shared ?? "").length - 1, 0);
  files = files.filter(f => f !== importer && (every || !/[\\/]node_modules[\\/]/.test(f.slice(skip))) && !list.some(p => p.not && matches(p, f)));
  const bytes = new Map(files.map(f => [f, Buffer.from(slash(f))]));
  return [...bytes.keys()].sort((a, b) => Buffer.compare(bytes.get(a), bytes.get(b)));
};
// "imports" of the package.json above a file
const pick = t => {
  if (typeof t === "string") return t;
  if (Array.isArray(t)) { for (const x of t) { const r = pick(x); if (r) return r; } return; }
  if (t && typeof t === "object") for (const k in t) if (["bun", "node", "import", "module-sync", "default"].includes(k)) { const r = pick(t[k]); if (r) return r; }
};
const imported = (dir, glob) => {
  for (let d = dir; ; d = P.dirname(d)) {
    let j;
    try { j = JSON.parse(fs.readFileSync(P.join(d, "package.json"), "utf8")); } catch {}
    if (j) {
      const I = j.imports;
      if (!I || typeof I !== "object") return;
      if (Object.hasOwn(I, glob) && !glob.includes("*")) { const t = pick(I[glob]); return t && [d, t.replace(/^\.?\//, "")]; }
      let best;
      for (const k in I) { const i = k.indexOf("*"); if (i >= 0 && glob.startsWith(k.slice(0, i)) && glob.length >= k.length - 1 && glob.endsWith(k.slice(i + 1)) && (!best || i > best.indexOf("*"))) best = k; }
      const t = best && pick(I[best]), i = best?.indexOf("*");
      return t && [d, t.replaceAll("*", () => glob.slice(i, glob.length - (best.length - i - 1))).replace(/^\.?\//, "")];
    }
    if (P.dirname(d) === d) return;
  }
};
const alias = (dir, glob) => {
  const c = N.tsconfig(dir);
  if (c?.paths) {
    let best, star = "";
    for (const k of Object.keys(c.paths)) {
      const i = k.indexOf("*");
      if (k === glob) { best = k; star = ""; break; }
      if (i >= 0 && glob.length >= k.length - 1 && glob.startsWith(k.slice(0, i)) && glob.endsWith(k.slice(i + 1)) && (best === undefined || i > best.indexOf("*"))) { best = k; star = glob.slice(i, glob.length - (k.length - i - 1)); }
    }
    const to = best !== undefined && c.paths[best].find(t => !t.endsWith(".d.ts"));
    if (to) {
      const i = to.indexOf("*"), before = i < 0 ? to : to.slice(0, i), cut = before.lastIndexOf("/") + 1;
      return [P.resolve(c.base ?? c.dir, before.slice(0, cut) || "."), before.slice(cut) + star + (i < 0 ? "" : to.slice(i + 1))];
    }
  }
  const r = glob[0] === "#" ? imported(dir, glob) : undefined;
  return r ?? (c?.base ? [c.base, glob] : undefined);
};
const specifier = (a, b) => { let r = slash(P.relative(a, b)); if (!r.startsWith("../")) r = "./" + r; return r.length < LONG ? r : undefined; };
const expand = (args, path, at) => {
  if (args.length !== 1 && args.length !== 2) bad(at, '"import.meta.glob" expects 1 or 2 arguments, but got ' + args.length);
  const globs = [];
  for (const [what, where, v] of args[0][0] === "array" ? args[0][2] : [args[0]]) {
    if (what === "<missing>") continue;
    if (what !== "string") bad(where, "Expected a glob pattern to be a string literal, but got " + what);
    if (v.includes("\0")) bad(where, "Expected a glob pattern without a null byte");
    globs.push([v, where]);
  }
  const o = args[1] ? optionsOf(args[1]) : { eager: false, exhaustive: false, import: "", query: "", base: "" };
  const out = { o, type: { "?raw": "text", "?url": "file" }[o.query], list: [] };
  if (!globs.length) return out;
  const where = globs[0][1], root = process.cwd(), dir = P.isAbsolute(path) ? P.dirname(path) : undefined, near = globs.every(g => g[0][0] === "." || g[0][0] === "!");
  if (dir === undefined && !o.base && near) bad(where, `Expected a glob pattern in a module that is not a file to start with "/", but got "${globs[0][0]}"`);
  const base = !o.base ? dir ?? root : o.base[0] === "/" ? from(root, "./" + o.base.slice(1).replaceAll("\\", "/")) : from(dir ?? root, o.base.replaceAll("\\", "/"));
  if (base === undefined) bad(at, 'The "import.meta.glob" option "base" is too long');
  const list = globs.map(([g, where]) => {
    const not = g[0] === "!";
    if (not) g = g.slice(1);
    let p;
    if (g[0] === "/") p = patternOf(not, root, g.slice(1));
    else if (/^\.\.?\//.test(g)) p = patternOf(not, base, g);
    else if (g.startsWith("**")) p = not ? { not, dir: "", glob: g } : patternOf(not, root, g);
    else {
      const a = alias(dir ?? root, g);
      if (!a) bad(where, `Expected a glob pattern to start with "/", "./", "../", "**" or a path alias, but got "${g}"`);
      if (a[0].includes("\0") || a[1].includes("\0")) bad(where, `Expected the path alias of "${g}" without a null byte`);
      p = patternOf(not, ...a);
    }
    return p ?? bad(where, "The glob pattern is too long");
  });
  for (const f of find(list, o.exhaustive, path, where)) {
    const to = dir === undefined ? slash(f) : specifier(dir, f);
    const key = o.base ? specifier(base, f) : near ? to : specifier(root, f)?.replace(/^\.\//, "/");
    if (to === undefined || key === undefined) bad(where, `The path to "${f}" is too long`);
    if (to.includes("\uFFFD") || to.includes("?") || (!win && (dir === undefined ? key : to).includes("\\"))) continue;
    out.list.push([key, to + o.query]);
  }
  return out;
};
const member = k => /^[A-Za-z_$][\w$]*$/.test(k) ? "." + k : "[" + q(k) + "]";
const thrower = m => `(() => { throw new TypeError(${q(m)}); })`;
// [the text in place of the call, the imports it needs, what became of it: 1 called, 2 imported eagerly, 3 expanded, where it stands]
const replace = (args, path, at, keys, common, n) => {
  let r;
  try { r = expand(args, path, at); } catch (e) { if (!(e instanceof Bad)) throw e; return [thrower(e.text) + "()", "", 1, e.at]; }
  const { o, type, list } = r, eager = o.eager && !keys && list.length > 0;
  if (eager && common) return [thrower('The "import.meta.glob" option "eager" needs import statements, so it can\'t be used in a CommonJS module') + "()", "", 2, at];
  let imports = "";
  const text = list.map(([key, to], i) => {
    if (keys) return q(key) + ": 0";
    if (!o.eager) return `${q(key)}: () => import(${q(to)}${type ? `, { with: { type: "${type}" } }` : ""})${o.import ? `.then((m) => m${member(o.import)})` : ""}`;
    const as = `__glob_${n}_${i}`;
    imports += `import ${o.import ? `{ ${q(o.import)} as ${as} }` : `* as ${as}`} from ${q(to)}${type ? ` with { type: "${type}" }` : ""};\n`;
    return q(key) + ": " + as;
  });
  return ["({ " + text.join(", ") + " })", imports, eager ? 2 : 3, at];
};
return { replace, glob: (0, () => { throw new TypeError('"import.meta.glob" is expanded at transpile time, so call it directly and pass literals'); }) };
