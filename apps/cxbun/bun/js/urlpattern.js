// URLPattern, after Bun's src/runtime/webcore/URLPattern.rs and url_pattern/, which come from WebKit (Copyright (C) 2024 Apple Inc., BSD-2-Clause);
// https://urlpattern.spec.whatwg.org/
const U = undefined, TE = TypeError, { defineProperty: def } = Object, URL = N.builtin("url").URL, run = Function.prototype.call.bind(RegExp.prototype.exec), RX = RegExp;
const bad = (m, code) => { throw code ? N.coded(TE, code, m) : new TE(m); }, isObject = v => typeof v === "object" ? v !== null : typeof v === "function", most = () => N.synthetic();
const text = v => typeof v === "symbol" ? bad("Cannot convert a Symbol value to a string") : `${v}`.toWellFormed();
const fits = s => { if (s.length > most()) throw new RangeError("Out of memory"); return s; };
const KINDS = ["protocol", "username", "password", "hostname", "pathname", "port", "search", "hash"], SHOWN = ["protocol", "username", "password", "hostname", "port", "pathname", "search", "hash"];
const PORTS = { ftp: 21, file: U, http: 80, https: 443, ws: 80, wss: 443 }, isSpecial = p => Object.hasOwn(PORTS, p), portOf = p => isSpecial(p) ? PORTS[p] : U;

// ---- tokens: [kind, index, start, end] of a value
const OPEN = 0, CLOSE = 1, REGEXP = 2, NAME = 3, CHAR = 4, ESCAPED = 5, OTHER = 6, ASTERISK = 7, END = 8, INVALID = 9;
const starts = /^[\p{ID_Start}_$]$/u, goes = /^[\p{ID_Continue}_$\u200c\u200d]$/u, isName = (c, first) => c < "\x80" ? first ? /[A-Za-z_$]/.test(c) : /[A-Za-z0-9_$]/.test(c) : (first ? starts : goes).test(c);
const charAt = (s, i) => String.fromCodePoint(s.codePointAt(i));
const nameEnd = (s, start) => {
  let i = start;
  while (i < s.length) { const c = charAt(s, i); if (!isName(c, i === start)) break; i += c.length; }
  return i === start ? bad(`Name position ${start} is less than name start ${start}`) : i;
};
const ascii = (s, i) => s.charCodeAt(i) < 128 ? s[i] : bad("Current codepoint is not ascii");
const regexpEnd = (s, start) => {
  let depth = 1;
  for (let i = start; i < s.length; i++) {
    const last = i === s.length - 1, c = ascii(s, i);
    if (c === "?" && i === start) bad("Regex cannot start with modifier.");
    if (c === "\\") { if (last) bad("No character is provided after escape."); ascii(s, ++i); }
    else if (c === ")") { if (depth === 1) return i; depth--; }
    else if (c === "(") { if (last) bad("No closing token is provided by end of string."); if (s[i + 1] !== "?") bad("Required OtherModifier token is not provided in regex."); depth++; }
  }
  bad("Current open token does not have a corresponding close token.");
};
const tokenAt = (s, i) => {
  const c = charAt(s, i), next = i + c.length;
  switch (c) {
    case "*": return [ASTERISK, i, i, next];
    case "+": case "?": return [OTHER, i, i, next];
    case "{": return [OPEN, i, i, next];
    case "}": return [CLOSE, i, i, next];
    case "\\": return next === s.length ? bad("No character is provided after escape.") : [ESCAPED, i, next, next + charAt(s, next).length];
    case ":": return [NAME, i, next, nameEnd(s, next)];
    case "(": return [REGEXP, i, next, regexpEnd(s, next)];
  }
  return [CHAR, i, i, next];
};
const tokenize = (s, strict) => {
  const l = [], room = Math.floor(most() / 40), add = t => { if (l.length >= room) bad("URLPattern constructor: Failed to create URLPattern (from input string)"); l.push(t); };
  let i = 0;
  while (i < s.length) {
    let t;
    try { t = tokenAt(s, i); } catch (e) { if (strict || !(e instanceof TE)) throw e; t = [INVALID, i, i, i + 1]; }
    // unlike the spec, an empty group becomes a token too, and is accepted at the end of a pattern
    const empty = t[0] === REGEXP && t[2] === t[3];
    if (empty && !strict) { add([INVALID, i, i, i + 1]); t[1]++; }
    add(t);
    i = t[3] + (t[0] === REGEXP ? 1 : 0);
    if (empty && strict && i < s.length) bad("Regex length is zero.");
  }
  add([END, i, i, i]);
  return l;
};

