// Bun.password: the forms of the hashes and the checks of src/runtime/crypto/PasswordObject.rs and pwhash.rs. The
// functions themselves are bun/jshash.cx.
const { argon2, bcrypt, random } = N.hash, B = G.Buffer, TE = TypeError, U = undefined;
const wrong = m => N.coded(TE, "ERR_INVALID_ARG_TYPE", m), BAD = "InvalidEncoding", WEAK = "WeakParameters";
const KINDS = ["argon2d", "argon2i", "argon2id", "bcrypt"];
const bytes = (v, name) => { if (typeof v === "string") return N.bytesOf(B.from(v)); if (v instanceof ArrayBuffer || v instanceof SharedArrayBuffer || ArrayBuffer.isView(v)) return N.bytesOf(v).slice(); throw wrong(name + " must be a string, ArrayBuffer or ArrayBufferView"); };
const kind = (s, f) => { const k = KINDS.indexOf(s); if (k < 0) throw wrong("Expected algorithm to be a unknown algorithm, expected one of: \"bcrypt\", \"argon2id\", \"argon2d\", \"argon2i\" (default is \"argon2id\") for '" + f + "'."); return k; };
const cost = (v, name) => { if (v === U || v === null || v === "") return U; if (typeof v !== "number") throw wrong("Expected " + name + " to be a number for 'hash'."); return v; };
const how = a => {
  const r = { kind: 2, cost: 10, time: 2, memory: 65536 };
  if (a === U || a === null) return r;
  if (typeof a === "string") { r.kind = kind(a, "hash"); return r; }
  if (typeof a !== "object" && typeof a !== "function") throw wrong("PasswordHashOptions must be an object");
  let { algorithm, cost: c, memoryCost: m, timeCost: t } = a;
  if (algorithm instanceof String) algorithm = String(algorithm);
  if (algorithm === U || algorithm === null || algorithm === "") throw wrong("Expected options.algorithm to be a string for 'hash'.");
  if (typeof algorithm !== "string") throw wrong("PasswordHashOptions.algorithm must be a string");
  r.kind = kind(algorithm, "hash");
  if (r.kind === 3) { if ((c = cost(c, "cost")) !== U) { if (!(c >= 4 && c <= 31) || c % 1) throw wrong("Rounds must be an integer between 4 and 31"); r.cost = c; } return r; }
  if ((t = cost(t, "timeCost")) !== U) { if (!(t >= 1)) throw wrong("Time cost must be greater than 0"); if (t % 1 || t > 4294967295) throw wrong("Time cost must be an integer between 1 and 4294967295"); r.time = t; }
  if ((m = cost(m, "memoryCost")) !== U) { if (!(m >= 8)) throw wrong("Memory cost must be at least 8"); if (m % 1 || m > 4294967295) throw wrong("Memory cost must be an integer between 8 and 4294967295"); r.memory = m; }
  return r;
};
const fail = (verb, why) => { const e = new Error("Password " + verb + " failed with error \"" + why + "\""); e.code = "PASSWORD" + why.replace(/[A-Z]/g, "_$&").toUpperCase(); return e; };
// base64 without its padding; bcrypt has the letters in another order. Bits left over must be zero.
const PLAIN = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/", OWN = "./ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const turn = (s, from, to) => { let r = ""; for (const c of s) r += to[from.indexOf(c)]; return r; };
const write = b => B.from(b).toString("base64").replace(/=+$/, "");
const read = s => { const b = B.from(s, "base64"); if (write(b) !== s) throw BAD; return N.bytesOf(b); };
const fresh = n => { const b = new Uint8Array(n); if (random(b, 0, n) < 0) throw "Unexpected"; return b; };
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; };
const ready = pw => { if (pw.length > 72) pw = N.bytesOf(new G.Bun.CryptoHasher("sha512").update(pw).digest()); const r = new Uint8Array(Math.min(72, pw.length + 1)); r.set(pw); return r; };
const fish = (pw, salt, c) => { const r = bcrypt(ready(pw), salt, c); if (!r) throw "OutOfMemory"; return new Uint8Array(r, 0, 23); };
const argon = (k, pw, salt, p, m, t, n) => { const none = new Uint8Array(0), r = argon2(k, pw, salt, none, none, p, m, t, n); if (!r) throw "OutOfMemory"; return new Uint8Array(r); };
const make = (pw, o) => {
  if (o.kind === 3) { const salt = fresh(16); return "$2b$" + String(o.cost).padStart(2, "0") + "$" + turn(write(salt), PLAIN, OWN) + turn(write(fish(pw, salt, o.cost)), PLAIN, OWN); }
  const salt = fresh(32);
  return "$" + KINDS[o.kind] + "$v=19$m=" + o.memory + ",t=" + o.time + ",p=1$" + write(salt) + "$" + write(argon(o.kind, pw, salt, 1, o.memory, o.time, 32));
};
const number = s => { if (!/^\+?\d+$/.test(s) || +s > 4294967295) throw BAD; return +s; };
const checkBcrypt = (pw, s) => {
  let m;
  if (!s.startsWith("$2")) {
    if (!(m = /^\$([^$]*)\$([^]*)$/.exec(s))) throw BAD;
    if (m[1] !== "bcrypt") return false;
    if (!(m = /^r=([0-9_]+)\$([^$]*)\$([^]*)$/.exec(m[2])) || +m[1] > 63) throw BAD;
    const salt = read(m[2]), want = read(m[3]), c = +m[1];
    if (salt.length !== 16 || want.length !== 23) throw BAD;
    if (c < 4 || c > 31) throw WEAK;
    return same(want, fish(pw, salt, c));
  }
  if (!(m = /^\$2[abxy]\$([+\d]\d)\$([./A-Za-z0-9]{22})([./A-Za-z0-9]{31})$/.exec(s))) throw BAD;
  const c = +m[1];
  if (c < 4 || c > 31) throw WEAK;
  const salt = read(turn(m[2], OWN, PLAIN)), want = read(turn(m[3], OWN, PLAIN));
  return same(want, fish(pw, salt, c));
};
const LIMITS = { m: 4194304, t: 65536, p: 64 };
const checkArgon = (pw, s) => {
  const l = s.split("$");
  if (l.length > 2 && !l[2].startsWith("v=")) l.splice(2, 0, "v=19");
  if (l[0] !== "" || l[2] !== "v=19") throw BAD;
  for (const p of (l[3] ?? "").split(",")) { const i = p.indexOf("="), k = LIMITS[p.slice(0, i)]; if (i > 0 && k && number(p.slice(i + 1)) > k) throw WEAK; }
  const k = KINDS.indexOf(l[1]), m = /^m=([^,]*),t=([^,]*),p=([^,]*)$/.exec(l[3] ?? "");
  if (l.length !== 6 || k < 0 || k > 2 || !m) throw BAD;
  const salt = read(l[4]), want = read(l[5]), [mem, t, p] = [number(m[1]), number(m[2]), number(m[3])];
  if (salt.length < 8 || want.length < 4 || !mem || !t || !p) throw WEAK;
  return same(want, argon(k, pw, salt, p, mem, t, want.length));
};
const check = (pw, b, k) => {
  const s = B.from(b).toString("latin1");
  if (k === U) k = /^\$argon2(?:d|i|id)\$/.test(s) ? 2 : /^\$(?:bcrypt|2)/.test(s) ? 3 : -1;
  if (k < 0) throw "UnsupportedAlgorithm";
  if (/[^\0-\x7f]/.test(s)) throw BAD;
  return k === 3 ? checkBcrypt(pw, s) : checkArgon(pw, s);
};
const run = (verb, f, pw) => { try { return f(); } catch (e) { throw typeof e === "string" ? fail(verb, e) : e; } finally { pw.fill(0); } };
const later = (verb, f, pw) => new Promise((ok, no) => { setImmediate(() => { try { ok(run(verb, f, pw)); } catch (e) { no(e); } }); });
const hashed = (pw, a) => { pw = bytes(pw, "password"); a = how(a); if (!pw.length) throw wrong("password must not be empty"); return ["hashing", () => make(pw, a), pw]; };
const checked = (pw, h, a) => {
  pw = bytes(pw, "password"); h = bytes(h, "hash");
  if (a instanceof String) a = String(a);
  if (a !== U && a !== null && typeof a !== "string") throw wrong("algorithm must be a string");
  a = a === U || a === null ? U : kind(a, "verify");
  return pw.length && h.length ? ["verification", () => check(pw, h, a), pw] : null;
};
const password = {
  hash(password, algorithm) { return later(...hashed(password, algorithm)); },
  hashSync(password, algorithm) { return run(...hashed(password, algorithm)); },
  verify(password, hash) { const c = checked(password, hash, arguments[2]); return c ? later(...c) : Promise.resolve(false); },
  verifySync(password, hash) { const c = checked(password, hash, arguments[2]); return c !== null && run(...c); },
};
return password;
