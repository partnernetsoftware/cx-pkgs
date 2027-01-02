// ArrayBuffer, the typed arrays, DataView, TextEncoder and TextDecoder, atob and btoa.
const O = Object, TE = TypeError, RE = RangeError, def = N.define;
const give = (to, from) => { for (const k of N.ownKeys(from)) { const d = O.getOwnPropertyDescriptor(from, k); d.enumerable = false; def(to, k, d); } return to; };
const int = (v, d = 0) => v === undefined ? d : (v = Math.trunc(+v)) !== v ? 0 : v;
const clip = (v, n) => v < 0 ? Math.max(0, n + v) : Math.min(v, n);
const index = (v, what) => { const n = int(v); if (n < 0) throw new RE(what === "byteOffset should be non-negative" || what.includes("cannot be") ? what : "length cannot be negative"); if (n > Number.MAX_SAFE_INTEGER) throw new RE(what); return n; };
// the engine does the everyday uses of a method itself and calls ours for the rest
const front = (o, k, which, n, P) => { const d = O.getOwnPropertyDescriptor(o, k), w = d.get ? "get" : "value", f = N.front(d[w], which, n, P); for (const p of ["name", "length"]) def(f, p, O.getOwnPropertyDescriptor(d[w], p)); d[w] = f; def(o, k, d); };
N.front1 = front;
const tag = (o, t) => def(o, Symbol.toStringTag, { value: t, configurable: true });
const isBuf = b => N.bufInfo(b, 0) !== undefined;
// a buffer that something still writes to (a redirect of Bun.$) is not detached by transfer(): it is copied, as in Bun
let pins;
N.pin = (b, by) => { pins ??= new WeakMap(); const n = (pins.get(b) ?? 0) + by; if (n > 0) pins.set(b, n); else pins.delete(b); };

function bufferClass(name, shared) {
  const get = (b, k) => { if (N.bufInfo(b, 2) !== shared) throw new TE("Receiver must be " + name); return N.bufInfo(b, k); };
  const C = { [name]: function (n, o) {
    if (new.target === undefined) throw new TE("calling " + name + " constructor without new is invalid");
    n = index(n, "length too large");
    const max = o !== null && typeof o === "object" && o.maxByteLength !== undefined ? index(o.maxByteLength, "maxByteLength too large") : -1;
    if (max >= 0 && n > max) throw new RE("ArrayBuffer length exceeds its maxByteLength");
    return N.bufNew(new.target.prototype, n, max, shared);
  } }[name];
  def(C, "length", { value: 1, configurable: true });
  def(C, "prototype", { writable: false, enumerable: false });
  const P = C.prototype;
  give(P, {
    constructor: C,
    get byteLength() { return get(this, 0); },
    get maxByteLength() { const m = get(this, 1); return m < 0 ? get(this, 0) : m; },
    slice(a, b) { const n = get(this, 0); if (!shared && get(this, 3)) throw new TE("Receiver is detached"); a = clip(int(a), n); b = clip(int(b, n), n); const m = Math.max(0, b - a);
      const K = this.constructor;
      if (K !== C && K !== undefined) {
        if (K === null || typeof K !== "object" && typeof K !== "function") throw new TE("constructor Property should not be null");
        const S = K[Symbol.species] ?? C;
        if (typeof S !== "function" || !N.ctor(S)) throw new TE("Species construction did not get a valid constructor");
        if (S !== C) {
          const r = new S(m);
          if (N.cls(r) !== N.cls(this) || N.bufInfo(r, 2) !== N.bufInfo(this, 2)) throw new TE("Species construction does not create " + (shared ? "a SharedArrayBuffer" : "an ArrayBuffer"));
          if (r === this) throw new TE("Species construction returns same " + name + " to a receiver");
          if (get(r, 0) < m) throw new TE("Species construction returns " + name + " which byteLength is less than requested");
          N.move(r, 0, this, a, m);
          return r;
        }
      }
      const r = N.bufNew(P, m, -1, shared); N.move(r, 0, this, a, m); return r; },
  });
  if (shared) give(P, { get growable() { return get(this, 1) >= 0; }, grow(n) { n = index(n, "length"); if (get(this, 1) < 0) throw new TE("SharedArrayBuffer is not growable"); if (n > get(this, 1) || n < get(this, 0)) throw new RE("new length is out of range"); N.bufResize(this, n); } });
  else give(P, {
    get resizable() { return get(this, 1) >= 0; },
    get detached() { return get(this, 3); },
    resize(n) { n = index(n, "length"); if (get(this, 1) < 0) throw new TE("ArrayBuffer is not resizable"); if (n > get(this, 1)) throw new RE("new length exceeds maxByteLength"); N.bufResize(this, n); },
    transfer(n) { return transfer(this, n, get(this, 1)); },
    transferToFixedLength(n) { return transfer(this, n, -1); },
  });
  const transfer = (b, n, max) => { if (get(b, 3)) throw new TE("Receiver is detached"); n = n === undefined ? get(b, 0) : index(n, "length"); const r = N.bufNew(P, n, max, false); N.move(r, 0, b, 0, n); if (!pins?.has(b)) N.bufDetach(b); return r; };
  def(C, Symbol.species, { get: O.getOwnPropertyDescriptor(Map, Symbol.species).get, configurable: true });
  tag(P, name);
  return C;
}
const ArrayBuffer = bufferClass("ArrayBuffer", false), SharedArrayBuffer = bufferClass("SharedArrayBuffer", true);
N.bufProto(ArrayBuffer.prototype);
give(ArrayBuffer, { isView(v) { return N.viewInfo(v, 0) !== undefined; } });

