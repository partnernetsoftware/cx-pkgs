// The native handles of node:zlib and Bun.gzipSync and its relatives, over bun/jszip.cx. The rules and the messages
// follow src/runtime/node/node_zlib_binding.rs and zlib/NativeZlib.rs.
const Z = N.zip, U = undefined, TE = TypeError, E = (...a) => N.codeError(...a), later = G.setImmediate;
const coded = (C, code, m) => { const e = new C(m); e.code = code; return e; };
const int = (v, name) => { N.natives["node_validators.bind.ts:validateInteger"](v, name, -2147483648, 2147483647); return v; };
const view = v => v instanceof ArrayBuffer || v instanceof SharedArrayBuffer || ArrayBuffer.isView(v);
const CODES = { "-2": "Z_STREAM_ERROR", "-3": "Z_DATA_ERROR", "-4": "Z_MEM_ERROR", "-5": "Z_BUF_ERROR", 2: "Z_NEED_DICT" };
const fail = (rc, text) => ({ msg: text, err: rc, code: CODES[rc] });
const room = new Float64Array(2);
const DEFLATE = 1, INFLATE = 2, GZIP = 3, GUNZIP = 4, DEFLATERAW = 5, INFLATERAW = 6, UNZIP = 7;
const WRAP = [0, 1, 1, 2, 2, 0, 0, 3], encodes = m => m === DEFLATE || m === GZIP || m === DEFLATERAW;
const bytes = v => ArrayBuffer.isView(v) ? new Uint8Array(v.buffer, v.byteOffset, v.byteLength) : new Uint8Array(v);

