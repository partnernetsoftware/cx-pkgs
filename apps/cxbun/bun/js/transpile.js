// Bun.Transpiler and the BuildMessage its errors are.  The reader, the changes and the printer are in
// jsparse.cx and jsvisit.cx; here are the options, as src/runtime/api/JSTranspiler.rs of Bun 1.5.0 reads them (MIT).
const O = Object, secret = {}, states = new WeakMap();
const bad = m => { const e = new TypeError(m); N.define(e, "code", { value: "ERR_INVALID_ARG_TYPE", writable: true, configurable: true, enumerable: false }); return e; };

// ---- errors: M has text, and when a place is known file, source, offset (in characters), length
const place = m => { if (m.offset === undefined) return null; const a = m.source.lastIndexOf("\n", m.offset - 1) + 1, b = m.source.indexOf("\n", m.offset), lineText = m.source.slice(a, b < 0 ? undefined : b).replace(/\r$/, ""); let line = 1; for (let i = m.source.indexOf("\n"); i >= 0 && i < m.offset; i = m.source.indexOf("\n", i + 1)) line++; return { lineText, file: m.file, namespace: "file", line, column: m.column ?? m.offset - a + 1, length: m.length ?? 0, offset: m.offset }; };
const drawn = (m, kind) => { const p = place(m); if (!p) return kind + ": " + m.text; const n = p.line + " | "; return n + p.lineText + "\n" + " ".repeat(n.length + p.column - 1) + "^\n" + kind + ": " + m.text + "\n" + " ".repeat(kind === "error" ? 4 : 3) + "at " + p.file + ":" + p.line + ":" + p.column; };
const messages = new WeakMap(), of = e => { const m = messages.get(e); if (!m) throw new TypeError("Illegal invocation"); return m; };
class BuildMessage extends Error {
  constructor(k, m, level = "error") {
    if (k !== secret) { const e = new TypeError("Illegal constructor"); N.define(e, "code", { value: "ERR_ILLEGAL_CONSTRUCTOR", writable: true, configurable: true, enumerable: false }); throw e; }
    super();
    delete this.stack; delete this.message;
    messages.set(this, m);
    N.define(this, N.printed ?? inspect, { value: () => [drawn(m, level), ...(m.notes ?? []).map(n => drawn(n, "note"))].join("\n\n"), writable: true, configurable: true, enumerable: false });
  }
  get column() { return place(of(this))?.column ?? 0; }
  get level() { return of(this).level ?? "error"; }
  get line() { return place(of(this))?.line ?? 0; }
  get message() { return of(this).text; }
  get notes() { return (of(this).notes ?? []).map(n => new BuildMessage(secret, n, "note")); }
  get position() { return place(of(this)); }
  toJSON() { return { name: "BuildMessage", position: this.position, message: this.message, level: this.level }; }
  toString() { return "BuildMessage: " + this.message; }
}
const inspect = Symbol.for("nodejs.util.inspect.custom");
N.define(BuildMessage.prototype, "name", { value: "BuildMessage", writable: true, configurable: true, enumerable: false });
N.define(BuildMessage.prototype, Symbol.toStringTag, { value: "BuildMessage", configurable: true, enumerable: false });
N.buildMessage = (m, more) => new BuildMessage(secret, typeof m === "string" ? { text: m } : m, more);
N.buildErrors = (list, what) => { const l = list.map(m => N.buildMessage(m)); return l.length === 1 ? l[0] : new AggregateError(l, what); };

// ---- loaders
const loaders = { js: "js", mjs: "js", cjs: "js", jsx: "jsx", ts: "ts", mts: "ts", cts: "ts", tsx: "tsx", css: "css", json: "json", jsonc: "jsonc", json5: "json5", toml: "toml", yaml: "yaml", yml: "yaml", xml: "xml", text: "text", txt: "text", wasm: "wasm", md: "md", file: "file", base64: "base64", dataurl: "dataurl", sqlite: "sqlite", sqlite_embedded: "sqlite_embedded", sh: "sh", napi: "napi", html: "html" };
const script = { js: 2, jsx: 2, ts: 1, tsx: 3 };
const loaderOf = v => {
  if (v === undefined || v === null) return null;
  if (typeof v !== "string" && !(v instanceof String)) throw bad("loader must be a string");
  let s = String(v);
  if (s === "") return null;
  if (s[0] === ".") s = s.slice(1);
  const l = O.hasOwn(loaders, s) ? loaders[s] : O.hasOwn(loaders, s.toLowerCase()) ? loaders[s.toLowerCase()] : null;
  if (!l) throw bad("invalid loader - must be js, jsx, tsx, ts, css, json, jsonc, json5, toml, yaml, xml, text, wasm, or md");
  return l;
};

