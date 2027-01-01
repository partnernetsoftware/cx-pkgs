// bun:test: expect and its matchers. Loaded by js/test.js at the first expect(); N.T is described there.
// Gives {make(argc, value, message), expectTypeOf, assertType} and puts what stands on `expect` itself on T.expect.
const T = N.T, expect = T.expect;
const { cls, isA, own, equals, matches } = N.load("equal")(N, G);
const asym = (test, show) => { const o = { not_: false, [isA]: test, toString: () => show, [Symbol.for("nodejs.util.inspect.custom")]: () => show }; return o; };
const typed = (v, C) => C === String ? typeof v === "string" || v instanceof String : C === Number ? typeof v === "number" || v instanceof Number : C === Boolean ? typeof v === "boolean" || v instanceof Boolean : C === Function ? typeof v === "function" : C === Object ? typeof v === "object" : C === Symbol ? typeof v === "symbol" : typeof BigInt !== "undefined" && C === BigInt ? typeof v === "bigint" : v instanceof C;
const asymmetric = not => {
  const w = f => not ? v => !f(v) : f, p = not ? "Not" : "";
  return {
    any: C => asym(w(v => typed(v, C)), "Any<" + C.name + ">"),
    anything: () => asym(w(v => v != null), "Anything"),
    stringContaining: s => asym(w(v => typeof v === "string" && v.includes(s)), "String" + p + "Containing " + JSON.stringify(s)),
    stringMatching: r => asym(w(v => typeof v === "string" && (typeof r === "string" ? v.includes(r) : r.test(v))), "String" + p + "Matching " + r),
    arrayContaining: a => asym(w(v => Array.isArray(v) && a.every(x => v.some(y => equals(y, x)))), "Array" + p + "Containing " + N.inspect(a)),
    objectContaining: o => asym(w(v => v != null && own(o, true).every(k => k in Object(v) && equals(v[k], o[k]))), "Object" + p + "Containing " + N.inspect(o)),
    closeTo: (n, d = 2) => asym(w(v => typeof v === "number" && (v === n || Math.abs(v - n) < 10 ** -d / 2)), "NumberCloseTo " + n),
  };
};

