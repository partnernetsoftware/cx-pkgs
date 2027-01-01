// The sockets of Bun.listen and Bun.connect, which are also the handles of node:net, over N.net (jsnet.cx).
// Messages and the order of the callbacks follow Bun's src/runtime/socket: Listener.rs, socket_body.rs, and node/net/BlockList.rs.
const X = N.net, O = Object, TE = TypeError, Buffer = N.builtin("buffer").Buffer, E = N.codeError, V6ONLY = 2, REUSEPORT = 4;
const coded = (C, code, m) => { const e = new C(m); e.code = code; return e; };
const bad = m => coded(TE, "ERR_INVALID_ARG_TYPE", m);
const fault = (rc, call, m, more) => { const e = new Error(m ?? N.sysError(rc, call).message), c = N.sysError(rc, call).code; e.code = c; e.syscall = call; e.errno = rc; return O.assign(e, more); };
const bytesOf = s => { const b = typeof s === "string" && /^[0-9a-fA-F:.]+(%.*)?$/.test(s) ? X.parse(s) : 0; return typeof b === "number" ? null : Buffer.from(b); };
const isIP = s => { const b = bytesOf(s); return !b ? 0 : b.length === 4 ? 4 : 6; };
const live = new Map();     // what the loop has an event for: id to socket or listener
let held = 0;               // how many of them keep the program running
const family = n => n === 4 ? "IPv4" : n === 6 ? "IPv6" : undefined;

// ---- the options
const calls = { data: "onData", drain: "onWritable", open: "onOpen", close: "onClose", timeout: "onTimeout", connectError: "onConnectError", end: "onEnd", error: "onError", handshake: "onHandshake" };
function handlers(s) {
  if (s === undefined || s === null || typeof s !== "object") throw bad("SocketOptions.socket is required");
  const h = { type: s.binaryType ?? "buffer", live: 0 };
  for (const k in calls) { const f = s[k]; if (f === undefined || f === null) continue; if (typeof f !== "function") throw bad("Expected \"" + calls[k] + "\" callback to be a function"); h[k] = f; }
  if (!h.data && !h.drain) throw bad("Expected at least \"data\" or \"drain\" callback");
  h.writeComplete = s.writeComplete;
  return h;
}
function options(o) {
  const h = handlers(o.socket), r = { h, data: o.data, half: !!o.allowHalfOpen, only6: !!o.ipv6Only, shared: !!o.reusePort, paused: !!o.pauseOnConnect };
  if (o.tls) throw new Error("TLS sockets are not in cxbun yet");
  if (o.fd !== undefined && o.fd !== null) { r.fd = o.fd; r.host = o.hostname; return r; }
  if (o.unix !== undefined && o.unix !== null) { if (typeof o.unix !== "string") throw bad("Expected \"unix\" to be a string"); r.path = o.unix.startsWith("unix://") ? o.unix.slice(7) : o.unix; return r; }
  let host = o.hostname ?? o.host, port = o.port;
  if (typeof host === "string" && port === undefined) { const m = /^(?:tcp:\/\/)?(.*):(\d+)$/.exec(host); if (m && !isIP(host)) { host = m[1]; port = +m[2]; } }
  if (port === undefined || port === null) throw bad("Missing \"port\"");
  port = Number(port);
  if (!(port >= 0 && port <= 65535)) throw coded(RangeError, "ERR_OUT_OF_RANGE", "SocketOptions.port must be in the range [0, 65535] (received " + port + ")");
  if (host === undefined || host === null) throw bad("Missing \"hostname\"");
  if (typeof host !== "string") throw bad("Expected \"hostname\" to be a string");
  r.host = host; r.port = port | 0;
  return r;
}
const bare = h => h[0] === "[" && h.endsWith("]") && isIP(zoneless(h.slice(1, -1))) === 6 ? h.slice(1, -1) : h;
const lookup = h => names(bare(h), 0, 0);

