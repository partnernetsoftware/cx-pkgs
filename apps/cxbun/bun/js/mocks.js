// bun:test: mock functions, spies and what stands on `jest` and `vi`. Loaded by js/test.js at the first use.
// Follows src/jsc/bindings/JSMockFunction.cpp of Bun. Gives {mock, spyOn, jest, vi, isMock(f), context(sequence)}.
// Module mocks are in js/mockmodule.js and the utilities of vi in js/viutils.js, both loaded at their first use;
// the timers of jest and vi come from js/faketimers.js.
const T = N.T, U = undefined, O = Object;
const S = new WeakMap();    // a mock function -> its state
const CALL = 0, VALUE = 1, THIS = 2, REJECT = 3, THROW = 4, NOTHING = 5;    // the kinds of an implementation
const CALLED = 1, CONFIGURED = 2, SPIES = 4;    // the lists a mock is in, for clearAllMocks, resetAllMocks and restoreAllMocks
const isObject = v => (typeof v === "object" && v !== null) || typeof v === "function";
const isCallable = v => typeof v === "function";
const all = v => ({ value: v, writable: true, enumerable: true, configurable: true });
const fixed = v => ({ value: v, writable: false, enumerable: true, configurable: false });
const hidden = v => ({ value: v, writable: false, enumerable: false, configurable: true });
const named = (name, length, g) => { N.putRaw(g, "name", hidden(name)); N.putRaw(g, "length", hidden(length)); return g; };
const received = v => N.received ? N.received(v) : v === null ? "null" : typeof v === "function" ? "function " + v.name : typeof v === "object" ? "an instance of " + (v.constructor?.name ?? "Object") : "type " + typeof v + " (" + String(v) + ")";
const invalidThis = v => N.coded(TypeError, "ERR_INVALID_THIS", "Expected this to be instanceof Mock" + (v === U ? "" : ", but received " + received(v)));
const mine = v => { const st = isObject(v) ? S.get(v) : U; if (!st) throw invalidThis(v); return st; };
let invocations = 0;

// ---- the lists. They hold a mock weakly; a mock that left keeps a stale entry, which each() skips
const lists = { 1: [], 2: [], 4: [] }, caps = { 1: 64, 2: 64, 4: 64 };
const enter = (f, st, l) => {
  if (st.lists & l) return;
  st.lists |= l;
  let a = lists[l];
  if (a.length >= caps[l]) {    // drop what has been collected or has left, and what is there twice
    const seen = new Set();
    a = lists[l] = a.filter(r => { const g = r.deref(); if (!g || seen.has(g) || !(S.get(g).lists & l)) return false; seen.add(g); return true; });
    caps[l] = Math.max(64, a.length * 2);
  }
  a.push(st.ref ??= new WeakRef(f));
};
// Every mock leaves, so `apply` must enter() those that stay. Goes on after an exception and throws the first one at the end.
const each = (l, apply) => {
  const a = lists[l];
  if (!a.length) return;
  lists[l] = [];
  let first, failed = false;
  for (const r of a) {
    const f = r.deref(), st = f && S.get(f);
    if (!st || !(st.lists & l)) continue;
    st.lists &= ~l;
    try { apply(f, st); } catch (e) { if (!failed) { failed = true; first = e; } }
  }
  if (failed) throw first;
};

// ---- the implementations: a list of those for one call each, then the one that stays
const node = (kind, value, once) => ({ kind, value, next: once ? 1 : U, fn: U });
const setFallback = (st, kind, value) => {
  const c = st.fallback;
  if (c) { c.value = value; c.kind = kind; c.fn = U; return; }
  const n = st.fallback = node(kind, value, false);
  if (st.tail) st.tail.next = n; else st.impl = n;
};
// Instances are made from `mock.prototype`, so the `prototype` of the implementation is chained behind it.
// An object the test assigned to `prototype`, or a chain it set up by hand, is not changed.
const setPrototypeParent = (f, st, ctor) => {
  if (st.automock) return;
  const p = f.prototype;
  if (p !== st.ownProto || !isObject(p)) return;
  let parent = O.prototype;
  if (isObject(ctor)) { const cp = ctor.prototype; if (isObject(cp)) parent = cp; }
  if (p === parent) return;
  const cur = O.getPrototypeOf(p);
  if (cur === parent || cur !== st.ownParent) return;
  st.ownParent = parent;
  O.setPrototypeOf(p, parent);
};
const updatePrototype = (f, st) => { const n = st.impl; setPrototypeParent(f, st, n && n.kind === CALL ? n.value : U); };
const pushImpl = (f, st, kind, value) => { enter(f, st, CONFIGURED); setFallback(st, kind, value); updatePrototype(f, st); };
const pushOnce = (f, st, kind, value) => {
  enter(f, st, CONFIGURED);
  const n = node(kind, value, true);
  if (st.tail) st.tail.next = n; else st.impl = n;
  if (st.fallback) n.next = st.fallback;
  st.tail = n;
  updatePrototype(f, st);
};
const take = (f, st) => {
  const n = st.impl;
  if (n && n.next !== U) {
    enter(f, st, CONFIGURED);
    const next = n.next;
    st.impl = next === 1 ? U : next;
    if (next === 1 || next.next === U) st.tail = U;
  }
  return n;
};
const setImplementations = (f, st, impl, tail, fallback) => { enter(f, st, CONFIGURED); st.impl = impl; st.tail = tail; st.fallback = fallback; updatePrototype(f, st); };
// What mockReset() goes back to in Vitest: the function given to vi.fn(), or what a spy replaced. Only for a new mock.
const setInitial = (f, st, fn) => { st.hasInitial = true; st.initial = fn; setFallback(st, CALL, fn); updatePrototype(f, st); };

