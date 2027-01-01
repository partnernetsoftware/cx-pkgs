// Bun.Terminal: a pseudo terminal, and the modes of the terminals of the program (setRawMode). The rules follow
// src/runtime/api/bun/Terminal.rs.
const Y = N.sys, X = N.net, O = Object, { Buffer } = N.builtin("buffer"), mac = process.platform === "darwin";
// where the kernel keeps the four words of flags, and the flags: Linux, macOS
const W = mac ? 8 : 4, CC = mac ? 32 : 17, f = (l, m) => mac ? m : l;
const ICRNL = 0x100, IXON = f(0x400, 0x200), BRKINT = 2, INPCK = 0x10, ISTRIP = 0x20, ONLCR = f(4, 2), CS8 = f(0x30, 0x300), ECHO = 8, ICANON = f(2, 0x100), IEXTEN = f(0x8000, 0x400), ISIG = f(1, 0x80), VMIN = f(6, 16), VTIME = f(5, 17);
const START = [ICRNL | IXON | 0x800 | 0x2000 | BRKINT | 0x4000, 1 | ONLCR, f(0x80, 0x800) | CS8 | f(0x400, 0x4000) | f(15, 0), ICANON | ISIG | IEXTEN | ECHO | f(0x10 | 0x20 | 0x800 | 0x200, 2 | 4 | 1 | 0x40)];
const KEYS = mac ? [4, 0, 0, 0x7f, 23, 21, 18, 0, 3, 0x1c, 26, 0, 17, 19, 22, 15, 1, 0] : [3, 0x1c, 0x7f, 21, 4, 0, 1, 0, 17, 19, 26, 0, 18, 15, 23, 22];
const modes = fd => { const b = Y.ttyMode(fd); return typeof b === "number" ? undefined : Buffer.from(b); };
const word = (b, i) => b.readUInt32LE(i * W), put = (b, i, v) => b.writeUInt32LE(v >>> 0, i * W);
const raw = b => { put(b, 0, word(b, 0) & ~(BRKINT | ICRNL | INPCK | ISTRIP | IXON)); put(b, 1, word(b, 1) | ONLCR); put(b, 2, word(b, 2) | CS8); put(b, 3, word(b, 3) & ~(ECHO | ICANON | IEXTEN | ISIG)); b[CC + VMIN] = 1; b[CC + VTIME] = 0; return b; };
// saved: {was: the modes before the first change}; 0 or a negative number
const setRaw = (fd, on, saved) => { const b = modes(fd); if (!b) return Math.min(-1, Y.ttyMode(fd)); if (on) { saved.was ??= Buffer.from(b); return Y.ttyMode(fd, raw(b)); } const w = saved.was; saved.was = undefined; return w ? Y.ttyMode(fd, w) : 0; };
const T = Symbol("terminal"), fail = m => new Error(m);
const state = t => { const s = t?.[T]; if (!s) throw new TypeError("Expected this to be instanceof Terminal"); return s; };
const given = (o, k) => { const v = o[k]; return v === undefined || v === null ? undefined : v; };
const call = (s, k, ...a) => { const g = s[k]; if (!g) return; const was = N.context(); N.context(s.ctx); try { g.call(s.shown, s.shown, ...a); } catch (e) { N.throwOut(e); } finally { N.context(was); } };
const hold = s => { const on = s.ref && s.id > 0; if (on !== s.held) { s.held = on; N.held.n += on ? 1 : -1; } };
function open(o, shown) {
  const size = (k, d) => { const v = given(o, k); if (v === undefined) return d; const n = v | 0; return n >= 1 && n <= 65535 ? n : d; };
  const cols = size("cols", 80), rows = size("rows", 24), name = given(o, "name");
  if (name !== undefined && Buffer.byteLength(String(name)) > 128) throw fail("Terminal name too long (max 128 characters)");
  const cb = k => { const v = given(o, k); return typeof v === "function" ? v : undefined; }, s = { data: cb("data"), exit: cb("exit"), drain: cb("drain"), ctx: N.context(), shown, closed: false, quiet: false, ref: true, held: false, inline: false, later: [], queued: false, saved: {} };
  const p = Y.pty(cols, rows);
  if (typeof p === "number") throw fail(p === -Y.errno("ENOSYS") ? "PTY not supported on this platform" : "Failed to open PTY");
  [s.fd, s.slave] = p;
  const b = modes(s.slave);
  if (b) { START.forEach((v, i) => put(b, i, v)); KEYS.forEach((v, i) => { b[CC + i] = v; }); Y.ttyMode(s.slave, b); }
  Y.nonblock(s.fd, 1);
  s.id = X.open(s.fd);
  N.conn.set(s.id, (kind, n, b) => {
    if (kind === 3) { if (n > 0) { if (!s.quiet) call(s, "data", b); if (s.id) X.read(s.id); } else done(s, n < 0 ? 1 : 0); return; }
    s.queued = false;
    if (n < 0) return;
    if (s.later.length) { const b = Buffer.concat(s.later); s.later = []; s.queued = true; X.queue(s.id, b, 0, b.length); } else call(s, "drain");
  });
  X.read(s.id);
  hold(s);
  return s;
}
// nothing more comes from the other side
const done = (s, code) => { if (!s.id) return; N.conn.delete(s.id); X.close(s.id, 0); s.id = 0; s.later = []; hold(s); if (s.slave >= 0) { Y.close(s.slave); s.slave = -1; } if (!s.quiet) call(s, "exit", code, null); };
const close = s => { if (s.closed) return; s.closed = true; done(s, 0); };
const live = s => { if (s.closed) throw fail("Terminal is closed"); return s; };
const flags = (s, i) => { const b = s.closed || !s.id ? undefined : modes(s.fd); return b ? word(b, i) : 0; };
const setFlags = (s, i, v) => { if (s.closed || !s.id) return; v = Math.max(0, Math.min(4294967295, +v)) || 0; const b = modes(s.fd); if (b) { put(b, i, v); Y.ttyMode(s.fd, b); } };
const number = v => typeof v === "number" && (v | 0) >= 1 && (v | 0) <= 65535;
class Terminal {
  constructor() { const o = arguments[0]; if (o === null || typeof o !== "object" && typeof o !== "function") throw fail("Terminal constructor requires an options object"); N.define(this, T, { value: open(o, this) }); }
  close() { close(state(this)); }
  get closed() { return state(this).closed; }
  get controlFlags() { return flags(state(this), 2); } set controlFlags(v) { setFlags(state(this), 2, v); }
  get inputFlags() { return flags(state(this), 0); } set inputFlags(v) { setFlags(state(this), 0, v); }
  get localFlags() { return flags(state(this), 3); } set localFlags(v) { setFlags(state(this), 3, v); }
  get outputFlags() { return flags(state(this), 1); } set outputFlags(v) { setFlags(state(this), 1, v); }
  ref() { const s = state(this); s.ref = true; hold(s); }
  resize(cols, rows) { const s = live(state(this)); if (!number(cols)) throw fail("resize() requires valid cols argument"); if (!number(rows)) throw fail("resize() requires valid rows argument"); if (s.id && Y.ttySize(s.fd, rows | 0, cols | 0) < 0) throw fail("Failed to resize terminal"); }
  setRawMode(on) { const s = live(state(this)); if (setRaw(s.id ? s.fd : -1, !!on, s.saved) < 0) throw fail("Failed to set raw mode"); }
  unref() { const s = state(this); s.ref = false; hold(s); }
  write(v) {
    const s = live(state(this));
    if (v === undefined || v === null) throw fail("write() requires data argument");
    let b;
    if (typeof v === "string" || v instanceof String) b = Buffer.from(String(v)); else if (N.viewInfo(v, 0) !== undefined || N.bufInfo(v, 0) !== undefined) b = N.bytesOf(v); else throw fail("write() argument must be a string or ArrayBuffer");
    if (!b.length || !s.id) return b.length;
    if (s.queued) { s.later.push(Buffer.from(b)); return b.length; }
    const k = X.send(s.id, b, 0, b.length);
    if (k < 0) throw N.sysError(k, "write");
    if (k < b.length) { s.queued = true; X.queue(s.id, b, k, b.length - k); } else if (s.drain && !s.tells) { s.tells = true; N.due.push(() => { s.tells = false; if (s.id) call(s, "drain"); }); }
    return b.length;
  }
  [Symbol.asyncDispose]() { const s = state(this); s.quiet = true; close(s); return Promise.resolve(); }
}
N.hide(Terminal.prototype);
for (const k of O.getOwnPropertyNames(Terminal.prototype)) if (k !== "constructor") N.define(Terminal.prototype, k, { enumerable: true });
N.define(Terminal.prototype, Symbol.asyncDispose, { enumerable: true });
N.define(Terminal.prototype, Symbol.toStringTag, { value: "Terminal", configurable: true });
N.shown.add(Terminal);
const bad = m => N.coded(TypeError, "ERR_INVALID_ARG_TYPE", m);
// for Bun.spawn: one that is there, or one that is made for this child
function forSpawn(v) {
  let t = v, mine = false;
  if (v instanceof Terminal) { const s = state(v); if (s.closed || !s.id) throw bad("terminal is closed"); if (s.inline) throw bad("terminal was created inline by a previous spawn and cannot be reused"); }
  else { if (typeof v !== "object") throw bad("terminal must be a Terminal object or options object"); t = new Terminal(v); state(t).inline = mine = true; }
  const s = state(t);
  return { shown: t, slave: () => s.slave, started() {}, failed() { if (mine) { s.quiet = true; close(s); } }, ended() { if (mine && s.slave >= 0) { Y.close(s.slave); s.slave = -1; s.ref = false; hold(s); } } };
}
const states = new Map();
return { Terminal, forSpawn, setRawMode(fd, on) { let s = states.get(fd); if (!s) states.set(fd, s = {}); return setRaw(fd, on, s); }, size: fd => Y.ttySize(fd) };
