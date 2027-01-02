// Keys and certificates, for js/tls.js and node:crypto: DER (X.690), PEM, the forms of private and public keys (RFC 5208, 5280,
// 5915, 8017, 8410), signatures, and X.509. The arithmetic is bun/jspk.cx. Our own work; names and texts are those of Bun 1.5.0.
N.library();
const P = N.pk, H = N.hash, U = undefined, B = G.Buffer, O = Object, NONE = new Uint8Array(0);
const coded = (C, code, m, more) => {
  const p = more ? null : /^error:[0-9a-f]+:([^:]+):([^:]+):(\w+)$/i.exec(m);
  if (!p && !more) return N.coded(C, code, m);
  const e = new C(m);
  if (p) { e.library = p[1]; e.function = p[2]; e.reason = p[3]; } else for (const k of Object.keys(more ?? {})) e[k] = more[k];
  e.code = code;
  return e;
};
const num = b => typeof b === "number" ? null : new Uint8Array(b);

// ---- DER: a node is [tag, from, at, end] in bytes
const bad = m => { throw coded(Error, "ERR_OSSL_ASN1_DECODE_ERROR", m ?? "error:0c00006d:ASN.1 encoding routines:OPENSSL_internal:DECODE_ERROR"); };
const few = () => { throw coded(Error, "ERR_OSSL_ASN1_NOT_ENOUGH_DATA", "error:0c0000a2:ASN.1 encoding routines:OPENSSL_internal:NOT_ENOUGH_DATA"); };
const node = (b, from, end) => {
  if (from + 2 > end) few();
  const tag = b[from];
  let n = b[from + 1], at = from + 2;
  if ((tag & 31) === 31 || n === 128 || n > 132) bad();
  if (n > 128) { let k = n - 128; n = 0; if (at + k > end || !b[at]) bad(); while (k--) n = n * 256 + b[at++]; if (n < 128) bad(); }
  if (at + n > end) few();
  return [tag, from, at, at + n];
};
const root = (b, tag = 0x30) => { const r = node(b, 0, b.length); if (r[0] !== tag) bad(); return r; };
const kids = (b, n) => { const r = []; for (let at = n[2]; at < n[3];) { const k = node(b, at, n[3]); r.push(k); at = k[3]; } return r; };
const body = (b, n) => b.subarray(n[2], n[3]), whole = (b, n) => b.subarray(n[1], n[3]);
const want = (n, tag) => { if (!n || n[0] !== tag) bad(); return n; };
const uint = (b, n) => { want(n, 2); let at = n[2]; if (at === n[3] || b[at] & 128) bad(); while (at < n[3] - 1 && !b[at]) at++; return b.subarray(at, n[3]); };
const bits = (b, n) => { want(n, 3); if (n[2] === n[3] || b[n[2]] > 7) bad(); return b.subarray(n[2] + 1, n[3]); };
const oid = (b, n) => {
  want(n, 6);
  const r = []; let x = 0, first = true;
  for (let i = n[2]; i < n[3]; i++) { x = x * 128 + (b[i] & 127); if (b[i] & 128) continue; if (first) { const a = Math.min(2, Math.floor(x / 40)); r.push(a, x - 40 * a); first = false; } else r.push(x); x = 0; }
  return r.join(".");
};
// writing: parts are bytes or lists of parts
const join = l => { let n = 0; for (const x of l) n += x.length; const r = new Uint8Array(n); n = 0; for (const x of l) { r.set(x, n); n += x.length; } return r; };
const put = (tag, ...l) => { const b = join(l), n = b.length, h = n < 128 ? [tag, n] : n < 256 ? [tag, 129, n] : n < 65536 ? [tag, 130, n >> 8, n & 255] : [tag, 131, n >> 16, n >> 8 & 255, n & 255]; return join([h, b]); };
const seq = (...l) => put(0x30, ...l), int = b => { if (!b.subarray) b = new Uint8Array(b); let i = 0; while (i < b.length - 1 && !b[i]) i++; b = b.subarray(i); return put(2, b[0] & 128 ? [0] : NONE, b); };
const putOid = s => { const a = s.split(".").map(Number), r = []; for (const x of [a[0] * 40 + a[1], ...a.slice(2)]) { const t = [x % 128]; for (let y = Math.floor(x / 128); y; y = Math.floor(y / 128)) t.unshift(y % 128 | 128); r.push(...t); } return put(6, r); };
const text = (b, n) => {
  const s = body(b, n), t = n[0];
  if (t === 30) { let r = ""; for (let i = 0; i + 1 < s.length; i += 2) r += String.fromCharCode(s[i] << 8 | s[i + 1]); return r; }
  return B.from(s.buffer, s.byteOffset, s.length).toString(t === 12 ? "utf8" : "latin1");
};

// ---- PEM: [label, bytes, headers] of each block
const pems = s => {
  if (typeof s !== "string") s = B.from(s.buffer, s.byteOffset, s.byteLength).toString("latin1");
  const r = [];
  for (let at = 0; (at = s.indexOf("-----BEGIN ", at)) >= 0;) {
    const e = s.indexOf("-----", at + 11);
    if (e < 0) break;
    const label = s.slice(at + 11, e), stop = "-----END " + label + "-----", z = s.indexOf(stop, e + 5);
    if (z < 0) break;
    let t = s.slice(e + 5, z), head = "";
    const gap = /^\s*((?:[\w-]+:[^\n]*\n)+)\s*\n/.exec(t);
    if (gap) { head = gap[1]; t = t.slice(gap[0].length); }
    t = t.replace(/\s+/g, "");
    if (/^[A-Za-z0-9+/]*={0,2}$/.test(t) && t.length % 4 === 0) r.push([label, new Uint8Array(B.from(t, "base64")), head]);
    at = z + stop.length;
  }
  return r;
};
const pem = (label, b) => "-----BEGIN " + label + "-----\n" + B.from(b).toString("base64").replace(/.{1,64}/g, "$&\n") + "-----END " + label + "-----\n";

