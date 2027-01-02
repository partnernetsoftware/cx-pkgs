// Other processes: Bun.spawn and Bun.spawnSync over the natives of jssys.cx and the loop (N.net). node:child_process is Bun's
// own text over Bun.spawn. The rules, the order of the checks and the messages follow src/runtime/api/bun: js_bun_spawn_bindings.rs,
// subprocess.rs, spawn/stdio.rs, subprocess/Writable.rs and Readable.rs.
const Y = N.sys, X = N.net, O = Object, TE = TypeError, { Buffer } = N.builtin("buffer"), coded = N.coded;
const INHERIT = -1, NUL = -2;
const bad = m => coded(TE, "ERR_INVALID_ARG_TYPE", m);
const win = process.platform === "win32";
const envList = e => { const a = []; for (const k in e) if (e[k] !== undefined) a.push(k + "=" + e[k]); return a; };
// what Bun lets a child have when nobody says more: the environment that this process was started with
const first = Y.env().filter(e => !/^NODE_CHANNEL_(?:FD|SERIALIZATION_MODE)=/.test(e));
// a handler of the program runs where it was given; what it throws is an error nobody caught
const within = (ctx, f, ...a) => { const was = N.context(); N.context(ctx); try { return f(...a); } catch (e) { N.throwOut(e); } finally { N.context(was); } };

// ---- signals
const SIGS = "HUP INT QUIT ILL TRAP ABRT BUS FPE KILL USR1 SEGV USR2 PIPE ALRM TERM STKFLT CHLD CONT STOP TSTP TTIN TTOU URG XCPU XFSZ VTALRM PROF WINCH IO PWR SYS".split(" ").map(s => "SIG" + s);
const sigNo = (v, zero) => {
  if (v === undefined || v === null) return 15;
  if (typeof v === "number") {
    if (v === 0 && !zero) throw coded(TE, "ERR_UNKNOWN_SIGNAL", "Unknown signal: 0");
    if (v !== v || v < 0) throw bad("Invalid signal: must be >= 0");
    if (v >= 32) throw bad("Invalid signal: must be < 32");
    return Math.trunc(v);
  }
  if (typeof v !== "string") throw bad("Invalid signal: must be a string or an integer");
  const i = SIGS.indexOf(v);
  if (i < 0) throw bad("signal must be one of " + SIGS.slice(0, -1).map(s => "'" + s + "'").join(", ") + " or 'SIGSYS'");
  const n = Y.signo(v);
  return n > 0 ? n : i + 1;
};
const sigName = n => N.sigName(n) ?? (n > 0 && n < 32 && process.platform === "linux" ? SIGS[n - 1] : n);

