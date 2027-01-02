// What the clients of PostgreSQL and of MySQL share, as Bun's src/sql_jsc/shared: the connection with its TLS and its
// timers, what is written and when, the names of the columns, the errors.
N.library();
const O = Object, U = undefined, TE = TypeError, Buffer = N.builtin("buffer").Buffer, E = N.codeError, { setTimeout, clearTimeout } = G;
const arg = m => N.coded(TE, "ERR_INVALID_ARG_TYPE", m);
const secure = () => N.secure ?? N.load("secure")(N, G);
const text = (b, from = 0, to = b.length) => N.decode(b, 0, from, to);

// ---- what goes out: numbers, texts and bytes, one after the other
class Out {
  constructor() { this.b = Buffer.allocUnsafeSlow(1024); this.n = 0; this.at = 0; }
  get size() { return this.n - this.at; }
  room(k) {
    if (this.n + k <= this.b.length) return;
    if (this.at && this.size + k <= this.b.length >> 1) { this.b.copyWithin(0, this.at, this.n); this.n -= this.at; this.at = 0; return; }
    const b = Buffer.allocUnsafeSlow(Math.max(this.b.length * 2, this.n + k));
    b.set(this.b.subarray(this.at, this.n)); this.n -= this.at; this.at = 0; this.b = b;
  }
  u8(v) { this.room(1); this.b[this.n++] = v; }
  u16(v) { this.room(2); this.b[this.n++] = v >>> 8; this.b[this.n++] = v; }
  u32(v) { this.room(4); this.b.writeInt32BE(v | 0, this.n); this.n += 4; }
  le(v, size) { this.room(size); for (let i = 0; i < size; i++) { this.b[this.n++] = v & 255; v = Math.floor(v / 256); } }
  bytes(v) { this.room(v.length); this.b.set(v, this.n); this.n += v.length; }
  text(s) { const k = N.utf8Length(s); this.room(k); if (k) this.b.utf8Write(s, this.n, k); this.n += k; return k; }
  zero() { this.u8(0); }
  sent(k) { this.at += k; if (this.at === this.n) this.clear(); }
  clear() { this.at = this.n = 0; if (this.b.length > 1 << 20) this.b = Buffer.allocUnsafeSlow(1024); }
}

// ---- errors. They are those of bun:sql, without a stack of this file
const classes = () => N.up("internal/sql/errors");
function failure(name, message, fields) {
  const C = classes()[name], e = O.setPrototypeOf(new Error(message), C.prototype);
  delete e.line; delete e.column;
  // the stack follows the message until it is first read: the pool puts the address into it
  const stack = value => { O.defineProperty(e, "stack", { value, writable: true, enumerable: false, configurable: true }); return value; };
  O.defineProperty(e, "stack", { get: () => stack(name + ": " + e.message), set: stack, enumerable: false, configurable: true });
  e.name = name;
  for (const k in fields) if (fields[k] !== U) e[k] = fields[k];
  return e;
}
const call = (f, ...a) => { try { return f(...a); } catch (e) { N.throwOut(e); return U; } };
const units = [["y", 31536e6], ["w", 6048e5], ["d", 864e5], ["h", 36e5], ["m", 6e4]];
const lasting = ms => { let s = ""; for (const [u, n] of units) if (ms >= n) { s += Math.floor(ms / n) + u; ms %= n; if (!ms) return s; } const [k, u] = ms >= 1000 ? [Math.floor(ms / 100) / 10, "s"] : [ms, "ms"]; return s + k + u; };

// ---- names of columns: one that is an index of an array is kept under that, and the last of several with a name counts
const indexed = s => s.length > 0 && s.length <= 10 && /^(?:0|[1-9]\d*)$/.test(s) && +s < 4294967295;
const shape = names => { const seen = new Set(), put = []; for (let i = names.length; i-- > 0;) { put[i] = !seen.has(names[i]); seen.add(names[i]); } return put; };
// what a row of these columns is made of: its keys, and for each column whether it is one
class Columns {
  constructor(names) { this.names = names; this.put = null; }
  row(cells) {
    const o = {}, put = this.put ??= shape(this.names), n = this.names;
    for (let i = 0; i < n.length; i++) if (put[i]) { const k = n[i], v = i < cells.length ? cells[i] : null; if (k === "__proto__") O.defineProperty(o, k, { value: v, writable: true, enumerable: true, configurable: true }); else o[k] = v; }
    return o;
  }
}
const described = (query, types, keys, columns) => ({ string: query, types: [...types], columns: columns.map(c => { const o = {}; keys.forEach((k, i) => { o[k] = c[i]; }); return o; }) });

