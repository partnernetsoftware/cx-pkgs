// crypto.subtle: the Web Cryptography API over js/keys.js, js/asym.js and js/cipher.js. Which names, forms, uses and lengths go, in
// what order that is looked at, and every text follow Bun's src/jsc/bindings/webcrypto.
N.library();
const O = Object, TE = TypeError, U = undefined, B = G.Buffer, H = N.hash, E = (...a) => N.codeError(...a);
const { CryptoKey, slot, ME, hkdfRaw } = N.cryptoParts, A = N.asymParts(), K = N.keys, { P, CURVES } = K, { coded } = K;
const NS = "NotSupportedError", OP = "OperationError", DATA = "DataError", SYN = "SyntaxError", ACC = "InvalidAccessError";
// what goes wrong inside: a name, and a text or none; who calls knows the text for none
class Fail { constructor(name, text, cause) { this.name = name; this.text = text; this.cause = cause; } }
const fail = (name, text = "") => { throw new Fail(name, text); };
const LATER = { [NS]: "The algorithm is not supported", [ACC]: "The requested operation is not valid for the provided key", [DATA]: "Data provided to an operation does not meet requirements", [OP]: "The operation failed for an operation-specific reason", [SYN]: "A required parameter was missing or out-of-range" };
const ATONCE = { [NS]: "The operation is not supported.", [DATA]: "Provided data is inadequate.", [OP]: "The operation failed for an operation-specific reason.", [SYN]: "The string did not match the expected pattern.", [ACC]: "The object does not support the operation or argument." };
const shown = (e, texts = LATER) => e instanceof Fail ? new DOMException(e.text || texts[e.name], e.cause ? { name: e.name, cause: e.cause } : e.name) : e;

// ---- arguments
const plain = () => { throw new TE("Type error"); };
const view = v => v instanceof ArrayBuffer || ArrayBuffer.isView(v) ? (v.buffer ?? v).detached ? new Uint8Array(0) : N.bytesOf(v).slice() : plain();
const ranged = (v, max) => { const n = Number(v); if (Number.isFinite(n)) { const t = Math.trunc(n); if (t >= 0 && t <= max) return t; } if (max === 255) plain(); throw new TE("Value " + n + " is outside the range [0, " + max + "]"); };
const member = (o, k, dict, kind, f, shownAs = k) => { const v = o[k]; if (v === U) throw coded(TE, "ERR_MISSING_OPTION", "Member " + dict + "." + shownAs + " is required and must be an instance of " + kind); return f(v); };
const maybe = (o, k, f) => { const v = o[k]; return v === U ? U : f(v); };
const BYTES = "(ArrayBufferView or ArrayBuffer)", HASHLIKE = "(object or DOMString)", u8 = v => ranged(v, 255), u16 = v => ranged(v, 65535), u32 = v => ranged(v, 4294967295);
const USE = ["encrypt", "decrypt", "sign", "verify", "deriveKey", "deriveBits", "wrapKey", "unwrapKey", "encapsulateKey", "encapsulateBits", "decapsulateKey", "decapsulateBits"];
const [ENCRYPT, DECRYPT, SIGN, VERIFY, DERIVEKEY, DERIVEBITS, WRAP, UNWRAP, ENCAPKEY, ENCAPBITS, DECAPKEY, DECAPBITS] = USE.map((_, i) => 1 << i), DERIVE = DERIVEKEY | DERIVEBITS;
const list = v => { if (v === null || typeof v !== "object" && typeof v !== "function" || typeof v[Symbol.iterator] !== "function") throw coded(TE, "ERR_INVALID_ARG_TYPE", "Value is not a sequence"); return [...v]; };
const uses = v => { let r = 0; for (const x of list(v)) { const i = USE.indexOf(String(x)); if (i < 0) throw new TE("value must be enumeration (string)"); r |= 1 << i; } return r; };
const useNames = m => USE.filter((_, i) => m >> i & 1);
const pick = v => v !== null && (typeof v === "object" || typeof v === "function") ? v : String(v);

