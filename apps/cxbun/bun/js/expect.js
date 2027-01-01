// bun:test: expect and its matchers, after src/runtime/test_runner/expect.rs, expect/*.rs and expect_deferred.rs of Bun.
// Loaded by js/test.js at the first expect(); N.T is described there. Gives {make(argc, value, message), expectTypeOf,
// assertType} and puts what stands on `expect` itself on T.expect. The diff of two values is in js/expectdiff.js, loaded
// when a matcher fails with one; the snapshot matchers are in js/snapshot.js and the mock functions in js/mocks.js.
const T = N.T, expect = T.expect;
const EQ = N.load("equal")(N, G), { cls, isA } = EQ;
const U = undefined, has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const hidden = (o, k, value) => N.define(o, k, { value, writable: true, configurable: true, enumerable: false });
const tagged = tag => { const p = {}; N.define(p, Symbol.toStringTag, { value: tag, configurable: true }); return p; };

// ---- what a value is, in the words of the matchers
const isObject = v => v !== null && (typeof v === "object" || typeof v === "function");
const isString = v => typeof v === "string" || isObject(v) && cls(v) === 6;
const isFn = v => typeof v === "function";
const isCtor = v => typeof v === "function" && !!N.ctor(v);
const isRegExp = v => isObject(v) && cls(v) === 15;
const isError = v => isObject(v) && cls(v) === 3;
const isDate = v => isObject(v) && cls(v) === 8;
const isInt = v => typeof v === "number" && Number.isInteger(v);
const isAnyInt = v => isInt(v) && !Object.is(v, -0) && Math.abs(v) < 2251799813685248;    // a whole number that is not -0
const isCount = v => isInt(v) && v >= 0 && v <= 4294967295;
// a program that is not `bun test` has nobody who decided about colours yet
if (T.file === null && !T.cur) { const e = G.process.env; T.colors = e.FORCE_COLOR !== U ? e.FORCE_COLOR !== "0" && e.FORCE_COLOR !== "false" : e.NO_COLOR === U || e.NO_COLOR === "" ? !!G.process.stderr.isTTY : false; }
const isArrayLike = v => isObject(v) && (cls(v) === 1 || cls(v) === 20 || cls(v) === 16);
const isIterable = v => v !== null && v !== U && isFn(v[Symbol.iterator]);
const nativePromise = v => isObject(v) && cls(v) === 11;
const classNameOf = v => { if (isFn(v)) return String(v.name); if (!isObject(v)) return typeof v; const c = v.constructor; return isFn(c) && c.name ? String(c.name) : "Object"; };
const mapSize = Object.getOwnPropertyDescriptor(Map.prototype, "size").get;
// the `length` of a value: Infinity when it has none
const lengthOf = v => {
  if (typeof v === "string") return v.length;
  if (!isObject(v)) return typeof v === "symbol" || typeof v === "bigint" ? Infinity : 0;
  if (N.proxied(v, 0) === U) {
    const c = cls(v);
    if (c === 9 || c === 10) return v.size;
    if (c === 17) try { return mapSize.call(v); } catch {}    // the engine counts the pairs of a WeakMap as those of a Map
    if (c === 19) return v.byteLength;
    if (c === 0) {
      if (isFn(G.Headers) && v instanceof G.Headers) return typeof v.count === "number" ? v.count : [...v].length;
      // a file that is not there has no size
      if (isFn(G.Blob) && v instanceof G.Blob) return isFn(v.exists) && typeof v.name === "string" && !N.builtin("fs").existsSync(v.name) ? Number.MAX_VALUE : v.size;
    }
  }
  return "length" in v ? +v.length : Infinity;
};
// a number as Rust prints an f64: no exponent
const plain = n => {
  let s = String(n);
  if (n === Infinity) return "inf";
  if (n === -Infinity) return "-inf";
  const e = s.indexOf("e");
  if (e < 0) return s;
  const x = +s.slice(e + 1), neg = s[0] === "-", m = s.slice(neg ? 1 : 0, e), d = m.replace(".", ""), dot = m.indexOf("."), at = (dot < 0 ? d.length : dot) + x;
  s = at <= 0 ? "0." + "0".repeat(-at) + d : at >= d.length ? d + "0".repeat(at - d.length) : d.slice(0, at) + "." + d.slice(at);
  return (neg ? "-" : "") + s;
};

// ---- what is printed
const show = v => { N.domDepth = 0; try { return N.inspect(v, { depth: 8 }); } finally { N.domDepth = -1; } };
// a template with Bun's colour tags; only the template is read for tags, never what fills the `{}`
const fmt = (t, ...a) => { const p = T.pretty(t).split("{}"); let s = p[0]; for (let i = 1; i < p.length; i++) s += a[i - 1] + p[i]; return s; };
const argError = m => Object.assign(new TypeError(m), { code: "ERR_INVALID_ARG_TYPE" });
const argType = (name, field, type) => argError("Expected " + field + " to be a " + type + " for '" + name + "'.");
const NO = "", EXPECTED = "<green>expected<r>";
const signature = (promise, not, name, params) => T.pretty("<d>expect(<r><red>received<r><d>).<r>" + (promise === 1 ? "resolves<d>.<r>" : promise === 2 ? "rejects<d>.<r>" : "") + (not ? "not<d>.<r>" : "")) + name + T.pretty("<d>(<r>") + params + T.pretty("<d>)<r>");
const diffOf = (received, expected, not) => T.part("expectdiff").values(received, expected, not);

// ---- a matcher that waits: the pass that runs now, what it asked, and the promise it has to wait for
class Wait { constructor(promise) { this.promise = promise; } }
let cur = null;    // the call whose matcher runs; null under a barrier
const MATCHER = 0, PROMISE = 1, CALL = 2, ITEMS = 3, POLL = 4;
const anotherPath = () => new Error("The values being compared changed while the matcher waited for a promise, or a getter returns a different value on each read. `await` the matcher before changing them, and compare values that stay the same");
// Runs ask() (code of the user) on the first pass and records what it returned or threw; a later pass gets the record.
const once = (kind, who, what, ask) => {
  const c = cur;
  if (!c) return ask();
  const at = c.cursor++, j = c.journal;
  if (at < j.length) { const r = j[at]; if (r.kind !== kind || r.who !== who || !Object.is(r.what, what)) throw anotherPath(); if (r.threw) throw r.value; return r.value; }
  const r = { kind, who, what, threw: false, value: U };
  try { r.value = ask(); } catch (e) { if (e instanceof Wait) throw e; r.threw = true; r.value = e; }
  j.push(r);
  if (r.threw) throw r.value;
  return r.value;
};
const waitFor = promise => { if (!cur) throw new Error("An async matcher only works inside an expect() matcher, which then returns a promise: await expect(received).toEqual(expected)"); throw new Wait(promise); };
const barrier = f => { const was = cur; cur = null; try { return f(); } finally { cur = was; } };
// a promise that settles as `await value` would, or null when the value is no thenable
// `then` is read once; a getter that throws is a rejection, and a promise with a then() of its own is a thenable.
const toAwait = v => {
  if (!isObject(v)) return null;
  let then, p;
  try { then = v.then; } catch (e) { p = Promise.reject(e); N.seen(p); return p; }
  if (nativePromise(v) && (then === Promise.prototype.then || !isFn(then))) { N.seen(v); return v; }
  if (!isFn(then)) return null;
  p = new Promise((resolve, reject) => { G.queueMicrotask(() => { try { then.call(v, resolve, reject); } catch (e) { reject(e); } }); });
  N.seen(p);
  return p;
};

// ---- equality with the testers of expect.addEqualityTesters
let testers = null, testersOf = [];    // testersOf[i]: the test file that registered testers[i], null for a preload
const liveTesters = () => {
  if (testers && testersOf.some(f => f !== null && f !== T.file)) {
    const keep = testersOf.map(f => f === null || f === T.file);
    testers = testers.filter((t, i) => keep[i]); testersOf = testersOf.filter((t, i) => keep[i]);
    if (!testers.length) testers = null;
  }
  return testers;
};
let scoped = U;    // the testers of one this.equals() call: null for none
const askTesters = (a, b) => {
  const list = scoped !== U ? scoped : liveTesters();
  if (!list) return U;
  const ctx = context(false, 0, null);
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    if (!isFn(t)) throw N.codeError("ERR_INVALID_ARG_TYPE", "customTesters[" + i + "]", "function", t);
    const r = t.call(ctx, a, b, list);
    if (r !== U) return !!r;
  }
  return U;
};
EQ.setCustom(askTesters);
const equals = (a, b) => EQ.equals(a, b, false);
const strictEquals = (a, b) => EQ.equals(a, b, true);

