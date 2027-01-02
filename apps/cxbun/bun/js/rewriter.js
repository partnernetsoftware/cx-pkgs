// HTMLRewriter: what Bun's src/runtime/api/html_rewriter.rs does, over a parser of our own that takes a document apart as lol-html does.
// Bytes are kept in strings of one byte per unit, so that what nobody touches comes out as it went in.
const U = undefined, TE = TypeError, U8 = Uint8Array;
const arg = m => N.coded(TE, "ERR_INVALID_ARG_TYPE", m), failed = m => { const e = new Error(m); N.define(e, "name", { value: "HTMLRewriterError", writable: true, enumerable: true, configurable: true }); return e; };
const isObject = v => typeof v === "object" ? v !== null : typeof v === "function";
const toBytes = s => { const b = N.encode(s, 2); return b instanceof U8 ? b : new U8(b); }, toBin = b => N.decode(b, 2, 0, b.length);
const bin = s => /^[\0-\x7f]*$/.test(s) ? s : toBin(new U8(N.encode(s.toWellFormed(), 0)));
const text = s => { if (/^[\0-\x7f]*$/.test(s)) return s; const b = toBytes(s); return N.decode(b, 0, 0, b.length); };
const lower = s => /[A-Z]/.test(s) ? s.replace(/[A-Z]+/g, x => x.toLowerCase()) : s;
const escaped = s => s.replace(/[&<>]/g, c => c === "&" ? "&amp;" : c === "<" ? "&lt;" : "&gt;");