// ---- what a component looks like in a URL
const dummy = () => new URL("https://w/"), parsed = (s, base) => { try { return new URL(s, base); } catch { return U; } };
const CANONICAL = {
  protocol: v => (parsed(fits(v + "://w/")) ?? bad("Invalid input to canonicalize a URL protocol string.")).protocol.slice(0, -1),
  username: v => { const u = dummy(); u.username = v; return u.username; },
  password: v => { const u = dummy(); u.password = v; return u.password; },
  hostname: v => {
    if (v[0] !== "[" && v.includes(":")) bad("Invalid input to canonicalize a URL host string.");
    for (const other of ["https://w/", "https://v/"]) { const u = new URL(other), was = u.hostname; u.hostname = v; if (u.hostname !== was) return u.hostname; }
    bad("Invalid input to canonicalize a URL host string.");
  },
  ipv6: v => /^[0-9a-fA-F[\]:]*$/.test(v) ? v.toLowerCase() : bad("Invalid input to canonicalize a URL IPv6 host string."),
  port: (v, standard) => {
    let port;
    for (const c of v) {
      if (c === "\t" || c === "\n" || c === "\r") continue;
      if (c >= "0" && c <= "9") { port = (port ?? 0) * 10 + +c; if (port > 65535) bad("Invalid input to canonicalize a URL port string."); } else if (port === U) bad("Invalid input to canonicalize a URL port string."); else break;
    }
    return port === U || port === standard ? "" : String(port);
  },
  pathname: v => { const u = dummy(); if (v[0] === "/") { u.pathname = fits(v); return u.pathname; } u.pathname = fits("/-" + v); return u.pathname.slice(2); },
  opaque: v => (parsed(fits("a:" + v)) ?? bad("Invalid input to canonicalize a URL opaque path string.")).pathname,
  search: v => { const u = dummy(); u.search = "?" + fits(v.replaceAll("#", "%23")); return u.search.slice(1); },
  hash: v => { const u = dummy(); u.hash = "#" + v; return u.hash.slice(1); },
};
const canonical = (encoding, v, standard) => v === "" ? "" : CANONICAL[encoding](v, standard);
const plain = s => s.replace(/(?:%[0-9a-fA-F]{2})+/g, m => { const b = new Uint8Array(m.length / 3); for (let i = 0; i < b.length; i++) b[i] = parseInt(m.slice(3 * i + 1, 3 * i + 3), 16); return N.decode(b, 0, 0, b.length); });
const partOf = (u, k) => k === "protocol" ? u.protocol.slice(0, -1) : k === "username" || k === "password" ? plain(u[k]) : k === "search" || k === "hash" ? u[k].slice(1) : u[k];