// ---- digests
const HASH = { sha1: 3, sha224: 4, sha256: 5, sha384: 6, sha512: 7 };
const flat = x => x instanceof Uint8Array ? x : new Uint8Array(x);     // the natives take no plain array
const digest = (a, ...l) => { if (a === -2) return join([digest(1, ...l), digest(3, ...l)]);    // md5-sha1
  const s = H.make(a); for (const x of l) H.update(s, flat(x)); return new Uint8Array(H.final(s)); };
const hmac = (a, k, ...l) => { const s = H.make(a, flat(k)); for (const x of l) H.update(s, flat(x)); return new Uint8Array(H.final(s)); };
const random = n => { const b = new Uint8Array(n); H.random(b, 0, n); return b; };
const size = a => Math.floor(H.info(a) / 1000);
const same = (a, b) => { if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a[i] ^ b[i]; return x === 0; };

// ---- keys: { t, priv } and n e d p q dp dq qi, or c (curve), pub and k
const CURVES = [["prime256v1", "P-256", "1.2.840.10045.3.1.7", 32], ["secp384r1", "P-384", "1.3.132.0.34", 48], ["secp521r1", "P-521", "1.3.132.0.35", 66], ["secp256k1", "secp256k1", "1.3.132.0.10", 32], ["secp224r1", U, "1.3.132.0.33", 28]];
const RSA = "1.2.840.113549.1.1.1", PSS = "1.2.840.113549.1.1.10", EC = "1.2.840.10045.2.1", ED = { "1.3.101.110": "x25519", "1.3.101.112": "ed25519" }, EDOID = { x25519: "1.3.101.110", ed25519: "1.3.101.112" };
// keys of lattices: [object identifier, k of ML-KEM or 3 below the level of ML-DSA, bytes of the seed, of the public key]
const Q = N.pq, PQ = { __proto__: null, "ml-dsa-44": ["2.16.840.1.101.3.4.3.17", 0, 32, 1312], "ml-dsa-65": ["2.16.840.1.101.3.4.3.18", 1, 32, 1952], "ml-dsa-87": ["2.16.840.1.101.3.4.3.19", 2, 32, 2592], "ml-kem-768": ["2.16.840.1.101.3.4.4.2", 3, 64, 1184], "ml-kem-1024": ["2.16.840.1.101.3.4.4.3", 4, 64, 1568] };
const PQOID = O.fromEntries(O.entries(PQ).map(([t, x]) => [x[0], t]));
// a key from its bytes alone; null when they are not one
const rawKey = (t, b, priv) => {
  const q = PQ[t];
  if (b.length !== (q ? q[priv ? 2 : 3] : 32)) return null;
  if (!priv) return q?.[1] > 2 && Q.kemSeal(q[1], b, NONE) !== true ? null : { t, priv, pub: b.slice() };
  const k = b.slice();
  return { t, priv, k, pub: num(q ? q[1] > 2 ? Q.kemKey(q[1], k) : Q.dsaKey(q[1], k) : t === "ed25519" ? P.ed(k) : P.x25519(k)) };
};
const noSeed = () => { throw coded(Error, "ERR_OSSL_EVP_PRIVATE_KEY_WAS_NOT_SEED", "error:0600008b:public key routines:OPENSSL_internal:PRIVATE_KEY_WAS_NOT_SEED"); };
const unknown = () => { throw coded(Error, "ERR_OSSL_EVP_UNSUPPORTED_ALGORITHM", "error:06000080:public key routines:OPENSSL_internal:UNSUPPORTED_ALGORITHM"); };
const curveOf = o => { const c = CURVES.findIndex(x => x[2] === o); if (c < 0) throw coded(Error, "ERR_OSSL_EC_UNKNOWN_GROUP", "error:0f00007b:elliptic curve routines:OPENSSL_internal:UNKNOWN_GROUP"); return c; };
const point = (c, p) => { const r = num(P.whole(c, p)); if (!r) throw coded(Error, "ERR_OSSL_EC_POINT_IS_NOT_ON_CURVE", "error:0f00006f:elliptic curve routines:OPENSSL_internal:POINT_IS_NOT_ON_CURVE"); return r; };
const cut = b => { let i = 0; while (i < b.length - 1 && !b[i]) i++; return b.slice(i); };
const rsaPublic = (b, r = root(b)) => { const k = kids(b, r); return { t: "rsa", priv: false, n: cut(uint(b, k[0])), e: cut(uint(b, k[1])) }; };
const rsaPrivate = (b, r = root(b)) => { const k = kids(b, r), g = i => cut(uint(b, k[i])); if (k.length < 9) bad(); return { t: "rsa", priv: true, n: g(1), e: g(2), d: g(3), p: g(4), q: g(5), dp: g(6), dq: g(7), qi: g(8) }; };
const wide = (b, n) => { const r = new Uint8Array(n); if (b.length > n) b = b.subarray(b.length - n); r.set(b, n - b.length); return r; };
const ecPrivate = (b, c, r = root(b)) => {
  const l = kids(b, r), own = l.find(x => x[0] === 0xa0), open = l.find(x => x[0] === 0xa1);
  if (own) c = curveOf(oid(b, node(b, own[2], own[3])));
  if (c === U) bad();
  const k = wide(body(b, want(l[1], 4)), CURVES[c][3]), pub = num(P.point(c, k));
  if (!pub) bad();
  return { t: "ec", priv: true, c, k, pub: open ? point(c, bits(b, node(b, open[2], open[3]))) : pub, alone: !open };
};
const pssOf = (b, n) => {      // the parameters that an RSASSA-PSS key is tied to
  if (!n || n[0] !== 0x30) return U;
  const r = { hash: 3, mgf: 3, salt: 20 };
  for (const k of kids(b, n)) { const x = node(b, k[2], k[3]); if (k[0] === 0xa0) r.hash = SIGHASH[oid(b, kids(b, x)[0])]; else if (k[0] === 0xa1) r.mgf = SIGHASH[oid(b, kids(b, kids(b, x)[1])[0])]; else if (k[0] === 0xa2) r.salt = uint(b, x).reduce((a, y) => a * 256 + y, 0); }
  return r;
};
const SIGHASH = { "1.3.14.3.2.26": 3, "2.16.840.1.101.3.4.2.4": 4, "2.16.840.1.101.3.4.2.1": 5, "2.16.840.1.101.3.4.2.2": 6, "2.16.840.1.101.3.4.2.3": 7 }, HASHOID = O.fromEntries(O.entries(SIGHASH).map(([a, b]) => [b, a]));
// DSA: read and written, but BoringSSL signs nothing with it. { dsa: [p, q, g], pub: y, k: x }
const DSA = "1.2.840.10040.4.1", dsaOf = (b, p, more) => ({ t: "dsa", dsa: kids(b, want(p, 0x30)).map(x => cut(uint(b, x))), ...more });
const dsaPrivate = (b, r = root(b)) => { const k = kids(b, r); if (k.length < 6) bad(); const g = i => cut(uint(b, k[i])); return { t: "dsa", priv: true, dsa: [g(1), g(2), g(3)], pub: g(4), k: g(5) }; };
const fromSpki = (b, r = root(b)) => {
  const [a, v] = kids(b, r), [o, p] = kids(b, want(a, 0x30)), id = oid(b, o), raw = bits(b, v);
  if (id === RSA) return rsaPublic(raw);
  if (id === PSS) return O.assign(rsaPublic(raw), { t: "rsa-pss", pss: pssOf(b, p) });
  if (id === EC) { const c = curveOf(oid(b, p)); return { t: "ec", priv: false, c, pub: point(c, raw) }; }
  if (id === DSA) return dsaOf(b, p, { priv: false, pub: cut(uint(raw, node(raw, 0, raw.length))) });
  if (ED[id] || PQOID[id]) return p ? bad() : rawKey(ED[id] ?? PQOID[id], raw, false) ?? bad();
  return unknown();
};
const fromPkcs8 = (b, r = root(b)) => {
  const l = kids(b, r), [o, p] = kids(b, want(l[1], 0x30)), id = oid(b, o), raw = body(b, want(l[2], 4));
  if (id === RSA) return rsaPrivate(raw);
  if (id === PSS) return O.assign(rsaPrivate(raw), { t: "rsa-pss", pss: pssOf(b, p) });
  if (id === EC) return ecPrivate(raw, p && p[0] === 6 ? curveOf(oid(b, p)) : U);
  if (id === DSA) { const k = dsaOf(b, p, { priv: true, k: cut(uint(raw, node(raw, 0, raw.length))) }); k.pub = num(P.power(k.dsa[2], k.k, k.dsa[0])) ?? bad(); return k; }
  if (ED[id]) return rawKey(ED[id], body(raw, root(raw, 4)), true) ?? bad();
  if (PQOID[id]) return rawKey(PQOID[id], raw[0] === 0x80 ? body(raw, root(raw, 0x80)) : noSeed(), true) ?? bad();
  return unknown();
};
// CBC of triple DES (a key of 24 bytes) and of RC2 (16)
const old8 = (n, k, iv, b, on) => { if (b.length % 8 || iv.length !== 8) return null; const c = N.ciphers, v = new Uint8Array(16); v.set(iv); return new Uint8Array(c.run(c.make(n === 24 ? 1 : 3, k, 8 * n), 1, on, v, b, 0)); };
const open8 = (b, pass) => {     // EncryptedPrivateKeyInfo with PBES2
  if (pass.length > 1024) throw coded(Error, "ERR_OSSL_PEM_BAD_PASSWORD_READ", "error:09000068:PEM routines:OPENSSL_internal:BAD_PASSWORD_READ");
  const [a, v] = kids(b, root(b)), [o, p] = kids(b, a);
  if (oid(b, o) !== "1.2.840.113549.1.5.13") unknown();
  const [kdf, enc] = kids(b, p), [, kp] = kids(b, kdf), l = kids(b, kp), [eo, iv] = kids(b, enc), prf = l.find(x => x[0] === 0x30);
  const a5 = { "1.2.840.113549.2.7": 3, "1.2.840.113549.2.8": 4, "1.2.840.113549.2.9": 5, "1.2.840.113549.2.10": 6, "1.2.840.113549.2.11": 7 }[prf ? oid(b, kids(b, prf)[0]) : "1.2.840.113549.2.7"], n = { "2.16.840.1.101.3.4.1.2": 16, "2.16.840.1.101.3.4.1.22": 24, "2.16.840.1.101.3.4.1.42": 32, "1.2.840.113549.3.7": 24, "1.2.840.113549.3.2": 16 }[oid(b, eo)], wide8 = oid(b, eo).startsWith("1.2.840.113549.3.");
  if (!a5 || !n) unknown();
  if (oid(b, eo) === "1.2.840.113549.3.2" && iv[0] === 0x30) unknown();
  const iter = uint(b, l[1]).reduce((x, y) => x * 256 + y, 0), k = new Uint8Array(H.pbkdf2(a5, pass, body(b, l[0]).slice(), iter, n)), d = wide8 ? old8(n, k, body(b, iv), body(b, v), 0) : num(P.aes(1, k, body(b, iv).slice(), body(b, v), 0)), z = d ? d[d.length - 1] : 0;
  if (!d || !z || z > (wide8 ? 8 : 16) || !d.subarray(d.length - z).every(x => x === z)) throw coded(Error, "ERR_OSSL_BAD_DECRYPT", "error:1e000065:Cipher functions:OPENSSL_internal:BAD_DECRYPT", { library: "Cipher functions", function: "OPENSSL_internal", reason: "BAD_DECRYPT" });
  return d.subarray(0, d.length - z);
};
// PKCS#12 (RFC 7292). Its own derivation (appendix B) is for SHA-1 here, and for the hash of the checksum
const bmp = pass => { const s = B.from(pass).toString("utf8"), r = new Uint8Array(2 * s.length + 2); for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); r[2 * i] = c >> 8; r[2 * i + 1] = c & 255; } return r; };
const derive12 = (a, id, pass, salt, iter, n) => {
  const v = a > 5 ? 128 : 64, fill = b => { const r = new Uint8Array(v * Math.ceil(b.length / v)); for (let i = 0; i < r.length; i++) r[i] = b[i % b.length]; return r; }, I = join([fill(salt), fill(pass)]), D = new Uint8Array(v).fill(id), out = [];
  for (let have = 0; have < n;) {
    let A = digest(a, D, I);
    for (let i = 1; i < iter; i++) A = digest(a, A);
    out.push(A); have += A.length;
    const b = new Uint8Array(v);
    for (let i = 0; i < v; i++) b[i] = A[i % A.length];
    for (let j = 0; j < I.length; j += v) { let c = 1; for (let i = v - 1; i >= 0; i--) { c += I[j + i] + b[i]; I[j + i] = c & 255; c >>= 8; } }
  }
  return join(out).slice(0, n);
};
const count = (b, n) => uint(b, n).reduce((x, y) => x * 256 + y, 0), few4 = n => { if (n < 1 || n > 10000000) bad(); return n; };
// contents that a passphrase locks; alg: the node of its algorithm
const unlock = (b, alg, data, pass) => {
  const [o, p] = kids(b, alg), id = oid(b, o), old = { "1.2.840.113549.1.12.1.3": [24, 24, 1], "1.2.840.113549.1.12.1.4": [24, 16, 1], "1.2.840.113549.1.12.1.5": [16, 16, 3], "1.2.840.113549.1.12.1.6": [5, 5, 3] }[id];
  if (!old) return open8(seq(whole(b, alg), put(4, data)), pass);
  const [salt, it] = kids(b, p), s = body(b, want(salt, 4)), n = few4(count(b, it)), w = bmp(pass), iv = derive12(3, 2, w, s, n, 8);
  let k = derive12(3, 1, w, s, n, old[1]);
  if (old[0] !== old[1]) k = join([k, k.subarray(0, 8)]);
  const C = N.ciphers, v = new Uint8Array(16); v.set(iv);
  if (!data.length || data.length % 8) bad();
  const d = new Uint8Array(C.run(C.make(old[2], k, 8 * k.length), 1, 0, v, data, 0)), z = d[d.length - 1];
  if (!z || z > 8 || !d.subarray(d.length - z).every(x => x === z)) bad();
  return d.subarray(0, d.length - z);
};
// { key, certs: [Cert], mine: index of the certificate of the key }; throws "parse", "mac", "key" or "cert"
const pfx = (b, pass) => {
  let safe, mac, r;
  try {
    const l = kids(b, root(b)), [o, c] = kids(b, l[1]);
    if (count(b, l[0]) !== 3 || oid(b, o) !== "1.2.840.113549.1.7.1") bad();
    safe = body(b, want(node(b, c[2], c[3]), 4)); mac = l[2];
  } catch { throw "mac"; }
  try {
    if (!mac) bad();
    const [info, salt, it] = kids(b, mac), [alg, sum] = kids(b, info), a = { ...SIGHASH }[oid(b, kids(b, alg)[0])];
    if (!a) bad();
    const fits = p => same(hmac(a, derive12(a, 3, p, body(b, salt), it ? few4(count(b, it)) : 1, size(a)), safe), body(b, sum));
    if (!fits(bmp(pass)) && (pass.length || !fits(NONE))) bad();
    r = { key: null, certs: [], id: null, ids: [] };
    const bags = s => { for (const g of kids(s, root(s))) bag(s, kids(s, g)); };
    const bag = (s, [o, v, attrs]) => {
      const t = oid(s, o), x = node(s, v[2], v[3]), id = attrs ? kids(s, attrs).map(a => kids(s, a)).filter(a => oid(s, a[0]) === "1.2.840.113549.1.9.21").map(a => hex(body(s, kids(s, a[1])[0])))[0] : U;
      if (t === "1.2.840.113549.1.12.10.1.1") { if (!r.key) { r.key = fromPkcs8(whole(s, x).slice()); r.id = id; } }
      else if (t === "1.2.840.113549.1.12.10.1.2") { if (!r.key) { const [alg, d] = kids(s, x); r.key = fromPkcs8(unlock(s, alg, body(s, d), pass).slice()); r.id = id; } }
      else if (t === "1.2.840.113549.1.12.10.1.3") { const [o2, c] = kids(s, x); if (oid(s, o2) === "1.2.840.113549.1.9.22.1") { r.certs.push(cert(body(s, want(node(s, c[2], c[3]), 4)).slice())); r.ids.push(id); } }
      else if (t === "1.2.840.113549.1.12.10.1.6") bags(whole(s, x));
    };
    for (const c of kids(safe, root(safe))) {
      const [o, x] = kids(safe, c), t = oid(safe, o), y = node(safe, x[2], x[3]);
      if (t === "1.2.840.113549.1.7.1") bags(body(safe, want(y, 4)));
      else if (t === "1.2.840.113549.1.7.6") { const [, e] = kids(safe, y), [, alg, d] = kids(safe, e); bags(unlock(safe, alg, d[0] === 0x80 ? body(safe, d) : join(kids(safe, d).map(z => body(safe, z))), pass)); }
      else bad();
    }
  } catch { throw "mac"; }
  if (!r.key) throw "key";
  if (!r.certs.length) throw "cert";
  const pub = spki(open(r.key));
  r.mine = r.certs.findIndex(c => same(c.spki, pub));
  if (r.mine < 0) throw "cert";
  return r;
};
/* @deprecated PEM with Proc-Type and DEK-Info (RFC 1421, OpenSSL's traditional form): its key comes from one turn of MD5 over the
 * passphrase, which anybody can guess at great speed. Here because programs have such files; PKCS#8 is the form to write. */
