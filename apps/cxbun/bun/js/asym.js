// node:crypto with keys that come in pairs: key objects, signatures, key agreement, RSA encryption, generated keys, primes and
// X509Certificate, over js/keys.js. Names, checks and texts are those of Bun 1.5.0.
N.library();
const O = Object, TE = TypeError, U = undefined, E = (...a) => N.codeError(...a), B = G.Buffer, K = N.keys ?? N.load("keys")(N, G), { coded, CURVES, P } = K;
const { KeyObject, SecretKeyObject, CryptoKey, slot, isKeyObject, isCryptoKey, asObject, ME, find, NAMES, call, cbIs, secretOf, keyed } = N.cryptoParts;
const buf = b => B.from(b.buffer, b.byteOffset, b.byteLength), give = (b, enc) => enc === U || enc === null || enc === "buffer" ? buf(b) : buf(b).toString(enc);
const isObj = v => v !== null && typeof v === "object", isBytes = v => v instanceof ArrayBuffer || v instanceof SharedArrayBuffer || ArrayBuffer.isView(v);
const big = b => { let s = "0x0"; for (const x of b) s += (x < 16 ? "0" : "") + x.toString(16); return BigInt(s); };
const fromBig = (x, n) => { let s = x.toString(16); if (s.length & 1) s = "0" + s; const b = new Uint8Array(B.from(s, "hex")); return n === U ? b : K.wide(b, n); };
const str = (v, name) => { if (typeof v !== "string") throw E("ERR_INVALID_ARG_TYPE", name, "string", v); return v; };
const bytes = (v, name, enc) => { if (v instanceof String) v = String(v); if (typeof v === "string") return new Uint8Array(B.from(v, enc === "buffer" ? U : enc)); if (isBytes(v)) return N.bytesOf(v); throw E("ERR_INVALID_ARG_TYPE", name, ["string", "ArrayBuffer", "Buffer", "TypedArray", "DataView"], v); };
const obj = (v, name) => { if (!isObj(v) || Array.isArray(v)) throw E("ERR_INVALID_ARG_TYPE", name, "object", v); return v; };