// ---- parts: { kind, value, modifier, name, prefix, suffix }
const TEXT = 0, GROUP = 1, SEGMENT = 2, ALL = 3;
const DEFAULT = { segment: "[^]+?", prefix: "" }, HOSTNAME = { segment: "[^\\.]+?", prefix: "" }, PATHNAME = { segment: "[^\\/]+?", prefix: "/" };
const escaped = s => s.replace(/[.+*?^${}()[\]|/\\]/g, "\\$&"), escapedPattern = s => s.replace(/[+*?:()\\{}]/g, "\\$&");
const parse = (s, encoding, o) => {
  const t = tokenize(s, true), parts = [], names = new Set(), value = k => s.slice(k[2], k[3]);
  let i = 0, pending = "";
  const take = kind => t[i]?.[0] === kind ? t[i++] : U;
  const wild = name => take(REGEXP) ?? (name ? U : take(ASTERISK));
  const modifier = () => { const m = take(OTHER); return m ? value(m) : take(ASTERISK) ? "*" : ""; };
  const chars = () => { let r = ""; for (let k; (k = take(CHAR) ?? take(ESCAPED));) r += value(k); return r; };
  const need = kind => { if (!take(kind)) bad("Null token was produced when consuming a required token."); };
  const fixed = (v, modifier) => { if (v !== "") parts.push({ kind: TEXT, value: canonical(encoding, v), modifier, name: "", prefix: "", suffix: "" }); };
  const flush = () => { const v = pending; pending = ""; fixed(v, ""); };
  const add = (prefix, name, group, suffix, modifier) => {
    if (!name && !group) { if (modifier === "") pending += prefix; else { flush(); fixed(prefix, modifier); } return; }
    flush();
    let kind = SEGMENT, v = "";
    if (group) if (group[0] === ASTERISK) kind = ALL; else { v = value(group); kind = v === o.segment ? SEGMENT : v === ".*" ? ALL : GROUP; }
    const n = name ? value(name) : "";
    if (n && names.has(n)) bad("Duplicate name token produced when adding to parser part list.");
    names.add(n);
    parts.push({ kind, value: v, modifier, name: n, prefix: canonical(encoding, prefix), suffix: canonical(encoding, suffix) });
  };
  while (i < t.length) {
    const c = take(CHAR), name = take(NAME), group = wild(name);
    if (name || group) {
      let prefix = c ? value(c) : "";
      if (c && prefix !== o.prefix) { pending += prefix; prefix = ""; }
      flush();
      add(prefix, name, group, "", modifier());
      continue;
    }
    const k = c ?? take(ESCAPED);
    if (k) { pending += value(k); continue; }
    if (take(OPEN)) {
      const prefix = chars(), name = take(NAME), group = wild(name), suffix = chars();
      need(CLOSE);
      add(prefix, name, group, suffix, modifier());
      continue;
    }
    flush();
    need(END);
  }
  return parts;
};
const regexpOf = (parts, o) => {
  let r = "^";
  for (const { kind, value, modifier: m, prefix, suffix } of parts) {
    if (kind === TEXT) { r += m === "" ? escaped(value) : "(?:" + escaped(value) + ")" + m; continue; }
    const x = kind === GROUP ? value : kind === SEGMENT ? o.segment : ".*", repeats = m === "*" || m === "+", a = escaped(prefix), b = escaped(suffix);
    if (a === "" && b === "") r += repeats ? "((?:" + x + ")" + m + ")" : "(" + x + ")" + m;
    else if (!repeats) r += "(?:" + a + "(" + x + ")" + b + ")" + m;
    else r += "(?:" + a + "((?:" + x + ")(?:" + b + a + "(?:" + x + "))*)" + b + ")" + (m === "*" ? "?" : "");
  }
  return fits(r + "$");
};
const grouped = (p, before, next, o) => {
  if (p.suffix !== "" || p.prefix !== "" && p.prefix !== o.prefix) return true;
  if (p.name !== "" && p.kind === SEGMENT && p.modifier === "" && next && next.prefix === "" && next.suffix === "" && (next.kind === TEXT ? next.value !== "" && isName(next.value[0], false) : next.name === "")) return true;
  return p.prefix === "" && o.prefix !== "" && before !== U && before.kind === TEXT && before.value.at(-1) === o.prefix;
};
const patternOf = (parts, o) => {
  let r = "";
  parts.forEach((p, i) => {
    const before = parts[i - 1], { kind, modifier: m, name, suffix } = p;
    if (kind === TEXT) { r += m === "" ? escapedPattern(p.value) : "{" + escapedPattern(p.value) + "}" + m; return; }
    const g = grouped(p, before, parts[i + 1], o);
    r += (g ? "{" : "") + escapedPattern(p.prefix) + (name ? ":" + name : "");
    if (kind === GROUP) r += "(" + p.value + ")";
    else if (kind === ALL) r += name === "" && (g || p.prefix !== "" || before === U || before.kind === TEXT || before.modifier !== "") ? "*" : "(.*)";
    else if (name === "") r += "(" + o.segment + ")";
    // the spec asks whether the suffix can continue a name; WebKit asks whether it can start one
    else if (suffix !== "" && isName(suffix[0], true)) r += "\\";
    r += escapedPattern(suffix) + (g ? "}" : "") + m;
  });
  return fits(r);
};
const compile = (s, encoding, o, ignoreCase) => {
  const parts = parse(s, encoding, o), source = regexpOf(parts, o);
  let re;
  try { re = new RX(source, ignoreCase ? "vi" : "v"); } catch (e) { if (!(e instanceof SyntaxError)) throw e; bad("Unable to create RegExp object regular expression from provided URLPattern string."); }
  return { pattern: patternOf(parts, o), re, names: parts.filter(p => p.kind !== TEXT).map(p => p.name), custom: parts.some(p => p.kind === GROUP) };
};
const exec = (re, s) => { re.lastIndex = 0; return run(re, s); };
const special = c => Object.keys(PORTS).some(p => exec(c.re, p) !== null);

