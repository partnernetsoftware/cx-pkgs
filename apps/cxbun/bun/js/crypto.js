// crypto: the global, Bun.CryptoHasher and the natives of node:crypto. Digests, HMAC, derivation and random bytes are
// bun/jshash.cx; the sorts of keys and ciphers that are not written yet say so.
N.library();
const O = Object, TE = TypeError, U = undefined, H = N.hash, E = (...a) => N.codeError(...a), B = G.Buffer, { validateInteger: whole, validateUint32: u32 } = { validateInteger: (...a) => N.natives["node_validators.bind.ts:validateInteger"](...a), validateUint32: (...a) => N.natives["node_validators.bind.ts:validateUint32"](...a) };
const coded = (C, code, m) => { const e = new C(m); e.code = code; return e; };
const NAMES = ["md4", "md5", "ripemd160", "sha1", "sha224", "sha256", "sha384", "sha512", "sha512-224", "sha512-256", "sha3-224", "sha3-256", "sha3-384", "sha3-512", "shake128", "shake256", "blake2b256", "blake2b512", "blake2s256"];
const ALGS = "blake2b256 blake2b512 blake2s256 md4 md5 ripemd160 sha1 sha224 sha256 sha384 sha512 sha512-224 sha512-256 sha3-224 sha3-256 sha3-384 sha3-512 shake128 shake256".split(" ");
const HASHES = "RSA-MD5 RSA-RIPEMD160 RSA-SHA1 RSA-SHA1-2 RSA-SHA224 RSA-SHA256 RSA-SHA3-224 RSA-SHA3-256 RSA-SHA3-384 RSA-SHA3-512 RSA-SHA384 RSA-SHA512 RSA-SHA512/224 RSA-SHA512/256 blake2b-512 blake2b512 id-rsassa-pkcs1-v1_5-with-sha3-224 id-rsassa-pkcs1-v1_5-with-sha3-256 id-rsassa-pkcs1-v1_5-with-sha3-384 id-rsassa-pkcs1-v1_5-with-sha3-512 md4 md5 md5-sha1 md5WithRSAEncryption ripemd ripemd-160 ripemd160 ripemd160WithRSA rmd160 sha-1 sha-224 sha-256 sha-384 sha-512 sha-512/224 sha-512/256 sha1 sha1WithRSAEncryption sha2-224 sha2-256 sha2-384 sha2-512 sha2-512/224 sha2-512/256 sha224 sha224WithRSAEncryption sha256 sha256WithRSAEncryption sha3-224 sha3-256 sha3-384 sha3-512 sha384 sha384WithRSAEncryption sha512 sha512-224 sha512-224WithRSAEncryption sha512-256 sha512-256WithRSAEncryption sha512WithRSAEncryption ssl3-md5 ssl3-sha1".split(" ");
const size = a => Math.floor(H.info(a) / 1000), block = a => H.info(a) % 1000;
const MD5SHA1 = -2;
const find = s => {
  s = String(s).toLowerCase();
  if (s === "md5-sha1") return MD5SHA1;
  s = s.replace(/^(?:rsa-|ssl3-|id-rsassa-pkcs1-v1_5-with-)/, "").replace(/withrsa(?:encryption)?$/, "").replace(/^sha1-2$/, "sha1").replace(/^(?:ripemd|ripemd-160|rmd160)$/, "ripemd160").replace(/^blake2([bs])-/, "blake2$1").replace(/^sha2?-(1|224|256|384|512)/, "sha$1").replace("/", "-");
  return NAMES.indexOf(s);
};
const data = (v, name, enc, also = []) => { if (typeof v === "string") return N.bytesOf(B.from(v, enc === "buffer" ? U : enc)); if (v instanceof ArrayBuffer && also.length || ArrayBuffer.isView(v)) return N.bytesOf(v); throw E("ERR_INVALID_ARG_TYPE", name, ["string", ...also, "Buffer", "TypedArray", "DataView"], v); };
const buf = (ab) => B.from(ab), give = (b, enc) => enc === U || enc === null || enc === "buffer" ? b : b.toString(enc);