// ---- what is recorded
const materializeInstances = st => { if (!st.instances) st.instances = st.contexts ? st.contexts.slice() : []; };
const StateProto = {};
O.defineProperty(StateProto, "lastCall", { get: named("lastCall", 0, { f() { if (!isObject(this)) return U; const c = this.calls; return Array.isArray(c) && c.length > 0 ? c[c.length - 1] : U; } }.f), enumerable: true, configurable: false });
O.defineProperty(StateProto, "settledResults", { get: named("settledResults", 0, { f() {
  if (!isObject(this)) return U;
  const results = this.results;
  if (!Array.isArray(results)) return U;
  const out = [], n = results.length;
  const one = i => {
    const r = results[i];
    let type, value, how = "incomplete", v;
    if (isObject(r)) { type = r.type; value = r.value; }
    if (type === "throw") { how = "rejected"; v = value; }
    else if (type === "return") {
      if (N.cls(value) !== 11) { how = "fulfilled"; v = value; }
      else { const s = N.promiseState(value); if (s[0] !== 0) { how = s[0] === 1 ? "fulfilled" : "rejected"; v = s[1]; } }
    }
    out[i] = { type: how, value: v };
  };
  if (n < 4096) for (let i = 0; i < n; i++) one(i); else for (const k of O.keys(results)) { const i = +k; if (i < n) one(i); }
  out.length = n;
  return out;
} }.f), enumerable: true, configurable: false });
const names = ["calls", "contexts", "instances", "results", "invocationCallOrder"];
const arraysOf = st => [st.calls ??= [], st.contexts ??= [], st.instances ??= [], st.results ??= [], st.order ??= []];
// The `fn.mock` object. A script can write to its arrays, so reading it counts as recording.
const stateOf = (f, st) => {
  enter(f, st, CALLED);
  if (st.state) return st.state;
  materializeInstances(st);
  const o = O.create(StateProto), a = arraysOf(st);
  for (let i = 0; i < 5; i++) N.define(o, names[i], fixed(a[i]));
  return st.state = o;
};
const clear = (f, st) => {
  st.calls = st.contexts = st.instances = st.results = st.order = null;
  const o = st.state;
  if (o && !st.vitest) st.state = null;
  else if (o) { const a = arraysOf(st); for (let i = 0; i < 5; i++) N.putRaw(o, names[i], fixed(a[i])); }    // in Vitest `fn.mock` stays the same object
  st.lists &= ~CALLED;
};
const resetConfiguration = (f, st) => {
  st.tail = U; st.mockName = U; st.impl = U;
  if (!st.hasInitial) st.fallback = U;
  else { if (st.fallback) st.impl = st.fallback; setFallback(st, CALL, st.initial); }
  st.lists &= ~CONFIGURED;
  updatePrototype(f, st);
};
const reset = (f, st) => { clear(f, st); resetConfiguration(f, st); };
const record = (f, st, args, self, id, result, inv) => {
  enter(f, st, CALLED);
  if (inv) materializeInstances(st);
  let a = st.calls;
  if (a) a.push(args); else st.calls = [args];
  a = st.contexts;
  if (a) a.push(self); else a = st.contexts = [self];
  if (inv) { inv.contexts = a; inv.ci = a.length - 1; }
  if (inv || st.instances) {
    a = st.instances;
    if (a) a.push(self); else a = st.instances = [self];
    if (inv) { inv.instances = a; inv.ii = a.length - 1; }
  }
  a = st.order;
  if (a) a.push(id); else st.order = [id];
  a = st.results;
  if (a) a.push(result); else st.results = [result];
};
const valueOf = (n, self) => n.kind === THIS ? self : n.kind === REJECT ? Promise.reject(n.value) : n.value;
// Every kind: a script that ran while the call was recorded may have configured the mock again, which changes the implementation in place.
const run = (n, self, args) => {
  if (n.kind !== CALL) { if (n.kind === THROW) throw n.value; return valueOf(n, self); }
  const g = n.value;
  if (!isCallable(g)) throw new TypeError("Expected mock implementation to be callable");
  return Reflect.apply(g, self, args);
};
// A script has had the result since the call was recorded, and may have frozen it.
const complete = (r, type, v) => { try { r.type = type; r.value = v; } catch (e) { N.putRaw(r, "type", all(type)); N.putRaw(r, "value", all(v)); } };
const call = (f, st, self, args) => {
  const pm = st.pm, pst = pm && S.get(pm);
  let n = take(f, st);
  if (!n && pm) n = take(pm, pst);
  const incomplete = n !== U && (n.kind === CALL || n.kind === THROW);
  let v;
  if (n && !incomplete) v = valueOf(n, self);
  const result = { type: incomplete ? "incomplete" : "return", value: v }, id = ++invocations;
  record(f, st, args, self, id, result, U);
  if (pm) record(pm, pst, args, self, id, result, U);
  if (!incomplete) return v;
  try { v = run(n, self, args); } catch (e) { complete(result, "throw", e); throw e; }
  complete(result, "return", v);
  return v;
};
const printsNative = g => /\{\s*\[native code\]\s*\}$/.test(Function.prototype.toString.call(g));
// Whether `new` runs the function as JavaScript that is no class.
const isPlain = g => N.ctor(g) === 1 && N.proxied(g, 0) === U && !printsNative(g);
const mockInstanceMethods = (f, st, instance) => {
  const proto = f.prototype;
  if (!isObject(proto)) return;
  for (const k of Reflect.ownKeys(proto)) {
    if (k === "constructor") continue;
    const d = O.getOwnPropertyDescriptor(proto, k);
    if (!d || !("value" in d)) continue;
    const m = d.value, mst = isObject(m) ? S.get(m) : U;
    if (!mst || instance[k] !== m) continue;
    const g = make(mst.vitest), gst = S.get(g);
    gst.jest = mst.jest;
    copyNameAndLength(g, gst, m);
    gst.pm = m;
    instance[k] = g;
  }
};
const construct = (f, st, args, target, self) => {
  const pm = st.pm, pst = pm && S.get(pm);
  let n = take(f, st);
  if (!n && pm) n = take(pm, pst);
  let ctor, has = false;
  if (n && n.kind === CALL) { ctor = n.value; has = true; }
  setPrototypeParent(f, st, ctor);
  // Jest calls the implementation on the new object and does not construct it, except for a class, which cannot be called.
  let constructs = has && isCallable(ctor) && N.ctor(ctor) !== 0;
  if (constructs && !st.vitest && isPlain(ctor)) constructs = false;
  if (constructs) self = U;
  else if (O.getPrototypeOf(self) !== target.prototype && isObject(target.prototype)) O.setPrototypeOf(self, target.prototype);    // the parent of `prototype` was set a moment ago
  const result = { type: "incomplete", value: U }, id = ++invocations, inv = {}, pinv = {};
  record(f, st, args, self, id, result, inv);
  if (pm) record(pm, pst, args, self, id, result, pinv);
  let v, shown;
  try {
    if (constructs) v = Reflect.construct(ctor, args, target); else if (n) v = run(n, self, args);
    // For `new`, Jest records what the implementation returned and Vitest records the instance.
    shown = v;
    if (!isObject(v)) v = self;
    if (st.vitest) shown = v;
    if (st.automock) mockInstanceMethods(f, st, v);
  } catch (e) { complete(result, "throw", e); throw e; }
  complete(result, "return", shown);
  if (constructs) {
    inv.contexts[inv.ci] = v; inv.instances[inv.ii] = v;
    if (pm) { pinv.contexts[pinv.ci] = v; pinv.instances[pinv.ii] = v; }
  }
  return v;
};