// ---- selectors: a list of chains; the last link of a chain is for the element itself
const WS = "\t\n\f\r ";
const NOCASE = new Set("accept accept-charset align alink axis bgcolor charset checked clear codetype color compact declare defer dir direction disabled enctype face frame hreflang http-equiv lang language link media method multiple nohref noresize noshade nowrap readonly rel rev rules scope scrolling selected shape target text type valign valuetype vlink".split(" "));
const nesting = s => {
  let depth = 0, most = 0;
  for (const m of s.matchAll(/\\[\s\S]?|"(?:\\[\s\S]?|[^"\\])*"?|'(?:\\[\s\S]?|[^'\\])*'?|\/\*[\s\S]*?(?:\*\/|$)|[()]/g)) if (m[0] === "(") most = Math.max(most, ++depth); else if (m[0] === ")" && depth) depth--;
  return most;
};
const IDENT = /(?:--|-?(?:[A-Za-z_\x80-\uffff]|\\[^\n]))(?:[-\w\x80-\uffff]|\\[^\n])*(?:\\$)?/y, unesc = s => s.replace(/\\(?:([0-9a-fA-F]{1,6})[\t\n\f\r ]?|([\s\S])|$)/g, (_, h, c) => h ? String.fromCodePoint(+("0x" + h) > 0x10ffff || +("0x" + h) === 0 ? 0xfffd : +("0x" + h)) : c ?? "\ufffd");
const parseSelector = s => {
  let i = 0;
  const at = re => { re.lastIndex = i; const m = re.exec(s); if (m) i = re.lastIndex; return m; };
  const space = () => at(/(?:[\t\n\f\r ]|\/\*[\s\S]*?(?:\*\/|$))+/y) !== null;
  const ident = () => { const m = at(IDENT); return m ? unesc(m[0]) : U; };
  const no = m => { throw failed(m); }, token = () => no("Unexpected token in selector."), end = () => no("Unexpected end of selector.");
  const string = () => { const m = at(/"((?:\\[\s\S]|[^"\\])*)(?:"|\\?$)|'((?:\\[\s\S]|[^'\\])*)(?:'|\\?$)/y); return m ? unesc((m[1] ?? m[2]).replace(/\\\n/g, "")) : U; };
  const attribute = () => {
    space();
    if (i >= s.length) end();
    if (s[i] === "|" && s[i + 1] !== "=") i++;
    const name = ident();
    if (name === U) no("Unexpected token in the attribute selector.");
    if (s[i] === "|" && s[i + 1] !== "=") no("Selectors with explicit namespaces are not supported.");
    space();
    const a = { name: bin(name), op: "", value: "", nocase: false };
    if (s[i] === "]") { i++; return a; }
    if (i >= s.length) end();
    const op = at(/[~|^$*]?=/y);
    if (!op) no("Unexpected token in the attribute selector.");
    a.op = op[0];
    space();
    const v = string() ?? ident();
    if (v === U) { if (i >= s.length || s[i] === "]") end(); no("Unexpected token in the attribute selector."); }
    a.nocase = NOCASE.has(a.name);
    space();
    const f = at(/[iIsS](?![-\w\\\x80-\uffff])/y);
    if (f) { a.nocase = f[0] === "i" || f[0] === "I"; space(); }
    if (s[i] === "]") i++; else if (i < s.length) token();
    a.value = a.nocase ? lower(bin(v)) : bin(v);
    return a;
  };
  const nth = () => {
    space();
    const m = at(/(odd|even)|([-+]?\d*)n(?:[\t\n\f\r ]*([-+])[\t\n\f\r ]*(\d+))?|([-+]?\d+)/iy);
    if (!m) { if (i >= s.length) end(); token(); }
    space();
    if (s[i] === ")") i++; else if (i < s.length) token();
    if (m[1]) return lower(m[1]) === "odd" ? [2, 1] : [2, 0];
    if (m[5] !== U) return [0, +m[5]];
    return [m[2] === "" || m[2] === "+" ? 1 : m[2] === "-" ? -1 : +m[2], m[3] ? +(m[3] + m[4]) : 0];
  };
  const list = inner => { const l = []; for (;;) { l.push(chain(inner)); if (s[i] === ",") { i++; continue; } if (inner) { if (s[i] === ")") i++; else if (i < s.length) token(); } else if (i < s.length) token(); return l; } };
  const chain = inner => {
    const links = [];
    for (let comb = "";;) {
      space();
      const c = { comb, tag: U, id: [], classes: [], attrs: [], nth: [], type: [], not: [] }, from = i;
      if (s[i] === "*" && s[i + 1] !== "=") { i++; if (s[i] === "|") { i++; if (s[i] === "*") i++; else { c.tag = ident(); if (c.tag === U) token(); } } } else {
        if (s[i] === "|") i++;
        const t = ident();
        if (t !== U) { if (s[i] === "|") no("Selectors with explicit namespaces are not supported."); c.tag = t; }
      }
      if (c.tag !== U) c.tag = bin(lower(c.tag));
      for (;;) {
        const k = s[i];
        if (k === "#") { const m = at(/#((?:[-\w\x80-\uffff]|\\[^\n])+)/y); if (!m || !/^(?:--|-?(?:[A-Za-z_\x80-\uffff]|\\))/.test(m[1])) { if (from === i || m && i - m[0].length === from) no("The selector is empty."); token(); } c.id.push(bin(unesc(m[1]))); }
        else if (k === ".") { i++; if (i >= s.length) end(); const n = ident(); if (n === U) no("Invalid or unescaped class name in selector."); c.classes.push(bin(n)); }
        else if (k === "[") { i++; c.attrs.push(attribute()); }
        else if (k === ":") {
          i++;
          const double = s[i] === ":", name = double ? U : ident(), bad = "Unsupported pseudo-class or pseudo-element in selector.";
          if (!double && name === U) { if (i >= s.length) end(); token(); }
          const n = name && lower(name), args = s[i] === "(";
          if (args && n === "not") { i++; c.not.push(list(true)); }
          else if (args && n === "nth-child") { i++; c.nth.push(nth()); }
          else if (args && n === "nth-of-type") { i++; c.type.push(nth()); }
          else if (!args && n === "first-child") c.nth.push([0, 1]);
          else if (!args && n === "first-of-type") c.type.push([0, 1]);
          else no(bad);
        } else break;
      }
      if (i === from) no(comb === ">" && (i >= s.length || s[i] === "," || s[i] === ")") ? "Dangling combinator in selector." : "The selector is empty.");
      links.push(c);
      const gap = space(), k = s[i];
      if (k === U || k === "," || inner && k === ")") return links;
      if (k === ">") { i++; comb = ">"; continue; }
      if (k === "+" || k === "~") no("Unsupported combinator `" + k + "` in selector.");
      if (k === "|" && s[i + 1] === "|") no("Selectors with explicit namespaces are not supported.");
      if (!gap) token();
      if (!/[-\w\x80-\uffff\\*#.[:|]/.test(k)) token();
      comb = " ";
    }
  };
  return list(false);
};
const isNth = ([a, b], n) => a === 0 ? n === b : (n - b) % a === 0 && (n - b) / a >= 0;
const holds = (a, e) => {
  let v = e.attr(a.name);
  if (v === U) return false;
  if (a.op === "") return true;
  if (a.nocase) v = lower(v);
  const x = a.value;
  switch (a.op) {
    case "=": return v === x;
    case "~=": return v.split(/[\t\n\f\r ]/).includes(x);
    case "^=": return v.startsWith(x);
    case "$=": return v.endsWith(x);
    case "*=": return x !== "" && v.includes(x);
  }
  return v === x || v.startsWith(x + "-");
};
const fits = (c, e, up, n) => {
  if (c.tag !== U && c.tag !== e.name) return false;
  for (const x of c.id) if (e.attr("id") !== x) return false;
  if (c.classes.length) { const l = e.attr("class")?.split(/[\t\n\f\r ]+/); if (!l) return false; for (const x of c.classes) if (!l.includes(x)) return false; }
  for (const a of c.attrs) if (!holds(a, e)) return false;
  for (const x of c.nth) if (!isNth(x, e.index)) return false;
  for (const x of c.type) if (!isNth(x, e.typeIndex)) return false;
  for (const l of c.not) if (selects(l, e, up, n)) return false;
  return true;
};
// up[0..n) are what the element is in
const links = (l, k, e, up, n) => {
  if (!fits(l[k], e, up, n)) return false;
  if (k === 0) return true;
  if (l[k].comb === ">") return n > 0 && links(l, k - 1, up[n - 1], up, n - 1);
  for (let i = n - 1; i >= 0; i--) if (links(l, k - 1, up[i], up, i)) return true;
  return false;
};
const selects = (list, e, up, n) => { for (const l of list) if (links(l, l.length - 1, e, up, n)) return true; return false; };

// ---- what a handler is given: `u` is the unit as long as the handler has it
const content = (v, o) => { if (v === U || v === null) throw arg("Expected string"); const s = bin(String(v)); return (o !== U && o !== null && isObject(o) ? o.html : false) ? s : escaped(s); };
const fresh = () => ({ before: "", after: "", put: "", removed: false });
const written = (m, raw) => m.before + (m.removed ? m.put : raw) + m.after;
const ownText = v => { const s = String(v); return bin(s); };
const shown = (C, name) => { N.define(C.prototype, Symbol.toStringTag, { value: name, configurable: true }); for (const k of Object.getOwnPropertyNames(C.prototype)) if (k !== "constructor") N.define(C.prototype, k, { enumerable: true }); N.shown.add(C); return C; };
const lend = (C, u) => { const o = Object.create(C.prototype); N.define(o, UNIT, { value: u, writable: true }); return o; };
const UNIT = Symbol(), of = (o, name) => { if (!isObject(o) || !Object.hasOwn(o, UNIT)) throw N.coded(TE, "ERR_INVALID_THIS", "Expected this to be instanceof " + name); return o[UNIT]; };

const Text = shown(class TextChunk {
  after(v, o) { const u = of(this, "TextChunk"); v = content(v, o); if (!this[UNIT]) return; u.m.after = v + u.m.after; return this; }
  before(v, o) { const u = of(this, "TextChunk"); v = content(v, o); if (!this[UNIT]) return; u.m.before += v; return this; }
  get lastInTextNode() { return of(this, "TextChunk")?.last; }
  remove() { const u = of(this, "TextChunk"); if (!u) return; u.m.removed = true; return this; }
  get removed() { return of(this, "TextChunk")?.m.removed; }
  replace(v, o) { const u = of(this, "TextChunk"); v = content(v, o); if (!this[UNIT]) return; u.m.removed = true; u.m.put = v; return this; }
  get text() { return of(this, "TextChunk")?.text; }
}, "TextChunk");
const Doctype = shown(class DocType {
  get name() { return of(this, "DocType")?.name; }
  get publicId() { return of(this, "DocType")?.publicId; }
  remove() { const u = of(this, "DocType"); if (!u) return; u.m.removed = true; return this; }
  get removed() { return of(this, "DocType")?.m.removed; }
  get systemId() { return of(this, "DocType")?.systemId; }
}, "DocType");
const End = shown(class DocEnd {
  append(v, o) { const u = of(this, "DocEnd"); v = content(v, o); if (!this[UNIT]) return null; u.m.before += v; return this; }
}, "DocEnd");
const Comment = shown(class Comment {
  after(v, o) { const u = of(this, "Comment"); v = content(v, o); if (!this[UNIT]) return null; u.m.after = v + u.m.after; return this; }
  before(v, o) { const u = of(this, "Comment"); v = content(v, o); if (!this[UNIT]) return null; u.m.before += v; return this; }
  remove() { const u = of(this, "Comment"); if (!u) return null; u.m.removed = true; return this; }
  get removed() { return of(this, "Comment")?.m.removed; }
  replace(v, o) { const u = of(this, "Comment"); v = content(v, o); if (!this[UNIT]) return null; u.m.removed = true; u.m.put = v; return this; }
  get text() { const u = of(this, "Comment"); return u ? text(u.text) : null; }
  set text(v) { if (!of(this, "Comment")) return; v = ownText(v); const u = this[UNIT]; if (!u) return; if (v.includes("-->")) throw failed("Comment text shouldn't contain comment closing sequence (`-->`)."); u.text = v; u.raw = "<!--" + v + "-->"; }
}, "Comment");
const EndTag = shown(class EndTag {
  after(v, o) { const u = of(this, "EndTag"); v = content(v, o); if (!this[UNIT]) return null; u.m.after = v + u.m.after; return this; }
  before(v, o) { const u = of(this, "EndTag"); v = content(v, o); if (!this[UNIT]) return null; u.m.before += v; return this; }
  get name() { const u = of(this, "EndTag"); return u ? text(u.name) : U; }
  set name(v) { if (!of(this, "EndTag")) return; v = ownText(v); const u = this[UNIT]; if (!u) return; u.name = v; u.raw = "</" + v + ">"; }
  remove() { const u = of(this, "EndTag"); if (!u) return; u.m.removed = true; return this; }
}, "EndTag");
const Steps = shown(class AttributeIterator {
  next() {
    const u = of(this, "AttributeIterator"), a = u && !u.off && u.e.attrs[u.at];
    if (!a) { if (u) this[UNIT] = null; return { value: U, done: true }; }
    u.at++;
    return { value: [text(a.name), text(a.value)], done: false };
  }
  [Symbol.iterator]() { return this; }
}, "AttributeIterator");
N.define(Steps.prototype, Symbol.iterator, { enumerable: false });
const named = v => { if (v === U || v === null) throw arg("Expected string"); return String(v); };
const notIn = (s, set, what) => { for (const c of s) if (set.includes(c)) throw failed("`" + c + "` character is forbidden in the " + what + " name"); };
const ended = e => e.end ??= fresh();
const hollow = e => { e.empty = true; e.m.after = ""; if (e.end) e.end.before = ""; };
const Element = shown(class Element {
  after(v, o) { const e = of(this, "Element"); v = content(v, o); if (!this[UNIT]) return; const m = e.full ? ended(e) : e.m; m.after = v + m.after; return this; }
  append(v, o) { const e = of(this, "Element"); v = content(v, o); if (!this[UNIT]) return; if (e.full) { e.filled = true; ended(e).before += v; } return this; }
  get attributes() { const e = of(this, "Element"); if (!e) return; const u = { e, at: 0, off: false }; e.steps.push(u); return lend(Steps, u); }
  before(v, o) { const e = of(this, "Element"); v = content(v, o); if (!this[UNIT]) return; e.m.before += v; return this; }
  get canHaveContent() { return of(this, "Element")?.full; }
  getAttribute(name) { const e = of(this, "Element"); name = named(name); if (!this[UNIT]) return null; const v = e.attr(bin(lower(name))); return v === U ? null : text(v); }
  hasAttribute(name) { const e = of(this, "Element"); name = named(name); return !!this[UNIT] && e.attr(bin(lower(name))) !== U; }
  get namespaceURI() { const e = of(this, "Element"); return e ? SPACES[e.ns] : U; }
  onEndTag(f) {
    const e = of(this, "Element");
    if (!e) return null;
    if (typeof f !== "function") throw new TE("element.onEndTag() expects a function");
    if (!e.full) throw failed("No end tag.");
    e.onEnd = f;
    return this;
  }
  prepend(v, o) { const e = of(this, "Element"); v = content(v, o); if (!this[UNIT]) return; if (e.full) { e.filled = true; e.m.after = v + e.m.after; } return this; }
  remove() { const e = of(this, "Element"); if (!e) return; e.m.removed = true; if (e.full) { hollow(e); ended(e).removed = true; } return this; }
  removeAndKeepContent() { const e = of(this, "Element"); if (!e) return; e.m.removed = true; if (e.full) ended(e).removed = true; return this; }
  removeAttribute(name) {
    const e = of(this, "Element");
    name = named(name);
    if (!this[UNIT]) return;
    e.loose();
    name = bin(lower(name));
    const l = e.attrs.filter(a => a.name !== name);
    if (l.length !== e.attrs.length) { e.list = l; e.changed = true; }
    return this;
  }
  get removed() { const e = of(this, "Element"); return e ? e.m.removed || e.within : U; }
  replace(v, o) { const e = of(this, "Element"); v = content(v, o); if (!this[UNIT]) return; e.m.removed = true; e.m.put = v; if (e.full) { hollow(e); ended(e).removed = true; } return this; }
  get selfClosing() { const e = of(this, "Element"); return e ? e.closed && !e.filled : U; }
  setAttribute(name, value) {
    const e = of(this, "Element");
    name = named(name); value = named(value);
    if (!this[UNIT]) return;
    e.loose();
    if (name === "") throw failed("Attribute name can't be empty.");
    notIn(name, " \n\r\t\f/>=", "attribute");
    name = bin(lower(name)); value = bin(value);
    const a = e.attrs.find(a => a.name === name), raw = name + "=\"" + value.replaceAll("\"", "&quot;") + "\"";
    if (a) { a.value = value; a.raw = raw; } else e.attrs.push({ name, value, raw });
    e.changed = true;
    return this;
  }
  setInnerContent(v, o) { const e = of(this, "Element"); v = content(v, o); if (!this[UNIT]) return; if (e.full) { hollow(e); e.filled = true; e.m.after = v; } return this; }
  get tagName() { const e = of(this, "Element"); return e ? text(e.shownName ?? e.name) : U; }
  set tagName(v) {
    if (!of(this, "Element")) return;
    const s = String(v), e = this[UNIT];
    if (!e) return;
    if (s === "") throw failed("Tag name can't be empty.");
    if (!/^[A-Za-z]/.test(s)) throw failed("The first character of the tag name should be an ASCII alphabetical character.");
    notIn(s, " \n\r\t\f/>", "tag");
    e.shownName = e.newName = bin(s);
    if (e.full) ended(e);
  }
}, "Element");

// ---- the parser
const HTML = 0, SVG = 1, MATH = 2, SPACES = ["http://www.w3.org/1999/xhtml", "http://www.w3.org/2000/svg", "http://www.w3.org/1998/Math/MathML"];
const set = s => new Set(s.split(" "));
const VOID = set("area base basefont bgsound br col embed hr img input keygen link meta param source track wbr");
const RAW = set("textarea title style iframe xmp noembed noframes noscript script plaintext");
const LEAVES = set("b big blockquote body br center code dd div dl dt em embed h1 h2 h3 h4 h5 h6 head hr i img li listing menu meta nobr ol p pre ruby s small span strong strike sub sup table tt u ul var");
const MATHTEXT = set("mi mo mn ms mtext"), SVGHTML = set("desc title foreignobject");
const ATTR = /[\t\n\f\r \/]*(?:>|([^\t\n\f\r \/>][^\t\n\f\r \/>=]*)(?:([\t\n\f\r ]*=[\t\n\f\r ]*)(?:"([^"]*)"|'([^']*)'|([^\t\n\f\r >"'][^\t\n\f\r >]*)|))?)/y, TAG = /[^\t\n\f\r \/>]*/y;
const DATA = 0, RAWTEXT = 1, SCRIPT = 2, PLAIN = 3, CDATA = 4;

class Tag {
  constructor(name, raw, list, closed) { this.name = name; this.rawName = name; this.raw = raw; this.list = list; this.closed = closed; this.m = U; this.end = U; this.onEnd = U; this.empty = false; this.full = false; this.filled = false; this.within = false; this.changed = false; this.steps = U; this.newName = U; this.shownName = U; this.index = 0; this.typeIndex = 0; this.ns = HTML; this.count = 0; this.types = U; this.hits = U; }
  get attrs() { return this.list; }
  attr(name) { for (const a of this.list) if (a.name === name) return a.value; }
  loose() { for (const s of this.steps) s.off = true; this.steps = []; }
  get html() {
    if (!this.changed && this.newName === U) return this.raw;
    return "<" + (this.newName ?? this.rawName) + this.list.map(a => " " + a.raw).join("") + (this.closed && !this.filled ? this.list.length ? " />" : "/>" : ">");
  }
}
class Parser {
  constructor(elements, documents, call) {
    this.elements = elements; this.documents = documents; this.call = call; this.rest = ""; this.out = []; this.mode = DATA; this.raw = ""; this.sub = 0; this.spaces = [HTML]; this.stack = []; this.root = { count: 0, types: U }; this.removing = 0; this.open = false; this.bytes = "";
    this.hits = elements.map(() => 0);
    this.texts = []; this.comments = [];
    this.refresh();
  }
  get ns() { return this.spaces[this.spaces.length - 1]; }
  refresh() {
    this.texts = []; this.comments = [];
    this.elements.forEach((h, i) => { if (this.hits[i] > 0) { if (h.text) this.texts.push(h, h.text); if (h.comments) this.comments.push(h, h.comments); } });
    for (const h of this.documents) { if (h.text) this.texts.push(h, h.text); if (h.comments) this.comments.push(h, h.comments); }
  }
  emit(s) { if (this.removing === 0 && s !== "") this.out.push(s); }
  take() { const s = this.out.join(""); this.out = []; return s; }
  *run(C, u, list) {
    const o = lend(C, u);
    try { for (let i = 0; i < list.length; i += 2) { const r = this.call(list[i + 1], list[i].self, o); if (r) yield r; } } finally { o[UNIT] = null; if (u.steps) u.loose(); }
  }
  *chunk(s, last) { const u = { text: s, last, m: fresh() }; yield* this.run(Text, u, this.texts); this.emit(written(u.m, u.text === "" ? "" : bin(u.text))); }
  // what is left of a character at the end waits for the rest of it
  *text(s) {
    if (!this.texts.length) { this.open = false; this.emit(s); return; }
    this.open = true;
    s = this.bytes + s; this.bytes = "";
    const t = /(?:[\xc2-\xdf]|[\xe0-\xef][\x80-\xbf]?|[\xf0-\xf4][\x80-\xbf]{0,2})$/.exec(s);
    if (t) { this.bytes = t[0]; s = s.slice(0, t.index); }
    if (s !== "") yield* this.chunk(text(s), false);
  }
  *flush() { if (!this.open) return; this.open = false; const s = this.bytes === "" ? "" : "\ufffd"; this.bytes = ""; yield* this.chunk(s, true); }
  *comment(t, raw) {
    if (this.open) yield* this.flush();
    if (!this.comments.length) { this.emit(raw); return; }
    const u = { text: t, raw, m: fresh() };
    yield* this.run(Comment, u, this.comments);
    this.emit(written(u.m, u.raw));
  }
  *doctype(t, raw) {
    if (this.open) yield* this.flush();
    const l = this.documents.filter(h => h.doctype).flatMap(h => [h, h.doctype]);
    if (!l.length) { this.emit(raw); return; }
    const m = /^[\t\n\f\r ]*([^\t\n\f\r ]*)(?:[\t\n\f\r ]+(?:(public)[\t\n\f\r ]*(?:"([^"]*)"?|'([^']*)'?)?[\t\n\f\r ]*(?:"([^"]*)"?|'([^']*)'?)?|(system)[\t\n\f\r ]*(?:"([^"]*)"?|'([^']*)'?)?))?/i.exec(t);
    const or = (a, b) => { const v = a ?? b; return v === U ? null : text(v); };
    const u = { name: m[1] === "" ? null : text(lower(m[1])), publicId: or(m[3], m[4]), systemId: or(m[5] ?? m[8], m[6] ?? m[9]), m: fresh() };
    yield* this.run(Doctype, u, l);
    this.emit(written(u.m, raw));
  }
  // where the tag at i ends, and its attributes; -1 if it does not end here
  scan(s, i, list) {
    for (;;) {
      ATTR.lastIndex = i;
      const m = ATTR.exec(s);
      if (!m) return -1;
      const end = ATTR.lastIndex;
      if (m[1] === U) return end;
      if (end >= s.length) return -1;
      const bare = m[2] !== U && m[3] === U && m[4] === U && m[5] === U;
      if (bare && (s[end] === "\"" || s[end] === "'")) return -1;
      list.push({ name: lower(m[1]), value: m[3] ?? m[4] ?? m[5] ?? "", raw: s.slice(i, end).replace(/^[\t\n\f\r \/]+/, "") });
      i = end;
    }
  }
  enter(name, e) {
    const S = this.spaces, ns = this.ns;
    if (name === "svg") { S.push(SVG); return SVG; }
    if (name === "math") { S.push(MATH); return MATH; }
    if (ns === HTML) { if (RAW.has(name)) { this.raw = name; this.mode = name === "script" ? SCRIPT : name === "plaintext" ? PLAIN : RAWTEXT; this.sub = 0; } return HTML; }
    if (LEAVES.has(name) || name === "font" && (e.attr("color") !== U || e.attr("size") !== U || e.attr("face") !== U)) { S.pop(); return this.ns; }
    if (e.closed) return ns;
    if (ns === MATH ? MATHTEXT.has(name) || name === "annotation-xml" && /^(?:text\/html|application\/xhtml\+xml)$/i.test(e.attr("encoding") ?? "") : SVGHTML.has(name)) { S.push(HTML); return HTML; }
    return ns;
  }
  leave(name) {
    const S = this.spaces, ns = this.ns;
    if (ns === HTML) { const up = S[S.length - 2]; if (up === MATH && (MATHTEXT.has(name) || name === "annotation-xml") || up === SVG && SVGHTML.has(name)) S.pop(); return; }
    if (ns === SVG && name === "svg" || ns === MATH && name === "math" || name === "p" || name === "br") S.pop();
  }
  *start(name, e) {
    if (this.open) yield* this.flush();
    e.ns = this.enter(name, e);
    if (!this.elements.length) { this.emit(e.raw); return; }
    const S = this.stack, up = S.length ? S[S.length - 1] : this.root, types = up.types ??= new Map;
    e.index = ++up.count; e.typeIndex = (types.get(name) ?? 0) + 1; types.set(name, e.typeIndex);
    e.full = e.ns === HTML ? !VOID.has(name) : !e.closed;
    let hits = U, run = U;
    for (let i = 0; i < this.elements.length; i++) { const h = this.elements[i]; if (selects(h.selector, e, S, S.length)) { (hits ??= []).push(i); if (h.element) (run ??= []).push(h, h.element); } }
    if (run) {
      e.m = fresh(); e.steps = []; e.within = this.removing > 0;
      yield* this.run(Element, e, run);
      this.emit(written(e.m, e.html));
      if (e.empty) this.removing++;
    } else this.emit(e.raw);
    if (!e.full) return;
    if (hits) { e.hits = hits; for (const i of hits) this.hits[i]++; this.refresh(); }
    S.push(e);
  }
  *stop(name, raw) {
    if (this.open) yield* this.flush();
    this.leave(name);
    const S = this.stack;
    let i = S.length - 1;
    while (i >= 0 && S[i].name !== name) i--;
    if (i < 0) { this.emit(raw); return; }
    const gone = S.splice(i).reverse();
    let changed = false, u;
    for (const e of gone) { if (e.hits) { changed = true; for (const k of e.hits) this.hits[k]--; } if (e.empty) this.removing--; }
    if (changed) this.refresh();
    for (const e of gone) {
      if (!e.end && !e.onEnd) continue;
      u ??= { name, raw, m: fresh() };
      if (e.end) { u.m = e.end; if (e.newName !== U) { u.name = e.newName; u.raw = "</" + e.newName + ">"; } }
      if (e.onEnd) yield* this.run(EndTag, u, [{ self: U }, e.onEnd]);
    }
    this.emit(u ? written(u.m, u.raw) : raw);
  }
  *write(more, last) {
    const s = this.rest + more, n = s.length;
    let i = 0;
    while (i < n) {
      if (this.mode === PLAIN) { yield* this.text(s.slice(i)); i = n; break; }
      if (this.mode === CDATA) {
        const k = s.indexOf("]]>", i);
        if (k < 0) { let end = n; if (!last) while (end > i && end > n - 2 && s[end - 1] === "]") end--; if (end > i) yield* this.text(s.slice(i, end)); i = end; break; }
        if (k > i) yield* this.text(s.slice(i, k));
        if (this.open) yield* this.flush();
        this.emit("]]>"); i = k + 3; this.mode = DATA;
        continue;
      }
      if (this.mode !== DATA) { const k = yield* this.rawText(s, i, last); if (k < 0) { i = -k - 1; break; } i = k; continue; }
      const k = s.indexOf("<", i);
      if (k < 0) { yield* this.text(s.slice(i)); i = n; break; }
      if (k > i) { yield* this.text(s.slice(i, k)); i = k; }
      const c = s.charCodeAt(i + 1) | 32;
      if (i + 1 >= n) { if (!last) break; yield* this.text("<"); i = n; break; }
      if (c >= 97 && c <= 122 && s[i + 1] !== "@") {
        TAG.lastIndex = i + 1;
        const name = lower(TAG.exec(s)[0]), list = [], from = i + 1 + name.length, end = from >= n ? -1 : this.scan(s, from, list);
        if (end < 0) break;
        const e = new Tag(name, s.slice(i, end), list, s[end - 2] === "/" && !this.slashInValue(s, end, list));
        e.rawName = s.slice(i + 1, from);
        yield* this.start(name, e);
        i = end;
        continue;
      }
      if (s[i + 1] === "/") {
        if (i + 2 >= n) { if (!last) break; yield* this.text("</"); i = n; break; }
        const d = s.charCodeAt(i + 2) | 32;
        if (d >= 97 && d <= 122 && s[i + 2] !== "@") {
          TAG.lastIndex = i + 2;
          const name = lower(TAG.exec(s)[0]), from = i + 2 + name.length, end = from >= n ? -1 : this.scan(s, from, []);
          if (end < 0) break;
          yield* this.stop(name, s.slice(i, end));
          i = end;
          continue;
        }
        if (s[i + 2] === ">") { if (this.open) yield* this.flush(); this.emit("</>"); i += 3; continue; }
      } else if (s[i + 1] === "!") {
        const head = s.slice(i + 2, i + 9);
        if (head.startsWith("--")) {
          const m = /^-?>/.exec(s.slice(i + 4, i + 6));
          if (m) { const end = i + 4 + m[0].length; yield* this.comment("", s.slice(i, end)); i = end; continue; }
          if (!last && i + 6 > n) break;
          const a = s.indexOf("-->", i + 4), b = s.indexOf("--!>", i + 4), k = a < 0 ? b : b < 0 ? a : Math.min(a, b);
          if (k < 0) { if (!last) break; yield* this.comment(s.slice(i + 4).replace(/--?!?$/, ""), s.slice(i)); i = n; break; }
          const end = k + (k === a ? 3 : 4);
          yield* this.comment(s.slice(i + 4, k), s.slice(i, end));
          i = end;
          continue;
        }
        const wants = head.length < 7 && !last;
        if (wants && (head === "-" || head === "" || "doctype".startsWith(lower(head)) || this.ns !== HTML && "[CDATA[".startsWith(head))) break;
        if (lower(head) === "doctype") { const k = s.indexOf(">", i), end = k < 0 ? n : k + 1; if (k < 0 && !last) break; yield* this.doctype(s.slice(i + 9, k < 0 ? n : k), s.slice(i, end)); i = end; continue; }
        if (this.ns !== HTML && head === "[CDATA[") { if (this.open) yield* this.flush(); this.emit("<![CDATA["); i += 9; this.mode = CDATA; continue; }
      } else if (s[i + 1] !== "?") { yield* this.text("<"); i++; continue; }
      const k2 = s.indexOf(">", i), end = k2 < 0 ? n : k2 + 1;
      if (k2 < 0 && !last) break;
      yield* this.comment(s.slice(i + (s[i + 1] === "?" ? 1 : 2), k2 < 0 ? n : k2), s.slice(i, end));
      i = end;
    }
    this.rest = s.slice(i);
    if (last) { if (this.open) yield* this.flush(); this.emit(this.rest); this.rest = ""; }
  }
  slashInValue(s, end, list) { const a = list.at(-1); return a !== U && s.endsWith(a.raw, end - 1) && a.raw.includes("=") && !/["']$/.test(a.raw) && a.value.endsWith("/"); }
  // text that only its own end tag ends; a negative result: -1 - (where the rest starts)
  *rawText(s, i, last) {
    const n = s.length, script = this.mode === SCRIPT, k = s.indexOf("<", i), dash = script && this.sub ? s.indexOf("-->", i) : -1;
    if (dash >= 0 && (k < 0 || dash < k)) { yield* this.text(s.slice(i, dash + 2)); this.sub = 0; return dash + 2; }
    if (k < 0) { let end = n; if (script && this.sub && !last) while (end > i && end > n - 2 && s[end - 1] === "-") end--; if (end > i) yield* this.text(s.slice(i, end)); return -1 - end; }
    if (k > i) { yield* this.text(s.slice(i, k)); return k; }
    const m = /^<(?:(!(?:--)?)|(\/?)([A-Za-z]*))/.exec(s.slice(i, i + 40)), whole = m[0], next = s[i + whole.length];
    if (next === U && !last) return -1 - i;
    if (script && whole === "<!" && next === "-" && i + 3 >= n && !last) return -1 - i;
    if (script && whole === "<!--" && this.sub === 0) {
      this.sub = 1;
      return yield* this.onward(s, i, i + 2, last);
    }
    const name = m[3] === U ? "" : lower(m[3]), over = next !== U && (WS + "/>").includes(next);
    if (m[2] === "/" && name === this.raw && over && this.sub < 2) {
      const end = this.scan(s, i + whole.length, []);
      if (end < 0) return last ? (this.mode = DATA, -1 - i) : -1 - i;
      this.mode = DATA; this.sub = 0;
      yield* this.stop(name, s.slice(i, end));
      return end;
    }
    if (script && this.sub && name === "script" && over) { if (m[2] === "/" && this.sub === 2) { this.sub = 1; } else if (m[2] === "") this.sub = 2; yield* this.text(whole + next); return i + whole.length + 1; }
    if (script && this.sub === 2) return yield* this.onward(s, i, i + 1, last);
    const t = m[2] === "/" ? whole : script && m[1] ? "<!" : "<";
    yield* this.text(t);
    return i + t.length;
  }
  // what is commented out in a script: up to the next `<` or the end of the comment
  *onward(s, i, from, last) {
    const k = s.indexOf("<", i + 1), dash = s.indexOf("-->", from);
    if (dash >= 0 && (k < 0 || dash < k)) { yield* this.text(s.slice(i, dash + 2)); this.sub = 0; return dash + 2; }
    if (k >= 0) { yield* this.text(s.slice(i, k)); return k; }
    let end = s.length;
    if (!last) while (end > from && end > s.length - 2 && s[end - 1] === "-") end--;
    yield* this.text(s.slice(i, end));
    return -1 - end;
  }
  *end() {
    yield* this.write("", true);
    const l = this.documents.filter(h => h.end).reverse();
    for (const h of l) { const u = { m: fresh() }; yield* this.run(End, u, [h, h.end]); if (u.m.before !== "") this.out.push(u.m.before); }
  }
}

// ---- one transform(): the input on one side, a body on the other
const SYNC = noun => `HTMLRewriter.transform() cannot synchronously return ${noun} because a content handler returned a Promise that did not resolve within a microtask. Pass a Response instead and await its body`;
const caller = noun => (f, self, unit) => {
  const r = f.call(self, unit);
  if (r === U || r === null) return;
  if (r instanceof Error || N.cls(r) === 7 && Object.prototype.toString.call(r) === "[object Error]") throw r;
  if (!isObject(r) || N.cls(r) !== 11) return;
  let s = N.promiseState(r);
  for (let n = 0; s[0] === 0; n++) {
    if (N.ticks.length) { const c = N.context(); N.drain(); N.context(c); } else if (n) break;
    N.drainMicrotasks();
    s = N.promiseState(r);
  }
  if (s[0] === 1) return;
  if (s[0] === 2) { r.catch(() => { }); throw s[1]; }
  if (noun) throw new TE(SYNC(noun));
  return r;
};
const parserOf = (elements, documents, noun) => new Parser(elements, documents, caller(noun));
const finish = g => { const r = g.next(); if (!r.done) throw new Error("unreachable"); };
const HIGH = 16384;
const join = l => { let n = 0; for (const b of l) n += b.length; const r = new U8(n); n = 0; for (const b of l) { r.set(b, n); n += b.length; } return r; };
class Pipe {
  constructor(parser) { this.parser = parser; this.cell = U; this.got = []; this.size = 0; this.done = false; this.err = U; this.failed = false; this.all = U; this.out = U; this.web = U; this.source = U; this.wait = U; this.running = false; this.after = U; this.broken = U; }
  push(s) { if (s === "" || this.done || this.failed) return; const b = toBytes(s); if (this.out) { this.out.enqueue(b); return; } this.got.push(b); this.size += b.length; }
  take() { const l = this.got; this.got = []; this.size = 0; return l.length === 1 ? l[0] : join(l); }
  // runs g to its end; a promise of a handler stops it meanwhile. true: it has ended
  drive(g, then) {
    const go = (throws, v) => {
      let r;
      this.running = true;
      try { r = throws ? g.throw(v) : g.next(); } catch (e) { this.running = false; this.push(this.parser.take()); this.fail(e); return false; }
      this.running = false;
      if (this.broken) { this.parser.take(); this.fail(this.broken[0]); } else this.push(this.parser.take());
      if (r.done) { if (this.failed || this.done) return false; return true; }
      r.value.then(() => { if (go(false)) then(); }, e => { if (go(true, e)) then(); });
      return false;
    };
    if (go(false)) then();
  }
  feed(b, then, last = false) { this.drive(this.parser.write(toBin(b), last), then); }
  end() { this.drive(this.parser.end(), () => this.finish()); }
  finish() {
    if (this.done || this.failed) return;
    this.done = true;
    if (this.out) { this.out.close(); this.out.byobRequest?.respond(0); } else if (this.all) this.all.resolve(this.take()); else if (this.cell) { this.cell.b = this.take(); this.cell.lazy = U; }
  }
  fail(e) {
    if (this.done || this.failed) return;
    this.failed = true; this.err = e; this.got = [];
    const r = this.source; this.source = U;
    if (r) try { r.cancel(e).catch(() => { }); } catch { }
    if (this.cell) this.cell.failed = [e];
    if (this.out) this.out.error(e); else this.all?.reject(e);
    this.more();
    this.after?.();
  }
  more() { const f = this.wait; this.wait = U; f?.(); }
  read() { if (this.failed) return Promise.reject(this.err); this.all = Promise.withResolvers(); const p = this.all.promise; this.more(); return p; }
  stream() {
    return this.web = new ReadableStream({ type: "bytes",
      start: c => { this.out = c; if (this.failed) c.error(this.err); else { for (const d of this.got) c.enqueue(d); this.got = []; this.size = 0; } },
      pull: () => { this.more(); },
      cancel: () => { this.done = true; const r = this.source; this.source = U; this.more(); this.after?.(); return r?.cancel(new DOMException("The operation was aborted.", "AbortError")); } });
  }
  get again() { return !this.source; }    // its input is complete, so that a HEAD request leaves it for the next one
  behind() { return this.out ? !(this.out.desiredSize > 0) : !this.all && this.size > HIGH; }
  // the next piece: at once, when a reader asks, or with nobody reading in the next turn
  paced(next) {
    if (!this.behind()) next();
    else if (this.out && this.web.locked) this.wait = next;
    else { this.wait = next; setImmediate(() => { if (this.wait === next && !(this.out && this.web.locked)) this.more(); }); }
  }
  pump(r) {
    this.source = r;
    const next = () => {
      if (this.done || this.failed) return;
      r.read().then(({ done, value }) => {
        if (this.done || this.failed) return;
        if (done) { this.source = U; this.end(); return; }
        const b = typeof value === "string" ? N.builtin("buffer").Buffer.from(value) : isObject(value) && (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) ? N.bytesOf(value) : U;
        if (!b) { this.fail(new TE("The stream of a body has to give bytes or text")); return; }
        this.feed(b, () => this.paced(next));
      }, e => { this.source = U; this.fail(e); });
    };
    return next;
  }
  // a stream of `type: "direct"`: its sink writes into the parser. What comes while a
  // handler runs waits until the parser is free again
  direct(src) {
    const queue = [], waits = [];
    let busy = false, ended = false;
    const work = outer => {
      if (busy) return;
      busy = true;
      for (let n = 0; queue.length && !this.done && !this.failed; n++) {
        // what a handler wrote during a write() of the program waits for a reader
        if (outer === true && n && !this.all && !this.web?.locked) { busy = false; this.wait = work; if (ended) setImmediate(() => { if (this.wait === work) this.more(); }); return; }
        let now = true, sync = true; this.feed(queue.shift(), () => { if (sync) now = false; else { busy = false; work(); } }); sync = false; if (now) { if (this.done || this.failed) break; return; }
      }
      busy = false;
      if (this.done || this.failed) queue.length = 0;
      if (ended && !this.done && !this.failed) { ended = false; this.source = U; busy = true; this.end(); }
      for (const f of waits.splice(0)) f(0);
    };
    this.held = () => busy && !this.running;
    this.after = () => { busy = false; work(); };
    const over = () => ended || sink.shut || this.done || this.failed;
    const open = () => { if (sink.shut) throw new Error("This HTMLRewriterSink has already been closed. A \"direct\" ReadableStream terminates its underlying socket once `async pull()` returns."); };
    const broken = e => { if (over()) return; sink.shut = true; queue.length = 0; this.source = U; if (this.running) this.broken = [e]; else this.fail(e); };
    const sink = { me: this, shut: false,
      write(v) { open(); if (over()) return 0; const b = typeof v === "string" ? N.builtin("buffer").Buffer.from(v) : isObject(v) && (ArrayBuffer.isView(v) || v instanceof ArrayBuffer || v instanceof SharedArrayBuffer) ? N.bytesOf(v).slice() : U; if (!b) throw new TE("write() expects a string, ArrayBufferView, or ArrayBuffer"); if (!b.length) return 0; queue.push(b); work(true); return this.me.failed ? true : this.me.held() ? -b.length - 1 : b.length; },
      flush(wait) { open(); if (wait !== true) return Promise.resolve(0); return new Promise(f => { if (!queue.length && !busy || over() && !busy) f(0); else waits.push(f); }); },
      end() { if (over()) return; sink.shut = ended = true; work(); return 0; },
      close(e) { if (e) broken(e); else sink.end(); },
      error: broken,
      start() { },
    };
    const face = { write: v => sink.write(v), flush: w => sink.flush(w), end: () => sink.end(), close: e => sink.close(e), error: e => sink.error(e), start: () => { } };
    this.source = { cancel: async e => { queue.length = 0; await src.cancel?.(e); } };
    let p;
    try { p = src.pull(face); } catch (e) { sink.error(e); return; }
    if (isObject(p) && typeof p.then === "function") p.then(() => sink.end(), e => sink.error(e));
  }
}

// a file in pieces, so that a large one is never in memory at once
const PIECE = 65536;
const pieces = blob => { let at = 0; const n = blob.size; return { now() { const b = N.bytesOf(blob.slice(at, at + PIECE)[N.stored]()); at += b.length; return b; }, more: () => at < n, async read() { if (at >= n) return { done: true }; const value = this.now(); return value.length ? { done: false, value } : { done: true }; }, async cancel() { at = n; } }; };

const handlersOf = (o, names) => { const r = { self: o }; for (const k of names) { const f = o[k]; if (f === U) continue; if (typeof f !== "function") throw arg(k + " must be a function"); r[k] = f; } return r; };
class HTMLRewriter {
  #elements = []; #documents = [];
  static { self = (o) => isObject(o) && #elements in o; lists = o => [o.#elements.slice(), o.#documents.slice()]; }
  on(selector, handlers) {
    check(this);
    if (selector === U || selector === null) throw arg("Expected string");
    const s = String(selector).toWellFormed();
    if (nesting(s) > 32) throw failed("Selector is nested too deeply.");
    const l = parseSelector(s);
    if (!isObject(handlers)) throw arg("HTMLRewriter.on() expects an object of handlers as its second argument");
    const h = handlersOf(handlers, ["element", "comments", "text"]);
    h.selector = l;
    this.#elements.push(h);
    return this;
  }
  onDocument(handlers) {
    check(this);
    if (!isObject(handlers)) throw arg("HTMLRewriter.onDocument() expects an object of handlers");
    this.#documents.push(handlersOf(handlers, ["doctype", "comments", "text", "end"]));
    return this;
  }
  transform(input) {
    check(this);
    const [elements, documents] = [this.#elements.slice(), this.#documents.slice()];
    if (input instanceof G.Response) return rewrite(input, elements, documents);
    const isText = typeof input === "string";
    if (!isText && !(input instanceof ArrayBuffer || input instanceof SharedArrayBuffer || ArrayBuffer.isView(input))) throw arg("Expected Response or Body");
    const p = parserOf(elements, documents, isText ? "a string" : "an ArrayBuffer");
    finish(p.write(isText ? bin(input) : toBin(N.bytesOf(input)), true));
    finish(p.end());
    const s = p.take();
    if (isText) return text(s);
    const b = toBytes(s);
    return b.byteLength === b.buffer.byteLength ? b.buffer : b.slice().buffer;
  }
}
var self, lists;
const check = o => { if (!self(o)) throw N.coded(TE, "ERR_INVALID_THIS", "Expected this to be instanceof HTMLRewriter, but received an instance of " + (isObject(o) ? o.constructor?.name ?? "Object" : typeof o)); };
const rewrite = (r, elements, documents) => {
  const x = N.bodyOf(r);
  if (x.failed && !x.s) throw x.failed[0];
  if (x.from?.err) throw x.from.err;
  if (x.used) throw arg("Response body already used");
  if (x.s && (x.s.locked || N.streamState(x.s).dist)) throw N.coded(Error, "ERR_STREAM_ALREADY_FINISHED", "Stream already used, please create a new one");
  const pipe = new Pipe(parserOf(elements, documents)), cell = { b: U, lazy: pipe, type: x.text || r.headers.has("content-type") ? x.type : U, text: x.text, kind: x.s ? U : x.kind };
  const out = G.Response[N.remade](cell, { status: r.status || 200, statusText: r.statusText, headers: r.headers }, { url: r.url, status: r.status });
  pipe.cell = cell;
  if (x.s || x.lazy || x.blob && !x.blob[N.stored]) {
    const s = r.body, d = N.streamState(s).direct;
    x.used = true;
    const reader = s.getReader();
    if (d && !d.begun) { d.begun = true; pipe.direct(d.src); } else pipe.pump(reader)();
    return out;
  }
  if (x.blob?.where_ && x.blob.size > PIECE) {
    const f = pieces(x.blob), first = f.now();
    x.used = true;
    const next = pipe.pump(f);
    pipe.feed(first, () => pipe.paced(next));
    return out;
  }
  const b = x.b === null ? new U8(0) : x.b ? N.bytesOf(x.b) : N.bytesOf(x.blob[N.stored]());
  x.used = true;
  pipe.feed(b, () => pipe.end(), true);
  if (!pipe.done) cell.kind = U;
  return out;
};
shown(HTMLRewriter, "HTMLRewriter");
return { HTMLRewriter };