const DEK = { __proto__: null, "AES-128-CBC": 16, "AES-192-CBC": 24, "AES-256-CBC": 32, "DES-EDE3-CBC": 24, "DES-CBC": 8 };
const noDecrypt = () => { throw coded(Error, "ERR_OSSL_BAD_DECRYPT", "error:1e000065:Cipher functions:OPENSSL_internal:BAD_DECRYPT", { library: "Cipher functions", function: "OPENSSL_internal", reason: "BAD_DECRYPT" }); };
const dek = (name, iv, b, pass, on) => {
  const n = DEK[name], MD5 = 1;
  let k = NONE, t = NONE;
  while (k.length < n) { t = digest(MD5, t, pass, iv.subarray(0, 8)); k = join([k, t]); }
  k = k.slice(0, n);
  if (name[0] === "A") return num(P.aes(1, k, iv.slice(), b, on));
  return old8(24, n === 8 ? join([k, k, k]) : k, iv, b, on);
};
const dekOpen = (head, b, pass) => {
  const m = /DEK-Info:\s*([\w-]+)\s*,\s*([0-9a-f]+)/i.exec(head), name = m?.[1].toUpperCase(), iv = m && new Uint8Array(B.from(m[2], "hex"));
  if (!m || !DEK[name]) throw coded(Error, "ERR_OSSL_PEM_UNSUPPORTED_ENCRYPTION", "error:09000072:PEM routines:OPENSSL_internal:UNSUPPORTED_ENCRYPTION");
  const q = name[0] === "A" ? 16 : 8;
  if (iv.length !== q) throw coded(Error, "ERR_OSSL_PEM_BAD_IV_CHARS", "error:09000067:PEM routines:OPENSSL_internal:BAD_IV_CHARS");
  const d = b.length && b.length % q === 0 ? dek(name, iv, b, pass, 0) : null, z = d ? d[d.length - 1] : 0;
  if (!z || z > q || !d.subarray(d.length - z).every(x => x === z)) noDecrypt();
  return d.slice(0, d.length - z);
};
const dekPem = (label, b, cipher, pass) => {
  const name = cipher.toUpperCase(), q = name[0] === "A" ? 16 : 8, iv = random(q), z = q - b.length % q;
  if (!DEK[name]) throw coded(Error, "ERR_OSSL_PEM_UNSUPPORTED_CIPHER", "error:09000071:PEM routines:OPENSSL_internal:UNSUPPORTED_CIPHER");
  const e = dek(name, iv, join([b, new Uint8Array(z).fill(z)]), pass, 1);
  return pem(label, e).replace("\n", "\nProc-Type: 4,ENCRYPTED\nDEK-Info: " + name + "," + hex(iv).toUpperCase() + "\n\n");
};
const noPass = () => { throw coded(TypeError, "ERR_MISSING_PASSPHRASE", "Passphrase required for encrypted key"); };
const passOf = p => p === U || p === null ? null : typeof p === "string" ? new Uint8Array(B.from(p)) : N.bytesOf(p).slice();
// a private key from one PEM block; null for a block of another kind
const fromBlock = ([label, b, head], pass) => {
  if (label === "ENCRYPTED PRIVATE KEY") return pass === null ? noPass() : fromPkcs8(open8(b, pass));
  if (/ENCRYPTED/.test(head)) { if (pass === null) noPass(); if (pass.length > 1024) throw coded(Error, "ERR_OSSL_PEM_BAD_PASSWORD_READ", "error:09000068:PEM routines:OPENSSL_internal:BAD_PASSWORD_READ"); b = dekOpen(head, b, pass); }
  return label === "PRIVATE KEY" ? fromPkcs8(b) : label === "RSA PRIVATE KEY" ? rsaPrivate(b) : label === "EC PRIVATE KEY" ? ecPrivate(b) : label === "DSA PRIVATE KEY" ? dsaPrivate(b) : null;
};
const noStart = () => { throw coded(Error, "ERR_OSSL_PEM_NO_START_LINE", "error:0900006e:PEM routines:OPENSSL_internal:NO_START_LINE", { library: "PEM routines", function: "OPENSSL_internal", reason: "NO_START_LINE" }); };
const privateKey = (s, pass) => { for (const x of pems(s)) { const k = fromBlock(x, passOf(pass)); if (k) return k; } return noStart(); };
const open = k => { if (!k.priv) return k; const r = { ...k, priv: false }; for (const x of ["d", "p", "q", "dp", "dq", "qi", "k"]) delete r[x]; return r; };
const publicKey = s => {
  for (const x of pems(s)) { const [l, b] = x; if (l === "PUBLIC KEY") return fromSpki(b); if (l === "RSA PUBLIC KEY") return rsaPublic(b); if (l === "CERTIFICATE" || l === "X509 CERTIFICATE" || l === "TRUSTED CERTIFICATE") return cert(b).key; const k = fromBlock(x, null); if (k) return open(k); }
  return noStart();
};
const pkcs1 = k => k.priv ? seq(int([0]), ...["n", "e", "d", "p", "q", "dp", "dq", "qi"].map(x => int(k[x]))) : seq(int(k.n), int(k.e));
const sec1 = (k, named = true, full = false) => seq(int([1]), put(4, k.k), named ? put(0xa0, putOid(CURVES[k.c][2])) : NONE, k.alone && !full ? NONE : put(0xa1, put(3, [0], k.pub)));    // a key that came without its public half goes out without it
const pssAlg = p => { const h = a => seq(putOid(HASHOID[a]), put(5)); return p ? [seq(p.hash === 3 ? NONE : put(0xa0, h(p.hash)), p.mgf === 3 ? NONE : put(0xa1, seq(putOid("1.2.840.113549.1.1.8"), h(p.mgf))), p.salt === 20 ? NONE : put(0xa2, int(whole4(p.salt))))] : []; };
const whole4 = n => cut(new Uint8Array([n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255]));
const alg = k => k.t === "rsa" ? seq(putOid(RSA), put(5)) : k.t === "rsa-pss" ? seq(putOid(PSS), ...pssAlg(k.pss)) : k.t === "ec" ? seq(putOid(EC), putOid(CURVES[k.c][2])) : k.t === "dsa" ? seq(putOid(DSA), seq(...k.dsa.map(int))) : seq(putOid(EDOID[k.t] ?? PQ[k.t][0]));
const spki = k => seq(alg(k), put(3, [0], k.n ? pkcs1(open(k)) : k.t === "dsa" ? int(k.pub) : k.pub));
const pkcs8 = (k, full) => seq(int([0]), alg(k), put(4, k.n ? pkcs1(k) : k.t === "ec" ? sec1(k, false, full) : k.t === "dsa" ? int(k.k) : put(PQ[k.t] ? 0x80 : 4, k.k)));