// ---- names of algorithms, and what each operation reads of them
const NAMES = ["RSAES-PKCS1-v1_5", "RSASSA-PKCS1-v1_5", "RSA-PSS", "RSA-OAEP", "ECDSA", "ECDH", "AES-CTR", "AES-CBC", "AES-GCM", "AES-CFB-8", "AES-KW", "HMAC", "SHA-1", "SHA-224", "SHA-256", "SHA-384", "SHA-512", "SHA3-256", "SHA3-384", "SHA3-512", "HKDF", "PBKDF2", "Ed25519", "X25519", "ChaCha20-Poly1305", "ML-DSA-44", "ML-DSA-65", "ML-DSA-87", "ML-KEM-768", "ML-KEM-1024"];
const byName = new Map(NAMES.map(n => [n.toUpperCase(), n]));
const HASH = { "SHA-1": 3, "SHA-224": 4, "SHA-256": 5, "SHA-384": 6, "SHA-512": 7, "SHA3-256": 11, "SHA3-384": 12, "SHA3-512": 13 }, BLOCK = { "SHA-1": 512, "SHA-224": 512, "SHA-256": 512, "SHA-384": 1024, "SHA-512": 1024, "SHA3-256": 1088, "SHA3-384": 832, "SHA3-512": 576 };
const RSA = ["RSASSA-PKCS1-v1_5", "RSA-PSS", "RSA-OAEP"], ECS = ["ECDSA", "ECDH"], AES = ["AES-CTR", "AES-CBC", "AES-GCM", "AES-CFB-8", "AES-KW"], DSA = ["ML-DSA-44", "ML-DSA-65", "ML-DSA-87"], KEM = ["ML-KEM-768", "ML-KEM-1024"], isDsa = n => DSA.includes(n), isKem = n => KEM.includes(n), isAkp = n => isDsa(n) || isKem(n);
const hashOf = dict => o => member(o, "hash", dict, HASHLIKE, v => pick(v)), resolve = h => normal(h, "digest").id;
const none = () => ({});
const iv = dict => o => ({ iv: member(o, "iv", dict, BYTES, view) }), aead = dict => o => ({ aad: maybe(o, "additionalData", view), ...iv(dict)(o), tag: maybe(o, "tagLength", u8) });
const withHash = (dict, more = none) => o => { const r = more(o), h = hashOf(dict)(o); return { ...r, h }; };
const curve = o => ({ curve: member(o, "namedCurve", "EcKeyParams", "DOMString", String) }), hmacKey = o => ({ h: hashOf("HmacKeyParams")(o), bits: maybe(o, "length", u32) }), aesKey = o => ({ bits: member(o, "length", "AesKeyParams", "unsigned short", u16) });
const peer = dict => o => { const v = o.public; if (v === U) throw coded(TE, "ERR_MISSING_OPTION", "Member " + dict + ".publicKey is required and must be an instance of CryptoKey"); const k = slot(v, true); if (!k) throw coded(TE, "ERR_INVALID_ARG_TYPE", "Member " + dict + ".publicKey must be an instance of CryptoKey"); return { peer: k }; };
const set = (names, f) => O.fromEntries(names.map(n => [n, f]));
const crypt = { "RSA-OAEP": o => ({ label: maybe(o, "label", view) }), "AES-CBC": iv("AesCbcCfbParams"), "AES-CFB-8": iv("AesCbcCfbParams"), "AES-CTR": o => ({ iv: member(o, "counter", "AesCtrParams", BYTES, view), bits: member(o, "length", "AesCtrParams", "octet", u8) }), "AES-GCM": aead("AesGcmParams"), "ChaCha20-Poly1305": aead("AeadParams") };
const signing = { "RSASSA-PKCS1-v1_5": none, HMAC: none, Ed25519: none, ECDSA: withHash("EcdsaParams"), "RSA-PSS": o => ({ salt: member(o, "saltLength", "RsaPssParams", "unsigned long", u32) }), ...set(DSA, o => ({ context: maybe(o, "context", view) })) };
const kw = { "AES-KW": none }, kem = set(KEM, none);
const OPS = {
  encrypt: crypt, decrypt: crypt, sign: signing, verify: signing, digest: set(O.keys(HASH), none), wrapKey: kw, unwrapKey: kw, encapsulate: kem, decapsulate: kem,
  generateKey: { ...set(RSA, withHash("RsaHashedKeyGenParams", o => ({ bits: member(o, "modulusLength", "RsaHashedKeyGenParams", "unsigned long", u32), e: member(o, "publicExponent", "RsaHashedKeyGenParams", "Uint8Array", v => v instanceof Uint8Array ? N.bytesOf(v).slice() : plain()) }))), ...set(AES, aesKey), HMAC: hmacKey, ...set(ECS, curve), ...set(["Ed25519", "X25519", "ChaCha20-Poly1305", ...DSA, ...KEM], none) },
  deriveBits: { ECDH: peer("EcdhKeyDeriveParams"), X25519: peer("X25519Params"), HKDF: o => ({ h: hashOf("HkdfParams")(o), info: member(o, "info", "HkdfParams", BYTES, view), salt: member(o, "salt", "HkdfParams", BYTES, view) }), PBKDF2: o => ({ h: hashOf("Pbkdf2Params")(o), rounds: member(o, "iterations", "Pbkdf2Params", "unsigned long", u32), salt: member(o, "salt", "Pbkdf2Params", BYTES, view) }) },
  importKey: { ...set(RSA, withHash("RsaHashedImportParams")), ...set([...AES, "Ed25519", "X25519", "ChaCha20-Poly1305", "HKDF", "PBKDF2", ...DSA, ...KEM], none), HMAC: hmacKey, ...set(ECS, curve) },
  keyLength: { ...set(AES, aesKey), HMAC: hmacKey, ...set(["HKDF", "PBKDF2", "ChaCha20-Poly1305"], none) },
};
const normal = (a, op) => {
  const o = typeof a === "string" ? { __proto__: null, name: a } : a, id = byName.get(member(o, "name", "CryptoAlgorithmParameters", "DOMString", String).toUpperCase());
  if (!id) fail(NS, "Unrecognized algorithm name");
  if (id === "RSAES-PKCS1-v1_5" && ["encrypt", "decrypt", "generateKey", "importKey"].includes(op)) fail(NS, "RSAES-PKCS1-v1_5 support is deprecated");
  if (!O.hasOwn(OPS[op], id)) fail(NS, "Unrecognized algorithm name");
  const r = OPS[op][id](o);
  if (r.h !== U) r.h = resolve(r.h);
  r.id = id;
  return r;
};

// ---- keys: { id, type, ext, uses, data } and hash or curve
const key = (id, type, ext, use, data, more) => ({ id, type, ext: !!ext, uses: use, data, ...more });
const algorithmOf = k => {
  const r = { name: k.id }, d = k.data;
  if (RSA.includes(k.id)) { r.modulusLength = K.modBits(d); r.publicExponent = K.cut(d.e); r.hash = { name: k.hash }; } else if (ECS.includes(k.id)) r.namedCurve = CURVES[d.c][1]; else if (k.id === "HMAC") { r.hash = { name: k.hash }; r.length = d.length * 8; } else if (AES.includes(k.id)) r.length = d.length * 8;
  return r;
};
N.cryptoKeyParts = { algorithmOf, useNames };
const wrapped = k => new CryptoKey(ME, k), checked = (k, text) => { if (k.type !== "public" && !k.uses) fail(SYN, text ?? "Usages cannot be empty when importing a " + k.type + " key."); return k; };
const MAKING = "Usages cannot be empty when creating a key.";
const b64 = s => /^[A-Za-z0-9_-]*$/.test(s) && s.length % 4 !== 1 ? new Uint8Array(B.from(s, "base64url")) : null, b64url = b => B.from(b).toString("base64url");
const JWK = ["alg", "crv", "d", "dp", "dq", "e", "ext", "k", "key_ops", "kty", "n", "oth", "p", "priv", "pub", "q", "qi", "use", "x", "y"];
const jwkIn = v => {
  const r = { __proto__: null };
  for (const n of JWK) { const x = v?.[n]; if (x === U) continue; r[n] = n === "ext" ? !!x : n === "key_ops" ? list(x).map(String) : n === "oth" ? list(x) : String(x); }
  if (r.key_ops) { r.uses = 0; for (const x of r.key_ops) { const i = USE.indexOf(x); if (i >= 0) r.uses |= 1 << i; } r.twice = new Set(r.key_ops).size !== r.key_ops.length; }
  return r;
};
const jwkOut = o => { const r = {}; for (const n of JWK) if (o[n] !== U) r[n] = o[n]; return r; };
const allows = (j, use, ext) => !(j.key_ops && (j.twice || (j.uses & use) !== use)) && !(j.ext === false && ext);
const only = (use, mask) => !(use & ~mask);
const RAW = ["raw", "raw-secret"], isRaw = f => RAW.includes(f);