// ---- a mock function
const MockProto = O.create(Function.prototype);
const make = vitest => {
  const st = {
    calls: null, contexts: null, instances: null, results: null, order: null, state: null,
    impl: U, fallback: U, tail: U, mockName: U, hasInitial: false, initial: U,
    vitest, jest: false, spy: false, automock: false, preload: T.preloading, pm: U, ownProto: U, ownParent: O.prototype,
    name: "mockedFunction", lists: 0, ref: U, at: null, getter: U,
  };
  const f = function (...a) { return new.target ? construct(f, st, a, new.target, this) : call(f, st, this, a); };
  O.setPrototypeOf(f, MockProto);
  delete f.length; delete f.name;
  st.ownProto = f.prototype;
  S.set(f, st);
  return f;
};
const setName = (f, st, name) => { st.name = name; N.putRaw(f, "name", hidden(name)); };
const setLength = (f, n) => { N.putRaw(f, "length", hidden(n)); };
const nameOf = g => { const d = O.getOwnPropertyDescriptor(g, "name"); if (d && typeof d.value === "string") return d.value; if (d) { const m = /^(?:async\s+)?(?:function\*?|class)\s+([\w$]+)/.exec(Function.prototype.toString.call(g)); return m ? m[1] : ""; } const v = g.name; return typeof v === "string" ? v : ""; };
// What the engine of Bun has as a function of JavaScript or a host function, and not as a constructor of the library such as Date.
const isPlainFunction = g => N.proxied(g, 0) === U && !S.has(g) && !(N.ctor(g) === 1 && printsNative(g) && !nameOf(g).startsWith("bound "));
const copyLength = (f, g) => { if (!isCallable(g) || !isPlainFunction(g)) return; const n = g.length; if (typeof n === "number") setLength(f, n); };
const copyNameAndLength = (f, st, g) => {
  let name;
  if (S.has(g)) name = String(g.name);
  else if (N.proxied(g, 0) !== U) name = "mockConstructor";
  else { name = nameOf(g); copyLength(f, g); }
  setName(f, st, name);
};
const promisify = Symbol.for("nodejs.util.promisify.custom");
const ownOfEvery = k => k === "length" || k === "name" || k === "prototype";
const copyStaticProperties = (f, g) => {
  for (let h = g; h !== Function.prototype && h !== O.prototype && isObject(h); h = O.getPrototypeOf(h)) {
    for (const k of Reflect.ownKeys(h)) {
      if (ownOfEvery(k) || k === promisify || k in f) continue;    // copying promisify.custom would make promisify(mock) go around the mock
      const d = O.getOwnPropertyDescriptor(h, k);
      if (d) N.putRaw(f, k, d);
    }
  }
};
const wrapFunction = (f, st, g, name) => {
  if (name !== U) { copyLength(f, g); setName(f, st, name); } else copyNameAndLength(f, st, g);
  copyStaticProperties(f, g);
  if (!st.vitest) pushImpl(f, st, CALL, g); else setInitial(f, st, g);
};
const mockFn = (vitest, argv) => {
  const v = argv[0];
  if (vitest && isObject(v) && S.has(v)) return v;
  const f = make(vitest), st = S.get(f), name = vitest ? "Mock" : "mockConstructor";
  if (v !== U) {
    if (isCallable(v)) wrapFunction(f, st, v, vitest ? name : U);
    else { pushImpl(f, st, VALUE, v); setName(f, st, name); }    // jest has no `jest.fn(10)`, Bun has
  } else setName(f, st, name);
  return f;
};