// ---- what a child writes. eager: it is read as it comes, whether somebody asks for it or not
const FROM = Symbol("source");    // of a stream: a WeakMap of this engine would keep every stream there ever was
class Source {
  q = []; size = 0; total = 0; ended = false; error = null; wait = null; held = false; refd = true; reading = false; began = false;
  constructor(fd, eager) { this.eager = eager; this.start(fd); if (eager) this.more(); }
  start(fd) { Y.nonblock(fd, 1); this.id = X.open(fd); N.conn.set(this.id, (k, n, b) => this.came(n, b)); }
  more() { if (!this.reading && this.id) { this.reading = true; X.read(this.id); } }
  came(n, b) {
    this.reading = false;
    if (n > 0) {
      this.q.push(b); this.size += n; this.total += n;
      this.onData?.(this.total);
      if (this.eager && this.id && !this.full()) this.more();
    } else { if (n < 0 && n !== -Y.errno("EIO") && n !== -Y.errno("ECONNRESET")) this.error = N.sysError(n, "read"); this.close(); }
    this.tell();
  }
  full() { return this.asked && this.size >= 65536; }    // once somebody has the stream, no more than this is read ahead of him
  close() { if (this.id) { N.conn.delete(this.id); X.close(this.id, 0); this.id = 0; } this.ended = true; this.hold(); }
  hold() { const on = this.wait !== null && this.refd && !this.ended; if (on !== this.held) { this.held = on; N.held.n += on ? 1 : -1; } }
  tell() { if (this.wait && (this.size || this.ended)) { const w = this.wait; this.wait = null; this.hold(); w(); } }
  // all that is there, or what a caller has room for
  take(max = Infinity) {
    if (!this.size) return null;
    let b;
    if (max === Infinity) { b = this.q.length === 1 ? this.q[0] : Buffer.concat(this.q); this.q = []; this.size = 0; if (this.eager) this.more(); return b; }
    b = this.q[0];
    if (b.length > max) { this.q[0] = b.subarray(max); b = b.subarray(0, max); } else this.q.shift();
    this.size -= b.length;
    if (this.eager && !this.full()) this.more();
    return b;
  }
  next() { if (this.size || this.ended) return undefined; if (!this.eager) this.more(); return new Promise(ok => { this.wait = ok; this.hold(); }); }
  stream() {
    this.asked = true;
    const s = new ReadableStream({
      pull: c => { const give = () => { const b = this.take(); if (b) c.enqueue(new Uint8Array(b.buffer, b.byteOffset, b.length)); if (this.ended) { if (this.error) c.error(this.error); else c.close(); } }, p = this.next(); return p ? p.then(give) : give(); },
      cancel: () => { this.q = []; this.size = 0; this.close(); },
    }, { highWaterMark: 0 });
    N.define(s, FROM, { value: this, configurable: true });
    return s;
  }
}
// a descriptor that others have too, as the input of the program: it stays as it is, so the loop says when there is something
// and one read takes it. While it is paused nothing is taken: what comes then is for who reads the descriptor next.
const room = Buffer.allocUnsafeSlow(65536);
class Input extends Source {
  paused = false; asks = 0;
  start(fd) { this.fd = fd; }
  more() {
    if (this.reading || this.ended || this.paused) return;
    this.reading = true;
    const n = ++this.asks, look = () => { if (this.reading && n === this.asks) this.look(); }, s = Y.stat(this.fd);
    if (typeof s !== "number" && (s[2] & 0o170000) !== 0o100000) { N.awaits.set(this.fd, look); if (X.watch(this.fd) >= 0) return; N.awaits.delete(this.fd); }
    N.due.push(look);    // a file, which the loop does not watch
  }
  drop() { if (this.own) { this.own = false; Y.close(this.fd); } }    // a file opened for this
  look() { const k = Y.read(this.fd, room, 0, room.length, -1); if (k === -Y.errno("EAGAIN") || k === -Y.errno("EINTR")) { this.reading = false; this.more(); } else this.came(k, k > 0 ? Buffer.from(room.subarray(0, k)) : undefined); if (this.ended) this.drop(); }
  still() { if (this.reading) { this.reading = false; N.awaits.delete(this.fd); } }
  flow(on) { if (on !== this.paused) return; this.paused = !on; if (!on) this.still(); else if (this.wait) this.more(); this.hold(); }
  close() { this.still(); this.ended = true; this.hold(); this.drop(); }
  hold() { const on = this.wait !== null && this.refd && !this.ended && !this.paused; if (on !== this.held) { this.held = on; N.held.n += on ? 1 : -1; } }
  stream() {
    const s = super.stream(), q = this, get = s.getReader;
    N.define(s, "$bunNativePtr", { value: { updateRef(on) { q.refd = on; q.hold(); }, setFlowing(on) { q.flow(on); } } });
    N.define(s, "getReader", { value: N.named("getReader", function () { const r = get.apply(this, arguments); q.flow(true); return r; }), writable: true, configurable: true });
    return s;
  }
}
let input;    // that of the program is one stream for all who ask
// a named pipe: it is opened without waiting for who writes
N.pipeOf = path => { const fd = N.builtin("fs").openSync(path, 2048), q = new Input(fd, false); q.own = true; return q.stream(); };
N.inputOf = fd => fd === 0 ? input ??= new Input(0, false).stream() : new Input(fd, false).stream();
// the handle that internal/streams/native-readable of Bun's text reads from; undefined when the stream has been used
N.nativeOf = s => {
  const q = s?.[FROM];
  if (!q || s.locked) return undefined;
  s.getReader();
  delete s[FROM];
  const done = end => { if (!q.size && q.ended) { if (q.error) { const e = q.error; q.error = null; throw e; } end[0] = true; return 0; } return q.take(65536); };
  return { start: () => 0, drain: () => undefined, pull(view, end) { const p = q.next(); return p ? p.then(() => done(end)) : done(end); }, updateRef(on) { q.refd = on; q.hold(); }, cancel() { q.q = []; q.size = 0; q.close(); q.tell(); }, setFlowing() {}, onClose: undefined, onDrain: undefined };
};

