// WebSocket (RFC 6455, 7692): the frames, the server's sockets and the client. What is checked, in which order, and the
// words of the errors follow Bun 1.5.0.
const O = Object, TE = TypeError, U = undefined, Buffer = N.builtin("buffer").Buffer, Z = N.zip, { Headers, EventTarget, DOMException, setImmediate } = G;
const CONT = 0, TEXT = 1, BIN = 2, CLOSE = 8, PING = 9, PONG = 10, MB16 = 1 << 24, NONE = Buffer.alloc(0), S = Symbol("socket");
const invalid = m => N.coded(TE, "ERR_INVALID_ARG_TYPE", m);
const sha = (k, s) => N.builtin("crypto").createHash(k).update(s).digest("base64");
const acceptOf = key => sha("sha1", key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11");
let pool, used = 4096;
const key4 = () => { if (used > 4092) { G.crypto.getRandomValues(pool ??= new Uint8Array(4096)); used = 0; } used += 4; return pool.subarray(used - 4, used); };
const goodCode = c => c >= 1000 && c <= 1014 && c !== 1004 && c !== 1005 && c !== 1006 || c >= 3000 && c <= 4999;
const textOf = b => N.stream(b, 0, false);    // [the text, how much was read, it is not UTF-8]
const isToken = (v, want) => v.split(",").some(x => x.replace(/^[ \t]+|[ \t]+$/g, "").toLowerCase() === want);

// ---- frames
const frame = (op, b, fin, packed, masked) => {
  const n = b.length, at = (n < 126 ? 2 : n < 65536 ? 4 : 10), h = at + (masked ? 4 : 0), f = Buffer.allocUnsafe(h + n);
  f[0] = (fin ? 128 : 0) | (packed ? 64 : 0) | op;
  if (n < 126) f[1] = n; else if (n < 65536) { f[1] = 126; f[2] = n >> 8; f[3] = n; } else { f[1] = 127; f.writeUInt32BE(Math.floor(n / 4294967296), 2); f.writeUInt32BE(n >>> 0, 6); }
  f.set(b, h);
  if (masked) { const k = key4(); f[1] |= 128; f.set(k, at); N.mask(f.subarray(h), k); }
  return f;
};
// Takes frames apart, in whatever pieces they come. It asks `o` for the limits and tells it what is wrong; o.take() gets each message and control frame.
class Reader {
  constructor(o, masked) { this.o = o; this.masked = masked; this.parts = []; this.have = 0; this.need = 2; this.head = null; this.dead = false; this.list = null; this.size = 0; this.op = 0; this.packed = false; this.open = false; }
  get(n) {
    let b = this.parts[0];
    if (b.length < n) { b = Buffer.concat(this.parts, this.have); this.parts = [b]; }
    if (b.length === n) this.parts.shift(); else this.parts[0] = b.subarray(n);
    this.have -= n;
    return b.subarray(0, n);
  }
  drop() { this.dead = true; this.parts = []; this.have = 0; this.list = null; }
  push(d) {
    if (this.dead || !d.length) return;
    const lent = this.parts.length;
    this.parts.push(d); this.have += d.length;
    while (!this.dead && this.have >= this.need) this.step();
    // what stays is a copy: the socket uses its room again
    for (let i = this.parts.length - 1; i >= 0 && !this.dead; i--) { const p = this.parts[i]; if (p.buffer === d.buffer) this.parts[i] = Buffer.from(p); else if (i < lent) break; }
  }
  step() {
    const h = this.head;
    if (!h) {
      const b = this.get(2), x = { op: b[0] & 15, fin: b[0] > 127, rsv: b[0] >> 4 & 7, mask: b[1] > 127, n: b[1] & 127, key: null, sized: false };
      if (!this.o.judge(x, this)) return;
      this.head = x;
      x.long = x.n > 125;
      this.need = x.n === 126 ? 2 : x.n === 127 ? 8 : 0;
      if (this.have < this.need) return;
    }
    const x = this.head;
    if (!x.sized) {
      if (this.need) { const b = this.get(this.need); x.n = this.need === 2 ? b[0] << 8 | b[1] : b.readUInt32BE(0) * 4294967296 + b.readUInt32BE(4); }
      if (x.op < 8 && !this.o.fits(x.n, this.size + x.n)) return;
      x.sized = true;
      this.need = this.masked ? 4 : x.n;
      if (this.have < this.need) return;
    }
    if (this.masked && !x.key) { x.key = Uint8Array.from(this.get(4)); this.need = x.n; if (this.have < x.n) return; }
    const b = x.n ? Buffer.from(this.get(x.n)) : Buffer.alloc(0);
    this.head = null; this.need = 2;
    if (x.key) N.mask(b, x.key);
    if (x.op > 7) { this.o.take(x.op, b, false); return; }
    if (x.op) { this.op = x.op; this.packed = (x.rsv & 4) !== 0; }
    if (!x.fin) { this.open = true; (this.list ??= []).push(b); this.size += b.length; return; }
    const l = this.list;
    this.open = false; this.list = null; this.size = 0;
    if (l) l.push(b);
    this.o.take(this.op, l ? Buffer.concat(l) : b, this.packed);
  }
}

// ---- permessage-deflate
const room = new Float64Array(2), TAIL = new Uint8Array([0, 0, 255, 255]);
class Packer {
  constructor(bits, mem, fresh) { this.h = Z.open(1, 0, Math.max(9, bits), 6, mem, 0); this.fresh = fresh; }
  run(b) {
    const out = [];
    for (let at = 0; ;) {
      const o = Buffer.allocUnsafe(Math.max(256, b.length - at + 64));
      if (Z.step(this.h, 2, b, at, b.length - at, o, 0, o.length, room) < 0 && !out.length && room[0] === o.length) return null;
      out.push(o.subarray(0, o.length - room[0]));
      at = b.length - room[1];
      if (room[0]) break;
    }
    const r = out.length === 1 ? out[0] : Buffer.concat(out);
    if (this.fresh) Z.reset(this.h);
    return r.length < 4 ? null : r.subarray(0, r.length - 4);
  }
  free() { if (this.h) { Z.free(this.h); this.h = 0; } }
}
class Unpacker {
  constructor(bits, fresh) { this.h = Z.open(0, 0, Math.max(8, bits), 0, 0, 0); this.fresh = fresh; }
  // the message, null when it is damaged, false when it is longer than MAX
  run(b, max) {
    const out = [];
    let n = 0, end = false;
    for (const d of [b, TAIL]) for (let at = 0; !end;) {
      const o = Buffer.allocUnsafe(Math.min(Math.max(1024, (d.length - at) * 4), max - n + 1)), rc = Z.step(this.h, 2, d, at, d.length - at, o, 0, o.length, room), got = o.length - room[0];
      n += got;
      if (n > max) return this.again(false);
      if (got) out.push(o.subarray(0, got));
      at = d.length - room[1];
      if (rc === 1) end = true; else if (rc < 0 && rc !== -5 || rc === 2) return this.again(null);
      if (room[0]) break;
    }
    if (end || this.fresh) Z.reset(this.h);
    return out.length === 1 ? out[0] : Buffer.concat(out);
  }
  again(v) { Z.reset(this.h); return v; }
  free() { if (this.h) { Z.free(this.h); this.h = 0; } }
}
const bitsOf = s => { const m = /^(?:"(\d|1\d)"|(\d|1\d))$/.exec(s), n = m ? +(m[1] ?? m[2]) : 0; return n >= 8 && n <= 15 ? n : 0; };
// what a server answers to the offers of a client, and what then holds: [server bits, client bits, server forgets, client forgets]
const settle = (offers, mine, theirs) => {
  next: for (const o of offers.split(",")) {
    const [name, ...l] = o.split(";").map(x => x.trim()), g = {};
    if (name !== "permessage-deflate") continue;
    for (const p of l) {
      const i = p.indexOf("="), k = i < 0 ? p : p.slice(0, i).trim(), v = i < 0 ? U : p.slice(i + 1).trim();
      if (k in g) continue next;
      if (k === "server_no_context_takeover" || k === "client_no_context_takeover") { if (v !== U) continue next; g[k] = true; } else if (k === "server_max_window_bits" || k === "client_max_window_bits") { const n = v === U ? k[0] === "c" ? 15 : 0 : bitsOf(v); if (!n) continue next; g[k] = n; } else continue next;
    }
    let s = g.server_no_context_takeover ? 0 : mine, c = g.client_no_context_takeover ? 0 : theirs;
    if (g.server_max_window_bits) { if (!s && g.server_max_window_bits < 15) continue; s = Math.min(s, g.server_max_window_bits); }
    if (g.client_max_window_bits) c = Math.min(c, g.client_max_window_bits); else if (c < 15) c = 0;
    let r = "permessage-deflate";
    if (!c) r += "; client_no_context_takeover"; else if (c < 15) r += "; client_max_window_bits=" + c;
    if (!s) r += "; server_no_context_takeover";
    if (g.server_max_window_bits || s && s < 15) r += "; server_max_window_bits=" + (s || 15);
    return [r, [s || 15, c || 15, !s, !c]];
  }
  return null;
};
const oldSafari = ua => { const m = / Version\/15\.([0-3])(?:\.\d+)? /.exec(ua); return m !== null; };

// ---- what is sent, as bytes
const blobBytes = (v, name) => { if (typeof v.exists === "function") throw new Error(name + " cannot send a file- or S3-backed Blob synchronously; await blob.bytes() first"); return N.bytesOf(v[N.stored]()); };
const isBlob = v => v instanceof G.Blob;
const isBytes = v => ArrayBuffer.isView(v) || v instanceof ArrayBuffer || v instanceof SharedArrayBuffer;

// ---- the server
const SIZES = ["disable", "shared", "dedicated", "3KB", "4KB", "8KB", "16KB", "32KB", "64KB", "128KB", "256KB"];
const PACK = [null, [0, 8], [15, 8], [9, 1], [9, 2], [10, 3], [11, 4], [12, 5], [13, 6], [14, 7], [15, 8]], UNPACK = [null, 0, 15, 11, 12, 13, 14, 15, 15, 15, 15];
const settings = o => {
  if (o === null || typeof o !== "object") throw invalid("Expected websocket to be an object");
  const w = { max: MB16, idle: 120, pack: null, unpack: null, limit: MB16, pings: true, strict: false, self: false };
  for (const k of ["error", "message", "open", "close", "drain", "ping", "pong"]) { const f = o[k]; if (!f) continue; if (typeof f !== "function") throw invalid("websocket expects a function for the '" + k + "' option"); w[k] = f; }
  const d = o.perMessageDeflate;
  if (d === true) { w.pack = PACK[1]; w.unpack = 0; } else if (d !== U && d !== null && d !== false) {
    if (typeof d !== "object" && typeof d !== "function") throw invalid("websocket expects perMessageDeflate to be a boolean or an object");
    const one = k => { const v = d[k]; if (!v && v !== false) return U; if (typeof v === "boolean") return +v; const i = typeof v === "string" ? SIZES.indexOf(v) : -1; if (i < 0) throw invalid("websocket expects a valid " + k + " option, either \"disable\" \"shared\" \"dedicated\" \"3KB\" \"4KB\" \"8KB\" \"16KB\" \"32KB\" \"64KB\" \"128KB\" or \"256KB\""); return i; };
    const c = one("compress"), u = one("decompress");
    if (c || u) { w.pack = PACK[c ?? 1]; w.unpack = UNPACK[u || 1]; }
  }
  const whole = k => { const v = o[k]; if (v === U || v === null) return U; if (!Number.isInteger(v)) throw invalid("websocket expects " + k + " to be an integer"); return v; }, flag = k => { const v = o[k]; if (v === U || v === null) return U; if (typeof v !== "boolean") throw invalid("websocket expects " + k + " to be a boolean"); return v; };
  let n = whole("maxPayloadLength");
  if (n !== U) w.max = n >>> 0;
  n = whole("idleTimeout");
  if (n !== U) { n = Math.max(0, n); if (n > 960) throw invalid("websocket expects idleTimeout to be 960 or less"); w.idle = n ? Math.max(8, n) : 0; }
  n = whole("backpressureLimit");
  if (n !== U) w.limit = n >>> 0;
  w.strict = flag("closeOnBackpressureLimit") ?? false;
  w.pings = flag("sendPings") ?? true;
  w.self = flag("publishToSelf") ?? false;
  w.answer = w.idle < 16 ? 4 : w.idle < 32 ? 8 : 16;
  w.rest = w.idle && w.pings ? w.idle - w.answer : w.idle;
  return w;
};
const FAULTS = {
  mask: [1002, "Received an incorrectly masked frame"], rsv1: [1002, "Received unexpected RSV1 bit"], rsv: [1002, "Received unexpected RSV2 or RSV3 bit"], op: [1002, "Received invalid opcode"],
  cont: [1002, "Received continuation frame outside a fragmented message"], inside: [1002, "Received new message inside a fragmented message"], part: [1002, "Received fragmented control frame"], big: [1002, "Received too big control frame"],
  close: [1002, "Received invalid close payload"], code: [1002, "Received invalid close code"], text: [1007, "Received invalid UTF-8"], zip: [1007, "Received invalid compressed data"], long: [1009, "Received too big message"],
};
const uncaught = (f, a, e) => { if (f) { try { f.call(U, e, ...a); } catch (x) { N.throwOut(x); } } else N.throwOut(e); };
let shared, sharedIn;    // for all connections that forget what was before
// The server's side of one connection. HUB: the sockets of the server by topic, and its settings (hub.ws), which a reload changes.
class Peer {
  constructor(hub, sock, x, deflate) {
    this.hub = hub; this.sock = sock; this.x = x; this.me = null; this.kind = "nodebuffer"; this.closed_ = false;
    this.queue = []; this.left = 0; this.held = null; this.heldSize = 0; this.corked = false;
    this.topics = null; this.ending = false; this.said = false; this.pinged = false; this.drains = false; this.paused = false; this.gone = false; this.last = 0; this.early = null;
    this.zip = deflate; this.packer = this.unpacker = null;
    this.reader = new Reader(this, true);
    const w = hub.ws;
    if (deflate && w.pack && w.pack[0] && !deflate[2]) this.packer = new Packer(deflate[0], w.pack[1], false);
    if (deflate && !deflate[3]) this.unpacker = new Unpacker(deflate[1], false);
  }
  // ---- what goes out
  cork(f, self, ...a) { if (this.corked) return f.apply(self, a); this.corked = true; try { return f.apply(self, a); } finally { this.corked = false; this.uncork(); } }
  uncork() { const h = this.held; if (!h) return; this.held = null; this.heldSize = 0; this.now(h.length === 1 ? h[0] : Buffer.concat(h)); }
  now(b) {
    if (this.gone) return false;
    if (this.queue.length) { this.queue.push(b); this.left += b.length; return true; }
    const n = this.sock.write(b);
    if (n < 0 || n >= b.length) return false;
    this.queue.push(n ? b.subarray(n) : b); this.left += b.length - n;
    return true;
  }
  put(b) {
    if (this.corked && !this.queue.length && this.heldSize + b.length <= 16384) { (this.held ??= []).push(b); this.heldSize += b.length; return false; }
    this.uncork();
    return this.now(b);
  }
  full() { const w = this.hub.ws, yes = w.limit !== 0 && this.left > w.limit; if (yes && w.strict) this.sock.close(); return yes; }
  // -1 when something waits, 0 when it was dropped, 1 when it has gone
  send(op, b, fin, packs, made) {
    if (this.full()) return 0;
    let f = null;
    if (packs && fin && b.length && op < 8 && this.zip && this.hub.ws.pack) {
      if (this.packer) { const z = this.packer.run(b); if (z) f = frame(op, z, true, true, false); } else if (made?.small) f = made.small; else { const z = (shared ??= new Packer(15, 8, true)).run(b); if (z) { f = frame(op, z, true, true, false); if (made) made.small = f; } }
    }
    if (!f) { f = made?.plain ?? frame(op, b, fin, false, false); if (made) made.plain = f; }
    if (this.put(f)) { this.drains = true; return -1; }
    this.last = N.mono();
    return 1;
  }
  flush() {
    const before = this.left;
    while (this.queue.length) {
      const b = this.queue[0], n = this.sock.write(b);
      if (n < 0) { this.queue = []; this.left = 0; break; }
      this.left -= n;
      if (n < b.length) { this.queue[0] = b.subarray(n); break; }
      this.queue.shift();
    }
    this.last = N.mono();
    if (this.ending) { if (!this.left) this.sock.shutdown(); return; }
    if (before > this.left || !before && this.drains) { this.drains = this.left !== 0; this.tell("drain"); }
  }
  // ---- what comes in
  read(d) {
    if (this.ending || this.gone) return;
    if (this.early) { const e = this.early; this.early = null; this.read(e); if (this.ending || this.gone) return; }
    if (this.pinged) { this.pinged = false; if (!this.paused) this.sock.timeout(this.hub.ws.rest); }
    this.cork(this.reader.push, this.reader, d);
  }
  judge(h) {
    const c = h.op > 7, r = this.reader;
    const k = !h.mask ? "mask" : h.rsv & 4 && !(this.zip && (h.op === TEXT || h.op === BIN)) ? "rsv1" : h.rsv & 3 ? "rsv" : c && !h.fin ? "part" : c && h.n > 125 ? "big" : h.op > 10 || h.op > 2 && h.op < 8 ? "op" : h.op === CONT && !r.open ? "cont" : h.op && !c && r.open ? "inside" : null;
    if (k) this.fail(k);
    return !k;
  }
  fits(n, all) { if (all <= this.hub.ws.max) return true; this.fail("long"); return false; }
  take(op, b, packed) {
    if (op === CLOSE) {
      if (!b.length) return this.conclude(1005, "");
      if (b.length === 1) return this.fail("close");
      const c = b.readUInt16BE(0), t = textOf(b.subarray(2));
      if (!goodCode(c)) return this.fail("code");
      if (t[2]) return this.fail("text");
      return this.conclude(c, t[0]);
    }
    if (op === PING) { if (!this.said && this.left <= MB16) this.send(PONG, b, true, false); this.tell("ping", this.bytes(b)); return; }
    if (op === PONG) { this.tell("pong", this.bytes(b)); return; }
    if (packed) {
      const r = (this.unpacker ?? (sharedIn ??= new Unpacker(15, true))).run(b, this.hub.ws.max);
      if (!r) return this.fail(r === null ? "zip" : "long");
      b = r;
    }
    let v = b;
    if (op === TEXT) { const t = textOf(b); if (t[2]) return this.fail("text"); v = t[0]; } else v = this.bytes(b);
    const f = this.hub.ws.message;
    if (!f) return;
    try { f.call(U, this.me, v); } catch (e) { uncaught(this.hub.ws.error, [this.me], e); }
    if (this.ending || this.gone) this.reader.drop();
  }
  bytes(b) { const k = this.kind; return k === "nodebuffer" ? b : k === "uint8array" ? new Uint8Array(b) : k === "arraybuffer" ? new Uint8Array(b).buffer : new G.Blob([b]); }
  tell(k, ...a) { const f = this.hub.ws[k]; if (!f || this.closed_ && k === "drain") return; try { this.cork(f, U, this.me, ...a); } catch (e) { uncaught(this.hub.ws.error, [this.me], e); } }
  // ---- the end
  sayClose(code, why) {
    if (!this.said) {
      this.said = true;
      this.hub.leave(this);
      let b = NONE;
      if (code !== 0 && code !== 1005 && code !== 1006) { const t = Buffer.from(why).subarray(0, 123); b = Buffer.allocUnsafe(2 + t.length); b.writeUInt16BE(code & 65535, 0); b.set(t, 2); }
      this.put(frame(CLOSE, b, true, false, false));
    }
    this.uncork();
  }
  shut(code, why) {
    if (this.ending) return false;
    this.ending = true;
    this.sayClose(code, why);
    this.reader.drop();
    if (!this.left) this.sock.shutdown();
    this.sock.timeout(this.hub.ws.answer);
    this.sock.resume();
    return true;
  }
  conclude(code, why) { if (this.shut(code, why)) this.over(code, why); }
  fail(k) { const [code, why] = FAULTS[k]; if (this.shut(code, why)) this.over(1006, why); }
  over(code, why) {
    const first = !this.closed_;
    this.closed_ = true;
    const e = this.x;
    if (e) { e.gone = true; e.ac?.abort(new DOMException("The connection was closed.", "AbortError")); this.x = null; }
    const f = this.hub.ws.close;
    if (f) try { f.call(U, this.me, code, why); } catch (x) { uncaught(this.hub.ws.error, [this.me], x); }
    if (first) this.hub.fewer(this);
  }
  cut() { if (this.ending) return; this.hub.leave(this); this.uncork(); this.sock.terminate(); }
  behind(b) { this.early = b; setImmediate(() => { if (!this.paused) this.read(NONE); }); }
  ended() { if (this.paused && this.early && !this.gone) { this.fin = true; return; } if (this.early) this.read(NONE); this.held = null; this.sock.close(); }    // what came before the end of a paused one is told later
  timedOut() {
    const w = this.hub.ws, rest = w.rest - (N.mono() - this.last) / 1000;
    if (!this.ending && !this.pinged && rest > 0.05) { this.sock.timeout(rest); return; }
    if (w.pings && !this.ending && !this.pinged) { this.pinged = true; this.sock.timeout(w.answer); this.now(Buffer.from([137, 0])); } else { this.why = "WebSocket timed out from inactivity"; this.sock.terminate(); }
  }
  closed() {
    if (this.gone) return;
    this.gone = true;
    this.hub.leave(this);
    if (!this.ending) { this.ending = true; this.over(1006, this.why ?? ""); }
    this.queue = []; this.left = 0; this.held = null; this.reader.drop();
    this.packer?.free(); this.unpacker?.free(); this.packer = this.unpacker = null;
    this.hub.bare(this);
  }
  pause() { if (this.gone || this.ending || this.paused) return; this.paused = true; this.sock.pause(); this.sock.timeout(0); }
  resume() { if (!this.paused || this.gone) return; this.paused = false; this.sock.resume(); this.sock.timeout(this.hub.ws.rest); if (this.early) setImmediate(() => { if (this.paused) return; this.read(NONE); if (this.fin) this.ended(); }); }
}
// the sockets of a server, by topic
class Hub {
  constructor(ws, calm) { N.exits.push(() => { for (const p of this.peers) { p.corked = false; p.uncork(); } });    // what was said before process.exit() goes out
    this.ws = ws; this.topics = new Map; this.peers = new Set; this.count = 0; this.calm = calm; }
  join(p, t) { let l = this.topics.get(t); if (!l) this.topics.set(t, l = new Set); l.add(p); (p.topics ??= new Set).add(t); }
  part(p, t) { if (!p.topics?.delete(t)) return false; const l = this.topics.get(t); l.delete(p); if (!l.size) this.topics.delete(t); return true; }
  leave(p) { if (p.topics) for (const t of [...p.topics]) this.part(p, t); p.topics = null; }
  fewer() { this.count--; }
  bare(p) { this.peers.delete(p); this.calm(); }
  publish(t, op, b, packs, from) {
    const l = this.topics.get(t);
    let worst = 2;
    if (!l) return 0;
    const made = {};
    for (const p of [...l].reverse()) if (p !== from) { const k = p.send(op, b, true, packs, made); worst = Math.min(worst, k === 1 ? 2 : k === -1 ? 1 : 0); }
    return worst === 2 ? l.size > (from && l.has(from) ? 1 : 0) ? 1 : 0 : worst === 1 ? -1 : 0;
  }
  // ends all; the answer is how many there were
  end() { for (const p of [...this.peers]) { if (!p.ending) p.conclude(1001, "Server closed"); if (p.left) p.sock.terminate(); else p.sock.close(); } }
}
const KEYED = Symbol("made here");
const message = (v, name, want) => {
  if (v === U || v === null) { if (want === "control") return [BIN, NONE]; if (want === "any") throw new Error(name + " requires a non-empty message"); }
  if (want !== "text") { if (isBytes(v)) return [BIN, N.bytesOf(v)]; if (isBlob(v)) return [BIN, blobBytes(v, name)]; }
  const e = want === "any" || want === "loose" || (want === "text" || want === "control") && typeof v === "string" ? null : want === "text" ? "a string" : want === "binary" ? "a Blob or BufferSource" : "a string, Blob, or BufferSource";
  if (e) throw new Error(name + " expects " + e);
  return [TEXT, Buffer.from(String(v))];
};
const topic = (v, name, loose) => { if (v instanceof String) v = String(v); if (typeof v !== "string") throw N.codeError("ERR_INVALID_ARG_TYPE", "topic", "string", v); if (!v && !loose) throw new Error(name + " requires a non-empty topic name"); return v; };
const packs = (v, name) => { if (v === U) return false; if (typeof v !== "boolean") throw new Error(name + " expects compress to be a boolean"); return v; };
const told = (k, n) => k === 1 ? n : k;
const sends = (w, v, c, name, want) => { const p = w[S]; if (p.closed_) return 0; const z = packs(c, name), [op, b] = message(v, name, want); return p.closed_ ? 0 : told(p.send(op, b, true, z), b.length); };
const controls = (w, v, name, op) => { const p = w[S]; if (p.closed_) return 0; const b = message(v, name, "control")[1]; if (b.length > 125) throw new RangeError("The data size must not be greater than 125 bytes. Received " + b.length + " bytes."); return p.closed_ ? 0 : told(p.send(op, b, true, false), b.length); };
const publishes = (w, t, v, c, name, want) => { const p = w[S]; t = topic(t, name, want === "text"); const z = packs(c, name), [op, b] = message(v, name, want); if (!t || p.hub.stopped) return 0; return told(p.hub.publish(t, op, b, z, p.hub.ws.self || p.closed_ ? null : p), b.length); };
class ServerWebSocket {
  constructor(k, p, data) { if (k !== KEYED) throw new Error("Cannot construct ServerWebSocket"); N.define(this, S, { value: p }); p.data = data; p.me = this; }
  get binaryType() { return this[S].kind; }
  set binaryType(v) { if (!["nodebuffer", "arraybuffer", "uint8array", "blob"].includes(v)) throw invalid("binaryType must be either \"nodebuffer\", \"arraybuffer\", \"uint8array\", or \"blob\""); this[S].kind = v; }
  get bufferedAmount() { return this[S].left; }
  close(code, reason) {
    const p = this[S];
    if (p.closed_) return;
    if (code === U) code = 1000; else if (typeof code !== "number") throw invalid("close requires a numeric code or undefined");
    let t = reason === U ? "" : String(reason);
    if (Buffer.byteLength(t) > 123) { const b = Buffer.from(t); let n = 123; while (n && (b[n] & 192) === 128) n--; t = b.subarray(0, n).toString(); }
    if (p.closed_) return;
    p.closed_ = true;
    p.conclude(code | 0, t);
    p.hub.fewer(p);
  }
  cork(f) { const p = this[S]; if (typeof f !== "function") throw N.codeError("ERR_INVALID_ARG_TYPE", "callback", "function", f); return p.closed_ ? f.call(this, this) : p.cork(f, this, this); }
  get data() { return this[S].data; } set data(v) { this[S].data = v; }
  isSubscribed(t) { const p = this[S]; if (p.closed_) return false; t = topic(t, "isSubscribed"); return !p.closed_ && !!p.topics?.has(t); }
  getBufferedAmount() { return this[S].left; }
  ping(v) { return controls(this, v, "ping", PING); }
  pong(v) { return controls(this, v, "pong", PONG); }
  publish(t, v, c) { return publishes(this, t, v, c, "publish", "any"); }
  publishBinary(t, v, c) { return publishes(this, t, v, c, "publishBinary", "binary"); }
  publishText(t, v, c) { return publishes(this, t, v, c, "publishText", "text"); }
  get readyState() { return this[S].closed_ ? 3 : 1; }
  get remoteAddress() { const p = this[S]; return p.closed_ ? U : p.sock.remoteAddress; }
  send(v, c) { return sends(this, v, c, "send", "any"); }
  sendBinary(v, c) { return sends(this, v, c, "sendBinary", "binary"); }
  sendText(v, c) { return sends(this, v, c, "sendText", "text"); }
  subscribe(t) { const p = this[S]; if (p.closed_) return false; t = topic(t, "subscribe"); if (p.closed_) return false; p.hub.join(p, t); return true; }
  get subscriptions() { const p = this[S]; return p.closed_ ? [] : [...p.topics ?? []]; }
  terminate() { const p = this[S]; if (p.closed_) return; p.closed_ = true; p.cut(); p.hub.fewer(p); }
  pause() { this[S].pause(); }
  resume() { this[S].resume(); }
  get isPaused() { return this[S].paused; }
  unsubscribe(t) { const p = this[S]; if (p.closed_) return false; t = topic(t, "unsubscribe"); return !p.closed_ && p.hub.part(p, t); }
}
for (const k of Reflect.ownKeys(ServerWebSocket.prototype)) if (k !== "constructor") { const d = O.getOwnPropertyDescriptor(ServerWebSocket.prototype, k); d.enumerable = true; N.define(ServerWebSocket.prototype, k, d); }
N.define(ServerWebSocket.prototype, Symbol.toStringTag, { value: "ServerWebSocket", configurable: true });
N.shown?.add(ServerWebSocket);
const OWN = new Set(["upgrade", "connection", "sec-websocket-accept", "sec-websocket-key", "sec-websocket-version", "sec-websocket-protocol", "sec-websocket-extensions", "content-length", "transfer-encoding"]);
// server.upgrade(): X is the exchange whose connection is taken over
const upgrade = (hub, x, o) => {
  const H = x.headers, key = H.get("sec-websocket-key") ?? "";
  if (!isToken(H.get("upgrade") ?? "", "websocket") || !/^[A-Za-z0-9+/]{22}==$/.test(key)) return false;
  if (H.get("sec-websocket-version") !== "13") { x.taken = true; x.keep = false; x.c.send("HTTP/1.1 426 Upgrade Required\r\nSec-WebSocket-Version: 13\r\n" + "Date: " + N.httpDate() + "\r\nConnection: close\r\n\r\n"); x.finish(); return false; }
  let data, more = null, want = H.get("sec-websocket-protocol") ?? "";
  if (o !== U && o !== null) {
    if (typeof o !== "object" && typeof o !== "function") throw invalid("upgrade options must be an object");
    data = o.data;
    const h = o.headers;
    if (h !== U && h !== null) { if (typeof h !== "object" && typeof h !== "function") throw invalid("upgrade options.headers must be a Headers or an object"); more = h instanceof Headers ? h : new Headers(h); want = more.get("sec-websocket-protocol") ?? want; }
  }
  if (x.c.gone || x.state || x.taken) return false;
  let s = "HTTP/1.1 101 Switching Protocols\r\n";
  if (more) for (const [k, v, as] of N.headerList(more)) if (!OWN.has(k)) s += (k === "set-cookie" ? k : as ?? N.spelled(k)) + ": " + v + "\r\n";
  if (x.route) for (const v of N.cookies().lines(x.route)) s += "Set-Cookie: " + v + "\r\n";
  s += "Upgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + acceptOf(key) + "\r\n";
  if (want) s += "Sec-WebSocket-Protocol: " + want.split(",")[0] + "\r\n";
  const old = oldSafari(H.get("user-agent") ?? "");
  if (old && H.has("sec-websocket-extensions")) H.set("sec-websocket-extensions", "");    // as Bun, which hides the offer
  const w = hub.ws, d = (w.pack || w.unpack !== null) && !old ? settle(H.get("sec-websocket-extensions") ?? "", w.pack ? w.pack[0] : 0, w.unpack) : null;
  if (d) s += "Sec-WebSocket-Extensions: " + d[0] + "\r\n";
  s += "Date: " + N.httpDate() + "\r\n";
  const head = Buffer.from(s + "\r\n", "latin1"), sock = x.c.sock;
  // an answer too long to wait is written before the connection changes hands
  let sent = 0;
  if (head.length > 131072) { sent = sock.write(head); if (sent < 0 || x.c.gone) return false; }
  const early = x.c.leave(x), p = new Peer(hub, sock, x, d?.[1]);
  new ServerWebSocket(KEYED, p, data);
  sock.data = p;
  if (hub.idle) sock.unref();
  hub.peers.add(p); hub.count++;
  p.last = N.mono();
  p.early = early;
  sock.resume();
  sock.timeout(w.rest);
  p.cork(() => {
    if (sent < head.length) p.put(head.subarray(sent));
    const f = w.open;
    if (!f) return;
    try { f.call(U, p.me); } catch (e) {
      const first = !p.closed_;
      if (first) { p.closed_ = true; p.cut(); }
      uncaught(w.error, [p.me], e);
      if (first) hub.fewer(p);
    }
  });
  if (early) setImmediate(() => { if (!p.paused) p.read(NONE); });
  return true;
};
const publish = (hub, a) => {
  const [t, v, c] = a;
  if (t === U || t === null) throw invalid("server.publish() expects a topic string as its first argument");
  const name = String(t);
  if (a.length < 2) throw invalid("server.publish() expects a message as its second argument");
  const [op, b] = message(v, "publish", "loose");
  if (!hub) return 0;
  if (!name) throw new Error("publish requires a topic string");
  return hub.stopped ? 0 : told(hub.publish(name, op, b, c === U || !!c, null), b.length);
};

// ---- the client
const CODES = {
  cancel: ["Connection cancelled"], response: ["Invalid response", "HPE_INVALID_CONSTANT"], status: ["Expected 101 status code"], noUpgrade: ["Missing upgrade header"], noConnection: ["Missing connection header"], noAccept: ["Missing websocket accept header"],
  upgrade: ["Invalid upgrade header"], connection: ["Invalid connection header"], version: ["Invalid websocket version"], accept: ["Mismatch websocket accept header"], noProtocol: ["Missing client protocol"], protocol: ["Mismatch client protocol"],
  timeout: ["Timeout"], write: ["Failed to write"], connect: ["Failed to connect"], ended: ["Connection ended", "ECONNRESET"], part: ["Protocol error - control frame is fragmented", "WS_ERR_EXPECTED_FIN", 1002], control: ["Protocol error - invalid control frame", "WS_ERR_INVALID_CONTROL_PAYLOAD_LENGTH", 1002],
  zip: ["Invalid compressed data", "Z_DATA_ERROR", 1007], masked: ["Protocol error - unexpected mask from server", "WS_ERR_UNEXPECTED_MASK", 1002], frame: ["Protocol error - unsupported control frame", "WS_ERR_INVALID_OPCODE", 1002], op: ["Protocol error - unexpected opcode", "WS_ERR_INVALID_OPCODE", 1002],
  text: ["Server sent invalid UTF8", "WS_ERR_INVALID_UTF8", 1007], tls: ["TLS handshake failed"], big: ["Message too big", "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH", 1009], proxy: ["Proxy connection failed"], proxyAuth: ["Proxy authentication required"], tunnel: ["Proxy tunnel failed"],
  rsv1: ["Protocol error - RSV1 must be clear", "WS_ERR_UNEXPECTED_RSV_1", 1002], code: ["Protocol error - invalid close code", "WS_ERR_INVALID_CLOSE_CODE", 1002], rsv: ["Protocol error - RSV2 and RSV3 must be clear", "WS_ERR_UNEXPECTED_RSV_2_3", 1002], extension: ["Unsupported websocket extension"], head: ["Response headers too large"],
  unmasked: ["Protocol error - expected mask from client", "WS_ERR_EXPECTED_MASK", 1002], length: ["Payload length over 2^53 - 1", "WS_ERR_UNSUPPORTED_DATA_PAYLOAD_LENGTH", 1009],
};
const short = s => s.length <= 1024 ? s : s.slice(0, 511) + "..." + s.slice(-510);
const syntax = m => new SyntaxError(m), bare = u => { if (!u.username && !u.password) return u.href; const v = new URL(u.href); v.username = v.password = ""; return v.href; };
const hostOf = h => h.replace(/^\[|\]$/g, "");
// the connection of an open socket: what is read from it, sent to it and said about its end. W: the socket's state; out: the way to the peer
class Talk {
  constructor(w, out, o, deflate) {
    this.w = w; this.out = out; this.o = o; this.reader = new Reader(this, o.server); this.said = false; this.heard = null; this.fin = false; this.over = false;
    this.packer = this.unpacker = null;
    if (deflate) { const [s, c, sf, cf] = deflate, mine = o.server ? [s, sf] : [c, cf], yours = o.server ? [c, cf] : [s, sf]; this.packer = new Packer(mine[0], 8, mine[1]); this.unpacker = new Unpacker(yours[0], yours[1]); }
  }
  get left() { return this.out.left(); }
  sendable() { return !this.said && !this.over && this.out.open(); }
  send(op, b, fin, packs) {
    if (!this.sendable()) return;
    if (this.packer && op < 8 && (packs === true || packs === U && b.length >= 860)) { const z = this.packer.run(b) ?? NONE; this.out.put(frame(op, z, fin, true, !this.o.server)); } else this.out.put(frame(op, b, fin, false, !this.o.server));
  }
  sayClose(b) {
    if (!this.sendable()) return;
    this.said = true;
    if (!this.o.ws) { this.out.resume(); this.wait(); }
    this.out.put(frame(CLOSE, b, true, false, !this.o.server));
  }
  wait() { clearTimeout(this.timer); const n = process.env.BUN_CONFIG_WS_CLOSE_TIMEOUT; this.timer = setTimeout(() => this.finish(), (n ? +n || 0 : 30) * 1000 || 2147483647); this.timer.unref(); }
  finIfDone() { if (this.fin || !this.said || this.over || this.left || !this.reader.dead) return; this.fin = true; this.out.fin(); }
  drained() { if (this.over) return; if (this.said && !this.o.ws) this.wait(); if (this.left) return; if (this.o.ws) this.w.drained(); this.finIfDone(); }
  judge(h) {
    const c = h.op > 7, r = this.reader, s = this.o.server;
    const k = h.rsv & 3 ? "rsv" : h.mask !== s ? s ? "unmasked" : "masked" : h.op > 10 || h.op > 2 && !c ? "frame" : h.op === CONT && !r.open || (h.op === TEXT || h.op === BIN) && r.open ? "op" : c && !h.fin ? "part" : h.rsv & 4 && (!this.packer || h.op !== TEXT && h.op !== BIN) ? "rsv1" : c && (h.n > 125 || h.op === CLOSE && h.n === 1) ? "control" : null;
    if (k) this.fail(k, k === "frame" || k === "op" ? "" + h.op : k === "control" ? "" + h.n : "");
    return !k;
  }
  fits(n, all) { if (n > Number.MAX_SAFE_INTEGER) this.fail("length"); else if (this.o.max && all > this.o.max) this.fail("big"); else return true; return false; }
  take(op, b, packed) {
    if (op === CLOSE) {
      let got = [1005, ""];
      if (b.length) { const c = b.readUInt16BE(0), t = textOf(b.subarray(2)); if (!goodCode(c)) return this.fail("code", "" + c); if (t[2] && !this.o.loose) return this.fail("text"); got = [c, t[0]]; }
      this.heard = got;
      this.reader.drop();
      this.sayClose(b);
      this.w.closing(...got);
      this.finIfDone();
      return;
    }
    if (op === PING && this.o.pong && this.left <= MB16) this.send(PONG, b, true);
    if (packed) { const r = this.unpacker.run(b, this.o.max || 2147483647); if (!r) return this.fail(r === null ? "zip" : "big"); b = r; }
    if (op === TEXT) { const t = this.o.ws && this.o.loose ? null : textOf(b); if (t?.[2]) return this.fail("text"); if (!this.o.ws) return this.w.text(t[0]); }
    this.w.frame(op, b);
  }
  read(d) { if (!this.over) this.reader.push(d); }
  fail(k, detail) {
    if (this.over) return;
    const c = CODES[k][2];
    if (!c) return this.finish([k, "", detail]);
    const b = Buffer.allocUnsafe(2);
    b.writeUInt16BE(c, 0);
    this.sayClose(b);
    if (!this.o.ws) return this.finish([k, "", detail]);
    this.reader.drop();
    this.w.erred(k, detail);
    this.finIfDone();
  }
  // the connection has ended, or is no longer wanted
  finish(failed) {
    if (this.over) return;
    this.over = true;
    clearTimeout(this.timer);
    const n = this.left, h = this.heard;
    this.reader.drop();
    this.packer?.free(); this.unpacker?.free();
    this.out.shut();
    if (failed) this.w.failed(...failed, n); else this.w.finished(h ? h[0] : 1006, h ? h[1] : "", h !== null && this.fin, n);
  }
}
// what comes before the first frame: a head of HTTP, and a body when there is no upgrade
class Heads {
  constructor(max, got, bad) { this.max = max; this.got = got; this.bad = bad; this.b = NONE; this.passed = 0; }
  push(d) {
    this.b = this.b.length ? Buffer.concat([this.b, d]) : Buffer.from(d);
    for (;;) {
      let i = this.b.indexOf("\r\n\r\n"), n = 4;
      if (i < 0) { const j = this.b.indexOf("\n\n"); if (j >= 0) { i = j; n = 2; } }
      if (i + n > this.max || i < 0 && this.b.length > this.max) return this.bad("head");
      const start = "HTTP/1.", t = this.b.toString("latin1", 0, i < 0 ? this.b.length : i);
      if (!start.startsWith(t.slice(0, 7)) || i >= 0 && !/^HTTP\/1\.[01] \d{3}(?: |\r?\n|$)/.test(t)) return this.bad("response");
      if (i < 0) return;
      const [first, ...l] = t.split(/\r?\n/), status = +first.slice(9, 12), raw = [];
      for (const x of l) { const c = x.indexOf(":"); if (c < 1 || !/^[!#$%&'*+\-.^_`|~\w]+$/.test(x.slice(0, c)) || /[\0\r]/.test(x)) return this.bad("response"); raw.push(x.slice(0, c), x.slice(c + 1).replace(/^[ \t]+|[ \t]+$/g, "")); }
      this.b = this.b.subarray(i + n);
      if (status < 200 && status !== 101) { if ((this.passed += i + n) > this.max) return this.bad("head"); continue; }
      const rest = this.b;
      this.b = NONE;
      return this.got(status, first.slice(13), raw, rest);
    }
  }
}
// a line to the peer as Talk uses it
const over = l => ({
  left: () => { let n = 0; for (const b of l.queue) n += b.length; if (l.outer) for (const b of l.outer.queue) n += b.length; return n + (N.unsent?.(l.sock) ?? 0); }, open: () => !l.gone && !l.finished, put: b => l.send(b), fin: () => { l.finished = true; l.sock.shutdown(); }, resume: () => l.resume(),
  shut: () => { l.job = null; l.queue = []; l.drop(); l.sock?.close(); l.base?.close(); },
});
const C = () => N.client();
const reply = s => {
  const [name, ...l] = s.split(";").map(x => x.replace(/^[ \t]+|[ \t]+$/g, ""));
  if (name !== "permessage-deflate") return null;
  const g = {};
  for (const p of l) { const i = p.indexOf("="), k = i < 0 ? p : p.slice(0, i), v = i < 0 ? U : bitsOf(p.slice(i + 1)); if (k in g || v === 0 || !(v === U ? ["server_no_context_takeover", "client_no_context_takeover"] : ["server_max_window_bits", "client_max_window_bits"]).includes(k)) return null; g[k] = v ?? true; }
  return [g.server_max_window_bits ?? 15, g.client_max_window_bits ?? 15, !!g.server_no_context_takeover, !!g.client_no_context_takeover];
};
const naming = d => "permessage-deflate" + (d[2] ? "; server_no_context_takeover" : "") + (d[3] ? "; client_no_context_takeover" : "") + (d[0] < 15 ? "; server_max_window_bits=" + d[0] : "") + (d[1] < 15 ? "; client_max_window_bits=" + d[1] : "");

// ---- the options
const there = (o, k) => { const v = o[k]; return v === null || v !== U && v === O.prototype[k] ? U : v; };    // what sits on Object.prototype does not count
const protocolsOf = v => v !== null && (typeof v === "object" || typeof v === "function") ? Array.from(v, String) : [String(v)];
const tlsOf = (t, name) => {
  const X = N.secure ?? N.load("secure")(N, G), check = there(t, "checkServerIdentity");
  const o = {};    // with what it inherits, from a class of the program too
  X.strict(t);
  for (let p = t; p && p !== O.prototype; p = O.getPrototypeOf(p)) for (const k of O.getOwnPropertyNames(p)) if (k !== "constructor" && k !== "ALPNProtocols" && !O.hasOwn(o, k)) o[k] = t[k];
  const s = X.settings(o, false);
  if (check !== U && typeof check !== "function") throw N.codeError("ERR_INVALID_ARG_TYPE", name, "function", check);
  return [s, check];
};
const fieldsOf = v => { let h = v; if (!(v instanceof Headers)) try { h = new Headers(v); } catch (e) { if (/has invalid value$/.test(e.message)) throw new TE("Type error"); throw e; } return N.headerList(h, true); };
const options = (v, whole) => {
  const r = { protocols: [], headers: [], tls: U, check: U, extensions: "permessage-deflate; client_max_window_bits", proxy: null };
  if (v === U) return r;
  const object = v !== null && (typeof v === "object" || typeof v === "function");
  if (!whole && (!object || v[Symbol.iterator] !== U && v[Symbol.iterator] !== null)) { r.protocols = protocolsOf(v); return r; }
  const h = there(v, "headers");
  if (h !== U) r.headers = fieldsOf(h);
  const p = there(v, "protocols") ?? there(v, "protocol");
  if (p !== U) r.protocols = protocolsOf(p);
  const t = there(v, "tls");
  if (t !== U && typeof t === "object") [r.tls, r.check] = tlsOf(t, "tls.checkServerIdentity");
  const d = v.perMessageDeflate;
  if (d !== U && !d) r.extensions = null;
  const q = there(v, "proxy");
  if (q !== U) {
    const x = { url: "", headers: null, tls: U, check: U };
    if (typeof q === "string") x.url = q; else if (q instanceof G.URL) x.url = q.href; else if (typeof q === "object") {
      const u = there(q, "url"), f = there(q, "headers"), s = there(q, "tls");
      if (u !== U) x.url = String(u);
      if (f !== U) x.headers = fieldsOf(f);
      if (s !== U && typeof s === "object") [x.tls, x.check] = tlsOf(s, "proxy.tls.checkServerIdentity"); else if (s === true) x.tls = (N.secure ?? N.load("secure")(N, G)).settings({}, false); else if (s) throw N.codeError("ERR_INVALID_ARG_TYPE", "proxy.tls", "object", s);
    }
    if (x.url) r.proxy = x;
  }
  return r;
};
const proxyOf = x => {
  let u;
  try { u = new URL(x.url); } catch { throw syntax("Invalid proxy URL: " + short(x.url)); }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw syntax("Unsupported proxy protocol \"" + u.protocol.slice(0, -1) + "\" (expected \"http\" or \"https\")");
  u.more = x.headers ?? [];
  return u;
};
const escaped = p => { let s = ""; for (let i = 0; i < p.length; i++) { if (s.length >= 1024) { s += "..."; break; } const c = p.charCodeAt(i); s += c === 92 ? "\\\\" : c > 31 && c < 127 ? p[i] : "\\u" + c.toString(16).toUpperCase().padStart(4, "0"); } return s; };
const target = (url, protocols, strict) => {
  let u;
  try { u = new URL(url); } catch { throw syntax("Invalid url for WebSocket " + short(url)); }
  if (u.protocol === "http:") u.protocol = "ws:"; else if (u.protocol === "https:") u.protocol = "wss:";
  const k = u.protocol.slice(0, -1), unix = k.endsWith("+unix");
  if (!["ws", "wss", "ws+unix", "wss+unix"].includes(k)) throw syntax("Wrong url scheme for WebSocket " + short(bare(u)));
  if (u.href.includes("#")) throw syntax("URL has fragment component " + short(bare(u)));
  if (strict) {
    for (const p of protocols) if (!/^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/.test(p)) throw syntax("Wrong protocol for WebSocket '" + escaped(p) + "'");
    const seen = new Set;
    for (const p of protocols) { const q = p.toLowerCase(); if (seen.has(q)) throw syntax("WebSocket protocols contain duplicates: '" + escaped(p) + "'"); seen.add(q); }
  }
  let path = u.pathname, sock = null;
  if (unix) { const i = path.indexOf(":"); sock = i < 0 ? path : path.slice(0, i); path = i < 0 ? "" : path.slice(i + 1); if (!sock) throw syntax("Invalid url for WebSocket " + short(bare(u)) + " (missing unix socket path)"); }
  const safe = k.startsWith("wss");
  return { u, safe, sock, path: (path[0] === "/" ? "" : "/") + path + u.search, host: u.hostname || (sock ? "localhost" : ""), port: +(u.port || (safe ? 443 : 80)), protocols: protocols.join(", ") };
};
const auth = u => u.username || u.password ? "Basic " + Buffer.from(loosely(u.username) + ":" + loosely(u.password), "latin1").toString("base64") : null;
const loosely = s => Buffer.from(s.replace(/%([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))), "latin1").toString("latin1");
const KEPT = new Set(["host", "connection", "upgrade", "sec-websocket-version", "sec-websocket-extensions", "sec-websocket-key", "sec-websocket-protocol"]);
const latin = s => s.replace(/[^\0-\xff]/g, "?");

const KINDS = ["blob", "arraybuffer", "nodebuffer"], EV = Symbol("handlers");
// the state behind a WebSocket
class State {
  constructor(me) { this.me = me; this.ctx = N.context(); this.at = 0; this.url = ""; this.origin = ""; this.shown = ""; this.protocol = ""; this.extensions = ""; this.kind = "nodebuffer"; this.lostBytes = 0; this.talk = null; this.paused = false; this.ref = true; this.line = null; this.o = null; this.owner = null; this.handlers = null; this.body = null; this.stream = false; }
  call(k, ...a) { const f = this.handlers?.[k]; if (typeof f !== "function" || !this.owner) return U; const was = N.context(); N.context(this.ctx); try { return f.apply(this.owner, a); } catch (e) { N.throwOut(e); return U; } finally { N.context(was); } }
  tell(e) { const was = N.context(); N.context(this.ctx); try { this.me.dispatchEvent(e); } finally { N.context(was); } }
  later(f) { setImmediate(f); }
  heard(k) { return N.listeners(this.me, k).length > 0; }
  fire(k, data) { const e = new G.MessageEvent(k, { data, origin: this.origin }); this.tell(e); }
  // ---- the way there
  async dial(r, t) {
    const w = this, { Line, unreachable, Refused, proxyText } = C(), X = r.tls || r.proxy?.tls || t.safe || r.p?.protocol === "https:" ? N.secure ?? N.load("secure")(N, G) : null, p = r.p;
    const H1 = { protocols: new Uint8Array(Buffer.from("\x08http/1.1")) }, K = () => N.keys;
    const who = (base, host, f) => O.assign(X.aimed(base, host, f && (c => { const e = f(base.name ?? host, K().legacy(c)); if (!e) return null; this.own = base.reject; return { own: e, code: e.code ?? "", reason: String(e.message ?? e) }; })), H1);
    const at = t.sock ? { unix: t.sock } : p ? { hostname: hostOf(p.hostname), port: +(p.port || (p.protocol === "https:" ? 443 : 80)) } : { hostname: hostOf(t.host), port: t.port };
    const tls = t.safe ? who(r.tls ?? X.settings({}, false), hostOf(t.host), r.check) : U, first = p ? p.protocol === "https:" ? who(r.proxy.tls ?? O.assign(O.create(O.getPrototypeOf(r.tls ?? {})), r.tls ?? X.settings({}, false), { name: U }), at.hostname, r.proxy.check) : U : tls;
    this.straight = !p;
    let l = this.line = new Line("");
    if (!this.o.ws) { const n = process.env.BUN_CONFIG_WS_HANDSHAKE_TIMEOUT; this.timer = setTimeout(() => this.broken("timeout"), (n ? +n || 0 : 120) * 1000 || 2147483647); this.timer.unref(); }
    const refused = e => {
      if (this.at !== 0) return;
      const x = e instanceof Refused ? e.e : null;
      if (e instanceof Refused) { if (!x) return this.broken("ended");
        if (x.syscall === "read") return this.broken("ended", "", "read ECONNRESET");
        if (x.code === "ERR_TLS_CERT_ALTNAME_INVALID" || this.own) return this.broken("tls", "ERR_TLS_CERT_ALTNAME_INVALID", "Hostname/IP does not match certificate's altnames"); return this.broken("tls", x.code ?? "", x.message ?? ""); }
      this.broken("connect", e?.syscall === "getaddrinfo" || e?.code === "ENOTFOUND" ? "ENOTFOUND" : e?.code ?? "ECONNREFUSED");
    };
    try { await l.open({ ...at, tls: first, begun: s => l.sock = s }); } catch (e) { refused(e); return; }
    if (this.at !== 0) { l.kill(); return; }
    if (p) {
      const ok = await new Promise(go => {
        const h = new Heads(N.maxHTTPHeader() + 1024, (status, text, raw, rest) => { if (status < 200 || status > 299) { this.broken(status === 407 ? "proxyAuth" : "proxy", "", status + (text ? " " + text : "")); go(false); } else { l.rest_ = rest; go(true); } }, k => { this.broken(k); go(false); });
        l.job = { read: d => h.push(d), cut: () => { this.broken("ended"); go(false); } };
        l.send(Buffer.from(proxyText(hostOf(t.host).includes(":") ? t.host + ":" + t.port : t.host + ":" + t.port, p), "latin1"));
      });
      if (!ok || this.at !== 0) { l.kill(); return; }
      if (t.safe) {
        const outer = l;
        outer.tls = !!first;
        l = this.line = new Line("");
        try { await l.inside(outer, tls); } catch (e) { refused(e); outer.kill(); return; }
        if (this.at !== 0) { l.kill(); return; }
      }
    }
    const h = new Heads(N.maxHTTPHeader() + 1024, (...a) => this.answered(...a), k => this.broken(k));
    l.job = { read: d => this.body ? this.more(d) : h.push(d), cut: () => this.broken("ended", "", l.fail?.code === "ECONNRESET" ? "read ECONNRESET" : "") };
    if (!this.ref) (l.base ?? l.sock).unref();
    l.send(Buffer.from(this.request(r, t), "latin1"));
    if (l.rest_?.length) { const d = l.rest_; l.rest_ = null; h.push(d); }
  }
  request(r, t) {
    const own = k => r.headers.find(x => x[0] === k)?.[1], given = own("sec-websocket-key"), key = this.key = given && /^[A-Za-z0-9+/]{22}==$/.test(given) ? given : Buffer.concat([key4(), key4(), key4(), key4()]).toString("base64"), a = auth(t.u);
    const list = own("sec-websocket-protocol") ?? t.protocols, host = own("host") ?? (t.host + (t.port === (t.safe ? 443 : 80) ? "" : ":" + t.port));
    this.offered = new Set(list.split(",").map(x => x.trim()).filter(Boolean));
    let s = "GET " + t.path + " HTTP/1.1\r\nHost: " + host + "\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\n";
    if (r.extensions !== null) s += "Sec-WebSocket-Extensions: " + latin(r.extensions) + "\r\n";
    s += "Sec-WebSocket-Key: " + key + "\r\n";
    if (list) s += "Sec-WebSocket-Protocol: " + latin(list) + "\r\n";
    if (a && own("authorization") === U) s += "Authorization: " + a + "\r\n";
    for (const [k, v, as] of r.headers) if (!KEPT.has(k)) s += (as ?? C().spelled(k)) + ": " + latin(v) + "\r\n";
    this.deflates = r.extensions !== null;
    return s + "\r\n";
  }
  answered(status, text, raw, rest) {
    if (this.at !== 0) return;
    const all = k => { const l = []; for (let i = 0; i < raw.length; i += 2) if (raw[i].toLowerCase() === k) l.push(raw[i + 1]); return l; };
    const ups = all("upgrade"), con = all("connection"), ready = status === 101 && ups.some(Boolean) && con.some(x => isToken(x, "upgrade"));
    let d = null;
    if (this.o.ws) {
      if (!ready) {
        const te = all("transfer-encoding").join(","), n = all("content-length").at(-1);
        this.body = status === 101 || status === 204 || status === 304 ? { left: 0 } : te ? /(^|,)\s*chunked\s*$/i.test(te) ? { chunks: "", left: -1 } : { left: Infinity } : n !== U && /^\d+$/.test(n) ? { left: +n } : { left: Infinity };
        this.call("handshake", status, text, raw, false);
        if (this.at === 0) this.more(rest);
        return;
      }
      const r = this.call("handshake", status, text, raw, true);
      if (this.at !== 0) return;
      if (r === null || typeof r !== "object") { this.body = { left: Infinity }; return; }
      const f = r.deflate;
      if (f) d = [f.serverMaxWindowBits ?? 15, f.clientMaxWindowBits ?? 15, !!f.serverNoContextTakeover, !!f.clientNoContextTakeover];
    } else {
      if (this.heard("handshake")) this.fire("handshake", { statusCode: status, statusMessage: text, rawHeaders: raw, body: Buffer.from(status === 101 ? NONE : rest) });
      if (this.at !== 0) return;
      if (status !== 101) return this.broken("status", "", "" + status);
      const ver = all("sec-websocket-version"), prot = all("sec-websocket-protocol"), ext = all("sec-websocket-extensions"), acc = all("sec-websocket-accept")[0];
      for (let i = 0; i < raw.length; i += 2) {
        const k = raw[i].toLowerCase(), v = raw[i + 1];
        if (k === "sec-websocket-version" && v !== "13") return this.broken("version");
        if (k === "sec-websocket-protocol") { const l = v.split(",").map(x => x.trim()).filter(Boolean); if (prot.length > 1 && this.protocol || l.length !== 1 || !this.offered.has(l[0])) return this.broken("protocol"); this.protocol = l[0]; }
        if (k === "sec-websocket-extensions") { if (!this.deflates || d || !(d = reply(v))) return this.broken("extension"); }
      }
      if (!ups[0]) return this.broken("noUpgrade");
      if (!con.length) return this.broken("noConnection");
      if (!acc) return this.broken("noAccept");
      if (!prot.length && this.offered.size) return this.broken("noProtocol");
      if (!con.some(x => isToken(x, "upgrade"))) return this.broken("connection");
      if (ups[0].toLowerCase() !== "websocket") return this.broken("upgrade");
      if (acc !== acceptOf(this.key)) return this.broken("accept");
    }
    clearTimeout(this.timer);
    if (d) this.extensions = naming(d);
    const l = this.line, t = this.talk = new Talk(this, over(l), this.o, d);
    l.job = { read: x => this.early ? this.early = Buffer.concat([this.early, x]) : t.read(x), cut: () => { this.feed(); this.spoilt = this.straight && l.fail?.code === "EPROTO"; t.finish(); }, drained: () => t.drained() };
    if (this.paused) l.pause();
    if (rest.length) this.early = Buffer.from(rest);
    this.at = 1;
    this.opened();
    if (!this.paused) if (this.o.ws || !this.early) this.feed(); else this.later(() => { if (!this.paused) this.feed(); });    // the microtasks of `open` come first
  }
  feed() { const e = this.early; this.early = null; if (e) this.talk?.read(e); }
  opened() { if (this.o.ws) this.call("open"); else if (this.heard("open")) this.tell(new G.Event("open")); else this.later(() => this.tell(new G.Event("open"))); }
  // the body of an answer that is no upgrade, for the package ws
  more(d) {
    const b = this.body;
    let end = false, out = d;
    if (b.chunks !== U) {
      b.have = b.have ? Buffer.concat([b.have, d]) : Buffer.from(d);
      const l = [];
      for (;;) {
        if (b.left > 0) { const n = Math.min(b.left, b.have.length); if (!n) break; l.push(b.have.subarray(0, n)); b.have = b.have.subarray(n); b.left -= n; if (b.left) break; b.left = -2; }
        const i = b.have.indexOf("\r\n");
        if (i < 0) break;
        const s = b.have.toString("latin1", 0, i);
        b.have = b.have.subarray(i + 2);
        if (b.left === -2) { b.left = -1; continue; }
        if (b.left === -3) { if (!s) { end = true; b.left = 0; break; } continue; }
        const m = /^([0-9a-f]+)\s*(;.*)?$/i.exec(s);
        if (!m) { end = true; break; }
        b.left = parseInt(m[1], 16) || -3;
      }
      out = Buffer.concat(l);
    } else { if (d.length > b.left) out = d.subarray(0, b.left); b.left -= out.length; end = b.left === 0; }
    if (out.length) this.call("body", Buffer.from(out));
    if (end) this.broken("ended");
  }
  // the connection never became a WebSocket
  broken(k, code = "", detail = "") {
    if (this.at !== 0) return;
    clearTimeout(this.timer);
    const l = this.line, b = this.body;
    if (l) { l.job = null; l.sock?.close(); l.base?.close(); l.drop(); }
    if (b) { this.at = 3; this.call("body", null, k === "timeout" || !(b.left === 0 || b.left === Infinity), code !== ""); return; }
    this.failed(k, code, detail, 0);
  }
  // ---- what Talk says
  text(t) { if (this.at !== 1) return; if (this.heard("message")) this.fire("message", t); else this.later(() => this.fire("message", t)); }
  frame(op, b) {
    if (this.at !== 1 && !(this.at === 2 && this.o.ws)) return;
    const k = op === PING ? "ping" : op === PONG ? "pong" : "message";
    if (this.o.ws) { if (op > 7) this.call(k, b); else this.call(k, b, op === BIN); return; }
    const v = () => this.kind === "nodebuffer" ? b : this.kind === "arraybuffer" ? new Uint8Array(b).buffer : new G.Blob([b]);
    if (this.heard(k)) this.fire(k, v()); else if (op < 8) { const d = v(); this.later(() => this.fire(k, d)); }
  }
  drained() { if (this.at !== 3) this.call("drain"); }
  closing(code, why) { if (this.at === 3) return; this.at = 2; if (this.o.ws) this.call("conclude", code, why); }
  errorOf(k, code, detail) {
    const c = typeof k === "string" && CODES[k] ? CODES[k] : [k, ""], e = new Error("WebSocket connection to '" + short(this.shown) + "' failed: " + c[0] + (detail ? ": " + detail : ""));
    code ||= c[1] ?? "";
    if (code) e.code = code;
    if (detail) N.define(e, "$detail", { value: detail });    // what the package ws reads
    return e;
  }
  say(e) { if (this.o.ws) this.call("error", e, !!this.proxied); else this.tell(new G.ErrorEvent("error", { message: e.message, error: e })); }
  erred(k, detail) { if (this.at === 3) return; this.at = 2; this.say(this.errorOf(k, "", detail)); }
  failed(k, code, detail, left) { this.end(1006, "", false, left, this.errorOf(k, code, detail)); }
  finished(code, why, clean, left) { this.end(code, why, clean, left, this.spoilt ? this.errorOf("tls", "", "") : null); }
  end(code, why, clean, left, e) {
    this.talk = null;
    if (this.at === 3) return;
    this.lostBytes += left;
    this.at = 2;
    const f = () => {
      if (this.at === 3) return;
      this.at = 3;
      if (e) this.say(e);
      if (this.o.ws) this.call("close", code, why, clean); else this.tell(new G.CloseEvent("close", { code, reason: why, wasClean: clean }));
    };
    if (this.stream) f(); else this.later(f);
  }
  // ---- what the program says
  send(op, b, fin, packs) {
    if (this.at === 0) throw new DOMException("The object is in an invalid state.", "InvalidStateError");
    if (this.at !== 1) { if (op < 8) this.lostBytes += b.length; return; }
    if (op > 8 && b.length > 125) throw new RangeError("The data size must not be greater than 125 bytes. Received " + b.length + " bytes.");
    this.talk?.send(op, b, fin, packs);
  }
  close(code, why) {
    if (this.at > 1) return;
    if (this.at === 0) return this.cancel();
    code ??= why.length ? 1000 : 1005;
    const was = this.paused;
    this.at = 2;
    let b = NONE;
    if (code !== 1005) { b = Buffer.allocUnsafe(2 + why.length); b.writeUInt16BE(code, 0); b.set(why, 2); }
    this.talk?.sayClose(b);
    if (was && !this.o.ws) this.later(() => this.feed());
  }
  cancel() {
    if (this.at === 3) return;
    if (this.at === 0) { const l = this.line; clearTimeout(this.timer); if (l) { l.job = null; l.sock?.close(); l.base?.close(); } this.failed("WebSocket is closed before the connection is established", "", "", 0); return; }
    this.at = 2;
    if (this.o.ws && this.early && this.talk) { this.talk.said = true; this.feed(); }    // what came before is still told; a Close frame gets no answer
    this.talk?.finish();
  }
  canPause() { return this.at < 2 || this.at === 2 && this.o.ws; }
  pausing(on) {
    if (!this.canPause()) return false;
    const was = this.paused;
    this.paused = on;
    const l = this.line;
    if (this.talk && l || this.body) { if (on) l.pause(); else l.resume(); }
    if (!on && was && this.at) this.later(() => this.feed());
    return true;
  }
  refs(on) { this.ref = on; const s = this.line && (this.line.base ?? this.line.sock); if (this.talk && s) { if (on) s.ref(); else s.unref(); } }
}
const states = new WeakMap, of = w => { const s = states.get(w); if (!s) throw new TE("Can only call WebSocket methods on instances of WebSocket"); return s; };
const payload = (v, name, strict) => {
  if (typeof v === "string") return [TEXT, Buffer.from(v)];
  if (isBytes(v)) {
    const b = ArrayBuffer.isView(v) ? v.buffer : v;
    if (strict && (b instanceof SharedArrayBuffer || b.resizable)) throw invalid("Argument 1 ('data') to WebSocket." + name + " must be an instance of " + (b === v ? "ArrayBuffer" : "ArrayBufferView"));
    return [BIN, N.bytesOf(v)];
  }
  if (isBlob(v)) return [BIN, blobBytes(v, name)];
  return [TEXT, Buffer.from(String(v))];
};

const begin = (s, url, r, o) => {
  const p = r.proxy ? proxyOf(r.proxy) : null, t = target(url, r.protocols, !o.ws);
  s.o = o; s.url = t.u.href; s.origin = t.u.protocol + "//" + t.u.host; s.shown = bare(t.u);
  r.p = p && !t.sock && !C().noProxy(t.host, t.port) ? p : null;
  s.proxied = !!r.p;
  s.dial(r, t).catch(e => s.broken("connect", e?.code ?? ""));
};
const USUAL = { max: 128 * 1024 * 1024, pong: true, ws: false, loose: false, server: false };
class WebSocket extends EventTarget {
  constructor(url, options_) {
    super();    // reads the prototype of new.target first
    const s = new State(this);
    states.set(this, s);
    if (url === KEYED) return;
    if (!arguments.length) throw N.coded(TE, "ERR_MISSING_ARGS", "Not enough arguments");
    begin(s, String(url).toWellFormed(), options(options_, false), USUAL);
  }
  get URL() { return of(this).url; }
  get url() { return of(this).url; }
  get readyState() { return of(this).at; }
  get bufferedAmount() { const s = of(this); return Math.min(4294967295, s.lostBytes + (s.talk?.left ?? 0)); }
  get protocol() { return of(this).protocol; }
  get extensions() { return of(this).extensions; }
  get binaryType() { return of(this).kind; }
  set binaryType(v) { const s = of(this); v = String(v); if (KINDS.includes(v)) s.kind = v; }
  send(data) { const s = of(this); if (!arguments.length) throw N.coded(TE, "ERR_MISSING_ARGS", "Not enough arguments"); const [op, b] = payload(data, "send", true); s.send(op, b, true, U); }
  close(code, reason) {
    const s = of(this);
    if (code !== U) { code = +code; code = code !== code ? 0 : Math.min(65535, Math.max(0, code)); const f = Math.floor(code); code = code - f > 0.5 || code - f === 0.5 && f % 2 ? f + 1 : f; if (!goodCode(code)) throw new DOMException("The close code must be a valid WebSocket close code (1000-1014, excluding the reserved codes 1004-1006, or in the range of 3000 to 4999). Received " + code + ".", "InvalidAccessError"); }
    const b = reason === U ? NONE : Buffer.from(String(reason));
    if (b.length > 123) throw syntax("The close reason must not be greater than 123 UTF-8 bytes. Received " + b.length + " bytes.");
    s.close(code, b);
  }
  ping(data) { of(this).send(PING, data === U || data === null ? NONE : payload(data, "ping", true)[1], true, false); }
  pong(data) { of(this).send(PONG, data === U || data === null ? NONE : payload(data, "pong", true)[1], true, false); }
  terminate() { of(this).cancel(); }
  pause() { return of(this).pausing(true); }
  resume() { return of(this).pausing(false); }
  get isPaused() { const s = of(this); return s.paused && s.canPause(); }
}
{
  const P = WebSocket.prototype;
  for (const k of ["open", "message", "error", "close"]) O.defineProperty(P, "on" + k, { get() { return of(this)[EV]?.[k] ?? null; }, set(f) { const s = of(this), h = s[EV] ??= {}; f = f !== null && (typeof f === "function" || typeof f === "object") ? f : null; if (h[k]) { if (!f) { this.removeEventListener(k, h["$" + k]); h[k] = null; } else h[k] = f; return; } if (!f) return; h[k] = f; this.addEventListener(k, h["$" + k] = function (e) { const g = h[k]; return typeof g === "function" ? g.call(this, e) : U; }); }, enumerable: true, configurable: true });
  for (const k of Reflect.ownKeys(P)) if (k !== "constructor" && typeof k === "string" && k !== "URL") { const d = O.getOwnPropertyDescriptor(P, k); d.enumerable = true; N.define(P, k, d); }
  N.define(P, Symbol.toStringTag, { value: "WebSocket", configurable: true });
  N.define(WebSocket, "length", { value: 1, configurable: true });
  ["CONNECTING", "OPEN", "CLOSING", "CLOSED"].forEach((k, i) => { for (const o of [WebSocket, P]) N.define(o, k, { value: i, enumerable: true }); });
}

// ---- the natives of the package ws
const connected = (o, server) => ({ max: o.maxPayload === U || o.maxPayload === null ? USUAL.max : Math.min(Number.MAX_SAFE_INTEGER, Math.trunc(+o.maxPayload) || 0), pong: o.autoPong === U ? true : !!o.autoPong, ws: true, loose: !!o.skipUTF8Validation, server });
const owned = (owner, handlers) => { const w = new WebSocket(KEYED), s = states.get(w); s.owner = owner; s.handlers = handlers; return w; };
const deflateOf = d => d ? [d.serverMaxWindowBits ?? 15, d.clientMaxWindowBits ?? 15, !!d.serverNoContextTakeover, !!d.clientNoContextTakeover] : null;
N.behind = v => { const w = states.get(v); if (w) return w.line && (w.line.base ?? w.line.sock); return v instanceof ServerWebSocket ? v[S].sock : U; };
N.wsNatives = {
  createWebSocket(url, o, owner, handlers) {
    const r = options(o, true), e = o.extensions;
    if (e !== U && /[^\t\x20-\x7e\x80-\xff]/.test(String(e))) throw N.coded(TE, "ERR_INVALID_CHAR", "Invalid character in header content [\"Sec-WebSocket-Extensions\"]");
    r.extensions = e === U ? null : String(e);
    const w = owned(owner, handlers);
    begin(states.get(w), String(url).toWellFormed(), r, connected(o, false));
    return w;
  },
  createWebSocketOverStream(o, owner, handlers) {
    const w = owned(owner, handlers), s = states.get(w);
    s.o = connected(o, !!o.isServer); s.stream = true; s.at = 1;
    try { const u = new URL(String(o.url)); s.url = u.href; s.shown = bare(u); } catch { s.url = s.shown = String(o.url); }
    if (o.protocol !== U) s.protocol = String(o.protocol);
    if (o.extensions !== U) s.extensions = String(o.extensions);
    s.talk = new Talk(s, { left: () => 0, open: () => true, put: b => s.call("write", b), fin: () => s.call("end"), resume() {}, shut: () => s.call("destroy") }, s.o, deflateOf(o.deflate));
    return w;
  },
  sendFrame(w, v, op, fin, packs) { const s = of(w); if (op > 10 || op > 2 && op < 8) throw invalid("Invalid opcode"); const [, b] = payload(v, "send", false); if (s.at !== 1) return false; s.send(op, b, fin, packs); return true; },
  setRef(w, on) { of(w).refs(on); },
  detach(w) { const s = of(w); s.owner = s.handlers = null; },
  remoteAddress(w) { const s = of(w), k = s.talk && s.line && (s.line.base ?? s.line.sock); return k?.remoteAddress === U ? U : { address: k.remoteAddress, family: k.remoteFamily, port: k.remotePort }; },
  feed(w, b) { const s = of(w); if (!ArrayBuffer.isView(b)) throw new TE("Expected a Uint8Array"); b = Buffer.from(b.buffer, b.byteOffset, b.byteLength); if (!s.stream || !s.talk) return; if (s.busy) { s.early = s.early ? Buffer.concat([s.early, b]) : Buffer.from(b); return; } s.busy = true; try { s.talk.read(b); while (s.early) s.feed(); } finally { s.busy = false; } },
  streamClosed(w) { const s = of(w); if (!s.stream || !s.talk) return; s.feed(); s.talk?.finish(); },
};
return N.ws = { WebSocket, ServerWebSocket, settings, Hub, Peer, upgrade, publish, acceptOf, KEYED, frame };
