// Bun.build and `bun build`: options, plugins, loaders, names of files, what is given back. The bundler itself is
// bun/jsbuild.cx. After src/runtime/api/JSBundler.rs and src/js/builtins/BundlerPlugin.ts of Bun 1.5.0 (MIT).
const O = Object, B = N.bundle, P = N.sys, join = (...a) => P.path(0, 4, ...a), dirOf = f => P.path(0, 1, f), baseOf = f => f.slice(f.lastIndexOf("/") + 1);
N.pilePart();
const fs = N.builtin("fs"), relative = N.builtin("path").posix.relative;
const coded = (m, code = "ERR_INVALID_ARG_TYPE") => { const e = new TypeError(m); N.define(e, "code", { value: code, writable: true, configurable: true, enumerable: false }); return e; };
const isObj = v => v !== null && typeof v === "object", isFn = v => typeof v === "function", isText = v => typeof v === "string" || v instanceof String;
const ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz";
const hashOf = data => spelled(G.Bun.hash.wyhash(data)), contentHash = data => { const b = Buffer.from(data), n = Buffer.alloc(8); n.writeUInt32LE(b.length); return spelled(G.Bun.hash.xxHash64(Buffer.concat([n, b]))); };
// `[hash]` is 8 letters, `[hash13]` all 64 bits
const spelled = h => { let s = "", rest = 0; for (let i = 0; i < 8; i++) { const v = Number(h & 255n); s += ALPHABET[v & 31]; rest |= v >> 5 << 3 * i; h >>= 8n; } for (let i = 0; i < 5; i++) { s += ALPHABET[rest & 31]; rest >>= 5; } return s; };
const hashIn = (hash, n) => hash.slice(0, n === undefined ? 8 : Math.max(1, Math.min(13, +n)));

// ---- what went wrong while modules were looked for
const unresolved = (m, kind, spec) => { const e = N.buildMessage(m), p = e.position; for (const [k, v] of O.entries({ name: "ResolveMessage", specifier: spec, importKind: kind, referrer: "", code: kind === "require-call" || kind === "require-resolve" ? "MODULE_NOT_FOUND" : "ERR_MODULE_NOT_FOUND" })) N.define(e, k, { value: v, writable: true, configurable: true, enumerable: false }); void p; O.setPrototypeOf(e, ResolveMessage); return e; };
const ResolveMessage = O.create(O.getPrototypeOf(N.buildMessage("")), { name: { value: "ResolveMessage", writable: true, configurable: true }, [Symbol.toStringTag]: { value: "ResolveMessage", configurable: true }, toString: { value() { return "ResolveMessage: " + this.message; }, writable: true, configurable: true }, toJSON: { value() { return { name: "ResolveMessage", position: this.position, message: this.message, level: this.level, specifier: this.specifier, importKind: this.importKind, referrer: this.referrer }; }, writable: true, configurable: true }, constructor: { value: G.ResolveMessage, writable: true, configurable: true } });

// ---- loaders
const LOADERS = { ".js": "jsx", ".mjs": "js", ".cjs": "js", ".jsx": "jsx", ".ts": "ts", ".mts": "ts", ".cts": "ts", ".tsx": "tsx", ".css": "css", ".json": "json", ".jsonc": "jsonc", ".json5": "json5", ".toml": "toml", ".yaml": "yaml", ".yml": "yaml", ".xml": "xml", ".wasm": "wasm", ".node": "napi", ".txt": "text", ".text": "text", ".html": "html", ".sh": "bunsh", ".md": "md" };
const SCRIPT = { js: 10, jsx: 10, ts: 9, tsx: 11 };
const KNOWN = ["js", "jsx", "ts", "tsx", "css", "file", "json", "jsonc", "json5", "toml", "yaml", "xml", "wasm", "napi", "base64", "dataurl", "text", "bunsh", "sqlite", "sqlite_embedded", "html", "md", "binary", "empty", "copy", "local-css", "global-css"];
const WITH = { js: "js", mjs: "js", cjs: "js", jsx: "jsx", ts: "ts", mts: "ts", cts: "ts", tsx: "tsx", css: "css", file: "file", json: "json", jsonc: "jsonc", json5: "json5", toml: "toml", yaml: "yaml", yml: "yaml", xml: "xml", text: "text", txt: "text", base64: "base64", dataurl: "dataurl", html: "html", md: "md", bytes: "binary", binary: "binary" };
const MIME = { ".js": "text/javascript;charset=utf-8", ".mjs": "text/javascript;charset=utf-8", ".css": "text/css;charset=utf-8", ".map": "application/json;charset=utf-8", ".json": "application/json;charset=utf-8", ".html": "text/html;charset=utf-8", ".txt": "text/plain;charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".wasm": "application/wasm", ".ico": "image/x-icon", ".pdf": "application/pdf", ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf" };
const extOf = f => /\.[^./]*$/.exec(baseOf(f))?.[0] ?? "", mimeOf = f => MIME[extOf(f)] ?? "application/octet-stream";

// ---- outputs
const made = new WeakMap(), key = {};
class BuildArtifact extends Blob {
  constructor(k, m) { if (k !== key) throw coded("Illegal constructor", "ERR_ILLEGAL_CONSTRUCTOR"); super([m.data], { type: m.type }); made.set(this, m); }
  get path() { return made.get(this).path; }
  get loader() { return made.get(this).loader; }
  get hash() { return made.get(this).hash ?? null; }
  get kind() { return made.get(this).kind; }
  get sourcemap() { return made.get(this).map ?? null; }
  toJSON() { const m = made.get(this); return { path: m.path, loader: m.loader, kind: m.kind, hash: m.hash ?? null, size: this.size, type: this.type }; }
}
N.define(BuildArtifact.prototype, Symbol.toStringTag, { value: "BuildArtifact", configurable: true });
const inspect = Symbol.for("nodejs.util.inspect.custom");
N.define(BuildArtifact.prototype, inspect, { value(depth, options, show) {
  const m = made.get(this), q = s => show(s, options), in2 = s => s.replace(/\n/g, "\n  ");
  const blob = (m.written ? "FileRef (" + q(m.path) + ") {" : "Blob (" + this.size + " bytes) {") + "\n  type: " + q(this.type) + "\n}";
  const rows = ["path: " + q(m.path) + ",", "loader: " + q(m.loader) + ",", "kind: " + q(m.kind) + ","];
  if (m.hash) rows.push("hash: " + q(m.hash) + ",");
  rows.push(in2(blob) + (m.kind === "sourcemap" ? "" : ","));
  if (m.kind !== "sourcemap") rows.push("sourcemap: " + (m.map ? in2(show(m.map, options)) : "null"));
  return "BuildArtifact (" + m.kind + ") {\n  " + rows.join("\n  ") + "\n}";
}, writable: true, configurable: true });