// ---- what a child reads
const SINK = Symbol("sink");
const given = v => { if (typeof v === "string") return Buffer.from(v); if (N.viewInfo(v, 0) !== undefined || N.bufInfo(v, 0) !== undefined) return N.bytesOf(v); throw bad("write() expects a string, ArrayBufferView, or ArrayBuffer"); };
class Pipe {
  later = []; queued = false; ending = false; done = false; wait = null; sent = 0; since = 0; refd = true; held = false;
  constructor(fd) { this.fd = fd; Y.nonblock(fd, 1); this.id = X.open(fd); N.conn.set(this.id, (k, n) => this.wrote(n)); }
  hold() { const on = this.queued && this.refd; if (on !== this.held) { this.held = on; N.held.n += on ? 1 : -1; } }
  write(b) {
    if (this.done) return 0;
    if (!b.length) return 0;
    if (this.queued) { this.later.push(Buffer.from(b)); return this.promise(b.length); }
    const k = X.send(this.id, b, 0, b.length);
    if (k < 0) { this.close(k); return 0; }
    this.since += b.length;
    if (k === b.length) return k;
    X.queue(this.id, b, k, b.length - k);
    this.queued = true; this.hold();
    return this.promise(b.length);
  }
  promise(n) { this.sent += n; return (this.wait ??= Promise.withResolvers()).promise; }
  wrote(n) {
    this.queued = false;
    if (n < 0) return this.close(n);
    if (this.later.length) { const b = this.later.length === 1 ? this.later[0] : Buffer.concat(this.later); this.later = []; this.queued = true; X.queue(this.id, b, 0, b.length); return; }
    this.hold();
    this.settle();
    if (this.ending) this.close();
  }
  settle() { const w = this.wait, n = this.sent; this.wait = null; this.sent = this.since = 0; w?.resolve(n); }
  flush() { if (this.wait) return this.wait.promise; const n = this.since; this.since = 0; return n; }
  end() { if (this.done) return 0; const n = this.flush(); if (this.queued) this.ending = true; else this.close(); return n; }
  close(k) { if (this.done) return; this.done = true; const f = this.onEnd; this.onEnd = null; N.conn.delete(this.id); X.close(this.id, 0); this.id = 0; this.queued = false; this.hold(); this.later = []; this.settle(); f?.(k < 0 ? N.sysError(k, "write") : undefined); }
}
// Bun.file().writer(): what is small waits for more, until the turn is over or 4096 bytes are there. A pipe or a socket that is full is
// written on when the loop says so, and the one promise of it is for all that was written since.
class Out {
  q = []; size = 0; wait = null; sent = 0; done = false; ending = false; refd = true; held = false; written = 0;
  constructor(at) { this.open(at); N.sinks = (N.sinks ?? 0) + 1; }
  open(at) {
    let fd;
    if (typeof at === "number") { fd = Y.dup(at); if (fd < 0) throw N.sysError(fd, "fcntl"); }
    else fd = N.builtin("fs").openSync(at, process.platform === "win32" ? "r+" : N.builtin("fs").constants.O_WRONLY | N.builtin("fs").constants.O_CREAT | N.builtin("fs").constants.O_NONBLOCK, 0o664);
    const s = Y.stat(fd), kind = typeof s === "number" ? 0 : s[2] & 0o170000;
    if (this.fd !== undefined) this.shutFd();
    this.fd = fd;
    this.polls = kind === 0o010000 || kind === 0o140000;
    this.tty = kind === 0o020000 && N.builtin("tty").isatty(fd);
    if (this.polls) Y.nonblock(fd, 1);
  }
  shutFd() { if (this.fd >= 0) { N.awaits.delete(this.fd); Y.close(this.fd); this.fd = -1; } }
  hold() { const on = this.wait !== null && !this.done && this.refd; if (on !== this.held) { this.held = on; N.held.n += on ? 1 : -1; } }
  // writes what it can: an error, or undefined
  drain() {
    while (this.q.length) {
      const b = this.q[0], k = Y.write(this.fd, b, 0, b.length, -1);
      if (k === -Y.errno("EINTR")) continue;
      if (k === -Y.errno("EAGAIN")) { if (this.polls) return undefined; Bun.sleepSync(1); continue; }
      if (k < 0) return N.sysError(k, "write");
      this.size -= k; this.written += k;
      if (k === b.length) this.q.shift(); else this.q[0] = b.subarray(k);
    }
  }
  watch() { N.awaits.set(this.fd, () => this.more()); X.watch(this.fd, 1); }
  more() {
    const e = this.drain();
    if (e) { this.fail(e); return; }
    if (this.size) { this.watch(); return; }
    this.settle();
    if (this.ending) this.close();
  }
  settle(e) { const w = this.wait, n = this.sent; this.wait = null; this.sent = 0; this.hold(); if (w) { if (e) w.reject(e); else w.resolve(n); } }
  fail(e) { this.close(); this.settle(e); }
  close() { if (this.done) return; this.done = true; N.sinks--; N.outs.delete(this); this.q = []; this.size = 0; this.shutFd(); this.hold(); }
  promise(n) { this.sent += n; if (!this.wait) { this.wait = Promise.withResolvers(); this.hold(); this.watch(); } return this.wait.promise; }
  write(b) {
    const n = b.length;
    if (!n) return 0;
    if (this.wait) {    // there may be room since
      const { promise } = this.wait, e = this.drain();
      if (e) { this.fail(e); return promise; }
      if (!this.size) this.settle();
      else { this.q.push(Buffer.from(b)); this.size += n; return this.promise(n); }
    }
    if (this.size + n < 4096 && !this.tty) { this.q.push(Buffer.from(b)); this.size += n; N.outs.add(this); return n; }
    this.q.push(b); this.size += n;
    const e = this.drain();
    if (e) { this.q.pop(); this.size = this.q.reduce((k, b) => k + b.length, 0); return Promise.reject(e); }    // what was held back before stays
    if (!this.size) return n;
    const last = this.q.length - 1;
    this.q[last] = Buffer.from(this.q[last]);    // the program may change its bytes now
    return this.promise(n);
  }
  soon() { N.outs.delete(this); if (this.done || this.wait || !this.size) return; if (this.drain()) this.close(); else if (this.size) this.promise(0); }
  flush() {
    if (this.wait) return this.wait.promise;
    const k = this.size, e = this.drain();
    if (e) throw e;
    return this.size ? this.promise(k) : k;
  }
  end() {
    if (this.done) return 0;
    if (this.wait) {
      const { promise } = this.wait, e = this.drain();
      if (e) this.fail(e); else if (this.size) this.ending = true; else { this.close(); this.settle(); }
      return promise;
    }
    let r;
    try { r = this.flush(); } catch (e) { this.close(); throw e; }
    if (typeof r === "number") this.close(); else this.ending = true;
    return r;
  }
  start(path, fd) { if (this.done) return; if (typeof path === "string" || typeof fd === "number") this.open(typeof path === "string" ? path : fd); }
}
const wants = o => {
  const { path, fd } = o;
  if (path !== undefined && path !== null && typeof path !== "string") throw N.sysError(-Y.errno("EINVAL"), "write");
  if (fd !== undefined && fd !== null && typeof fd !== "number") throw N.sysError(-Y.errno("EBADF"), "write");
  return [path, fd];
};
N.writerWants = wants;
N.fileWriter = at => new FileSink(new Out(at));
const unshut = s => { if (s.shut) throw new Error("This FileSink has already been closed. A \"direct\" ReadableStream terminates its underlying socket once `async pull()` returns."); };
function FileSink(p) { if (!new.target || !(p instanceof Out || p instanceof Pipe)) throw N.coded(TypeError, "ERR_ILLEGAL_CONSTRUCTOR", "Illegal constructor"); N.define(this, SINK, { value: p }); }
FileSink.prototype = (class {
  close() { const s = this[SINK]; if (s.shut) return; s.shut = true; s.end(); }
  flush() { const s = this[SINK]; unshut(s); return s.done ? true : s.flush(); }
  end(e) { return this[SINK].end(); }
  start(o) { const s = this[SINK]; if (o !== undefined && typeof o === "object" && o !== null && s.start) { const [path, fd] = wants(o); unshut(s); s.start(path, fd); } }
  write(v) { const s = this[SINK]; unshut(s); if (!arguments.length) throw N.coded(TypeError, "ERR_MISSING_ARGS", 'The "chunk" argument must be specified'); if (v === null) throw N.coded(TypeError, "ERR_STREAM_NULL_VALUES", "write() expects a string, ArrayBufferView, or ArrayBuffer"); const b = given(v); return s.done || s.ending ? true : s.write(b); }
  ref() { const s = this[SINK]; s.refd = true; s.hold(); } unref() { const s = this[SINK]; s.refd = false; s.hold(); }
  _getFd() { const s = this[SINK]; return s.done ? -1 : s.fd; }
}).prototype;
N.define(FileSink.prototype, "constructor", { value: FileSink, writable: true, configurable: true });
O.defineProperty(FileSink, "length", { value: 0 });
N.hide(FileSink.prototype);
for (const k of ["close", "flush", "end", "start", "write", "ref", "unref", "_getFd"]) { const d = O.getOwnPropertyDescriptor(FileSink.prototype, k); delete FileSink.prototype[k]; d.enumerable = true; if (k === "end") d.value = N.named("end", function () { const s = this[SINK]; unshut(s); return s.end(); }); if (k === "start" || k === "flush") O.defineProperty(d.value, "length", { value: 1 }); N.define(FileSink.prototype, k, d); }
N.define(FileSink.prototype, "sinkId", { value: 2, enumerable: true });
N.define(FileSink.prototype, Symbol.toStringTag, { value: "FileSink", configurable: true });
N.shown.add(FileSink);
N.FileSink = FileSink; N.Pipe = Pipe;
// A stream of the program, read for the child as it can take it. What is wrong with it from the start, or with what it holds then, the
// program hears of; an error that comes later only ends the input of the child.
const pump = async (s, p, mild) => {
  const t = N.streamState(s), r = s.getReader();
  let first = t.s === "errored" ? 1 : t.c?.q?.length ?? 0;
  p.onEnd = e => { r.cancel(e).catch(() => {}); };
  try { for (;;) { const { value, done } = await r.read(); if (done || p.done) break; const k = p.write(given(value)); first--; if (typeof k === "object") await k; } } catch (e) { if (!p.done) { p.onEnd = null; p.end(); r.cancel(e).catch(() => {}); } if (first > 0 && !mild) throw e; return; }
  p.onEnd = null;
  p.end();
};
// a stream of `type: "direct"`: its pull() writes into the input of the child, and is called before spawn() returns
const direct = (s, p) => {
  const t = N.streamState(s), { src } = t.direct, c = {};
  s.getReader();
  t.direct.begun = true;
  let over = false;
  const open = () => { if (over) throw new Error("This FileSink has already been closed. A \"direct\" ReadableStream terminates its underlying socket once `async pull()` returns."); };
  const end = () => { if (over) return 0; over = true; p.onEnd = null; const n = p.end(); try { t.c.close(); } catch {} return n; };
  const face = { write(v) { open(); return p.write(given(v)); }, flush() { open(); return p.flush(); }, end() { open(); return end(); }, close() { end(); }, start() {}, sinkId: 2 };
  for (const k in face) N.define(c, k, { value: face[k], writable: true, configurable: true });
  p.onEnd = () => { const f = src.cancel; if (typeof f === "function") { const q = f.call(src, undefined); if (typeof q?.then === "function") q.then(undefined, () => {}); } };
  let q;
  try { q = src.pull(c); } catch (e) { end(); throw e; }
  if (typeof q?.then === "function") q.then(end, end);
};

