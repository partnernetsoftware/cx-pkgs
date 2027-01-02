// The options of TLS, as Bun's SSLConfig.rs and SecureContext.rs read them, and the natives of node:tls.
N.library();
const T = N.tls ?? N.load("tls")(N, G), K = N.keys, O = Object, U = undefined, B = G.Buffer, TE = TypeError, E = N.codeError;
const coded = K.coded, arg = m => coded(TE, "ERR_INVALID_ARG_TYPE", m);
const ossl = (code, lib, reason, text) => coded(Error, code, text, { library: lib, function: "OPENSSL_internal", reason });
const boring = m => coded(Error, "ERR_BORINGSSL", m), crypto = m => coded(Error, "ERR_CRYPTO_OPERATION_FAILED", m);
const isBytes = v => ArrayBuffer.isView(v) || v instanceof ArrayBuffer || v instanceof SharedArrayBuffer;
const read = (p, name) => { let b; try { b = N.builtin("fs").readFileSync(p, "latin1"); } catch { throw arg("Unable to access " + name + " path"); } return b; };
// key, cert, ca, crl: what each of them says, as text
const files = (v, name) => {
  if (v === U || v === null || name !== "crl" && (v === false || v === "" || v === 0)) return U;
  const one = (x, last) => {
    if (typeof x === "string") return x;
    if (isBytes(x)) return B.from(N.bytesOf(x)).toString("latin1");
    if (x instanceof Blob) { if (typeof x.name === "string" && !(x instanceof File)) return read(x.name, name); throw arg("TLSOptions." + name + " must be a file"); }
    throw arg("TLSOptions." + name + " must be of type string, ArrayBuffer, Blob, array of <string, ArrayBuffer, or Blob>, or null");
  };
  return (Array.isArray(v) ? v.map(one) : [one(v)]);
};
const version = (v, bound) => { if (v === U || v === null || v === 0) return U; if (typeof v === "string") { const n = versionCode(v); if (!n) throw coded(TE, "ERR_TLS_INVALID_PROTOCOL_VERSION", JSON.stringify(v) + " is not a valid " + bound + " TLS protocol version"); return n; } return Number(v); };
const versionCode = n => ({ "TLSv1": 0x301, "TLSv1.1": 0x302, "TLSv1.2": 0x303, "TLSv1.3": 0x304 })[n] ?? 0;
const text = (v, name) => { if (v === U || v === null) return U; if (typeof v !== "string") throw arg("TLSOptions." + name + " must be of type string or null"); return v || U; };
const noStart = () => ossl("ERR_OSSL_PEM_NO_START_LINE", "PEM routines", "NO_START_LINE", "error:0900006e:PEM routines:OPENSSL_internal:NO_START_LINE");
// certificates of one text: the first is the one shown, the others its chain
const certsOf = s => { const l = K.certs(s); if (!l.length) throw noStart(); return l; };
function context(o) {
  const c = new T.Context(), pass = text(o.passphrase, "passphrase");
  const keys = files(o.key, "key") ?? (o.keyFile ? [read(o.keyFile, "keyFile")] : []), certs = files(o.cert, "cert") ?? (o.certFile ? [read(o.certFile, "certFile")] : []), ca = files(o.ca, "ca") ?? (o.caFile ? [read(o.caFile, "caFile")] : U), crl = files(o.crl, "crl");
  const lo = version(o.minVersion, "minimum"), hi = version(o.maxVersion, "maximum");
  if (lo) c.min = Math.max(lo, T.V12);
  if (hi) c.max = Math.min(hi, T.V13);    // one below 1.2 is said to the peer, and then refused
  // without a passphrase OpenSSL tries an empty one
  const open = k => { try { return K.privateKey(k, pass); } catch (e) { throw e.code === "ERR_MISSING_PASSPHRASE" ? ossl("ERR_OSSL_BAD_DECRYPT", "Cipher functions", "BAD_DECRYPT", "error:1e000065:Cipher functions:OPENSSL_internal:BAD_DECRYPT") : e; } };
  const ks = keys.map(open), chains = certs.map(certsOf);
  for (const chain of chains) {
    const k = ks.find(k => K.same(K.spki(k), chain[0].spki) || k.n && chain[0].key.n && K.same(k.n, chain[0].key.n));
    if (k) c.ids.push({ key: k, chain }); else if (ks.length) {
      const [what, n] = ks.some(k => k.t === chain[0].key.t) ? ["KEY_VALUES_MISMATCH", 74] : ["KEY_TYPE_MISMATCH", 73];
      throw ossl("ERR_OSSL_X509_" + what, "X.509 certificate routines", what, "error:0b0000" + n + ":X.509 certificate routines:OPENSSL_internal:" + what);
    }
  }
  const store = N.defaultCA;
  if (ca) { c.store = new T.Trust(); for (const t of ca) addCA(c, t); } else if (store) c.store = store;
  if (crl) c.crls = crl.map(t => { const p = K.pems(t).find(x => x[0] === "X509 CRL"); try { return T.readCrl(p[1]); } catch { throw crypto("Failed to parse CRL"); } });
  const ciphers = text(o.ciphers, "ciphers");
  if (ciphers) { const s = T.ciphers(ciphers); if (!s.length && !s.known && !/TLS_(AES|CHACHA)/.test(ciphers)) throw ossl("ERR_SSL_NO_CIPHER_MATCH", "SSL routines", "NO_CIPHER_MATCH", "error:100000b1:SSL routines:OPENSSL_internal:NO_CIPHER_MATCH"); c.suites12 = s; }
  const curves = text(o.ecdhCurve, "ecdhCurve");
  if (curves && curves !== "auto") { const l = curves.split(":"), g = l.map(x => T.GROUPIDS[x]); if (g.some(x => !x)) throw crypto("Failed to set ECDH curve"); c.groups = [...new Set(g.filter(Boolean))]; }
  const algs = text(o.sigalgs, "sigalgs");
  if (algs) { const l = T.sigalgs(algs); if (l.some(x => !x)) throw ossl("ERR_SSL_INVALID_SIGNATURE_ALGORITHM", "SSL routines", "INVALID_SIGNATURE_ALGORITHM", "error:10000127:SSL routines:OPENSSL_internal:INVALID_SIGNATURE_ALGORITHM"); c.signs = c.accepted = l; }
  const so = Number(o.secureOptions ?? 0);
  c.ownOrder = !!(so & 0x400000); c.noTickets = !!(so & 0x4000);
  if (so & 0x20000000) c.max = Math.min(c.max, T.V12);
  if (so & 0x08000000) c.min = Math.max(c.min, T.V13);
  c.partial = !!o.allowPartialTrustChain;
  if (o.sessionTimeout > 0) c.life = c.cap = Number(o.sessionTimeout);
  c.request = !!o.requestCert; c.reject = o.rejectUnauthorized;
  return c;
}
const addCA = (c, t) => { const all = K.pems(t), l = all.filter(x => /CERTIFICATE$/.test(x[0])); if (!l.length) { if (all.length) return; throw boring("Invalid CA"); } for (const x of l) { try { c.store.add(K.cert(x[1])); } catch { throw boring("Invalid CA"); } } };
const CTX = Symbol("context");
const made = new Map();
class SecureContext {
  constructor(o) { N.define(this, CTX, { value: o instanceof T.Context ? o : context(o ?? {}) }); }
  get _external() { if (!O.hasOwn(this, CTX)) throw coded(TE, "ERR_INVALID_THIS", "Expected this to be instanceof SecureContext"); return U; }
  addCACert(v) {
    const t = files(v, "ca"), c = this[CTX];
    if (!t) throw arg("addCACert requires a certificate");
    if (!c.owned) { c.owned = true; c.store = new T.Trust((c.store ?? T.roots()).list); }
    c.marked = U;
    try { for (const x of t) addCA(c, x); } catch { throw new Error("Invalid CA certificate"); }
  }
  getTicketKeys() { return B.from(this[CTX].ticketKeys()); }
  setSessionIdContext(n) { if (B.byteLength(String(n)) > 32) throw new TE("Session ID context must be at most 32 bytes"); this[CTX].idContext = String(n); }
  setTicketKeys(k) { const b = N.bytesOf(k); if (b.length !== 48) throw new Error("Session ticket keys must be a 48-byte buffer"); this[CTX].ticket = b.slice(); }
  static createPrivate(o) { return new SecureContext(o); }
  // contexts of the same options are one
  static intern(o) {
    const id = JSON.stringify(["passphrase", "key", "cert", "ca", "crl", "ciphers", "minVersion", "maxVersion", "ecdhCurve", "sigalgs", "secureOptions", "allowPartialTrustChain", "sessionTimeout", "keyFile", "certFile", "caFile", "requestCert", "rejectUnauthorized"].map(k => { const v = o[k], s = x => isBytes(x) ? B.from(N.bytesOf(x)).toString("latin1") : x instanceof Blob ? N.never ??= {} : x; return Array.isArray(v) ? v.map(s) : s(v) ?? null; })) + (N.caTurn ?? 0);
    let c = made.get(id)?.deref();
    if (!c) { c = new SecureContext(o); if (made.size > 100) made.clear(); made.set(id, new WeakRef(c)); }
    return c;
  }
  static parsePkcs12(v, pass) {
    const b = v === U ? U : isBytes(v) ? N.bytesOf(v) : new Uint8Array(B.from(String(v)));
    if (!b?.length) throw new Error("PFX certificate argument is mandatory");
    let r;
    try { r = K.pfx(b, pass === U || pass === null ? K.NONE : new Uint8Array(B.from(String(pass)))); } catch (e) { throw new Error({ key: "Unable to load private key from PFX data", cert: "Unable to load certificate from PFX data", mac: "PFX MAC verification failed - is the passphrase correct?" }[e] ?? "Unable to load PFX certificate"); }
    const pem = c => K.pem("CERTIFICATE", c.raw), rest = r.certs.filter((_, i) => i !== r.mine);
    return { key: K.pem("PRIVATE KEY", K.pkcs8(r.key)), cert: pem(r.certs[r.mine]), ...rest.length ? { ca: rest.map(pem).join("") } : {} };
  }
}
N.define(SecureContext.prototype, Symbol.toStringTag, { value: "SecureContext", configurable: true });
const wire = v => { const b = rawWire(v); return b && T.protocols(b)?.length ? b : U; };
const rawWire = v => { if (v === U || v === null) return U; if (typeof v === "string") return v ? K.join([B.from(v)]) : U; if (isBytes(v)) { const b = N.bytesOf(v).slice(); return b.length ? b : U; } throw arg("TLSOptions.ALPNProtocols must be of type string, ArrayBuffer, or null"); };
const lax = () => N.env?.NODE_TLS_REJECT_UNAUTHORIZED === "0" || G.process.env.NODE_TLS_REJECT_UNAUTHORIZED === "0";
// what a socket or a listener needs to know; given: a context beside the options
class Ready {}
const settings = (t, server, given) => {
  if (t instanceof Ready) return t;
  if (given === U && t !== null && typeof t === "object") given = t.secureContext;
  if (given !== U && given !== null && !(given instanceof SecureContext)) throw E("ERR_INVALID_ARG_TYPE", "secureContext", "SecureContext", given);
  if (t === true || t === U || t === null) t = {};
  if (typeof t !== "object") throw arg("TLSOptions must be an object");
  const c = given ? given[CTX] : SecureContext.intern(t)[CTX], name = text(t.serverName ?? t.servername, "serverName");
  return O.assign(new Ready, { ctx: c, name, protocols: wire(t.ALPNProtocols), request: t.requestCert === U ? c.request : !!t.requestCert, reject: t.rejectUnauthorized === U || t.rejectUnauthorized === null ? c.reject ?? (server ? false : !lax()) : !!t.rejectUnauthorized });
};
// Bun.serve and fetch take no other kinds of values for these
const strict = t => { if (t !== null && typeof t === "object") for (const k of ["rejectUnauthorized", "requestCert"]) if (t[k] !== U && t[k] !== null && typeof t[k] !== "boolean") throw arg("TLSOptions." + k + " must be a boolean"); return t; };
// the same settings for a host, when they name none; who: a check of the certificate in place of the usual one
const aimed = (t, host, who) => O.assign(new Ready, t, { name: t.name ?? host, who: who ?? (t.reject ? who : () => null) });
// whether a certificate is for this host: null, or the error that node:tls makes of it
const identity = (c, host) => N.builtin("tls").checkServerIdentity(host, K.legacy(c)) ?? null;
const named = (map, name) => { name = name.toLowerCase().replace(/\.$/, ""); let v = map.get(name); if (v !== U) return v;
  // "*" stands for one label; a name that says more of its labels comes first
  const a = name.split(".");
  let best = -1;
  for (const [k, x] of map) { const b = k.split("."); if (b.length !== a.length || !b.includes("*") || b.some((y, i) => y !== "*" && y !== a[i])) continue; let n = 0; b.forEach((y, i) => { if (y !== "*") n += 2 ** i; }); if (n > best) { best = n; v = x; } }
  return v;
};
const asPem = c => K.pem("CERTIFICATE", c.raw);
const extra = () => { const p = G.process.env.NODE_EXTRA_CA_CERTS; if (!p) return []; try { return T.good(N.builtin("fs").readFileSync(p, "latin1")); } catch { return []; } };
let warned = false, base;
const bundled = () => base ??= O.freeze(T.bundled().map(r => K.pem("CERTIFICATE", r).trimEnd()));
const listed = t => T.good(t).map(c => asPem(c).trimEnd());
let given = null;
const noDer = () => ossl("ERR_OSSL_PEM_ASN.1_ENCODING_ROUTINES", "PEM routines", "ASN.1_ENCODING_ROUTINES", "error:0900000c:PEM routines:OPENSSL_internal:ASN.1 encoding routines");
const natives = {
  getBundledRootCertificates: () => bundled(), getSystemCACertificates: () => listed(T.systemPem()), getExtraCACertificates: () => extra().map(asPem), getOpenSSLDefaultCertificates: () => listed(T.opensslPem()),
  loadExtraCACertificates() { const p = G.process.env.NODE_EXTRA_CA_CERTS; if (!p || warned) return; warned = true; try { N.builtin("fs").readFileSync(p); } catch (e) { G.process.emitWarning("Ignoring extra certs from `" + p + "`, load failed: error:10000002:SSL routines:OPENSSL_internal:system library"); } },
  parseCACertificates(list) { const r = []; for (const x of list) { const t = typeof x === "string" ? x : B.from(N.bytesOf(x)).toString("latin1"), p = K.pems(t).filter(y => /CERTIFICATE$/.test(y[0])); if (/-----BEGIN (?:X509 |TRUSTED )?CERTIFICATE-----/.test(t) && !p.length) throw noDer(); for (const y of p) { let s; try { s = asPem(K.cert(y[1])); } catch { throw noDer(); } if (!r.includes(s)) r.push(s); } } return r; },
  selectServerName: (map, name) => { if (!(map instanceof Map) || typeof name !== "string") return U; return named(new Map([...map].filter(x => typeof x[0] === "string").map(([k, v]) => [k.toLowerCase(), v])), name); },
};
const defaults = { getDefaultCA: () => given, setDefaultCA(l) { given = [...l]; N.caTurn = (N.caTurn ?? 0) + 1; N.defaultCA = new T.Trust(l.flatMap(T.good)); }, getDefaultCACertificateTypes: () => [...T.sources().bundled ? ["bundled"] : [], ...T.sources().system ? ["system"] : [], ...G.process.env.NODE_EXTRA_CA_CERTS ? ["extra"] : []] };
return N.secure = { SecureContext, CTX, noStart, settings, strict, aimed, identity, named, natives, defaults, versionCode };