// ---- asymmetric matchers: expect.any(Number) and the like. S holds what one was made with.
const S = Symbol("matcher");
const custom = Symbol.for("nodejs.util.inspect.custom");
// expect.any(C): the primitives of a wrapper class are taken too, and any(Object) is what typeof calls an object
const typed = (v, C) => {
  if (C === Object) return v === null || isObject(v) && !isFn(v);
  if (C === String.prototype.constructor ? isString(v) : C === Number ? typeof v === "number" || isObject(v) && cls(v) === 5 : C === Boolean ? typeof v === "boolean" || isObject(v) && cls(v) === 4
    : C === Symbol.prototype.constructor ? typeof v === "symbol" : C === G.BigInt.prototype.constructor ? typeof v === "bigint" : C === Promise ? nativePromise(v) : C === Array ? Array.isArray(v) : false) return true;
  return v instanceof C;
};
const containsAll = (expected, array) => { for (let i = 0; i < expected.length; i++) { const x = expected[i]; let found = false; for (let k = 0; k < array.length && !found; k++) found = equals(x, array[k]); if (!found) return false; } return true; };
const realArray = v => isObject(v) && cls(v) === 1 && N.proxied(v, 0) === U;
const kinds = {
  ExpectAnything: { test: (s, v) => v !== U && v !== null, print: s => (s.not ? "Not" : "") + "Anything" },
  ExpectAny: { test: (s, v) => typed(v, s.a), print: s => (s.not ? "Not" : "") + "Any<" + s.a.name + ">" },
  ExpectStringContaining: { test: (s, v) => typeof v === "string" && v.includes(s.a), print: s => "String" + (s.not ? "Not" : "") + "Containing " + show(s.a) },
  ExpectStringMatching: { test: (s, v) => typeof v === "string" && (s.b.lastIndex = 0, s.b.test(v)), print: s => "String" + (s.not ? "Not" : "") + "Matching " + show(s.a) },
  ExpectArrayContaining: { test: (s, v) => realArray(s.a) && realArray(v) && containsAll(s.a, v), print: s => "ExpectArrayContaining {}" },
  ExpectObjectContaining: { test: (s, v) => isObject(s.a) && isObject(v) && EQ.match(v, s.a, true), print: s => "Object" + (s.not ? "Not" : "") + "Containing " + show(s.a) },
  ExpectCloseTo: { test: (s, v) => typeof v === "number" && (v === s.a && !Number.isFinite(v) || Math.abs(s.a - v) < Math.pow(10, -s.b) / 2), print: s => (s.not ? "NumberNotCloseTo" : "NumberCloseTo ") + s.a + " (" + s.b + " digit" + (s.b === 1 ? "" : "s") + ")" },
  ExpectCustomAsymmetricMatcher: {
    test: (s, v, self) => runCustom("", String(s.a.name), s.a, self, [v, ...s.b], s.not, s.promise, null, true),
    print: (s, self) => s.a === satisfies ? printSatisfies(s) : (ownPrint(s, self) ?? "") + (s.not ? "not " : "") + String(s.a.name) + " " + show(s.b),
  },
};
// the text a matcher of expect.extend() gives itself with toAsymmetricMatcher(), if it has one
const ownPrint = (s, self) => { try { if (isFn(s.a.toAsymmetricMatcher)) return String(s.a.apply(self, s.b)); } catch {} return U; };
// expect.toSatisfy() prints as in Vitest: toSatisfy<[Function isOdd], "is odd">
const printSatisfies = s => (s.not ? "not." : "") + "toSatisfy<" + s.b.map(v => isFn(v) ? "[Function " + (v.name || "anonymous") + "]" : typeof v === "string" ? JSON.stringify(v) : show(v)).join(", ") + ">";
const printMatcher = m => { const s = m[S], p = kinds[s.kind].print(s, m); return s.promise ? "promise " + (s.promise === 1 ? "resolved" : "rejected") + " to " + p : p; };
// Whether the matcher takes the value; resolvesTo and rejectsTo look at what the promise settled with.
const matchAsym = (m, v) => {
  const s = m[S];
  if (s.promise) {
    const p = once(PROMISE, U, v, () => toAwait(v) ?? U), st = p ? N.promiseState(p) : U;
    if (!st) return false;
    if (st[0] === 0) waitFor(p);
    if (st[0] !== s.promise) return false;
    v = st[1];
  }
  if (s.kind === "ExpectCloseTo" && typeof v !== "number") return false;
  const r = kinds[s.kind].test(s, v, m);
  return s.kind !== "ExpectCustomAsymmetricMatcher" && s.not ? !r : r;
};
const asymProto = {};
for (const k of Object.keys(kinds)) {
  const p = asymProto[k] = tagged(k);
  hidden(p, isA, function (v) { return matchAsym(this, v); });
  hidden(p, custom, function () { return printMatcher(this); });
}
hidden(asymProto.ExpectCustomAsymmetricMatcher, "asymmetricMatch", function asymmetricMatch(v) { return barrier(() => matchAsym(this, v)); });
// what js/snapshot.js reads to print one
const INFO = Symbol.for("cxbun.asymmetric.info");
const infoOf = m => {
  const s = m[S], custom = s.kind === "ExpectCustomAsymmetricMatcher";
  return { kind: custom ? "Custom" : s.kind.slice(6), not: s.not, promise: ["", "resolves", "rejects"][s.promise], sample: s.a, digits: s.b, name: custom ? String(s.a.name) : U, args: custom ? s.b : U, print: custom && s.a === satisfies ? () => printSatisfies(s) : U };
};
const asym = (kind, flags, a, b) => { const o = Object.create(asymProto[kind]); N.define(o, S, { value: { kind, not: !!flags.not, promise: flags.promise | 0, a, b } }); N.define(o, INFO, { get() { return infoOf(this); } }); return o; };
const isAsym = v => isObject(v) && v[S] !== U;
const staticHead = what => T.pretty("<d>expect.<r>" + what);
const satisfies = N.named("toSatisfy", function (received, predicate) { return { pass: !!predicate(received) }; });
const makers = {
  any(flags, C) { if (C === U) throw new Error("any() expects to be passed a constructor function. Please pass one or use anything() to match any object."); if (!isCtor(C)) throw new Error(staticHead("any<d>(<r>constructor<d>)<r>\n\nExpected a constructor\n")); return asym("ExpectAny", flags, C); },
  anything(flags) { return asym("ExpectAnything", flags); },
  arrayContaining(flags, a) { if (!Array.isArray(a)) throw new Error(staticHead("arrayContaining<d>(<r>array<d>)<r>\n\nExpected a array\n")); return asym("ExpectArrayContaining", flags, a); },
  closeTo(flags, n, d) { if (typeof n !== "number") throw new Error(staticHead("closeTo<d>(<r>number<d>, precision?)<r>\n\nExpected a number value")); if (d === U) d = 2; if (typeof d !== "number") throw new Error(staticHead("closeTo<d>(number, <r>precision?<d>)<r>\n\nPrecision must be a number or undefined")); return asym("ExpectCloseTo", flags, n, d); },
  objectContaining(flags, o) { if (!isObject(o)) throw new Error(staticHead("objectContaining<d>(<r>object<d>)<r>\n\nExpected an object\n")); return asym("ExpectObjectContaining", flags, o); },
  stringContaining(flags, s) { if (!isString(s)) throw new Error(staticHead("stringContaining<d>(<r>string<d>)<r>\n\nExpected a string\n")); return asym("ExpectStringContaining", flags, String(s)); },
  stringMatching(flags, t) { if (!isString(t) && !isRegExp(t)) throw new Error(staticHead("stringMatching<d>(<r>string<d>)<r>\n\nExpected a string or regular expression\n")); return asym("ExpectStringMatching", flags, t, isRegExp(t) ? t : new RegExp(String(t))); },
  toSatisfy(flags, ...args) { if (!isFn(args[0])) throw new Error(staticHead("toSatisfy<d>(<r>predicate<d>, message?)<r>\n\nExpected a function\n")); return asym("ExpectCustomAsymmetricMatcher", flags, satisfies, args); },
};
// expect.not, expect.resolvesTo and expect.rejectsTo: the same makers with flags
const staticProto = tagged("ExpectStatic");
const F = Symbol("flags");
const newStatic = flags => { const o = Object.create(staticProto); N.define(o, F, { value: flags }); return o; };
for (const k of Object.keys(makers)) { const f = N.named(k, function (...a) { return makers[k](this[F], ...a); }); N.define(f, "length", { value: 1, configurable: true }); hidden(staticProto, k, f); }
N.define(staticProto, "not", { get() { return newStatic({ not: !this[F].not, promise: this[F].promise }); }, configurable: true });
const chainAsync = (promise, name) => function () { const f = this[F]; if (f.promise) throw new Error("expect." + name + ": already called expect." + (f.promise === 1 ? "resolvesTo" : "rejectsTo") + " on this chain"); return newStatic({ not: f.not, promise }); };
N.define(staticProto, "resolvesTo", { get: chainAsync(1, "resolvesTo"), configurable: true });
N.define(staticProto, "rejectsTo", { get: chainAsync(2, "rejectsTo"), configurable: true });

// ---- the `this` of a matcher of expect.extend() and its utils
const paint = (tag, text) => text === "" ? "" : T.colors ? T.pretty(tag) + text + T.pretty("<r>") : text;
const printValue = (v, tag) => (tag && T.colors ? T.pretty(tag) : "") + (isError(v) ? "[" + String(v) + "]" : show(v)) + (tag && T.colors ? T.pretty("<r>") : "");
const jestType = v => v === U ? "undefined" : v === null ? "null" : Array.isArray(v) ? "array" : typeof v === "boolean" ? "boolean" : isFn(v) ? "function" : typeof v === "number" ? "number" : typeof v === "string" ? "string" : typeof v === "bigint" ? "bigint" : typeof v === "symbol" ? "symbol" : ["regexp", "map", "set", "date"][[15, 9, 10, 8].indexOf(cls(v))] ?? "object";
const NO_DIFFERENCE = "Compared values have no visual difference.";
const utils = tagged("ExpectMatcherUtils");
const util = (name, length, f) => { N.named(name, f); N.define(f, "length", { value: length, configurable: true }); utils[name] = f; };
util("stringify", 1, function (v) { return printValue(v, ""); });
util("printExpected", 1, function (v) { return printValue(v, "<green>"); });
util("printReceived", 1, function (v) { return printValue(v, "<red>"); });
util("EXPECTED_COLOR", 1, function (...texts) { return paint("<green>", texts.map(String).join(" ")); });
util("RECEIVED_COLOR", 1, function (...texts) { return paint("<red>", texts.map(String).join(" ")); });
util("matcherHint", 1, function (...a) {
  const label = (v, d) => v === U ? d : String(v);
  if (typeof a[0] !== "string") throw new Error("matcherHint: the first argument (matcher name) must be a string");
  const name = a[0], received = label(a[1], "received"), expected = label(a[2], "expected"), o = a[3] === null ? U : a[3];
  if (o !== U && !isObject(o)) throw new Error("matcherHint: options must be an object (or undefined)");
  const opt = k => o === U ? U : o[k];
  const comment = label(opt("comment"), ""), expectedColor = opt("expectedColor"), direct = !!opt("isDirectExpectCall"), not = !!opt("isNot"), promise = label(opt("promise"), ""), receivedColor = opt("receivedColor"), sa = opt("secondArgument"), second = label(sa ? sa : U, ""), secondColor = opt("secondArgumentColor");
  const paintLabel = (text, tag, key, color) => { if (color === U) return paint(tag, text); if (!isFn(color)) throw new TypeError("matcherHint: options." + key + " must be a function"); return String(color(text)); };
  let hint = "", dim = "expect";
  const flush = last => { hint += paint("<d>", dim + last); dim = ""; };
  if (!direct && received !== "") { flush("("); hint += paintLabel(received, "<red>", "receivedColor", receivedColor); dim += ")"; }
  if (promise !== "") { flush("."); hint += promise; }
  if (not) { flush("."); hint += "not"; }
  if (name.includes(".")) dim += name; else { flush("."); hint += name; }
  if (expected === "") dim += "()";
  else { flush("("); hint += paintLabel(expected, "<green>", "expectedColor", expectedColor); if (second !== "") { hint += paint("<d>", ", "); hint += paintLabel(second, "<green>", "secondArgumentColor", secondColor); } dim += ")"; }
  if (comment !== "") dim += " // " + comment;
  return hint + paint("<d>", dim);
});
util("printWithType", 3, function (name, value, print) {
  name = String(name);
  if (!isFn(print)) throw new TypeError("printWithType: the third argument (print) must be a function");
  const printed = String(print(value));
  return value === U || value === null ? name + " has value: " + printed : name + " has type:  " + jestType(value) + "\n" + name + " has value: " + printed;
});
util("diff", 2, function (expected, received) {
  const t = typeof expected;
  if (t === typeof received && (t === "number" || t === "bigint" || t === "boolean")) return null;
  if (Object.is(expected, received)) return paint("<d>", NO_DIFFERENCE);
  if (isAsym(expected)) return null;
  const et = jestType(expected), rt = jestType(received);
  if (et !== rt) return "  Comparing two different types of values. Expected " + paint("<green>", et) + " but received " + paint("<red>", rt) + ".";
  const D = T.part("expectdiff");
  const [r, e] = et === "string" ? [received, expected] : [D.format(received), D.format(expected)];
  return r === e ? paint("<d>", NO_DIFFERENCE) : D.print(false, r, e);
});
const C = Symbol("context");
const contextProto = tagged("ExpectMatcherContext");
const seqOf = c => { const s = c[C].seq; return s && !s.done ? s : T.cur; };
const getter = (name, get) => N.define(contextProto, name, { get, configurable: true, enumerable: false });
const contextEquals = N.named("equals", function (a, b, customTesters, strictCheck) {
  const was = scoped;
  scoped = Array.isArray(customTesters) && customTesters.length ? customTesters : null;
  try { return barrier(() => strictCheck ? strictEquals(a, b) : equals(a, b)); } finally { scoped = was; }
});
N.define(contextEquals, "length", { value: 4, configurable: true });
// the names around a test are joined with " > " in a file of Vitest's flavour
const testName = s => {
  if (!s || !s.entry) return U;
  if (s.name === "") return "(unnamed)";
  if (!s.entry.vitest) return s.name;
  const p = [s.entry.name ?? ""];
  for (let q = s.scope; q && q.parent; q = q.parent) if (q.name !== "") p.unshift(q.name);
  return p.join(" > ");
};
getter("assertionCalls", function () { const s = seqOf(this); return s ? s.expects : 0; });
getter("currentTestName", function () { return testName(seqOf(this)); });
getter("customTesters", function () { return liveTesters() ?? []; });
getter("equals", function () { return contextEquals; });
getter("expand", function () { return false; });
getter("expectedAssertionsNumber", function () { const s = seqOf(this); return s && s.assertions !== null && s.assertions >= 0 ? s.assertions : null; });
getter("isExpectingAssertions", function () { const s = seqOf(this); return !!s && s.assertions === -1; });
getter("isNot", function () { return this[C].not; });
getter("promise", function () { return ["", "resolves", "rejects"][this[C].promise]; });
getter("suppressedErrors", function () { return []; });
getter("testPath", function () { return T.file ?? U; });
getter("utils", function () { return utils; });
const context = (not, promise, seq) => { const o = Object.create(contextProto); N.define(o, C, { value: { not, promise, seq } }); return o; };

