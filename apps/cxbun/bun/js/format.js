// Bun.YAML, TOML, JSON5, JSONC, JSONL, XML, markdown and color. The readers are natives (bun/jsfmt.cx); the
// writers follow src/runtime/api/YAMLObject.rs and JSON5Object.rs of Bun.
const F = N.fmt, TE = TypeError, MORE = RangeError;
const source = v => typeof v === "string" ? v : v !== null && typeof v === "object" && (N.cls(v) >= 19 && N.cls(v) <= 21) ? (v = N.bytesOf(v), N.decode(v, 0, 0, v.length)) : String(v);
const none = v => v === undefined || typeof v === "symbol" || typeof v === "function";
const bare = v => typeof v === "object" && v !== null && N.cls(v) >= 4 && N.cls(v) <= 6 ? (N.cls(v) === 5 ? Number(v) : N.cls(v) === 6 ? String(v) : N.prim(v)) : v;
const gapOf = s => { s = bare(s); if (typeof s === "number") return s >= 1 ? " ".repeat(Math.min(10, Math.trunc(s))) : null; return typeof s === "string" && s ? s.slice(0, 10) : null; };
const keysOf = o => Object.keys(o);

// ---- YAML
const YESC = { 0: "\\0", 7: "\\a", 8: "\\b", 9: "\\t", 10: "\\n", 11: "\\v", 12: "\\f", 13: "\\r", 27: "\\e", 34: "\\\"", 92: "\\\\", 0x85: "\\N", 0xa0: "\\_", 0x2028: "\\L", 0x2029: "\\P" };
const yquote = s => { let o = "\""; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); o += YESC[c] ?? (c < 32 || c === 127 ? "\\x" + c.toString(16).padStart(2, "0") : s[i]); } return o + "\""; };
const WORDS = new Set("true True TRUE false False FALSE yes Yes YES no No NO on On ON off Off OFF n N y Y null Null NULL ~ .inf .Inf .INF .nan .NaN .NAN".split(" "));
const isNumber = s => {
  let i = 0, base = 10, dot = false, exp = false, minus = false;
  if (s[0] === "+" || s[0] === "-") { i = 1; if (s.length === 1) return false; if (/^\.(inf|Inf|INF)/.test(s.slice(1))) return true; }
  if (s[i] === "0" && i + 1 < s.length) { if (/[xX]/.test(s[i + 1])) { base = 16; i += 2; } else if (/[oO]/.test(s[i + 1])) { base = 8; i += 2; } if (i >= s.length) return false; }
  for (; i < s.length; i++) {
    const c = s[i];
    if (c >= "0" && c <= "9") continue;
    if (c === "e" || c === "E") { if (base === 10) { if (exp) return false; exp = true; } } else if (/[a-dfA-DF]/.test(c)) { if (base !== 16) return false; }
    else if (c === ".") { if (dot || base !== 10) return false; dot = true; } else if (c === "+") { if (base === 16) return false; } else if (c === "-") { if (minus) return false; minus = true; } else return false;
  }
  return true;
};
const quoted = s => s === "" || /[ \t\n\r:]$/.test(s) || /^[&*?|\-<>!%@:,[\]{}#'"` \t\n\r\ufeff]/.test(s) || WORDS.has(s) || /[{}[\],#`'"\x00-\x1f\x7f\x85\xa0\u2028\u2029]|:[ \t\n\r]|(?:---|\.\.\.)(?:$|[ \t\r\n[\]{},])/.test(s) || /^[0-9.+]/.test(s) && isNumber(s);
const ytext = s => quoted(s) ? yquote(s) : s;
const anchorable = s => /^[0-9A-Za-z\-._]+$/.test(s) && !/^(value|item|root)[0-9]+$/.test(s);
const yaml = (value, replacer, space) => {
  if (none(value)) return undefined;
  if (replacer != null) throw new Error("YAML.stringify does not support the replacer argument");
  const gap = gapOf(space), known = new Map(), names = new Map([["root", 0]]);
  let items = 0, indent = 0, offset = 0, deep = 0, o = "";
  const big = () => { throw new Error("YAML.stringify cannot serialize BigInt"); };
  const look = (v, name) => {
    v = bare(v);
    if (typeof v === "bigint") big();
    if (v === null || typeof v !== "object") return;
    if (++deep > 20000) throw new MORE("Maximum call stack size exceeded.");
    const k = known.get(v);
    if (k) {
      deep--;
      if (k.used) return;
      k.used = true;
      if (k.name === 0) k.text = "root";
      else if (k.name === 1) k.text = "item" + items++;
      else { const ok = anchorable(k.name[0]), w = ok ? k.name[0] : "value", n = names.has(w) ? names.get(w) + 1 : 0; names.set(w, n); k.text = ok ? w + (n || "") : "value" + n; }
      return;
    }
    known.set(v, { used: false, shown: false, name });
    if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) if (!none(v[i])) look(v[i], 1); }
    else for (const q of keysOf(v)) { const w = v[q]; if (!none(w)) look(w, [q]); }
    deep--;
  };
  const line = () => { if (gap !== null) o += "\n" + gap.repeat(indent) + " ".repeat(offset); };
  const put = (v, after) => {
    v = bare(v);
    if (v === null || typeof v !== "object") {
      if (after) o += " ";
      if (typeof v === "number") o += v === Infinity ? ".inf" : v === -Infinity ? "-.inf" : v !== v ? ".nan" : Object.is(v, -0) ? "-0" : v;
      else if (typeof v === "bigint") big(); else o += typeof v === "string" ? ytext(v) : String(v);
      return;
    }
    const k = known.get(v);
    if (k?.used) {
      if (after) { after = false; line(); }
      o += (k.shown ? "*" : "&") + k.text;
      if (k.shown) return;
      k.shown = true;
      if (gap === null) o += " "; else line();
    }
    const list = Array.isArray(v), ks = list ? null : keysOf(v), n = list ? v.length : ks.length;
    if (!n) { o += (after ? " " : "") + (list ? "[]" : "{}"); return; }
    let first = true;
    if (gap === null) o += list ? "[" : "{";
    for (let i = 0; i < n; i++) {
      const w = v[list ? i : ks[i]];
      if (none(w)) continue;
      if (gap === null) { if (!first) o += ","; first = false; if (!list) o += ytext(ks[i]) + ": "; put(w, false); continue; }
      if (!first || after) line();
      first = false;
      if (list) { o += "- "; offset += 2; put(w, false); offset -= 2; } else { o += ytext(ks[i]) + ":"; indent++; put(w, true); indent--; }
    }
    if (gap === null) o += list ? "]" : "}"; else if (first) o += (after ? " " : "") + (list ? "[]" : "{}");
  };
  look(value, 0);
  put(value, false);
  return o;
};