// ---- options
const isText = v => typeof v === "string" || v instanceof String;
const dictionary = (v, name) => { if (v === undefined || v === null || v === "") return null; if (typeof v !== "object" && typeof v !== "function") throw bad(name + " must be an object"); return v; };
const isName = s => /^[\p{ID_Start}$_][\p{ID_Continue}$\u200c\u200d]*$/u.test(s);
const literal = v => typeof v === "boolean" || v === null || v === undefined ? String(v) : typeof v === "number" ? (v !== v ? "NaN" : v === Infinity ? "Infinity" : v === -Infinity ? "-Infinity" : O.is(v, -0) ? "-0" : String(v)) : isText(v) ? JSON.stringify(String(v)) : null;
const own = o => O.keys(o).filter(k => k !== "").map(k => [k, o[k]]);
// a JSON text with comments, whose errors stand in FILE
const json = (text, file) => {
  const s = String(text);
  try { return JSON.parse(N.plainJson(s)); } catch (e) {
    const t = s.trimStart(), at = s.length - t.length, word = /^[A-Za-z_$][\w$]*/.exec(t);
    throw N.buildMessage(word ? { text: "Unexpected " + word[0], file, source: s, offset: at, length: word[0].length } : { text: t === "" ? "Unexpected end of file" : 'Expected "}" but found end of file', file, source: s, offset: s.length, length: 0, column: Math.max(1, s.length) });
  }
};
function read(o) {
  const c = { loader: "jsx", lines: [], lang: {}, target: "browser", trim: false, log: 4 }, say = (k, v) => { c.lines.push(k + "=" + (v === true ? 1 : v === false ? 0 : v)); };
  c.say = say;
  if (o === undefined || o === null) return c;
  if (typeof o !== "object" && typeof o !== "function") throw bad("Expected an object");
  const flag = k => { const v = o[k]; return v === undefined || v === null ? undefined : !!v; };
  let v = o.define;
  if (v !== undefined && v !== null && v !== "") {
    if (typeof v !== "object" && typeof v !== "function") throw bad("define must be an object");
    for (const [k, x] of own(v)) { if (!isText(x)) throw bad('define "' + k + '" must be a JSON string'); say("def:" + k, String(x) === "" ? '""' : String(x).replace(/\n/g, " ")); }
  }
  v = o.external;
  if (v !== undefined && v !== null && !isText(v)) { if (!Array.isArray(v)) throw bad("TranspilerOptions.external must be of type string or array of string"); for (const x of v) if (!isText(x)) throw bad("element of TranspilerOptions.external must be a string"); }
  if (v) for (const x of [].concat(v)) if (String(x).split("*").length > 2) c.wrong = 'External path "' + x + '" cannot have more than one "*" wildcard';
  v = loaderOf(o.loader);
  if (v) { if (!script[v]) throw bad("only JavaScript-like loaders supported for now"); c.loader = v; }
  v = o.target ?? o.platform;
  if (o.target !== undefined && o.target !== null && ["browser", "bun", "node", "bun_macro", "macro", "esnext", "main"].includes(String(o.target))) c.target = String(o.target);
  v = o.tsconfig;
  if (v !== undefined && v !== null) {
    if (Array.isArray(v)) throw bad("tsconfig must be a string or object");
    const t = isText(v) ? String(v) : JSON.stringify(v);
    if (t) c.lang = N.langOf(json(t, "tsconfig.json")?.compilerOptions ?? {});
  }
  v = o.macro;
  if (v !== undefined && v !== null && v !== "") {
    if (typeof v === "boolean") c.noMacros = !v;
    else {
      if (!isText(v) && typeof v !== "object" && typeof v !== "function") throw bad("macro must be an object");
      const t = isText(v) ? String(v) : JSON.stringify(v);
      if (t) c.macros = json(t, "macros.json");
    }
  }
  for (const [k, name] of [["autoImportJSX", "imports"], ["allowBunRuntime", "runtime"], ["inline", "inline"], ["minifyWhitespace", "ws"], ["deadCodeElimination", "dce"], ["replMode", "repl"]]) { const f = flag(k); if (f !== undefined) { say(name, f); c[name] = f; } }
  v = o.minify;
  if (typeof v === "boolean") { say("ws", v); say("syntax", v); say("idents", v); }
  else if (v = dictionary(v, "TranspilerMinifyOptions")) for (const [k, name] of [["whitespace", "ws"], ["syntax", "syntax"], ["identifiers", "idents"], ["restructure", "restructure"]]) if (v[k] !== undefined && v[k] !== null) say(name, !!v[k]);
  v = o.sourcemap;
  if (v !== undefined && v !== null && typeof v !== "boolean" && !["inline", "linked", "external", "none"].includes(String(v))) throw bad('sourcemap must be one of "inline", "linked", "external", or "none"');
  v = o.packages;
  if (v !== undefined && v !== null && !["bundle", "external"].includes(String(v))) throw bad('packages must be one of "bundle" or "external"');
  let shake = flag("treeShaking");
  const trim = flag("trimUnusedImports"), e = dictionary(o.exports, "TranspilerExports");
  if (e) {
    let n = 0;
    v = e.eliminate;
    if (v !== undefined && v !== null && v !== "") { if (!Array.isArray(v)) throw bad("exports.eliminate must be an array"); for (const x of v) if (isText(x) && String(x) !== "") { say("elim:" + x, ""); n++; } }
    v = e.replace;
    if (v !== undefined && v !== null && v !== "") {
      if (typeof v !== "object" && typeof v !== "function") throw bad("replace must be an object");
      for (const [k, x] of own(v)) {
        if (!isName(k)) throw bad('"' + k + '" is not a valid ECMAScript identifier');
        let t = literal(x);
        if (t !== null) say("repl:" + k, t);
        else {
          t = x !== null && typeof x === "object" && x.length === 2 ? literal(x[1]) : null;
          if (t === null) throw bad("exports.replace values can only be string, null, undefined, number or boolean");
          if (!isName(String(x[0]))) throw bad('"' + x[0] + '" is not a valid ECMAScript identifier');
          say("inject:" + k, x[0] + " " + t);
        }
        n++;
      }
    }
    shake ??= n > 0;
  }
  v = o.logLevel;
  if (v !== undefined && v !== null && v !== "") { c.log = ["verbose", "debug", "info", "warn", "error"].indexOf(String(v)); if (c.log < 0) throw bad('logLevel must be one of "verbose", "debug", "info", "warn", or "error"'); }
  c.trim = trim ?? shake ?? false;
  if (shake) say("shake", true);
  say("trim", c.trim);
  return c;
}