// ---- forms
const PUB = ["pkcs1", "spki"], PRIV = ["pkcs1", "pkcs8", "sec1"];
const mismatch = (a, b) => coded(Error, "ERR_CRYPTO_INCOMPATIBLE_KEY_OPTIONS", "The selected key encoding " + a + " " + b + ".");
const KTY = { rsa: "RSA", ec: "EC", ed25519: "OKP", x25519: "OKP" }, url = b => B.from(b).toString("base64url");
const jwk = k => {
  if (k.t === "rsa") { const r = { kty: "RSA", n: url(k.n), e: url(k.e) }; if (k.priv) for (const x of ["d", "p", "q", "dp", "dq", "qi"]) r[x] = url(k[x]); return r; }
  if (k.t === "ec") { if (!CURVES[k.c][1]) throw coded(Error, "ERR_CRYPTO_JWK_UNSUPPORTED_CURVE", "Unsupported JWK EC curve: " + CURVES[k.c][0] + "."); const n = CURVES[k.c][3], r = { kty: "EC", x: url(k.pub.subarray(1, 1 + n)), y: url(k.pub.subarray(1 + n)), crv: CURVES[k.c][1] }; if (k.priv) r.d = url(k.k); return r; }
  if (KTY[k.t]) { const r = { kty: "OKP", crv: k.t === "x25519" ? "X25519" : "Ed25519", x: url(k.pub) }; if (k.priv) r.d = url(k.k); return r; }
  if (K.PQ[k.t]) { const r = { kty: "AKP", alg: k.t.toUpperCase(), pub: url(k.pub) }; if (k.priv) r.priv = url(k.k); return r; }
  throw coded(Error, "ERR_CRYPTO_JWK_UNSUPPORTED_KEY_TYPE", "Unsupported JWK Key Type.");
};
const noJwk = m => { throw coded(TE, "ERR_CRYPTO_INVALID_JWK", m); };
const fromJwk = (j, want) => {
  obj(j, "key.key");
  const f = x => { str(j[x], "key." + x); return new Uint8Array(B.from(j[x], "base64url")); };
  str(j.kty, "key.kty");
  const lacks = () => { if (want === "private" && j.d === U) noJwk("JWK does not contain private key material"); }, need = bad => { if (j.d !== U && typeof j.d !== "string") noJwk(bad); };
  if (j.kty === "RSA") {
    const bad = "Invalid JWK RSA key";
    if (typeof j.n !== "string" || typeof j.e !== "string") noJwk(bad);
    need(bad);
    const k = { t: "rsa", priv: false, n: K.cut(f("n")), e: K.cut(f("e")) };
    if (!k.n.length || "oth" in j && j.oth !== U) noJwk(bad);
    lacks();
    if (j.d === U) return k;
    for (const x of ["p", "q", "dp", "dq", "qi"]) if (typeof j[x] !== "string") noJwk(bad);
    for (const x of ["d", "p", "q", "dp", "dq", "qi"]) k[x] = K.cut(f(x));
    if (big(k.p) * big(k.q) !== big(k.n)) noJwk(bad);
    k.priv = true;
    return k;
  }
  if (j.kty === "EC") {
    const bad = "Invalid JWK EC key", c = CURVES.findIndex(x => x[1] !== U && x[1] === j.crv);
    if (typeof j.crv !== "string") noJwk(bad);
    if (c < 0) throw coded(TE, "ERR_CRYPTO_INVALID_CURVE", "Invalid EC curve name");
    if (typeof j.x !== "string" || typeof j.y !== "string") noJwk(bad);
    need(bad);
    const n = CURVES[c][3], pub = K.num(P.whole(c, K.join([[4], K.wide(f("x"), n), K.wide(f("y"), n)])));
    if (!pub) noJwk(bad);
    lacks();
    if (j.d === U) return { t: "ec", priv: false, c, pub };
    const k = K.wide(f("d"), n), own = K.num(P.point(c, k));
    if (!own || !K.same(own, pub)) noJwk(bad);
    return { t: "ec", priv: true, c, k, pub };
  }
  if (j.kty === "OKP" || j.kty === "AKP") {
    const akp = j.kty === "AKP", bad = "Invalid JWK " + j.kty + " key", name = j[akp ? "alg" : "crv"], pub = j[akp ? "pub" : "x"], priv = j[akp ? "priv" : "d"];
    const t = typeof name !== "string" ? U : akp ? K.PQ[name.toLowerCase()] && name === name.toUpperCase() ? name.toLowerCase() : U : { Ed25519: "ed25519", X25519: "x25519" }[name], raw = s => new Uint8Array(B.from(s, "base64url"));
    if (!t) noJwk(akp ? 'Unsupported JWK AKP "alg"' : bad);
    if (typeof pub !== "string" || priv !== U && typeof priv !== "string") noJwk(bad);
    const k = K.rawKey(t, raw(priv ?? pub), priv !== U);
    if (!k || k.priv && !K.same(k.pub, raw(pub))) noJwk(bad);
    if (want === "private" && !k.priv) noJwk("JWK does not contain private key material");
    return k;
  }
  throw E("ERR_INVALID_ARG_VALUE", "key.kty", j.kty, "must be one of: 'RSA', 'EC', 'OKP', 'AKP'");
};
// the forms that are only bytes: raw-public, raw-private and raw-seed
const RAWS = ["raw-public", "raw-private", "raw-seed"], unfit = () => coded(Error, "ERR_CRYPTO_INCOMPATIBLE_KEY_OPTIONS", "The selected key encoding is incompatible with the key type");
const fromRaw = (o, want, name) => {
  const { format, key: data } = o, priv = format !== "raw-public", wrong = (m = "Invalid key data") => { throw E("ERR_INVALID_ARG_VALUE", "key", U, m); };
  if (want === "private" && !priv) throw E("ERR_INVALID_ARG_VALUE", name + ".format", format);
  if (!isBytes(data)) throw coded(TE, "ERR_INVALID_ARG_TYPE", 'The "' + name + '.key" property must be an instance of ArrayBuffer, Buffer, TypedArray, or DataView. Received ' + N.received(data));
  const t = o.asymmetricKeyType;
  if (typeof t !== "string") throw E("ERR_INVALID_ARG_TYPE", name + ".asymmetricKeyType", "string", t);
  const curve = t === "ec" ? o.namedCurve : U;
  if (t === "ec" && typeof curve !== "string") throw E("ERR_INVALID_ARG_TYPE", name + ".namedCurve", "string", curve);
  const b = N.bytesOf(data), q = K.PQ[t];
  if (t === "ec" || t === "ed25519" || t === "x25519") { if (format === "raw-seed") throw unfit(); }
  else if (!q) { if (t === "ed448" || t === "x448") throw format === "raw-seed" ? unfit() : wrong(); if (/^(?:ml-dsa|ml-kem|slh-dsa)-/.test(t)) wrong("Unsupported key type"); if (["rsa", "rsa-pss", "dsa", "dh"].includes(t)) throw unfit(); throw coded(TE, "ERR_INVALID_ARG_VALUE", "Invalid asymmetricKeyType: " + t); }
  else if (format === "raw-private") throw unfit();
  if (t !== "ec") return K.rawKey(t, b, priv) ?? wrong();
  const c = curveNamed(curve);
  if (!priv) { const pub = b.length ? K.num(P.whole(c, b)) : null; return pub ? { t, priv, c, pub } : wrong(); }
  const pub = b.length === CURVES[c][3] ? K.num(P.point(c, b)) : null;
  return pub ? { t, priv, c, k: b.slice(), pub } : wrong();
};
const toRaw = (k, o) => {
  if (k.n) throw unfit();
  if (o.format === "raw-public") return buf(k.t === "ec" ? shaped(k.pub, o.type === "compressed" ? 2 : 4) : k.pub.slice());
  if ((o.format === "raw-seed") !== !!K.PQ[k.t]) throw unfit();
  return buf(k.k.slice());
};
const unread = (l, r, name) => K.coded(Error, "ERR_OSSL_" + l + "_" + r, "Failed to read asymmetric key", { library: name + " routines", function: "OPENSSL_internal", reason: r });
const KINDS = ["ArrayBuffer", "Buffer", "TypedArray", "DataView", "string", "KeyObject", "CryptoKey"];
// what a caller gave as a key: a key record. want: "private", "public" or "secret" too
const keyIn = (v, want, name = "key", create = false) => {
  if (isCryptoKey(v)) v = asObject(v);
  if (isKeyObject(v)) {
    if (create) { if (v.type !== "private") throw E("ERR_CRYPTO_INVALID_KEY_OBJECT_TYPE", v.type, "private"); return K.open(slot(v)); }
    if (v.type === "secret") throw E("ERR_CRYPTO_INVALID_KEY_OBJECT_TYPE", "secret", want === "private" ? "private" : "private or public");
    if (want === "private" && v.type !== "private") throw E("ERR_CRYPTO_INVALID_KEY_OBJECT_TYPE", v.type, "private");
    return slot(v);
  }
  let o = {}, data = v;
  if (isObj(v) && !isBytes(v)) {
    o = v; data = v.key;
    if (isKeyObject(data) || isCryptoKey(data)) { if (create) throw E("ERR_INVALID_ARG_TYPE", name + ".key", ["string", "ArrayBuffer", "Buffer", "TypedArray", "DataView"], data); return keyIn(data, want, name); }
    if (o.format === "jwk") { const k = fromJwk(data, want); return want === "private" && create !== "public" ? k : want === "private" ? k : k; }
    if (RAWS.includes(o.format)) return fromRaw(o, want, name);
    if (typeof data !== "string" && !isBytes(data)) throw E("ERR_INVALID_ARG_TYPE", name + ".key", create || want === "private" && create === null ? ["string", "ArrayBuffer", "Buffer", "TypedArray", "DataView"] : KINDS, data);
  } else if (typeof v !== "string" && !isBytes(v)) throw E("ERR_INVALID_ARG_TYPE", name, create === null || create ? ["ArrayBuffer", "Buffer", "TypedArray", "DataView", "string", "object"] : KINDS, v);
  const { format = "pem", type, passphrase } = o;
  if (format !== "pem" && format !== "der" && format !== "jwk") throw E("ERR_INVALID_ARG_VALUE", "options.format", format);
  if (type !== U && type !== null && !(want === "private" ? PRIV : [...PUB, ...PRIV]).includes(type) || format === "der" && (type === U || type === null)) throw E("ERR_INVALID_ARG_VALUE", "options.type", type);
  if (passphrase !== U && typeof passphrase !== "string" && !isBytes(passphrase)) throw E("ERR_INVALID_ARG_VALUE", "options.passphrase", passphrase);
  const b = typeof data === "string" ? new Uint8Array(B.from(data, o.encoding === "buffer" ? U : o.encoding)) : N.bytesOf(data), pass = K.passOf(passphrase);
  if (format === "pem") {
    if (want === "private") return K.privateKey(b, pass);
    for (const [l, , h] of K.pems(b)) if (/PRIVATE KEY$/.test(l)) return K.privateKey(b, pass);
    return K.publicKey(b);
  }
  if (type === "spki") { try { return K.fromSpki(b); } catch (e) { if (!/^ERR_OSSL_ASN1/.test(e.code)) throw e; throw unread("EVP", "DECODE_ERROR", "public key"); } }
  if (b.length < 2) throw coded(Error, "ERR_OSSL_ASN1_HEADER_TOO_LONG", "error:0c00007b:ASN.1 encoding routines:OPENSSL_internal:HEADER_TOO_LONG");
  if (type === "sec1" || type === "pkcs1") {     // the form of a private key is told by its parts, whatever the name
    const two = () => { try { const l = K.kids(b, K.root(b)); return l.length < 3; } catch { return true; } };
    if (type === "pkcs1" && want !== "private" && two()) { let l; try { K.root(b); } catch { throw unread("RSA", "BAD_ENCODING", "RSA"); } try { return K.rsaPublic(b); } catch { throw unread("BN", "BAD_ENCODING", "bignum"); } }
    const l = K.kids(b, K.root(b));
    try { return l.length === 9 ? K.rsaPrivate(b) : l[1]?.[0] === 0x30 ? K.fromPkcs8(b) : K.ecPrivate(b); } catch (e) { if (!/^ERR_OSSL_ASN1/.test(e.code)) throw e; throw coded(Error, "ERR_OSSL_EVP_DECODE_ERROR", "error:06000066:public key routines:OPENSSL_internal:DECODE_ERROR"); }
  }
  const l = K.kids(b, K.root(b));
  if (l[0]?.[0] === 0x30 && l[1]?.[0] === 4) { if (pass === null) throw coded(TE, "ERR_MISSING_PASSPHRASE", "Passphrase required for encrypted key"); return K.fromPkcs8(K.open8(b, pass)); }
  return K.fromPkcs8(b);
};
const AESOID = { 16: "2.16.840.1.101.3.4.1.2", 24: "2.16.840.1.101.3.4.1.22", 32: "2.16.840.1.101.3.4.1.42" };
const seal8 = (b, cipher, pass) => {     // PBES2
  const c = N.cipherPart().find(cipher), name = c?.name;
  if (!c && !/^rc2-40-cbc$/i.test(cipher)) throw coded(Error, "ERR_CRYPTO_UNKNOWN_CIPHER", "Unknown cipher");
  if (!/^(?:aes-\d+|des-ede3|rc2)-cbc$/.test(name)) throw coded(Error, "ERR_OSSL_UNSUPPORTED_CIPHER", "error:1300007f:PKCS8 routines:OPENSSL_internal:UNSUPPORTED_CIPHER");
  const n = c.key, q = c.block, aes = q === 16, salt = K.random(16), iv = K.random(q), key = new Uint8Array(N.hash.pbkdf2(5, pass, salt, 2048, n)), z = q - b.length % q, full = K.join([b, new Uint8Array(z).fill(z)]), { seq, int, put, putOid } = K;
  return seq(seq(putOid("1.2.840.113549.1.5.13"), seq(seq(putOid("1.2.840.113549.1.5.12"), seq(put(4, salt), int([8, 0]), n === 16 && !aes ? int([16]) : K.NONE, seq(putOid("1.2.840.113549.2.9"), put(5)))), seq(putOid(aes ? AESOID[n] : n === 24 ? "1.2.840.113549.3.7" : "1.2.840.113549.3.2"), put(4, iv)))), put(4, aes ? K.num(P.aes(1, key, iv.slice(), full, 1)) : K.old8(n, key, iv, full, 1)));
};
// the checks of an encoding, by the name of its options
const encoding = (o, k, priv, name) => {
  const dot = name ? name + "." : "", { format, type, cipher, passphrase } = o, t = typeof k === "string" ? k : k.t;
  if (format === "jwk") { if (passphrase !== U && passphrase !== null) throw coded(Error, "ERR_CRYPTO_INCOMPATIBLE_KEY_OPTIONS", "The selected key encoding jwk does not support encryption."); return o; }
  if (RAWS.includes(format)) {
    if (priv && passphrase !== U) throw mismatch(name === "options" ? format : "raw format", "does not support encryption");
    if (priv === (format === "raw-public")) throw E("ERR_INVALID_ARG_VALUE", dot + "format", format);
    if (format === "raw-public" && t === "ec" && type !== U && type !== "compressed" && type !== "uncompressed") throw E("ERR_INVALID_ARG_VALUE", dot + "type", type, "must be one of: 'compressed', 'uncompressed'");
    if (priv && name !== "options" && type !== U) throw E("ERR_INVALID_ARG_VALUE", dot + "type", type);
    return o;
  }
  if (format !== "pem" && format !== "der") throw E("ERR_INVALID_ARG_VALUE", dot + "format", format);
  if (!(type === U && !priv && false) && !(priv ? PRIV : PUB).includes(type)) throw E("ERR_INVALID_ARG_VALUE", dot + "type", type);
  if (type === "pkcs1" && t !== "rsa") throw mismatch("pkcs1", "can only be used for RSA keys");
  if (type === "sec1" && t !== "ec") throw mismatch("sec1", "can only be used for EC keys");
  if (priv) {
    if (cipher !== U && cipher !== null) {
      if (typeof cipher !== "string") throw E("ERR_INVALID_ARG_VALUE", dot + "cipher", cipher);
      if (format === "der" && type !== "pkcs8") throw mismatch(type, "does not support encryption");
      if (typeof passphrase !== "string" && !isBytes(passphrase)) throw E("ERR_INVALID_ARG_VALUE", dot + "passphrase", passphrase);
    } else if (passphrase !== U && passphrase !== null) throw E("ERR_INVALID_ARG_VALUE", dot + "cipher", cipher);
  }
  return o;
};
const encode = (k, o) => {
  const { format, type, cipher, passphrase } = o;
  if (format === "jwk") return jwk(k);
  if (k.t === "dh") { if (RAWS.includes(format)) throw unfit(); noGen(); }
  if (k.dsa && RAWS.includes(format)) throw unfit();
  if (RAWS.includes(format)) return toRaw(k, o);
  let b = type === "pkcs1" ? K.pkcs1(k) : type === "sec1" ? K.sec1(k) : k.priv ? K.pkcs8(k) : K.spki(k), label = type === "pkcs1" ? k.priv ? "RSA PRIVATE KEY" : "RSA PUBLIC KEY" : type === "sec1" ? "EC PRIVATE KEY" : k.priv ? "PRIVATE KEY" : "PUBLIC KEY";
  if (k.priv && cipher && type !== "pkcs8") { const c = N.cipherPart().find(cipher), name = /^des-cbc$/i.test(cipher) ? "des-cbc" : c?.name; if (!name) throw coded(Error, "ERR_CRYPTO_UNKNOWN_CIPHER", "Unknown cipher"); return K.dekPem(label, b, name, K.passOf(passphrase)); }
  if (k.priv && cipher) { b = seal8(b, cipher, K.passOf(passphrase)); label = "ENCRYPTED PRIVATE KEY"; }
  return format === "pem" ? K.pem(label, b) : buf(b);
};

