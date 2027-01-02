// The sockets of Bun.listen and Bun.connect, which are also the handles of node:net, over N.net (jsnet.cx).
// Messages and the order of the callbacks follow Bun's src/runtime/socket: Listener.rs, socket_body.rs, and node/net/BlockList.rs.
const X = N.net, O = Object, TE = TypeError, Buffer = N.builtin("buffer").Buffer, E = N.codeError, V6ONLY = 2, REUSEPORT = 4;
const coded = N.coded;
const bad = m => coded(TE, "ERR_INVALID_ARG_TYPE", m);
const fault = (rc, call, m, more) => { const e = new Error(m ?? N.sysError(rc, call).message), c = N.sysError(rc, call).code; e.code = c; e.syscall = call; e.errno = rc; return O.assign(e, more); };
const bytesOf = s => { const b = typeof s === "string" && /^[0-9a-fA-F:.]+(%.*)?$/.test(s) ? X.parse(s) : 0; return typeof b === "number" ? null : Buffer.from(b); };
const isIP = s => { const b = bytesOf(s); return !b ? 0 : b.length === 4 ? 4 : 6; };
const live = new Map();     // what the loop has an event for: id to socket or listener
// SO_SNDBUF (1) or SO_RCVBUF (2) of the connection behind a socket, a server's WebSocket or a WebSocket
N.socketOptions = (v, k, n) => {
  const s = N.behind?.(v) ?? v, i = s?.[S]?.state === OPEN ? s[S].id : 0;
  if (!i) throw new Error("Expected a connected socket");
  if (k !== 1 && k !== 2) throw new Error("Expected 1 (send buffer) or 2 (receive buffer)");
  X.option(i, k === 1 ? "sndbuf" : "rcvbuf", n);
};
let held = 0;               // how many of them keep the program running
const family = n => n === 4 ? "IPv4" : n === 6 ? "IPv6" : undefined;

