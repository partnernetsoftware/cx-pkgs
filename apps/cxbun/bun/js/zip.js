// The native handles of node:zlib and Bun.gzipSync and its relatives, over bun/jszip.cx. The rules and the messages
// follow src/runtime/node/node_zlib_binding.rs and zlib/NativeZlib.rs.
const Z = N.zip, U = undefined, TE = TypeError, E = (...a) => N.codeError(...a), later = G.setImmediate;
const coded = N.coded;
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

// ---- the handles of Brotli and Zstandard over bun/jsbrotli.cx and bun/jszstd.cx: the rules of NativeBrotli.rs and
// NativeZstd.rs. K is the codec: its modes, its kinds of flush, and what init, a write and reset do with the state.
const BR = N.brotli, ZS = N.zstd;
const BROTLI = { "-1": "FORMAT_EXUBERANT_NIBBLE", "-2": "FORMAT_RESERVED", "-3": "FORMAT_EXUBERANT_META_NIBBLE", "-4": "FORMAT_SIMPLE_HUFFMAN_ALPHABET", "-5": "FORMAT_SIMPLE_HUFFMAN_SAME",
  "-6": "FORMAT_CL_SPACE", "-7": "FORMAT_HUFFMAN_SPACE", "-8": "FORMAT_CONTEXT_MAP_REPEAT", "-9": "FORMAT_BLOCK_LENGTH_1", "-10": "FORMAT_BLOCK_LENGTH_2", "-11": "FORMAT_TRANSFORM",
  "-12": "FORMAT_DICTIONARY", "-13": "FORMAT_WINDOW_BITS", "-14": "FORMAT_PADDING_1", "-15": "FORMAT_PADDING_2", "-16": "FORMAT_DISTANCE", "-17": "FORMAT_BLOCK_SWITCH",
  "-18": "COMPOUND_DICTIONARY", "-19": "DICTIONARY_NOT_SET", "-22": "ALLOC_TREE_GROUPS", "-25": "ALLOC_CONTEXT_MAP", "-26": "ALLOC_RING_BUFFER_1", "-27": "ALLOC_RING_BUFFER_2", "-31": "UNREACHABLE" };
const ZSTD = { 1: ["GENERIC", "Error (generic)"], 10: ["prefix_unknown", "Unknown frame descriptor"], 14: ["frameParameter_unsupported", "Unsupported frame parameter"],
  16: ["frameParameter_windowTooLarge", "Frame requires too much memory for decoding"], 20: ["corruption_detected", "Data corruption detected"],
  22: ["checksum_wrong", "Restored data doesn't match checksum"], 24: ["literals_headerWrong", "Header of Literals' block doesn't respect format specification"],
  30: ["dictionary_corrupted", "Dictionary is corrupted"], 32: ["dictionary_wrong", "Dictionary mismatch"], 40: ["parameter_unsupported", "Unsupported parameter"],
  42: ["parameter_outOfBound", "Parameter is out of bound"], 60: ["stage_wrong", "Operation not authorized at current processing stage"],
  64: ["memory_allocation", "Allocation error : not enough memory"], 70: ["dstSize_tooSmall", "Destination buffer is too small"], 72: ["srcSize_wrong", "Src size is incorrect"],
  80: ["noForwardProgress_destFull", "Operation made no progress over multiple calls, due to output buffer being full"],
  82: ["noForwardProgress_inputEmpty", "Operation made no progress over multiple calls, due to input being empty"] };
