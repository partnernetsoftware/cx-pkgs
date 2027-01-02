// crypto: the global, Bun.CryptoHasher and the natives of node:crypto. Digests, HMAC, derivation and random bytes are
// bun/jshash.cx; the sorts of keys and ciphers that are not written yet say so.
N.library();
const O = Object, TE = TypeError, U = undefined, H = N.hash, E = (...a) => N.codeError(...a), B = G.Buffer, { validateInteger: whole, validateUint32: u32 } = { validateInteger: (...a) => N.natives["node_validators.bind.ts:validateInteger"](...a), validateUint32: (...a) => N.natives["node_validators.bind.ts:validateUint32"](...a) };
const coded = N.coded;
const NAMES = ["md4", "md5", "ripemd160", "sha1", "sha224", "sha256", "sha384", "sha512", "sha512-224", "sha512-256", "sha3-224", "sha3-256", "sha3-384", "sha3-512", "shake128", "shake256", "blake2b256", "blake2b512", "blake2s256"];
const ALGS = "blake2b256 blake2b512 blake2s256 md4 md5 ripemd160 sha1 sha224 sha256 sha384 sha512 sha512-224 sha512-256 sha3-224 sha3-256 sha3-384 sha3-512 shake128 shake256".split(" ");
const HASHES = "RSA-MD5 RSA-RIPEMD160 RSA-SHA1 RSA-SHA1-2 RSA-SHA224 RSA-SHA256 RSA-SHA3-224 RSA-SHA3-256 RSA-SHA3-384 RSA-SHA3-512 RSA-SHA384 RSA-SHA512 RSA-SHA512/224 RSA-SHA512/256 blake2b-512 blake2b512 id-rsassa-pkcs1-v1_5-with-sha3-224 id-rsassa-pkcs1-v1_5-with-sha3-256 id-rsassa-pkcs1-v1_5-with-sha3-384 id-rsassa-pkcs1-v1_5-with-sha3-512 md4 md5 md5-sha1 md5WithRSAEncryption ripemd ripemd-160 ripemd160 ripemd160WithRSA rmd160 sha-1 sha-224 sha-256 sha-384 sha-512 sha-512/224 sha-512/256 sha1 sha1WithRSAEncryption sha2-224 sha2-256 sha2-384 sha2-512 sha2-512/224 sha2-512/256 sha224 sha224WithRSAEncryption sha256 sha256WithRSAEncryption sha3-224 sha3-256 sha3-384 sha3-512 sha384 sha384WithRSAEncryption sha512 sha512-224 sha512-224WithRSAEncryption sha512-256 sha512-256WithRSAEncryption sha512WithRSAEncryption ssl3-md5 ssl3-sha1".split(" ");
const size = a => Math.floor(H.info(a) / 1000), block = a => H.info(a) % 1000;
const MD5SHA1 = -2;
const known = new Map;
const find = s => { let n = known.get(s); if (n === undefined) { n = look(s); if (typeof s === "string" && known.size < 500) known.set(s, n); } return n; };
const look = s => {
  s = String(s); if (/[^ -~]/.test(s)) return -1; s = lower(s);
  if (s === "md5-sha1") return MD5SHA1;
  s = s.replace(/^sha128$/, "sha1").replace(/^shake-/, "shake").replace(/^sha-512_?(224|256)$/, "sha512-$1").replace(/^(?:rsa-|ssl3-|id-rsassa-pkcs1-v1_5-with-)/, "").replace(/^(md5|sha(?:1|224|256|384|512|512-224|512-256))withrsaencryption$|^(ripemd160)withrsa$/, "$1$2").replace(/^sha1-2$/, "sha1").replace(/^(?:ripemd|ripemd-160|rmd160)$/, "ripemd160").replace(/^blake2([bs])-/, "blake2$1").replace(/^sha2?-(1|224|256|384|512)/, "sha$1").replace("/", "-");
  return NAMES.indexOf(s);
};
const keyed = s => { const n = find(s); return n === 14 || n === 15 || n === 18 ? -1 : n; };    // what HMAC and all that is built on it takes
const bare = s => { if (!s) throw coded(TE, "ERR_INVALID_ARG_TYPE", "Invalid algorithm name"); return /^(?:rsa|ssl3|id)-|withrsa/i.test(s) ? -1 : find(s); };    // the names of Bun.CryptoHasher
const data = (v, name, enc, also = []) => { if (typeof v === "string") return N.bytesOf(B.from(v, enc === "buffer" ? U : enc)); if (v instanceof ArrayBuffer && also.length || isView(v)) return N.bytesOf(v); throw E("ERR_INVALID_ARG_TYPE", name, ["string", ...also, "Buffer", "TypedArray", "DataView"], v); };
const buf = (ab) => B.from(ab), give = (b, enc) => enc === U || enc === null || enc === "buffer" ? b : b.toString(enc);