// ---- signatures
const INFO = { 1: "1.2.840.113549.2.5", 2: "1.3.36.3.2.1", ...HASHOID, 8: "2.16.840.1.101.3.4.2.5", 9: "2.16.840.1.101.3.4.2.6", 10: "2.16.840.1.101.3.4.2.7", 11: "2.16.840.1.101.3.4.2.8", 12: "2.16.840.1.101.3.4.2.9", 13: "2.16.840.1.101.3.4.2.10" }, modBits = k => k.n.length * 8 - Math.clz32(k.n[0]) + 24;
const mgf = (a, seed, n) => { const r = new Uint8Array(n); for (let i = 0, at = 0; at < n; i++) { const h = digest(a, seed, [i >>> 24, i >>> 16 & 255, i >>> 8 & 255, i & 255]); r.set(h.subarray(0, n - at), at); at += h.length; } return r; };
const rsaRaw = (k, m) => num(P.rsa(m, k.n, k.e, k.d, k.p ?? NONE, k.q ?? NONE, k.dp ?? NONE, k.dq ?? NONE, k.qi ?? NONE)), rsaOpen = (k, s) => s.length === k.n.length ? num(P.power(s, k.e, k.n)) : null;
const small = () => { throw coded(Error, "ERR_OSSL_RSA_DIGEST_TOO_BIG_FOR_RSA_KEY", "error:04000073:RSA routines:OPENSSL_internal:DIGEST_TOO_BIG_FOR_RSA_KEY"); };
const noInfo = () => { throw coded(Error, "ERR_OSSL_RSA_UNKNOWN_ALGORITHM_TYPE", "error:0400008e:RSA routines:OPENSSL_internal:UNKNOWN_ALGORITHM_TYPE", { library: "RSA routines", function: "OPENSSL_internal", reason: "UNKNOWN_ALGORITHM_TYPE" }); };
const pad1 = (k, a, h) => { const t = a === null || a === -2 ? h : !INFO[a] ? noInfo() : seq(seq(putOid(INFO[a]), put(5)), put(4, h)), n = k.n.length - t.length - 3; if (n < 8) small(); const r = new Uint8Array(k.n.length); r[1] = 1; r.fill(255, 2, 2 + n); r.set(t, n + 3); return r; };
const padPss = (k, a, h, mg, sl) => {
  const eb = modBits(k) - 1, n = Math.ceil(eb / 8), hl = h.length;
  if (sl === -2 || sl === -3) sl = n - hl - 2; else if (sl === -1) sl = hl;
  if (sl < 0 || n < hl + sl + 2) small();
  const salt = random(sl), g = digest(a, new Uint8Array(8), h, salt), db = new Uint8Array(n - hl - 1);
  db[n - hl - sl - 2] = 1; db.set(salt, n - hl - sl - 1);
  const m = mgf(mg, g, db.length);
  for (let i = 0; i < db.length; i++) db[i] ^= m[i];
  db[0] &= 255 >> 8 * n - eb;
  return wide(join([db, g, [0xbc]]), k.n.length);
};
const checkPss = (k, a, h, mg, sl, em) => {
  const eb = modBits(k) - 1, n = Math.ceil(eb / 8), hl = h.length;
  if (em.length > n) { if (em[0]) return false; em = em.subarray(em.length - n); }
  if (n < hl + 2 || em[n - 1] !== 0xbc || em[0] & ~(255 >> 8 * n - eb)) return false;
  const db = em.slice(0, n - hl - 1), g = em.subarray(n - hl - 1, n - 1), m = mgf(mg, g, db.length);
  for (let i = 0; i < db.length; i++) db[i] ^= m[i];
  db[0] &= 255 >> 8 * n - eb;
  let i = 0;
  while (i < db.length && !db[i]) i++;
  if (db[i] !== 1) return false;
  const salt = db.subarray(i + 1);
  if (sl === -1) sl = hl;
  if (sl >= 0 && salt.length !== sl) return false;
  return same(digest(a, new Uint8Array(8), h, salt), g);
};
const rsSeq = (rs, n = rs.length / 2) => seq(int(rs.subarray(0, n)), int(rs.subarray(n))), rsRaw = (b, n) => { try { const [r, s, more] = kids(b, root(b)); if (more || root(b)[3] !== b.length) return null; const x = uint(b, r), y = uint(b, s); if (x.length > n || y.length > n) return null; return join([wide(x, n), wide(y, n)]); } catch { return null; } };
// a: index of the digest, null for a message that is signed as it is. o: pss, salt, mgf, raw (r and s without DER)
const noSign = () => { throw coded(Error, "ERR_OSSL_EVP_OPERATION_NOT_SUPPORTED_FOR_THIS_KEYTYPE", "error:0600007d:public key routines:OPENSSL_internal:OPERATION_NOT_SUPPORTED_FOR_THIS_KEYTYPE"); };
const sign = (k, a, m, o = {}) => {
  if (k.t === "dh") noSign(); if (k.t === "dsa") unknown();
  if (k.t === "ed25519") return num(P.ed(k.k, m));
  if (/^ml-dsa/.test(k.t)) return num(Q.dsaSign(PQ[k.t][1], k.k, random(32), o.context ?? NONE, m));
  if (k.t === "x25519" || PQ[k.t]) noSign();
  const h = o.hashed ? m : digest(a, m);
  if (k.t === "ec") { const r = num(P.sign(k.c, k.k, h)); return !r || o.raw ? r : rsSeq(r); }
  return rsaRaw(k, o.pss || k.t === "rsa-pss" ? padPss(k, a, h, o.mgf ?? a, o.salt ?? -2) : pad1(k, a, h));
};
const verify = (k, a, m, s, o = {}) => {
  if (k.t === "dh") noSign(); if (k.t === "dsa") unknown();
  if (k.t === "ed25519") return s.length === 64 && P.ed(k.pub, m, s);
  if (/^ml-dsa/.test(k.t)) return Q.dsaVerify(PQ[k.t][1], k.pub, o.context ?? NONE, m, s);
  if (k.t === "x25519" || PQ[k.t]) noSign();
  const h = o.hashed ? m : digest(a, m);
  if (k.t === "ec") { const n = CURVES[k.c][3], r = o.raw ? s.length === 2 * n ? s : null : rsRaw(s, n); return !!r && P.verify(k.c, k.pub, h, r); }
  const em = rsaOpen(k, s);
  if (!em) return false;
  if (o.pss || k.t === "rsa-pss") return checkPss(k, a, h, o.mgf ?? a, o.salt ?? -2, em);
  try { return same(pad1(k, a, h), em); } catch { return false; }
};