// ---- key objects
const details = k => {
  if (k.t === "ec") return { namedCurve: CURVES[k.c][0] };
  if (k.dsa) return { modulusLength: K.modBits({ n: k.dsa[0] }), divisorLength: K.modBits({ n: k.dsa[1] }) };
  if (!k.n) return {};
  const r = { modulusLength: K.modBits(k), publicExponent: big(k.e) };
  if (k.pss) { r.hashAlgorithm = NAMES[k.pss.hash]; r.mgf1HashAlgorithm = NAMES[k.pss.mgf]; r.saltLength = k.pss.salt; }
  return r;
};
const own = (k, name) => { const d = slot(k); if (d === U || d instanceof Uint8Array) throw coded(TE, "ERR_INVALID_THIS", 'Value of "this" must be of type ' + (d === U ? "KeyObject" : name)); return d; };
class AsymmetricKeyObject extends KeyObject {
  constructor(t, k) { super(t, ME, k); }
  get asymmetricKeyType() { return own(this, "AsymmetricKeyObject").t; }
  get asymmetricKeyDetails() { return details(own(this, "AsymmetricKeyObject")); }
}
const wantOptions = o => { if (!isObj(o)) throw E("ERR_INVALID_ARG_TYPE", "options", "object", o); return o; };
class PublicKeyObject extends AsymmetricKeyObject { constructor(k) { super("public", k); } export(o) { return encode(slot(this), encoding(wantOptions(o), slot(this), false, "options")); } toCryptoKey(a, ext, uses) { return N.webCrypto().fromKeyObject("public", slot(this), a, ext, uses); } }
class PrivateKeyObject extends AsymmetricKeyObject { constructor(k) { super("private", k); } export(o) { return encode(slot(this), encoding(wantOptions(o), slot(this), true, "options")); } toCryptoKey(a, ext, uses) { return N.webCrypto().fromKeyObject("private", slot(this), a, ext, uses); } }
const wrap = k => k.priv ? new PrivateKeyObject(k) : new PublicKeyObject(k);
for (const C of [PublicKeyObject, PrivateKeyObject]) { N.shown.add(C); N.define(C, "name", { value: "KeyObject" }); } N.shown.add(AsymmetricKeyObject); N.define(AsymmetricKeyObject, "name", { value: "KeyObject" });
const noObject = v => { if (isKeyObject(v) || isCryptoKey(v)) throw coded(TE, "ERR_INVALID_ARG_TYPE", 'The "key" argument must be of type string, ArrayBuffer, Buffer, TypedArray, or DataView. Received ' + N.received(v)); };
const createPrivateKey = v => { noObject(v); if (isObj(v) && !isBytes(v)) noObject(v.key); const k = keyIn(v, "private", "key", null); if (!k.priv) noJ(); return new PrivateKeyObject(k); }, noJ = () => noJwk("JWK does not contain private key material");
const createPublicKey = v => new PublicKeyObject(K.open(keyIn(v, "public", "key", true)));