// Runs the matcher of expect.extend() on [received, ...arguments]: for expect(x).name() and for expect.name() in a
// comparison (silent: only the answer).
function runCustom(label, name, fn, who, args, not, promise, seq, silent) {
  let result = once(MATCHER, who, args[0], () => fn.apply(context(not, promise, seq), args));
  if (nativePromise(result)) {
    N.seen(result);
    const st = N.promiseState(result);
    if (st[0] === 0) waitFor(result);
    if (st[0] === 2) { T.printError(st[1]); throw new Error("Matcher `" + name + "` returned a promise that rejected"); }
    result = st[1];
  }
  let pass = false, message = U, valid = false;
  if (isObject(result)) {
    const p = result.pass;
    if (p !== U) { pass = !!p; valid = true; const m = result.message; if (m !== U) { if (typeof m !== "string" && !isFn(m)) valid = false; else message = m; } }
  }
  if (!valid) { const e = new Error("Unexpected return from matcher function `" + name + "`.\nMatcher functions should return an object in the following format:\n  {message?: string | function, pass: boolean}\n'" + show(result) + "' was returned"); e.name = "InvalidMatcherError"; throw e; }
  if (not) pass = !pass;
  if (pass || silent) return pass;
  if (isFn(message)) message = message.call(G);
  const text = message ? String(message) : "No message was specified for this matcher.";
  throw new Error(label === "" ? text : label + "\n\n" + text);
}
// the names of the parameters of a matcher function after the first, as its source has them
const customParams = fn => {
  let src; try { src = Function.prototype.toString.call(fn); } catch { src = ""; }
  const l = src.indexOf("("), r = l < 0 ? -1 : src.indexOf(")", l);
  if (r < 0) return T.pretty("<green>...args<r>");
  const names = src.slice(l + 1, r).split(",");
  let s = "";
  names.forEach((n, i) => { if (i === 0) return; s += i > 1 ? T.colors ? T.pretty("<r><d>, <r><green>") : ", " : T.colors ? T.pretty("<green>") : ""; n = n.replace(/^ +| +$/g, ""); s += n !== "" ? n : "arg" + (i - 1); });
  if (names.length > 1 && T.colors) s += T.pretty("<r>");
  return s;
};

// ---- expect(value): X holds the value, the label and the flags that .not, .resolves and .rejects set
const X = Symbol("expect");
const proto = tagged("Expect");
const labelOf = m => typeof m === "string" ? m : isObject(m) && isFn(m.toString) ? String(m) : "";
const make = (argc, v, message, more) => { const x = Object.create(proto); N.define(x, X, { value: { v, label: labelOf(message), not: false, promise: 0, soft: false, poll: null, ran: false, seq: T.cur, file: T.cur ? T.cur.file : T.file, counted: true, ...more } }); return x; };
N.define(proto, "not", { get() { const s = this[X], fresh = s.ran; s.ran = false; s.not = !s.not || fresh || ofVitest(s.seq); return this; }, configurable: true });
N.define(proto, "resolves", { get() { const s = this[X]; if (s.poll) throw new Error("expect.poll() does not support .resolves"); if (s.promise === 2) throw new Error("Cannot chain .resolves() after .rejects()"); s.promise = 1; return this; }, configurable: true });
N.define(proto, "rejects", { get() { const s = this[X]; if (s.poll) throw new Error("expect.poll() does not support .rejects"); if (s.promise === 1) throw new Error("Cannot chain .rejects() after .resolves()"); s.promise = 2; return this; }, configurable: true });

// One call of a matcher. The matcher reads the received value, counts itself and passes or fails through it.
class Call {
  constructor(x, fn, args) {
    const s = x[X];
    this.x = x; this.fn = fn; this.args = args;
    this.v = s.v; this.label = s.label; this.not = s.not; this.promise = s.promise; this.soft = s.soft; this.poll = s.poll; this.seq = s.seq; this.counts = s.counted;
    this.kept = U; this.settled = 0; this.value = U;
    this.name = ""; this.params = NO; this.signed = s.not;
    this.journal = []; this.cursor = 0; this.counted = 0;
    this.out = null; this.site = null; this.held = false; this.replays = 0; this.abandoned = false;
  }
  begin(name, params) { this.name = name; this.params = T.pretty(params); this.signed = this.not; return this; }
  // reads the received value, then counts the call
  start(name, params) { this.begin(name, params); const r = this.received(); this.count(); return r; }
  count() { if (!this.counts) return this; T.expects++; const s = this.seq; if (s && !s.done) s.expects++; this.counted++; return this; }
  uncount() { T.expects -= this.counted; const s = this.seq; if (s && !s.done) s.expects -= this.counted; this.counted = 0; }
  // the value in expect(value), or what it settled with after .resolves / .rejects
  received() {
    if (!this.promise) return this.v;
    if (this.settled === this.promise) return this.value;
    const [expected, received] = this.settled === 0 ? ["Expected promise", "Received: "] : this.promise === 2 ? ["Expected promise that rejects", "Received promise that resolved: "] : ["Expected promise that resolves", "Received promise that rejected: "];
    throw new Error((this.label === "" ? signature(this.promise, this.not, this.name, this.params) : this.label) + "\n\n" + fmt("{}<r>\n{}<red>{}<r>\n", expected, received, show(this.v)));
  }
  get notWord() { return this.not ? "not " : ""; }
  passes(matched) { return matched !== this.not; }
  // the error of a failure: the body under the label or the signature. o: other parameters or another .not for it
  fail(body, o) {
    const params = o && o.params !== U ? T.pretty(o.params) : this.params, not = o && o.not !== U ? o.not : this.signed;
    return new Error((this.label === "" ? signature(0, not, this.name, params) : this.label) + "\n\n" + body);
  }
  failUnsigned(error) { return new Error(this.label + "\n\n" + "Matcher error: " + error + "\n"); }
  failReceived(received) { return this.fail(fmt("Received: <red>{}<r>\n", show(received))); }
  failExpected(expected, received) { return this.fail(fmt("Expected: {}<green>{}<r>\nReceived: <red>{}<r>\n", this.notWord, show(expected), show(received))); }
  failExpectedTo(verb, expected, received) { return this.fail(fmt("Expected to {}{}: <green>{}<r>\nReceived: <red>{}<r>\n", this.notWord, verb, show(expected), show(received))); }
  failDiff(expected, received) { return this.fail(diffOf(received, expected, this.not) + "\n"); }
}

// ---- running a call: at once, or again each time the promise it waits for has settled
const running = s => !!s && !s.done;
// whether to side with Vitest where it and Jest disagree: the test that runs was registered through "vitest"
const ofVitest = s => { if (!running(s)) return false; const e = s.entry ?? s.now; return !!(e && e.vitest); };
// One pass over the matcher. Throws a Wait when a promise is still pending.
const pass = c => {
  const was = cur;
  cur = c; c.cursor = 0;
  try {
    if (c.promise) {
      if (c.kept === U) {
        let p = toAwait(c.v);
        if (!p && isFn(c.v)) p = toAwait(c.v());
        c.kept = p ?? null;
      }
      const st = c.kept ? N.promiseState(c.kept) : U;
      if (!st) c.settled = 0;
      else if (st[0] === 0) throw new Wait(c.kept);
      else { c.settled = st[0]; c.value = st[1]; }
      c.fn(c, ...c.args);
      return Promise.resolve(U);
    }
    if (c.poll) return polled(c);
    return c.fn(c, ...c.args);
  } finally { cur = was; }
};
// the frames of the place that called the matcher, for an error made long after
const continueStack = (e, site) => {
  try {
    if (!isError(e) || !site) return;
    const from = String(site.stack), at = from.indexOf("\n    at ");
    if (at < 0) return;
    const own = String(e.stack), cut = own.indexOf("\n    at ");
    e.stack = (cut < 0 ? own : own.slice(0, cut)) + from.slice(at);
  } catch {}
};
// A failure that the test does not get as an exception: it is printed, and the test fails when it ends.
// A test that is to fail has failed by it, and does not tell how.
const failSeq = (s, e) => {
  const mode = s.entry ? s.entry.mode : U;
  if (mode === "failing" || mode === "todo") { s.threw = true; return; }
  if (mode !== "fails") T.printError(e);
  if (!String(s.result).startsWith("fail")) s.result = "fail";
};
const release = c => { if (!c.held) return; c.held = false; if (c.seq.waiting) c.seq.waiting.delete(c); if (running(c.seq)) T.matcherDone(c.seq); };
const endedError = () => T.endedError ??= new Error("The test that called this matcher has ended");
// The callback of the sequence has failed or run out of time: what still waits in it rejects, so that the code
// around an awaited matcher unwinds.
T.matchersEnd = s => {
  const list = s.waiting ? [...s.waiting] : [];
  s.waiting = U; s.pending = 0;
  for (const c of list) { if (c.abandoned) continue; c.abandoned = true; c.held = false; N.seen(c.out.promise); c.out.reject(endedError()); }
};
const again = c => {
  if (c.abandoned) return;
  if (c.held && !running(c.seq)) { c.abandoned = true; c.held = false; N.seen(c.out.promise); c.out.reject(endedError()); return; }
  let failed = false, err;
  if (++c.replays > 2000) { failed = true; err = new Error(c.fn.name_ + "() waited for 2000 promises in a row and hit another one"); }
  else {
    const recorded = c.journal.length;
    try { pass(c); } catch (e) { if (e instanceof Wait) { c.uncount(); wake(c, e.promise); return; } failed = true; err = e; }
    if (!failed && c.cursor < recorded) { failed = true; err = anotherPath(); }
  }
  if (!failed) { release(c); c.out.resolve(U); return; }
  if (!c.poll) continueStack(err, c.site);
  if (c.soft && running(c.seq)) { failSeq(c.seq, err); release(c); c.out.resolve(U); return; }
  if (c.held && !N.promiseState(c.out.promise)[2]) { N.seen(c.out.promise); c.out.reject(err); failSeq(c.seq, err); release(c); return; }
  release(c);
  c.out.reject(err);
};
const wake = (c, promise) => { const f = () => again(c); promise.then(f, f); };
// The call waits for the promise: it gives its own promise, and the test that made it does not end before it.
const defer = (c, promise) => {
  c.uncount();
  if (!c.out) {
    let resolve, reject;
    const p = new Promise((a, b) => { resolve = a; reject = b; });
    c.out = { promise: p, resolve, reject };
    c.site = new Error("");
    if (running(c.seq)) { c.seq.pending++; c.held = true; (c.seq.waiting ??= new Set()).add(c); }
  }
  wake(c, promise);
  return c.out.promise;
};
const invoke = (x, fn, args) => {
  x[X].ran = true;
  const c = new Call(x, fn, args);
  // in a test of Vitest's flavour .resolves and .rejects answer later, also on a promise that has settled
  if (c.promise && ofVitest(c.seq)) return defer(c, Promise.resolve());
  try { return pass(c); } catch (e) {
    if (e instanceof Wait) return defer(c, e.promise);
    if (c.soft && running(c.seq)) { failSeq(c.seq, e); return c.promise || c.poll ? Promise.resolve(U) : U; }
    throw e;
  }
};