// ---- keys that are only bytes
const AESBITS = [128, 192, 256], aesAlg = (id, n) => "A" + 8 * n + { "AES-CTR": "CTR", "AES-CBC": "CBC", "AES-GCM": "GCM", "AES-CFB-8": "CFB8", "AES-KW": "KW" }[id], aesUses = id => id === "AES-KW" ? WRAP | UNWRAP : ENCRYPT | DECRYPT | WRAP | UNWRAP;
const hmacAlg = h => h[3] === "-" ? "HS" + h.slice(4) : U;
const octets = (j, use, ext, sig, alg) => {
  if (j.kty === U) fail(DATA, "Invalid keyData");
  if (j.kty !== "oct") fail(DATA, "Invalid JWK \"kty\" Parameter");
  if (j.k === U) fail(DATA, "Invalid keyData");
  if (use && j.use !== U && j.use !== sig) fail(DATA, "Invalid JWK \"use\" Parameter");
  if (j.twice) fail(DATA, "Duplicate key operation");
  if (j.key_ops && (j.uses & use) !== use) fail(DATA, "Key operations and usage mismatch");
  if (j.ext === false && ext) fail(DATA, "JWK \"ext\" Parameter and extractable mismatch");
  if (j.alg !== U && j.alg !== alg) fail(DATA, "JWK \"alg\" does not match the requested algorithm");
  return b64(j.k);
};
const importers = {
  AES(f, d, a, ext, use) {
    if (!only(use, aesUses(a.id))) fail(SYN, "Unsupported key usage for an AES key");
    if (f === "jwk") {
      const b = d.kty === "oct" && d.k !== U ? b64(d.k) : null;
      if (!b || !AESBITS.includes(8 * b.length) || d.alg !== U && d.alg !== aesAlg(a.id, b.length) || use && d.use !== U && d.use !== "enc" || !allows(d, use, ext)) fail(DATA);
      d = b;
    } else if (!isRaw(f)) fail(NS);
    if (!AESBITS.includes(8 * d.length)) fail(DATA);
    return key(a.id, "secret", ext, use, d);
  },
  HMAC(f, d, a, ext, use) {
    if (!only(use, SIGN | VERIFY)) fail(SYN, "Unsupported key usage for HMAC key");
    if (a.bits === 0) fail(DATA, "HmacImportParams.length cannot be 0");
    if (a.bits % 8) fail(NS, "Unsupported HmacImportParams.length");
    if (f === "jwk") d = octets(d, use, ext, "sig", hmacAlg(a.h)); else if (!isRaw(f)) fail(NS);
    if (!d?.length) fail(DATA, "Zero-length key is not supported");
    if (a.bits !== U && a.bits !== 8 * d.length) fail(DATA, "Invalid key length");
    return key("HMAC", "secret", ext, use, d, { hash: a.h });
  },
  ChaCha(f, d, a, ext, use) {
    if (!only(use, ENCRYPT | DECRYPT | WRAP | UNWRAP)) fail(SYN, "Unsupported key usage for a ChaCha20-Poly1305 key");
    if (f === "jwk") d = octets(d, use, ext, "enc", "C20P") ?? fail(DATA, "Invalid keyData"); else if (f !== "raw-secret") fail(NS);
    if (d.length !== 32) fail(DATA, "Invalid key length");
    return key(a.id, "secret", ext, use, d);
  },
  derive(f, d, a, ext, use) {
    if (f !== "raw") fail(NS);
    if (!only(use, DERIVE)) fail(SYN, "Unsupported key usage for a " + a.id + " key");
    if (ext) fail(SYN, a.id + " keys are not extractable");
    return key(a.id, "secret", false, use, d);
  },
  RSA(f, d, a, ext, use) {
    const [pub, priv] = PAIR[a.id], stop = () => fail(SYN, "Unsupported key usage for an " + a.id + " key"), enc = a.id === "RSA-OAEP";
    let k;
    if (f === "jwk") {
      if (!only(use, d.d !== U ? priv : pub)) stop();
      if (use && d.use !== U && d.use !== (enc ? "enc" : "sig")) fail(DATA, "Invalid JWK \"use\" Parameter");
      if (d.alg !== U && d.alg !== rsaAlg(a.id, a.h)) fail(DATA, "JWK \"alg\" does not match the requested algorithm");
      k = allows(d, use, ext) ? rsaJwk(d) : null;
    } else if (f === "spki") { if (!only(use, pub)) stop(); k = parsed(() => K.fromSpki(d), "rsa"); } else if (f === "pkcs8") { if (!only(use, priv)) stop(); k = parsed(() => K.fromPkcs8(d), "rsa"); } else fail(NS, "Unable to import " + a.id + " using raw format");
    if (!k) fail(DATA, "Invalid keyData");
    return key(a.id, k.priv ? "private" : "public", ext, use, k, { hash: a.h });
  },
  EC(f, d, a, ext, use) {
    const [pub, priv] = PAIR[a.id], stop = () => fail(SYN, "Unsupported key usage for an " + a.id + " key"), c = CURVES.findIndex((x, i) => i < 3 && x[1] === a.curve);
    let k;
    if (f === "jwk") {
      if (!only(use, d.d !== U ? priv : pub)) stop();
      if (use && d.use !== U && d.use !== (a.id === "ECDH" ? "enc" : "sig")) fail(DATA, "Invalid JWK \"use\" Parameter");
      if (d.crv !== U) { if (d.crv !== a.curve) fail(DATA, "JWK \"crv\" does not match the requested algorithm"); if (a.id === "ECDSA" && (c < 0 || d.alg !== U && d.alg !== ["ES256", "ES384", "ES512"][c])) fail(DATA, "JWK \"alg\" does not match the requested algorithm"); }
      k = allows(d, use, ext) && c >= 0 && d.crv !== U ? ecJwk(d, c) : null;
    } else if (f === "raw" || f === "spki") { if (!only(use, pub)) stop(); if (c >= 0) k = f === "raw" ? (p => p && { t: "ec", priv: false, c, pub: p })(d.length ? K.num(P.whole(c, d)) : null) : parsed(() => K.fromSpki(d), "ec"); } else if (f === "pkcs8") { if (!only(use, priv)) stop(); if (c >= 0) k = parsed(() => K.fromPkcs8(d), "ec"); } else fail(NS);
    if (k && k.c !== c) fail(DATA, "Named curve mismatch");
    if (!k) fail(DATA, "Invalid keyData");
    return key(a.id, k.priv ? "private" : "public", ext, use, k);
  },
  OKP(f, d, a, ext, use) {
    const [pub, priv] = PAIR[a.id], t = a.id.toLowerCase(), ed = t === "ed25519", stop = () => fail(SYN, "Unsupported key usage for an " + a.id + " key");
    let k;
    if (f === "jwk") {
      if (!only(use, d.d !== U ? priv : pub)) stop();
      if (use && d.use !== U && d.use !== (ed ? "sig" : "enc")) fail(DATA, "Invalid JWK \"use\" Parameter");
      if (d.crv !== U && d.crv !== a.id) fail(DATA, "JWK \"crv\" Parameter and algorithm name mismatch");
      if (ed && d.alg !== U && d.alg !== "Ed25519" && d.alg !== "EdDSA") fail(DATA, "JWK \"alg\" does not match the requested algorithm");
      if (d.kty === "OKP" && d.crv !== U && d.x !== U && allows(d, use, ext)) {
        const x = new Uint8Array(B.from(d.x, "base64"));
        if (d.d === U) k = x.length === 32 ? { t, priv: false, pub: x } : null;
        else { let s = new Uint8Array(B.from(d.d, "base64")); if (ed && s.length === 64 && K.same(s.subarray(32), x)) s = s.slice(0, 32); if (s.length === 32) { k = okp(t, s); if (!K.same(k.pub, x)) k = null; } }
      }
    } else if (f === "raw") { if (!only(use, pub)) stop(); k = d.length === 32 ? { t, priv: false, pub: d } : null; } else if (f === "spki") { if (!only(use, pub)) stop(); k = parsed(() => K.fromSpki(d), t); } else if (f === "pkcs8") { if (!only(use, priv)) stop(); k = parsed(() => K.fromPkcs8(d), t); } else fail(NS);
    if (!k) fail(DATA, "Invalid keyData");
    return key(a.id, k.priv ? "private" : "public", ext, use, k);
  },
  AKP(f, d, a, ext, use) {
    const [pub, priv] = PAIR[a.id], t = a.id.toLowerCase(), may = m => only(use, m) || fail(SYN, "Unsupported key usage for a " + a.id + " key");
    let k = null;
    if (f === "jwk") {
      if (d.kty === U) fail(DATA, "Invalid keyData");
      if (d.kty !== "AKP") fail(DATA, "Invalid JWK \"kty\" Parameter");
      if (d.alg === U || d.pub === U) fail(DATA, "Invalid keyData");
      if (use && d.use !== U && d.use !== (isDsa(a.id) ? "sig" : "enc")) fail(DATA, "Invalid JWK \"use\" Parameter");
      if (d.twice) fail(DATA, "Duplicate key operation");
      if (d.key_ops && (d.uses & use) !== use) fail(DATA, "Key operations and usage mismatch");
      if (d.ext === false && ext) fail(DATA, "JWK \"ext\" Parameter and extractable mismatch");
      if (d.alg !== a.id) fail(DATA, "JWK \"alg\" Parameter and algorithm name mismatch");
      may(d.priv === U ? pub : priv);
      const p = b64(d.pub), s = d.priv === U ? U : b64(d.priv);
      if (p && s !== null) { k = K.rawKey(t, s ?? p, s !== U); if (k && !K.same(k.pub, p)) k = null; }
    } else if (f === "spki") { may(pub); k = parsedWhy(() => K.fromSpki(d), t); } else if (f === "pkcs8") {
      may(priv);
      if (d.length === { "ML-DSA-44": 2588, "ML-DSA-65": 4060, "ML-DSA-87": 4924, "ML-KEM-768": 2428, "ML-KEM-1024": 3196 }[a.id]) fail(NS, "Importing an " + a.id.slice(0, 6) + " PKCS#8 key without a seed is not supported");
      k = parsedWhy(() => K.fromPkcs8(d), t);
    } else if (f === "raw-public") { may(pub); k = K.rawKey(t, d, false); } else if (f === "raw-seed") { may(priv); k = K.rawKey(t, d, true); } else fail(NS, "Unable to import " + a.id + " using " + f + " format");
    if (!k) fail(DATA, "Invalid keyData");
    return key(a.id, k.priv ? "private" : "public", ext, use, k);
  },
};
const PAIR = { "RSASSA-PKCS1-v1_5": [VERIFY, SIGN], "RSA-PSS": [VERIFY, SIGN], "RSA-OAEP": [ENCRYPT | WRAP, DECRYPT | UNWRAP], ECDSA: [VERIFY, SIGN], ECDH: [0, DERIVE], Ed25519: [VERIFY, SIGN], X25519: [0, DERIVE], ...set(DSA, [VERIFY, SIGN]), ...set(KEM, [ENCAPKEY | ENCAPBITS, DECAPKEY | DECAPBITS]) };
const okp = (t, k) => ({ t, priv: true, k, pub: K.num(t === "ed25519" ? P.ed(k) : P.x25519(k)) });
// as above, with the reason that the parser had; only for the keys of lattices, as bun does
const parsedWhy = (f, t) => { try { return parsed(f, t, true); } catch (e) { throw e instanceof Fail ? e : new Fail(DATA, "Invalid keyData", e.code === "ERR_OSSL_EVP_PRIVATE_KEY_WAS_NOT_SEED" ? e : coded(Error, "ERR_OSSL_EVP_DECODE_ERROR", "error:06000066:public key routines:OPENSSL_internal:DECODE_ERROR")); } };
const parsed = (f, t, why) => { let k; try { k = f(); } catch (e) { if (why) throw e; return null; } if (k.t !== t) fail(DATA, "Invalid key type"); return k; };
const rsaAlg = (id, h) => h[3] !== "-" ? U : id === "RSA-OAEP" ? "RSA-OAEP" + (h === "SHA-1" ? "" : "-" + h.slice(4)) : (id === "RSA-PSS" ? "PS" : "RS") + h.slice(4);
const rsaJwk = j => {
  if (j.kty !== "RSA" || j.oth || j.n === U || j.e === U) return null;
  const k = { t: "rsa", priv: false };
  for (const x of ["n", "e"]) { const b = b64(j[x]); if (!b?.length) return null; k[x] = K.cut(b); }
  if (j.d === U) return k;
  for (const x of ["d", "p", "q", "dp", "dq", "qi"]) { const b = j[x] === U ? null : b64(j[x]); if (!b?.length) return null; k[x] = K.cut(b); }
  if (A.big(k.p) * A.big(k.q) !== A.big(k.n)) return null;
  k.priv = true;
  return k;
};
const ecJwk = (j, c) => {
  if (j.kty !== "EC" || j.x === U || j.y === U) return null;
  const n = CURVES[c][3], x = b64(j.x), y = b64(j.y), fits = b => b && K.cut(b).length <= n;
  if (!fits(x) || !fits(y)) return null;
  const pub = K.num(P.whole(c, K.join([[4], K.wide(x, n), K.wide(y, n)])));
  if (!pub) return null;
  if (j.d === U) return { t: "ec", priv: false, c, pub };
  const d = b64(j.d);
  if (!fits(d)) return null;
  const k = K.wide(d, n), own = K.num(P.point(c, k));
  return own && K.same(own, pub) ? { t: "ec", priv: true, c, k, pub } : null;
};
const kindOf = id => AES.includes(id) ? "AES" : RSA.includes(id) ? "RSA" : ECS.includes(id) ? "EC" : id === "Ed25519" || id === "X25519" ? "OKP" : id === "HKDF" || id === "PBKDF2" ? "derive" : isAkp(id) ? "AKP" : id === "HMAC" ? id : "ChaCha";
const SHARED = new Set(["RSA", "EC", "OKP", "derive"]);
const importForm = (id, f) => {
  const own = SHARED.has(kindOf(id));
  if (own && (f === "raw-secret" || f === "raw-public")) return "raw";
  if (!isAkp(id) && (f === "raw-public" || f === "raw-seed")) fail(NS, "Unable to import " + id + " using " + f + " format");
  return f;
};
const bring = (f, d, a, ext, use) => checked(importers[kindOf(a.id)](importForm(a.id, f), d, a, ext, use));