// ---- X.509
const SIGS = { "1.2.840.113549.1.1.5": [3, "sha1WithRSAEncryption"], "1.2.840.113549.1.1.14": [4, "sha224WithRSAEncryption"], "1.2.840.113549.1.1.11": [5, "sha256WithRSAEncryption"], "1.2.840.113549.1.1.12": [6, "sha384WithRSAEncryption"], "1.2.840.113549.1.1.13": [7, "sha512WithRSAEncryption"], "1.2.840.10045.4.1": [3, "ecdsa-with-SHA1"], "1.2.840.10045.4.3.1": [4, "ecdsa-with-SHA224"], "1.2.840.10045.4.3.2": [5, "ecdsa-with-SHA256"], "1.2.840.10045.4.3.3": [6, "ecdsa-with-SHA384"], "1.2.840.10045.4.3.4": [7, "ecdsa-with-SHA512"], "1.3.101.112": [null, "ED25519"], "1.2.840.113549.1.1.10": [0, "rsassaPss"], "1.2.840.113549.1.1.4": [-1, "md5WithRSAEncryption"] };
const NAMES = { "2.5.4.3": "CN", "2.5.4.4": "SN", "2.5.4.5": "serialNumber", "2.5.4.6": "C", "2.5.4.7": "L", "2.5.4.8": "ST", "2.5.4.9": "street", "2.5.4.10": "O", "2.5.4.11": "OU", "2.5.4.12": "title", "2.5.4.13": "description", "2.5.4.15": "businessCategory", "2.5.4.17": "postalCode", "2.5.4.41": "name", "2.5.4.42": "GN", "2.5.4.43": "initials", "2.5.4.44": "generationQualifier", "2.5.4.46": "dnQualifier", "2.5.4.65": "pseudonym", "2.5.4.97": "organizationIdentifier", "1.2.840.113549.1.9.1": "emailAddress", "1.2.840.113549.1.9.2": "unstructuredName", "0.9.2342.19200300.100.1.25": "DC", "0.9.2342.19200300.100.1.1": "UID", "1.3.6.1.4.1.311.60.2.1.1": "jurisdictionL", "1.3.6.1.4.1.311.60.2.1.2": "jurisdictionST", "1.3.6.1.4.1.311.60.2.1.3": "jurisdictionC" };
const nameOf = (b, n) => kids(b, want(n, 0x30)).flatMap(s => kids(b, want(s, 0x31)).map(a => { const [o, v] = kids(b, a), id = oid(b, o); return [NAMES[id] ?? id, text(b, v)]; }));
const time = (b, n) => {
  const s = text(b, n), m = (n[0] === 23 ? /^(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)Z$/ : /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)Z$/).exec(s);
  if (!m || n[0] !== 23 && n[0] !== 24) bad();
  const y = +m[1];
  const d = new Date(Date.UTC(2000, m[2] - 1, +m[3], +m[4], +m[5], +m[6]));
  return d.setUTCFullYear(n[0] === 23 ? y < 50 ? 2000 + y : 1900 + y : y, m[2] - 1, +m[3]);
};
const ipText = b => b.length === 4 ? b.join(".") : Array.from({ length: 8 }, (_, i) => (b[2 * i] << 8 | b[2 * i + 1]).toString(16).toUpperCase()).join(":");
const general = (b, n) => {     // [kind, text]
  const k = n[0] & 31;
  if (k === 1 || k === 2 || k === 6) return [k, B.from(body(b, n)).toString("latin1")];
  if (k === 7) return [7, ipText(body(b, n)), body(b, n)];
  if (k === 8) return [8, oid(b, [6, 0, n[2], n[3]])];
  if (k === 4) return [4, nameOf(b, node(b, n[2], n[3]))];
  return [k, null, body(b, n)];
};
class Cert {}
// certificates come again and again (the roots above all): the last ones read are kept, each with bytes of its own
const met = new Map();
function cert(der) {
  const id = B.from(der.buffer, der.byteOffset, der.length).toString("latin1");
  let c = met.get(id);
  if (!c) { c = parsed(der.slice()); if (met.size >= 512) met.clear(); met.set(id, c); }
  return c;
}
function parsed(b) {
  const top = root(b), [t, a, s, more] = kids(b, top);
  if (more || top[3] !== b.length) bad();
  const l = kids(b, want(t, 0x30)); let i = l[0][0] === 0xa0 ? 1 : 0;
  const c = O.assign(new Cert(), { raw: b, tbs: whole(b, t), serial: body(b, want(l[i], 2)), sigOid: oid(b, kids(b, want(a, 0x30))[0]), sigArg: kids(b, a)[1], sig: bits(b, s), ext: new Map() });
  c.issuerRaw = whole(b, l[i + 2]); c.issuer = nameOf(b, l[i + 2]);
  const [from, to] = kids(b, l[i + 3]);
  c.from = time(b, from); c.to = time(b, to);
  c.subjectRaw = whole(b, l[i + 4]); c.subject = nameOf(b, l[i + 4]);
  c.spki = whole(b, l[i + 5]).slice();
  for (i += 6; i < l.length; i++) if (l[i][0] === 0xa3) for (const x of kids(b, node(b, l[i][2], l[i][3]))) { const p = kids(b, x), v = p[p.length - 1], id = oid(b, p[0]); if (c.ext.has(id)) bad(); c.ext.set(id, { critical: p.length > 2 && b[p[1][2]] !== 0, v: body(b, want(v, 4)).slice() }); }
  let key;
  N.define(c, "key", { get() { return key ??= fromSpki(c.spki); } });
  const ext = id => c.ext.get(id)?.v, san = ext("2.5.29.17"), bc = ext("2.5.29.19"), ku = ext("2.5.29.15"), eku = ext("2.5.29.37"), aia = ext("1.3.6.1.5.5.7.1.1"), skid = ext("2.5.29.14"), akid = ext("2.5.29.35");
  c.names = san && kids(san, root(san)).map(x => general(san, x));
  c.ca = false;
  // constraints that cannot be read make no authority, and no path may use such a certificate
  if (bc) try { const x = kids(bc, root(bc)), p = x.find(y => y[0] === 2); if (p) c.depth = uint(bc, p).reduce((m, y) => m * 256 + y, 0); c.ca = x.length > 0 && x[0][0] === 1 && bc[x[0][2]] !== 0; } catch { c.broken = true; }
  c.basic = !!bc;
  if (ku) { const x = bits(ku, root(ku, 3)); c.usage = x[0] | (x[1] ?? 0) << 8; }
  if (eku) c.uses = kids(eku, root(eku)).map(x => oid(eku, x));
  if (aia) c.access = kids(aia, root(aia)).map(x => { const [o, g] = kids(aia, x); return [oid(aia, o), general(aia, g)]; });
  if (skid) c.skid = body(skid, root(skid, 4));
  if (akid) { const x = kids(akid, root(akid)).find(y => y[0] === 0x80); if (x) c.akid = body(akid, x); }
  return c;
}
const signedBy = (c, key) => {
  const s = SIGS[c.sigOid];
  if (!s || s[0] === -1) return false;
  if (s[0] === null ? key.t !== "ed25519" : /^ecdsa/.test(s[1]) ? key.t !== "ec" : key.t !== "rsa" && key.t !== "rsa-pss") return false;
  if (s[0] === 0) { const p = pssOf(c.raw, c.sigArg); return !!p && p.hash > 3 && verify(key, p.hash, c.tbs, c.sig, { pss: true, salt: p.salt, mgf: p.mgf }); }
  return verify(key, s[0], c.tbs, c.sig);
};
const certs = s => pems(s).filter(x => x[0] === "CERTIFICATE" || x[0] === "X509 CERTIFICATE" || x[0] === "TRUSTED CERTIFICATE").map(x => { const r = node(x[1], 0, x[1].length); return cert(x[0][0] === "T" ? x[1].slice(0, r[3]) : x[1]); });