// ---- expect.poll(): the matcher is tried on what the function returns until it passes or the time is over
const NOT_POLLED = ["toThrow", "toThrowError", "toMatchSnapshot", "toMatchInlineSnapshot", "toThrowErrorMatchingSnapshot", "toThrowErrorMatchingInlineSnapshot"];
const polled = c => {
  c.count();
  const polling = once(POLL, U, U, () => {
    const name = c.fn.name_;
    if (NOT_POLLED.includes(name)) throw new Error("expect.poll() does not support ." + name + "(). Use vi.waitFor() instead");
    // after vi_wait.rs of Bun: real time also under fake timers, which move by the interval between two attempts
    const { interval, timeout } = c.poll, f = c.v, late = new Error("Matcher did not succeed in time.");
    return new Promise((resolve, reject) => {
      let pending = true, waiting = false, last, timer;
      const deadline = T.real.now() + timeout;
      const settle = (ok, e) => { if (!pending) return; pending = false; if (timer !== U) T.real.clearTimeout(timer); if (ok) resolve(U); else reject(e); };
      const check = v => {
        let r;
        try { const inner = make(1, v, c.label, { counted: false, seq: null }); inner[X].not = c.not; r = proto[name].apply(inner, c.args); }
        catch (e) { continueStack(e, late); last = e; return; }
        // a matcher that waits for a promise is one attempt until it has answered
        if (nativePromise(r)) { waiting = true; r.then(() => { waiting = false; settle(true); }, e => { waiting = false; continueStack(e, late); last = e; }); return; }
        settle(true);
      };
      const poll = first => {
        if (!first && !waiting) {
          const r = T.part("faketimers").advance(interval);
          if (r !== null) { if (r.stop) { settle(false, r.thrown); return; } last = r.thrown; return; }
        }
        if (waiting || !pending) return;
        try {
          const v = f();
          let then;
          if (isObject(v) && !isFn(v) && isFn(then = v.then)) {
            waiting = true;
            try { then.call(v, x => { if (waiting) { waiting = false; check(x); } }, e => { if (waiting) { waiting = false; last = e; } }); } catch (e) { waiting = false; throw e; }
          } else check(v);
        } catch (e) {
          last = e;
          // thrown in a later attempt: the frames of the call follow its own
          if (!first) try { if (isError(e)) { const from = String(late.stack), at = from.indexOf("\n    at "); if (at >= 0) e.stack = String(e.stack) + from.slice(at); } } catch {}
        }
      };
      const arm = () => { const now = T.real.now(); timer = T.real.setTimeout(fire, Math.max(0, Math.min(Math.max(interval, 1), deadline - now))); };
      const fire = () => {
        timer = U;
        if (!pending) return;
        if (c.abandoned) { pending = false; return; }
        if (T.real.now() >= deadline) {
          if (!last) { settle(false, late); return; }
          if (isObject(last)) try { if (last.cause === U) Object.defineProperty(last, "cause", { value: late, writable: true, configurable: true, enumerable: false }); } catch {}
          settle(false, last);
          return;
        }
        poll(false);
        if (pending) arm();
      };
      poll(true);
      if (pending) arm();
    });
  });
  const st = N.promiseState(polling);
  N.seen(polling);
  if (st[0] === 0) waitFor(polling);
  if (st[0] === 2) throw st[1];
  return Promise.resolve(U);
};

// ---- the matchers
const M = {};    // name -> function (call, ...arguments)
const lengths = {};
const matcher = (name, length, fn) => { M[name] = fn; lengths[name] = length; };
const alias = (name, of) => { M[name] = M[of]; lengths[name] = lengths[of]; };
const method = (name, run) => N.named(name, function (...args) { if (!isObject(this) || !this[X]) throw new TypeError("Expected this to be instanceof Expect"); return invoke(this, run, args); });
const install = name => {
  const fn = M[name], run = (c, ...args) => fn(c, ...args);
  run.name_ = name;
  const f = method(name, run);
  N.define(f, "length", { value: lengths[name], configurable: true });
  hidden(proto, name, f);
};

// equality
matcher("toBe", 1, (m, expected) => {
  const received = m.start("toBe", EXPECTED);
  if (m.passes(Object.is(expected, received))) return;
  if (m.not) throw m.fail(fmt("Expected: not <green>{}<r>\n", show(expected)));
  if (equals(received, expected) || strictEquals(received, expected)) {
    if (m.label === "") throw m.fail(fmt("Expected: <green>{}<r>\nReceived: serializes to the same string\n", show(expected)));
    throw m.fail(fmt("<d>If this test should pass, replace \"toBe\" with \"toEqual\" or \"toStrictEqual\"<r>\n\nExpected: <green>{}<r>\nReceived: serializes to the same string\n", show(expected)));
  }
  if (isString(expected) && isString(received)) throw m.failDiff(expected, received);
  throw m.failExpected(expected, received);
});
matcher("toEqual", 1, (m, expected) => { const received = m.start("toEqual", EXPECTED); if (!m.passes(equals(received, expected))) throw m.failDiff(expected, received); });
matcher("toStrictEqual", 1, (m, expected) => { const received = m.start("toStrictEqual", EXPECTED); if (!m.passes(strictEquals(received, expected))) throw m.failDiff(expected, received); });
matcher("toMatchObject", 1, (m, expected) => {
  const received = m.start("toMatchObject", EXPECTED);
  if (m.not && !(isObject(received) && isObject(expected)) && ofVitest(m.x[X].seq)) return;    // to Vitest it is one that does not match
  if (!isObject(received)) throw m.fail(fmt("<b>Matcher error<r>: <red>received<r> value must be a non-null object\n"));
  if (!isObject(expected)) throw m.fail(fmt("<b>Matcher error<r>: <green>expected<r> value must be a non-null object\n"), { params: NO });
  const [matched, shown] = EQ.matchShown(received, expected, m.not);
  if (!m.passes(matched)) throw m.failDiff(expected, shown);
});
// the value at a path like "a.b[0]" or ["a", "b", 0]: [found, value]
// As Jest, the brackets are not checked: every "[" and "]" is skipped, and a "." at the start, at the end or after
// another one is a property with the empty name.
const MISSING = Symbol("missing");
const step = (base, name) => { if (base === U || base === null) return MISSING; const o = Object(base); return name in o ? o[name] : MISSING; };
const atPath = (value, path) => {
  const found = v => v === MISSING ? [false] : [true, v];
  if (typeof path === "string") {
    const n = path.length, mark = c => c === "[" || c === "]" || c === ".";
    if (n === 0) return found(step(value, ""));
    let at = value, i = 0, j = 0;
    if (path[0] === ".") { at = step(at, ""); if (at === MISSING) return [false]; }
    while (i < n) {
      let c = path[i];
      while (mark(c)) {
        i++;
        if (i === n) return c === "." ? found(step(at, "")) : j === 0 ? [false] : found(at);
        const previous = c;
        c = path[i];
        if (previous === "." && c === ".") { at = step(at, ""); if (at === MISSING) return [false]; }
      }
      j = i;
      while (j < n && !mark(path[j])) j++;
      at = step(at, path.slice(i, j));
      if (at === MISSING) return [false];
      i = j;
    }
    return found(at);
  }
  if (!Array.isArray(path)) return [false];
  let at = value;
  for (let i = 0; i < path.length; i++) {
    const item = path[i];
    if (typeof item !== "string" && typeof item !== "number") return [false];
    at = step(at, String(item));
    if (at === MISSING) return [false];
  }
  return found(at);
};
matcher("toHaveProperty", 2, (m, path, ...value) => {
  m.begin("toHaveProperty", "<green>path<r><d>, <r><green>value<r>").count();
  const wants = value.length > 0, expected = value[0], received = m.received();
  const vitest = ofVitest(m.x[X].seq), nothing = received === U || received === null;
  if (nothing && vitest) throw new TypeError(".toHaveProperty() expects to receive a valid object, but got " + received);
  if (typeof path !== "string" && !(isObject(path) && isIterable(path))) throw new Error("Expected path must be a string or an array");
  // in Vitest an own key that is spelled like the whole path wins over walking the path
  const [found, at] = nothing ? [false] : vitest && typeof path === "string" && Object.hasOwn(Object(received), path) ? [true, received[path]] : atPath(received, path);
  const matched = found && wants ? equals(at, expected) : found;
  if (m.passes(matched)) return;
  const only = { params: "<green>path<r>" };
  if (!found && !wants) throw m.fail(fmt("Expected path: <green>{}<r>\n\nUnable to find property\n", show(path)), only);
  if (found && !wants) throw m.fail(fmt("Expected path: not <green>{}<r>\n\nReceived value: <red>{}<r>\n", show(path), show(at)), only);
  if (!found) throw m.fail(fmt("Expected path: <green>{}<r>\n\nExpected value: <green>{}<r>\n\nUnable to find property\n", show(path), show(expected)));
  if (m.not) throw m.fail(fmt("Expected path: <green>{}<r>\n\nExpected value: not <green>{}<r>\n", show(path), show(expected)));
  throw m.failDiff(expected, at);
});

// one question about the received value
const isOdd = v => { if (typeof v === "bigint") return (v & 1n) === 1n; if (typeof v !== "number") return U; const r = Math.abs(v % 2); return r === 0 || r === 1 ? r === 1 : U; };
const predicates = {
  toBeArray: v => Array.isArray(v), toBeBoolean: v => typeof v === "boolean", toBeDate: isDate, toBeDefined: v => v !== U, toBeEven: v => isOdd(v) === false, toBeFalse: v => v === false, toBeFalsy: v => !v,
  toBeFinite: v => typeof v === "number" && Number.isFinite(v), toBeFunction: isFn, toBeInteger: isInt, toBeNaN: v => typeof v === "number" && v !== v, toBeNegative: v => typeof v === "number" && Number.isFinite(v) && v < 0,
  toBeNil: v => v === U || v === null, toBeNull: v => v === null, toBeNumber: v => typeof v === "number", toBeOdd: v => isOdd(v) === true, toBePositive: v => typeof v === "number" && Number.isFinite(v) && v > 0,
  toBeString: isString, toBeSymbol: v => typeof v === "symbol", toBeTrue: v => v === true, toBeTruthy: v => !!v, toBeUndefined: v => v === U,
};
for (const [name, test] of Object.entries(predicates)) matcher(name, 0, m => { const received = m.start(name, NO); if (!m.passes(test(received))) throw m.failReceived(received); });
matcher("toBeObject", 0, m => {
  const received = m.start("toBeObject", NO);
  if (m.passes(isObject(received))) return m.x;
  throw m.fail(fmt(m.not ? "Expected value <b>not<r> to be an object\n\nReceived: <red>{}<r>\n" : "Expected value to be an object\n\nReceived: <red>{}<r>\n", show(received)));
});
matcher("toBeEmptyObject", 0, m => { const received = m.start("toBeEmptyObject", NO); const kind = isObject(received) && N.proxied(received, 0) === U ? cls(received) : 0; if (m.passes(isObject(received) && !isFn(received) && kind !== 9 && kind !== 10 && kind !== 15 && kind !== 8 && Object.keys(received).length === 0)) return m.x; throw m.failReceived(received); });
matcher("toBeValidDate", 0, m => { const received = m.start("toBeValidDate", NO); if (m.passes(isDate(received) && !isNaN(N.prim(received)))) return m.x; throw m.failReceived(received); });
const TYPES = ["function", "object", "bigint", "boolean", "number", "string", "symbol", "undefined"];
matcher("toBeTypeOf", 1, (m, expected) => {
  const received = m.start("toBeTypeOf", NO);
  if (!isString(expected)) throw argError("toBeTypeOf() requires a string argument");
  if (!TYPES.includes(String(expected))) throw argError("toBeTypeOf() requires a valid type string argument ('function', 'object', 'bigint', 'boolean', 'number', 'string', 'symbol', 'undefined')");
  const type = typeof received;
  if (m.passes(String(expected) === type)) return;
  throw m.fail(fmt("Expected type: {}<green>{}<r>\nReceived type: <red>\"{}\"<r>\nReceived value: <red>{}<r>\n", m.notWord, show(expected), type, show(received)));
});
matcher("toBeInstanceOf", 1, (m, expected) => {
  m.begin("toBeInstanceOf", EXPECTED).count();
  if (!isCtor(expected)) throw new Error("Expected value must be a function: " + show(expected));
  const received = m.received();
  if (m.passes(received instanceof expected)) return;
  throw m.fail(fmt("Expected constructor: {}<green>{}<r>\nReceived value: <red>{}<r>\n", m.notWord, show(expected), show(received)));
});
matcher("toSatisfy", 1, (m, predicate) => {
  m.begin("toSatisfy", EXPECTED).count();
  if (!isFn(predicate)) throw new Error("toSatisfy() argument must be a function");
  const received = m.received();
  if (m.passes(predicate(received) === true)) return;
  if (m.not) throw m.fail(fmt("Expected: not <green>{}<r>\n", show(predicate)));
  throw m.failExpected(predicate, received);
});
const withMessage = (m, name, message, fallback) => { m.begin(name, NO); if (message === U) message = fallback; else if (isString(message)) message = String(message); else throw argType(name, "message", "string"); m.count(); return message; };
matcher("pass", 1, (m, message) => { message = withMessage(m, "pass", message, "passes by .pass() assertion"); if (!m.passes(true)) throw m.fail(message + "\n"); });
matcher("fail", 1, (m, message) => { message = withMessage(m, "fail", message, "fails by .fail() assertion"); if (!m.passes(false)) throw m.fail(message + "\n", { not: true }); });

