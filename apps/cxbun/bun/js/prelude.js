// The part of the built-in library that is JavaScript. N: the natives of bun/jslib.cx, G: the global object.
const hide = N.hide, O = Object, A = Array, TE = TypeError;
const give = (to, from) => { for (const k of N.ownKeys(from)) { const d = O.getOwnPropertyDescriptor(from, k); d.enumerable = false; N.define(to, k, d); } return to; };
const fnCheck = (f, w) => { if (typeof f !== "function") throw new TE(w + " must be a function"); };
const int = (v, d) => v === undefined ? d : (v = Math.trunc(+v)) !== v ? 0 : v;
// an error with a code: name, code and toString lie on a prototype of the code, as in Bun
const coders = new Map(), codedText = { toString() { return this.name + " [" + this.code + "]: " + this.message; } }.toString;
let textOf;    // not there yet when this file runs
N.isLib = f => (textOf ??= Function.prototype.toString).call(f).includes("[native code]");
N.copy = Symbol("copy");    // how an object of the library is cloned
N.coded = (C, code, m, name = C.prototype.name) => {
  const k = name + " " + code;
  let p = coders.get(k);
  if (!p) coders.set(k, p = O.assign(O.create(C.prototype), { name, code, toString: codedText }));
  const e = new C(m);
  O.setPrototypeOf(e, p);
  return e;
};
N.began = N.mono();    // what performance.now() counts from
const clip = (v, n) => v < 0 ? Math.max(0, n + v) : Math.min(v, n);

give(Error, { isError: v => v !== null && typeof v === "object" && N.cls(v) === 3 });
give(O, {
  fromEntries(it) { const o = {}; for (const e of it) { if (e === null || typeof e !== "object" && typeof e !== "function") throw new TypeError("Object.fromEntries requires the first iterable parameter yields objects"); const k = e[0]; N.define(o, k, { value: e[1], writable: true, enumerable: true, configurable: true }); } return o; },
  getOwnPropertyDescriptors(o) { const r = {}; for (const k of N.ownKeys(O(o))) r[k] = O.getOwnPropertyDescriptor(o, k); return r; },
  groupBy(it, f) { const r = O.create(null); let i = 0; for (const x of it) { const k = f(x, i++); (r[k] ??= []).push(x); } return r; },
});
give(O.prototype, {
  get __proto__() { return O.getPrototypeOf(this); },
  set __proto__(p) { if (p === null || typeof p === "object" || typeof p === "function") O.setPrototypeOf(this, p); },
  __defineGetter__(k, f) { O.defineProperty(this, k, { get: f, enumerable: true, configurable: true }); },
  __defineSetter__(k, f) { O.defineProperty(this, k, { set: f, enumerable: true, configurable: true }); },
  __lookupGetter__(k) { for (let o = this; o; o = O.getPrototypeOf(o)) { const d = O.getOwnPropertyDescriptor(o, k); if (d) return d.get; } },
  __lookupSetter__(k) { for (let o = this; o; o = O.getPrototypeOf(o)) { const d = O.getOwnPropertyDescriptor(o, k); if (d) return d.set; } },
});

give(A, {
  from(src, f, self) {
    if (f !== undefined) fnCheck(f, "Array.from callback");
    const C = typeof this === "function" && this !== A && N.ctor(this) ? this : null, r = C ? new C() : [];
    let i = 0;
    if (src == null) throw new TE("Array.from requires an array-like object - not null or undefined");
    if (src[Symbol.iterator] != null) for (const x of src) { r[i] = f ? f.call(self, x, i) : x; i++; }
    else for (const n = int(src.length, 0); i < n; i++) r[i] = f ? f.call(self, src[i], i) : src[i];
    if (C) r.length = i;
    return r;
  },
  of(...a) { return a; },
  async fromAsync(src, f) { const r = []; let i = 0; if (src[Symbol.asyncIterator] || src[Symbol.iterator]) for await (const x of src) r.push(f ? await f(x, i++) : x); else for (; i < src.length; i++) { const x = await src[i]; r.push(f ? await f(x, i) : x); } return r; },
});
const flat = (r, a, d) => { for (let i = 0; i < a.length; i++) if (i in a) { const x = a[i]; if (d > 0 && A.isArray(x)) flat(r, x, d - 1); else r.push(x); } return r; };
// R as what the species of the array makes
const like = (a, r) => {
  if (!A.isArray(a)) return r;
  let C = a.constructor;
  if (C !== null && typeof C === "object" || typeof C === "function") { C = C[Symbol.species]; if (C === null) C = undefined; }
  if (C === undefined || C === A) return r;
  if (typeof C !== "function" || !N.ctor(C)) throw new TypeError("Species construction did not get a valid constructor");
  const o = new C(0);
  for (let i = 0; i < r.length; i++) N.define(o, i, { value: r[i], writable: true, enumerable: true, configurable: true });
  return o;
};
give(A.prototype, {
  at(i) { i = int(i, 0); return this[i < 0 ? this.length + i : i]; },
  flat(d) { return like(this, flat([], this, int(d, 1))); },
  flatMap(f, self) { fnCheck(f, "flatMap callback"); const r = []; for (let i = 0; i < this.length; i++) if (i in this) { const x = f.call(self, this[i], i, this); if (A.isArray(x)) for (let j = 0; j < x.length; j++) { if (j in x) r.push(x[j]); } else r.push(x); } return like(this, r); },
  copyWithin(to, from, end) { const n = this.length, s = this.slice(clip(int(from, 0), n), clip(int(end, n), n)); to = clip(int(to, 0), n); for (let i = 0; i < s.length && to + i < n; i++) if (i in s) this[to + i] = s[i]; else delete this[to + i]; return this; },
  toReversed() { return A.from(this).reverse(); },
  toSorted(f) { if (f !== undefined) fnCheck(f, "comparator"); return A.from(this).sort(f); },
  toSpliced(...a) { const r = A.from(this); r.splice(...a); return r; },
  with(i, v) { const r = A.from(this); i = int(i, 0); if (i < 0) i += r.length; if (i < 0 || i >= r.length) throw new RangeError("index out of range"); r[i] = v; return r; },
  toLocaleString() { return this.map(x => x == null ? "" : x.toLocaleString()).join(","); },
});