// ---- a connection
const OPEN = 1, GONE = -1, SHUT = 2;
const view = (d, at, n, enc) => {
  if (typeof at === "string") { enc = at; at = undefined; } else if (typeof n === "string") { enc = n; n = undefined; }
  let b;
  if (typeof d === "string") b = Buffer.from(d, enc); else if (ArrayBuffer.isView(d)) b = Buffer.from(d.buffer, d.byteOffset, d.byteLength); else if (d instanceof ArrayBuffer || d instanceof SharedArrayBuffer) b = Buffer.from(d); else throw bad("Expected a string, ArrayBufferView, or ArrayBuffer");
  if (at !== undefined || n !== undefined) { at = Math.min(Math.max(0, +at || 0), b.length); b = b.subarray(at, n === undefined ? undefined : at + Math.max(0, +n || 0)); }
  return b;
};
const S = Symbol("state");
class TCPSocket {
  constructor() { N.define(this, S, { value: { id: 0, state: GONE, h: null, half: false, ref: true, counted: false, paused: false, got: null, eof: false, shut: false, ending: false, later: [], wants: false, sent: 0, read: 0, owner: undefined, timer: null, secs: 0, seen: {} } }); N.define(this, "data", { value: undefined, writable: true, enumerable: true, configurable: true }); }
  get readyState() { const s = this[S]; return s.state === OPEN && s.shut ? SHUT : s.state; }
  get listener() { return this[S].owner; }
  get fd() { const s = this[S]; return s.id ? X.fd(s.id) : -1; }
  get bytesWritten() { return this[S].sent; }
  get writeQueueSize() { const s = this[S]; return left(s); }
  get authorized() { return false; }
  get alpnProtocol() { return null; }
  get localAddress() { return where(this, 0, 0); } get localFamily() { return family(where(this, 0, 1)); } get localPort() { return where(this, 0, 2); }
  get remoteAddress() { return where(this, 1, 0); } get remoteFamily() { return family(where(this, 1, 1)); } get remotePort() { return where(this, 1, 2); }
  ref() { this[S].ref = true; count(this[S]); } unref() { this[S].ref = false; count(this[S]); }
  write(d, at, n, enc) {
    const s = this[S], b = view(d, at, n, enc);
    if (s.state !== OPEN || s.shut || s.ending) return -1;
    if (!b.length) return 0;
    const k = put(s, b);
    if (k < 0) { failed(this, k); return -1; }
    s.sent += k;
    if (k < b.length) { s.wants = true; if (!s.later.length) X.writable(s.id); }
    return k;
  }
  // for node:net: all of it is taken. true when it is gone, false when writeComplete will tell, or the number of an error
  $write(d, enc) {
    const s = this[S];
    if (s.state !== OPEN) return -N.sys.errno("EBADF");
    if (s.shut) return -N.sys.errno("EPIPE");
    const b = typeof d === "string" ? Buffer.from(d, enc) : view(d);
    if (!b.length) return true;
    const k = put(s, b);
    if (k < 0) return k;
    s.sent += b.length;
    if (k === b.length) return true;
    s.tells = true;
    keep(s, b.subarray(k));
    return false;
  }
  end(d, at, n, enc) {
    const s = this[S];
    let k = 0;
    if (s.state !== OPEN || s.ending) return -1;
    if (d !== undefined && d !== null) { const b = view(d, at, n, enc); if (b.length && !s.shut) { k = put(s, b); if (k < 0) { failed(this, k); return -1; } s.sent += b.length; if (k < b.length) keep(s, b.subarray(k)); } }
    s.ending = true;
    if (!left(s)) over(this);
    return k;
  }
  flush() {}
  shutdown(reading) { const s = this[S]; if (s.state !== OPEN || s.shut) return; s.shut = true; if (!left(s)) fin(this); }
  close() { if (this[S].state !== GONE || this[S].id) gone(this, undefined, 0); }
  terminate() { if (this[S].state !== GONE || this[S].id) gone(this, undefined, 1); }
  pause() { this[S].paused = true; }
  resume() { const s = this[S]; if (!s.paused) return; s.paused = false; if (s.got) { queueMicrotask(() => { const e = s.got; if (e && !s.paused) { s.got = null; came(this, e[0], e[1]); } }); } else if (s.state === OPEN && !s.eof) X.read(s.id); }
  reload(o) { if (o === null || typeof o !== "object") throw bad("Expected options object"); const h = handlers(o.socket ?? o); this[S].h = h; }
  timeout(secs) { const s = this[S]; s.secs = Math.max(0, +secs || 0); touch(this); }
  setNoDelay(...a) { const s = this[S]; return s.state === OPEN && X.option(s.id, "nodelay", a.length ? +!!a[0] : 1) === 0; }
  setKeepAlive(on, ms) { const s = this[S]; return s.state === OPEN && X.option(s.id, "keepalive", +!!on) === 0; }
  getTypeOfService() { return this[S].tos ?? 0; }
  setTypeOfService(n) { if (this[S].state === OPEN) return -N.sys.errno("ENOPROTOOPT"); this[S].tos = n; return 0; }    // sys.net has no such option
  getAuthorizationError() { return null; }
  getServername() {} getSession() {} getTLSTicket() {} getTLSFinishedMessage() {} getTLSPeerFinishedMessage() {} getCertificate() {} getPeerCertificate() {} getCipher() {} getX509Certificate() {} getPeerX509Certificate() {} getSharedSigalgs() {} exportKeyingMaterial() {} setServername() {} setSession() {} setVerifyMode() {} setMaxSendFragment() { return false; } setKeyCert() {} renegotiate() {} disableRenegotiation() {} resumeSNI() {}
  getEphemeralKeyInfo() { return null; } getTLSVersion() { return null; } isSessionReused() { return false; }
  upgradeTLS() { throw new Error("TLS sockets are not in cxbun yet"); }
  getsockname(out) { const a = X.address(this[S].id, 0); if (typeof a === "number") return a; out.address = a[0]; out.family = family(a[1]); out.port = a[2]; return 0; }
  [Symbol.dispose]() { this.end(); }
  get [Symbol.toStringTag]() { return "TCPSocket"; }
}
const where = (o, peer, i) => { const s = o[S]; let a = s.seen[peer]; if (!a) { if (s.state !== OPEN) return undefined; a = X.address(s.id, peer); if (typeof a === "number" || a[1] === 1) return undefined; s.seen[peer] = a; } return a[i]; };
const count = s => { const on = s.state === OPEN ? s.ref : s.state === 0 && (s.ref || s.dials); if (on !== s.counted) { s.counted = on; held += on ? 1 : -1; } };
const left = s => { let n = s.queued ? X.unsent(s.id) : 0; for (const b of s.later) n += b.length; return n; };
const put = (s, b) => s.queued || s.later.length ? 0 : X.send(s.id, b, 0, b.length);
// bytes that wait: one write at a time is with the loop
const keep = (s, b) => { s.later.push(b); push(s); };
const push = s => { if (s.queued || !s.later.length) return 0; const b = s.later.length === 1 ? s.later[0] : Buffer.concat(s.later), rc = X.queue(s.id, b, 0, b.length); if (rc === -N.sys.errno("EBUSY")) { s.later = [Buffer.from(b)]; return 0; } s.later = []; if (rc < 0) return rc; s.queued = true; return 0; };
const touch = o => { const s = o[S]; if (s.timer) { clearTimeout(s.timer); s.timer = null; } if (s.secs && s.state === OPEN) { s.timer = setTimeout(() => { s.timer = null; run(o, "timeout"); }, s.secs * 1000); s.timer.unref(); } };
// calls a handler; what it throws goes to `error`
function run(o, k, ...a) {
  const h = o[S].h, f = h?.[k];
  if (!f) return undefined;
  try { const r = f.call(h, o, ...a); if (r && typeof r.then === "function" && h.error) r.then(undefined, e => h.error.call(h, o, e)); return r; } catch (e) { if (!h.error || k === "error") throw e; return h.error.call(h, o, e); }
}
const fin = o => { const s = o[S]; X.shutdown(s.id); if (s.eof) gone(o, undefined, 0); };
const over = o => { const s = o[S]; if (!s.shut) { s.shut = true; X.shutdown(s.id); } gone(o, undefined, 0); };
const failed = (o, rc) => { gone(o, fault(rc, "write"), 0); };
function gone(o, err, reset) {
  const s = o[S], was = s.state;
  if (!s.id) return;
  live.delete(s.id);
  X.close(s.id, reset);
  s.id = 0; s.state = GONE; s.later = []; s.queued = false; s.got = null;
  count(s);
  if (s.timer) { clearTimeout(s.timer); s.timer = null; }
  s.owner?.[S].open.delete(o);
  if (was === OPEN) { if (err) run(o, "close", err); else run(o, "close"); }
}
function begin(o, id, r, owner) {
  const s = o[S];
  O.assign(s, { id, h: r.h, half: r.half, state: OPEN, paused: r.paused, got: null, eof: false, shut: false, ending: false, later: [], wants: false, queued: false, sent: 0, read: 0, owner, seen: {} });
  live.set(id, o);
  count(s);
}
const started = o => { const s = o[S]; if (s.state === OPEN && !s.paused) X.read(s.id); };
// what was read: n bytes, the end, or an error
function came(o, n, b) {
  const s = o[S];
  if (s.paused) { s.got = [n, b]; return; }
  touch(o);
  if (n > 0) {
    s.read += n;
    const t = s.h.type;
    try { run(o, "data", t === "buffer" ? b : t === "uint8array" ? new Uint8Array(b.buffer, b.byteOffset, b.length) : b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); } finally { if (s.state === OPEN && !s.paused) X.read(s.id); }
  } else if (n === 0) {
    s.eof = true;
    run(o, "end");
    if (s.state !== OPEN) return;
    if (s.shut && !left(s)) gone(o, undefined, 0); else if (!s.half) { s.ending = true; if (!left(s)) over(o); }
  } else gone(o, fault(n, "read"), 0);
}