// ---- typed arrays
const len = (v, w) => { const n = N.viewInfo(v, 4); if (n === undefined || N.viewInfo(v, 0) < 0) throw new TE("Receiver should be a typed array view"); if (w !== 0 && N.viewInfo(v, 6)) throw new TE("Underlying ArrayBuffer has been detached from the view or out-of-bounds"); return n; };
const fn = f => { if (typeof f !== "function") throw new TE("TypedArray callback must be a function"); return f; };
function TypedArray() { throw new TE("Abstract class TypedArray not directly constructable"); }
def(TypedArray, "prototype", { writable: false, enumerable: false });
const TP = TypedArray.prototype, kinds = [];
const kind = v => kinds[N.viewInfo(v, 0)];
const species = v => { const C = v.constructor; if (C === undefined) return kind(v); if (C === null || typeof C !== "object" && typeof C !== "function") throw new TE("constructor Property should not be null"); const S = C[Symbol.species] ?? kind(v); if (typeof S !== "function" || !N.ctor(S)) throw new TE("species is not a constructor"); return S; };
const fresh = (v, n) => new (species(v))(n);
const same = (v, n) => new (kind(v))(n);
const put = (to, from, at) => {
  const n = len(to);
  if (at < 0) throw new RE("Offset should not be negative");
  const t = N.viewInfo(from, 0);
  if (t >= 0) {
    const m = len(from);
    if (at + m > n) throw new RE("Range consisting of offset and length are out of bounds");
    const z = kind(to).BYTES_PER_ELEMENT;
    if (t === N.viewInfo(to, 0) || t < 2 && N.viewInfo(to, 0) < 2) { N.move(to, at * z, from, 0, m * z); return; }
    if (t > 9 !== N.viewInfo(to, 0) > 9) throw new TE("Content types of source and new typed array are different");
    if (N.viewInfo(from, 1) === N.viewInfo(to, 1)) from = same(from, from);
    for (let i = 0; i < m; i++) to[at + i] = from[i];
  } else { from = O(from); const m = int(from.length); if (at + m > n) throw new RE("Range consisting of offset and length are out of bounds"); for (let i = 0; i < m; i++) to[at + i] = from[i]; }
};
give(TP, {
  constructor: TypedArray,
  get buffer() { const b = N.viewInfo(this, 1); if (b === undefined || N.viewInfo(this, 0) < 0) throw new TE("Receiver should be a typed array view"); return b; },
  get byteLength() { len(this, 0); return N.viewInfo(this, 3); },
  get byteOffset() { len(this, 0); return N.viewInfo(this, 2); },
  get length() { return len(this, 0); },
  get [Symbol.toStringTag]() { const k = N.viewInfo(this, 0); return k >= 0 ? kinds[k].name : undefined; },
  at(i) { const n = len(this); i = int(i); return this[i < 0 ? n + i : i]; },
  set(from, at) { len(this, 0); put(this, from, int(at)); },
  subarray(a, b) {
    const n = len(this), z = kind(this).BYTES_PER_ELEMENT, open = b === undefined && N.viewInfo(this, 5);
    a = clip(int(a), n); b = clip(int(b, n), n);
    const S = species(this), from = N.viewInfo(this, 2) + a * z;
    return open ? new S(this.buffer, from) : new S(this.buffer, from, Math.max(0, b - a));
  },
  slice(a, b) { const n = len(this), z = kind(this).BYTES_PER_ELEMENT; a = clip(int(a), n); b = clip(int(b, n), n); const m = Math.max(0, b - a), r = fresh(this, m); if (kind(r) === kind(this)) N.move(r, 0, this, a * z, m * z); else for (let i = 0; i < m; i++) r[i] = this[a + i]; return r; },
  fill(v, a, b) { const n = len(this), z = kind(this).BYTES_PER_ELEMENT; a = clip(int(a), n); b = clip(int(b, n), n); const one = same(this, 1); one[0] = v; if (b > a) N.fill(this, one, a * z, b * z); return this; },
  copyWithin(to, a, b) { const n = len(this), z = kind(this).BYTES_PER_ELEMENT; to = clip(int(to), n); a = clip(int(a), n); b = clip(int(b, n), n); const m = Math.min(b - a, n - to); if (m > 0) N.move(this, to * z, this, a * z, m * z); return this; },
  indexOf(x, a) { const n = len(this); for (let i = clip(int(a), n); i < n; i++) if (this[i] === x) return i; return -1; },
  lastIndexOf(x, ...a) { const n = len(this); let i = a.length ? int(a[0]) : n - 1; i = i < 0 ? n + i : Math.min(i, n - 1); for (; i >= 0; i--) if (this[i] === x) return i; return -1; },
  includes(x, a) { const n = len(this); for (let i = clip(int(a), n); i < n; i++) if (this[i] === x || x !== x && this[i] !== this[i]) return true; return false; },
  join(s) { const n = len(this); s = s === undefined ? "," : String(s); let o = ""; for (let i = 0; i < n; i++) o += (i ? s : "") + this[i]; return o; },
  toLocaleString() { return [...this].map(x => x.toLocaleString()).join(","); },
  reverse() { for (let i = 0, j = len(this) - 1; i < j; i++, j--) { const x = this[i]; this[i] = this[j]; this[j] = x; } return this; },
  sort(f) { if (f !== undefined && typeof f !== "function") throw new TE("TypedArray.prototype.sort requires the comparator to be a function or undefined"); const n = len(this), a = Array.from(this); a.sort(f ?? ((x, y) => x < y ? -1 : x > y ? 1 : x === 0 && y === 0 ? (1 / x < 1 / y ? -1 : 1 / x > 1 / y ? 1 : 0) : x !== x ? (y !== y ? 0 : 1) : y !== y ? -1 : 0)); for (let i = 0; i < n; i++) this[i] = a[i]; return this; },
  toReversed() { return same(this, this).reverse(); },
  toSorted(f) { return same(this, this).sort(f); },
  with(i, v) { const n = len(this); i = int(i); if (i < 0) i += n; if (i < 0 || i >= n) throw new RE("index out of range"); const r = same(this, this); r[i] = v; return r; },
  map(f, self) { fn(f); const n = len(this), r = fresh(this, n); for (let i = 0; i < n; i++) r[i] = f.call(self, this[i], i, this); return r; },
  filter(f, self) { fn(f); const n = len(this), a = []; for (let i = 0; i < n; i++) { const x = this[i]; if (f.call(self, x, i, this)) a.push(x); } const r = fresh(this, a.length); for (let i = 0; i < a.length; i++) r[i] = a[i]; return r; },
  forEach(f, self) { fn(f); const n = len(this); for (let i = 0; i < n; i++) f.call(self, this[i], i, this); },
  some(f, self) { fn(f); const n = len(this); for (let i = 0; i < n; i++) if (f.call(self, this[i], i, this)) return true; return false; },
  every(f, self) { fn(f); const n = len(this); for (let i = 0; i < n; i++) if (!f.call(self, this[i], i, this)) return false; return true; },
  find(f, self) { fn(f); const n = len(this); for (let i = 0; i < n; i++) if (f.call(self, this[i], i, this)) return this[i]; },
  findIndex(f, self) { fn(f); const n = len(this); for (let i = 0; i < n; i++) if (f.call(self, this[i], i, this)) return i; return -1; },
  findLast(f, self) { fn(f); for (let i = len(this) - 1; i >= 0; i--) if (f.call(self, this[i], i, this)) return this[i]; },
  findLastIndex(f, self) { fn(f); for (let i = len(this) - 1; i >= 0; i--) if (f.call(self, this[i], i, this)) return i; return -1; },
  reduce(f, ...a) { fn(f); const n = len(this); let i = 0, acc; if (a.length) acc = a[0]; else { if (!n) throw new TE("TypedArray.prototype.reduce of empty array with no initial value"); acc = this[i++]; } for (; i < n; i++) acc = f(acc, this[i], i, this); return acc; },
  reduceRight(f, ...a) { fn(f); let i = len(this) - 1, acc; if (a.length) acc = a[0]; else { if (i < 0) throw new TE("TypedArray.prototype.reduceRight of empty array with no initial value"); acc = this[i--]; } for (; i >= 0; i--) acc = f(acc, this[i], i, this); return acc; },
  keys() { len(this); return Array.prototype.keys.call(this); },
  entries() { len(this); return Array.prototype.entries.call(this); },
  values() { len(this); return Array.prototype.values.call(this); },
});
def(TP.set, "length", { value: 1 }); front(TP, "set", 1, 0); front(TP, "subarray", 2, 0); front(TP, "slice", 2, 1); front(TP, "byteLength", 3, 0); front(TP, "byteOffset", 3, 1); front(TP, "length", 3, 2);
def(TP, "toString", { value: Array.prototype.toString, writable: true, configurable: true });
def(TP, Symbol.iterator, { value: TP.values, writable: true, configurable: true });
N.typedIs(TP.values, Object.getOwnPropertyDescriptor(TP, "length").get);
def(TypedArray, Symbol.species, { get() { return this; }, configurable: true });
N.speciesIs(O.getOwnPropertyDescriptor(TypedArray, Symbol.species).get);
give(TypedArray, {
  from(src, f, self) { if (!N.ctor(this)) throw new TE("TypedArray.from requires |this| to be a constructor"); if (f !== undefined) fn(f); const a = src[Symbol.iterator] ? [...src] : Array.from(src), r = new this(a.length); for (let i = 0; i < a.length; i++) r[i] = f ? f.call(self, a[i], i) : a[i]; return r; },
  of(...a) { const r = new this(a.length); for (let i = 0; i < a.length; i++) r[i] = a[i]; return r; },
});
const made = {};
[["Int8", 1], ["Uint8", 1], ["Uint8Clamped", 1], ["Int16", 2], ["Uint16", 2], ["Int32", 4], ["Uint32", 4], ["Float16", 2], ["Float32", 4], ["Float64", 8], ["BigInt64", 8], ["BigUint64", 8]].forEach(([w, z], t) => {
  const name = w + "Array";
  const slow = { [name]: function (a, off, n) {
    if (new.target === undefined) throw new TE("calling " + name + " constructor without new is invalid");
    const P = new.target.prototype;
    if (a === null || typeof a !== "object" && typeof a !== "function") { const k = index(a, "length too large"); return N.view(P, N.bufNew(ArrayBuffer.prototype, k * z, -1, false), 0, k * z, t); }
    if (isBuf(a)) {
      off = index(off, "byteOffset too large");
      if (off % z) throw new RE("byteOffset modulo TypedArray.BYTES_PER_ELEMENT must be 0");
      const all = N.bufInfo(a, 0);
      if (N.bufInfo(a, 3)) throw new TE("Buffer is already detached");
      if (n === undefined) {
        if (off > all) throw new RE("Length out of range of buffer");
        if (N.bufInfo(a, 1) >= 0) return N.view(P, a, off, -1, t);
        if ((all - off) % z) throw new RE("ArrayBuffer length minus the byteOffset is not a multiple of the element size");
        return N.view(P, a, off, all - off, t);
      }
      n = index(n, "length too large");
      if (off + n * z > all) throw new RE("Length out of range of buffer");
      return N.view(P, a, off, n * z, t);
    }
    if (N.viewInfo(a, 0) === undefined) { const it = a[Symbol.iterator]; if (it != null && !(Array.isArray(a) && it === Array.prototype.values)) a = [...a]; }
    const k = N.viewInfo(a, 0) >= 0 ? len(a) : int(a.length), r = N.view(P, N.bufNew(ArrayBuffer.prototype, k * z, -1, false), 0, k * z, t);
    if (N.viewInfo(a, 0) >= 0) put(r, a, 0); else for (let i = 0; i < k; i++) r[i] = a[i];
    return r;
  } }[name], C = N.front(slow, 0, t, slow.prototype);
  def(C, "name", { value: name, configurable: true });
  O.setPrototypeOf(C, TypedArray);
  def(C, "length", { value: 3, configurable: true });
  def(C, "prototype", { value: slow.prototype, writable: false, enumerable: false });
  def(C.prototype, "constructor", { value: C, writable: true, configurable: true });
  O.setPrototypeOf(C.prototype, TP);
  for (const o of [C, C.prototype]) def(o, "BYTES_PER_ELEMENT", { value: z });
  kinds[t] = made[name] = C;
});
const ENC = { utf8: 0, latin1: 2, hex: 4, base64: 5, base64url: 6 };
const B8 = "Uint8Array.prototype.";
const u8 = (v, f) => { if (N.viewInfo(v, 0) === undefined || kind(v) !== made.Uint8Array) throw new TE(B8 + f + " requires that |this| be a Uint8Array"); };
const alphabet = (o, f) => { if (o === null || typeof o !== "object" && typeof o !== "function") throw new TE(f + " requires that options be an object"); const a = o.alphabet; if (a !== undefined && a !== "base64" && a !== "base64url") throw new TE(f + " requires that alphabet be \"base64\" or \"base64url\""); return a === "base64url"; };
const WAYS = ["loose", "strict", "stop-before-partial"];
const from64 = (s, o, f, to) => {
  if (typeof s !== "string") throw new TE(f + " requires a string");
  let url = false, how = 0;
  if (o !== undefined) { url = alphabet(o, f); const h = o.lastChunkHandling; if (h !== undefined && (how = WAYS.indexOf(h)) < 0) throw new TE(f + " requires that lastChunkHandling be \"loose\", \"strict\", or \"stop-before-partial\""); }
  return N.fromBase64(s, url, how, to ? len(to) : 2 ** 52);
};
const fromHex = (s, f, to) => { if (typeof s !== "string") throw new TE(f + " requires a string"); if (s.length % 2) throw new SyntaxError(f + " requires a string of even length"); return N.fromHex(s, to ? len(to) : 2 ** 52); };
const BAD64 = " requires a valid base64 string", BADHEX = " requires a string containing only \"0123456789abcdefABCDEF\"";
const wrote = (to, [b, read, bad], m) => { const written = N.bufInfo(b, 0); N.move(to, 0, b, 0, written); if (bad) throw new SyntaxError(m); return { read, written }; };
give(made.Uint8Array.prototype, {
  toHex() { u8(this, "toHex"); return N.decode(this, 4, 0, len(this)); },
  toBase64() { u8(this, "toBase64"); const o = arguments[0]; let url = false, bare = false; if (o !== undefined) { url = alphabet(o, B8 + "toBase64"); bare = !!o.omitPadding; } const n = len(this), s = N.decode(this, url ? 6 : 5, 0, n); return bare ? url ? s : s.replace(/=+$/, "") : url ? s + "===".slice((s.length + 3) % 4) : s; },
  setFromBase64(s) { u8(this, "setFromBase64"); const f = B8 + "setFromBase64"; return wrote(this, from64(s, arguments[1], f, this), f + BAD64); },
  setFromHex(s) { u8(this, "setFromHex"); const f = B8 + "setFromHex"; return wrote(this, fromHex(s, f, this), f + BADHEX); },
});
give(made.Uint8Array, {
  fromBase64(s) { const f = "Uint8Array.fromBase64", r = from64(s, arguments[1], f); if (r[2]) throw new SyntaxError(f + BAD64); return new made.Uint8Array(r[0]); },
  fromHex(s) { const r = fromHex(s, "Uint8Array.fromHex"); if (r[2]) throw new SyntaxError(B8 + "fromHex" + BADHEX); return new made.Uint8Array(r[0]); },
});