// numbers
const numeric = v => typeof v === "number" || typeof v === "bigint";
const ordered = (name, operator, holds) => matcher(name, 1, (m, expected) => {
  m.begin(name, EXPECTED).count();
  const received = m.received();
  if (!numeric(received) || !numeric(expected)) throw new Error("Expected and actual values must be numbers or bigints");
  if (m.passes(holds(received, expected))) return;
  throw m.fail(fmt("Expected: {}{} <green>{}<r>\nReceived: <red>{}<r>\n", m.notWord, operator, show(expected), show(received)));
});
ordered("toBeGreaterThan", ">", (a, b) => a > b);
ordered("toBeGreaterThanOrEqual", ">=", (a, b) => a >= b);
ordered("toBeLessThan", "<", (a, b) => a < b);
ordered("toBeLessThanOrEqual", "<=", (a, b) => a <= b);
matcher("toBeCloseTo", 1, (m, expected, precision) => {
  m.begin("toBeCloseTo", "<green>expected<r>, precision").count();
  if (typeof expected !== "number") throw argType("toBeCloseTo", "expected", "number");
  if (precision !== U && typeof precision !== "number") throw argType("toBeCloseTo", "precision", "number");
  if (precision === U) precision = 2;
  const received = m.received();
  if (typeof received !== "number") throw argType("expect", "received", "number");
  const same = !Number.isFinite(received) && !Number.isNaN(received) && received === expected, limit = Math.pow(10, -precision) / 2, difference = same ? 0 : Math.abs(received - expected);
  if (m.passes(same || difference < limit)) return;
  throw m.fail(fmt("Expected: <green>{}<r>\nReceived: <red>{}<r>\n\nExpected precision: {}\nExpected difference: < <green>{}<r>\nReceived difference: <red>{}<r>\n", show(expected), show(received), plain(precision), plain(limit), plain(difference)));
});
matcher("toBeWithin", 2, (m, start, end) => {
  const received = m.start("toBeWithin", "<green>start<r><d>, <r><green>end<r>");
  if (typeof start !== "number") throw new Error("toBeWithin() requires the first argument to be a number");
  if (typeof end !== "number") throw new Error("toBeWithin() requires the second argument to be a number");
  if (m.passes(typeof received === "number" && received >= start && received < end)) return;
  throw m.fail(fmt("Expected: {}between <green>{}<r> <d>(inclusive)<r> and <green>{}<r> <d>(exclusive)<r>\nReceived: <red>{}<r>\n", m.notWord, show(start), show(end), show(received)));
});

// collections
const notAList = () => new Error("Received value must be an array type, or both received and expected values must be strings.");
const noLength = v => new Error("Received value does not have a length property: " + show(v));
const lengthIsNaN = () => new Error("Received value has non-number length property: NaN");
const nonNegativeInteger = v => { if (typeof v === "number" && Math.round(v) === v && v >= 0) return v; throw new Error("Expected value must be a non-negative integer: " + show(v)); };
// reads to the end, also after a match
const anyIterated = (it, test) => { let any = false; for (const v of it) if (test(v)) any = true; return any; };
const itemsOf = it => once(ITEMS, U, it, () => Array.from(it));
matcher("toHaveLength", 1, (m, expected) => {
  const received = m.start("toHaveLength", EXPECTED);
  if (!isObject(received) && !isString(received)) throw noLength(received);
  expected = nonNegativeInteger(expected);
  const length = lengthOf(received);
  if (length === Infinity) throw noLength(received);
  if (length !== length) throw lengthIsNaN();
  if (m.passes(length === expected)) return;
  if (m.not) throw m.fail(fmt("Expected length: not <green>{}<r>\n", plain(expected)));
  throw m.fail(fmt("Expected length: <green>{}<r>\nReceived length: <red>{}<r>\n", plain(expected), plain(length)));
});
matcher("toBeArrayOfSize", 1, (m, size) => {
  m.begin("toBeArrayOfSize", NO);
  const received = m.received();
  if (!isInt(size)) throw new Error("toBeArrayOfSize() requires the first argument to be a number");
  m.count();
  if (!m.passes(Array.isArray(received) && received.length === size)) throw m.failReceived(received);
});
matcher("toBeEmpty", 0, m => {
  const received = m.start("toBeEmpty", NO), length = lengthOf(received);
  let empty;
  if (length !== length) throw lengthIsNaN();
  else if (length !== Infinity) empty = length === 0;
  else if (!isObject(received)) throw m.fail(fmt("Expected value to be a string, object, or iterable\n\nReceived: <red>{}<r>\n", show(received)), { not: false });
  else if (isIterable(received)) empty = !anyIterated(received, () => true);
  else { empty = true; for (const k in received) { empty = false; break; } if (empty) empty = !Object.getOwnPropertySymbols(received).some(k => Object.prototype.propertyIsEnumerable.call(received, k)); }
  if (m.passes(empty)) return;
  if (m.not) throw m.fail(fmt("Expected value <b>not<r> to be a string, object, or iterable\n\nReceived: <red>{}<r>\n", show(received)));
  throw m.fail(fmt("Expected value to be empty\n\nReceived: <red>{}<r>\n", show(received)));
});
matcher("toBeOneOf", 1, (m, expected) => {
  const received = m.start("toBeOneOf", EXPECTED);
  let matched;
  if (isArrayLike(expected)) matched = Array.prototype.some.call(expected, item => equals(item, received));
  else if (isIterable(expected)) matched = anyIterated(expected, item => equals(item, received));
  else throw notAList();
  if (!m.passes(matched)) throw m.failExpectedTo("be one of", expected, received);
});
const isDomNode = v => isFn(G.Node) && isObject(v) && v instanceof G.Node;
matcher("toContain", 1, (m, expected) => {
  const received = m.start("toContain", EXPECTED);
  let matched;
  if (isArrayLike(received)) { matched = false; for (let i = 0; i < received.length; i++) if (received[i] === expected) { matched = true; break; } }
  else if (typeof received === "string" && (typeof expected === "string" || ofVitest(m.x[X].seq))) matched = received.includes(`${expected}`);
  else if (ofVitest(m.x[X].seq) && isDomNode(received)) {
    if (!isDomNode(expected)) throw new TypeError("toContain() expected a DOM node as the argument, but got " + (expected === null ? "null" : typeof expected));
    matched = !!received.contains(expected);
  }
  else if (isIterable(received)) matched = anyIterated(received, item => item === expected);
  else throw notAList();
  if (!m.passes(matched)) throw m.failExpectedTo("contain", expected, received);
});
matcher("toContainEqual", 1, (m, expected) => {
  const received = m.start("toContainEqual", EXPECTED);
  let matched;
  if (isArrayLike(received)) matched = Array.prototype.some.call(received, item => equals(item, expected));
  else if (typeof received === "string" && isObject(expected) && cls(expected) === 6) matched = false;
  else if (isString(received) && isString(expected)) { const e = String(expected); matched = [...e].length === 1 && String(received).includes(e); }
  else if (isIterable(received)) matched = itemsOf(received).some(item => equals(item, expected));
  else throw notAList();
  if (m.passes(matched)) return m.x;
  if (m.not) throw m.fail(fmt("Expected to not contain: <green>{}<r>\n", show(expected)));
  throw m.failExpectedTo("contain", expected, received);
});
const arrayArgument = (m, expected) => { if (Array.isArray(expected)) return expected; throw argType(m.name, "expected", "array"); };
const contained = (m, matched, verb, expected, received) => { if (m.passes(matched)) return m.x; throw m.failExpectedTo(verb, expected, received); };
const valuesOf = o => o === U || o === null ? null : Object.values(o);
const hasValue = (values, v) => values.some(x => equals(x, v));
matcher("toContainKey", 1, (m, expected) => {
  m.begin("toContainKey", EXPECTED).count();
  const received = m.received();
  if (!isObject(received)) throw argError("Expected value must be an object\nReceived: " + show(received));
  return contained(m, has(received, expected), "contain", expected, received);
});
matcher("toContainKeys", 1, (m, expected) => {
  m.begin("toContainKeys", EXPECTED).count();
  const received = m.received();
  expected = arrayArgument(m, expected);
  return contained(m, isObject(received) ? expected.every(k => has(received, k)) : expected.length === 0, "contain", expected, received);
});
matcher("toContainAnyKeys", 1, (m, expected) => {
  m.begin("toContainAnyKeys", EXPECTED).count();
  const received = m.received();
  expected = arrayArgument(m, expected);
  return contained(m, isObject(received) && expected.some(k => has(received, k)), "contain", expected, received);
});
matcher("toContainAllKeys", 1, (m, expected) => {
  m.begin("toContainAllKeys", EXPECTED).count();
  const received = m.received();
  expected = arrayArgument(m, expected);
  const keys = Object.keys(received);
  return contained(m, keys.length === expected.length && keys.every(k => expected.some(e => equals(k, e))), "contain all keys", expected, keys);
});
matcher("toContainValue", 1, (m, expected) => {
  m.begin("toContainValue", EXPECTED).count();
  const received = m.received(), values = valuesOf(received);
  return contained(m, !!values && hasValue(values, expected), "contain", expected, received);
});
matcher("toContainValues", 1, (m, expected) => {
  m.begin("toContainValues", EXPECTED).count();
  expected = arrayArgument(m, expected);
  const received = m.received(), values = valuesOf(received);
  return contained(m, values ? expected.every(v => hasValue(values, v)) : true, "contain", expected, received);
});
matcher("toContainAnyValues", 1, (m, expected) => {
  m.begin("toContainAnyValues", EXPECTED).count();
  expected = arrayArgument(m, expected);
  const received = m.received(), values = valuesOf(received);
  return contained(m, values ? expected.some(v => hasValue(values, v)) : false, "contain any of the following values", expected, received);
});
matcher("toContainAllValues", 1, (m, expected) => {
  m.begin("toContainAllValues", EXPECTED).count();
  expected = arrayArgument(m, expected);
  const received = m.received(), values = valuesOf(received);
  return contained(m, values ? values.length !== 0 && values.length === expected.length && expected.every(v => hasValue(values, v)) : false, "contain all values", expected, received);
});

