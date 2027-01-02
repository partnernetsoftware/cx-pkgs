// for-of, spread and destructuring over strings, typed arrays and arrays: what the short ways of the machine must not change
const show = (n, f) => { let r; try { r = f(); } catch (e) { r = e.name + ": " + e.message; } console.log(n + " " + (typeof r === "string" ? r : JSON.stringify(r))); };
const codes = s => [...s].map(c => c.length + ":" + c.charCodeAt(0).toString(16)).join(" ");
const walk = (x, f) => { const r = []; for (const v of x) { if (f) { const q = f(v, r.length); if (q === "stop") break; } r.push(typeof v === "bigint" ? v + "n" : v); } return r; };

// strings
const texts = { plain: "abc", empty: "", pair: "a\u{1F600}b\u{10FFFF}", high: "\ud83d", low: "\ude00", turned: "\ude00\ud83d", two: "\ud83d\ud83d\ude00", last: "x\ud83d", rope: "ab".repeat(3) + String.fromCharCode(0xd83d) + String.fromCharCode(0xde00) };
for (const n in texts) { const r = []; for (const c of texts[n]) r.push(c); show(n, () => codes(texts[n]) + " | " + codes(r.join("")) + " | " + r.length); }
show("string object", () => walk(new String("h\u{1F600}i")).length);
show("string break", () => walk("abcdef", (v, i) => i === 2 ? "stop" : 0));
show("string return", () => (() => { for (const c of "xyz") if (c === "y") return c; })());
show("string labels", () => { const r = []; outer: for (const a of "abc") for (const b of "123") { if (b === "2") continue outer; if (a === "c") break outer; r.push(a + b); } return r; });
show("string closures", () => { const r = []; for (const c of "abc") r.push(() => c); return r.map(f => f()); });
show("string changed name", () => { let s = "abc", r = []; for (const c of s) { s = "zzzzzz"; r.push(c); } return r; });
show("string take", () => { const [a, , b = "none", ...c] = "a\u{1F600}"; const [x, ...y] = "p\u{1F600}q"; return [a, b, c, x, y]; });
show("string args", () => Math.max(..."194") + String.fromCharCode(...[72, 105]));
show("string yield*", () => { const g = (function* () { const r = yield* "hi"; yield r === undefined; })(); return [...g]; });
show("string yield* return", () => { const g = (function* () { try { yield* "hi"; } finally { yield "end"; } })(); return [g.next(), g.return(7), g.next(), g.next()]; });
show("string Set Map", () => [new Set("hello").size, [...new Set("hello")].join(""), Array.from("a\u{1F600}").length, Object.fromEntries(["k1", "k2"])]);

// typed arrays
for (const T of [Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array, Float16Array, Float32Array, Float64Array, BigInt64Array, BigUint64Array]) show(T.name, () => walk(T.name.startsWith("Big") ? new T([1n, -1n]) : new T([1, -1, 300, 1.5])));
show("offset", () => walk(new Uint16Array(new Uint8Array([1, 0, 2, 0, 3, 0]).buffer, 2, 1)));
show("Buffer", () => walk(Buffer.from("hey")));
show("empty", () => walk(new Uint8Array(0)));
show("typed break", () => walk(new Uint8Array([1, 2, 3, 4]), v => v === 3 ? "stop" : 0));
show("typed write", () => { const a = new Uint8Array([1, 2, 3]); return walk(a, (v, i) => { if (i < 2) a[i + 1] += 10; }); });
show("typed take", () => { const [a, , b, c = 9, ...d] = new Uint8Array([1, 2, 3]); const [p, ...q] = new Int8Array([5, 6, 7]); return [a, b, c, d, p, q, Math.max(...new Uint8Array([4, 250]))]; });
show("typed yield*", () => { const g = (function* () { yield* new Uint8Array([1, 2]); })(); return [...g]; });
show("DataView", () => walk(new DataView(new ArrayBuffer(2))));
class Sub extends Uint8Array {}
class Len extends Uint8Array { get length() { return 1; } }
class It extends Uint8Array { *[Symbol.iterator]() { yield "own"; yield super.length; } }
show("subclass", () => walk(new Sub([1, 2, 3])));
show("subclass length", () => [walk(new Len([1, 2, 3])), new Len([1, 2, 3]).length]);
show("subclass iterator", () => walk(new It([1, 2, 3])));
show("own iterator", () => { const a = new Uint8Array([1, 2]); a[Symbol.iterator] = function* () { yield "mine"; }; return [walk(a), [...a]]; });
show("own length", () => { const a = new Uint8Array([1, 2]); Object.defineProperty(a, "length", { value: 1 }); return [walk(a), a.length]; });
show("null prototype", () => { const a = new Uint8Array([1, 2]); Object.setPrototypeOf(a, null); return walk(a); });

