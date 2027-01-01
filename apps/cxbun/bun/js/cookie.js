// Bun.Cookie and Bun.CookieMap, after Bun's src/runtime/webcore/Cookie.rs and CookieMap.rs; the requests of a route carry a map.
const U = undefined, TE = TypeError, S = Symbol(), { defineProperty: def } = Object;
const coded = (code, m) => { const e = new TE(m); e.code = code; return e; };
const bad = m => { throw new TE(m); }, few = () => { throw coded("ERR_MISSING_ARGS", "Not enough arguments"); };
const text = v => typeof v === "symbol" ? bad("Cannot convert a Symbol value to a string") : `${v}`.toWellFormed(), isObject = v => typeof v === "object" ? v !== null : typeof v === "function";
const trim = s => s.replace(/^[\t\n\f\r ]+|[\t\n\f\r ]+$/g, "");
const pathOk = p => /^[ -:=-~]*$/.test(p) ? p : bad("Invalid cookie path: contains invalid characters");
const domainOk = d => /^[-.0-9a-z]*$/.test(d) ? d : bad("Invalid cookie domain: contains invalid characters");
const wrongSite = () => bad("Invalid sameSite value. Must be 'strict', 'lax', or 'none'");
// dates as browsers have read them since long; the form 2035-01-01 and a mere number are none
const dateOf = s => { const t = /^\s*[-+]?\d+(?:-\d|\s*$)/.test(s) ? NaN : Date.parse(s); return t === t ? t : U; };
const expiresOf = v => {
  if (v === U || v === null) return U;
  const isDate = N.cls(v) === 8, t = typeof v === "number" ? v * 1000 : isDate ? +Date.prototype.getTime.call(v) : NaN;
  if (Number.isFinite(t)) return Math.trunc(t) + 0;
  if (isDate) throw new RangeError("expires must be a valid Date (or Number)");
  if (typeof v === "number") throw new RangeError("expires must be a valid Number (or Date)");
  if (typeof v === "string") return dateOf(v) ?? bad("Invalid cookie expiration date");
  throw coded("ERR_INVALID_ARG_VALUE", "The argument 'expires' Invalid expires value. Must be a Date or a number. Received " + N.inspect(v));
};
const make = (name, value, o = {}) => {
  if (!/^[!-:<>-~]+$/.test(name)) bad("Invalid cookie name: contains invalid characters");
  if (o.path !== U) pathOk(o.path);
  if (o.domain !== U) domainOk(o.domain);
  return { name, value, domain: o.domain, path: o.path, expires: o.expires, maxAge: o.maxAge, secure: !!o.secure, httpOnly: !!o.httpOnly, partitioned: !!o.partitioned, sameSite: o.sameSite ?? "lax", asRead: !!o.asRead };
};
const option = (o, k) => { const v = o[k]; return v === U || v === null ? U : text(v); };
const scopeOf = o => ({ domain: option(o, "domain"), path: option(o, "path") });
const withOptions = (name, value, o) => {
  if (o === U || o === null) return make(name, value);
  if (!isObject(o)) bad("Options must be an object");
  const r = scopeOf(o);
  r.expires = expiresOf(o.expires);
  const age = o.maxAge;
  r.maxAge = typeof age === "number" && age === age ? age : U;
  r.secure = o.secure; r.httpOnly = o.httpOnly; r.partitioned = o.partitioned;
  r.sameSite = option(o, "sameSite");
  if (r.sameSite !== U && !["strict", "lax", "none"].includes(r.sameSite)) wrongSite();
  return make(name, value, r);
};
const named = n => n === "" ? bad("name is required") : n;
const fromInit = o => { const s = k => { const v = o[k]; return v === U ? "" : text(v); }, name = named(s("name")); return withOptions(name, s("value"), o); };
const parse = s => {
  if (/^[\t ]|[\t ]$|[\0\r\n\u0100-\uffff]/.test(s)) bad("cookie string is not a valid HTTP header value");
  if (s.length < 2) bad("Invalid cookie string: empty");
  const [pair, ...rest] = s.split(";"), at = pair.indexOf("="), o = { asRead: true };
  if (at < 0) bad("Invalid cookie string: no '=' found");
  const name = trim(pair.slice(0, at)), value = trim(pair.slice(at + 1));
  if (name === "") bad("Invalid cookie string: name cannot be empty");
  for (const a of rest) {
    const i = a.indexOf("="), v = i < 0 ? "" : trim(a.slice(i + 1));
    switch (trim(i < 0 ? a : a.slice(0, i)).toLowerCase()) {
      case "domain": if (v) o.domain = v.replace(/[A-Z]+/g, x => x.toLowerCase()); break;
      case "path": if (v[0] === "/") o.path = v; break;
      case "expires": o.expires = dateOf(v) ?? o.expires; break;
      case "max-age": { const m = /^[\t-\r ]*([-+]?\d+)/.exec(v), n = m ? BigInt(m[1].replace("+", "")) : U; if (m && n >= -(1n << 63n) && n < 1n << 63n) o.maxAge = Number(n); break; }
      case "secure": o.secure = true; break;
      case "httponly": o.httpOnly = true; break;
      case "partitioned": o.partitioned = true; break;
      case "samesite": if (/^(?:strict|lax|none)$/i.test(v)) o.sameSite = v.toLowerCase(); break;
    }
  }
  if (o.path === "/") o.path = U;
  return make(name, value, o);
};
const write = c => {
  const plain = c.asRead && /^(?:"[!#-+\--:<-[\]-~]*"|[!#-+\--:<-[\]-~]*)$/.test(c.value), path = c.path ?? "/";
  let s = c.name + "=" + (plain ? c.value : encodeURIComponent(c.value));
  if (c.domain) s += "; Domain=" + c.domain;
  if (path) s += "; Path=" + path;
  if (c.expires !== U && Math.abs(c.expires) <= 864e13) s += "; Expires=" + new Date(c.expires).toUTCString();
  if (c.maxAge !== U) s += "; Max-Age=" + c.maxAge;
  if (c.secure) s += "; Secure";
  if (c.httpOnly) s += "; HttpOnly";
  if (c.partitioned) s += "; Partitioned";
  return s + "; SameSite=" + c.sameSite[0].toUpperCase() + c.sameSite.slice(1);
};
const own = (o, C, k) => { const d = isObject(o) ? o[S] : U; if (!d || d.of !== C) throw coded("ERR_INVALID_THIS", "Can only call " + C + "." + k + " on instances of " + C); return d; };
const callable = (C, n) => new Proxy(C, { apply() { throw coded("ERR_ILLEGAL_CONSTRUCTOR", "Use `new " + n + "(...)` instead of `" + n + "(...)`"); } });
const put = (o, v) => def(o, S, { value: v });

const RAW = Symbol(), wrap = d => new Cookie(RAW, d), ck = (o, k) => own(o, "Cookie", k).d;
class Cookie {
  constructor(first, value, options) {
    put(this, { of: "Cookie", d: first === RAW ? value : arguments.length > 1 ? withOptions(named(text(first)), text(value), options) : typeof first === "string" ? parse(first) : isObject(first) ? fromInit(first) : few() });
  }
  get name() { return ck(this, "name").name; } set name(v) {}
  get value() { return ck(this, "value").value; } set value(v) { const c = ck(this, "value"); c.value = text(v); c.asRead = false; }
  get domain() { return ck(this, "domain").domain ?? null; } set domain(v) { ck(this, "domain").domain = domainOk(text(v)); }
  get path() { return ck(this, "path").path ?? "/"; } set path(v) { ck(this, "path").path = pathOk(text(v)); }
  get expires() { const c = ck(this, "expires"); if (c.expires === U) return U; if (!c.date || c.date.getTime() !== c.expires) c.date = new Date(c.expires); return c.date; }
  set expires(v) { const c = ck(this, "expires"); c.expires = expiresOf(v); c.date = U; }
  get maxAge() { return ck(this, "maxAge").maxAge; }
  set maxAge(v) { const c = ck(this, "maxAge"), n = v === U || v === null ? U : +v; if (n !== U && !Number.isFinite(n)) bad("The provided value is non-finite"); c.maxAge = n; }
  get secure() { return ck(this, "secure").secure; } set secure(v) { ck(this, "secure").secure = !!v; }
  get httpOnly() { return ck(this, "httpOnly").httpOnly; } set httpOnly(v) { ck(this, "httpOnly").httpOnly = !!v; }
  get sameSite() { return ck(this, "sameSite").sameSite; } set sameSite(v) { const c = ck(this, "sameSite"), s = text(v); if (!/^(?:strict|lax|none)$/i.test(s)) wrongSite(); c.sameSite = s.toLowerCase(); }
  get partitioned() { return ck(this, "partitioned").partitioned; } set partitioned(v) { ck(this, "partitioned").partitioned = !!v; }
  isExpired() { const c = ck(this, "isExpired"); return c.maxAge !== U ? c.maxAge <= 0 : c.expires !== U && Date.now() > c.expires; }
  toString() { return write(ck(this, "toString")); }
  toJSON() {
    const c = ck(this, "toJSON"), r = Object.create(null);
    r.name = c.name; r.value = c.value;
    if (c.domain) r.domain = c.domain;
    r.path = c.path ?? "/";
    if (c.expires !== U) r.expires = new Date(c.expires);
    if (c.maxAge !== U) r.maxAge = c.maxAge;
    r.secure = c.secure; r.sameSite = c.sameSite; r.httpOnly = c.httpOnly; r.partitioned = c.partitioned;
    return r;
  }
  serialize() { return write(ck(this, "serialize")); }
  static parse(s) { if (!arguments.length) few(); s = text(s); return wrap(s === "" ? make("", "") : parse(s)); }
  static from(name, value, options) { if (arguments.length < 2) few(); name = named(text(name)); value = text(value); return wrap(withOptions(name, value, isObject(options) ? options : U)); }
}

// %XX where two hex digits stand, as UTF-8; anything else stays
const hex = c => c >= 48 && c < 58 ? c - 48 : (c |= 32) >= 97 && c < 103 ? c - 87 : -1;
const decoded = b => { const o = new Uint8Array(b.length); let n = 0; for (let i = 0; i < b.length; i++) { let h, l; if (b[i] === 37 && (h = hex(b[i + 1])) >= 0 && (l = hex(b[i + 2])) >= 0) { o[n++] = h * 16 + l; i += 2; } else o[n++] = b[i]; } return G.Buffer.from(o.buffer, 0, n).toString(); };
const decode = s => s.includes("%") ? decoded(G.Buffer.from(s)) : s;
const pairsOf = h => { const r = []; for (const p of h.split(";")) { const i = p.indexOf("="); if (i < 0) continue; const n = trim(p.slice(0, i)); if (n) r.push([n, decode(trim(p.slice(i + 1)))]); } return r; };
const str = v => typeof v === "symbol" ? bad("Cannot convert a symbol to a string") : `${v}`;
const mp = (o, k) => own(o, "CookieMap", k);
// what was set comes first, then what the request brought; a deleted one has no value
const at = (m, i) => { while (i.n < m.set.length) { const c = m.set[i.n++]; if (c.value) return [c.name, c.value]; } const p = m.was[i.n - m.set.length]; if (p) i.n++; return p; };
const remove = (m, n) => { m.was = m.was.filter(p => p[0] !== n); m.set = m.set.filter(c => c.name !== n); };
class CookieMap {
  constructor(init) {
    let was = [];
    if (init === U || init === null);
    else if (typeof init === "string") was = pairsOf(init);
    else if (Array.isArray(init)) for (let i = 0; i < init.length; i++) { const p = init[i]; if (!Array.isArray(p)) bad("Expected each element to be an array of two strings"); if (p.length !== 2) bad("Expected arrays of exactly two strings"); was.push([str(p[0]), str(p[1])]); }
    else if (isObject(init)) for (const k of Object.keys(init)) was.push([k, str(init[k])]);
    else bad("Invalid initializer type");
    put(this, { of: "CookieMap", was, set: [] });
  }
  get(name) { const m = mp(this, "get"); if (!arguments.length) return null; name = text(name); const c = m.set.find(c => c.name === name); return c ? c.value || null : m.was.find(p => p[0] === name)?.[1] ?? null; }
  toSetCookieHeaders() { return mp(this, "toSetCookieHeaders").set.map(write); }
  has(name) { const m = mp(this, "has"); if (!arguments.length) return false; name = text(name); const c = m.set.find(c => c.name === name); return c ? c.value !== "" : m.was.some(p => p[0] === name); }
  set(name, value) {
    const m = mp(this, "set"), n = arguments.length;
    if (!n) return;
    const c = isObject(name) ? name[S]?.of === "Cookie" ? name[S].d : fromInit(name) : n < 2 ? few() : withOptions(text(name), text(value), arguments[2]);
    remove(m, c.name);
    m.set.push(c);
  }
  delete(name) {
    const m = mp(this, "delete");
    if (!arguments.length) return;
    let o = arguments[1], scope = {};
    if (isObject(name)) { o = name; name = o.name; } else if (arguments.length > 1 && !isObject(o)) bad("Options must be an object");
    if (isObject(o)) scope = scopeOf(o);
    if (typeof name !== "string") bad("Cookie name is required");
    name = text(name);
    remove(m, name);
    m.set.push(make(name, "", { ...scope, expires: 1, secure: /^__(?:secure|host)-/i.test(name) }));
  }
  entries() { mp(this, "entries"); return steps(this, p => p); }
  keys() { mp(this, "keys"); return steps(this, p => p[0]); }
  values() { mp(this, "values"); return steps(this, p => p[1]); }
  forEach(f) { const m = mp(this, "forEach"), i = { n: 0 }; if (typeof f !== "function") throw coded("ERR_INVALID_ARG_TYPE", "Cannot call callback on a non-function"); for (let p; p = at(m, i);) f.call(arguments[1], p[1], p[0], this); }
  toJSON() { const m = mp(this, "toJSON"), i = { n: 0 }, r = {}; for (let p; p = at(m, i);) if (!Object.hasOwn(r, p[0])) def(r, p[0], { value: p[1], writable: true, enumerable: true, configurable: true }); return r; }
  get size() { const m = this?.[S]; if (m?.of !== "CookieMap") bad("The CookieMap.size getter can only be used on instances of CookieMap"); return m.set.filter(c => c.value).length + m.was.length; }
}
def(CookieMap.prototype, Symbol.iterator, { value: CookieMap.prototype.entries, writable: true, configurable: true });
const Steps = Object.create(Iterator.prototype);
def(Steps, "next", { value: { next() { const s = this[S], p = s.m ? at(s.m, s.i) : U; if (!p) s.m = null; return { value: p ? s.f(p) : U, done: !p }; } }.next, writable: true, enumerable: true, configurable: true });
def(Steps, Symbol.toStringTag, { value: "CookieMap Iterator", configurable: true });
const steps = (o, f) => { const r = Object.create(Steps); put(r, { m: o[S], i: { n: 0 }, f: p => f(p[2] ? p : [p[0], p[1]]) }); return r; };
const out = {};
for (const [C, n] of [[Cookie, "Cookie"], [CookieMap, "CookieMap"]]) {
  for (const k of Object.getOwnPropertyNames(C.prototype)) if (k !== "constructor") def(C.prototype, k, { enumerable: true });
  def(C.prototype, Symbol.toStringTag, { value: n, configurable: true });
  const P = out[n] = callable(C, n);
  def(C.prototype, "constructor", { value: P });
}
def(Cookie, "length", { value: 2 }); def(CookieMap, "length", { value: 1 });

// the request a route gets
const ROUTE = new WeakMap, readonly = () => bad("Attempted to assign to readonly property.");
const asked = Object.create(Request.prototype, { [Symbol.toStringTag]: { value: "BunRequest", configurable: true } });
Object.defineProperties(asked, Object.getOwnPropertyDescriptors({
  get params() { return ROUTE.get(this)?.params; }, set params(v) { readonly(); },
  get cookies() { const r = ROUTE.get(this); if (!r) return U; return r.jar ??= new CookieMap(this.headers.get("cookie")); }, set cookies(v) { readonly(); },
  clone() { const r = ROUTE.get(this), q = Request.prototype.clone.call(this); let jar; if (r.jar) { jar = new CookieMap; const m = r.jar[S]; jar[S].was = [...m.was]; jar[S].set = [...m.set]; } Object.setPrototypeOf(q, asked); ROUTE.set(q, { params: r.params, jar }); return q; },
}));
const route = (q, params) => { const r = { params, jar: U }; Object.setPrototypeOf(q, asked); ROUTE.set(q, r); return r; };
N.jsonShown = v => v[S]?.of ? v.toJSON() : U;
return { out, route, decode: v => typeof v === "string" ? decode(v) : decoded(N.bytesOf(v)), lines: r => r.jar ? r.jar[S].set.map(write) : [] };