// ---- JSON5
const JESC = { 0: "\\0", 8: "\\b", 9: "\\t", 10: "\\n", 11: "\\v", 12: "\\f", 13: "\\r", 39: "\\'", 92: "\\\\", 0x2028: "\\u2028", 0x2029: "\\u2029" };
const jquote = s => { let o = "'"; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); o += JESC[c] ?? (c < 32 || c === 127 ? "\\x" + c.toString(16).padStart(2, "0") : s[i]); } return o + "'"; };
const json5 = (value, replacer, space) => {
  if (none(value)) return undefined;
  if (replacer != null) throw new Error("JSON5.stringify does not support the replacer argument");
  const gap = gapOf(space), open = new Set();
  const put = (v, pad) => {
    v = bare(v);
    if (v === null) return "null";
    if (typeof v === "string") return jquote(v);
    if (typeof v === "bigint") throw new Error("JSON5.stringify cannot serialize BigInt");
    if (typeof v !== "object") return Object.is(v, -0) ? "-0" : String(v);
    if (open.has(v)) throw new Error("Converting circular structure to JSON5");
    if (open.size > 20000) throw new MORE("Maximum call stack size exceeded.");
    open.add(v);
    const list = Array.isArray(v), a = [], in_ = gap === null ? "" : pad + gap;
    if (list) for (let i = 0; i < v.length; i++) a.push(none(v[i]) ? "null" : put(v[i], in_));
    else for (const k of keysOf(v)) { const w = v[k]; if (!none(w)) a.push((/^[A-Za-z$_\x80-\uffff][\w$\x80-\uffff]*$/.test(k) && !/[\xa0-\xa9\xab-\xb4\xb6-\xb9\xbb-\xbf\xd7\xf7\u2000-\u200b\u2010-\u206f\u3000\ufeff]/.test(k) ? k : jquote(k)) + (gap === null ? ":" : ": ") + put(w, in_)); }
    open.delete(v);
    const [x, y] = list ? "[]" : "{}";
    return !a.length ? x + y : gap === null ? x + a.join(",") + y : x + "\n" + a.map(s => in_ + s + ",").join("\n") + "\n" + pad + y;
  };
  return put(value, "");
};

