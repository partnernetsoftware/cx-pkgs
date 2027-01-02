// Parts of Bun that few programs ask for: Bun.CSRF and Bun.FileSystemRouter.
const TE = TypeError, U = undefined, { Buffer } = N.builtin("buffer");
const bad = m => N.coded(TE, "ERR_INVALID_ARG_TYPE", m);
const isText = v => typeof v === "string" || v instanceof String;

// ---- Bun.CSRF: time, 16 random bytes and the life time, then their HMAC
const crypto = () => N.builtin("crypto");
const DAY = 86400000, SUMS = ["blake2b256", "blake2b512", "sha256", "sha384", "sha512", "sha512-256"];
let own;
const secretOf = s => s ?? (own ??= crypto().randomBytes(16).toString("hex"));
// an option that only Object.prototype has is not one
const pick = (o, k) => k in o && (Object.hasOwn(o, k) || !Object.hasOwn(Object.prototype, k) || (p => { while (p && p !== Object.prototype) { if (Object.hasOwn(p, k)) return true; p = Object.getPrototypeOf(p); } return false; })(Object.getPrototypeOf(o))) ? o[k] : U;
const word = (o, k, where, nil) => { const v = pick(o, k); if (v === U || (v === null && nil)) return U; if (!isText(v)) throw bad(where + "." + k + " must be a string"); return String(v); };
const span = (o, k, where) => {
  const v = pick(o, k), name = where + "." + k;
  if (v === U) return DAY;
  if (typeof v !== "number") throw N.codeError("ERR_INVALID_ARG_TYPE", name, "number", v);
  if (!Number.isInteger(v)) throw N.codeError("ERR_OUT_OF_RANGE", name, "an integer", v);
  if (v < 0 || v > Number.MAX_SAFE_INTEGER) throw N.codeError("ERR_OUT_OF_RANGE", name, ">= 0 && <= 9007199254740991", v);
  return v;
};
const filled = (v, m) => { if (v === "") throw bad(m); return v; };
// every field is read before any is judged
const fields = (o, where, life, late) => {
  const f = {}, e = () => { const v = pick(o, "encoding"); return v === U ? "" : String(v).toLowerCase(); };
  if (!late) f.span = span(o, life, where);
  f.session = word(o, "sessionId", where, true);
  if (late) f.span = span(o, life, where);
  f.encoding = e();
  f.algorithm = word(o, "algorithm", where);
  return f;
};
const settle = f => {
  filled(f.session, "sessionId must be a non-empty string");
  if (f.encoding !== "" && f.encoding !== "base64" && f.encoding !== "base64url" && f.encoding !== "hex") throw bad("Invalid format: must be 'base64', 'base64url', or 'hex'");
  f.encoding ||= "base64url";
  f.algorithm = (f.algorithm ?? "sha256").toLowerCase();
  if (!SUMS.includes(f.algorithm)) throw bad("Algorithm not supported");
  return f;
};
const sign = (secret, body, s) => { const h = new globalThis.Bun.CryptoHasher(s.algorithm, secretOf(secret)); h.update(body); if (s.session !== U) h.update(s.session); return Buffer.from(h.digest()); };
const plain = (o, m) => { if (o === U || o === null) return {}; return typeof o === "object" || typeof o === "function" ? o : {}; };
const CSRF = {
  generate(secret, options) {
    if (secret !== U && !isText(secret)) throw bad("secret must be a string");
    if (secret !== U) secret = String(secret);
    const s = fields(plain(options), "CSRFGenerateOptions", "expiresIn"), b = Buffer.alloc(32);
    filled(secret, "Secret must be a non-empty string");
    settle(s);
    b.writeBigUInt64BE(BigInt(Date.now()), 0);
    crypto().randomFillSync(b, 8, 16);
    b.writeBigUInt64BE(BigInt(s.span), 24);
    return Buffer.concat([b, sign(secret, b, s)]).toString(s.encoding);
  },
  verify(token, options) {
    if (!isText(token)) throw bad("token must be a string");
    token = String(token);
    const o = plain(options), secret = word(o, "secret", "CSRFVerifyOptions", true), s = fields(o, "CSRFVerifyOptions", "maxAge", true);
    token = filled(token, "Token must be a non-empty string").replace(/\0$/, "");
    filled(secret, "Secret must be a non-empty string");
    settle(s);
    if (s.encoding === "hex" && (token.length % 2 || !/^[0-9a-f]+$/i.test(token))) return false;
    const b = Buffer.from(token, s.encoding);
    if (b.length < 64 || b.length > 96) return false;
    const at = b.readBigUInt64BE(0), now = BigInt(Date.now());
    for (const k of [b.readBigUInt64BE(24), BigInt(s.span)]) if (k > 0n && (at + k > 0xffffffffffffffffn || now > at + k)) return false;
    const want = sign(secret, b.subarray(0, 32), s), got = b.subarray(32);
    return want.length === got.length && crypto().timingSafeEqual(want, got);
  },
};
N.define(CSRF.generate, "length", { value: 0, configurable: true });
N.define(CSRF.verify, "length", { value: 1, configurable: true });

