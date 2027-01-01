// bun:test: module mocks (mock.module, jest.mock, vi.mock and what goes with them).
// Loaded by js/mocks.js at the first use; N.T is described in js/test.js.
//
// A mocked module is an entry under the key of the module: the path of its file, "builtin:NAME" for a built-in module,
// "name:NAME" for a name that stands for no file. While entries exist, jr_require (jsrun.cx) asks N.mocked for every name
// that is imported or required. What an importer gets is a "view": an object that reads the exports from the object the
// factory returned at each use. A module that was loaded before it was mocked keeps its object, which becomes such a
// view (N.mocks.veil) and is itself again when the mock ends; a module that was not loaded gets a view of its own.
const T = N.T, U = undefined, O = Object, K = N.mods, Q = N.mocks;
const M = T.part("mocks");
const isObject = v => (typeof v === "object" && v !== null) || typeof v === "function";
const isPromise = v => isObject(v) && N.cls(v) === 11;
const P = () => N.builtin("path");
const PARTS = "mockmodule,mocks,test,viutils,testmore,";
const callerFile = () => { const p = N.caller(PARTS); return typeof p === "string" && p[0] === "/" ? p : T.file ?? P().join(G.process.cwd(), "x"); };
const bare = s => s.startsWith("node:") ? s.slice(5) : s;
const near = s => s === "." || s === ".." || s.startsWith("./") || s.startsWith("../");

const reg = new Map();        // key -> entry
const views = new WeakMap();  // a view -> its generation: what the view reads
let tokens = 0;

// ---- names
const plainSpec = spec => {
  if (!spec.startsWith("file:")) return spec;
  if (spec.startsWith("file://")) { try { return N.builtin("url").fileURLToPath(spec); } catch { return spec; } }
  return spec.slice(5);
};
const resolveFile = (spec, from) => { let f; try { f = N.resolve(from, spec); } catch { f = U; } return typeof f === "string" && f !== "" && f[0] === "/" ? f : U; };
const keyOf = (spec, from) => {
  spec = plainSpec(spec);
  if (N.isBuiltin(spec)) return "builtin:" + bare(spec);
  const f = resolveFile(spec, from);
  if (f !== U) return f;
  if (spec[0] === "/") return spec;
  if (near(spec)) return P().resolve(P().dirname(from), spec);
  return "name:" + spec;
};
const isBuiltinKey = k => k.startsWith("builtin:");
const isFileKey = k => k[0] === "/";
// the objects that hold the names of a loaded module, under every name it is loaded by
const recordsOf = key => {
  const out = [];
  if (isBuiltinKey(key)) { for (const k of [key, "builtin:node:" + key.slice(8)]) { const r = Q.rec(k); if (r !== U) out.push(r); } }
  else if (isFileKey(key)) { const r = Q.rec(key); if (r !== U && r[2] === 2) out.push(r); }
  return out;
};