function Function(...a) { const body = a.length ? String(a.pop()) : ""; return N.eval("(function anonymous(" + a.join(",") + "\n) {\n" + body + "\n})"); }
Function.prototype = N.FunctionProto;
N.define(N.FunctionProto, "constructor", { value: Function, writable: true, configurable: true });
const named = (n, f) => { N.define(f, "name", { value: n, configurable: true }); return f; };
const tag = (o, n) => N.define(o, Symbol.toStringTag, { value: n, configurable: true });
{
  const AIP = {}, step = async function* () {}, gp = [null, null, O.getPrototypeOf(function* () {}.prototype), O.getPrototypeOf(step.prototype)];
  N.define(AIP, Symbol.asyncIterator, { value: named("[Symbol.asyncIterator]", function () { return this; }), writable: true, configurable: true });
  delete gp[3][Symbol.asyncIterator];
  O.setPrototypeOf(gp[3], AIP);
  ["", "AsyncFunction", "GeneratorFunction", "AsyncGeneratorFunction"].forEach((n, k) => {
    if (!k) return;
    const C = named(n, function (...a) { const body = a.length ? String(a.pop()) : ""; return N.eval("(" + (k & 1 ? "async " : "") + "function" + (k & 2 ? "*" : "") + " anonymous(" + a.join(",") + "\n) {\n" + body + "\n})"); });
    const p = O.create(Function.prototype);
    N.define(p, "constructor", { value: C, configurable: true }); tag(p, n);
    if (gp[k]) { N.define(p, "prototype", { value: gp[k], configurable: true }); N.define(gp[k], "constructor", { value: p, configurable: true }); }
    N.define(C, "prototype", { value: p }); N.define(C, "length", { value: 1, configurable: true }); O.setPrototypeOf(C, Function);
    N.fnProto(k, p);
  });
}
give(G, { Function, eval(s) { if (typeof s !== "string") return s; return N.script(s); } });
N.evalIs(G.eval);
// ---- iterator helpers
function Iterator() { if (new.target === undefined || new.target === Iterator) throw new TE("Iterator cannot be constructed directly"); }
Iterator.prototype = N.IterProto;
give(Iterator, { from(x) { const f = x[Symbol.iterator]; const it = f ? f.call(x) : x; if (it instanceof Iterator) return it; return (function* () { for (;;) { const r = it.next(); if (r.done) return r.value; yield r.value; } })(); } });
const wrap = it => ({ [Symbol.iterator]: () => it });
give(N.IterProto, {
  constructor: Iterator,
  *map(f) { fnCheck(f, "callback"); let i = 0; for (const x of wrap(this)) yield f(x, i++); },
  *filter(f) { fnCheck(f, "callback"); let i = 0; for (const x of wrap(this)) if (f(x, i++)) yield x; },
  *take(n) { if (!(n >= 0)) throw new RangeError("take argument must be non-negative"); if (n > 0) for (const x of wrap(this)) { yield x; if (--n <= 0) break; } },
  *drop(n) { if (!(n >= 0)) throw new RangeError("drop argument must be non-negative"); for (const x of wrap(this)) if (n > 0) n--; else yield x; },
  *flatMap(f) { let i = 0; for (const x of wrap(this)) yield* f(x, i++); },
  reduce(f, ...a) { let acc, has = a.length > 0, i = 0; if (has) acc = a[0]; for (const x of wrap(this)) { if (has) acc = f(acc, x, i); else { acc = x; has = true; } i++; } if (!has) throw new TE("Iterator.prototype.reduce requires an initial value or an iterator that is not done."); return acc; },
  toArray() { return [...wrap(this)]; },
  forEach(f) { let i = 0; for (const x of wrap(this)) f(x, i++); },
  some(f) { let i = 0; for (const x of wrap(this)) if (f(x, i++)) return true; return false; },
  every(f) { let i = 0; for (const x of wrap(this)) if (!f(x, i++)) return false; return true; },
  find(f) { let i = 0; for (const x of wrap(this)) if (f(x, i++)) return x; },
});
N.define(N.IterProto, Symbol.toStringTag, { value: "Iterator", configurable: true, writable: true });