// text
const substring = (name, verb, holds) => matcher(name, 1, (m, expected) => {
  if (!isString(expected)) throw new Error(name + "() requires the first argument to be a string");
  const received = m.start(name, EXPECTED);
  if (!m.passes(isString(received) && holds(String(received), String(expected)))) throw m.failExpectedTo(verb, expected, received);
});
substring("toStartWith", "start with", (a, b) => a.startsWith(b));
substring("toEndWith", "end with", (a, b) => a.endsWith(b));
substring("toInclude", "include", (a, b) => a.includes(b));
matcher("toIncludeRepeated", 2, (m, sub, count) => {
  m.begin("toIncludeRepeated", EXPECTED).count();
  if (!isString(sub)) throw new Error("toIncludeRepeated() requires the first argument to be a string");
  if (!isAnyInt(count)) throw new Error("toIncludeRepeated() requires the second argument to be a number");
  const received = m.received();
  if (!isString(received)) throw new Error("toIncludeRepeated() requires the expect(value) to be a string");
  const text = String(received), needle = String(sub);
  if (needle === "") throw new Error("toIncludeRepeated() requires the first argument to be a non-empty string");
  const times = count >>> 0;
  let n = 0;
  for (let i = text.indexOf(needle); i >= 0; i = text.indexOf(needle, i + needle.length)) n++;
  if (m.passes(n === times)) return;
  const verb = !m.not && times === 0 ? "to not include" : m.not && times >= 1 ? "not to include" : "to include";
  if (times > 1) throw m.fail(fmt("Expected {}: <green>{}<r> <green>{}<r> times \nReceived: <red>{}<r>\n", verb, show(sub), show(count), show(received)));
  throw m.fail(fmt("Expected {}: <green>{}<r>{}\nReceived: <red>{}<r>\n", verb, show(sub), m.not ? " " : "", show(received)));
});
matcher("toMatch", 1, (m, expected) => {
  const received = m.start("toMatch", EXPECTED);
  if (!isString(expected) && !isRegExp(expected)) throw new Error("Expected value must be a string or regular expression: " + show(expected));
  if (!isString(received)) throw new Error("Received value must be a string: " + show(received));
  const matched = isString(expected) ? String(received).includes(String(expected)) : !!expected[Symbol.match](String(received));
  if (m.passes(matched)) return;
  throw m.fail(fmt("Expected substring or pattern: {}<green>{}<r>\nReceived: <red>{}<r>\n", m.notWord, show(expected), show(received)));
});
const unspaced = s => String(s).replace(/[ \t\n\v\f\r]/g, "");
matcher("toEqualIgnoringWhitespace", 1, (m, expected) => {
  const received = m.start("toEqualIgnoringWhitespace", EXPECTED);
  if (!isString(expected)) throw new Error("toEqualIgnoringWhitespace() requires argument to be a string");
  if (!m.passes(isString(received) && unspaced(received) === unspaced(expected))) throw m.failExpected(expected, received);
});

// toThrow
// What calling the received function gave: [thrown, value]. A function that returns an error, or a promise that
// rejects, has thrown.
const callToThrow = (m, value) => {
  if (!isFn(value)) { if (m.promise) return [true, value]; throw new Error("Expected value must be a function"); }
  const r = once(CALL, U, value, () => { try { return { threw: false, value: value() }; } catch (e) { return { threw: true, value: e }; } });
  if (r.threw) { if (nativePromise(r.value)) N.seen(r.value); return [true, r.value]; }
  if (nativePromise(r.value)) {
    N.seen(r.value);
    const st = N.promiseState(r.value);
    if (st[0] === 1) return [false, r.value];
    if (st[0] === 2) return [true, st[1]];
    waitFor(r.value);
  }
  return isError(r.value) ? [true, r.value] : [false, r.value];
};
const SUBSTRING = "substring", PATTERN = "pattern", MESSAGE = "message", CLASS = "constructor";
// what toThrow(expected) compares the thrown value with: [noun, value]
const wanted = expected => isString(expected) ? [SUBSTRING, expected] : isRegExp(expected) ? [PATTERN, expected] : expected.message !== U ? [MESSAGE, expected.message] : [CLASS, expected];
const textMatches = (noun, expected, message) => noun === SUBSTRING ? String(message).includes(String(expected)) : noun === PATTERN ? (isFn(expected.test) ? !!expected.test(message) : U) : Object.is(message, expected);
const messageOf = thrown => isObject(thrown) ? thrown.message : String(thrown);
const compareThrown = (m, expected, thrown) => {
  const first = m.not ? U : [messageOf(thrown)], message = () => first ? first[0] : messageOf(thrown);
  if (!m.not && isAsym(expected)) {
    if (strictEquals(thrown, expected)) return;
    throw m.fail(fmt("Expected value: <green>{}<r>\nReceived value: <red>{}<r>\n", show(expected), show(thrown)));
  }
  const [noun, want] = wanted(expected);
  if (noun !== CLASS) {
    const msg = message();
    if (msg === U && !m.not) throw m.fail(fmt("Expected {}: <green>{}<r>\nReceived value: <red>{}<r>{}", noun, show(want), show(thrown), noun === MESSAGE ? "\n" : ""));
    const r = textMatches(noun, want, msg);
    if (r !== U && m.passes(r)) return;
    if (m.not && noun === MESSAGE) throw m.fail(fmt("Expected message: not <green>{}<r>\n", show(want)));
    throw m.fail(fmt("Expected {}: {}<green>{}<r>\nReceived message: <red>{}<r>\n", noun, m.notWord, show(want), show(msg)));
  }
  // what is not callable and has no Symbol.hasInstance has no instances
  if (m.passes(isFn(want) || isFn(want[Symbol.hasInstance]) ? thrown instanceof want : false)) return;
  const name = classNameOf(want), shown = msg => msg === U ? ["value", thrown] : ["message", msg];
  if (m.not) { const [n, r] = shown(isObject(thrown) ? message() : U); throw m.fail(fmt("Expected constructor: not <green>{}<r>\n\nReceived {}: <red>{}<r>\n", name, n, show(r))); }
  const [n, r] = shown(message());
  throw m.fail(fmt("Expected constructor: <green>{}<r>\nReceived constructor: <red>{}<r>\n\nReceived {}: <red>{}<r>\n", name, classNameOf(thrown), n, show(r)));
};
matcher("toThrow", 1, (m, expected) => {
  m.begin("toThrow", EXPECTED).count();
  if (isObject(expected)) { if (isAsym(expected) && expected[S].kind === "ExpectAny") expected = expected[S].a; }
  else if (typeof expected === "string") { if (expected === "") expected = U; }
  else if (expected !== U) throw new Error("Expected value must be string or Error: " + show(expected));
  const received = m.received();
  const [threw, value] = m.promise === 1 && !isFn(received) && (!isError(received) || ofVitest(m.x[X].seq)) ? [false, received] : callToThrow(m, received);
  if (!threw) {
    if (m.not) return;
    if (expected === U) throw m.fail(fmt("Received function did not throw\nReceived value: <red>{}<r>\n", show(value)), { params: NO });
    const [noun, want] = wanted(expected);
    throw m.fail(fmt("Expected {}: <green>{}<r>\n\nReceived function did not throw\nReceived value: <red>{}<r>\n", noun, noun === CLASS ? classNameOf(want) : show(want), show(value)));
  }
  if (expected === U) {
    if (!m.not) return;
    if (!isError(value)) throw m.fail(fmt("Thrown value: <red>{}<r>\n", show(value)), { params: NO });
    throw m.fail(fmt("Error name: <red>{}<r>\nError message: <red>{}<r>\n", show(value.name || U), show(value.message || U)), { params: NO });
  }
  compareThrown(m, expected, value);
});

// mock functions
const isMock = f => { const p = T.part("mocks"); return p.isMock ? !!p.isMock(f) : isFn(f) && isObject(f.mock); };
const notAMock = (withWhat, v) => new Error("Expected value must be a mock function" + withWhat + ": " + show(v));
const callsOf = f => isMock(f) ? f.mock.calls : U;
const numberOfCalls = f => { const calls = callsOf(f); if (!Array.isArray(calls)) throw notAMock("", f); return calls.length; };
const callsFor = (m, f) => { const calls = callsOf(f); if (!Array.isArray(calls)) throw m.fail(fmt("Matcher error: <red>received<r> value must be a mock function\nReceived: {}", show(f)), { not: false }); return calls; };
const stateArray = (f, property, withWhat) => { const a = isObject(f) && isObject(f.mock) ? f.mock[property] : U; if (!Array.isArray(a)) throw notAMock(withWhat, f); return a; };
const nthArgument = (m, nth, notAnInteger, notPositive) => { if (!isInt(nth)) throw argError(m.name + "() " + notAnInteger); if ((nth | 0) < 1) throw argError(m.name + "() " + notPositive); return nth | 0; };
const noArgument = (m, a) => { if (a !== U) throw argError(m.name + "() must not have an argument"); };
const timesArgument = (m, n) => { if (isCount(n)) return n; throw argError(m.name + "() requires 1 non-negative integer argument"); };
const failNotCalled = (m, expected) => m.fail(fmt("Expected: <green>{}<r>\nBut it was not called.", show(expected)));
const failCalledLess = (m, count, nth, end) => m.fail("The mock function was called " + count + " time" + (count === 1 ? "" : "s") + ", but call " + nth + " was requested." + end);
// a numbered list
const rows = (width, list) => list.map(([text, value], i) => "           " + String(i + 1).padStart(width) + ": " + text + (value.length ? show(value[0]) : "")).join("\n");
const hasArguments = (call, expected, notACall) => {
  if (call === U) return false;
  if (!Array.isArray(call)) throw notACall();
  if (call.length !== expected.length) return false;
  for (let i = 0; i < expected.length; i++) if (!equals(call[i], expected[i])) return false;
  return true;
};
const notACall = () => new Error("Internal error: expected mock call item to be an array of arguments.");
const listCalls = calls => calls.length === 0 ? "(no calls)" : rows(4, calls.map(c => ["", [c]]));
const ARGUMENTS = "<green>...expected<r>";
const failNumberOfCalls = (m, relation, expected, count) => m.fail(fmt("Expected number of calls: {}<green>{}<r>\nReceived number of calls: <red>{}<r>\n", relation, expected, count));
const calledTimes = (m, count, times) => { if (!m.passes(count === times)) throw failNumberOfCalls(m, m.notWord, times, count); };
matcher("toHaveBeenCalled", 0, (m, expected) => {
  const mock = m.start("toHaveBeenCalled", NO), count = numberOfCalls(mock);
  noArgument(m, expected);
  if (m.passes(count > 0)) return;
  throw m.not ? failNumberOfCalls(m, "", 0, count) : failNumberOfCalls(m, ">= ", 1, count);
});
matcher("toHaveBeenCalledOnce", 0, m => { const mock = m.start("toHaveBeenCalledOnce", EXPECTED); calledTimes(m, numberOfCalls(mock), 1); });
matcher("toHaveBeenCalledTimes", 1, (m, expected) => { const mock = m.start("toHaveBeenCalledTimes", EXPECTED), count = numberOfCalls(mock); calledTimes(m, count, timesArgument(m, expected)); });
matcher("toHaveBeenCalledWith", 0, (m, ...expected) => {
  const mock = m.start("toHaveBeenCalledWith", ARGUMENTS), calls = callsFor(m, mock), count = calls.length;
  let matched = false;
  for (const call of calls.slice()) { matched = hasArguments(call, expected, notACall); if (matched) break; }
  if (m.passes(matched)) return;
  if (m.not) throw m.fail(fmt("Expected mock function not to have been called with: <green>{}<r>\nBut it was.", show(expected)));
  if (count === 0) throw failNotCalled(m, expected);
  if (count === 1) throw m.failDiff(expected, calls[0]);
  throw m.fail(fmt("    <green>Expected<r>: {}\n    <red>Received<r>:\n{}\n\n    Number of calls: {}\n", show(expected), listCalls(calls), count));
});
matcher("toHaveBeenCalledExactlyOnceWith", 0, (m, ...expected) => {
  const mock = m.start("toHaveBeenCalledExactlyOnceWith", ARGUMENTS), calls = callsFor(m, mock), count = calls.length, call = count === 1 ? calls[0] : U;
  if (m.passes(hasArguments(call, expected, notACall))) return;
  if (m.not) throw m.fail(fmt("Expected mock function not to have been called exactly once with: <green>{}<r>\nBut it was.", show(expected)));
  if (count === 1) throw m.failDiff(expected, call);
  if (count === 0) throw failNotCalled(m, expected);
  throw m.fail(fmt("    <green>Expected<r>: {}\n    <red>Received<r>:\n{}\n\n    Expected number of calls: <green>1<r>\n    Received number of calls: <red>{}<r>\n", show(expected), listCalls(calls), count));
});
matcher("toHaveBeenLastCalledWith", 0, (m, ...expected) => {
  const mock = m.start("toHaveBeenLastCalledWith", ARGUMENTS), calls = callsFor(m, mock), count = calls.length, call = count > 0 ? calls[count - 1] : U;
  if (m.passes(hasArguments(call, expected, () => notAMock(" with calls", mock)))) return;
  if (m.not) throw m.fail(fmt("Expected last call not to be with: <green>{}<r>\nBut it was.", show(expected)));
  if (count > 0) throw m.failDiff(expected, call);
  throw failNotCalled(m, expected);
});
matcher("toHaveBeenNthCalledWith", 0, (m, nth, ...expected) => {
  const mock = m.start("toHaveBeenNthCalledWith", "<green>n<r>, <green>...expected<r>"), calls = callsFor(m, mock), count = calls.length;
  nth = nthArgument(m, nth, "requires a positive integer as the first argument", "first argument must be a positive integer");
  const call = nth <= count ? calls[nth - 1] : U;
  if (m.passes(hasArguments(call, expected, notACall))) return;
  if (m.not) throw m.fail(fmt("Expected call #{} not to be with: <green>{}<r>\nBut it was.", nth, show(expected)));
  if (nth <= count) throw m.fail("Call #" + nth + ":\n" + diffOf(call, expected, false) + "\n");
  throw failCalledLess(m, count, nth, "");
});
const firstInvocation = f => { const order = stateArray(f, "invocationCallOrder", " with calls"); return order.length === 0 ? U : +order[0]; };
const calledInOrder = (m, mock, other, mustBeCalled, before) => {
  callsFor(m, mock);
  if (!Array.isArray(callsOf(other))) throw m.fail(fmt("Matcher error: <green>expected<r> value must be a mock function\nExpected: {}", show(other)));
  const received = firstInvocation(mock), expected = firstInvocation(other), [first, second] = before ? [received, expected] : [expected, received];
  const matched = first === U ? mustBeCalled !== U && !mustBeCalled : second === U ? false : first < second;
  if (m.passes(matched)) return;
  const inv = v => v === U ? "(no calls)" : "invocation " + v;
  throw m.fail(fmt("Expected the first call of <red>received<r> {}to be {} the first call of <green>expected<r>\n\nFirst call of received: <red>{}<r>\nFirst call of expected: <green>{}<r>\n", m.notWord, before ? "before" : "after", inv(received), inv(expected)));
};
matcher("toHaveBeenCalledBefore", 1, (m, other, must) => calledInOrder(m, m.start("toHaveBeenCalledBefore", EXPECTED), other, must, true));
matcher("toHaveBeenCalledAfter", 1, (m, other, must) => calledInOrder(m, m.start("toHaveBeenCalledAfter", EXPECTED), other, must, false));