class Failure extends Error { constructor(m) { super(m); this.name = "Error"; } }
const show = v => { N.domDepth = 0; try { return N.inspect(v, { depth: 8 }); } finally { N.domDepth = -1; } };
const strip = s => { const l = s.split("\n"); if (l.length < 2 || l[0].trim() !== "") return s; l.shift(); if (l[l.length - 1].trim() === "") l.pop(); const n = Math.min(...l.filter(x => x.trim()).map(x => /^\s*/.exec(x)[0].length)); return l.map(x => x.slice(n)).join("\n"); };
const pretty = v => T.part("snapshot").format(v);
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
const matchers = {
  toBe: (a, b) => [Object.is(a, b), b], toEqual: (a, b) => [equals(a, b), b], toStrictEqual: (a, b) => [equals(a, b, true), b],
  toBeUndefined: a => [a === undefined], toBeDefined: a => [a !== undefined], toBeNull: a => [a === null], toBeTruthy: a => [!!a], toBeFalsy: a => [!a], toBeNaN: a => [a !== a], toBeNil: a => [a == null],
  toBeTrue: a => [a === true], toBeFalse: a => [a === false], toBeArray: a => [Array.isArray(a)], toBeArrayOfSize: (a, n) => [Array.isArray(a) && a.length === n, n], toBeString: a => [typeof a === "string"], toBeNumber: a => [typeof a === "number"], toBeBoolean: a => [typeof a === "boolean"],
  toBeFunction: a => [typeof a === "function"], toBeObject: a => [typeof a === "object" && a !== null], toBeSymbol: a => [typeof a === "symbol"], toBeInteger: a => [Number.isInteger(a)], toBeFinite: a => [Number.isFinite(a)], toBePositive: a => [a > 0], toBeNegative: a => [a < 0], toBeOdd: a => [Math.abs(a % 2) === 1], toBeEven: a => [a % 2 === 0],
  toBeDate: a => [cls(a) === 8], toBeValidDate: a => [cls(a) === 8 && !isNaN(a)], toBeTypeOf: (a, t) => [typeof a === t, t], toBeWithin: (a, x, y) => [a >= x && a < y, x], toBeOneOf: (a, l) => [[...l].some(x => equals(a, x)), l], toSatisfy: (a, f) => [!!f(a)],
  toBeEmpty: a => [a == null ? false : typeof a === "string" || Array.isArray(a) ? a.length === 0 : a.size !== undefined ? a.size === 0 : typeof a[Symbol.iterator] === "function" ? a[Symbol.iterator]().next().done : Object.keys(a).length === 0], toBeEmptyObject: a => [Object.keys(a).length === 0],
  toBeInstanceOf: (a, C) => [a instanceof C, C], toBeGreaterThan: (a, b) => [a > b, b], toBeGreaterThanOrEqual: (a, b) => [a >= b, b], toBeLessThan: (a, b) => [a < b, b], toBeLessThanOrEqual: (a, b) => [a <= b, b],
  toBeCloseTo: (a, b, d = 2) => [a === b || Math.abs(a - b) < 10 ** -d / 2, b],
  toContain: (a, b) => [typeof a === "string" ? a.includes(b) : [...a].some(x => Object.is(x, b) || x === b), b], toContainEqual: (a, b) => [typeof a === "string" ? a.includes(b) : [...a].some(x => equals(x, b)), b],
  toInclude: (a, b) => [a.includes(b), b], toIncludeRepeated: (a, b, n) => [a.split(b).length - 1 === n, b], toStartWith: (a, b) => [a.startsWith(b), b], toEndWith: (a, b) => [a.endsWith(b), b], toEqualIgnoringWhitespace: (a, b) => [a.replace(/\s/g, "") === b.replace(/\s/g, ""), b],
  toContainKey: (a, k) => [Object.hasOwn(a, k), k], toContainKeys: (a, k) => [k.every(x => Object.hasOwn(a, x)), k], toContainAllKeys: (a, k) => [Object.keys(a).length === k.length && k.every(x => Object.hasOwn(a, x)), k], toContainAnyKeys: (a, k) => [k.some(x => Object.hasOwn(a, x)), k],
  toContainValue: (a, v) => [Object.values(a).some(x => equals(x, v)), v], toContainValues: (a, v) => [v.every(y => Object.values(a).some(x => equals(x, y))), v], toContainAllValues: (a, v) => [Object.values(a).length === v.length && v.every(y => Object.values(a).some(x => equals(x, y))), v], toContainAnyValues: (a, v) => [v.some(y => Object.values(a).some(x => equals(x, y))), v],
  toHaveLength: (a, n) => [a.length === n, n], toMatch: (a, r) => [typeof r === "string" ? a.includes(r) : r.test(a), r], toMatchObject: (a, b) => [matches(a, b), b],
  toHaveProperty: (a, p, ...v) => { let o = a; const ks = Array.isArray(p) ? p : String(p).replace(/\[(\w+)\]/g, ".$1").split(".").filter(x => x !== ""); for (const k of ks) { if (o == null || !(k in Object(o))) return [false, p]; o = o[k]; } return [!v.length || equals(o, v[0]), v.length ? v[0] : p]; },
  toThrow: (a, want) => { let e, did = false; if (typeof a === "function") { try { const r = a(); if (r && typeof r.then === "function" && cls(r) === 11) { try { N.wait(r); } catch (x) { e = x; did = true; } } } catch (x) { e = x; did = true; } } else if (a instanceof Error) { e = a; did = true; } return [did && thrown(e, want), want, did ? e : undefined]; },
  toHaveBeenCalled: f => [f.mock.calls.length > 0], toHaveBeenCalledTimes: (f, n) => [f.mock.calls.length === n, n], toHaveBeenCalledOnce: f => [f.mock.calls.length === 1], toHaveBeenCalledWith: (f, ...a) => [f.mock.calls.some(c => equals(c, a)), a], toHaveBeenLastCalledWith: (f, ...a) => [equals(f.mock.calls.at(-1), a), a], toHaveBeenNthCalledWith: (f, n, ...a) => [equals(f.mock.calls[n - 1], a), a],
  toHaveReturned: f => [f.mock.results.some(r => r.type === "return")], toHaveReturnedWith: (f, v) => [f.mock.results.some(r => r.type === "return" && equals(r.value, v)), v], toHaveReturnedTimes: (f, n) => [f.mock.results.filter(r => r.type === "return").length === n, n],
  toMatchInlineSnapshot: (a, p, s) => { if (typeof p === "string") s = p; if (s === undefined) return [true]; const t = strip(s), g = pretty(a); return [g === t || g.trim() === t.trim(), t]; },
  toMatchSnapshot: (a, hint) => { const r = T.part("snapshot").match(a, typeof hint === "string" ? hint : undefined); return [r.pass, r.expected]; },
  toThrowErrorMatchingInlineSnapshot: (f, s) => { try { f(); } catch (e) { return s === undefined ? [true] : [pretty(e.message).trim() === strip(s).trim() || "[" + e.name + ": " + e.message + "]" === strip(s).trim(), s]; } return [false]; },
  toThrowErrorMatchingSnapshot: f => { try { f(); } catch { return [true]; } return [false]; },
  pass: () => [true], fail: (a, m) => [false, m],
};
matchers.toThrowError = matchers.toThrow; matchers.toBeCalled = matchers.toHaveBeenCalled; matchers.toBeCalledTimes = matchers.toHaveBeenCalledTimes; matchers.toBeCalledWith = matchers.toHaveBeenCalledWith; matchers.lastCalledWith = matchers.toHaveBeenLastCalledWith;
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
const count = () => { T.expects++; if (T.cur) T.cur.expects++; };
const install = k => N.define(Expect.prototype, k, { configurable: true, writable: true, value(...args) {
  count();
  if (!this.mode_) return judge(this, k, this.v_, args);
  const p = typeof this.v_ === "function" ? this.v_() : this.v_, yes = this.mode_ === "resolves";
  return Promise.resolve(p).then(v => { if (!yes) throw new Failure("expect(received).rejects." + k + "()\n\nExpected promise that rejects\nReceived promise that resolved: " + show(v) + "\n"); return judge(this, k, v, args); }, e => { if (yes) throw new Failure("expect(received).resolves." + k + "()\n\nExpected promise that resolves\nReceived promise that rejected: " + show(e) + "\n"); return judge(this, k, k === "toThrow" || k === "toThrowError" ? () => { throw e; } : e, args); });
} });
for (const k of Object.keys(matchers)) install(k);
const put = (k, v) => N.define(expect, k, { value: v, writable: true, configurable: true, enumerable: false });
for (const [k, v] of Object.entries(asymmetric(false))) put(k, v);
put("not", asymmetric(true));
put("assertions", n => { if (T.cur) T.cur.assertions = n; });
put("hasAssertions", () => { if (T.cur) T.cur.assertions = -1; });
put("unreachable", m => { throw new Failure(m ? String(m) : "reached unreachable code"); });
put("addSnapshotSerializer", () => {});
put("extend", o => { for (const k of Object.keys(o)) { matchers[k] = (a, ...args) => { let r = o[k].call({ equals, utils: { stringify: show, printReceived: show, printExpected: show, matcherHint: x => x }, isNot: false }, a, ...args); if (r && typeof r.then === "function") r = N.wait(r); return [r.pass, r.message]; }; install(k); put(k, (...args) => asym(v => o[k].call({ equals }, v, ...args).pass, k)); } });
for (const k of ["arrayOf", "resolvesTo", "rejectsTo", "getState", "setState", "addEqualityTesters", "soft", "poll", "element"]) if (Object.getOwnPropertyDescriptor(expect, k)?.get) put(k, undefined);
const expectTypeOf = () => new Proxy(() => {}, { get: (t, k) => k === "then" ? undefined : expectTypeOf(), apply: () => expectTypeOf() });
return { make: (argc, v, m) => new Expect(v, m), expectTypeOf, assertType() {} };