// ---- the methods of a mock
const method = (name, length, g) => { N.define(MockProto, name, fixed(named(name, length, g))); };
const getter = (name, g) => { O.defineProperty(MockProto, name, { get: named(name, 0, g), enumerable: true, configurable: false }); };
const notMock = name => new TypeError("The Mock." + name + " getter can only be used on instances of Mock");
getter("mock", { f() { const st = isObject(this) ? S.get(this) : U; if (!st) throw notMock("mock"); return stateOf(this, st); } }.f);
getter("_protoImpl", { f() { const st = isObject(this) ? S.get(this) : U; if (!st) throw notMock("_protoImpl"); const n = st.impl; return n && n.kind === CALL ? n.value : U; } }.f);
method("getMockImplementation", 0, { f() {
  const st = mine(this);
  let n = st.impl;
  // Vitest returns what the next call runs, Jest what stays. Outside Vitest the function of mockImplementationOnce() has always been returned too.
  if (n && n.next !== U && !(n.kind === CALL || (st.vitest && n.kind !== NOTHING))) n = st.fallback;
  if (!n || n.kind === NOTHING) return U;
  if (n.kind === CALL) return n.value;
  if (n.fn) return n.fn;
  const v = n.value;
  return n.fn = n.kind === THIS ? function () { return this; } : n.kind === REJECT ? () => Promise.reject(v) : n.kind === THROW ? () => { throw v; } : () => v;
} }.f);
method("getMockName", 0, { f() {
  const st = mine(this);
  if (st.jest || st.vitest) {
    let n = st.mockName;
    if (n === U && st.vitest && st.spy) n = st.name;
    if (n) return n;
    return st.vitest ? "vi.fn()" : "jest.fn()";
  }
  return st.name ?? "";
} }.f);
method("mockClear", 0, { f() { clear(this, mine(this)); return this; } }.f);
method("mockReset", 0, { f() { reset(this, mine(this)); return this; } }.f);
method("mockRestore", 0, { f() { clearSpy(this, mine(this), true); return this; } }.f);
// A jest edge: what is truthy and no function throws at the call, and what is falsy makes the calls return undefined.
method("mockImplementation", 1, { f(g) { const st = mine(this); if (g) pushImpl(this, st, CALL, g); else pushImpl(this, st, NOTHING, U); return this; } }.f);
method("mockImplementationOnce", 1, { f(g) { const st = mine(this); if (g) pushOnce(this, st, CALL, g); else pushOnce(this, st, NOTHING, U); return this; } }.f);
method("withImplementation", 1, { f(g, callback) {
  const st = mine(this), f = this;
  if (!isCallable(callback)) throw new TypeError("Expected mock implementation to be callable");
  const impl = st.impl, tail = st.tail, fallback = st.fallback;
  setImplementations(f, st, node(CALL, g, false), U, U);
  const r = callback();
  if (N.cls(r) === 11) { const back = () => { setImplementations(f, st, impl, tail, fallback); }; r.then(back, back); return r; }
  setImplementations(f, st, impl, tail, fallback);
  return st.vitest ? f : U;
} }.f);
method("mockName", 1, { f(name) {
  const st = mine(this);
  if (st.vitest) { if (typeof name === "string") { enter(this, st, CONFIGURED); st.mockName = name; } }
  else if (name) { const s = String(name); if (st.jest) { enter(this, st, CONFIGURED); st.mockName = s; } else setName(this, st, s); }
  return this;
} }.f);
method("mockReturnThis", 1, { f() { pushImpl(this, mine(this), THIS, U); return this; } }.f);
method("mockReturnValue", 1, { f(v) { pushImpl(this, mine(this), VALUE, v); return this; } }.f);
method("mockReturnValueOnce", 1, { f(v) { pushOnce(this, mine(this), VALUE, v); return this; } }.f);
method("mockResolvedValue", 1, { f(v) { const st = mine(this); pushImpl(this, st, VALUE, Promise.resolve(v)); return this; } }.f);
method("mockResolvedValueOnce", 1, { f(v) { const st = mine(this); pushOnce(this, st, VALUE, Promise.resolve(v)); return this; } }.f);
method("mockRejectedValue", 1, { f(v) { pushImpl(this, mine(this), REJECT, v); return this; } }.f);
method("mockRejectedValueOnce", 1, { f(v) { pushOnce(this, mine(this), REJECT, v); return this; } }.f);
method("mockThrow", 1, { f(v) { pushImpl(this, mine(this), THROW, v); return this; } }.f);
method("mockThrowOnce", 1, { f(v) { pushOnce(this, mine(this), THROW, v); return this; } }.f);
O.defineProperty(MockProto, "_isMockFunction", all(true));
O.defineProperty(MockProto, Symbol.toStringTag, { value: "Mock", writable: false, enumerable: false, configurable: true });
O.defineProperty(MockProto, Symbol.dispose, { value: MockProto.mockRestore, writable: true, enumerable: false, configurable: true });    // `using spy = spyOn(...)` restores at the end of the scope