// ---- DataView
function DataView(b, off, n) {
  if (new.target === undefined) throw new TE("calling DataView constructor without new is invalid");
  if (!isBuf(b)) throw new TE("Expected ArrayBuffer for the first argument.");
  off = index(off, "byteOffset should be non-negative");
  const all = N.bufInfo(b, 0);
  if (N.bufInfo(b, 3)) throw new TE("Buffer is already detached");
  if (off > all) throw new RE("byteOffset exceeds source ArrayBuffer byteLength");
  if (n !== undefined && off + (n = index(n, "byteLength")) > all) throw new RE("Length out of range of buffer");
  return N.view(new.target.prototype, b, off, n === undefined ? N.bufInfo(b, 1) >= 0 ? -1 : all - off : n, -1);
}
def(DataView, "prototype", { writable: false, enumerable: false });
def(DataView, "length", { value: 1, configurable: true });
const isDV = v => { if (N.viewInfo(v, 0) !== -1) throw new TE("Receiver of DataView method must be a DataView"); return v; };
give(DataView.prototype, {
  constructor: DataView,
  get buffer() { return N.viewInfo(isDV(this), 1); },
  get byteLength() { if (N.viewInfo(isDV(this), 6)) throw new TE("Underlying ArrayBuffer has been detached from the view or out-of-bounds"); return N.viewInfo(this, 3); },
  get byteOffset() { if (N.viewInfo(isDV(this), 6)) throw new TE("Underlying ArrayBuffer has been detached from the view or out-of-bounds"); return N.viewInfo(this, 2); },
});
[["Int8", 0], ["Uint8", 1], ["Int16", 3], ["Uint16", 4], ["Int32", 5], ["Uint32", 6], ["Float16", 7], ["Float32", 8], ["Float64", 9], ["BigInt64", 10], ["BigUint64", 11]].forEach(([w, t]) => give(DataView.prototype, {
  ["get" + w](at, little) { isDV(this); const r = N.num(this, index(at, "byteOffset cannot be negative"), t, !!little); if (r === undefined) throw new RE("Out of bounds access"); return r; },
  ["set" + w](at, v, little) { isDV(this); at = index(at, "byteOffset cannot be negative"); if (N.num(this, at, t, !!little, t > 9 ? BigInt.asIntN(64, v) : +v) === undefined) throw new RE("Out of bounds access"); },
}));
[["Int8", 0], ["Uint8", 1], ["Int16", 3], ["Uint16", 4], ["Int32", 5], ["Uint32", 6], ["Float16", 7], ["Float32", 8], ["Float64", 9], ["BigInt64", 10], ["BigUint64", 11]].forEach(([w, t]) => { def(DataView.prototype["get" + w], "length", { value: 1 }); def(DataView.prototype["set" + w], "length", { value: 2 }); front(DataView.prototype, "get" + w, 5, t); front(DataView.prototype, "set" + w, 5, t | 32); });
tag(DataView.prototype, "DataView");