// ---- the arguments of createConnection that both take
const MODES = { DISABLE: 0, PREFER: 1, REQUIRE: 2, CA: 3, FULL: 4 };
const period = v => { v = +v; return v > 0 ? Math.min(Math.trunc(v), 2147483647) : 0; };
function settings(host, mode, tls, idle, connection, life) {
  if (typeof mode !== "number") throw E("ERR_INVALID_ARG_TYPE", "sslMode", "number", mode);
  if (!Number.isInteger(mode)) throw E("ERR_OUT_OF_RANGE", "sslMode", "an integer", mode);
  if (mode < 0 || mode > 4) throw E("ERR_OUT_OF_RANGE", "sslMode", ">= 0 && <= 4", mode);
  if (host.includes("\0")) throw arg("hostname must not contain null bytes");
  const r = { mode, tls: null, name: "", verifies: false, check: null, idle: period(idle), connection: period(connection), life: period(life) };
  if (mode !== MODES.DISABLE) {
    if (tls === null || typeof tls !== "object" && typeof tls !== "function") throw arg("tls must be a boolean or an object");
    r.tls = secure().settings(tls, false);
    r.name = (r.tls.name ?? "").replace(/^\[(.*:.*)\]$/, "$1").replace(/^([\da-f]*:[\da-f:.]*)%.*$/i, "$1");    // an IPv6 address without brackets and zone
    if (r.tls.name !== undefined) r.tls.name = r.name;
    r.verifies = r.tls.reject && mode >= MODES.CA;
  }
  if (tls !== null && typeof tls === "object") {
    const f = tls.checkServerIdentity;
    if (typeof f === "function") { if (r.verifies) r.check = f; } else if (f !== U && f !== null) throw E("ERR_INVALID_ARG_TYPE", "tls.checkServerIdentity", "function", f);
  }
  return r;
}
// what the program says of a certificate: null, or why not
function verdict(check, name, cert) {
  try {
    const r = check(name, N.keys.legacy(cert));
    if (r !== null && typeof r === "object" && !(r instanceof Promise)) return { own: r };
    return r ? { own: N.coded(TE, "ERR_INVALID_RETURN_VALUE", 'Expected undefined or an Error to be returned from the "tls.checkServerIdentity" function but got ' + N.received(r) + ".") } : null;
  } catch (e) { return { own: e }; }
}

// ---- what came in and is not a whole message yet, in a buffer that grows
class In {
  constructor() { this.b = null; this.n = 0; }
  join(b) {
    if (!this.n) return b;
    const n = this.n + b.length;
    if (n > this.b.length) { const g = Buffer.allocUnsafeSlow(Math.max(n, this.b.length * 2)); g.set(this.b.subarray(0, this.n)); this.b = g; }
    this.b.set(b, this.n); this.n = n;
    return this.b.subarray(0, n);
  }
  // B was read up to AT
  keep(b, at) {
    if (this.n && !at) return;
    const n = b.length - at;
    if (n) { const g = Buffer.allocUnsafeSlow(Math.max(n, 256)); g.set(b.subarray(at)); this.b = g; } else this.b = null;
    this.n = n;
  }
}