// ---- TOML
const tquote = s => { let o = '"'; for (const c of s) { const n = c.codePointAt(0); o += n === 8 ? "\\b" : n === 9 ? "\\t" : n === 10 ? "\\n" : n === 12 ? "\\f" : n === 13 ? "\\r" : n === 34 ? "\\\"" : n === 92 ? "\\\\" : n < 32 || n === 127 ? "\\u00" + n.toString(16).padStart(2, "0") : n >= 0xd800 && n < 0xe000 ? "\ufffd" : c; } return o + '"'; };
const tkey = k => /^[A-Za-z0-9_-]+$/.test(k) ? k : tquote(k);
const moment = v => typeof v === "object" && v !== null && times.has(v.constructor);
const toml = (value, replacer) => {
  if (none(value)) return undefined;
  if (replacer != null) throw new Error("TOML.stringify does not support the replacer argument");
  value = bare(value);
  const plain = v => typeof v === "object" && v !== null && !Array.isArray(v) && N.cls(v) !== 8 && !moment(v);
  if (!plain(value)) throw new Error("TOML.stringify expects an object at the top level (a TOML document is a table)");
  const open = new Set();
  let o = "", wrote = false;
  const enter = v => { if (open.has(v)) throw new Error("Converting circular structure to TOML"); if (open.size > 20000) throw new MORE("Maximum call stack size exceeded."); open.add(v); };
  const noNull = k => { throw new Error("TOML cannot represent null (key '" + k + "'); remove the key or use a sentinel value"); };
  const layout = v => { if (none(v)) return 0; if (Array.isArray(v)) return v.length && v.every(x => plain(bare(x))) && Object.keys(v).length === v.length ? 3 : 1; return plain(v) ? 2 : 1; };
  const inline = v => {
    if (typeof v === "boolean") return String(v);
    if (typeof v === "number") return v !== v ? "nan" : v === Infinity ? "inf" : v === -Infinity ? "-inf" : Object.is(v, -0) ? "-0.0" : String(v) + (Number.isInteger(v) && Math.abs(v) > Number.MAX_SAFE_INTEGER && Math.abs(v) < 1e21 ? ".0" : "");
    if (typeof v === "bigint") throw new Error("TOML.stringify cannot serialize BigInt");
    if (typeof v === "string") return tquote(v);
    if (N.cls(v) === 8) {
      if (isNaN(v)) throw new Error("TOML.stringify cannot serialize an invalid Date");
      const t = Date.prototype.toISOString.call(v);
      if (!/^\d/.test(t)) throw new Error("TOML.stringify cannot serialize a Date outside years 0000-9999");
      return t.replace(/\.?0*Z$/, "Z");
    }
    if (moment(v)) return String(v);
    enter(v);
    let r;
    if (Array.isArray(v)) { const a = []; for (let i = 0; i < v.length; i++) { const x = bare(v[i]); if (x === null || none(x)) throw new Error("TOML cannot represent " + (x === null ? "null" : x === undefined ? "undefined" : typeof x === "symbol" ? "a symbol" : "a function") + " in an array"); a.push(inline(x)); } r = "[" + a.join(", ") + "]"; }
    else { const a = []; for (const k of keysOf(v)) { const x = bare(v[k]); if (none(x)) continue; if (x === null) noNull(k); a.push(tkey(k) + " = " + inline(x)); } r = a.length ? "{ " + a.join(", ") + " }" : "{}"; }
    open.delete(v);
    return r;
  };
  const head = (path, list) => { o += (wrote ? "\n" : "") + (list ? "[[" : "[") + path.map(tkey).join(".") + (list ? "]]\n" : "]\n"); wrote = true; };
  const body = (v, path, pending) => {
    for (const k of keysOf(v)) { const x = bare(v[k]); if (x === null) noNull(k); if (layout(x) !== 1) continue; if (pending) { pending = false; head(path, false); } o += tkey(k) + " = " + inline(x) + "\n"; wrote = true; }
    for (const k of keysOf(v)) {
      const x = bare(v[k]), how = layout(x);
      if (how < 2) continue;
      pending = false;
      enter(x);
      if (how === 2) body(x, [...path, k], true); else for (let y of x) { y = bare(y); enter(y); head([...path, k], true); body(y, [...path, k], false); open.delete(y); }
      open.delete(x);
    }
    if (pending) head(path, false);
  };
  enter(value);
  body(value, [], false);
  return o;
};

