// The Bun object, Blob and File. What is not here yet is undefined.
const Y = N.sys, TE = TypeError, U8 = Uint8Array, path = N.builtin("path"), { fileURLToPath, pathToFileURL } = N.builtin("url");
const fs = () => N.builtin("fs");
const join = parts => { let n = 0; for (const p of parts) n += p.length; const r = new U8(n); let at = 0; for (const p of parts) { r.set(p, at); at += p.length; } return r; };
const utf8 = s => new U8(N.encode(s, 0)), textOf = b => { const s = N.decode(b, 0, 0, b.length); return s.charCodeAt(0) === 0xfeff ? s.slice(1) : s; };
const stored = N.stored = Symbol("stored");
const partBytes = p => p instanceof Blob ? p[stored]() : typeof p !== "string" && (N.bufInfo(p, 0) !== undefined || N.viewInfo(p, 0) !== undefined) ? N.bytesOf(p) : utf8(String(p).toWellFormed());
// a size in words, as Bun writes it
N.human = n => {
  if (n === 0) return "0 KB";
  if (n < 512) return n + " bytes";
  const m = Math.min(Math.floor(Math.floor(Math.log2(n)) / 9), 8), v = n / 1000 ** m;
  return v.toFixed(Math.abs(v - Math.trunc(v)) <= 0.1 ? 1 : 2) + " " + " KMGTPEZY"[m] + "B";
};
class Blob {
  #b; #type;
  constructor(parts = [], o) { if (parts === null || typeof parts !== "object" || typeof parts[Symbol.iterator] !== "function" && N.viewInfo(parts, 0) === undefined && N.bufInfo(parts, 0) === undefined && !(parts instanceof Blob)) throw new TE("new Blob() expects an Array"); this.#b = Array.isArray(parts) || typeof parts[Symbol.iterator] === "function" && N.viewInfo(parts, 0) === undefined ? join([...parts].map(partBytes)) : partBytes(parts).slice(); const t = o?.type === undefined ? "" : String(o.type); this.#type = /[^\x20-\x7e]/.test(t) ? "" : t.toLowerCase(); }
  [stored]() { return this.#b; }
  get size() { return this[stored]().length; } get type() { return this.#type; } set type(t) { this.#type = t; }
  async text() { return textOf(this[stored]()); } async formData() { const b = await this.bytes(); G.FormData; return N.formOf(b, this.type); } async arrayBuffer() { return this[stored]().slice().buffer; } async bytes() { return this[stored]().slice(); } async json() { return JSON.parse(textOf(this[stored]())); }
  slice(a, b, t) { if (typeof a === "string") { t = a; a = b = undefined; } else if (typeof b === "string") { t = b; b = undefined; } return new Blob([this[stored]().slice(a, b)], { type: t }); }
  stream(n) { return new ReadableStream({ type: "bytes", pull: c => { const b = this[stored]().slice(); if (b.length) c.enqueue(b); c.close(); c.byobRequest?.respond(0); } }); }
  [Symbol.for("nodejs.util.inspect.custom")]() { const l = []; if (this instanceof File) l.push("name: " + JSON.stringify(this.name)); if (this.#type) l.push("type: " + JSON.stringify(this.#type)); if (this instanceof File) l.push("lastModified: " + this.lastModified); return (this instanceof File ? "File (" : "Blob (") + N.human(this.size) + ")" + (l.length ? " {\n  " + l.join(",\n  ") + "\n}" : ""); }
}
N.hide(Blob.prototype);
N.define(Blob.prototype, Symbol.toStringTag, { value: "Blob", configurable: true });
class File extends Blob { #n; #m; constructor(parts, name, o) { if (arguments.length < 2) throw new TE("Not enough arguments"); super(parts, o); this.#n = String(name); this.#m = o?.lastModified ?? Date.now(); } get name() { return this.#n; } get lastModified() { return this.#m; } get webkitRelativePath() { return ""; } }
N.hide(File.prototype);
N.define(File.prototype, Symbol.toStringTag, { value: "File", configurable: true });
const MIME = { txt: "text/plain;charset=utf-8", html: "text/html;charset=utf-8", css: "text/css;charset=utf-8", js: "text/javascript;charset=utf-8", mjs: "text/javascript;charset=utf-8", ts: "text/javascript;charset=utf-8", tsx: "text/javascript;charset=utf-8", jsx: "text/javascript;charset=utf-8", json: "application/json;charset=utf-8", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", svg: "image/svg+xml", webp: "image/webp", ico: "image/x-icon", wasm: "application/wasm", pdf: "application/pdf", zip: "application/zip", gz: "application/gzip", xml: "text/xml", md: "text/markdown", csv: "text/csv", mp4: "video/mp4", mp3: "audio/mpeg", woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf", toml: "application/toml", yaml: "text/yaml", yml: "text/yaml" };
// a file that is read when it is asked for
class BunFile extends Blob {
  #p; #a; #b;
  constructor(p, type, a = 0, b) { super([], { type }); this.#p = p; this.#a = a; this.#b = b; }
  where_() { return this.#p; }
  [stored]() { const p = this.#p, b = N.bytesOf(fs().readFileSync(p)); return this.#a || this.#b !== undefined ? b.subarray(this.#a, this.#b) : b; }
  get size() { try { const s = (typeof this.#p === "number" ? fs().fstatSync(this.#p) : fs().statSync(this.#p)).size; return Math.max(0, Math.min(s, this.#b ?? s) - this.#a); } catch { return 0; } }
  get name() { return typeof this.#p === "string" ? this.#p : undefined; } get lastModified() { try { return Math.trunc(fs().statSync(this.#p).mtimeMs); } catch { return 0; } }
  async exists() { try { return typeof this.#p === "number" || fs().statSync(this.#p).isFile(); } catch { return false; } }
  async stat() { return fs().statSync(this.#p); } async delete() { fs().unlinkSync(this.#p); } async unlink() { fs().unlinkSync(this.#p); } async write(v) { return write(this, v); }
  slice(a = 0, b, t) { if (typeof a === "string") { t = a; a = 0; b = undefined; } else if (typeof b === "string") { t = b; b = undefined; } const n = this.size; a = a < 0 ? Math.max(0, n + a) : a; b = b === undefined ? undefined : b < 0 ? Math.max(0, n + b) : b; return new BunFile(this.#p, t ?? this.type, this.#a + a, b === undefined ? this.#b : this.#a + b); }
  writer() { const p = this.#p, fd = typeof p === "number" ? p : fs().openSync(p, "w"); let n = 0; const w = { write(v) { const b = typeof v === "string" ? utf8(v) : N.bytesOf(v); let at = 0; while (at < b.length) at += fs().writeSync(fd, b, at); n += b.length; return b.length; }, flush() { const k = n; n = 0; return k; }, end(e) { if (typeof p !== "number") fs().closeSync(fd); if (e) throw e; return w.flush(); }, start() {}, ref() {}, unref() {} }; return w; }
  [Symbol.for("nodejs.util.inspect.custom")]() { return "FileRef (" + (typeof this.#p === "number" ? "fd: " + this.#p : JSON.stringify(this.#p)) + ") {\n  type: " + JSON.stringify(this.type) + "\n}"; }
}
N.hide(BunFile.prototype);
const file = (p, o) => { if (p instanceof BunFile) return p; if (typeof p === "number") return new BunFile(p, o?.type ?? "application/octet-stream"); if (p instanceof URL) p = fileURLToPath(p); else if (p instanceof String) p = String(p); else if (typeof p !== "string") { if (N.viewInfo(p, 0) !== undefined || N.bufInfo(p, 0) !== undefined) p = textOf(N.bytesOf(p)); else throw new TE("Expected file path string or file descriptor"); } if (p.startsWith("file://")) p = fileURLToPath(p); const e = /\.([a-z\d]+)$/i.exec(p); return new BunFile(p, o?.type ?? MIME[e?.[1].toLowerCase()] ?? "application/octet-stream"); };
const write = async (to, v, o) => {
  const f = to instanceof BunFile ? to.where_() : to instanceof URL ? fileURLToPath(to) : to;
  if (v === undefined || v === null) throw new TE("Bun.write(pathOrFdOrBlob, blob) expects a Blob-y thing to write");
  const b = v instanceof Blob ? v[stored]() : typeof v?.arrayBuffer === "function" ? new U8(await v.arrayBuffer()) : Array.isArray(v) ? join(v.map(partBytes)) : partBytes(v);
  if (typeof f === "number") { let at = 0; while (at < b.length) at += fs().writeSync(f, b, at); return b.length; }
  try { fs().writeFileSync(f, b, { mode: o?.mode }); } catch (e) { if (e.code !== "ENOENT" || o?.createPath === false) throw e; fs().mkdirSync(path.dirname(f), { recursive: true }); fs().writeFileSync(f, b, { mode: o?.mode }); }
  return b.length;
};

const inspect = (v, o) => N.inspect(v, o);
N.define(inspect, "custom", { value: Symbol.for("nodejs.util.inspect.custom") });
const native = N.bun;
const inv = m => { const e = new TE(m); N.define(e, "code", { value: "ERR_INVALID_ARG_TYPE", writable: true, configurable: true, enumerable: false }); return e; };
const Glob = class Glob {
  #p;
  constructor(pattern) { if (typeof pattern !== "string" && !(pattern instanceof String)) throw inv("pattern must be a string"); this.#p = String(pattern); }
  match(s) { if (typeof s !== "string" && !(s instanceof String)) throw inv("str must be a string"); return native.glob(this.#p, String(s)); }
  #walk(o, name) {
    let cwd, flags = 16;
    if (typeof o === "string" || o instanceof String) cwd = String(o);
    else if (o !== undefined && o !== null) {
      if (typeof o !== "object" && typeof o !== "function") throw inv("GlobScanOptions must be an object");
      const get = k => k in o && (Object.hasOwn(o, k) || Object.getPrototypeOf(o) !== Object.prototype || !Object.hasOwn(Object.prototype, k)) ? o[k] : undefined;
      cwd = get("cwd") ?? undefined;
      if (cwd !== undefined && typeof cwd !== "string" && !(cwd instanceof String)) throw inv("GlobScanOptions.cwd must be a string");
      const files = get("onlyFiles");
      flags = (get("dot") ? 1 : 0) | (get("absolute") ? 2 : 0) | (get("followSymlinks") ? 4 : 0) | (get("throwErrorOnBrokenSymlink") ? 8 : 0) | (files === undefined || files === null || files ? 16 : 0);
    }
    cwd = cwd === undefined ? "" : String(cwd);
    for (const [k, v] of [["cwd", cwd], ["pattern", this.#p]]) if (v.includes("\0")) throw N.coded(TE, "ERR_INVALID_ARG_VALUE", "The argument '" + k + "' must be a string without null bytes. Received " + N.inspect(v));
    if (cwd.length > 4096) throw new Error(name + ": invalid `cwd`, longer than 4096 bytes");
    const r = native.walk(this.#p, path.resolve(cwd), flags);
    if (typeof r[0] === "number") throw N.sysError(-r[0], r[2], r[1]);
    return r;
  }
  scan(o) { const l = this.#walk(o, "scan"); return (async function* () { yield* l; })(); }
  scanSync(o) { const l = this.#walk(o, "scanSync"); return (function* () { yield* l; })(); }
};
const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#x27;" };
const sleep = v => {
  if (typeof v !== "number" && !(v instanceof Date)) throw new TE("Bun.sleep() expects a number of milliseconds or a Date");
  const ms = v instanceof Date ? v.getTime() - Date.now() : v;
  return new Promise(ok => setTimeout(ok, ms > 0 ? Math.min(ms, 2147483647) : 0));    // no warning, and no end of a wait that is too long
};
const whole = s => typeof s?.bytes === "function" ? s.bytes() : (async () => { const a = []; for await (const b of s) a.push(typeof b === "string" ? utf8(b) : N.bytesOf(b)); return join(a); })();
const Bun = {
  version: N.version, version_with_sha: "v" + N.version + " (" + N.revision.slice(0, 8) + ")", revision: N.revision, isMainThread: true, enableANSIColors: false, main: N.main, argv: process.argv, env: process.env, get cwd() { return process.cwd(); }, origin: "",
  file, write, spawn: { spawn(...a) { return N.kin().spawn(...a); } }.spawn, spawnSync: { spawnSync(...a) { return N.kin().spawnSync(...a); } }.spawnSync, Glob, inspect, fileURLToPath, pathToFileURL, sleep, which: (c, o) => N.which(String(c), o ?? {}),
  sleepSync(ms) { if (typeof ms !== "number") throw new TE("argument to sleepSync must be a number"); N.sleep(ms); }, nanoseconds: () => Math.round((N.mono() - t0) * 1e6), gc: () => N.sys.gc(), shrink() {}, generateHeapSnapshot() { throw new Error("Bun.generateHeapSnapshot is not in cxbun yet"); },
  deepEquals: (a, b, strict) => N.equals(a, b, !!strict), deepMatch: (a, b) => N.matchObject(b, a), escapeHTML: s => String(s).replace(/[&<>"']/g, c => ESC[c]),
  semver: { satisfies: (v, r) => native.satisfies(String(v), String(r)), order(a, b) { const r = native.order(String(a), String(b)); if (typeof r !== "number") throw new Error("Invalid SemVer: " + (r === "left" ? a : b) + "\n"); return r; } },
  resolveSync: (s, from) => N.resolve(from instanceof String ? String(from) : from, s), resolve: async (s, from) => N.resolve(from instanceof String ? String(from) : from, s), peek: Object.assign(p => { const s = N.promiseState(p); return s === undefined || s[0] === 0 ? p : s[1]; }, { status: p => ["pending", "fulfilled", "rejected"][N.promiseState(p)?.[0] ?? 1] }),
  concatArrayBuffers(a, max = Infinity, u8) { const b = join(a.map(N.bytesOf)).slice(0, max); return u8 ? b : b.buffer; }, allocUnsafe: n => new U8(n), indexOfLine(b, at = 0) { return N.bytesOf(b).indexOf(10, at); }, unsafe: { gcAggressionLevel: () => 0, arrayBufferToString: b => textOf(N.bytesOf(b)), mimallocDump() {} },
  readableStreamToText: async s => textOf(await whole(s)), readableStreamToBytes: whole, readableStreamToArrayBuffer: async s => (await whole(s)).buffer, readableStreamToJSON: async s => JSON.parse(textOf(await whole(s))), readableStreamToBlob: async s => new Blob([await whole(s)]), readableStreamToArray: async s => { const a = []; for await (const b of s) a.push(b); return a; },
  get stdout() { return file(1); }, get stderr() { return file(2); }, get stdin() { return file(0); }, jest: () => N.builtin("bun:test"), embeddedFiles: [],
};
const t0 = N.mono();
let formats;
for (const k of ["YAML", "TOML", "JSON5", "JSONC", "JSONL", "XML", "markdown", "color", "stringWidth", "stripANSI", "wrapAnsi", "sliceAnsi"]) N.define(Bun, k, { get: () => (formats ??= N.load("format")(N, G))[k], enumerable: true, configurable: true });
if (!Bun.dns) {
  const dns = { async lookup(h, o) { return N.socketPart().bunLookup(h, o); } };
  for (const k of ["resolve", "resolveSrv", "resolveTlsa", "resolveTxt", "resolveSoa", "resolveNaptr", "resolveMx", "resolveCaa", "resolveNs", "resolvePtr", "resolveCname", "resolveAny", "getServers", "setServers", "reverse", "lookupService"]) dns[k] = (...a) => N.builtin("dns/promises")[k](...a);
  Object.assign(dns, { prefetch() {}, getCacheStats: () => ({ cacheHitsCompleted: 0, cacheHitsInflight: 0, cacheMisses: 0, size: 0, errors: 0, totalCount: 0 }), ADDRCONFIG: 32, ALL: 16, V4MAPPED: 8 });
  N.define(Bun, "dns", { value: dns, enumerable: true, configurable: true });
}
for (const k of ["gzipSync", "gunzipSync", "deflateSync", "inflateSync", "zstdCompressSync", "zstdDecompressSync", "zstdCompress", "zstdDecompress"]) N.define(Bun, k, { get: () => N.zipPart().bun[k], enumerable: true, configurable: true });
for (const k of ["CryptoHasher", "MD4", "MD5", "SHA1", "SHA224", "SHA256", "SHA384", "SHA512", "SHA512_256", "sha", "randomUUIDv7"]) N.define(Bun, k, { get: () => N.cryptoPart().bun[k], enumerable: true, configurable: true });
N.define(Bun, "Terminal", { get: () => N.terminals().Terminal, enumerable: true, configurable: true });
N.define(Bun, "plugin", { get: () => N.pluginPart(), enumerable: true, configurable: true });
N.define(Bun, "fetch", { get: () => N.client().bun, enumerable: true, configurable: true });
for (const k of ["Cookie", "CookieMap"]) N.define(Bun, k, { get: () => N.cookies().out[k], enumerable: true, configurable: true });
N.define(Bun, "hash", { get: () => N.extra().hash, enumerable: true, configurable: true });
for (const k of ["CSRF", "FileSystemRouter"]) N.define(Bun, k, { get: () => N.more()[k], enumerable: true, configurable: true });
N.define(Bun, "serve", { get: () => N.servePart().serve, enumerable: true, configurable: true });
for (const k of ["listen", "connect"]) N.define(Bun, k, { get: () => N.socketPart()[k], enumerable: true, configurable: true });
N.define(Bun, Symbol.toStringTag, { value: "Bun", configurable: true });
return { Bun, Blob, File };