// ---- texts
const bytes = (v, name) => { if (isText(v)) return String(v); if (ArrayBuffer.isView(v)) return Buffer.from(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)).toString("utf8"); if (v instanceof ArrayBuffer || v instanceof SharedArrayBuffer) return Buffer.from(new Uint8Array(v).slice()).toString("utf8"); throw bad("Expected code to be a string or Uint8Array for '" + name + "'."); };
const data = { json: t => JSON.parse(t), jsonc: t => G.Bun.JSONC.parse(t), json5: t => G.Bun.JSON5.parse(t), toml: t => G.Bun.TOML.parse(t), yaml: t => G.Bun.YAML.parse(t), xml: t => G.Bun.XML.parse(t), text: t => t, md: t => G.Bun.markdown.html(t) };
const STDIN = l => "input." + l;
// what bjv_natives answers: [status, text, messages, imports, exports]
function run(self, code, loader, scan, context) {
  const c = states.get(self), file = STDIN(c.loader), name = loader ?? c.loader;
  if (!script[name]) {
    if (!data[name]) throw bad('loader "' + name + '" is not supported in Bun.Transpiler');
    if (code === "") return ["", [], []];
    let v;
    try { v = data[name](code); } catch (e) { throw N.buildMessage({ text: e.message.replace(/^\w+ Parse error: /, "") }); }
    if (name !== "text" && name !== "md" && v !== null && typeof v === "object" && !Array.isArray(v)) code = name === "xml" ? "export default " + JSON.stringify(v) : fields(v);
    else code = "export default " + (v === undefined ? "undefined" : JSON.stringify(v)) + ";";
  }
  if (c.repl && /^[ \t\r\n]*\{/.test(code) && !/;[ \t\r\n]*$/.test(code)) code = "(" + code + ")";
  const r = N.pile(code, (script[name] ?? 0) | scan << 4, c.text, context);
  if (r[2].length || r[0]) {
    const wide = /[^\0-\x7f]/.test(code), at = wide ? n => Buffer.from(code).subarray(0, n).toString().length : n => n;
    const list = r[2].map(m => { const notes = []; for (let i = 3; i < m.length; i += 3) notes.push({ text: m[i], file, source: code, offset: at(m[i + 1]), length: m[i + 2] }); return m[1] < 0 ? { text: m[0], notes } : { text: m[0], file, source: code, offset: at(m[1]), length: m[2], notes }; });
    throw N.buildErrors(list.length ? list : [{ text: "Unexpected token" }], scan === 2 ? "Failed to scan imports" : "Parse error");
  }
  return [r[1], r[3], r[4]];
}
// the text an object of a data loader becomes: a name for each key that can be one, and all of it as the default
const fields = v => "export default " + JSON.stringify(v) + ";";
const listed = l => l.map(([kind, path]) => ({ kind, path }));
const self = t => { const c = states.get(t); if (!c) throw new TypeError("Expected this to be instanceof Transpiler"); return c; };

class Transpiler {
  constructor(options = undefined) {
    const c = read(options);
    if (c.wrong) throw N.buildMessage(c.wrong);
    c.say("target", c.target);
    const lang = { dev: +(G.process.env.NODE_ENV !== "production"), ...c.lang, imports: +!!c.imports };
    for (const k in lang) c.say(k, lang[k]);
    c.text = c.lines.join("\n");
    c.repl = c.lines.includes("repl=1");
    const r = N.pile("", 0, c.text);
    if (r[2].length) throw N.buildErrors(r[2].map(m => ({ text: m[0] })), "Failed to load define");
    states.set(this, c);
  }
  scan(code, loader) { self(this); code = bytes(code, "scan"); const r = run(this, code, loaderOf(loader), 1); return { exports: r[2], imports: listed(r[1]).filter(x => x.kind !== "require-call") }; }
  scanImports(code, loader) { const c = self(this); code = bytes(code, "scanImports"); const l = loaderOf(loader); if (!script[l ?? c.loader]) throw bad("Only JavaScript-like files support this fast path"); return listed(run(this, code, l, 2)[1]); }
  transform(code, loader) { self(this); code = bytes(code, "transform"); const l = loaderOf(loader); return new Promise((ok, no) => setImmediate(() => { try { ok(run(this, code, l, 0)[0]); } catch (e) { no(e); } })); }
  transformSync(code, loader, context) {
    self(this);
    code = bytes(code, "transformSync");
    let l = null, with_;
    if (typeof loader === "number" || isText(loader)) l = loaderOf(loader); else if (loader !== null && typeof loader === "object") with_ = loader;
    if (context !== undefined) { if (context === null || typeof context !== "object") throw bad("Expected context to be a object or loader for 'transformSync'."); with_ = context; }
    return run(this, code, l, 0, with_)[0];
  }
}
N.shown.add(Transpiler);
N.define(Transpiler.prototype, Symbol.toStringTag, { value: "Transpiler", configurable: true });
const made = new Proxy(Transpiler, { apply() { const e = new TypeError("Transpiler constructor cannot be invoked without 'new'"); N.define(e, "code", { value: "ERR_ILLEGAL_CONSTRUCTOR", writable: true, configurable: true, enumerable: false }); throw e; } });
N.define(Transpiler.prototype, "constructor", { value: made, writable: true, configurable: true });
return { Transpiler: made, BuildMessage };
