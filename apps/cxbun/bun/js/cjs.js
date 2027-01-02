// CommonJS as a program sees it: `module`, `require`, node:module, and the errors of a name that is not found.
// Finding and running files is in jsrun.cx: N.mods is its side of it.
const K = N.mods, O = Object, sys = N.sys, sep = sys.path(0, 4, "a", "b")[1];
const dirname = p => sys.path(0, 1, p), coded = (C, code, m) => { const e = new C(m); N.define(e, "code", { value: code, writable: true, configurable: true, enumerable: false }); return e; };
const str = (v, n) => { if (typeof v !== "string") throw N.codeError("ERR_INVALID_ARG_TYPE", n, "string", v); return v; };
const at = p => p === undefined || p === null ? undefined : p.filename ?? (p.id === "." ? undefined : p.id);

// ---- what is not found
const secret = {};
class ResolveMessage extends Error {
  constructor(k, spec, from, kind) {
    if (k !== secret) throw coded(TypeError, "ERR_ILLEGAL_CONSTRUCTOR", "Illegal constructor");
    const file = spec === "" || /^[./]|^[a-z]:[\\/]/i.test(spec), req = kind !== "import-statement";
    super(req ? "Cannot find module '" + spec + "'\nRequire stack:\n- " + from : "Cannot find " + (file ? "module" : "package") + " '" + spec + "' imported from " + from);
    const own = { name: "ResolveMessage", code: req ? "MODULE_NOT_FOUND" : "ERR_MODULE_NOT_FOUND", specifier: spec, referrer: from, importKind: kind, level: "error", requireStack: req ? [from] : undefined };
    for (const n of Object.keys(own)) N.define(this, n, { value: own[n], writable: true, configurable: true, enumerable: false });
    N.unfound.set(this, "Cannot find " + (file ? "module" : "package") + " '" + spec + "' from '" + from + "'");
  }
  get [Symbol.toStringTag]() { return "ResolveMessage"; }
}
N.missing = (spec, from, kind) => new ResolveMessage(secret, spec, from, kind);

// ---- where names are looked for
const ups = dir => { const out = []; for (let d = sys.path(0, 4, dir); ; d = dirname(d)) { if (!/[\\/]node_modules$/.test(d)) out.push(/[\\/]$/.test(d) ? d + "node_modules" : d + sep + "node_modules"); if (d === dirname(d)) return out; } };
const near = s => s === "." || s === ".." || s.startsWith("./") || s.startsWith("../");
const lookups = (s, from) => N.isBuiltin(s) ? null : near(s) ? [dirname(from)] : ups(dirname(from));
// the file of a name: o.paths are the places to look in instead
function find(s, from, o) {
  if (N.isBuiltin(s)) return s;
  const list = o?.paths;
  if (list !== undefined) {
    if (!Array.isArray(list)) throw N.codeError("ERR_INVALID_ARG_VALUE", "options.paths", list);
    for (let i = 0; i < list.length; i++) { str(list[i], "paths[" + i + "]"); const f = K.find(sys.path(0, 4, list[i], "x"), s); if (f) return f; }
  } else { const f = K.find(from, s); if (f) return f; }
  throw N.missing(s, from, "require-resolve");
}

// ---- node:module
const run = (m, text, file) => { K.run(text, file, m, m[FOR] ??= requireFor(file, m), m[GRAPH]); };
const FOR = Symbol("require"), GRAPH = Symbol("graph");    // GRAPH: the Bun.ModuleGraph a module is of
const mains = new WeakMap(), caches = new WeakMap();
N.tooSlow = path => coded(TypeError, "ERR_REQUIRE_ASYNC_MODULE", "require() async module \"" + path + "\" is unsupported. use \"await import()\" instead.");
N.graphGone = () => N.coded(Error, "ERR_INVALID_STATE", "ModuleGraph has been disposed");
function Module(id = "", parent) {
  if (!new.target) return new Module(id, parent);
  this.exports = {};
  const hide = (k, v) => N.define(this, k, { value: v, writable: true, configurable: true, enumerable: false });
  hide("id", id); hide("path", dirname(id)); hide("filename", null); hide("loaded", false); hide("parent", parent); hide("children", []);
  hide(GRAPH, parent?.[GRAPH] ?? K.caller());
  let paths;
  N.define(this, "paths", { get() { return paths ??= ups(this.path); }, set(v) { paths = v; }, configurable: true, enumerable: false });
}
const proto = { require(id) { str(id, "id"); if (id === "") throw N.codeError("ERR_INVALID_ARG_VALUE", "id", id, "must be a non-empty string"); return Module._load === load ? load(id, this, false) : Module._load(id, this, false); },
  _compile(content, filename) { run(this, String(content), String(filename)); } };