// ---- node:crypto's Hash and Hmac
class Hash {
  #s; #a; #n; #done; #out;
  constructor(a, o) {
    if (a instanceof Hash) { if (a.#done || a.#out) throw coded(Error, "ERR_CRYPTO_HASH_FINALIZED", "Digest already called"); this.#a = a.#a; this.#s = a.#s.map(s => s.slice(0)); this.#n = a.#n; }
    else { if (typeof a !== "string") throw E("ERR_INVALID_ARG_TYPE", "algorithm", "string", a); this.#a = find(a); if (this.#a === -1) throw new Error("Digest method not supported"); this.#s = this.#a === MD5SHA1 ? [H.make(1), H.make(3)] : [H.make(this.#a)]; }
    const n = o?.outputLength;
    if (n !== U) { u32(n, "options.outputLength"); if (this.#a < 14 || this.#a > 15) { if (n !== (this.#a === MD5SHA1 ? 36 : size(this.#a))) throw coded(Error, "ERR_OSSL_EVP_NOT_XOF_OR_INVALID_LENGTH", "error:06000087:public key routines:OPENSSL_internal:NOT_XOF_OR_INVALID_LENGTH"); } else this.#n = n; }
  }
  update(self, v, enc, strict) { if (!(#done in O(this))) throw E("ERR_INVALID_THIS", "Hash"); if (this.#done && strict === false) return self; if (this.#done) throw coded(Error, "ERR_CRYPTO_HASH_FINALIZED", "Digest already called"); if (this.#out) throw coded(Error, "ERR_CRYPTO_HASH_UPDATE_FAILED", "Hash update failed"); const d = data(v, "data", enc); for (const s of this.#s) H.update(s, d); return self; }
  digest(enc, close = true) { if (!(#done in O(this))) throw E("ERR_INVALID_THIS", "Hash"); if (this.#done) { if (!close && this.#out) return give(this.#out, enc); throw coded(Error, "ERR_CRYPTO_HASH_FINALIZED", "Digest already called"); } if (close) this.#done = true; if (!this.#out) { const p = this.#s.map(s => buf(H.final(s, this.#n))); this.#out = p.length > 1 ? B.concat(p) : p[0]; } return give(this.#out, enc); }
}
const keyBytes = (k, enc, name = "key") => isKeyObject(k) ? secretOf(k) : isCryptoKey(k) ? secretOf(asObject(k)) : typeof k === "string" ? N.bytesOf(B.from(k, enc)) : k instanceof ArrayBuffer || isView(k) ? N.bytesOf(k) : bad(name, k);
const bad = (name, k) => { throw E("ERR_INVALID_ARG_TYPE", name, ["ArrayBuffer", "Buffer", "TypedArray", "DataView", "string", "KeyObject", "CryptoKey"], k); };
class Hmac {
  #s; #done; #two;
  constructor(a, key, o) { if (typeof a !== "string") throw E("ERR_INVALID_ARG_TYPE", "hmac", "string", a); const k = keyBytes(key, o?.encoding), n = keyed(a); if (n === -1) throw coded(TE, "ERR_CRYPTO_INVALID_DIGEST", "Invalid digest: " + a); if (n === MD5SHA1) { const [i, o] = pads(k); this.#two = [[H.make(1), H.make(3)], o]; for (const s of this.#two[0]) H.update(s, i); } else this.#s = H.make(n, k); }
  update(self, v, enc, strict) { if (!(#done in O(this))) throw E("ERR_INVALID_THIS", "Hash"); if (this.#done && strict === false) return self; if (this.#done) throw coded(Error, "ERR_CRYPTO_HASH_FINALIZED", "Digest already called"); const d = data(v, "data", enc); if (this.#two) for (const s of this.#two[0]) H.update(s, d); else H.update(this.#s, d); return self; }
  digest(enc) { if (!(#done in O(this))) throw E("ERR_INVALID_THIS", "Hmac"); if (this.#done) return give(B.alloc(0), enc); this.#done = true; if (this.#two) return give(B.from(both(this.#two[1], ...this.#two[0].map(s => new Uint8Array(H.final(s))))), enc); return give(buf(H.final(this.#s)), enc); }
}
const oneShotDigest = (a, v, enc, n, had) => {    // takes what Bun.CryptoHasher.hash() takes
  const k = find(a), full = k === MD5SHA1 ? 36 : k < 0 ? 0 : size(k);
  if (k === -1) throw new Error("Digest method " + a + " is not supported");
  if (had) throw new Error("Digest options are not supported");
  if (v instanceof String) v = String(v); else if (!isAny(v)) throw E("ERR_INVALID_ARG_TYPE", "input", ["string", "Buffer", "TypedArray", "DataView"], v);
  if (n !== U && k !== 14 && k !== 15 && n !== full) throw new Error("Output length " + n + " is invalid for " + a + ", which does not support XOF");
  const h = new Hash(a, n === U ? U : { outputLength: n }); h.update(h, any(v)); return h.digest(enc ?? "hex");
};

// ---- Bun.CryptoHasher and Bun.SHA256
const isView = ArrayBuffer.isView, lower = Function.prototype.call.bind(String.prototype.toLowerCase);    // as they were at the start: a program may put others there
const isAny = v => typeof v === "string" || v instanceof Blob || v instanceof ArrayBuffer || v instanceof SharedArrayBuffer || isView(v);
const wrong = m => coded(TE, "ERR_INVALID_ARG_TYPE", m);
const any = v => { if (v instanceof String) v = String(v); if (typeof v === "string") return N.bytesOf(B.from(v)); if (v instanceof Blob) { if (typeof v.exists === "function") throw wrong("File blob cannot be used here"); if (v[N.stored]) return N.bytesOf(v[N.stored]()); } else if (isAny(v)) return N.bytesOf(v); throw wrong("input must be a string, ArrayBuffer, ArrayBufferView or Blob"); };
const written = (v, enc) => {    // an unknown encoding is UTF-8 here, "buffer" is Latin-1
  if (v instanceof String) v = String(v); if (typeof v !== "string") return any(v);
  const e = typeof enc === "string" ? lower(enc) : "utf8";
  if (e === "hex" && v.length % 2) throw coded(TE, "ERR_INVALID_ARG_VALUE", "The argument 'encoding' is invalid for data of length " + v.length + ". Received '" + enc + "'");
  return N.bytesOf(B.from(v, e === "buffer" ? "latin1" : ENC.has(e) ? e : "utf8"));
};
const ENC = new Set(["hex", "base64", "base64url", "latin1", "binary", "utf8", "utf-8", "ascii", "ucs2", "ucs-2", "utf16le", "utf-16le", "buffer"]);
const room = (to, n, a) => (a === 14 || a === 15) && (to instanceof ArrayBuffer || isView(to)) && to.byteLength > n ? to.byteLength : U;    // SHAKE fills what it is given
const finish = (b, to, n = b.length) => { if (to === U || to === null) return b; if (typeof to === "string") { if (!ENC.has(lower(to))) throw coded(TE, "ERR_INVALID_ARG_VALUE", "Unknown encoding: " + to); return give(b, lower(to)); } if (!(to instanceof ArrayBuffer || to instanceof SharedArrayBuffer || isView(to))) throw wrong("output must be of type string or ArrayBuffer or ArrayBufferView"); const d = N.bytesOf(to); if (d.length < n) throw wrong("TypedArray must be at least " + n + " bytes"); d.set(b); return to; };
const unsupported = a => coded(TE, "ERR_INVALID_ARG_TYPE", "Unsupported algorithm " + a);
class CryptoHasher {
  #s; #a; #mac; #over;
  constructor(a, key) { if (a === KEEP) return; if (a instanceof String) a = String(a); if (typeof a !== "string") throw wrong("algorithm must be a string"); const n = bare(a); if (n < 0) throw unsupported(a); this.#a = n; if (key !== U && key !== null) { if (key instanceof String) key = String(key); if (typeof key !== "string" && !(key instanceof ArrayBuffer || isView(key))) throw wrong("hmacKey must be a string, ArrayBuffer or ArrayBufferView"); if (n === 14 || n === 15) { const x = new Error("HMAC is not supported for this algorithm yet"); x.name = "TODOError"; throw x; } this.#mac = true; this.#s = H.make(n, keyBytes(key)); } else this.#s = H.make(n); }
  static get algorithms() { return ALGS.slice(); }
  static hash(a, v, to) { if (typeof a !== "string") throw wrong("algorithm must be a string"); const n = bare(a); if (n < 0) throw unsupported(JSON.stringify(a)); const s = H.make(n); H.update(s, any(v)); return finish(buf(H.final(s, room(to, size(n), n))), to, size(n)); }
  get algorithm() { return NAMES[this.#a]; } get byteLength() { this.#live(); return size(this.#a); }
  #live() { if (this.#over) throw new Error("HMAC has been consumed and is no longer usable"); }
  update(v, enc) { this.#live(); H.update(this.#s, written(v, enc)); return this; }
  digest(to) { this.#live(); const n = size(this.#a), b = buf(H.final(this.#s, room(to, n, this.#a))); if (this.#mac) this.#over = true; else this.#s = H.make(this.#a); return finish(b, to, n); }
  copy() { this.#live(); const h = new CryptoHasher(KEEP); h.#a = this.#a; h.#mac = this.#mac; h.#s = this.#s.slice(0); return h; }
}
const KEEP = Symbol();
const single = (name, a) => { const n = NAMES.indexOf(a), C = { [name]: class { #s = H.make(n); #over = false; static get byteLength() { return size(n); } static hash(v, to) { return CryptoHasher.hash(a, v, to); } get byteLength() { return size(n); } update(v) { if (this.#over) throw new Error(name + " hasher already digested, create a new instance to update"); H.update(this.#s, any(v)); return this; } digest(to) { if (this.#over) throw new Error(name + " hasher already digested, create a new instance to digest again"); this.#over = true; return finish(buf(H.final(this.#s)), to); } } }[name]; N.define(C.prototype, Symbol.toStringTag, { value: name, configurable: true }); return C; };
const bunClasses = { CryptoHasher, MD4: single("MD4", "md4"), MD5: single("MD5", "md5"), SHA1: single("SHA1", "sha1"), SHA224: single("SHA224", "sha224"), SHA256: single("SHA256", "sha256"), SHA384: single("SHA384", "sha384"), SHA512: single("SHA512", "sha512"), SHA512_256: single("SHA512_256", "sha512-256"), sha: (v, to) => CryptoHasher.hash("sha512-256", v, to) };
N.define(CryptoHasher.prototype, Symbol.toStringTag, { value: "CryptoHasher", configurable: true });

// ---- random
const fill = (v, at = 0, n) => { const b = N.bytesOf(v); H.random(b, at, n ?? b.length - at); return v; };
const hex = b => { let s = ""; for (const x of b) s += (x < 16 ? "0" : "") + x.toString(16); return s; };
const dash = h => h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
const uuidOptions = o => { if (o !== U) { if (typeof o === "function") return; if (o === null || typeof o !== "object") throw E("ERR_INVALID_ARG_TYPE", "options", "object", o); if (Array.isArray(o)) throw wrong("options must be an object"); if (o.disableEntropyCache !== U && typeof o.disableEntropyCache !== "boolean") throw E("ERR_INVALID_ARG_TYPE", "options.disableEntropyCache", "boolean", o.disableEntropyCache); } };
const randomUUID = o => { uuidOptions(o); const b = fill(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128; return dash(hex(b)); };
const clock = { asked: -1, last: 0, seq: 0 }, pinned = { asked: -1, last: 0, seq: 0 };
const uuid7 = (enc, t) => {
  if (t === U && (typeof enc === "number" || enc instanceof Date)) { t = enc; enc = U; }
  enc = enc instanceof String ? String(enc) : typeof enc === "string" ? enc : "hex";
  const how = enc.toLowerCase();
  if (how !== "buffer" && !B.isEncoding(how)) throw coded(TE, "ERR_UNKNOWN_ENCODING", "Encoding must be one of base64, base64url, hex, or buffer");
  const own = t === U, b = fill(new Uint8Array(16)), most = 281474976710655;
  if (own) t = Date.now(); else if (t instanceof Date) t = +t; else if (typeof t !== "number") throw coded(TE, "ERR_INVALID_ARG_TYPE", "timestamp must be a number or Date");
  if (!(t >= 0 && t <= most)) throw coded(RangeError, "ERR_OUT_OF_RANGE", "The value of \"timestamp\" is out of range. It must be >= 0 and <= " + most + ". Received " + t);
  if (t % 1) throw coded(TE, "ERR_INVALID_ARG_TYPE", "The \"timestamp\" property must be of type integer. Received number");
  // within a millisecond the twelve bits count; past their end the next millisecond begins
  const s = own ? clock : pinned;
  if (t === s.asked || own && t < s.last) { t = s.last; if (++s.seq > 4095) { s.seq = 0; if (t < most) t++; } } else { s.asked = t; s.seq = (b[6] & 7) << 8 | b[7]; }
  s.last = t;
  const seq = s.seq;
  for (let i = 5, x = t; i >= 0; i--) { b[i] = x % 256; x = Math.floor(x / 256); } b[6] = 112 | seq >> 8; b[7] = seq & 255; b[8] = b[8] & 63 | 128; return how === "hex" ? dash(hex(b)) : how === "buffer" ? B.from(b) : B.from(b).toString(how); };
// a UUID of a name: the namespace and the name through SHA-1. SHA-1 is broken; RFC 9562 keeps it for this version.
const SPACES = { dns: "10", url: "11", oid: "12", x500: "14" };
/** @deprecated SHA-1 is not safe against collisions; the result is a name, not a secret or a proof. */
const uuid5 = function randomUUIDv5(name, namespace, encoding) {
  const text = v => typeof v === "string" ? v : v instanceof String ? String(v) : U, isBuf = v => v instanceof ArrayBuffer || v instanceof SharedArrayBuffer || isView(v);
  const take = (v, what) => { const t = text(v); if (t === U && !isBuf(v)) throw wrong(what + " must be a string, ArrayBuffer or ArrayBufferView"); return t ?? v; };
  const inv = m => coded(TE, "ERR_INVALID_ARG_VALUE", m);
  name = take(name, "name"); namespace = take(namespace, "namespace"); encoding = text(encoding);
  const how = encoding === U ? "hex" : encoding.toLowerCase();
  if (how !== "buffer" && !B.isEncoding(how)) throw coded(TE, "ERR_UNKNOWN_ENCODING", "Encoding must be one of base64, base64url, hex, or buffer");
  let space;
  if (typeof namespace === "string") {
    const known = SPACES[namespace.toLowerCase()], t = known ? "6ba7b8" + known + "-9dad-11d1-80b4-00c04fd430c8" : namespace;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(t) || t.length !== 36) throw inv("Invalid UUID format for namespace");
    space = B.from(t.replace(/-/g, ""), "hex");
  } else { space = B.from(N.bytesOf(namespace)); if (space.length !== 16) throw inv("Namespace must be exactly 16 bytes"); }
  const b = B.from(CryptoHasher.hash("sha1", B.concat([space, typeof name === "string" ? B.from(name) : N.bytesOf(name)]))).subarray(0, 16);
  b[6] = b[6] & 15 | 80; b[8] = b[8] & 63 | 128;
  return how === "hex" ? dash(hex(b)) : how === "buffer" ? B.from(b) : b.toString(how);
};
N.define(uuid7, "length", { value: 2, configurable: true });
const call = (cb, f, bare = false) => { let r, e; try { r = f(); } catch (x) { e = x; } setImmediate(() => { if (e) cb(e); else cb(bare ? U : null, r); }); };    // Bun gives some of them undefined for "no error"
const cbIs = (f, name = "callback") => { if (typeof f !== "function") throw E("ERR_INVALID_ARG_TYPE", name, "function", f); };
const randomBytes = (n, cb) => { if (typeof n !== "number") throw E("ERR_INVALID_ARG_TYPE", "size", "number", n); if (!(n >= 0 && n <= 2147483647)) throw E("ERR_OUT_OF_RANGE", "size", ">= 0 && <= 2147483647", n); if (cb !== U) { cbIs(cb); call(cb, () => fill(B.alloc(Math.trunc(n)))); return; } return fill(B.alloc(Math.trunc(n))); };
const isBuf = (v, name) => { if (!(v instanceof ArrayBuffer || v instanceof SharedArrayBuffer || isView(v))) throw E("ERR_INVALID_ARG_TYPE", name, ["ArrayBuffer", "ArrayBufferView"], v); };
const span = (v, at = 0, n) => { const el = v.BYTES_PER_ELEMENT ?? 1, len = v.byteLength; if (typeof at !== "number") throw E("ERR_INVALID_ARG_TYPE", "offset", "number", at); at *= el; if (!(at >= 0 && at <= Math.min(len, 2147483647))) throw E("ERR_OUT_OF_RANGE", "offset", ">= 0 && <= " + Math.min(len, 2147483647), at); if (n === U) n = len - at; else { if (typeof n !== "number") throw E("ERR_INVALID_ARG_TYPE", "size", "number", n); n *= el; if (!(n >= 0 && n <= 2147483647)) throw E("ERR_OUT_OF_RANGE", "size", ">= 0 && <= 2147483647", n); if (n + at > len) throw E("ERR_OUT_OF_RANGE", "size + offset", "<= " + len, n + at); } return [Math.trunc(at), Math.trunc(n)]; };
const randomFillSync = (v, at, n) => { isBuf(v, "buf"); return fill(v, ...span(v, at, n)); };
const randomFill = (v, at, n, cb) => { isBuf(v, "buf"); if (typeof at === "function") { cb = at; at = 0; n = U; } else if (typeof n === "function") { cb = n; n = U; } cbIs(cb); const s = span(v, at, n); call(cb, () => fill(v, ...s)); };
const randomInt = (a, b, cb) => {
  const alone = b === U || typeof b === "function";
  if (b === U || typeof b === "function") { cb = b; b = a; a = 0; }
  if (cb !== U) cbIs(cb);
  if (!Number.isSafeInteger(a)) throw E("ERR_INVALID_ARG_TYPE", "min", "a safe integer", a); if (!Number.isSafeInteger(b)) throw E("ERR_INVALID_ARG_TYPE", "max", "a safe integer", b);
  if (b <= a) throw coded(RangeError, "ERR_OUT_OF_RANGE", "The value of \"max\" is out of range. It must be greater than the value of \"min\" (" + a + "). Received " + b);
  const n = b - a;
  if (n > 281474976710655) throw E("ERR_OUT_OF_RANGE", alone ? "max" : "max - min", "<= 281474976710655", n);
  const top = 281474976710656 - 281474976710656 % n, one = () => { for (;;) { const u = fill(new Uint8Array(6)); let x = 0; for (const c of u) x = x * 256 + c; if (x < top) return a + x % n; } };
  if (!cb) return one();
  process.nextTick(cb, U, one());
};

// ---- derivation
const text = (v, name) => typeof v === "string" || v instanceof String ? N.bytesOf(B.from(String(v))) : v instanceof ArrayBuffer || v instanceof SharedArrayBuffer || isView(v) ? N.bytesOf(v) : (() => { throw E("ERR_INVALID_ARG_TYPE", name, ["string", "ArrayBuffer", "Buffer", "TypedArray", "DataView"], v); })();
const digestOf = d => { if (typeof d !== "string") throw E("ERR_INVALID_ARG_TYPE", "digest", "string", d); const n = keyed(d); if (n === -1) throw coded(TE, "ERR_CRYPTO_INVALID_DIGEST", "Invalid digest: " + d); return n; };
const pbkdf2Args = (pw, salt, iter, len, d, cb, later) => { pw = text(pw, "password"); salt = text(salt, "salt"); whole(iter, "iterations", 1, 2147483647); whole(len, "keylen", 0, 2147483647); if (typeof d !== "string") throw E("ERR_INVALID_ARG_TYPE", "digest", "string", d); if (later) cbIs(cb); return [digestOf(d), pw.slice(), salt.slice(), iter, len]; };
const derive = (a, pw, salt, iter, len) => {
  if (!len) throw new Error("PBKDF2 derivation failed");
  if (a !== MD5SHA1) return buf(H.pbkdf2(a, pw, salt, iter, len));
  const r = B.alloc(len);
  for (let i = 1, at = 0; at < len; i++, at += 36) { const t = mac(a, pw, salt, new Uint8Array([i >>> 24, i >>> 16, i >>> 8, i])); let u = t; for (let j = 1; j < iter; j++) { u = mac(a, pw, u); for (let x = 0; x < 36; x++) t[x] ^= u[x]; } r.set(t.subarray(0, Math.min(36, len - at)), at); }
  return r;
};
const pbkdf2Sync = (pw, salt, iter, len, d) => derive(...pbkdf2Args(pw, salt, iter, len, d));
const pbkdf2 = (pw, salt, iter, len, d, cb) => { if (typeof d === "function") { cb = d; d = U; } const a = pbkdf2Args(pw, salt, iter, len, d, cb, true); call(cb, () => derive(...a)); };
const scryptArgs = (pw, salt, len, o) => {
  pw = text(pw, "password"); salt = text(salt, "salt"); whole(len, "keylen", 0, 2147483647);
  let NN = 16384, r = 8, p = 1, max = 33554432;
  if (o) { const two = (a, b, d) => { if (o[a] !== U && o[b] !== U) throw coded(TE, "ERR_INCOMPATIBLE_OPTION_PAIR", "Option \"" + a + "\" cannot be used in combination with option \"" + b + "\""); const k = o[a] !== U ? a : b; if (o[k] === U) return d; const v = o[k]; u32(v, k); return v || d; }; NN = two("N", "cost", NN); r = two("r", "blockSize", r); p = two("p", "parallelization", p); if (o.maxmem !== U) { whole(o.maxmem, "maxmem", 0); max = o.maxmem; } }
  const fail = why => coded(RangeError, "ERR_CRYPTO_INVALID_SCRYPT_PARAMS", "Invalid scrypt params: " + why), lg = Math.log2(NN);
  if (NN < 2 || lg >= 16 * r || !Number.isInteger(lg) || p * r >= 2 ** 30) throw fail("error:06000085:public key routines:OPENSSL_internal:INVALID_PARAMETERS");
  if (128 * NN * r + 128 * r * p > max) throw fail("error:060000AC:public key routines:OPENSSL_internal:MEMORY_LIMIT_EXCEEDED");
  return [N.bytesOf(pw).slice(), N.bytesOf(salt).slice(), lg, r, p, 2 ** 40, len];
};
const argon2 = (pw, salt, lanes, len, memory, passes, secret, ad, kind) => { const r = H.argon2(kind, N.bytesOf(pw), N.bytesOf(salt), N.bytesOf(secret), N.bytesOf(ad), lanes, memory, passes, len); if (!r) throw coded(Error, "ERR_CRYPTO_ARGON2_FAILED", "Argon2 failed: out of memory"); return buf(r); };
const scryptRun = a => { if (a[6] === 0) return B.alloc(0); const r = H.scrypt(...a); if (typeof r === "number") throw N.sysError(r, "scrypt"); return buf(r); };
const scryptSync = (pw, salt, len, o) => scryptRun(scryptArgs(pw, salt, len, o));
const scrypt = (pw, salt, len, o, cb) => { if (typeof o === "function" && cb === U) { cb = o; o = U; } const a = scryptArgs(pw, salt, len, o); cbIs(cb); call(cb, () => scryptRun(a)); };
// HMAC over MD5 and SHA-1 side by side: a hash of 36 bytes
const both = (...d) => { const r = new Uint8Array(36); [1, 3].forEach((a, i) => { const s = H.make(a); for (const x of d) H.update(s, x); r.set(new Uint8Array(H.final(s)), 16 * i); }); return r; };
const pads = k => { if (k.length > 64) k = both(k); return [0x36, 0x5c].map(x => { const p = new Uint8Array(64).fill(x); for (let i = 0; i < k.length; i++) p[i] ^= k[i]; return p; }); };
const mac = (a, k, ...d) => { if (a === MD5SHA1) { const [i, o] = pads(k); return both(o, both(i, ...d)); } const s = H.make(a, k); for (const x of d) H.update(s, x); return new Uint8Array(H.final(s)); };
const hkdfRaw = (a, key, salt, info, len) => { if (!len) throw new Error("HKDF derivation failed"); const n = a === MD5SHA1 ? 36 : size(a), prk = mac(a, salt.length ? salt : new Uint8Array(n), key), out = new Uint8Array(len); let t = new Uint8Array(0); for (let i = 1, at = 0; at < len; i++, at += n) { t = mac(a, prk, t, info, new Uint8Array([i])); out.set(t.subarray(0, Math.min(n, len - at)), at); } return out.buffer; };
const hkdfArgs = (d, key, salt, info, len) => { if (typeof d !== "string") throw E("ERR_INVALID_ARG_TYPE", "digest", "string", d); const k = keyBytes(key, U, "ikm").slice(), s = text(salt, "salt").slice(), i = text(info, "info").slice(); whole(len, "length", 0, 4294967296); if (i.length > 1024) throw coded(RangeError, "ERR_OUT_OF_RANGE", "The value of \"info\" is out of range. It must be must not contain more than 1024 bytes. Received " + i.length); const a = digestOf(d); if (len > (a === MD5SHA1 ? 36 : size(a)) * 255) throw coded(RangeError, "ERR_CRYPTO_INVALID_KEYLEN", "Invalid key length"); return [a, k, s, i, len]; };
const hkdfSync = (...a) => hkdfRaw(...hkdfArgs(...a)), hkdf = (d, k, s, i, n, cb) => { const a = hkdfArgs(d, k, s, i, n); cbIs(cb); call(cb, () => hkdfRaw(...a)); };
const timingSafeEqual = (a, b) => { for (const [v, n] of [[a, "buf1"], [b, "buf2"]]) if (!(v instanceof ArrayBuffer || isView(v))) throw coded(TE, "ERR_INVALID_ARG_TYPE", "The \"" + n + "\" argument must be an instance of ArrayBuffer, Buffer, TypedArray, or DataView."); a = N.bytesOf(a); b = N.bytesOf(b); if (a.length !== b.length) throw coded(RangeError, "ERR_CRYPTO_TIMING_SAFE_EQUAL_LENGTH", "Input buffers must have the same byte length"); let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; };

// ---- keys. What a key holds lies in a private field: nothing of it shows, and a look-alike has none
const ME = Symbol();
let objectSlot, cryptoSlot;
const slot = (k, web) => web ? cryptoSlot(k) : objectSlot(k), isKeyObject = k => objectSlot(k) !== U, isCryptoKey = k => cryptoSlot(k) !== U;
const warned = new Set(), old = (n, m) => { if (!warned.has(n)) { warned.add(n); G.process.emitWarning(m, "DeprecationWarning", "DEP0" + n); } };
const ofCrypto = k => { const d = cryptoSlot(k); return d.type === "secret" ? new SecretKeyObject(d.data) : N.asymParts().wrap(d.data); };
// a CryptoKey where node:crypto wants a key of its own
const asObject = k => { old(203, "Passing a CryptoKey to node:crypto functions is deprecated."); return ofCrypto(k); };
const secretOf = k => { const d = objectSlot(k); if (!(d instanceof Uint8Array)) throw E("ERR_CRYPTO_INVALID_KEY_OBJECT_TYPE", k.type, "secret"); return d; };
const notThis = (k, what) => coded(TE, "ERR_INVALID_THIS", 'Value of "this" must be of type ' + (isKeyObject(k) ? what : "KeyObject")), called = (name, f) => coded(TE, "ERR_INVALID_THIS", "Can only call " + name + "." + f + " on instances of " + name);
class KeyObject {
  #d; #t;
  static { objectSlot = k => k !== null && typeof k === "object" && #d in k ? k.#d : U; }
  constructor(t, h, d) { if (t !== "secret" && t !== "public" && t !== "private") throw E("ERR_INVALID_ARG_VALUE", "type", t); if (h !== ME) throw E("ERR_INVALID_ARG_TYPE", "handle", "object", h); this.#t = t; this.#d = d; }
  static from(k) { if (!isCryptoKey(k)) throw coded(TE, "ERR_INVALID_ARG_TYPE", 'The "key" argument must be an instance of CryptoKey. Received ' + N.received(k)); if (!cryptoSlot(k).ext) old(204, "Passing a non-extractable CryptoKey to KeyObject.from() is deprecated."); return ofCrypto(k); }
  equals(k) { if (!isKeyObject(this)) throw called("KeyObject", "equals"); if (!isKeyObject(k)) throw coded(TE, "ERR_INVALID_ARG_TYPE", 'The "otherKeyObject" argument must be an instance of KeyObject. Received ' + N.received(k)); if (this.#t !== k.#t) return false; const a = this.#d, b = k.#d; return this.#t === "secret" ? a.length === b.length && timingSafeEqual(a, b) : N.asymParts().same(a, b); }
  get type() { if (!isKeyObject(this)) throw notThis(this); return this.#t; }
}
class SecretKeyObject extends KeyObject {
  constructor(b) { if (!(b instanceof Uint8Array)) throw E("ERR_INVALID_ARG_TYPE", "handle", "object", b); super("secret", ME, b); }
  export(o) { const d = objectSlot(this); if (!(d instanceof Uint8Array)) throw called("SecretKeyObject", "export"); if (o !== U) { if (o === null || typeof o !== "object") throw E("ERR_INVALID_ARG_TYPE", "options", "object", o); if (o.format !== U && o.format !== "buffer" && o.format !== "jwk") throw E("ERR_INVALID_ARG_VALUE", "options.format", o.format, "must be one of: undefined, 'buffer', 'jwk'"); if (o.format === "jwk") return { kty: "oct", k: B.from(d).toString("base64url") }; } return B.from(d); }
  get symmetricKeySize() { const d = objectSlot(this); if (!(d instanceof Uint8Array)) throw notThis(this, "SecretKeyObject"); return d.length; }
  toCryptoKey(a, ext, uses) { return subtleParts().fromKeyObject("secret", secretOf(this), a, ext, uses); }
}
const secret = b => { const c = new Uint8Array(b.length); c.set(b); return new SecretKeyObject(c); };
const createSecretKey = (k, enc) => secret(typeof k === "string" ? N.bytesOf(B.from(k, typeof enc !== "string" || enc === "buffer" ? U : enc)) : k instanceof ArrayBuffer || isView(k) ? N.bytesOf(k) : (() => { throw E("ERR_INVALID_ARG_TYPE", "key", ["string", "ArrayBuffer", "Buffer", "TypedArray", "DataView"], k); })());
const genSecret = (t, o) => { if (typeof t !== "string") throw E("ERR_INVALID_ARG_TYPE", "type", "string", t); if (o === null || typeof o !== "object" || Array.isArray(o)) throw E("ERR_INVALID_ARG_TYPE", "options", "object", o); if (t === "hmac") whole(o.length, "options.length", 8, 2147483647); else if (t === "aes") { if (![128, 192, 256].includes(o.length)) throw E("ERR_INVALID_ARG_VALUE", "options.length", o.length, "must be one of: 128, 192, 256"); } else throw E("ERR_INVALID_ARG_VALUE", "type", t, "must be a supported key type"); return secret(fill(new Uint8Array(Math.floor(o.length / 8)))); };
const illegal = () => { throw coded(TE, "ERR_ILLEGAL_CONSTRUCTOR", "Illegal constructor"); };
const getterOf = n => new TE("The CryptoKey." + n + " getter can only be used on instances of CryptoKey");
class CryptoKey {
  #d; #a; #u;
  static { cryptoSlot = k => k !== null && typeof k === "object" && #d in k ? k.#d : U; }
  constructor(me, d) { if (me !== ME) illegal(); this.#d = d; }
  get type() { if (!isCryptoKey(this)) throw getterOf("type"); return this.#d.type; }
  get extractable() { if (!isCryptoKey(this)) throw getterOf("extractable"); return this.#d.ext; }
  get algorithm() { if (!isCryptoKey(this)) throw getterOf("algorithm"); return this.#a ??= subtleParts().algorithmOf(this.#d); }
  get usages() { if (!isCryptoKey(this)) throw getterOf("usages"); return this.#u ??= subtleParts().useNames(this.#d.uses); }
}
N.define(CryptoKey.prototype, Symbol.for("nodejs.util.inspect.custom"), { value(depth, o) { if (!isCryptoKey(this)) throw called("CryptoKey", "inspect"); if (depth < 0) return this; const d = cryptoSlot(this), p = subtleParts(); return "CryptoKey " + N.builtin("util").inspect({ type: d.type, extractable: d.ext, algorithm: p.algorithmOf(d), usages: p.useNames(d.uses) }, { ...o, depth: o?.depth === null || o?.depth === U ? null : o.depth - 1 }); }, writable: true, configurable: true });
N.cloneKey = v => { const c = cryptoSlot(v); if (c) return new CryptoKey(ME, c); const d = objectSlot(v); return d === U ? N.cloneCert?.(v) : d instanceof Uint8Array ? new SecretKeyObject(d) : N.asymParts().wrap(d); };

// ---- crypto.subtle is js/subtle.js
let webParts;
const subtleParts = N.webCrypto = () => webParts ??= N.load("subtle")(N, G), dom = (m, n) => new DOMException(m, n), COUNTS = { encrypt: 3, decrypt: 3, sign: 3, verify: 4, digest: 2, generateKey: 3, deriveKey: 5, deriveBits: 2, importKey: 5, exportKey: 2, wrapKey: 4, unwrapKey: 7, getPublicKey: 2, encapsulateBits: 2, encapsulateKey: 5, decapsulateBits: 3, decapsulateKey: 6 };
class SubtleCrypto {
  #own = true;
  static { N.isSubtle = s => s !== null && typeof s === "object" && #own in s; }
  constructor(k) { if (k !== ME) illegal(); }
}
for (const n of O.keys(COUNTS)) { const f = { [n](...a) { return subtleParts().call(n, this, a); } }[n]; N.define(f, "length", { value: COUNTS[n], configurable: true }); N.define(SubtleCrypto.prototype, n, { value: f, writable: true, configurable: true }); }
N.define(SubtleCrypto, "supports", { value: { supports(op, a) { if (this !== SubtleCrypto) throw coded(TE, "ERR_INVALID_THIS", "Value of \"this\" must be of type SubtleCrypto constructor"); return subtleParts().supports(...arguments); } }.supports, writable: true, enumerable: true, configurable: true });
const subtle = new SubtleCrypto(ME);
let isCrypto;
const mine = c => { if (!isCrypto(c)) throw coded(TE, "ERR_INVALID_THIS", "Expected this to be instanceof Crypto, but received " + N.received(c)); };
class Crypto {
  #own = true;
  static { isCrypto = s => s !== null && typeof s === "object" && #own in s; }
  constructor(k) { if (k !== ME) illegal(); }
  getRandomValues(v) { mine(this); if (!arguments.length) throw coded(TE, "ERR_MISSING_ARGS", 'The "array" argument must be specified'); if (!isView(v)) throw coded(TE, "ERR_INVALID_ARG_TYPE", "Failed to execute 'getRandomValues' on 'Crypto': 1st argument is not an ArrayBufferView."); if (v instanceof Float32Array || v instanceof Float64Array || v instanceof DataView || v instanceof Float16Array) throw dom("The data argument must be an integer-type TypedArray", "TypeMismatchError"); return fill(v); }
  randomUUID() { mine(this); return randomUUID(); }
  timingSafeEqual(a, b) { return timingSafeEqual(a, b); }
  get subtle() { mine(this); return subtle; } set subtle(v) {}
}
for (const [C, n] of [[Crypto, "Crypto"], [SubtleCrypto, "SubtleCrypto"], [CryptoKey, "CryptoKey"], [KeyObject, "KeyObject"]]) { N.define(C.prototype, Symbol.toStringTag, { value: n, configurable: true }); N.shown.add(C); }
for (const C of [Crypto, SubtleCrypto, CryptoKey, KeyObject, SecretKeyObject]) for (const k of Reflect.ownKeys(C.prototype)) if (typeof k === "string" && k !== "constructor") N.define(C.prototype, k, { ...O.getOwnPropertyDescriptor(C.prototype, k), enumerable: true });
const missing = name => N.named(name, function () { throw new Error("cxbun: crypto." + name + " is not there yet"); });
const binding = { getCurves: () => ["prime256v1", "secp224r1", "secp256k1", "secp384r1", "secp521r1"], getHashes: () => HASHES.slice(), oneShotDigest,  Hmac, Hash, hkdf, hkdfSync, KeyObject, createSecretKey, generateKey: (t, o, cb) => { cbIs(cb); const k = genSecret(t, o); setImmediate(() => cb(null, k)); }, generateKeySync: genSecret };
let ciphers;
N.cipherPart = () => ciphers ??= N.load("cipher")(N, G);
N.cryptoParts = { data, keyBytes, coded, KeyObject, SecretKeyObject, CryptoKey, slot, isKeyObject, isCryptoKey, asObject, hkdfRaw, ME, find, NAMES, call, cbIs, secretOf, keyed };
let pairs;
const asym = () => pairs ??= N.load("asym")(N, G);
N.asymParts = () => asym().parts;
for (const k of "certVerifySpkac certExportPublicKey certExportChallenge Sign sign Verify verify ECDH DiffieHellman DiffieHellmanGroup diffieHellman checkPrime checkPrimeSync generatePrime generatePrimeSync publicEncrypt publicDecrypt privateEncrypt privateDecrypt createPublicKey createPrivateKey generateKeyPair generateKeyPairSync X509Certificate".split(" ")) N.define(binding, k, { enumerable: true, configurable: true, get: () => asym().binding[k] });
for (const k of ["Cipher", "getCiphers", "getCipherInfo"]) N.define(binding, k, { enumerable: true, configurable: true, get: () => N.cipherPart()[k] });
N.cryptoBinding = binding; N.isKeyObject = isKeyObject; N.isCryptoKey = isCryptoKey;
N.cryptoRest = { pbkdf2, pbkdf2Sync, randomInt, randomUUID, randomUUIDv7: o => (uuidOptions(o), uuid7()), randomBytes, randomFillSync, randomFill, secureHeapUsed: () => ({ total: 0, used: 0, utilization: 0, min: 0 }), getFips: () => 0, setFips() {}, setEngine() {}, scrypt, scryptSync, argon2Sync: argon2, argon2: (...a) => { const cb = a.pop(); a = a.map(v => typeof v === "number" ? v : N.bytesOf(v).slice()); call(cb, () => argon2(...a), true); } };
N.timingSafeEqual = timingSafeEqual;
const noNew = (C, m) => new Proxy(C, { apply() { throw coded(TE, "ERR_ILLEGAL_CONSTRUCTOR", m); } }), web = { CryptoKey: noNew(CryptoKey, "Illegal constructor"), SubtleCrypto: noNew(SubtleCrypto, "Illegal constructor"), Crypto: noNew(Crypto, "Crypto constructor cannot be invoked without 'new'") };
for (const n of Object.keys(web)) N.define(web[n].prototype, "constructor", { value: web[n], writable: true, configurable: true });
return { crypto: new Crypto(ME), ...web, bun: { ...bunClasses, randomUUIDv7: uuid7, randomUUIDv5: uuid5 } };