// ---- export
const exportForm = (k, f) => {
  if (isAkp(k.id) || f !== "raw-public" && f !== "raw-seed") return f;
  if (f === "raw-public" && k.type === "public" && (ECS.includes(k.id) || k.id === "Ed25519" || k.id === "X25519")) return "raw";
  return fail(NS, "Unable to export " + k.id + " " + k.type + " key using " + f + " format");
};
const give = (f, k) => {
  const d = k.data, kind = kindOf(k.id), common = { key_ops: useNames(k.uses), ext: k.ext };
  if (d instanceof Uint8Array) {
    if (f === "jwk") return jwkOut({ kty: "oct", k: b64url(d), alg: kind === "HMAC" ? hmacAlg(k.hash) : kind === "AES" ? aesAlg(k.id, d.length) : "C20P", ...common });
    if (f === "raw-secret" || f === "raw" && kind !== "ChaCha") return d.slice();
    return fail(NS);
  }
  if (kind === "AKP") {
    const no = () => fail(NS, "Unable to export " + k.id + " " + k.type + " key using " + f + " format"), secret = k.type === "private";
    if (f === "jwk") return jwkOut({ ...A.jwk(d), ...common });
    if (f === "spki" || f === "raw-public") return secret ? no() : f === "spki" ? K.spki(d) : d.pub.slice();
    if (f === "pkcs8" || f === "raw-seed") return !secret ? no() : f === "pkcs8" ? K.pkcs8(d) : d.k.slice();
    return no();
  }
  if (f === "jwk") return jwkOut({ ...A.jwk(d), alg: kind === "RSA" ? rsaAlg(k.id, k.hash) : k.id === "Ed25519" ? "Ed25519" : U, ...common });
  if (f === "spki") return k.type === "public" ? K.spki(d) : fail(ACC);
  if (f === "pkcs8") return k.type === "private" ? K.pkcs8(d, true) : fail(ACC);
  if (f === "raw" && kind !== "RSA") return k.type === "public" ? d.pub.slice() : fail(ACC);
  return fail(NS);
};
const exportable = (k, f) => { if (kindOf(k.id) === "derive") throw new DOMException(ATONCE[NS], NS); if (!k.ext) fail(ACC, "key is not extractable"); return exportForm(k, f); };