O.assign(Module.prototype, proto);
const ext = f => { const b = f.slice(f.lastIndexOf(sep) + 1), i = b.lastIndexOf("."); return i <= 0 ? ".js" : b.slice(i); };
const plain = (m, f) => { const t = K.text(f); if (t === undefined) throw N.fsError?.("ENOENT", "open", f) ?? new Error("Cannot read file \"" + f + "\""); m._compile(t, f); };
const handlers = { ".js": plain, ".json": (m, f) => { m.exports = N.parseBytes(K.text(f)); }, ".node": (m, f) => process.dlopen(m, f), ".ts": (m, f) => plain(m, f), ".cts": (m, f) => plain(m, f), ".mjs": (m, f) => plain(m, f), ".mts": (m, f) => plain(m, f) };
const kept = { ...handlers };
let touched = false;    // somebody put a handler of its own in
const extensions = new Proxy(O.assign(O.create(null), handlers), { set(t, k, v) { t[k] = v; touched = O.keys(t).some(x => t[x] !== kept[x]); return true; }, defineProperty(t, k, d) { touched = true; return Reflect.defineProperty(t, k, d); }, deleteProperty(t, k) { delete t[k]; touched = O.keys(t).some(x => t[x] !== kept[x]); return true; } });
// Every file that has run, by its name. What is put in for a name is what a require of it gives.
const cacheOf = g => { if (!g) return cache; let c = caches.get(g); if (!c) caches.set(g, c = makeCache(g)); return c; };
const makeCache = g => new Proxy(O.create(null), {
  get: (t, k) => typeof k === "string" ? K.get(k, g) : undefined,
  set(t, k, v) { if (v === undefined || v === null) K.drop(String(k), g); else K.put(String(k), v, g); return true; },
  has: (t, k) => typeof k === "string" && K.names(g).includes(k),
  deleteProperty(t, k) { if (typeof k === "string") K.drop(k, g); return true; },
  ownKeys: () => K.names(g),
  getOwnPropertyDescriptor(t, k) { return typeof k === "string" && K.names(g).includes(k) ? { value: undefined, writable: false, configurable: true, enumerable: true } : undefined; },
  defineProperty(t, k, d) { K.put(String(k), d.value, g); return true; },
});
const cache = makeCache();
function load(id, parent, isMain) {
  const g = parent?.[GRAPH], from = at(parent) ?? "./x", named = Module._resolveFilename !== resolveFilename;
  if (!named && !touched) return K.load(from, id, parent, g);
  const f = named ? Module._resolveFilename(id, parent, isMain) : N.isBuiltin(id) ? id : K.find(from, id);
  if (!f || N.isBuiltin(f) || K.get(f, g) !== undefined) return K.load(from, f || id, parent, g);
  const h = extensions[ext(f)] ?? extensions[".js"];
  if (h === kept[ext(f)]) return K.load(from, f, parent, g);
  const m = new Module(f, parent);
  parent?.children?.push(m);
  m.filename = f;
  K.put(f, m, g);
  let ok = false;
  try { h(m, f); m.loaded = ok = true; } finally { if (!ok) K.drop(f, g); }

  return m.exports;
}
function resolveFilename(request, parent, isMain, options) { return find(str(request, "request"), at(parent) ?? "./x", options); }
function requireFor(from, mod) {
  const me = mod ?? N.hiddenModule(from);
  const require = function require(id) { return Module.prototype.require.call(me, id); };
  const resolve = function resolve(request, options) { str(request, "request"); return Module._resolveFilename === resolveFilename ? find(request, from, options) : Module._resolveFilename(request, me, false, options); };
  resolve.paths = function paths(request) { return lookups(str(request, "request"), from); };
  N.define(resolve, "paths", { value: resolve.paths, writable: true, configurable: true, enumerable: false });
  require.resolve = resolve;
  N.define(require, "cache", { value: cacheOf(me[GRAPH]), writable: true, configurable: true, enumerable: false });
  N.define(require, "extensions", { value: extensions, writable: true, configurable: true, enumerable: false });
  N.define(require, "main", { value: me[GRAPH] ? mains.get(me[GRAPH]) : K.main(), writable: true, configurable: true, enumerable: false });
  return require;
}
N.hiddenModule = from => { const m = new Module(from); m.filename = from; return m; };
N.requireFor = requireFor;
N.requireOf = m => m[FOR];
N.requireCache = () => cacheOf(K.caller());
N.cacheProxy = cache;
N.requireExtensions = () => extensions;
// the module of a file that is about to run
N.moduleFor = (path, parent, main, graph) => { const m = new Module(path, main ? null : parent); m[GRAPH] = graph; if (main && graph) mains.set(graph, m); if (!main) parent?.children?.push(m); if (main) N.define(m, "id", { value: ".", writable: true, configurable: true, enumerable: false }); m.filename = path; const r = m[FOR] = requireFor(path, m); m.require = function require(id) { return Module.prototype.require.call(m, id); }; N.define(m, FOR, { value: r, enumerable: false, writable: true }); if (main) N.define(r, "main", { value: m, writable: true, configurable: true, enumerable: false }); return m; };
// import.meta.resolve
N.metaResolve = (from, s) => {
  str(s, "specifier");
  if (N.isBuiltin(s)) return s.startsWith("node:") || s.startsWith("bun") ? s : "node:" + s;
  const url = N.builtin("url");
  if (near(s) || s[0] === "/") return url.pathToFileURL(K.find(from, s) ?? (s[0] === "/" ? s : sys.path(0, 4, dirname(from), s))).href;
  if (/^[a-z][a-z0-9+.-]+:/i.test(s)) return new URL(s).href;
  const f = K.find(from, s);
  if (!f) throw N.missing(s, from, "import-statement");
  return url.pathToFileURL(f).href;
};
const own = {
  Module, _load: load, _resolveFilename: resolveFilename, _cache: cache, _extensions: extensions, _pathCache: O.create(null), _debug() {}, _initPaths() {}, _preloadModules() {}, globalPaths: [],
  _findPath(request, paths) { for (const p of paths ?? []) { const f = K.find(sys.path(0, 4, p, "x"), sys.path(0, 4, p, request)); if (f) return f; } return false; },
  _nodeModulePaths: from => ups(str(from, "from")), _stat: f => sys.stat ? sys.stat(f) : -2,
  _resolveLookupPaths: (request, parent) => N.isBuiltin(request) ? null : near(request) ? [parent?.filename ? dirname(parent.filename) : "."] : [...parent?.paths ?? [], ...own.globalPaths],
  builtinModules: N.builtinNames(), isBuiltin: n => typeof n === "string" && N.isBuiltin(n),
  createRequire(f) {
    if (!arguments.length) throw coded(TypeError, "ERR_MISSING_ARGS", "createRequire() requires at least one argument");
    const s = f instanceof URL || typeof f === "string" && f.startsWith("file:") ? N.builtin("url").fileURLToPath(f) : f;
    if (typeof s !== "string" || !N.builtin("path").isAbsolute(s)) throw N.codeError("ERR_INVALID_ARG_VALUE", "filename", f, "must be a file URL object, file URL string, or absolute path string");
    return requireFor(s.endsWith("/") || s.endsWith(sep) ? s + "x" : s, null);
  },
  findSourceMap: () => undefined, SourceMap: class SourceMap { constructor(payload) { N.define(this, "payload", { value: payload, enumerable: false }); } findEntry() { return {}; } findOrigin() { return {}; } },
  syncBuiltinESMExports() {}, register() {}, runMain() {}, enableCompileCache: () => ({ status: 3 }), flushCompileCache() {}, getCompileCacheDir: () => undefined,
  constants: O.assign(O.create(null), { compileCacheStatus: O.assign(O.create(null), { FAILED: 0, ENABLED: 1, ALREADY_ENABLED: 2, DISABLED: 3 }) }),
  wrapper: ["(function(exports,require,module,__filename,__dirname){", "})"], wrap: s => "(function (exports, require, module, __filename, __dirname) { " + s + "\n});",
  findPackageJSON: () => undefined,
};
N.define(own, "findPackageJSON", { enumerable: false });
O.assign(Module, own);
return { Module, ResolveMessage };