const zfail = rc => rc === 1000 ? fail(-5, "unexpected end of file") : { msg: (ZSTD[rc] ?? ZSTD[1])[1], err: rc, code: "ZSTD_error_" + (ZSTD[rc] ?? ZSTD[1])[0] };
const u32 = (v, name) => { if (!(v instanceof Uint32Array)) throw E("ERR_INVALID_ARG_TYPE", name, "Uint32Array", v); };
const fn = (v, name) => { if (typeof v !== "function") throw E("ERR_INVALID_ARG_TYPE", name, "function", v); };
const dictOf = d => { if (d !== U && !view(d)) throw E("ERR_INVALID_ARG_TYPE", "dictionary", "Buffer, TypedArray, or DataView", d); return d === U || !d.byteLength ? U : bytes(d); };
const brotli = {
  lo: 8, hi: 9, flush: 3,
  make: mode => ({ enc: mode === 9, h: null, ok: false, need: false, bad: 0 }),
  init(st, [params, result, cb, dict], env) {
    env.idle();
    u32(result, "writeResult");
    if (result.length < 2) throw coded(TE, "ERR_INVALID_ARG_VALUE", "writeResult must be a Uint32Array with at least 2 elements");
    fn(cb, "writeCallback");
    u32(params, "params");
    dict = dictOf(dict);
    env.set(result, cb);
    st.h = BR.open(st.enc);
    st.need = false;
    if (dict && !BR.dict(st.h, dict)) { st.h = null; env.error({ msg: st.enc ? "Failed to prepare brotli dictionary" : "Failed to attach brotli dictionary", err: -1, code: "ERR_ZLIB_DICTIONARY_LOAD_FAILED" }); return false; }
    for (let i = 0; i < params.length; i++) if (params[i] !== 4294967295 && !BR.param(st.h, i, params[i])) { env.close(); return false; }
    return true;
  },
  work(st, flush, input, at, n, out, to, cap) {
    room[0] = cap; room[1] = n;
    if (st.enc) return st.h && BR.step(st.h, flush, input, at, n, out, to, cap, room) === 1 ? U : { msg: "Compression failed", err: -1, code: "ERR_BROTLI_COMPRESSION_FAILED" };
    if (st.h) { const rc = BR.step(st.h, flush, input, at, n, out, to, cap, room); st.need = rc === 2; if (rc < 0) st.bad = rc; }
    if (st.bad) return { msg: "Decompression failed", err: st.bad, code: "ERR__ERROR_" + (BROTLI[st.bad] ?? "UNREACHABLE") };
    if (flush === 2 && st.need) return fail(-5, "unexpected end of file");
  },
  reset(st) { st.h = BR.open(st.enc); st.need = false; },    // as in Node: the dictionary and the parameters are gone
};
const zstd = {
  lo: 10, hi: 11, flush: 2,
  make: mode => ({ enc: mode === 10, h: null }),
  init(st, [params, pledged, result, cb, dict], env) {
    env.idle();
    u32(result, "writeState");
    if (result.length < 2) throw coded(TE, "ERR_INVALID_ARG_VALUE", "writeState must be a Uint32Array with at least 2 elements");
    fn(cb, "processCallback");
    env.set(result, cb);
    if (pledged !== U) {
      if (typeof pledged !== "number") throw coded(TE, "ERR_INVALID_ARG_TYPE", "pledgedSrcSize must be a number");
      if (!Number.isInteger(pledged) || Math.abs(pledged) > Number.MAX_SAFE_INTEGER) throw coded(RangeError, "ERR_OUT_OF_RANGE", "pledgedSrcSize must be a safe integer");
      if (pledged < 0) throw coded(RangeError, "ERR_OUT_OF_RANGE", "pledgedSrcSize must be non-negative");
    }
    dict = dictOf(dict);
    const bad = m => { st.h = null; env.close(); throw coded(Error, "ERR_ZLIB_INITIALIZATION_FAILED", m); };
    st.h = ZS.open(st.enc);
    if (dict && ZS.dict(st.h, dict)) bad("Failed to load zstd dictionary");
    if (st.enc && ZS.pledge(st.h, pledged ?? -1)) bad("Could not set pledged src size");
    u32(params, "initParamsArray");
    for (let i = 0; i < params.length; i++) if (params[i] !== 4294967295 && ZS.param(st.h, i, params[i])) bad("Setting parameter failed");
  },
  work(st, flush, input, at, n, out, to, cap) {
    room[0] = cap; room[1] = n;
    const rc = st.h ? ZS.step(st.h, flush, input, at, n, out, to, cap, room) : 0;
    if (rc) return zfail(rc);
  },
  reset(st) {
    if (st.h && ZS.reset(st.h)) return { msg: "Cannot reset a zstd stream with an incomplete frame; end the frame or discard the output produced so far", err: 60, code: "ERR_ZLIB_INCOMPLETE_FRAME" };
  },
};
const coder = (name, K) => ({ [name]: class {
  #st; #busy = false; #pending = false; #closed = false; #result; #cb; #ctx; #onerror;
  constructor(mode) { mode = int(mode, "mode"); if (mode < K.lo || mode > K.hi) throw E("ERR_OUT_OF_RANGE", "mode", `>= ${K.lo} and <= ${K.hi}`, mode); this.#st = K.make(mode); }
  get onerror() { return this.#onerror; }
  set onerror(f) { if (typeof f === "function") this.#onerror = f; }
  #idle() {
    if (this.#busy) throw coded(Error, "ERR_INVALID_STATE", "Write already in progress");
    if (this.#closed) throw coded(Error, "ERR_INVALID_STATE", "zlib binding closed");
    if (this.#pending) throw coded(Error, "ERR_INVALID_STATE", "Pending close");
  }
  init(...a) {
    return K.init(this.#st, a, { idle: () => this.#idle(), set: (result, cb) => { this.#result = result; this.#cb = cb; this.#ctx = N.context(); }, error: e => this.#error(e), close: () => this.close() });
  }
  params() {}
  #check(flush, input, at, n, out, to, cap, now) {
    if (flush === U) throw coded(TE, "ERR_INVALID_ARG_VALUE", "flush value is required");
    flush >>>= 0;
    if (flush > K.flush) throw coded(TE, "ERR_INVALID_ARG_VALUE", "Invalid flush value");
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
    if (input !== null && n && cap && (input.buffer ?? input) === (out.buffer ?? out)) {
      const a = (input.byteOffset ?? 0) + at, b = (out.byteOffset ?? 0) + to;
      if (a < b + cap && b < a + n) throw coded(TE, "ERR_INVALID_ARG_VALUE", 'The "in" and "out" ranges must not overlap');
    }
    this.#idle();
    return [flush, input === null ? new Uint8Array(0) : bytes(input), at, n, bytes(out), to, cap];
  }
  #store() { const r = this.#result; if (r && r.length >= 2) { r[0] = room[0]; r[1] = Math.min(room[1], 4294967295); } }
  #error(e) { const f = this.#onerror; if (f) f.call(this, e.msg, e.err, e.code); if (this.#pending) this.close(); }
  write(flush, input, at, n, out, to, cap) {
    const a = this.#check(flush, input, at, n, out, to, cap, false);
    this.#busy = true;
    later(() => {
      const bad = K.work(this.#st, ...a);    // also when a close waits: its error is still told
      this.#busy = false;
      if (bad) { this.#error(bad); if (this.#pending) this.close(); return; }
      if (this.#pending) { this.close(); return; }
      this.#store();
      const old = N.context();
      N.context(this.#ctx);
      try { this.#cb?.call(this); } finally { N.context(old); }
    });
  }
  writeSync(flush, input, at, n, out, to, cap) {
    const a = this.#check(flush, input, at, n, out, to, cap, true), bad = K.work(this.#st, ...a);
    if (bad) { this.#error(bad); return; }
    this.#store();
    return room[1] > 4294967295 ? room[1] - 4294967295 : U;
  }
  writeAll(input, max, cb) { if (typeof cb !== "function") throw E("ERR_INVALID_ARG_TYPE", "callback", "function", cb); this.#idle(); return false; }
  writeAllSync() { this.#idle(); return U; }
  reset() {
    if (this.#closed) return;
    if (this.#busy) throw new Error("Cannot reset zlib stream while a write is in progress");
    const bad = K.reset(this.#st);
    if (bad) this.#error(bad);
  }
  close() {
    if (this.#busy) { this.#pending = true; return; }
    this.#pending = false;
    this.#closed = true;
    this.#st.h = null;
  }
} })[name];
const NativeBrotli = coder("NativeBrotli", brotli), NativeZstd = coder("NativeZstd", zstd);

// ---- Bun.gzipSync, gunzipSync, deflateSync, inflateSync
const source = v => { if (typeof v === "string" || v instanceof String) return N.bytesOf(G.Buffer.from(String(v))); if (!view(v)) throw coded(TE, "ERR_INVALID_ARG_TYPE", "data must be a string, ArrayBuffer or ArrayBufferView"); return bytes(v); };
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
  const level = whole(o?.level, 6), bits = whole(o?.windowBits, 15), mem = whole(o?.memLevel, 8), h = Z.open(1, wrap, wrap ? 15 : Math.abs(bits), level, mem, whole(o?.strategy, 0));
  if (!h) throw new Error("Zlib error: Invalid argument");
  const r = all(h, d);
  if (wrap && lib === "libdeflate") r[9] = 255;
  return r;
};
const unpack = wrap => (v, o) => {
  const d = source(v);
  libs(o);
  const [w, bits] = window(o?.windowBits === U ? U : whole(o.windowBits, 15), wrap), h = Z.open(0, w, bits, 0, 0, 0);
  if (!h) throw new Error("Zlib error: Invalid argument");
  return all(h, d, w === 2);
};
// an option of theirs as a number of 32 bits
const whole = (v, none) => { if (v === U) return none; const n = Math.trunc(Number(v)) || 0; if (Math.abs(n) > 2147483647) throw new Error("Zlib error: Invalid argument"); return n; };
const bun = { gzipSync: pack(2), deflateSync: pack(0), gunzipSync: unpack(2), inflateSync: unpack(0) };
// ---- Bun.zstdCompress, zstdCompressSync, zstdDecompress, zstdDecompressSync
// what the headers of the frames add up to: a length, -1 when a frame does not say, -2 when it is no chain of whole frames
const declared = d => {
  const n = d.length;
  let p = 0, total = 0;
  while (p < n) {
    if (p + 4 > n) return -2;
    const magic = (d[p] | d[p + 1] << 8 | d[p + 2] << 16 | d[p + 3] << 24) >>> 0;
    if (magic >>> 4 === 0x184D2A5) { if (p + 8 > n) return -2; p += 8 + ((d[p + 4] | d[p + 5] << 8 | d[p + 6] << 16 | d[p + 7] << 24) >>> 0); if (p > n) return -2; continue; }
    if (magic !== 0xFD2FB528 || p + 5 > n) return -2;
    const f = d[p + 4], single = f >> 5 & 1, fcs = [single, 2, 4, 8][f >> 6], head = 5 + (1 - single) + [0, 1, 2, 4][f & 3] + fcs;
    if (f & 8 || p + head > n) return -2;
    if (!fcs) return -1;
    let size = 0;
    for (let i = fcs - 1, q = p + head - fcs; i >= 0; i--) size = size * 256 + d[q + i];
    total += fcs === 2 ? size + 256 : size;
    for (p += head; ; ) {
      if (p + 3 > n) return -2;
      const h = d[p] | d[p + 1] << 8 | d[p + 2] << 16, kind = h >> 1 & 3;
      if (kind === 3) return -2;
      p += 3 + (kind === 1 ? 1 : h >> 3);
      if (p > n) return -2;
      if (h & 1) break;
    }
    if (f & 4) p += 4;
    if (p > n) return -2;
  }
  return total;
};
const zerr = what => coded(Error, "ERR_ZSTD", "Decompression failed: " + what);
const buf = (parts, total) => {
  if (parts.length === 1 && parts[0].buffer.byteLength === total) return G.Buffer.from(parts[0].buffer, 0, total);    // as in Bun, the memory is the answer and no more
  const r = new Uint8Array(total);
  let to = 0;
  for (const p of parts) { r.set(p, to); to += p.length; }
  return G.Buffer.from(r.buffer, 0, total);
};
const zlevel = o => {
  if (o !== U && (o === null || typeof o !== "object")) throw coded(TE, "ERR_INVALID_ARG_TYPE", "ZstdCompressionOptions must be an object");
  const given = o?.level;
  if (given === U) return 3;
  const l = Number(given);
  if (!(l >= 1 && l <= 22)) throw coded(TE, "ERR_INVALID_ARG_TYPE", "Compression level must be between 1 and 22");
  return Math.trunc(l);
};
const zpack = (d, level) => {
  const h = ZS.open(true), parts = [];
  ZS.param(h, 100, level);
  let at = 0, total = 0, size = d.length + (d.length >> 10) + 64;
  for (;;) {
    const out = new Uint8Array(size), rc = ZS.step(h, 2, d, at, d.length - at, out, 0, size, room), n = size - room[0];
    if (rc) throw coded(Error, "ERR_ZSTD", zfail(rc).msg);
    at = d.length - room[1];
    if (n) { parts.push(n === size ? out : out.subarray(0, n)); total += n; }
    if (n < size) return buf(parts, total);
  }
};
const zunpack = d => {
  const want = declared(d);
  if (want === -2) throw zerr("InvalidZstdData");
  const known = want >= 0 && want <= 16777216, bad = () => zerr(known ? "DecompressionFailed" : "ZstdDecompressionError"), parts = [];
  if (!d.length) return G.Buffer.alloc(0);
  const h = ZS.open(false);
  let at = 0, total = 0, size = known ? want + 1 : Math.max(4096, Math.min(d.length * 4, 16777216));
  for (;;) {
    const out = new Uint8Array(size), rc = ZS.step(h, 3, d, at, d.length - at, out, 0, size, room), n = size - room[0];
    if (rc) throw bad();
    at = d.length - room[1];
    if (n) { parts.push(n === size ? out : out.subarray(0, n)); total += n; }
    if (n < size) { if (at < d.length || (known && total !== want)) throw bad(); return buf(parts, total); }
    if (known) throw bad();
    size = Math.min(size * 2, 16777216);
  }
};
const soon = f => { const p = Promise.withResolvers(); later(() => { try { p.resolve(f()); } catch (e) { p.reject(e); } }); return p.promise; };
const isData = v => { if (typeof v !== "string" && !(v instanceof String) && !view(v)) source(v); };
const gone = v => typeof v === "object" && !(v instanceof String) && (v.buffer ?? v).detached === true;    // the options may have taken the memory away: nothing is left to pack
const taken = v => gone(v) ? new Uint8Array(0) : source(v);
// for work that is done later: memory that can shrink meanwhile is copied
const kept = v => { const d = taken(v); return typeof v === "object" && (v.buffer ?? v).resizable ? d.slice() : d; };
bun.zstdCompressSync = (v, ...o) => { isData(v); const l = zlevel(o[0]); return zpack(taken(v), l); };
bun.zstdDecompressSync = v => zunpack(source(v));
bun.zstdCompress = (v, ...o) => { isData(v); const l = zlevel(o[0]), d = kept(v); return soon(() => zpack(d, l)); };
bun.zstdDecompress = v => { isData(v); const d = kept(v); return soon(() => zunpack(d)); };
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
    start(c) { out = c; z.on("data", d => c.enqueue(new Uint8Array(d))); z.on("error", e => { bad = new TE(e.code === "Z_BUF_ERROR" ? "unexpected end of file" : t[k].slice(6).replace(/^(Gunzip|InflateRaw|Inflate)$/, "inflate").replace(/^(Gzip|DeflateRaw|Deflate)$/, "deflate").replace(/^(Brotli|Zstd)(De)?[a-z]+$/, (m, a, d) => a.toLowerCase() + (d ? " decode" : " encode")) + " failed"); if (format === "brotli" && e.code !== "Z_BUF_ERROR") bad.code = e.code; c.error(bad); wake?.(); }); },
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
// all of a zip entry, or as much as `most` has room for
const unzstd = (d, most) => {
  const h = ZS.open(false), out = new Uint8Array(most), rc = ZS.step(h, 3, d, 0, d.length, out, 0, most, room), made = most - room[0], at = d.length - room[1];
  return { out, at, made, done: rc === 0 && at === d.length, why: rc === 0 || rc === 1000 ? U : zfail(rc).msg };
};
return { NativeZlib, NativeBrotli, NativeZstd, crc32, bun, unzstd, CompressionStream: pair("CompressionStream", 0), DecompressionStream: pair("DecompressionStream", 1) };
