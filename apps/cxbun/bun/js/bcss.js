// Style sheets in a bundle: what a sheet imports, loads and names, and the order of the sheets in an output.
// After src/bundler/linker_context/findImportedFilesInCSSOrder.rs and src/css/css_modules.rs of Bun 1.5.0 (MIT).
const B = N.bundle;
const IDENT = 1, FUNC = 2, AT = 3, HASH = 4, IDHASH = 5, STRING = 6, URLT = 8, DELIM = 10, COLON = 18, SEMI = 19, COMMA = 20, PARL = 23, PARR = 24, OPEN = 25, CLOSE = 26;
const URL64 = s => s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const hashOf = path => { const b = Buffer.alloc(4); b.writeUInt32LE(B.cssHash(path)); return URL64(b.toString("base64")); };
const CAN_LOCAL = new Set(["animation", "animation-name", "view-transition-name", "view-transition-class"]);
const NOT_LOCAL = new Set(["none", "auto", "initial", "inherit", "unset", "revert", "revert-layer", "default", "ease", "linear", "ease-in", "ease-out", "ease-in-out", "step-start", "step-end", "infinite", "normal", "reverse", "alternate", "alternate-reverse", "running", "paused", "forwards", "backwards", "both", "match-element"]);

// offsets in `text` are bytes of it as UTF-8: all work is done on a text of one char for each byte
class Sheet {
  constructor(path, pretty, text, local) {
    this.path = path; this.pretty = pretty; this.source = text;
    const s = this.raw = Buffer.from(text).toString("latin1");
    this.local = local; this.hash = local ? hashOf(pretty) : "";
    this.imports = []; this.urls = []; this.pre = []; this.layers = []; this.cuts = []; this.names = new Map(); this.composes = []; this.errors = []; this.legal = [];
    for (const m of !s.includes("/*") ? [] : s.matchAll(/"(?:\\[^]|[^"\\\n])*"|'(?:\\[^]|[^'\\\n])*'|\/\*[^]*?\*\//g)) if (m[0][0] === "/") { if (m[0][2] === "!" || /@license|@preserve/.test(m[0])) this.legal.push(m[0]); this.cuts.push([m.index, m.index + m[0].length, " "]); }
    this.t = B.cssTokens(text);
    this.at = 0;
    this.top();
  }
  error(text, offset, length = 1, warning = false) { this.errors.push({ text, offset, length, warning }); }
  kind(i = this.at) { return this.t[i * 4] ?? 0; }
  from(i = this.at) { return this.t[i * 4 + 1]; }
  to(i = this.at) { return this.t[i * 4 + 2]; }
  name(i = this.at) { return this.t[i * 4 + 3]; }
  // the index of the token that ends what begins at I: `;`, `{` or the end, outside of parentheses
  until(i) { let d = 0; for (; i * 4 < this.t.length; i++) { const k = this.kind(i); if (d === 0 && (k === SEMI || k === OPEN || k === CLOSE)) return i; if (k === FUNC || k === PARL || k === 21) d++; else if ((k === PARR || k === 22) && d) d--; } return i; }
  close(i) { let d = 0; for (; i * 4 < this.t.length; i++) { const k = this.kind(i); if (k === OPEN || k === FUNC || k === PARL || k === 21) d++; else if (k === CLOSE || k === PARR || k === 22) { if (--d === 0) return i; } } return i; }
  top() {
    let head = true, seen = false, strict = false;
    while (this.kind()) {
      const k = this.kind(), name = k === AT ? this.name().toLowerCase() : "";
      if (name === "import") {
        const end = this.until(this.at + 1);
        if (this.kind(end) === OPEN) { this.error("Unexpected token: {", this.from(end)); this.at = this.close(end) + 1; continue; }
        if (!head) this.error("@import rules must come before any other rules except @charset and @layer", this.to(), 1);
        this.readImport(this.at + 1, end);
        this.cuts.push([this.from(), this.kind(end) ? this.to(end) : this.raw.length, ""]);
        this.at = end + 1;
        seen = true;
        continue;
      }
      if (name === "charset") { const end = this.until(this.at); this.at = end + 1; continue; }
      if (name === "layer") {
        const end = this.until(this.at + 1);
        if (this.kind(end) !== OPEN) { const names = this.layerNames(this.at + 1, end); if (head && !seen) { this.pre.push(...names); strict = true; this.cuts.push([this.from(), this.kind(end) ? this.to(end) : this.raw.length, "", "pre"]); } }
        else head = false;
      } else head = false;
      this.rule([], []);
    }
    if (!this.imports.length) { this.pre = []; this.cuts = this.cuts.filter(c => c[3] !== "pre"); }
    void strict;
    const all = new Set(this.layers.filter(Boolean));
    this.layers = [...all];
    delete this.t;
  }
  layerNames(i, end) { const out = []; let s = ""; for (; i < end; i++) { if (this.kind(i) === COMMA) { out.push(s); s = ""; } else s += this.raw.slice(this.from(i), this.to(i)); } if (s) out.push(s); return out; }
  readImport(i, end) {
    const k = this.kind(i), r = { offset: this.from(i - 1), length: this.to(i) - this.from(i - 1) };
    if (k === STRING || k === URLT) { r.url = this.name(i); i++; }
    else if (k === FUNC && this.name(i).toLowerCase() === "url") { r.url = this.kind(i + 1) === STRING ? this.name(i + 1) : ""; r.length = this.to(Math.min(i + 2, end - 1)) - r.offset; i += this.kind(i + 1) === STRING ? 3 : 2; }
    else { this.error("Invalid @import rule", this.from(i) ?? this.raw.length); return; }
    if (i < end && this.kind(i) === IDENT && this.name(i).toLowerCase() === "layer") { r.layer = ""; i++; }
    else if (i < end && this.kind(i) === FUNC && this.name(i).toLowerCase() === "layer") { const e = this.close(i); r.layer = this.layerNames(i + 1, e).join(""); i = e + 1; }
    if (i < end && this.kind(i) === FUNC && this.name(i).toLowerCase() === "supports") { const e = this.close(i); r.supports = this.raw.slice(this.to(i), this.from(e)).trim(); i = e + 1; }
    r.media = i < end ? this.raw.slice(this.from(i), this.to(end - 1)).trim() : "";
    r.conditional = r.layer !== undefined || r.supports !== undefined || r.media !== "";
    this.imports.push(r);
  }
  url(i) {    // the url() at token I: what it names goes to `urls`; the index after it
    if (this.kind(i) === URLT) { this.urls.push({ from: this.from(i), to: this.to(i), url: this.name(i), offset: this.from(i), length: this.to(i) - this.from(i) }); return i + 1; }
    if (this.kind(i + 1) === STRING && this.kind(i + 2) === PARR) { this.urls.push({ from: this.from(i), to: this.to(i + 2), url: this.name(i + 1), offset: this.from(i), length: this.to(i + 2) - this.from(i) }); return i + 3; }
    return i + 1;
  }
  scoped(name) { if (!this.names.has(name)) this.names.set(name, { own: name + "_" + this.hash, from: [] }); return this.names.get(name).own; }
  isUrl(i) { return this.kind(i) === URLT || this.kind(i) === FUNC && /^(url|src)$/i.test(this.name(i)) && this.kind(i + 1) === STRING; }
  // one rule or declaration; LAYERS the names of the layers around it, INSIDE the classes of the style rules around it
  rule(layers, inside) {
    if (this.kind() === SEMI) { this.at++; return; }
    if (this.kind() === CLOSE) { this.error("Invalid selector. Empty selector is not allowed", this.from()); this.at++; return; }
    const start = this.at, end = this.until(start), isAt = this.kind() === AT, name = isAt ? this.name().toLowerCase().replace(/^-(webkit|moz|o|ms)-/, "") : "";
    if (isAt) {
      for (let i = start + 1; i < end;) i = this.isUrl(i) ? this.url(i) : i + 1;
      if (name === "import" && !this.path.includes("/node_modules/")) this.error("@import is only valid at the top level", this.to(start));
      let deeper = layers;
      if (name === "layer") { const names = this.layerNames(start + 1, end); if (this.kind(end) === OPEN) { const full = layers && names.length ? [...layers, names[0]] : null; if (layers && full) this.layers.push(full.join(".")); deeper = layers && full; } else if (layers) for (const n of names) this.layers.push([...layers, n].join(".")); }
      if (name === "media" || name === "supports" || name === "container") deeper = layers;
      if (name === "keyframes" && this.local && end > start + 1) { const i = start + 1; if (this.kind(i) === IDENT || this.kind(i) === STRING) this.cuts.push([this.from(i), this.to(i), this.scoped(this.name(i))]); }
      if (this.kind(end) !== OPEN) { this.at = end + 1; return; }
      this.at = end + 1;
      if (name === "keyframes") { this.at = this.close(end) + 1; for (let i = end + 1; i < this.at;) i = this.isUrl(i) ? this.url(i) : i + 1; return; }
      this.body(deeper, inside);
      return;
    }
    if (this.kind(end) === OPEN) {
      const own = this.selector(start, end);
      this.at = end + 1;
      this.body(layers, own);
      return;
    }
    this.declaration(start, end, inside);
    this.at = this.kind(end) === SEMI ? end + 1 : end;
  }
  body(layers, inside) { while (this.kind() && this.kind() !== CLOSE) this.rule(layers, inside); if (this.kind()) this.at++; else this.open = true; }
  selector(i, end) {
    const own = [];
    let simple = true, count = 0;
    if (!this.path.includes("/node_modules/")) for (let j = i; j + 1 < end; j++) if (this.kind(j) === DELIM && this.raw[this.from(j)] === "&" && this.kind(j + 1) === IDENT && this.from(j + 1) === this.to(j)) this.error('A type selector cannot follow "&": CSS nesting does not join names like Sass does', this.from(j + 1), 1, !/^[-_]/.test(this.name(j + 1)));
    if (!this.local) return { own, simple: false, from: this.from(i) };
    for (; i < end; i++) {
      const k = this.kind(i);
      if (k === COLON && (this.kind(i + 1) === FUNC || this.kind(i + 1) === IDENT) && /^(local|global)$/.test(this.name(i + 1))) {
        const how = this.name(i + 1);
        if (this.kind(i + 1) === FUNC) { const e = this.close(i + 1); this.cuts.push([this.from(i), this.to(i + 1), ""], [this.from(e), this.to(e), ""]); if (how === "global") { i = e; simple = false; continue; } for (let j = i + 2; j < e; j++) this.local1(j, own); i = e; count++; }
        continue;
      }
      if (this.local1(i, own)) { count++; if (this.kind(i) === DELIM) i++; else simple = false; }
      else if (k !== COMMA) simple = false;
      else count = 0;
      if (count > 1) simple = false;
    }
    return { own, simple };
  }
  local1(i, own) {
    if (this.kind(i) === DELIM && this.raw[this.from(i)] === "." && this.kind(i + 1) === IDENT && this.from(i + 1) === this.to(i)) { const n = this.name(i + 1); this.cuts.push([this.from(i + 1), this.to(i + 1), escape(this.scoped(n))]); own.push(n); return true; }
    if (this.kind(i) === IDHASH) { this.cuts.push([this.from(i) + 1, this.to(i), escape(this.scoped(this.name(i)))]); return true; }
    return false;
  }
  declaration(i, end, inside) {
    const prop = this.kind(i) === IDENT ? this.name(i).toLowerCase().replace(/^-(webkit|moz|o|ms)-/, "") : "";
    if (prop === "composes" && this.local && this.kind(i + 1) === COLON) {
      const at = this.from(i), names = [];
      let j = i + 2, from;
      for (; j < end; j++) { if (this.kind(j) !== IDENT) break; if (this.name(j) === "from" && names.length) { j++; from = this.kind(j) === STRING ? { url: this.name(j), offset: this.from(j), length: this.to(j) - this.from(j) } : { global: true }; break; } names.push(this.name(j)); }
      if (!inside.own || !inside.own.length || !inside.simple) this.error(inside.own ? '"composes" only works inside single class selectors' : '"composes" is not valid here', at, 8);
      else { this.composes.push({ of: inside.own, names, from, offset: at }); for (const c of inside.own) for (const n of names) this.names.get(c).from.push({ name: n, from }); if (j < end && !from) this.error("Invalid declaration", this.from(j), 1); }
      this.cuts.push([at, this.kind(end) === SEMI ? this.to(end) : this.from(end) ?? this.raw.length, ""]);
      return;
    }
    if (this.kind(i) === IDENT && this.kind(i + 1) !== COLON && end > i) { if (i + 1 >= end) this.error(this.kind(end) ? "Unexpected end of input" : "Unexpected end of input", this.from(end) ?? this.raw.length); else this.error("Unexpected token: " + this.raw.slice(this.from(i + 1), this.to(i + 1)), this.to(i)); }
    const local = this.local && CAN_LOCAL.has(prop);
    for (let j = i + 1, d = 0; j < end;) {
      if (this.isUrl(j)) { j = this.url(j); continue; }
      const k = this.kind(j);
      if (k === FUNC || k === PARL) d++; else if (k === PARR) d--;
      if (local && d === 0 && (k === IDENT || k === STRING && prop.startsWith("animation")) && !NOT_LOCAL.has(this.name(j).toLowerCase())) this.cuts.push([this.from(j), this.to(j), escape(this.scoped(this.name(j)))]);
      j++;
    }
  }
  // the text to print: local names in place, without imports, every url() as it is to be
  text(urls) {
    const cuts = [...this.cuts.map(c => [c[0], c[1], Buffer.from(c[2]).toString("latin1")]), ...this.urls.map((u, i) => [u.from, u.to, "url(" + quote(urls[i] ?? u.url) + ")"])].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let s = "", at = 0;
    for (const [a, b, t] of cuts) { if (a < at) continue; s += this.raw.slice(at, a) + t; at = b; }
    return Buffer.from(s + this.raw.slice(at), "latin1").toString();
  }
  // what a local name is in JavaScript: the names it is composed of, then its own
  value(name, sheetOf, seen = new Set()) {
    const e = this.names.get(name), out = [];
    if (!e) return [];
    if (seen.has(e)) return [];
    seen.add(e);
    for (const c of e.from) { if (c.from?.global) { if (!out.includes(c.name)) out.push(c.name); continue; } const s = c.from ? sheetOf(this, c.from) : this; if (s) for (const x of s.value(c.name, sheetOf, seen)) if (!out.includes(x)) out.push(x); }
    if (!out.includes(e.own)) out.push(e.own);
    return out;
  }
}
const escape = s => s.replace(/^\d/, c => "\\3" + c + " ").replace(/[^\w\x80-\uffff\\ -]/g, c => "\\" + c);
const quote = s => '"' + Buffer.from(s).toString("latin1").replace(/["\\]/g, c => "\\" + c).replace(/\n/g, "\\a ") + '"';

// ---- conditions
const sameLayer = (a, b) => a.layer === b.layer && a.anon === b.anon;
const same = (a, b) => a.length === b.length && a.every((x, i) => sameLayer(x, b[i]) && x.supports === b[i].supports && x.media === b[i].media);
const redundant = (early, late) => {
  if (early.length < late.length) return false;
  for (let i = 0; i < late.length; i++) {
    const a = early[i], b = late[i];
    if (!sameLayer(a, b)) return false;
    const s = a.supports === b.supports, m = a.media === b.media;
    if (!(s && m || m && b.supports === undefined || s && b.media === "")) return false;
  }
  return early.slice(late.length).every(c => c.layer === undefined);
};
const lists = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const statement = (none, c) => c.length === 0 || c.length === 1 && none && c[0].layer && c[0].supports === undefined && c[0].media === "";

// SHEETS: the sheets that the output begins with; each has `links`: for each import { sheet }, { external } or {}
function order(sheets) {
  const path = [];
  let out = [], wip = [], anon = 0, outside = false;
  const norm = s => s === undefined ? s : s.replace(/\s+/g, " ").replace(/\s*([:,()<>=])\s*/g, "$1");
  const unloaded = c => { if (c.some(x => x.layer !== undefined)) out.push({ names: [], c }); };
  const visit = (s, c) => {
    if (path.includes(s)) return unloaded(c);
    path.push(s);
    if (s.pre.length) out.push({ names: s.pre, c });
    s.imports.forEach((r, i) => {
      const to = s.links[i];
      if (!to) return;
      const k = r.conditional ? [...c, { layer: r.layer, supports: norm(r.supports), media: norm(r.media), asSupports: r.supports, asMedia: r.media, anon: r.layer === "" ? ++anon : 0 }] : c;
      if (to.sheet) visit(to.sheet, k);
      else if (to.external !== undefined) { const a = k.findIndex(x => x.anon); if (a >= 0 && k.slice(a).some(x => x.layer)) out.push({ names: [], c: k }); out.push({ external: to.external, c: k }); outside = true; }
      else unloaded(k);
    });
    for (const x of s.composed ?? []) visit(x, c);
    out.push({ sheet: s, c });
    path.pop();
  };
  for (const s of sheets) visit(s, []);
  if (outside) {
    const isState = e => e.names !== undefined && statement(!e.names.length, e.c), goes = e => isState(e) || e.names !== undefined && !e.names.length;
    let head = true;
    for (const e of out) { if (isState(e) && head || e.external !== undefined) wip.push(e); head &&= goes(e); }
    head = true;
    for (const e of out) { if ((!isState(e) || !head) && e.external === undefined) wip.push(e); head &&= goes(e); }
    out = wip;
    wip = [];
  }
  const files = new Map(), links = new Map();
  for (let i = out.length - 1; i >= 0; i--) {
    const e = out[i];
    if (e.sheet) { let d = files.get(e.sheet); if (!d) files.set(e.sheet, d = []); if (d.some(x => redundant(e.c, x))) out[i] = { names: e.sheet.layers, c: e.c }; else d.push(e.c); }
    else if (e.external !== undefined) {
      let d = links.get(e.external); if (!d) links.set(e.external, d = []);
      if (d.some(x => redundant(e.c, x))) {
        const before = out.slice(0, i), copy = before.some(x => x.external === e.external && same(x.c, e.c));
        if (copy || !e.c.some(x => x.layer !== undefined) || statement(true, e.c) && !before.some(x => x.external !== undefined)) { out[i] = { names: [], c: copy ? [] : e.c }; continue; }
      }
      d.push(e.c);
    }
  }
  const seen = [];
  next: for (const e of out) {
    const hidden = e.c.some(x => x.anon);
    if (e.names) {
      if (!e.names.length && !hidden && wip.some(k => k.external !== undefined && same(k.c, e.c))) continue;
      if (!e.names.length) { let n = e.c.length; while (n && e.c[n - 1].layer === undefined) n--; e.c = e.c.slice(0, n); }
      if (!e.c.length && !e.names.length) continue;
    }
    const key = e.sheet ? e.sheet.layers : e.names ?? [];
    let d = seen.find(x => lists(x.key, key));
    if (!d) seen.push(d = { key, at: [] });
    for (let j = d.at.length - 1; j >= 0; j--) {
      const o = wip[d.at[j]];
      if (e.names && !(o.names !== undefined || (o.sheet ? !key.length : !hidden))) continue;
      if (!redundant(e.c, o.c)) continue;
      if (!e.names) {
        if (j === d.at.length - 1 && d.at[j] === wip.length - 1 && o.names && (!key.length || key === o.names) && same(e.c, o.c)) { wip.pop(); d.at.pop(); break; }
        wip.push(e);
      }
      continue next;
    }
    d.at.push(wip.length);
    wip.push(e);
  }
  return wip;
}
const open = c => (c.media ? "@media " + c.asMedia + "{" : "") + (c.supports !== undefined ? "@supports " + supports(c.asSupports) + "{" : "") + (c.layer !== undefined ? "@layer " + c.layer + "{" : "");
const supports = s => /^(not\b|\(|selector\()/i.test(s) ? s : "(" + s + ")";
const depth = c => (c.media ? 1 : 0) + (c.supports !== undefined ? 1 : 0) + (c.layer !== undefined ? 1 : 0);
const wrap = (c, body) => c.map(open).join("") + body + "}".repeat(c.reduce((n, x) => n + depth(x), 0));
const layerOrder = c => { let n = c.length; while (n && !c[n - 1].layer) n--; if (!n) return ""; const last = c[n - 1]; return wrap([...c.slice(0, n - 1), { ...last, layer: undefined }], "@layer " + last.layer + ";"); };
const condition = c => c ? (c.layer === undefined ? "" : c.layer === "" ? " layer" : " layer(" + c.layer + ")") + (c.supports !== undefined ? " supports(" + c.asSupports + ")" : "") + (c.media ? " " + c.asMedia : "") : "";

// nested style rules are written out, for browsers that do not know them
function flat(text) {
  const t = B.cssTokens(text), s = Buffer.from(text).toString("latin1"), n = t.length / 4;
  let i = 0, nested = false;
  const until = i => { let d = 0; for (; i < n; i++) { const k = t[i * 4]; if (d === 0 && (k === SEMI || k === OPEN || k === CLOSE)) return i; if (k === FUNC || k === PARL || k === 21) d++; else if ((k === PARR || k === 22) && d) d--; } return i; };
  const from = i => t[i * 4 + 1], to = i => t[i * 4 + 2], cut = (a, b) => a < b ? s.slice(from(a), to(b - 1)) : "";
  const parts = (a, b) => { const out = []; let d = 0, x = a; for (let j = a; j <= b; j++) { const k = t[j * 4]; if (j === b || k === COMMA && d === 0) { if (j > x) out.push([x, j]); x = j + 1; } else if (k === FUNC || k === PARL || k === 21) d++; else if (k === PARR || k === 22) d--; } return out; };
  const amp = j => t[j * 4] === DELIM && s[from(j)] === "&";
  // the selectors A to B inside of those of UP
  const join = (a, b, up) => parts(a, b).map(([x, y]) => {
    let out = "", at = from(x), any = false;
    const one = up.length === 1, plain = one && !/[\s>+~]/.test(up[0].replace(/\([^)]*\)|\[[^\]]*\]/g, ""));
    for (let j = x; j < y; j++) if (amp(j)) { any = true; const lead = j === x && one, tag = /^[a-zA-Z*]/.test(up[0]) && j > x && to(j - 1) === from(j); out += s.slice(at, from(j)) + (lead || plain && !tag ? up[0] : ":is(" + up.join(", ") + ")"); at = to(j); if (j + 1 < y && t[(j + 1) * 4] === IDENT && from(j + 1) === at) { const w = s.slice(at, to(j + 1)); out = out.slice(0, out.length - 0); out = out.replace(/(:is\([^]*\)|[^\s]+)$/, m => w + (/^[a-zA-Z*]/.test(m) ? ":is(" + m + ")" : m)); at = to(j + 1); } }
    out += s.slice(at, to(y - 1));
    return any ? out : (one ? up[0] : ":is(" + up.join(", ") + ")") + " " + out;
  });
  const group = new Set(["media", "supports", "layer", "container", "starting-style", "scope", "-moz-document", "document"]);
  const block = up => {    // the rules of a block, up to its end
    let out = "", own = "";
    const flush = () => { if (own) { out += up.join(", ") + "{" + own + "}"; own = ""; } };
    while (i < n && t[i * 4] !== CLOSE) {
      if (t[i * 4] === SEMI) { i++; continue; }
      const a = i, e = until(i), isAt = t[a * 4] === AT, name = isAt ? t[a * 4 + 3].toLowerCase() : "";
      if (e >= n || t[e * 4] !== OPEN) { if (isAt) { flush(); out += cut(a, e) + ";"; } else if (up) own += cut(a, e) + ";"; else out += cut(a, e) + (e < n && t[e * 4] === SEMI ? ";" : ""); i = e < n && t[e * 4] === SEMI ? e + 1 : e; continue; }
      if (isAt && !group.has(name)) { let d = 0, j = e; for (; j < n; j++) { const k = t[j * 4]; if (k === OPEN) d++; else if (k === CLOSE && --d === 0) break; } flush(); out += s.slice(from(a), j < n ? to(j) : s.length); i = j + 1; continue; }
      if (!isAt && t[(a + 1) * 4] === COLON && t[a * 4] === IDENT && t[a * 4 + 3].startsWith("--")) { let d = 0, j = a; for (; j < n; j++) { const k = t[j * 4]; if (k === OPEN) d++; else if (k === CLOSE && d-- === 0 || k === SEMI && d === 0) break; } own += cut(a, j) + ";"; i = j; continue; }
      i = e + 1;
      if (up) { nested = true; flush(); }
      if (isAt) out += cut(a, e) + "{" + block(up) + "}";
      else { const sel = up ? join(a, e, up) : parts(a, e).map(([x, y]) => { let r = "", at = from(x); for (let j = x; j < y; j++) if (amp(j)) { nested = true; r += s.slice(at, from(j)) + ":scope"; at = to(j); } return r + s.slice(at, to(y - 1)); }); out += block(sel) || sel.join(", ") + "{}"; }
      if (i >= n) return out; 
      i++;
    }
    if (up) flush();
    return out;
  };
  let out = "";
  while (i < n) { out += block(null); if (i < n) { out += "}"; i++; } }
  return nested ? Buffer.from(out, "latin1").toString() : text;
}
// the text of the sheets in ORDER; URLS(sheet): what stands in each url(); MINI: 1 white space, 2 syntax; SAY(sheet, status)
function print(list, { urls, mini, lower, say, bundle = true, legal = true, size }) {
  const ws = mini & 1, css = (t, s) => { const r = B.css(lower ? flat(t) : t, mini); if (r[0]) { say(s, r[0]); return ""; } return r[1]; }, last = (a, b) => { if (!a || !b || a.external !== undefined || b.external !== undefined) return 0; let n = 0; a.c.forEach((x, i) => { if (x.anon && b.c[i]?.anon === x.anon) n = i + 1; }); return n; };
  let out = "", gap = false;
  const notes = [];
  list.forEach((e, i) => {
    let code, c = e.c;
    if (e.external !== undefined) { let u = e.external; for (let k = c.length - 1; k > 0; k--) u = shortest("text/css", css('@import "' + u.replace(/["\\]/g, "\\$&") + '"' + condition(c[k]) + ";").trim()); code = css('@import "' + u.replace(/["\\]/g, "\\$&") + '"' + condition(c[0]) + ";"); }
    else if (e.names) code = css(e.names.length ? wrap(c, "@layer " + e.names.join(",") + ";") : layerOrder(c));
    else { const t = e.sheet.text(urls(e.sheet)); code = css(t, e.sheet).trim() === "" ? css(layerOrder(c), e.sheet) : c.length ? css(wrap(c, t), e.sheet) : css(t, e.sheet); for (const l of e.sheet.legal) if (!notes.includes(l)) notes.push(l); }
    if (code.trim() === "") code = "";
    // neighbours in one anonymous layer share its block
    const before = last(list[i - 1], e), after = last(e, list[i + 1]), levels = n => c.slice(0, n).reduce((s, x) => s + depth(x), 0);
    if (code && before) { let n = levels(before), at = 0; while (n--) at = code.indexOf("{", at) + 1; code = code.slice(at).replace(/^\n/, ""); }
    if (code && after) { let n = levels(after); code = code.trimEnd(); while (n--) code = code.slice(0, code.lastIndexOf("}")).trimEnd(); if (!ws) code += "\n"; }
    if (e.sheet && !ws && bundle) out += (gap ? "\n" : "") + "/* " + e.sheet.pretty.replace(/\*\//g, "*\\/") + " */\n";
    if (code) gap = true;
    if (size && e.sheet) size(e.sheet, Buffer.byteLength(code), code);
    out += code;
  });
  if (out && !out.endsWith("\n")) out += "\n";
  if (notes.length && legal) out += notes.map(l => Buffer.from(l, "latin1").toString() + "\n").join("");
  return out;
}
// a data: URL in the shorter of the two ways
const shortest = (mime, text) => {
  const b = Buffer.from(text), full = "data:" + mime + ";base64," + b.toString("base64"), t = b.toString();
  if (!b.equals(Buffer.from(t))) return full;
  const end = t.replace(/[\0-\x08\x0b\x0c\x0e-\x20]+$/, "").length;
  const plain = "data:" + mime + "," + t.replace(/[^]/g, (c, i) => c === "\t" || c === "\n" || c === "\r" || c === "#" || i >= end || c === "%" && /^[0-9a-f]{2}/i.test(t.slice(i + 1)) ? "%" + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0") : c);
  return Buffer.byteLength(plain) < full.length ? plain : full;
};
return { Sheet, order, print, shortest };
