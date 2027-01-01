// The ciphers of node:crypto over bun/jscipher.cx: blocks that are not full yet, padding, and the tags of GCM. The names, numbers and
// errors are those of Bun 1.5.0.
const C = N.ciphers, B = G.Buffer, U = undefined, TE = TypeError, { data, keyBytes, coded } = N.cryptoParts, E = N.codeError;
const AES = 0, DES = 1, BF = 2, RC2 = 3, RC4 = 4, MODES = ["ecb", "cbc", "ctr", "cfb", "ofb", "gcm"], GCM = 5;
const all = new Map();
const put = (name, alg, mode, nid, key, block, iv, shown = name) => { all.set(name, { alg, mode, nid, key, block, iv, name: shown }); };
for (const [bits, ids] of [[128, [418, 419, 904, 421, 420, 895]], [192, [422, 423, 905, 0, 424, 898]], [256, [426, 427, 906, 429, 428, 901]]])
  MODES.forEach((m, i) => { if (ids[i]) put("aes-" + bits + "-" + m, AES, i, ids[i], bits / 8, i < 2 ? 16 : 1, i === 0 ? U : i === GCM ? 12 : 16, i === GCM ? "id-aes" + bits + "-gcm" : U); });
put("bf-cbc", BF, 1, 91, 16, 8, 8); put("bf-cfb", BF, 3, 93, 16, 1, 8); put("bf-ecb", BF, 0, 92, 16, 8, 8);
put("des-cbc", DES, 1, 31, 8, 8, 8); put("des-ecb", DES, 0, 29, 8, 8); put("des-ede", DES, 0, 32, 16, 8); put("des-ede-cbc", DES, 1, 43, 16, 8, 8); put("des-ede3", DES, 0, 33, 24, 8); put("des-ede3-cbc", DES, 1, 44, 24, 8, 8);
put("rc2-cbc", RC2, 1, 37, 16, 8, 8); put("rc4", RC4, U, 5, 16, U, U);
const LIST = [...all.keys()].sort();
for (const [a, b] of [["aes128", "aes-128-cbc"], ["aes192", "aes-192-cbc"], ["aes256", "aes-256-cbc"], ["des3", "des-ede3-cbc"]]) all.set(a, all.get(b));
const find = n => all.get(n.toLowerCase());
const getCiphers = () => LIST.slice();
const number = (v, name) => { if (typeof v !== "number") throw E("ERR_INVALID_ARG_TYPE", name, "number", v); return v; };
const getCipherInfo = (n, o) => {
  if (typeof n !== "string" && typeof n !== "number") throw E("ERR_INVALID_ARG_TYPE", "nameOrNid", ["string", "number"], n);
  const c = typeof n === "string" ? find(n) : [...all.values()].find(x => x.nid === n);
  let key, iv;
  if (o !== U) {
    if (o === null || typeof o !== "object") throw E("ERR_INVALID_ARG_TYPE", "options", "object", o);
    if (o.keyLength !== U) key = number(o.keyLength, "options.keyLength");
    if (o.ivLength !== U) iv = number(o.ivLength, "options.ivLength");
  }
  if (!c || key !== U && key !== c.key || iv !== U && (c.mode === GCM ? !(iv > 0) : iv !== c.iv)) return U;
  const r = { __proto__: null, mode: MODES[c.mode] ?? "stream", name: c.name, nid: c.nid, keyLength: c.key };
  r.blockSize = c.block || U;
  r.ivLength = c.iv ? iv ?? c.iv : U;
  return r;
};
const state = (what, e = Error) => coded(e, "ERR_CRYPTO_INVALID_STATE", "Invalid state" + (what ? " for operation " + what : ""));
const ossl = (n, name) => Object.assign(coded(Error, "ERR_OSSL_" + name, "error:1e0000" + n + ":Cipher functions:OPENSSL_internal:" + name), { library: "Cipher functions", function: "OPENSSL_internal", reason: name });
const tagSize = n => n === 4 || n === 8 || n >= 12 && n <= 16, badTag = n => coded(TE, "ERR_CRYPTO_INVALID_AUTH_TAG", "Invalid authentication tag length: " + n);
const KINDS = ["Buffer", "TypedArray", "DataView"];
const lengths = (a, n) => { const b = new DataView(new ArrayBuffer(16)); b.setBigUint64(0, BigInt(a) * 8n); b.setBigUint64(8, BigInt(n) * 8n); return new Uint8Array(b.buffer); };
// GHASH of bytes that come in any portions
class Sum {
  constructor(h) { this.h = h; this.y = new Uint8Array(16); this.rest = new Uint8Array(16); this.have = 0; this.size = 0; }
  add(b) {
    this.size += b.length;
    if (this.have) { const n = Math.min(16 - this.have, b.length); this.rest.set(b.subarray(0, n), this.have); this.have += n; b = b.subarray(n); if (this.have < 16) return; C.absorb(this.y, this.h, this.rest); this.have = 0; }
    const whole = b.length & -16;
    if (whole) C.absorb(this.y, this.h, b.subarray(0, whole));
    this.have = b.length - whole;
    this.rest.set(b.subarray(whole));
  }
  pad() { if (this.have) { C.absorb(this.y, this.h, this.rest.subarray(0, this.have)); this.have = 0; } const n = this.size; this.size = 0; return n; }
}
class Cipher {
  #k; #c; #seal; #iv; #at = 0; #rest = new Uint8Array(0); #padding = true; #done = false; #begun = false; #sum; #hide; #aad = 0; #tag; #size; #told = false;
  constructor(open, name, key, iv, o) {
    if (typeof name !== "string") throw E("ERR_INVALID_ARG_TYPE", "cipher", "string", name);
    const k = keyBytes(key, o?.encoding), v = iv === null ? null : typeof iv === "string" || ArrayBuffer.isView(iv) || iv instanceof ArrayBuffer ? data(iv, "iv", U, ["ArrayBuffer"]) : (() => { throw E("ERR_INVALID_ARG_TYPE", "iv", ["string", "ArrayBuffer", ...KINDS], iv); })();
    const want = o?.authTagLength;
    if (want !== U && want !== null && (typeof want !== "number" || want < 0 || want !== Math.trunc(want) || want > 0x7fffffff)) throw coded(TE, "ERR_INVALID_ARG_VALUE", "The property 'options.authTagLength' is invalid. Received " + N.inspect(want));
    const c = find(name);
    if (!c) throw coded(Error, "ERR_CRYPTO_UNKNOWN_CIPHER", "Unknown cipher");
    if (k.length !== c.key) throw coded(RangeError, "ERR_CRYPTO_INVALID_KEYLEN", "Invalid key length");
    if (c.mode === GCM ? !v?.length || v.length > 128 : (v?.length ?? 0) !== (c.iv ?? 0)) throw coded(TE, "ERR_CRYPTO_INVALID_IV", "Invalid initialization vector");
    if (c.mode === GCM) { if (want !== U && want !== null) { if (!tagSize(want)) throw badTag(want); this.#size = want; } }
    this.#c = c; this.#seal = !open;
    this.#k = C.make(c.alg, k, 8 * k.length);
    if (c.mode === GCM) {
      const s = new Uint8Array(C.start(k, v));
      this.#sum = new Sum(s.slice(0, 16)); this.#hide = s.slice(32);
      this.#iv = new Uint8Array(32); this.#iv.set(s.subarray(16, 32));
    } else if (v) { this.#iv = new Uint8Array(2 * v.length); this.#iv.set(v); } else this.#iv = new Uint8Array(0);
  }
  #run(b) { const c = this.#c, r = C.run(this.#k, c.mode ?? 0, this.#seal ? 1 : 0, this.#iv, b, this.#at); if (c.block === 1) this.#at = (this.#at + b.length) % (c.alg === AES ? 16 : 8); return B.from(r); }
  update(v, enc) {
    if (typeof v !== "string" && !ArrayBuffer.isView(v)) throw E("ERR_INVALID_ARG_TYPE", "data", ["string", ...KINDS], v);
    const b = data(v, "data", enc), c = this.#c;
    if (this.#done) throw new Error("Trying to add data in unsupported state");
    if (c.mode === GCM && !this.#begun) { this.#begun = true; this.#aad = this.#sum.pad(); }
    this.#begun = true;
    if (!(c.block > 1)) { if (this.#sum && !this.#seal) this.#sum.add(b); const r = this.#run(b); if (this.#sum && this.#seal) this.#sum.add(N.bytesOf(r)); return r; }
    // the last block of what is opened stays back: it may be the one with the padding
    const n = this.#rest.length + b.length, keep = n % c.block || (!this.#seal && this.#padding && n ? c.block : 0), all = new Uint8Array(n);
    all.set(this.#rest); all.set(b, this.#rest.length);
    this.#rest = all.slice(n - keep);
    return this.#run(all.subarray(0, n - keep));
  }
  final() {
    if (this.#done) throw state();
    this.#done = true;
    const c = this.#c, n = c.block;
    if (c.mode === GCM) {
      if (!this.#begun) this.#aad = this.#sum.pad();
      const size = this.#sum.pad(), t = (C.absorb(this.#sum.y, this.#sum.h, lengths(this.#aad, size)), this.#sum.y.map((x, i) => x ^ this.#hide[i]));
      if (this.#seal) this.#tag = B.from(t.subarray(0, this.#size ?? 16));
      else { let bad = this.#tag ? 0 : 1; for (let i = 0; i < (this.#tag?.length ?? 0); i++) bad |= t[i] ^ this.#tag[i]; if (bad) throw new Error("Unsupported state or unable to authenticate data"); }
      return B.alloc(0);
    }
    if (!(n > 1)) return B.alloc(0);
    const have = this.#rest.length;
    if (this.#seal) {
      if (!this.#padding) { if (have) throw ossl("6a", "DATA_NOT_MULTIPLE_OF_BLOCK_LENGTH"); return B.alloc(0); }
      const last = new Uint8Array(n).fill(n - have);
      last.set(this.#rest);
      return this.#run(last);
    }
    if (!this.#padding) { if (have % n) throw ossl("6a", "DATA_NOT_MULTIPLE_OF_BLOCK_LENGTH"); return have ? this.#run(this.#rest) : B.alloc(0); }
    if (have !== n) throw ossl("7b", "WRONG_FINAL_BLOCK_LENGTH");
    const d = this.#run(this.#rest), p = d[n - 1];
    let bad = p === 0 || p > n ? 1 : 0;
    for (let i = 1; i <= n; i++) bad |= i <= p ? d[n - i] ^ p : 0;
    if (bad) throw ossl("65", "BAD_DECRYPT");
    return d.subarray(0, n - p);
  }
  setAutoPadding(on) { if (this.#done) throw state("setAutoPadding"); this.#padding = on === U ? true : !!on; }
  getAuthTag() { if (!this.#done || !this.#seal || !this.#tag) throw state("getAuthTag"); return this.#tag; }
  setAuthTag(t, enc) {
    const b = typeof t === "string" || ArrayBuffer.isView(t) || t instanceof ArrayBuffer ? data(t, "buffer", enc, ["ArrayBuffer"]) : (() => { throw E("ERR_INVALID_ARG_TYPE", "buffer", ["string", "ArrayBuffer", ...KINDS], t); })();
    if (this.#c.mode !== GCM || this.#seal || this.#done || this.#tag) throw state("setAuthTag");
    if (!tagSize(b.length) || this.#size === U && b.length !== 16 || this.#size !== U && b.length !== this.#size) throw badTag(b.length);
    this.#tag = b.slice();
  }
  setAAD(v, o) {
    const b = typeof v === "string" || ArrayBuffer.isView(v) || v instanceof ArrayBuffer ? data(v, "buffer", o?.encoding, ["ArrayBuffer"]) : (() => { throw E("ERR_INVALID_ARG_TYPE", "buffer", ["string", "ArrayBuffer", ...KINDS], v); })();
    if (this.#c.mode !== GCM || this.#done || this.#begun) throw state("setAAD");
    this.#sum.add(b);
  }
}
return { find, Cipher, getCiphers, getCipherInfo, C, AES, DES, BF, RC2, RC4 };