// ---- node:crypto's Hash and Hmac
class Hash {
  #s; #a; #n; #done; #out;
  constructor(a, o) {
    if (a instanceof Hash) { if (a.#done) throw coded(Error, "ERR_CRYPTO_HASH_FINALIZED", "Digest already called"); this.#a = a.#a; this.#s = a.#s.map(s => s.slice(0)); this.#n = a.#n; }
    else { this.#a = find(a); if (this.#a === -1) throw new Error("Digest method not supported"); this.#s = this.#a === MD5SHA1 ? [H.make(1), H.make(3)] : [H.make(this.#a)]; }
    const n = o?.outputLength;
    if (n !== U) { u32(n, "options.outputLength"); if (this.#a < 14 || this.#a > 15) { if (n !== (this.#a === MD5SHA1 ? 36 : size(this.#a))) throw coded(Error, "ERR_OSSL_EVP_NOT_XOF_OR_INVALID_LENGTH", "error:06000087:public key routines:OPENSSL_internal:NOT_XOF_OR_INVALID_LENGTH"); } else this.#n = n; }
  }
  update(self, v, enc) { if (this.#done) throw coded(Error, "ERR_CRYPTO_HASH_FINALIZED", "Digest already called"); const d = data(v, "data", enc); for (const s of this.#s) H.update(s, d); return self; }
  digest(enc, close = true) { if (this.#done) { if (!close && this.#out) return give(this.#out, enc); throw coded(Error, "ERR_CRYPTO_HASH_FINALIZED", "Digest already called"); } if (close) this.#done = true; if (!this.#out) { const p = this.#s.map(s => buf(H.final(s, this.#n))); this.#out = p.length > 1 ? B.concat(p) : p[0]; } return give(this.#out, enc); }
}
const keyBytes = (k, enc, name = "key") => k instanceof KeyObject ? secretOf(k) : k instanceof CryptoKey ? k[RAW] : typeof k === "string" ? N.bytesOf(B.from(k, enc)) : k instanceof ArrayBuffer || ArrayBuffer.isView(k) ? N.bytesOf(k) : bad(name, k);
const bad = (name, k) => { throw E("ERR_INVALID_ARG_TYPE", name, ["ArrayBuffer", "Buffer", "TypedArray", "DataView", "string", "KeyObject", "CryptoKey"], k); };
class Hmac {
  #s; #done;
  constructor(a, key, o) { if (typeof a !== "string") throw E("ERR_INVALID_ARG_TYPE", "hmac", "string", a); const k = keyBytes(key, o?.encoding), n = find(a); if (n < 0) throw coded(TE, "ERR_CRYPTO_INVALID_DIGEST", "Invalid digest: " + a); this.#s = H.make(n, k); }
  update(self, v, enc) { if (this.#done) throw coded(Error, "ERR_CRYPTO_HASH_FINALIZED", "Digest already called"); H.update(this.#s, data(v, "data", enc)); return self; }
  digest(enc) { if (this.#done) return give(B.alloc(0), enc); this.#done = true; return give(buf(H.final(this.#s)), enc); }
}
const oneShotDigest = (a, v, enc, n, had) => { const h = new Hash(a, n === U ? U : { outputLength: n }); h.update(h, v); return h.digest(enc ?? "hex"); };

// ---- Bun.CryptoHasher and Bun.SHA256
const any = v => { if (typeof v === "string") return N.bytesOf(B.from(v)); if (v instanceof Blob) { if (v[N.stored]) return N.bytesOf(v[N.stored]()); } else if (v instanceof ArrayBuffer || v instanceof SharedArrayBuffer || ArrayBuffer.isView(v)) return N.bytesOf(v); throw new TE("expected blob, string or buffer"); };
const ENC = new Set(["hex", "base64", "base64url", "latin1", "binary", "utf8", "utf-8", "ascii", "ucs2", "ucs-2", "utf16le", "utf-16le", "buffer"]);
const finish = (b, to, n = b.length) => { if (to === U || to === null) return b; if (typeof to === "string") { if (!ENC.has(to.toLowerCase())) throw coded(TE, "ERR_INVALID_ARG_VALUE", "Unknown encoding: " + to); return give(b, to.toLowerCase()); } const d = N.bytesOf(to); if (d.length < n) throw new TE("TypedArray must be at least " + n + " bytes"); d.set(b.subarray(0, n)); return to; };
const unsupported = a => coded(TE, "ERR_INVALID_ARG_TYPE", "Unsupported algorithm " + a);
class CryptoHasher {
  #s; #a; #mac; #over;
  constructor(a, key) { if (a === KEEP) return; if (typeof a !== "string") throw new TE("algorithm must be a string"); const n = ALGS.includes(a.toLowerCase()) ? find(a) : find(a); if (n < 0) throw unsupported(a); this.#a = n; if (key !== U && key !== null) { if (n >= 14 && n <= 15) throw unsupported(a); this.#mac = true; this.#s = H.make(n, keyBytes(key)); } else this.#s = H.make(n); }
  static get algorithms() { return ALGS.slice(); }
  static hash(a, v, to) { const n = find(a); if (n < 0) throw unsupported(a); const s = H.make(n); H.update(s, any(v)); return finish(buf(H.final(s)), to); }
  get algorithm() { return NAMES[this.#a]; } get byteLength() { return size(this.#a); }
  #live() { if (this.#over) throw new Error("HMAC has been consumed and is no longer usable"); }
  update(v, enc) { this.#live(); H.update(this.#s, typeof v === "string" ? N.bytesOf(B.from(v, enc)) : any(v)); return this; }
  digest(to) { this.#live(); const b = buf(H.final(this.#s)); if (this.#mac) this.#over = true; else this.#s = H.make(this.#a); return finish(b, to); }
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
const randomUUID = o => { if (o !== U) { if (o === null || typeof o !== "object") throw E("ERR_INVALID_ARG_TYPE", "options", "object", o); if (o.disableEntropyCache !== U && typeof o.disableEntropyCache !== "boolean") throw E("ERR_INVALID_ARG_TYPE", "options.disableEntropyCache", "boolean", o.disableEntropyCache); } const b = fill(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128; return dash(hex(b)); };
let last = 0, seq = 0;
const uuid7 = (enc, t = Date.now()) => { if (enc !== null && typeof enc === "object") enc = U; if (t instanceof Date) t = +t; const b = fill(new Uint8Array(16)); if (t === last) seq = seq + 1 & 4095; else { last = t; seq = (b[6] & 7) << 8 | b[7]; } for (let i = 5, x = t; i >= 0; i--) { b[i] = x % 256; x = Math.floor(x / 256); } b[6] = 112 | seq >> 8; b[7] = seq & 255; b[8] = b[8] & 63 | 128; return enc === U || enc === "hex" ? dash(hex(b)) : enc === "buffer" ? B.from(b) : B.from(b).toString(enc); };
const call = (cb, f) => { let r, e = null; try { r = f(); } catch (x) { e = x; } setImmediate(() => { if (e) cb(e); else cb(null, r); }); };
const cbIs = (f, name = "callback") => { if (typeof f !== "function") throw E("ERR_INVALID_ARG_TYPE", name, "function", f); };
const randomBytes = (n, cb) => { if (typeof n !== "number") throw E("ERR_INVALID_ARG_TYPE", "size", "number", n); if (!(n >= 0 && n <= 2147483647)) throw E("ERR_OUT_OF_RANGE", "size", ">= 0 && <= 2147483647", n); if (cb !== U) { cbIs(cb); call(cb, () => fill(B.alloc(Math.trunc(n)))); return; } return fill(B.alloc(Math.trunc(n))); };
const isBuf = (v, name) => { if (!(v instanceof ArrayBuffer || v instanceof SharedArrayBuffer || ArrayBuffer.isView(v))) throw E("ERR_INVALID_ARG_TYPE", name, ["ArrayBuffer", "ArrayBufferView"], v); };
const span = (v, at = 0, n) => { const el = v.BYTES_PER_ELEMENT ?? 1, len = v.byteLength; if (typeof at !== "number") throw E("ERR_INVALID_ARG_TYPE", "offset", "number", at); at *= el; if (!(at >= 0 && at <= Math.min(len, 2147483647))) throw E("ERR_OUT_OF_RANGE", "offset", ">= 0 && <= " + Math.min(len, 2147483647), at); if (n === U) n = len - at; else { if (typeof n !== "number") throw E("ERR_INVALID_ARG_TYPE", "size", "number", n); n *= el; if (!(n >= 0 && n <= 2147483647)) throw E("ERR_OUT_OF_RANGE", "size", ">= 0 && <= 2147483647", n); if (n + at > len) throw E("ERR_OUT_OF_RANGE", "size + offset", "<= " + len, n + at); } return [Math.trunc(at), Math.trunc(n)]; };
const randomFillSync = (v, at, n) => { isBuf(v, "buf"); return fill(v, ...span(v, at, n)); };
const randomFill = (v, at, n, cb) => { isBuf(v, "buf"); if (typeof at === "function") { cb = at; at = 0; n = U; } else if (typeof n === "function") { cb = n; n = U; } cbIs(cb); const s = span(v, at, n); call(cb, () => fill(v, ...s)); };
const randomInt = (a, b, cb) => {
  if (b === U || typeof b === "function") { cb = b; b = a; a = 0; }
  if (cb !== U) cbIs(cb);
  if (!Number.isSafeInteger(a)) throw E("ERR_INVALID_ARG_TYPE", "min", "a safe integer", a); if (!Number.isSafeInteger(b)) throw E("ERR_INVALID_ARG_TYPE", "max", "a safe integer", b);
  if (b <= a) throw coded(RangeError, "ERR_OUT_OF_RANGE", "The value of \"max\" is out of range. It must be greater than the value of \"min\" (" + a + "). Received " + b);
  const n = b - a;
  if (n > 281474976710655) throw E("ERR_OUT_OF_RANGE", "max - min", "<= 281474976710655", n);
  const top = 281474976710656 - 281474976710656 % n, one = () => { for (;;) { const u = fill(new Uint8Array(6)); let x = 0; for (const c of u) x = x * 256 + c; if (x < top) return a + x % n; } };
  if (!cb) return one();
  call(cb, one);
};

// ---- derivation
const text = (v, name) => typeof v === "string" ? N.bytesOf(B.from(v)) : v instanceof ArrayBuffer || v instanceof SharedArrayBuffer || ArrayBuffer.isView(v) ? N.bytesOf(v) : (() => { throw E("ERR_INVALID_ARG_TYPE", name, ["string", "ArrayBuffer", "Buffer", "TypedArray", "DataView"], v); })();
const digestOf = d => { if (typeof d !== "string") throw E("ERR_INVALID_ARG_TYPE", "digest", "string", d); const n = find(d); if (n < 0) throw coded(TE, "ERR_CRYPTO_INVALID_DIGEST", "Invalid digest: " + d); return n; };
const pbkdf2Args = (pw, salt, iter, len, d) => { if (typeof d !== "string") throw E("ERR_INVALID_ARG_TYPE", "digest", "string", d); pw = text(pw, "password"); salt = text(salt, "salt"); whole(iter, "iterations", 1, 2147483647); whole(len, "keylen", 0, 2147483647); return [digestOf(d), pw.slice(), salt.slice(), iter, len]; };
const pbkdf2Sync = (...a) => buf(H.pbkdf2(...pbkdf2Args(...a)));
const pbkdf2 = (pw, salt, iter, len, d, cb) => { if (typeof d === "function") { cb = d; d = U; } cbIs(cb); const a = pbkdf2Args(pw, salt, iter, len, d); call(cb, () => buf(H.pbkdf2(...a))); };
const scryptArgs = (pw, salt, len, o) => {
  pw = text(pw, "password"); salt = text(salt, "salt"); whole(len, "keylen", 0, 2147483647);
  let NN = 16384, r = 8, p = 1, max = 33554432;
  if (o) { const two = (a, b, d) => { if (o[a] !== U && o[b] !== U) throw coded(TE, "ERR_INCOMPATIBLE_OPTION_PAIR", "Option \"" + a + "\" cannot be used in combination with option \"" + b + "\""); const k = o[a] !== U ? a : b; if (o[k] === U) return d; u32(o[k], k); return o[k] || d; }; NN = two("N", "cost", NN); r = two("r", "blockSize", r); p = two("p", "parallelization", p); if (o.maxmem !== U) { whole(o.maxmem, "maxmem", 0); max = o.maxmem; } }
  const fail = why => coded(RangeError, "ERR_CRYPTO_INVALID_SCRYPT_PARAMS", "Invalid scrypt params: " + why), lg = Math.log2(NN);
  if (NN < 2 || !Number.isInteger(lg) || p * r >= 2 ** 30) throw fail("error:06000085:public key routines:OPENSSL_internal:INVALID_PARAMETERS");
  if (128 * NN * r + 128 * r * p > max) throw fail("error:060000AC:public key routines:OPENSSL_internal:MEMORY_LIMIT_EXCEEDED");
  return [pw.slice(), salt.slice(), lg, r, p, 2 ** 40, len];
};
const scryptRun = a => { if (a[6] === 0) return B.alloc(0); const r = H.scrypt(...a); if (typeof r === "number") throw N.sysError(r, "scrypt"); return buf(r); };
const scryptSync = (pw, salt, len, o) => scryptRun(scryptArgs(pw, salt, len, o));
const scrypt = (pw, salt, len, o, cb) => { if (typeof o === "function") { cb = o; o = U; } const a = scryptArgs(pw, salt, len, o); cbIs(cb); call(cb, () => scryptRun(a)); };
const mac = (a, k, ...d) => { const s = H.make(a, k); for (const x of d) H.update(s, x); return new Uint8Array(H.final(s)); };
const hkdfRaw = (a, key, salt, info, len) => { const n = size(a), prk = mac(a, salt.length ? salt : new Uint8Array(n), key), out = new Uint8Array(len); let t = new Uint8Array(0); for (let i = 1, at = 0; at < len; i++, at += n) { t = mac(a, prk, t, info, new Uint8Array([i])); out.set(t.subarray(0, Math.min(n, len - at)), at); } return out.buffer; };
const hkdfArgs = (d, key, salt, info, len) => { if (typeof d !== "string") throw E("ERR_INVALID_ARG_TYPE", "digest", "string", d); const k = keyBytes(key, U, "ikm").slice(), s = text(salt, "salt").slice(), i = text(info, "info").slice(); whole(len, "length", 0, 2147483647); if (i.length > 1024) throw coded(RangeError, "ERR_OUT_OF_RANGE", "The value of \"info\" is out of range. It must be must not contain more than 1024 bytes. Received " + i.length); const a = digestOf(d); if (len > size(a) * 255) throw coded(RangeError, "ERR_CRYPTO_INVALID_KEYLEN", "Invalid key length"); return [a, k, s, i, len]; };
const hkdfSync = (...a) => hkdfRaw(...hkdfArgs(...a)), hkdf = (d, k, s, i, n, cb) => { cbIs(cb); const a = hkdfArgs(d, k, s, i, n); call(cb, () => hkdfRaw(...a)); };
const timingSafeEqual = (a, b) => { for (const [v, n] of [[a, "buf1"], [b, "buf2"]]) if (!(v instanceof ArrayBuffer || ArrayBuffer.isView(v))) throw coded(TE, "ERR_INVALID_ARG_TYPE", "The \"" + n + "\" argument must be an instance of ArrayBuffer, Buffer, TypedArray, or DataView."); a = N.bytesOf(a); b = N.bytesOf(b); if (a.length !== b.length) throw coded(RangeError, "ERR_CRYPTO_TIMING_SAFE_EQUAL_LENGTH", "Input buffers must have the same byte length"); let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; };

// ---- keys: only secret ones
const RAW = Symbol("raw"), ME = Symbol();
const secretOf = k => { if (!(k instanceof SecretKeyObject)) throw E("ERR_CRYPTO_INVALID_KEY_OBJECT_TYPE", k.type, "secret"); return k[RAW]; };
class KeyObject {
  constructor(t, h) { if (t !== "secret" && t !== "public" && t !== "private") throw E("ERR_INVALID_ARG_VALUE", "type", t); if (h !== ME) throw E("ERR_INVALID_ARG_TYPE", "handle", "object", h); N.define(this, "type", { value: t, enumerable: true }); }
  static from(k) { if (!(k instanceof CryptoKey)) throw E("ERR_INVALID_ARG_TYPE", "key", "CryptoKey", k); return secret(k[RAW]); }
}
class SecretKeyObject extends KeyObject {
  constructor(b) { super("secret", ME); N.define(this, RAW, { value: b }); }
  get symmetricKeySize() { return this[RAW].length; }
  export(o) { if (o !== U) { if (o === null || typeof o !== "object") throw E("ERR_INVALID_ARG_TYPE", "options", "object", o); if (o.format !== U && o.format !== "buffer" && o.format !== "jwk") throw E("ERR_INVALID_ARG_VALUE", "options.format", o.format, "must be one of: undefined, 'buffer', 'jwk'"); if (o.format === "jwk") return { kty: "oct", k: B.from(this[RAW]).toString("base64url") }; } return B.from(this[RAW]); }
  equals(k) { if (!(k instanceof KeyObject)) throw E("ERR_INVALID_ARG_TYPE", "otherKeyObject", "KeyObject", k); return k.type === "secret" && k[RAW].length === this[RAW].length && timingSafeEqual(k[RAW], this[RAW]); }
  toCryptoKey(a, ext, uses) { return new CryptoKey(ME, "secret", ext, typeof a === "string" ? { name: a } : a, uses, this[RAW]); }
}
const secret = b => { const c = new Uint8Array(b.length); c.set(b); return new SecretKeyObject(c); };
const createSecretKey = (k, enc) => secret(typeof k === "string" ? N.bytesOf(B.from(k, enc)) : k instanceof ArrayBuffer || ArrayBuffer.isView(k) ? N.bytesOf(k) : (() => { throw E("ERR_INVALID_ARG_TYPE", "key", ["string", "ArrayBuffer", "Buffer", "TypedArray", "DataView"], k); })());
const genSecret = (t, o) => { if (typeof t !== "string") throw E("ERR_INVALID_ARG_TYPE", "type", "string", t); if (o === null || typeof o !== "object") throw E("ERR_INVALID_ARG_TYPE", "options", "object", o); if (t === "hmac") whole(o.length, "options.length", 8, 2147483647); else if (t === "aes") { if (![128, 192, 256].includes(o.length)) throw E("ERR_INVALID_ARG_VALUE", "options.length", o.length, "must be one of: 128, 192, 256"); } else throw E("ERR_INVALID_ARG_VALUE", "type", t, "must be a supported key type"); return secret(fill(new Uint8Array(Math.floor(o.length / 8)))); };
class CryptoKey { #i; constructor(me, type, ext, algorithm, usages, raw) { if (me !== ME) throw new TE("Illegal constructor"); this.#i = { type, ext, algorithm, usages }; N.define(this, RAW, { value: raw }); } get type() { return this.#i.type; } get extractable() { return this.#i.ext; } get algorithm() { return this.#i.algorithm; } get usages() { return this.#i.usages; } }

// ---- crypto.subtle
const dom = (m, n) => new DOMException(m, n), algo = a => { const o = typeof a === "string" ? { name: a } : a; if (o === null || typeof o !== "object" || o.name === U) throw new TE("Member AlgorithmIdentifier.name is required and must be an instance of DOMString"); return o; };
const webHash = h => { const n = String(typeof h === "object" && h !== null ? h.name : h).toUpperCase(), i = { "SHA-1": 3, "SHA-224": 4, "SHA-256": 5, "SHA-384": 6, "SHA-512": 7, "SHA3-256": 11, "SHA3-384": 12, "SHA3-512": 13 }[n]; if (i === U) throw dom("Unrecognized algorithm name", "NotSupportedError"); return [i, n]; };
const src = v => { if (!(v instanceof ArrayBuffer || v instanceof SharedArrayBuffer || ArrayBuffer.isView(v))) throw new TE("The data argument must be an instance of ArrayBuffer or ArrayBufferView"); return N.bytesOf(v); };
const need = (k, name, use) => { if (!(k instanceof CryptoKey)) throw new TE("key is not a CryptoKey"); if (k.algorithm.name.toUpperCase() !== name.toUpperCase()) throw dom("CryptoKey doesn't match AlgorithmIdentifier", "InvalidAccessError"); if (!k.usages.includes(use)) throw dom("CryptoKey doesn't support " + ({ sign: "signing", verify: "verification", deriveBits: "bits derivation", deriveKey: "CryptoKey derivation" }[use] ?? use), "InvalidAccessError"); };
const notYet = n => dom("cxbun: crypto.subtle has no " + n + " yet", "NotSupportedError");
const derive = async (a, k, bits, use) => { a = algo(a); need(k, a.name, use); const n = a.name.toUpperCase(); if (bits === null || bits % 8) throw dom("length must be a multiple of 8", "OperationError"); if (n === "PBKDF2") return H.pbkdf2(webHash(a.hash)[0], k[RAW], src(a.salt), a.iterations, bits / 8); if (n === "HKDF") return hkdfRaw(webHash(a.hash)[0], k[RAW], src(a.salt), src(a.info), bits / 8); throw notYet(a.name); };
const keySize = a => { const n = a.name.toUpperCase(); return n === "HMAC" ? a.length ?? 8 * block(webHash(a.hash)[0]) : a.length; };
class SubtleCrypto {
  constructor(k) { if (k !== ME) throw new TE("Illegal constructor"); }
  async digest(a, v) { const i = webHash(algo(a).name)[0], s = H.make(i); H.update(s, src(v)); return H.final(s); }
  async importKey(f, k, a, ext, uses) {
    a = algo(a); const n = a.name.toUpperCase(); let b;
    if (!["HMAC", "PBKDF2", "HKDF", "AES-CBC", "AES-GCM", "AES-CTR", "AES-KW"].includes(n)) throw notYet(a.name);
    if (f === "raw") b = src(k).slice(); else if (f === "jwk") { if (k?.kty !== "oct") throw dom("JWK's kty is not oct", "DataError"); b = new Uint8Array(B.from(k.k, "base64url")); } else throw dom("Unsupported key format", "NotSupportedError");
    if (!uses.length) throw dom("Usages cannot be empty when importing a secret or private CryptoKey", "SyntaxError");
    const g = { name: n }; if (n === "HMAC") { g.hash = { name: webHash(a.hash)[1] }; g.length = a.length ?? b.length * 8; if (!b.length) throw dom("Data provided to an operation does not meet requirements", "DataError"); } else if (n.startsWith("AES")) { g.length = b.length * 8; if (![128, 192, 256].includes(g.length)) throw dom("Data provided to an operation does not meet requirements", "DataError"); } else if (ext) throw dom("extractable must be false", "SyntaxError");
    return new CryptoKey(ME, "secret", !!ext, g, [...uses], b);
  }
  async exportKey(f, k) { if (!(k instanceof CryptoKey)) throw new TE("key is not a CryptoKey"); if (!k.extractable) throw dom("The CryptoKey is nonextractable", "InvalidAccessError"); if (f === "raw") return k[RAW].slice().buffer; if (f !== "jwk") throw dom("Unsupported key format", "NotSupportedError"); const a = k.algorithm; return { alg: a.name === "HMAC" ? "HS" + a.hash.name.slice(4) : "A" + a.length + a.name.slice(4), ext: true, k: B.from(k[RAW]).toString("base64url"), key_ops: [...k.usages], kty: "oct" }; }
  async generateKey(a, ext, uses) { a = algo(a); const n = a.name.toUpperCase(); if (n !== "HMAC" && !n.startsWith("AES-")) throw notYet("key pair of " + a.name); if (!uses?.length) throw dom("Usages cannot be empty when creating a key.", "SyntaxError"); const bits = keySize(a); if (n !== "HMAC" && ![128, 192, 256].includes(bits)) throw dom("The operation failed for an operation-specific reason", "OperationError"); return this.importKey("raw", fill(new Uint8Array(bits / 8)), { ...a, length: bits }, ext, uses); }
  async sign(a, k, v) { a = algo(a); if (a.name.toUpperCase() !== "HMAC") throw notYet(a.name); need(k, "HMAC", "sign"); return mac(webHash(k.algorithm.hash)[0], k[RAW], src(v)).buffer; }
  async verify(a, k, s, v) { a = algo(a); if (a.name.toUpperCase() !== "HMAC") throw notYet(a.name); need(k, "HMAC", "verify"); const m = mac(webHash(k.algorithm.hash)[0], k[RAW], src(v)), g = src(s); return m.length === g.length && timingSafeEqual(m, g); }
  async deriveBits(a, k, n) { return derive(a, k, n, "deriveBits"); }
  async deriveKey(a, k, d, ext, uses) { d = algo(d); return this.importKey("raw", await derive(a, k, keySize(d), "deriveKey"), d, ext, uses); }
  async encrypt(a) { throw notYet(algo(a).name); } async decrypt(a) { throw notYet(algo(a).name); } async wrapKey() { throw notYet("wrapKey"); } async unwrapKey() { throw notYet("unwrapKey"); }
}
const subtle = new SubtleCrypto(ME);
class Crypto {
  constructor(k) { if (k !== ME) throw new TE("Illegal constructor"); }
  get subtle() { return subtle; }
  getRandomValues(v) { if (!arguments.length) throw E("ERR_MISSING_ARGS", "typedArray"); if (!ArrayBuffer.isView(v) && !(v instanceof ArrayBuffer)) throw new TE("The data argument must be an integer-type TypedArray"); if (v instanceof Float32Array || v instanceof Float64Array || v instanceof DataView || v instanceof Float16Array) throw dom("The data argument must be an integer-type TypedArray", "TypeMismatchError"); return fill(v); }
  randomUUID() { return randomUUID(); } timingSafeEqual(a, b) { return timingSafeEqual(a, b); }
}
for (const [C, n] of [[Crypto, "Crypto"], [SubtleCrypto, "SubtleCrypto"], [CryptoKey, "CryptoKey"]]) { N.define(C.prototype, Symbol.toStringTag, { value: n, configurable: true }); N.shown.add(C); for (const k of Reflect.ownKeys(C.prototype)) if (typeof k === "string" && k !== "constructor") N.define(C.prototype, k, { ...O.getOwnPropertyDescriptor(C.prototype, k), enumerable: true }); }
const missing = name => N.named(name, function () { throw new Error("cxbun: crypto." + name + " is not there yet"); });
const binding = { getCurves: () => ["secp224r1", "prime256v1", "secp384r1", "secp521r1", "secp256k1"], getHashes: () => HASHES.slice(), oneShotDigest,  Hmac, Hash, hkdf, hkdfSync, KeyObject, createSecretKey, generateKey: (t, o, cb) => { cbIs(cb); const k = genSecret(t, o); setImmediate(() => cb(null, k)); }, generateKeySync: genSecret };
for (const k of "certVerifySpkac certExportPublicKey certExportChallenge".split(" ")) binding[k] = missing(k);
let ciphers;
N.cipherPart = () => ciphers ??= N.load("cipher")(N, G);
N.cryptoParts = { data, keyBytes, coded, KeyObject, SecretKeyObject, CryptoKey, RAW, ME, find, NAMES, call, cbIs, secretOf };
let pairs;
for (const k of "Sign sign Verify verify ECDH DiffieHellman DiffieHellmanGroup diffieHellman checkPrime checkPrimeSync generatePrime generatePrimeSync publicEncrypt publicDecrypt privateEncrypt privateDecrypt createPublicKey createPrivateKey generateKeyPair generateKeyPairSync X509Certificate".split(" ")) N.define(binding, k, { enumerable: true, configurable: true, get: () => (pairs ??= N.load("asym")(N, G)).binding[k] });
for (const k of ["Cipher", "getCiphers", "getCipherInfo"]) N.define(binding, k, { enumerable: true, configurable: true, get: () => N.cipherPart()[k] });
N.cryptoBinding = binding;
N.cryptoRest = { pbkdf2, pbkdf2Sync, randomInt, randomUUID, randomUUIDv7: uuid7, randomBytes, randomFillSync, randomFill, secureHeapUsed: () => ({ total: 0, used: 0, utilization: 0, min: 0 }), getFips: () => 0, setFips() {}, setEngine() {}, scrypt, scryptSync, argon2: missing("argon2"), argon2Sync: missing("argon2Sync") };
N.timingSafeEqual = timingSafeEqual;
return { crypto: new Crypto(ME), Crypto, SubtleCrypto, CryptoKey, bun: { ...bunClasses, randomUUIDv7: uuid7 } };