// ---- the options
const calls = { data: "onData", drain: "onWritable", open: "onOpen", close: "onClose", timeout: "onTimeout", connectError: "onConnectError", end: "onEnd", error: "onError", handshake: "onHandshake", session: "onSession", keylog: "onKeylog", alpnCallback: "onALPNCallback", pskCallback: "onPSKCallback", serverName: "onServerName" };
const secure = () => N.secure ?? N.load("secure")(N, G);
function handlers(s) {
  if (s === undefined || s === null || typeof s !== "object") throw bad("SocketOptions.socket is required");
  const h = { __proto__: null, type: s.binaryType ?? "buffer", live: 0, [CTX]: N.context() };
  for (const k of Object.keys(calls)) { const f = s[k]; if (f === undefined || f === null) continue; if (typeof f !== "function") throw bad("Expected \"" + calls[k] + "\" callback to be a function"); h[k] = f; }
  if (!h.data && !h.drain) throw bad("Expected at least \"data\" or \"drain\" callback");
  h.writeComplete = s.writeComplete;
  return h;
}
function options(o, server) {
  o = N.given(o);
  const h = handlers(o.socket), r = { __proto__: null, h, data: o.data, half: !!o.allowHalfOpen, only6: !!o.ipv6Only, shared: !!o.reusePort, paused: !!o.pauseOnConnect };
  const given = o.secureContext ?? undefined;
  if (o.tls || given) { r.tls = secure().settings(o.tls === false ? true : o.tls, server, given); r.names = new Map(); }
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
const lookup = h => { h = bare(h); return /^localhost\.?$/i.test(h) ? ["::1", "127.0.0.1"] : names(h, 0, 0); };    // the order in which Bun tries them

// ---- a connection
const OPEN = 1, GONE = -1, SHUT = 2;
const view = (d, at, n, enc) => {
  if (typeof at === "string") { enc = at; at = undefined; } else if (typeof n === "string") { enc = n; n = undefined; }
  let b;
  if (typeof d === "string") b = Buffer.from(d, enc); else if (ArrayBuffer.isView(d)) b = Buffer.from(d.buffer, d.byteOffset, d.byteLength); else if (d instanceof ArrayBuffer || d instanceof SharedArrayBuffer) b = Buffer.from(d); else throw bad("Expected a string, ArrayBufferView, or ArrayBuffer");
  if (at !== undefined || n !== undefined) { at = Math.min(Math.max(0, +at || 0), b.length); b = b.subarray(at, n === undefined ? undefined : at + Math.max(0, +n || 0)); }
  return b;
};
const S = Symbol("state"), CTX = Symbol("context");
N.under = Symbol("listener");
class TCPSocket {
  constructor() { N.define(this, S, { __proto__: null, value: { __proto__: null, id: 0, state: GONE, h: null, half: false, ref: true, counted: false, paused: false, got: null, eof: false, shut: false, ending: false, later: [], wants: false, sent: 0, read: 0, owner: undefined, timer: null, secs: 0, seen: {}, e: null, inbox: null, early: null, main: null, twin: null, pipe: null } }); N.define(this, "data", { value: undefined, writable: true, enumerable: true, configurable: true }); }
  get readyState() { const s = this[S]; return s.state === OPEN && s.shut ? SHUT : s.state; }
  get listener() { const s = this[S]; return s.adopted ? undefined : s.owner; }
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
    if (k < b.length) { s.wants = true; if (!s.e && !s.later.length) X.writable(s.id); }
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
    if (k === b.length && !(s.e && left(s))) return true;
    s.tells = true;
    if (k < b.length) keep(s, b.subarray(k));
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
  shutdown(reading) { const s = this[S]; if (s.state !== OPEN || s.shut) return; s.shut = true; if (hears(s)) { s.mute = true; X.shutdown(s.id); want(s); return; } if (s.e && !s.early.length) s.e.end(); if (!left(s)) fin(this); }
  close() { const s = this[S]; if (s.state !== GONE || s.id) { if (s.e?.open && !s.early.length) s.e.end(); gone(this, undefined, 0); } }
  terminate() { if (this[S].state !== GONE || this[S].id) gone(this, undefined, 1); }
  pause() { const s = this[S]; s.paused = true; s.pipe?.pause(); }
  resume() { const s = this[S]; if (!s.paused) return; s.paused = false; if (s.pipe) s.pipe.resume(); if (s.inbox?.length) queueMicrotask(() => { deliver(this); if (!s.paused && !s.got) want(s); }); if (s.got) { queueMicrotask(() => { const e = s.got; if (e && !s.paused) { s.got = null; came(this, e[0], e[1]); } }); } else if (s.state === OPEN && !s.eof) want(s); }
  reload(o) { if (o === null || typeof o !== "object") throw bad("Expected options object"); const h = handlers(o.socket ?? o); this[S].h = h; }
  timeout(secs) { const s = this[S]; s.secs = Math.max(0, +secs || 0); touch(this); }
  setNoDelay(...a) { const s = this[S]; return s.state === OPEN && X.option(s.id, "nodelay", a.length ? +!!a[0] : 1) === 0; }
  setKeepAlive(on, ms) { const s = this[S]; if (s.state !== OPEN || X.option(s.id, "keepalive", +!!on) !== 0) return false; const k = Math.trunc(ms / 1000); if (on && k > 0) X.option(s.id, "keepidle", Math.min(k, 32767)); return true; }
  getTypeOfService() { return this[S].tos ?? 0; }
  setTypeOfService(n) { if (this[S].state === OPEN) return -N.sys.errno("ENOPROTOOPT"); this[S].tos = n; return 0; }    // sys.net has no such option
  getAuthorizationError() { return null; }
  getServername() {} getSession() {} getTLSTicket() {} getTLSFinishedMessage() {} getTLSPeerFinishedMessage() {} getCertificate() {} getPeerCertificate() {} getCipher() {} getX509Certificate() {} getPeerX509Certificate() {} getSharedSigalgs() {} exportKeyingMaterial() {} setServername() {} setSession() {} setVerifyMode() {} setMaxSendFragment() { return false; } setKeyCert() {} renegotiate() {} disableRenegotiation() {} resumeSNI() {}
  getEphemeralKeyInfo() { return null; } getTLSVersion() { return null; } isSessionReused() { return false; }
  upgradeTLS(o) { return upgrade(this, o, false); }
  getsockname(out) { const a = X.address(this[S].id, 0); if (typeof a === "number") return a; out.address = a[0]; out.family = family(a[1]); out.port = a[2]; return 0; }
  [Symbol.dispose]() { this.end(); }
  get [Symbol.toStringTag]() { return "TCPSocket"; }
}
const where = (o, peer, i) => { const s = o[S]; let a = s.seen[peer]; if (!a) { if (s.state !== OPEN) return undefined; a = X.address(s.id, peer); if (typeof a === "number" || a[1] === 1) return undefined; s.seen[peer] = a; } return a[i]; };
const count = s => { const on = s.state === OPEN ? s.ref : s.state === 0 && (s.ref || s.dials); if (on !== s.counted) { s.counted = on; held += on ? 1 : -1; } };
const left = s => { let n = s.queued ? X.unsent(s.id) : 0; for (const b of s.later) n += b.length; if (s.early) for (const b of s.early) n += b.length; return n; };
const plain = (s, b) => { if (s.queued || s.later.length) return 0; const k = X.send(s.id, b, 0, b.length); if (k > 0 && (s.eof && s.half || s.paused)) afterEnd(s); return k; };
// a peer that is gone for good answers a write with a reset, which nobody notices who does not read: an empty write tells it
const NOTHING = Buffer.alloc(1);
const afterEnd = s => { if (s.looks) return; s.looks = true; const id = s.id; setTimeout(() => { s.looks = false; const o = live.get(id); if (o?.[S] !== s || s.state !== OPEN) return; const k = X.send(id, NOTHING, 0, 0); if (k < 0) gone(o, fault(k, "write"), 0); }, 5).unref(); };
const put = (s, b) => s.e ? sealed(s, b) : plain(s, b);
// bytes that wait: one write at a time is with the loop
const keep = (s, b) => { if (s.e) s.early.push(b); else { s.later.push(b); push(s); } };
const push = s => { if (s.queued || !s.later.length) return 0; const b = s.later.length === 1 ? s.later[0] : Buffer.concat(s.later), rc = X.queue(s.id, b, 0, b.length); if (rc === -N.sys.errno("EBUSY")) { s.later = [Buffer.from(b)]; return 0; } s.later = []; if (rc < 0) return rc; s.queued = true; return 0; };
const touch = o => { const s = o[S]; if (s.timer) { clearTimeout(s.timer); s.timer = null; } if (s.secs && s.state === OPEN) { s.timer = setTimeout(() => { s.timer = null; run(o, "timeout"); }, s.secs * 1000); s.timer.unref(); } };
// calls a handler; what it throws goes to `error`
function run(o, k, ...a) {
  const h = o[S].h, f = h?.[k];
  if (!f) return undefined;
  const was = N.context(), ctx = h[CTX];    // the handlers run where they were given
  if (was !== ctx) N.context(ctx);
  try {
    try { const r = f.call(h, o, ...a); if (r && typeof r.then === "function" && h.error) r.then(undefined, e => h.error.call(h, o, e)); return r; } catch (e) {
      if (k === "writeComplete") { N.throwOut(e); return undefined; }
      if (!h.error || k === "error") throw e;
      const r = h.error.call(h, o, e);
      if (k === "open" && o[S].state === OPEN) gone(o, undefined, 0);
      return r;
    }
  } finally { if (was !== ctx) N.context(was); }
}
const fin = o => { const s = o[S]; X.shutdown(s.id); if (s.eof) gone(o, undefined, 0); };
const hears = s => s.server && s.e && s.e.gen && !s.e.open && !s.e.dead && !s.eof && !s.pipe;
const over = o => {
  const s = o[S];
  if (s.closing) return;
  // a server hears the rest of the handshake, though it can answer no more
  if (hears(s)) { s.ending = s.mute = true; if (!s.shut) { s.shut = true; X.shutdown(s.id); } want(s); return; }
  if (!s.e || !s.e.open || s.eof) { if (!s.shut) { s.shut = true; X.shutdown(s.id); } gone(o, undefined, 0); return; }
  // TLS says goodbye, and the connection is there until the other side has gone too
  s.shut = true; s.ending = true;
  s.e.end();
  if (left(s)) return;
  s.closing = true;
  if (s.pipe) { if (!s.pipe.writableEnded) s.pipe.end(); } else { X.shutdown(s.id); s.paused = false; want(s); }
};
const failed = (o, rc) => { gone(o, fault(rc, "write"), 0); };
function gone(o, err, reset) {
  const s = o[S], was = s.state;
  if (!s.id) return;
  if (s.e && was === OPEN && !s.told) { s.told = true; s.inbox = []; if (!s.e.dead) { s.e.dead = true; secured(o, false, LOST); } if (s.state !== OPEN || !s.id) return; }
  live.delete(s.id);
  if (s.id > 0 && !s.seen[1]) { const a = X.address(s.id, 1); if (typeof a !== "number" && a[1] !== 1) s.seen[1] = a; }    // can be asked for after the end
  if (s.pipe) { const p = s.pipe; s.pipe = null; if (!p.writableEnded && !p.destroyed) p.end(); } else X.close(s.id, reset);
  s.id = 0; s.state = GONE; s.later = []; s.queued = false; s.got = null;
  count(s);
  if (s.timer) { clearTimeout(s.timer); s.timer = null; }
  s.owner?.[S].open.delete(o);
  const t = s.twin;
  if (t) { s.twin = null; O.assign(t[S], { id: 0, state: GONE, main: null }); run(t, "close"); }
  // a write that was still waiting is told that it will not happen
  if (s.tells) { s.tells = false; run(o, "writeComplete", -N.sys.errno("ECANCELED")); }
  if (was === OPEN) { if (err && (!s.e || s.e.open)) run(o, "close", err); else run(o, "close"); }
}
function begin(o, id, r, owner) {
  const s = o[S];
  O.assign(s, { id, h: r.h, half: r.half, state: OPEN, paused: r.paused, got: null, eof: false, shut: false, ending: false, later: [], wants: false, queued: false, sent: 0, read: 0, owner, seen: {}, e: null, inbox: null, early: null, told: false, reading: false, mute: false });
  if (id > 0) { live.set(id, o); X.option(id, "nodelay", 1); }    // as Bun's sockets: a small write does not wait for the answer to the one before
  count(s);
}
const want = s => { if (s.reading || s.id <= 0) return; s.reading = true; X.read(s.id); };
// a pause is for the program: under TLS the handshake goes on, and what comes later is read until there are data for it
const still = s => s.paused && (!s.e || s.e.dead || s.e.open && s.inbox.length > 0);
const started = o => { const s = o[S]; if (s.state === OPEN && !still(s)) want(s); };
// what was read: n bytes, the end, or an error
function came(o, n, b) {
  const s = o[S];
  s.reading = false;
  if (still(s)) { s.got = [n, b]; return; }
  touch(o);
  if (s.e) return wire(o, n, b);
  if (n > 0) {
    s.read += n;
    const t = s.h.type;
    try { run(o, "data", t === "buffer" ? b : t === "uint8array" ? new Uint8Array(b.buffer, b.byteOffset, b.length) : b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); } finally { if (s.state === OPEN && !s.paused) want(s); }
  } else if (n === 0) ended(o); else gone(o, fault(n, "read"), 0);
}
function ended(o) {
  const s = o[S];
  s.eof = true;
  if (s.closing) { gone(o, undefined, 0); return; }
  run(o, "end");
  if (s.state !== OPEN) return;
  if (s.shut && !left(s)) gone(o, undefined, 0); else if (!s.half) { s.ending = true; if (!left(s)) over(o); }
}

// ---- TLS over a connection (js/tls.js): what the engine says is put in a row and told when it has come back
const LOST = { code: "ECONNRESET", reason: "Client network socket disconnected before secure TLS connection was established" };
const toError = e => {
  if (e?.rc) return fault(e.rc, "read");
  if (!e || e instanceof Error) return e;
  if (e.own) return e.own;
  const ssl = e.code.startsWith("ERR_SSL_"), r = coded(Error, ssl ? "EPROTO" : e.code, e.reason || LOST.reason);
  if (!ssl && e !== LOST && e.code !== "ERR_TLS_CERT_ALTNAME_INVALID") r.errno = 0;
  return r;
};
const send = (s, b) => {       // what the engine wrote
  if (s.mute) return;
  if (s.pipe) {
    const p = s.pipe;
    if (p.destroyed || p.writableEnded) return;
    try { p.write(Buffer.from(b.buffer, b.byteOffset, b.length)); } catch (e) { s.pipe = null; p.destroy(); s.e.dead = true; s.inbox.push(["broke", e]); }    // a stream that cannot be written to
    return;
  }
  const k = plain(s, b);
  if (k < 0) s.fail = k; else if (k < b.length) { s.later.push(b.subarray(k)); push(s); }
};
// what was written while the other side renegotiates
N.unsent = o => { let n = 0; for (const b of o?.[S]?.e?.re?.held ?? []) n += b.length; return n; };
const sealed = (s, b) => {     // how many of these bytes were taken
  if (!s.e.open || s.early.length || s.queued || s.later.length) return 0;
  let at = 0;
  while (at < b.length && !s.queued && !s.later.length && !s.fail) { const n = Math.min(65536, b.length - at); if (!s.e.write(b.subarray(at, at + n))) return at; at += n; }
  return s.fail || at;
};
const early = s => {           // what waited for the handshake or for room
  while (s.e.open && s.early.length && !s.queued && !s.later.length && !s.fail) { const b = s.early[0]; s.early.shift(); const k = sealed(s, b); if (k < 0) return k; if (k < b.length) { s.early.unshift(b.subarray(k)); if (!k) break; } }
  if (!s.early.length && s.shut) s.e.end();
  return s.fail || 0;
};
// the key that both sides know, from the program
const asks = (o, s) => s.h?.pskCallback && (name => {
  let text = null;
  if (name) { text = Buffer.from(name).toString(); if (s.server && !Buffer.from(text).equals(Buffer.from(name))) return; }
  const a = s.h.pskCallback.call(o, o, text);
  if (a === null || typeof a !== "object" || !s.server && (typeof a.identity !== "string" || a.identity.includes("\0") || Buffer.byteLength(a.identity) > 128)) return;
  const k = a.psk;
  if (ArrayBuffer.isView(k) || k instanceof ArrayBuffer) return { psk: N.bytesOf(k).slice(), identity: s.server ? undefined : new Uint8Array(Buffer.from(a.identity)) };
});
function attach(o, t, server, more) {
  const s = o[S], { T } = parts();
  const byName = name => name !== undefined && s.names?.size ? secure().named(s.names, name) : undefined;
  s.t = t; s.inbox = []; s.early = []; s.fail = 0; s.server = server; s.defer = !!more?.defer; s.authorized = false; s.verdict = server ? T.NOCERT : null; s.names = more?.names; s.hint = more?.host;
  if (t.name) s.hint = t.name;
  const say = (...a) => { s.inbox.push(a); };
  const h = s.h, hooks = { server, ctx: t.ctx, send: b => send(s, b), data: b => say("data", b), secure: (ok, e) => say("secure", ok, e), fault: e => say("fault", e), end: () => say("end"), request: t.request, reject: t.reject, serverName: server || !s.hint || t.who && isIP(zoneless(s.hint)) ? undefined : zoneless(s.hint), protocols: t.protocols };
  if (h.keylog) hooks.keylog = l => say("keylog", Buffer.from(l));
  if (server) {
    hooks.sni = (name, go) => {
      if (h.serverName && name !== undefined) {
        s.placed = false;
        const owner = s.owner && !s.adopted && !s.owner[S].foreign ? s.owner.data : o.data, r = h.serverName.call(owner, owner, name, o);
        if (r === true) { s.sni = c => go(c ?? (s.placed ? undefined : byName(name))); return; }
        if (r instanceof Error) return go(new T.Halt(0, LOST));
        if (r !== undefined && r !== null) return go(r[secure().CTX]);
        if (s.placed) return go(undefined);
      }
      go(byName(name));
    };
    hooks.hint = s.hints;
    if (h.alpnCallback) hooks.alpn = (name, list, go) => { const r = h.alpnCallback.call(o, o, name, Buffer.from(list)); go(r === false ? false : typeof r === "string" ? new Uint8Array(Buffer.from(r, "latin1")) : null); };
  } else {
    if (h.session) hooks.session = b => say("session", b);
    hooks.room = () => say("room");
    hooks.resume = () => s.sess && T.saved(s.sess);
    if (!s.defer && (t.reject || t.who)) hooks.identity = c => misnamed(s, c);
  }
  if (s.usesPsk) hooks.psk = asks(o, s);
  s.e = new T.Engine(hooks);
}
const parts = () => ({ T: (secure(), N.tls) });
const misnamed = (s, c) => {
  if (s.t.who) { if (s.asked) return s.answer; s.asked = true; const e = s.t.who(c); return s.answer = s.t.reject ? e : null; }
  const e = secure().identity(c, s.hint ?? ""); return e && { code: e.code, reason: e.message };
};
const start = o => { const s = o[S]; if (s.state !== OPEN) return; s.e.start(); deliver(o); };
function wire(o, n, b) {
  const s = o[S], e = s.e;
  if (n > 0) {
    if (s.twin) { s.twin[S].read += n; run(s.twin, "data", Buffer.from(b)); if (s.state !== OPEN) return; }
    e.feed(b);
    if (s.sni || e.waiting) { if (!still(s)) want(s); return; }
    deliver(o);
    if (s.state === OPEN && !still(s) && !s.eof) want(s);
  } else {
    if (s.state !== OPEN) return;
    if (!e.open) { if (!e.dead) { e.dead = true; if (s.mute && n === 0) s.inbox.push(["end"]); else s.inbox.push(["secure", false, n < 0 && !s.server ? { code: "ECONNRESET", reason: "read ECONNRESET", rc: n } : LOST]); } } else if (n < 0) s.inbox.push(["lost", n]); else if (!e.gotEnd && !e.dead) { e.gotEnd = true; s.inbox.push(["end"]); }
    deliver(o);
  }
}
const soon_ = G.setImmediate;
function deliver(o) {
  const s = o[S];
  if (s.telling || s.between || !s.inbox) return;
  s.telling = true;
  let told = false;
  // the lines of the key log that came with the end of the handshake are told after it
  const at = s.inbox.findIndex(x => x[0] === "secure");
  if (at > 0) s.inbox.unshift(...s.inbox.splice(at, 1));
  try {
    while (s.inbox.length && s.state === OPEN) {
      const [k, a, e] = s.inbox[0];
      if (s.paused && k === "data") break;
      // what a callback began by way of a promise goes on before the next one is called, as when each came on its own
      if (told && k !== "session" && k !== "keylog") { s.between = true; soon_(() => { s.between = false; if (s.state === OPEN) deliver(o); }); return; }
      s.inbox.shift();
      if (k === "secure" || k === "data") told = true;
      if (k === "data") {
        if (s.closing) continue;
        const l = [a];
        while (s.inbox[0]?.[0] === "data") l.push(s.inbox.shift()[1]);
        const b = l.length === 1 ? Buffer.from(a.buffer, a.byteOffset, a.length) : Buffer.concat(l), t = s.h.type;
        s.read += b.length;
        run(o, "data", t === "buffer" ? b : t === "uint8array" ? new Uint8Array(b.buffer, b.byteOffset, b.length) : b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
      } else if (k === "secure") { secured(o, a, e); if (!a && s.state === OPEN) soon_(() => { if (s.state === OPEN) gone(o, undefined, 0); }); }     // who hears of it can still ask for the addresses
      else if (k === "session") run(o, "session", Buffer.from(a));
      else if (k === "keylog") { if (run(o, "keylog", a) === null) { s.h = { ...s.h, keylog: undefined }; s.e.o.keylog = undefined; } }
      else if (k === "broke") { s.told = true; run(o, "error", a); if (s.state === OPEN) gone(o, undefined, 0); }
      else if (k === "fault") { run(o, "error", toError(a)); if (s.state === OPEN) soon_(() => { if (s.state === OPEN) gone(o, undefined, 0); }); }
      else if (k === "room") run(o, "drain");
      else if (k === "lost") gone(o, fault(a, "read"), 0);
      else if (k === "end") { if (s.drains && !s.shut && !left(s)) { s.drains = s.wants = false; run(o, "drain"); } if (s.state === OPEN) ended(o); }
    }
  } finally { s.telling = false; }
  if (s.state !== OPEN) return;
  const rc = early(s);
  if (rc < 0) { if (s.tells) { s.tells = false; run(o, "writeComplete", rc); } if (s.state === OPEN) gone(o, undefined, 0); return; }
  if (left(s) || !s.e.open) return;
  if (s.ending) { if (!s.mute) over(o); return; }
  if (s.tells) { s.tells = false; run(o, "writeComplete", 0); }
  if (s.drains && s.shut) s.drains = false;
  if (s.state === OPEN && s.drains) { s.drains = s.wants = false; run(o, "drain"); }
}
function secured(o, ok, error) {
  const s = o[S], h = s.h, e = s.e;
  s.told = true;
  let wrong = null;
  if (ok && !s.server && !s.defer && e.peer) wrong = error?.code === "ERR_TLS_CERT_ALTNAME_INVALID" ? error : error && s.t.who ? null : misnamed(s, e.peer[0]);
  const why = error ?? wrong, yes = ok && !wrong, bad = s.t.reject && !!why && (!s.server || s.t.request);
  s.authorized = yes && !error;
  s.verdict = error === LOST || error?.rc ? s.server ? parts().T.NOCERT : null : why;
  if (ok) s.drains = true;
  if (h.handshake) run(o, "handshake", yes, toError(why)); else if (h.open && !s.opened) { s.opened = true; run(o, "open"); }
  e.release(bad || s.state !== OPEN);
  if (bad && ok && s.state === OPEN) { if (s.id > 0) { e.end(); X.shutdown(s.id); } gone(o, undefined, 0); }
}
const begins = o => { const s = o[S]; if (s.h.handshake && s.h.open) run(o, "open"); };
class TLSSocket extends TCPSocket {
  get authorized() { return !!this[S].authorized; }
  get alpnProtocol() { const p = this[S].e?.protocol; return p ? Buffer.from(p).toString("latin1") : false; }
  getAuthorizationError() { return toError(this[S].verdict ?? null); }
  getServername() { const s = this[S]; return s.server ? s.e?.name : s.e?.name ?? s.hint; }
  setServername(n) { const s = this[S]; if (typeof n !== "string") throw bad('Expected "serverName" to be a string'); s.hint = n; if (s.e && !s.e.sid) s.e.name = n || undefined; else if (!s.e) s.wishes = { ...s.wishes, name: n }; }
  getTLSVersion() { const v = this[S].e?.version; return v ? v === 0x304 ? "TLSv1.3" : "TLSv1.2" : this[S].e ? "TLSv1.3" : null; }
  getCipher() { const c = this[S].e?.suite; return c ? { name: c.name, standardName: c.std, version: c.v === 0x304 ? "TLSv1.3" : "TLSv1.2" } : undefined; }
  getEphemeralKeyInfo() { const s = this[S], g = s.e?.group; return s.server || !s.e ? null : g ? g > 500 ? { type: "TLSGroup", name: N.tls.GROUPS[g] } : g === 29 ? { type: "ECDH", name: "X25519", size: 253 } : { type: "ECDH", name: N.tls.GROUPS[g], size: [256, 384, 521][g - 23] } : {}; }
  getSharedSigalgs() { const e = this[S].e; return e && !this[S].server && e.open || !e?.shared ? [] : []; }
  isSessionReused() { return !!this[S].e?.reused; }
  getSession() { const e = this[S].e; return e?.open ? Buffer.from(e.latest ?? N.tls.save(e, { v13: e.version === 0x304, secret: e.master12 ?? e.resumption, ticket: new Uint8Array(0), ems: e.ems, until: 0 })) : undefined; }
  setSession(v) { const s = this[S]; if (typeof v === "string") v = Buffer.from(v, "latin1"); s.sess = v ? view(v).slice() : undefined; }
  getTLSTicket() { const e = this[S].e, t = e?.latest && !s13(e) && N.tls.saved(e.latest)?.ticket; return t?.length ? Buffer.from(t) : undefined; }
  getTLSFinishedMessage() { const e = this[S].e; return e?.ownFinished && !s13(e) ? Buffer.from(e.ownFinished) : undefined; }
  getTLSPeerFinishedMessage() { const e = this[S].e; return e?.theirFinished && !s13(e) ? Buffer.from(e.theirFinished) : undefined; }
  getCertificate() { const c = this[S].e?.sentCert?.chain[0] ?? (this[S].server ? this[S].e?.ctx.ids[0]?.chain[0] : undefined); return c && N.keys.legacy(c); }
  getX509Certificate() { const c = this[S].e?.sentCert?.chain[0] ?? (this[S].server ? this[S].e?.ctx.ids[0]?.chain[0] : undefined); return c && x509(c); }
  getPeerX509Certificate() { const c = this[S].e?.peer?.[0]; return c && x509(c); }
  getPeerCertificate(brief = true) {
    const e = this[S].e, p = e?.peer;
    if (!p) return undefined;
    const first = N.keys.legacy(p[0]);
    if (brief) return first;
    let at = first, c = p[0];
    const all = p.slice(1), { trust } = { trust: e.ctx.trust() }, seen = new Set();
    for (;;) {
      if (N.tls.own(c)) { at.issuerCertificate = at; break; }
      seen.add(c);
      const up = all.find(x => N.keys.same(x.subjectRaw, c.issuerRaw) && !seen.has(x)) ?? trust.above(c);
      if (!up || seen.has(up)) break;
      at = at.issuerCertificate = N.keys.legacy(up); c = up;
    }
    return first;
  }
  exportKeyingMaterial(n, label, context) { const e = this[S].e; return e?.open ? Buffer.from(e.exported(n, label, context === undefined ? undefined : view(context))) : undefined; }
  setVerifyMode(request, reject) { const s = this[S]; if (s.e) { s.e.o.request = request; s.e.o.reject = s.t.reject = reject; } }
  setMaxSendFragment(n) { const e = this[S].e; if (!e || !(n >= 512 && n <= 16384)) return false; e.maxFrag = n; return true; }
  setKeyCert(c) { const s = this[S], e = s.e, x = c?.[secure().CTX]; if (!e || !x) return; if (!x.ids.length) throw new Error("SetKeyCert"); s.placed = true; e.swap(x, e.o.ctx.store); }
  resumeSNI(c, failed) { const s = this[S], go = s.sni; if (!go) return; s.sni = null; go(failed ? new N.tls.Halt(0, LOST) : c?.[secure().CTX] ?? undefined); deliver(this); }
  get [Symbol.toStringTag]() { return "TLSSocket"; }
}
const s13 = e => e.version === 0x304, x509 = c => new (N.builtin("crypto").X509Certificate)(c.raw);
// the half of an upgraded connection that shows the bytes of the wire, and writes past the TLS
class RawSocket extends TLSSocket {
  write(d, at, n, enc) { const s = this[S], m = s.main?.[S], b = view(d, at, n, enc); if (!m || m.state !== OPEN) return -1; const k = plain(m, b); if (k > 0) s.sent += k; return k; }
  $write(d, enc) { const m = this[S].main?.[S]; if (!m || m.state !== OPEN) return -N.sys.errno("EBADF"); const b = typeof d === "string" ? Buffer.from(d, enc) : view(d), k = plain(m, b); if (k < 0) return k; this[S].sent += b.length; if (k < b.length) { m.later.push(b.subarray(k)); push(m); } return true; }
  end(d, at, n, enc) { const m = this[S].main; if (!m) return -1; const k = d === undefined || d === null ? 0 : this.write(d, at, n, enc); gone(m, undefined, 0); return k; }
  shutdown() { const m = this[S].main; if (m) m.shutdown(); }
  close() { this[S].main?.close(); } terminate() { this[S].main?.terminate(); } ref() { this[S].main?.ref(); } unref() { this[S].main?.unref(); } pause() {} resume() {}
}
// [the half with the bytes of the wire, the half with what they say]
function upgrade(was, o, defer) {
  const old = was[S];
  if (o === null || typeof o !== "object") throw new Error("Expected options object");
  if (old.state !== OPEN || old.id <= 0) throw bad("upgradeTLS requires an established socket");
  const server = o.isServer === undefined || o.isServer === null ? !!old.owner || !!old.server : !!o.isServer;
  if (o.socket === undefined) throw new Error('Expected "socket" option');
  const h = handlers(o.socket), first = o.initialData ? view(o.initialData) : null;
  if (!o.tls && !o.secureContext) throw new Error('Expected "tls" option');
  const t = secure().settings(o.tls, server, o.secureContext ?? undefined);
  if (old.state !== OPEN || old.ending) throw bad("upgradeTLS requires a socket that has not ended");
  const c = new TLSSocket(), raw = new RawSocket(), s = c[S], id = old.id, { later, queued, reading, got, secs, ref, sent, read, h: oldH } = old;
  raw.data = was.data; c.data = o.data;
  O.assign(raw[S], { id, state: OPEN, h: oldH, main: c, sent, read, seen: old.seen });
  if (old.timer) clearTimeout(old.timer);
  live.delete(id); O.assign(old, { id: 0, state: GONE, later: [], queued: false, got: null, timer: null, h: null }); count(old);
  begin(c, id, { h, half: old.half }, old.owner);
  if (old.owner) { old.owner[S].open.delete(was); old.owner[S].open.add(c); }
  O.assign(s, { later, queued, reading, secs, ref, adopted: true });
  count(s);
  attach(c, t, server, { defer, names: old.owner?.[S].names });
  begins(c);
  start(c);
  if (first && s.state === OPEN) { s.e.feed(first); deliver(c); }
  if (s.state !== OPEN) { O.assign(raw[S], { id: 0, state: GONE, main: null }); return [raw, c]; }
  s.twin = raw;
  if (got) { queueMicrotask(() => { if (s.state === OPEN) came(c, got[0], got[1]); }); } else want(s);
  return [raw, c];
}
let pipes = 0;
// TLS over a stream of the program: [the socket, [what to call with data, at the end, when it closes]]
function overStream(p, o, half) {
  const server = !!o.isServer, h = handlers(o.socket), c = new TLSSocket(), s = c[S], t = secure().settings(o.tls, server, o.secureContext ?? undefined);
  c.data = o.data;
  begin(c, --pipes, { h, half }, undefined);
  s.pipe = p; s.ref = false; count(s);
  attach(c, t, server, { defer: !o.strict });
  const late = setImmediate(() => { if (s.state === OPEN && !s.e.gen && !s.e.open) { begins(c); start(c); } });
  const ready = () => { if (s.state === OPEN && !s.e.gen && !s.e.open && !s.e.dead) { clearImmediate(late); begins(c); start(c); } };
  return [c, [d => { ready(); if (s.state === OPEN) came(c, d.length, Buffer.from(typeof d === "string" ? Buffer.from(d) : d)); }, () => { ready(); if (s.state === OPEN) came(c, 0); }, () => { if (s.state === OPEN) { s.pipe = null; if (!s.e.open && !s.e.dead) came(c, 0); if (s.state === OPEN) gone(c, undefined, 0); } }]];
}

// ---- a listener
class Listener {
  constructor(r) { N.define(this, S, { __proto__: null, value: { __proto__: null, ...r, open: new Set(), id: 0, ref: true, state: 0, counted: false } }); }
  get data() { return this[S].data; } set data(v) { this[S].data = v; }
  get fd() { const s = this[S]; return s.id ? X.fd(s.id) : -1; }
  getsockname(out) { const a = X.address(this[S].id, 0); if (typeof a === "number") return a; out.address = a[0]; out.family = family(a[1]); out.port = a[2]; return 0; }
  get hostname() { return this[S].path === undefined ? this[S].host : undefined; }
  get port() { return this[S].path === undefined ? this[S].port : undefined; }
  ref() { this[S].ref = true; count(this[S]); }
  reload(o) { if (o === null || typeof o !== "object") throw bad("Expected options object"); const h = handlers(o.socket); if (o.foreign) this[S].foreign = true; O.assign(this[S].h, { data: undefined, drain: undefined, open: undefined, close: undefined, end: undefined, error: undefined, timeout: undefined }, h); }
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
  const r = options(o, true), flags = 1 | (r.only6 ? V6ONLY : 0) | (r.shared ? REUSEPORT : 0), l = new Listener(r), s = l[S];
  let id;
  if (r.fd !== undefined) id = X.open(r.fd);
  else if (r.path !== undefined) id = X.listen(r.path, -1, flags, 511);
  else { const a = names(bare(r.host || "0.0.0.0"), 0, 0); if (typeof a === "number") id = a; else for (const h of a) if ((id = X.listen(h, r.port, flags, 511)) > 0) break; }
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
    const o = s.tls ? new TLSSocket() : new TCPSocket(), id = X.open(fd);
    o.data = s.data;
    begin(o, id, s, l);
    s.open.add(o);
    try { if (s.tls) { attach(o, s.tls, true, { names: s.names, defer: s.defer }); begins(o); start(o); } else run(o, "open"); } finally { started(o); if (s.id) X.accept(s.id); }
  } else if (s.id) setTimeout(() => { if (s.id) X.accept(s.id); }, 20).unref();    // no descriptor is free: later
}

// ---- connecting: all addresses of the name, one after the other
function connect(o, was) {
  if (o === null || typeof o !== "object") throw bad("Expected options object");
  const r = options(o), c = was ?? (r.tls ? new TLSSocket() : new TCPSocket()), s = c[S];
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
      o.begun?.(c);
      const joined = rc => {
        if (s.id !== id) return;
        if (rc < 0) { live.delete(id); X.close(id, 0); s.id = 0; return lost(rc); } count(s); s.state = GONE; count(s); begin(c, id, r); yes(c); try { if (r.tls) { attach(c, r.tls, false, { defer: !!was, host: r.host }); if (s.checks) s.e.o.identity = x => misnamed(s, x); begins(c); start(c); } else run(c, "open"); } finally { started(c); } };
      live.set(id, { joined });
      // a descriptor is a connection at once: who is given one can write in the same turn
      if (r.fd !== undefined) { if (r.tls) queueMicrotask(() => { if (s.id === id) joined(0); }); else joined(0); }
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
  const far = N.conn.get(id);
  if (far) { far(kind, n, b); return true; }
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
    if (s.e) { rc = early(s); if (rc < 0) { gone(o, undefined, 0); return true; } if (left(s)) return true; }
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
for (const C of [TCPSocket, TLSSocket, Listener]) {
  const P = C.prototype, all = O.getOwnPropertyNames(P).filter(k => k !== "constructor" && k !== "$write").sort();
  if (O.hasOwn(P, "$write")) N.define(P, "$write", { enumerable: false });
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
  [N.copy]() { const l = new BlockList(); l.#r = this.#r; return l; }    // both go on with the same rules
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
return { letGo: o => { if (o instanceof TCPSocket) gone(o, undefined, 0); }, addressOf(h, f) { const l = names(bare(h), f, 0); return typeof l === "number" ? undefined : l[0]; }, listen, connect: o => connect(o), doConnect: (h, o) => connect(o, h instanceof TCPSocket ? h : undefined), newDetachedSocket: tls => tls ? new TLSSocket() : new TCPSocket(), TLSSocket, upgradeTLSDeferred: (h, o) => h instanceof TCPSocket && h[S].state === OPEN ? upgrade(h, o, true) : undefined, upgradeDuplexToTLS: overStream, checkServerIdentityInHandshake(h, on) { const s = h?.[S]; if (!s) return; s.checks = on; if (s.e) s.e.o.identity = on ? c => misnamed(s, c) : undefined; }, releaseHeldFlight(h) { h?.[S]?.e?.release(true); }, firstFlightBeforeFin() {}, usePsk(h, hint) { const s = h?.[S]; if (!s || Buffer.byteLength(hint) > 128 || hint.includes("\0")) return false; s.usesPsk = true; s.hints = hint; if (s.e) { s.e.o.hint = hint; s.e.o.psk ??= asks(h, s); } return true; }, isNamedPipeSocket: () => false, addServerName(l, name, c) { (l?.[N.under] ?? l)?.[S]?.names?.set(name.toLowerCase(), c[secure().CTX]); }, setProtocols(l, b) { const s = l[S]; if (s.tls) s.tls = O.assign(O.create(O.getPrototypeOf(s.tls)), s.tls, { protocols: b }); }, setSecureContext(l, c) { const s = (l?.[N.under] ?? l)?.[S]; if (s?.tls) s.tls = O.assign(O.create(O.getPrototypeOf(s.tls)), s.tls, { ctx: c[secure().CTX] }); }, getBytesRead: h => h?.[S]?.read ?? 0, hasPendingRead: h => !!h?.[S]?.got, BlockList, SocketAddress, TCPSocket, Listener, canonicalizeIP: s => X.canon(s), bunLookup, ...dns };