// ---- stdio. One of them: {t: "pipe" | "inherit" | "ignore" | "fd" | "path" | "bytes" | "stream" | "ipc" | "socket", ...}
const name3 = ["stdin", "stdout", "stderr"];
const way = (v, i, sync) => {
  if (v === undefined) return { t: i < 3 ? i === 1 || i === 2 && sync ? "pipe" : i === 2 ? "inherit" : "ignore" : "ignore" };
  if (v === null) return { t: "ignore" };
  if (typeof v === "string") {
    if (v === "pipe" || v === "overlapped") return { t: i === 0 && sync ? "ignore" : "pipe" };
    if (v === "inherit" || v === "ignore" || v === "ipc") return { t: v };
    if (v === "socket-fd") { if (i < 3) throw bad("stdio: 'socket-fd' is only supported at indices >= 3"); return { t: "socket" }; }
    throw bad("stdio must be an array of 'inherit', 'pipe', 'ignore', Bun.file(pathOrFd), number, or null");
  }
  if (typeof v === "number") {
    const n = Math.trunc(v);
    if (!(n >= 0)) throw bad("file descriptor must be a positive integer");
    if (n > 2147483647) throw bad("file descriptor must be a valid integer, received: " + v);
    if (i === 0 && (n === 1 || n === 2)) throw bad("stdout and stderr cannot be used for stdin");
    if ((i === 1 || i === 2) && n === 0) throw bad("stdin cannot be used for stdout or stderr");
    return n === i ? { t: "inherit" } : { t: "fd", fd: n };
  }
  if (v instanceof Blob) {
    const w = v.where_?.();
    if (w !== undefined) return typeof w === "number" ? way(w, i, sync) : { t: "path", path: w };
    if (i === 1 || i === 2) throw bad("Blobs are immutable, and cannot be used for stdout/stderr");
    const b = bytes(v[N.stored]());
    if (i > 2 && b.b) throw bad("Blob cannot be used for stdio[" + i + "] yet");
    return b;
  }
  if (v instanceof ReadableStream) {
    if (i > 2) throw bad("ReadableStream cannot be used for stdio[" + i + "] yet");
    if (sync) throw bad("'" + name3[i] + "' ReadableStream cannot be used in sync mode");
    if (i) return { t: "pipe" };
    if (v.locked || N.streamState(v)?.dist) throw coded(TE, "ERR_INVALID_STATE", "'stdin' ReadableStream has already been used");
    return { t: "stream", s: v };
  }
  if (v instanceof Response || v instanceof Request) {
    if (i) throw bad((v instanceof Response ? "Response" : "Request") + " cannot be used for stdout/stderr");
    if (v.bodyUsed) throw coded(TE, "ERR_BODY_ALREADY_USED", "Body already used");
    return v.body ? way(v.body, i, sync) : { t: "ignore" };
  }
  if (N.viewInfo(v, 0) !== undefined || N.bufInfo(v, 0) !== undefined) { if (i === 1 || i === 2) throw bad("ArrayBufferView cannot be used for stdout/stderr yet"); return bytes(N.bytesOf(v)); }
  const s = i < 3 ? N.streamOf(v) : undefined;    // what an async generator gives; its errors only end the input
  if (s) { const w = way(s, i, sync); w.mild = true; return w; }
  throw bad("stdio must be an array of 'inherit', 'ignore', or null");
};
const bytes = b => b.length ? { t: "bytes", b: Buffer.from(b) } : { t: "ignore" };