// ---- the original
const load = (en, f) => { en.bypass++; try { return f(); } finally { en.bypass--; } };
const realNames = en => {
  for (const p of en.places) return p.real;
  const key = en.key;
  if (isBuiltinKey(key)) return load(en, () => K.import("node:" + key.slice(8)));
  if (isFileKey(key) && (Q.rec(key) !== U || resolveFile(key, key) !== U)) return load(en, () => K.import(key));
  throw N.missing(en.spec, en.from, "import-statement");
};
// what require() of the original gives
const realExports = en => {
  const key = en.key;
  if (isBuiltinKey(key)) return N.builtin(key.slice(8));
  const names = realNames(en), r = Q.rec(key);
  if (r !== U && r[1] !== U) { for (const p of en.places) if (p.module === r[1] && p.exports !== U) return p.exports; return r[1].exports; }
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
const automatic = en => () => {
  const spy = isObject(en.options) && !!en.options.spy;
  if (!spy) {
    const f = manualOf(en);
    if (f !== U) { const names = K.import(f), r = Q.rec(f); en.loose = true; if (r !== U && r[1] !== U) { en.common = true; return r[1].exports; } return names; }
  }
  if (isCommon(en)) { en.common = true; return M.mockObject(realExports(en), spy, false); }
  const names = realNames(en), out = {};
  for (const k of O.keys(names)) out[k] = M.mockObject({ v: names[k] }, spy, false).v;
  return out;
};
const accept = (en, v) => {
  if (!isObject(v)) throw noObject();
  const g = views.get(v);
  if (g !== U && g.E !== U && !g.gone) return g.E;    // the view of a mock: its exports
  return v;
};
// Calls the factory. The answer is the exports, or a promise of them that has not settled.
const callFactory = en => {
  let r = en.factory(importOriginalOf(en));
  if (isPromise(r)) {
    const [state, value] = N.promiseState(r);
    if (state === 0) return r.then(v => accept(en, v));
    if (state === 2) { r.catch(() => {}); throw value; }
    r = value;
  }
  return accept(en, r);
};

// ---- views
const message = (en, k) => "No \"" + k + "\" export is defined on the mock of \"" + en.spec + "\". Did you forget to return it from the " + en.api + "() factory?\nTo keep the exports of the original module, spread them:\n\n" + en.api + "(\"" + en.spec + "\", async importOriginal => ({\n  ...(await importOriginal()),\n}));\n";
const quiet = new Set(["then", "__esModule", "toJSON"]);
const fromProgram = () => { const p = N.caller(U); return typeof p === "string" && p[0] !== ":"; };
const realOrNothing = en => { try { return realNames(en); } catch { return O.create(null); } };
// the exports a generation reads: the factory is called when they are first needed
const exportsOf = g => {
  const en = g.en;
  if (g.E !== U) return g.E;
  if (g.gone) return g.real ??= realOrNothing(en);
  if (g.waiting !== U) { const v = N.wait(g.waiting); if (g.E === U) g.E = v; return g.E; }
  if (g.running) throw new Error("the factory of the mock of \"" + en.spec + "\" reads the mock itself");
  g.running = true;
  let r;
  try { r = callFactory(en); } finally { g.running = false; }
  if (isPromise(r)) { g.waiting = r; try { r = N.wait(r); } finally { g.waiting = U; } }
  settle(en, g, r);
  return g.E;
};
const has = (E, k) => O.hasOwn(E, k);
const handlerOf = (g, place) => {
  const en = g.en;
  // overlay: a module that mock.module() found loaded keeps its names, and those the factory returned are read from there
  const over = () => place !== U && place.overlay && !g.gone;
  return {
    get(t, k, r) {
      if (typeof k === "symbol") return k === Symbol.toStringTag ? "Module" : U;
      const E = exportsOf(g);
      if (over()) return has(E, k) && O.hasOwn(place.real, k) ? E[k] : place.real[k];
      if (has(E, k)) return E[k];
      if (k === "default" && en.common && !g.gone) return E;
      if (en.strict && !g.gone && !en.loose && !quiet.has(k) && fromProgram()) throw new Error(message(en, k));
      return U;
    },
    has(t, k) {
      if (typeof k === "symbol") return k === Symbol.toStringTag;
      if (over()) return O.hasOwn(place.real, k);
      const E = exportsOf(g);
      return has(E, k) || (k === "default" && en.common && !g.gone);
    },
    ownKeys(t) {
      if (over()) return [...O.keys(place.real), Symbol.toStringTag];
      const E = exportsOf(g), keys = O.keys(E);
      if (en.common && !g.gone && !keys.includes("default")) keys.push("default");
      keys.push(Symbol.toStringTag);
      return keys;
    },
    getOwnPropertyDescriptor(t, k) {
      if (typeof k === "symbol") return k === Symbol.toStringTag ? { value: "Module", writable: false, enumerable: false, configurable: false } : U;
      if (over()) {
        if (!O.hasOwn(place.real, k)) return U;
        const E = exportsOf(g), d = has(E, k) ? O.getOwnPropertyDescriptor(E, k) : U;
        if (d !== U && !("value" in d)) return { get: () => E[k], set: U, enumerable: true, configurable: true };
        return { value: d !== U ? d.value : place.real[k], writable: true, enumerable: true, configurable: true };
      }
      const E = exportsOf(g), d = O.getOwnPropertyDescriptor(E, k);
      if (d === U) return k === "default" && en.common && !g.gone ? { value: E, writable: true, enumerable: true, configurable: true } : U;
      if (!("value" in d)) return { get: () => E[k], set: U, enumerable: d.enumerable, configurable: true };
      return { value: d.value, writable: true, enumerable: d.enumerable, configurable: true };
    },
    set(t, k, v, r) {
      if (r !== g.view && !(place !== U && r === place.names)) {
        if (!isObject(r)) return false;
        O.defineProperty(r, k, { value: v, writable: true, enumerable: true, configurable: true });
        return true;
      }
      if (over() || g.gone || typeof k === "symbol") return false;
      exportsOf(g)[k] = v;
      return true;
    },
    defineProperty(t, k, d) {
      if (over() || g.gone || typeof k === "symbol") return false;
      O.defineProperty(exportsOf(g), k, d);
      return true;
    },
    deleteProperty(t, k) {
      if (over() || g.gone || typeof k === "symbol") return false;
      return delete exportsOf(g)[k];
    },
    getPrototypeOf() { return null; },
    setPrototypeOf(t, p) { return p === null; },
  };
};
const newGen = en => ({ en, E: U, view: U, waiting: U, running: false, gone: false, real: U });
// the view that importers get: the loaded module's own object, or one that is made for the mock
const viewOf = en => {
  const g = en.gen;
  for (const p of en.places) return p.names;
  if (g.view === U) { g.view = Q.space(); Q.veil(g.view, handlerOf(g, U)); views.set(g.view, g); }
  return g.view;
};

// ---- a loaded module is mocked where it is
const veilPlaces = (en, overlay) => {
  for (const r of recordsOf(en.key)) {
    const names = r[0];
    if (views.has(names) || en.places.some(p => p.names === names)) continue;
    const place = { names, real: U, overlay, module: isBuiltinKey(en.key) ? U : r[1], exports: U, pokes: [] };
    place.real = Q.veil(names, handlerOf(en.gen, place));
    if (place.real === U) continue;
    views.set(names, en.gen);
    if (place.module !== U) place.exports = place.module.exports;
    en.places.push(place);
  }
};
const unpoke = en => { for (const p of en.places) { for (const [k, was] of p.pokes) Q.poke(p.real, k, was); p.pokes.length = 0; if (p.module !== U) p.module.exports = p.exports; } };
// the exports are known: the code of the module itself reads its functions as the mock has them
const settle = (en, g, E) => {
  g.E = E;
  if (g !== en.gen) return;
  for (const p of en.places) {
    if (p.module !== U) { p.module.exports = E; continue; }
    if (!p.overlay) continue;
    for (const k of O.keys(E)) {
      const d = O.getOwnPropertyDescriptor(E, k);
      if (!("value" in d) || !O.hasOwn(p.real, k) || typeof p.real[k] !== "function") continue;
      p.pokes.push([k, Q.poke(p.real, k, d.value)]);
    }
  }
};
const unveil = en => {
  unpoke(en);
  for (const p of en.places) { views.delete(p.names); Q.unveil(p.names, p.real); }
  en.places.length = 0;
};

// ---- the hook of the loader
N.mocked = (spec, from, required) => {
  if (reg.size === 0) return U;
  const en = reg.get(keyOf(spec, from === "." ? P().join(G.process.cwd(), "x") : from));
  if (en === U || en.bypass > 0) return U;
  const g = en.gen;
  if (required) {
    if (g.E === U && g.waiting !== U && en.eager) return U;    // the original, until the promise of the factory settles
    return [exportsOf(g)];
  }
  const view = viewOf(en);
  try { exportsOf(g); } catch (e) { if (g.E === U && en.places.length === 0 && en.gen === g) en.gen = newGen(en); throw e; }
  return [view];
};

// ---- mock.module, jest.mock, vi.mock, jest.doMock, vi.doMock
const needs = m => new TypeError("mock(module, fn) requires " + m);
const forget = en => {
  if (reg.get(en.key) !== en) return;
  reg.delete(en.key);
  const g = en.gen;
  unveil(en);
  g.gone = true; g.E = U; g.waiting = U;
  if (reg.size === 0) Q.on(false);
};
// api: the name in messages. Of flags: inPlace: a loaded module is mocked where it is; overlay: and keeps the names the
// factory did not return; strict: reading a name the factory did not return throws; loose: no factory is fine;
// common: the exports are those of a CommonJS module, so they are the default too
const mockAs = (api, flags, argv) => {
  const spec = argv[0];
  let factory = argv[1], options = U;
  if (argv.length < 1 || spec === "") throw needs("a module and function");
  if (typeof spec !== "string") throw needs("a module name string");
  if (spec.includes("\0")) throw needs("a module name without null bytes");
  if (typeof factory !== "function") {
    if (!flags.loose || (factory !== U && (typeof factory !== "object" || factory === null))) throw needs("a function");
    options = factory;
    factory = U;
  }
  const from = callerFile(), key = keyOf(spec, from);
  let en = reg.get(key);
  if (en === U) {
    en = { key, spec, from, api, factory: U, options: U, strict: false, loose: false, common: false, eager: false, bypass: 0, places: [], gen: U, token: 0, promise: U, keep: T.preloading === true };
    en.gen = newGen(en);
    reg.set(key, en);
    Q.on(true);
  } else {
    unpoke(en);
    en.gen.E = U; en.gen.waiting = U;
  }
  en.spec = spec; en.from = from; en.api = api; en.options = options; en.loose = false; en.promise = U;
  en.common = flags.common === true;
  en.strict = flags.strict === true && factory !== U;
  en.factory = factory ?? automatic(en);
  en.token = ++tokens;
  en.eager = false;
  if (!flags.inPlace && !isBuiltinKey(key)) {
    // only what is imported from now on gets the mock, in a view of its own
    if (en.places.length > 0) { const g = en.gen; unveil(en); en.gen = newGen(en); g.gone = true; }
    else if (en.gen.view !== U && recordsOf(key).length > 0) en.gen = newGen(en);
    return en;
  }
  const loaded = recordsOf(key).length > 0 || en.places.length > 0;
  if (!loaded && en.gen.view === U) return en;
  // loaded: the factory is called now
  en.eager = true;
  const g = en.gen, overlay = flags.overlay === true && en.gen.view === U;
  let r;
  try { r = callFactory(en); } catch (e) { forget(en); throw e; }
  if (isPromise(r)) {
    const token = en.token;
    g.waiting = r;
    en.promise = r.then(E => { if (en.token !== token || reg.get(key) !== en) return; g.waiting = U; veilPlaces(en, overlay); settle(en, g, E); },
      e => { if (en.token === token && reg.get(key) === en) { g.waiting = U; forget(en); } throw e; });
    return en;
  }
  veilPlaces(en, overlay);
  settle(en, g, r);
  return en;
};
const unmock = argv => {
  const spec = argv[0];
  if (typeof spec !== "string") throw needs("a module name string");
  const en = reg.get(keyOf(spec, callerFile()));
  if (en !== U) forget(en);
};

const X = {};
const MOCK = { inPlace: true, overlay: true }, JEST = { inPlace: true, overlay: true, loose: true, common: true }, VI = { inPlace: true, overlay: true, strict: true, loose: true };
const JESTDO = JEST, VIDO = { strict: true, loose: true };
X.mockModule = function (...a) { return mockAs("mock.module", MOCK, a).promise; };
const self = me => me;    // what chains is the receiver: nothing for a call by a bare name
X.jestMock = function (...a) { mockAs("jest.mock", JEST, a); return self(this, M.jest); };
X.viMock = function (...a) { return mockAs("vi.mock", VI, a).promise; };
X.jestDoMock = function (...a) { mockAs("jest.doMock", JESTDO, a); return self(this, M.jest); };
X.viDoMock = function (...a) {
  const en = mockAs("vi.doMock", VIDO, a), token = en.token, out = {};
  O.defineProperty(out, Symbol.dispose, { value() { if (reg.get(en.key) === en && en.token === token) forget(en); }, writable: true, enumerable: false, configurable: true });
  return out;
};
X.jestUnmock = function (...a) { unmock(a); return self(this, M.jest); };
X.viUnmock = function (...a) { unmock(a); };
X.viDoUnmock = function (...a) { unmock(a); };

// ---- the original, and mocks that mock nothing
const stranger = (spec, key, from) => ({ key, spec, from, api: "", factory: U, options: U, strict: false, loose: false, common: false, eager: false, bypass: 0, places: [], gen: U, token: 0, promise: U, keep: false });
const entryFor = spec => { if (typeof spec !== "string") throw needs("a module name string"); const from = callerFile(), key = keyOf(spec, from); return [reg.get(key), key, from]; };
X.importActual = function (spec) {
  try {
    const [en, key, from] = entryFor(spec);
    return Promise.resolve(realNames(en ?? stranger(spec, key, from)));
  } catch (e) { return Promise.reject(e); }
};
X.requireActual = function (spec) {
  const [en, key, from] = entryFor(spec);
  if (en !== U) return realExports(en);
  if (isBuiltinKey(key)) return N.builtin(key.slice(8));
  return K.load(from, plainSpec(spec), U);
};
const mockOf = spec => {
  const [en, key, from] = entryFor(spec);
  if (en !== U) return exportsOf(en.gen);
  return automatic(stranger(spec, key, from))();
};
X.importMock = function (spec) { try { return Promise.resolve(mockOf(spec)); } catch (e) { return Promise.reject(e); } };
X.requireMock = function (spec) { return mockOf(spec); };
X.createMockFromModule = function (spec) { const [en, key, from] = entryFor(spec), one = stranger(spec, key, from); if (en !== U) one.places = en.places; return automatic(one)(); };

// ---- resetModules: the next import of a file runs it again
const resetModules = packages => {
  for (const name of K.names()) {
    if (name === T.file || (!packages && /[\\/]node_modules[\\/]/.test(name))) continue;
    const r = Q.rec(name);
    if (r === U || r[2] !== 2 || views.has(r[0])) continue;
    K.drop(name);
  }
  for (const en of reg.values()) if (en.places.length === 0 && !en.eager && en.gen.view !== U) en.gen = newGen(en);
};
X.viResetModules = function () { resetModules(false); return self(this, M.vi); };
X.jestResetModules = function () { resetModules(true); return self(this, M.jest); };

// ---- spies on the names of a module (js/mocks.js)
X.holderOf = (names, key) => { const g = views.get(names); return g === U || g.gone ? names : exportsOf(g); };
X.setExport = (names, key, v) => { Q.poke(names, key, v); };

// ---- a file's mocks end with it
X.endFile = () => { for (const en of [...reg.values()]) if (!en.keep) forget(en); };
M.fileEnd.push(X.endFile);
M.resets.push(X.endFile);
X.reg = reg;
return X;