// ---- regular expressions and the methods of strings that take them
const RP = RegExp.prototype, SP = String.prototype, isRx = x => N.cls(x) === 15;
const advance = (s, i, u) => u && i + 1 < s.length && s.codePointAt(i) > 65535 ? i + 2 : i + 1;
const builtinExec = (r, s) => {
  const q = N.rxFind(r, s, false);
  if (q !== undefined) return q;
  const g = r.global, y = r.sticky, from = g || y ? int(r.lastIndex, 0) : 0;
  const at = from > s.length ? null : N.exec(r, s, from, y);
  if (!at) { if (g || y) r.lastIndex = 0; return null; }
  if (g || y) r.lastIndex = at[1];
  const m = [];
  for (let i = 0; i < at.length; i += 2) m.push(at[i] < 0 ? undefined : s.slice(at[i], at[i + 1]));
  m.index = at[0];
  m.input = s;
  const names = N.groupNames(r);
  let groups;
  if (names) { groups = O.create(null); for (let i = 1; i < names.length; i++) if (names[i] !== undefined && groups[names[i]] === undefined) groups[names[i]] = m[i]; }
  m.groups = groups;
  if (r.hasIndices) { m.indices = []; for (let i = 0; i < at.length; i += 2) m.indices.push(at[i] < 0 ? undefined : [at[i], at[i + 1]]); m.indices.groups = undefined; if (names) { m.indices.groups = O.create(null); for (let i = 1; i < names.length; i++) if (names[i] !== undefined) m.indices.groups[names[i]] = m.indices[i]; } }
  return m;
};
const kindOf = (v, D) => { let C = v.constructor; if (C === undefined) return D; if (C === null || typeof C !== "object" && typeof C !== "function") throw new TypeError("|this|.constructor is not an Object or undefined"); C = C[Symbol.species]; if (C === undefined || C === null) return D; if (typeof C !== "function" || !N.ctor(C)) throw new TypeError("|this|.constructor[Symbol.species] is not a constructor"); return C; };
const exec = (r, s) => { const f = r.exec; return f === rexec || typeof f !== "function" ? builtinExec(r, s) : f.call(r, s); };
give(RP, {
  exec(s) { return builtinExec(this, String(s)); },
  test(s) { s = String(s); if (this.exec === rexec) { const q = N.rxFind(this, s, true); if (q !== undefined) return q; } return exec(this, s) !== null; },
  toString() { return "/" + this.source + "/" + this.flags; },
  compile() { return this; },
  get flags() { let f = ""; if (this.hasIndices) f += "d"; if (this.global) f += "g"; if (this.ignoreCase) f += "i"; if (this.multiline) f += "m"; if (this.dotAll) f += "s"; if (this.unicode) f += "u"; if (this.unicodeSets) f += "v"; if (this.sticky) f += "y"; return f; },
  [Symbol.match](s) { s = String(s); if (!this.global) return exec(this, s); const r = []; let m; this.lastIndex = 0; while ((m = exec(this, s))) { const t = String(m[0]); r.push(t); if (t === "") this.lastIndex = advance(s, this.lastIndex, this.unicode); } return r.length ? r : null; },
  *[Symbol.matchAll](s) { s = String(s); const r = new (kindOf(this, RegExp))(this, this.flags); r.lastIndex = this.lastIndex; let m; while ((m = exec(r, s))) { yield m; if (!r.global) return; if (m[0] === "") r.lastIndex = advance(s, r.lastIndex, r.unicode); } },
  [Symbol.search](s) { const was = this.lastIndex; this.lastIndex = 0; const m = exec(this, String(s)); this.lastIndex = was; return m ? m.index : -1; },
  [Symbol.replace](s, by) {
    s = String(s);
    const fn = typeof by === "function", g = this.global, all = [];
    if (!fn) { by = String(by); if (this.exec === rexec && !by.includes("$")) { const q = N.rxSwap(this, s, by); if (q !== undefined) return q; } }
    if (g) this.lastIndex = 0;
    for (let m; (m = exec(this, s));) { all.push(m); if (!g) break; if (String(m[0]) === "") this.lastIndex = advance(s, this.lastIndex, this.unicode); }
    let out = "", at = 0;
    for (const m of all) {
      const t = String(m[0]), i = Math.max(Math.min(m.index, s.length), 0);
      const r = fn ? String(m.groups ? by(...m, i, s, m.groups) : by(...m, i, s)) : expand(by, t, s, i, m, m.groups);
      if (i >= at) { out += s.slice(at, i) + r; at = i + t.length; }
    }
    return out + s.slice(at);
  },
  [Symbol.split](s, lim) {
    s = String(s);
    if (this.constructor !== RegExp || this.exec !== rexec) {    // a class of the program: by the steps of the language
      const C = kindOf(this, RegExp), flags = String(this.flags), x = new C(this, flags.includes("y") ? flags : flags + "y"), wide = /[uv]/.test(flags), r = [];
      lim = lim === undefined ? 4294967295 : lim >>> 0;
      if (!lim) return r;
      if (!s.length) return exec(x, s) === null ? [s] : r;
      let p = 0;
      for (let q = 0; q < s.length;) {
        x.lastIndex = q;
        const m = exec(x, s), e = m === null ? p : Math.min(Math.max(0, Math.trunc(x.lastIndex) || 0), s.length);
        if (m === null || e === p) { q = advance(s, q, wide); continue; }
        if (r.push(s.slice(p, q)) === lim) return r;
        p = e;
        for (let i = 1; i < m.length; i++) if (r.push(m[i]) === lim) return r;
        q = p;
      }
      r.push(s.slice(p));
      return r;
    }
    lim = lim === undefined ? 4294967295 : lim >>> 0;
    const r = [], n = s.length;
    if (!lim) return r;
    if (!n) return N.exec(this, s, 0, true) ? r : [s];
    let p = 0, q = 0;
    while (q < n) {
      const m = N.exec(this, s, q, false);
      if (!m || m[0] >= n) break;
      if (m[1] === p || (m[1] === m[0] && m[0] === p)) { q = advance(s, Math.max(q, m[0]), this.unicode); if (m[1] > m[0] || m[0] < q) continue; continue; }
      r.push(s.slice(p, m[0]));
      if (r.length === lim) return r;
      p = m[1];
      for (let i = 2; i < m.length; i += 2) { r.push(m[i] < 0 ? undefined : s.slice(m[i], m[i + 1])); if (r.length === lim) return r; }
      q = m[1] === m[0] ? advance(s, p, this.unicode) : p;
    }
    r.push(s.slice(p));
    return r;
  },
});
const rexec = RP.exec;
N.define(RegExp, Symbol.species, { get: O.getOwnPropertyDescriptor(Map, Symbol.species).get, configurable: true });
const expand = (by, t, s, at, m, groups) => {
  if (!by.includes("$")) return by;
  let o = "";
  for (let i = 0; i < by.length; i++) {
    const c = by[i], d = by[i + 1];
    if (c !== "$" || d === undefined) { o += c; continue; }
    if (d === "$") { o += "$"; i++; }
    else if (d === "&") { o += t; i++; }
    else if (d === "`") { o += s.slice(0, at); i++; }
    else if (d === "'") { o += s.slice(at + t.length); i++; }
    else if (d >= "0" && d <= "9") {
      let k = +d, n = 1;
      const e = by[i + 2];
      if (e >= "0" && e <= "9" && k * 10 + +e < m.length && k * 10 + +e > 0) { k = k * 10 + +e; n = 2; }
      if (k > 0 && k < m.length) { o += m[k] ?? ""; i += n; } else o += c;
    } else if (d === "<" && groups) { const e = by.indexOf(">", i); if (e < 0) o += c; else { o += groups[by.slice(i + 2, e)] ?? ""; i = e; } }
    else o += c;
  }
  return o;
};
const str = (s, w) => { if (s == null) throw new TE("String.prototype." + w + " called on null or undefined"); return String(s); };
give(SP, {
  match(r) { const s = str(this, "match"); if (r != null && typeof r === "object" && r[Symbol.match]) return r[Symbol.match](s); return new RegExp(r)[Symbol.match](s); },
  matchAll(r) { const s = str(this, "matchAll"); if (isRx(r)) { if (!r.global) throw new TE("String.prototype.matchAll argument must not be a non-global regular expression"); return r[Symbol.matchAll](s); } return new RegExp(r, "g")[Symbol.matchAll](s); },
  search(r) { const s = str(this, "search"); return (isRx(r) ? r : new RegExp(r))[Symbol.search](s); },
  replace(r, by) {
    const s = str(this, "replace");
    if (r != null && typeof r === "object" && r[Symbol.replace]) return r[Symbol.replace](s, by);
    r = String(r);
    if (typeof by !== "function") by = String(by);
    const i = s.indexOf(r);
    if (i < 0) return s;
    return s.slice(0, i) + (typeof by === "function" ? String(by(r, i, s)) : expand(by, r, s, i, [r])) + s.slice(i + r.length);
  },
  replaceAll(r, by) {
    const s = str(this, "replaceAll");
    if (isRx(r) && !r.global) throw new TE("String.prototype.replaceAll argument must not be a non-global regular expression");
    if (r != null && typeof r === "object" && r[Symbol.replace]) return r[Symbol.replace](s, by);
    r = String(r);
    if (typeof by !== "function") by = String(by);
    let o = "", at = 0;
    for (let i = s.indexOf(r); i >= 0; i = i + Math.max(r.length, 1) > s.length ? -1 : s.indexOf(r, i + Math.max(r.length, 1))) { o += s.slice(at, i) + (typeof by === "function" ? String(by(r, i, s)) : expand(by, r, s, i, [r])); at = i + r.length; }
    return o + s.slice(at);
  },
  split(sep, lim) { const s = str(this, "split"); if (sep != null && typeof sep === "object" && sep[Symbol.split]) return sep[Symbol.split](s, lim); return N.split.call(s, sep, lim); },
});
give(String, { raw(t, ...a) { let o = ""; const r = t.raw, n = r.length; for (let i = 0; i < n; i++) { o += r[i]; if (i < n - 1 && i < a.length) o += a[i]; } return o; } });
give(RegExp, { escape(s) { return s.replace(/[\\^$.*+?()[\]{}|\/]/g, "\\$&"); } });
Object.defineProperty(BigInt.prototype, "toLocaleString", { value: { toLocaleString() { return String(this).replace(/\B(?=(\d{3})+$)/g, ","); } }.toLocaleString, writable: true, configurable: true });
Number.prototype.toLocaleString = function (l, o) {
  if (!isFinite(this)) return isNaN(this) ? "NaN" : this < 0 ? "-∞" : "∞";
  const max = o?.maximumFractionDigits ?? Math.max(3, o?.minimumFractionDigits ?? 0), min = o?.minimumFractionDigits ?? 0;
  let [w, f = ""] = Math.abs(this).toFixed(max).split(".");
  while (f.length > min && f.endsWith("0")) f = f.slice(0, -1);
  return (this < 0 ? "-" : "") + w.replace(/\B(?=(\d{3})+$)/g, ",") + (f ? "." + f : "");
};
hide(Number.prototype);