// ---- spies
const isNamespace = o => { if (O.getPrototypeOf(o) !== null) return false; const d = O.getOwnPropertyDescriptor(o, Symbol.toStringTag); return d !== U && d.value === "Module" && !d.configurable; };
const isProxy = o => N.proxied(o, 0) !== U;
const put = (o, k, d, opaque) => { if (opaque) O.defineProperty(o, k, d); else N.putRaw(o, k, d); };
const keyForMessage = k => typeof k === "symbol" ? "Symbol(" + (k.description ?? "") + ")" : k;
const keyForName = k => typeof k === "symbol" ? "[" + (k.description ?? "") + "]" : k;
const findDescriptor = (o, k) => { for (let h = o; isObject(h); h = O.getPrototypeOf(h)) { const d = O.getOwnPropertyDescriptor(h, k); if (d) return [h, d]; } return null; };
const isAccessorOf = (f, st, d) => d.get === f || d.set === f || (st.getter !== U && d.get === st.getter);
const didInstall = (f, st, target, key, has, original, how) => { enter(f, st, SPIES); st.spy = true; st.at = { target, key, has, original, how }; };
const didUninstall = st => { st.at = null; st.lists &= ~SPIES; };
// Puts the property back as it was.
const putBack = (f, st) => {
  const { target, key, has, original, how } = st.at, opaque = (how & 4) !== 0;
  if (how & 1) { if (has) T.part("mockmodule").setExport(target, key, original.value); return; }
  if (how & 2) {    // restoring the spy on the other half of the accessor has put both halves back
    const d = O.getOwnPropertyDescriptor(target, key);
    if (!d || "value" in d || !isAccessorOf(f, st, d)) return;
  }
  if (has) put(target, key, original, opaque);
  else if (opaque) Reflect.deleteProperty(target, key);
  else N.dropRaw(target, key);
};
const clearSpy = (f, st, andReset) => {
  if (andReset) reset(f, st);
  if (st.at) { try { putBack(f, st); } catch (e) { enter(f, st, SPIES); throw e; } }    // still there, so restoreAllMocks() has to find it
  didUninstall(st);
};
const isIndex = k => typeof k === "string" && /^(0|[1-9]\d*)$/.test(k);
const spyOnAs = (vitest, argv) => {
  let object = argv[0];
  const how = argv[2];
  if (argv.length < 2 || !isObject(object)) throw new Error("spyOn(target, prop) expects a target object and a property key");
  let key = argv[1];
  if (typeof key !== "symbol") key = String(key);
  let access = 0;
  if (how) {
    if (how === "get") access = 1; else if (how === "set") access = 2;
    else throw new TypeError("spyOn(target, prop, accessType) expects accessType to be \"get\" or \"set\"");
  }
  // The exports of a module mock are read from the object its factory returned, so the spy goes there.
  if (isNamespace(object)) object = T.part("mockmodule").holderOf(object, key);
  const opaque = isProxy(object), ns = isNamespace(object);
  let found = findDescriptor(object, key), peeked, didPeek = false;
  // An accessor that puts the value in its own place when it is first read (as the lazy exports of node:fs do): the spy goes on the value.
  if (found !== null && access === 0 && !("value" in found[1]) && typeof found[1].get === "function" && !S.has(found[1].get)) { peeked = object[key]; didPeek = true; found = findDescriptor(object, key); }
  const has = found !== null, own = has && found[0] === object, d = has ? found[1] : U, data = has && "value" in d;
  if (access === 0 && (!has || data)) {
    let value;
    if (has) { value = opaque ? object[key] : d.value; if (isObject(value) && S.has(value)) return value; }
    if (ns && !has) throw new TypeError("spyOn(target, prop) expects the module namespace object to export `" + keyForMessage(key) + "`");
    const f = make(vitest), st = S.get(f);
    // A spy that shadows an inherited property is deleted when it is restored, so it has to be configurable.
    const writable = has ? d.writable : true, enumerable = has ? d.enumerable : true, configurable = has ? (own ? d.configurable : true) : true;
    if (has && isCallable(value)) {
      wrapFunction(f, st, value, U);
      if (ns) T.part("mockmodule").setExport(object, key, f); else put(object, key, { value: f, writable, enumerable, configurable }, opaque);
    } else {
      if (key === "prototype" && isCallable(object) && !isProxy(object) && !S.has(object)) throw new Error("Cannot spy on the `prototype` property because it is not a function");
      pushImpl(f, st, VALUE, value);
      if (ns) T.part("mockmodule").setExport(object, key, f); else put(object, key, { get: f, set: f, enumerable, configurable }, opaque);
    }
    didInstall(f, st, object, key, own, own ? d : U, (ns ? 1 : 0) | (opaque ? 4 : 0));
    return f;
  }
  // a getter or a setter of a property, or the method a getter returns
  if (!has) throw new TypeError("spyOn(target, prop, accessType) expects target to have the property `" + keyForMessage(key) + "`");
  if (ns) throw new TypeError("Cannot spy on the " + (access === 1 ? "getter" : "setter") + " of the `" + keyForMessage(key) + "` export because the exports of a module namespace object are not accessors");
  if (key === "prototype" && isCallable(object) && !isProxy(object) && !S.has(object)) throw new Error("Cannot spy on the `prototype` property because it is not a function");
  let get = data ? U : d.get, set = data ? U : d.set;
  let original = access === 2 ? set : get;
  // One mock as both getter and setter is the spy that was made for a value that is no function. It is returned as it is below.
  if (access === 0 && !(get === set && isObject(get) && S.has(get))) {
    original = didPeek ? peeked : object[key];
    if (!isCallable(original)) throw new TypeError("Cannot spy on the `" + keyForMessage(key) + "` property because it is not a function; " + (original === null ? "null" : typeof original) + " given instead");
  }
  if (isObject(original) && S.has(original)) return original;
  const mineOwn = O.getOwnPropertyDescriptor(object, key);
  // The object itself answers for the `length` of an array or the elements of a typed array, so an accessor there would be ignored.
  if (mineOwn && !opaque && ((Array.isArray(object) && key === "length") || (object instanceof RegExp && key === "lastIndex") || (object instanceof String && (key === "length" || isIndex(key))) || (ArrayBuffer.isView(object) && isIndex(key))))
    throw new TypeError("Cannot spy on the " + (access === 2 ? "setter" : "getter") + " of the `" + keyForMessage(key) + "` property because it cannot be redefined");
  const f = make(vitest), st = S.get(f);
  if (isCallable(original)) wrapFunction(f, st, original, U);
  else if (access === 1 && data) pushImpl(f, st, VALUE, d.value);
  if (access === 0) get = st.getter = () => f;
  else if (access === 1) { setName(f, st, "get " + keyForName(key)); get = f; }
  else { setName(f, st, "set " + keyForName(key)); set = f; }
  put(object, key, { get, set, enumerable: d.enumerable, configurable: true }, opaque);    // always configurable, so that restoring can delete or define it again
  didInstall(f, st, object, key, mineOwn !== U, mineOwn, 2 | (opaque ? 4 : 0));
  return f;
};