// memory that changes under the loop
show("grow", () => { const b = new ArrayBuffer(2, { maxByteLength: 8 }), a = new Uint8Array(b); return walk(a, (v, i) => { if (i === 0) b.resize(4); }); });
show("shrink", () => { const b = new ArrayBuffer(4, { maxByteLength: 8 }), a = new Uint8Array(b); return walk(a, (v, i) => { if (i === 1) b.resize(2); }); });
show("shrink fixed", () => { const b = new ArrayBuffer(4, { maxByteLength: 8 }), a = new Uint8Array(b, 0, 4); return walk(a, (v, i) => { if (i === 1) b.resize(2); }); });
show("shrink at the end", () => { const b = new ArrayBuffer(4, { maxByteLength: 8 }), a = new Uint8Array(b, 0, 4); let n = 0; for (const v of a) if (++n === 4) b.resize(2); return n; });
show("gone", () => { const a = new Uint8Array(4); return walk(a, (v, i) => { if (i === 1) a.buffer.transfer(); }); });
show("gone before", () => { const a = new Uint8Array(4); a.buffer.transfer(); return walk(a); });
show("gone spread", () => { const a = new Uint8Array(4), it = a[Symbol.iterator](); it.next(); a.buffer.transfer(); return [...it]; });
show("gone stop", () => { const a = new Uint8Array(4); let n = 0; for (const v of a) { a.buffer.transfer(); n++; break; } return n; });

// arrays
show("holes", () => walk([1, , 3]).map(v => v === undefined ? "u" : v));
show("array grows", () => { const a = [1, 2]; return walk(a, (v, i) => { if (i < 2) a.push(v * 10); }); });
show("array shrinks", () => { const a = [1, 2, 3, 4]; return walk(a, (v, i) => { if (i === 1) a.length = 2; }); });

// what a program put in place of the library's
const swap = (o, k, d, f) => { const was = Object.getOwnPropertyDescriptor(o, k); Object.defineProperty(o, k, { configurable: true, writable: true, ...d }); try { return f(); } finally { Object.defineProperty(o, k, was); } };
const TA = Object.getPrototypeOf(Uint8Array.prototype);
const AI = Object.getPrototypeOf([][Symbol.iterator]()), SI = Object.getPrototypeOf(""[Symbol.iterator]());
const star = { value: function* () { yield "star"; yield typeof this; } };
show("String iterator", () => swap(String.prototype, Symbol.iterator, star, () => { const [a] = "qq"; return [walk("abc"), [..."abc"], a]; }));
show("typed iterator", () => swap(TA, Symbol.iterator, star, () => { const a = new Uint8Array(3), [b] = a; return [walk(a), [...a], b]; }));
show("Array iterator", () => swap(Array.prototype, Symbol.iterator, star, () => { const r = []; for (const v of [1, 2]) r.push(v); return r.length + r[0]; }));
show("typed length", () => { const was = Object.getOwnPropertyDescriptor(TA, "length"); Object.defineProperty(TA, "length", { get() { return 1; }, configurable: true }); try { const a = new Uint8Array([7, 8]), r = []; for (const v of a) r.push(v); return [a.length, r]; } finally { Object.defineProperty(TA, "length", was); } });
let calls = 0;
const count = was => ({ value() { calls++; return was.call(this); } });
show("array next", () => swap(AI, "next", count(AI.next), () => { calls = 0; for (const v of [1, 2]); const a = calls; for (const v of new Uint8Array(3)); return [a, calls - a]; }));
show("string next", () => swap(SI, "next", count(SI.next), () => { calls = 0; for (const v of "abc"); return calls; }));
show("after", () => [walk("ab"), walk(new Uint8Array([1, 2])), walk([1, 2]), new Uint8Array(3).length]);
