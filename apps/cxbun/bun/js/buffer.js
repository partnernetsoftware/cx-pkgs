// node:buffer. A Buffer is a Uint8Array with Node's methods.
const O = Object, TE = TypeError, RE = RangeError, U8 = G.Uint8Array;
const coded = N.coded;
const show = v => N.received(v);
const argType = (name, want, v) => coded(TE, "ERR_INVALID_ARG_TYPE", "The \"" + name + "\" argument must be " + want + ". Received " + show(v));
// Node puts _ between the thousands of a whole number beyond 32 bits
const digits = v => { const s = String(v); if (typeof v === "bigint") return (v > 2n ** 32n || v < -(2n ** 32n) ? group(s) : s) + "n"; return Number.isInteger(v) && Math.abs(v) > 2 ** 32 ? group(s) : s; }, group = s => { let o = "", i = s.length; for (const from = s[0] === "-" ? 1 : 0; i >= from + 4; i -= 3) o = "_" + s.slice(i - 3, i) + o; return s.slice(0, i) + o; };
const range = (name, want, v) => coded(RE, "ERR_OUT_OF_RANGE", "The value of \"" + name + "\" is out of range. It must be " + want + ". Received " + digits(v));
const ENC = { utf8: 0, "utf-8": 0, utf16le: 1, "utf-16le": 1, ucs2: 1, "ucs-2": 1, latin1: 2, binary: 2, ascii: 3, hex: 4, base64: 5, base64url: 6 };
const encId = e => e === undefined || e === null || e === "" ? 0 : ENC[String(e).toLowerCase()];
const enc = e => { const k = encId(e); if (k === undefined) throw coded(TE, "ERR_UNKNOWN_ENCODING", "Unknown encoding: " + e); return k; };
const clip = (v, n) => v < 0 ? Math.max(0, n + v) : Math.min(v, n), int = (v, d) => v === undefined ? d : (v = Math.trunc(+v)) !== v ? 0 : v;
const MAX = 4294967296;
const size = (n, name = "size") => { if (typeof n !== "number") throw argType(name, "of type number", n); if (!(n >= 0 && n <= MAX)) throw range(name, ">= 0 && <= " + MAX, n); return Math.trunc(n); };
const wrap = (b, off, n) => N.view(Buffer.prototype, b, off, n, 1);
const ofText = (s, e) => { const b = N.encode(s, enc(e)); return wrap(b, 0, N.bufInfo(b, 0)); };
function Buffer(a, b, c) { return typeof a === "number" ? Buffer.alloc(size(a)) : Buffer.from(a, b, c); }
O.setPrototypeOf(Buffer, U8);
Buffer.prototype = O.create(U8.prototype, { constructor: { value: Buffer, writable: true, configurable: true } });
N.define(Buffer, "prototype", { enumerable: false });
const S = {
  poolSize: 8192,
  alloc(n, fill, e) { n = size(n); const b = wrap(N.bufNew(G.ArrayBuffer.prototype, n, -1, false), 0, n); if (fill !== undefined && fill !== 0) b.fill(fill, e); return b; },
  allocUnsafe(n) { return S.alloc(n); }, allocUnsafeSlow(n) { return S.alloc(n); },
  from(v, a, b) {
    if (typeof v === "string") return ofText(v, a);
    if (v !== null && typeof v === "object") {
      const n = N.bufInfo(v, 0);
      if (n !== undefined && N.bufInfo(v, 3)) throw new TE("Buffer is detached");
      if (N.viewInfo(v, 6)) throw new RE("Buffer is detached");
      if (n !== undefined) { a = int(a, 0); if (a > n) throw coded(RE, "ERR_BUFFER_OUT_OF_BOUNDS", "\"offset\" is outside of buffer bounds"); b = b === undefined ? n - a : Math.max(0, int(b, 0)); if (b > n - a) throw coded(RE, "ERR_BUFFER_OUT_OF_BOUNDS", "\"length\" is outside of buffer bounds"); return wrap(v, a, b); }
      if (N.viewInfo(v, 0) === undefined) {
        const p = v.valueOf?.();
        if (p != null && p !== v && (typeof p === "string" || typeof p === "object")) return S.from(p, a, b);
        if (v.type === "Buffer" && Array.isArray(v.data)) v = v.data;
        else if (v.length === undefined) { if (typeof v[Symbol.toPrimitive] === "function") { const q = v[Symbol.toPrimitive]("string"); if (typeof q === "string") return ofText(q, a); } if (v.buffer === undefined || N.bufInfo(v.buffer, 0) === undefined) throw argTypeFirst(v); return S.alloc(0); }
        const k = int(v.length, 0), r = S.alloc(k > 0 ? k : 0);
        for (let i = 0; i < k; i++) r[i] = v[i];
        return r;
      }
      const k = v.length ?? 0, r = S.alloc(k);
      if (N.viewInfo(v, 0) >= 0) r.set(v);
      return r;
    }
    throw argTypeFirst(v);
  },
  of(...a) { return S.from(a); },
  isBuffer(b) { return b instanceof Buffer; },
  isEncoding(e) { return typeof e === "string" && e.length > 0 && encId(e) !== undefined; },
  byteLength(s, e) {
    if (typeof s !== "string") { const n = N.bufInfo(s, 0) ?? N.viewInfo(s, 3); if (n !== undefined) return n; throw argType("string", "of type string or an instance of Buffer or ArrayBuffer", s); }
    const k = encId(e) ?? 0;
    return k === 0 ? N.utf8Length(s) : k === 1 ? s.length * 2 : k < 4 ? s.length : k === 4 ? s.length >>> 1 : Math.floor((s.endsWith("==") ? s.length - 2 : s.endsWith("=") ? s.length - 1 : s.length) * 3 / 4);
  },
  concat(list, n) {
    if (!Array.isArray(list)) throw argType("list", "an instance of Array", list);
    list.forEach((b, i) => { if (!(N.viewInfo(b, 0) >= 0)) throw argType("list[" + i + "]", "an instance of Buffer or Uint8Array", b); });
    n = n === undefined ? list.reduce((s, b) => s + b.byteLength, 0) : size(n, "length");
    const r = S.alloc(n);
    let at = 0;
    for (const b of list) { if (at >= n) break; at += N.move(r, at, b, 0, b.byteLength); }
    return r;
  },
  compare(a, b) { if (!isU8(a)) throw argType("buf1", "an instance of Buffer or Uint8Array", a); if (!isU8(b)) throw argType("buf2", "an instance of Buffer or Uint8Array", b); return N.compare(a, b); },
  copyBytesFrom(v, a, n) {
    N.library();
    if (!ArrayBuffer.isView(v) || v instanceof DataView) throw N.codeError("ERR_INVALID_ARG_TYPE", "view", "TypedArray", v);
    for (const [k, x] of [["offset", a], ["length", n]]) if (x !== undefined) N.natives["node_validators.bind.ts:validateInteger"](x, k, 0);
    const part = v.subarray(a ?? 0, n === undefined ? undefined : (a ?? 0) + n);
    return S.from(new Uint8Array(part.buffer, part.byteOffset, part.byteLength));
  },
};
const argTypeFirst = v => coded(TE, "ERR_INVALID_ARG_TYPE", "The first argument must be of type string or an instance of Buffer, ArrayBuffer, or Array or an Array-like Object. Received " + show(v));
const isU8 = v => { const k = N.viewInfo(v, 0); return k === 1 || k === 2; };
const need = (v, name) => { if (!isU8(v)) throw argType(name, "an instance of Buffer or Uint8Array", v); return v; };
const give = (to, from) => { for (const k of N.ownKeys(from)) { const d = O.getOwnPropertyDescriptor(from, k); d.enumerable = false; N.define(to, k, d); } };
give(Buffer, S);
const search = (b, v, at, e, back) => {
  const n = b.length;
  if (typeof at === "string") { e = at; at = undefined; }
  at = at === undefined ? (back ? n : 0) : +at;
  if (at !== at) at = back ? n : 0;
  at = Math.trunc(at);
  if (at < 0) at = back && n + at < 0 ? -1 : Math.max(0, n + at);
  if (back && at < 0) return -1;
  if (at > n) { if (!back) return v.length === 0 ? n : -1; at = n; }
  let step = 1;
  if (typeof v === "string") { const k = enc(e); v = ofText(v, e); if (k === 1) step = 2; }
  else if (typeof v === "number") { const one = S.alloc(1); one[0] = v; v = one; if (back) at = Math.min(at, n - 1); }
  else if (!isU8(v)) throw argType("value", "one of type number or string or an instance of Buffer or Uint8Array", v);
  if (!v.length) return back ? at : Math.min(at, n);
  return N.find(b, v, at, back, step);
};
const P = {
  toString(e, a, b) { const n = this.length; if (e === undefined && a === undefined) return N.decode(this, 0, 0, n); a = a === undefined ? 0 : Math.max(0, int(a, 0)); b = b === undefined ? n : Math.min(n, int(b, 0)); const k = enc(e); return b <= a ? "" : N.decode(this, k, a, b); },
  toLocaleString(e, a, b) { return this.toString(e, a, b); },
  toJSON() { return { type: "Buffer", data: Array.from(this) }; },
  equals(b) { if (!isU8(b)) throw argType("otherBuffer", "an instance of Buffer or Uint8Array", b); return this === b || N.compare(this, b) === 0; },
  compare(t, ts = 0, te = t?.length, ss = 0, se = this.length) { need(t, "target"); if (ts < 0 || ts > t.length) throw range("targetStart", ">= 0 && <= " + t.length, ts); if (ss < 0) throw range("sourceStart", ">= 0", ss); return N.compare(U8.prototype.subarray.call(this, ss, se), U8.prototype.subarray.call(t, ts, te)); },
  copy(t, ts, ss, se) { if (!(N.viewInfo(t, 0) >= 0)) throw argType("target", "an instance of Buffer or Uint8Array", t); ts = int(ts, 0); ss = int(ss, 0); se = int(se, this.length); if (ts < 0) throw range("targetStart", ">= 0", ts); if (ss < 0 || ss > this.length) throw range("sourceStart", ">= 0 && <= " + this.length, ss); if (se < 0) throw range("sourceEnd", ">= 0", se); return N.move(t, ts, this, ss, Math.min(se, this.length) - ss); },
  slice(a, b) { const n = this.length; a = clip(int(a, 0), n); b = clip(int(b, n), n); return wrap(this.buffer, this.byteOffset + a, Math.max(0, b - a)); },
  subarray(a, b) { return P.slice.call(this, a, b); },
  fill(v, a, b, e) {
    if (typeof a === "string") { e = a; a = b = undefined; } else if (typeof b === "string") { e = b; b = undefined; }
    const n = this.length;
    a = a === undefined ? 0 : a; b = b === undefined ? n : b;
    if (typeof a !== "number") throw argType("offset", "of type number", a);
    if (a < 0 || a > n) throw range("offset", ">= 0 && <= " + n, a);
    if (b < 0 || b > n) throw range("end", ">= 0 && <= " + n, b);
    if (b <= a) return this;
    if (typeof v === "string") { const k = enc(e), t = ofText(v, e); if (!t.length) { if (v.length && k >= 4) throw coded(TE, "ERR_INVALID_ARG_VALUE", "The argument 'value' is invalid. Received '" + v + "'"); v = 0; } else v = t; }
    if (!(N.viewInfo(v, 0) >= 0)) { const one = S.alloc(1); one[0] = +v & 255; v = one; }
    else if (!v.length) throw coded(TE, "ERR_INVALID_ARG_VALUE", "The argument 'value' is invalid. Received " + N.inspect(v));
    return N.fill(this, v, a, b);
  },
  write(s, a, n, e) {
    if (typeof s !== "string") throw argType("string", "of type string", s);
    if (typeof a === "string") { e = a; a = n = undefined; } else if (typeof n === "string") { e = n; n = undefined; }
    a = a === undefined ? 0 : a;
    if (a < 0 || a > this.length) throw range("offset", ">= 0 && <= " + this.length, a);
    const room = this.length - a;
    n = n === undefined ? room : Math.min(n, room);
    const b = ofText(s, e), k = enc(e);
    if (b.length <= n) return N.move(this, a, b, 0, b.length);
    if (k === 0) { while (n > 0 && (b[n] & 192) === 128) n--; } else if (k === 1) n &= ~1;
    return N.move(this, a, b, 0, n);
  },
  indexOf(v, a, e) { return search(this, v, a, e, false); },
  lastIndexOf(v, a, e) { return search(this, v, a, e, true); },
  includes(v, a, e) { return search(this, v, a, e, false) >= 0; },
  swap16() { return swap(this, 2, "16"); }, swap32() { return swap(this, 4, "32"); }, swap64() { return swap(this, 8, "64"); },
  readUIntLE(at, n) { return many(this, at, n, true, false); }, readUIntBE(at, n) { return many(this, at, n, false, false); },
  readIntLE(at, n) { return many(this, at, n, true, true); }, readIntBE(at, n) { return many(this, at, n, false, true); },
  writeUIntLE(v, at, n) { return store(this, v, at, n, true, false); }, writeUIntBE(v, at, n) { return store(this, v, at, n, false, false); },
  writeIntLE(v, at, n) { return store(this, v, at, n, true, true); }, writeIntBE(v, at, n) { return store(this, v, at, n, false, true); },
  get parent() { return this.buffer; }, get offset() { return this.byteOffset; },
  [Symbol.for("nodejs.util.inspect.custom")]() { const n = Math.min(this.length, 50); let o = ""; for (let i = 0; i < n; i++) o += " " + N.decode(this, 4, i, i + 1); return "<Buffer" + (o || " ") + (this.length > 50 ? " ... " + (this.length - 50) + " more byte" + (this.length > 51 ? "s" : "") : "") + ">"; },
};
const swap = (b, k, w) => { if (b.length % k) throw coded(RE, "ERR_INVALID_BUFFER_SIZE", "Buffer size must be a multiple of " + w + "-bits"); for (let i = 0; i < b.length; i += k) for (let x = i, y = i + k - 1; x < y; x++, y--) { const t = b[x]; b[x] = b[y]; b[y] = t; } return b; };
const place = (b, at, n) => {
  if (at === undefined) at = 0;
  if (typeof at !== "number") throw argType("offset", "of type number", at);
  if (b.length - n < 0) throw coded(RE, "ERR_BUFFER_OUT_OF_BOUNDS", "Attempt to access memory outside buffer bounds");
  if (!Number.isInteger(at)) throw range("offset", "an integer", at);
  if (at < 0 || at + n > b.length) throw range("offset", ">= 0 and <= " + (b.length - n), at);
  return at;
};
const width = n => { if (typeof n !== "number") throw argType("byteLength", "of type number", n); if (!Number.isInteger(n)) throw range("byteLength", "an integer", n); if (n < 1 || n > 6) throw range("byteLength", ">= 1 and <= 6", n); return n; };
const many = (b, at, n, little, signed) => { if (at === undefined) throw argType("offset", "of type number", at); width(n); at = place(b, at, n); let v = 0; for (let i = 0; i < n; i++) v = v * 256 + b[little ? at + n - 1 - i : at + i]; return signed && v >= 2 ** (8 * n - 1) ? v - 2 ** (8 * n) : v; };
const limits = (v, lo, hi, shown) => { if (v > hi || v < lo) throw range("value", shown ?? ">= " + lo + " and <= " + hi, v); };
const store = (b, v, at, n, little, signed) => { width(n); v = +v; const hi = signed ? 2 ** (8 * n - 1) - 1 : 2 ** (8 * n) - 1, lo = signed ? -(2 ** (8 * n - 1)) : 0; if (at === undefined) throw argType("offset", "of type number", at); limits(v, lo, hi); at = place(b, at, n); v = Math.trunc(v); if (v < 0) v += 2 ** (8 * n); for (let i = 0; i < n; i++) { b[little ? at + i : at + n - 1 - i] = v % 256; v = Math.floor(v / 256); } return at + n; };
for (const [w, t, n, lo, hi] of [["Int8", 0, 1, -128, 127], ["UInt8", 1, 1, 0, 255], ["Int16", 3, 2, -32768, 32767], ["UInt16", 4, 2, 0, 65535], ["Int32", 5, 4, -2147483648, 2147483647], ["UInt32", 6, 4, 0, 4294967295], ["Float", 8, 4], ["Double", 9, 8]])
  for (const end of n === 1 ? [""] : ["LE", "BE"]) {
    const r = "read" + w + end, q = "write" + w + end, little = end !== "BE";
    P[r] = { [r](at) { return N.num(this, place(this, at, n), t, little); } }[r];
    P[q] = { [q](v, at) { v = +v; if (lo !== undefined) limits(v, lo, hi); at = place(this, at, n); N.num(this, at, t, little, v); return at + n; } }[q];
    N.front1(P, r, 5, t | 64 | (little ? 16 : 0)); N.front1(P, q, 5, t | 96 | (little ? 16 : 0));
    if (w.startsWith("UInt")) { P[r.replace("UInt", "Uint")] = P[r]; P[q.replace("UInt", "Uint")] = P[q]; }
  }