const unclosed = t => { for (let i = 0; i < t.length; i++) { if (t[i] !== "[") continue; let n = 0, k = i; for (; k < t.length; k++) { if (t[k] === "[") n++; else if (t[k] === "]" && !--n) break; } if (k >= t.length) return [i, t.slice(i)]; i = k; } return null; };
const closed = (option, t, fail) => { const u = t === undefined ? null : unclosed(t); if (u) fail(option + ': unterminated "' + u[1] + '" placeholder (missing "]") at position ' + u[0]); };
// the directory of the outputs when nobody names it: what the entry points, as they are written, begin with
function rootOf(l) {
  if (l.length < 2) { const s = l[0].replace(/(.)\/+$/, "$1"), i = s.lastIndexOf("/"); return i < 0 ? "." : s.slice(0, i) || "/"; }
  const shortest = Math.min(...l.map(x => x.length)), shared = s => { let n = 0; while (n < shortest && s[n] === l[0][n]) n++; return n; }, n = Math.min(...l.map(shared)), many = l.length >= 9;
  if (!shortest || many && shortest === 1 && n === 1) return "/";
  if (many) return shared(l[1]) === shortest && l[0][shortest - 1] === "/" ? l[0].slice(0, shortest) : ".";
  const sep = l[0].slice(0, n).lastIndexOf("/"), it = sep < 0 ? undefined : l.find(x => x[n] === "/");
  return sep < 0 ? "." : it ? it.slice(0, n + 1) : l[0].slice(0, sep + 1);
}
// ---- options of Bun.build
const pick = (o, k, list, what) => { const v = o[k]; if (v === undefined || v === null || v === false || v === "") return undefined; if (!isText(v)) throw coded(what ?? (list ? k + " must be a string" : 'The "' + k + '" property must be of type string, got ' + typeof v)); if (list && !list.includes(String(v))) throw coded(k + " must be one of " + list.map(x => '"' + x + '"').join(", ")); return String(v); };
const flag = (o, k) => { const v = o[k]; return v === undefined || v === null ? undefined : !!v; };
const strings = (o, k) => { if (!o) throw coded("Expected conditions to be an array of strings"); const v = o[k]; if (v === undefined || v === null || v === false) return []; if (!Array.isArray(v)) throw coded(k + " must be an array"); return v.map(String); };
function read(o) {
  if (!isObj(o)) throw coded("Expected a config object to be passed to Bun.build");
  const c = { minify: {}, naming: {}, cwd: process.cwd(), define: {}, loader: {} };
  c.bytecode = flag(o, "bytecode") ?? false;
  if (isObj(o.compile) || o.compile === true || typeof o.compile === "string" && o.compile) throw new Error("cxbun cannot make executables yet: compile is not ported");
  c.target = o.target === undefined || o.target === null ? c.bytecode ? "bun" : "browser" : String(o.target);
  if (!["browser", "bun", "node", "macro"].includes(c.target)) throw coded("Expected target to be one of 'browser', 'node', 'bun', 'macro', or 'bun-<target>', got " + c.target);
  if (c.bytecode && c.target !== "bun") throw coded("target must be 'bun' when bytecode is true");
  c.plugins = [];
  if (o.plugins !== undefined && o.plugins !== null) {
    if (!Array.isArray(o.plugins)) throw coded("plugins must be an array");
    for (const p of o.plugins) { if (!p) continue; if (!isObj(p) && !isFn(p)) throw coded("Expected plugin to be an object"); if (!isText(p.name) || p.name === "") throw coded("Expected plugin to have a name"); if (!isFn(p.setup)) throw coded("Expected plugin to have a setup() function"); c.plugins.push(p); }
  }
  c.outdir = pick(o, "outdir");
  c.banner = pick(o, "banner") ?? "";
  c.footer = pick(o, "footer") ?? "";
  let v = o.sourcemap;
  if (v === true) c.sourcemap = c.outdir ? "linked" : "inline"; else c.sourcemap = pick(o, "sourcemap", ["none", "linked", "inline", "external"]) ?? "none";
  c.env = o.env === undefined || o.env === null || o.env === false ? "disable" : o.env === true ? "inline" : String(o.env);
  if (c.env !== "inline" && c.env !== "disable" && !c.env.includes("*")) throw coded("env must be 'inline', 'disable', or a string with a '*' character");
  c.packages = pick(o, "packages", ["bundle", "external"]) ?? "bundle";
  c.format = pick(o, "format", ["esm", "cjs", "iife"]) ?? (c.bytecode ? "cjs" : "esm");
  if (c.bytecode && c.format === "iife") throw coded("format must be 'cjs' or 'esm' when bytecode is true.");
  c.splitting = flag(o, "splitting") ?? false;
  c.modulePreload = flag(o, "modulePreload") ?? true;
  c.splitRequire = flag(o, "splitRequire") ?? true;
  if (process.execArgv.includes("--expose-internals") || N.testing) c.foldChunks = flag(o, "foldChunksForTesting") ?? true;
  if (Number(o.minChunkSize) > 0 && !c.splitting) throw coded("minChunkSize requires splitting to be true.", "ERR_INVALID_ARG_TYPE");
  v = o.minify;
  if (v === true) c.minify = { whitespace: true, syntax: true, identifiers: true };
  else if (isObj(v)) c.minify = { whitespace: flag(v, "whitespace"), syntax: flag(v, "syntax"), identifiers: flag(v, "identifiers"), keepNames: flag(v, "keepNames"), restructure: flag(v, "restructure") };
  else if (v) throw coded("Expected minify to be a boolean or an object");
  if (o.entrypoints !== undefined && o.entrypoints !== null && !Array.isArray(o.entrypoints)) throw coded("entrypoints must be an array");
  if (!o.entrypoints?.length) throw coded("Expected entrypoints to be an array of strings");
  c.entrypoints = o.entrypoints.map(String);
  c.ignoreMarks = flag(o, "ignoreDCEAnnotations") ?? false;
  c.marks = flag(o, "emitDCEAnnotations");
  c.conditions = o.conditions === undefined || o.conditions === null ? [] : isText(o.conditions) ? [String(o.conditions)] : Array.isArray(o.conditions) ? o.conditions.map(String) : strings(null);
  c.root = pick(o, "root");
  c.external = strings(o, "external");
  c.drop = strings(o, "drop");
  c.dropLabels = strings(o, "dropLabels");
  c.features = strings(o, "features");
  c.publicPath = pick(o, "publicPath") ?? "";
  v = o.naming;
  if (isText(v)) c.naming.entry = String(v); else if (isObj(v)) c.naming = { entry: pick(v, "entry"), chunk: pick(v, "chunk"), asset: pick(v, "asset") }; else if (v) throw coded("Expected naming to be a string or an object");
  for (const k of ["entry", "chunk", "asset"]) closed(isText(v) ? "naming" : "naming." + k, c.naming[k], m => { throw coded(m); });
  c.naming.chunk ??= "chunk-[hash].[ext]";
  v = o.define;
  if (v !== undefined && v !== null) { if (!isObj(v)) throw coded("define must be an object"); for (const k of O.keys(v)) { if (!isText(v[k])) throw coded('define "' + k + '" must be a JSON string'); c.define[k] = String(v[k]); } }
  v = o.loader;
  if (v !== undefined && v !== null) { if (!isObj(v)) throw coded("loader must be an object"); for (const k of O.keys(v)) { if (k[0] !== "." || k.length < 2) throw coded("loader property names must be file extensions, such as '.txt'"); if (!KNOWN.includes(String(v[k]))) throw coded('loader must be one of "js", "jsx", "ts", "tsx", "css", "file", "json", "toml", "wasm", "napi", "base64", "dataurl", "binary", "empty", "copy", "text", "html"'); c.loader[k] = String(v[k]); } }
  if (o.jsx && !isObj(o.jsx)) throw coded("jsx must be an object");
  if (isObj(o.jsx) && o.jsx.runtime !== undefined && !["classic", "automatic", "preserve", "react", "react-jsx", "react-jsxdev"].includes(String(o.jsx.runtime))) throw coded("Invalid jsx.runtime: '" + o.jsx.runtime + "'. Must be one of: 'classic', 'automatic', 'preserve', 'react', 'react-jsx', or 'react-jsxdev'");
  if (isObj(o.jsx)) { const j = o.jsx, l = c.jsx = {}; if (j.runtime) l.jsx = j.runtime === "classic" || j.runtime === "react" ? "classic" : "automatic"; if (j.factory) l.factory = String(j.factory); if (j.fragment) l.fragment = String(j.fragment); if (j.importSource) l.source = String(j.importSource); if (j.development !== undefined) l.dev = +!!j.development; if (j.sideEffects) c.jsxEffects = true; }
  c.treeShaking = flag(o, "treeShaking") ?? true;
  v = o.metafile;
  if (typeof v === "boolean" || v === undefined || v === null) c.metafile = !!v; else if (isText(v)) { c.metafile = true; c.metafileJson = String(v); } else if (isObj(v)) { c.metafile = true; c.metafileJson = pick(v, "json"); c.metafileMarkdown = pick(v, "markdown"); } else throw coded("Expected metafile to be a boolean, string, or object with json/markdown paths");
  c.absPaths = strings(o, "absPaths");
  if (c.absPaths.some(x => !["code", "log", "metafile"].includes(x))) throw coded('absPaths can only contain "code", "log", "metafile"');
  if (o.throw !== undefined && o.throw !== null && typeof o.throw !== "boolean") throw coded('The "throw" property must be of type boolean, got ' + typeof o.throw);
  c.throw = flag(o, "throw") ?? true;
  c.files = isObj(o.files) ? o.files : undefined;
  c.tsconfig = pick(o, "tsconfig");
  c.mainFields = o.mainFields ? strings(o, "mainFields") : undefined;
  return c;
}

// ---- plugins
class Plugins {
  constructor() { this.load = []; this.resolve = []; this.end = []; this.start = []; this.said = []; this.done = []; }
  has() { return this.load.length + this.resolve.length > 0; }
  async setup(plugins, config) {
    const self = this, check = (hook, o, f) => {
      if (!o || !isObj(o)) throw new TypeError('Expected an object with "filter" RegExp');
      if (!isFn(f)) throw new TypeError(hook + "() expects a callback function as its second argument");
      if (!o.filter) throw new TypeError('Expected an object with "filter" RegExp');
      if (!(o.filter instanceof RegExp)) throw new TypeError("filter must be a RegExp");
      if (!o.namespace) return { filter: o.filter, f };
      if (typeof o.namespace !== "string") throw new TypeError("namespace must be a string");
      if (!/^([/@a-zA-Z0-9_\\-]+)$/.test(o.namespace)) throw new TypeError('namespace can only contain letters, digits, "/", "@", "_" and "-"');
      return { filter: o.filter, f, ns: o.namespace };
    };
    const waits = [];
    for (const p of plugins) {
      const b = {
        onLoad(o, f) { const h = check("onLoad", o, f); h.ns ??= "file"; self.load.push(h); return this; },
        onResolve(o, f) { self.resolve.push(check("onResolve", o, f)); return this; },
        onStart(f) { if (!isFn(f)) throw new TypeError("callback must be a function"); const r = f(); if (r instanceof Promise) { const w = r.then(x => self.note(x)); w.catch(() => {}); waits.push(w); } else self.note(r); return this; },
        onEnd(f) { if (!isFn(f)) throw coded('The "callback" argument must be of type function. Received ' + String(f)); self.end.push(f); return this; },
        onDispose(f) { if (!isFn(f)) throw coded('The "callback" argument must be of type function. Received ' + String(f)); self.done.push(f); return this; },
        onBeforeParse(o, how) {
          if (!o || !isObj(o)) throw new TypeError('Expected an object with "filter" RegExp');
          const { napiModule, symbol } = how;
          void symbol;
          void napiModule;
          throw new TypeError("onBeforeParse `napiModule` must be a Napi module which exports the `BUN_PLUGIN_NAME` symbol.");
        },
        module() { throw new TypeError("module() is not supported in Bun.build() yet. Only via Bun.plugin() at runtime"); },
        addPreload() { throw new TypeError("addPreload() is not supported in Bun.build() yet."); },
        resolve(path, o) { return self.ask(path, o); },
        config, initialOptions: config, esbuild: {},
      };
      await p.setup(b);
    }
    if (waits.length) await Promise.all(waits);
  }
  note(r) { if (!isObj(r)) return; for (const l of ["errors", "warnings"]) if (Array.isArray(r[l])) for (const m of r[l]) this.said.push(given(m, l === "errors" ? "error" : "warn")); }
}
// a message of a plugin, as esbuild writes them
const given = (m, level) => { const t = isText(m) ? { text: String(m) } : { text: String(m?.text ?? m?.message ?? "") }; const l = m?.location; if (isObj(l)) { const s = String(l.lineText ?? ""), line = l.line ?? 1; t.file = l.file ?? ""; t.source = "\n".repeat(Math.max(0, line - 1)) + s; t.offset = Math.max(0, line - 1) + (l.column ?? 0); t.length = l.length ?? 0; } t.level = level; return N.buildMessage(t, level); };
const tests = (r, s) => { if (r.global || r.sticky) r.lastIndex = 0; return r.test(s); };

