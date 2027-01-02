// The channel between a program and its child: the `ipc` of Bun.spawn, process.send() and its kin, and the natives of node:cluster.
// What goes over the wire, the order of things and the messages follow src/runtime/ipc.rs, ipc_host.rs, node/node_cluster_binding.rs
// and src/js/builtins/Ipc.ts. Each message is a turn of its own, so ticks and promises run between two of them.
const Y = N.sys, X = N.net, O = Object, { Buffer } = N.builtin("buffer"), coded = N.coded, E = N.codeError, AGAIN = Y.errno("EAGAIN");
const again = rc => rc === -AGAIN || rc === -Y.errno("EINTR");
const turn = f => { N.due.push(f); }, tick = (f, v) => { N.ticks.push({ f, a: [v], ctx: N.context() }); };
const broken = () => { const e = new Error("write EPIPE"); e.syscall = "write"; e.errno = -Y.errno("EPIPE"); e.code = "EPIPE"; return e; };
const room = Buffer.allocUnsafeSlow(65536);
const MORE = 65536 * 16;
// the longest string there is, and with it the longest message
let longest = 2147483647;
for (const e of Y.env()) if (e.startsWith("BUN_FEATURE_FLAG_SYNTHETIC_MEMORY_LIMIT=")) longest = +e.slice(40) || longest;
// one thing to send: {b, at, pass: a descriptor or -1, calls, ack: an answer for a descriptor, native: what closes once it is over there}
class Channel {
  q = []; waits = null; tries = 0; inbox = []; rest = []; fds = []; open = true; id = 0; told = false; closing = false; after = false; refd = false; seq = 0; replies = new Map(); worker = null; heard = null; held = null;
  constructor(fd, advanced, o) { this.fd = fd; this.advanced = advanced; this.o = o; Y.nonblock(fd, 1); this.id = X.open(fd); N.conn.set(this.id, k => { if (k === 6) { this.writes = false; this.go(); } }); this.listen(); if (advanced) this.put({ b: Buffer.from([1, 2, 0, 0, 0]) }); }
  // ---- what comes
  listen() { if (this.id) { N.awaits.set(this.fd, () => this.read()); X.watch(this.fd); } }
  read(last) {
    for (let n = 0; this.id && n < MORE;) {
      const r = Y.recvmsg(this.fd, room), k = typeof r === "number" ? r : r[0];
      if (typeof r !== "number") this.fds.push(...r.slice(1));
      if (again(k)) break;
      if (k <= 0) { this.last(); return; }
      n += k;
      this.take(Buffer.from(room.subarray(0, k)));
    }
    if (!last) this.listen();
  }
  // the other side has closed: what it said before is told first, each message in its turn
  last() { turn(() => { if (this.inbox.length) this.last(); else this.shut(); }); }
  long() { N.sys.write(2, Buffer.from("IPC message is too long.\n"), 0, 25, -1); this.rest = []; this.last(); }
  take(b) {
    try {
      if (!this.advanced) {
        let at = 0;
        for (let i; (i = b.indexOf(10, at)) >= 0; at = i + 1) {
          const l = this.rest.length ? Buffer.concat([...this.rest, b.subarray(at, i)]) : b.subarray(at, i);
          this.rest = [];
          if (!l.length) continue;
          const inner = l[0] === 2;
          this.got(JSON.parse(l.toString("utf8", +inner)), inner);
        }
        if (at < b.length) { this.rest.push(b.subarray(at)); this.tail = (this.rest.length > 1 ? this.tail : 0) + b.length - at; if (this.tail > longest * 3 + 1) this.long(); }
        return;
      }
      this.size = (this.size ?? 0) + b.length;
      this.rest.push(b);
      while (this.size >= (this.want ?? 5)) {
        b = this.rest.length === 1 ? this.rest[0] : Buffer.concat(this.rest);
        const t = b[0], n = b.readUInt32LE(1);
        if (t < 1 || t > 4) throw null;
        if (t !== 1 && n > longest) throw null;
        if (t === 1) this.want = 5; else if (b.length < (this.want = 5 + n)) { this.rest = [b]; break; }
        const used = this.want;
        this.rest = [b.subarray(used)]; this.size -= used; this.want = 5;
        if (t === 1) continue;
        const v = N.clone().deserialize(b.subarray(5, used), true);
        this.got(t === 4 ? N.up("internal/serialization_buffers").restoreBuffers(v) : v, t === 3);
      }
    } catch (e) { this.rest = []; this.size = 0; if (e !== null && this.advanced) N.throwOut(e); this.last(); }
  }
  got(v, inner) { this.inbox.push([v, inner]); turn(() => { const m = this.inbox.shift(); if (m) this.handle(m[0], m[1]); }); }
  handle(v, inner) {
    const obj = v !== null && typeof v === "object";
    if (!inner && obj && typeof v.cmd === "string") {
      if (v.cmd === "NODE_HANDLE") {
        const fd = this.fds.shift();
        this.answer(fd !== undefined);
        if (fd !== undefined) { if (!this.o.hold?.(v, fd)) this.deliver(v, fd); }
        return;
      }
      if (v.cmd === "NODE_HANDLE_ACK" || v.cmd === "NODE_HANDLE_NACK") return this.acked(v.cmd === "NODE_HANDLE_ACK");
    }
    if (inner) {
      let fd;
      if (obj && v.$hasHandle) { fd = this.fds.shift(); this.answer(fd !== undefined); if (fd === undefined) return; }
      if (this.o.inner) this.o.inner(v, fd); else { if (fd !== undefined) Y.close(fd); primary(this, v); }
      return;
    }
    if (!this.o.hold?.(v)) this.o.message(v, undefined);
  }
  deliver(v, fd) {
    const net = N.builtin("net"), give = h => this.o.message(v.msg, h);
    if (v.type === "net.Server") { const s = new net.Server(); s.listen({ fd, exclusive: true }, () => give(s)); }
    else if (v.type === "net.Socket") { const s = new net.Socket({ readable: true, writable: true }); s.connect({ fd, fdIsRawSocket: true }); give(s); }
    else if (v.type === "dgram.Native") { const { UDP } = N.up("internal/dgram"), w = new UDP(), e = w.open(fd); if (e) throw new Error("failed to open received dgram handle: " + e); give(w); }
    else if (v.type === "dgram.Socket") { const s = new (N.builtin("dgram").Socket)(v.dgramType || "udp4"); s.bind({ fd, exclusive: true }, () => give(s)); }
    else { Y.close(fd); throw new Error("failed to parse handle"); }
  }
  // ---- what goes
  pack(v, inner) {
    if (!this.advanced) { const t = JSON.stringify(v) ?? "undefined"; return Buffer.from((inner ? "\x02" : "") + t + "\n"); }
    const two = inner ? null : N.up("internal/serialization_buffers").tagBuffers(v), b = N.clone().serialize(two ?? v, 5);
    b[0] = inner ? 3 : two ? 4 : 2;
    b.writeUInt32LE(b.length - 5, 1);
    return b;
  }
  put(x) { x.at = 0; x.pass ??= -1; this.q.push(x); this.go(); }
  answer(ok) { const x = { b: this.pack({ cmd: ok ? "NODE_HANDLE_ACK" : "NODE_HANDLE_NACK" }), at: 0, pass: -1, ack: true }; this.q.splice(this.q[0]?.at ? 1 : 0, 0, x); this.go(); }
  acked(ok) {
    const w = this.waits;
    if (!w) return;
    this.waits = null;
    if (!ok && ++this.tries < 3) { w.at = 0; this.q.splice(this.q[0]?.at ? 1 : 0, 0, w); return this.go(); }
    if (!ok) {
      const f = this.replies.get(w.seq);
      if (f) { this.replies.delete(w.seq); tick(f, { accepted: false }); }
      process.emitWarning("Handle did not reach the receiving process correctly", "SentHandleNotReceivedWarning");
    }
    this.tries = 0;
    this.over(w, null);
    this.go();
  }
  over(x, v) { if (x.pass >= 0) { Y.close(x.pass); x.pass = -1; } if (x.native) { const h = x.native; x.native = null; tick(() => h.close?.()); } for (const f of x.calls ?? []) tick(f, v); }
  go() {
    while (this.id && this.q.length && !this.writes) {
      const x = this.q[0];
      if (this.waits && !x.ack) break;
      const k = Y.sendmsg(this.fd, x.b, x.at, x.at ? -1 : x.pass);
      if (again(k) || k === 0) { this.writes = true; X.writable(this.id); break; }
      // nobody takes it, and the end itself is heard by read(). A message with a handle waits for its answer until then, as in Node
      if (k < 0) { this.q.shift(); if (x.pass < 0) { this.over(x, broken()); continue; } this.waits = x; turn(() => { this.read(true); this.last(); }); continue; }
      x.at += k;
      if (x.at < x.b.length) continue;
      this.q.shift();
      if (x.pass >= 0) this.waits = x; else this.over(x, null);
    }
    if (this.after && !this.waits && !this.q.length) { this.after = false; this.leave(); }
    this.hold();
  }
  hold() { const on = !!this.waits || this.q.length > 0 && this.id > 0; if (on !== this.refd) { this.refd = on; N.held.n += on ? 1 : -1; } }
  // ---- the end
  disconnect() { if (!this.id || this.closing) return; this.open = false; if (this.waits || this.q.some(x => x.pass >= 0) && !this.heard && !(this.o.inner && child.heard)) { this.after = true; return; } this.leave(); }
  leave() { if (this.closing || !this.id) return; this.open = false; this.closing = true; turn(() => this.shut()); }
  shut() {
    if (!this.id) return;
    this.open = false;
    N.awaits.delete(this.fd); N.conn.delete(this.id);
    X.close(this.id, 0);
    this.id = 0;
    this.hold();
    turn(() => this.end());
  }
  end() {
    if (this.told) return;
    this.told = true;
    for (const fd of this.fds.splice(0)) Y.close(fd);
    let answer = true;
    const l = this.waits ? [this.waits, ...this.q] : this.q;
    this.waits = null; this.q = [];
    for (const x of l) { const had = x.pass >= 0; if (!answer) x.calls = null; this.over(x, null); if (had) answer = false; }
    this.hold();
    this.replies.clear(); this.heard = null;
    this.o.closed();
  }
  // the other side has ended. Somebody else may still have the channel: its end is only told after the exit
  finish() { if (this.id) turn(() => this.shut()); }
}
// ---- send(message[, handle][, options][, callback]). own: process.send
function send(c, [m, h, o, f], own, closed = "Channel closed") {
  let inner = false;
  if (typeof h === "function") { f = h; h = undefined; } else if (typeof o === "function") f = o;
  else if (o !== undefined) { if (o === null || typeof o !== "object") throw E("ERR_INVALID_ARG_TYPE", "options", "object", o); inner = !!o.$internal; }
  const call = typeof f === "function" ? f : null;
  const fails = e => { if (call) tick(call, e); else if (own) tick(e => { if (process.listenerCount("error") > 0) process.emit("error", e); }, e); else throw e; return false; };
  if (!c?.open) return fails(coded(Error, "ERR_IPC_CHANNEL_CLOSED", closed));
  if (m === undefined) throw E("ERR_MISSING_ARGS", "message");
  if (typeof m === "symbol" || typeof m === "bigint") throw E("ERR_INVALID_ARG_TYPE", "message", ["string", "object", "number", "boolean"], m);
  const x = { calls: call ? [call] : null, pass: -1 };
  if (h !== undefined && h !== null) {
    const r = packed(m, h, o);
    if (r) {
      const [native, say] = r, keep = !!o?.keepOpen || say.type !== "net.Socket", fd = native.fd;
      if (fd >= 0) {
        const d = Y.dup(fd);
        if (d < 0) { if (!keep) native.close?.(); return fails(N.sysError(d, "dup")); }
        x.pass = d; m = say;
        if (!keep) { x.native = native; native.pause?.(); N.socketPart().letGo(native); }
      } else if (!keep) native.close?.();
    }
  }
  try { x.b = c.pack(m, inner); } catch (e) { if (x.pass >= 0) { Y.close(x.pass); x.native?.close?.(); } throw e; }
  const full = !!c.waits && c.q.length > 0;
  if (c.told) { for (const f of x.calls ?? []) tick(f, broken()); return true; }
  c.put(x);
  return !full;
}
// which handle goes, and the message around it; null when there is none to send
function packed(m, h, o) {
  const net = N.builtin("net"), no = () => coded(TypeError, "ERR_INVALID_HANDLE_TYPE", "This handle type cannot be sent");
  if (h instanceof net.Server) {
    if (h[N.up("internal/net/symbols").kRealListen]) throw no();
    return h._handle ? [h._handle, { cmd: "NODE_HANDLE", msg: m, type: "net.Server" }] : null;
  }
  if (h instanceof net.Socket) {
    if (typeof h[Symbol.for("::buntls::")] === "function") throw no();
    const n = h._handle;
    if (!n) return null;
    if (!o?.keepOpen) { const s = h._server; if (s) { s._connections--; s._emitCloseIfDrained?.(); h._server = undefined; } h.setTimeout(0); n.data = undefined; h._handle = null; }
    return [n, { cmd: "NODE_HANDLE", msg: m, type: "net.Socket" }];
  }
  if (h instanceof N.builtin("dgram").Socket) { const n = h[N.up("internal/dgram").kStateSymbol]?.handle; return n?.fd >= 0 ? [n, { cmd: "NODE_HANDLE", msg: m, type: "dgram.Socket", dgramType: h.type }] : null; }
  throw no();
}