// ---- Atomics: there is one thread, so each of these is the plain operation
const Atomics = give({}, {
  load(a, i) { return a[i]; }, store(a, i, v) { a[i] = v = typeof v === "bigint" ? v : Math.trunc(+v) || 0; return v; }, exchange(a, i, v) { const w = a[i]; a[i] = v; return w; },
  add(a, i, v) { const w = a[i]; a[i] = w + v; return w; }, sub(a, i, v) { const w = a[i]; a[i] = w - v; return w; }, and(a, i, v) { const w = a[i]; a[i] = w & v; return w; },
  or(a, i, v) { const w = a[i]; a[i] = w | v; return w; }, xor(a, i, v) { const w = a[i]; a[i] = w ^ v; return w; },
  compareExchange(a, i, old, v) { const w = a[i]; if (w === old) a[i] = v; return w; }, isLockFree(n) { return n === 1 || n === 2 || n === 4 || n === 8; }, notify() { return 0; },
  wait(a, i, v, ms) { if (a[i] !== v) return "not-equal"; if (ms === undefined || ms === Infinity) throw new Error("Atomics.wait: nobody else could wake this thread"); N.sleep(Math.max(0, +ms || 0)); return "timed-out"; },
});
tag(Atomics, "Atomics");

// ---- text
const U8 = made.Uint8Array;
const bytesOf = v => { if (v === undefined) return new U8(0); if (isBuf(v)) return N.bufInfo(v, 3) ? new U8(0) : new U8(v); if (N.viewInfo(v, 0) !== undefined) return N.viewInfo(v, 6) ? new U8(0) : new U8(N.viewInfo(v, 1), N.viewInfo(v, 2), N.viewInfo(v, 3)); throw new TE("Expected an ArrayBuffer or a view of one"); };
class TextEncoder {
  get encoding() { return "utf-8"; }
  #mine;
  encode(s) { if (this === undefined || this === null || !(#mine in O(this))) throw new TE("Can only call TextEncoder.encode on instances of TextEncoder"); return new U8(N.encode(s === undefined ? "" : `${s}`, 0)); }
  encodeInto(s, to) { if (arguments.length < 2) throw N.coded(TE, "ERR_MISSING_ARGS", "Not enough arguments"); s = `${s}`; if (N.viewInfo(to, 0) === undefined) throw new TE("Expected Uint8Array"); return N.encodeInto(s, to); }
}
const LABELS = { __proto__: null, "utf-8": "utf-8", utf8: "utf-8", "utf-16le": "utf-16le", latin1: "windows-1252" };
let old;    // js/enctab.js: every label, and the indexes of the old encodings
const named = s => { let e = LABELS[s]; if (e || old) return e; old = N.load("enctab")(N, G); for (const k of Object.keys(old.labels)) for (const l of old.labels[k].split(" ")) LABELS[l] = k; return LABELS[s]; };
// an index as it is packed: how far each code point is from the one before, its low bytes first, then the middle ones, then the high ones
const unpacked = { __proto__: null }, points = k => unpacked[k] ??= ((b, n) => { const t = new Uint32Array(n); for (let i = 0, was = 0; i < n; i++) { const d = b[i] | b[n + i] << 8 | b[2 * n + i] << 16; t[i] = was += d & 1 ? -(d + 1 >> 1) : d >> 1; } return t; })(...(b => [b, b.length / 3])(N.builtin("zlib").inflateRawSync(new U8(N.encode(old[k], 5)))));
const KINDS = { __proto__: null, gbk: [1, "gb"], gb18030: [1, "gb"], big5: [2, "big5"], "euc-jp": [3, "jis0208", "jis0212"], shift_jis: [4, "jis0208"], "euc-kr": [5, "euckr"], "iso-2022-jp": [6, "jis0208"] };
const old8 = e => unpacked[e] ??= e === "x-user-defined" ? Uint32Array.from({ length: 128 }, (_, i) => 0xf780 + i) : Uint32Array.from(old.single[e === "iso-8859-8-i" ? "iso-8859-8" : e], c => c.charCodeAt(0));
const W1252 = [0x20ac, 0x81, 0x201a, 0x192, 0x201e, 0x2026, 0x2020, 0x2021, 0x2c6, 0x2030, 0x160, 0x2039, 0x152, 0x8d, 0x17d, 0x8f, 0x90, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x2dc, 0x2122, 0x161, 0x203a, 0x153, 0x9d, 0x17e, 0x178];
const dictionary = o => { if (o !== undefined && o !== null && typeof o !== "object" && typeof o !== "function") throw N.codeError("ERR_INVALID_ARG_TYPE", "options", "object", o); return o; };
class TextDecoder {
  #enc; #fatal; #keep; #rest = null; #begun = false; #state = 0;
  constructor() { let [label = "utf-8", o] = arguments; label = `${label}`; dictionary(o); const l = String(label).replace(/^[ \t\r\n\f]+|[ \t\r\n\f]+$/g, ""), e = /^[\x21-\x7e]+$/.test(l) ? named(l.toLowerCase()) : undefined; if (!e || e === "replacement") throw N.coded(RE, "ERR_ENCODING_NOT_SUPPORTED", "Unsupported encoding label \"" + label + "\""); this.#enc = e; this.#fatal = !!o?.fatal; this.#keep = !!o?.ignoreBOM; }
  decode() {
    const v = arguments[0];
    if (this.#enc === "utf-8" && arguments.length === 1 && !this.#rest && !this.#begun) { const s = N.plain(v, this.#keep, this.#fatal); if (s !== undefined) return s; }
    if (v !== undefined && !isBuf(v) && N.viewInfo(v, 0) === undefined) throw N.coded(TE, "ERR_INVALID_ARG_TYPE", "TextDecoder.decode expects an ArrayBuffer or TypedArray");
    const o = dictionary(arguments[1]), stream = !!o?.stream;
    let b = bytesOf(v);
    if (this.#enc === "windows-1252") return N.decode(b, 2, 0, b.length).replace(/[\x80-\x9f]/g, c => String.fromCharCode(W1252[c.charCodeAt(0) - 128]));
    if (this.#rest) { const q = new U8(this.#rest.length + b.length); q.set(this.#rest); q.set(b, this.#rest.length); b = q; this.#rest = null; }
    if (!this.#enc.startsWith("utf-")) {
      const k = KINDS[this.#enc], [s, used, bad, state] = k ? N.oldText(b, k[0], points(k[1]), k[0] === 1 ? unpacked.ranges ??= new Uint32Array(old.ranges) : k[2] && points(k[2]), stream, this.#state) : N.oldText(b, 0, old8(this.#enc), undefined, stream, 0);
      this.#state = stream ? state : 0;
      if (bad && this.#fatal) { this.#state = 0; const x = new TE("The encoded data was not valid for encoding " + this.#enc); x.code = "ERR_ENCODING_INVALID_ENCODED_DATA"; throw x; }
      if (stream && used < b.length) this.#rest = b.slice(used);
      return s;
    }
    let [s, used, bad] = N.stream(b, this.#enc === "utf-8" ? 0 : this.#enc === "utf-16le" ? 1 : 2, stream);
    if (bad && this.#fatal) { this.#begun = false; const x = new TE("The encoded data was not valid for encoding " + this.#enc); x.code = "ERR_ENCODING_INVALID_ENCODED_DATA"; throw x; }
    if (stream && used < b.length) this.#rest = b.slice(used);
    if (!this.#keep && !this.#begun && s.charCodeAt(0) === 0xfeff) s = s.slice(1);
    this.#begun = stream && (this.#begun || s.length > 0 || used > 0);
    return s;
  }
  get encoding() { return this.#enc; }
  get fatal() { return this.#fatal; }
  get ignoreBOM() { return this.#keep; }
}
front(TextEncoder.prototype, "encode", 4, 0, TextEncoder.prototype); N.hide(TextEncoder.prototype); N.shown.add(TextDecoder); for (const k of Object.getOwnPropertyNames(TextDecoder.prototype)) if (k !== "constructor") N.define(TextDecoder.prototype, k, { enumerable: true });
tag(TextEncoder.prototype, "TextEncoder"); tag(TextDecoder.prototype, "TextDecoder");
const notLatin = () => { const C = G.DOMException, m = "The string contains invalid characters."; return C ? new C(m, "InvalidCharacterError") : new Error(m); };
const btoa = s => { s = String(s); if (/[^\x00-\xff]/.test(s)) throw notLatin(); const b = new U8(N.encode(s, 2)); return N.decode(b, 5, 0, b.length); };
const atob = s => { s = String(s).replace(/[\t\n\f\r ]/g, ""); if (s.length % 4 === 0) s = s.replace(/={1,2}$/, ""); if (s.length % 4 === 1 || /[^A-Za-z0-9+\/]/.test(s)) throw notLatin(); const b = new U8(N.encode(s, 5)); return N.decode(b, 2, 0, b.length); };
N.bytesOf = bytesOf;
return { ArrayBuffer, SharedArrayBuffer, ...made, DataView, Atomics, TextEncoder, TextDecoder, atob, btoa };