// ---- all mocks at once
const restoreAll = () => each(SPIES, (f, st) => clearSpy(f, st, !st.vitest));    // vi.restoreAllMocks() keeps the calls and the implementation of a spy
const clearAll = () => each(CALLED, clear);
const resetAll = () => { clearAll(); each(CONFIGURED, resetConfiguration); };
// The next test file has the same globals, so the spies of this file and what it recorded have to go.
// Mocks that were configured stay listed, because a module shared with the next file may own them.
const didFinishTestFile = () => {
  const ofPreload = [];
  let first, failed = false;
  while (lists[SPIES].length) {    // again and again, because a trap of a Proxy hit while one spy is restored may make another
    try {
      each(SPIES, (f, st) => {
        if (st.preload) { ofPreload.push(f); return; }
        try { clearSpy(f, st, !st.vitest); } catch (e) { didUninstall(st); throw e; }
      });
    } catch (e) { if (!failed) { failed = true; first = e; } }
  }
  for (const f of ofPreload) { const st = S.get(f); if (st.at) enter(f, st, SPIES); }
  each(CALLED, (f, st) => { if (st.preload) enter(f, st, CALLED); else clear(f, st); });
  if (failed) throw first;
};

// ---- vi.mockObject: the members of an object as mocks
const KEEP = 0, ARRAY = 1, OBJECT = 2, MODULE = 3, FUNCTION = 4;
const MEMBER = 0, EXPORTS = 1, PROTOTYPE = 2;
const automock = (value, role, spy, leaveAlone) => {
  const replacements = new Map(), pending = [];
  let accessor;
  const kindOf = v => {
    if (!isObject(v) || S.has(v) || v === G) return KEEP;
    if (Array.isArray(v)) return ARRAY;
    // By Object.prototype.toString(), so a Map, a Date, a Promise or an instance with a Symbol.toStringTag stays as it is.
    let tag;
    try { tag = O.prototype.toString.call(v); } catch (e) { tag = isCallable(v) ? "[object Function]" : "[object Object]"; }
    if (tag === "[object Object]") return OBJECT;
    if (tag === "[object Module]") return MODULE;
    if (isCallable(v) && tag.includes("Function")) return FUNCTION;
    return KEEP;
  };
  const moduleObject = () => { const o = O.create(null); O.defineProperty(o, Symbol.toStringTag, { value: "Module", writable: true, enumerable: false, configurable: true }); return o; };
  const replacementFor = (v, role) => {
    if (!isObject(v)) return v;
    const known = replacements.get(v);
    if (known !== U) return known;
    let kind = kindOf(v), r;
    if (kind === KEEP) return v;
    if (kind === ARRAY) r = [];
    else if (kind === OBJECT) {
      // A spy is made in place, so that the methods still find the private fields and the prototype of their `this`.
      let inPlace = spy, done = false;
      if (spy && leaveAlone && role === PROTOTYPE) { r = O.create(v); done = true; }
      else if (role === EXPORTS || (spy && leaveAlone)) {
        const p = O.getPrototypeOf(v);
        if (!isObject(p) || p === O.prototype) { inPlace = false; if (role === EXPORTS) kind = MODULE; }
        else if (spy && leaveAlone) return v;
      }
      if (!done) r = inPlace ? v : kind === MODULE ? moduleObject() : {};
    } else if (kind === MODULE) r = moduleObject();
    else {
      r = make(true);
      const st = S.get(r);
      st.automock = true;
      copyNameAndLength(r, st, v);
      if (spy) setInitial(r, st, v);
    }
    replacements.set(v, r);
    if (kind !== ARRAY || spy) pending.push(v, r, kind);
    return r;
  };
  const mockElements = (original, r) => {
    const n = original.length >>> 0;
    const one = i => { if (i in original) r[i] = replacementFor(original[i], MEMBER); };
    if (n < 4096) for (let i = 0; i < n; i++) one(i); else for (const k of O.keys(original)) { if (isIndex(k) && +k < n) one(+k); }
    r.length = n;
  };
  const mockMembers = (original, r, kind) => {
    // A module that was made from ES syntax (`__esModule`) exports through getters, so those are read. No other getter is called.
    const isModule = kind === MODULE || !!original.__esModule, isFunction = kind === FUNCTION, inPlace = original === r, seen = new Set();
    for (let h = original; h !== O.prototype && h !== Function.prototype && h !== RegExp.prototype; ) {
      for (const k of Reflect.ownKeys(h)) {
        if (seen.has(k)) continue;
        seen.add(k);
        if (isFunction && (k === "length" || k === "name" || k === "arguments" || k === "caller")) continue;
        if (kind === MODULE && k === Symbol.toStringTag) continue;
        const d = O.getOwnPropertyDescriptor(h, k);
        if (!d) continue;
        let v;
        if ("value" in d) v = d.value;
        else if (isModule || !isObject(d.get)) v = original[k];
        else {
          if (inPlace) continue;
          if (!spy) { accessor ??= function () {}; d.get = accessor; if (isObject(d.set)) d.set = accessor; }
          N.putRaw(r, k, d);
          continue;
        }
        const m = replacementFor(v, isFunction && k === "prototype" ? PROTOTYPE : MEMBER);
        if (inPlace) { if (m !== v) Reflect.set(r, k, m); }
        else if (isFunction && k === "prototype") r.prototype = m;
        else N.putRaw(r, k, all(m));
      }
      if (kind === MODULE) break;    // the prototype of a module namespace object is only there to serve `__esModule`
      h = O.getPrototypeOf(h);
      if (!isObject(h)) break;
    }
  };
  const result = replacementFor(value, role);
  while (pending.length) { const kind = pending.pop(), r = pending.pop(), original = pending.pop(); if (kind === ARRAY) mockElements(original, r); else mockMembers(original, r, kind); }
  return result;
};

