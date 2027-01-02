// URL and URLSearchParams after the WHATWG standard, and node:url.
const TE = TypeError, SPECIAL = { "http:": "80", "https:": "443", "ws:": "80", "wss:": "443", "ftp:": "21", "file:": "" };
const C0 = "", FRAG = " \"<>`", QUERY = " \"#<>", SQUERY = QUERY + "'", PATH = QUERY + "?^`{}", USER = PATH + "/:;=@[\\]|", FORM = USER + "$&+,!'()~%";
const pct = (s, set) => { let o = ""; for (const c of s) { const p = c.codePointAt(0); if (p > 0x1f && p < 0x7f && !set.includes(c)) { o += c; continue; } const b = N.encode(c, 0), n = N.bufInfo(b, 0), h = N.decode(b, 4, 0, n).toUpperCase(); for (let i = 0; i < h.length; i += 2) o += "%" + h.slice(i, i + 2); } return o; };
const unpct = s => { if (!s.includes("%")) return s; const b = new Uint8Array(N.encode(s, 0)), o = []; for (let i = 0; i < b.length; i++) { if (b[i] === 37 && i + 2 < b.length) { const h = String.fromCharCode(b[i + 1], b[i + 2]); if (/^[\da-f]{2}$/i.test(h)) { o.push(parseInt(h, 16)); i += 2; continue; } } o.push(b[i]); } return N.decode(new Uint8Array(o), 0, 0, o.length); };
const v4num = s => { if (s === "") return NaN; let r = 10; if (/^0x/i.test(s)) { s = s.slice(2); r = 16; } else if (s.length > 1 && s[0] === "0") { s = s.slice(1); r = 8; } if (s === "") return 0; return (r === 10 ? /^\d+$/ : r === 16 ? /^[\da-f]+$/i : /^[0-7]+$/).test(s) ? parseInt(s, r) : NaN; };
const ipv6 = s => {
  const two = s.split("::");
  if (two.length > 2) return null;
  const part = t => { if (t === "") return []; const o = []; const a = t.split(":"); for (let i = 0; i < a.length; i++) { if (i === a.length - 1 && a[i].includes(".")) { const q = a[i].split("."); if (q.length !== 4 || q.some(x => !/^(0|[1-9]\d{0,2})$/.test(x) || +x > 255)) return null; o.push(+q[0] * 256 + +q[1], +q[2] * 256 + +q[3]); } else { if (!/^[\da-f]{1,4}$/i.test(a[i])) return null; o.push(parseInt(a[i], 16)); } } return o; };
  const a = part(two[0]), b = two.length > 1 ? part(two[1]) : [];
  if (!a || !b) return null;
  let w = a;
  if (two.length > 1) { if (a.length + b.length > 7) return null; w = [...a, ...Array(8 - a.length - b.length).fill(0), ...b]; }
  if (w.length !== 8) return null;
  let at = -1, best = 1;
  for (let i = 0; i < 8; i++) { let k = 0; while (i + k < 8 && w[i + k] === 0) k++; if (k > best) { best = k; at = i; } }
  let o = "";
  for (let i = 0; i < 8; i++) { if (i === at) { o += i === 0 ? "::" : ":"; i += best - 1; continue; } o += w[i].toString(16) + (i < 7 ? ":" : ""); }
  return "[" + o + "]";
};
const host = (h, special) => {
  if (h[0] === "[") return h.endsWith("]") ? ipv6(h.slice(1, -1)) : null;
  if (!special) return /[\0\t\n\r #\/:<>?@[\\\]^|]/.test(h) ? null : pct(h, C0);
  h = unpct(h).toLowerCase().replace(/[\u3002\uff0e\uff61]/g, ".").replace(/\u00ad/g, "").replace(/[\uff01-\uff5e]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).toLowerCase();
  if (/[^\x00-\x7f]/.test(h)) { h = h.split(".").map(l => /[^\x00-\x7f]/.test(l) ? l.startsWith("xn--") ? "%" : "xn--" + puny(l.normalize("NFC")) : l).join("."); }
  if (h === "" || /[\0-\x20#%\/:<>?@[\\\]^|\x7f]/.test(h)) return null;
  const p = h.split(".");
  if (p[p.length - 1] === "" && p.length > 1) p.pop();
  if (/^(\d+|0x[\da-f]*)$/i.test(p[p.length - 1])) {
    const n = p.map(v4num);
    if (n.length > 4 || n.some(x => x !== x) || n.slice(0, -1).some(x => x > 255) || n[n.length - 1] >= 256 ** (5 - n.length)) return null;
    let v = n[n.length - 1];
    for (let i = 0; i < n.length - 1; i++) v += n[i] * 256 ** (3 - i);
    return [v / 16777216, v / 65536 % 256, v / 256 % 256, v % 256].map(Math.floor).join(".");
  }
  return h;
};
const depuny = s => {
  const cut = s.lastIndexOf("-"), r = cut > 0 ? [...s.slice(0, cut)] : [];
  let n = 128, i = 0, bias = 72;
  for (let at = cut > 0 ? cut + 1 : 0; at < s.length;) {
    const was = i;
    for (let w = 1, k = 36; ; k += 36) {
      const c = s.charCodeAt(at++), d = c >= 97 && c < 123 ? c - 97 : c >= 48 && c < 58 ? c - 22 : 99;
      if (d > 35) return null;
      i += d * w;
      const t = k <= bias ? 1 : k >= bias + 26 ? 26 : k - bias;
      if (d < t) break;
      w *= 36 - t;
      if (w > 2 ** 31) return null;
    }
    const len = r.length + 1;
    let d = was ? Math.floor((i - was) / 2) : Math.floor(i / 700), k = 0;
    for (d += Math.floor(d / len); d > 455; k += 36) d = Math.floor(d / 35);
    bias = k + Math.floor(36 * d / (d + 38));
    n += Math.floor(i / len); i %= len;
    if (n > 0x10ffff) return null;
    r.splice(i++, 0, String.fromCodePoint(n));
  }
  return r.join("");
};
const wide = h => h.split(".").map(l => l.startsWith("xn--") ? depuny(l.slice(4)) ?? l : l).join(".");
const puny = s => {
  const cp = [...s].map(c => c.codePointAt(0)), basic = cp.filter(c => c < 128), dig = d => String.fromCharCode(d < 26 ? d + 97 : d + 22);
  let o = String.fromCharCode(...basic), n = 128, delta = 0, bias = 72, h = basic.length;
  if (h) o += "-";
  while (h < cp.length) {
    const m = Math.min(...cp.filter(c => c >= n));
    delta += (m - n) * (h + 1);
    n = m;
    for (const c of cp) {
      if (c < n) delta++;
      if (c !== n) continue;
      let q = delta;
      for (let k = 36; ; k += 36) { const t = k <= bias ? 1 : k >= bias + 26 ? 26 : k - bias; if (q < t) break; o += dig(t + (q - t) % (36 - t)); q = Math.floor((q - t) / (36 - t)); }
      o += dig(q);
      let d = h === basic.length ? Math.floor(delta / 700) : delta >> 1, k = 0;
      d += Math.floor(d / (h + 1));
      while (d > 455) { d = Math.floor(d / 35); k += 36; }
      bias = k + Math.floor(36 * d / (d + 38));
      delta = 0;
      h++;
    }
    delta++;
    n++;
  }
  return o;
};
const dot1 = s => s === "." || /^%2e$/i.test(s), dot2 = s => /^(\.|%2e)(\.|%2e)$/i.test(s), drive = s => /^[a-z][:|]$/i.test(s);
// most URLs are written as they are kept: http, a plain host, no dots to follow in the path and nothing to escape
const PLAIN = /^(https?:)\/\/([a-z\d-]+(?:\.[a-z\d-]+)*)(?::(\d{1,5}))?(\/[\w~!$&'()*+,;=:@.\/-]*)?(?:\?([^"#<>'\0-\x20\x7f-\uffff]*))?(?:#([^ "<>`\0-\x1f\x7f-\uffff]*))?$/, V4 = /^(?:(?:\d|[1-9]\d|1\d\d|2[0-4]\d|25[0-5])(?:\.(?!$)|$)){4}$/;
const quick = s => {
  const m = PLAIN.exec(s);
  if (!m) return null;
  const c = m[2].charCodeAt(m[2].lastIndexOf(".") + 1), p = m[4] ?? "/", n = m[3] === undefined ? "" : String(+m[3]);
  if (c < 58 && c !== 45 && !V4.test(m[2]) || n !== "" && +n > 65535 || p.includes("/.")) return null;
  return { protocol: m[1], username: "", password: "", host: m[2], port: n === SPECIAL[m[1]] ? "" : n, path: p === "/" ? [""] : p.slice(1).split("/"), opaque: null, query: m[5] ?? null, hash: m[6] ?? null };
};
// the record of a text, null when it is no URL
const parse = (s, base) => {
  const plain = quick(s);
  if (plain) return plain;
  s = s.replace(/^[\0-\x20]+|[\0-\x20]+$/g, "").replace(/[\t\n\r]/g, "");
  const u = { protocol: "", username: "", password: "", host: null, port: "", path: [], opaque: null, query: null, hash: null };
  let i = s.indexOf("#");
  if (i >= 0) { u.hash = pct(s.slice(i + 1), FRAG); s = s.slice(0, i); }
  const m = /^([a-z][a-z\d+.-]*):/i.exec(s);
  let rest, file = false;
  const q = t => { const k = t.indexOf("?"); if (k < 0) return t; u.query = pct(t.slice(k + 1), u.protocol in SPECIAL ? SQUERY : QUERY); return t.slice(0, k); };
  if (m) { u.protocol = m[1].toLowerCase() + ":"; rest = s.slice(m[0].length); }
  else {
    if (!base) return null;
    if (base.opaque !== null) { if (s !== "") return null; return { ...base, path: [...base.path], hash: u.hash }; }
    u.protocol = base.protocol;
    rest = s;
  }
  const special = u.protocol in SPECIAL, sl = special ? /[\/\\]/ : /\//;
  const norm = t => special ? t.replace(/\\/g, "/") : t;
  const setPath = (t, start) => {
    const segs = norm(t).split("/");
    const out = start;
    segs.forEach((x, k) => { const last = k === segs.length - 1; if (dot2(x)) { if (out.length && !(u.protocol === "file:" && out.length === 1 && /^[a-z]:$/i.test(out[0]))) out.pop(); if (last) out.push(""); } else if (dot1(x)) { if (last) out.push(""); } else { if (u.protocol === "file:" && !out.length && drive(x)) x = x[0] + ":"; out.push(pct(x, PATH)); } });
    u.path = out;
  };
  const authority = t => {
    const e = t.search(special ? /[\/\\?]/ : /[\/?]/);
    let a = e < 0 ? t : t.slice(0, e);
    const r = e < 0 ? "" : t.slice(e), at = a.lastIndexOf("@");
    if (at >= 0) { const c = a.slice(0, at), k = c.indexOf(":"); u.username = pct(k < 0 ? c : c.slice(0, k), USER); u.password = k < 0 ? "" : pct(c.slice(k + 1), USER); a = a.slice(at + 1); if (a === "") return false; }
    const pm = /:(\d*)$/.exec(a);
    if (pm && !(a[0] === "[" && a.endsWith("]"))) { a = a.slice(0, pm.index); if (pm[1] !== "") { const n = +pm[1]; if (n > 65535) return false; u.port = String(n) === SPECIAL[u.protocol] ? "" : String(n); } }
    else if (a[0] !== "[" && a.includes(":")) return false;
    if (a === "") { if (special) return false; u.host = ""; } else { u.host = host(a, special); if (u.host === null) return false; }
    const p = q(r);
    if (p !== "") setPath(p.slice(1), []); else u.path = special ? [""] : [];
    return true;
  };
  if (u.protocol === "file:") {
    const t = norm(rest);
    if (t.startsWith("//")) { let e = t.slice(2).search(/[\/?]/); const a = e < 0 ? t.slice(2) : t.slice(2, 2 + e); let r = e < 0 ? "" : t.slice(2 + e); if (drive(a)) { u.host = ""; setPath(q(t.slice(2)), []); return u; } const h = a === "" ? "" : host(a, true); if (h === null) return null; u.host = h === "localhost" ? "" : h; r = q(r); setPath(r === "" ? "" : r.slice(1), []); return u; }
    const b = base?.protocol === "file:" ? base : null;
    u.host = b ? b.host : "";
    if (t[0] === "/") { const r = q(t); setPath(r.slice(1), b && b.path[0] && /^[a-z]:$/i.test(b.path[0]) && !drive(r.slice(1).split("/")[0]) ? [b.path[0]] : []); return u; }
    if (!b) { setPath(q(t), []); return u; }
    return relative(u, t, b, q, setPath);
  }
  if (m) {
    if (special) { if (base && base.protocol === u.protocol && !sl.test(rest[0] ?? "")) return relative(u, rest, base, q, setPath); return authority(rest.replace(/^[\/\\]*/, "")) ? u : null; }
    if (rest.startsWith("//")) return authority(rest.slice(2)) ? u : null;
    if (rest[0] === "/") { setPath(q(rest).slice(1), []); return u; }
    u.opaque = pct(q(rest), C0).replace(/ $/, "%20");
    return u;
  }
  const t = norm(rest);
  if (t.startsWith("//")) return authority(special ? rest.replace(/^[\/\\]*/, "") : rest.slice(2)) ? u : null;
  for (const k of ["username", "password", "host", "port"]) u[k] = base[k];
  if (t[0] === "/") { setPath(q(rest).slice(1), []); return u; }
  return relative(u, rest, base, q, setPath);
};
const relative = (u, t, b, q, setPath) => { for (const k of ["username", "password", "host", "port"]) u[k] = b[k]; if (t === "") { u.path = [...b.path]; u.query = b.query; return u; } const r = q(t); if (r === "") { u.path = [...b.path]; return u; } setPath(r, b.path.slice(0, -1)); return u; };
const pathOf = u => u.opaque !== null ? u.opaque : u.path.length ? "/" + u.path.join("/") : "";
const href = (u, noHash) => { const p = pathOf(u); return u.protocol + (u.host !== null ? "//" + (u.username || u.password ? u.username + (u.password ? ":" + u.password : "") + "@" : "") + u.host + (u.port ? ":" + u.port : "") : u.opaque === null && p.startsWith("//") ? "/." : "") + p + (u.query !== null ? "?" + u.query : "") + (u.hash !== null && !noHash ? "#" + u.hash : ""); };
const wtf = v => String(v).toWellFormed();
const clean = v => wtf(v).replace(/[\t\n\r]/g, "");
const formDec = s => unpct(s.replace(/\+/g, " ")), formEnc = s => pct(s, FORM).replace(/%20/g, "+");
class URLSearchParams {
  #a = []; #u = null;
  constructor(v) {
    if (v === undefined || v === null) { if (v === null) this.#a = [["null", ""]]; return; }
    if (typeof v === "object" || typeof v === "function") {
      if (typeof v[Symbol.iterator] === "function") for (const p of v) { const q = [...p]; if (q.length !== 2) throw new TE("Each query pair must be an iterable [name, value] tuple"); this.#a.push([wtf(q[0]), wtf(q[1])]); }
      else for (const k of Reflect.ownKeys(v)) { if (typeof k === "symbol" || !Object.prototype.propertyIsEnumerable.call(v, k)) continue; this.#a.push([wtf(k), wtf(v[k])]); }
      return;
    }
    this.load(wtf(v));
  }
  load(s) { if (s[0] === "?") s = s.slice(1); this.#a = s === "" ? [] : s.split("&").filter(Boolean).map(p => { const i = p.indexOf("="); return i < 0 ? [formDec(p), ""] : [formDec(p.slice(0, i)), formDec(p.slice(i + 1))]; }); }
  tie(f) { this.#u = f; }
  #done() { this.#u?.(this.toString()); }
  append(k, v) { this.#a.push([wtf(k), wtf(v)]); this.#done(); }
  delete(k, v) { k = wtf(k); this.#a = this.#a.filter(p => !(p[0] === k && (v === undefined || p[1] === wtf(v)))); this.#done(); }
  get(k) { k = wtf(k); return this.#a.find(p => p[0] === k)?.[1] ?? null; }
  getAll(k) { k = wtf(k); return this.#a.filter(p => p[0] === k).map(p => p[1]); }
  has(k, v) { k = wtf(k); return this.#a.some(p => p[0] === k && (v === undefined || p[1] === wtf(v))); }
  set(k, v) { k = wtf(k); v = wtf(v); const i = this.#a.findIndex(p => p[0] === k); if (i < 0) this.#a.push([k, v]); else { this.#a[i][1] = v; this.#a = this.#a.filter((p, j) => j <= i || p[0] !== k); } this.#done(); }
  sort() { this.#a.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0); this.#done(); }
  forEach(f, self) { for (let i = 0; i < this.#a.length; i++) f.call(self, this.#a[i][1], this.#a[i][0], this); }
  *entries() { for (let i = 0; i < this.#a.length; i++) yield [...this.#a[i]]; } *keys() { for (let i = 0; i < this.#a.length; i++) yield this.#a[i][0]; } *values() { for (let i = 0; i < this.#a.length; i++) yield this.#a[i][1]; }
  get size() { return this.#a.length; } get length() { return this.#a.length; }
  toString() { return this.#a.map(p => formEnc(p[0]) + "=" + formEnc(p[1])).join("&"); }
  toJSON() { const o = {}; for (const [k, v] of this.#a) { const w = Object.hasOwn(o, k) ? [].concat(o[k], v) : v; if (k === "__proto__") Object.defineProperty(o, k, { value: w, writable: true, enumerable: true, configurable: true }); else o[k] = w; } return o; }
  [Symbol.for("nodejs.util.inspect.custom")](d, o) { if (!this.#a.length) return "URLSearchParams {}"; return "URLSearchParams {\n" + [...new Set(this.#a.map(p => p[0]))].map(k => { const v = this.getAll(k); return "  " + JSON.stringify(k) + ": " + (v.length === 1 ? JSON.stringify(v[0]) : N.inspect(v)) + ",\n"; }).join("") + "}"; }
}
URLSearchParams.prototype[Symbol.iterator] = URLSearchParams.prototype.entries;
N.hide(URLSearchParams.prototype);
N.define(URLSearchParams.prototype, Symbol.toStringTag, { value: "URLSearchParams", configurable: true });
class URL {
  #u; #s;
  constructor(s, base) {
    if (!arguments.length) throw new TE("Not enough arguments");
    let b = null;
    if (base !== undefined) { b = parse(wtf(base), null); if (!b) throw bad(wtf(s), wtf(base)); }
    const u = parse(wtf(s), b);
    if (!u) throw bad(wtf(s), base === undefined ? undefined : wtf(base));
    this.#u = u;
  }
  static canParse(s, base) { const b = base === undefined ? null : parse(wtf(base), null); return (base === undefined || b !== null) && parse(wtf(s), b) !== null; }
  static parse(s, base) { return URL.canParse(s, base) ? new URL(s, base) : null; }
  static createObjectURL(blob) { return G.Bun && N.objectURL.make(blob); } static revokeObjectURL(url) { if (!arguments.length) throw N.coded(TypeError, "ERR_MISSING_ARGS", "The \"url\" argument must be specified"); G.Bun && N.objectURL.drop(url); }
  get href() { return href(this.#u); } set href(v) { const u = parse(wtf(v), null); if (!u) throw bad(wtf(v)); this.#u = u; this.#s?.load(u.query ?? ""); }
  get origin() { const p = this.#u.protocol; if (p === "blob:") { const u = parse(pathOf(this.#u), null); return u && /^https?:$/.test(u.protocol) ? new URL(href(u)).origin : "null"; } return p in SPECIAL && p !== "file:" ? p + "//" + this.host : "null"; }
  get protocol() { return this.#u.protocol; } set protocol(v) { const m = /^([a-z][a-z\d+.-]*)(:|$)/i.exec(clean(v)); if (!m) return; const p = m[1].toLowerCase() + ":", u = this.#u; if (p in SPECIAL !== u.protocol in SPECIAL || p === "file:" && (u.username || u.port) || u.protocol === "file:" && u.host === "") return; u.protocol = p; if (u.port === SPECIAL[p]) u.port = ""; }
  get username() { return this.#u.username; } set username(v) { if (this.#u.host) this.#u.username = pct(wtf(v), USER); } get password() { return this.#u.password; } set password(v) { if (this.#u.host) this.#u.password = pct(wtf(v), USER); }
  get host() { return (this.#u.host ?? "") + (this.#u.port ? ":" + this.#u.port : ""); } set host(v) { if (this.#u.opaque !== null) return; v = clean(v).split(/[\/?#\\]/)[0]; const m = /^(\[[^\]]*\]|[^:]*)(?::(\d*))?/.exec(v), h = host(m[1], this.#u.protocol in SPECIAL); if (h === null || h === "" && this.#u.protocol in SPECIAL) return; this.#u.host = h; if (m[2]) this.port = m[2]; }
  get hostname() { return this.#u.host ?? ""; } set hostname(v) { if (this.#u.opaque !== null) return; v = clean(v).split(/[\/?#\\]/)[0]; if (v[0] !== "[" && v.includes(":")) return; const h = host(v, this.#u.protocol in SPECIAL); if (h !== null && !(h === "" && this.#u.protocol in SPECIAL)) this.#u.host = h; }
  get port() { return this.#u.port; } set port(v) { v = clean(v); if (!this.#u.host || this.#u.protocol === "file:") return; if (v === "") { this.#u.port = ""; return; } const m = /^\d+/.exec(v); if (!m || +m[0] > 65535) return; const p = String(+m[0]); this.#u.port = p === SPECIAL[this.#u.protocol] ? "" : p; }
  get pathname() { return pathOf(this.#u); } set pathname(v) { const u = this.#u; if (u.opaque !== null) return; v = clean(v).replace(/[?#]/g, c => pct(c, PATH)); if (u.protocol in SPECIAL && !/^[\/\\]/.test(v) || v && v[0] !== "/" && !(u.protocol in SPECIAL)) v = "/" + v; const t = parse(u.protocol + "//h" + v, null); if (t) u.path = t.path; }
  get search() { return this.#u.query ? "?" + this.#u.query : ""; } set search(v) { v = clean(v); this.#u.query = v === "" ? null : pct(v.replace(/^\?/, ""), this.#u.protocol in SPECIAL ? SQUERY : QUERY); this.#s?.load(this.#u.query ?? ""); }
  get searchParams() { if (!this.#s) { this.#s = new URLSearchParams(this.#u.query ?? ""); this.#s.tie(t => { this.#u.query = t === "" ? null : t; }); } return this.#s; }
  get hash() { return this.#u.hash ? "#" + this.#u.hash : ""; } set hash(v) { v = clean(v); this.#u.hash = v === "" ? null : pct(v.replace(/^#/, ""), FRAG); }
  toString() { return this.href; } toJSON() { return this.href; }
  [Symbol.for("nodejs.util.inspect.custom")]() { const q = v => "'" + v + "'"; let o = "URL {\n"; for (const k of ["href", "origin", "protocol", "username", "password", "host", "hostname", "port", "pathname", "search"]) o += "  " + k + ": " + q(this[k]) + ",\n"; const p = [...this.searchParams].map(([k, v]) => q(k) + " => " + q(v)).join(", "); return o + "  searchParams: URLSearchParams {" + (p ? " " + p + " " : "") + "},\n  hash: " + q(this.hash) + "\n}"; }
}
const bad = (input, base) => { const e = new TE("Invalid URL"); e.code = "ERR_INVALID_URL"; e.input = input; if (base !== undefined) e.base = base; return e; };
N.hide(URL.prototype);
for (const k of ["href", "origin", "protocol", "username", "password", "host", "hostname", "port", "pathname", "search", "searchParams", "hash", "toString", "toJSON"]) N.define(URL.prototype, k, { enumerable: true });
N.define(URL.prototype, Symbol.toStringTag, { value: "URL", configurable: true });
N.define(G, "URL", { value: URL, writable: true, configurable: true }); N.define(G, "URLSearchParams", { value: URLSearchParams, writable: true, configurable: true });
const win = process.platform === "win32", coded = (E, c, m) => { return N.coded(E, c, m); };
const fileURLToPath = (u, o) => { const w = o?.windows ?? win; if (typeof u === "string") u = new URL(u); else if (!(u instanceof URL) && u?.href && u.protocol && u.auth === undefined && u.path === undefined && typeof u.pathname === "string") { if (u.protocol === "file:" && u.hostname !== "" && !w) throw coded(TE, "ERR_INVALID_FILE_URL_HOST", "File URL host must be \"localhost\" or empty on " + N.builtin("process").platform); u = new URL(u.href); } else if (!(u instanceof URL)) throw coded(TE, "ERR_INVALID_ARG_TYPE", "The \"path\" argument must be of type string or an instance of URL. Received " + N.received(u)); if (u.protocol !== "file:") throw coded(TE, "ERR_INVALID_URL_SCHEME", "The URL must be of scheme file"); if (/%2f/i.test(u.pathname) || w && /%5c/i.test(u.pathname)) throw coded(TE, "ERR_INVALID_FILE_URL_PATH", "File URL path must not include encoded " + (w ? "\\ or " : "") + "/ characters"); const p = unpct(u.pathname); if (w) { if (u.hostname) return "\\\\" + u.hostname + p.replace(/\//g, "\\"); return p.slice(1).replace(/\//g, "\\"); } if (u.hostname) throw coded(TE, "ERR_INVALID_FILE_URL_HOST", "File URL host must be \"localhost\" or empty on " + process.platform); return p; };
const pathToFileURL = (p, o) => { if (p instanceof String) p = String(p); if (typeof p !== "string") throw coded(TE, "ERR_INVALID_ARG_TYPE", "The \"path\" argument must be of type string. Received " + N.received(p)); const w = o?.windows ?? win, P = N.builtin("path")[w ? "win32" : "posix"]; let r = P.resolve(p); if (/[\/\\]$/.test(p) && !r.endsWith(P.sep)) r += P.sep; if (w) r = "/" + r.replace(/\\/g, "/"); return new URL("file://" + r.replace(/%/g, "%25").replace(/\\/g, "%5C").replace(/\n/g, "%0A").replace(/\r/g, "%0D").replace(/\t/g, "%09").replace(/\?/g, "%3F").replace(/#/g, "%23")); };
function Url() { for (const k of ["protocol", "slashes", "auth", "host", "port", "hostname", "hash", "search", "query", "pathname", "path", "href"]) this[k] = null; }
const legacy = (s, q, slashes) => {
  if (typeof s !== "string") throw coded(TE, "ERR_INVALID_ARG_TYPE", "The \"url\" argument must be of type string. Received " + N.received(s));
  const u = new Url(); let r = s.trim();
  let i = r.indexOf("#"); if (i >= 0) { u.hash = r.slice(i); r = r.slice(0, i); }
  i = r.indexOf("?"); if (i >= 0) { u.search = r.slice(i); u.query = r.slice(i + 1); r = r.slice(0, i); } else if (q) { u.search = ""; u.query = ""; }
  const m = /^([a-z][a-z\d+.-]*:)/i.exec(r); if (m) { u.protocol = m[1].toLowerCase(); r = r.slice(m[1].length); }
  if (r.startsWith("//") && (m || slashes || /^\/\/[^@\/]+@[^@\/]+/.test(r)) && u.protocol !== "javascript:") { u.slashes = true; r = r.slice(2); const e = r.search(/[\/\\]/); let a = e < 0 ? r : r.slice(0, e); r = e < 0 ? "" : r.slice(e); const at = a.lastIndexOf("@"); if (at >= 0) { u.auth = unpct(a.slice(0, at)); a = a.slice(at + 1); } const pm = /:(\d*)$/.exec(a); if (pm) { if (pm[1]) u.port = pm[1]; a = a.slice(0, pm.index); } u.hostname = a.replace(/^\[|\]$/g, "").toLowerCase(); u.host = a.toLowerCase() + (u.port ? ":" + u.port : ""); if (!r && u.protocol in SPECIAL) r = "/"; }
  u.pathname = r || null; if (q && typeof u.query === "string") u.query = N.builtin("querystring").parse(u.query);
  if (u.pathname || u.search) u.path = (u.pathname ?? "") + (u.search ?? "");
  u.href = format(u);
  return u;
};
const format = (o, opt) => { if (typeof o === "string") o = legacy(o); if (o instanceof URL) { const u = new URL(o.href); if (opt?.auth === false) { u.username = ""; u.password = ""; } if (opt?.fragment === false) u.hash = ""; if (opt?.search === false) u.search = ""; return u.href; } let p = o.protocol ?? "", h = ""; if (p && !p.endsWith(":")) p += ":"; if (o.host) h = (o.auth ? encodeURIComponent(o.auth).replace(/%3A/i, ":") + "@" : "") + o.host; else if (o.hostname) h = (o.auth ? encodeURIComponent(o.auth).replace(/%3A/i, ":") + "@" : "") + (o.hostname.includes(":") ? "[" + o.hostname + "]" : o.hostname) + (o.port ? ":" + o.port : ""); let s = o.search ?? (o.query && typeof o.query === "object" && Object.keys(o.query).length ? "?" + N.builtin("querystring").stringify(o.query) : ""), path = o.pathname ?? "", k = o.hash ?? ""; if (o.slashes || (!p || p in SPECIAL) && h) { h = "//" + h; if (path && path[0] !== "/") path = "/" + path; } if (k && k[0] !== "#") k = "#" + k; if (s && s[0] !== "?") s = "?" + s; return p + h + path.replace(/[?#]/g, encodeURIComponent) + s.replace("#", "%23") + k; };
Url.prototype.format = function () { return format(this); };
const resolve = (a, b) => { const u = new URL(b, new URL(a, "resolve://")); if (u.protocol === "resolve:") return u.pathname + u.search + u.hash; return u.toString(); };
return { URL, URLSearchParams, Url, parse: legacy, format, resolve, resolveObject: (a, b) => legacy(resolve(a, b)), fileURLToPath, fileURLToPathBuffer: u => Buffer.from(fileURLToPath(u)), pathToFileURL, domainToASCII: d => host(d, true) ?? "", domainToUnicode: d => wide(host(d, true) ?? ""), urlToHttpOptions: u => ({ protocol: u.protocol, hostname: u.hostname.replace(/^\[|\]$/g, ""), hash: u.hash, search: u.search, pathname: u.pathname, path: u.pathname + u.search, href: u.href, port: u.port === "" ? undefined : +u.port, auth: u.username || u.password ? unpct(u.username) + ":" + unpct(u.password) : undefined }) };