// what the calls of a mock function returned (mock.results) or resolved with (mock.settledResults)
const typeOf = entry => isObject(entry) && typeof entry.type === "string" ? entry.type : U;
const VALUE = 0, ERROR = 1, PENDING = 2;
const resultsOf = (mock, resolved) => {
  let entries = isMock(mock) ? mock.mock.results : U;
  if (!Array.isArray(entries)) throw notAMock("", mock);
  if (resolved) entries = stateArray(mock, "settledResults", " with returns");
  const outcome = i => { const e = entries[i], t = typeOf(e); return t === (resolved ? "fulfilled" : "return") ? [VALUE, e.value] : t === (resolved ? "rejected" : "throw") ? [ERROR, e.value] : [PENDING]; };
  const countValues = () => {
    let n = 0;
    for (let i = 0; i < entries.length; i++) {
      if (!resolved) { const t = typeOf(entries[i]); if (t !== "return" && t !== "throw" && t !== "incomplete") throw notAMock(" with returns", entries[i]); }
      if (outcome(i)[0] === VALUE) n++;
    }
    return n;
  };
  return { entries, count: entries.length, resolved, outcome, countValues };
};
const hasValues = (m, mock, resolved, exactly, argument) => {
  const results = resultsOf(mock, resolved);
  let expected = 1;
  if (!exactly) noArgument(m, argument); else expected = Math.min(timesArgument(m, argument), resolved ? 4294967295 : 2147483647);
  const values = results.countValues();
  if (m.passes(exactly ? values === expected : values >= expected)) return;
  const [noun, calls] = resolved ? ["resolved calls: ", "calls:          "] : ["succesful returns: ", "calls:             "];
  const [relation, padding] = exactly ? [m.not ? "!= " : "== ", "   "] : m.not ? ["< ", "  "] : [">= ", "   "];
  throw m.fail(fmt("Expected number of {}{}<green>{}<r>\nReceived number of {}{}<red>{}<r>\nReceived number of {}{}<red>{}<r>\n", noun, relation, expected, noun, padding, values, calls, padding, results.count));
};
const failMismatch = (m, label, expected, received) => isString(expected) && isString(received) ? m.fail(label + diffOf(received, expected, false) + "\n") : m.fail(fmt("{}Expected: <green>{}<r>\nReceived: <red>{}<r>", label, show(expected), show(received)));
// nth: 0 for the last call
const callHasValue = (m, results, nth, expected) => {
  const call = nth ? "Call " + nth : "The last call", resolved = results.resolved;
  const outcome = nth === 0 ? results.count > 0 ? results.outcome(results.count - 1) : U : nth <= results.count ? results.outcome(nth - 1) : U;
  const matched = !!outcome && outcome[0] === VALUE && equals(outcome[1], expected);
  if (m.passes(matched)) return;
  if (m.not) {
    if (resolved) throw m.fail(fmt("{} was expected not to resolve with: <green>{}<r>\nBut it did.\n", call, show(expected)));
    if (!nth) throw m.fail(fmt("Expected mock function not to have last returned: <green>{}<r>\nBut it did.\n", show(expected)));
    throw m.fail(fmt("Expected mock function not to have returned on call {}: <green>{}<r>\nBut it did.\n", nth, show(expected)));
  }
  if (!outcome) throw nth ? failCalledLess(m, results.count, nth, "\n") : m.fail("The mock function was not called.");
  if (outcome[0] === PENDING && resolved) throw m.fail(call + " has not settled.\n");
  if (outcome[0] === ERROR) throw m.fail(fmt(resolved ? "{} rejected with: <red>{}<r>\n" : "{} threw an error: <red>{}<r>\n", call, show(outcome[1])));
  throw failMismatch(m, !resolved && !nth ? "" : call + ":\n", expected, outcome[0] === VALUE ? outcome[1] : U);
};
const nthCall = (m, nth) => nthArgument(m, nth, "first argument must be an integer", "n must be greater than 0");
const NTH_EXPECTED = "<green>n<r>, <green>expected<r>";
matcher("toHaveReturned", 1, (m, a) => hasValues(m, m.start("toHaveReturned", EXPECTED), false, false, a));
matcher("toHaveReturnedTimes", 1, (m, a) => hasValues(m, m.start("toHaveReturnedTimes", EXPECTED), false, true, a));
matcher("toHaveResolved", 0, (m, a) => hasValues(m, m.start("toHaveResolved", NO), true, false, a));
matcher("toHaveResolvedTimes", 1, (m, a) => hasValues(m, m.start("toHaveResolvedTimes", EXPECTED), true, true, a));
matcher("toHaveLastReturnedWith", 1, (m, expected) => { const mock = m.start("toHaveBeenLastReturnedWith", EXPECTED); callHasValue(m, resultsOf(mock, false), 0, expected); });
matcher("toHaveLastResolvedWith", 1, (m, expected) => { const mock = m.start("toHaveLastResolvedWith", EXPECTED); callHasValue(m, resultsOf(mock, true), 0, expected); });
matcher("toHaveNthReturnedWith", 1, (m, nth, expected) => { const mock = m.start("toHaveNthReturnedWith", NTH_EXPECTED), results = resultsOf(mock, false); callHasValue(m, results, nthCall(m, nth), expected); });
matcher("toHaveNthResolvedWith", 2, (m, nth, expected) => { const mock = m.start("toHaveNthResolvedWith", NTH_EXPECTED), results = resultsOf(mock, true); callHasValue(m, results, nthCall(m, nth), expected); });
matcher("toHaveReturnedWith", 1, (m, expected) => {
  const mock = m.start("toHaveReturnedWith", EXPECTED), { entries, count } = resultsOf(mock, false), returned = [];
  let matched = false, someThrew = false;
  for (let i = 0; i < count; i++) {
    const e = entries[i], t = typeOf(e);
    if (t === "return") { returned.push(e.value); matched = matched || equals(e.value, expected); }
    else if (t === "throw") someThrew = true;
  }
  if (m.passes(matched)) return;
  if (m.not) throw m.fail(fmt("Expected mock function not to have returned: <green>{}<r>\n", show(expected)));
  if (count === 1 && returned.length === 1) throw failMismatch(m, "", expected, returned[0]);
  if (!someThrew) throw m.fail(fmt("    <green>Expected<r>: {}\n    <red>Received<r>:\n{}\n\n    Number of returns: {}\n", show(expected), rows(4, returned.map(v => ["", [v]])), returned.length));
  const list = rows(2, entries.map(e => { const t = typeOf(e); if (t === "return") return ["", [e.value]]; if (t === "throw") return ["function call threw an error: ", [e.value]]; if (t === "incomplete") return ["<incomplete call>", []]; throw notAMock(" with returns", e); }));
  throw m.fail("Some calls errored:\n\n    Expected: " + show(expected) + "\n    Received:\n" + list + "\n\n    Number of returns: " + returned.length + "\n    Number of calls:   " + count + "\n");
});
matcher("toHaveResolvedWith", 1, (m, expected) => {
  const mock = m.start("toHaveResolvedWith", EXPECTED), results = resultsOf(mock, true);
  let matched = false, resolved = 0, last;
  for (let i = 0; i < results.count; i++) { const o = results.outcome(i); if (o[0] === VALUE) { resolved++; last = o[1]; matched = matched || equals(o[1], expected); } }
  if (m.passes(matched)) return;
  if (m.not) throw m.fail(fmt("Expected mock function not to have resolved with: <green>{}<r>\n", show(expected)));
  if (results.count === 0) throw failNotCalled(m, expected);
  if (results.count === 1 && resolved === 1) throw failMismatch(m, "", expected, last);
  const list = rows(4, results.entries.map((e, i) => { const o = results.outcome(i); return o[0] === VALUE ? ["", [o[1]]] : o[0] === ERROR ? ["function call rejected with: ", [o[1]]] : ["<pending call>", []]; }));
  throw m.fail(fmt("    <green>Expected<r>: {}\n    <red>Received<r>:\n{}\n\n    Number of resolved calls: {}\n    Number of calls:          {}\n", show(expected), list, resolved, results.count));
});