// ---- a pattern as one text
const S_INIT = 0, S_PROTOCOL = 1, S_AUTHORITY = 2, S_USERNAME = 3, S_PASSWORD = 4, S_HOSTNAME = 5, S_PORT = 6, S_PATHNAME = 7, S_SEARCH = 8, S_HASH = 9, S_DONE = 10;
const KEPT = [U, "protocol", U, "username", "password", "hostname", "port", "pathname", "search", "hash"];
const split = s => {
  const t = tokenize(s, false), r = {};
  let state = S_INIT, start = 0, i = 0, step = 1, depth = 0, known = false, nested = 0;
  const has = (k, c) => t[k][3] - t[k][2] === 1 && s[t[k][2]] === c;
  const isCharAt = (k, c) => k < t.length && (t[k][0] === CHAR || t[k][0] === ESCAPED || t[k][0] === INVALID) && has(k, c), is = c => isCharAt(i, c);
  const query = () => is("?") || has(i, "?") && (i === 0 || ![NAME, REGEXP, CLOSE, ASTERISK].includes(t[i - 1][0]));
  const rewind = to => { i = start; step = 0; if (to !== U) { state = to; depth = 0; } };
  const here = () => s.slice(t[start][1], t[i][1]);
  const go = (to, skip) => {
    if (KEPT[state]) r[KEPT[state]] = here();
    if (state !== S_INIT && to !== S_DONE) {
      if (state < S_HOSTNAME && S_HOSTNAME < to) r.hostname ??= "";
      if (state < S_PATHNAME && S_PATHNAME < to) r.pathname ??= known ? "/" : "";
      if (state < S_SEARCH && S_SEARCH < to) r.search ??= "";
    }
    state = to; depth = 0;
    i += skip; start = i; step = 0;
  };
  const update = () => {
    switch (state) {
      case S_INIT: if (is(":")) rewind(S_PROTOCOL); return;
      case S_PROTOCOL: {
        if (!is(":")) return;
        let c;
        // unlike the spec, a `:` after what is no protocol pattern is passed over
        try { c = compile(here(), "protocol", DEFAULT); } catch (e) { if (e instanceof TE || e instanceof RangeError) return; throw e; }
        known = special(c);
        if (isCharAt(i + 1, "/") && isCharAt(i + 2, "/")) go(S_AUTHORITY, 3); else go(known ? S_AUTHORITY : S_PATHNAME, 1);
        return;
      }
      case S_AUTHORITY: if (is("@")) rewind(S_USERNAME); else if (is("/") || query() || is("#")) rewind(S_HOSTNAME); return;
      case S_USERNAME: if (is(":")) { go(S_PASSWORD, 1); return; } // falls through
      case S_PASSWORD: if (is("@")) go(S_HOSTNAME, 1); return;
      case S_HOSTNAME:
        if (is("[")) { depth++; return; }
        // unlike the spec, a `]` that closes nothing is passed over
        if (depth > 0 && is("]")) { depth--; return; }
        if (depth === 0 && is(":")) { go(S_PORT, 1); return; } // falls through
      case S_PORT: if (is("/")) { go(S_PATHNAME, 0); return; } // falls through
      case S_PATHNAME: if (query()) { go(S_SEARCH, 1); return; } // falls through
      case S_SEARCH: if (is("#")) go(S_HASH, 1);
    }
  };
  while (state !== S_DONE) {
    step = 1;
    const kind = t[i][0];
    if (kind === END) {
      if (state === S_INIT) { rewind(); if (is("#")) go(S_HASH, 1); else if (query()) go(S_SEARCH, 1); else go(S_PATHNAME, 0); }
      else if (state === S_AUTHORITY) rewind(S_HOSTNAME);
      else go(S_DONE, 0);
    } else if (kind === OPEN) nested++;
    else if (kind === CLOSE && nested > 0) { nested--; update(); }
    else if (nested === 0) update();
    i += step;
  }
  if (r.hostname !== U) r.port ??= "";
  return r;
};