// ---- promises
give(Promise.prototype, {
  catch(f) { return this.then(undefined, f); },
  finally(f) { if (typeof f !== "function") return this.then(f, f); return this.then(v => Promise.resolve(f()).then(() => v), e => Promise.resolve(f()).then(() => { throw e; })); },
});
const made = C => { if (typeof C !== "function" || !N.ctor(C)) throw new TypeError("argument is not a constructor"); return C; };
const able = C => { let resolve, reject; const promise = new (made(C))((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const each = (C, it, one, end) => { const { promise, resolve: ok, reject: bad } = able(C); try { let n = 1, i = 0; const r = [], done = () => { if (--n === 0) end(r, ok, bad); }, to = C.resolve; if (typeof to !== "function") throw new TypeError("Promise resolve is not a function"); for (const p of it) { const k = i++; n++; one(to.call(C, p), r, k, done, ok, bad); } done(); } catch (e) { bad(e); } return promise; };
give(Promise, {
  all(it) { return each(this, it, (p, r, k, done, ok, bad) => p.then(v => { r[k] = v; done(); }, bad), (r, ok) => ok(r)); },
  allSettled(it) { return each(this, it, (p, r, k, done) => p.then(value => { r[k] = { status: "fulfilled", value }; done(); }, reason => { r[k] = { status: "rejected", reason }; done(); }), (r, ok) => ok(r)); },
  race(it) { const { promise, resolve: ok, reject: bad } = able(this); try { for (const p of it) this.resolve(p).then(ok, bad); } catch (e) { bad(e); } return promise; },
  any(it) { return each(this, it, (p, r, k, done, ok) => p.then(ok, e => { r[k] = e; done(); }), (r, ok, bad) => bad(new AggregateError(r, "All promises were rejected"))); },
  withResolvers() { return able(this); },
  try(f, ...a) { return new (made(this))(ok => ok(f(...a))); },
});
class AggregateError extends Error { constructor(errors, message, o) { super(message, o); N.define(this, "errors", { value: [...errors], writable: true, configurable: true }); } }
AggregateError.prototype.name = "AggregateError";
hide(AggregateError.prototype);

give(Map, { groupBy(it, f) { const r = new Map(); let i = 0; for (const x of it) { const k = f(x, i++), l = r.get(k); if (l) l.push(x); else r.set(k, [x]); } return r; } });
give(Set.prototype, {
  union(o) { const r = new Set(this); for (const x of wrap(o.keys())) r.add(x); return r; },
  intersection(o) { const r = new Set(); for (const x of this) if (o.has(x)) r.add(x); return r; },
  difference(o) { const r = new Set(); for (const x of this) if (!o.has(x)) r.add(x); return r; },
  symmetricDifference(o) { const r = new Set(this); for (const x of wrap(o.keys())) if (this.has(x)) r.delete(x); else r.add(x); return r; },
  isSubsetOf(o) { for (const x of this) if (!o.has(x)) return false; return true; },
  isSupersetOf(o) { for (const x of wrap(o.keys())) if (!this.has(x)) return false; return true; },
  isDisjointFrom(o) { for (const x of this) if (o.has(x)) return false; return true; },
});

const Reflect = give({}, {
  apply(f, self, a) { fnCheck(f, "Reflect.apply target"); return N.apply.call(f, self, a); },
  construct(F, a, T = F) { if (!N.ctor(F)) throw new TE("Reflect.construct requires the first argument be a constructor"); if (!N.ctor(T)) throw new TE("Reflect.construct requires the third argument be a constructor if present"); return N.construct(F, a, T); },
  defineProperty(o, k, d) { try { O.defineProperty(o, k, d); return true; } catch { return false; } },
  deleteProperty(o, k) { try { return delete o[k]; } catch { return false; } },
  get(o, k, self = o) { return N.getAs(o, k, self); },
  set(o, k, v, self = o) {
    for (let p = o; p; p = O.getPrototypeOf(p)) {
      const t = N.proxied(p, 0);
      if (t !== undefined) { const h = N.proxied(p, 1), f = h.set; return f == null ? Reflect.set(t, k, v, self === p && f === undefined && h.defineProperty === undefined ? t : self) : !!N.apply.call(f, h, [t, typeof k === "symbol" ? k : String(k), v, self]); }
      const d = O.getOwnPropertyDescriptor(p, k);
      if (!d) continue;
      if (d.get || d.set) { if (!d.set) return false; N.apply.call(d.set, self, [v]); return true; }
      if (!d.writable) return false;
      break;
    }
    if (N.cls(self) < 0) return false;
    const d = O.getOwnPropertyDescriptor(self, k);
    if (d && (d.get || d.set || !d.writable)) return false;
    return Reflect.defineProperty(self, k, d ? { value: v } : { value: v, writable: true, enumerable: true, configurable: true });
  },
  has(o, k) { return k in o; },
  ownKeys(o) { if (N.cls(o) < 0) throw new TE("Reflect.ownKeys requires the first argument be an object"); return N.ownKeys(o); },
  getPrototypeOf(o) { return O.getPrototypeOf(o); },
  setPrototypeOf(o, p) { try { O.setPrototypeOf(o, p); return true; } catch { return false; } },
  getOwnPropertyDescriptor(o, k) { return O.getOwnPropertyDescriptor(o, k); },
  isExtensible(o) { return O.isExtensible(o); },
  preventExtensions(o) { O.preventExtensions(o); return true; },
});
N.define(Proxy, "revocable", { value: { revocable(t, h) { const proxy = N.proxy(t, h); return { proxy, revoke: () => N.revoke(proxy) }; } }.revocable, writable: true, configurable: true });
N.define(Reflect, Symbol.toStringTag, { value: "Reflect", configurable: true });

// ---- dates
const DAY = 864e5, two = n => String(n).padStart(2, "0"), DN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const days = (y, m) => { y += Math.floor(m / 12); m = ((m % 12) + 12) % 12; const a = m < 2 ? y - 1 : y, e = Math.floor(a / 400), yo = a - e * 400, mp = (m + 10) % 12; return e * 146097 + yo * 365 + Math.floor(yo / 4) - Math.floor(yo / 100) + Math.floor((153 * mp + 2) / 5) - 719468; };
const civil = t => { const d = Math.floor(t / DAY), ms = t - d * DAY, z = d + 719468, e = Math.floor(z / 146097), o = z - e * 146097, yo = Math.floor((o - Math.floor(o / 1460) + Math.floor(o / 36524) - Math.floor(o / 146096)) / 365), dy = o - (365 * yo + Math.floor(yo / 4) - Math.floor(yo / 100)), mp = Math.floor((5 * dy + 2) / 153), m = mp < 10 ? mp + 2 : mp - 10; return [yo + e * 400 + (m < 2 ? 1 : 0), m, dy - Math.floor((153 * mp + 2) / 5) + 1, Math.floor(ms / 36e5), Math.floor(ms / 6e4) % 60, Math.floor(ms / 1e3) % 60, ms % 1e3, (((d + 4) % 7) + 7) % 7]; };
const make = (y, m, d = 1, h = 0, i = 0, s = 0, ms = 0) => { [y, m, d, h, i, s, ms] = [y, m, d, h, i, s, ms].map(x => Math.trunc(+x)); return (days(y, m) + d - 1) * DAY + h * 36e5 + i * 6e4 + s * 1e3 + ms; };
const local = t => t + N.offset(t) * 1e3, utc = t => { const g = t - N.offset(t) * 1e3; return t - N.offset(g) * 1e3; };
const clipT = t => Math.abs(t) <= 864e13 ? Math.trunc(t) + 0 : NaN;
const parse = s => clipT(parse0(s)), parse0 = s => {    // a time out of Date's range is no time
  let m = /^([+-]\d{6}|\d{4})(?:-(\d\d)(?:-(\d\d))?)?(?:[T ](\d\d):(\d\d)(?::(\d\d)(?:[.,](\d+))?)?)?\s*(Z|[+-]\d\d:?\d\d)?$/i.exec(s);
  if (m) {
    const mo = +(m[2] ?? 1), d = +(m[3] ?? 1), h = +(m[4] ?? 0);
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 24 || +(m[5] ?? 0) > 59 || +(m[6] ?? 0) > 59) return NaN;
    const t = make(+m[1], mo - 1, d, h, m[5] ?? 0, m[6] ?? 0, m[7] ? Math.trunc(+("0." + m[7]) * 1e3 + 1e-6) : 0);
    if (m[8] && m[8] !== "Z" && m[8] !== "z") { const z = m[8].replace(":", ""); return t - (z[0] === "-" ? -1 : 1) * (+z.slice(1, 3) * 60 + +z.slice(3)) * 6e4; }
    return m[8] || m[4] === undefined ? t : utc(t);
  }
  m = /^(?:[a-z]{3,9},?\s+)?(?:([a-z]{3,9})\.?\s+(\d{1,2})|(\d{1,2})[\s-]([a-z]{3,9}))[,\s-]+(\d{2,4})(?:[,\s]+(\d{1,2}):(\d\d)(?::(\d\d))?\s*(am|pm)?)?\s*(?:(?:GMT|UTC|Z)?\s*([+-]\d{4})?|)\s*(?:\(.*\))?$/i.exec(s);
  if (m) {
    const mo = MN.findIndex(x => x.toLowerCase() === (m[1] ?? m[4]).slice(0, 3).toLowerCase());
    if (mo < 0) return NaN;
    let h = +(m[6] ?? 0);
    if (m[9]) h = h % 12 + (/pm/i.test(m[9]) ? 12 : 0);
    const t = make(+m[5], mo, m[2] ?? m[3], h, m[7] ?? 0, m[8] ?? 0);
    if (m[10]) return t - (m[10][0] === "-" ? -1 : 1) * (+m[10].slice(1, 3) * 60 + +m[10].slice(3)) * 6e4;
    return /GMT|UTC|Z\s*$/i.test(s) ? t : utc(t);
  }
  m = /^(\d{1,4})[\/-](\d{1,2})[\/-](\d{1,4})(?:[,\s]+(\d{1,2}):(\d\d)(?::(\d\d))?\s*(am|pm)?)?$/i.exec(s);
  if (m) { let h = +(m[4] ?? 0); if (m[7]) h = h % 12 + (/pm/i.test(m[7]) ? 12 : 0); return m[1].length > 2 ? utc(make(+m[1], m[2] - 1, m[3], h, m[5] ?? 0, m[6] ?? 0)) : utc(make(+m[3], m[1] - 1, m[2], h, m[5] ?? 0, m[6] ?? 0)); }
  return NaN;
};
function Date(...a) {
  if (new.target === undefined) return new Date().toString();
  let t;
  if (!a.length) t = N.now();
  else if (a.length === 1) { let v = a[0]; if (N.cls(v) === 8) t = N.prim(v); else { if (typeof v === "object" && v !== null) v = v[Symbol.toPrimitive] ? v[Symbol.toPrimitive]("default") : v.valueOf() === v ? v.toString() : v.valueOf(); t = typeof v === "string" ? parse(v.trim()) : clipT(+v); } }
  else { const y = Math.trunc(+a[0]); if (y >= 0 && y <= 99) a[0] = 1900 + y; t = clipT(utc(make(...a))); }
  return N.setPrim(N.make(new.target, 8), t);
}
Date.prototype = N.DateProto;
give(Date, { now: N.now, parse: s => parse(String(s).trim()), UTC(y, m = 0, ...r) { y = Math.trunc(+y); if (y >= 0 && y <= 99) y += 1900; return clipT(make(y, m, ...r)); } });
const T = d => { if (N.cls(d) !== 8) throw new TE("Type error"); return N.prim(d); };
const zone = t => { const o = N.offset(t) / 60, a = Math.abs(o); return "GMT" + (o < 0 ? "-" : "+") + two(Math.floor(a / 60)) + two(a % 60); };
const year = y => y < 0 || y > 9999 ? (y < 0 ? "-" : "+") + String(Math.abs(y)).padStart(6, "0") : String(y).padStart(4, "0");
const DP = {
  constructor: Date,
  getTime() { return T(this); }, valueOf() { return T(this); },
  setTime(t) { T(this); N.setPrim(this, clipT(+t)); return N.prim(this); },
  getTimezoneOffset() { const t = T(this); return t !== t ? NaN : -N.offset(t) / 60; },
  toISOString() { const t = T(this); if (t !== t) throw new RangeError("Invalid Date"); return N.iso(t); },
  toJSON() { const t = this.valueOf(); return typeof t === "number" && !isFinite(t) ? null : this.toISOString(); },
  toUTCString() { const t = T(this); if (t !== t) return "Invalid Date"; const c = civil(t); return DN[c[7]] + ", " + two(c[2]) + " " + MN[c[1]] + " " + String(c[0]).padStart(4, "0") + " " + two(c[3]) + ":" + two(c[4]) + ":" + two(c[5]) + " GMT"; },
  toDateString() { const t = T(this); if (t !== t) return "Invalid Date"; const c = civil(local(t)); return DN[c[7]] + " " + MN[c[1]] + " " + two(c[2]) + " " + String(c[0]).padStart(4, "0"); },
  toTimeString() { const t = T(this); if (t !== t) return "Invalid Date"; const c = civil(local(t)); return two(c[3]) + ":" + two(c[4]) + ":" + two(c[5]) + " " + zone(t) + (N.offset(t) === 0 ? " (Coordinated Universal Time)" : ""); },
  toString() { const t = T(this); return t !== t ? "Invalid Date" : this.toDateString() + " " + this.toTimeString(); },
  toLocaleDateString() { const t = T(this); if (t !== t) return "Invalid Date"; const c = civil(local(t)); return c[1] + 1 + "/" + c[2] + "/" + c[0]; },
  toLocaleTimeString() { const t = T(this); if (t !== t) return "Invalid Date"; const c = civil(local(t)); return (c[3] % 12 || 12) + ":" + two(c[4]) + ":" + two(c[5]) + " " + (c[3] < 12 ? "AM" : "PM"); },
  toLocaleString() { const t = T(this); return t !== t ? "Invalid Date" : this.toLocaleDateString() + ", " + this.toLocaleTimeString(); },
  getYear() { return this.getFullYear() - 1900; },
  [Symbol.toPrimitive](h) { if (h === "number") return this.valueOf(); return this.toString(); },
};
["FullYear", "Month", "Date", "Hours", "Minutes", "Seconds", "Milliseconds", "Day"].forEach((w, i) => {
  for (const z of ["", "UTC"]) {
    const un = z ? utcT => utcT : utc, to = z ? t => t : local;
    N.define(DP, "get" + z + w, { value: { ["get" + z + w]() { const t = T(this); return t !== t ? NaN : civil(to(t))[i]; } }["get" + z + w], writable: true, configurable: true, enumerable: true });
    if (i < 7) N.define(DP, "set" + z + w, { value: { ["set" + z + w](...a) { let t = T(this); if (t !== t) { if (i) return NaN; t = 0; } const c = civil(to(t)); for (let k = 0; k < Math.max(a.length, 1) && i + k < 7; k++) c[i + k] = +a[k]; N.setPrim(this, clipT(un(make(...c.slice(0, 7))))); return N.prim(this); } }["set" + z + w], writable: true, configurable: true, enumerable: true });
  }
});
give(N.DateProto, DP);
N.define(N.DateProto, "toGMTString", { value: DP.toUTCString, writable: true, configurable: true });

// ---- URI coding
const utf8 = s => { const b = []; for (const c of s) { const p = c.codePointAt(0); if (p >= 0xd800 && p < 0xe000) throw new URIError("String contained an illegal UTF-16 sequence."); if (p < 128) b.push(p); else if (p < 2048) b.push(192 | p >> 6, 128 | p & 63); else if (p < 65536) b.push(224 | p >> 12, 128 | p >> 6 & 63, 128 | p & 63); else b.push(240 | p >> 18, 128 | p >> 12 & 63, 128 | p >> 6 & 63, 128 | p & 63); } return b; };
const enc = all => s => { const r = N.percent(`${s}`, all); if (r === undefined) throw new URIError("String contained an illegal UTF-16 sequence."); return r; };
const RES = ";/?:@&=+$,#";
const dec = keep => s => {
  s = `${s}`;
  if (!s.includes("%")) return s;
  let o = "";
  for (let i = 0; i < s.length; i++) {
    if (s[i] !== "%") { o += s[i]; continue; }
    const from = i, byte = () => { const h = s.slice(i + 1, i + 3); if (s[i] !== "%" || !/^[0-9a-f]{2}$/i.test(h)) throw new URIError("URI error"); i += 3; return parseInt(h, 16); };
    let b = byte(), n = b < 128 ? 0 : b >= 0xc2 && b < 0xe0 ? 1 : b >= 0xe0 && b < 0xf0 ? 2 : b >= 0xf0 && b < 0xf5 ? 3 : -1;
    if (n < 0) throw new URIError("URI error");
    let p = n === 0 ? b : b & (63 >> n);
    for (let k = 0; k < n; k++) { const c = byte(); if ((c & 192) !== 128) throw new URIError("URI error"); p = p << 6 | c & 63; }
    if ((n === 2 && (p < 2048 || (p >= 0xd800 && p < 0xe000))) || (n === 3 && (p < 65536 || p > 0x10ffff))) throw new URIError("URI error");
    i--;
    const c = String.fromCodePoint(p);
    o += keep.includes(c) ? s.slice(from, i + 1) : c;
  }
  return o;
};
give(G, { Iterator, AggregateError, Reflect, Date, encodeURIComponent: enc(false), encodeURI: enc(true), decodeURIComponent: dec(""), decodeURI: dec(RES) });
G.global = G;
hide(G);

// ---- timers; the loop of the runner asks for the next one
// Those that wait are in a heap by time and order; an entry that was stopped or put off is passed over when it comes up.
// Immediates are a list. `refs` counts the timers that keep the program running.
const timers = new Map(), heap = [], soon = [];
let tid = 0, seq = 0, refs = 0, head = 0, till = 0, mark = 0;
const before = (a, b) => a.at !== b.at ? a.at < b.at : a.seq < b.seq;
const sink = (e, i) => { const n = heap.length; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && before(heap[c + 1], heap[c])) c++; if (!before(heap[c], e)) break; heap[i] = heap[c]; i = c; } heap[i] = e; };
const drop = () => { const e = heap.pop(); if (heap.length) sink(e, 0); };
const arm = (t, ms) => {
  if (t.fake && !N.fake) return;
  if (!timers.has(t.id)) { timers.set(t.id, t); if (t.ref) refs++; }
  if (t.fake) return N.fake.arm(t, ms);
  t.from = Math.floor(N.mono());
  const e = { at: t.at = N.mono() + ms, seq: t.seq = seq++, t };
  if (heap.length > 2 * timers.size + 64) { let k = 0; for (const x of heap) if (x.t.seq === x.seq && timers.has(x.t.id)) heap[k++] = x; heap.length = k; for (let i = k >> 1; i-- > 0;) sink(heap[i], i); }
  let i = heap.length;
  heap.push(e);
  while (i > 0) { const p = (i - 1) >> 1; if (!before(e, heap[p])) break; heap[i] = heap[p]; i = p; }
  heap[i] = e;
};
const stop = h => { if (h == null) return; const t = typeof h === "object" ? h.t_ : typeof h === "string" && !/^(0|[1-9]\d*)$/.test(h) ? undefined : timers.get(+h); if (!t || t.off) return; t.off = true; if (timers.delete(t.id) && t.ref) refs--; };
const hold = (h, on) => { const t = h.t_; if (t.ref !== on) { t.ref = on; if (timers.has(t.id)) refs += on ? 1 : -1; } return h; };
class Immediate { constructor(t) { N.define(this, "t_", { value: t }); } ref() { return hold(this, true); } unref() { return hold(this, false); } hasRef() { return this.t_.ref && timers.has(this.t_.id); } [Symbol.toPrimitive]() { return this.t_.id; } [Symbol.dispose]() { stop(this); } }
class Timeout { constructor(t) { N.define(this, "t_", { value: t }); } close() { stop(this); return this; } hasRef() { return this.t_.ref && timers.has(this.t_.id); } ref() { return hold(this, true); } refresh() { const t = this.t_; if (!t.off && !(t.runs && t.again && !t.fake)) arm(t, t.ms); return this; } unref() { return hold(this, false); } [Symbol.toPrimitive]() { return this.t_.id; } [Symbol.dispose]() { stop(this); } get _idleStart() { return this.t_.from; } set _idleStart(v) { this.t_.from = v; } get _idleTimeout() { return this.t_.ms; } set _idleTimeout(v) { this.t_.ms = v; } get _onTimeout() { return this.t_.f; } set _onTimeout(f) { this.t_.f = f; } get _repeat() { return this.t_.again ? this.t_.ms : null; } set _repeat(v) { this.t_.again = typeof v === "number"; if (v >= 1) this.t_.ms = v; } }
for (const C of [Timeout, Immediate]) N.define(C.prototype, Symbol.toStringTag, { value: C.name, configurable: true }), N.define(C.prototype, "_destroyed", { get() { return !timers.has(this.t_.id); }, configurable: true });
N.timerText = v => v instanceof Timeout ? "Timeout (#" + v.t_.id + (v.t_.again ? ", repeats)" : ")") : v instanceof Immediate ? "Immediate (#" + v.t_.id + ")" : undefined;
const warned = new Set();
N.timerWarning = (name, text) => { G.process.emitWarning(text, name); };
// `fake` asks for the clock of bun:test (N.fake, set by js/faketimers.js while it stands in); there a timeout may have no delay at all
const start = (f, ms, a, again, fake) => {
  if (typeof f !== "function") { throw N.coded(TypeError, "ERR_INVALID_ARG_TYPE", (again === 2 ? "setImmediate" : again ? "setInterval" : "setTimeout") + " expects a function"); }
  if (again !== 2) {
    const n = +ms, why = n > 2147483647 ? "Overflow" : n < 0 ? "Negative" : n !== n && ms !== undefined ? "NaN" : "";
    if (why && !(why !== "Overflow" && warned.has(why))) { warned.add(why); N.timerWarning("Timeout" + why + "Warning", n + (why === "Overflow" ? " does not fit into a 32-bit signed integer." : why === "NaN" ? " is not a number." : " is a negative number.") + "\nTimeout duration was set to 1."); }
    ms = n >= 1 && !why ? Math.trunc(n) : fake && N.fake && !again && why !== "Overflow" ? 0 : 1;
  } else ms = 0;
  const t = { id: ++tid, f, a, ms, ctx: N.context(), at: 0, seq: 0, again: again === 1, ref: true, off: false };
  if (N.silent?.(t.ctx)) { t.off = true; return t.h = again === 2 ? new Immediate(t) : new Timeout(t); }
  if (fake && N.fake) t.fake = true;
  if (again === 2) { timers.set(tid, t); refs++; if (t.fake) N.fake.arm(t, 0, true); else soon.push(t); return t.h = new Immediate(t); }
  arm(t, ms);
  return t.h = new Timeout(t);
};
N.timerKit = { start, stop, Immediate, over(t) { t.seq = -1; if (timers.delete(t.id) && t.ref) refs--; } };
give(G, { setTimeout(f, ms, ...a) { return start(f, ms, a, 0); }, setInterval(f, ms, ...a) { return start(f, ms, a, 1); }, setImmediate(f, ...a) { return start(f, 0, a, 2); }, clearTimeout(h) { if (!(h instanceof Immediate)) stop(h); }, clearInterval(h) { if (!(h instanceof Immediate)) stop(h); }, clearImmediate(h) { if (h instanceof Immediate) stop(h); } });
for (const k of ["setTimeout", "setInterval", "setImmediate"]) N.define(G[k], Symbol.for("nodejs.util.promisify.custom"), { get: () => N.builtin("timers/promises")[k], enumerable: true, configurable: true });
N.stopTimers = which => { for (const t of [...timers.values()]) if (which(t.ctx)) stop(t.h); };
// whether more of them have their turn before the program looks for events again: what was there at the last look, no interval twice
let looked = 0;
N.moreTimers = () => { if (head < till || heap.length && heap[0].seq < looked && heap[0].at <= N.mono()) return true; looked = seq; return false; };
// how long to wait for the next timer, -1 when there is none; runs it when its time has come
N.tick = force => {
  let t;
  if (!refs && !force) return -1;
  // as in Node: the immediates of this turn, then the timers whose time has come, then the immediates those have left
  for (;;) {
    while (head < till && soon[head].off) head++;
    if (head < till) { t = soon[head++]; break; }
    if (till) { soon.splice(0, head); head = till = 0; mark = seq; }
    while (heap.length && (heap[0].t.seq !== heap[0].seq || heap[0].t.off)) drop();
    const e = heap[0], wait = e ? e.at - N.mono() : -1, some = head < soon.length;
    if (e && wait <= 0 && (!some || e.seq < mark)) { t = e.t; drop(); break; }
    if (!some) return e ? wait : -1;
    till = soon.length;
  }
  // an interval counts from the start of its callback, which cannot put it off but can change or stop it
  if (t.again) arm(t, t.ms);
  const s = t.seq, was = t.again;
  t.runs = true;
  N.context(t.ctx);
  try { if (t.f != null) t.f.apply(t.h, t.a); else t.again = false; } finally { t.runs = false; if (!t.off) { if (!was && t.again) arm(t, t.ms); else if (!t.again && t.seq === s) { t.seq = -1; if (timers.delete(t.id) && t.ref) refs--; } } }
  N.context(undefined);
  return 0;
};

