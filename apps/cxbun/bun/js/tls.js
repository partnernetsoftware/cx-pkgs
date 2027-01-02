// TLS 1.3 (RFC 8446) and 1.2 (RFC 5246, 5288, 7627, 7905) for both sides, without any input or output of its own: an Engine is
// fed what came from the peer and hands over what is to be sent. The handshake of a side is one generator, so it reads in the
// order of the messages. Keys and certificates are js/keys.js, the arithmetic and the sealing of records bun/jspk.cx.
// Our own work; the names of errors, ciphers and options are those of BoringSSL as Bun 1.5.0 shows them.
//
// Not there: compression, renegotiation, 0-RTT data, TLS 1.0 and 1.1. Suites with CBC, with RSA key transport and with a key that
// both sides know (RFC 4279, 5489) are used only where the program names them. Opening a CBC record takes the same steps whatever
// is wrong with it, but this is JavaScript: a peer that can measure very well may still learn something, as RFC 7457 explains.
N.library();
const K = N.keys ?? N.load("keys")(N, G), { P, join, digest, hmac, random, same, coded, num, CURVES } = K, U = undefined, O = Object, B = G.Buffer;
const V12 = 0x0303, V13 = 0x0304, MAX = 16384;
const utf = s => new Uint8Array(B.from(s)), latin = s => new Uint8Array(B.from(s, "latin1"));
const u16 = n => [n >> 8 & 255, n & 255], u24 = n => [n >> 16 & 255, n >> 8 & 255, n & 255], u32 = n => [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255];
const pre1 = (...l) => { const b = join(l); return join([[b.length], b]); }, pre2 = (...l) => { const b = join(l); return join([u16(b.length), b]); }, pre3 = (...l) => { const b = join(l); return join([u24(b.length), b]); };
const SUITES = {
  0x1301: { v: V13, h: 5, k: 16, alg: 0, name: "TLS_AES_128_GCM_SHA256" }, 0x1302: { v: V13, h: 6, k: 32, alg: 0, name: "TLS_AES_256_GCM_SHA384" }, 0x1303: { v: V13, h: 5, k: 32, alg: 1, name: "TLS_CHACHA20_POLY1305_SHA256" },
  0xc02b: { v: V12, h: 5, k: 16, alg: 0, ec: true, name: "ECDHE-ECDSA-AES128-GCM-SHA256" }, 0xc02f: { v: V12, h: 5, k: 16, alg: 0, name: "ECDHE-RSA-AES128-GCM-SHA256" },
  0xc02c: { v: V12, h: 6, k: 32, alg: 0, ec: true, name: "ECDHE-ECDSA-AES256-GCM-SHA384" }, 0xc030: { v: V12, h: 6, k: 32, alg: 0, name: "ECDHE-RSA-AES256-GCM-SHA384" },
  0xcca9: { v: V12, h: 5, k: 32, alg: 1, ec: true, name: "ECDHE-ECDSA-CHACHA20-POLY1305" }, 0xcca8: { v: V12, h: 5, k: 32, alg: 1, name: "ECDHE-RSA-CHACHA20-POLY1305" },
};
const SHA1 = K.HASH.sha1;
for (const [id, kx, k, mac, name, std] of [
  [0xc013, "", 16, SHA1, "ECDHE-RSA-AES128-SHA", "ECDHE_RSA_WITH_AES_128_CBC_SHA"], [0xc014, "", 32, SHA1, "ECDHE-RSA-AES256-SHA", "ECDHE_RSA_WITH_AES_256_CBC_SHA"],
  [0xc009, "ec", 16, SHA1, "ECDHE-ECDSA-AES128-SHA", "ECDHE_ECDSA_WITH_AES_128_CBC_SHA"], [0xc00a, "ec", 32, SHA1, "ECDHE-ECDSA-AES256-SHA", "ECDHE_ECDSA_WITH_AES_256_CBC_SHA"],
  [0xc023, "ec", 16, 5, "ECDHE-ECDSA-AES128-SHA256", "ECDHE_ECDSA_WITH_AES_128_CBC_SHA256"],
  [0xc027, "", 16, 5, "ECDHE-RSA-AES128-SHA256", "ECDHE_RSA_WITH_AES_128_CBC_SHA256"], [0xccac, "ecpsk", 32, 0, "ECDHE-PSK-CHACHA20-POLY1305", "ECDHE_PSK_WITH_CHACHA20_POLY1305_SHA256"],
  [0xc035, "ecpsk", 16, SHA1, "ECDHE-PSK-AES128-CBC-SHA", "ECDHE_PSK_WITH_AES_128_CBC_SHA"], [0xc036, "ecpsk", 32, SHA1, "ECDHE-PSK-AES256-CBC-SHA", "ECDHE_PSK_WITH_AES_256_CBC_SHA"],
  [0x009c, "rsa", 16, 0, "AES128-GCM-SHA256", "RSA_WITH_AES_128_GCM_SHA256"], [0x009d, "rsa", 32, 0, "AES256-GCM-SHA384", "RSA_WITH_AES_256_GCM_SHA384"],
  [0x002f, "rsa", 16, SHA1, "AES128-SHA", "RSA_WITH_AES_128_CBC_SHA"], [0x0035, "rsa", 32, SHA1, "AES256-SHA", "RSA_WITH_AES_256_CBC_SHA"],
  [0x008c, "psk", 16, SHA1, "PSK-AES128-CBC-SHA", "PSK_WITH_AES_128_CBC_SHA"], [0x008d, "psk", 32, SHA1, "PSK-AES256-CBC-SHA", "PSK_WITH_AES_256_CBC_SHA"],
]) SUITES[id] = { v: V12, h: id === 0x009d ? 6 : 5, k, alg: mac ? 2 : id === 0xccac ? 1 : 0, mac, ec: kx === "ec", psk: /psk/.test(kx), kx: kx === "rsa" || kx === "psk" ? kx : "", old: true, name, full: "TLS_" + std };
for (const k of Object.keys(SUITES)) { const s = SUITES[k]; s.id = +k; s.kx ??= ""; s.std = s.full ?? s.v === V13 ? s.name : "TLS_ECDHE_" + (s.ec ? "ECDSA" : "RSA") + "_WITH_" + (s.alg ? "CHACHA20_POLY1305_SHA256" : s.k === 16 ? "AES_128_GCM_SHA256" : "AES_256_GCM_SHA384"); }
const OLD12 = [0xccac, 0xc009, 0xc013, 0xc023, 0xc027, 0xc035, 0xc00a, 0xc014, 0xc036, 0x009c, 0x009d, 0x002f, 0x008c, 0x0035, 0x008d], NEW13 = [0x1301, 0x1302, 0x1303];
const GROUPS = { 29: "X25519", 23: "prime256v1", 24: "secp384r1", 25: "secp521r1", 4588: "X25519MLKEM768", 514: "MLKEM1024" }, GROUPIDS = { X25519MLKEM768: 4588, MLKEM1024: 514, X25519: 29, x25519: 29, "P-256": 23, prime256v1: 23, "P-384": 24, secp384r1: 24, "P-521": 25, secp521r1: 25 };
// signatures: [key, digest, PSS, name]
const SCHEMES = { 0x0403: ["ec", 5, 0, "ECDSA+SHA256", 0], 0x0503: ["ec", 6, 0, "ECDSA+SHA384", 1], 0x0603: ["ec", 7, 0, "ECDSA+SHA512", 2], 0x0804: ["rsa", 5, 1, "RSA-PSS+SHA256"], 0x0805: ["rsa", 6, 1, "RSA-PSS+SHA384"], 0x0806: ["rsa", 7, 1, "RSA-PSS+SHA512"], 0x0401: ["rsa", 5, 0, "RSA+SHA256"], 0x0501: ["rsa", 6, 0, "RSA+SHA384"], 0x0601: ["rsa", 7, 0, "RSA+SHA512"], 0x0807: ["ed25519", null, 0, "Ed25519+UNDEF"] };
const ACCEPTED = [0x0403, 0x0804, 0x0401, 0x0503, 0x0805, 0x0501, 0x0806, 0x0601, 0x0807, 0x0603];

// ---- errors, as BoringSSL numbers them
const ALERTS = { 10: "SSLV3_ALERT_UNEXPECTED_MESSAGE", 20: "SSLV3_ALERT_BAD_RECORD_MAC", 21: "TLSV1_ALERT_DECRYPTION_FAILED", 22: "TLSV1_ALERT_RECORD_OVERFLOW", 30: "SSLV3_ALERT_DECOMPRESSION_FAILURE", 40: "SSLV3_ALERT_HANDSHAKE_FAILURE", 41: "SSLV3_ALERT_NO_CERTIFICATE", 42: "SSLV3_ALERT_BAD_CERTIFICATE", 43: "SSLV3_ALERT_UNSUPPORTED_CERTIFICATE", 44: "SSLV3_ALERT_CERTIFICATE_REVOKED", 45: "SSLV3_ALERT_CERTIFICATE_EXPIRED", 46: "SSLV3_ALERT_CERTIFICATE_UNKNOWN", 47: "SSLV3_ALERT_ILLEGAL_PARAMETER", 48: "TLSV1_ALERT_UNKNOWN_CA", 49: "TLSV1_ALERT_ACCESS_DENIED", 50: "TLSV1_ALERT_DECODE_ERROR", 51: "TLSV1_ALERT_DECRYPT_ERROR", 60: "TLSV1_ALERT_EXPORT_RESTRICTION", 70: "TLSV1_ALERT_PROTOCOL_VERSION", 71: "TLSV1_ALERT_INSUFFICIENT_SECURITY", 80: "TLSV1_ALERT_INTERNAL_ERROR", 86: "TLSV1_ALERT_INAPPROPRIATE_FALLBACK", 90: "TLSV1_ALERT_USER_CANCELLED", 100: "TLSV1_ALERT_NO_RENEGOTIATION", 110: "TLSV1_ALERT_UNSUPPORTED_EXTENSION", 111: "TLSV1_ALERT_CERTIFICATE_UNOBTAINABLE", 112: "TLSV1_ALERT_UNRECOGNIZED_NAME", 113: "TLSV1_ALERT_BAD_CERTIFICATE_STATUS_RESPONSE", 114: "TLSV1_ALERT_BAD_CERTIFICATE_HASH_VALUE", 115: "TLSV1_ALERT_UNKNOWN_PSK_IDENTITY", 116: "TLSV1_ALERT_CERTIFICATE_REQUIRED", 120: "TLSV1_ALERT_NO_APPLICATION_PROTOCOL", 121: "TLSV1_ALERT_ECH_REQUIRED" };
const REASONS = { PSK_IDENTITY_NOT_FOUND: 195, NO_CIPHER_MATCH: 177, MISSING_RSA_CERTIFICATE: 165, TLS13_DOWNGRADE: 297, BAD_ALERT: 102, BAD_SIGNATURE: 114, DECODE_ERROR: 137, DECRYPTION_FAILED_OR_BAD_RECORD_MAC: 139, DIGEST_CHECK_FAILED: 142, ENCRYPTED_LENGTH_TOO_LONG: 146, EXCESSIVE_MESSAGE_SIZE: 150, HTTPS_PROXY_REQUEST: 155, HTTP_REQUEST: 156, INVALID_ALPN_PROTOCOL: 259, MISSING_KEY_SHARE: 258, NO_APPLICATION_PROTOCOL: 307, NO_CERTIFICATE_SET: 174, NO_COMMON_SIGNATURE_ALGORITHMS: 253, NO_RENEGOTIATION: 182, NO_SHARED_CIPHER: 184, NO_SHARED_GROUP: 266, PEER_DID_NOT_RETURN_A_CERTIFICATE: 192, UNEXPECTED_MESSAGE: 223, UNEXPECTED_RECORD: 225, UNSUPPORTED_PROTOCOL: 240, WRONG_CIPHER_RETURNED: 242, WRONG_CURVE: 243, WRONG_SIGNATURE_TYPE: 245, WRONG_VERSION_NUMBER: 247 };
const sslText = (n, name) => "error:" + (0x10000000 + n).toString(16).padStart(8, "0") + ":SSL routines:OPENSSL_internal:" + name;
class Halt { constructor(alert, error) { this.alert = alert; this.error = error; } }
const stop = (alert, name) => { throw new Halt(alert, { code: "ERR_SSL_" + name, reason: sslText(REASONS[name] ?? 137, name) }); };