// ---- the options
const noNull = (kind, n, s) => { if (s.includes("\0")) throw coded(TE, "ERR_INVALID_ARG_VALUE", "The " + kind + " '" + n + "' must be a string without null bytes. Received " + JSON.stringify(s)); return s; };
const wholeNo = (o, k, max) => {
  const v = o[k];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "number") throw bad("The \"" + k + "\" property must be of type number. Received " + typeof v);
  if (v !== v) throw coded(RangeError, "ERR_OUT_OF_RANGE", "The value of \"" + k + "\" is out of range. It must be a non-negative integer. Received NaN");
  if (v === Infinity && k === "timeout") return undefined;
  if (v < 0 || v > max) throw coded(RangeError, "ERR_OUT_OF_RANGE", "The value of \"" + k + "\" is out of range. It must be >= 0 and <= " + max + ". Received " + v);
  if (!Number.isInteger(v)) throw bad("The \"" + k + "\" property must be of type integer. Received number");
  return v;
};
function options(a, b, sync) {
  let list, o;
  if (Array.isArray(a)) { list = a; o = b; } else if (a !== null && typeof a === "object") { o = a; list = o.cmd; if (list === undefined || list === null || typeof list !== "object" && typeof list !== "string") throw bad("cmd must be an array"); } else throw bad("cmd must be an array");
  if (o === undefined || o === null || typeof o !== "object" && typeof o !== "function") o = {};
  const r = { sync, argv0: undefined, cwd: undefined, env: undefined, ipc: undefined };
  if (o.argv0 !== undefined && o.argv0 !== null) r.argv0 = noNull("property", "options.argv0", String(o.argv0));
  if (o.cwd !== undefined && o.cwd !== null) { let c = o.cwd; if (c instanceof URL) c = N.builtin("url").fileURLToPath(c); c = noNull("property", "options.cwd", String(c)); if (c) r.cwd = c; }
  if (!sync && typeof o.ipc === "function") {
    r.ipc = o.ipc;
    const s = o.serialization;
    if (s !== undefined && s !== "json" && s !== "advanced") throw bad("serialization must be \"json\" or \"advanced\"");
    r.advanced = s !== "json";
  }
  const sig = o.signal;
  if (sig !== undefined && sig !== null) {
    if (!(sig instanceof AbortSignal)) throw N.codeError("ERR_INVALID_ARG_TYPE", "signal", "AbortSignal", sig);
    if (sig.aborted) throw aborted(sig);
    r.signal = sig;
  }
  const fn = k => { const f = o[k]; if (f === undefined || f === null) return undefined; if (typeof f !== "function") throw bad(k + " must be a function or undefined"); return f; };
  r.onDisconnect = fn("onDisconnect"); r.onExit = fn("onExit");
  const env = o.env;
  if (env !== undefined && env !== null) {
    if (typeof env !== "object" && typeof env !== "function") throw bad("env must be an object");
    r.env = [];
    for (const k in env) { const v = env[k]; if (v === undefined) continue; const s = String(v); noNull("property", "options.env['" + k + "']", k); if (s.includes("\0")) throw coded(TE, "ERR_INVALID_ARG_VALUE", "The property 'options.env['" + k + "']' must be a string without null bytes. Received \"" + s + "\""); r.env.push(k + "=" + s); if (k === "PATH" || win && k.toUpperCase() === "PATH") r.path = s; }
  } else { r.env = first.slice(); r.path = (first.find(e => win ? /^path=/i.test(e) : e.startsWith("PATH=")) ?? "").slice(5); }
  if (r.path === undefined || r.path === "") r.path = win ? process.env.PATH : "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin";
  if (typeof list === "string") r.argv = [...list]; else { if (typeof list[Symbol.iterator] !== "function" && list.length === undefined) throw bad("cmd must be an array"); r.argv = Array.from(list); }
  if (!r.argv.length) throw bad("cmd must not be empty");
  r.argv[0] = noNull("argument", "args[0]", String(r.argv[0]));
  r.file = find(r.argv[0], r.path, r.cwd);
  for (let i = 1; i < r.argv.length; i++) r.argv[i] = noNull("argument", "args[" + i + "]", String(r.argv[i]));
  const s = o.stdio;
  let l = [o.stdin, o.stdout, o.stderr];
  if (s !== undefined && s !== null) { if (!Array.isArray(s)) throw bad("stdio must be an array"); l = s.slice(); while (l.length < 3) l.push(undefined); for (let i = 0; i < l.length; i++) l[i] = l[i] === undefined && i > 2 ? null : l[i]; r.io = l.map((v, i) => way(v, i, sync)); } else { const e = {}; for (const i of [0, 2, 1]) e[i] = way(l[i], i, sync); r.io = [e[0], e[1], e[2]]; }
  r.lazy = !!o.lazy && !sync; r.flags = (o.detached ? 1 : 0) | (win && o.windowsVerbatimArguments ? 4 : 0);
  r.uid = wholeNo(o, "uid", 4294967295); r.gid = wholeNo(o, "gid", 4294967295);
  r.timeout = wholeNo(o, "timeout", Number.MAX_SAFE_INTEGER);
  r.hasTimeout = r.timeout !== undefined;
  r.sig = sigNo(o.killSignal);
  if (typeof o.maxBuffer === "number" && o.maxBuffer > 0 && o.maxBuffer < Infinity && r.io.some((w, i) => (i === 1 || i === 2) && w.t === "pipe")) r.most = Math.trunc(o.maxBuffer);
  else if (o.maxBuffer === 0 && r.io.some((w, i) => i && w.t === "pipe")) r.most = 0;
  if (o.terminal !== undefined && o.terminal !== null) { if (sync) throw bad("terminal option is only supported for Bun.spawn, not Bun.spawnSync"); r.term = N.terminals().forSpawn(o.terminal); r.flags |= 3; }
  return r;
}
const aborted = s => { const e = coded(Error, "ABORT_ERR", "The operation was aborted"); N.define(e, "name", { value: "AbortError", writable: true, configurable: true }); if (s.reason !== undefined) N.define(e, "cause", { value: s.reason, writable: true, configurable: true }); return e; };
function find(cmd, path, cwd) {
  if (cmd.includes("/") || win && /[\\:]/.test(cmd)) return cmd;
  const f = cmd === "" ? null : N.which(cmd, { PATH: path, cwd });
  if (f) return f;
  const e = coded(Error, "ENOENT", "Executable not found in $PATH: \"" + cmd + "\"");
  N.define(e, "code", { value: "ENOENT", enumerable: true, writable: true, configurable: true });
  if (cmd) e.path = cmd;
  e.errno = -Y.errno("ENOENT");
  throw e;
}
const failed = (rc, r) => N.sysError(rc, "posix_spawn", r.argv[0]);
// makes the descriptors, starts the child, and closes what only the child needs. r.ends[i]: our end of the pipe with number i
function launch(r) {
  const fds = [], close = [], ends = r.ends = [];
  const no = rc => { for (const f of ends) if (f >= 0) Y.close(f); throw failed(rc, r); };
  try {
    const pair = (i, out, sock) => { const p = Y.pipe(sock ? 1 : out ? 0 : 2); if (typeof p === "number") no(p); const [mine, its] = sock || out ? p : [p[1], p[0]]; ends[i] = mine; close.push(its); fds[i] = its; };
    if (r.term) fds[0] = fds[1] = fds[2] = r.term.slave();
    r.io.forEach((w, i) => {
      if (r.term && i < 3) return;
      switch (w.t) {
        case "pipe": case "socket": pair(i, i > 0, i > 2); break;
        case "stream": case "bytes": pair(i, false, i > 2); break;
        case "inherit": fds[i] = i < 3 ? INHERIT : i; break;
        case "fd": fds[i] = w.fd; break;
        case "path": { const f = Y.open(w.path, (i === 0 ? 0 : i < 3 ? 1 : 2) | (win ? 256 : process.platform === "darwin" ? 512 : 64), 0o664); if (f < 0) no(f); close.push(f); fds[i] = f; break; }
        default: fds[i] = i < 3 ? NUL : INHERIT;    // above 2: closed
      }
      if (w.t === "ipc" && r.ipc && i > 2) r.at ??= i;
    });
    const env = r.env;
    if (r.ipc) { const i = r.at ?? fds.length; pair(i, true, true); r.chan = ends[i]; ends[i] = undefined; env.push("NODE_CHANNEL_FD=" + i, "NODE_CHANNEL_SERIALIZATION_MODE=" + (r.advanced ? "advanced" : "json")); }
    const c = Y.launch(r.file, [r.argv0 ?? r.argv[0], ...r.argv.slice(1)], env, r.cwd, fds, r.flags, r.uid, r.gid);
    if (typeof c === "number") { if (r.chan >= 0) Y.close(r.chan); no(c); }
    return c;
  } finally { for (const f of close) Y.close(f); }
}