// ---- what the constructor, `test` and `exec` are given
const initOf = v => { const r = {}; for (const k of ["baseURL", "hash", "hostname", "password", "pathname", "port", "protocol", "search", "username"]) { const x = v[k]; if (x !== U) r[k] = text(x); } return r; };
const inputOf = v => v === U || v === null ? U : isObject(v) ? initOf(v) : text(v);
const UNLESS = { protocol: [], hostname: ["protocol"], port: ["protocol", "hostname"], username: ["protocol", "hostname", "port"], pathname: ["protocol", "hostname", "port"], password: ["protocol", "hostname", "port", "username"], search: ["protocol", "hostname", "port", "pathname"], hash: ["protocol", "hostname", "port", "pathname", "search"] };
const process = (init, isPattern, r) => {
  let base;
  if (init.baseURL !== U) base = parsed(init.baseURL) ?? bad("Invalid baseURL.");
  const own = s => isPattern ? fits(escapedPattern(s)) : s;
  for (const k of KINDS) {
    let v = init[k];
    if (v === U) { if (base && !(isPattern && (k === "username" || k === "password")) && UNLESS[k].every(o => init[o] === U)) r[k] = own(partOf(base, k)); continue; }
    const encoding = k === "pathname" && r.protocol !== "" && !isSpecial(r.protocol) ? "opaque" : k;
    if (k === "pathname") {
      if (base && (base.pathname[0] === "/" || base.host !== "") && !(v[0] === "/" || isPattern && (v.startsWith("\\/") || v.startsWith("{/")))) { const p = own(base.pathname), at = p.lastIndexOf("/"); if (at >= 0) v = p.slice(0, at + 1) + v; }
    } else if (k === "protocol" ? v.endsWith(":") : false) v = v.slice(0, -1);
    else if (k === "search" && v[0] === "?" || k === "hash" && v[0] === "#") v = v.slice(1);
    r[k] = isPattern ? v : canonical(encoding, v, portOf(r.protocol));
  }
  return r;
};
const all = v => Object.fromEntries(KINDS.map(k => [k, v]));
const urlOf = (input, base) => {
  let u;
  if (typeof input === "string") { if (base === U) u = parsed(input); else { const b = parsed(base); u = b && parsed(input, b); } return u && Object.fromEntries(KINDS.map(k => [k, partOf(u, k)])); }
  if (base !== U) bad("Base URL string is provided with a URLPatternInit. If URLPatternInit is provided, please use URLPatternInit.baseURL property instead");
  const r = all("");
  try { return input ? process(input, false, r) : r; } catch (e) { if (e instanceof TE || e instanceof RangeError) return U; throw e; }
};
const match = (c, url) => { const r = {}; if (!url) return null; for (const k of KINDS) if ((r[k] = exec(c[k].re, url[k])) === null) return null; return r; };
const result = (c, s, m) => {
  const groups = {};
  let n = 0;
  // a named group inside a regular expression makes more groups than there are names
  for (let i = 1; i < m.length; i++) { const name = c.names[i - 1]; def(groups, name === U ? "" : name === "" ? String(n++) : name, { value: m[i], writable: true, enumerable: true, configurable: true }); }
  return { input: s, groups };
};

