// bun:test: module mocks (mock.module, jest.mock, vi.mock and what goes with them).
// Loaded by js/mocks.js at the first use; N.T is described in js/test.js.
//
// A mocked module is an entry under the key of the module: the path of its file, "builtin:NAME" for a built-in module,
// "name:NAME" for a name that stands for no file. While entries exist, jr_require (jsrun.cx) asks N.mocked for every name
// that is imported or required.
// - A module that was not loaded when it was mocked gets a "view": an object that stands for its names and reads them
//   from the object the factory returned at each use. A view belongs to a generation (what one call of the factory
//   gave); the modules that imported it keep it when the mock ends.
// - A module that was loaded keeps the object of its names, because its importers read that object at each use: the
//   object becomes a proxy (N.mocks.veil) that answers the names the factory returned with their values at that moment
//   and the others as they were; it is itself again when the mock ends. Such an object is a "place".
const T = N.T, U = undefined, O = Object, K = N.mods, Q = N.mocks;
const M = T.part("mocks");
const isObject = v => (typeof v === "object" && v !== null) || typeof v === "function";
const isPromise = v => isObject(v) && N.cls(v) === 11;
const P = () => N.builtin("path");
const PARTS = "mockmodule,mocks,test,viutils,testmore,testctx,";
const callerFile = () => { const p = N.caller(PARTS); return typeof p === "string" && rooted(p) ? p : T.file ?? P().join(G.process.cwd(), "x"); };
const rooted = f => /^(?:\/|[A-Za-z]:[\\/])/.test(f);    // the full path of a file, on Windows with its drive
const bare = s => s.startsWith("node:") ? s.slice(5) : s;
const near = s => s === "." || s === ".." || s.startsWith("./") || s.startsWith("../");

const reg = new Map();        // key -> entry
const views = new WeakMap();  // a view or a place's object -> its entry's generation, or the place
let tokens = 0;

// ---- names
const needs = (api, m) => new TypeError(api + " requires " + m);
const plainSpec = spec => {
  if (!spec.startsWith("file:")) return spec;
  if (!spec.startsWith("file://")) return spec.slice(5);
  let f;
  try { f = N.builtin("url").fileURLToPath(spec); } catch { f = U; }
  if (typeof f !== "string" || f.includes("\0")) throw new TypeError("Invalid \"file:\" URL");
  return f;
};
const resolveFile = (spec, from) => { let f; try { f = N.resolve(from, spec); } catch { f = U; } return typeof f === "string" && rooted(f) ? f : U; };
const keyOf = (spec, from) => {
  spec = plainSpec(spec);
  if (N.isBuiltin(spec)) return "builtin:" + bare(spec);
  const f = resolveFile(spec, from);
  if (f !== U) return f;
  if (rooted(spec)) return spec;
  if (near(spec)) return P().resolve(P().dirname(from), spec);
  return "name:" + spec;
};
// what the plugins (js/plugin.js) make of a name, when there are any
const plugged = (spec, from) => {
  if (typeof N.plugged !== "function") return spec;
  let r;
  try { r = N.plugged(spec, from, false, U); }
  catch (e) { if (e instanceof TypeError && /onResolve\(\) expects "path"/.test(e.message)) throw new TypeError("Expected \"path\" to be a string in onResolve plugin"); throw e; }
  return typeof r === "string" ? r : spec;
};
const checked = (api, spec) => {
  if (typeof spec !== "string" || spec === "") throw needs(api, "a module name string");
  if (spec.includes("\0")) throw needs(api, "a module name without null bytes");
};
const isBuiltinKey = k => k.startsWith("builtin:");
const isFileKey = rooted;
// the objects that hold the names of a loaded module, under every name it is loaded by
const recordsOf = key => {
  const out = [];
  if (isBuiltinKey(key)) { for (const k of [key, "builtin:node:" + key.slice(8)]) { const r = Q.rec(k); if (r !== U) out.push(r); } }
  else if (isFileKey(key)) { const r = Q.rec(key); if (r !== U && r[2] === 2) out.push(r); }
  return out;
};