// ---- a listener
class Listener {
  constructor(r) { N.define(this, S, { value: { ...r, open: new Set(), id: 0, ref: true, state: 0, counted: false } }); }
  get data() { return this[S].data; } set data(v) { this[S].data = v; }
  get fd() { const s = this[S]; return s.id ? X.fd(s.id) : -1; }
  getsockname(out) { const a = X.address(this[S].id, 0); if (typeof a === "number") return a; out.address = a[0]; out.family = family(a[1]); out.port = a[2]; return 0; }
  get hostname() { return this[S].path === undefined ? this[S].host : undefined; }
  get port() { return this[S].path === undefined ? this[S].port : undefined; }
  ref() { this[S].ref = true; count(this[S]); }
  reload(o) { if (o === null || typeof o !== "object") throw bad("Expected options object"); const h = handlers(o.socket); O.assign(this[S].h, { data: undefined, drain: undefined, open: undefined, close: undefined, end: undefined, error: undefined, timeout: undefined }, h); }
  stop(all) {
    const s = this[S];
    if (s.id) { live.delete(s.id); X.close(s.id, 0); s.id = 0; s.state = GONE; count(s); if (s.path && s.path[0] !== "\0") N.sys.unlink(s.path); }
    if (all) for (const c of [...s.open]) c.terminate();
  }
  get unix() { return this[S].path; }
  unref() { this[S].ref = false; count(this[S]); }
  [Symbol.dispose]() { this.stop(true); }
}
function listen(o) {
  if (o === null || typeof o !== "object") throw bad("Bun.listen() expects an options object");
  const r = options(o), flags = 1 | (r.only6 ? V6ONLY : 0) | (r.shared ? REUSEPORT : 0), l = new Listener(r), s = l[S];
  let id;
  if (r.fd !== undefined) id = X.open(r.fd);
  else if (r.path !== undefined) id = X.listen(r.path, -1, flags, 511);
  else { const a = lookup(r.host || "0.0.0.0"); if (typeof a === "number") id = a; else for (const h of a) if ((id = X.listen(h, r.port, flags, 511)) > 0) break; }
  if (id <= -3000) throw noName(id, r.host);
  if (id < 0) throw fault(id, "listen", "Failed to listen at " + (r.path ?? (r.host || "0.0.0.0")), r.path !== undefined ? { address: r.path } : { address: r.host, port: r.port });
  s.id = id;
  if (r.path === undefined) { const a = X.address(id, 0); if (typeof a !== "number" && a[1] !== 1) { s.port = a[2]; s.host ??= a[0]; } }
  live.set(id, l);
  count(s);
  X.accept(id);
  return l;
}
function accepted(l, fd) {
  const s = l[S];
  if (fd >= 0) {
    const o = new TCPSocket(), id = X.open(fd);
    o.data = s.data;
    begin(o, id, s, l);
    s.open.add(o);
    try { run(o, "open"); } finally { started(o); if (s.id) X.accept(s.id); }
  } else if (s.id) setTimeout(() => { if (s.id) X.accept(s.id); }, 20).unref();    // no descriptor is free: later
}