// ---- console: the printer is loaded when something is printed that is not a text
// what a text adds to the length of a line: its bytes, if it is not all Latin-1. A line is one for all arguments (carry)
N.size = s => { if (N.wide(s)) return 2 * s.length; if (!/[^\0-\xff]/.test(s)) return s.length; let n = 0; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); n += c < 128 ? 1 : c < 2048 || c >= 0xd800 && c < 0xe000 ? 2 : 3; } return n; };
const show = (v, o) => { if (typeof v === "string") { o.carry += N.size(v); return v; } return typeof v === "object" && N.cls(v) === 6 ? N.prim(v) : N.inspect(v, o); };
let indent = "";
const line = (a, level) => { const how = { carry: 0, indent: indent.length / 2, level }; let o = "", i = 0; if (a.length > 1 && typeof a[0] === "object" && N.cls(a[0]) === 6 && N.prim(a[0]).includes("%")) a[0] = N.prim(a[0]); if (a.length && typeof a[0] === "string" && a[0].includes("%") && a.length > 1) { how.carry = N.size(a[0]); a = format(a, how); o = a[0]; i = 1; } for (; i < a.length; i++) o += (i ? " " : "") + (i === a.length - 1 && typeof a[i] === "object" && N.cls(a[i]) === 6 ? N.inspect(a[i], how) : show(a[i], how)); return o; };
const format = (a, how = { carry: 0 }) => { const s = a[0], add = t => { how.carry += N.size(t); return t; }; let k = 1, o = ""; for (let i = 0; i < s.length; i++) { const c = s[i + 1]; if (s[i] !== "%" || (c !== "%" && (k >= a.length || !"sdifjoOc".includes(c)))) { o += s[i]; continue; } i++; if (c === "%") o += "%"; else { const v = a[k++]; if (c === "s") o += typeof v === "object" && v !== null && N.cls(v) === 6 ? N.inspect(v, how) : add(`${v}`); else if (c === "d") o += add(String(parseInt(String(typeof v === "symbol" ? NaN : +v)) + 0)); else if (c === "i") o += add(String(parseInt(String(typeof v === "symbol" ? NaN : +v)) + 0)); else if (c === "f") o += add(String((typeof v === "symbol" ? NaN : +v) + 0)); else if (c === "j") o += add(JSON.stringify(v) ?? ""); else if (c !== "c") o += N.inspect(v, how); } } return [o, ...a.slice(k)]; };
N.format = (a, each) => { if (a.length > 1 && typeof a[0] === "string" && a[0].includes("%")) a = format(a); return a.map(each).join(" "); };
// in a group the first line of a text is moved in, and all lines of an object
const put = (fd, a, level) => { N.write(fd, (a.length ? indent : "") + line(a, level) + "\n"); };
const counts = new Map(), times = new Map();
const console = G.console = {
  log(...a) { put(1, a); }, info(...a) { put(1, a); }, debug(...a) { put(1, a); }, warn(...a) { put(2, a, "warn"); }, error(...a) { put(2, a); }, trace(...a) { put(2, a); }, dir(v, o) { if (o === null || typeof o !== "object") { put(1, [v]); return; } const d = o.depth, how = { carry: 0, indent: indent.length / 2 }; if (typeof d === "number" || typeof d === "bigint") how.depth = Number(d) >= 65535 ? 65535 : Math.max(0, Number(d) | 0); else if (d === null) how.depth = Infinity; if (o.colors === true) how.colors = true; N.write(1, indent + (typeof v === "string" ? v : N.inspect(v, how)) + "\n"); }, dirxml(...a) { put(1, a); },
  assert(c, ...a) { if (!c) put(2, a.length ? ["Assertion failed:", ...a] : ["Assertion failed"]); },
  group(...a) { if (a.length) put(1, a); indent += "  "; }, groupCollapsed(...a) { console.group(...a); }, groupEnd() { indent = indent.slice(2); },
  count(l = "default") { const n = (counts.get(l) ?? 0) + 1; counts.set(l, n); put(1, [l + ": " + n]); }, countReset(l = "default") { counts.delete(l); },
  time(l = "default") { times.set(l, N.mono()); }, timeEnd(l = "default") { if (times.has(l)) { put(1, ["[" + (N.mono() - times.get(l)).toFixed(2) + "ms] " + l]); times.delete(l); } }, timeLog(l = "default", ...a) { put(1, ["[" + (N.mono() - times.get(l)).toFixed(2) + "ms] " + l, ...a]); },
  clear() {},
  table(v, props) { if (props !== undefined && !Array.isArray(props)) throw new TypeError("The \"properties\" argument must be an instance of Array."); if (!arguments.length) return; if (v === null || typeof v !== "object" && typeof v !== "function") put(1, [v]); else N.write(1, N.tablePart().table(v, props)); },
};
for (const k of ["profile", "profileEnd", "timeStamp", "takeHeapSnapshot", "record", "recordEnd", "screenshot"]) console[k] = { [k]() {} }[k];
console.write = (() => function (v) { let n = 0; for (const x of arguments.length ? arguments : [v]) { if (typeof x === "string") { n += Buffer.byteLength(x); N.write(1, x); continue; } if (x === null || typeof x !== "object" || N.bufInfo(x, 0) === undefined && N.viewInfo(x, 0) === undefined) throw new TypeError("write() expects a string, ArrayBufferView, or ArrayBuffer"); const b = N.bytesOf(x); n += b.length; N.builtin("fs").writeSync(1, b); } return n; })();
for (const k of ["stdout", "stderr"]) { const at = v => N.define(console, "_" + k, { value: v, writable: true, enumerable: false, configurable: true }); N.define(console, "_" + k, { get() { const v = G.process[k]; at(v); return v; }, set: at, enumerable: false, configurable: true }); }
N.define(console, "Console", { get() { const C = N.up("builtins/ConsoleObject").createConsoleConstructor(console); N.define(console, "Console", { value: C, writable: true, enumerable: true, configurable: true }); return C; }, set(v) { N.define(console, "Console", { value: v, writable: true, enumerable: true, configurable: true }); }, enumerable: true, configurable: true });
N.define(console, Symbol.toStringTag, { value: "console", configurable: true });
N.define(console, Symbol.asyncIterator, { value: { [Symbol.asyncIterator]() { return N.up("builtins/ConsoleObject").asyncIterator.call(console); } }[Symbol.asyncIterator], writable: true, configurable: true });
let tables; N.tablePart = () => tables ??= N.load("table")(N, G);
// import.meta.env: process.env, and under `bun test` with the variables Vite gives a test (jr_exec of jsrun.cx asks here)
let viteEnv;
N.metaEnv = () => {
  const env = () => G.process.env, flags = { DEV: true, PROD: false, SSR: true }, texts = { MODE: "test", BASE_URL: "/" };
  if (!N.testing) return env();
  return viteEnv ??= new Proxy({}, {
    get(t, k) { const e = env(), v = e[k]; if (typeof k !== "string") return v; if (k in flags) return Object.hasOwn(e, k) ? v !== "" : flags[k]; return v === undefined && k in texts ? texts[k] : v; },
    set(t, k, v) { env()[k] = typeof k === "string" && k in flags ? (v ? "1" : "") : v; return true; },
    has: (t, k) => k in env(),
    deleteProperty(t, k) { delete env()[k]; return true; },
    ownKeys: () => Reflect.ownKeys(env()),
    getOwnPropertyDescriptor(t, k) { const d = Reflect.getOwnPropertyDescriptor(env(), k); if (d) d.configurable = true; return d; },
    defineProperty(t, k, d) { Object.defineProperty(env(), k, d); return true; },
  });
};
hide(G);
const t0 = N.mono();