// ---- a connection. The protocol gives: opened(), came(bytes), drained(), lost(connected), refused(), secured(), failWith(error),
// stage() (a text while it connects, 1 when it is ready, 0 when it is closed), busy, flushes()
class Link {
  constructor(set) {
    this.set = set; this.sock = null; this.out = new Out(); this.full = false; this.kept = true; this.keep = false;
    this.timer = null; this.lifeTimer = null; this.expired = false; this.taken = false; this.reading = false; this.queued = false; this.path = "";
  }
  dial(host, port, path) {
    this.path = path;
    const at = path ? { unix: path } : { hostname: host, port };
    this.dialing = true;
    N.socketPart().connect({ ...at, socket: this.#hooks(false), begun: s => { this.sock = s; } }).catch(() => {});
    this.dialing = false;
  }
  #hooks(tls) {
    const mine = s => s === this.sock;
    return {
      open: s => { if (!tls && mine(s)) { this.sock = s; if (!this.path) s.setKeepAlive(true, 60000); this.opened(); } },
      data: (s, b) => { if (mine(s)) this.came(b); },
      drain: s => { if (mine(s)) { this.full = false; this.drained(); } },
      end: s => { if (mine(s)) this.#gone(true); },
      close: s => { if (mine(s)) this.#gone(true); },
      error: (s, e) => { if (mine(s) && !(e instanceof Error && e.code?.startsWith?.("ERR_SSL"))) N.throwOut(e); },
      connectError: () => { if (this.dialing) queueMicrotask(() => this.#gone(false)); else this.#gone(false); },
      ...tls ? { handshake: (s, ok, e) => { this.sock = s; this.#shaken(ok, e); } } : {},
    };
  }
  #gone(connected) { N.flushes.delete(this); this.queued = false; this.refer(false); this.lost(connected); }
  startTLS() {
    const { tls, name, verifies, check, mode } = this.set;
    const who = c => !verifies ? null : check ? verdict(check, name, c) : mode === MODES.FULL ? this.#names(c) : null;
    const t = secure().aimed(tls, name, who);
    t.reject = verifies;
    this.sock = this.sock.upgradeTLS({ tls: t, socket: this.#hooks(true) })[1];
  }
  #names(c) { const e = this.set.name ? secure().identity(c, this.set.name) : new Error("Hostname/IP does not match certificate's altnames"); return e && { code: "ERR_TLS_CERT_ALTNAME_INVALID", reason: e.message }; }
  #shaken(ok, e) {
    if (!ok || e && this.set.verifies) { this.failWith(e ?? N.coded(Error, "ECONNRESET", "Client network socket disconnected before secure TLS connection was established")); return; }
    this.secured();
  }
  get peer() { const c = this.sock?.getPeerX509Certificate?.(); return c ? N.keys.cert(new Uint8Array(c.raw)) : null; }
  refer(on) { this.kept = on; if (this.sock) { if (on) this.sock.ref(); else this.sock.unref(); } }
  shut() { const s = this.sock; if (s && (s.readyState !== -1 || s.fd !== -1)) { this.refer(true); s.close(); if (this.set.mode) N.socketPart().letGo(s); } }    // under TLS the answer to our goodbye is not waited for
  // as much of what waits as the connection takes
  push() {
    const o = this.out;
    if (this.full || !o.size || !this.sock) return;
    const n = o.size, k = this.sock.write(o.b.subarray(o.at, o.n));
    this.full = k < n;
    if (k > 0) o.sent(k);
  }
  // what was written in one turn of the program goes out together
  later() { if (!this.queued) { this.queued = true; N.flushes.add(this); } }

  // ---- the timers
  taking(on) { this.taken = on; if (this.stage() === 1) this.again(); if (!on) this.retire(); }
  get used() { return this.taken || this.busy; }
  #limit() { const s = this.stage(); return typeof s === "string" ? [1, this.set.connection, s] : s === 1 && !this.used ? [0, this.set.idle, ""] : [0, 0, ""]; }
  again() {
    if (this.reading) return;
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    const ms = this.#limit()[1];
    if (ms) { this.timer = setTimeout(() => { this.timer = null; const [k, n, s] = this.#limit(); if (n) this.timedOut(k, (k ? "Connection timeout after " : "Idle timeout reached after ") + lasting(n) + s); }, ms); this.timer.unref(); }
  }
  startLife() {
    const ms = this.set.life;
    if (!ms || this.lifeTimer) return;
    this.lifeTimer = setTimeout(() => { this.lifeTimer = null; const s = this.stage(); if (s === 0) return; if (s === 1 && this.used) { this.expired = true; this.retiring(); } else this.#tooOld(); }, ms);
    this.lifeTimer.unref();
  }
  #tooOld() { this.timedOut(2, "Max lifetime timeout reached after " + lasting(this.set.life)); }
  retire() { if (!this.expired || this.stage() !== 1 || this.used) return false; this.#tooOld(); return true; }
  stopTimers() { if (this.timer) clearTimeout(this.timer); if (this.lifeTimer) clearTimeout(this.lifeTimer); this.timer = this.lifeTimer = null; }
}

return N.sqlNet = { Link, Out, In, Columns, MODES, settings, failure, call, lasting, described, indexed, text, arg, Buffer };