for (const [w, t, lo, hi, shown] of [["BigInt64", 10, -(2n ** 63n), 2n ** 63n - 1n, ">= -(2n ** 63n) and < 2n ** 63n"], ["BigUInt64", 11, 0n, 2n ** 64n - 1n, ">= 0n and < 2n ** 64n"]])
  for (const end of ["LE", "BE"]) {
    const r = "read" + w + end, q = "write" + w + end, little = end === "LE";
    P[r] = { [r](at) { return N.num(this, place(this, at, 8), t, little); } }[r];
    P[q] = { [q](v, at) { if (typeof v !== "bigint") throw argType("value", "of type bigint", v); limits(v, lo, hi, shown); at = place(this, at, 8); N.num(this, at, t, little, v); return at + 8; } }[q];
    if (t === 11) { P[r.replace("UInt", "Uint")] = P[r]; P[q.replace("UInt", "Uint")] = P[q]; }
  }
for (const w of ["UIntLE", "UIntBE"]) for (const r of ["read", "write"]) P[r + w.replace("UInt", "Uint")] = P[r + w];
for (const [w, k] of O.entries({ utf8: 0, latin1: 2, ascii: 3, hex: 4, base64: 5, base64url: 6, ucs2: 1, utf16le: 1 })) { P[w + "Slice"] = function (a, b) { return N.decode(this, k, int(a, 0), int(b, this.length)); }; P[w + "Write"] = function (s, a, n) { return this.write(s, a, n, w); }; }
N.front1(P, "slice", 6, 0, Buffer.prototype); N.front1(P, "subarray", 6, 0, Buffer.prototype); N.front1(P, "toString", 6, 1, Buffer.prototype);
give(Buffer.prototype, P);
const constants = { MAX_LENGTH: MAX, MAX_STRING_LENGTH: 4294967295 };
const isUtf8 = b => !N.stream(N.bytesOf(b), 0, false)[2], isAscii = b => N.bytesOf(b).every(x => x < 128);
const transcode = (b, from, to) => S.from(S.from(b).toString(from), to);
const resolveObjectURL = { resolveObjectURL(id) { return G.Bun && N.objectURL.find(id); } }.resolveObjectURL;
return { resolveObjectURL, Buffer, SlowBuffer: Buffer, constants, kMaxLength: MAX, kStringMaxLength: constants.MAX_STRING_LENGTH, INSPECT_MAX_BYTES: 50, isUtf8, isAscii, transcode, atob: G.atob, btoa: G.btoa, get Blob() { return G.Blob; }, get File() { return G.File; } };
