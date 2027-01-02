// Small parts of the Bun object: ArrayBufferSink
const U = undefined, TE = TypeError;
const over = name => new Error("This " + name + " has already been closed. A \"direct\" ReadableStream terminates its underlying socket once `async pull()` returns.");
class ArrayBufferSink {
  #parts = []; #size = 0; #shut = false; #done = false; #bare = false; #flows = false;
  static #mine(o) { if (o === null || typeof o !== "object" || !(#parts in o)) throw N.coded(TE, "ERR_INVALID_THIS", "Expected this to be instanceof ArrayBufferSink, but received an instance of " + (o === null || typeof o !== "object" ? typeof o : o.constructor?.name ?? "Object")); return o; }
  static #open(o) { if (ArrayBufferSink.#mine(o).#shut) throw over("ArrayBufferSink"); return o; }
  #take() {
    const r = new Uint8Array(this.#size);
    let at = 0;
    for (const b of this.#parts) { r.set(b, at); at += b.length; }
    this.#parts = []; this.#size = 0;
    return this.#bare ? r : r.buffer;
  }
  close() { const o = ArrayBufferSink.#mine(this); o.#shut = true; o.#parts = []; o.#size = 0; }
  flush(wait) { const o = ArrayBufferSink.#open(this); return o.#flows ? o.#take() : 0; }
  end() { const o = ArrayBufferSink.#open(this); if (o.#done) return new ArrayBuffer(0); o.#done = !o.#flows; return o.#take(); }
  start(options) {
    const o = ArrayBufferSink.#open(this);
    if (options !== null && typeof options === "object") { options.highWaterMark; ArrayBufferSink.#open(o); const a = options.asUint8Array; ArrayBufferSink.#open(o); const s = options.stream; ArrayBufferSink.#open(o); if (a === true) o.#bare = true; o.#flows = s === true; } else o.#flows = false;
    o.#parts = []; o.#size = 0; o.#done = false;
  }
  write(chunk) {
    const o = ArrayBufferSink.#open(this), wrong = "write() expects a string, ArrayBufferView, or ArrayBuffer";
    if (!arguments.length) throw N.coded(TE, "ERR_MISSING_ARGS", "The \"chunk\" argument must be specified");
    if (chunk === null) throw N.coded(TE, "ERR_STREAM_NULL_VALUES", wrong);
    let b;
    if (typeof chunk === "string" || chunk instanceof String) { b = G.Buffer.from(`${chunk}`); ArrayBufferSink.#open(o); } else if (ArrayBuffer.isView(chunk) || chunk instanceof ArrayBuffer || chunk instanceof SharedArrayBuffer) b = N.bytesOf(chunk).slice(); else throw N.coded(TE, "ERR_INVALID_ARG_TYPE", wrong);
    o.#parts.push(b); o.#size += b.length;
    return b.length;
  }
  ref() { ArrayBufferSink.#mine(this); } unref() { ArrayBufferSink.#mine(this); }
  _getFd() { return null; }
  get sinkId() { return 0; }
}
const P = ArrayBufferSink.prototype;
for (const k of Object.getOwnPropertyNames(P)) if (k !== "constructor") N.define(P, k, { enumerable: true });
N.define(P, Symbol.toStringTag, { value: "ArrayBufferSink", configurable: true });
N.shown.add(ArrayBufferSink);
// ---- Bun.mmap: a file as a Uint8Array. Changes of it are changes of the file, unless it is not shared.
const mmap = function mmap(path) {
  const o = arguments[1], bad = m => N.coded(TypeError, "ERR_INVALID_ARG_TYPE", m);
  if (typeof path !== "string") throw bad("path must be a string");
  if (o !== undefined && o !== null && typeof o !== "object" && typeof o !== "function") throw bad("MMapOptions must be an object");
  // what Object.prototype says is not meant for us
  const of = k => { for (let p = o; p && p !== Object.prototype; p = Object.getPrototypeOf(p)) if (Object.hasOwn(p, k)) return o[k]; };
  const s = of("shared"), sync = of("sync"), size = of("size"), n = size === undefined ? undefined : Number(size), off = of("offset"), at = off === undefined ? 0 : Number(off);
  const whole = (v, k) => { v = Math.trunc(v) || 0; if (v < 0) throw bad(k + " must be a non-negative integer"); return v; };
  if (path.length > 4096) throw bad("Path too long");
  if (path.includes("\0")) throw N.coded(TypeError, "ERR_INVALID_ARG_VALUE", "The argument 'path' must be a string, Uint8Array, or URL without null bytes. Received " + N.inspect(path));
  const fs = N.builtin("fs"), P = N.builtin("path"), full = P.resolve(path) + (/.[\/]$/.test(path) ? "/" : "");
  if (Buffer.byteLength(full) >= (process.platform === "linux" ? 4096 : 1024)) throw bad("Path too long");
  const want = n === undefined ? Infinity : whole(n, "size"), from = whole(at, "offset"), fd = fs.openSync(full, "r+");
  try {
    const len = Math.min(fs.fstatSync(fd).size - from, want);
    if (!(len > 0)) throw N.sysError(-22, "mmap");
    if (sync && process.platform === "linux") throw N.sysError(-95, "mmap");    // MAP_SYNC is of Linux alone; the others pass over the option
    if (len > 2 ** 32) throw new RangeError("Out of memory");
    const b = N.sys.mmap(fd, from, len, s === undefined || !!s);
    if (typeof b === "number") throw N.sysError(b, "mmap");
    return new Uint8Array(b);
  } finally { fs.closeSync(fd); }
};
// questions at the terminal; the answer is read byte by byte, so that what follows it stays for others
const ask = s => N.write(1, s), one = new Uint8Array(1);
const byte = () => { for (;;) { const n = N.sys.read(0, one, 0, 1, -1); if (n === -11) { N.sys.poll([0], 50); continue; } if (n === -4) continue; return n > 0 ? one[0] : -1; } };
const line = a => { for (let b; (b = byte()) !== 10;) { if (b < 0) return null; a.push(b); } return a; };
const alert = function (m) { ask(arguments.length && m !== U ? String(m) + " [Enter] " : "Alert [Enter] "); line([]); };
const confirm = function (m) {
  ask(arguments.length && m !== U ? String(m) + " [y/N] " : "Confirm [y/N] ");
  let b = byte();
  if (b === 10 || b < 0) return false;
  if (b === 13) { b = byte(); if (b === 10 || b < 0) return false; }
  else if (b === 121 || b === 89) { b = byte(); if (b === 10) return true; if (b < 0) return false; if (b === 13) { b = byte(); if (b === 10) return true; if (b < 0) return false; } }
  while ((b = byte()) >= 0) if (b === 10 || b === 13) break;
  return false;
};
const prompt = function (m, d) {
  ask(arguments.length && m !== U ? String(m) + " " : "Prompt ");
  if (arguments.length > 1) ask("[" + String(d) + "] ");
  const a = [], b = byte(), none = arguments.length > 1 ? d : null;
  if (b < 0) return null;
  if (b === 10) return none;
  a.push(b);
  if (b === 13) { const c = byte(); if (c < 0) return null; if (c === 10) return none; a.push(c); }
  if (!line(a)) return null;
  if (a[a.length - 1] === 13) a.pop();
  return new TextDecoder("utf-8", { ignoreBOM: true }).decode(new Uint8Array(a));
};
N.define(prompt, "length", { value: 1, configurable: true });
return { ArrayBufferSink, mmap, alert, confirm, prompt };