// ---- connecting: all addresses of the name, one after the other
function connect(o, was) {
  if (o === null || typeof o !== "object") throw bad("Expected options object");
  const r = options(o), c = was ?? new TCPSocket(), s = c[S];
  if (s.id) { s.h = null; gone(c, undefined, 0); }    // connect() on a handle that has a connection drops that one without a word
  c.data = r.data;
  O.assign(s, { h: r.h, state: 0, dials: true, seen: {} });
  count(s);
  return new Promise((yes, no) => {
    const list = r.fd !== undefined ? [0] : r.path !== undefined ? [r.path] : lookup(r.host);
    let i = 0;
    const lost = rc => {
      if (Array.isArray(list) && i < list.length) return next();
      s.state = GONE;
      count(s);
      const e = typeof list === "number" ? noName(list, r.host) : fault(rc, "connect", "Failed to connect");
      no(e);
      run(c, "connectError", e);
    };
    const next = () => {
      const h = list[i++], id = r.fd !== undefined ? X.open(r.fd) : X.connect(h, r.path !== undefined ? -1 : r.port, o.localAddress, o.localPort ?? 0);
      if (id < 0) return lost(id);
      s.id = id;
      const joined = rc => {
        if (s.id !== id) return;
        if (rc < 0) { live.delete(id); X.close(id, 0); s.id = 0; return lost(rc); } count(s); s.state = GONE; count(s); begin(c, id, r); yes(c); try { run(c, "open"); } finally { started(c); } };
      live.set(id, { joined });
      if (r.fd !== undefined) queueMicrotask(() => { if (s.id === id) joined(0); });
    };
    if (typeof list === "number") { i = 1; queueMicrotask(() => lost(list)); } else next();
  });
}

