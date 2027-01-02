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
const enc = e => typeof e === "string" ? strict(e) : 0;
const clip = (v, n) => v < 0 ? Math.max(0, n + v) : Math.min(v, n), int = (v, d) => v === undefined ? d : (v = Math.trunc(+v)) !== v ? 0 : v;
const MAX = 4294967296, LONGEST = 2147483647;
const size = (n, name = "size") => { if (typeof n !== "number") throw argType(name, "of type number", n); if (!(n >= 0 && n <= MAX)) throw range(name, ">= 0 && <= " + MAX, n); return Math.trunc(n); };
// how many bytes a view has now, none when its buffer is gone; whether it has lost it
const bytes = v => N.viewInfo(v, 3), gone = v => N.viewInfo(v, 6), isView = v => N.viewInfo(v, 0) !== undefined;
const whole = (v, name, lo, hi) => { if (typeof v !== "number") throw argType(name, "of type number", v); if (!Number.isInteger(v)) throw range(name, "an integer", v); if (v < lo || v > hi) throw range(name, ">= " + lo + " && <= " + hi, v); return v; };
const outside = name => coded(RE, "ERR_BUFFER_OUT_OF_BOUNDS", "\"" + name + "\" is outside of buffer bounds");
// an encoding that may be absent, and one that may not be
const named = e => { if (e === undefined || e === null || e === "") return 0; const k = ENC[String(e).toLowerCase()]; if (k !== undefined) return k; if (typeof e !== "string") throw argType("encoding", "of type string", e); throw coded(TE, "ERR_UNKNOWN_ENCODING", "Unknown encoding: " + e); };
const strict = e => { e = String(e); const k = ENC[e.toLowerCase()]; if (k === undefined) throw coded(TE, "ERR_UNKNOWN_ENCODING", "Unknown encoding: " + e); return k; };
const badValue = v => coded(TE, "ERR_INVALID_ARG_VALUE", "The argument 'value' is invalid. Received " + N.inspect(v));
const text = (b, k, from, to) => { if ((k === 4 ? 2 : k > 4 ? 4 / 3 : 1) * (to - from) > LONGEST) throw coded(Error, "ERR_STRING_TOO_LONG", "Cannot create a string longer than " + LONGEST + " characters"); return N.decode(b, k, from, to); };
const wrap = (b, off, n) => N.view(Buffer.prototype, b, off, n, 1);
const ofText = (s, e) => { const b = N.encode(s, enc(e)); return wrap(b, 0, N.bufInfo(b, 0)); };
function Buffer(a, b, c) {
  if (typeof a === "number") { if (Number.isSafeInteger(a)) { if (typeof b === "string") throw argType("string", "of type string", a); if (a < 0 || a > MAX) throw range("size", ">= 0 and <= " + MAX, a); } return S.alloc(size(a)); }
  if (a === undefined && !arguments.length) return S.alloc(0);
  if (a === undefined || a === null || typeof a === "boolean") throw new TE("The first argument must be of type string or an instance of Buffer, ArrayBuffer, Array or an Array-like object. Received " + a);
  if (typeof a === "string" || N.bufInfo(a, 0) !== undefined || isView(a)) return S.from(a, b, c);
  if (a instanceof String) return ofText(String(a), b);
  const all = new U8(a);
  return wrap(all.buffer, 0, all.length);
}
O.setPrototypeOf(Buffer, U8);
Buffer.prototype = O.create(U8.prototype, { constructor: { value: Buffer, writable: true, configurable: true } });
N.define(Buffer, "prototype", { enumerable: false });
const S = {
  poolSize: 8192,
  alloc: function alloc(n) {
    n = size(n);
    const b = wrap(N.bufNew(G.ArrayBuffer.prototype, n, -1, false), 0, n);
    if (n === 0 || arguments.length < 2) return b;
    const v = arguments[1];
    if (typeof v === "string") { const k = named(arguments[2]); if (v !== "") { const t = N.encode(v, k); if (!N.bufInfo(t, 0)) throw badValue(v); N.fill(b, t, 0, n); } }
    else if (isView(v)) { if (!bytes(v)) throw badValue(v); N.fill(b, v, 0, n); }
    else { const one = S.alloc(1); one[0] = +v | 0; if (one[0]) N.fill(b, one, 0, n); }
    return b;
  },
  allocUnsafe: function allocUnsafe(n) { return S.alloc(n); }, allocUnsafeSlow: function allocUnsafeSlow(n) { return S.alloc(n); },
  from: function from(v, a, b) {
    if (typeof v === "string") return ofText(v, a);
    if (v !== null && typeof v === "object") {
      const n = N.bufInfo(v, 0);
      if (n !== undefined && N.bufInfo(v, 3)) throw new TE("Buffer is detached");
      if (N.viewInfo(v, 6)) throw new RE("Buffer is detached");
      if (n !== undefined) {
        let at = 0, k = n;
        if (a !== undefined) { a = +a; if (a !== a) a = 0; if (a > n || Math.trunc(a) < 0) throw outside("offset"); at = Math.trunc(a); k = n - at; } else a = 0;
        if (b !== undefined) { b = +b; if (b > 0) { if (b > n - a) throw outside("length"); k = Math.trunc(b); } else k = 0; }
        else if (N.bufInfo(v, 1) >= 0) k = -1;    // follows a buffer that changes its size
        return wrap(v, at, k);
      }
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
      if (k && N.viewInfo(v, 0) >= 0) r.set(v);
      return r;
    }
    throw argTypeFirst(v);
  },
  isBuffer(b) { return b instanceof Buffer; },
  isEncoding(e) { return typeof e === "string" && e.length > 0 && encId(e) !== undefined; },
  byteLength(s, e) {
    if (typeof s !== "string") { const n = N.bufInfo(s, 0) ?? N.viewInfo(s, 3); if (n !== undefined) return n; throw argType("string", "of type string or an instance of Buffer or ArrayBuffer", s); }
    const k = encId(e) ?? 0;
    return k === 0 ? N.utf8Length(s) : k === 1 ? s.length * 2 : k < 4 ? s.length : k === 4 ? s.length >>> 1 : Math.floor((s.endsWith("==") ? s.length - 2 : s.endsWith("=") ? s.length - 1 : s.length) * 3 / 4);
  },
  concat(list, n) {
    if (!arguments.length) return S.alloc(0);
    if (!Array.isArray(list)) throw argType("list", "an instance of Array", list);
    const all = [];
    for (let i = 0, k = list.length; i < k; i++) all[i] = list[i];
    if (!all.length) return S.alloc(0);
    let have = 0, at = 0;
    for (let i = 0; i < all.length; i++) { const b = all[i]; if (N.viewInfo(b, 0) !== 1) throw argType("list[" + i + "]", "an instance of Buffer or Uint8Array", b); if (gone(b)) throw new TE("ArrayBufferView is detached"); have += bytes(b); }
    if (n === undefined) n = have; else whole(n, "length", 0, MAX);
    if (n > MAX) throw new RE("JavaScriptCore typed arrays are currently limited to " + MAX + " bytes. To use an array this large, use an ArrayBuffer instead. If this is causing issues for you, please file an issue in Bun's GitHub repository.");
    const r = S.alloc(n);
    for (const b of all) { if (at >= n) break; at += N.move(r, at, b, 0, bytes(b)); }
    return r;
  },
  compare(a, b) { if (!isView(a)) throw argType("buf1", "an instance of Buffer or Uint8Array", a); if (!isView(b)) throw argType("buf2", "an instance of Buffer or Uint8Array", b); return N.compare(a, b); },
  copyBytesFrom(v, a, n) {
    if (!isView(v)) throw argType("view", "of type TypedArray", v);
    const k = N.viewInfo(v, 4), z = k && bytes(v) / k;
    if (!k) return S.alloc(0);
    if (a !== undefined) { whole(a, "offset", 0, MAXINT); if (a >= k) return S.alloc(0); } else a = 0;
    const end = n === undefined ? k : Math.min(a + whole(n, "length", 0, MAXINT), k), r = S.alloc((end - a) * z);
    N.move(r, 0, v, a * z, (end - a) * z);
    return r;
  },
};
const MAXINT = Number.MAX_SAFE_INTEGER;
const argTypeFirst = v => coded(TE, "ERR_INVALID_ARG_TYPE", "The first argument must be of type string or an instance of Buffer, ArrayBuffer, or Array or an Array-like Object. Received " + show(v));
const isU8 = v => { const k = N.viewInfo(v, 0); return k === 1 || k === 2; };
const need = (v, name) => { if (!isU8(v)) throw argType(name, "an instance of Buffer or Uint8Array", v); return v; };
const give = (to, from) => { for (const k of N.ownKeys(from)) { const d = O.getOwnPropertyDescriptor(from, k); d.enumerable = true; N.define(to, k, d); } };
give(Buffer, O.fromEntries(O.keys(S).filter(k => k !== "poolSize").sort().concat("poolSize").map(k => [k, S[k]])));
for (const k of ["from", "isBuffer"]) N.define(S[k], "name", { value: "" });
N.define(S.copyBytesFrom, "length", { value: 1 });
N.define(Buffer, Symbol.species, { value: Buffer, enumerable: true });
// (bytes, value, byteOffset, end, encoding, backwards), as JSBuffer.cpp finds: arguments are converted first, and may change the bytes
const search = (b, v, at, end, e, back) => {
  let n = bytes(b), lim = Infinity, k;
  if (typeof end === "string") { e = end; end = undefined; }
  if (end !== undefined) { lim = +end; if (lim !== lim) lim = Infinity; }
  if (typeof at === "string") { e = at; at = NaN; } else at = Math.min(Math.max(+at, -2147483648), 2147483647);
  if (at !== at) at = back ? n : 0;
  at = Math.trunc(at) + 0;
  let m = 1, wide = false, what;
  if (typeof v === "number") { if (gone(b)) return -1; what = S.alloc(1); what[0] = v; n = bytes(b); }
  else {
    if (e === undefined) k = 0; else { e = String(e); k = ENC[e.toLowerCase()]; }
    wide = k === 1;
    if (typeof v === "string") { if (k === undefined) throw coded(TE, "ERR_UNKNOWN_ENCODING", "Unknown encoding: " + e); if (gone(b)) return -1; what = N.encode(v, k); m = N.bufInfo(what, 0); n = bytes(b); if (wide) n &= ~1; }
    else if (N.viewInfo(v, 0) === 1) { if (gone(b)) return -1; what = v; m = bytes(v); n = bytes(b); }
    else throw argType("value", "one of type number or string or an instance of Buffer or Uint8Array", v);
  }
  lim = Math.min(Math.max(Math.trunc(lim), 0), n);
  if (wide) lim -= lim % 2;
  if (at < 0) at = at + n >= 0 ? at + n : !back || m === 0 ? 0 : -1;
  else if (at + m > n) at = m === 0 ? n : back ? n - 1 : -1;
  if (m === 0) return Math.min(at, lim);
  if (n === 0 || at < 0) return -1;
  if (at >= lim) { if (!back || lim === 0) return -1; at = lim - 1; }
  if (!back && m + at > lim || m > lim) return -1;
  if (wide) { if (n === 1 || m === 1) return -1; at -= at % 2; if (m % 2) what = new U8(N.viewInfo(what, 1) ?? what, N.viewInfo(what, 2) ?? 0, m - 1); }
  return N.find(b, what, at, back, wide ? 2 : 1, lim);
};
const own = (b, name) => { if (!isView(b)) throw new TE("Expected ArrayBufferView"); return b; };
const offset = v => { if (typeof v !== "number" || !Number.isInteger(v)) { v = +v; if (v !== v || v < -MAXINT || v > MAXINT) return 0; v = Math.floor(v); } return v; };
const index = (v, or) => { if (v === undefined) return or; v = Math.trunc(+v); if (v !== v) v = 0; if (v < 0) throw coded(RE, "ERR_OUT_OF_RANGE", "Index out of range"); return v; };
// as many whole characters of S as fit into N bytes at AT
const put = (b, s, at, n, k) => {
  if (s === "") return 0;
  const t = N.encode(s, k), m = N.bufInfo(t, 0);
  if (m <= n) return N.move(b, at, t, 0, m);
  if (k === 0) { const q = new U8(t); while (n > 0 && (q[n] & 192) === 128) n--; } else if (k === 1) n -= n % 2;
  return N.move(b, at, t, 0, n);
};
const P = {
  toString(e, a, b) {
    const n = bytes(this);
    if (n === 0) return "";
    const k = e === undefined ? 0 : strict(e);
    a = +a;
    if (a > n) return "";
    a = a >= 0 ? Math.trunc(a) : 0;
    b = b === undefined ? n : (b = Math.trunc(+b)) > 0 ? Math.min(b, n) : 0;
    return b <= a ? "" : text(this, k, a, b);
  },
  toJSON() { return { type: "Buffer", data: Array.from(this) }; },
  equals(b) { if (!arguments.length) throw new TE("Not enough arguments"); if (!isView(b)) throw argType("otherBuffer", "an instance of Buffer or Uint8Array", b); return this === b || N.compare(this, b) === 0; },
  compare(t, ts, te, ss, se) {
    if (N.viewInfo(t, 0) !== 1) throw argType("target", "an instance of Buffer or Uint8Array", t);
    const n = bytes(t), m = bytes(this), at = te, as = se;
    se = se === undefined ? m : whole(se, "sourceEnd", 0, MAX);
    ss = ss === undefined ? 0 : whole(ss, "sourceStart", 0, MAX);
    te = te === undefined ? n : whole(te, "targetEnd", 0, MAX);
    ts = ts === undefined ? 0 : whole(ts, "targetStart", 0, MAX);
    if (te > n) throw range("targetEnd", ">= 0 and <= " + n, at);
    if (se > m) throw range("sourceEnd", ">= 0 and <= " + m, as);
    if (ss >= se) return ts >= te ? 0 : -1;
    if (ts >= te) return 1;
    return ss === 0 && ts === 0 && se === m && te === n ? N.compare(this, t) : N.compare(P.slice.call(this, ss, se), P.slice.call(t, ts, te));
  },
  copy(t, ts, ss, se) {
    if (!isView(t)) throw argType("target", "an instance of Buffer or Uint8Array", t);
    if (ts === undefined) ts = 0; else { ts = offset(ts); if (ts < 0) throw range("targetStart", ">= 0", ts); }
    if (ss === undefined) ss = 0; else { ss = offset(ss); const n = bytes(this); if (ss < 0 || ss > n) throw range("sourceStart", ">= 0 && <= " + n, ss); }
    if (se !== undefined) { se = offset(se); if (se < 0) throw range("sourceEnd", ">= 0", se); }
    const n = bytes(this), m = bytes(t);
    if (se === undefined || se > n) se = n;
    return ts >= m || ss >= se ? 0 : N.move(t, ts, this, ss, Math.min(se - ss, m - ts));
  },
  slice(a, b) { const n = bytes(this); a = clip(int(a, 0), n); b = clip(int(b, n), n); if (gone(this)) throw new TE("Buffer is detached"); return wrap(this.buffer, this.byteOffset + a, Math.max(0, b - a)); },
  subarray(a, b) { return P.slice.call(this, a, b); },
  fill(v, a, b, e) {
    const n = bytes(this), isText = typeof v === "string";
    let k = 0, at = 0, end = n, what;
    if (isText) {
      if (a === undefined || typeof a === "string") { e = a; a = b = undefined; } else if (typeof b === "string") { e = b; b = undefined; }
      k = named(e);
    }
    if (a !== undefined) { at = whole(a, "offset", 0, MAX); if (b !== undefined) end = whole(b, "end", 0, n); }
    if (at >= end) return this;
    if (!isText) { if (isView(v)) { if (!bytes(v)) throw coded(TE, "ERR_INVALID_ARG_VALUE", "Buffer cannot be empty"); what = v; } else { what = S.alloc(1); what[0] = +v | 0; } }
    end = Math.min(end, bytes(this));
    if (at >= end) return this;
    if (isText) { if (v === "") what = S.alloc(1); else { what = N.encode(v, k); if (!N.bufInfo(what, 0)) throw badValue(v); } }
    return N.fill(this, what, at, end);
  },
  write(s, a, n, e) {
    const all = bytes(this);
    if (a === undefined) { if (typeof s !== "string") throw argType("string", "of type string", s); return put(this, s, 0, all, 0); }
    if (n === undefined && typeof a === "string") { s = String(s); const k = strict(a); if (gone(this)) throw new TE("ArrayBufferView is detached"); return put(this, s, 0, bytes(this), k); }
    whole(a, "offset", 0, all);
    const room = all - a;
    if (n === undefined) n = room; else if (typeof n === "string") { e = n; n = room; } else n = Math.min(whole(n, "length", 0, all), room);
    if (typeof s !== "string") throw argType("string", "of type string", s);
    if (!e) return put(this, s, a, n, 0);
    const k = strict(e);
    if (gone(this)) throw new TE("ArrayBufferView is detached");
    return put(this, s, a, Math.max(0, Math.min(n, bytes(this) - a)), k);
  },
  indexOf(v, a, b) { return search(this, v, a, b, arguments[3], false); },
  lastIndexOf(v, a, b) { return search(this, v, a, b, arguments[3], true); },
  includes(v, a, b) { return search(this, v, a, b, arguments[3], false) !== -1; },
  swap16() { return swap(this, 2, "16"); }, swap32() { return swap(this, 4, "32"); }, swap64() { return swap(this, 8, "64"); },
  readUIntLE(at, n) { return many(this, at, n, true, false); }, readUIntBE(at, n) { return many(this, at, n, false, false); },
  readIntLE(at, n) { return many(this, at, n, true, true); }, readIntBE(at, n) { return many(this, at, n, false, true); },
  writeUIntLE(v, at, n) { return store(this, v, at, n, true, false); }, writeUIntBE(v, at, n) { return store(this, v, at, n, false, false); },
  writeIntLE(v, at, n) { return store(this, v, at, n, true, true); }, writeIntBE(v, at, n) { return store(this, v, at, n, false, true); },
  get parent() { return isView(this) ? this.buffer : undefined; }, get offset() { return isView(this) ? this.byteOffset : undefined; },
  inspect(depth, ctx) {
    const all = bytes(this), n = Math.min(most, all);
    let o = n ? " " + N.decode(this, 4, 0, n).match(/../g).join(" ") : "";
    if (all > most) o += " ... " + (all - most) + " more byte" + (all - most > 1 ? "s" : "");
    if (ctx) {
      const own = N.ownKeys(this).filter(k => !(typeof k === "string" && /^\d+$/.test(k)) && (ctx.showHidden || O.getOwnPropertyDescriptor(this, k)?.enumerable));
      if (own.length) o += (all ? "," : "") + " " + own.map(k => (typeof k === "symbol" ? k.description ?? "" : k) + ": " + N.inspect(this[k], { compact: true, breakLength: Infinity }).replace(/\n\s*/g, " ")).join(", ");
    }
    return "<Buffer" + (o || " ") + ">";
  },
};
let most = 50;
const swap = (b, k, w) => { if (b.length % k) throw coded(RE, "ERR_INVALID_BUFFER_SIZE", "Buffer size must be a multiple of " + w + "-bits"); for (let i = 0; i < b.length; i += k) for (let x = i, y = i + k - 1; x < y; x++, y--) { const t = b[x]; b[x] = b[y]; b[y] = t; } return b; };
const place = (b, at, n) => {
  if (at === undefined) at = 0;
  if (typeof at === "number" && Math.floor(at) !== at) throw range("offset", "an integer", at);
  if (typeof at !== "number") throw argType("offset", "of type number", at);
  if (!isView(b)) throw argType("buf", "of type Buffer", b);
  if (N.viewInfo(b, 0) < 0) throw range("offset", ">= 0 and <= NaN", at);
  if (b.length - n < 0) throw coded(RE, "ERR_BUFFER_OUT_OF_BOUNDS", "Attempt to access memory outside buffer bounds");
  if (at < 0 || at + n > b.length) throw range("offset", ">= 0 and <= " + (b.length - n), at);
  return at;
};
const width = n => { if (typeof n !== "number") throw argType("byteLength", "of type number", n); if (Math.floor(n) !== n) throw range("byteLength", "an integer", n); if (n < 1 || n > 6) throw range("byteLength", ">= 1 and <= 6", n); return n; };
const many = (b, at, n, little, signed) => { if (at === undefined) throw argType("offset", "of type number", at); width(n); at = place(b, at, n); let v = 0; for (let i = 0; i < n; i++) v = v * 256 + b[little ? at + n - 1 - i : at + i]; return signed && v >= 2 ** (8 * n - 1) ? v - 2 ** (8 * n) : v; };
const limits = (v, lo, hi, shown) => { if (v > hi || v < lo) throw range("value", shown ?? ">= " + lo + " and <= " + hi, v); };
const store = (b, v, at, n, little, signed) => { width(n); v = +v; const hi = signed ? 2 ** (8 * n - 1) - 1 : 2 ** (8 * n) - 1, lo = signed ? -(2 ** (8 * n - 1)) : 0; if (at === undefined || n === 1 && typeof at !== "number") throw argType("offset", "of type number", at); limits(v, lo, hi); at = place(b, at, n); v = Math.trunc(v); if (v < 0) v += 2 ** (8 * n); for (let i = 0; i < n; i++) { b[little ? at + i : at + n - 1 - i] = v % 256; v = Math.floor(v / 256); } return at + n; };
for (const [w, t, n, lo, hi] of [["Int8", 0, 1, -128, 127], ["UInt8", 1, 1, 0, 255], ["Int16", 3, 2, -32768, 32767], ["UInt16", 4, 2, 0, 65535], ["Int32", 5, 4, -2147483648, 2147483647], ["UInt32", 6, 4, 0, 4294967295], ["Float", 8, 4], ["Double", 9, 8]])
  for (const end of n === 1 ? [""] : ["LE", "BE"]) {
    const r = "read" + w + end, q = "write" + w + end, little = end !== "BE";
    P[r] = { [r](at) { return N.num(this, place(this, at, n), t, little); } }[r];
    P[q] = { [q](v, at) { v = +v; if (n === 1 && at !== undefined && typeof at !== "number") throw argType("offset", "of type number", at); if (lo !== undefined) limits(v, lo, hi); at = place(this, at, n); N.num(this, at, t, little, v); return at + n; } }[q];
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
for (const [w, k] of O.entries({ utf8: 0, latin1: 2, ascii: 3, hex: 4, base64: 5, base64url: 6, ucs2: 1, utf16le: 1 })) {
  const r = w + "Slice", q = w + "Write", named = k === 0 || k === 2 || k === 3;
  P[r] = { [r](a, b) { const n = bytes(own(this)); if (n === 0) return ""; a = index(a, 0); b = index(b, n); if (a >= b) return ""; if (b > n) throw coded(RE, "ERR_OUT_OF_RANGE", "Index out of range"); return text(this, k, a, b); } }[r];
  P[q] = named ? { [q](s, a, n) {
    own(this);
    a = a === undefined ? 0 : +a;
    if (n !== undefined) n = +n;
    const all = bytes(this), nan = a !== a;
    if (!nan && (a < 0 || a > all)) throw outside("offset");
    const at = nan ? 0 : Math.trunc(a);
    if (n === undefined) n = nan ? 0 : all - at; else { if (!nan && (n < 0 || n > all - a)) throw outside("length"); n = n > 0 ? Math.min(all - at, Math.trunc(n)) : 0; }
    if (typeof s !== "string") throw coded(TE, "ERR_INVALID_ARG_TYPE", "argument must be a string");
    return put(this, s, at, n, k);
  } }[q] : { [q](s, a, n) {
    own(this);
    if (typeof s !== "string") throw coded(TE, "ERR_INVALID_ARG_TYPE", "argument must be a string");
    const look = v => { if (v !== null && typeof v === "object" && gone(this)) throw new TE("ArrayBufferView is detached"); };
    const at = index(a, 0);
    look(a);
    if (at > bytes(this)) throw outside("offset");
    n = n === undefined ? Infinity : (a = n, n = index(n), look(a), n);
    return put(this, s, at, Math.max(0, Math.min(n, bytes(this) - at)), k);
  } }[q];
}
N.front1(P, "slice", 6, 0, Buffer.prototype); N.front1(P, "subarray", 6, 0, Buffer.prototype); N.front1(P, "toString", 6, 1, Buffer.prototype);
P.toLocaleString = P.toString;
P[Symbol.for("nodejs.util.inspect.custom")] = P.inspect;
for (const k of ["readDouble", "readFloat", "readInt16", "readInt32", "readBigInt64", "readBigUInt64", "writeDouble", "writeFloat", "writeUInt16", "writeUInt32"]) { const f = P[k + "LE"]; P[k] = k[0] === "r" ? { [k]() { return f.apply(this, arguments); } }[k] : { [k]() { return f.apply(this, arguments); } }[k]; N.define(P[k], "length", { value: f.length }); }
for (const k of ["writeUint16", "writeUint32"]) P[k] = P[k.replace("Uint", "UInt")];
for (const [k, n] of [["toString", 4], ["inspect", 2], ["writeBigInt64LE", 3], ["writeBigInt64BE", 3], ["writeBigUInt64LE", 3], ["writeBigUInt64BE", 3]]) N.define(P[k], "length", { value: n });
N.define(P.toJSON, "name", { value: "" });
{
  // the order in which bun names them
  const own = {}, late = "UintBE UintLE Uint8 Uint16 Uint16BE Uint16LE Uint32 Uint32BE Uint32LE BigUint64BE BigUint64LE".split(" ");
  const names = O.keys(P).filter(k => !k.includes("Uint")).sort().concat(...["read", "write"].map(w => late.map(k => w + k)).map(l => l.filter(k => k in P)));
  for (const k of names.concat(Symbol.for("nodejs.util.inspect.custom"))) O.defineProperty(own, k, O.getOwnPropertyDescriptor(P, k));
  delete Buffer.prototype.constructor;
  const last = O.getOwnPropertyDescriptor(own, Symbol.for("nodejs.util.inspect.custom"));
  delete own[Symbol.for("nodejs.util.inspect.custom")];
  give(Buffer.prototype, own);
  N.define(Buffer.prototype, "constructor", { value: Buffer, writable: true, configurable: true });
  N.define(Buffer.prototype, Symbol.toStringTag, { value: "Uint8Array", configurable: true });
  N.define(Buffer.prototype, Symbol.for("nodejs.util.inspect.custom"), last);
}
for (const k of ["parent", "offset"]) N.define(Buffer.prototype, k, { enumerable: false });
const constants = { MAX_LENGTH: MAX, MAX_STRING_LENGTH: LONGEST };
const look = b => { if (!isView(b) && N.bufInfo(b, 0) === undefined) throw coded(TE, "ERR_INVALID_ARG_TYPE", "First argument must be an ArrayBufferView"); if (isView(b) ? gone(b) : N.bufInfo(b, 3)) throw coded(TE, "ERR_INVALID_STATE", "Cannot validate on a detached buffer"); return N.bytesOf(b); };
const isUtf8 = { isUtf8(b) { return !N.stream(look(b), 0, false)[2]; } }.isUtf8, isAscii = { isAscii(b) { return look(b).every(x => x < 128); } }.isAscii;
const transcode = { transcode(b, from, to) {
  if (!isU8(b)) throw argType("source", "an instance of Buffer or Uint8Array", b);
  if (b.length === 0) return S.alloc(0);
  const f = from === undefined || from === null ? 0 : encId(from), t = to === undefined || to === null ? 0 : encId(to);
  if (!(f < 4 && t < 4)) throw O.assign(new Error("Unable to transcode Buffer [U_ILLEGAL_ARGUMENT_ERROR]"), { code: "U_ILLEGAL_ARGUMENT_ERROR", errno: 1 });
  const bad = () => O.assign(new Error("Unable to transcode Buffer [U_INVALID_CHAR_FOUND]"), { code: "U_INVALID_CHAR_FOUND", errno: 10 });
  if (f === 0 && t === 1 && !isUtf8(b)) throw bad();
  if (f === 1 && t === 0 && (b.length < 2 || !N.decode(b, 1, 0, b.length - b.length % 2).isWellFormed())) throw bad();
  let s = f === 1 ? N.decode(b, 1, 0, b.length - b.length % 2).toWellFormed() + (b.length % 2 && t === 1 ? "\ufffd" : "") : f === 3 && t === 1 ? N.decode(b, 2, 0, b.length) : f === 3 ? N.decode(b, 2, 0, b.length).replace(/[\x80-\xff]/g, "\ufffd") : N.decode(b, f, 0, b.length);
  if (t > 1) s = s.replace(t === 2 ? /[\ud800-\udbff][\udc00-\udfff]|[^\0-\xff]/g : /[\ud800-\udbff][\udc00-\udfff]|[^\0-\x7f]/g, "?");
  return ofText(s, NAMES[t]);
} }.transcode, NAMES = ["utf8", "utf16le", "latin1", "ascii"];
function SlowBuffer() { return S.allocUnsafeSlow(arguments[0]); }
SlowBuffer.prototype = Buffer.prototype;
O.setPrototypeOf(SlowBuffer, U8);
const resolveObjectURL = { resolveObjectURL(id) { return G.Bun && N.objectURL.find(id); } }.resolveObjectURL;
const all = { Buffer, SlowBuffer, get Blob() { return G.Blob; }, get File() { return G.File; }, get INSPECT_MAX_BYTES() { return most; }, set INSPECT_MAX_BYTES(v) { if (typeof v !== "number") throw argType("INSPECT_MAX_BYTES", "of type number", v); if (!(v >= 0)) throw range("INSPECT_MAX_BYTES", ">= 0", v); most = v; }, kMaxLength: MAX, kStringMaxLength: LONGEST, constants, atob: G.atob, btoa: G.btoa, transcode, resolveObjectURL, isAscii, isUtf8 };
N.define(all, "INSPECT_MAX_BYTES", { configurable: false });
return all;
