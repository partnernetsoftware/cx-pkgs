// The Bun object, Blob and File. What is not here yet is undefined.
const Y = N.sys, TE = TypeError, U8 = Uint8Array, path = N.builtin("path"), { fileURLToPath, pathToFileURL } = N.builtin("url");
const child = () => { N.builtin("child_process"); return N.child; }, fs = () => N.builtin("fs");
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
// where a slice begins is shown as Bun shows it
const offsetOf = n => "offset: " + n + "\n";
class Blob {
  #b; #type; #from = 0;
  constructor(parts = [], o) { if (parts === null || typeof parts !== "object" || typeof parts[Symbol.iterator] !== "function" && N.viewInfo(parts, 0) === undefined && N.bufInfo(parts, 0) === undefined && !(parts instanceof Blob)) throw new TE("new Blob() expects an Array"); this.#b = Array.isArray(parts) || typeof parts[Symbol.iterator] === "function" && N.viewInfo(parts, 0) === undefined ? join([...parts].map(partBytes)) : partBytes(parts).slice(); const t = o?.type === undefined ? "" : String(o.type); this.#type = /[^\x20-\x7e]/.test(t) ? "" : t.toLowerCase(); }
  [stored]() { return this.#b; }
  [N.copy]() { return new Blob([this.#b], { type: this.#type }); }
  get size() { return this[stored]().length; } get type() { return this.#type; } set type(t) { this.#type = t; }
  async text() { return textOf(this[stored]()); } async formData() { const b = await this.bytes(); G.FormData; return N.formOf(b, this.type); } async arrayBuffer() { return this[stored]().slice().buffer; } async bytes() { return this[stored]().slice(); } async json() { return JSON.parse(textOf(this[stored]())); }
  slice(a, b, t) { if (typeof a === "string") { t = a; a = b = undefined; } else if (typeof b === "string") { t = b; b = undefined; } const all = this[stored](), r = new Blob([all.slice(a, b)], { type: t }), n = Math.trunc(a) || 0; r.#from = this.#from + Math.min(all.length, n < 0 ? Math.max(0, all.length + n) : n); return r; }
  stream(n) { return new ReadableStream({ type: "bytes", pull: c => { const b = this[stored]().slice(); if (b.length) c.enqueue(b); c.close(); c.byobRequest?.respond(0); } }); }
  [Symbol.for("nodejs.util.inspect.custom")]() { const l = []; if (this instanceof File && this.name !== undefined) l.push("name: " + JSON.stringify(this.name)); if (this.#type) l.push("type: " + JSON.stringify(this.#type)); if (this.#from) l.push(offsetOf(this.#from)); if (this instanceof File && this.lastModified) l.push("lastModified: " + this.lastModified); return (this instanceof File ? "File (" : "Blob (") + N.human(this.size) + ")" + (l.length ? " {\n  " + l.join(",\n  ") + "\n}" : ""); }
}
N.hide(Blob.prototype);
N.define(Blob.prototype, Symbol.toStringTag, { value: "Blob", configurable: true });
class File extends Blob { #n; #m; constructor(parts, name, o) { if (arguments.length < 2) throw new TE("Not enough arguments"); super(parts, o); this.#n = String(name); const m = o?.lastModified; this.#m = m === undefined ? Date.now() : +m || 0; } get name() { return this.#n; } get lastModified() { return this.#m; } get webkitRelativePath() { return ""; } [N.copy]() { return new File([this], this.#n, { type: this.type, lastModified: this.#m }); } }
N.hide(File.prototype);
N.define(File.prototype, Symbol.toStringTag, { value: "File", configurable: true });
const MIME = { txt: "text/plain;charset=utf-8", html: "text/html;charset=utf-8", css: "text/css;charset=utf-8", js: "text/javascript;charset=utf-8", mjs: "text/javascript;charset=utf-8", ts: "text/javascript;charset=utf-8", tsx: "text/javascript;charset=utf-8", jsx: "text/javascript;charset=utf-8", json: "application/json;charset=utf-8", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", svg: "image/svg+xml", webp: "image/webp", ico: "image/x-icon", wasm: "application/wasm", pdf: "application/pdf", zip: "application/zip", gz: "application/gzip", xml: "text/xml", md: "text/markdown", csv: "text/csv", mp4: "video/mp4", mp3: "audio/mpeg", woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf", toml: "application/toml", yaml: "text/yaml", yml: "text/yaml" };
// a file that is read when it is asked for
// the answer of a read comes in a later turn of the loop, as from a thread
const slowly = async f => { let v, e, bad = false; try { v = f(); } catch (x) { bad = true; e = x; } await new Promise(ok => G.setImmediate(ok)); if (bad) throw e; return v; };
class BunFile extends Blob {
  #p; #a; #b;
  constructor(p, type, a = 0, b) { super([], { type }); this.#p = p; this.#a = a; this.#b = b; }
  [N.copy]() { return new BunFile(this.#p, this.type, this.#a, this.#b); }
  where_() { return this.#p; } range_() { return [this.#a, this.#b ?? Infinity]; }
  [stored]() { const p = this.#p, b = N.bytesOf(fs().readFileSync(p)); return this.#a || this.#b !== undefined ? b.subarray(this.#a, this.#b) : b; }
  text() { return slowly(() => textOf(this[stored]())); } bytes() { return slowly(() => this[stored]().slice()); } arrayBuffer() { return slowly(() => this[stored]().slice().buffer); } json() { return slowly(() => JSON.parse(textOf(this[stored]()))); }
  get size() { try { const s = (typeof this.#p === "number" ? fs().fstatSync(this.#p) : fs().statSync(this.#p)).size; return Math.max(0, Math.min(s, this.#b ?? s) - this.#a); } catch { return 0; } }
  get name() { return typeof this.#p === "string" ? this.#p : undefined; } get lastModified() { try { return Math.trunc(fs().statSync(this.#p).mtimeMs); } catch { return 0; } }
  async exists() { try { return typeof this.#p === "number" || fs().statSync(this.#p).isFile(); } catch { return false; } }
  async stat() { return fs().statSync(this.#p); } async delete() { fs().unlinkSync(this.#p); } async unlink() { fs().unlinkSync(this.#p); } async write(v) { return write(this, v); }
  slice(a = 0, b, t) { if (typeof a === "string") { t = a; a = 0; b = undefined; } else if (typeof b === "string") { t = b; b = undefined; } const n = this.size; a = +a || 0; a = a < 0 ? Math.max(0, n + a) : a; b = b === undefined ? undefined : (b = +b || 0) < 0 ? Math.max(0, n + b) : b; return new BunFile(this.#p, t ?? this.type, this.#a + a, b === undefined ? this.#b : Math.min(this.#b ?? Infinity, this.#a + Math.max(a, b))); }
  writer() { const p = this.#p, fd = typeof p === "number" ? p : fs().openSync(p, "w"); let n = 0; const w = { write(v) { const b = typeof v === "string" ? utf8(v) : N.bytesOf(v); let at = 0; while (at < b.length) at += fs().writeSync(fd, b, at); n += b.length; return b.length; }, flush() { const k = n; n = 0; return k; }, end(e) { if (typeof p !== "number") fs().closeSync(fd); if (e) throw e; return w.flush(); }, start() {}, ref() {}, unref() {} }; return w; }
  [Symbol.for("nodejs.util.inspect.custom")]() { return "FileRef (" + (typeof this.#p === "number" ? "fd: " + this.#p : JSON.stringify(this.#p)) + ") {\n  type: " + JSON.stringify(this.type) + (this.#a ? ",\n  " + offsetOf(this.#a) : "") + "\n}"; }
}
N.hide(BunFile.prototype);
// URL.createObjectURL: blobs by their name
const named = new Map(), byName = s => { const m = /^blob:([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.exec(s); return m ? named.get(m[1].toLowerCase()) : undefined; };
N.objectURL = {
  make(b) { if (!(b instanceof Blob)) throw N.coded(TE, "ERR_INVALID_ARG_TYPE", "object must be of type Blob or BuildArtifact"); const k = G.crypto.randomUUID(); named.set(k, b instanceof BunFile ? b : new Blob([b], { type: b.type })); return "blob:" + k; },
  drop(s) { if (typeof s !== "string") throw N.coded(TE, "ERR_INVALID_ARG_TYPE", "revokeObjectURL expects a string"); if (byName(s)) named.delete(s.slice(5).toLowerCase()); },
  find: s => byName(String(s)),
};
// a module whose text is in its name or in a blob: [name, loader, text]
N.inlined = s => {
  if (s.startsWith("blob:")) { const b = byName(s); return b && [s, /^application\/json\b/.test(b.type) ? "json" : "ts", textOf(b[stored]())]; }
  const m = /^data:([^,]*?)(;\s*base64)?,(.*)$/is.exec(s);
  if (!m) return;
  const B = N.builtin("buffer").Buffer, raw = B.from(m[3].replace(/%([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/[^\0-\xff]+/g, x => B.from(x).toString("latin1")), "latin1");
  return [s, /^application\/json\b/i.test(m[1]) ? "json" : "ts", (m[2] ? B.from(raw.toString("latin1"), "base64") : raw).toString()];
};
const file = (p, o) => { if (p instanceof BunFile) return p; if (typeof p === "number") return new BunFile(p, o?.type ?? "application/octet-stream"); if (p instanceof URL) p = fileURLToPath(p); else if (p instanceof String) p = String(p); else if (typeof p !== "string") { if (N.viewInfo(p, 0) !== undefined || N.bufInfo(p, 0) !== undefined) p = textOf(N.bytesOf(p)); else throw new TE("Expected file path string or file descriptor"); } if (p.includes("\0")) throw N.coded(TE, "ERR_INVALID_ARG_VALUE", "The argument 'path' must be a string, Uint8Array, or URL without null bytes. Received " + N.inspect(p)); if (p.startsWith("file://")) p = fileURLToPath(p); const e = /\.([a-z\d]+)$/i.exec(p); return new BunFile(p, o?.type ?? MIME[e?.[1].toLowerCase()] ?? "application/octet-stream"); };
const write = async (to, v, o) => {
  const f = to instanceof BunFile ? to.where_() : to instanceof URL ? fileURLToPath(to) : to;
  if (v === undefined || v === null) throw new TE("Bun.write(pathOrFdOrBlob, blob) expects a Blob-y thing to write");
  const packed = Object.prototype.toString.call(v) === "[object Archive]" ? await N.archives().bytesOf(v) : undefined;
  const b = packed ?? (v instanceof Blob ? v[stored]() : typeof v?.arrayBuffer === "function" ? new U8(await v.arrayBuffer()) : Array.isArray(v) ? join(v.map(partBytes)) : partBytes(v));
  if (typeof f === "number") { let at = 0; while (at < b.length) at += fs().writeSync(f, b, at); return b.length; }
  try { fs().writeFileSync(f, b, { mode: o?.mode }); } catch (e) { if (e.code !== "ENOENT" || o?.createPath === false) throw e; fs().mkdirSync(path.dirname(f), { recursive: true }); fs().writeFileSync(f, b, { mode: o?.mode }); }
  if (packed && o?.mode !== undefined && process.platform !== "win32") fs().chmodSync(f, o.mode);
  return b.length;
};

// ---- processes
const cmdOf = (a, o) => { if (Array.isArray(a)) return { ...o, cmd: a }; return { ...a }; };
const spawnIo = (o, i, d) => { const C = child(), v = o.stdio?.[i] !== undefined ? o.stdio[i] : o[["stdin", "stdout", "stderr"][i]] !== undefined ? o[["stdin", "stdout", "stderr"][i]] : d; if (v === "pipe") return C.PIPE; if (v === "inherit") return C.INHERIT; if (v === "ignore" || v === null || v === undefined) return C.NUL; if (typeof v === "number") return v; return v; };
const prepare = (a, o, sync) => {
  o = cmdOf(a, o);
  if (!Array.isArray(o.cmd)) throw new TE("cmd must be an array");
  if (!o.cmd.length) throw new TE("cmd must not be empty");
  const C = child(), io = [spawnIo(o, 0, null), spawnIo(o, 1, "pipe"), spawnIo(o, 2, sync ? "pipe" : "inherit")], close = [];
  let input;
  if (typeof io[0] === "object") { input = io[0] instanceof Blob ? io[0][stored]() : N.bytesOf(io[0]); io[0] = C.PIPE; }
  for (const i of [1, 2]) if (io[i] instanceof BunFile) { const w = io[i].where_(); if (typeof w === "number") io[i] = w; else { io[i] = fs().openSync(w, "w"); close.push(io[i]); } } else if (typeof io[i] === "object") throw new TE("this stdio is not in cxbun yet");
  return { c: { argv: o.cmd, env: o.env, cwd: o.cwd instanceof URL ? fileURLToPath(o.cwd) : o.cwd, io, bun: true }, input, close, o };
};
const spawnSync = (a, o) => {
  const { c, input, close, o: q } = prepare(a, o, true);
  try { const r = child().runSync({ ...c, input, timeout: q.timeout, killSignal: N.sigNo(q.killSignal), maxBuffer: q.maxBuffer }); const v = { exitCode: r.code, signalCode: r.signal ?? undefined, stdout: r.out ?? undefined, stderr: r.err ?? undefined, pid: r.pid, success: r.code === 0, resourceUsage: undefined }; if (r.timedOut) v.exitedDueToTimeout = true; if (r.over) v.exitedDueToMaxBuffer = true; return v; } finally { for (const f of close) fs().closeSync(f); }
};
// what a child writes: the methods programs call on a stream that is read whole, and `for await`
class Piped {
  #q = []; #wake = []; #end = false; locked = false;
  push_(b) { if (b === null) this.#end = true; else this.#q.push(new U8(b.buffer, b.byteOffset, b.length)); for (const f of this.#wake.splice(0)) f(); }
  async next_() { while (!this.#q.length && !this.#end) await new Promise(ok => this.#wake.push(ok)); return this.#q.length ? this.#q.shift() : null; }
  async bytes() { this.locked = true; const a = []; for (let b; (b = await this.next_());) a.push(b); return join(a); }
  async text() { return textOf(await this.bytes()); } async json() { return JSON.parse(await this.text()); } async arrayBuffer() { return (await this.bytes()).buffer; } async blob() { return new Blob([await this.bytes()]); }
  getReader() { this.locked = true; return { read: async () => { const value = await this.next_(); return { value: value ?? undefined, done: value === null }; }, releaseLock: () => { this.locked = false; }, cancel: async () => {}, closed: Promise.resolve() }; }
  async cancel() {} async *values() { for (let b; (b = await this.next_());) yield b; } [Symbol.asyncIterator]() { return this.values(); }
}
N.hide(Piped.prototype);
N.define(Piped.prototype, Symbol.toStringTag, { value: "ReadableStream", configurable: true });
class Subprocess {
  kill(s) { if (this.exitCode === null && this.signalCode === null) { if (Y.kill(this.pid, N.sigNo(s)) === 0) this.killed = true; } } ref() { this.w_.ref = true; } unref() { this.w_.ref = false; } resourceUsage() { return undefined; } send() { throw new Error("IPC is not in cxbun yet"); } disconnect() {}
  [Symbol.dispose]() { this.kill(); } async [Symbol.asyncDispose]() { this.kill(); await this.exited; }
}
N.hide(Subprocess.prototype);
const spawn = (a, o) => {
  const { c, input, close, o: q } = prepare(a, o, false), C = child(), p = new Subprocess();
  if (q.ipc) throw new Error("IPC is not in cxbun yet");
  let r;
  try { r = C.launch(c); } finally { for (const f of close) fs().closeSync(f); }
  const end = Promise.withResolvers(), set = (k, v) => N.define(p, k, { value: v, writable: true, configurable: true, enumerable: true });
  set("pid", r.pid); set("exitCode", null); set("signalCode", null); set("killed", false); set("exited", end.promise);
  set("stdout", r.out >= 0 ? new Piped() : undefined); set("stderr", r.err >= 0 ? new Piped() : undefined); set("readable", p.stdout);
  let fd = r.in;
  if (fd >= 0 && input) { C.feed(fd, input); Y.close(fd); fd = -1; }
  set("stdin", fd >= 0 ? { write(v) { const b = typeof v === "string" ? utf8(v) : N.bytesOf(v); if (fd >= 0) C.feed(fd, b); return b.length; }, flush: () => 0, end() { if (fd >= 0) { Y.close(fd); fd = -1; } return 0; }, start() {}, ref() {}, unref() {} } : undefined);
  N.define(p, "w_", { value: C.follow(r, (k, b) => (k === 1 ? p.stdout : p.stderr).push_(b), (code, sig) => { clearTimeout(t); p.exitCode = code; p.signalCode = sig; q.onExit?.(p, code, sig, undefined); end.resolve(code ?? 128 + N.sigNo(sig)); }) });
  const t = q.timeout > 0 ? setTimeout(() => p.kill(q.killSignal), q.timeout) : undefined;
  if (q.signal) { if (q.signal.aborted) p.kill(q.killSignal); else q.signal.addEventListener("abort", () => p.kill(q.killSignal), { once: true }); }
  return p;
};

// the options of Bun.inspect and of its table, in the types Bun makes of them; a depth of 8 if there is none
N.inspectOptions = (o, most) => {
  const d = typeof o === "number" ? o : o !== null && (typeof o === "object" || typeof o === "function") ? o.depth : undefined, r = { depth: most };
  if (typeof d === "number") {
    if (d !== Infinity && d !== -Infinity) { if (Math.trunc(d) !== d) throw inv("expected depth to be an integer, got " + d); if (d < 0) throw inv("expected depth to be greater than or equal to 0, got " + d); }
    r.depth = Math.min(Math.abs(d), 65535);
  }
  if (o !== null && typeof o === "object") { if (o.colors) r.colors = true; if (o.sorted) r.sorted = true; if (o.compact !== undefined) r.compact = !!o.compact; }
  return r;
};
const { inspect } = { inspect(v, o) { if (!arguments.length) return ""; const r = N.inspectOptions(o, 8); if (arguments[2] === true && (o === null || typeof o !== "object")) r.colors = true; return N.inspect(v, r); } };
N.define(inspect, "custom", { value: Symbol.for("nodejs.util.inspect.custom") });
N.define(inspect, "table", { get: () => N.tablePart().inspectTable, set(v) { N.define(inspect, "table", { value: v, writable: true, enumerable: true, configurable: true }); }, enumerable: true, configurable: true });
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
  file, write, spawn, spawnSync, Glob, inspect, fileURLToPath, pathToFileURL, sleep, which: (c, o) => N.which(String(c), o ?? {}),
  sleepSync(ms) { if (typeof ms !== "number") throw new TE("argument to sleepSync must be a number"); N.sleep(ms); }, nanoseconds: () => Math.round((N.mono() - t0) * 1e6), gc: N.sys.gc, shrink() {}, generateHeapSnapshot(format, encoding) { N.builtin("bun:jsc"); return N.heapSnapshot(format, encoding); },
  deepEquals: (a, b, strict) => N.equals(a, b, !!strict), deepMatch: (a, b) => N.matchObject(b, a), escapeHTML: s => String(s).replace(/[&<>"']/g, c => ESC[c]),
  semver: { satisfies: (v, r) => native.satisfies(`${v}`, `${r}`), order(a, b) { const r = native.order(a = `${a}`, b = `${b}`); if (typeof r !== "number") throw new Error("Invalid SemVer: " + (r === "left" ? a : b) + "\n"); return r; } },
  resolveSync: (s, from) => N.resolve(from instanceof String ? String(from) : from, s), resolve: async (s, from) => N.resolve(from instanceof String ? String(from) : from, s), peek: Object.assign(p => { const s = N.promiseState(p); return s === undefined || s[0] === 0 ? p : s[1]; }, { status: p => ["pending", "fulfilled", "rejected"][N.promiseState(p)?.[0] ?? 1] }),
  concatArrayBuffers(a, max = Infinity, u8) { const b = join(a.map(N.bytesOf)).slice(0, max); return u8 ? b : b.buffer; }, allocUnsafe: n => new U8(n), indexOfLine(b, at = 0) { return N.bytesOf(b).indexOf(10, at); }, unsafe: { gcAggressionLevel: () => 0, arrayBufferToString: b => textOf(N.bytesOf(b)), mimallocDump() {} },
  readableStreamToText: async s => textOf(await whole(s)), readableStreamToBytes: whole, readableStreamToArrayBuffer: async s => (await whole(s)).buffer, readableStreamToJSON: async s => JSON.parse(textOf(await whole(s))), readableStreamToBlob: async s => new Blob([await whole(s)]), readableStreamToArray: async s => { const a = []; for await (const b of s) a.push(b); return a; },
  get stdout() { return file(1); }, get stderr() { return file(2); }, get stdin() { return file(0); }, jest: () => N.builtin("bun:test"), embeddedFiles: [],
};
const t0 = N.mono();
let formats;
N.define(Bun, "udpSocket", { get: () => N.udpPart().udpSocket, enumerable: true, configurable: true });
let small; for (const k of ["ArrayBufferSink", "mmap"]) N.define(Bun, k, { get: () => (small ??= N.load("small")(N, G))[k], enumerable: true, configurable: true });
for (const k of ["YAML", "TOML", "JSON5", "JSONC", "JSONL", "XML", "markdown", "color", "stringWidth", "stripANSI", "wrapAnsi", "sliceAnsi"]) N.define(Bun, k, { get: () => (formats ??= N.load("format")(N, G))[k], enumerable: true, configurable: true });
if (!Bun.dns) {
  const dns = { async lookup(h, o) { return N.socketPart().bunLookup(h, o); } };
  for (const k of ["resolve", "resolveSrv", "resolveTlsa", "resolveTxt", "resolveSoa", "resolveNaptr", "resolveMx", "resolveCaa", "resolveNs", "resolvePtr", "resolveCname", "resolveAny", "getServers", "setServers", "reverse", "lookupService"]) dns[k] = (...a) => N.builtin("dns/promises")[k](...a);
  Object.assign(dns, { prefetch() {}, getCacheStats: () => ({ cacheHitsCompleted: 0, cacheHitsInflight: 0, cacheMisses: 0, size: 0, errors: 0, totalCount: 0 }), ADDRCONFIG: 32, ALL: 16, V4MAPPED: 8 });
  N.define(Bun, "dns", { value: dns, enumerable: true, configurable: true });
}
for (const k of ["gzipSync", "gunzipSync", "deflateSync", "inflateSync", "zstdCompressSync", "zstdDecompressSync", "zstdCompress", "zstdDecompress"]) N.define(Bun, k, { get: () => N.zipPart().bun[k], enumerable: true, configurable: true });
N.define(Bun, "Transpiler", { get: () => N.pilePart().Transpiler, enumerable: true, configurable: true });
for (const k of ["CryptoHasher", "MD4", "MD5", "SHA1", "SHA224", "SHA256", "SHA384", "SHA512", "SHA512_256", "sha", "randomUUIDv7", "randomUUIDv5"]) N.define(Bun, k, { get: () => N.cryptoPart().bun[k], enumerable: true, configurable: true });
N.define(Bun, "plugin", { get: () => N.pluginPart(), enumerable: true, configurable: true });
N.define(Bun, "fetch", { get: () => N.client().bun, enumerable: true, configurable: true });
for (const k of ["Cookie", "CookieMap"]) N.define(Bun, k, { get: () => N.cookies().out[k], enumerable: true, configurable: true });
N.define(Bun, "hash", { get: () => N.extra().hash, enumerable: true, configurable: true });
N.define(Bun, "ModuleGraph", { get: () => N.graphs().ModuleGraph, enumerable: true, configurable: true });
N.define(Bun, "Archive", { get: () => N.archives().Archive, enumerable: true, configurable: true });
for (const k of ["CSRF", "FileSystemRouter"]) N.define(Bun, k, { get: () => N.more()[k], enumerable: true, configurable: true });
for (const [k, x] of [["sql", "default"], ["postgres", "default"], ["SQL", "SQL"]]) N.define(Bun, k, { get: () => N.up("bun:sql")[x], set(value) { N.define(Bun, k, { value, writable: true, enumerable: true, configurable: true }); }, enumerable: true, configurable: true });
N.define(Bun, "serve", { get: () => N.servePart().serve, enumerable: true, configurable: true });
for (const k of ["listen", "connect"]) N.define(Bun, k, { get: () => N.socketPart()[k], enumerable: true, configurable: true });
N.define(Bun, Symbol.toStringTag, { value: "Bun", configurable: true });
return { Bun, Blob, File };