// ---- signatures
const PKCS1 = 1, NOPAD = 3, OAEP = 4, PSSPAD = 6, intOpt = (o, n) => { const v = o[n]; if (v === U) return U; if (typeof v !== "number" || (v | 0) !== v) throw E("ERR_INVALID_ARG_VALUE", "options." + n, v); return v; };
const early = o => { const d = isObj(o) && !isBytes(o) && !isKeyObject(o) && !isCryptoKey(o) ? o.dsaEncoding : U; if (d !== U && d !== "der" && d !== "ieee-p1363") throw E("ERR_INVALID_ARG_VALUE", "options.dsaEncoding", d); return o; };
const sigOptions = (o, k) => {
  if (!isObj(o) || isBytes(o) || isKeyObject(o) || isCryptoKey(o)) return {};
  const pad = intOpt(o, "padding"), salt = intOpt(o, "saltLength"), d = o.dsaEncoding;
  if (d !== U && d !== "der" && d !== "ieee-p1363") throw E("ERR_INVALID_ARG_VALUE", "options.dsaEncoding", d);
  if (k?.n && pad === NOPAD) throw coded(Error, "ERR_OSSL_EVP_INVALID_PADDING_MODE", "error:06000073:public key routines:OPENSSL_internal:INVALID_PADDING_MODE");
  if (k?.n && pad !== U && pad !== PKCS1 && pad !== PSSPAD) throw coded(Error, "ERR_OSSL_EVP_ILLEGAL_OR_UNSUPPORTED_PADDING_MODE", "error:0600006d:public key routines:OPENSSL_internal:ILLEGAL_OR_UNSUPPORTED_PADDING_MODE");
  if (o.context !== U && !isBytes(o.context) && typeof o.context !== "string") throw E("ERR_INVALID_ARG_TYPE", "context", ["string", "ArrayBuffer", "Buffer", "TypedArray", "DataView"], o.context);
  return { far: o.context !== U, pss: pad === PSSPAD, salt, raw: d === "ieee-p1363" };
};
const algo = a => { const n = keyed(a); if (n === -1) throw coded(TE, "ERR_CRYPTO_INVALID_DIGEST", "Invalid digest: " + a); return n; };
const started = m => { if (!m) throw coded(Error, "ERR_CRYPTO_INVALID_STATE", "Not initialised"); return m; };
class Signer {
  #a; #s;
  init(a) { if (typeof a !== "string") throw new TE("First argument must be a string specifying the hash function"); this.#a = algo(a); this.#s = (this.#a === -2 ? [1, 3] : [this.#a]).map(x => N.hash.make(x)); }
  update(self, d, enc) { if (typeof d !== "string" && !ArrayBuffer.isView(d)) throw E("ERR_INVALID_ARG_TYPE", "data", ["string", "Buffer", "TypedArray", "DataView"], d); if (enc === "hex" && typeof d === "string" && d.length % 2) throw E("ERR_INVALID_ARG_VALUE", "encoding", enc, "is invalid for data of length " + d.length); for (const s of started(this.#s)) N.hash.update(s, bytes(d, "data", enc)); return self; }
  done() { const h = K.join(started(this.#s).map(s => new Uint8Array(N.hash.final(s)))); this.#s = U; return [this.#a, h]; }
}
const twoStep = k => { if (k.t === "ed25519" || /^ml-dsa/.test(k.t)) throw coded(Error, "ERR_CRYPTO_UNSUPPORTED_OPERATION", "Unsupported crypto operation"); return k; };
class Sign extends Signer {
  sign(o, enc) {
    if (!o) throw coded(Error, "ERR_CRYPTO_SIGN_KEY_REQUIRED", "No key provided to sign");
    const k = twoStep(keyIn(early(o), "private")), s = sigOptions(o, k), [a, h] = this.done();
    return give(K.sign(k, a, h, { ...s, hashed: true }) ?? failed(), enc);
  }
}
class Verify extends Signer {
  verify(o, sig, enc) { const g = bytes(sig, "signature", enc), k = twoStep(keyIn(early(o), "public")), s = sigOptions(o, k), [a, h] = this.done();
    if (s.raw && k.t === "ec" && g.length !== 2 * CURVES[k.c][3]) throw coded(Error, "ERR_CRYPTO_OPERATION_FAILED", "Malformed signature");
    return K.verify(k, a, h, g, { ...s, hashed: true }); }
}
const failed = () => { throw coded(Error, "ERR_CRYPTO_OPERATION_FAILED", "The operation failed"); };
const inOne = (a, data, o, want) => {
  if (a !== null && a !== U) str(a, "algorithm");
  data = bytes(data, "data");
  const k = keyIn(early(o), want), s = sigOptions(o, k), ed = k.t === "ed25519" || /^ml-dsa/.test(k.t);
  const n = ed ? null : a === null || a === U ? k.t === "ec" || k.n || k.dsa ? 5 : null : algo(a);
  // the rest goes to the callback, when there is one
  const ready = () => {
  if (ed && a !== null && a !== U) throw coded(Error, "ERR_OSSL_EVP_COMMAND_NOT_SUPPORTED", "error:06000065:public key routines:OPENSSL_internal:COMMAND_NOT_SUPPORTED");
  if (s.far) throw coded(Error, "ERR_CRYPTO_OPERATION_FAILED", "Context parameter is unsupported");
  };
  return [k, n, data, s, ready];
};
const sign = (a, data, key, cb) => {
  if (cb !== U) cbIs(cb);
  if (!key) throw coded(Error, "ERR_CRYPTO_SIGN_KEY_REQUIRED", "No key provided to sign");
  const [k, n, m, s, ready] = inOne(a, data, key, "private"), f = () => (ready(), buf(K.sign(k, n, m, s) ?? failed()));
  return cb ? call(cb, f) : f();
};
const verify = (a, data, key, sig, cb) => {
  if (cb !== U) cbIs(cb);
  if (a !== null && a !== U) str(a, "algorithm");
  bytes(data, "data");
  const g = bytes(sig, "signature").slice(), [k, n, m, s, ready] = inOne(a, data, key, "public"), f = () => (ready(), K.verify(k, n, m, g, s));
  return cb ? call(cb, f) : f();
};

// ---- RSA encryption
const rsaFail = (reason = "OAEP_DECODING_ERROR", n = "85") => { throw coded(Error, "ERR_OSSL_RSA_" + reason, "error:040000" + n + ":RSA routines:OPENSSL_internal:" + reason, { library: "RSA routines", function: "OPENSSL_internal", reason }); };
const evpFail = (reason, n) => { throw coded(Error, "ERR_OSSL_EVP_" + reason, "error:060000" + n + ":public key routines:OPENSSL_internal:" + reason, { library: "public key routines", function: "OPENSSL_internal", reason }); };
const sized = (k, m) => { if (m < 0) rsaFail("DATA_TOO_LARGE_FOR_KEY_SIZE", "72"); };
const xor = (a, b) => { for (let i = 0; i < a.length; i++) a[i] ^= b[i]; };
const oaep = (k, m, h, lab, g = h) => { const n = k.n.length, l = K.digest(h, lab), hl = l.length, room = n - 2 * hl - 2 - m.length; sized(k, room); const db = K.join([l, new Uint8Array(room), [1], m]), seed = K.random(hl); xor(db, K.mgf(g, seed, db.length)); xor(seed, K.mgf(g, db, hl)); return K.join([[0], seed, db]); };
const unoaep = (k, em, h, lab, g = h) => { const l = K.digest(h, lab), hl = l.length, seed = em.slice(1, 1 + hl), db = em.slice(1 + hl); if (em.length < 2 * hl + 2) rsaFail(); xor(seed, K.mgf(g, db, hl)); xor(db, K.mgf(g, seed, db.length)); let bad = em[0], at = 0, seen = 0; for (let i = 0; i < hl; i++) bad |= db[i] ^ l[i]; for (let i = hl; i < db.length; i++) { const one = +(db[i] === 1), zero = +(db[i] === 0); if (!seen) { if (one) { seen = 1; at = i + 1; } else if (!zero) bad |= 1; } } if (bad || !seen) rsaFail(); return db.subarray(at); };
const rsaArgs = (o, data, priv, pads) => {
  const p = isObj(o) && !isBytes(o) && !(isKeyObject(o)) ? o : {};
  let h = 3, g;
  if (p.oaepHash !== U) { str(p.oaepHash, "key.oaepHash"); h = keyed(p.oaepHash); if (h === -1) throw coded(Error, "ERR_OSSL_EVP_INVALID_DIGEST", "Invalid digest used"); }
  if (p.mgf1Hash !== U) { str(p.mgf1Hash, "key.mgf1Hash"); g = keyed(p.mgf1Hash); if (g === -1) throw coded(Error, "ERR_OSSL_EVP_INVALID_DIGEST", "Invalid digest used"); }
  const lab = p.oaepLabel === U ? K.NONE : isBytes(p.oaepLabel) || typeof p.oaepLabel === "string" ? bytes(p.oaepLabel) : (() => { throw E("ERR_INVALID_ARG_TYPE", "key.oaepLabel", ["string", "ArrayBuffer", "Buffer", "TypedArray", "DataView"], p.oaepLabel); })();
  const k = keyIn(o, priv ? "private" : "public"), pad = Number(p.padding) | 0 || U, m = bytes(data, "buffer", p.encoding);
  if (k.dsa) noGen();
  if (k.t !== "rsa") throw coded(Error, "ERR_OSSL_EVP_OPERATION_NOT_SUPPORTED_FOR_THIS_KEYTYPE", "error:0600007d:public key routines:OPENSSL_internal:OPERATION_NOT_SUPPORTED_FOR_THIS_KEYTYPE");
  if (pad !== U && !pads.includes(pad)) evpFail("ILLEGAL_OR_UNSUPPORTED_PADDING_MODE", "6d");
  if (!pads.includes(OAEP) && (p.oaepHash !== U || p.mgf1Hash !== U || p.oaepLabel !== U)) evpFail("INVALID_OPERATION", "72");
  return [k, pad, m, h, lab, g ?? h];
};
const type2 = (k, m, one) => { const n = k.n.length - m.length - 3, r = new Uint8Array(k.n.length); sized(k, n - 8); r[1] = one ? 1 : 2; if (one) r.fill(255, 2, 2 + n); else { const x = K.random(n); for (let i = 0; i < n; i++) { while (!x[i]) x[i] = K.random(1)[0]; } r.set(x, 2); } r.set(m, n + 3); return r; };
const untype = (em, t) => { let at = 2; while (at < em.length && (t === 1 ? em[at] === 255 : em[at])) at++; if (t === 1 && (em[0] || em[1] !== 1)) rsaFail("BLOCK_TYPE_IS_NOT_01", "6b"); if (em[0] || em[1] !== t || at < 10 || em[at] !== 0) rsaFail("PKCS_DECODING_ERROR", "8a"); return em.subarray(at + 1); };
const exact = (k, m) => { if (m.length > k.n.length) rsaFail("DATA_TOO_LARGE_FOR_KEY_SIZE", "72"); if (m.length < k.n.length) rsaFail("DATA_TOO_SMALL", "74"); return m; };
const whole1 = (k, m) => { if (m.length !== k.n.length) rsaFail("DATA_LEN_NOT_EQUAL_TO_MOD_LEN", "70"); return m; }, over = () => rsaFail("DATA_TOO_LARGE_FOR_MODULUS", "73");
const fits = (k, m) => big(m) < big(k.n) ? m : over();
const publicEncrypt = (o, d) => { const [k, pad = OAEP, m, h, lab, g] = rsaArgs(o, d, false, [PKCS1, NOPAD, OAEP]); return buf(K.num(P.power(pad === OAEP ? oaep(k, m, h, lab, g) : pad === PKCS1 ? type2(k, m) : fits(k, exact(k, m)), k.e, k.n)) ?? over()); };
const privateDecrypt = (o, d) => { const [k, pad = OAEP, m, h, lab, g] = rsaArgs(o, d, true, [PKCS1, NOPAD, OAEP]); if (pad === PKCS1) throw coded(TE, "ERR_INVALID_ARG_VALUE", "RSA_PKCS1_PADDING is no longer supported for private decryption"); const em = K.rsaRaw(k, whole1(k, m)) ?? over(); return buf((pad === OAEP ? unoaep(k, em, h, lab, g) : em).slice()); };
const privateEncrypt = (o, d) => { const [k, pad = PKCS1, m] = rsaArgs(o, d, true, [PKCS1, NOPAD, PSSPAD]); if (pad === PSSPAD) rsaFail("UNKNOWN_PADDING_TYPE", "8f"); if (pad === PKCS1 && m.length > k.n.length - 11) rsaFail("DIGEST_TOO_BIG_FOR_RSA_KEY", "76"); return buf(K.rsaRaw(k, pad === PKCS1 ? type2(k, m, true) : exact(k, m)) ?? over()); };
const publicDecrypt = (o, d) => { const [k, pad = PKCS1, m] = rsaArgs(o, d, false, [PKCS1, NOPAD]), em = K.rsaOpen(k, fits(k, whole1(k, m))) ?? over(); return buf((pad === PKCS1 ? untype(em, 1) : em).slice()); };

// ---- new keys
const inverse = (a, m) => { let [x, y, u, v] = [a % m, m, 1n, 0n]; while (x > 1n) { const q = y / x; [x, y] = [y - q * x, x]; [u, v] = [v - q * u, u]; } return (u % m + m) % m; };
const makeRsa = (n, e) => {
  const E1 = BigInt(e), half = n + 1 >> 1;
  for (;;) {
    let p = big(new Uint8Array(P.prime(half))), q = big(new Uint8Array(P.prime(n - half)));
    if (p === q || p % E1 === 1n || q % E1 === 1n) continue;
    if (p < q) [p, q] = [q, p];
    const phi = (p - 1n) * (q - 1n), d = inverse(E1, phi), m = fromBig(p * q);
    if (d * E1 % phi !== 1n || m.length * 8 - Math.clz32(m[0]) + 24 !== n) continue;
    return { t: "rsa", priv: true, n: m, e: fromBig(E1), d: fromBig(d), p: fromBig(p), q: fromBig(q), dp: fromBig(d % (p - 1n)), dq: fromBig(d % (q - 1n)), qi: fromBig(inverse(q, p)) };
  }
};
const u32 = (v, n) => { if (typeof v !== "number") throw E("ERR_INVALID_ARG_TYPE", n, "number", v); if (!Number.isInteger(v)) throw E("ERR_OUT_OF_RANGE", n, "an integer", v); if (v < 0 || v > 4294967295) throw E("ERR_OUT_OF_RANGE", n, ">= 0 && <= 4294967295", v); return v; };
const curveNamed = (s, err) => { const c = CURVES.findIndex(x => x[0] === s || x[1] === s); if (c < 0) throw err ? err() : coded(TE, "ERR_CRYPTO_INVALID_CURVE", "Invalid EC curve name"); return c; };
const makeKey = (t, o) => {
  str(t, "type");
  if (o !== U) obj(o, "options");
  if (t === "rsa" || t === "rsa-pss") {
    obj(o, "options");
    const n = u32(o.modulusLength, "options.modulusLength"), e = o.publicExponent === U || o.publicExponent === null ? 65537 : u32(o.publicExponent, "options.publicExponent");
    let pss;
    if (e < 3 || !(e & 1)) throw coded(RangeError, "ERR_OUT_OF_RANGE", "publicExponent is invalid");
    if (t === "rsa-pss") {
      const h = o.hashAlgorithm, g = o.mgf1HashAlgorithm, s = o.saltLength;
      if (h !== U) str(h, "options.hashAlgorithm"); if (g !== U) str(g, "options.mgf1HashAlgorithm");
      if (s !== U) { if (typeof s !== "number") throw E("ERR_INVALID_ARG_TYPE", "options.saltLength", "number", s); if (!Number.isInteger(s) || s < 0 || s > 2147483647) throw E("ERR_OUT_OF_RANGE", "options.saltLength", ">= 0 && <= 2147483647", s); }
      for (const x of ["hash", "mgf1Hash"]) if (o[x] !== U) throw E("ERR_INVALID_ARG_VALUE", "options." + x, o[x], "is no longer supported");
      const hi = h === U ? U : find(h), gi = g === U ? hi : find(g);
      if (hi === -1) throw coded(TE, "ERR_CRYPTO_INVALID_DIGEST", "Invalid digest: " + h); if (gi === -1) throw coded(TE, "ERR_CRYPTO_INVALID_DIGEST", "Invalid MGF1 digest: " + g);
      if (hi !== U || gi !== U || s !== U) pss = { hash: hi ?? 3, mgf: gi ?? hi ?? 3, salt: s ?? (hi === U ? 20 : K.size(hi)) };
    }
    return () => { if (n < 512 || n > 8192) throw coded(Error, n < 512 ? "ERR_OSSL_RSA_KEY_SIZE_TOO_SMALL" : "ERR_OSSL_RSA_MODULUS_TOO_LARGE", n < 512 ? "error:04000078:RSA routines:OPENSSL_internal:KEY_SIZE_TOO_SMALL" : "error:04000080:RSA routines:OPENSSL_internal:MODULUS_TOO_LARGE"); const k = makeRsa(n, e); if (t !== "rsa") { k.t = t; if (pss) k.pss = pss; } return k; };
  }
  if (t === "ec") { obj(o, "options"); const c = curveNamed(str(o.namedCurve, "options.namedCurve")), p = o.paramEncoding; if (p !== U && p !== null && p !== "named" && p !== "explicit") throw E("ERR_INVALID_ARG_VALUE", "options.paramEncoding", p); return p === "explicit" ? () => { throw coded(Error, "ERR_OSSL_EVP_INVALID_PARAMETERS", "error:06000085:public key routines:OPENSSL_internal:INVALID_PARAMETERS"); } : () => makeEc(c); }
  if (t === "dsa") {
    obj(o, "options"); u32(o.modulusLength, "options.modulusLength");
    if (o.divisorLength !== U && o.divisorLength !== null) int31(o.divisorLength, "options.divisorLength");
    return noGen;
  }
  if (t === "dh") {
    obj(o, "options");
    const { group: name, prime, primeLength, generator } = o, pair = (a, b) => { throw coded(TE, "ERR_INCOMPATIBLE_OPTION_PAIR", 'Option "' + a + '" cannot be used in combination with option "' + b + '"'); };
    if (name !== U && name !== null) {
      for (const x of ["prime", "primeLength", "generator"]) if (o[x] !== U && o[x] !== null) pair("group", x);
      const p = group(str(name, "options.group"));
      return () => makeDh(p, new Uint8Array([2]));
    }
    if (prime !== U && prime !== null) {
      if (primeLength !== U && primeLength !== null) pair("prime", "primeLength");
      if (!ArrayBuffer.isView(prime)) throw coded(TE, "ERR_INVALID_ARG_TYPE", 'The "options.prime" property must be of type Buffer, TypedArray, or DataView. Received ' + N.received(prime));
    } else if (primeLength !== U && primeLength !== null) int31(primeLength, "options.primeLength");
    else throw coded(TE, "ERR_MISSING_OPTION", "At least one of the group, prime, or primeLength options is required");
    const g = generator === U || generator === null ? 2 : int31(generator, "options.generator");
    if (!prime) return noGen;
    const p = N.bytesOf(prime).slice();
    return () => makeDh(p, fromBig(BigInt(g)));
  }
  if (t === "ed25519" || t === "x25519" || K.PQ[t]) return () => K.rawKey(t, K.random(K.PQ[t]?.[2] ?? 32), true);
  throw E("ERR_INVALID_ARG_VALUE", "type", t, "must be a supported key type");
};
const int31 = (v, n) => { if (typeof v !== "number") throw E("ERR_INVALID_ARG_TYPE", n, "number", v); if (!Number.isInteger(v)) throw E("ERR_OUT_OF_RANGE", n, "an integer", v); if (v < 0 || v > 2147483647) throw E("ERR_OUT_OF_RANGE", n, ">= 0 && <= 2147483647", v); return v; };
const noGen = () => { throw coded(Error, "ERR_OSSL_EVP_UNSUPPORTED_ALGORITHM", "error:06000080:public key routines:OPENSSL_internal:UNSUPPORTED_ALGORITHM"); };
const makeDh = (p, g) => { const d = new DiffieHellman(NEW, p, g); return { t: "dh", priv: true, pub: new Uint8Array(d.generateKeys()), k: new Uint8Array(d.getPrivateKey()), m: p, g }; };
const makeEc = c => { const k = new Uint8Array(P.point(c, 1)); return { t: "ec", priv: true, c, k, pub: new Uint8Array(P.point(c, k)) }; };
const pairOf = (t, o) => {
  const pu = o?.publicKeyEncoding, pr = o?.privateKeyEncoding;
  const f = makeKey(t, o);
  for (const [v, p, n] of [[pu, false, "publicKeyEncoding"], [pr, true, "privateKeyEncoding"]]) { if (v === U || v === null) continue; if (!isObj(v)) throw E("ERR_INVALID_ARG_VALUE", "options." + n, v); encoding(v, t, p, "options." + n); }
  return () => { const k = f(), q = K.open(k); return [pu ? encode(q, pu) : new PublicKeyObject(q), pr ? encode(k, pr) : new PrivateKeyObject(k)]; };
};
const generateKeyPairSync = (t, o) => { const [publicKey, privateKey] = pairOf(t, o)(); return { publicKey, privateKey }; };
const generateKeyPair = (t, o, cb) => { if (typeof o === "function") { cb = o; o = U; } cbIs(cb); const f = pairOf(t, o); setImmediate(() => { let r; try { r = f(); } catch (e) { return cb(e); } cb(null, ...r); }); };

// ---- primes
const numIn = (v, n) => { if (typeof v === "bigint") { if (v < 0n) throw E("ERR_OUT_OF_RANGE", n, ">= 0", v); return fromBig(v); } if (isBytes(v)) return N.bytesOf(v); throw E("ERR_INVALID_ARG_TYPE", n, ["ArrayBuffer", "TypedArray", "Buffer", "DataView", "bigint"], v); };
const checkArgs = (v, o) => { const b = numIn(v, "candidate").slice(); if (b.length > 67108856) throw coded(Error, "ERR_OSSL_BN_BIGNUM_TOO_LONG", "error:03000066:bignum routines:OPENSSL_internal:BIGNUM_TOO_LONG"); if (o !== U) obj(o, "options"); const c = o?.checks ?? 0; if (typeof c !== "number") throw E("ERR_INVALID_ARG_TYPE", "options.checks", "number", c); if (!Number.isInteger(c)) throw E("ERR_OUT_OF_RANGE", "options.checks", "an integer", c); if (c < 0 || c > 2147483647) throw E("ERR_OUT_OF_RANGE", "options.checks", ">= 0 && <= 2147483647", c); return () => P.isPrime(b, c || 64) === true; };
const checkPrimeSync = (v, o = {}) => checkArgs(v, o)(), checkPrime = (v, o, cb) => { if (typeof o === "function") { cb = o; o = {}; } cbIs(cb); call(cb, checkArgs(v, o), true); };
const primeArgs = (n, o = {}) => {
  if (typeof n !== "number") throw E("ERR_INVALID_ARG_TYPE", "size", "number", n); if (!Number.isInteger(n)) throw E("ERR_OUT_OF_RANGE", "size", "an integer", n); if (n < 1 || n > 2147483647) throw E("ERR_OUT_OF_RANGE", "size", ">= 1 && <= 2147483647", n);
  obj(o, "options");
  for (const k of ["safe", "bigint"]) if (o[k] !== U && typeof o[k] !== "boolean") throw E("ERR_INVALID_ARG_TYPE", "options." + k, "boolean", o[k]);
  const a = o.add === U ? U : big(numIn(o.add, "options.add")), r = o.rem === U ? U : big(numIn(o.rem, "options.rem"));
  if (a !== U) { if (a.toString(2).length > n) throw coded(RangeError, "ERR_OUT_OF_RANGE", "invalid options.add"); if (r !== U && a <= r) throw coded(RangeError, "ERR_OUT_OF_RANGE", "invalid options.rem"); }
  const out = x => o.bigint ? x : (b => b.buffer.slice(b.byteOffset, b.byteOffset + b.length))(fromBig(x, Math.ceil(n / 8))), good = x => P.isPrime(fromBig(x), 20) === true;
  return () => {
    for (;;) {
      let x;
      if (o.safe && a === U && n > 64) return out(2n * big(new Uint8Array(P.prime(n - 1, 0, 0, true))) + 1n);
      if (n >= 64 && (a === U || a < 1n << 30n)) x = big(new Uint8Array(a === U ? P.prime(n) : P.prime(n, Number(a), Number(r ?? 1n))));
      else if (a === U && n >= 32) x = big(new Uint8Array(P.prime(n)));
      else {
        const b = K.random(Math.ceil(n / 8)); x = big(b) & (1n << BigInt(n)) - 1n;
        if (n > 2) x |= 3n << BigInt(n - 2); else x |= 2n >> BigInt(2 - n);
        if (a !== U) { x -= x % a; x += r ?? 1n; } else if (n > 2) x |= 1n;
        if (x.toString(2).length !== n || !good(x)) { if (n <= 1) throw coded(Error, "ERR_OSSL_BN_BITS_TOO_SMALL", "error:03000067:bignum routines:OPENSSL_internal:BITS_TOO_SMALL"); continue; }
      }
      if (o.safe && n > 3 && !good(x >> 1n)) continue;
      return out(x);
    }
  };
};
const generatePrimeSync = (n, o) => primeArgs(n, o)(), generatePrime = (n, o, cb) => { if (typeof o === "function") { cb = o; o = {}; } cbIs(cb); call(cb, primeArgs(n, o), true); };

// ---- key agreement
const plain = (b, enc) => give(b, enc);
class ECDH {
  #c; #k; #p; #loose = false;
  constructor(c) { str(c, "curve"); this.#c = curveNamed(c, () => coded(TE, "ERR_CRYPTO_INVALID_CURVE", "Invalid EC curve name")); }
  static convertKey(key, curve, inEnc, outEnc, form) {
    str(curve, "curve");
    const c = curveNamed(curve), b = bytes(key, "key", inEnc);
    if (!b.length) return "";
    const p = K.num(P.whole(c, b));
    if (!p) throw coded(Error, "ERR_CRYPTO_OPERATION_FAILED", "Failed to convert Buffer to EC_POINT");
    return plain(shaped(p, form), outEnc);
  }
  generateKeys(enc, form) { const k = makeEc(this.#c); this.#k = k.k; this.#p = k.pub; this.#loose = false; return this.getPublicKey(enc, form); }
  computeSecret(other, inEnc, outEnc) {
    const b = bytes(other, "otherPublicKey", inEnc);
    const unpaired = () => coded(RangeError, "ERR_CRYPTO_INVALID_KEYPAIR", "Invalid key pair");
    if (!this.#k && !this.#p) throw unpaired();
    if (this.#k && this.#loose) { if (!K.same(K.num(P.point(this.#c, this.#k)), this.#p)) throw unpaired(); this.#loose = false; }
    const r = K.num(this.#k ? P.point(this.#c, this.#k, b) : P.whole(this.#c, b));
    if (r && !this.#k) throw coded(Error, "ERR_CRYPTO_OPERATION_FAILED", "Failed to compute ECDH key");
    if (!r) throw coded(Error, "ERR_CRYPTO_ECDH_INVALID_PUBLIC_KEY", "Public key is not valid for specified curve");
    return plain(r.slice(1, 1 + CURVES[this.#c][3]), outEnc);
  }
  getPrivateKey(enc) { if (!this.#k) throw K.coded(Error, "ERR_CRYPTO_INVALID_STATE", "Failed to get ECDH private key", {}); return plain(this.#k.slice(), enc); }
  getPublicKey(enc, form) { const f = shape(form); if (!this.#p) throw K.coded(Error, "ERR_CRYPTO_INVALID_STATE", "Failed to get ECDH public key", {}); return plain(shaped(this.#p, f), enc); }
  setPrivateKey(k, enc) { const b = bytes(k, "key", enc), n = CURVES[this.#c][3], p = b.length <= n && K.num(P.point(this.#c, b)); if (!p) throw coded(Error, "ERR_CRYPTO_INVALID_KEYTYPE", "Private key is not valid for specified curve."); this.#k = K.wide(b, n); this.#p = p; this.#loose = false; }
  setPublicKey(k, enc) { const p = K.num(P.whole(this.#c, bytes(k, "key", enc))); if (!p) throw coded(Error, "ERR_CRYPTO_OPERATION_FAILED", "Failed to convert Buffer to EC_POINT"); this.#p = p; this.#loose = true; }
}
const shape = f => { if (f === U || f === null || f === "uncompressed" || f === 4) return 4; if (f === "compressed" || f === 2) return 2; if (f === "hybrid" || f === 6) return 6; throw coded(TE, "ERR_CRYPTO_ECDH_INVALID_FORMAT", "Invalid ECDH format: " + String(f)); };
const shaped = (p, f) => { f = typeof f === "number" && f !== 4 && f !== 2 && f !== 6 ? shape(f) : shape(f); const n = (p.length - 1) / 2, odd = p[2 * n] & 1; if (f === 4) return p.slice(); const r = f === 2 ? p.slice(0, n + 1) : p.slice(); r[0] = f | odd; return r; };
// the groups of RFC 2409 and 3526: 2^n - 2^(n-64) - 1 + 2^64 (floor(2^(n-130) pi) + c)
const MODP = { modp2: [1024, 129093n], modp5: [1536, 741804n], modp14: [2048, 124476n], modp15: [3072, 1690314n], modp16: [4096, 240904n], modp17: [6144, 929484n], modp18: [8192, 4743158n] };
const atan = (x, one) => { let t = one / x, s = t; const q = x * x; for (let n = 3n, sign = -1n; t; n += 2n, sign = -sign) { t /= q; s += sign * (t / n); } return s; };
let pi;
const group = name => { const g = MODP[name]; if (!g) throw coded(Error, "ERR_CRYPTO_UNKNOWN_DH_GROUP", "Unknown DH group"); pi ??= 4n * (4n * atan(5n, 1n << 8256n) - atan(239n, 1n << 8256n)); const n = BigInt(g[0]); return fromBig((1n << n) - (1n << n - 64n) - 1n + (1n << 64n) * ((pi >> 8256n - n + 130n) + g[1])); };
const noDh = (c, m) => coded(Error, c, m);
const dhArg = (name, v) => { throw coded(TE, "ERR_INVALID_ARG_TYPE", "The \"" + name + "\" argument must be of type number, string, ArrayBuffer, Buffer, TypedArray, or DataView. Received " + E("ERR_INVALID_ARG_TYPE", name, "x", v).message.split(" Received ")[1]); };
class DiffieHellman {
  #p; #g; #k; #y;
  constructor(size, keyEnc, gen, genEnc) {
    if (!new.target) return new DiffieHellman(size, keyEnc, gen, genEnc);
    O.defineProperty(this, "verifyError", VERIFYERROR);
    if (size === NEW) { this.#p = keyEnc; this.#g = gen; return; }
    if (typeof size !== "number" && typeof size !== "string" && !isBytes(size)) dhArg("sizeOrKey", size);
    if (typeof size === "number" && ((size | 0) !== size)) throw E("ERR_OUT_OF_RANGE", "sizeOrKey", Number.isInteger(size) ? ">= -2147483648 && <= 2147483647" : "an integer", size);
    if (keyEnc !== U && !B.isEncoding(keyEnc) && keyEnc !== "buffer") { genEnc = gen; gen = keyEnc; keyEnc = U; }
    if (!gen) gen = 2; else if (typeof size === "number" && typeof gen !== "number") throw coded(TE, "ERR_INVALID_ARG_TYPE", "Second argument must be an int32"); else if (typeof gen === "number") { if ((gen | 0) !== gen) throw E("ERR_OUT_OF_RANGE", "generator", Number.isInteger(gen) ? ">= -2147483648 && <= 2147483647" : "an integer", gen); } else if (typeof gen === "string") gen = bytes(gen, "generator", genEnc); else if (!isBytes(gen)) dhArg("generator", gen);
    const g = typeof gen === "number" ? gen : big(N.bytesOf(gen)), low = () => { if (g < 2) throw coded(Error, "ERR_OSSL_DH_BAD_GENERATOR", "error:05000064:Diffie-Hellman routines:OPENSSL_internal:BAD_GENERATOR"); };
    if (typeof size === "number") {
      if (size < 2) throw coded(Error, "ERR_OSSL_BN_BITS_TOO_SMALL", "error:03000067:bignum routines:OPENSSL_internal:BITS_TOO_SMALL", { library: "bignum routines", reason: "BITS_TOO_SMALL" });
      low();
      const [a, r] = g === 2 ? [24n, 23n] : g === 5 ? [60n, 59n] : [12n, 11n];     // such that g makes the large group, as OpenSSL does
      for (;;) { const q = size < 40 ? primeArgs(size, { bigint: true })() : big(new Uint8Array(P.prime(size - 1, Number(a / 2n), Number(r / 2n), size > 64))), x = size < 40 ? q : 2n * q + 1n; if (x.toString(2).length === size && P.isPrime(fromBig(x), 20) === true) { this.#p = fromBig(x); break; } }
    } else { this.#p = bytes(size, "sizeOrKey", keyEnc).slice(); low(); if (!(this.#p[this.#p.length - 1] & 1)) throw noDh("ERR_CRYPTO_OPERATION_FAILED", "Checking DH parameters failed"); if (BigInt(g) >= big(this.#p)) throw noDh("ERR_CRYPTO_OPERATION_FAILED", "Checking DH parameters failed"); }
    this.#g = typeof gen === "number" ? fromBig(BigInt(gen)) : N.bytesOf(gen).slice();
  }
  get $error() { if (!isObj(this) || !(#p in this)) throw E("ERR_INVALID_THIS", "DiffieHellman"); const p = this.#p; return (p[p.length - 1] & 1) && P.isPrime(p, 20) === true ? P.isPrime(fromBig(big(p) >> 1n), 20) === true ? 0 : 2 : 1; }
  generateKeys(enc) { const n = K.cut(this.#p); if (!this.#k) { const top = big(n); let k; do { k = K.random(n.length > 64 ? 64 : n.length); } while (big(k) < 2n || big(k) >= top - 1n); this.#k = k; } this.#y = K.num(P.power(this.#g, this.#k, n)); return plain(this.#y, enc); }
  computeSecret(other, inEnc, outEnc) {
    const b = bytes(other, "otherPublicKey", inEnc), n = K.cut(this.#p), y = big(b), p = big(n);
    if (!this.#k) throw noDh("ERR_CRYPTO_INVALID_STATE", "No private key");
    if (y <= 1n) throw coded(RangeError, "ERR_CRYPTO_INVALID_KEYLEN", "Supplied key is too small"); if (y >= p - 1n) throw coded(RangeError, "ERR_CRYPTO_INVALID_KEYLEN", "Supplied key is too large");
    return plain(K.num(P.power(b, this.#k, n)) ?? failed(), outEnc);
  }
  getPrime(enc) { return plain(this.#p.slice(), enc); } getGenerator(enc) { return plain(this.#g.slice(), enc); }
  getPublicKey(enc) { if (!this.#y) throw noDh("ERR_CRYPTO_INVALID_STATE", "No public key - did you forget to generate one?"); return plain(this.#y.slice(), enc); }
  getPrivateKey(enc) { if (!this.#k) throw noDh("ERR_CRYPTO_INVALID_STATE", "No private key - did you forget to generate one?"); return plain(this.#k.slice(), enc); }
  setPublicKey(k, enc) { this.#y = bytes(k, "key", enc).slice(); } setPrivateKey(k, enc) { this.#k = bytes(k, "key", enc).slice(); }
}
const NEW = Symbol(), VERIFYERROR = { get: O.getOwnPropertyDescriptor(DiffieHellman.prototype, "$error").get, enumerable: true, configurable: true };
O.defineProperty(VERIFYERROR.get, "name", { value: "get verifyError", configurable: true });
delete DiffieHellman.prototype.$error;
class DiffieHellmanGroup { constructor(name) { str(name, "name"); return O.setPrototypeOf(new DiffieHellman(NEW, group(name), new Uint8Array([2])), DiffieHellmanGroup.prototype); } }
for (const C of [DiffieHellmanGroup, DiffieHellman]) {    // the members can be listed, and the constructor is the last of them
  const P = C.prototype;
  for (const n of ["generateKeys", "computeSecret", "getPrime", "getGenerator", "getPublicKey", "getPrivateKey", "setPublicKey", "setPrivateKey"]) { if (C === DiffieHellmanGroup && n[0] === "s") continue; const value = DiffieHellman.prototype[n]; delete P[n]; O.defineProperty(P, n, { value, enumerable: true, writable: true, configurable: true }); }
  N.shown.add(C); delete P.constructor; O.defineProperty(P, "constructor", { value: C, writable: true, configurable: true });
}
const loose = C => new Proxy(C, { apply: (_, t, a) => new C(...a) });
const diffieHellman = (o, cb) => {
  obj(o, "options");
  if (cb !== U) cbIs(cb);
  const { privateKey: a, publicKey: b } = o;
  if (!(isKeyObject(a))) throw E("ERR_INVALID_ARG_VALUE", "options.privateKey", a); if (!(isKeyObject(b))) throw E("ERR_INVALID_ARG_VALUE", "options.publicKey", b);
  if (a.type !== "private") throw E("ERR_CRYPTO_INVALID_KEY_OBJECT_TYPE", a.type, "private"); if (b.type !== "public" && b.type !== "private") throw E("ERR_CRYPTO_INVALID_KEY_OBJECT_TYPE", b.type, "private or public");
  const x = slot(a), y = slot(b);
  if (x.t !== y.t || x.t !== "x25519" && x.t !== "ec" && x.t !== "dh") throw coded(Error, "ERR_CRYPTO_INCOMPATIBLE_KEY", "Incompatible key types for Diffie-Hellman: " + x.t + " and " + y.t);
  const f = () => { const r = x.t === "dh" ? K.same(x.m, y.m) && K.same(x.g, y.g) ? K.num(P.power(y.pub, x.k, K.cut(x.m))) : null : x.t === "x25519" ? K.num(P.x25519(x.k, y.pub)) : x.t === "ec" && x.c === y.c ? K.num(P.point(x.c, x.k, y.pub))?.slice(1, 1 + CURVES[x.c][3]) : null; if (!r) throw coded(Error, "ERR_CRYPTO_OPERATION_FAILED", "diffieHellman operation failed"); return buf(r); };
  return cb ? call(cb, f) : f();
};

// ---- certificates
const CERT = Symbol("certificate"), USAGE = null, hostParts = s => s.toLowerCase().replace(/\.$/, "").split(".");
const hostOk = (pattern, host, wild, partial) => {
  const a = hostParts(pattern), b = hostParts(host);
  if (a.slice(1).join(".") !== b.slice(1).join(".") || a.length !== b.length) return false;
  if (a[0] === b[0]) return true;
  const i = a[0].indexOf("*");
  if (i < 0 || !wild || a.length < 3 || a[0].startsWith("xn--") || b[0].startsWith("xn--") && a[0] !== "*" || a[0].lastIndexOf("*") !== i || a[0] !== "*" && !partial) return false;
  return b[0].length >= a[0].length && b[0].startsWith(a[0].slice(0, i)) && b[0].endsWith(a[0].slice(i + 1));
};
const nameLines = l => l.length ? l.map(([k, v]) => k + "=" + v.replace(/[\x00-\x1f\x7f]/g, x => "\\" + x.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")).replace(/[,+"\\<>;]/g, "\\$&")).join("\n") : U;
const checkOptions = o => { if (o === U) return {}; if (typeof o === "function") throw E("ERR_INVALID_ARG_TYPE", "options", "object", o); obj(o, "options"); o = { __proto__: null, ...o }; if (o.subject !== U) { str(o.subject, "options.subject"); if (!["always", "never", "default"].includes(o.subject)) throw E("ERR_INVALID_ARG_VALUE", "options.subject", o.subject); } for (const k of ["wildcards", "partialWildcards", "multiLabelWildcards", "singleLabelSubdomains"]) if (o[k] !== U && typeof o[k] !== "boolean") throw E("ERR_INVALID_ARG_TYPE", "options." + k, "boolean", o[k]); return o; };
const instance = (name, of, v) => coded(TE, "ERR_INVALID_ARG_TYPE", "The \"" + name + "\" argument must be an instance of " + of + ". Received " + N.received(v));
const pkeyIn = (k, t) => { if (!(isKeyObject(k))) throw instance("pkey", "KeyObject", k); if (k.type !== t) throw E("ERR_INVALID_ARG_VALUE", "pkey", k); return slot(k); };
const issued = (c, by) => K.same(c.issuerRaw, by.subjectRaw) && (!c.akid || !by.skid || K.same(c.akid, by.skid)) && (by.usage === U || (by.usage & 4) !== 0);
const badName = () => coded(TE, "ERR_INVALID_ARG_VALUE", "Invalid name"), clean = s => { if (s.includes("\0")) throw badName(); };
class X509Certificate {
  constructor(v) {
    let c = v instanceof K.Cert ? v : null;
    if (!c) {
      if (typeof v !== "string" && !isBytes(v)) throw E("ERR_INVALID_ARG_TYPE", "buffer", ["string", "Buffer", "TypedArray", "DataView"], v);
      const b = bytes(v), one = K.pems(b).find(x => /CERTIFICATE$/.test(x[0]));
      const broken = (why, n) => coded(Error, "ERR_OSSL_PEM_" + why, "error:090000" + n + ":PEM routines:OPENSSL_internal:" + why, { library: "PEM routines", function: "OPENSSL_internal", reason: why });
      if (one) { if (!one[1].length) throw broken("NO_DATA", "74"); c = K.cert(one[1]); }
      else if (/-----BEGIN [A-Z0-9 ]*CERTIFICATE-----[^]*-----END /.test(B.from(b).toString("latin1"))) throw broken("BAD_BASE64_DECODE", "64");
      else try { c = K.cert(b.slice()); } catch { throw broken("NO_START_LINE", "6e"); }
    }
    N.define(this, CERT, { value: c });
  }
  get ca() { return this[CERT].ca; }
  get fingerprint() { return K.print(3, this[CERT]); } get fingerprint256() { return K.print(5, this[CERT]); } get fingerprint512() { return K.print(7, this[CERT]); }
  get infoAccess() { const a = K.accessOf(this[CERT]); return a ? a.map(([k, v]) => k + ":" + v + "\n").join("") : U; }
  get issuer() { return nameLines(this[CERT].issuer); } get issuerCertificate() { const c = this[CERT].above; return c && c !== this[CERT] ? new X509Certificate(c) : U; }
  get keyUsage() { return this[CERT].uses; } get publicKey() { return new PublicKeyObject(this[CERT].key); } get raw() { return B.from(this[CERT].raw); }
  get serialNumber() { return K.serialOf(this[CERT]); } get signatureAlgorithm() { return K.SIGS[this[CERT].sigOid]?.[1]; } get signatureAlgorithmOid() { return this[CERT].sigOid; }
  get subject() { return nameLines(this[CERT].subject); } get subjectAltName() { return K.sanText(this[CERT]); }
  get validFrom() { return K.stamp(this[CERT].from); } get validFromDate() { return new Date(this[CERT].from); } get validTo() { return K.stamp(this[CERT].to); } get validToDate() { return new Date(this[CERT].to); }
  checkEmail(e, o) {
    clean(str(e, "email")); const { subject = "default" } = checkOptions(o), c = this[CERT], l = (c.names ?? []).filter(x => x[0] === 1).map(x => x[1]), eq = a => { const i = a.lastIndexOf("@"), j = e.lastIndexOf("@"); return i >= 0 && a.slice(0, i) === e.slice(0, j) && a.slice(i).toLowerCase() === e.slice(j).toLowerCase(); };
    if (l.some(eq)) return e;
    return (subject === "always" || subject === "default" && !l.length) && c.subject.some(x => x[0] === "emailAddress" && eq(x[1])) ? e : U;
  }
  checkHost(h, o) {
    clean(str(h, "name")); const { subject = "default", wildcards = true, partialWildcards = true } = checkOptions(o), c = this[CERT], l = (c.names ?? []).filter(x => x[0] === 2).map(x => x[1]);
    if (h.endsWith(".")) return U;
    const hit = l.find(x => hostOk(x, h, wildcards, partialWildcards));
    if (hit !== U) return hit;
    return subject === "always" || subject === "default" && !l.length ? c.subject.filter(x => x[0] === "CN").map(x => x[1]).find(x => hostOk(x, h, wildcards, partialWildcards)) : U;
  }
  checkIP(ip) { str(ip, "ip"); const b = ip.includes("\0") || ip.includes("%") ? 0 : N.net.parse(ip); if (typeof b === "number") throw badName(); const x = new Uint8Array(b); return (this[CERT].names ?? []).some(n => n[0] === 7 && K.same(n[2], x)) ? ip : U; }
  checkIssued(c) { if (!(c instanceof X509Certificate)) throw instance("otherCert", "X509Certificate", c); return issued(this[CERT], c[CERT]); }
  checkPrivateKey(k) { const x = pkeyIn(k, "private"); return K.same(K.spki(K.open(x)), K.spki(this[CERT].key)); }
  toJSON() { return this.toString(); } toString() { return K.pem("CERTIFICATE", this[CERT].raw); } toLegacyObject() { return K.legacy(this[CERT]); }
  verify(k) { return K.signedBy(this[CERT], pkeyIn(k, "public")); }
}
N.shown.add(X509Certificate);
for (const C of [X509Certificate, AsymmetricKeyObject, PublicKeyObject, PrivateKeyObject]) for (const k of Reflect.ownKeys(C.prototype)) if (k !== "constructor") { const d = O.getOwnPropertyDescriptor(C.prototype, k); d.enumerable = true; N.define(C.prototype, k, d); }
N.keyOfObject = k => slot(k);
N.certObject = c => new X509Certificate(c);
N.cloneCert = v => v[CERT] instanceof K.Cert ? new X509Certificate(v[CERT]) : U;
// ---- SPKAC: a public key and a challenge, signed with the key
const spkac = v => {
  const b = isBytes(v) ? N.bytesOf(v) : U;
  if (b === U) return U;
  if (b.length > 2147483647) throw E("ERR_OUT_OF_RANGE", "spkac", ">= 0 && <= 2147483647", b.length);
  const s = buf(b).toString("latin1").replace(/[\n\r\t ]+$/, "");
  if (!s || s.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(s)) return null;
  try {
    const d = new Uint8Array(B.from(s, "base64")), [pkac, a, sig] = K.kids(d, K.root(d)), [key, challenge] = K.kids(d, pkac);
    if (challenge[0] !== 22) return null;
    return { key: K.fromSpki(K.whole(d, key)), challenge: K.body(d, challenge).slice(), tbs: K.whole(d, pkac), sig: K.bits(d, sig), sigOid: K.oid(d, K.kids(d, a)[0]) };
  } catch { return null; }
};
const certVerifySpkac = v => { const x = spkac(v); return x === U ? U : x ? K.signedBy(x, x.key) : N.bytesOf(v).length ? false : ""; };
const certExportPublicKey = v => { const x = spkac(v); return x ? B.from(K.pem("PUBLIC KEY", K.spki(x.key))) : ""; };
const certExportChallenge = v => { const x = spkac(v); return x ? buf(x.challenge) : ""; };
return { issued, hostOk, CERT, parts: { isX509: v => isObj(v) && v[CERT] instanceof K.Cert, big, jwk, oaep, unoaep, makeRsa, makeEc, wrap, same: (a, b) => { if (a.t === "dh") return b.t === "dh" && ["m", "g", "pub"].every(x => K.same(a[x], b[x])); const f = a.priv ? K.pkcs8 : K.spki; return a.t === b.t && K.same(f(a, true), f(b, true)); } }, binding: { certVerifySpkac, certExportPublicKey, certExportChallenge, Sign, sign, Verify, verify, ECDH: loose(ECDH), DiffieHellman: loose(DiffieHellman), DiffieHellmanGroup: loose(DiffieHellmanGroup), diffieHellman, checkPrime, checkPrimeSync, generatePrime, generatePrimeSync, publicEncrypt, publicDecrypt, privateEncrypt, privateDecrypt, createPublicKey, createPrivateKey, generateKeyPair, generateKeyPairSync, X509Certificate } };