// ---- Bun.FileSystemRouter: the routes of Next.js, read from a directory
const fs = () => N.builtin("fs"), path = () => N.builtin("path");
const KINDS = ["exact", "dynamic", "catch-all", "optional-catch-all"], BANNED = ["node_modules"];
// one segment of a route's name: [kind, text, end]; a text is what is wrong with it
const segment = (s, at) => {
  if (s[at] === "/") at++;
  const stop = s.indexOf("/", at), end = stop < 0 ? s.length : stop, t = s.slice(at, end);
  if (!t.startsWith("[")) return [0, t, end];
  if (t.startsWith("[[")) {
    if (!t.startsWith("[[...")) return "Invalid optional catch-all route, e.g. should be [[...param]]";
    if (!t.endsWith("]]")) return t.includes("]") ? "Invalid optional catch-all route, e.g. should be [[...param]]" : "Route is missing a closing bracket \"]\"";
    if (t.length === 7) return "Route is missing a parameter name, e.g. [param]";
    return end < s.length ? "Catch-all route must be at the end of the path" : [3, t.slice(5, -2), end];
  }
  const close = t.indexOf("]");
  if (close < 0) return "Route is missing a closing bracket \"]\"";
  if (t.startsWith("[...")) {
    if (close === 4) return "Route is missing a parameter name, e.g. [param]";
    return end < s.length ? "Catch-all route must be at the end of the path" : close !== t.length - 1 ? "Invalid catch-all route, e.g. should be [...param]" : [2, t.slice(4, close), end];
  }
  if (t[1] === ".") return "Invalid catch-all route, e.g. should be [...param]";
  if (close === 1) return "Route is missing a parameter name, e.g. [param]";
  return close !== t.length - 1 ? "Invalid dynamic route" : [1, t.slice(1, close), end];
};
const segments = s => { const l = []; for (let at = 0; at < s.length;) { const g = segment(s, at); if (typeof g === "string") return g; l.push(g); at = g[2]; if (at >= s.length - 1) break; } return l; };
const weight = c => c === 91 ? 252 : c === 93 ? 253 : c === 47 ? 254 : c;
const byName = (a, b) => { const n = Math.min(a.length, b.length); for (let i = 0; i < n; i++) { const d = weight(a.charCodeAt(i)) - weight(b.charCodeAt(i)); if (d) return d; } return a.length - b.length; };
const order = (a, b) => a.kind - b.kind || (a.kind > 1 ? b.count - a.count : 0) || byName(a.low, b.low);
function read(dir, ext) {
  const all = [], fixed = new Map(), moving = new Map(), wrong = [];
  let index = null;
  const walk = (d, pub) => {
    let l;
    try { l = fs().readdirSync(d, { withFileTypes: true }); } catch { return; }
    l.sort((a, b) => a.name < b.name ? -1 : 1);
    for (const e of l) {
      if (e.name[0] === ".") continue;
      const full = d + e.name;
      let kind = e;
      if (e.isSymbolicLink()) try { kind = fs().statSync(full); } catch { continue; }
      if (kind.isDirectory()) { if (!BANNED.includes(e.name)) walk(full + "/", pub + e.name + "/"); continue; }
      const x = path().extname(e.name);
      if (!kind.isFile() || x.length < 2 || !ext.includes(x.slice(1))) continue;
      let name = ("/" + pub + e.name).slice(0, -x.length), file = full;
      if (name.endsWith("/index")) name = name.slice(0, -6);
      name = name.replace(/\/+$/, "");
      try { file = fs().realpathSync(full); } catch {}
      if (process.platform === "win32") file = file.replaceAll("\\", "/");
      if (name === "") { const r = { name: "/", low: "/", kind: 0, count: 0, file, parts: [] }; all.push(r); index = r; continue; }
      if (/[^\0-\x7f]/.test(name)) { wrong.push("Route name must be plaintext"); continue; }
      const parts = segments(name.slice(1));
      if (typeof parts === "string") { wrong.push(parts); continue; }
      const r = { name, low: name.slice(1).toLowerCase(), kind: Math.max(0, ...parts.map(p => p[0])), count: parts.filter(p => p[0]).length, file, parts };
      const keys = r.count ? [name] : [...new Set([name.slice(1), r.low])], at = r.count ? moving : fixed, was = keys.map(k => at.get(k)).find(Boolean);
      if (was) { wrong.push("Route \"" + name + "\" is already defined by " + was.file); continue; }
      for (const k of keys) at.set(k, r);
      all.push(r);
    }
  };
  walk(dir, "");
  all.sort(order);
  return { all, fixed, index, moving: all.filter(r => r.count), wrong };
}
// the parameters of a path, or null
const fits = (r, s) => {
  const got = [];
  let rest = s;
  for (let i = 0; i < r.parts.length; i++) {
    const [kind, t] = r.parts[i], last = i === r.parts.length - 1, k = rest.indexOf("/"), one = k < 0 ? rest : rest.slice(0, k);
    if (kind === 0) { if (t === "" || t.toLowerCase() !== one) return null; rest = k < 0 ? "" : rest.slice(k + 1); if (rest === "" && last) return got; continue; }
    if (kind === 1) {
      if (k >= 0) { got.push([t, one]); rest = rest.slice(k + 1); if (last) return null; continue; }
      if (last || r.parts[i + 1][0] === 3) { got.push([t, rest]); return got; }
      return null;
    }
    if (rest !== "") { got.push([t, rest]); return got; }
    return kind === 3 ? got : null;
  }
  return null;
};
const gather = l => { const o = {}; for (const [k, v] of l) { if (!Object.hasOwn(o, k)) N.define(o, k, { value: v, writable: true, enumerable: true, configurable: true }); else if (Array.isArray(o[k])) o[k].push(v); else o[k] = [o[k], v]; } return o; };
// %XX; null where one is cut short, and U+FFFD for bytes that are no UTF-8
const unplus = s => /%(?![0-9a-f]{2})/i.test(s) ? null : s.replace(/(?:%[0-9a-f]{2})+/gi, m => Buffer.from(m.replaceAll("%", ""), "hex").toString());
// a parameter of the route keeps its name to itself
const mixed = (own, l) => [...own, ...l.filter(([k]) => !own.some(p => p[0] === k))];
const asked = s => s.replace(/^\?/, "").split("&").filter(x => x !== "").map(x => { const i = x.indexOf("="); return i < 0 ? [unplus(x), ""] : [unplus(x.slice(0, i)), unplus(x.slice(i + 1))]; }).filter(p => p[0] !== "" && p[0] !== null && p[1] !== null);
const key = Symbol("route");
class MatchedRoute {
  #r; #m = {};
  constructor(k, r) { if (k !== key) throw new TE("Illegal constructor"); this.#r = r; }
  get filePath() { return this.#r.route.file; }
  get kind() { return KINDS[this.#r.route.kind]; }
  get name() { return this.#r.route.name; }
  get params() { return this.#m.params ??= gather(this.#r.params); }
  get pathname() { return this.#r.path; }
  get query() { return this.#m.query ??= this.#r.query === "" ? gather(this.#r.params) : gather(mixed(this.#r.params, asked(this.#r.query))); }
  get scriptSrc() { return this.src; }
  get src() {
    const { route, base, origin, prefix } = this.#r, rel = route.file.startsWith(base) ? route.file.slice(base.length) : path().relative(base, route.file).replaceAll("\\", "/");
    // the scheme, or what stands for it, then the host; a path after it is dropped
    const u = origin && /^((?:[a-z][a-z0-9+.-]*:)?\/\/)?([^\/?#]+)/i.exec(origin);
    if (!u) return rel.replace(/^\/+/, "");
    if (rel.startsWith("..")) return (u[1] ?? "") + u[2] + "/abs:" + route.file;
    return (u[1] ?? "") + u[2] + path().posix.normalize("/" + (prefix ?? "") + rel.replace(/^\/+/, ""));
  }
}
class FileSystemRouter {
  #s;
  constructor(o) {
    const W = "FileSystemRouterOptions";
    if (o === null || (typeof o !== "object" && typeof o !== "function")) throw bad("Expected object");
    const style = o.style === U ? U : String(o.style), dir = word(o, "dir", W);
    if (dir === U) throw bad(W + ".dir is required");
    let ext = o.fileExtensions;
    if (ext !== U) { if (!Array.isArray(ext)) throw bad(W + ".fileExtensions must be an array"); ext = ext.map((x, i) => { if (!isText(x)) throw bad(W + ".fileExtensions[" + i + "] must be a string"); return String(x).slice(1); }).filter((x, i) => String(o.fileExtensions[i]) !== ""); }
    const prefix = word(o, "assetPrefix", W, true), origin = word(o, "origin", W);
    if (style === U) throw bad("Expected 'style' option (ex: \"style\": \"nextjs\")");
    if (style !== "nextjs") throw bad("Only 'nextjs' style is currently implemented");
    if (dir.includes("\0")) throw N.coded(TE, "ERR_INVALID_ARG_VALUE", "The argument 'dir' must be a string without null bytes. Received " + N.inspect(dir));
    let root = path().resolve(dir);
    const given = /[\\/]$/.test(dir) && root !== "/" ? root + "/" : root;
    try { if (!fs().statSync(root).isDirectory()) throw 0; root = fs().realpathSync(root); } catch { throw new Error("Unable to find directory: " + given); }
    if (process.platform === "win32") root = root.replaceAll("\\", "/");
    this.#s = { base: root, given, ext: ext?.length ? ext : ["tsx", "jsx", "ts", "mjs", "cjs", "js"], prefix: prefix || null, origin: origin || null, style };
    this.#read(true);
  }
  #read(strict) {
    const s = this.#s, t = read(s.base === "/" ? "/" : s.base + "/", s.ext);
    if (strict && t.wrong.length) { const l = t.wrong.map(m => N.buildMessage?.(m) ?? new Error(m)); throw l.length === 1 ? l[0] : new AggregateError(l, "loading routes"); }
    s.table = t;
    s.routes = U;
  }
  get assetPrefix() { return this.#s.prefix; }
  get origin() { return this.#s.origin; }
  get style() { return this.#s.style; }
  get routes() { const s = this.#s; if (!s.routes) { s.routes = {}; for (const r of s.table.all) s.routes[r.name] = r.file; } return s.routes; }
  reload() { const s = this.#s; if (!fs().existsSync(s.base)) throw new Error("Unable to find directory: " + s.base + "/"); this.#read(false); return this; }
  match(v) {
    const s = this.#s;
    if (typeof v !== "string" && !(v instanceof String)) { if (v instanceof Request || v instanceof Response) v = v.url; else throw bad("Expected string, Request or Response"); }
    v = String(v);
    if (v === "") v = "/";
    if (/^(https?|file):\/\//.test(v)) { const i = v.indexOf("/", v.indexOf("://") + 3), q = v.search(/[?#]/); v = i < 0 || (q >= 0 && q < i) ? "/" + (q < 0 ? "" : v.slice(q)) : v.slice(i); v = v.replace(/#.*$/s, ""); }
    if (v[0] !== "/") return null;
    if (v.includes("%")) { const t = unplus(v); if (t === null) throw new Error("DecodingError parsing path: " + v); v = t; }
    const q = v.indexOf("?"), query = q < 0 ? "" : v.slice(q), name = (q < 0 ? v : v.slice(0, q)).replace(/^\/+/, "").replace(/(^|\/)index$/, "").replace(/\/$/, "");
    let route = null, params = [];
    if (name === "") route = s.table.index;
    else if (!(route = s.table.fixed.get(name) ?? null)) for (const r of s.table.moving) { const p = fits(r, name); if (p) { route = r; params = p; break; } }
    return route ? new MatchedRoute(key, { route, params, path: v, query, base: s.base, origin: s.origin, prefix: s.prefix }) : null;
  }
}
N.define(FileSystemRouter, "length", { value: 0, configurable: true });
for (const [C, l] of [[MatchedRoute, ["filePath", "kind", "name", "params", "pathname", "query", "scriptSrc", "src"]], [FileSystemRouter, ["assetPrefix", "match", "origin", "reload", "routes", "style"]]]) { for (const k of l) { const d = Object.getOwnPropertyDescriptor(C.prototype, k); delete C.prototype[k]; N.define(C.prototype, k, { ...d, enumerable: true }); } N.define(C.prototype, Symbol.toStringTag, { value: C.name, configurable: true }); N.shown?.add?.(C); }
return { CSRF, FileSystemRouter };