class NativeZlib {
  #mode; #first; #h = 0; #dict; #busy = false; #pending = false; #closed = false; #result; #cb; #ctx; #onerror; #ids = 0;
  constructor(mode) { mode = int(mode, "mode"); if (mode < 1 || mode > 7) throw E("ERR_OUT_OF_RANGE", "mode", ">= 1 and <= 7", mode); this.#mode = this.#first = mode; }
  get onerror() { return this.#onerror; }
  set onerror(f) { if (typeof f === "function") this.#onerror = f; }
  #idle() {
    if (this.#busy) throw coded(Error, "ERR_INVALID_STATE", "Invalid state: Write already in progress");
    if (this.#closed) throw coded(Error, "ERR_INVALID_STATE", "Invalid state: zlib binding closed");
    if (this.#pending) throw coded(Error, "ERR_INVALID_STATE", "Invalid state: Pending close");
  }
  init(bits, level, mem, strategy, result, cb, dict) {
    bits = int(bits, "windowBits"); level = int(level, "level"); mem = int(mem, "memLevel"); strategy = int(strategy, "strategy");
    this.#idle();
    if (!(result instanceof Uint32Array)) throw E("ERR_INVALID_ARG_TYPE", "writeResult", "Uint32Array", result);
    if (result.length < 2) throw coded(TE, "ERR_INVALID_ARG_VALUE", "writeResult must be a Uint32Array with at least 2 elements");
    if (typeof cb !== "function") throw E("ERR_INVALID_ARG_TYPE", "writeCallback", "function", cb);
    if (dict !== U && !view(dict)) throw E("ERR_INVALID_ARG_TYPE", "dictionary", "Buffer, TypedArray, or DataView", dict);
    this.#result = result; this.#cb = cb; this.#ctx = N.context();
    this.#drop();
    this.#mode = this.#first;
    this.#ids = 0;
    this.#dict = dict === U || !dict.byteLength ? U : bytes(dict).slice();
    this.#h = Z.open(+encodes(this.#mode), WRAP[this.#mode], bits, level, mem, strategy);
    if (!this.#h) this.close(); else this.#useDict();
  }
  #useDict() { if (this.#dict && (this.#mode === DEFLATE || this.#mode === DEFLATERAW || this.#mode === INFLATERAW) && Z.dict(this.#h, this.#dict) < 0) return fail(-2, "Failed to set dictionary"); }
  #drop() { if (this.#h) Z.free(this.#h); this.#h = 0; }
  params(level, strategy) {
    level = int(level, "level"); strategy = int(strategy, "strategy");
    this.#idle();
    if (this.#mode !== DEFLATE && this.#mode !== DEFLATERAW) return;
    if (!this.#h || Z.params(this.#h, level, strategy) < 0) this.#error(fail(-2, "Failed to set parameters"));
  }
  #check(flush, input, at, n, out, to, cap, now) {
    if (flush === U) throw coded(TE, "ERR_INVALID_ARG_VALUE", "flush value is required");
    flush >>>= 0;
    if (flush > 5) throw coded(TE, "ERR_INVALID_ARG_VALUE", "Invalid flush value");
    if (input === null) at = n = 0;
    else {
      if (!view(input)) throw coded(TE, "ERR_INVALID_ARG_TYPE", 'The "in" argument must be a TypedArray or DataView');
      if (!now && (input.buffer ?? input).resizable) throw coded(TE, "ERR_INVALID_ARG_VALUE", 'The "in" argument must not be backed by a resizable ArrayBuffer');
      at = Math.max(0, Math.trunc(at) || 0); n = Math.max(0, Math.trunc(n) || 0);
      if (input.byteLength < at + n) throw coded(RangeError, "ERR_OUT_OF_RANGE", `in_off + in_len (${at + n}) exceeds input buffer length (${input.byteLength})`);
    }
    if (!view(out)) throw coded(TE, "ERR_INVALID_ARG_TYPE", 'The "out" argument must be a TypedArray or DataView');
    to = Math.max(0, Math.trunc(to) || 0); cap = Math.max(0, Math.trunc(cap) || 0);
    if (cap > 4294967295) throw coded(RangeError, "ERR_OUT_OF_RANGE", "out_len must be <= 4294967295");
    if (out.byteLength < to + cap) throw coded(RangeError, "ERR_OUT_OF_RANGE", `out_off + out_len (${to + cap}) exceeds output buffer length (${out.byteLength})`);
    if (!now && (out.buffer ?? out).resizable) throw coded(TE, "ERR_INVALID_ARG_VALUE", 'The "out" argument must not be backed by a resizable ArrayBuffer or a WebAssembly.Memory');
    if (now && input !== null && n && cap && (input.buffer ?? input) === (out.buffer ?? out)) {
      const a = (input.byteOffset ?? 0) + at, b = (out.byteOffset ?? 0) + to;
      if (a < b + cap && b < a + n) throw coded(TE, "ERR_INVALID_ARG_VALUE", 'The "in" and "out" ranges must not overlap');
    }
    this.#idle();
    return [flush, input === null ? new Uint8Array(0) : bytes(input), at, n, bytes(out), to, cap];
  }
  // one write: the error, or nothing with the room and the input that are left in `room`
  #work(flush, input, at, n, out, to, cap) {
    if (this.#mode === UNZIP && n) {    // the first two bytes tell which it is
      let i = at;
      if (this.#ids === 0) { if (input[i++] === 31) this.#ids = 1; else this.#mode = INFLATE; }
      if (this.#mode === UNZIP && i < at + n) this.#mode = input[i] === 139 ? GUNZIP : INFLATE;
    }
    if (!this.#h) return fail(-2, "Zlib error");
    const dec = !encodes(this.#mode);
    let given = this.#mode !== INFLATERAW;
    for (;;) {
      const rc = Z.step(this.#h, flush, input, at, n, out, to, cap, room);
      if (rc < 0) return fail(rc, Z.msg(this.#h) ?? "Zlib error");
      if (!dec) return;
      const took = n - room[1], made = cap - room[0];
      at += took; n -= took; to += made; cap -= made;
      if (rc === 2) {
        if (!this.#dict) return fail(2, "Missing dictionary");
        if (!given || Z.dict(this.#h, this.#dict) < 0) return fail(2, "Bad dictionary");
      } else if (rc === 1) {
        if (this.#mode !== GUNZIP || !n || !input[at]) return;
        Z.reset(this.#h);
        given = false;
      } else if (flush === 4 && cap) return fail(-5, "unexpected end of file");
      else return;
    }
  }
  #store() { const r = this.#result; if (r.length >= 2) { r[0] = room[0]; r[1] = Math.min(room[1], 4294967295); } }
  #error(e) { const f = this.#onerror; if (f) f.call(this, e.msg, e.err, e.code); if (this.#pending) this.close(); }
  write(flush, input, at, n, out, to, cap) {
    const a = this.#check(flush, input, at, n, out, to, cap, false);
    this.#busy = true;
    later(() => {
      let bad;
      if (!this.#pending) bad = this.#work(...a);
      this.#busy = false;
      if (this.#pending) { this.close(); return; }
      if (bad) { this.#error(bad); return; }
      this.#store();
      const old = N.context();
      N.context(this.#ctx);
      try { this.#cb.call(this); } finally { N.context(old); }
    });
  }
  writeSync(flush, input, at, n, out, to, cap) {
    const a = this.#check(flush, input, at, n, out, to, cap, true), bad = this.#work(...a);
    if (bad) { this.#error(bad); return; }
    this.#store();
    return room[1] > 4294967295 ? room[1] - 4294967295 : U;
  }
  writeAll(input, max, cb) { if (typeof cb !== "function") throw E("ERR_INVALID_ARG_TYPE", "callback", "function", cb); this.#idle(); return false; }
  writeAllSync() { this.#idle(); return U; }
  reset() {
    if (this.#closed) return;
    if (this.#busy) throw new Error("Cannot reset zlib stream while a write is in progress");
    if (!this.#h) { this.#error(fail(-2, "Failed to reset stream")); return; }
    Z.reset(this.#h);
    const bad = this.#useDict();
    if (bad) this.#error(bad);
  }
  close() {
    if (this.#busy) { this.#pending = true; return; }
    this.#pending = false;
    this.#closed = true;
    this.#drop();
  }
}

// ---- Bun.gzipSync, gunzipSync, deflateSync, inflateSync
const source = v => { if (typeof v === "string") return N.bytesOf(G.Buffer.from(v)); if (!view(v)) throw coded(TE, "ERR_INVALID_ARG_TYPE", "data must be a string, ArrayBuffer or ArrayBufferView"); return bytes(v); };
const libs = o => { const l = o?.library; if (l !== U && l !== "zlib" && l !== "libdeflate") throw coded(TE, "ERR_INVALID_ARG_TYPE", "Expected library to be one of 'zlib' or 'libdeflate'"); return l; };
const all = (h, input, more) => {    // everything at once; `more`: an archive can have several members
  const parts = [];
  let at = 0, size = Math.max(1024, input.length), total = 0;
  try {
    for (;;) {
      const out = new Uint8Array(size), rc = Z.step(h, 4, input, at, input.length - at, out, 0, size, room), n = size - room[0];
      if (rc < 0 || rc === 2) throw new Error(Z.msg(h) ?? "Zlib returned an error");
      at = input.length - room[1];
      if (n) { parts.push(n === size ? out : out.subarray(0, n)); total += n; }
      if (rc === 1) { if (more && at < input.length && input[at] === 31) { Z.reset(h); continue; } break; }
      if (n < size) throw new Error("Zlib returned an error");
      size = Math.min(size * 2, 16777216);
    }
  } finally { Z.free(h); }
  const r = new Uint8Array(total);
  let to = 0;
  for (const p of parts) { r.set(p, to); to += p.length; }
  return r;
};
const window = (bits, wrap) => bits === U ? [wrap, 15] : bits < 0 ? [0, -bits] : bits > 15 ? bits > 31 ? [3, bits - 32] : [2, bits - 16] : [1, bits];
const pack = wrap => (v, o) => {
  const d = source(v), lib = libs(o);
  const level = o?.level ?? 6, h = Z.open(1, wrap, wrap ? 15 : Math.abs(o?.windowBits ?? 15), level, o?.memLevel ?? 8, o?.strategy ?? 0);
  if (!h) throw new Error("Zlib error: Invalid argument");
  const r = all(h, d);
  if (wrap && lib === "libdeflate") r[9] = 255;
  return r;
};
const unpack = wrap => (v, o) => {
  const d = source(v);
  libs(o);
  const [w, bits] = window(o?.windowBits, wrap), h = Z.open(0, w, bits, 0, 0, 0);
  if (!h) throw new Error("Zlib error: Invalid argument");
  return all(h, d, w === 2);
};
const bun = { gzipSync: pack(2), deflateSync: pack(0), gunzipSync: unpack(2), inflateSync: unpack(0) };
for (const k of Object.keys(bun)) N.named(k, bun[k]);
const crc32 = (data, value = 0) => {
  if (typeof data !== "string" && !ArrayBuffer.isView(data)) throw E("ERR_INVALID_ARG_TYPE", "data", ["Buffer", "TypedArray", "DataView", "string"], data);
  N.natives["node_validators.bind.ts:validateUint32"](value, "value");
  return N.hash.crc32(typeof data === "string" ? N.bytesOf(G.Buffer.from(data)) : bytes(data), value);
};
// ---- CompressionStream and DecompressionStream: a transform around a stream of node:zlib
const KINDS = { gzip: ["createGzip", "createGunzip"], deflate: ["createDeflate", "createInflate"], "deflate-raw": ["createDeflateRaw", "createInflateRaw"], brotli: ["createBrotliCompress", "createBrotliDecompress"], zstd: ["createZstdCompress", "createZstdDecompress"] };
const through = (k, format) => {
  const t = KINDS[format = String(format)];
  if (!t) throw E("ERR_INVALID_ARG_VALUE", "format", format, "must be one of: " + "deflate, deflate-raw, gzip, brotli, zstd");
  const z = N.builtin("zlib")[t[k]]();
  let out, bad, wake;
  return new G.TransformStream({
    start(c) { out = c; z.on("data", d => c.enqueue(new Uint8Array(d))); z.on("error", e => { bad = new TE(t[k].slice(6).replace(/^(Gunzip|InflateRaw|Inflate)$/, "inflate").replace(/^(Gzip|DeflateRaw|Deflate)$/, "deflate") + " failed"); c.error(bad); wake?.(); }); },
    transform(v) {
      if (!view(v)) { const e = E("ERR_INVALID_ARG_TYPE", "chunk", ["Buffer", "TypedArray", "DataView"], v); z.destroy(); throw e; }
      return new Promise((ok, no) => { wake = () => bad ? no(bad) : ok(); z.write(bytes(v), () => wake()); });
    },
    flush() { return new Promise((ok, no) => { wake = () => bad ? no(bad) : ok(); z.once("end", () => wake()); z.end(); }); },
  });
};
const pair = (name, k) => {
  const C = { [name]: class { #t; constructor(format) { this.#t = through(k, format); } get readable() { return this.#t.readable; } get writable() { return this.#t.writable; } } }[name];
  N.define(C.prototype, Symbol.toStringTag, { value: name, configurable: true });
  for (const p of ["readable", "writable"]) N.define(C.prototype, p, { ...Object.getOwnPropertyDescriptor(C.prototype, p), enumerable: true });
  return C;
};
return { NativeZlib, crc32, bun, CompressionStream: pair("CompressionStream", 0), DecompressionStream: pair("DecompressionStream", 1) };
