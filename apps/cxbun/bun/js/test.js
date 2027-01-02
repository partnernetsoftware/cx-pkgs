// bun:test: describe, test, hooks, expect. The runner calls N.runTests() when the file has been read.
const AF = f => f;
const root = { name: "", kids: [], before: [], after: [], beforeEach: [], afterEach: [], up: null };
let at = root, total = 0;
const result = { pass: 0, fail: 0, skip: 0, todo: 0, expects: 0, only: false };
const fmt = (name, a) => { let i = 0; const n = String(name).replace(/%([%sdifjoOp#])/g, (m, c) => { if (c === "%") return "%"; if (c === "#") return m; if (i >= a.length) return m; const v = a[i++]; return c === "s" ? (typeof v === "string" ? v : typeof v === "object" || typeof v === "function" ? N.inspect(v) : String(v)) : c === "d" || c === "i" ? String(+v) : c === "f" ? String(parseFloat(v)) : c === "j" ? JSON.stringify(v) : N.inspect(v); }); return n; };
const table = (rows, name, one) => { rows.forEach((r, k) => { const a = Array.isArray(r) ? r : [r]; let n = typeof name === "function" ? name.name : String(name); if (!Array.isArray(r) && r !== null && typeof r === "object") n = n.replace(/\$([A-Za-z_][\w.]*)/g, (m, p) => { let v = r; for (const q of p.split(".")) v = v?.[q]; return v === undefined ? m : typeof v === "string" ? v : N.inspect(v); }); one(fmt(n, a).replace(/%#/g, k), a); }); };
const addTest = mode => (name, f, opt) => { if (typeof f !== "function" && typeof opt === "function") [f, opt] = [opt, f]; if (typeof name === "function" && f === undefined) f = name; if (mode === "only") result.only = true; at.kids.push({ test: true, name: typeof name === "function" ? name.name : String(name), f, mode: f === undefined && mode === "" ? "todo" : mode, up: at, opt: typeof opt === "number" ? { timeout: opt } : opt ?? {} }); };
const addGroup = mode => (name, f, opt) => {
  if (typeof name === "function" && f === undefined) { f = name; name = f.name; }
  if (typeof f !== "function" && typeof opt === "function") f = opt;
  const g = { name: typeof name === "function" ? name.name : String(name), kids: [], before: [], after: [], beforeEach: [], afterEach: [], up: at, mode }, was = at;
  if (mode === "only") result.only = true;
  at.kids.push(g);
  at = g;
  try { const r = f?.(); if (r && typeof r.then === "function") N.wait(r); } finally { at = was; }
};
const family = make => {
  const f = make("");
  const mods = (t, mode) => { t.each = rows => (name, fn, opt) => table([...rows], name, (n, a) => make(mode)(n, function () { return fn.apply(this, a); }, opt)); };
  mods(f, "");
  for (const m of ["skip", "todo", "only", "failing", "concurrent", "serial"]) { f[m] = make(m === "concurrent" || m === "serial" ? "" : m); mods(f[m], m === "concurrent" || m === "serial" ? "" : m); f[m].if = c => c ? f[m] : f; }
  for (const m of ["concurrent", "serial", "only", "failing"]) { const g = f[m]; g.skip = f.skip; g.todo = f.todo; g.only = f.only; g.failing = f.failing; g.skipIf = c => c ? f.skip : g; g.todoIf = c => c ? f.todo : g; g.failingIf = c => c ? f.failing : g; g.if = c => c ? g : m === "only" || m === "failing" ? f : f.skip; }
  // each of them can be followed by any other: what is skipped or a todo stays so
  for (const m of ["skip", "todo"]) { const g = f[m]; for (const k of ["concurrent", "serial", "only", "failing", "skip", "todo"]) g[k] ??= g; g.skipIf = c => c ? f.skip : g; g.todoIf = c => c ? f.todo : g; g.failingIf = g.concurrentIf = g.serialIf = () => g; }
  f.concurrent.each = f.serial.each = f.each;
  f.if = c => c ? f : f.skip;
  f.skipIf = c => c ? f.skip : f;
  f.todoIf = c => c ? f.todo : f;
  f.failingIf = c => c ? f.failing : f;
  f.concurrentIf = f.serialIf = () => f;
  return f;
};
const test = family(addTest), describe = family(addGroup);
const hook = k => f => { (at ?? root)[k].push(f); };
const finished = [];

// ---- equality
const { cls, isA, own, equals, matches } = N.load("equal")(N, G);
const asym = (test, show) => { const o = { not_: false, [isA]: test, toString: () => show, [Symbol.for("nodejs.util.inspect.custom")]: () => show }; return o; };
const typed = (v, T) => T === String ? typeof v === "string" || v instanceof String : T === Number ? typeof v === "number" || v instanceof Number : T === Boolean ? typeof v === "boolean" || v instanceof Boolean : T === Function ? typeof v === "function" : T === Object ? typeof v === "object" : T === Symbol ? typeof v === "symbol" : typeof BigInt !== "undefined" && T === BigInt ? typeof v === "bigint" : v instanceof T;
const asymmetric = not => {
  const w = f => not ? v => !f(v) : f, p = not ? "Not" : "";
  return {
    any: T => asym(w(v => typed(v, T)), "Any<" + T.name + ">"),
    anything: () => asym(w(v => v != null), "Anything"),
    stringContaining: s => asym(w(v => typeof v === "string" && v.includes(s)), "String" + p + "Containing " + JSON.stringify(s)),
    stringMatching: r => asym(w(v => typeof v === "string" && (typeof r === "string" ? v.includes(r) : r.test(v))), "String" + p + "Matching " + r),
    arrayContaining: a => asym(w(v => Array.isArray(v) && a.every(x => v.some(y => equals(y, x)))), "Array" + p + "Containing " + N.inspect(a)),
    objectContaining: o => asym(w(v => v != null && own(o, true).every(k => k in Object(v) && equals(v[k], o[k]))), "Object" + p + "Containing " + N.inspect(o)),
    closeTo: (n, d = 2) => asym(w(v => typeof v === "number" && (v === n || Math.abs(v - n) < 10 ** -d / 2)), "NumberCloseTo " + n),
  };
};

// ---- expect
class Failure extends Error { constructor(m) { super(m); this.name = "Error"; } }
const show = v => { N.domDepth = 0; try { return N.inspect(v, { depth: 8 }); } finally { N.domDepth = -1; } };
let asserts = null, snapshots = null, snapCount;
const strip = s => { const l = s.split("\n"); if (l.length < 2 || l[0].trim() !== "") return s; l.shift(); if (l[l.length - 1].trim() === "") l.pop(); const n = Math.min(...l.filter(x => x.trim()).map(x => /^\s*/.exec(x)[0].length)); return l.map(x => x.slice(n)).join("\n"); };
const pretty = (v, pad = "") => {    // the layout of snapshots
  const p2 = pad + "  ";
  if (typeof v === "string") return '"' + v.replace(/\\/g, "\\\\").replace(/"/g, '"') + '"';
  if (v === null || typeof v !== "object") return typeof v === "function" ? "[Function" + (v.name ? ": " + v.name : "") + "]" : Object.is(v, -0) ? "-0" : String(v);
  if (v[isA]) return String(v);
  const c = cls(v);
  if (c === 1) return v.length ? "[\n" + Array.from(v, x => p2 + pretty(x, p2) + ",\n").join("") + pad + "]" : "[]";
  if (c === 3) return "[" + v.name + ": " + v.message + "]";
  if (c === 8) return v.toISOString();
  if (c === 15) return String(v);
  if (c === 9) return v.size ? "Map {\n" + [...v].map(([k, x]) => p2 + pretty(k, p2) + " => " + pretty(x, p2) + ",\n").join("") + pad + "}" : "Map {}";
  if (c === 10) return v.size ? "Set {\n" + [...v].map(x => p2 + pretty(x, p2) + ",\n").join("") + pad + "}" : "Set {}";
  const ks = Object.keys(v).sort(), n = Object.getPrototypeOf(v) === null ? "" : v.constructor?.name, h = n && n !== "Object" ? n + " " : "";
  return ks.length ? h + "{\n" + ks.map(k => p2 + '"' + k + '": ' + pretty(v[k], p2) + ",\n").join("") + pad + "}" : h + "{}";
};
const thrown = (e, want) => {
  if (want === undefined) return true;
  const m = e !== null && typeof e === "object" && "message" in e ? String(e.message) : String(e);
  if (typeof want === "string") return m.includes(want);
  if (cls(want) === 15) return want.test(m);
  if (typeof want === "function") return e instanceof want;
  if (want[isA]) return want[isA](e);
  if (want instanceof Error) return m === want.message;
  return matches(e, want);
};
// what F throws, or what the promise that it returns is rejected with
const thrownBy = f => { try { const r = f(); if (r && typeof r.then === "function" && cls(r) === 11) N.wait(r); } catch (e) { return { e }; } return null; };
const matchers = {
  toBe: (a, b) => [Object.is(a, b), b], toEqual: (a, b) => [equals(a, b), b], toStrictEqual: (a, b) => [equals(a, b, true), b],
  toBeUndefined: a => [a === undefined], toBeDefined: a => [a !== undefined], toBeNull: a => [a === null], toBeTruthy: a => [!!a], toBeFalsy: a => [!a], toBeNaN: a => [a !== a], toBeNil: a => [a == null],
  toBeTrue: a => [a === true], toBeFalse: a => [a === false], toBeArray: a => [Array.isArray(a)], toBeArrayOfSize: (a, n) => [Array.isArray(a) && a.length === n, n], toBeString: a => [typeof a === "string"], toBeNumber: a => [typeof a === "number"], toBeBoolean: a => [typeof a === "boolean"],
  toBeFunction: a => [typeof a === "function"], toBeObject: a => [typeof a === "object" && a !== null], toBeSymbol: a => [typeof a === "symbol"], toBeInteger: a => [Number.isInteger(a)], toBeFinite: a => [Number.isFinite(a)], toBePositive: a => [a > 0], toBeNegative: a => [a < 0], toBeOdd: a => [Math.abs(a % 2) === 1], toBeEven: a => [a % 2 === 0],
  toBeDate: a => [cls(a) === 8], toBeValidDate: a => [cls(a) === 8 && !isNaN(a)], toBeTypeOf: (a, t) => [typeof a === t, t], toBeWithin: (a, x, y) => [a >= x && a < y, x], toBeOneOf: (a, l) => [[...l].some(x => equals(a, x)), l], toSatisfy: (a, f) => [!!f(a)],
  toBeEmpty: a => [a == null ? false : typeof a === "string" || Array.isArray(a) ? a.length === 0 : a.size !== undefined ? a.size === 0 : typeof a[Symbol.iterator] === "function" ? a[Symbol.iterator]().next().done : Object.keys(a).length === 0], toBeEmptyObject: a => [Object.keys(a).length === 0],
  toBeInstanceOf: (a, T) => [a instanceof T, T], toBeGreaterThan: (a, b) => [a > b, b], toBeGreaterThanOrEqual: (a, b) => [a >= b, b], toBeLessThan: (a, b) => [a < b, b], toBeLessThanOrEqual: (a, b) => [a <= b, b],
  toBeCloseTo: (a, b, d = 2) => [a === b || Math.abs(a - b) < 10 ** -d / 2, b],
  toContain: (a, b) => [typeof a === "string" ? a.includes(b) : [...a].some(x => Object.is(x, b) || x === b), b], toContainEqual: (a, b) => [typeof a === "string" ? a.includes(b) : [...a].some(x => equals(x, b)), b],
  toInclude: (a, b) => [a.includes(b), b], toIncludeRepeated: (a, b, n) => [a.split(b).length - 1 === n, b], toStartWith: (a, b) => [a.startsWith(b), b], toEndWith: (a, b) => [a.endsWith(b), b], toEqualIgnoringWhitespace: (a, b) => [a.replace(/\s/g, "") === b.replace(/\s/g, ""), b],
  toContainKey: (a, k) => [Object.hasOwn(a, k), k], toContainKeys: (a, k) => [k.every(x => Object.hasOwn(a, x)), k], toContainAllKeys: (a, k) => [Object.keys(a).length === k.length && k.every(x => Object.hasOwn(a, x)), k], toContainAnyKeys: (a, k) => [k.some(x => Object.hasOwn(a, x)), k],
  toContainValue: (a, v) => [Object.values(a).some(x => equals(x, v)), v], toContainValues: (a, v) => [v.every(y => Object.values(a).some(x => equals(x, y))), v], toContainAllValues: (a, v) => [Object.values(a).length === v.length && v.every(y => Object.values(a).some(x => equals(x, y))), v], toContainAnyValues: (a, v) => [v.some(y => Object.values(a).some(x => equals(x, y))), v],
  toHaveLength: (a, n) => [a.length === n, n], toMatch: (a, r) => [typeof r === "string" ? a.includes(r) : r.test(a), r], toMatchObject: (a, b) => [matches(a, b), b],
  toHaveProperty: (a, p, ...v) => { let o = a; const ks = Array.isArray(p) ? p : String(p).replace(/\[(\w+)\]/g, ".$1").split(".").filter(x => x !== ""); for (const k of ks) { if (o == null || !(k in Object(o))) return [false, p]; o = o[k]; } return [!v.length || equals(o, v[0]), v.length ? v[0] : p]; },
  toThrow: (a, want) => { let e, did = false; if (typeof a === "function") { const t = thrownBy(a); if (t) { e = t.e; did = true; } } else if (a instanceof Error) { e = a; did = true; } return [did && thrown(e, want), want, did ? e : undefined]; },
  toHaveBeenCalled: f => [f.mock.calls.length > 0], toHaveBeenCalledTimes: (f, n) => [f.mock.calls.length === n, n], toHaveBeenCalledOnce: f => [f.mock.calls.length === 1], toHaveBeenCalledWith: (f, ...a) => [f.mock.calls.some(c => equals(c, a)), a], toHaveBeenLastCalledWith: (f, ...a) => [equals(f.mock.calls.at(-1), a), a], toHaveBeenNthCalledWith: (f, n, ...a) => [equals(f.mock.calls[n - 1], a), a],
  toHaveReturned: f => [f.mock.results.some(r => r.type === "return")], toHaveReturnedWith: (f, v) => [f.mock.results.some(r => r.type === "return" && equals(r.value, v)), v], toHaveReturnedTimes: (f, n) => [f.mock.results.filter(r => r.type === "return").length === n, n],
  toMatchInlineSnapshot: (a, p, s) => { if (typeof p === "string") s = p; if (s === undefined) return [true]; const t = strip(s), g = pretty(a); return [g === t || g.trim() === t.trim(), t]; },
  toMatchSnapshot: (a, hint) => { const n = typeof hint === "string" ? name(now) + ": " + hint : name(now), k = (snapCount.get(n) ?? 0) + 1; snapCount.set(n, k); const s = snapshot()?.[n + " " + k]; if (s === undefined) return [true]; const t = strip(s), g = pretty(a); return [g === t || g.trim() === t.trim(), t]; },
  toThrowErrorMatchingInlineSnapshot: (f, s) => { const t = thrownBy(f); if (t) { const { e } = t; return s === undefined ? [true] : [pretty(e.message).trim() === strip(s).trim() || "[" + e.name + ": " + e.message + "]" === strip(s).trim(), s]; } return [false]; },
  toThrowErrorMatchingSnapshot: f => [!!thrownBy(f)],
  pass: () => [true], fail: (a, m) => [false, m],
};
matchers.toThrowError = matchers.toThrow; matchers.toBeCalled = matchers.toHaveBeenCalled; matchers.toBeCalledTimes = matchers.toHaveBeenCalledTimes; matchers.toBeCalledWith = matchers.toHaveBeenCalledWith; matchers.lastCalledWith = matchers.toHaveBeenLastCalledWith;
let now = null;
const name = t => { const p = []; for (let q = t; q && q !== root; q = q.up) p.unshift(q.name); return p.join(" "); };
const snapshot = () => { if (snapshots === null) { snapshots = {}; try { const m = N.builtin("fs"), i = N.main.lastIndexOf("/"); const t = m.readFileSync(N.main.slice(0, i) + "/__snapshots__" + N.main.slice(i) + ".snap", "utf8"); new Function("exports", t)(snapshots); } catch {} } return snapshots; };
class Expect {
  constructor(v, msg) { this.v_ = v; this.m_ = msg; this.not_ = false; this.mode_ = ""; }
  get not() { const e = new Expect(this.v_, this.m_); e.not_ = !this.not_; e.mode_ = this.mode_; return e; }
  get resolves() { const e = new Expect(this.v_, this.m_); e.not_ = this.not_; e.mode_ = "resolves"; return e; }
  get rejects() { const e = new Expect(this.v_, this.m_); e.not_ = this.not_; e.mode_ = "rejects"; return e; }
}
const judge = (x, k, v, args) => {
  const r = matchers[k](v, ...args), ok = r[0];
  if (ok === x.not_) throw new Failure((x.m_ ? x.m_ + "\n\n" : "") + "expect(received)" + (x.not_ ? ".not" : "") + "." + k + "(" + (args.length ? "expected" : "") + ")\n\n" + (args.length ? "Expected: " + (x.not_ ? "not " : "") + show(r[1]) + "\n" : "") + "Received: " + show(r.length > 2 ? r[2] : v) + "\n");
};
const install = k => N.define(Expect.prototype, k, { configurable: true, writable: true, value(...args) {
  result.expects++;
  if (asserts) asserts.n++;
  if (!this.mode_) return judge(this, k, this.v_, args);
  const p = typeof this.v_ === "function" ? this.v_() : this.v_, yes = this.mode_ === "resolves";
  return Promise.resolve(p).then(v => { if (!yes) throw new Failure("expect(received).rejects." + k + "()\n\nExpected promise that rejects\nReceived promise that resolved: " + show(v) + "\n"); return judge(this, k, v, args); }, e => { if (yes) throw new Failure("expect(received).resolves." + k + "()\n\nExpected promise that resolves\nReceived promise that rejected: " + show(e) + "\n"); return judge(this, k, k === "toThrow" || k === "toThrowError" ? () => { throw e; } : e, args); });
} });
for (const k of Object.keys(matchers)) install(k);
const expect = (v, m) => new Expect(v, m);
Object.assign(expect, asymmetric(false), {
  not: asymmetric(true), assertions(n) { asserts = { want: n, n: 0 }; }, hasAssertions() { asserts = { want: -1, n: 0 }; }, unreachable(m) { throw new Failure(m ? String(m) : "reached unreachable code"); }, addSnapshotSerializer() {},
  extend(o) { for (const k of Object.keys(o)) { matchers[k] = (a, ...args) => { let r = o[k].call({ equals, utils: { stringify: show, printReceived: show, printExpected: show, matcherHint: x => x }, isNot: false }, a, ...args); if (r && typeof r.then === "function") r = N.wait(r); return [r.pass, r.message]; }; install(k); expect[k] = (...args) => asym(v => o[k].call({ equals }, v, ...args).pass, k); } },
});

// ---- mocks
const spies = [];
const mock = impl => {
  let once = [];
  const st = { calls: [], results: [], instances: [], contexts: [], invocationCallOrder: [], get lastCall() { return st.calls.at(-1); } };
  const f = function (...a) {
    st.calls.push(a); st.instances.push(this); st.contexts.push(this); st.invocationCallOrder.push(++total);
    const g = once.length ? once.shift() : impl;
    try { const v = g ? new.target ? new g(...a) : g.apply(this, a) : undefined; st.results.push({ type: "return", value: v }); return v; } catch (e) { st.results.push({ type: "throw", value: e }); throw e; }
  };
  const first = impl;
  f.mock = st;
  return Object.assign(f, { mockImplementation(g) { impl = g; return f; }, mockImplementationOnce(g) { once.push(g); return f; }, mockReturnValue(v) { impl = () => v; return f; }, mockReturnValueOnce(v) { once.push(() => v); return f; }, mockResolvedValue(v) { impl = async () => v; return f; }, mockResolvedValueOnce(v) { once.push(async () => v); return f; }, mockRejectedValue(e) { impl = async () => { throw e; }; return f; }, mockRejectedValueOnce(e) { once.push(async () => { throw e; }); return f; }, mockReturnThis() { impl = function () { return this; }; return f; }, mockClear() { st.calls = []; st.results = []; st.instances = []; st.contexts = []; st.invocationCallOrder = []; return f; }, mockReset() { f.mockClear(); once = []; impl = undefined; return f; }, mockRestore() { f.mockReset(); impl = first; }, getMockImplementation: () => impl, mockName(n) { f.n_ = n; return f; }, getMockName: () => f.n_ ?? "mock" });
};
const spyOn = (o, k) => { const was = o[k], own = Object.hasOwn(o, k), f = mock(was); f.mockRestore = () => { if (own) o[k] = was; else delete o[k]; }; spies.push(f); o[k] = f; return f; };
mock.restore = () => { for (const s of spies) s.mockRestore(); spies.length = 0; };
mock.clearAllMocks = () => { for (const s of spies) s.mockClear(); };
mock.module = () => { throw new Error("mock.module is not in cxbun yet"); };

// ---- running
// An error that nobody took, or the rejection of a promise that nobody heard: the test that runs fails with it at once. Between two tests it is counted.
let hurt = null;
const stray = e => { if (hurt) { hurt(e); return true; } if (/^timed out after \d+ms$/.test(e?.message)) return true; result.errors = (result.errors ?? 0) + 1; N.write(2, "\n# Unhandled error between tests\n-------------------------------\n" + N.inspect(e, { raw: true }).trimEnd() + "\n-------------------------------\n\n"); return true; };
const dim = s => s;
const run1 = async (f, ms, self) => {
  if (!f) return;
  const c = Promise.withResolvers();
  c.promise.catch(() => {});
  hurt = c.reject;
  let r;
  try {
  if (f.length > 0 && self !== "hookless") r = new Promise((ok, bad) => { const d = e => e ? bad(e) : ok(); const q = N.within(f, ms, d); if (q && typeof q.then === "function") q.then(undefined, bad); });
  else r = N.within(f, ms);
  if (r && typeof r.then === "function") { let t; try { await Promise.race([r, c.promise, new Promise((_, bad) => { t = setTimeout(() => bad(new Failure("timed out after " + ms + "ms")), ms); })]); } finally { clearTimeout(t); N.within(); } }
  N.within();
  await Promise.race([c.promise, new Promise(ok => { N.due.push(ok); })]);    // a rejection is unheard when no job is left
  } finally { hurt = null; }
};
const mode = t => { for (let q = t; q; q = q.up) if (q.mode === "skip" || q.mode === "todo") return q.mode; return t.mode; };
const isOnly = t => { for (let q = t; q; q = q.up) if (q.mode === "only") return true; return false; };
const hasOnly = g => g.test ? isOnly(g) : isOnly(g) || g.kids.some(hasOnly);
const filter = N.testFilter ? new RegExp(N.testFilter) : null;
const chosen = t => !filter || filter.test(name(t));
const active = g => g.test ? chosen(g) && mode(g) !== "skip" && mode(g) !== "todo" && (!result.only || isOnly(g)) : g.kids.some(active);
let defaultTimeout = Number(N.testLimit) || 5000;
let left = 0;    // tests whose names the option -t does not take
// a test that ran out of time leaves no process behind
const rest = e => { const n = /^timed out after \d+ms$/.test(e?.message) ? N.killRest() : 0; if (n) N.write(2, "killed " + n + " dangling process" + (n === 1 ? "" : "es") + "\n"); };
const runTest = async t => {
  const m = mode(t), label = (() => { const p = []; for (let q = t; q && q !== root; q = q.up) p.unshift(q.name); return p.join(" > "); })();
  if (!chosen(t)) { left++; return; }
  if (m === "skip" || m === "todo" || (result.only && !isOnly(t))) { if (m === "todo") result.todo++; else result.skip++; N.write(2, (m === "todo" ? "(todo) " : "(skip) ") + label + "\n"); return; }
  const chain = [];
  for (let q = t.up; q; q = q.up) chain.unshift(q);
  let err, bad = false;
  now = t;
  asserts = null;
  const ms = t.opt?.timeout || defaultTimeout, tries = 1 + (t.opt?.retry ?? 0);
  for (let k = 0; k < tries; k++) {
    bad = false;
    try { for (const g of chain) for (const f of g.beforeEach) await run1(f, ms); await run1(t.f, ms); if (asserts && (asserts.want < 0 ? asserts.n === 0 : asserts.n !== asserts.want)) throw new Failure("expected " + (asserts.want < 0 ? "at least 1" : asserts.want) + " assertion" + (asserts.want === 1 ? "" : "s") + ", but test ended with " + asserts.n); } catch (e) { err = e; bad = true; rest(e); }
    try { for (const g of [...chain].reverse()) for (const f of g.afterEach) await run1(f, ms); while (finished.length) await finished.pop()(); } catch (e) { if (!bad) { err = e; bad = true; } }
    if (!bad) break;
  }
  if (m === "failing") { bad = !bad; if (bad) err = new Failure("this test is marked as failing but it passed"); }
  if (bad) { result.fail++; N.write(2, N.inspect(err, { raw: true }) + "\n(fail) " + label + "\n"); } else { result.pass++; N.write(2, "(pass) " + label + "\n"); }
  now = null;
};
const runGroup = async g => {
  const go = active(g);
  let bad = null;
  if (go) for (const f of g.before) try { await run1(f, defaultTimeout * 2); } catch (e) { bad = e; N.write(2, N.inspect(e, { raw: true }) + "\n(fail) " + (g.name || "beforeAll") + " (beforeAll)\n"); }
  for (const k of g.kids) { if (bad) { const fail = q => { if (q.test) { if (chosen(q)) result.fail++; else left++; } else q.kids.forEach(fail); }; fail(k); } else if (k.test) await runTest(k); else await runGroup(k); }
  if (go) for (const f of g.after) try { await run1(f, defaultTimeout * 2); } catch (e) { result.fail++; N.write(2, N.inspect(e, { raw: true }) + "\n(fail) (afterAll)\n"); }
};
snapCount = new Map();
N.runTests = async () => {
  N.stray = stray;
  await runGroup(root);
  const r = result, n = r.pass + r.fail + r.skip + r.todo;
  if (filter && !n) { N.write(2, "error: regex " + JSON.stringify(N.testFilter) + " matched 0 tests. Searched 1 file (skipping " + left + " test" + (left === 1 ? "" : "s") + ")\n"); return 1; }
  N.write(2, "\n " + r.pass + " pass\n" + (r.skip ? " " + r.skip + " skip\n" : left ? " " + left + " filtered out\n" : "") + (r.todo ? " " + r.todo + " todo\n" : "") + " " + r.fail + " fail\n" + (r.errors ? " " + r.errors + " error" + (r.errors === 1 ? "" : "s") + "\n" : "") + (r.expects ? " " + r.expects + " expect() calls\n" : "") + "Ran " + n + " test" + (n === 1 ? "" : "s") + " across 1 file.\n");
  return r.fail || r.errors ? 1 : 0;
};
const jest = { fn: mock, spyOn, restoreAllMocks: mock.restore, clearAllMocks: mock.clearAllMocks, setTimeout(ms) { defaultTimeout = ms; }, useFakeTimers() { throw new Error("fake timers are not in cxbun yet"); }, useRealTimers() {} };
const exports = { test, it: test, describe, expect, mock, spyOn, jest, vi: jest, beforeAll: hook("before"), afterAll: hook("after"), beforeEach: hook("beforeEach"), afterEach: hook("afterEach"), onTestFinished(f) { finished.push(f); }, setDefaultTimeout(ms) { defaultTimeout = ms; }, xit: test.skip, xtest: test.skip, xdescribe: describe.skip, expectTypeOf: () => new Proxy(() => {}, {}) };
for (const k of ["test", "it", "describe", "expect", "beforeAll", "afterAll", "beforeEach", "afterEach", "jest", "xit", "xtest", "xdescribe"]) N.define(G, k, { value: exports[k], writable: true, configurable: true });
return exports;