// ---- the side of the child
const child = { heard: null, worker: null, early: [], chan: null, skip: false, set: false, refd: false, holds: false, held: [], gone: false };
const isOur = m => m !== null && typeof m === "object" && typeof m.cmd === "string" && m.cmd.length > 5 && m.cmd.startsWith("NODE_");
const emit = (m, h) => { if (h !== undefined && m !== null && typeof m === "object" && m.cmd === "NODE_CLUSTER") return fromPrimary(m, h); const k = isOur(m) ? "internalMessage" : "message"; if (process.listenerCount(k) > 0) process.emit(k, m, h); };
const fromPrimary = (m, h) => {
  if (!child.heard && m !== null && typeof m === "object" && m.act === "disconnect") child.chan?.disconnect();
  if (!child.heard) { child.early.push(m); return; }
  child.heard.call(child.worker, m, h);
};
const safely = f => (...a) => { try { return f(...a); } catch (e) { N.throwOut(e); } };
const setRef = on => { if (on !== child.refd) { child.refd = on; N.held.n += on ? 1 : -1; } };
const quit = () => { if (process.listenerCount("disconnect") > 0) process.emit("disconnect"); };
// process, from the environment it was started with: [the descriptor, whether messages are structured clones]

const begin = () => {
  if (child.chan || !N.parent) return child.chan;
  const s = Y.stat(N.parent[0]);
  if (typeof s === "number" || process.platform !== "win32" && (s[2] & 0o170000) !== 0o140000) { N.parent = null; const w = Buffer.from("warn: Unable to start IPC socket\n"); Y.write(2, w, 0, w.length, -1); return null; }
  return child.chan = new Channel(N.parent[0], N.parent[1], {
    hold: (m, fd) => { if (!child.holds || isOur(fd === undefined ? m : m.msg)) return false; child.held.push([m, fd]); return true; },
    message: safely(emit), inner: safely(fromPrimary),
    closed() { tick(() => { if (child.holds) child.gone = true; else quit(); }); setRef(false); },
  });
};
// one of the held messages a turn
const release = () => { if (!child.holds) return; turn(() => { const m = child.held.shift(); if (!m) { child.holds = false; if (child.gone) { child.gone = false; quit(); } return; } release(); if (m[1] === undefined) safely(emit)(m[0]); else safely(() => child.chan.deliver(m[0], m[1]))(); }); };
const listeners = () => { const d = process.listenerCount("disconnect"); return process.listenerCount("message") + (d && child.skip ? d - 1 : d); };
const mine = {
  begin, worker() { child.holds = true; begin(); },
  changed(added) { const n = listeners(); if (added) { if (n === 1) { begin(); if (!child.set && child.chan?.id) setRef(true); release(); } } else if (n === 0 && !child.set) setRef(false); },
  connected: () => !!N.parent && (child.chan ? child.chan.open : true),
  send() { return send(begin(), arguments, true); },
  disconnect() { if (!mine.connected()) { if (process.listenerCount("error") > 0) process.emit("error", coded(Error, "ERR_IPC_DISCONNECTED", "IPC channel is already disconnected")); return; } begin().disconnect(); },
  channel() { const EventEmitter = N.builtin("events"), ref = on => { child.set = true; setRef(on && !!(child.chan ? child.chan.id : N.parent)); }; class Control extends EventEmitter { constructor() { super(); } ref() { ref(true); } unref() { ref(false); } } return new Control(); },
};