// ---- what a child used
const use = Symbol("usage");
class ResourceUsage {
  constructor(u) { N.define(this, use, { value: u }); }
  get contextSwitches() { const u = this[use]; return { __proto__: null, voluntary: u[3], involuntary: u[4] }; }
  get cpuTime() { const u = this[use], user = BigInt(Math.round(u[0])), system = BigInt(Math.round(u[1])); return { __proto__: null, user, system, total: user + system }; }
  get maxRSS() { return this[use][2]; }
  get messages() { return { __proto__: null, sent: 0, received: 0 }; } get ops() { return { __proto__: null, in: 0, out: 0 }; }
  get shmSize() { return 0; } get signalCount() { return 0; } get swapCount() { return 0; }
}
N.hide(ResourceUsage.prototype);
for (const k of O.getOwnPropertyNames(ResourceUsage.prototype)) if (k !== "constructor") N.define(ResourceUsage.prototype, k, { enumerable: true });
N.define(ResourceUsage.prototype, Symbol.toStringTag, { value: "ResourceUsage", configurable: true });
N.shown.add(ResourceUsage);

function spawnSync(a, b) {
  const r = options(a, b, true), [h, pid] = launch(r), e = r.ends, io = r.io;
  for (let i = 3; i < e.length; i++) if (e[i] >= 0) { if (io[i].t === "bytes") Y.write(e[i], io[i].b, 0, io[i].b.length, -1); }
  const q = Y.runSync(h, e[0] ?? -1, io[0].b, e[1] ?? -1, e[2] ?? -1, (N.spawnLimit ? N.spawnLimit(r.timeout) : r.timeout) ?? 0, r.sig, r.most === 0 ? 1 : r.most ?? 0), v = { exitCode: q[1] ? null : q[0] };
  for (let i = 3; i < e.length; i++) if (e[i] >= 0) Y.close(e[i]);
  if (q[1]) v.signalCode = sigName(q[1]);
  v.stdout = q[2]; v.stderr = q[3];
  for (const k of ["stdout", "stderr"]) if (v[k]) v[k] = Buffer.from(v[k]);
  v.success = q[0] === 0 && !q[1];
  v.resourceUsage = new ResourceUsage(q.slice(6));
  if (r.hasTimeout) v.exitedDueToTimeout = !!q[4];
  if (r.most !== undefined) v.exitedDueToMaxBuffer = !!q[5];
  v.pid = pid;
  return v;
}