// ---- keys of records
const prf = (h, secret, label, seed, n) => { const s = join([latin(label), seed]), r = new Uint8Array(n); let a = s; for (let at = 0; at < n;) { a = hmac(h, secret, a); const x = hmac(h, secret, a, s); r.set(x.subarray(0, n - at), at); at += x.length; } return r; };
const expand = (h, prk, info, n) => { const r = new Uint8Array(n); let t = K.NONE; for (let i = 1, at = 0; at < n; i++) { t = hmac(h, prk, t, info, [i]); r.set(t.subarray(0, n - at), at); at += t.length; } return r; };
const label = (h, secret, name, context, n) => expand(h, secret, join([u16(n), pre1(latin("tls13 " + name)), pre1(context)]), n);
const zeros = h => new Uint8Array(K.size(h));
const derive = (h, secret, name, hash) => label(h, secret, name, hash, K.size(h));
const keys13 = (s, secret) => ({ v13: true, alg: s.alg, key: label(s.h, secret, "key", K.NONE, s.k), iv: label(s.h, secret, "iv", K.NONE, 12), seq: 0, secret });
const nonce = (c) => { const n = c.iv.slice(); let s = c.seq; for (let i = 11; i > 3 && s; i--) { n[i] ^= s % 256; s = Math.floor(s / 256); } return n; };
const count8 = s => { const r = new Uint8Array(8); for (let i = 7; i >= 0 && s; i--) { r[i] = s % 256; s = Math.floor(s / 256); } return r; };
const seal = (c, type, b) => {
  if (c.v13) { const p = new Uint8Array(b.length + 1), r = new Uint8Array(5 + p.length + 16), n = p.length + 16; p.set(b); p[b.length] = type; r[0] = 23; r[1] = r[2] = 3; r[3] = n >> 8; r[4] = n & 255; P.seal(c.alg, c.key, nonce(c), r.subarray(0, 5), p, r, 5); c.seq++; return r; }
  if (c.alg === 2) {
    const mac = hmac(c.mac, c.hide, count8(c.seq), [type, 3, 3], u16(b.length), b), pad = 16 - (b.length + mac.length) % 16, iv = random(16), e = num(P.aes(1, c.key, iv.slice(), join([b, mac, new Uint8Array(pad).fill(pad - 1)]), 1));
    c.seq++;
    return join([[type, 3, 3], u16(16 + e.length), iv, e]);
  }
  const own = c.alg ? 0 : 8, q = count8(c.seq), n = own + b.length + 16, r = new Uint8Array(5 + n), aad = join([q, [type, 3, 3], u16(b.length)]);
  r[0] = type; r[1] = r[2] = 3; r[3] = n >> 8; r[4] = n & 255;
  if (own) r.set(q, 5);
  P.seal(c.alg, c.key, own ? join([c.iv, q]) : nonce(c), aad, b, r, 5 + own);
  c.seq++;
  return r;
};
// [type, bytes]; null for a record that is not whole
const unseal = (c, head, b) => {
  if (c.alg === 2) {
    const z = K.size(c.mac), m = b.length - 16;
    if (m < 16 || m % 16 || m < z + 1) return null;
    const d = num(P.aes(1, c.key, b.slice(0, 16), b.subarray(16), 0));
    let pad = d[m - 1], bad = pad + 1 + z > m ? 1 : 0;
    if (bad) pad = 0;
    for (let i = 1; i <= 256 && i <= m; i++) bad |= i <= pad + 1 ? d[m - i] ^ pad : 0;
    if (bad) pad = 0;
    const n = m - pad - 1 - z, mac = hmac(c.mac, c.hide, count8(c.seq), [head[0], 3, 3], u16(n), d.subarray(0, n));
    hmac(c.mac, c.hide, d.subarray(0, pad));      // as much is hashed for short padding as for long
    for (let i = 0; i < z; i++) bad |= mac[i] ^ d[n + i];
    if (bad) return null;
    c.seq++;
    return [head[0], d.subarray(0, n)];
  }
  const own = c.v13 || c.alg ? 0 : 8, n = b.length - own - 16;
  if (n < 0) return null;
  const out = new Uint8Array(n);
  let got;
  if (c.v13) got = P.open(c.alg, c.key, nonce(c), head, b, out);
  else got = P.open(c.alg, c.key, own ? join([c.iv, b.subarray(0, 8)]) : nonce(c), join([count8(c.seq), [head[0], 3, 3], u16(n)]), b.subarray(own), out);
  if (got !== n) return null;
  c.seq++;
  if (!c.v13) return [head[0], out];
  let i = n - 1;
  while (i >= 0 && !out[i]) i--;
  return i < 0 ? [-1, out] : [out[i], out.subarray(0, i)];
};

// ---- reading messages
class In {
  constructor(b, at = 0, end = b.length) { this.b = b; this.at = at; this.end = end; }
  get left() { return this.end - this.at; }
  take(n) { if (this.at + n > this.end) stop(50, "DECODE_ERROR"); const r = this.b.subarray(this.at, this.at + n); this.at += n; return r; }
  n(k) { let x = 0; for (const c of this.take(k)) x = x * 256 + c; return x; }
  list(k) { return this.take(this.n(k)); }
  over() { if (this.at !== this.end) stop(50, "DECODE_ERROR"); }
}
const shorts = b => { if (b.length & 1) stop(50, "DECODE_ERROR"); const r = []; for (let i = 0; i < b.length; i += 2) r.push(b[i] << 8 | b[i + 1]); return r; };
const extensions = r => { const m = new Map(); if (!r.left) return m; const e = new In(r.list(2)); r.over(); while (e.left) { const t = e.n(2); if (m.has(t)) stop(47, "DECODE_ERROR"); m.set(t, e.list(2)); } return m; };
const ext = (t, ...l) => join([u16(t), pre2(...l)]);
const message = (t, ...l) => join([[t], pre3(...l)]);
const protocols = w => { const r = []; for (let i = 0; i < w.length; i += w[i] + 1) { if (!w[i] || i + w[i] + 1 > w.length) return null; r.push(w.subarray(i + 1, i + 1 + w[i])); } return r; };
const DOWN = latin("DOWNGRD\x01"), RETRY = new Uint8Array(B.from("cf21ad74e59a6111be1d8c021e65b891c2a211167abb8c5e079e09e2c8a8339c", "hex"));

// ---- key agreement
// with a lattice beside the curve, the one who answers needs the share of the other first: agree.answer
const lattice = g => g > 500;
const agree = {
  answer(g, peer) {
    if (!lattice(g)) { const a = this.start(g); return [a.pub, this.finish(a, peer)]; }
    const n = g === 514 ? 1568 : 1184, c = g === 514 ? 1568 : 1088;
    const r = peer.length === n + (g === 514 ? 0 : 32) && num(K.Q.kemSeal(g === 514 ? 4 : 3, peer.slice(0, n), random(32)));
    if (!r) stop(47, "BAD_ECPOINT");
    if (g === 514) return [r.slice(0, c), r.slice(c)];
    const a = this.start(29);
    return [join([r.subarray(0, c), a.pub]), join([r.subarray(c), this.finish(a, peer.slice(n))])];
  },
  start(g) { if (lattice(g)) { const k = random(64), x = g === 514 ? null : this.start(29), e = num(K.Q.kemKey(x ? 3 : 4, k)); return { g, k, x, pub: x ? join([e, x.pub]) : e }; } if (g === 29) { const k = random(32); return { g, k, pub: num(P.x25519(k)) }; } const k = new Uint8Array(P.point(g - 23, 1)); return { g, k, pub: new Uint8Array(P.point(g - 23, k)) }; },
  finish(a, peer) { if (lattice(a.g)) { const n = a.x ? 1088 : 1568, s = peer.length === n + (a.x ? 32 : 0) && num(K.Q.kemOpen(a.x ? 3 : 4, a.k, peer.slice(0, n))); return s ? a.x ? join([s, this.finish(a.x, peer.slice(n))]) : s : stop(47, "BAD_ECPOINT"); } const r = a.g === 29 ? peer.length === 32 && num(P.x25519(a.k, peer)) : peer[0] === 4 && num(P.point(a.g - 23, a.k, peer))?.slice(1, 1 + CURVES[a.g - 23][3]); return r || stop(47, "WRONG_CURVE"); },
};

