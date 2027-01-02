// Headers, FormData, Response and Request: what they hold and how they are read. The network is not here.
const O = Object, TE = TypeError, U = undefined, E = (...a) => N.codeError(...a), custom = Symbol.for("nodejs.util.inspect.custom"), B = G.Buffer;
const obj = v => v !== null && (typeof v === "object" || typeof v === "function");
const names = ["accept", "accept-charset", "accept-encoding", "accept-language", "accept-ranges", "access-control-allow-credentials", "access-control-allow-headers", "access-control-allow-methods", "access-control-allow-origin", "access-control-expose-headers", "access-control-max-age", "access-control-request-headers", "access-control-request-method", "age", "authorization", "cache-control", "connection", "content-disposition", "content-encoding", "content-language", "content-length", "content-location", "content-range", "content-security-policy", "content-security-policy-report-only", "content-type", "cookie", "cookie2", "cross-origin-embedder-policy", "cross-origin-opener-policy", "cross-origin-resource-policy", "dnt", "date", "default-style", "etag", "expect", "expires", "host", "icy-metaint", "icy-metadata", "if-match", "if-modified-since", "if-none-match", "if-range", "if-unmodified-since", "keep-alive", "last-event-id", "last-modified", "link", "location", "origin", "ping-from", "ping-to", "pragma", "proxy-authorization", "purpose", "range", "referer", "referrer-policy", "refresh", "report-to", "sec-fetch-dest", "sec-fetch-mode", "sec-websocket-accept", "sec-websocket-extensions", "sec-websocket-key", "sec-websocket-protocol", "sec-websocket-version", "server-timing", "set-cookie2", "strict-transport-security", "te", "timing-allow-origin", "trailer", "transfer-encoding", "upgrade", "upgrade-insecure-requests", "user-agent", "vary", "via", "x-content-type-options", "x-dns-prefetch-control", "x-frame-options", "x-xss-protection"];
const known = new Set(names), lower = new Map(names.map(k => [k, k]));    // LOWER: names as they were written before