// ---- the original
const load = (en, f) => { const r = reg.get(en.key) ?? en; r.bypass++; try { return f(); } finally { r.bypass--; } };    // the loader is not given the mock meanwhile
// The names of an ES module that is mocked where it is, with the values from before the mock: the mock writes to the
// module's variables, so the original is given as an object of its own.
const apart = (names, p) => {
  if (p !== U && p.orig !== U) return p.orig;
  const o = O.create(null);
  for (const k of O.keys(names)) o[k] = names[k];
  if (p !== U) { for (const [k, was] of p.pokes) o[k] = was; p.orig = o; }
  O.defineProperty(o, Symbol.toStringTag, { value: "Module", writable: false, enumerable: false, configurable: false });
  return o;
};
const realNames = en => {
  for (const p of en.places) return p.module === U && !isBuiltinKey(en.key) ? apart(p.real, p) : p.real;
  const key = en.key;
  if (isBuiltinKey(key)) return load(en, () => K.bring("node:" + key.slice(8)));
  if (isFileKey(key) && (Q.rec(key) !== U || resolveFile(key, key) !== U)) {
    const r = Q.rec(key), names = load(en, () => K.bring(key));
    return r !== U && r[2] === 2 && r[1] === U && en.gen !== U && en.gen.view === U && !views.has(names) ? apart(names, U) : names;
  }
  throw N.missing(en.spec, en.from, "import-statement");
};
// what require() of the original gives
const realExports = en => {
  const key = en.key;
  if (isBuiltinKey(key)) return N.builtin(key.slice(8));
  const names = realNames(en), r = Q.rec(key);
  if (r !== U && r[1] !== U) { for (const p of en.places) if (p.module === r[1]) return p.exports; return r[1].exports; }
  return names;
};
const isCommon = en => { if (isBuiltinKey(en.key)) return true; realNames(en); const r = Q.rec(en.key); return r !== U && r[1] !== U; };