// ---- the functions of bun:test, jest and vi
const jestMade = f => { const st = isObject(f) ? S.get(f) : U; if (st && !st.vitest) st.jest = true; return f; };
const mock = named("fn", 1, { f(...a) { return mockFn(false, a); } }.f);
const spyOn = named("spyOn", 2, { f(...a) { return spyOnAs(false, a); } }.f);
const restoreAllMocks = named("restoreAllMocks", 2, { f() { restoreAll(); return this; } }.f);
const clearAllMocks = named("clearAllMocks", 2, { f() { clearAll(); return this; } }.f);
const resetAllMocks = named("resetAllMocks", 2, { f() { resetAll(); return this; } }.f);
const isMockFunction = named("isMockFunction", 1, { f(v) { return isObject(v) && S.has(v); } }.f);
const mocked = named("mocked", 1, { f(v) { return v; } }.f);
// A function of another part, which loads when the function is first called.
const later = (part, key, name, length) => named(name, length, { f(...a) { return T.part(part)[key].apply(this, a); } }.f);
const jest = {}, vi = {};
const give = (o, k, v) => { N.define(o, k, all(v)); };
mock.module = later("mockmodule", "mockModule", "module", 2);
mock.restore = restoreAllMocks;
mock.clearAllMocks = clearAllMocks;
mock.resetAllMocks = resetAllMocks;
mock.restoreAllMocks = restoreAllMocks;
give(jest, "fn", named("fn", 1, { f(...a) { return jestMade(mockFn(false, a)); } }.f));
give(jest, "mock", later("mockmodule", "jestMock", "mock", 2));
give(jest, "spyOn", named("spyOn", 2, { f(...a) { return jestMade(spyOnAs(false, a)); } }.f));
give(jest, "restoreAllMocks", restoreAllMocks);
give(jest, "clearAllMocks", clearAllMocks);
give(jest, "resetAllMocks", resetAllMocks);
give(jest, "setTimeout", later("viutils", "setDefaultTimeout", "setTimeout", 1));
give(vi, "fn", named("fn", 1, { f(...a) { return mockFn(true, a); } }.f));
give(vi, "mock", later("mockmodule", "viMock", "mock", 2));
give(vi, "spyOn", named("spyOn", 2, { f(...a) { return spyOnAs(true, a); } }.f));
give(vi, "restoreAllMocks", restoreAllMocks);
give(vi, "resetAllMocks", resetAllMocks);
give(vi, "clearAllMocks", clearAllMocks);
// the timers: js/faketimers.js has them, written to be called with `this` = jest or vi
for (const k of ["setSystemTime", "now", "useFakeTimers", "useRealTimers", "isFakeTimers", "getRealSystemTime", "getMockedSystemTime", "advanceTimersByTime", "advanceTimersByTimeAsync", "advanceTimersToNextTimer", "advanceTimersToNextTimerAsync", "advanceTimersToNextFrame", "runAllTimers", "runAllTimersAsync", "runOnlyPendingTimers", "runOnlyPendingTimersAsync", "runAllTicks", "runAllImmediates", "clearAllTimers", "getTimerCount", "setTimerTickMode"]) {
  const g = function (...a) { return T.part("faketimers").api[k].apply(this, a); };
  give(jest, k, g); give(vi, k, g);
}
for (const [k, n] of [["stubEnv", 2], ["unstubAllEnvs", 0], ["stubGlobal", 2], ["unstubAllGlobals", 0], ["dynamicImportSettled", 0], ["setConfig", 1], ["resetConfig", 0], ["waitFor", 1], ["waitUntil", 1]]) give(vi, k, later("viutils", k, k, n));
give(jest, "doMock", later("mockmodule", "jestDoMock", "doMock", 2));
give(jest, "unmock", later("mockmodule", "jestUnmock", "unmock", 1));
give(jest, "dontMock", later("mockmodule", "jestUnmock", "dontMock", 1));
give(jest, "requireActual", later("mockmodule", "requireActual", "requireActual", 1));
give(jest, "requireMock", later("mockmodule", "requireMock", "requireMock", 1));
give(jest, "createMockFromModule", later("mockmodule", "createMockFromModule", "createMockFromModule", 1));
give(jest, "resetModules", later("mockmodule", "jestResetModules", "resetModules", 0));
give(vi, "doMock", later("mockmodule", "viDoMock", "doMock", 2));
give(vi, "unmock", later("mockmodule", "viUnmock", "unmock", 1));
give(vi, "doUnmock", later("mockmodule", "viDoUnmock", "doUnmock", 1));
give(vi, "importActual", later("mockmodule", "importActual", "importActual", 1));
give(vi, "importMock", later("mockmodule", "importMock", "importMock", 1));
give(vi, "resetModules", later("mockmodule", "viResetModules", "resetModules", 0));
give(vi, "hoisted", later("viutils", "hoisted", "hoisted", 1));
give(jest, "isMockFunction", isMockFunction); give(vi, "isMockFunction", isMockFunction);
give(jest, "mocked", mocked); give(vi, "mocked", mocked);
give(vi, "mockObject", named("mockObject", 1, { f(v, options) { return automock(v, MEMBER, isObject(options) && !!options.spy, false); } }.f));