// ---- a child that runs beside the program
const K = Symbol("child"), kids = new Map();    // by the handle of the native side
const me = p => { const k = p?.[K]; if (!k) throw new TE("Expected this to be instanceof Subprocess"); return k; };
const hold = k => { const on = k.ref && !k.over; if (on !== k.held) { k.held = on; N.held.n += on ? 1 : -1; } };
class Subprocess {
  constructor(k) { N.define(this, K, { value: k }); }
  get connected() { return !!me(this).chan?.open; }
  disconnect() { const k = me(this); k.chan?.disconnect(); }
  get exitCode() { return me(this).code; }
  get exited() { const k = me(this); return k.exited ??= k.over ? Promise.resolve(k.code ?? 128 + k.signo) : (k.end = Promise.withResolvers()).promise; }
  kill(s) { const k = me(this), n = sigNo(s, true); stop(k, n); }
  get killed() { return me(this).over; }
  get pid() { return me(this).pid; }
  get readable() { return this.stdout; }
  ref() { const k = me(this); k.ref = true; hold(k); }
  resourceUsage() { const u = me(this).usage; return u && new ResourceUsage(u); }
  send(m) {
    const k = me(this);
    return N.ipc().send(k.chan, arguments, false, k.over ? "Subprocess.send() cannot be used after the process has exited." : "Subprocess.send() can only be used if an IPC channel is open.");
  }
  get signalCode() { return me(this).sig; }
  get stderr() { return output(me(this), 2); }
  get stdin() { const k = me(this); return k.r.term ? null : k.sink; }
  get stdio() { const k = me(this); return [null, null, null, ...k.r.io.slice(3).map((w, i) => k.r.ends[i + 3] ?? null)]; }
  get stdout() { return output(me(this), 1); }
  get terminal() { return me(this).r.term?.shown; }
  unref() { const k = me(this); k.ref = false; hold(k); }
  get writable() { return this.stdin; }
  [Symbol.asyncDispose]() { const k = me(this); if (k.over) return undefined; stop(k, k.r.sig); return this.exited; }
}
delete Subprocess.prototype.constructor;
N.define(Subprocess.prototype, Symbol.asyncDispose, { enumerable: true });
for (const k of O.getOwnPropertyNames(Subprocess.prototype)) if (k !== "constructor") N.define(Subprocess.prototype, k, { enumerable: true });
N.define(Subprocess.prototype, Symbol.toStringTag, { value: "Subprocess", configurable: true });
N.shown.add(Subprocess.prototype);
N.channelOf = p => p?.[K]?.chan;
const output = (k, i) => { if (k.r.term) return null; const s = k.src[i]; if (s) return k.out[i] ??= s.stream(); const w = k.r.io[i]; return w.t === "fd" ? w.fd : undefined; };
const stop = (k, n) => { if (k.over) return; if (k.gone) return; const rc = Y.kill(k.pid, n); if (rc < 0 && rc !== -Y.errno("ESRCH")) throw N.sysError(rc, "kill"); };
// a child that is stopped for its time, its output or its signal: nobody waits for what others may still write into its pipes
const halt = k => { if (k.over || k.gone) return; k.halted = true; stop(k, k.r.sig); };
// a child whose spawn() throws after all: it is ended, and nothing of it stays
const drop = k => {
  k.ref = false; hold(k);
  if (k.timer) clearTimeout(k.timer);
  if (k.stop) k.r.signal.removeEventListener("abort", k.stop);
  for (const s of k.src) s?.close();
  Y.kill(k.pid, 9);
  for (let i = 0; kids.has(k.h) && i < 2000; i++) { reap(); if (kids.has(k.h)) N.sleep(1); }
  ended.delete(k); k.over = true;
};
function spawn(a, b) {
  const r = options(a, b, false);
  let c;
  try { c = launch(r); } catch (e) { r.term?.failed(); throw e; }
  const k = { r, h: c[0], pid: c[1], code: null, sig: null, signo: 0, over: false, gone: null, idle: 0, ref: true, held: false, src: [], out: [], sink: undefined, exited: null, end: null, usage: undefined, ctx: N.context() }, p = k.p = new Subprocess(k), io = r.io, e = r.ends;
  kids.set(k.h, k);
  hold(k);
  for (const i of [1, 2]) if (e[i] >= 0) { const s = k.src[i] = new Source(e[i], !r.lazy || r.most !== undefined); if (r.most !== undefined) s.onData = n => { if (n > r.most && !k.full) { k.full = true; halt(k); } }; }
  if (e[0] >= 0) {
    const q = k.pipe = new Pipe(e[0]);
    if (io[0].t === "pipe") k.sink = new FileSink(q);
    else if (io[0].t === "bytes") { q.write(io[0].b); q.end(); } else k.sink = io[0].s;
  }
  io.forEach((w, i) => { if (i > 2 && w.t === "bytes") { const q = new Pipe(e[i]); q.write(w.b); q.end(); e[i] = undefined; } });
  if (r.term) r.term.started(p);
  if (r.timeout > 0) { k.timer = setTimeout(() => halt(k), Math.min(r.timeout, 2147483647)); k.timer.unref(); }
  if (r.signal) { k.stop = () => halt(k); r.signal.addEventListener("abort", k.stop, { once: true }); }
  if (r.ipc) k.chan = N.ipc().open(r.chan, r.advanced, { target: p, message: (m, h) => within(k.ctx, r.ipc, m, p, h), closed: () => { if (r.onDisconnect) within(k.ctx, r.onDisconnect, true); } });
  if (k.pipe && io[0].t === "stream") if (N.streamState(io[0].s).direct?.begun === false) try { direct(io[0].s, k.pipe); } catch (e) { drop(k); throw e; } else pump(io[0].s, k.pipe, io[0].mild);
  return p;
}
// the children that have ended: one of them is told when all that it wrote has been read. 1: told, 0: none waits, -1: some wait
const ended = new Set();
N.children = looked => {
  if (looked) { if (!X.pending()) for (const k of ended) k.idle++; return 0; }
  reap();
  if (!ended.size) return 0;
  let young = false;
  for (const k of ended) { if (k.idle >= 2 || ++k.turns > 5000) { ended.delete(k); finish(k); return 1; } if (k.turns < 5) young = true; }
  return young ? -2 : -1;
};
function reap() {
  const l = kids.size ? Y.reap() : undefined;
  if (l) for (const q of l) { const k = kids.get(q[0]); if (k) { k.gone = q; k.idle = k.turns = 0; kids.delete(q[0]); ended.add(k); } }
}
function finish(k) {
  const q = k.gone, r = k.r;
  k.over = true;
  k.code = q[2] ? null : q[1]; k.signo = q[2]; k.sig = q[2] ? sigName(q[2]) : null; k.usage = q.slice(3);
  hold(k);
  if (k.timer) clearTimeout(k.timer);
  if (k.stop) r.signal.removeEventListener("abort", k.stop);
  if (k.halted) for (const s of k.src) if (s && !s.ended) { s.close(); s.tell(); }
  if (k.pipe && !k.pipe.done) k.pipe.close();
  r.term?.ended(k.p);
  k.end?.resolve(k.code ?? 128 + k.signo);
  N.due.unshift(() => { if (r.onExit) within(k.ctx, r.onExit, k.p, k.code, k.sig, undefined); k.chan?.finish(); });    // who waits for `exited` goes on before
}
return { spawn, spawnSync };