// ---- one build
const WITH_NAME = { binary: "bytes" };
const KINDS = [, "import-statement", "require-call", "dynamic-import", "require-resolve", "url-token"], RESOLVE_KIND = [, "import", "require", "import", "require", "import"];
const NO_FALLBACK = new Set(["fs", "child_process", "async_hooks", "cluster", "dgram", "diagnostics_channel", "dns", "http2", "inspector", "module", "perf_hooks", "readline", "repl", "tls", "trace_events", "v8", "vm", "wasi", "worker_threads", "fs/promises", "dns/promises", "readline/promises", "util/types", "path/posix", "path/win32", "stream/promises", "stream/web", "stream/consumers", "timers/promises", "assert/strict", "inspector/promises", "test", "test/reporters", "sqlite"]);
let bcss;
const CSS = () => bcss ??= N.load("bcss")(N, G), isCss = l => l === "css" || l === "local-css" || l === "global-css";
// the type of a file, by its name or by what is in it
const guess = (f, data) => { let t = G.Bun.file(extOf(f) ? "x" + extOf(f) : "x").type; if (t === "application/octet-stream" && extOf(f) !== ".bin") { const s = data.subarray(0, 4).toString("latin1"); t = s === "\x89PNG" ? "image/png" : s === "GIF8" ? "image/gif" : s.startsWith("\xff\xd8\xff") ? "image/jpeg" : data.subarray(0, 512).some(b => b <= 8 || b === 11 || b >= 14 && b <= 26 || b >= 28 && b <= 31) ? t : "text/plain"; } return t.startsWith("text/") && !t.includes(";") ? t + ";charset=utf-8" : t; };
const fragment = s => s?.includes("#") ? s.slice(s.indexOf("#")) : "";
const fromData = u => { const at = u.indexOf(","), head = u.slice(5, at), body = u.slice(at + 1); let b; const t = Buffer.from(body); if (!body.includes("%")) b = t; else { const out = []; for (let i = 0; i < t.length; i++) { const h = t[i] === 37 ? t.subarray(i + 1, i + 3).toString("latin1") : ""; if (/^[0-9a-f]{2}$/i.test(h)) { out.push(parseInt(h, 16)); i += 2; } else out.push(t[i]); } b = Buffer.from(out); } return /;\s*base64\s*$/i.test(head) ? Buffer.from(b.toString("latin1"), "base64") : b; };
// the lines that bjv_new (bun/jsvisit.cx) reads
function configOf(c) {
  const base = ["split=" + +!!c.splitting, "ws=" + +!!c.minify.whitespace, "syntax=" + +!!c.minify.syntax, "restructure=" + +!!c.minify.restructure, "target=" + c.target, "shake=" + +c.treeShaking, "runtime=1", "keep=" + +!!c.minify.keepNames, "inline=" + +!!(c.minify.syntax && (!c.single || c.target === "bun")), "idents=" + +!!(c.single && c.minify.identifiers), "imports=1"];
  const env = c.nodeEnv ?? "production", plain = { "process.env.NODE_ENV": JSON.stringify(env), "process.env.BUN_ENV": JSON.stringify(env) };
  plain["process.browser"] = c.target === "browser" ? "true" : "false";
  const defines = {}, one = s => s.replace(/\n/g, " ");
  for (const [k, v] of O.entries(c.define)) { const d = k.replace(/\[\s*(?:"([^"]*)"|'([^']*)')\s*\]/g, (m, x, y) => "." + (x ?? y)); defines[d] = v; delete plain[d]; }
  if (c.env !== "disable") for (const [k, v] of O.entries(G.process.env)) if ((c.env === "inline" || k.startsWith(c.env.slice(0, c.env.indexOf("*")))) && !O.hasOwn(defines, "process.env." + k) && k !== "NODE_ENV" && k !== "BUN_ENV") plain["process.env." + k] = JSON.stringify(v);
  for (const k of O.keys(plain).sort()) base.push("dot:" + k + "=" + one(plain[k]));
  for (const k of O.keys(defines).sort()) base.push("def:" + k + "=" + one(defines[k]));
  return base.join("\n") + "\n";
}
const helpers = all => { const t = B.part("bunrt"); return all ? t : t.slice(0, t.indexOf("//#preload")); };
async function bundle(c, plug) {
  const logs = plug.said.slice(), errors = () => logs.some(m => m.level === "error"), texts = [], modules = new Map(), list = [], assets = new Map(), recs = [], aims = [], absCode = c.absPaths?.includes("code"), absMeta = c.absPaths?.includes("metafile");
  const R = N.load("resolve")(N, G)({ target: c.target === "macro" ? "bun" : c.target, conditions: c.conditions, external: c.external, packages: c.packages, mainFields: c.mainFields, cwd: c.cwd });
  const preload = c.splitting && c.target === "browser" && c.format === "esm" && c.modulePreload !== false;
  const bits = (c.minify.whitespace ? 1 : 0) | (c.minify.syntax ? 2 : 0) | (c.minify.identifiers ? 4 : 0) | (c.treeShaking ? 0 : 8) | (c.splitting ? 16 : 0) | (c.ignoreMarks ? 32 : 0) | ((c.marks ?? !c.minify.whitespace) ? 0 : 64) | (preload ? 128 : 0) | (/\[hash\]/.test(c.naming.entry ?? "") ? 256 : 0) | (c.splitRequire !== false && c.target === "bun" ? 512 : 0) | (c.foldChunks === false ? 1024 : 0);
  const b = B.open({ esm: 0, cjs: 1, iife: 2 }[c.format], { browser: 98, bun: 117, node: 110, macro: 117 }[c.target], bits, c.banner, c.footer);
  if (b < 0) throw new Error("Too many builds at once");
  const roots = c.entrypoints, outputs = [];
  const shown = f => { const r = relative(c.cwd, f); return r === "" ? f : r; };
  const at = (file, offset) => { const t = texts[file]; return /[^\0-\x7f]/.test(t) ? Buffer.from(t).subarray(0, offset).toString().length : offset; };
  const placed = (text, file, offset, length, more) => ({ text, file: list[file].ns === "file" ? list[file].path : list[file].ns + ":" + list[file].path, source: texts[file], offset: at(file, offset), length, ...more });
  const lines = configOf(c), langs = new Map();
  const langOf = dir => { let l = langs.get(dir); if (l === undefined) { l = N.lang(dir); if (c.production) l += "dev=0\n"; for (const k in c.jsx ?? {}) l += k + "=" + c.jsx[k] + "\n"; langs.set(dir, l); } return l; };
  const add = (path, pretty, ns, text, lang, flags, dir) => {
    const r = B.add(b, path, pretty, ns, text, lang, flags, (/\.[mc]js$/.test(path) ? langOf(dir) : langOf(dir)) + lines);
    texts[r[0]] = text;
    recs[r[0]] = r[1];
    aims[r[0]] = [];
    return r;
  };
  const aim = (n, i, to, text, pure) => { aims[n][i] = [to, text]; B.target(b, n, i, to, text, pure); };
  try {
    {   // the helpers: file 0
      const q = c.target === "bun" ? "export var __require = import.meta.require;\n" : c.target === "node" ? 'import { createRequire } from "node:module";\nexport var __require = /* @__PURE__ */ createRequire(import.meta.url);\n' : 'export var __require = /* @__PURE__ */ (x =>\n  typeof require !== "undefined" ? require :\n  typeof Proxy !== "undefined" ? new Proxy(x, {\n    get: (a, b) => (typeof require !== "undefined" ? require : a)[b]\n  }) : x\n)(function (x) {\n  if (typeof require !== "undefined") return require.apply(this, arguments)\n  throw Error(\'Dynamic require of "\' + x + \'" is not supported\')\n});\n';
      const r = B.add(b, "bun:wrap", "bun:wrap", "bun", helpers(preload) + q, 0, 2, "ws=" + +!!c.minify.whitespace + "\nsyntax=" + +!!c.minify.syntax + "\n");
      texts[0] = "";
      list[0] = { path: "bun:wrap", ns: "bun" };
      for (let i = 0; i < r[1].length; i++) B.target(b, 0, i, -1, r[1][i][1]);
    }
    const resolvePlugin = async (path, importer, ns, kind, resolveDir) => {
      for (const h of plug.resolve) {
        if (h.ns !== undefined && h.ns !== ns || !tests(h.filter, path)) continue;
        const r = await h.f({ path, importer, namespace: ns, resolveDir, kind, with: {} });
        if (r === undefined || r === null) continue;
        if (!isObj(r)) throw new TypeError("onResolve plugin must return an object");
        const { path: to, namespace: space = "file", external } = r;
        if (to === undefined && !external) continue;
        if (typeof to !== "string") throw new TypeError("onResolve plugin 'path' must be a string");
        if (typeof space !== "string") throw new TypeError("onResolve plugin 'namespace' must be a string");
        if (!to && !external) throw new TypeError("onResolve plugin 'path' must not be empty");
        if (external !== undefined && typeof external !== "boolean") throw new TypeError('"external" must be a boolean');
        if (external) return { external: to || path };
        if (space === "file" && to[0] !== "/") throw new TypeError("onResolve plugin \"path\" must be absolute when the namespace is \"file\"");
        return { path: to, ns: space || "file", pure: r.sideEffects === false };
      }
      return null;
    };
    const assetNames = [], ASSET = "cxasset" + Buffer.from(G.crypto.getRandomValues(new Uint8Array(6))).toString("hex") + "K", assetMarks = new RegExp(ASSET + "(\\d{6})", "g");
    const asset = (path, data) => {
      const hash = contentHash(data), name = naming(c.naming.asset ?? "[name]-[hash].[ext]", path, hash, extOf(path).slice(1));
      if (!assets.has(name)) assets.set(name, { name, data, kind: "asset", loader: "file", hash: hash.slice(0, 8), type: mimeOf(path), source: path });
      if (c.publicPath) return c.publicPath + name;
      if (!assetNames.includes(name)) assetNames.push(name);
      return ASSET + String(assetNames.indexOf(name)).padStart(6, "0");    // how it is reached depends on the file that asks
    };
    const naming = (t, path, hash, ext) => {
      const p = /^(.*\/)?([^/]*)$/.exec(path), stem = p[2].replace(/\.[^.]*$/, ""), dir = c.root ? relative(c.root, dirOf(path)) : "";
      return t.replace(/\[(dir|name|hash|ext|target)(\d*)\]/g, (m, k, n) => n && k !== "hash" ? m : k === "dir" ? dir.replace(/\.\.\//g, "_.._/") || "." : k === "name" ? stem : k === "hash" ? hashIn(hash, n || undefined) : k === "ext" ? ext : c.target).replace(/^\.\//, "").replace(/\/\.\//g, "/");
    };
    // reads a module that was found and gives its number
    const todo = [];
    const load = async (to, type, entry) => {
      type ??= to.loader;
      if (type === (c.loader[extOf(to.path)] ?? LOADERS[extOf(to.path)] ?? "file")) type = undefined;
      const ns = to.ns ?? "file", id = ns + "\0" + to.path + "\0" + (to.suffix ?? "") + "\0" + (type ?? "");
      if (modules.has(id)) return modules.get(id);
      let text, loader = type ?? c.loader[extOf(to.path)] ?? LOADERS[extOf(to.path)] ?? "file", data;
      const where = { path: to.path, ns };
      for (const h of plug.load) {
        if (h.ns !== ns || !tests(h.filter, to.path)) continue;
        const r = await h.f({ path: to.path, namespace: ns, suffix: "", loader, with: {}, side: "server", defer: () => Promise.resolve() });
        if (r === undefined || r === null) continue;
        if (!isObj(r)) throw new TypeError("onLoad plugin must return an object");
        let { contents, loader: l = loader } = r;
        if (contents === undefined || contents === null) continue;
        if (!(typeof contents === "string") && !(ArrayBuffer.isView(contents) || contents instanceof ArrayBuffer || contents instanceof SharedArrayBuffer)) throw new TypeError("onLoad plugins must return an object with \"contents\" as a string or Uint8Array");
        if (typeof l !== "string") throw new TypeError('onLoad plugins must return an object with "loader" as a string');
        if (!KNOWN.includes(l)) throw new TypeError("Loader " + l + " is not supported.");
        loader = l;
        if (typeof contents === "string") text = contents; else data = Buffer.from(contents.buffer ? new Uint8Array(contents.buffer, contents.byteOffset, contents.byteLength) : new Uint8Array(contents));
        break;
      }
      if (text === undefined && data === undefined) {
        if (ns === "dataurl") data = fromData(to.path);
        else if (ns !== "file") { const e = new Error(); e.missing = true; throw e; }
        else data = fs.readFileSync(to.path);
      }
      text ??= data.toString("utf8");
      if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
      const facts = ns === "file" ? R.facts(to.path) : { type: 0, pure: false }, pretty = (ns === "file" ? absCode ? to.path : shown(to.path) : ns === "dataurl" ? to.path : ns + ":" + to.path) + (to.suffix ?? ""), dir = ns === "file" ? dirOf(to.path) : c.cwd;
      let flags = facts.type | (facts.pure || to.pure ? 2 : 0) | (entry ? 16 : 0), lang = SCRIPT[loader] ?? 0, value, r;
      list.push(null);
      const n = list.length - 1;
      where.loader = loader;
      where.entry = entry;
      where.type = type;
      where.suffix = to.suffix ?? "";
      where.pretty = pretty;
      where.size = data?.length ?? Buffer.byteLength(text);
      if (!SCRIPT[loader]) {
        flags |= 1;
        try {
          switch (loader) {
            case "json": case "jsonc": { const t = N.plainJson(text); if (t.trim() === "") value = {}; else { try { JSON.parse(t); } catch (e) { const word = /token '?([^' ]+)/.exec(e.message); throw new SyntaxError(word ? "Unexpected " + word[1] : e.message); } text = "export default (" + t + "\n);"; } break; }
            case "json5": value = G.Bun.JSON5.parse(text); break;
            case "toml": value = G.Bun.TOML.parse(text); break;
            case "yaml": value = G.Bun.YAML.parse(text); break;
            case "xml": value = G.Bun.XML.parse(text); break;
            case "text": value = text; break;
            case "md": value = G.Bun.markdown.html(text); break;
            case "base64": value = (data ?? Buffer.from(text)).toString("base64"); break;
            case "binary": { const v = JSON.stringify((data ?? Buffer.from(text)).toString("base64")); text = c.target === "bun" ? "export default Uint8Array.fromBase64(" + v + ");" : 'import { __toBinary } from "bun:wrap"; export default /* @__PURE__ */ __toBinary(' + v + ");"; break; }
            case "dataurl": data ??= Buffer.from(text); value = CSS().shortest(guess(to.path, data), data) + fragment(to.suffix); break;
            case "empty": value = {}; break;
            case "css": case "local-css": case "global-css": {
              const s = where.sheet = await sheet({ ...to, text, loader }), names = {};
              for (const k of s.names.keys()) names[k] = s.value(k, composedOf).join(" ");
              value = names;
              break;
            }
            default: value = asset(to.path, data ?? Buffer.from(text)) + (to.suffix ?? ""); where.asset = value;
          }
          if (value !== undefined) { text = "export default " + JSON.stringify(value, null, 2) + ";"; }
        } catch (e) { list[n] = where; texts[n] = text; logs.push(N.buildMessage({ text: e.message.replace(/^.*?Parse error: /, ""), file: to.path, source: text, offset: 0, length: 0 })); text = "export default {};"; }
      }
      r = add(to.path, pretty, ns, text, lang, flags, dir);
      if (r[0] !== n) throw new Error("the bundler lost count of its files");
      list[n] = where;
      modules.set(id, n);
      for (let i = 0; i < r[1].length; i++) todo.push([n, i, r[1][i], dir]);
      return n;
    };
    // ---- style sheets
    const unfit = [], sheets = new Map(), composedOf = (s, from) => s.others.get(from.url), cssOut = new Map();
    const sheet = async to => {
      const ns = to.ns ?? "file", id = ns + "\0" + to.path + "\0" + (to.suffix ?? "");
      if (sheets.has(id)) return sheets.get(id);
      const text = to.text ?? (ns === "dataurl" ? fromData(to.path) : fs.readFileSync(to.path)).toString("utf8").replace(/^\ufeff/, ""), dir = ns === "file" ? dirOf(to.path) : c.cwd;
      const s = new (CSS().Sheet)(to.path, (ns === "file" ? absCode ? to.path : shown(to.path) : to.path) + (to.suffix ?? ""), text, to.loader === "local-css" || to.loader !== "global-css" && /\.module\.css$/.test(to.path));
      sheets.set(id, s);
      Object.assign(s, { ns, size: Buffer.byteLength(text), tail: to.suffix ?? "", links: [], files: [], others: new Map(), composed: [], id: "css:" + id });
      const where = (o, l) => ({ file: ns === "file" ? to.path : ns + ":" + to.path, source: text, offset: Buffer.from(text).subarray(0, o).toString().length, length: l });
      const bad = (t, o, l) => logs.push(N.buildMessage({ text: t, ...where(o, l) }));
      for (const e of s.errors) if (e.warning) logs.push(N.buildMessage({ text: e.text, ...where(e.offset, e.length), level: "warn" }, "warn")); else bad(e.text, e.offset, e.length);
      const find = async (url, kind, o, l) => {
        const to = plug.resolve.length ? await resolvePlugin(url, s.path, ns, kind, dir) : null;
        if (to) return to;
        if (url === "" || /^(https?:|\/\/|#|about:)/i.test(url) || url.startsWith("data:") && kind !== "import-rule") return { external: url };
        const r = R.isPath(url) || url.startsWith("data:") ? R.resolve(url, dir, "import") : R.resolve("./" + url, dir, "import") ?? R.resolve(url, dir, "import");
        if (r && r.external === "./" + url) r.external = url;
        if (!r || r.builtin) { const out = R.resolve(url, dir, "import"); if (out?.external !== undefined && !out.builtin) return out; logs.push(unresolved({ text: 'Could not resolve: "' + url + '"' + (R.isPath(url) ? "" : '. Maybe you need to "bun install"?'), ...where(o, l) }, kind, url)); return null; }
        return r;
      };
      const loaderOf = f => c.loader[extOf(f)] ?? LOADERS[extOf(f)] ?? "file";
      const tell = (f, o, l) => unfit.push(() => bad('Cannot import a "' + extOf(f) + '" file into a CSS file', o, l));
      for (const r of s.imports) {
        const f = await find(r.url, "import-rule", r.offset, r.length);
        if (!f) { s.links.push(undefined); continue; }
        if (f.external !== undefined) { s.links.push({ external: f.external }); continue; }
        const l = f.loader ?? (f.ns === undefined || f.ns === "file" ? loaderOf(f.path) : "css");
        if (isCss(l)) s.links.push({ sheet: await sheet({ ...f, loader: l }) });
        else { if (SCRIPT[l] || ["json", "jsonc", "json5", "toml", "yaml", "xml", "html"].includes(l)) tell(f.path, r.offset, r.length); s.links.push({}); }
      }
      for (const u of s.urls) {
        if (u.url === "") { s.files.push(""); continue; }
        const f = await find(u.url, "url-token", u.offset, u.length);
        if (!f) { s.files.push(u.url); continue; }
        if (f.external !== undefined) { s.files.push(f.external); continue; }
        const l = c.loader[extOf(f.path)] ?? LOADERS[extOf(f.path)] ?? "file";
        if (SCRIPT[l] || isCss(l) || ["json", "jsonc", "json5", "toml", "yaml", "xml", "html"].includes(l)) { tell(f.path, u.offset, u.length); s.files.push(u.url); continue; }
        const data = fs.readFileSync(f.path);
        if (l === "empty") s.files.push("data:," + fragment(f.suffix));
        else if (l === "dataurl") s.files.push(CSS().shortest(guess(f.path, data), data) + fragment(f.suffix));
        else if (l === "base64" || l === "binary" || l === "text") s.files.push("data:" + (l === "binary" ? "application/octet-stream" : guess(f.path, data)) + ";base64," + data.toString("base64") + fragment(f.suffix));
        else if (l === "copy" || data.length >= 131072) s.files.push(asset(f.path, data) + (f.suffix ?? ""));
        else s.files.push("data:" + (MIME[extOf(f.path)] ?? G.Bun.file(f.path).type) + ";base64," + data.toString("base64") + fragment(f.suffix));
      }
      for (const k of s.composes) if (k.from?.url !== undefined && !s.others.has(k.from.url)) {
        const f = await find(k.from.url, "composes", k.from.offset, k.from.length);
        if (!f?.path) continue;
        if (!isCss(loaderOf(f.path))) { bad('Cannot use the "composes" property with the "' + shown(f.path) + '" file (it is not a CSS file)', k.from.offset, k.from.length); continue; }
        const o = await sheet({ ...f, loader: loaderOf(f.path) });
        s.others.set(k.from.url, o);
        if (!s.composed.includes(o)) s.composed.push(o);
      }
      for (const k of s.composes) if (!k.from) { for (const n of k.names) if (!s.names.get(n)) bad('The name "' + n + '" never appears in "' + s.pretty + '" as a CSS modules locally scoped class name. Note that "composes" only works with single class selectors.', k.offset, 8); } else { const o = s.others.get(k.from.url); if (o) for (const n of k.names) if (!o.names.has(n)) logs.push(N.buildMessage({ text: 'The name "' + n + '" never appears in "' + o.pretty + '"' + (o.local && o.names.size ? ' as a CSS modules locally scoped class name. Note that "composes" only works with single class selectors.' : ""), file: o.path, source: o.source, offset: 0, length: 0 })); }
      return s;
    };
    const cssText = (first, sizes) => CSS().print(CSS().order(first), { size: sizes && ((s, n, code) => sizes.push([s, n, code])), urls: s => s.files, mini: +!!(c.minify.whitespace || c.minify.syntax || c.minify.identifiers), lower: c.target === "browser", say: (s, rc) => logs.push(N.buildMessage({ text: rc === 2 || !s ? "This style sheet needs more of CSS than is supported yet" : "Invalid CSS syntax", file: s?.path ?? "", source: s?.source ?? "", offset: 0, length: 0 })) });
    // the style sheets that the modules below N import, in their order
    const cssBelow = n => { const seen = new Set(), out = [], go = n => { if (n < 0 || seen.has(n)) return; seen.add(n); const w = list[n]; if (w.sheet) { out.push(w.sheet); return; } for (const t of w.to ?? []) if (t !== undefined) go(t); }; go(n); return out; };
    let nothing = new Map();
    const off = (path) => { let n = nothing.get(path); if (n === undefined) { const r = add(path, "(disabled):" + path, "disabled", "", 0, 32, c.cwd); n = r[0]; list[n] = { path, ns: "disabled", loader: "js", size: 0, pretty: "(disabled):" + path, suffix: "" }; nothing.set(path, n); } return n; };
    const drain = async () => {
      while (todo.length) {
        const [n, i, [kind, path, offset, length, type, tries], dir] = todo.shift(), from = list[n];
        try {
          if (path === "bun:wrap") { aim(n, i, 0); continue; }
          let to = plug.resolve.length ? await resolvePlugin(path, from.path, from.ns, KINDS[kind], dir) : null, loader = type === undefined ? undefined : WITH[type];
          if (!to) {
            to = from.ns !== "file" && !R.isPath(path) && plug.load.some(h => h.ns !== "file") && /^[\w-]+:/.test(path) && plug.load.some(h => h.ns === path.slice(0, path.indexOf(":"))) ? { path: path.slice(path.indexOf(":") + 1), ns: path.slice(0, path.indexOf(":")) } : null;
            to ??= R.resolve(path, dir, RESOLVE_KIND[kind]);
          }
          if (!to) {
            const pkg = !R.isPath(path) && path[0] !== "#";
            if (tries && kind !== 1 && (kind !== 3 || tries === 2 || true) || kind === 4) { aim(n, i, -1, path); continue; }
            logs.push(unresolved(placed('Could not resolve: "' + path + '"' + (pkg ? '. Maybe you need to "bun install"?' : ""), n, offset, length), KINDS[kind], path));
            aim(n, i, -1, path);
          } else if (to.external !== undefined) aim(n, i, -1, to.external, to.builtin === true);
          else if (to.builtin) aim(n, i, -2, path, c.format === "esm");
          else if (to.disabled) aim(n, i, off(shown(to.disabled)));
          else if (kind === 4) aim(n, i, -1, to.path);
          else { const t = await load(to, loader, false); (from.to ??= [])[i] = t; aim(n, i, t); }
        } catch (e) {
          if (e?.missing) { logs.push(unresolved(placed('Could not resolve: "' + path + '"', n, offset, length), KINDS[kind], path)); continue; }
          if (e?.code === "ENOENT" || e?.code === "EISDIR") { logs.push(N.buildMessage(placed("Cannot read file \"" + (e.path ?? path) + "\": " + e.code, n, offset, length))); continue; }
          throw e;
        }
      }
    };
    const entries = [];
    if (c.splitting && c.format !== "esm") { logs.push(N.buildMessage('Code splitting is currently only supported when format is set to "esm"')); return { outputs: [], logs, ok: false }; }
    for (const e of roots) {
      let to = plug.resolve.length ? await resolvePlugin(e, "", "", "entry-point-build", c.cwd) : null;
      if (to?.external !== undefined) { logs.push(N.buildMessage('The entry point "' + e + '" cannot be marked as external')); continue; }
      if (!to) { const builtin = R.isPath(e) ? null : R.resolve(e, c.cwd, "import"), own = R.entry(R.isPath(e) ? e : "./" + e, c.cwd); to = own ?? (R.isPath(e) ? null : R.entry(e, c.cwd)); if (!to?.path && builtin && (builtin.builtin || builtin.external !== undefined && /^(bun|node)(:|$)/.test(builtin.external))) { logs.push(N.buildMessage('Cannot use "' + e + '" as an entry point: it resolves to a builtin module')); continue; } }
      if (!to?.path) { logs.push(N.buildMessage('Could not find the entry point "' + e + '"')); continue; }
      entries.push(to);
    }
    const named = c.root || (c.files && roots.every(e => c.files[e] !== undefined) ? "." : roots.length ? rootOf(roots) : ".");
    try { c.root = fs.realpathSync(named[0] === "/" ? named : join(c.cwd, named)); fs.readdirSync(c.root); }
    catch (e) { if (c.cli) { logs.push(N.buildMessage('could not open the root directory "' + named + '": ' + e.code)); return { outputs: [], logs, ok: false }; } if (c.root || !errors()) throw new Error(e.code + ": failed to open root directory: " + named); c.root = c.cwd; }
    const styles = [];
    if (!errors()) for (const e of entries) { try { const l = c.loader[extOf(e.path)] ?? LOADERS[extOf(e.path)]; if (isCss(l) && !plug.load.length) { styles.push([e, await sheet({ ...e, loader: l })]); continue; } await load(e, undefined, true); } catch (x) { if (x?.missing || x?.code === "ENOENT") logs.push(N.buildMessage('Could not find the entry point "' + e.path + '"')); else throw x; } }
    await drain();
    if (!errors()) for (const f of unfit) f();
    const say = () => { let last; for (const [text, file, offset, length, warning, note] of B.said(b)) { const m = offset < 0 ? { text } : placed(text, file, offset, length); if (note && last) { (last.notes ??= []).push(m); continue; } last = m; m.level = warning ? "warn" : "error"; logs.push(N.buildMessage(m, m.level)); } };
    if (errors() || B.said(b).length) { say(); if (errors()) return { outputs: [], logs, ok: false }; logs.length = plug.said.length; }
    {   // one file as two types
      const met = new Map();
      for (const w of list) if (w?.loader) { if (!met.has(w.pretty)) met.set(w.pretty, new Set()); met.get(w.pretty).add(w.type); }
      list.forEach((w, i) => { if (w?.type !== undefined && met.get(w.pretty).size > 1) { const k = WITH_NAME[w.type] ?? w.type; w.ending = " with { type: '" + k + "' }" + w.suffix; w.was = w.pretty; } });
      list.forEach((w, i) => { if (w?.ending) { w.pretty = w.pretty.slice(0, w.pretty.length - w.suffix.length) + w.ending; B.pretty(b, i, w.pretty); } });
    }
    const [ok, chunks, salt, facts] = B.link(b);
    say();
    if (!ok || errors()) return { outputs: [], logs, ok: false };
    // the names of chunks: from what is in them, and in those they load
    const marks = new RegExp(salt + "([PFIG])(\\d{6})", "g"), plan = chunks.map(([entry, text, files, how, loads]) => {
      const w = list[how ? entry : chunks[0][0]], template = how === 1 ? c.naming.entry ?? "[dir]/[name].[ext]" : c.naming.chunk ?? "[name]-[hash].[ext]";
      return { text: c.bytecode ? text.replace(/^\/\/ @bun( @bun-cjs)?\n/, "// @bun @bytecode$1\n") : text, template, from: w.ns === "file" ? w.path : join(c.cwd, baseOf(w.path)), loads: loads.filter((x, i) => i % 2) };
    });
    plan.forEach((p, i) => { const met = [i]; for (const m of met) for (const k of plan[m].loads) if (!met.includes(k)) met.push(k); p.hash = hashOf(met.length === 1 && chunks.length === 1 ? p.text.replace(assetMarks, (m, n) => assetNames[+n]) : chunks[i][2].map(f => list[f].path).join("\0") + "\0" + met.map(m => plan[m].text.replace(marks, "").replace(assetMarks, (m, n) => assetNames[+n]) + "\0" + plan[m].template).join("\0") + "\0" + c.publicPath); });
    for (const p of plan) p.name = naming(p.template, p.from, p.hash, "js");
    if (c.outfile !== undefined && plan.length === 1) plan[0].name = c.outfile;
    const same = new Map();
    plan.forEach((p, i) => { if (!same.has(p.name)) same.set(p.name, []); same.get(p.name).push(i); });
    if ([...same.values()].some(l => l.length > 1)) {
      let text = "Multiple files share the same output path\n";
      const kinds = {};
      for (const [name, l] of same) if (l.length > 1) { text += "  " + name + ":\n"; for (const i of l) { text += "    from input " + shown(list[chunks[i][0]].path) + "\n"; kinds[["asset", "entry", "chunk"][chunks[i][3]]] = plan[i].template; } }
      logs.push(N.buildMessage({ text, notes: ["entry", "chunk", "asset"].filter(k => kinds[k] !== undefined).map(k => ({ text: k + " naming is '" + kinds[k] + "'" + (kinds[k].includes("[hash]") ? "; these inputs produce identical content" : ", consider adding '[hash]' to make filenames unique") })) }));
      return { outputs: [], logs, ok: false };
    }
    const chunkOf = new Map(chunks.map((x, i) => [x[3] ? x[0] : -1 - i, i])), pathTo = (from, to) => { if (c.publicPath) return c.publicPath + to; const r = relative(dirOf("/" + from), "/" + to); return r[0] === "." ? r : "./" + r; };
    const sheetsOut = [];
    for (let i = 0; i < chunks.length; i++) {
      const [entry, , files, how] = chunks[i], w = list[entry], { name, hash } = plan[i], filled = t => t.replace(marks, (m, kind, n) => { const k = kind === "P" || kind === "I" ? +n : chunkOf.get(+n); return kind === "P" || kind === "F" ? pathTo(name, plan[k].name) : hashIn(plan[k].hash, /\[hash(\d+)\]/.exec(plan[k].template)?.[1]); }).replace(assetMarks, (m, n) => pathTo(name, assetNames[+n])), data = filled(plan[i].text);
      const own = how ? cssBelow(entry) : [];
      const o = { name, data, kind: how === 1 ? "entry-point" : "chunk", loader: how ? w.loader : "js", hash: hashIn(hash), type: MIME[".js"], entry, files, chunk: i, filled };
      if (!(w.sheet && plug.load.length)) outputs.push(o);
      if (own.length) { const sizes = [], raw = cssText(own, sizes), h = hashOf(raw.replace(assetMarks, (m, n) => assetNames[+n])), f = naming(c.naming.entry ?? "[dir]/[name].[ext]", w.ns === "file" ? w.path : join(c.cwd, baseOf(w.path)), h, "css"), t = raw.replace(assetMarks, (m, n) => pathTo(f, assetNames[+n])); o.css = f; if (!sheetsOut.some(x => x.name === f && x.data === t)) sheetsOut.push({ name: f, data: t, kind: "asset", loader: w.loader, hash: hashIn(h), type: MIME[".css"], sizes, of: i }); }
    }
    outputs.push(...sheetsOut);
    for (const [e, s] of styles) { const sizes = [], raw = cssText([s], sizes), h = hashOf(raw.replace(assetMarks, (m, n) => assetNames[+n])), name = c.outfile ?? naming(c.naming.entry ?? "[dir]/[name].[ext]", e.path, h, "css"); outputs.push({ name, data: raw.replace(assetMarks, (m, n) => pathTo(name, assetNames[+n])), kind: "asset", loader: "css", hash: hashIn(h), type: MIME[".css"], sizes, sheet: s }); }
    if (errors()) return { outputs: [], logs, ok: false };
    for (const a of assets.values()) outputs.push(a);
    let meta;
    if (c.metafile) {
      const outDir = c.outdir === undefined ? c.cwd : c.outdir[0] === "/" ? c.outdir : join(c.cwd, c.outdir), outPath = n => absMeta ? join(outDir, n) : "./" + n;
      const keyOf = w => absMeta && w.ns === "file" ? w.path + (w.ending ?? w.suffix) : w.pretty, sheetKey = s => absMeta && s.ns === "file" ? s.path + s.tail : s.pretty, typeOf = l => ["json", "toml", "text"].includes(l) ? { type: l } : undefined;
      const inputs = [], seen = new Set(), put = f => { if (!seen.has(f.path)) { seen.add(f.path); inputs.push(f); } };
      const putSheet = s => {
        if (seen.has(s)) return;
        seen.add(s);
        for (const l of s.links) if (l?.sheet) putSheet(l.sheet);
        for (const o of s.composed) putSheet(o);
        put({ path: sheetKey(s), bytes: s.size, format: "css", imports: [...s.imports.map((r, i) => ({ path: s.links[i]?.sheet ? sheetKey(s.links[i].sheet) : s.links[i]?.external ?? r.url, original: r.url, kind: "import-rule", external: !s.links[i]?.sheet })), ...s.urls.map((u, i) => ({ path: u.url, kind: "url-token", external: /^(https?:|\/\/|#|data:)/.test(u.url) }))] });
      };
      const order = list.map((w, i) => i).filter(i => i && (facts[3 * i] && (facts[3 * i + 1] || list[i].ns === "disabled" || list[i].sheet || list[i].asset !== undefined))).sort((a, b) => facts[3 * a] - facts[3 * b]), first = entries.map(e => list.findIndex(w => w?.entry && w.path === e.path && w.ns === (e.ns ?? "file"))).filter(i => i > 0);
      for (const [, s] of styles) putSheet(s);
      for (const i of [...first, ...order]) {
        const w = list[i], imports = [];
        if (seen.has(w)) continue;
        seen.add(w);
        if (w.sheet) { putSheet(w.sheet); continue; }
        let helper = false;
        recs[i].forEach(([kind, path], k) => {
          const [to, text] = aims[i][k] ?? [-1, path];
          if (to === 0) { helper = true; return; }
          if (to < 0) { if ((kind === 2 || kind === 4) && c.format !== "cjs" && c.target !== "bun") helper = true; imports.push({ path: text ?? path, kind: KINDS[kind], original: path, external: true }); return; }
          const t = list[to], own = c.splitting && (kind === 3 || kind === 2) ? chunkOf.get(to) : undefined, apart = own !== undefined && (kind === 3 || chunks[own][3] === 2);
          imports.push({ path: apart ? outPath(plan[own].name) : keyOf(t), kind: KINDS[kind], original: path, entryPoint: apart ? keyOf(t) : undefined, external: apart, with: typeOf(t.loader) });
        });
        if (helper) imports.push({ path: "bun:wrap", kind: "import-statement" });
        put({ path: keyOf(w), bytes: w.size, imports, format: SCRIPT[w.loader] ? [undefined, "esm", "cjs"][facts[3 * i + 2]] : w.loader === "json" ? "json" : undefined });
      }
      const all = outputs.map(o => {
        const m = { path: outPath(o.name), bytes: Buffer.byteLength(o.data), inputs: [], imports: [], exports: [] };
        if (o.chunk !== undefined) {
          const [entry, text, files, how, loads, pieces, gives] = chunks[o.chunk], buf = Buffer.from(plan[o.chunk].text), moved = buf.length - Buffer.byteLength(text), sum = new Map();
          for (const f of c.splitting ? files : [...files, ...list.keys()].filter(f => f && (files.includes(f) || list[f].sheet && facts[3 * f])).sort((a, b) => facts[3 * a] - facts[3 * b])) sum.set(f, 0);
          for (let k = 0; k < pieces.length; k += 3) sum.set(pieces[k], (sum.get(pieces[k]) ?? 0) + Buffer.byteLength(o.filled(buf.subarray(pieces[k + 1] + moved, pieces[k + 2] + moved).toString())));
          for (const [f, n] of sum) if (f && (n || !c.splitting)) m.inputs.push([list[f].sheet ? sheetKey(list[f].sheet) : keyOf(list[f]), n]);
          for (let k = 0; k < loads.length; k += 2) m.imports.push({ path: outPath(plan[loads[k + 1]].name), kind: KINDS[loads[k]] });
          if (how) { m.exports = gives; m.entryPoint = keyOf(list[entry]); }
          if (o.css !== undefined) m.cssBundle = outPath(o.css);
        } else if (o.sizes) {
          for (const [s, , code] of o.sizes) m.inputs.push([sheetKey(s), Buffer.byteLength(code.replace(assetMarks, (m, n) => pathTo(o.name, assetNames[+n])))]);
          if (o.sheet) { m.entryPoint = sheetKey(o.sheet); m.exports = ["default", ...o.sheet.names.keys()].sort(); if (m.exports.length === 1) m.exports = ["default"]; } else { const [entry, , , how, , , gives] = chunks[o.of]; if (how) { m.exports = gives; m.entryPoint = list[entry].sheet ? sheetKey(list[entry].sheet) : keyOf(list[entry]); } }
        } else {
          const w = list.find(w => w?.asset !== undefined && w.path === o.source), s = absMeta ? o.source : shown(o.source);
          m.inputs.push([w ? keyOf(w) : s, m.bytes]);
        }
        return m;
      });
      meta = N.load("metafile")(N, G).json({ inputs, outputs: all });
    }
    return { outputs, logs, ok: true, meta, count: list.length - 1 - nothing.size + [...sheets.values()].filter(s => !list.some(w => w?.sheet === s)).length, list };
  } finally { B.close(b); }
}
// `--no-bundle`: each file is only translated
async function single(c) {
  const logs = [], outputs = [], minputs = [], moutputs = [], absMeta = c.absPaths?.includes("metafile"), shown = f => { const r = relative(c.cwd, f); return r === "" ? f : r; };
  const lines = configOf({ ...c, single: true }) + "marks=" + +(c.marks ?? !c.minify.whitespace) + "\ntrim=1\n";
  const files = c.entrypoints.map(e => join(e[0] === "/" ? e : c.cwd + "/" + e)), named = c.root || rootOf(c.entrypoints), root = join(named[0] === "/" ? named : c.cwd + "/" + named).replace(/(.)\/$/, "$1");
  for (let i = 0; i < files.length; i++) {
    const path = files[i], loader = c.loader[extOf(path)] ?? LOADERS[extOf(path)] ?? "file";
    let data, out, imports = [], exports = [];
    try { data = fs.readFileSync(path); } catch { logs.push(N.buildMessage('Could not find the entry point "' + c.entrypoints[i] + '"')); continue; }
    const text = data.toString("utf8").replace(/^\ufeff/, "");
    let ext = "js";
    if (SCRIPT[loader]) {
      const lang = (() => { let l = N.lang(dirOf(path)); if (c.production) l += "dev=0\n"; for (const k in c.jsx ?? {}) l += k + "=" + c.jsx[k] + "\n"; return l; })();
      const [rc, t, said] = N.pile(text, SCRIPT[loader], lang + lines);
      if (c.metafile) { const [, , , asked, given] = N.pile(text, SCRIPT[loader] | 16, lang + lines); imports = asked.filter(x => x[1] !== "bun:wrap").map(x => ({ path: x[1], kind: x[0], external: true })); exports = given; }
      const at = o => /[^\0-\x7f]/.test(text) ? Buffer.from(text).subarray(0, o).toString().length : o;
      for (const [m, o, n, ...notes] of said) { void notes; logs.push(N.buildMessage({ text: m, file: path, source: text, offset: at(o), length: n })); }
      if (rc) { if (!said.length) logs.push(N.buildMessage({ text: "Syntax Error", file: path, source: text, offset: 0, length: 0 })); continue; }
      out = t;
      if (c.target === "bun") out = "// @bun\n" + out;
      else {
        const used = [];
        out = out.replace(/^import \{ ([^}]*) \} from "bun:wrap";\n?|^import\{([^}]*)\}from"bun:wrap";?\n?/m, (m, a, b) => { used.push(...(a ?? b).split(",").map(x => x.trim())); return ""; });
        if (used.length) { const fn = "__helpers_" + hashOf(path).slice(0, 8), body = helpers().replace(/^export /gm, ""); out = (c.minify.whitespace ? "var{" + used.map(x => x.replace(" as ", ":")).join(",") + "}=" + fn + "();" : "var { " + used.map(x => x.replace(" as ", ": ")).join(", ") + " } = " + fn + "();\n") + out.replace(/\n*$/, "\n") + "function " + fn + "() {\n" + body + "\nreturn { " + used.map(x => x.split(" as ")[0]).join(", ") + " };\n}\n"; }
      }
    } else if (isCss(loader)) {
      const s = new (CSS().Sheet)(path, shown(path), text, false);
      for (const e of s.errors) logs.push(N.buildMessage({ text: e.text, file: path, source: text, offset: e.offset, length: e.length }));
      const [rc, t] = B.css(text.replace(/\/\*(?!!)[^]*?\*\//g, " "), !!(c.minify.whitespace || c.minify.syntax));
      imports = s.imports.map(x => ({ path: x.url, kind: "import-rule", external: true }));
      if (rc) { if (!s.errors.length) logs.push(N.buildMessage({ text: rc === 2 ? "This style sheet needs more of CSS than is supported yet" : "Invalid CSS syntax", file: path, source: text, offset: 0, length: 0 })); continue; }
      out = t;
      ext = "css";
    } else if (loader === "json" || loader === "jsonc") out = "export default " + JSON.stringify(JSON.parse(N.plainJson(text)), null, 2) + ";\n";
    else if (loader === "text") out = "export default " + JSON.stringify(text) + ";\n";
    else if (loader === "dataurl") out = "export default " + JSON.stringify(CSS().shortest(guess(path, data), data)) + ";\n";
    else if (loader === "base64") out = "export default " + JSON.stringify(data.toString("base64")) + ";\n";
    else if (loader === "empty") out = "";
    else if (loader === "binary") { const q = JSON.stringify(data.toString("base64")); out = c.target === "bun" ? "export default Uint8Array.fromBase64(" + q + ");\n" : "export default ((base64) => {\n  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(base64);\n  var text = atob(base64), bytes = new Uint8Array(text.length);\n  for (var i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);\n  return bytes;\n})(" + q + ");\n"; }
    else if (loader === "toml" || loader === "yaml" || loader === "json5" || loader === "xml") { const v = { toml: G.Bun.TOML, yaml: G.Bun.YAML, json5: G.Bun.JSON5, xml: G.Bun.XML }[loader].parse(text); out = "export default " + JSON.stringify(v, null, 2) + ";\n"; }
    else { out = data; ext = extOf(path).slice(1); }
    if (typeof out === "string" && ext === "js") out = (c.banner ? c.banner + "\n" : "") + out + (c.footer ? c.footer + "\n" : "");
    const dir = relative(root, dirOf(path)), stem = baseOf(path).replace(/\.[^.]*$/, "");
    const name = c.outfile ?? (c.naming.entry ?? "[dir]/[name].[ext]").replace(/\[(dir|name|hash|ext|target)(\d*)\]/g, (m, k, n) => n && k !== "hash" ? m : ({ dir: dir || ".", name: stem, hash: hashIn(contentHash(out), n || undefined), ext, target: c.target })[k]).replace(/^\.\//, "").replace(/\/\.\//g, "/");
    outputs.push({ name, data: out, kind: "chunk", loader, hash: hashIn(contentHash(out)), type: MIME["." + ext] });
    if (c.metafile) { const k = absMeta ? path : shown(path), n = Buffer.byteLength(out); minputs.push({ path: k, bytes: data.length, imports: [], bare: true }); moutputs.push({ path: absMeta ? join(c.outdir === undefined ? c.cwd : c.outdir[0] === "/" ? c.outdir : join(c.cwd, c.outdir), name) : "./" + name, bytes: n, inputs: [[k, n]], imports, exports, entryPoint: k }); }
  }
  const meta = c.metafile ? N.load("metafile")(N, G).json({ inputs: minputs, outputs: moutputs }) : undefined;
  return { outputs, meta, logs, ok: !logs.some(m => m.level === "error"), count: files.length };
}
const artifacts = (c, r) => r.outputs.map(x => {
  const path = c.outdir !== undefined ? join(c.outdir[0] === "/" ? c.outdir : c.cwd + "/" + c.outdir, x.name) : x.as ?? "./" + x.name;
  if (c.outdir !== undefined) { fs.mkdirSync(dirOf(path), { recursive: true }); fs.writeFileSync(path, x.data); }
  return new BuildArtifact(key, { ...x, path, written: c.outdir !== undefined });
});

function build(config) {
  const c = read(config);
  return (async () => {
    const plug = new Plugins();
    let result, fault;
    try {
      await plug.setup(c.plugins, config);
      if (plug.said.some(m => m.level === "error")) fault = new AggregateError(plug.said, "Bundle failed");
      else {
        const r = await bundle(c, plug);
        if (r.ok && r.meta !== undefined) for (const [name, kind, loader] of [[c.metafileJson, "metafile-json", "json"], [c.metafileMarkdown, "metafile-markdown", "file"]]) if (name !== undefined) r.outputs.push({ name, as: name, kind, loader, data: kind === "metafile-json" ? r.meta : N.load("metafile")(N, G).markdown(r.meta), type: loader === "json" ? MIME[".json"] : "text/markdown", hash: null });
        result = { outputs: r.ok ? artifacts(c, r) : [], success: r.ok, logs: r.logs };
        if (r.ok && r.meta !== undefined) { const set = value => N.define(result, "metafile", { value, writable: true, configurable: true, enumerable: true }), self = result; N.define(self, "metafile", { get() { const value = JSON.parse(r.meta); N.define(self, "metafile", { value, writable: true, configurable: true, enumerable: true }); return value; }, set, configurable: true, enumerable: true }); }
        if (!r.ok && c.throw) fault = new AggregateError(r.logs, "Bundle failed");
      }
    } catch (e) { if (!plug.end.length && !plug.done.length) throw e; fault = e; result = undefined; }
    if (plug.end.length) {
      const got = result ?? { outputs: [], success: false, logs: isObj(fault) && Array.isArray(fault.errors) ? fault.errors : [fault] };
      let fresh = false;
      const note = r => { if (!isObj(r)) return; for (const m of Array.isArray(r.errors) ? r.errors : []) { got.logs.push(given(m, "error")); got.success = false; fresh = true; } for (const m of Array.isArray(r.warnings) ? r.warnings : []) got.logs.push(given(m, "warn")); };
      const all = [];
      for (const f of plug.end) { try { const x = f(got); if (x instanceof Promise) all.push(x.then(note)); else note(x); } catch (e) { all.push(Promise.reject(e)); } }
      await Promise.all(all);
      if (fresh && c.throw) fault = new AggregateError(got.logs, "Bundle failed");
    }
    for (const f of plug.done) setTimeout(() => f(), 0);
    if (fault) throw fault;
    return result;
  })();
}

// ---- `bun build`
const USAGE = "error: Missing entrypoints. What would you like to bundle?\n\nUsage:\n  $ bun build <entrypoint> [...<entrypoints>] [...flags]  \n\nTo see full documentation:\n  $ bun build --help\n";
const sized = n => n < 512 ? n + " bytes" : n < 1e6 ? (n / 1000).toFixed(2) + " KB" : (n / 1e6).toFixed(2) + " MB";
const WORDS = { "--outdir": 1, "--outfile": 1, "--target": 1, "--format": 1, "--external": 2, "-e": 2, "--packages": 1, "--define": 2, "-d": 2, "--loader": 2, "-l": 2, "--sourcemap": 3, "--entry-naming": 1, "--chunk-naming": 1, "--asset-naming": 1, "--root": 1, "--banner": 1, "--footer": 1, "--public-path": 1, "--conditions": 2, "--drop": 2, "--drop-labels": 2, "--env": 1, "--main-fields": 2, "--metafile": 3, "--metafile-md": 3, "--abs-paths": 1, "--jsx-runtime": 1, "--jsx-factory": 1, "--jsx-fragment": 1, "--jsx-import-source": 1, "--legal-comments": 1, "--tree-shaking": 1, "--feature": 2, "--global-name": 1, "--tsconfig-override": 1, "--tsconfig-raw": 1, "--line-limit": 1, "--min-chunk-size": 1, "--extension-order": 2, "--cwd": 1, "--config": 3, "--env-file": 2, "--allow-unresolved": 2, "--bytecode-depth": 1 };
const fail = m => { process.stderr.write(m.endsWith("\n") ? m : m + "\n"); process.exitCode = 1; };
async function cli(argv) {
  const o = {}, entry = [], list = {}, started = Date.now();
  for (let i = 0; i < argv.length; i++) {
    let s = argv[i], v;
    if (s[0] !== "-" || s === "-") { entry.push(s); continue; }
    const at = s.indexOf("=");
    if (at > 0) { v = s.slice(at + 1); s = s.slice(0, at); }
    const how = WORDS[s];
    if (!how) { o[s] = v ?? true; continue; }
    if (v === undefined && how !== 3) { if (i + 1 >= argv.length) return fail("error: The argument '" + s + "' requires a value but none was supplied."); v = argv[++i]; }
    if (how === 2) (list[s] ??= []).push(v); else o[s] = v ?? true;
  }
  if (o["--cwd"]) process.chdir(o["--cwd"]);
  if (!entry.length) { process.stderr.write("bun build v" + G.Bun.version + " (" + G.Bun.revision.slice(0, 9) + ")\n"); return fail(USAGE); }
  if (o["--compile"]) return fail("error: cxbun cannot make executables yet: --compile is not ported");
  const few = (k, l, what) => { if (o[k] !== undefined && !l.includes(o[k])) { fail(what(o[k])); return true; } return false; };
  if (few("--target", ["browser", "bun", "node"], v => "error: Invalid target: \"" + v + "\". Must be one of: browser, node, bun")) return;
  if (few("--format", ["esm", "cjs", "iife"], v => "error: Invalid format - must be esm, cjs, or iife")) return;
  if (Number(o["--min-chunk-size"]) > 0 && !o["--splitting"]) return fail("error: --min-chunk-size requires --splitting");
  const prod = !!o["--production"], all = !!o["--minify"] || prod, c = {
    target: o["--target"] ?? (o["--bytecode"] ? "bun" : "browser"), format: o["--format"] ?? (o["--bytecode"] ? "cjs" : "esm"), bytecode: !!o["--bytecode"], external: [...list["--external"] ?? [], ...list["-e"] ?? []].flatMap(x => x.split(",")), packages: o["--packages"] ?? "bundle",
    minify: { whitespace: all || !!o["--minify-whitespace"], syntax: all || !!o["--minify-syntax"] || !!o["--minify-restructure"], restructure: !!o["--minify-restructure"], identifiers: all || !!o["--minify-identifiers"], keepNames: !!o["--keep-names"] }, naming: { entry: o["--entry-naming"], chunk: o["--chunk-naming"], asset: o["--asset-naming"] },
    define: {}, loader: {}, conditions: (list["--conditions"] ?? []).flatMap(x => x.split(",")), root: o["--root"], banner: o["--banner"] ?? "", footer: o["--footer"] ?? "", publicPath: o["--public-path"] ?? "", env: o["--env"] ?? "disable", drop: list["--drop"] ?? [], dropLabels: (list["--drop-labels"] ?? []).flatMap(x => x.split(",")), features: list["--feature"] ?? [], splitting: !!o["--splitting"], modulePreload: !o["--no-module-preload"], splitRequire: !o["--no-split-require"],
    sourcemap: o["--sourcemap"] === true ? "linked" : o["--sourcemap"] ?? "none", treeShaking: o["--tree-shaking"] !== "false", ignoreMarks: !!o["--ignore-dce-annotations"], marks: o["--emit-dce-annotations"] ? true : undefined, mainFields: list["--main-fields"]?.flatMap(x => x.split(",")), cwd: process.cwd(), entrypoints: entry, plugins: [], cli: true, production: prod, nodeEnv: prod ? "production" : undefined, metafile: o["--metafile"] !== undefined || o["--metafile-md"] !== undefined, absPaths: (o["--abs-paths"] ?? "").split(",").filter(x => x),
  };
  for (const k of ["entry", "chunk", "asset"]) { let bad = false; closed("--" + k + "-naming", c.naming[k], m => { bad = true; fail("error: " + m); }); if (bad) return; }
  for (const x of c.absPaths) if (!["code", "log", "metafile"].includes(x)) return fail('error: --abs-paths can only contain "code", "log", "metafile"');
  for (const d of [...list["--define"] ?? [], ...list["-d"] ?? []]) { const m = /^([^=:]+)[=:]([^]*)$/.exec(d); if (!m) return fail("error: define must be key=value"); c.define[m[1]] = m[2]; }
  for (const d of [...list["--loader"] ?? [], ...list["-l"] ?? []]) for (const x of d.split(",")) { const m = /^(\.[^:]*):(.+)$/.exec(x) ?? /^():(.+)$/.exec(x); if (!m) return fail("error: loader must be .ext:name"); c.loader[m[1]] = m[2]; }
  const j = c.jsx = {};
  if (o["--jsx-runtime"]) j.jsx = o["--jsx-runtime"]; if (o["--jsx-factory"]) j.factory = o["--jsx-factory"]; if (o["--jsx-fragment"]) j.fragment = o["--jsx-fragment"]; if (o["--jsx-import-source"]) j.source = o["--jsx-import-source"];
  let out = o["--outdir"];
  if (o["--outfile"]) { const f = o["--outfile"]; if (entry.length > 1) return fail("error: Must use --outdir when specifying more than one entry point."); out = f.includes("/") ? dirOf(f) : "."; c.outfile = baseOf(f); }
  const toFile = out !== undefined;
  if (!toFile && entry.length > 1) return fail("error: Must use --outdir when specifying more than one entry point.");
  c.outdir = toFile ? out : undefined;
  let r;
  try { r = await (o["--no-bundle"] ? single(c) : bundle(c, new Plugins())); } catch (e) { return fail(e?.message === undefined ? String(e) : N.inspect(e)); }
  const show = m => process.stderr.write(N.inspect(m).replace(/\n*$/, "\n"));
  r.logs.forEach((m, i) => { if (m.level === "error" && i) process.stderr.write("\n"); if (m.level === "error") show(m); });
  if (!r.ok) { process.exitCode = 1; return; }
  if (!toFile && r.outputs.length > 1) { fail("error: cannot write multiple output files without an output directory"); return; }
  if (r.meta !== undefined) for (const [k, name] of [["--metafile", "meta.json"], ["--metafile-md", "meta.md"]]) {
    if (o[k] === undefined) continue;
    const f = o[k] === true || o[k] === "" ? name : o[k];
    try { fs.writeFileSync(f, k === "--metafile" ? r.meta : N.load("metafile")(N, G).markdown(r.meta)); } catch (e) { return fail("error: " + e.code + ": could not open " + k.slice(2) + " " + JSON.stringify(f)); }
  }
  if (!toFile) process.stdout.write(r.outputs[0].data);
  else {
    artifacts(c, r);
    const rows = r.outputs.map(x => [x.name, sized(Buffer.byteLength(x.data)), { "entry-point": "(entry point)", asset: "(asset)", chunk: "(chunk)", sourcemap: "(source map)" }[x.kind]]), w = Math.max(...rows.map(x => x[0].length)), z = Math.max(...rows.map(x => x[1].length));
    process.stdout.write((o["--no-bundle"] ? "Transpiled file in " : "Bundled " + r.count + " module" + (r.count === 1 ? "" : "s") + " in ") + (Date.now() - started) + "ms\n\n" + rows.map(x => "  " + x[0].padEnd(w) + "  " + x[1].padEnd(z) + "  " + x[2] + "\n").join("") + "\n");
  }
  for (const m of r.logs) if (m.level !== "error") show(m);
}
return { build, cli, BuildArtifact };