// ---- new keys
const pairOf = (a, ext, use, k, more) => { const [pub, priv] = PAIR[a.id], secret = checked(key(a.id, "private", ext, use & priv, k, more), MAKING); return { privateKey: wrapped(secret), publicKey: wrapped(key(a.id, "public", true, use & pub, K.open(k), more)) }; };
const make = (a, ext, use) => {
  const kind = kindOf(a.id), single = (ok, text, d, more) => wrapped(checked(key(a.id, "secret", ext, use, d, more), MAKING));
  if (kind === "AES") { if (!only(use, aesUses(a.id))) fail(SYN, "Unsupported key usage for an AES key"); if (!AESBITS.includes(a.bits)) fail(OP); return single(0, 0, K.random(a.bits / 8)); }
  if (kind === "HMAC") { if (!only(use, SIGN | VERIFY)) fail(SYN, "Unsupported key usage for an HMAC key"); if (a.bits === 0 || a.bits % 8) fail(OP); return single(0, 0, K.random((a.bits ?? BLOCK[a.h]) / 8), { hash: a.h }); }
  if (kind === "ChaCha") { if (!only(use, ENCRYPT | DECRYPT | WRAP | UNWRAP)) fail(SYN, "Unsupported key usage for a ChaCha20-Poly1305 key"); return single(0, 0, K.random(32)); }
  if (kind === "AKP") { const t = a.id.toLowerCase(); if (!only(use, PAIR[a.id][0] | PAIR[a.id][1])) fail(SYN, "Unsupported key usage for an " + a.id + " key"); return pairOf(a, ext, use, K.rawKey(t, K.random(K.PQ[t][2]), true)); }
  if (!only(use, PAIR[a.id][0] | PAIR[a.id][1])) fail(SYN, kind === "RSA" ? "Unsupported key usage for a RSA key" : "");
  if (kind === "RSA") {
    const e = K.cut(a.e.length ? a.e : new Uint8Array(1)), x = e.length > 4 ? 0 : e.reduce((s, y) => s * 256 + y, 0), n = a.bits - a.bits % 128;
    if (x < 3 || !(x & 1) || n < 256 || n > 8192) fail(OP);
    return pairOf(a, ext, use, A.makeRsa(n, x), { hash: a.h });
  }
  if (kind === "OKP") return pairOf(a, ext, use, okp(a.id.toLowerCase(), K.random(32)));
  const c = CURVES.findIndex((x, i) => i < 3 && x[1] === a.curve);
  return c < 0 ? fail(NS) : pairOf(a, ext, use, A.makeEc(c));
};