// ---- one event of the loop; false when there is none
N.served = () => {
  const e = X.take();
  if (!e) return false;
  const [kind, id, n] = e, b = e[3] && Buffer.from(e[3]);
  if (kind === 5) { N.ready(id); return true; }
  const o = live.get(id);
  if (!o) { if (kind === 1 && n >= 0) N.sys.close(n); return true; }
  if (kind === 1) accepted(o, n);
  else if (kind === 2) o.joined(n);
  else if (kind === 3) came(o, n, b);
  else if (kind === 4) {
    const s = o[S];
    s.queued = false;
    touch(o);
    let rc = n < 0 ? n : push(s);
    if (rc < 0) { s.later = []; if (s.tells) { s.tells = false; run(o, "writeComplete", rc); } if (s.state === OPEN) gone(o, fault(rc, "write"), 0); return true; }
    if (s.queued || s.later.length) return true;
    if (s.ending) { over(o); return true; }
    if (s.tells) { s.tells = false; run(o, "writeComplete", 0); }
    if (s.state === OPEN && s.shut) fin(o);
    if (s.state === OPEN && s.wants) { s.wants = false; run(o, "drain"); }
  } else if (kind === 6) {
    const s = o[S];
    if (s.later.length) push(s);
    else if (s.wants) { s.wants = false; touch(o); run(o, "drain"); }
  }
  return true;
};
// the members are shown by name, as Bun does
for (const C of [TCPSocket, Listener]) {
  const P = C.prototype, all = O.getOwnPropertyNames(P).filter(k => k !== "constructor" && k !== "$write").sort();
  if (P.$write) N.define(P, "$write", { enumerable: false });
  for (const k of all) { const d = O.getOwnPropertyDescriptor(P, k); delete P[k]; d.enumerable = k !== "writeQueueSize"; N.define(P, k, d); }
  N.shown.add(C);
}
N.holds = () => held > 0;
N.listens = () => live.size > 0;