// how a certificate is shown
const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" "), two = n => String(n).padStart(2, "0");
const stamp = t => { const d = new Date(t); return MONTHS[d.getUTCMonth()] + " " + String(d.getUTCDate()).padStart(2) + " " + two(d.getUTCHours()) + ":" + two(d.getUTCMinutes()) + ":" + two(d.getUTCSeconds()) + " " + d.getUTCFullYear() + " GMT"; };
const hex = b => { let s = ""; for (const x of b) s += (x < 16 ? "0" : "") + x.toString(16); return s.toUpperCase(); };
const print = (a, c) => hex(digest(a, c.raw)).replace(/..(?=.)/g, "$&:");
const shown = (o, l) => { for (const [k, v] of l) { const had = o[k]; o[k] = had === U ? v : Array.isArray(had) ? [...had, v] : [had, v]; } return o; };
const safe = s => /^[^"\\,'\0-\x1f\x7f-\uffff]*$/.test(s) ? s : JSON.stringify(s).replace(/[\u007f-\uffff]/g, x => "\\u" + x.charCodeAt(0).toString(16).padStart(4, "0"));
const oneLine = l => l.map(([k, v]) => k + "=" + v).join(",");
const sanText = c => c.names && (c.names.map(([k, v]) => k === 2 ? "DNS:" + safe(v) : k === 7 ? "IP Address:" + v : k === 1 ? "email:" + safe(v) : k === 6 ? "URI:" + safe(v) : k === 8 ? "Registered ID:" + v : k === 4 ? "DirName:" + safe(oneLine(v)) : "othername:<unsupported>").join(", "));
const ACCESS = { "1.3.6.1.5.5.7.48.1": "OCSP", "1.3.6.1.5.5.7.48.2": "CA Issuers" }, KIND = { 1: "email", 2: "DNS", 6: "URI", 7: "IP Address" };
const accessOf = c => c.access?.map(([o, [k, v]]) => [(ACCESS[o] ?? o) + " - " + (KIND[k] ?? "DirName"), k === 4 ? oneLine(v) : v]);
const serialOf = c => hex(c.serial[0] === 0 && c.serial.length > 1 ? c.serial.subarray(1) : c.serial);
const legacy = c => {
  const k = (() => { try { return c.key; } catch { return {}; } })(), r = { subject: shown({ __proto__: null }, c.subject), issuer: shown({ __proto__: null }, c.issuer), subjectaltname: sanText(c), infoAccess: U };
  const a = accessOf(c);
  if (a) { r.infoAccess = { __proto__: null }; for (const [n, v] of a) (r.infoAccess[n] ??= []).push(v); }
  if (k.n) { r.modulus = hex(k.n); r.exponent = "0x" + hex(k.e).replace(/^0+/, "").toLowerCase(); r.bits = modBits(k); r.pubkey = B.from(c.spki); }
  else if (k.t === "ec") { r.bits = [256, 384, 521, 256, 224][k.c]; r.pubkey = B.from(k.pub); r.asn1Curve = CURVES[k.c][0]; if (k.c !== 3) r.nistCurve = CURVES[k.c][1] ?? "P-224"; }
  return O.assign(r, { valid_from: stamp(c.from), valid_to: stamp(c.to), fingerprint: print(3, c), fingerprint256: print(5, c), fingerprint512: print(7, c), ext_key_usage: c.uses, serialNumber: serialOf(c), raw: B.from(c.raw), ca: c.ca });
};
return N.keys = { pfx, dekPem, old8, P, Q, PQ, rawKey, Cert, node, root, kids, body, whole, uint, bits, oid, put, seq, int, putOid, join, cut, wide, pems, pem, digest, hmac, random, size, same, HASH, CURVES, fromSpki, fromPkcs8, rsaPublic, rsaPrivate, ecPrivate, open8, passOf, privateKey, publicKey, open, pkcs1, sec1, spki, pkcs8, sign, verify, rsSeq, rsRaw, mgf, rsaRaw, rsaOpen, pad1, modBits, cert, certs, signedBy, legacy, stamp, hex, print, sanText, accessOf, serialOf, SIGS, num, coded, NONE, point };