// ---- XML
const isChar = n => n === 9 || n === 10 || n === 13 || n >= 32 && n < 0xd800 || n >= 0xe000 && n < 0xfffe || n >= 0x10000;
const XSTART = /^[:A-Z_a-z\xC0-\xD6\xD8-\xF6\xF8-\u02FF\u0370-\u037D\u037F-\u1FFF\u200C\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD\u{10000}-\u{EFFFF}]/u, XNAME = /^[-.0-9\xB7\u0300-\u036F\u203F\u2040:A-Z_a-z\xC0-\xD6\xD8-\xF6\xF8-\u02FF\u0370-\u037D\u037F-\u1FFF\u200C\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD\u{10000}-\u{EFFFF}]+$/u;
const xml = (value, replacer, space) => {
  const bad = s => { throw new Error("XML.stringify" + s); };
  if (none(value)) return undefined;
  if (replacer != null) bad(" does not support the replacer argument");
  const root = bare(value);
  if (root === null || typeof root !== "object" || Array.isArray(root)) bad(" expects an object: a { name, attributes, children } node or an object with a single root element key");
  const gap = gapOf(space), open = new Set();
  if (gap !== null && /[^ \t\n\r]/.test(gap)) bad(": a 'space' string can only contain XML whitespace (space, tab, newline, carriage return)");
  let o = "", indent = 0;
  const unit = n => bad(": XML cannot represent the character U+" + n.toString(16).toUpperCase().padStart(4, "0"));
  const enter = v => { if (open.has(v)) throw new Error("Converting circular structure to XML"); if (open.size > 20000) throw new MORE("Maximum call stack size exceeded."); open.add(v); };
  const line = () => { if (gap !== null) o += "\n" + gap.repeat(indent); };
  const name = (s, what) => { if (!XSTART.test(s) || !XNAME.test(s)) bad(": '" + s + "' is not a valid XML " + what + " name"); return s; };
  const esc = (s, attr) => { let r = ""; for (const c of s) { const n = c.codePointAt(0); r += n === 38 ? "&amp;" : n === 60 ? "&lt;" : n === 62 ? "&gt;" : n === 13 ? "&#xD;" : attr && n === 34 ? "&quot;" : attr && n === 9 ? "&#x9;" : attr && n === 10 ? "&#xA;" : isChar(n) ? c : unit(n); } return r; };
  const scalar = (v, what) => {    // undefined: nothing, null: empty
    v = bare(v);
    if (none(v)) return undefined;
    if (v === null) return null;
    if (typeof v !== "object") return String(v);
    if (N.cls(v) === 8) { if (isNaN(v)) bad(" cannot serialize an invalid Date"); return Date.prototype.toISOString.call(v); }
    bad(": " + what + " must be a string, number, boolean, bigint, Date, or null");
  };
  const attribute = (k, s) => { name(k, "attribute"); o += " " + k + '="' + esc(s, true) + '"'; };
  const tree = v => typeof v === "object" && v !== null && !Array.isArray(v) && N.cls(v) !== 8;
  const markup = v => {
    const c = v.comment, t = v.target;
    if (c !== undefined) {
      if (t !== undefined) bad(": a child with both 'comment' and 'target' is neither a comment nor a processing instruction");
      if (typeof c !== "string") bad(": a comment node's 'comment' must be a string");
      for (const x of c) if (!isChar(x.codePointAt(0))) unit(x.codePointAt(0));
      if (/--|-$/.test(c)) bad(": a comment cannot contain '--' or end with '-'");
      o += "<!--" + c + "-->";
      return true;
    }
    if (t === undefined) return false;
    if (typeof t !== "string") bad(": a processing instruction's 'target' must be a string");
    name(t, "processing instruction target");
    if (/^xml$/i.test(t)) bad(": 'xml' is reserved and cannot be a processing instruction target");
    o += "<?" + t;
    const d = v.data;
    if (d != null) { if (typeof d !== "string") bad(": a processing instruction's 'data' must be a string"); for (const x of d) if (!isChar(x.codePointAt(0))) unit(x.codePointAt(0)); if (d.includes("?>")) bad(": processing instruction data cannot contain '?>'"); if (d) o += " " + d; }
    o += "?>";
    return true;
  };
  const node = (v, n) => {
    enter(v);
    if (typeof n !== "string") bad(": element children must be strings, { name, attributes, children } elements, { comment } or { target, data }");
    name(n, "element");
    o += "<" + n;
    const at = v.attributes;
    if (at != null) { if (typeof at !== "object" || Array.isArray(at)) bad(": a node's attributes must be an object"); for (const k of keysOf(at)) { const s = scalar(at[k], "an attribute value"); if (s != null) attribute(k, s); } }
    let ch = v.children;
    if (ch != null && !Array.isArray(ch)) bad(": a node's children must be an array");
    ch = (ch ?? []).map(bare).filter(c => c !== null && !none(c));
    if (!ch.length) o += "/>";
    else {
      o += ">";
      const pretty = gap !== null && ch.every(tree);
      if (pretty) indent++;
      for (const c of ch) {
        if (pretty) line();
        if (tree(c)) { const m = c.name; if (m !== undefined || !markup(c)) node(c, m); } else if (Array.isArray(c)) bad(": a node's children cannot contain arrays"); else o += esc(scalar(c, "a text child"), false);
      }
      if (pretty) { indent--; line(); }
      o += "</" + n + ">";
    }
    open.delete(v);
  };
  const shows = v => { v = bare(v); return !none(v) && (!Array.isArray(v) || v.some(x => !none(bare(x)))); };
  const element = (n, v, apart) => {
    v = bare(v);
    if (v === null || typeof v !== "object" || N.cls(v) === 8) { name(n, "element"); const s = scalar(v, "element content"); if (s !== undefined) o += s === null || s === "" ? "<" + n + "/>" : "<" + n + ">" + esc(s, false) + "</" + n + ">"; return; }
    enter(v);
    if (Array.isArray(v)) {
      let first = true;
      for (let x of v) { x = bare(x); if (none(x)) continue; if (Array.isArray(x)) bad(": nested arrays cannot be represented (element '" + n + "')"); if (!first && apart) line(); first = false; element(n, x, apart); }
    } else {
      name(n, "element");
      o += "<" + n;
      let inside = false, text = false;
      for (const k of keysOf(v)) {
        const x = v[k];
        if (none(x)) continue;
        if (k[0] === "@") { const s = scalar(x, "an attribute value"); if (s != null) attribute(k.slice(1), s); }
        else if (k === "#text") { if (scalar(x, "#text")) text = true; } else if (k[0] === "#") bad(": unknown key '" + k + "' (keys starting with '#' are reserved; text content is \"#text\")"); else if (shows(x)) inside = true;
      }
      if (!inside && !text) o += "/>";
      else {
        o += ">";
        const pretty = gap !== null && !text;
        if (pretty) indent++;
        for (const k of keysOf(v)) { const x = v[k]; if (none(x) || k[0] === "@") continue; if (k === "#text") { const s = scalar(x, "#text"); if (s) o += esc(s, false); continue; } if (!shows(x)) continue; if (pretty) line(); element(k, x, pretty); }
        if (pretty) { indent--; line(); }
        o += "</" + n + ">";
      }
    }
    open.delete(v);
  };
  if (typeof root.name === "string" && (root.children !== undefined || root.attributes !== undefined || Object.hasOwn(root, "children") || Object.hasOwn(root, "attributes"))) { node(root, root.name); return o; }
  let top;
  enter(root);
  for (const k of keysOf(root)) {
    const v = bare(root[k]);
    if (none(v)) continue;
    if (/^[@#]/.test(k)) bad(": the top-level object is the document, so it can only contain the root element (found '" + k + "')");
    if (top) bad(": an XML document has exactly one root element, but the top-level object has more than one key");
    if (Array.isArray(v)) bad(": the root element '" + k + "' cannot be an array (an XML document has exactly one root element)");
    top = [k, v];
  }
  if (!top) bad(": the top-level object must have one key naming the root element");
  element(top[0], top[1], false);
  return o;
};

const times = new Set();
class Moment { #t; constructor(t) { this.#t = t; } toString() { return this.#t; } toJSON() { return this.#t; } }
const made = {};
for (const k of ["Instant", "PlainDateTime", "PlainDate", "PlainTime"]) { made[k] = { [k]: class extends Moment {} }[k]; N.define(made[k].prototype, Symbol.toStringTag, { value: "Temporal." + k, configurable: true }); times.add(made[k]); }
const time = (kind, text) => new made[kind](text);
const notYet = w => { throw new Error(w + " is not in cxbun yet"); };
const YAML = { parse(s) { return F.yaml(source(s)); }, stringify(v, r, s) { return yaml(v, r, s); } };
const TOML = { parse(s) { return F.toml(source(s), time); }, stringify(v, r) { return toml(v, r); } };
const JSON5 = { parse(s) { return F.json5(source(s)); }, stringify(v, r, s) { return json5(v, r, s); } };
const JSONC = { parse(s) { return F.jsonc(source(s)); } };
// the values of V from START to END, in characters of a string or bytes of a buffer: [values, read, 0 all read | 1 ends within a value | 2 wrong]
const lines = (who, v, start, end) => {
  if (v === undefined || v === null) throw new TE("JSONL." + who + " requires a string argument");
  const c = typeof v === "object" ? N.cls(v) : 0, bytes = c === 20 || c === 19 && !v.detached;
  if (bytes) { if (v.buffer?.detached) throw new TE("ArrayBuffer is detached"); v = N.bytesOf(v); } else v = `${v}`;
  const clip = (x, or) => typeof x === "number" && x >= 0 ? Math.min(Math.trunc(x), v.length) : or;
  end = clip(end, v.length); start = Math.min(clip(start, 0), end);
  if (bytes && start === 0 && end > 2 && v[0] === 0xef && v[1] === 0xbb && v[2] === 0xbf) start = 3;
  const s = bytes ? N.decode(v, 0, start, end) : start === 0 && end === v.length ? v : v.slice(start, end), r = N.jsonLines(s, bytes);
  r[1] = start + (bytes ? N.utf8Length(s.slice(0, r[1])) : r[1]);
  return r;
};
const badLine = () => new SyntaxError("Failed to parse JSONL");
const JSONL = {
  parse(s) { const r = lines("parse", s); if (r[2] === 2 && !r[0].length) throw badLine(); return r[0]; },
  parseChunk(s) { const [values, read, how] = lines("parseChunk", s, arguments[1], arguments[2]); return { values, read, done: how === 0, error: how === 2 ? badLine() : null }; },
};
N.define(JSONL, Symbol.toStringTag, { value: "JSONL", configurable: true });
const xmlCompact = o => { if (o === undefined || o === null) return true; if (typeof o !== "object") throw new TE("XML.parse options must be an object"); return o.compact !== false; };
const XML = { parse(s, o) { return F.xml(typeof s === "object" && s !== null && N.cls(s) >= 19 && N.cls(s) <= 21 ? N.bytesOf(s) : String(s), xmlCompact(o), typeof s === "string"); }, stringify(v, r, s) { return xml(v, r, s); } };

// ---- Markdown: the options as the bits of bun/md.cx
const snake = k => k.replace(/[A-Z]/g, c => "_" + c.toLowerCase()), given = (o, k) => o[k] !== undefined ? o[k] : o[snake(k)];
const noText = () => N.coded(TE, "ERR_INVALID_ARG_TYPE", "Expected a string or buffer to render");
const input = v => { if (typeof v === "string") return v; if (v instanceof String) return String(v); if (v === null || typeof v !== "object" || !(N.cls(v) >= 19 && N.cls(v) <= 21)) throw noText(); return source(v); };
const mdFlags = o => {
  let f = 7;
  if (o === undefined || o === null) return f;
  if (typeof o !== "object" && typeof o !== "function") return f;
  const a = o.autolinks, h = o.headings, obj = x => x !== null && typeof x === "object";
  for (const k of Object.keys(MD)) { const v = given(o, k); if (v !== undefined) f = v ? f | MD[k] : f & ~MD[k]; }
  if (a === true) f |= 56; else if (obj(a)) f |= (a.url ? 8 : 0) | (a.www ? 16 : 0) | (a.email ? 32 : 0);
  if (h === true) f |= 192; else if (obj(h)) f |= (h.ids ? 64 : 0) | (h.autolink ? 128 : 0);
  return f;
};
const MD = { tables: 1, strikethrough: 2, tasklists: 4, wikiLinks: 256, permissiveAtxHeaders: 512, noIndentedCodeBlocks: 1024, noHtmlBlocks: 2048, noHtmlSpans: 4096, tagFilter: 8192 };
// a terminal says in COLORFGBG which colours it has; 7 and 15 are white
const light = () => { const m = /(?:^|;)\+?0*(\d+)$/.exec(G.process.env.COLORFGBG ?? ""); return m !== null && (m[1] === "7" || m[1] === "15"); };
// `bun FILE.md`
N.mdLimit = n => F.mdlimit(n);
N.mdFile = file => {
  const P = G.process, env = P.env, tty = !!P.stdout.isTTY, fs = N.builtin("fs"), path = N.builtin("path");
  let s;
  try { s = N.readText(file); } catch (e) { P.stderr.write("error: " + (e?.message ?? e) + "\n"); P.exitCode = 1; return; }
  const colors = env.FORCE_COLOR !== undefined && env.FORCE_COLOR !== "0" && env.FORCE_COLOR !== "false" || (/^(?:0|false|no|)$/.test(env.NO_COLOR ?? "") && tty);
  const columns = /^\+?\d+$/.test(env.COLUMNS ?? "") && +env.COLUMNS > 0 && +env.COLUMNS < 65536 ? +env.COLUMNS : P.stdout.columns || 80;
  const term = env.TERM ?? "", dumb = term.toLowerCase() === "dumb";
  const kitty = colors && tty && !dumb && (env.KITTY_WINDOW_ID !== undefined || env.GHOSTTY_RESOURCES_DIR !== undefined || /kitty|ghostty/.test(term) || /^(?:wezterm|ghostty)$/i.test(env.TERM_PROGRAM ?? ""));
  const show = remote => P.stdout.write(F.mdansi(s, columns, colors | (colors && tty) << 1 | kitty << 2 | light() << 3, path.dirname(path.resolve(file)), remote));
  const far = new Set();
  if (kitty && s.includes("![")) for (const m of s.matchAll(/!\[[^\]]*\]\(\s*<?(https?:\/\/[^\s>)]+)/g)) far.add(m[1]);
  if (!far.size) { show(); return; }
  // kitty reads files: what is elsewhere is loaded first, and stays, since nobody says when it has been read
  Promise.all([...far].map(async u => {
    try {
      const r = await G.fetch(u), b = r.status === 200 ? new Uint8Array(await r.arrayBuffer()) : undefined;
      if (!b?.length) return [];
      const f = path.join(N.builtin("os").tmpdir(), "bun-md-" + Math.random().toString(16).slice(2) + (/\.(?:png|jpe?g|gif|webp)$/.exec(u)?.[0].replace("jpeg", "jpg") ?? ".bin"));
      fs.writeFileSync(f, b, { flag: "wx", mode: 0o600 });
      return [u, f];
    } catch { return []; }
  })).then(l => show(l.flat()));
};
const markdown = {
  html(s) { return F.md(input(s), mdFlags(arguments[1])); },
  ansi(s, t) {
    s = input(s);
    if (t === null || typeof t !== "object" && typeof t !== "function") t = {};
    const flag = (k, or) => t[k] === undefined || t[k] === null ? or : !!t[k], colors = flag("colors", true), links = flag("hyperlinks", false), kitty = flag("kittyGraphics", false), l = flag("light"), c = t.columns;
    return F.mdansi(s, c === undefined || c === null ? 80 : Math.min(Math.max(Math.trunc(+c) || 0, 0), 65535), colors | links << 1 | kitty << 2 | (l ?? light()) << 3);
  },
  render(s, callbacks, options) {
    const on = {};
    if (callbacks !== undefined && callbacks !== null) for (const k of CALLS) { const f = callbacks[k]; if (typeof f === "function") on[k] = f; }
    const f = mdFlags(options), L = F.mdread(input(s), f), stack = [{ type: 0, n: 0, made: [] }], out = [stack[0].made];
    let depth = 0;
    const put = (fn, text, ...meta) => { const r = fn(text, ...meta); if (r !== undefined && r !== null) out.at(-1).push(`${r}`); };
    // what nobody asked for has no text of its own: it goes to the one around it
    const enter = e => { stack.push(e); if (e.fn) out.push(e.made = []); };
    const leave = (...meta) => { const e = stack.pop(); if (!e.fn) return; out.pop(); put(e.fn, e.made.join(""), ...meta); };
    for (let i = 0; i < L.length;) {
      const what = L[i], type = L[i + 1];
      if (what === 66) {    // a block
        const up = stack.at(-1), e = { type, data: L[i + 2], lang: L[i + 3], n: 0, at: type === 4 ? up.n++ : 0, fn: on[BLOCK[type]] };
        if (type === 2 || type === 3) depth++;
        enter(e); i += 4;
      } else if (what === 98) {
        const e = stack.at(-1), up = stack.at(-2), d = e.data, deep = Math.max(depth - 1, 0);
        if (!e.fn) leave();
        else if (type === 6) leave(L[i + 2] ? { level: d, id: L[i + 3] } : { level: d });
        else if (type === 2 || type === 3) leave({ ordered: type === 3, start: type === 3 ? d : undefined, depth: deep });
        else if (type === 7) e.lang ? leave({ language: e.lang }) : leave();
        else if (type === 14 || type === 15) leave({ align: ALIGN[d & 3] });
        else if (type === 4) { const ol = up.type === 3; leave({ index: e.at, depth: deep, ordered: ol, start: ol ? up.data : undefined, checked: d & 255 ? (d & 255) !== 32 : undefined }); }
        else leave();
        if (type === 2 || type === 3) depth--;
        i += 4;
      } else if (what === 83) { enter({ type: -1, n: 0, href: L[i + 3], title: L[i + 4], fn: on[SPAN[type]] }); i += 5; }
      else if (what === 115) {
        const e = stack.at(-1);
        if (type === 2) leave({ href: e.href, title: e.title || undefined });
        else if (type === 3) leave(e.title ? { src: e.href, title: e.title } : { src: e.href });
        else leave();
        i += 2;
      } else { const t = L[i + 2]; if (on.text && (type === 0 || type > 3)) put(on.text, t); else out.at(-1).push(t); i += 3; }
    }
    return stack[0].made.join("");
  },
  react(s, components, options) {
    const as = {};
    if (components !== undefined && components !== null) for (const k of TAGS) { const c = components[k]; if (c !== undefined && c !== null && c !== "" && typeof c !== "boolean") as[k] = c; }
    const v = options?.reactVersion, old = typeof v === "number" && (v | 0) <= 18, kind = Symbol.for(old ? "react.element" : "react.transitional.element");
    const make = (tag, props) => ({ $$typeof: kind, type: Object.hasOwn(as, tag) ? as[tag] : tag, key: null, ref: null, props });
    const L = F.mdread(input(s), mdFlags(options)), top = [], stack = [{ list: top }];
    for (let i = 0; i < L.length;) {
      const what = L[i], type = L[i + 1];
      if (what === 66) { stack.push({ list: [], data: L[i + 2], lang: L[i + 3] }); i += 4; }
      else if (what === 98) {
        const { list, data: d, lang } = stack.pop(), p = {};
        if (type === 6) { if (L[i + 2]) p.id = L[i + 3]; }
        else if (type === 3) p.start = d;
        else if (type === 4) { if (d & 255) p.checked = (d & 255) !== 32; }
        else if (type === 7) { if (lang) p.language = lang; }
        else if ((type === 14 || type === 15) && d & 3) p.align = ALIGN[d & 3];
        if (type !== 5) p.children = list;
        stack.at(-1).list.push(make(type === 6 ? "h" + (d >= 1 && d <= 5 ? d : 6) : BTAG[type], p));
        i += 4;
      } else if (what === 83) { stack.push({ list: [], href: L[i + 3], title: L[i + 4] }); i += 5; }
      else if (what === 115) {
        const { list, href, title } = stack.pop(), p = {};
        if (type === 2 || type === 3) { p[type === 2 ? "href" : "src"] = href; if (title) p.title = title; }
        else if (type === 6) p.target = href;
        if (type !== 3) p.children = list;
        else { const alt = list.filter(x => typeof x === "string").join(""); if (alt || (list.length === 1 && typeof list[0] === "string")) p.alt = alt; }
        stack.at(-1).list.push(make(STAG[type], p));
        i += 2;
      } else { stack.at(-1).list.push(type === 2 ? make("br", {}) : L[i + 2]); i += 3; }
    }
    return { $$typeof: kind, type: Symbol.for("react.fragment"), key: null, ref: null, props: { children: top } };
  },
};
for (const [k, n] of [["html", 1], ["ansi", 2], ["render", 3], ["react", 3]]) Object.defineProperty(markdown[k], "length", { value: n, configurable: true });
// by the numbers of BMD_B_, BMD_S_ and BMD_ALIGN_ in bun/md.cx
const BLOCK = [, "blockquote", "list", "list", "listItem", "hr", "heading", "code", "html", "paragraph", "table", "thead", "tbody", "tr", "th", "td"], SPAN = ["emphasis", "strong", "link", "image", "codespan", "strikethrough"];
const BTAG = ["div", "blockquote", "ul", "ol", "li", "hr", "h6", "pre", "html", "p", "table", "thead", "tbody", "tr", "th", "td"], STAG = ["em", "strong", "a", "img", "code", "del", "a"], ALIGN = [undefined, "left", "center", "right"];
const CALLS = ["heading", "paragraph", "blockquote", "code", "list", "listItem", "hr", "table", "thead", "tbody", "tr", "th", "td", "html", "strong", "emphasis", "link", "image", "codespan", "strikethrough", "text"];
const TAGS = ["h1", "h2", "h3", "h4", "h5", "h6", "p", "blockquote", "ul", "ol", "li", "pre", "hr", "html", "table", "thead", "tbody", "tr", "th", "td", "em", "strong", "a", "img", "code", "del", "math", "u", "br"];

const color = (v, as = "css") => {
  if (as === "ansi") as = "ansi-16m";
  if (Array.isArray(v)) v = (v.length > 3 ? "rgba(" : "rgb(") + v.map((x, i) => i === 3 ? x / 255 : x).join(",") + ")";
  else if (v !== null && typeof v === "object" && N.cls(v) === 0 && "r" in v) v = "r" in v && v.a !== undefined ? `rgba(${v.r},${v.g},${v.b},${v.a})` : `rgb(${v.r},${v.g},${v.b})`;
  const r = F.color(typeof v === "number" ? v : String(v), String(as));
  if (r === undefined) throw new TE("format must be one of 'ansi', 'ansi_16', 'ansi_16m', 'ansi_256', 'css', 'hex', 'HEX', 'hsl', 'lab', 'number', 'rgb', 'rgba', '{rgb}', '{rgba}', '[rgb]', or '[rgba]'");
  return r !== null && (as === "number" || /^[[{]/.test(as)) ? JSON.parse(r) : r;
};
return {
  YAML, TOML, JSON5, JSONC, JSONL, XML, markdown, color,
  stringWidth: (s, o) => F.width(String(s ?? ""), o?.countAnsiEscapeCodes ?? false, !(o?.ambiguousIsNarrow ?? true)), stripANSI: s => F.strip(String(s)),
  wrapAnsi: (s, n, o) => F.wrap(String(s), n === undefined ? 1e9 : Math.min(1e9, Number(n)), (o?.hard ? 1 : 0) | (o?.wordWrap !== false ? 2 : 0) | (o?.trim !== false ? 4 : 0) | (o?.ambiguousIsNarrow === false ? 8 : 0)),
  sliceAnsi(s, a, b, e, n) {
    s = String(s);
    const int = v => { v = Number(v); return v !== v ? 0 : Math.trunc(v) + 0; }, from = a === undefined ? 0 : int(a), to = b === undefined ? Infinity : int(b);
    let dots = "", wide = false;
    if (typeof e === "string") { dots = e; if (typeof n === "boolean") wide = !n; }
    else if (typeof e === "boolean") wide = !e;
    else if (e !== null && (typeof e === "object" || typeof e === "function")) { const d = e.ellipsis; if (typeof d === "string") dots = d; const w = e.ambiguousIsNarrow; if (w !== undefined) wide = !w; }
    else if (e === undefined && typeof n === "boolean") wide = !n;
    return F.slice(s, from, to, dots, wide);
  },
};