class Headers {
  #m = new Map(); #c = []; #as = null;    // AS: how a name that is not a known one was written
  static { // known names first; SORTED: as fetch sends them, else as they came
    N.headerList = (h, sorted) => { const l = [], m = [...h.#m]; for (const x of sorted ? m.filter(x => known.has(x[0])).sort((a, b) => a[0] < b[0] ? -1 : 1) : m) if (known.has(x[0])) l.push(x); for (const c of h.#c) l.push(["set-cookie", c]); for (const x of [...h.#m].filter(x => !known.has(x[0])).map(x => [x[0], x[1], h.#as?.get(x[0]) ?? x[0]]).sort((a, b) => !sorted ? 0 : a[2] < b[2] ? -1 : 1)) l.push(x); return l; }; }
  #wrote(n, k) { if (!known.has(n) && !this.#m.has(n) && (k = String(k)) !== n) (this.#as ??= new Map).set(n, k); }
  constructor(i) {
    if (i === U || i === null && arguments.length === 0) return;
    if (!obj(i)) throw E("ERR_INVALID_ARG_TYPE", "init", ["Headers", "Array", "Object"], i);
    if (i instanceof Headers && i[Symbol.iterator] === Headers.prototype[Symbol.iterator]) { for (const [k, v] of i.#m) this.#m.set(k, v); this.#c = i.#c.slice(); this.#as = i.#as && new Map(i.#as); return; }
    if (typeof i[Symbol.iterator] === "function") { for (const p of i) { const a = obj(p) ? [...p] : []; if (a.length !== 2) throw new TE("Header sub-sequence must contain exactly two items"); this.append(a[0], a[1]); } return; }
    for (const k of Reflect.ownKeys(i)) { const d = O.getOwnPropertyDescriptor(i, k); if (!d?.enumerable) continue; if (typeof k === "symbol") throw new TE("Cannot convert a symbol to a string"); const v = i[k]; if (Array.isArray(v) && k.toLowerCase() === "set-cookie") for (const x of v) this.append(k, x); else this.append(k, v); }
  }
  static #key(k) { if (typeof k === "symbol") throw new TE("Cannot convert a symbol to a string"); k = String(k); const q = lower.get(k); if (q !== U) return q; if (!/^[!#$%&'*+\-.^_`|~A-Za-z0-9]+$/.test(k)) throw new TE("Invalid header name: '" + k + "'"); const n = k.toLowerCase(); if (lower.size < 500 && k.length < 64) lower.set(k, n); return n; }
  static #val(k, v) { v = String(v); if (v === "" || v.charCodeAt(0) > 32 && v.charCodeAt(v.length - 1) > 32 && !/[\0\n\r]|[^\0-\xff]/.test(v)) return v; v = v.replace(/^[\t\n\r ]+|[\t\n\r ]+$/g, ""); if (/[\0\n\r]|[^\0-\xff]/.test(v)) throw new TE("Header '" + k + "' has invalid value"); return v; }
  append(k, v) { few(arguments.length, 2); const n = Headers.#key(k); v = Headers.#val(k, v); this.#wrote(n, k); if (n === "set-cookie") this.#c.push(v); else { const o = this.#m.get(n); this.#m.set(n, o === U ? v : o + (n === "cookie" ? "; " : ", ") + v); } }
  set(k, v) { few(arguments.length, 2); const n = Headers.#key(k); v = Headers.#val(k, v); this.#wrote(n, k); if (n === "set-cookie") this.#c = [v]; else this.#m.set(n, v); }
  get(k) { few(arguments.length, 1); const n = Headers.#key(k); return n === "set-cookie" ? this.#c.length ? this.#c.join(", ") : null : this.#m.get(n) ?? null; }
  has(k) { few(arguments.length, 1); const n = Headers.#key(k); return n === "set-cookie" ? this.#c.length > 0 : this.#m.has(n); }
  delete(k) { few(arguments.length, 1); const n = Headers.#key(k); if (n === "set-cookie") this.#c = []; else this.#m.delete(n); }
  getAll(k) { if (String(k).toLowerCase() !== "set-cookie") throw new TE("Only \"set-cookie\" is supported."); return this.#c.slice(); } getSetCookie() { return this.#c.slice(); }
  get count() { return this.#m.size + this.#c.length; }
  #list() { const l = [...this.#m].sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0); for (const c of this.#c) l.push(["set-cookie", c]); return l; }
  toJSON() { const o = {}; for (const [k, v] of this.#m) if (known.has(k)) o[k] = v; if (this.#c.length) o["set-cookie"] = this.#c.slice(); for (const [k, v] of this.#m) if (!known.has(k)) { if (k === "__proto__") N.define(o, k, { value: v, enumerable: true, writable: true, configurable: true }); else o[k] = v; } return o; }
  forEach(f, self) { if (typeof f !== "function") throw new TE("Cannot call callback on a non-function"); for (const [k, v] of this.#list()) f.call(self, v, k, this); }
  entries() { return step(this.#list(), x => x, "Headers"); } keys() { return step(this.#list(), x => x[0], "Headers"); } values() { return step(this.#list(), x => x[1], "Headers"); }
  [custom](d, o) { const j = this.toJSON(), k = O.keys(j); return k.length ? "Headers {\n" + k.map(n => "  " + JSON.stringify(n) + ": " + (Array.isArray(j[n]) ? "[ " + j[n].map(x => JSON.stringify(x)).join(", ") + " ]" : JSON.stringify(j[n])) + ",\n").join("") + "}" : "Headers {}"; }
}
const few = (n, m) => { if (n < m) { throw N.coded(TE, "ERR_MISSING_ARGS", "Not enough arguments"); } };
const iters = {};
const step = (l, f, name) => { const p = iters[name] ??= O.create(Iterator.prototype, { next: { value: function next() { return this.step(); }, writable: true, enumerable: true, configurable: true }, [Symbol.toStringTag]: { value: name + " Iterator", configurable: true } }), it = O.create(p); let i = 0; N.define(it, "step", { value: () => i < l.length ? { value: f(l[i++]), done: false } : { value: U, done: true } }); return it; };
N.define(Headers.prototype, Symbol.iterator, { value: Headers.prototype.entries, writable: true, configurable: true });

const usv = s => String(s).toWellFormed();
// a file that may have no name
const fileOf = (parts, name, type) => { const f = new File(parts, name ?? "", { type, lastModified: 0 }); if (!name) N.define(f, "name", { value: U, writable: true, configurable: true }); return f; };
class FormData {
  #l = [];
  constructor(f) { if (f !== U) throw new TE("FormData constructor: Argument 1 is not supported"); }
  static #val(v, name) { if (v instanceof Blob) { if (name === U) { return v instanceof File || v.where_ ? v : fileOf([v], v.name === U ? U : usv(v.name), v.type); } return new File([v], usv(name), { type: v.type }); } return String(v).toWellFormed?.() ?? String(v); }
  append(k, v, n) { few(arguments.length, 2); this.#l.push([usv(k), FormData.#val(v, n)]); }
  set(k, v, n) { few(arguments.length, 2); k = usv(k); v = FormData.#val(v, n); const i = this.#l.findIndex(x => x[0] === k); if (i < 0) this.#l.push([k, v]); else { this.#l[i] = [k, v]; this.#l = this.#l.filter((x, j) => j <= i || x[0] !== k); } }
  get(k) { few(arguments.length, 1); k = usv(k); return this.#l.find(x => x[0] === k)?.[1] ?? null; } getAll(k) { few(arguments.length, 1); k = usv(k); return this.#l.filter(x => x[0] === k).map(x => x[1]); }
  has(k) { few(arguments.length, 1); k = usv(k); return this.#l.some(x => x[0] === k); } delete(k) { few(arguments.length, 1); k = usv(k); this.#l = this.#l.filter(x => x[0] !== k); }
  get length() { return this.#l.length; }
  forEach(f, self) { if (typeof f !== "function") throw new TE("Cannot call callback on a non-function"); for (const [k, v] of this.#l) f.call(self, v, k, this); }
  entries() { return step(this.#l, x => x.slice(), "FormData"); } keys() { return step(this.#l, x => x[0], "FormData"); } values() { return step(this.#l, x => x[1], "FormData"); }
  toJSON() { const o = {}; for (const [k, v] of this.#l) if (O.hasOwn(o, k)) { if (!Array.isArray(o[k])) o[k] = [o[k]]; o[k].push(v); } else o[k] = v; return o; }
  static from(v, b) { const s = typeof v === "string" ? v : v instanceof Blob ? N.bytesOf(v[N.stored]()) : N.bytesOf(v); return b === U ? decodeUrl(typeof s === "string" ? s : B.from(s).toString()) : decodeParts(typeof s === "string" ? B.from(s) : B.from(s.buffer, s.byteOffset, s.length), String(b)); }
  [custom](d, o) { const j = this.toJSON(), k = O.keys(j), one = v => typeof v === "string" ? JSON.stringify(v) : N.inspect(v).replace(/\n/g, "\n  "); return k.length ? "FormData {\n" + k.map(n => "  " + JSON.stringify(n) + ": " + (Array.isArray(j[n]) ? "[ " + j[n].map(one).join(", ") + " ]" : one(j[n])) + ",\n").join("") + "}" : "FormData {}"; }
}
N.define(FormData.prototype, "toJSON", { writable: false });
N.define(FormData.prototype, Symbol.iterator, { value: FormData.prototype.entries, writable: true, configurable: true });
const ends = s => s.replace(/\r\n|\r|\n/g, "\r\n"), escFile = s => s.replace(/\r/g, "%0D").replace(/\n/g, "%0A").replace(/"/g, "%22");
const esc = s => s.replace(/\r\n|\r|\n/g, "%0D%0A").replace(/"/g, "%22");
const encodeParts = f => {
  const b = "----WebKitFormBoundary" + Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join(""), out = [];
  for (const [k, v] of f) { let h = "--" + b + "\r\nContent-Disposition: form-data; name=\"" + esc(k) + "\""; if (typeof v === "string") out.push(B.from(h + "\r\n\r\n" + ends(v))); else { h += "; filename=\"" + escFile(v.name ?? "") + "\"\r\nContent-Type: " + (/^(?:text\/[a-z]+|application\/json)$/.test(v.type) ? v.type + ";charset=utf-8" : v.type || "application/octet-stream") + "\r\n\r\n"; out.push(B.from(h), N.bytesOf(v[N.stored]())); } out.push(B.from("\r\n")); }
  out.push(B.from("--" + b + "--\r\n"));
  return [N.join(out), "multipart/form-data; boundary=" + b];
};
const wrong = () => { return N.coded(TE, "ERR_FORMDATA_PARSE_ERROR", "Can't decode form data from body because of incorrect MIME type/boundary"); };
const decodeUrl = s => { const f = new FormData; for (const [k, v] of new URLSearchParams(s)) f.append(k, v); return f; };
// the type of a part that is a file, if it is not the one it was sent with: by its name, where a browser would run it, or its first bytes
const essence = t => t.replace(/;.*$/s, "").replace(/^[ \t]+|[ \t]+$/g, ""), guessed = new WeakSet;
const byExt = e => { const t = Bun.file("x." + e).type; return t === "application/octet-stream" ? null : t; };
const runs = n => { const t = n.replace(/[. \/\\]+$/, ""), i = t.lastIndexOf("."); if (i < 0) return null; const e = /^[A-Za-z0-9_~-]*/.exec(t.slice(i + 1))[0].toLowerCase(); return /^(s?html|html?|xht|xhtml|svgz?|xml|xslt?|[mc]?js)$/.test(e) ? byExt(e) : null; };
const MAGIC = [["BM", "image/bmp"], ["\xff\xd8\xff", "image/jpeg"], ["II*\0", "image/tiff"], ["MM\0*", "image/tiff"], ["GIF89a", "image/gif"], ["\x89PNG\r\n\x1a\n", "image/png"]];
const typeOver = (n, t, d) => {
  const e = essence(t), x = runs(n);
  if (e === "" || e === "application/octet-stream") { const m = /[^\/]\.([^.\/]+)$/.exec(n), head = d.toString("latin1", 0, 8); return (m && byExt(m[1])) ?? x ?? MAGIC.find(m => head.startsWith(m[0]))?.[1] ?? null; }
  if (x === null) return null;
  const k = essence(x);
  if (k === "application/xml" && (e === "text/xml" || e === "image/svg+xml")) return null;
  return k === "application/xml" && t.startsWith("application/") ? /xml$/.test(t) || /xml$/.test(e) ? null : x : k !== e ? x : null;
};
N.guessed = b => guessed.has(b);
// the parser of Bun: what ends the form is looked for first, from the end; a part without a name is left out
const decodeParts = (d, b) => {
  const f = new FormData, fail = t => N.coded(TE, "ERR_FORMDATA_PARSE_ERROR", "FormData parse error " + t), l1 = s => B.from(s, "latin1"), trim = (s, c) => { let i = 0, n = s.length; while (i < n && c.includes(s[i])) i++; while (n > i && c.includes(s[n - 1])) n--; return s.slice(i, n); };
  if (B.byteLength(b) + 4 > 76) throw fail("boundary is too long");
  const end = d.lastIndexOf("--" + b + "--"), sep = B.from("--" + b + "\r\n"), gap = l1("\r\n\r\n");
  if (end < 0) throw fail("missing final boundary");
  d = d.subarray(0, end);
  for (let i = d.indexOf(sep), n; i >= 0; i = n) {
    i += sep.length;
    n = d.indexOf(sep, i);
    const part = d.subarray(i, n < 0 ? d.length : n), h = part.indexOf(gap);
    if (h < 0) throw fail("is missing header end");
    let name = "", file, type = "";
    for (const line of part.latin1Slice(0, h).split("\r\n")) {
      const c = line.indexOf(":");
      if (c < 0) throw fail("is missing header colon separator");
      const key = line.slice(0, c).toLowerCase();
      let v = line.slice(c + 1);
      if (key === "content-disposition") {
        v = trim(v, " \t");
        if (/^form-data;/i.test(v)) v = trim(v.slice(10), " \t");
        for (let q; (q = v.indexOf("=")) >= 0;) {
          const k = trim(v.slice(0, q), " \t;").toLowerCase();
          v = v.slice(q + 1);
          if (v[0] === "\"") v = v.slice(1);
          let j = 0;
          while (j < v.length && v[j] !== "\"") j += v[j] === "\\" && v[j + 1] === "\"" ? 2 : 1;
          const x = v.slice(0, j);
          v = v.slice(j + 1);
          if (k === "name") name = x; else if (k === "filename") file = x;
          if (name && file !== U || (q = v.indexOf(";")) < 0) break;
          v = v.slice(q + 1);
        }
      } else if (key === "content-type" && v && !type) { const t = trim(v, "; \t"); if (/^[\t\x20-\x7e]*$/.test(t)) type = t; }
    }
    if (!name) continue;
    let body = part.subarray(h + 4);
    if (body.length > 1 && body[body.length - 2] === 13 && body[body.length - 1] === 10) body = body.subarray(0, -2);
    const k = l1(name).toString();
    if (file !== U) {
      const n = l1(file).toString();
      type = type.toLowerCase();
      if (/,.*\//.test(type)) type = "";    // a browser takes the last type of `image/png;, text/html`
      const over = typeOver(l1(file).toString("latin1"), type, body), x = fileOf([body], n, over ?? type);
      if (type && x.type !== type) x.type = over ?? type;
      if (over !== null && !(essence(over) === "text/javascript" && /^(text|application)\/(x-)?(java|ecma)script$/.test(essence(type)) && /^[; \t]*(charset=(utf-8|"utf-8")[; \t]*)?$/.test(type.slice(essence(type).length)))) guessed.add(x);
      f.append(k, x);
    } else f.append(k, body.toString());
  }
  return f;
};

// ---- a body: nothing, bytes or a stream
const S = Symbol(), TEXT = "text/plain;charset=utf-8";
const body = (v, how) => {
  if (v === U || v === null) return { b: null };
  if (typeof v === "string") return { b: B.from(v), type: TEXT, text: true };
  if (v instanceof ReadableStream) { if (v.locked || N.streamState(v).dist) { throw new TE("Body object should not be disturbed or locked"); } return { s: v, made: true }; }
  if (v instanceof Blob) return { blob: v, guess: guessed.has(v), type: WITH.includes(v.type) ? v.type + ";charset=utf-8" : v.type || U, kind: v.where_ ? U : v.type || U };
  if (N.imageBody) { const r = N.imageBody(v); if (r) return r; }
  if (v instanceof FormData) { const [b, type] = encodeParts(v); return { b, type, form: true }; }
  if (v instanceof URLSearchParams) return { b: B.from(String(v)), type: "application/x-www-form-urlencoded;charset=UTF-8", form: true };
  if (v instanceof ArrayBuffer || v instanceof SharedArrayBuffer || ArrayBuffer.isView(v)) { const b = N.bytesOf(v), c = new Uint8Array(b.length); c.set(b); return { b: c }; }
  if (v instanceof Response || v instanceof Request) return body(v.body);
  const it = N.streamOf(v);
  if (it) return { made: true, s: it };
  return { b: B.from(`${v}`), type: TEXT };
};
// what an async generator, or an object that is asked like one, gives; undefined for any other value
N.streamOf = v => {
  if (typeof v === "function" && v.constructor?.name === "AsyncGeneratorFunction") v = v();
  if (typeof v?.[Symbol.asyncIterator] === "function") { const it = v[Symbol.asyncIterator](); return new ReadableStream({ async pull(c) { const r = await it.next(); if (r.done) c.close(); else c.enqueue(typeof r.value === "string" ? B.from(r.value) : r.value); }, cancel() { return it.return?.(); } }); }
};
const used = () => { return N.coded(TE, "ERR_BODY_ALREADY_USED", "Body already used"); };
N.bodyBlob = v => { const x = v?.[S]; return x?.blob ?? (x?.s && !N.streamState(x.s).dist ? N.fileOf?.get(x.s) : U); };    // the shell opens a file that is a body, or whose stream is one, itself
const isUsed = x => x.used || !!x.s && !x.from?.idle && N.streamState(x.s).dist;
const bytes = x => x.b ? N.bytesOf(x.b) : x.blob ? N.bytesOf(x.blob[N.stored]()) : new Uint8Array(0);
const read = async x => { if (isUsed(x) || x.s?.locked) throw used(); if (x.b === null) return new Uint8Array(0); x.used = true; if (x.lazy) return x.lazy.read(); if (x.s) return N.readAll(x.s, "bytes"); if (x.blob && !x.blob[N.stored]) return x.blob.bytes(); return bytes(x); };
const own = b => { const u = new Uint8Array(b.length); u.set(b); return u; };
const str = b => new TextDecoder().decode(b);
const json = b => { const s = str(b); if (s === "") throw new SyntaxError("Unexpected end of JSON input"); return N.parseBytes(s); };
const mine = (o, n) => { const x = o?.[S]; if (!x) { throw N.coded(TE, "ERR_INVALID_THIS", "Expected this to be instanceof " + n); } return x; };
const mixin = C => {
  const P = {
    get body() { const x = mine(this, C.name); if (x.b === null) return null; if (x.lazy && !x.used) { x.s = x.lazy.stream(); x.lazy = U; } if (!x.s && x.blob?.where_ && !x.used) { const was = { blob: x.blob }; x.s = x.blob.stream(); N.streamState(x.s).kept = was; x.b = x.blob = U; } if (!x.s) { const d = bytes(x), was = x.used; x.s = new ReadableStream({ type: "bytes", pull(c) { if (d.length) c.enqueue(own(d)); c.close(); c.byobRequest?.respond(0); } }); N.streamState(x.s).kept = { b: d, text: x.text, type: x.type }; x.b = x.blob = U; if (was) x.s.getReader().cancel(); } return x.s; },
    get bodyUsed() { return isUsed(mine(this, C.name)); },
    textStream() { const b = mine(this, C.name); if (isUsed(b) || b.s?.locked) throw used(); return (this.body ?? new ReadableStream({ start(c) { c.close(); } })).pipeThrough(new TextDecoderStream()); },
    async text() { return str(await read(mine(this, C.name))); }, async json() { return json(await read(mine(this, C.name))); }, async arrayBuffer() { return own(await read(mine(this, C.name))).buffer; }, async bytes() { return own(await read(mine(this, C.name))); },
    async blob() { const x = mine(this, C.name), h = this.headers.get("content-type"), type = h !== null && h !== x.type ? WITH.includes(h) ? h + ";charset=utf-8" : h : x.kind ?? x.type ?? (x.b === null || x.made ? "" : TEXT), r = new Blob([await read(x)]); r.type = type; return r; },
    async formData() { const x = mine(this, C.name), t = this.headers.get("content-type") ?? ""; if (/^application\/x-www-form-urlencoded/i.test(t)) return decodeUrl(str(await read(x))); const b = /^multipart\/form-data\s*;.*?boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(t); if (!b) throw wrong(); const d = await read(x); return decodeParts(B.from(d.buffer, d.byteOffset, d.length), b[1] ?? b[2]); },
  };
  for (const k of O.keys(P)) { const d = O.getOwnPropertyDescriptor(P, k), f = d.value; if (f) d.value = { [k]() { mine(this, C.name); return f.call(this); } }[k]; N.define(C.prototype, k, { ...d, enumerable: true }); }
};
const copy = x => { if (isUsed(x) || x.s?.locked) throw N.coded(TE, "ERR_BODY_ALREADY_USED", "Body is disturbed or locked"); if (x.lazy) { x.s = x.lazy.stream(); x.lazy = U; } if (x.s) { const k = N.streamState(x.s).kept, [a, b] = x.s.tee(); x.s = a; if (k) N.streamState(a).kept = N.streamState(b).kept = k; return { ...x, s: b }; } return { ...x }; };
const size = x => x.b ? x.b.length : x.blob ? x.blob.size : x.from && !x.from.err && !x.used ? x.from.expected ?? 0 : 0;
const WITH = ["text/plain", "text/html", "text/css", "text/javascript", "application/json"];
const sized = x => x.blob?.where_ && typeof x.blob.where_() === "string" && !N.builtin("fs").statSync(x.blob.where_(), { throwIfNoEntry: false })?.isFile() ? "" : " (" + N.human(size(x)) + ")";
const MEMBERS = ["cancel", "getReader", "pipeThrough", "pipeTo", "tee", "values", "blob", "bytes", "json", "text"];
const stream = s => { const t = N.streamState(s), l = ["locked: " + s.locked, ...MEMBERS.map(k => k + ": [Function: " + k + "]"), "[Symbol(Symbol.asyncIterator)]: [Function: values]", "[Symbol(nodejs.stream.readable)]: " + (t.s === "readable"), "[Symbol(nodejs.stream.errored)]: " + (t.s === "errored"), "[Symbol(nodejs.stream.disturbed)]: " + !!t.dist, "[Symbol(nodejs.util.inspect.custom)]: [Function: anonymous]"]; return "  ReadableStream {\n" + l.map(x => "    " + x + ",\n").join("") + "  }"; };
const inner = x => x.blob ? "  " + ind(x.blob[custom]()) : x.b ? "  Blob (" + N.human(size(x)) + ")" : x.s && !x.used && !x.from?.err ? stream(x.s) : null;
const ind = s => s.replace(/\n/g, "\n  ");

class Response {
  #h; #i;
  constructor(b = null, o) {
    if (o !== U && o !== null && !obj(o) && typeof o !== "number") throw new TE("Failed to construct 'Response': The provided body value is not of type 'ResponseInit'");
    const i = typeof o === "number" ? { status: o } : o ?? {};
    let s = i.status;
    if (s === U) s = 200; else { s = Number(s); if (!(s === 101 || s >= 200 && s <= 599)) throw new RangeError("The status provided (" + (Number.isFinite(s) ? Math.trunc(s) : 0) + ") must be 101 or in the range of [200, 599]"); s = Math.trunc(s); }
    this.#h = i.headers instanceof Headers || i.headers != null ? new Headers(i.headers) : new Headers;
    const x = body(b);
    N.define(this, S, { value: x, enumerable: false, writable: true });
    if (x.type && !x.text && !this.#h.has("content-type")) { this.#h.set("content-type", x.type); x.auto = true; }
    this.#i = { status: s, statusText: i.statusText === U ? "" : String(i.statusText), type: "default", url: "", redirected: false };
  }
  static json(v, o) { const s = JSON.stringify(v); if (s === U) throw new TE("Value is not JSON serializable"); const r = new Response(s, o); if (!r.headers.has("content-type")) r.headers.set("content-type", "application/json;charset=utf-8"); return r; }
  static redirect(u, o) {
    let s = typeof o === "number" ? Math.trunc(o) : 302, r;
    if (typeof o === "string" && /^30[12378]$/.test(o)) s = +o;
    if (o !== null && typeof o === "object") { r = new Response(null, o.status === U ? { ...o, headers: o.headers, status: 302 } : o); s = r.status; }
    if (s !== 301 && s !== 302 && s !== 303 && s !== 307 && s !== 308 && !(r && s === 200)) throw new RangeError("Failed to execute 'redirect' on 'Response': Invalid status code");
    r ??= new Response(null, { status: s });
    u = u === U ? "" : String(u);
    try { u = new URL(u).href; } catch {}
    r.headers.set("Location", u);
    return r;
  }
  static { N.located = (r, url) => { r.#i.url = url; return r; }; }
  static error() { const r = new Response(null); r.#i.status = 0; r.#i.type = "error"; return r; }
  static [N.remade = Symbol()](b, i, extra) { const r = new Response(null, i); r[S] = b; O.assign(r.#i, extra); return r; }
  get status() { return this.#i.status; } get ok() { return this.#i.status >= 200 && this.#i.status < 300; } get statusText() { return this.#i.statusText; } get type() { return this.#i.type; } get url() { return this.#i.url; } get redirected() { return this.#i.redirected; } get headers() { return this.#h; }
  clone() { const r = new Response(null, { headers: this.#h }); r[S] = copy(this[S]); r.#i = { ...this.#i }; return r; }
  [custom]() { const b = inner(this[S]); return "Response" + sized(this[S]) + " {\n  ok: " + this.ok + ",\n  url: " + JSON.stringify(this.url) + ",\n  status: " + this.status + ",\n  statusText: " + JSON.stringify(this.statusText) + ",\n  headers: " + ind(this.#h[custom]()) + ",\n  redirected: " + this.redirected + ",\n  bodyUsed: " + this.bodyUsed + (b ? ",\n" + b : "") + "\n}"; }
}
const METHODS = new Set("ACL BIND CHECKOUT CONNECT COPY DELETE GET HEAD LINK LOCK M-SEARCH MERGE MKACTIVITY MKCALENDAR MKCOL MOVE NOTIFY OPTIONS PATCH POST PROPFIND PROPPATCH PURGE PUT QUERY REBIND REPORT SEARCH SOURCE SUBSCRIBE TRACE UNBIND UNLINK UNLOCK UNSUBSCRIBE".split(" "));
class Request {
  #h; #i; #s;
  constructor(u, o) {
    if (!arguments.length) throw new TE("Failed to construct 'Request': 1 argument required, but only 0 present.");
    const from = u instanceof Request ? u : null;
    if (!from && obj(u) && !(u instanceof URL) && typeof u.url === "string") { o = { ...u, ...(o ?? {}) }; u = u.url; }
    o ??= {};
    let url = from ? from.url : String(u);
    if (!from) { if (url === "") throw new TE("Failed to construct 'Request': url is required."); try { url = new URL(url).href; } catch { throw N.coded(TE, "ERR_INVALID_URL", "Failed to construct 'Request': Invalid URL \"" + url + "\""); } }
    const m = o.method === U ? from ? from.method : "GET" : ((m, k) => METHODS.has(k = m.toUpperCase()) ? k : /^[!#$%&'*+.^_`|~\w-]+$/.test(m) ? m : "GET")(String(o.method));
    this.#i = { url, method: m, cache: o.cache ?? from?.cache ?? "default", mode: o.mode ?? from?.mode ?? "cors", credentials: o.credentials ?? from?.credentials ?? "include", redirect: o.redirect ?? from?.redirect ?? "follow" };
    this.#h = new Headers(o.headers ?? from?.headers ?? U);
    const x = o.body !== U && o.body !== null ? body(o.body) : from ? copy(from[S]) : { b: null };
    N.define(this, S, { value: x, enumerable: false, writable: true });
    if (x.type && !x.text && !this.#h.has("content-type")) this.#h.set("content-type", x.type);
    if (o.signal !== U && o.signal !== null && !(o.signal instanceof AbortSignal)) throw new TE("Failed to construct 'Request': signal is not of type AbortSignal.");
    this.#s = o.signal ?? from?.signal;
  }
  // one that came over the network: nothing is checked, and its signal is made when it is asked for
  static { N.requestOf = a => { const r = new Request("http://a/"); r.#i = { url: a.url, method: a.method, cache: "default", mode: "cors", credentials: "include", redirect: "follow" }; r.#h = a.headers; r[S] = a.body; r.#late = a.signal; return r; }; }
  #late;
  get url() { return this.#i.url; } get method() { return this.#i.method; } get headers() { return this.#h; } get cache() { return this.#i.cache; } get mode() { return this.#i.mode; } get credentials() { return this.#i.credentials; } get redirect() { return this.#i.redirect; } get referrer() { return ""; } get referrerPolicy() { return ""; } get integrity() { return ""; } get destination() { return ""; }
  get signal() { return this.#s ??= this.#late ? this.#late() : new AbortController().signal; }
  clone() { const r = new Request(this.url, { method: this.method, headers: this.#h, signal: this.#s }); r[S] = copy(this[S]); r.#i = { ...this.#i }; return r; }
  [custom]() { const b = inner(this[S]); return "Request" + sized(this[S]) + " {\n  method: " + JSON.stringify(this.method) + ",\n  url: " + JSON.stringify(this.url) + ",\n  headers: " + ind(this.#h[custom]()) + (b ? "\n" + b : "") + "\n}"; }
}
mixin(Response); mixin(Request);
const out = { Headers, FormData, Response, Request };
for (const k of O.keys(out)) { const P = out[k].prototype; N.define(P, Symbol.toStringTag, { value: k, configurable: true }); for (const n of Reflect.ownKeys(P)) if (typeof n === "string" && n !== "constructor") { const d = O.getOwnPropertyDescriptor(P, n); d.enumerable = true; N.define(P, n, d); } N.shown.add(out[k]); N.define(out[k], "length", { value: k === "Request" ? 1 : 0, configurable: true }); }
N.bodyOf = r => r[S];
N.formOf = async (b, t) => { if (/^application\/x-www-form-urlencoded/i.test(t)) return decodeUrl(str(b)); const m = /^multipart\/form-data\s*;.*?boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(t); if (!m) throw wrong(); return decodeParts(B.from(b.buffer, b.byteOffset, b.length), m[1] ?? m[2]); };
N.makeBody = body;
N.signalOf = r => r.signal;
N.readBody = read;
return out;