// ---- names: the resolver of the system, asked at once
const NONAME = -3008, AGAIN = -3001;
const unnamed = rc => rc === -4099 ? AGAIN : rc <= -4096 ? NONAME : rc;     // glibc: EAI_AGAIN is 3
const noName = (rc, host) => { const n = unnamed(rc), c = n === AGAIN ? "EAI_AGAIN" : "ENOTFOUND", e = new Error("getaddrinfo " + c + " " + host); e.code = c; e.syscall = "getaddrinfo"; e.errno = n; e.hostname = host; return e; };
// whether this computer has an IPv6 address besides its loopback (AI_ADDRCONFIG)
const wide = () => { try { return Object.values(N.builtin("os").networkInterfaces()).some(l => l.some(a => a.family === "IPv6" && !a.internal)); } catch { return true; } };
// 127.1 and 0x7f.1 are addresses to the C library: the last number fills what is left
const short = host => {
  if (!/^(0x[\da-f]*|\d+)(\.(0x[\da-f]*|\d+)){0,3}$/i.test(host)) return undefined;
  const p = host.split(".").map(x => /^0\d/.test(x) ? parseInt(x, 8) : /^0x$/i.test(x) ? 0 : Number(x)), z = p.pop();
  if (!p.every(x => x < 256) || !(z < 256 ** (4 - p.length))) return undefined;
  let n = z;
  p.forEach((x, i) => { n += x * 256 ** (3 - i); });
  return [24, 16, 8, 0].map(b => Math.floor(n / 2 ** b) % 256).join(".");
};
const zoneless = h => h.replace(/%.*$/, "");
const names = (host, fam, order) => {
  if (host === "") return [];
  if (fam !== 6) { const a = short(host); if (a) return [a]; }
  if (/[\s:\/[\]]|\.\.|^\./.test(host) && !isIP(zoneless(host))) return -4098;
  if (host.includes("%") && isIP(zoneless(host)) === 6) return fam === 4 ? -4098 : [host];
  const r = isIP(host) && (!fam || isIP(host) === fam) ? [[host, isIP(host)]] : X.resolve(host, fam);
  if (typeof r === "number") return r;
  if (!fam && r.length > 1 && r.some(a => a[1] === 4) && !wide()) return [...new Set(r.filter(a => a[1] === 4).map(a => a[0]))];
  if (order) r.sort((a, b) => order === 1 ? a[1] - b[1] : b[1] - a[1]);
  return [...new Set(r.map(a => a[0]))];
};
const lines = p => { try { return N.builtin("fs").readFileSync(p, "utf8").split("\n").map(l => l.replace(/#.*/, "").trim().split(/\s+/)).filter(a => a.length > 1); } catch { return []; } };
const later = (req, ...a) => { setImmediate(() => req.oncomplete(...a)); return 0; };
const servers = () => { const r = lines("/etc/resolv.conf").filter(a => a[0] === "nameserver").map(a => a[1]); return r.length ? r : ["127.0.0.1"]; };
class ChannelWrap {
  #s;
  getServers() { return this.#s ?? servers(); }
  setServers(list) { this.#s = list.map(([f, a, p]) => p === 53 ? a : f === 6 ? "[" + a + "]:" + p : a + ":" + p); return true; }
  setLocalAddress() {} cancel() {}
}
for (const k of ["getHostByAddr", "queryA", "queryAny", "queryAaaa", "queryCaa", "queryCname", "queryMx", "queryNaptr", "queryNs", "queryPtr", "querySrv", "querySoa", "queryTlsa", "queryTxt"]) N.define(ChannelWrap.prototype, k, { value() { throw new Error("questions to a name server (" + k + ") are not in cxbun yet"); }, configurable: true, writable: true });
let channel;
const dns = {
  ChannelWrap, globalChannel: () => channel ??= new ChannelWrap(), preferAsyncStack() {}, setConnectResultOrder() {},
  getRuntimeDefaultResultOrderOption: () => { let o = "verbatim"; for (const a of N.execArgv) if (a.startsWith("--dns-result-order=")) o = a.slice(19); return o; },
  getaddrinfo(req, host, fam, hints, order) { const r = names(host, fam, order); return typeof r === "number" ? later(req, unnamed(r)) : later(req, 0, r); },
  getnameinfo(req, ip, port) {
    const me = X.canon(ip), h = lines("/etc/hosts").find(a => X.canon(a[0]) === me), s = lines("/etc/services").find(a => a[1] === port + "/tcp");
    return h ? later(req, 0, h[1], s ? s[0] : String(port)) : later(req, NONAME);
  },
};
async function bunLookup(host, o) {
  const f = o?.family, r = names(host, f === 4 || f === "IPv4" ? 4 : f === 6 || f === "IPv6" ? 6 : 0, 0);
  if (typeof r === "number") { const again = unnamed(r) === AGAIN, c = again ? "DNS_ETIMEOUT" : "DNS_ENOTFOUND", e = new Error("getaddrinfo " + c.slice(4)); e.name = "DNSException"; e.code = c; e.syscall = "getaddrinfo"; e.errno = again ? 12 : 4; throw e; }
  return r.map(address => ({ address, family: isIP(address), ttl: 0 }));
}

// ---- net.BlockList and net.SocketAddress
const raw = (a, f, name = "address") => {
  if (a instanceof SocketAddress) return [a.address, a.family, bytesOf(a.address)];
  if (typeof a !== "string") throw E("ERR_INVALID_ARG_TYPE", name, "string", a);
  if (typeof f !== "string") throw E("ERR_INVALID_ARG_TYPE", "family", "string", f);
  f = f.toLowerCase();
  if (f !== "ipv4" && f !== "ipv6") throw E("ERR_INVALID_ARG_VALUE", "family", f, "must be 'ipv4' or 'ipv6'");
  if (isIP(f === "ipv6" ? zoneless(a) : a) !== (f === "ipv4" ? 4 : 6)) throw coded(Error, "ERR_INVALID_ADDRESS", "Invalid address");
  const t = f === "ipv6" ? zoneless(a) : a;
  return [X.canon(t), f, bytesOf(t)];
};
const less = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };
const four = b => b.length === 4 ? b : b.subarray(0, 10).every(x => x === 0) && b[10] === 255 && b[11] === 255 ? b.subarray(12) : null;
const six = b => { if (b.length === 16) return b; const r = Buffer.alloc(16); r[10] = r[11] = 255; r.set(b, 12); return r; };
// below 0, 0 or above it; undefined for addresses of different kinds
const order = (x, y) => { const a = four(x), b = four(y); return a && b ? less(a, b) : x.length === 16 && y.length === 16 ? less(x, y) : undefined; };
const label = f => f === "ipv4" ? "IPv4" : "IPv6";
class BlockList {
  #r = [];
  addAddress(a, f = "ipv4") { const [t, g, b] = raw(a, f); this.#r.unshift({ t: "Address: " + label(g) + " " + t, has: x => order(x, b) === 0 }); }
  addRange(a, z, f = "ipv4") { const [s, g, b] = raw(a, f, "start"), [e, , c] = raw(z, f, "end"); if (order(b, c) > 0) throw E("ERR_INVALID_ARG_VALUE", "start", a, "must come before end"); this.#r.unshift({ t: "Range: " + label(g) + " " + s + "-" + e, has: x => order(x, b) >= 0 && order(x, c) <= 0 }); }
  addSubnet(a, n, f = "ipv4") {
    const [t, g, b] = raw(a, f, "network"), max = b.length * 8;
    if (typeof n !== "number") throw E("ERR_INVALID_ARG_TYPE", "prefix", "number", n);
    if (!Number.isInteger(n)) throw E("ERR_OUT_OF_RANGE", "prefix", "an integer", n);
    if (n < 0 || n > max) throw E("ERR_OUT_OF_RANGE", "prefix", ">= 0 && <= " + max, n);
    this.#r.unshift({ t: "Subnet: " + label(g) + " " + t + "/" + n, has: x => { const y = b.length === 4 ? four(x) : six(x); if (!y) return false; for (let i = 0; i < n; i++) if ((y[i >> 3] ^ b[i >> 3]) & (128 >> (i & 7))) return false; return true; } });
  }
  check(a, f = "ipv4") {
    let x;
    if (!(a instanceof SocketAddress)) { if (typeof a !== "string") throw E("ERR_INVALID_ARG_TYPE", "address", "string", a); if (typeof f !== "string") throw E("ERR_INVALID_ARG_TYPE", "family", "string", f); }
    try { x = raw(a, f)[2]; } catch { return false; }
    return this.#r.some(r => r.has(x));
  }
  get rules() { return this.#r.map(r => r.t); }
  static isBlockList(v) { return typeof v === "object" && v !== null && #r in v; }
}
class SocketAddress {
  #a; #f; #p; #l;
  constructor(o) {
    if (o !== undefined && (o === null || typeof o !== "object")) throw E("ERR_INVALID_ARG_TYPE", "options", "object", o);
    let { family: f = "ipv4", address: a, port = 0, flowlabel = 0 } = o ?? {};
    if (typeof f === "string") f = f.toLowerCase();
    if (f !== "ipv4" && f !== "ipv6") throw E("ERR_INVALID_ARG_VALUE", "options.family", o.family, "must be 'ipv4' or 'ipv6'");
    if (a === undefined) a = f === "ipv4" ? "127.0.0.1" : "::"; else if (typeof a !== "string") throw E("ERR_INVALID_ARG_TYPE", "options.address", "string", a);
    if (typeof port !== "number" && typeof port !== "string" || String(port).trim() === "" || !Number.isInteger(+port) || +port < 0 || +port > 65535) throw E("ERR_SOCKET_BAD_PORT", "options.port", port, true);
    if (typeof flowlabel !== "number") throw E("ERR_INVALID_ARG_TYPE", "options.flowlabel", "number", flowlabel);
    if (!Number.isInteger(flowlabel) || flowlabel < 0 || flowlabel > 0xfffff) throw E("ERR_OUT_OF_RANGE", "options.flowlabel", ">= 0 && <= 1048575", flowlabel);
    if (f === "ipv6") a = zoneless(a);
    if (isIP(a) !== (f === "ipv4" ? 4 : 6)) throw coded(Error, "ERR_INVALID_ADDRESS", "Invalid address");
    this.#a = X.canon(a); this.#f = f; this.#p = +port; this.#l = f === "ipv4" ? 0 : flowlabel;
  }
  get address() { return this.#a; } get addrfamily() { return this.#f === "ipv4" ? 2 : 10; } get family() { return this.#f; } get flowlabel() { return this.#l; } get port() { return this.#p; }
  toJSON() { return { address: this.#a, family: this.#f, port: this.#p, flowlabel: this.#l }; }
  static isSocketAddress(v) { return typeof v === "object" && v !== null && #a in v && O.getPrototypeOf(v) === SocketAddress.prototype; }
  static parse(s) {
    if (typeof s !== "string") throw E("ERR_INVALID_ARG_TYPE", "input", "string", s);
    const m = /^(?:\[([^\]]+)\]|([^:]+))(?::(\d{1,5}))?$/.exec(s);
    if (!m) return undefined;
    try { return new SocketAddress({ address: m[1] ?? short(m[2]) ?? m[2], family: m[1] ? "ipv6" : "ipv4", port: +(m[3] ?? 0) }); } catch { return undefined; }
  }
}
return { listen, connect: o => connect(o), doConnect: (h, o) => connect(o, h instanceof TCPSocket ? h : undefined), newDetachedSocket: () => new TCPSocket(), getBytesRead: h => h?.[S]?.read ?? 0, hasPendingRead: h => !!h?.[S]?.got, BlockList, SocketAddress, TCPSocket, Listener, canonicalizeIP: s => X.canon(s), bunLookup, ...dns };