// ---- encryption
const may = (a, k, use, text) => { if (a.id !== k.id) fail(ACC, "Key algorithm mismatch"); if (!(k.uses & use)) fail(ACC, text); };
const ciphers = () => N.cipherPart();
const through = (open, name, k, iv, d, o, aad, tag) => { const c = new (ciphers().Cipher)(open, name, k, iv, o); if (aad?.length) c.setAAD(aad); if (tag) c.setAuthTag(tag); const x = c.update(d), y = c.final(); return [K.join([x, y]), c]; };
const aesBlocks = k => { const C = ciphers().C, s = C.make(0, k, 8 * k.length), no = new Uint8Array(0); return (b, seal) => new Uint8Array(C.run(s, 0, seal ? 1 : 0, no, b, 0)); };
const counter = (k, a, d) => {
  const name = "aes-" + 8 * k.length + "-ctr", bits = a.bits, need = Math.ceil(d.length / 16);
  if (a.iv.length !== 16 || !bits || bits > 128) fail(OP);
  if (bits < 64 && need > 2 ** bits) fail(OP);
  const at = A.big(a.iv), all = 1n << BigInt(bits), low = at & all - 1n, room = all - low;      // blocks before the count starts again
  if (room >= BigInt(need)) return through(false, name, k, a.iv, d)[0];
  const head = Number(room) * 16, again = new Uint8Array(B.from((at - low).toString(16).padStart(32, "0"), "hex"));
  return K.join([through(false, name, k, a.iv, d.subarray(0, head))[0], through(false, name, k, again, d.subarray(head))[0]]);
};
const cfb8 = (k, iv, d, seal) => { const f = aesBlocks(k), s = iv.slice(), r = new Uint8Array(d.length); for (let i = 0; i < d.length; i++) { r[i] = d[i] ^ f(s, true)[0]; s.copyWithin(0, 1); s[15] = seal ? r[i] : d[i]; } return r; };
const crypted = (a, k, d, seal) => {
  const s = k.data;
  if (a.id === "RSA-OAEP") {
    if (k.type !== (seal ? "public" : "private")) fail(ACC);
    const h = HASH[k.hash], label = a.label ?? K.NONE;
    try { return seal ? K.num(P.power(A.oaep(s, d, h, label), s.e, s.n)) : d.length === s.n.length ? A.unoaep(s, K.rsaRaw(s, d), h, label).slice() : fail(OP); } catch { return fail(OP); }
  }
  if (a.id === "AES-CBC" || a.id === "AES-CFB-8") {
    if (a.iv.length !== 16) fail(OP, "algorithm.iv must contain exactly 16 bytes");
    if (a.id === "AES-CFB-8") return cfb8(s, a.iv, d, seal);
    try { return through(!seal, "aes-" + 8 * s.length + "-cbc", s, a.iv, d)[0]; } catch { return fail(OP); }
  }
  if (a.id === "AES-CTR") return counter(s, a, d);
  if (a.id === "AES-GCM") {
    const t = a.tag ? a.tag : 128;
    if (![32, 64, 96, 104, 112, 120, 128].includes(t)) fail(OP, t + " is not a valid AES-GCM tag length");
    const n = d.length - t / 8, name = "aes-" + 8 * s.length + "-gcm", o = { authTagLength: t / 8 };
    if (!seal && n < 0 || !a.iv.length) fail(OP);
    try { if (seal) { const [r, c] = through(false, name, s, a.iv, d, o, a.aad); return K.join([r, c.getAuthTag()]); } return through(true, name, s, a.iv, d.subarray(0, n), o, a.aad, d.subarray(n))[0]; } catch { return fail(OP); }
  }
  if (a.tag !== U && a.tag !== 128) fail(OP, a.tag + " is not a valid ChaCha20-Poly1305 tag length");
  if (a.iv.length !== 12) fail(OP, "algorithm.iv must contain exactly 12 bytes");
  if (!seal && d.length < 16) fail(OP);
  const r = new Uint8Array(seal ? d.length + 16 : d.length - 16);
  if (seal) { P.seal(1, s, a.iv, a.aad ?? K.NONE, d, r, 0); return r; }
  return P.open(1, s, a.iv, a.aad ?? K.NONE, d, r) === r.length ? r : fail(OP);
};
// RFC 3394
const kwMark = new Uint8Array(8).fill(0xa6);
const count = (b, t) => { for (let i = 7; t; i--, t = Math.floor(t / 256)) b[i] ^= t & 255; };
const kwSeal = (k, d) => { if (d.length % 8 || d.length < 16) fail(OP); const f = aesBlocks(k), n = d.length / 8, r = K.join([kwMark, d]), b = new Uint8Array(16); b.set(kwMark); for (let j = 0, t = 1; j < 6; j++) for (let i = 1; i <= n; i++, t++) { b.set(r.subarray(8 * i, 8 * i + 8), 8); b.set(f(b, true)); r.set(b.subarray(8), 8 * i); count(b, t); } r.set(b.subarray(0, 8)); return r; };
const kwOpen = (k, d) => { if (d.length % 8 || d.length < 24) fail(OP); const f = aesBlocks(k), n = d.length / 8 - 1, r = d.slice(), b = new Uint8Array(16); b.set(r.subarray(0, 8)); for (let j = 5, t = 6 * n; j >= 0; j--) for (let i = n; i >= 1; i--, t--) { count(b, t); b.set(r.subarray(8 * i, 8 * i + 8), 8); b.set(f(b, false)); r.set(b.subarray(8), 8 * i); } return K.same(b.subarray(0, 8), kwMark) ? r.slice(8) : fail(OP); };

// ---- keys that are sent: ML-KEM
const sealed = (a, k, use, text) => { if (a.id !== k.id) fail(ACC, "key algorithm mismatch"); if (!(k.uses & use)) fail(ACC, "encapsulationKey does not have " + text + " usage"); const r = K.Q.kemSeal(K.PQ[k.data.t][1], k.data.pub, K.random(32)); if (!r) fail(OP); const b = new Uint8Array(r), n = b.length - 32; return [b.slice(n), b.slice(0, n)]; };
const unsealed = (a, k, c, use, text) => { if (a.id !== k.id) fail(ACC, "key algorithm mismatch"); if (!(k.uses & use)) fail(ACC, "decapsulationKey does not have " + text + " usage"); const r = K.Q.kemOpen(K.PQ[k.data.t][1], k.data.k, c); return r ? new Uint8Array(r) : fail(OP); };
const shared = (b, t, ext, use) => wrapped(checked(importers[kindOf(t.id)](secretForm(t), b, t, ext, use)));

// ---- signatures
const longContext = () => { throw new DOMException(LATER[OP], { name: OP, cause: coded(RangeError, "ERR_OUT_OF_RANGE", "context string must be at most 255 bytes") }); };
const sigOf = a => isDsa(a.id) ? { context: a.context } : a.id === "ECDSA" ? { raw: true } : a.id === "RSA-PSS" ? { pss: true, salt: a.salt } : {};
const signed = (a, k, d) => {
  if (a.id === "HMAC") return K.hmac(HASH[k.hash], k.data, d);
  if (a.context?.length > 255) longContext();
  if (k.type !== "private") fail(ACC, isAkp(a.id) ? "Key must be a private key" : "");
  let r; try { r = K.sign(k.data, HASH[a.h ?? k.hash] ?? null, d, sigOf(a)); } catch { } return r ?? fail(OP);
};
const verified = (a, k, s, d) => {
  if (a.id === "HMAC") return K.same(K.hmac(HASH[k.hash], k.data, d), s);
  if (a.context?.length > 255) longContext();
  if (k.type !== "public") fail(ACC, isAkp(a.id) ? "Key must be a public key" : "");
  try { return !!K.verify(k.data, HASH[a.h ?? k.hash] ?? null, d, s, sigOf(a)); } catch { return false; }
};