// ---- certificates of the peer
const TEXTS = {
  UNABLE_TO_GET_ISSUER_CERT: "unable to get issuer certificate", UNABLE_TO_GET_ISSUER_CERT_LOCALLY: "unable to get local issuer certificate", UNABLE_TO_VERIFY_LEAF_SIGNATURE: "unable to verify the first certificate",
  DEPTH_ZERO_SELF_SIGNED_CERT: "self signed certificate", SELF_SIGNED_CERT_IN_CHAIN: "self signed certificate in certificate chain", CERT_HAS_EXPIRED: "certificate has expired", CERT_NOT_YET_VALID: "certificate is not yet valid",
  CERT_SIGNATURE_FAILURE: "certificate signature failure", INVALID_CA: "invalid CA certificate", PATH_LENGTH_EXCEEDED: "path length constraint exceeded", INVALID_PURPOSE: "unsupported certificate purpose", CERT_REVOKED: "certificate revoked",
  UNABLE_TO_GET_CRL: "unable to get certificate CRL", CRL_HAS_EXPIRED: "CRL has expired", UNHANDLED_CRITICAL_EXTENSION: "unhandled critical extension", UNABLE_TO_DECODE_ISSUER_PUBLIC_KEY: "unable to decode issuer public key", CERT_REJECTED: "certificate rejected", PERMITTED_VIOLATION: "permitted subtree violation", EXCLUDED_VIOLATION: "excluded subtree violation",
};
const key = b => B.from(b.buffer, b.byteOffset, b.length).toString("latin1");
class Trust {
  constructor(list = []) { this.by = new Map(); this.list = []; for (const c of list) this.add(c); }
  add(c) { if (!c.ext) return void this.addLater(c.raw); const k = key(c.subjectRaw), l = this.by.get(k); if (l?.some(x => same(x.raw, c.raw))) return; if (l) l.push(c); else this.by.set(k, [c]); this.list.push(c); }
  // one that is read when somebody asks for its name
  addLater(raw) { const t = K.kids(raw, K.kids(raw, K.root(raw))[0]), k = key(K.whole(raw, t[t[0][0] === 0xa0 ? 5 : 4])), l = this.by.get(k), e = { raw }; if (l) l.push(e); else this.by.set(k, [e]); this.list.push(e); }
  of(k) { const l = this.by.get(k); if (!l) return []; for (let i = 0; i < l.length; i++) if (!l[i].ext) { try { l[i] = K.cert(l[i].raw); } catch { l.splice(i--, 1); } } return l; }
  has(c) { return !!this.by.get(key(c.subjectRaw))?.some(x => same(x.raw, c.raw)); }
  above(c) { return pick(c, this.of(key(c.issuerRaw))); }
}
const issues = (by, c) => same(by.subjectRaw, c.issuerRaw) && (!c.akid || !by.skid || same(c.akid, by.skid)) && (by.usage === U || (by.usage & 4) !== 0);
const live = (c, t) => t >= c.from && t <= c.to;
const pick = (c, l) => { const t = Date.now(), r = l.filter(x => issues(x, c)); return r.find(x => live(x, t)) ?? r[0]; };
const own = c => same(c.subjectRaw, c.issuerRaw) && issues(c, c);
const KNOWN = new Set(["2.5.29.15", "2.5.29.19", "2.5.29.17", "2.5.29.37", "2.5.29.30", "2.5.29.32", "2.5.29.36", "2.5.29.54", "2.5.29.31", "2.5.29.14", "2.5.29.35"]);
// RFC 5280, 4.2.1.10, for the kinds of names a certificate of a host or a person has
const within = (kind, base, name) => {
  if (kind === 7) { const n = name[2], b = base; if (b.length !== 2 * n.length) return false; for (let i = 0; i < n.length; i++) if ((n[i] ^ b[i]) & b[n.length + i]) return false; return true; }
  const b = B.from(base).toString("latin1").toLowerCase();
  let s = String(name[1]).toLowerCase();
  if (kind === 1) { const h = s.slice(s.lastIndexOf("@") + 1); return b.includes("@") ? s === b : b[0] === "." ? h.endsWith(b) : h === b; }
  if (kind === 6) { s = (/^[a-z][a-z0-9+.-]*:\/\/(?:[^/?#@]*@)?([^/?#:]*)/i.exec(s) ?? [])[1] ?? ""; return b[0] === "." ? s.endsWith(b) && s.length > b.length : s === b; }
  return b === "" || s === b || s.endsWith(b[0] === "." ? b : "." + b);
};
const constrained = (ca, c) => {
  const v = ca.ext.get("2.5.29.30")?.v;
  if (!v) return null;
  const names = [...(c.names ?? [])];
  if (!names.some(n => n[0] === 2)) for (const [k, x] of c.subject) if (k === "CN" && /^[\w*-]+(\.[\w-]+)+$/.test(x)) names.push([2, x]);
  for (const part of K.kids(v, K.root(v))) {
    const allow = part[0] === 0xa0, rules = K.kids(v, part).map(s => K.kids(v, s)[0]).map(g => [g[0] & 31, K.body(v, g)]);
    for (const n of names) { const r = rules.filter(x => x[0] === n[0]); if (!r.length) continue; const hit = r.some(x => within(n[0], x[1], n)); if (allow ? !hit : hit) return allow ? "PERMITTED_VIOLATION" : "EXCLUDED_VIOLATION"; }
    for (const r of rules) if (r[0] === 4) { const dn = K.body(r[1], K.node(r[1], 0, r[1].length)), s = K.body(c.subjectRaw, K.node(c.subjectRaw, 0, c.subjectRaw.length)), hit = s.length >= dn.length && same(s.subarray(0, dn.length), dn); if (s.length && (allow ? !hit && !rules.some(q => q[0] === 4 && q !== r) : hit)) return allow ? "PERMITTED_VIOLATION" : "EXCLUDED_VIOLATION"; }
  }
  return null;
};
/* The certificates of a peer against what is trusted: null, or the code of the last thing found wrong, as OpenSSL reports it when
 * the callback lets everything pass. purpose: "1.3.6.1.5.5.7.3.1" for a server, ".2" for a client. */
const check = (certs, trust, purpose, { partial = false, crls } = {}) => {
  const chain = [certs[0]], rest = certs.slice(1), now = Date.now(), sure = new Set();
  let err = null, anchored = trust.has(certs[0]) && (partial || own(certs[0]));
  if (anchored) sure.add(certs[0]);
  while (!anchored && chain.length < 100) {
    const c = chain[chain.length - 1];
    if (own(c)) { if (trust.has(c)) { anchored = true; sure.add(c); } break; }
    const t = trust.above(c);
    if (t) { chain.push(t); sure.add(t); if (partial || own(t)) { anchored = true; break; } continue; }
    const next = pick(c, rest);
    if (!next || chain.includes(next)) break;
    rest.splice(rest.indexOf(next), 1);
    chain.push(next);
  }
  const last = chain[chain.length - 1];
  if (!anchored) err = own(last) ? chain.length === 1 ? "DEPTH_ZERO_SELF_SIGNED_CERT" : "SELF_SIGNED_CERT_IN_CHAIN" : sure.has(last) ? "UNABLE_TO_GET_ISSUER_CERT" : chain.length === 1 ? "UNABLE_TO_VERIFY_LEAF_SIGNATURE" : "UNABLE_TO_GET_ISSUER_CERT_LOCALLY";
  for (let i = chain.length - 1, below; i >= 0; i--) {
    const c = chain[i];
    for (const [id, e] of c.ext) if (e.critical && !KNOWN.has(id)) err = "UNHANDLED_CRITICAL_EXTENSION";
    if (c.broken) err = "INVALID_EXTENSION";
    if (i > 0) { if (c.basic ? !c.ca : !(own(c) && !c.ext.size)) err = "INVALID_CA"; if (c.depth !== U && chain.slice(1, i).filter(x => !own(x)).length > c.depth) err = "PATH_LENGTH_EXCEEDED"; for (const x of chain.slice(0, i)) err = constrained(c, x) ?? err; }
    if (c.uses && !c.uses.includes(purpose) && !c.uses.includes("2.5.29.37.0")) err = "INVALID_PURPOSE";
    if (i === 0 && c.usage !== U && !(c.usage & 0xa8)) err = "INVALID_PURPOSE";
    if (!sure.has(c) && i + 1 < chain.length) { below = chain[i + 1]; let ok = false; try { ok = K.signedBy(c, below.key); } catch { } if (!ok) return "CERT_SIGNATURE_FAILURE"; }
    if (crls && i === 0) err = revoked(c, chain[1] ?? c, crls) ?? err;
    if (now < c.from) err = "CERT_NOT_YET_VALID"; else if (now > c.to) err = "CERT_HAS_EXPIRED";
  }
  certs.chain = chain;
  return err;
};
const readCrl = b => {
  const [t, a, s] = K.kids(b, K.root(b)), l = K.kids(b, t); let i = l[0][0] === 2 ? 1 : 0;
  const issuer = K.whole(b, l[i + 1]), when = n => { const v = l[n]; return v && (v[0] === 23 || v[0] === 24) ? v : null; }, r = { tbs: K.whole(b, t), sigOid: K.oid(b, K.kids(b, a)[0]), sigArg: K.kids(b, a)[1], raw: b, sig: K.bits(b, s), issuer, gone: new Set() };
  i += when(i + 3) ? 4 : 3;
  if (l[i]?.[0] === 0x30) for (const x of K.kids(b, l[i])) r.gone.add(key(K.body(b, K.kids(b, x)[0])));
  return r;
};
const revoked = (c, by, crls) => { const r = crls.find(x => same(x.issuer, c.issuerRaw)); if (!r) return "UNABLE_TO_GET_CRL"; if (!K.signedBy(r, by.key)) return "CRL_SIGNATURE_FAILURE"; return r.gone.has(key(c.serial)) ? "CERT_REVOKED" : null; };

// ---- the two sides
const TICKETLIFE = 7200;
class Engine {
  // o: server, ctx, send(bytes), data(bytes), secure(ok, error), fault(error), end(), and what only some want: session(bytes), keylog(line),
  // sni(name), alpn(names), serverName, protocols (as on the wire), resume, request, reject
  constructor(o) {
    this.o = o; this.server = !!o.server; this.ctx = o.ctx; this.rd = this.wr = this.nextRd = null; this.raw = []; this.rawSize = 0; this.hs = K.NONE; this.tr = []; this.out = []; this.open = this.dead = this.sentEnd = this.gotEnd = this.held = false;
    this.re = null;     // while a server of TLS 1.2 renegotiates: what was before, and what the program writes meanwhile
    this.version = 0; this.suite = null; this.group = 0; this.peer = null; this.error = null; this.reused = false; this.protocol = null; this.frag = MAX; this.random = random(32); this.name = o.serverName || U; this.maxFrag = MAX; this.warned = 0;
  }
  start() { this.gen = this.server ? this.serve() : this.call(); this.drive(() => this.gen.next()); }
  drive(f) {
    try { f(); } catch (e) {
      if (!(e instanceof Halt)) { if (!this.dead) { this.dead = true; } this.flush(); throw e; }
      this.dead = true;
      if (e.alert) { try { this.record(21, [2, e.alert]); } catch { } }
      this.flush();
      if (this.open) this.o.fault(e.error); else this.o.secure(false, e.error);
      return;
    }
    this.flush();
  }
  flush() { if (!this.out.length || this.held) return; const b = this.out.length === 1 ? this.out[0] : join(this.out); this.out = []; this.o.send(b); }
  record(type, b) {
    if (!(b instanceof Uint8Array)) b = new Uint8Array(b);
    for (let at = 0; at < b.length || !at; at += this.maxFrag) { const p = b.subarray(at, at + this.maxFrag); this.out.push(this.wr ? seal(this.wr, type, p) : join([[type, 3, this.version ? 3 : 1], u16(p.length), p])); if (!b.length) break; }
  }
  // a handshake message, also into the transcript
  put(m) { this.tr.push(m); this.record(22, m); }
  hash(h = this.suite.h) { return digest(h, ...this.tr); }
  log(name, secret) { this.o.keylog?.(name + " " + K.hex(this.server ? this.peerRandom : this.random).toLowerCase() + " " + K.hex(secret).toLowerCase() + "\n"); }

  feed(b) {
    if (this.dead || this.gotEnd) return;
    this.raw.push(b); this.rawSize += b.length;
    this.pump();
  }
  pump() {
    if (this.busy) return;
    this.busy = true;
    try { this.drive(() => { while (!this.dead && !this.waiting && !this.gotEnd && this.one()) { } }); } finally { this.busy = false; }
    if (this.roomy) { this.roomy = false; if (!this.dead) this.o.room?.(); }    // after what came in with the end of the new handshake
  }
  one() {
    if (this.rawSize < 5) { if (!this.rd && !this.seen && this.rawSize) this.first(this.raw[0]); return false; }
    if (this.raw.length > 1 && this.raw[0].length < 5) this.raw = [join(this.raw)];
    const h = this.raw[0], type = h[0], n = h[3] << 8 | h[4];
    if (!this.seen) { this.first(h); this.seen = true; }
    if (h[1] !== 3) stop(this.open ? 70 : 70, "WRONG_VERSION_NUMBER");
    if (n > MAX + (this.rd ? this.rd.v13 ? 256 : 2048 : 0)) stop(22, "ENCRYPTED_LENGTH_TOO_LONG");
    if (this.rawSize < 5 + n) return false;
    if (h.length < 5 + n) this.raw = [join(this.raw)];
    const all = this.raw[0], head = all.subarray(0, 5), b = all.subarray(5, 5 + n);
    if (all.length === 5 + n) this.raw.shift(); else this.raw[0] = all.subarray(5 + n);
    this.rawSize -= 5 + n;
    if (type === 20 && !this.re) {
      if (n !== 1 || b[0] !== 1) stop(47, "UNEXPECTED_MESSAGE");
      if (this.version !== V12) { if (this.open || ++this.warned > 32) stop(10, "UNEXPECTED_RECORD"); return true; }
      if (!this.nextRd || this.hs.length) stop(10, "UNEXPECTED_RECORD");
      this.rd = this.nextRd; this.nextRd = null;
      return true;
    }
    let t = type, d = b;
    if (this.rd && !(this.rd.v13 && type === 21 && !this.open && n === 2)) {
      if (this.rd.v13 && type !== 23) stop(10, "UNEXPECTED_RECORD");
      const r = unseal(this.rd, head, b);
      if (!r) stop(20, "DECRYPTION_FAILED_OR_BAD_RECORD_MAC");
      [t, d] = r;
      if (d.length > MAX) stop(22, "ENCRYPTED_LENGTH_TOO_LONG");
    }
    if (t === 20 && this.re) { if (d.length !== 1 || d[0] !== 1 || !this.nextRd || this.hs.length) stop(10, "UNEXPECTED_RECORD"); this.rd = this.nextRd; this.nextRd = null; return true; }
    if (t === 22) this.messages(d); else if (this.hs.length) stop(10, "UNEXPECTED_RECORD");
    else if (t === 21) this.alert(d);
    else if (t === 23) { if (!this.open) stop(10, "UNEXPECTED_RECORD"); if (d.length) this.o.data(d); }
    else stop(10, "UNEXPECTED_RECORD");
    return true;
  }
  // the first bytes tell a peer that does not speak TLS
  first(h) {
    if (h[0] >= 20 && h[0] <= 23 && (h.length < 2 || h[1] === 3)) return;
    if (this.server && h.length >= 5) { const s = key(h.subarray(0, 5)); if (/^(GET |POST |HEAD |PUT )/.test(s + " ")) stop(0, "HTTP_REQUEST"); if (s === "CONNE") stop(0, "HTTPS_PROXY_REQUEST"); }
    if (h.length >= 5) stop(this.server ? 70 : 70, "WRONG_VERSION_NUMBER");
  }
  alert(d) {
    if (d.length !== 2) stop(50, "BAD_ALERT");
    const [level, n] = d;
    if (n === 0) { this.gotEnd = true; if (this.open) this.o.end(); else { this.dead = true; this.o.secure(false, { code: "ECONNRESET", reason: "" }); } return; }
    if (n === 90 || level === 1 && this.version !== V13 && n !== 100) { if (++this.warned > 4) stop(10, "BAD_ALERT"); return; }
    const name = ALERTS[n] ?? "TLSV1_ALERT_" + n;
    throw new Halt(0, { code: "ERR_SSL_" + name, reason: sslText(1000 + n, name) });
  }
  messages(d) {
    this.hs = this.hs.length ? join([this.hs, d]) : d;
    while (this.hs.length >= 4 && !this.dead && !this.waiting) {
      const n = this.hs[1] << 16 | this.hs[2] << 8 | this.hs[3];
      if (n > 131072) stop(47, "EXCESSIVE_MESSAGE_SIZE");
      if (this.hs.length < 4 + n) return;
      const m = this.hs.slice(0, 4 + n);
      this.hs = this.hs.subarray(4 + n);
      if (this.open && !this.re) this.after(m); else this.gen.next(m);
    }
  }
  // for a handshake that waits for an answer of the program
  *pause(f) {
    let now = true, got, has = false;
    f(v => {
      got = v; has = true;
      if (now) return;
      this.waiting = false; this.busy = true;     // what comes in meanwhile waits for pump()
      try { this.drive(() => this.gen.next()); if (!this.dead) this.drive(() => this.messages(K.NONE)); } finally { this.busy = false; }
      if (!this.dead) this.pump();
    });
    now = false;
    if (!has) { this.waiting = true; yield; }
    return got;
  }
  *next(...types) { const m = yield; if (!types.includes(m[0])) stop(10, "UNEXPECTED_MESSAGE"); return m; }
  newKeys(rd, wr) { if (rd && this.hs.length) stop(10, "UNEXPECTED_RECORD"); if (rd) this.rd = rd; if (wr) this.wr = wr; }
  finished(secret) { return hmac(this.suite.h, label(this.suite.h, secret, "finished", K.NONE, K.size(this.suite.h)), this.hash()); }
  done() { if (this.re) { const r = this.re; this.re = null; this.gen = null; this.tr = []; this.ctx = r.ctx; for (const b of r.held) this.record(23, b); if (r.end) this.end(); this.roomy = r.held.length > 0; return; } if (this.server && !this.peer) this.error = NOCERT; this.open = true; this.gen = null; this.tr = []; if (this.server) this.held = true; else this.flush(); this.o.secure(true, this.error); if (this.fresh && !this.reused) this.o.session?.(this.latest); }
  // what a server sends at the end of its handshake waits until the program has seen it
  release(drop) { if (!this.held) return; this.held = false; if (drop) { this.out = []; if (this.version === V13) this.wr.seq = this.mark; else this.sentEnd = true; } else this.flush(); }

  // ---- the schedule of 1.3
  early(psk) { const h = this.suite.h; this.secret = hmac(h, zeros(h), psk ?? zeros(h)); }
  mix(shared) { const h = this.suite.h; this.secret = hmac(h, derive(h, this.secret, "derived", digest(h)), shared); }
  traffic() { const h = this.suite.h, x = this.hash(), c = derive(h, this.secret, "c hs traffic", x), s = derive(h, this.secret, "s hs traffic", x); this.log("CLIENT_HANDSHAKE_TRAFFIC_SECRET", c); this.log("SERVER_HANDSHAKE_TRAFFIC_SECRET", s); return [c, s]; }
  master() { const h = this.suite.h; this.mix(zeros(h)); const x = this.hash(), c = derive(h, this.secret, "c ap traffic", x), s = derive(h, this.secret, "s ap traffic", x); this.exporter = derive(h, this.secret, "exp master", x); this.log("CLIENT_TRAFFIC_SECRET_0", c); this.log("SERVER_TRAFFIC_SECRET_0", s); this.log("EXPORTER_SECRET", this.exporter); return [c, s]; }
  signature(side, scheme, k) { const s = SCHEMES[scheme], m = join([new Uint8Array(64).fill(32), latin("TLS 1.3, " + side + " CertificateVerify\0"), this.hash()]); return K.sign(k, s[1], m, { pss: !!s[2], salt: -1 }); }
  checked(side, m, at = 4) {
    const r = new In(m, at), scheme = r.n(2), sig = r.list(2), s = SCHEMES[scheme], k = this.leafKey();
    r.over();
    if (!s || !ACCEPTED.includes(scheme) || !fits(k, scheme, V13)) stop(47, "WRONG_SIGNATURE_TYPE");
    if (!K.verify(k, s[1], join([new Uint8Array(64).fill(32), latin("TLS 1.3, " + side + " CertificateVerify\0"), this.hash()]), sig, { pss: !!s[2], salt: -1 })) stop(51, "BAD_SIGNATURE");
  }
  leafKey() { try { return this.peer[0].key; } catch { return stop(43, "DECODE_ERROR"); } }
  certificates(m) {
    const r = new In(m, 4), out = [];
    if (this.version === V13) r.list(1);
    const l = new In(r.list(3));
    r.over();
    while (l.left) { const d = l.list(3).slice(); if (this.version === V13) l.list(2); try { out.push(K.cert(d)); } catch { stop(50, "DECODE_ERROR"); } }
    return out;
  }
  judge() {     // of this.peer
    if (this.re) { if (!this.re.peer || !same(this.re.peer[0].raw, this.peer[0].raw)) stop(47, "SERVER_CERT_CHANGED"); return; }    // the first verdict stands
    const c = this.ctx, code = check(this.peer, c.trust(), this.server ? "1.3.6.1.5.5.7.3.2" : "1.3.6.1.5.5.7.3.1", { partial: c.partial, crls: c.crls });
    this.error = code && { code, reason: TEXTS[code] ?? code };
    if (!this.error && !this.server && this.o.identity) this.error = this.o.identity(this.peer[0]);
    if (this.error && !this.server && this.o.reject) this.refuse();
  }
  // the certificate of a session that goes on, against the name asked for now
  again() { this.peer = this.past.peer; this.error = this.past.error ?? (this.peer && this.o.identity?.(this.peer[0])) ?? null; if (this.error && this.o.reject) this.refuse(); }
  refuse() { throw new Halt(0, this.error); }
  // one certificate alone is sent with those above it that the context trusts, as BoringSSL does
  chain(id) { let l = id.chain; if (l.length > 1) return l; const s = ("link" in this.ctx ? this.ctx.link : this.ctx.store) ?? roots(); l = [...l]; for (let c = l[0]; !own(c) && (c = s.above(c)) && !l.includes(c);) l.push(c); return l; }
  certificate(id) { const l = id ? this.chain(id).map(c => this.version === V13 ? join([pre3(c.raw), u16(0)]) : pre3(c.raw)) : []; return message(11, this.version === V13 ? [0] : K.NONE, pre3(...l)); }

  // ---- a client
  hello(groups, share, extra = []) {
    const c = this.ctx, { min, max } = c, l = [];
    if (this.name && !N.builtin("net").isIP(this.name)) l.push(ext(0, pre2([0], pre2(utf(this.name)))));
    const older = min <= V12;
    if (older) l.push(ext(23), ext(0xff01, pre1(this.re ? this.re.own : K.NONE)));
    l.push(ext(10, pre2(...groups.filter(g => max >= V13 || !lattice(g)).map(u16))));
    if (older) l.push(ext(11, [1, 0]), ext(35, this.past && !this.past.v13 ? this.past.ticket : K.NONE));
    if (this.o.protocols?.length) l.push(ext(16, pre2(this.o.protocols)));
    l.push(ext(13, pre2(...c.accepted.map(u16))));
    if (max >= V13) l.push(ext(51, pre2(...share.map(s => join([u16(s.g), pre2(s.pub)])))), ext(45, [1, 1]), ext(43, pre1(...[V13, V12].filter(v => v >= min && v <= max).map(u16))));
    l.push(...extra);
    const suites = [...(max >= V13 ? c.suites13 : []), ...(older ? c.suites12.filter(s => this.o.psk || !SUITES[s].psk) : [])], past = this.past?.v13 && max >= V13 ? this.past : null;
    if (!suites.length) throw new Halt(0, { code: "ERR_SSL_NO_CIPHERS_AVAILABLE", reason: sslText(REASONS.NO_CIPHERS_AVAILABLE ?? 175, "NO_CIPHERS_AVAILABLE") });
    const body = l => message(1, u16(Math.min(max, V12)), this.random, pre1(this.sid), pre2(...suites.map(u16)), [1, 0], pre2(...l));
    if (!past) return body(l);
    const s = SUITES[past.suite], n = K.size(s.h), age = (Date.now() - past.at + past.add) % 4294967296, id = pre2(pre2(past.ticket), u32(age)), m = body([...l, ext(41, id, pre2(pre1(new Uint8Array(n))))]), cut = m.length - n - 3;
    const first = hmac(s.h, zeros(s.h), past.secret), bk = derive(s.h, first, "res binder", digest(s.h));
    m.set(hmac(s.h, label(s.h, bk, "finished", K.NONE, n), digest(s.h, ...this.tr, m.subarray(0, cut))), m.length - n);
    return m;
  }
  *call() {
    const c = this.ctx, past = this.re ? null : this.o.resume?.(), now = Date.now();
    if (past && past.until > now && past.version >= c.min && past.version <= c.max && (past.v13 ? c.suites13 : c.suites12).includes(past.suite)) this.past = past;
    this.sid = c.max >= V13 || this.past ? random(32) : K.NONE;
    let share = c.max >= V13 ? (lattice(c.groups[0]) ? [c.groups[0], ...c.groups.filter(g => !lattice(g)).slice(0, 1)] : [c.groups[0]]).map(g => agree.start(g)) : [], m = this.hello(c.groups, share);
    this.put(m);
    let sh = yield* this.next(2), r = this.answer(sh);
    if (r.retry) {
      const g = r.ext.get(51), cookie = r.ext.get(44), g2 = g && (g[0] << 8 | g[1]);
      if (!g && !cookie || g && (!c.groups.includes(g2) || share.some(s => s.g === g2))) stop(47, "WRONG_CURVE");
      if (g) share = [agree.start(g2)];
      this.version = V13; this.suite = r.suite;
      this.tr = [message(254, digest(r.suite.h, ...this.tr)), sh];
      if (this.past && SUITES[this.past.suite].h !== r.suite.h) this.past = null;
      this.record(20, [1]);
      this.put(this.hello(c.groups, share, cookie ? [ext(44, cookie)] : []));
      const was = r.suite;
      sh = yield* this.next(2); r = this.answer(sh);
      if (r.retry || r.suite !== was || r.version !== V13) stop(47, "WRONG_CIPHER_RETURNED");
    }
    this.version = r.version; this.suite = r.suite; this.tr.push(sh);
    yield* r.version === V13 ? this.call13(r, share) : this.call12(r);
  }
  answer(m) {
    const r = new In(m, 4), legacy = r.n(2), rnd = r.take(32).slice(), sid = r.list(1).slice(), suite = SUITES[r.n(2)], comp = r.n(1), e = extensions(r), c = this.ctx;
    let version = legacy;
    if (e.has(43)) { version = e.get(43)[0] << 8 | e.get(43)[1]; if (version !== V13) stop(47, "UNSUPPORTED_PROTOCOL"); }
    if (version < c.min || version > c.max || legacy !== V12) stop(70, "UNSUPPORTED_PROTOCOL");
    if (!suite || suite.v !== version || comp || !(version === V13 ? c.suites13 : c.suites12).includes(suite.id)) stop(47, "WRONG_CIPHER_RETURNED");
    if (version === V12 && c.max >= V13 && same(rnd.subarray(24, 31), DOWN.subarray(0, 7)) && rnd[31] <= 1) stop(47, "TLS13_DOWNGRADE");
    if (version === V13 && !same(sid, this.sid)) stop(47, "DECODE_ERROR");
    this.peerRandom = rnd; this.theirSid = sid;
    return { version, suite, ext: e, retry: same(rnd, RETRY) };
  }
  *call13(r, share) {
    const h = this.suite.h, pick = r.ext.get(41), ks = r.ext.get(51);
    if (pick) { if (!this.past?.v13 || SUITES[this.past.suite].h !== h || pick.length !== 2 || pick[0] | pick[1]) stop(47, "DECODE_ERROR"); this.reused = true; }
    if (!ks) stop(109, "MISSING_KEY_SHARE");
    const kr = new In(ks), g = kr.n(2), pub = kr.list(2), mine = share.find(s => s.g === g) ?? stop(47, "WRONG_CURVE");
    this.group = g;
    this.early(this.reused ? this.past.secret : U);
    this.mix(agree.finish(mine, pub));
    const [cs, ss] = this.traffic();
    this.newKeys(keys13(this.suite, ss));
    let m = yield* this.next(8);
    this.tr.push(m);
    const ee = extensions(new In(m, 4));
    this.alpnFrom(ee);
    let asked = null;
    if (this.reused) this.again();
    else {
      m = yield* this.next(11, 13);
      if (m[0] === 13) { const q = new In(m, 4); asked = { ctx: q.list(1).slice(), algs: shorts(new In(extensions(q).get(13) ?? stop(109, "DECODE_ERROR")).list(2)) }; this.tr.push(m); m = yield* this.next(11); }
      this.peer = this.certificates(m);
      if (!this.peer.length) stop(50, "DECODE_ERROR");
      this.tr.push(m);
      m = yield* this.next(15);
      this.checked("server", m);
      this.tr.push(m);
      this.judge();
    }
    m = yield* this.next(20);
    if (!same(m.subarray(4), this.finished(ss))) stop(51, "DIGEST_CHECK_FAILED");
    this.theirFinished = m.slice(4); this.tr.push(m);
    const [ca, sa] = this.master();
    this.record(20, [1]);
    this.newKeys(keys13(this.suite, sa), keys13(this.suite, cs));
    if (asked) {
      const id = this.ctx.ids.find(i => asked.algs.some(a => fits(i.key, a, V13)));
      this.put(this.certificate(id));
      if (id) { const a = choose(id.key, asked.algs, V13, this.ctx.signs); this.put(message(15, u16(a), pre2(this.signature("client", a, id.key)))); this.sentCert = id; }
    }
    this.ownFinished = this.finished(cs); this.put(message(20, this.ownFinished));
    this.resumption = derive(h, this.secret, "res master", this.hash());
    this.newKeys(null, keys13(this.suite, ca));
    this.done();
  }
  alpnFrom(e) { const a = e.get(16); if (!a) return; const l = protocols(new In(a).list(2)); if (l?.length !== 1 || !this.o.protocols || !protocols(this.o.protocols)?.some(p => same(p, l[0]))) stop(47, "INVALID_ALPN_PROTOCOL"); this.protocol = l[0].slice(); }
  *call12(r) {
    const s = this.suite, ems = r.ext.has(23);
    const bound = r.ext.get(0xff01);
    if (this.re ? !bound || !same(bound, pre1(join([this.re.own, this.re.their]))) : bound && bound.length !== 1) stop(40, "RENEGOTIATION_MISMATCH");
    this.bound = !!bound;
    this.alpnFrom(r.ext);
    const ticketed = r.ext.has(35);
    if (this.past && !this.past.v13 && this.theirSid.length && same(this.theirSid, this.sid) && s.id === this.past.suite) {
      if (ems !== this.past.ems) stop(40, "DECODE_ERROR");
      this.reused = true; this.ems = ems; this.master12 = this.past.secret; this.again();
      const k = this.keys12();
      if (ticketed) { const m = yield* this.next(4); this.tr.push(m); this.ticket12(m); }
      this.nextRd = k[1];
      const f = yield* this.next(20);
      this.verify12(f, "server finished"); this.tr.push(f);
      this.end12(k[0], "client finished");
      if (!ticketed) this.latest = save(this, { v13: false, ticket: this.past.ticket, secret: this.master12, ems, until: this.past.until });    // the same ticket goes on
      return this.done();
    }
    let m;
    if (!s.psk) {
      m = yield* this.next(11);
      this.tr.push(m);
      this.peer = this.certificates(m);
      if (!this.peer.length) stop(50, "DECODE_ERROR");
      this.judge();
    }
    m = yield* this.next(12, 13, 14, 22);
    if (m[0] === 22) { this.tr.push(m); m = yield* this.next(12, 13, 14); }
    let g = 0, pub, hint = null;
    if (m[0] === 12) {
      if (s.kx === "rsa") stop(10, "UNEXPECTED_MESSAGE");
      this.tr.push(m);
      const q = new In(m, 4);
      if (s.psk) hint = q.list(2).slice();
      if (s.kx !== "psk") {
        const kind = q.n(1); g = q.n(2); pub = q.list(1).slice();
        if (kind !== 3 || lattice(g) || !this.ctx.groups.includes(g)) stop(47, "WRONG_CURVE");
        if (!s.psk) {
          const signed = m.subarray(4, q.at), scheme = q.n(2), sig = q.list(2), a = SCHEMES[scheme], k = this.leafKey();
          if (!a || !ACCEPTED.includes(scheme) || !fits(k, scheme, V12) || (k.t === "rsa") !== !s.ec) stop(47, "WRONG_SIGNATURE_TYPE");
          if (!K.verify(k, a[1], join([this.random, this.peerRandom, signed]), sig, { pss: !!a[2], salt: -1 })) stop(51, "BAD_SIGNATURE");
        }
      }
      q.over();
      m = yield* this.next(13, 14);
    } else if (s.kx === "") stop(10, "UNEXPECTED_MESSAGE");
    this.group = g;
    let asked = null;
    if (m[0] === 13) { if (s.psk) stop(10, "UNEXPECTED_MESSAGE"); const c = new In(m, 4); c.list(1); asked = shorts(c.list(2)); this.tr.push(m); m = yield* this.next(14); }
    this.tr.push(m);
    let id = null;
    if (asked) { id = this.ctx.ids.find(i => asked.some(x => fits(i.key, x, V12))); this.put(this.certificate(id)); this.sentCert = id; }
    let shared;
    if (s.kx === "rsa") {
      const k = this.leafKey(), n = k.n?.length, pm = random(48), fill = n && random(n - 51);
      if (k.t !== "rsa" || n < 64) stop(47, "MISSING_RSA_CERTIFICATE");
      for (let i = 0; i < fill.length; i++) while (!fill[i]) fill[i] = random(1)[0];
      pm[0] = pm[1] = 3;
      this.put(message(16, pre2(num(P.power(join([[0, 2], fill, [0], pm]), k.e, k.n)))));
      shared = pm;
    } else {
      const ask = s.psk ? this.o.psk?.(hint?.length ? hint : null) : null;
      if (s.psk && (!ask?.psk?.length || ask.identity === U)) stop(40, "PSK_IDENTITY_NOT_FOUND");
      const mine = g ? agree.start(g) : null;
      this.put(message(16, ...(s.psk ? [pre2(ask.identity)] : []), ...(mine ? [pre1(mine.pub)] : [])));
      shared = mine && agree.finish(mine, pub);
      if (s.psk) shared = join([pre2(shared ?? new Uint8Array(ask.psk.length)), pre2(ask.psk)]);
    }
    this.make12(shared, ems);
    if (id) { const x = choose(id.key, asked, V12, this.ctx.signs), y = SCHEMES[x]; this.put(message(15, u16(x), pre2(K.sign(id.key, y[1], join(this.tr), { pss: !!y[2], salt: -1 })))); }
    const ks = this.keys12();
    this.end12(ks[0], "client finished");
    this.flush();
    if (ticketed) { const t = yield* this.next(4); this.tr.push(t); this.nextRd = ks[1]; this.ticket12(t); } else this.nextRd = ks[1];
    const f = yield* this.next(20);
    this.verify12(f, "server finished");
    this.done();
  }
  make12(shared, ems) { if (!shared?.length) stop(80, "INTERNAL_ERROR"); const h = this.suite.h; this.ems = ems; this.master12 = ems ? prf(h, shared, "extended master secret", this.hash(), 48) : prf(h, shared, "master secret", join(this.server ? [this.peerRandom, this.random] : [this.random, this.peerRandom]), 48); this.log("CLIENT_RANDOM", this.master12); }
  keys12() {     // the client's and the server's
    const s = this.suite, n = s.mac ? 0 : s.alg ? 12 : 4, z = s.mac ? K.size(s.mac) : 0, b = prf(s.h, this.master12, "key expansion", join(this.server ? [this.random, this.peerRandom] : [this.peerRandom, this.random]), 2 * (z + s.k + n)), k = (w) => { const a = 2 * z + w * s.k, i = 2 * (z + s.k) + w * n; return { v13: false, alg: s.alg, mac: s.mac, hide: b.slice(w * z, w * z + z), key: b.slice(a, a + s.k), iv: b.slice(i, i + n), seq: 0 }; };
    return [k(0), k(1)];
  }
  verify12(m, name) { const want = prf(this.suite.h, this.master12, name, this.hash(), 12); if (!same(m.subarray(4), want)) stop(51, "DIGEST_CHECK_FAILED"); this.theirFinished = want; }
  end12(k, name) { this.record(20, [1]); this.wr = k; this.ownFinished = prf(this.suite.h, this.master12, name, this.hash(), 12); this.put(message(20, this.ownFinished)); }
  ticket12(m) { const r = new In(m, 4), life = r.n(4), t = r.list(2).slice(); if (t.length) this.latest = save(this, { v13: false, ticket: t, secret: this.master12, ems: this.ems, until: Date.now() + (life || TICKETLIFE) * 1000 }); this.fresh = !!t.length; }

  // ---- a server
  *serve() {
    let m = yield* this.next(1), q = this.asked(m);
    this.peerRandom = q.random; this.name = q.name;

    let c = this.ctx;
    const v = (q.versions ?? [q.legacy >= V12 ? V12 : q.legacy]).filter(x => x === V12 || x === V13).sort((a, b) => b - a).find(x => x >= c.min && x <= c.max);
    if (!v) stop(70, "UNSUPPORTED_PROTOCOL");
    this.version = v; this.tr.push(m); this.offered = q.algs;
    if (q.algs) this.shared = ACCEPTED.filter(a => q.algs.includes(a));
    yield* v === V13 ? this.serve13(m, q) : this.serve12(q);
  }
  // the context for the name that the client asked for: after the protocol in TLS 1.3 and before it in TLS 1.2, as OpenSSL does; the last one that is chosen counts
  *byName(q) { if (!this.o.sni) return; const c = yield* this.pause(go => this.o.sni(q.name, go)); if (c instanceof Halt) throw c; if (c) this.swap(c); }
  // shows the certificates of c and trusts whom c trusts; versions, ciphers and tickets stay those of the server
  swap(c, link = c.store) {
    const was = this.o.ctx;
    this.ctx = O.assign(new Context(), was, { ids: c.ids, store: c.store, crls: c.crls, partial: c.partial, names: c.names, marked: U, link });
  }
  asked(m) {
    const r = new In(m, 4), q = { legacy: r.n(2), random: r.take(32).slice(), sid: r.list(1).slice(), suites: shorts(r.list(2)) };
    if (!r.list(1).includes(0)) stop(47, "DECODE_ERROR");
    const e = q.ext = extensions(r);
    if (e.has(0) && e.get(0).length) { const l = new In(new In(e.get(0)).list(2)); if (l.n(1) === 0) { q.name = B.from(l.list(2)).toString("latin1"); if (q.name.includes("\0")) stop(112, "DECODE_ERROR"); } }
    if (e.has(43)) q.versions = shorts(new In(e.get(43)).list(1));
    if (e.has(10)) q.groups = shorts(new In(e.get(10)).list(2));
    if (e.has(13)) q.algs = shorts(new In(e.get(13)).list(2));
    if (e.has(16)) { const w = new In(e.get(16)).list(2).slice(); q.wire = w; q.protocols = protocols(w) ?? stop(50, "DECODE_ERROR"); }
    return q;
  }
  *alpn(q) {
    if (!q.protocols?.length) return K.NONE;
    if (this.o.alpn) { const p = yield* this.pause(go => this.o.alpn(q.name, q.wire, go)); if (p === null) stop(120, "NO_APPLICATION_PROTOCOL"); if (p !== false) { if (p === U) return K.NONE; this.protocol = p; } }
    if (!this.protocol) {
      const mine = this.o.protocols?.length ? protocols(this.o.protocols) : null;
      if (!mine) return K.NONE;
      const hit = mine.find(p => q.protocols.some(x => same(p, x)));
      if (!hit) stop(120, "NO_APPLICATION_PROTOCOL");
      this.protocol = hit.slice();
    }
    return ext(16, pre2(pre1(this.protocol)));
  }
  *serve13(hello, q) {
    const c = this.ctx, suite = this.suite = SUITES[(c.ownOrder ? c.suites13.find(s => q.suites.includes(s)) : q.suites.find(s => c.suites13.includes(s))) ?? stop(40, "NO_SHARED_CIPHER")], h = suite.h;
    const shares = new Map(), read = e => { shares.clear(); const l = new In(new In(e.get(51) ?? stop(109, "MISSING_KEY_SHARE")).list(2)); while (l.left) { const g = l.n(2); shares.set(g, l.list(2).slice()); } };
    read(q.ext);
    const g = (c.ownOrder ? c.groups.find(x => q.groups?.includes(x)) : q.groups?.find(x => c.groups.includes(x))) ?? stop(40, "NO_SHARED_GROUP");
    const compat = () => { if (q.sid.length && !this.ccs) { this.ccs = true; this.record(20, [1]); } };
    if (!shares.has(g)) {
      const head = m => message(2, [3, 3], RETRY, pre1(q.sid), u16(suite.id), [0], pre2(ext(43, u16(V13)), ext(51, u16(g))));
      this.tr = [message(254, digest(h, hello))];
      this.put(head()); compat(); this.flush();
      hello = yield* this.next(1);
      const q2 = this.asked(hello);
      if (!same(q2.random, q.random) || !q2.suites.includes(suite.id)) stop(47, "DECODE_ERROR");
      q = q2; read(q.ext); this.tr.push(hello);
      if (!shares.has(g)) stop(47, "WRONG_CURVE");
    }
    this.group = g;
    const extra = yield* this.alpn(q);
    yield* this.byName(q);
    // a ticket of ours?
    let past = null;
    const pe = q.ext.get(41), modes = q.ext.get(45);
    if (pe && modes && new In(modes).list(1).includes(1)) {
      const r = new In(pe), ids = new In(r.list(2)), at = r.at, bs = new In(r.list(2)); r.over();
      const t = ids.list(2), b = bs.list(1), old = this.unticket(t, true);
      if (old && SUITES[old.suite].h === h) {
        const first = hmac(h, zeros(h), old.secret), cut = hello.length - (pe.length - at);
        if (!same(b, hmac(h, label(h, derive(h, first, "res binder", digest(h)), "finished", K.NONE, K.size(h)), digest(h, ...this.tr.slice(0, -1), hello.subarray(0, cut))))) stop(51, "DIGEST_CHECK_FAILED");
        past = old;
      }
    }
    const [pub, shared] = agree.answer(g, shares.get(g));
    this.reused = !!past;
    this.put(message(2, [3, 3], this.random, pre1(q.sid), u16(suite.id), [0], pre2(...(past ? [ext(41, [0, 0])] : []), ext(51, u16(g), pre2(pub)), ext(43, u16(V13)))));
    compat();
    this.early(past?.secret); this.mix(shared);
    const [cs, ss] = this.traffic();
    this.newKeys(null, keys13(suite, ss));
    this.put(message(8, pre2(...(this.name && this.o.sni && !past ? [ext(0)] : []), extra)));
    const ask = !past && this.o.request;
    if (past) { this.peer = past.peer; this.error = past.error; } else {
      if (ask) this.put(message(13, [0], pre2(ext(13, pre2(...c.accepted.map(u16))))));
      if (!q.algs) stop(109, "NO_COMMON_SIGNATURE_ALGORITHMS");
      const own = this.ctx.ids;     // the program may have put another certificate in place
      if (!own.length) stop(80, "NO_CERTIFICATE_SET");
      const id = own.find(i => choose(i.key, q.algs, V13, c.signs)) ?? stop(40, "NO_COMMON_SIGNATURE_ALGORITHMS"), a = choose(id.key, q.algs, V13, c.signs);
      this.sentCert = id;
      this.put(this.certificate(id));
      this.put(message(15, u16(a), pre2(this.signature("server", a, id.key))));
    }
    this.ownFinished = this.finished(ss); this.put(message(20, this.ownFinished));
    const [ca, sa] = this.master();
    this.newKeys(keys13(suite, cs), keys13(suite, sa));
    this.flush();
    if (ask) {
      let m = yield* this.next(11);
      this.peer = this.certificates(m); this.tr.push(m);
      if (!this.peer.length) { this.peer = null; if (this.o.reject) stop(116, "PEER_DID_NOT_RETURN_A_CERTIFICATE"); this.error = NOCERT; } else { m = yield* this.next(15); this.checked("client", m); this.tr.push(m); this.judge(); }
    }
    const f = yield* this.next(20);
    if (!same(f.subarray(4), this.finished(cs))) stop(51, "DIGEST_CHECK_FAILED");
    this.theirFinished = f.slice(4); this.tr.push(f);
    this.resumption = derive(h, this.secret, "res master", this.hash());
    this.newKeys(keys13(suite, ca));
    this.mark = this.wr.seq;
    if (!c.noTickets && modes) for (let i = 0; i < 2; i++) { const non = [i], t = this.ticketFor({ v13: true, secret: label(h, this.resumption, "resumption", non, K.size(h)) }), m = message(4, u32(c.life), random(4), pre1(non), pre2(t), pre2()); this.record(22, m); }
    this.done();
  }
  *serve12(q) {
    yield* this.byName(q);
    const extra = yield* this.alpn(q), c = this.ctx, g = (c.ownOrder ? c.groups.find(x => !lattice(x) && (q.groups ?? [23]).includes(x)) : (q.groups ?? [23]).find(x => !lattice(x) && c.groups.includes(x))), ems = q.ext.has(23), algs = q.algs ?? [0x0401];
    if (c.max >= V13) this.random.set(DOWN, 24);
    const usable = n => { const s = SUITES[n]; return c.suites12.includes(n) && (s.kx !== "" || g) && (s.psk ? !!this.o.psk : c.ids.some(i => s.ec ? i.key.t !== "rsa" : i.key.t === "rsa")); };
    const past = q.ext.get(35)?.length && q.sid.length && !(this.o.psk && !c.idContext) ? this.unticket(q.ext.get(35), false) : null, reuse = past && past.ems === ems && q.suites.includes(past.suite) && c.suites12.includes(past.suite) ? past : null;
    const id0 = reuse ? reuse.suite : c.ownOrder ? c.suites12.find(s => q.suites.includes(s) && usable(s)) : q.suites.find(usable);
    if (!id0) stop(40, !c.ids.length && !this.o.psk ? "NO_CERTIFICATE_SET" : "NO_SHARED_CIPHER");
    const s = this.suite = SUITES[id0], tickets = q.ext.has(35) && !c.noTickets && !(this.o.psk && !c.idContext);
    const hello = sid => message(2, [3, 3], this.random, pre1(sid), u16(s.id), [0], pre2(ext(0xff01, [0]), ...(ems ? [ext(23)] : []), ...(tickets && !reuse ? [ext(35)] : []), ...(q.ext.has(11) && !reuse ? [ext(11, [1, 0])] : []), extra));
    if (reuse) {
      this.reused = true; this.ems = ems; this.master12 = reuse.secret; this.peer = reuse.peer; this.error = reuse.error;
      this.put(hello(q.sid));
      const k = this.keys12();
      this.end12(k[1], "server finished");
      this.flush();
      this.nextRd = k[0];
      const f = yield* this.next(20);
      this.verify12(f, "client finished");
      return this.done();
    }
    this.put(hello(random(32)));
    let mine = null, rsa = null;
    const ask = this.o.request && !s.psk;
    if (!s.psk) {
      const id = s.kx === "rsa" ? c.ids.find(i => i.key.t === "rsa") : c.ids.find(i => (i.key.t === "rsa") === !s.ec && choose(i.key, algs, V12, c.signs)) ?? stop(40, "NO_COMMON_SIGNATURE_ALGORITHMS");
      this.sentCert = id; rsa = id.key;
      this.put(this.certificate(id));
    }
    const hint = s.psk && this.o.hint?.length ? utf(this.o.hint) : K.NONE;
    if (s.kx === "") {
      mine = agree.start(g);
      this.group = g;
      const params = join([[3], u16(g), pre1(mine.pub)]);
      if (s.psk) this.put(message(12, pre2(hint), params));
      else { const a = choose(rsa, algs, V12, c.signs), y = SCHEMES[a]; this.put(message(12, params, u16(a), pre2(K.sign(rsa, y[1], join([this.peerRandom, this.random, params]), { pss: !!y[2], salt: -1 })))); }
    } else if (hint.length) this.put(message(12, pre2(hint)));
    if (ask) this.put(message(13, pre1([1, 64]), pre2(...c.accepted.map(u16)), pre2(...(c.names ?? []).map(n => pre2(n)))));
    this.put(message(14));
    this.flush();
    if (ask) { const m = yield* this.next(11); this.peer = this.certificates(m); this.tr.push(m); if (!this.peer.length) { this.peer = null; if (this.o.reject) stop(40, "PEER_DID_NOT_RETURN_A_CERTIFICATE"); this.error = NOCERT; } else this.judge(); }
    let m = yield* this.next(16), shared, psk;
    const r = new In(m, 4);
    if (s.psk) { const who = r.list(2).slice(); psk = this.o.psk(who)?.psk; if (!psk?.length) stop(115, "PSK_IDENTITY_NOT_FOUND"); }
    if (mine) shared = agree.finish(mine, r.list(1).slice());
    else if (s.kx === "rsa") {
      // whatever is wrong with what the client sent shows only at the end, as a wrong key does (RFC 5246, 7.4.7.1)
      const sent = r.list(2), n = rsa.n.length;
      let t = null, bad = sent.length === n ? 0 : 1;
      shared = random(48);
      try { t = bad ? null : K.rsaRaw(rsa, sent.slice()); } catch { }
      if (t?.length !== n) { t = new Uint8Array(n); bad = 1; }
      bad |= t[0] | t[1] ^ 2 | t[n - 49] | t[n - 48] ^ q.legacy >> 8 | t[n - 47] ^ q.legacy & 255;
      for (let i = 2; i < n - 49; i++) bad |= t[i] ? 0 : 1;
      const keep = bad ? 0 : 255;
      for (let i = 0; i < 48; i++) shared[i] = shared[i] & ~keep | t[n - 48 + i] & keep;
    }
    r.over(); this.tr.push(m);
    if (s.psk) shared = join([pre2(shared ?? new Uint8Array(psk.length)), pre2(psk)]);
    this.make12(shared, ems);
    if (this.peer) { m = yield* this.next(15); const v = new In(m, 4), x = v.n(2), sig = v.list(2), z = SCHEMES[x], k = this.leafKey(); if (!z || !fits(k, x, V12)) stop(47, "WRONG_SIGNATURE_TYPE"); if (!K.verify(k, z[1], join(this.tr), sig, { pss: !!z[2], salt: -1 })) stop(51, "BAD_SIGNATURE"); this.tr.push(m); }
    const k = this.keys12();
    this.nextRd = k[0];
    const f = yield* this.next(20);
    this.verify12(f, "client finished"); this.tr.push(f);
    if (tickets) this.put(message(4, u32(c.life), pre2(this.ticketFor({ v13: false, secret: this.master12, ems }))));
    this.end12(k[1], "server finished");
    this.done();
  }
  // ---- tickets: what is to be remembered, sealed with a key of the context
  ticketFor(t) { const k = this.o.ctx.ticketKeys(), n = random(12), b = pack({ ...t, suite: this.suite.id, version: this.version, name: this.name ?? "", peer: this.peer, error: this.error, sid: this.ctx.idContext ?? "", own: this.ctx.mark, until: Date.now() + this.ctx.life * 1000 }), r = new Uint8Array(28 + b.length + 16); r.set(k.subarray(0, 16)); r.set(n, 16); P.seal(0, digest(5, k.subarray(16)), n, r.subarray(0, 16), b, r, 28); return r; }
  unticket(t, v13) { const k = this.o.ctx.ticketKeys(); if (this.ctx.noTickets || t.length < 45 || !same(t.subarray(0, 16), k.subarray(0, 16))) return null; const b = new Uint8Array(t.length - 44); if (P.open(0, digest(5, k.subarray(16)), t.slice(16, 28), t.subarray(0, 16), t.subarray(28), b) !== b.length) return null; const r = unpack(b); return r && r.v13 === v13 && r.until > Date.now() && r.sid === (this.ctx.idContext ?? "") && r.own === this.ctx.mark && !(this.o.request && !r.peer) ? r : null; }

  // ---- once it is open
  after(m) {
    if (this.version === V12) { if (m[0] === 0 && !this.server) { if (m.length !== 4) stop(50, "DECODE_ERROR"); this.redo(); return; } stop(this.server ? 100 : 10, this.server ? "NO_RENEGOTIATION" : "UNEXPECTED_MESSAGE"); }
    if (m[0] === 4 && !this.server) {
      const r = new In(m, 4), life = r.n(4), add = r.n(4), non = r.list(1), t = r.list(2).slice(), h = this.suite.h;
      if (life) { this.latest = save(this, { v13: true, ticket: t, add, secret: label(h, this.resumption, "resumption", non, K.size(h)), until: Date.now() + Math.min(life, 604800, this.ctx.cap ?? life) * 1000 }); this.o.session?.(this.latest); }
      return;
    }
    if (m[0] === 24 && m.length === 5 && m[4] <= 1) {
      const turn = k => keys13(this.suite, derive(this.suite.h, k.secret, "traffic upd", K.NONE));
      if (this.hs.length) stop(10, "UNEXPECTED_RECORD");
      this.rd = turn(this.rd);
      if (m[4] && !this.sentEnd) { this.record(22, message(24, [0])); this.wr = turn(this.wr); }
      return;
    }
    stop(10, "UNEXPECTED_MESSAGE");
  }
  // the server of TLS 1.2 asked for a new handshake inside the connection (RFC 5746)
  redo() {
    if (!this.bound) stop(40, "NO_RENEGOTIATION");
    const c = this.ctx;
    this.re = { own: this.ownFinished, their: this.theirFinished, peer: this.peer, ctx: c, held: [], end: false };
    this.ctx = O.assign(new Context(), c, { min: V12, max: V12 });
    this.random = random(32); this.past = null; this.reused = false; this.tr = [];
    this.gen = this.call(); this.gen.next();
  }
  write(b) { if (!this.open || this.dead || this.sentEnd) return false; if (this.re) { if (b.length) this.re.held.push(b.slice()); return true; } this.held = false; if (b.length) this.record(23, b); this.flush(); return true; }
  end() { if (this.re) { this.re.end = true; return; } if (this.sentEnd || this.dead || !this.wr && !this.server && !this.open) return; this.held = false; this.sentEnd = true; this.record(21, [1, 0]); this.flush(); }
  renew() { if (this.version === V13 && this.open) { this.record(22, message(24, [0])); this.wr = keys13(this.suite, derive(this.suite.h, this.wr.secret, "traffic upd", K.NONE)); this.flush(); } }
  exported(n, name, context) { const h = this.suite.h; if (this.version === V13) return label(h, derive(h, this.exporter, name, digest(h)), "exporter", digest(h, context ?? K.NONE), n); const r = this.server ? [this.peerRandom, this.random] : [this.random, this.peerRandom]; return prf(h, this.master12, name, join(context ? [...r, pre2(context)] : r), n); }
}
const NOCERT = { code: "UNABLE_TO_GET_ISSUER_CERT", reason: TEXTS.UNABLE_TO_GET_ISSUER_CERT };
const fits = (k, a, v) => { const s = SCHEMES[a]; if (!s) return false; if (s[0] === "ec") return k.t === "ec" && (v === V12 || k.c === s[4]); if (s[0] === "rsa") return k.t === "rsa" && (v === V12 || !!s[2]); return k.t === s[0]; };
const choose = (k, offered, v, signs = ACCEPTED) => signs.find(a => offered.includes(a) && fits(k, a, v) && (!k.n || k.n.length >= 2 * K.size(SCHEMES[a][1]) + 2));

// ---- a session as bytes
const pack = o => utf(JSON.stringify({ ...o, secret: B.from(o.secret).toString("base64"), ticket: o.ticket && B.from(o.ticket).toString("base64"), peer: o.peer?.map(c => B.from(c.raw).toString("base64")) ?? null }));
const unpack = b => { try { const o = JSON.parse(B.from(b).toString()), u = s => new Uint8Array(B.from(s, "base64")); o.secret = u(o.secret); if (o.ticket) o.ticket = u(o.ticket); o.peer = o.peer && o.peer.map(s => K.cert(u(s))); return typeof o.suite === "number" && SUITES[o.suite] ? o : null; } catch { return null; } };
// in the form of an SSLSession of OpenSSL: who reads how long it lasts finds it there
const save = (e, t) => { const now = Date.now(), v = e.version; return K.seq(K.int([1]), K.int([v >> 8, v & 255]), K.put(4, u16(e.suite.id)), K.put(4), K.put(4), K.put(0xa1, K.int(u32(Math.floor(now / 1000)))), K.put(0xa2, K.int(u32(Math.max(0, Math.ceil((t.until - now) / 1000))))), K.put(0xb0, K.put(4, pack({ ...t, suite: e.suite.id, version: e.version, at: Date.now(), peer: e.peer, error: e.error, judged: true })))); };
const saved = b => { try { b = N.bytesOf(b); return unpack(K.body(b, K.kids(b, K.kids(b, K.root(b)).find(x => x[0] === 0xb0))[0])); } catch { return null; } };

// ---- what the options of a context choose
const DEF12 = [0xc02b, 0xc02f, 0xc02c, 0xc030, 0xcca9, 0xcca8, 0xc009, 0xc013, 0xc00a, 0xc014, 0x009c, 0x009d, 0x002f, 0x0035], ALL12 = [0xc02b, 0xc02f, 0xc02c, 0xc030, 0xcca9, 0xcca8, ...OLD12];
const GONE = /^(DES-CBC3-SHA|3DES)$/;
const WORDS = { PSK: s => s.psk, kPSK: s => s.kx === "psk", aPSK: s => s.psk, SHA: s => s.mac === SHA1, SHA1: s => s.mac === SHA1, ALL: () => true, DEFAULT: () => true, HIGH: () => true, FIPS: () => true, ECDHE: s => !s.kx, EECDH: s => !s.kx, kECDHE: s => !s.kx, kEECDH: s => !s.kx, ECDSA: s => s.ec, aECDSA: s => s.ec, RSA: s => s.kx === "rsa", kRSA: s => s.kx === "rsa", aRSA: s => !s.ec && !s.psk, AES: s => s.alg !== 1, AESGCM: s => !s.alg, AES128: s => s.k === 16, AES256: s => s.k === 32 && s.alg !== 1, CHACHA20: s => s.alg === 1, SSLv3: s => s.mac === SHA1, TLSv1: s => s.mac === SHA1, "TLSv1.2": s => s.mac !== SHA1 };
const ciphers = text => {
  let on = [], dead = new Set(), known = false;
  for (let w of text.split(/[:, ;]+/)) {
    if (!w || w[0] === "@") continue;
    const op = /^[!+-]/.test(w) ? w[0] : "";
    if (op) w = w.slice(1);
    const parts = w.split("+"), hit = ALL12.filter(i => { const s = SUITES[i]; return s.name === w || s.std === w || (op || i !== 0xc027 && i !== 0xc023) && parts.every(p => WORDS[p]?.(s)); });
    if (GONE.test(w) && !op) known = true;
    if (op === "!") { for (const i of hit) dead.add(i); on = on.filter(i => !hit.includes(i)); } else if (op === "-") on = on.filter(i => !hit.includes(i)); else if (op === "+") on = [...on.filter(i => !hit.includes(i)), ...on.filter(i => hit.includes(i))]; else on.push(...hit.filter(i => !on.includes(i) && !dead.has(i)));
  }
  on.known = known;
  return on;
};
const SIGNAMES = { ecdsa_secp256r1_sha256: 0x0403, ecdsa_secp384r1_sha384: 0x0503, ecdsa_secp521r1_sha512: 0x0603, rsa_pss_rsae_sha256: 0x0804, rsa_pss_rsae_sha384: 0x0805, rsa_pss_rsae_sha512: 0x0806, rsa_pkcs1_sha256: 0x0401, rsa_pkcs1_sha384: 0x0501, rsa_pkcs1_sha512: 0x0601, ed25519: 0x0807 };
const sigalgs = s => s.split(":").map(x => SIGNAMES[x] ?? +(O.entries(SCHEMES).find(y => y[1][3].toUpperCase() === x.toUpperCase()) ?? [0])[0]);
class Context {
  constructor() { this.ids = []; this.min = V12; this.max = V13; this.suites12 = DEF12; this.suites13 = NEW13; this.groups = [4588, 29, 23, 24]; this.accepted = ACCEPTED; this.signs = U; this.partial = false; this.life = TICKETLIFE; this.store = null; this.crls = U; }
  trust() { return this.store ?? roots(); }
  ticketKeys() { return this.ticket ??= random(48); }
  get mark() { return this.marked ??= B.from(digest(5, ...this.ids.map(i => i.chain[0].raw), [this.partial ? 1 : 0], ...this.store ? this.store.list.map(c => c.raw) : [])).toString("base64"); }    // whose tickets these are
}
let system = null;
// Where trust comes from: the roots of Bun, the file and the directory OpenSSL looks in, and with a flag those of the system
const PLACES = ["/etc/ssl/certs/ca-certificates.crt", "/etc/pki/tls/certs/ca-bundle.crt", "/etc/ssl/ca-bundle.pem", "/etc/pki/ca-trust/extracted/pem/tls-ca-bundle.pem", "/etc/ssl/cert.pem"];
const text = p => { try { return N.builtin("fs").readFileSync(p, "latin1"); } catch { return ""; } };
const systemPem = () => { for (const p of PLACES) { const t = text(p); if (t) return t; } return ""; };
const opensslPem = () => {
  const env = G.process.env, f = env.SSL_CERT_FILE, d = env.SSL_CERT_DIR;
  let out = f === undefined ? systemPem() : f === "" ? "" : text(f);
  if (d) for (const dir of d.split(G.process.platform === "win32" ? ";" : ":")) { let l = []; try { l = N.builtin("fs").readdirSync(dir); } catch { } for (const n of l) if (/^[0-9a-f]{8}\.\d+$/i.test(n)) out += "\n" + text(dir + "/" + n); }
  return out;
};
let carried;
const bundled = () => {
  if (carried) return carried;
  const b = B.from(N.rootText(), "base64"), n = b.readUInt32LE(0), at = 4 + 4 * (n + 1);
  carried = [];
  for (let i = 0; i < n; i++) carried.push(new Uint8Array(b.buffer, b.byteOffset + at + b.readUInt32LE(4 + 4 * i), b.readUInt32LE(8 + 4 * i) - b.readUInt32LE(4 + 4 * i)));
  return carried;
};
const sources = () => N.caFlag === "--use-system-ca" ? { bundled: true, system: true } : N.caFlag === "--use-openssl-ca" ? { bundled: false, system: false } : { bundled: true, system: /^(1|true)$/i.test(G.process.env.NODE_USE_SYSTEM_CA ?? "") };
const good = text => K.pems(text).filter(x => /CERTIFICATE$/.test(x[0])).flatMap(x => { try { return [K.cert(x[1])]; } catch { return []; } });
const roots = () => { if (!system) { system = new Trust(); const from = sources(), put = r => { try { system.addLater(r); } catch { } }; if (from.bundled) bundled().forEach(put); for (const t of [opensslPem(), from.system ? systemPem() : ""]) for (const x of K.pems(t)) put(x[1]); const p = G.process.env.NODE_EXTRA_CA_CERTS; if (p) { try { for (const c of good(N.builtin("fs").readFileSync(p, "latin1"))) system.add(c); } catch { } } } return system; };
return N.tls = { NOCERT, save, saved, Engine, Context, Trust, Halt, SUITES, GROUPS, GROUPIDS, SCHEMES, ACCEPTED, V12, V13, ciphers, sigalgs, readCrl, check, roots, bundled, systemPem, opensslPem, sources, good, unpack, sslText, REASONS, protocols, stop, TEXTS, own, join, setRoots: t => { system = t; } };
