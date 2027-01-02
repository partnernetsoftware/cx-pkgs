// The bytes of a structured clone as JavaScriptCore writes them (version 14): bun:jsc serialize() and deserialize(), node:v8,
// and the messages between processes. Every string and every object is written once, and named by its number after that.
const { Buffer } = N.builtin("buffer"), O = Object, END = 0xffffffff, POOLED = 0xfffffffe, NAMES = 0xfffffffd, TE = TypeError;
const no = () => { throw new DOMException("The object can not be cloned.", "DataCloneError"); };
const bad = () => new TE("Unable to deserialize data.");
const ERR = ["Error", "EvalError", "RangeError", "ReferenceError", "SyntaxError", "TypeError", "URIError"];
const VIEW = ["Int8Array", "Uint8Array", "Uint8ClampedArray", "Int16Array", "Uint16Array", "Int32Array", "Uint32Array", "Float32Array", "Float64Array", "BigInt64Array", "BigUint64Array", "Float16Array"];
const KIND = ["Int8Array", "Uint8Array", "Uint8ClampedArray", "Int16Array", "Uint16Array", "Int32Array", "Uint32Array", "Float16Array", "Float32Array", "Float64Array", "BigInt64Array", "BigUint64Array"];
const indexed = k => /^(?:0|[1-9]\d{0,9})$/.test(k) && +k < END;
const head = Symbol("head");
// where an error was made: the first place of its stack
const place = e => { const m = /(?:\(|at )((?:[^\s()][^()\n]*)?):(\d+):(\d+)\)?$/m.exec(typeof e.stack === "string" ? e.stack : ""); return m ? [+m[2], +m[3], m[1]] : [1, 1, null]; };
// at: how many bytes to leave free in front
function serialize(v, at = 0) {
  let b = Buffer.allocUnsafe(256), n = at;
  const strings = new Map(), objects = new Map();
  const room = k => { if (n + k > b.length) { const c = Buffer.allocUnsafe(Math.max(b.length * 2, n + k)); c.set(b.subarray(0, n)); b = c; } };
  const u8 = x => { room(1); b[n++] = x; }, u32 = x => { room(4); n = b.writeUInt32LE(x >>> 0, n); }, f64 = x => { room(8); n = b.writeDoubleLE(x, n); }, u64 = x => { u32(x % 4294967296); u32(Math.floor(x / 4294967296)); };
  const nth = (i, of) => { if (of <= 255) u8(i); else if (of <= 65535) { room(2); n = b.writeUInt16LE(i, n); } else u32(i); };
  const text = s => {
    if (s === "") return u32(0x80000000);
    const i = strings.get(s);
    if (i !== undefined) { u32(POOLED); return nth(i, strings.size); }
    strings.set(s, strings.size);
    if (/[^\0-\xff]/.test(s)) { u32(s.length); room(s.length * 2); n += b.write(s, n, "utf16le"); } else { u32((s.length | 0x80000000) >>> 0); room(s.length); n += b.write(s, n, "latin1"); }
  };
  const maybe = s => { if (typeof s !== "string") return u32(1); u32(0); text(s); };
  const raw = x => { room(x.length); b.set(x, n); n += x.length; }, plain = s => { const x = Buffer.from(s); u32(x.length); raw(x); };
  const big = x => { const neg = x < 0n, d = []; if (neg) x = -x; while (x) { d.push(x & 0xffffffffffffffffn); x >>= 64n; } u8(+neg); u32(d.length); for (const q of d) { u32(Number(q & 0xffffffffn)); u32(Number(q >> 32n)); } };
  const mark = o => objects.set(o, objects.size);
  const number = x => { if (Object.is(x, 0)) u8(6); else if (x === 1) u8(7); else if ((x | 0) === x && !Object.is(x, -0)) { u8(5); u32(x); } else { u8(10); f64(x); } };
  const members = o => { for (const k of O.keys(o)) { const x = o[k]; text(k); go(x); } u32(END); };
  const buffer = o => { mark(o); const x = new Uint8Array(o); if (o.resizable || o.growable) { u8(0x36); u64(o.byteLength); u64(o.maxByteLength); } else { u8(21); u64(o.byteLength); } raw(x); };
  const go = v => {
    switch (typeof v) {
      case "undefined": return u8(3);
      case "boolean": return u8(v ? 9 : 8);
      case "number": return number(v);
      case "string": if (v === "") return u8(17); u8(16); return text(v);
      case "bigint": u8(0x2f); return big(v);
      case "object": break;
      default: no();
    }
    if (v === null) return u8(4);
    const was = objects.get(v);
    if (was !== undefined) { u8(19); return nth(was, objects.size); }
    const c = N.cls(v);
    if (c === 1) {
      mark(v); u8(1); u32(v.length);
      let names = null;
      for (const k of O.keys(v)) if (indexed(k)) { u32(+k); go(v[k]); } else (names ??= []).push(k);
      if (names) { u32(NAMES); for (const k of names) { text(k); go(v[k]); } }
      return u32(END);
    }
    if (N.proxied(v, 0) !== undefined || N.cloneKey?.(v) || v instanceof MessagePort || N.uncloneable?.(v)) no();
    if (v instanceof Blob) {
      const x = v[N.stored](), file = v instanceof File;
      mark(v); u8(0xfe); u8(4); u64(0); plain(v.type); u8(+(v.type !== "")); u8(1); u32(x.length); raw(x); u32(0); u8(+file); f64(file ? v.lastModified : 0);
      if (file) plain(v.name);
      return;
    }
    if (v instanceof DOMException) { mark(v); u8(0x33); text(v.message); return text(v.name); }
    switch (c) {
      case 8: mark(v); u8(11); return f64(v.getTime());
      case 15: mark(v); u8(18); text(v.source); return text(v.flags);
      case 9: { mark(v); u8(30); for (const [k, x] of [...v]) { go(k); go(x); } u8(31); return members(v); }
      case 10: { mark(v); u8(29); for (const k of [...v]) go(k); u8(32); return members(v); }
      case 4: mark(v); return u8(N.prim(v) ? 24 : 25);
      case 5: mark(v); u8(28); return f64(N.prim(v));
      case 6: { const s = N.prim(v); mark(v); if (s === "") return u8(27); u8(26); return text(s); }
      case 3: {
        const [l, col, file] = v[head] ?? place(v);
        mark(v); u8(0x37); u8(Math.max(0, ERR.indexOf(ERR.find(k => O.prototype.isPrototypeOf.call(G[k].prototype, v) && k !== "Error")))); maybe(O.hasOwn(v, "message") ? String(v.message) : null);
        u32(l); u32(col); maybe(file); return maybe(typeof v.stack === "string" ? v.stack : null);
      }
      case 19: return buffer(v);
      case 20: case 21: {
        const i = N.viewInfo(v, 0), o = N.viewInfo(v, 1), j = objects.get(o);
        u8(22); u8(i < 0 ? 0 : 1 + VIEW.indexOf(KIND[i])); u64(N.viewInfo(v, 2));
        if (N.viewInfo(v, 5)) { u32(END); u32(END); } else u64(N.viewInfo(v, 3));
        if (j !== undefined) { u8(19); nth(j, objects.size); } else buffer(o);
        return mark(v);
      }
    }
    if (typeof BigInt.prototype.valueOf === "function" && O.prototype.toString.call(v) === "[object BigInt]") { let x; try { x = BigInt.prototype.valueOf.call(v); } catch { no(); } mark(v); u8(0x30); return big(x); }
    if (c !== 0) no();
    mark(v); u8(2); members(v);
  };
  u32(14);
  go(v);
  return b.subarray(0, n);
}
// foreign: from another program, which has no blobs to give
function deserialize(b, foreign) {
  const strings = [], objects = [];
  let n = 0;
  if (b.length === 0) return null;
  const need = k => { if (n + k > b.length) throw bad(); };
  const u8 = () => { need(1); return b[n++]; }, u32 = () => { need(4); n += 4; return b.readUInt32LE(n - 4); }, f64 = () => { need(8); n += 8; return b.readDoubleLE(n - 8); }, u64 = () => { const l = u32(); return l + u32() * 4294967296; };
  const nth = of => { if (of <= 255) return u8(); if (of <= 65535) { need(2); n += 2; return b.readUInt16LE(n - 2); } return u32(); };
  const text = (k = u32()) => {
    if (k === POOLED) { const s = strings[nth(strings.length)]; if (s === undefined) throw bad(); return s; }
    const one = k >= 0x80000000, l = one ? k - 0x80000000 : k, w = one ? l : l * 2;
    if (!l) return "";
    need(w);
    const s = b.toString(one ? "latin1" : "utf16le", n, n + w);
    n += w;
    strings.push(s);
    return s;
  };
  const maybe = () => u32() ? undefined : text(), take = k => { need(k); n += k; return b.subarray(n - k, n); }, plain = () => take(u32()).toString();
  const big = () => { const neg = u8(), k = u32(); let x = 0n; need(k * 8); for (let i = 0; i < k; i++) x |= (BigInt(u32()) | BigInt(u32()) << 32n) << BigInt(64 * i); return neg ? -x : x; };
  const keep = o => { objects.push(o); return o; };
  const put = (o, k, v) => { if (k === "__proto__") O.defineProperty(o, k, { value: v, writable: true, enumerable: true, configurable: true }); else o[k] = v; };
  const members = o => { for (let k; (k = u32()) !== END;) put(o, text(k), go(u8())); return o; };
  const bytes = (len, max) => { const x = take(len), o = max === undefined ? new ArrayBuffer(len) : new ArrayBuffer(len, { maxByteLength: max }); new Uint8Array(o).set(x); return keep(o); };
  const go = t => {
    switch (t) {
      case 1: {
        const len = u32(), a = keep([]);
        a.length = len;
        for (let k; (k = u32()) !== END;) { if (k === NAMES) return members(a); a[k] = go(u8()); }
        return a;
      }
      case 2: return members(keep({}));
      case 3: return undefined; case 4: return null; case 5: return u32() | 0; case 6: return 0; case 7: return 1; case 8: return false; case 9: return true; case 10: return f64();
      case 11: return keep(new Date(f64()));
      case 16: return text(); case 17: return "";
      case 18: { const s = text(); return keep(new RegExp(s, text())); }
      case 19: { const o = objects[nth(objects.length)]; if (o === undefined) throw bad(); return o; }
      case 21: return bytes(u64());
      case 0x36: { const l = u64(); return bytes(l, u64()); }
      case 22: {
        const i = u8(), at = u64(), l = u32(), h = u32(), len = l === END && h === END ? undefined : l + h * 4294967296, o = go(u8());
        if (i > VIEW.length || N.bufInfo(o, 0) === undefined) throw bad();
        if (!i) return keep(new DataView(o, at, len));
        const C = G[VIEW[i - 1]], w = C.BYTES_PER_ELEMENT;
        if (at % w || len !== undefined && (len % w || at + len > o.byteLength)) throw bad();
        return keep(len === undefined ? new C(o, at) : new C(o, at, len / w));
      }
      case 24: return keep(Object(true)); case 25: return keep(Object(false)); case 26: return keep(Object(text())); case 27: return keep(Object("")); case 28: return keep(Object(f64()));
      case 29: { const s = keep(new Set()); for (let k; (k = u8()) !== 32;) s.add(go(k)); return members(s); }
      case 30: { const m = keep(new Map()); for (let k; (k = u8()) !== 31;) { const x = go(k); m.set(x, go(u8())); } return members(m); }
      case 0x2f: return big(); case 0x30: return keep(Object(big()));
      case 0x33: { const m = text(); return keep(new DOMException(m, text())); }
      case 0x37: {
        const k = u8(), m = maybe(), l = u32(), c = u32(), f = maybe(), s = maybe();
        if (k >= ERR.length) throw bad();
        const e = keep(m === undefined ? new G[ERR[k]]() : new G[ERR[k]](m));
        N.define(e, "stack", { value: s, writable: true, configurable: true });
        N.define(e, head, { value: [l, c, f] });
        return e;
      }
      case 0xfe: {
        if (foreign || u8() > 4) throw bad();
        const at = u64(), type = plain();
        u8();
        if (u8() !== 1) throw bad();
        const x = take(u32()).slice();
        u32();
        const file = u8(), when = f64(), p = at ? x.subarray(at) : x;
        return keep(file ? new File([p], plain(), { type, lastModified: when }) : new Blob([p], { type }));
      }
    }
    throw bad();
  };
  if (u32() > 14) throw bad();
  return go(u8());
}
// what bun:jsc shows
function outer(v, o) { const b = serialize(v); if (o?.binaryType === "nodebuffer") return Buffer.from(b); const s = new SharedArrayBuffer(b.length); new Uint8Array(s).set(b); return s; }
function inner(v) { if (N.bufInfo(v, 0) === undefined && N.viewInfo(v, 0) === undefined) throw new TE("First argument must be an ArrayBuffer"); const u = N.bytesOf(v); return deserialize(Buffer.from(u.buffer, u.byteOffset, u.length)); }
return { serialize, deserialize, jsc: { serialize: { serialize(v) { return outer(v, arguments[1]); } }.serialize, deserialize: { deserialize(v) { return inner(v); } }.deserialize } };