// ---- derivation
const bitsOf = (a, k, n) => {
  if (a.id === "HKDF" || a.id === "PBKDF2") {
    if (n === null) fail(OP, "length cannot be null");
    if (n % 8) fail(OP, "length must be a multiple of 8");
    if (a.id === "PBKDF2") return a.rounds ? new Uint8Array(H.pbkdf2(HASH[a.h], k.data, a.salt, a.rounds, n / 8)) : fail(OP);
    if (a.info.length > 1024) fail(OP, "algorithm.info must be at most 1024 bytes");
    return n / 8 > 255 * K.size(HASH[a.h]) ? fail(OP) : n ? new Uint8Array(hkdfRaw(HASH[a.h], k.data, a.salt, a.info, n / 8)) : new Uint8Array(0);
  }
  const q = a.peer;
  if (k.type !== "private" || q.type !== "public") fail(ACC);
  if (k.id !== q.id) fail(ACC, "key algorithm mismatch");
  if (k.data.c !== q.data.c) fail(ACC, "Named curve mismatch");
  let s = a.id === "ECDH" ? K.num(P.point(k.data.c, k.data.k, q.data.pub))?.slice(1, 1 + CURVES[k.data.c][3]) : K.num(P.x25519(k.data.k, q.data.pub));
  if (!s || a.id === "X25519" && s.every(x => !x)) fail(OP);
  if (n === null) return s;
  const z = Math.ceil(n / 8);
  if (z > s.length) fail(OP, "derived bit length is too small");
  s = s.slice(0, z);
  if (n % 8) s[z - 1] &= 255 << 8 - n % 8;
  return s;
};
const lengthOf = a => { const k = kindOf(a.id); if (k === "derive") return null; if (k === "ChaCha") return 256; if (k === "AES") return AESBITS.includes(a.bits) ? a.bits : fail(OP, "Cannot get key length from derivedKeyType"); return (a.bits === U ? BLOCK[a.h] : a.bits) || fail("TypeError"); };
const secretForm = a => kindOf(a.id) === "derive" ? "raw" : "raw-secret";