// snapshots: counted here, matched in js/snapshot.js. Until that part has its matchers, the short forms below.
const strip = s => { const l = s.split("\n"); if (l.length < 2 || l[0].trim() !== "") return s; l.shift(); if (l[l.length - 1].trim() === "") l.pop(); const n = Math.min(...l.filter(x => x.trim()).map(x => /^\s*/.exec(x)[0].length)); return l.map(x => x.slice(n)).join("\n"); };
const oldSnapshot = {
  toMatchSnapshot: (x, [a, b]) => { const hint = typeof a === "string" ? a : typeof b === "string" ? b : U, r = T.part("snapshot").match(x.received, hint); if (!r.pass) x.fail(T.part("expectdiff").print(false, T.part("snapshot").format(x.received), r.expected) + "\n", EXPECTED); },
  toMatchInlineSnapshot: (x, [a, b]) => { const s = typeof a === "string" ? a : b; if (typeof s !== "string") return; const t = strip(s), g = T.part("snapshot").format(x.received); if (g !== t && g.trim() !== t.trim()) x.fail(T.part("expectdiff").print(false, g, t) + "\n", EXPECTED); },
  toThrowErrorMatchingSnapshot: x => { const [threw] = x.thrown(); if (!threw) x.fail(fmt("<b>Matcher error<r>: Received function did not throw\n"), NO); },
  toThrowErrorMatchingInlineSnapshot: (x, [s]) => { const [threw, e] = x.thrown(); if (!threw) x.fail(fmt("<b>Matcher error<r>: Received function did not throw\n"), NO); if (typeof s !== "string") return; const t = strip(s).trim(), g = T.part("snapshot").format(isError(e) ? e.message : U); if (g.trim() !== t) x.fail(T.part("expectdiff").print(false, g, t) + "\n", EXPECTED); },
};
for (const name of ["toMatchSnapshot", "toMatchInlineSnapshot", "toThrowErrorMatchingSnapshot", "toThrowErrorMatchingInlineSnapshot", "toMatchFileSnapshot"]) matcher(name, 1, (m, ...args) => {
  m.begin(name, name === "toMatchFileSnapshot" ? "<green>path<r><d>, <r>hint" : "<green>properties<r><d>, <r>hint").count();
  if (m.not) throw m.fail(fmt("<b>Matcher error<r>: Snapshot matchers cannot be used with <b>not<r>\n"), { params: NO });
  const part = T.part("snapshot"), f = part.matchers && part.matchers[name] || oldSnapshot[name];
  if (!f) throw new Error(name + "() is not in cxbun yet");
  // fail(body, params): the body under the label or the signature, as the other matchers fail
  const fail = (body, params) => { throw isError(body) ? body : m.fail(String(body), params === U ? U : { params }); };
  return f({ received: m.received(), not: m.not, mode: ["", "resolves", "rejects"][m.promise], name, fail, thrown: () => callToThrow(m, m.received()), label: m.label, args, file: m.x[X].file }, args);
});

alias("toThrowError", "toThrow"); alias("toBeCalled", "toHaveBeenCalled"); alias("toBeCalledTimes", "toHaveBeenCalledTimes"); alias("toBeCalledWith", "toHaveBeenCalledWith");
alias("lastCalledWith", "toHaveBeenLastCalledWith"); alias("nthCalledWith", "toHaveBeenNthCalledWith"); alias("lastReturnedWith", "toHaveLastReturnedWith"); alias("nthReturnedWith", "toHaveNthReturnedWith"); alias("toReturn", "toHaveReturned");
for (const name of Object.keys(M).sort()) install(name);

// ---- what stands on expect itself
const put = (k, v, length) => { if (isFn(v)) { N.named(k, v); if (length !== U) N.define(v, "length", { value: length, configurable: true }); } N.define(expect, k, { value: v, writable: true, configurable: true, enumerable: false }); };
for (const k of Object.keys(makers)) put(k, function (...a) { return makers[k]({ not: false, promise: 0 }, ...a); }, 1);
// js/test.js answers a first read of these through its own getter, so they are values, not getters
put("not", newStatic({ not: true, promise: 0 }));
put("resolvesTo", newStatic({ not: false, promise: 1 }));
put("rejectsTo", newStatic({ not: false, promise: 2 }));
try { expect.prototype = proto; N.define(expect, "name", { value: "Expect", configurable: true }); N.define(expect, "length", { value: 0, configurable: true }); } catch {}
hidden(proto, "constructor", expect);
// names js/test.js answers with a getter that loads this part, and that Bun does not have
for (const k of ["arrayOf", "element"]) { const d = Object.getOwnPropertyDescriptor(expect, k); if (d && d.get) put(k, U); }
const needSeq = () => { const s = T.cur; if (s && s.single === false) throw new Error("expect.assertions() is not supported in the describe phase, in concurrent tests, between tests, or after test execution has completed"); if (!s) throw new Error(T.fileOf && T.fileOf() ? "expect.assertions() is not supported in the describe phase, in concurrent tests, between tests, or after test execution has completed" : "expect.assertions() must be called within a test"); return s; };
put("assertions", function (n) { if (typeof n !== "number" || Math.round(n) !== n || n < 0 || n > 4294967295) throw new Error("Expected value must be a non-negative integer: " + show(n)); needSeq().assertions = n; }, 1);
put("hasAssertions", function () { const s = needSeq(); if (s.assertions === null) s.assertions = -1; }, 1);
put("unreachable", function (message) {
  if (message === U || message === null) { const e = new Error("reached unreachable code"); e.name = "UnreachableError"; throw e; }
  if (isString(message)) { const e = new Error(String(message)); e.name = "UnreachableError"; throw e; }
  throw message;
}, 1);
put("addSnapshotSerializer", function (serializer) { const p = T.part("snapshot"); if (p.addSerializer) p.addSerializer(serializer); }, 1);
put("soft", function (value, message) { return make(arguments.length, value, message, { soft: true }); }, 1);
put("poll", function (fn, options) {
  if (!isFn(fn)) throw N.codeError("ERR_INVALID_ARG_TYPE", "fn", "function", fn);
  if (options !== U && !isObject(options)) throw N.codeError("ERR_INVALID_ARG_TYPE", "options", "object", options);
  const ms = (v, d, name) => { if (v === U) return d; if (typeof v !== "number" || v !== v || v < 0) throw N.codeError("ERR_INVALID_ARG_TYPE", name, "number", v); return Math.min(v, 2147483647) | 0; };
  const o = options ?? {}, interval = ms(o.interval, 50, "interval"), timeout = ms(o.timeout, 1000, "timeout");
  return make(1, fn, o.message, { poll: { interval, timeout } });
}, 1);
put("extend", function (matchers) {
  if (!isObject(matchers)) throw new Error(staticHead("extend<d>(<r>matchers<d>)<r>\n\nExpected an object containing matchers\n"));
  for (const name in matchers) {
    const fn = matchers[name];
    if (!isFn(fn)) {
      if (name === "default" || name === "__esModule") continue;
      throw argError("expect.extend: `" + name + "` is not a valid matcher. Must be a function, is \"" + (fn === null ? "null" : typeof fn) + "\"");
    }
    const run = c => {
      const matcherName = String(fn.name);
      c.name = matcherName; c.params = customParams(fn); c.signed = c.not;
      const value = c.received();
      c.count();
      runCustom(c.label, matcherName, fn, fn, [value, ...c.args], c.not, c.promise, c.seq, false);
      return c.x;
    };
    run.name_ = name;
    const wrapper = N.named(name, function (...args) {
      if (isObject(this) && this[X]) { if (name === "") void wrapper[Symbol.toStringTag]; return invoke(this, run, args); }    // a function without a name is named after its tag
      return asym("ExpectCustomAsymmetricMatcher", isObject(this) && this[F] ? this[F] : { not: false, promise: 0 }, fn, args);
    });
    hidden(proto, name, wrapper);
    hidden(expect, name, wrapper);
    hidden(staticProto, name, wrapper);
  }
}, 1);
const state = {};
put("getState", function () {
  const s = T.cur;
  state.assertionCalls = s ? s.expects : 0;
  state.currentTestName = testName(s);
  state.expectedAssertionsNumber = s && s.assertions !== null && s.assertions >= 0 ? s.assertions : null;
  state.isExpectingAssertions = !!s && s.assertions === -1;
  state.suppressedErrors = [];
  state.testPath = T.file ?? U;
  return state;
}, 0);
put("setState", function (partial) {
  if (!isObject(partial)) throw N.codeError("ERR_INVALID_ARG_TYPE", "state", "object", partial);
  const count = (name, v) => { if (!isCount(v)) { const e = N.codeError("ERR_INVALID_ARG_TYPE", name, "non-negative integer", v); e.message = e.message.replace(/" property must be /, "\" argument must be of type "); throw e; } return v; };
  let calls, expected, expecting;
  for (const k of Object.keys(partial)) {
    const v = partial[k];
    if (k === "assertionCalls") calls = count("state.assertionCalls", v);
    else if (k === "expectedAssertionsNumber") expected = [v === U || v === null ? null : count("state.expectedAssertionsNumber", v)];
    else if (k === "isExpectingAssertions") expecting = !!v;
    else state[k] = v;
  }
  if (calls === U && expected === U && expecting === U) return;
  const s = T.cur;
  if (!s) throw new Error("expect.setState() cannot set the assertion counters in the describe phase, in concurrent tests, between tests, or after test execution has completed");
  if (calls !== U) s.expects = calls;
  if (expected) { if (expected[0] !== null) s.assertions = expected[0]; else if (s.assertions !== null && s.assertions >= 0) s.assertions = null; }
  if (expecting === true && s.assertions === null) s.assertions = -1;
  else if (expecting === false && s.assertions === -1) s.assertions = null;
}, 1);
put("addEqualityTesters", function (list) {
  if (!Array.isArray(list)) throw N.codeError("ERR_INVALID_ARG_TYPE", "testers", "array", list);
  const all = (liveTesters() ?? []).slice(), of = testersOf.slice(), file = T.preloading || !T.file ? null : T.file;
  list.forEach((t, i) => {
    if (!isFn(t)) throw N.codeError("ERR_INVALID_ARG_TYPE", "testers[" + i + "]", "function", t);
    if (file === null && all.some((x, k) => x === t && of[k] === null)) return;
    all.push(t); of.push(file);
  });
  if (all.length === (testers ? testers.length : 0)) return;
  testers = all; testersOf = of;
}, 1);

// ---- expectTypeOf(): only the type checker looks at it, nothing is checked when it runs
const typeProto = tagged("ExpectTypeOf");
const typeOfValue = () => Object.create(typeProto);
for (const k of ["asserts", "branded", "constructorParameters", "guards", "instance", "items", "not", "parameters", "resolves", "returns", "thisParameter"]) N.define(typeProto, k, { get: typeOfValue, configurable: true });
for (const k of ["exclude", "extract", "map", "omit", "parameter", "pick", "toBeCallableWith", "toHaveProperty"]) { const f = N.named(k, function () { return typeOfValue(); }); N.define(f, "length", { value: 1, configurable: true }); hidden(typeProto, k, f); }
for (const k of ["toBeAny", "toBeArray", "toBeBigInt", "toBeBoolean", "toBeConstructibleWith", "toBeFunction", "toBeNever", "toBeNull", "toBeNullable", "toBeNumber", "toBeObject", "toBeString", "toBeSymbol", "toBeUndefined", "toBeUnknown", "toBeVoid", "toEqualTypeOf", "toExtend", "toMatchObjectType", "toMatchTypeOf"]) { const f = N.named(k, function () {}); N.define(f, "length", { value: 1, configurable: true }); hidden(typeProto, k, f); }
const expectTypeOf = function expectTypeOf() { if (new.target) throw new TypeError("expectTypeOf() cannot be called with new"); return typeOfValue(); };

return { make: (argc, v, m) => make(argc, v, m), expectTypeOf, assertType() {}, show, isAsym, printMatcher, equals, strictEquals, diffStrings: (received, expected, not) => T.part("expectdiff").print(!!not, received, expected) };