// ---- the factory
const noObject = () => new TypeError("mock(module, fn) requires a function that returns an object");
const importOriginalOf = en => function importOriginal() { try { return Promise.resolve(realNames(en)); } catch (e) { return Promise.reject(e); } };
// the file in __mocks__ that stands for a module, or nothing
const manualOf = en => {
  const key = en.key;
  let dir, name;
  if (isFileKey(key) && !/[\\/]node_modules[\\/]/.test(key)) { dir = P().join(P().dirname(key), "__mocks__"); name = P().basename(key); }
  else { dir = P().join(G.process.cwd(), "__mocks__"); name = isBuiltinKey(key) ? key.slice(8) : plainSpec(en.spec); }
  let f = resolveFile("./" + name, P().join(dir, "x"));
  if (f === U && isFileKey(key)) { const b = P().basename(key), dot = b.lastIndexOf("."); if (dot > 0) f = resolveFile("./" + b.slice(0, dot), P().join(dir, "x")); }
  return f !== U && f.startsWith(dir) ? f : U;
};
const automatic = (en, noManual) => () => {
  const spy = isObject(en.options) && !!en.options.spy;
  if (!spy && !noManual) {
    const f = manualOf(en);
    if (f !== U) { const names = K.bring(f), r = Q.rec(f); en.loose = true; if (r !== U && r[1] !== U) { en.common = true; return r[1].exports; } return names; }
  }
  // The objects of the original are shared with the whole program, so its spies are made on copies.
  const alone = true;
  if (isCommon(en)) { en.common = true; return M.mockObject(realExports(en), spy, alone); }
  const names = realNames(en), out = {};
  for (const k of O.keys(names)) out[k] = M.mockObject({ v: names[k] }, spy, alone).v;
  return out;
};
// what a factory returned, as the exports
const accept = v => {
  if (!isObject(v)) throw noObject();
  const g = views.get(v);
  if (g !== U && g.en !== U && g.E !== U) return g.E;    // the view of a mock: its exports
  return v;
};
// Calls the factory. The answer is what it returned, or a promise of that which has not settled.
const asksOriginal = /\b(?:importActual|requireActual)\s*(?:<[^()]*>)?\s*\(\s*(["'`])([^"'`\\]+)\1\s*\)/g;
const callFactory = en => {
  // A factory whose text asks for the original of this module by name finds it loaded, as the loader of Bun has it
  // ready before the factory runs.
  let text = "";
  try { text = Function.prototype.toString.call(en.factory); } catch { text = ""; }
  if (text.includes("Actual")) {
    for (const m of text.matchAll(asksOriginal)) { if (m[2] !== en.spec) continue; try { realNames(en); } catch { /* the factory gets the error when it asks */ } break; }
  }
  let r;
  try { r = en.factory(importOriginalOf(en)); }
  catch (e) {
    if (e instanceof ReferenceError && /^Cannot access '.*' before initialization\.$/.test(e.message)) e.message += "\nnote: vi.mock() and jest.mock() are hoisted above the file's imports and top-level variables, so a factory can't use them. Declare what it needs with vi.hoisted().";
    throw e;
  }
  if (!isPromise(r)) return r;
  const [state, value] = N.promiseState(r);
  if (state === 0) return r;
  if (state === 2) { r.catch(() => {}); throw value; }
  return value;
};
const readAll = E => { const out = {}; for (const k of O.keys(E)) out[k] = E[k]; return out; };

// ---- a loaded module is mocked where it is
const unpoke = en => { for (const p of en.places) { for (const [k, was] of p.pokes) Q.poke(p.real, k, was); p.pokes.length = 0; p.orig = U; } };
const unveil = en => {
  unpoke(en);
  for (const p of en.places) { if (p.module !== U) p.module.exports = p.exports; views.delete(p.names); Q.unveil(p.names, p.real); }
  en.places.length = 0;
};
const placeHandler = place => ({
  get(t, k) { if (typeof k === "symbol") return k === Symbol.toStringTag ? "Module" : U; return O.hasOwn(place.snap, k) ? place.snap[k] : place.real[k]; },
  has(t, k) { return typeof k === "symbol" ? k === Symbol.toStringTag : O.hasOwn(place.real, k); },
  ownKeys() { return [...O.keys(place.real), Symbol.toStringTag]; },
  getOwnPropertyDescriptor(t, k) {
    if (typeof k === "symbol") return k === Symbol.toStringTag ? { value: "Module", writable: false, enumerable: false, configurable: false } : U;
    if (!O.hasOwn(place.real, k)) return U;
    return { value: O.hasOwn(place.snap, k) ? place.snap[k] : place.real[k], writable: true, enumerable: true, configurable: true };
  },
  set(t, k, v, r) { if (r === place.names || !isObject(r)) return false; O.defineProperty(r, k, { value: v, writable: true, enumerable: true, configurable: true }); return true; },
  defineProperty() { return false; },
  deleteProperty(t, k) { return typeof k !== "symbol" && !O.hasOwn(place.real, k); },
  getPrototypeOf() { return null; },
  setPrototypeOf(t, p) { return p === null; },
  isExtensible() { return true; },
});
// The exports E are there: every loaded object of the module's names answers them. Nothing changes if reading E throws.
const install = (en, E) => {
  const g = en.gen, inPlace = g.view === U, recs = inPlace ? recordsOf(en.key).filter(r => !views.has(r[0])) : [];
  const values = en.places.length > 0 || recs.length > 0 ? readAll(E) : U;
  for (const r of recs) {
    const place = { en: U, names: r[0], real: U, snap: {}, module: isBuiltinKey(en.key) ? U : r[1], exports: U, pokes: [] };
    place.real = Q.veil(place.names, placeHandler(place));
    if (place.real === U) continue;
    views.set(place.names, place);
    place.owner = en;
    if (place.module !== U) place.exports = place.module.exports;
    en.places.push(place);
  }
  unpoke(en);
  g.E = E; g.waiting = U;
  for (const p of en.places) {
    const snap = {};
    for (const k of O.keys(values)) if (O.hasOwn(p.real, k)) snap[k] = values[k];
    if (p.module !== U) { p.module.exports = E; if (!O.hasOwn(values, "default") && O.hasOwn(p.real, "default")) snap.default = E; }
    p.snap = snap;
    // The variables themselves take the values: the code of the module reads them so, and so does every other name
    // that stands for the same variable, in this module or in another.
    if (p.module === U && !isBuiltinKey(en.key)) for (const k of O.keys(snap)) p.pokes.push([k, Q.poke(p.real, k, snap[k])]);
  }
};

// ---- views
const message = (en, k) => "No \"" + k + "\" export is defined on the mock of \"" + en.spec + "\". Did you forget to return it from the " + en.api + "() factory?\nTo keep the exports of the original module, spread them:\n\n" + en.api + "(\"" + en.spec + "\", async importOriginal => ({\n  ...(await importOriginal()),\n}));\n";
const quiet = new Set(["then", "__esModule", "toJSON"]);
const fromProgram = () => { const p = N.caller("mockmodule,"); return typeof p === "string" && p[0] !== ":"; };
const realOrNothing = en => { try { return realNames(en); } catch { return O.create(null); } };
const newGen = en => ({ en, E: U, view: U, waiting: U, running: false, blocked: 0, gone: false, real: U, strict: false, common: false });
// the exports a generation reads: the factory is called when they are first needed
const exportsOf = g => {
  const en = g.en;
  if (g.E !== U) return g.E;
  if (g.gone) return g.real ??= realOrNothing(en);
  if (g.waiting !== U) {    // somebody needs the exports before the promise of the factory has settled
    let v;
    g.blocked++;
    try { v = accept(N.wait(g.waiting)); } finally { g.blocked--; }
    if (g.E === U) { g.strict = en.strict && !en.loose; g.common = en.common; if (en.gen === g && !g.gone) install(en, v); else g.E = v; }
    return g.E;
  }
  if (g.running) throw new Error("the factory of the mock of \"" + en.spec + "\" reads the mock itself");
  g.running = true;
  let r;
  try { r = callFactory(en); } finally { g.running = false; }
  if (isPromise(r)) { g.waiting = r; g.blocked++; try { r = N.wait(r); } finally { g.waiting = U; g.blocked--; } }
  r = accept(r);
  g.strict = en.strict && !en.loose; g.common = en.common;
  if (en.gen === g) install(en, r); else g.E = r;
  return g.E;
};
const has = (E, k) => O.hasOwn(E, k);
const viewHandler = g => {
  const mock = () => !(g.gone && g.E === U);    // else the view reads the original
  return {
    get(t, k, r) {
      if (typeof k === "symbol") return k === Symbol.toStringTag ? "Module" : U;
      const E = exportsOf(g);
      if (has(E, k)) return E[k];
      if (!mock()) return U;
      if (k === "default" && g.common) return E;
      // r is nothing when a module that exports the name again is asked (jx_forward): that is undefined, as for the library
      if (g.strict && r !== U && !quiet.has(k) && fromProgram()) throw new Error(message(g.en, k));
      return U;
    },
    has(t, k) { return typeof k === "symbol" ? k === Symbol.toStringTag : has(exportsOf(g), k); },
    ownKeys() { const keys = O.keys(exportsOf(g)); keys.push(Symbol.toStringTag); return keys; },
    getOwnPropertyDescriptor(t, k) {
      if (typeof k === "symbol") return k === Symbol.toStringTag ? { value: "Module", writable: false, enumerable: false, configurable: false } : U;
      const E = exportsOf(g), d = O.getOwnPropertyDescriptor(E, k);
      if (d === U) return U;
      if (!("value" in d)) return { get: () => E[k], set: U, enumerable: d.enumerable, configurable: true };    // listing the names calls no getter
      return { value: d.value, writable: true, enumerable: d.enumerable, configurable: true };
    },
    set(t, k, v, r) {
      if (r !== g.view) { if (!isObject(r)) return false; O.defineProperty(r, k, { value: v, writable: true, enumerable: true, configurable: true }); return true; }
      if (!mock() || typeof k === "symbol") return false;
      exportsOf(g)[k] = v;
      return true;
    },
    defineProperty(t, k, d) { if (!mock() || typeof k === "symbol") return false; O.defineProperty(exportsOf(g), k, d); return true; },
    deleteProperty(t, k) { if (!mock() || typeof k === "symbol") return false; return delete exportsOf(g)[k]; },
    getPrototypeOf() { return null; },
    setPrototypeOf(t, p) { return p === null; },
    isExtensible() { return true; },
  };
};
// what an importer gets: the loaded module's own object, or the view of the generation
const viewOf = en => {
  const g = en.gen;
  for (const p of en.places) return p.names;
  if (g.view === U) { g.view = Q.space(); Q.veil(g.view, viewHandler(g)); views.set(g.view, g); }
  return g.view;
};

// ---- the hook of the loader
// Vitest runs a package as Node would (so the package sees no mock) unless it has to transform it: a file with
// `import` in a package that does not say "type": "module".
const types = new Map();    // directory of a package -> its "type"
const packageType = file => {
  for (let d = P().dirname(file); ; d = P().dirname(d)) {
    let t = types.get(d);
    if (t === U) {
      t = "";
      try { const j = JSON.parse(K.text(P().join(d, "package.json")) ?? "null"); if (j !== null) t = typeof j.type === "string" ? j.type : "commonjs"; } catch { t = ""; }
      types.set(d, t);
    }
    if (t !== "") return t;
    if (d === P().dirname(d)) return "commonjs";
  }
};
const external = from => {
  if (!/[\\/]node_modules[\\/]/.test(from)) return false;
  const r = Q.rec(from);
  return (r !== U && r[1] !== U) || packageType(from) === "module" || /\.(mjs|cjs|mts|cts)$/.test(from);
};
const edges = new Map();    // key -> the files that asked for it while a mock was there
// The files that got a view of the mock, and the files that imported those, run again at their next import.
const evict = key => {
  const seen = new Set(), todo = [key];
  while (todo.length > 0) {
    const k = todo.pop(), who = edges.get(k);
    if (who === U) continue;
    edges.delete(k);
    for (const f of who) { if (seen.has(f) || f === T.file) continue; seen.add(f); todo.push(f); const r = Q.rec(f); if (r !== U && r[2] === 2 && !views.has(r[0])) K.forget(f); }
  }
};
N.mocked = (spec, from, required) => {
  if (reg.size === 0) return U;
  const key = keyOf(spec, from === "." ? P().join(G.process.cwd(), "x") : from);
  if (from !== ".") { let who = edges.get(key); if (who === U) edges.set(key, who = new Set()); who.add(from); }
  const en = reg.get(key);
  if (en === U || en.bypass > 0) return U;
  const g = en.gen;
  if (g.running || g.blocked > 0) return U;    // the factory asks for the module it mocks, or what it waits for does: the original
  if (en.api[0] === "v" && en.places.length === 0 && external(from)) return U;    // a mock of Vitest is not for the packages that Vitest would not transform
  if (g.E === U && g.view === U && en.places.length === 0 && en.eager) return U;    // the original, until the promise of the factory settles
  if (required) return [exportsOf(g)];
  return [viewOf(en)];
};
// The factory of the mock whose names these are runs now, when somebody has imported it and it has not run (jr_commons).
N.mockReady = names => {
  const v = views.get(names), g = v === U ? U : v.owner !== U ? v.owner.gen : v;
  if (g === U || g.gone || g.running || g.blocked > 0) return;
  const en = g.en;
  try { exportsOf(g); } catch (e) { if (g.E === U && en.gen === g) { en.gen = newGen(en); g.gone = true; } throw e; }    // the next import calls the factory again
};

// the path of a mocked module that is no file, for require.resolve()
N.mockedPath = (spec, from) => { const key = keyOf(spec, from); return reg.has(key) && isFileKey(key) ? key : U; };

// ---- mock.module, jest.mock, vi.mock, jest.doMock, vi.doMock
const forget = en => {
  if (reg.get(en.key) !== en) return;
  reg.delete(en.key);
  const g = en.gen;
  unveil(en);
  g.gone = true; g.waiting = U;
  if (g.view !== U) evict(en.key);
  if (reg.size === 0) { Q.on(false); edges.clear(); }
};
// api: the name in messages. Of flags: inPlace: a loaded module is mocked where it is; strict: reading a name the
// factory did not return throws; loose: no factory is fine; common: the exports are those of a CommonJS module, so
// they are the default too
const mockAs = (api, flags, argv) => {
  const spec = argv[0];
  let factory = argv[1], options = U;
  if (argv.length < 1 || spec === "") throw needs("mock(module, fn)", "a module and function");
  checked("mock(module, fn)", spec);
  if (typeof factory !== "function") {
    if (!flags.loose || (factory !== U && (typeof factory !== "object" || factory === null))) throw needs("mock(module, fn)", "a function");
    options = factory;
    factory = U;
  }
  const from = callerFile(), key = keyOf(plugged(plainSpec(spec), from), from);
  let en = reg.get(key);
  if (en === U) {
    en = { key, spec, from, api, factory: U, options: U, strict: false, loose: false, common: false, eager: false, bypass: 0, places: [], gen: U, token: 0, promise: U, keep: T.preloading === true };
    en.gen = newGen(en);
    reg.set(key, en);
    Q.on(true);
  }
  en.spec = spec; en.from = from; en.api = api; en.options = options; en.loose = false; en.promise = U;
  en.common = flags.common === true;
  en.strict = flags.strict === true && factory !== U;
  en.factory = factory ?? automatic(en);
  const token = en.token = ++tokens;
  en.eager = false;
  if (!flags.inPlace && !isBuiltinKey(key)) {
    // only what is imported from now on gets the mock, in a view of its own
    if (en.places.length > 0 || en.gen.view !== U || en.gen.E !== U || en.gen.waiting !== U) { const g = en.gen; unveil(en); en.gen = newGen(en); g.gone = true; g.waiting = U; }
    return en;
  }
  const loaded = recordsOf(key).length > 0 || en.places.length > 0;
  if (!loaded && en.gen.view === U) { en.gen.E = U; en.gen.waiting = U; return en; }
  // loaded: the factory is called now, and what was there stays until its exports are
  en.eager = true;
  const g = en.gen, current = () => en.token === token && reg.get(key) === en;
  let r;
  const fresh = g.E === U && en.places.length === 0;    // nothing was mocked before: a failure leaves nothing behind
  try { r = callFactory(en); } catch (e) { if (fresh) forget(en); throw e; }
  if (isPromise(r)) {
    g.waiting = r;
    en.promise = r.then(v => { if (!current()) return; try { g.strict = en.strict && !en.loose; g.common = en.common; install(en, accept(v)); } catch (e) { forget(en); throw e; } },
      e => { if (!current()) return; forget(en); throw e; });
    return en;
  }
  try { r = accept(r); g.strict = en.strict && !en.loose; g.common = en.common; install(en, r); } catch (e) { if (fresh) forget(en); throw e; }
  return en;
};
const unmock = (api, argv) => {
  const spec = argv[0];
  checked(api, spec);
  const en = reg.get(keyOf(spec, callerFile()));
  if (en !== U) forget(en);
};

const X = {};
const MOCK = { inPlace: true }, JEST = { inPlace: true, loose: true, common: true }, VI = { inPlace: true, strict: true, loose: true }, VIDO = { strict: true, loose: true };
X.mockModule = function (...a) { return mockAs("mock.module", MOCK, a).promise; };
X.jestMock = function (...a) { mockAs("jest.mock", JEST, a); return this; };
X.viMock = function (...a) { return mockAs("vi.mock", VI, a).promise; };
X.jestDoMock = function (...a) { mockAs("jest.doMock", JEST, a); return this; };
X.viDoMock = function (...a) {
  const en = mockAs("vi.doMock", VIDO, a), token = en.token, out = {};
  O.defineProperty(out, Symbol.dispose, { value() { if (reg.get(en.key) === en && en.token === token) forget(en); }, writable: true, enumerable: false, configurable: true });
  return out;
};
X.jestUnmock = function (...a) { unmock("unmock(module)", a); return this; };
X.viUnmock = function (...a) { unmock("unmock(module)", a); };
X.viDoUnmock = function (...a) { unmock("unmock(module)", a); };

// ---- the original, and mocks that mock nothing
const stranger = (spec, key, from) => ({ key, spec, from, api: "", factory: U, options: U, strict: false, loose: false, common: false, eager: false, bypass: 0, places: [], gen: U, token: 0, promise: U, keep: false });
const entryFor = (api, spec) => { checked(api, spec); const from = callerFile(), key = keyOf(spec, from); return [reg.get(key), key, from]; };
X.importActual = function (spec) {
  const [en, key, from] = entryFor("importActual(module)", spec);
  try { return Promise.resolve(realNames(en ?? stranger(spec, key, from))); } catch (e) { return Promise.reject(e); }
};
X.requireActual = function (spec) {
  const [en, key, from] = entryFor("requireActual(module)", spec);
  if (en !== U) return realExports(en);
  if (isBuiltinKey(key)) return N.builtin(key.slice(8));
  return K.load(from, plainSpec(spec), U);
};
// as: 0 what require() of the mock gives, 1 what import() of it gives: an object of its own with the names
const mockOf = (api, spec, as) => {
  const [en, key, from] = entryFor(api, spec);
  if (en !== U) return () => exportsOf(en.gen);
  const one = stranger(spec, key, from);
  return () => {
    const E = automatic(one)();
    if (as === 0 || !isObject(E)) return E;
    const out = {};
    for (const k of O.keys(E)) O.defineProperty(out, k, O.getOwnPropertyDescriptor(E, k));
    if (one.common) { if (!O.hasOwn(out, "default")) out.default = E; }
    else O.defineProperty(out, Symbol.toStringTag, { value: "Module", writable: false, enumerable: false, configurable: false });
    return out;
  };
};
X.importMock = function (spec) { const f = mockOf("importMock(module)", spec, 1); try { return Promise.resolve(f()); } catch (e) { return Promise.reject(e); } };
X.requireMock = function (spec) { return mockOf("requireMock(module)", spec, 0)(); };
X.createMockFromModule = function (spec) { const [en, key, from] = entryFor("createMockFromModule(module)", spec), one = stranger(spec, key, from); if (en !== U) one.places = en.places; return automatic(one, true)(); };

// ---- resetModules: the next import of a file runs it again
const resetModules = packages => {
  for (const name of K.names()) {
    if (name === T.file || (!packages && /[\\/]node_modules[\\/]/.test(name))) continue;
    const r = Q.rec(name);
    if (r === U || r[2] !== 2 || views.has(r[0])) continue;
    K.forget(name);
  }
  for (const name of K.busy()) if (name !== T.file && name !== N.main) K.forget(name, true);    // these finish, and the next import runs them again
  for (const en of reg.values()) if (en.places.length === 0 && !en.eager && en.gen.view !== U) { const g = en.gen; en.gen = newGen(en); g.gone = true; }
};
X.viResetModules = function () { resetModules(false); return this; };
X.jestResetModules = function () { resetModules(true); return this; };

// ---- spies on the names of a module (js/mocks.js): where the name is kept
X.holderOf = (names, key) => {
  for (let i = 0; i < 64; i++) {
    const v = views.get(names);
    if (v !== U) {
      if (v.en !== U) return v.gone && v.E === U ? names : exportsOf(v);    // a view: the object the factory returned
      return O.hasOwn(v.snap, key) ? v.snap : v.real;                       // a place: what the mock answers, else the module's own name
    }
    const src = Q.source(names, key);    // a name that another module exports again from a mocked one
    if (src === U || src[1] !== key) return names;
    names = src[0];
  }
  return names;
};
X.setExport = (names, key, v) => { Q.poke(names, key, v); };

// ---- a file's mocks end with it
X.endFile = async () => {
  for (let i = 0; i < 200 && reg.size > 0 && K.loading(); i++) await new Promise(ok => T.real.setImmediate(ok));    // an import() that was left alone gets the mocks of its file
  for (const en of [...reg.values()]) if (!en.keep) forget(en); };
M.fileEnd.push(X.endFile);
M.resets.push(X.endFile);
X.reg = reg;
return X;