// ---- the object
const FORMS = ["raw", "raw-secret", "raw-public", "raw-seed", "spki", "pkcs8", "jwk"];
const methods = {
  encrypt: [3, [pick, ["key"], view], (a, k, d) => { a = normal(a, "encrypt"); may(a, k, ENCRYPT, "Unable to use this key to encrypt"); return crypted(a, k, d, true); }],
  decrypt: [3, [pick, ["key"], view], (a, k, d) => { a = normal(a, "decrypt"); may(a, k, DECRYPT, "Unable to use this key to decrypt"); return crypted(a, k, d, false); }],
  sign: [3, [pick, ["key"], view], (a, k, d) => { a = normal(a, "sign"); may(a, k, SIGN, "Unable to use this key to sign"); return signed(a, k, d); }],
  verify: [4, [pick, ["key"], view, view], (a, k, s, d) => { a = normal(a, "verify"); may(a, k, VERIFY, "Unable to use this key to verify"); return verified(a, k, s, d); }],
  digest: [2, [pick, v => { try { return view(v); } catch { throw E("ERR_INVALID_ARG_TYPE", "data", "ArrayBuffer, Buffer, TypedArray, or DataView", v); } }], (a, d) => K.digest(HASH[normal(a, "digest").id], d)],
  generateKey: [3, [pick, Boolean, uses], (a, ext, use) => make(normal(a, "generateKey"), ext, use)],
  deriveKey: [5, [pick, ["baseKey"], pick, Boolean, uses], (a, k, t, ext, use) => {
    a = normal(a, "deriveBits");
    const i = normal(t, "importKey"), l = normal(t, "keyLength");
    if (!(k.uses & DERIVEKEY)) fail(ACC, "baseKey does not have deriveKey usage");
    if (a.id !== k.id) fail(ACC, "Key algorithm mismatch");
    return wrapped(bring(secretForm(i), bitsOf(a, k, lengthOf(l)), i, ext, use));
  }],
  deriveBits: [2, [pick, ["baseKey"], v => v === U || v === null ? null : u32(v)], (a, k, n) => { a = normal(a, "deriveBits"); if (!(k.uses & DERIVEBITS)) fail(ACC, "baseKey does not have deriveBits usage"); if (a.id !== k.id) fail(ACC, "Key algorithm mismatch"); return bitsOf(a, k, n); }],
  importKey: [5, null, (f, d, a, ext, use) => { a = normal(a, "importKey"); if ((f === "jwk") !== !(d instanceof Uint8Array)) plain(); return wrapped(bring(f, d, a, ext, use)); }],
  exportKey: [2, null, (f, k) => give(exportable(k, f), k)],
  wrapKey: [4, null, (f, k, w, a) => {
    let plainly = true, n;
    try { n = normal(a, "wrapKey"); } catch (e) { if (!(e instanceof Fail)) throw e; n = normal(a, "encrypt"); plainly = false; }
    may(n, w, WRAP, "Unable to use this key to wrapKey");
    let d = give(exportable(k, f), k);
    if (!(d instanceof Uint8Array)) { d = new Uint8Array(B.from(JSON.stringify(d))); if (w.id === "AES-KW" && d.length % 8) d = K.join([d, new Uint8Array(8 - d.length % 8).fill(32)]); }
    return plainly ? kwSeal(w.data, d) : crypted(n, w, d, true);
  }],
  unwrapKey: [7, null, (f, d, w, a, t, ext, use) => {
    let plainly = true, n;
    try { n = normal(a, "unwrapKey"); } catch (e) { if (!(e instanceof Fail)) throw e; n = normal(a, "decrypt"); plainly = false; }
    const i = normal(t, "importKey");
    may(n, w, UNWRAP, "Unable to use this key to unwrapKey");
    importForm(i.id, f);
    let b = plainly ? kwOpen(w.data, d) : crypted(n, w, d, false);
    if (f === "jwk") { let j; try { j = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(b)); } catch { fail(DATA, "WrappedKey cannot be converted to a JSON object"); } if (j !== null && typeof j !== "object") throw new TE("Type error"); b = jwkIn(j); }
    return wrapped(bring(f, b, i, ext, use));
  }],
  getPublicKey: [2, [["key", 1], uses], (k, use) => { if (k.type !== "private") fail(k.type === "secret" ? NS : ACC, "key must be a private key"); const more = { h: k.hash, curve: k.data.c === U ? U : CURVES[k.data.c][1], id: k.id }; return wrapped(importers[kindOf(k.id)]("spki", K.spki(K.open(k.data)), more, true, use)); }],
  encapsulateBits: [2, [pick, ["encapsulationKey"]], (a, k) => { const [s, c] = sealed(normal(a, "encapsulate"), k, ENCAPBITS, "encapsulateBits"); return { sharedKey: s.buffer, ciphertext: c.buffer }; }],
  encapsulateKey: [5, [pick, ["encapsulationKey"], pick, Boolean, uses], (a, k, t, ext, use) => { a = normal(a, "encapsulate"); t = normal(t, "importKey"); const [s, c] = sealed(a, k, ENCAPKEY, "encapsulateKey"); return { ciphertext: c.buffer, sharedKey: shared(s, t, ext, use) }; }],
  decapsulateBits: [3, [pick, ["decapsulationKey"], view], (a, k, c) => unsealed(normal(a, "decapsulate"), k, c, DECAPBITS, "decapsulateBits")],
  decapsulateKey: [6, [pick, ["decapsulationKey"], view, pick, Boolean, uses], (a, k, c, t, ext, use) => { a = normal(a, "decapsulate"); t = normal(t, "importKey"); return shared(unsealed(a, k, c, DECAPKEY, "decapsulateKey"), t, ext, use); }],
};
const few = () => { throw coded(TE, "ERR_MISSING_ARGS", "Not enough arguments"); };
const keyArg = (v, i, arg, name) => slot(v, true) ?? (() => { throw coded(TE, "ERR_INVALID_ARG_TYPE", "Argument " + (i + 1) + " ('" + arg + "') to SubtleCrypto." + name + " must be an instance of CryptoKey"); })();
const form = (v, name) => { const s = String(v); if (!FORMS.includes(s)) throw coded(TE, "ERR_INVALID_ARG_VALUE", "Failed to execute '" + name + "' on 'SubtleCrypto': 1st argument '" + s + "' is not a valid enum value of type KeyFormat."); return s; };
// the forms with a key format first look at their arguments in an order of their own
const special = {
  importKey: a => {
    const f = form(a[0], "importKey"); let d = a[1];
    const bytes = d instanceof ArrayBuffer || ArrayBuffer.isView(d);
    if (f === "jwk") { if (bytes) d = N.bytesOf(d).slice(); else if (d !== null && d !== U && typeof d !== "object" && typeof d !== "function") plain(); else d = jwkIn(d); } else { if (!bytes) throw coded(TE, "ERR_INVALID_ARG_TYPE", "Failed to execute 'importKey' on 'SubtleCrypto': 2nd argument is not instance of ArrayBuffer, Buffer, TypedArray, or DataView."); d = N.bytesOf(d).slice(); }
    return [f, d, pick(a[2]), !!a[3], uses(a[4])];
  },
  exportKey: a => [form(a[0], "exportKey"), keyArg(a[1], 1, "key", "exportKey")],
  wrapKey: a => [form(a[0], "wrapKey"), keyArg(a[1], 1, "key", "wrapKey"), keyArg(a[2], 2, "wrappingKey", "wrapKey"), pick(a[3])],
  unwrapKey: a => [form(a[0], "unwrapKey"), view(a[1]), keyArg(a[2], 2, "unwrappingKey", "unwrapKey"), pick(a[3]), pick(a[4]), !!a[5], uses(a[6])],
};
const out = v => v instanceof Uint8Array ? v.byteOffset || v.byteLength !== v.buffer.byteLength ? v.slice().buffer : v.buffer : v;
const call = (name, self, a) => {
  try {
    if (!N.isSubtle(self)) throw coded(TE, "ERR_INVALID_THIS", "Can only call SubtleCrypto." + name + " on instances of SubtleCrypto");
    const [n, how, f] = methods[name];
    if (a.length < n) few();
    const args = how ? how.map((g, i) => typeof g === "function" ? g(a[i]) : keyArg(a[i], i, g[0], name)) : special[name](a);
    return Promise.resolve(out(f(...args)));
  } catch (e) { return Promise.reject(shown(e)); }
};
const supports = (op, a, more) => {
  const tries = (x, o) => { try { return normal(x, o); } catch { return null; } };
  const lengthFor = x => { const p = tries(x, "keyLength"); if (!p) return U; try { return lengthOf(p); } catch { return U; } };
  const other = () => pick(more);
  const exports = x => { const p = tries(x, "importKey"); return !!p && kindOf(p.id) !== "derive"; };
  let n = null;
  if (!["decapsulateBits", "decapsulateKey", "decrypt", "deriveBits", "deriveKey", "digest", "encapsulateBits", "encapsulateKey", "encrypt", "exportKey", "generateKey", "getPublicKey", "importKey", "sign", "unwrapKey", "verify", "wrapKey"].includes(op)) return false;
  if (op === "deriveKey") { const t = other(); if (!tries(t, "importKey")) return false; n = lengthFor(t); if (n === U) return false; op = "deriveBits"; }
  else if (op === "wrapKey" || op === "unwrapKey") { if (!(op === "wrapKey" ? exports(other()) : tries(other(), "importKey"))) return false; if (!tries(a, op)) op = op === "wrapKey" ? "encrypt" : "decrypt"; }
  else if (op === "deriveBits") { if (more !== null && more !== U) n = more >>> 0; }
  else if (op === "getPublicKey") { const p = tries(a, "importKey"); return !!p && ["RSA", "EC", "OKP", "AKP"].includes(kindOf(p.id)); }
  else if (/^(en|de)capsulate/.test(op)) { if (/Key$/.test(op)) { const p = tries(other(), "importKey"); if (!p || !["AES", "ChaCha", "derive", "HMAC"].includes(kindOf(p.id)) || p.id === "HMAC" && p.bits !== U && p.bits !== 256) return false; } op = op.slice(0, 11); }
  else if (op === "exportKey") return exports(a);
  const p = tries(a, op);
  if (!p) return false;
  if (op === "deriveBits") return p.id === "HKDF" || p.id === "PBKDF2" ? !!n && n % 8 === 0 : n === null || n <= (p.id === "X25519" ? 256 : p.peer.data.c === U ? -1 : [256, 384, 528][p.peer.data.c]);
  if (op === "generateKey" && p.id === "HMAC") return lengthFor(a) !== U;
  return true;
};
// what KeyObject.toCryptoKey does: an import of what the key holds
const fromKeyObject = (t, d, a, ext, use) => {
  if (a === null || a === U) throw E("ERR_INVALID_ARG_TYPE", "algorithm", ["string", "object"], a);
  const p = (() => { try { return normal(pick(a), "importKey"); } catch (e) { throw e instanceof Fail ? shown(e, ATONCE) : e; } })();
  try { return wrapped(bring(t === "secret" ? secretForm(p) : t === "public" ? "spki" : "pkcs8", t === "secret" ? d.slice() : t === "public" ? K.spki(d) : K.pkcs8(d), p, !!ext, uses(use))); } catch (e) { throw shown(e, ATONCE); }
};
return N.subtleParts = { call, supports: (...a) => { if (a.length < 2) few(); return supports(String(a[0]), pick(a[1]), a[2]); }, methods, fromKeyObject, algorithmOf, useNames, few };