// ---- node:cluster
const primary = (c, m) => {
  if (m === null || typeof m !== "object" || !c.heard) return;
  const f = Number.isInteger(m.ack) ? c.replies.get(m.ack) : undefined;
  if (Number.isInteger(m.ack)) c.replies.delete(m.ack);
  safely((f ?? c.heard).bind(c.worker))(m, null);
};
const natives = {
  onInternalMessageChild(worker, f) { child.worker = worker; child.heard = f; for (const m of child.early.splice(0)) fromPrimary(m, null); },
  onInternalMessagePrimary(p, worker, f) { const c = N.channelOf(p); if (c && !c.told) { c.worker = worker; c.heard = f; } },
  setRef: on => { child.set = true; setRef(!!on); }, channelIgnoreOneDisconnectEventListener() { child.skip = true; },
  sendHelperPrimary(p, m, h, f) {
    const c = N.channelOf(p), x = { pass: -1 };
    if (!c) return undefined;
    if (h) {
      if (h.fd === undefined) throw new Error("cluster handle is missing 'fd'");
      if (typeof h.fd !== "number") throw E("ERR_INVALID_ARG_TYPE", "handle.fd", "number", h.fd);
      if (h.fd < 0) return undefined;
      m.$hasHandle = true;
      x.pass = Y.dup(h.fd);
      if (x.pass < 0) return undefined;
    }
    const n = c.seq++;
    if (typeof f === "function" && !c.told) { c.replies.set(n, f); if (h) x.seq = n; }
    m.seq = n;
    const full = !!c.waits && c.q.length > 0;
    x.b = c.pack(m, true);
    if (c.told || !c.id) { if (x.pass >= 0) Y.close(x.pass); } else c.put(x);
    return !full;
  },
  clusterRawBind(type, address, port, flags) {
    if (typeof type === "string") return -Y.errno("ENOTSUP");
    const six = type === 6, pick = typeof address === "string" ? [type === -1 ? address : N.socketPart().addressOf(address, type === 4 ? 4 : six ? 6 : 0)] : type === -1 ? [] : ["::", "0.0.0.0"];
    let id = -Y.errno("EINVAL");
    for (const a of pick) { if (a === undefined) break; id = X.listen(a, type === -1 ? -1 : port, 1 | (flags & 1 ? 2 : 0), 511); if (id > 0 || id === -Y.errno("EADDRINUSE")) break; }
    if (id < 0) return id;
    const fd = Y.dup(X.fd(id)), at = type === -1 ? [0, 0, -1] : X.address(id, 0);
    X.close(id, 0);
    return fd < 0 ? fd : { fd, port: at[2] };
  },
  clusterValidateFd(fd, dgram) { if ((fd | 0) !== fd) return -Y.errno("EINVAL"); if (fd < 0) return -Y.errno("EBADF"); const s = Y.stat(fd); return dgram || typeof s === "number" || (s[2] & 0o170000) !== 0o140000 ? -Y.errno("EINVAL") : 0; },
  clusterCloseHandle(fd) { if (Number.isFinite(fd) && fd >= 0) Y.close(fd); },
};
return { open: (fd, advanced, o) => new Channel(fd, advanced, o), send, mine, natives };