class URLPattern {
  #c;
  constructor(input, base, options) {
    const count = arguments.length;
    input = count < 3 && (base === U || base === null || isObject(base)) ? (options = base, base = U, inputOf(input)) : (input = inputOf(input), base = text(base), input);
    let ignoreCase = false;
    if (options !== U && options !== null) { if (!isObject(options)) bad("Type error"); ignoreCase = !!options.ignoreCase; }
    let init;
    if (typeof input === "string") {
      init = split(input);
      if (base === U && !init.protocol) bad("Relative constructor string must have additional baseURL argument.");
      if (base !== U) init.baseURL = base;
    } else { if (base !== U) bad("Constructor with a URLPatternInit should have a null baseURL argument."); init = input ?? {}; }
    const t = process(init, true, all("*")), c = {};
    if (/^\+?\d+$/.test(t.port) && +t.port <= 65535 && portOf(t.protocol) === +t.port) t.port = "";
    for (const k of ["protocol", "username", "password"]) c[k] = compile(t[k], k, DEFAULT);
    c.hostname = compile(t.hostname, t.hostname.length >= 2 && /^(?:\[|\{\[|\\\[)/.test(t.hostname) ? "ipv6" : "hostname", HOSTNAME);
    c.port = compile(t.port, "port", DEFAULT);
    c.pathname = special(c.protocol) ? compile(t.pathname, "pathname", PATHNAME, ignoreCase) : compile(t.pathname, "opaque", DEFAULT, ignoreCase);
    c.search = compile(t.search, "search", DEFAULT, ignoreCase);
    c.hash = compile(t.hash, "hash", DEFAULT, ignoreCase);
    this.#c = c;
  }
  static of(o, name, getter) { return isObject(o) && #c in o ? o.#c : bad(getter ? `The URLPattern.${name} getter can only be used on instances of URLPattern` : `Can only call URLPattern.${name} on instances of URLPattern`, getter ? U : "ERR_INVALID_THIS"); }
  test(input, baseURL) { const c = of(this, "test"); input = inputOf(input); return match(c, urlOf(input, baseURL === U ? U : text(baseURL))) !== null; }
  exec(input, baseURL) {
    const c = of(this, "exec"), i = inputOf(input), base = baseURL === U ? U : text(baseURL), url = urlOf(i, base), m = match(c, url);
    if (!m) return null;
    const r = { inputs: base === U ? [i ?? {}] : [i, base] };
    for (const k of SHOWN) r[k] = result(c[k], url[k], m[k]);
    return r;
  }
}
const of = URLPattern.of;
delete URLPattern.of;
const P = URLPattern.prototype;
const { test, exec: execOf } = Object.getOwnPropertyDescriptors(P);
delete P.test; delete P.exec;
for (const k of SHOWN) def(P, k, { get: { get [k]() { return of(this, k, true)[k].pattern; } }.__lookupGetter__(k), set: U, enumerable: true, configurable: true });
def(P, "hasRegExpGroups", { get: { get hasRegExpGroups() { const c = of(this, "hasRegExpGroups", true); return KINDS.some(k => c[k].custom); } }.__lookupGetter__("hasRegExpGroups"), set: U, enumerable: true, configurable: true });
def(P, "test", { ...test, enumerable: true }); def(P, "exec", { ...execOf, enumerable: true });
def(P.test, "length", { value: 0, configurable: true }); def(P.exec, "length", { value: 0, configurable: true }); def(URLPattern, "length", { value: 0, configurable: true });
def(P, Symbol.toStringTag, { value: "URLPattern", configurable: true });
N.shown.add(URLPattern);
return { URLPattern };