// ---- the runner: before each test, and after each file
N.isMock = v => S.has(v);
const M = {
  mock, spyOn, jest, vi, isMock: v => isObject(v) && S.has(v), context: () => U,
  // for the other parts of the mocks
  S, make, isNamespace, restoreAll, clearAll, resetAll, isRestoredSpy: v => { const st = isObject(v) ? S.get(v) : U; return !!st && st.spy && !st.at; },
  mockObject: (v, spy, leaveAlone) => automock(v, EXPORTS, spy, leaveAlone),
  fileEnd: [], resets: [],
  viConfig: null,    // what vi.setConfig() set (js/viutils.js)
};
// Before each test: what vi.setConfig(), bunfig.toml or the command line ask for; a test of Vitest's flavour starts with clear mocks.
const RESETS = ["restoreMocks", "mockReset", "clearMocks", "unstubEnvs", "unstubGlobals"];
T.atTestStart.push(s => {
  const vitest = !!(s && s.entry && s.entry.vitest), set = M.viConfig, configured = T.opt.resets;
  for (let i = 0; i < RESETS.length; i++) {
    if (!((set !== null ? set.resets[i] : U) ?? (configured ? configured[RESETS[i]] : U) ?? (vitest && i === 2))) continue;
    if (i === 0) restoreAll(); else if (i === 1) resetAll(); else if (i === 2) clearAll();
    else if (i === 3) T.part("viutils").unstubEnvs(); else T.part("viutils").unstubGlobals();
  }
});
T.atFileEnd.push(async () => {
  let first, failed = false;
  for (const g of [didFinishTestFile, ...M.fileEnd]) { try { await g(); } catch (e) { if (!failed) { failed = true; first = e; } } }
  if (failed) T.unhandled(first);
});
M.resetForFile = () => {
  for (const l of [CALLED, CONFIGURED, SPIES]) { for (const r of lists[l]) { const f = r.deref(), st = f && S.get(f); if (st) st.lists &= ~l; } lists[l] = []; }
  for (const g of M.resets) g();
};
return M;
