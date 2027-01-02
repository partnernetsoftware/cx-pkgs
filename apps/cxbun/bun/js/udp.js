// Bun.udpSocket and the natives of node:dgram, over N.net (jsnet.cx).  Messages follow Bun's src/runtime/socket/udp_socket.rs.
// The options of a socket other than its buffers are there on Linux only; elsewhere setting one answers ENOPROTOOPT.
const X = N.net, Y = N.sys, TE = TypeError, O = Object, Buffer = N.builtin("buffer").Buffer, U = undefined;
const bad = m => N.coded(TE, "ERR_INVALID_ARG_TYPE", m);
const closed = () => new Error("Socket is closed"), sys = (rc, call) => N.sysError(rc, call), badFd = () => sys(-Y.errno("EBADF"), "setsockopt");
const must = (rc, call) => { if (typeof rc === "number" && rc < 0) throw sys(rc, call); return rc; };
// an IPv4 address with less than four parts, or with parts of base 8 or 16, as inet_aton() takes it
const aton = s => { const l = s.split("."); if (l.length > 4 || !l.every(x => /^(0[xX][0-9a-fA-F]*|0[0-7]*|[1-9]\d*)$/.test(x))) return s; const v = l.map(x => x.length > 1 && /^0[0-7]/.test(x) ? parseInt(x, 8) : Number(x.length === 2 && /x/i.test(x) ? 0 : x)), last = v.pop(); if (v.some(x => x > 255) || last >= 256 ** (4 - v.length)) return s; let n = last; v.forEach((x, i) => { n += x * 256 ** (3 - i); }); return [24, 16, 8, 0].map(k => Math.floor(n / 2 ** k) % 256).join("."); };
const bytesOf = s => { s = aton(s); const b = /^[0-9a-fA-F:.]+(%.*)?$/.test(s) ? X.parse(s) : 0; return typeof b === "number" ? null : Buffer.from(b); };
const isIP = s => { const b = bytesOf(s); return !b ? 0 : b.length === 4 ? 4 : 6; };
const family = n => n === 4 ? "IPv4" : "IPv6";
const notFound = h => O.assign(new Error("getaddrinfo ENOTFOUND " + h), { code: "ENOTFOUND", errno: -3008, syscall: "getaddrinfo", hostname: h });
const names = h => { h = aton(h); if (isIP(h) || (h.includes("%") && isIP(h.slice(0, h.indexOf("%"))) === 6)) return [h]; if (/^localhost\.?$/i.test(h)) return ["127.0.0.1", "::1"]; if (/[\s\0]/.test(h)) throw notFound(h); const l = X.resolve(h, 0); if (typeof l === "number" || !l.length) throw notFound(h); return l.map(a => a[0]); };
const zone = (a, strict) => { a = aton(a); const i = a.indexOf("%"); if (i < 0 || /^\d+$/.test(a.slice(i + 1))) return a; const l = N.builtin("os").networkInterfaces()[a.slice(i + 1)], s = l?.find(x => x.scopeid)?.scopeid; if (!s && strict) return null; return s ? a.slice(0, i + 1) + s : a.slice(0, i); };
const port = (v, lo) => { const n = Number(v); if (!(n >= lo && n <= 65535) || n % 1) throw bad("Expected \"port\" to be an integer between " + lo + " and 65535"); return n; };
// the descriptors a live socket has (1), and those which the raw handles of internal/dgram have (0)
const owned = new Map(), most = 65536, room = new Uint8Array(most);
const DATA = { __proto__: null, buffer: b => Buffer.from(b), uint8array: b => new Uint8Array(b), arraybuffer: b => new Uint8Array(b).buffer, nodebuffer: b => Buffer.from(b) };
for (const k of ["Uint8Clamped", "Int8", "Int16", "Uint16", "Int32", "Uint32", "Float16", "Float32", "Float64", "BigInt64", "BigUint64"]) { const C = G[k + "Array"]; if (C) DATA[k.toLowerCase() + "array"] = b => { const n = Math.floor(b.length / C.BYTES_PER_ELEMENT); return new C(new Uint8Array(b.subarray(0, n * C.BYTES_PER_ELEMENT)).buffer); }; }
DATA.dataview = b => new DataView(new Uint8Array(b).buffer);
const payload = (v, m) => { if (ArrayBuffer.isView(v)) return v.buffer.detached ? new Uint8Array(0) : new Uint8Array(v.buffer, v.byteOffset, v.byteLength); if (v instanceof ArrayBuffer || v instanceof SharedArrayBuffer) return v.detached ? new Uint8Array(0) : new Uint8Array(v); if (typeof v === "string" || v instanceof String) return Buffer.from(String(v)); throw bad(m); };
let key;
const UDPSocket = class UDPSocket {
  #fd = -1; #c; #w; #peer = null; #on; #ref = true; #addr; #far; #port; #ctx = N.context();
  constructor(k, o) { if (k !== key) throw new TE("Illegal constructor"); this.#c = this.#config(o); this.#open(); }
  #config(o) {
    if (o === null || (typeof o !== "object" && typeof o !== "function")) throw bad("Bun.udpSocket() expects an options object");
    const c = { hostname: "0.0.0.0", port: 0, flags: 0, type: "buffer", shared: !!o.$sharedFd };
    const p = o.port; if (p !== U && p !== null) c.port = port(p, 0);
    if (o.flags) { if (typeof o.flags !== "number") throw N.codeError("ERR_INVALID_ARG_TYPE", "flags", "number", o.flags); c.flags = o.flags | 0; }
    const fd = o.fd; if (fd !== U && fd !== null) { if (typeof fd !== "number") throw N.codeError("ERR_INVALID_ARG_TYPE", "fd", "number", fd); if (!Number.isInteger(fd)) throw N.codeError("ERR_OUT_OF_RANGE", "fd", "an integer", fd); if (fd < 0) throw bad("Expected \"fd\" to be a non-negative integer"); c.fd = fd; }
    const h = o.hostname; if (h) { if (typeof h !== "string") throw bad("Expected \"hostname\" to be a string"); c.hostname = h; }
    const s = o.socket, on = this.#on ?? { __proto__: null };
    if (s) {
      if (typeof s !== "object" && typeof s !== "function") throw bad("Expected \"socket\" to be an object");
      const t = o.binaryType; if (t) { if (typeof t !== "string") throw bad("Expected \"socket.binaryType\" to be a string"); if (!DATA[t.toLowerCase()]) throw bad("Expected \"socket.binaryType\" to be 'arraybuffer', 'uint8array', or 'buffer'"); c.type = t.toLowerCase(); if (c.type === "nodebuffer") c.type = "buffer"; }
      for (const k of ["data", "drain", "error"]) { const f = s[k]; if (!f) continue; if (typeof f !== "function") throw bad("Expected \"socket." + k + "\" to be a function"); on[k] = f; }
    }
    this.#on = on;
    const n = o.connect;
    if (n) {
      if (typeof n !== "object" && typeof n !== "function") throw bad("Expected \"connect\" to be an object");
      const a = n.hostname; if (!a || typeof a !== "string") throw bad("Expected \"connect.hostname\" to be a string");
      const q = n.port; if (q === U || q === null) throw bad("Expected \"connect.port\" to be an integer");
      const m = Number(q); if (!(m >= 1 && m <= 65535) || m % 1) throw bad("Expected \"connect.port\" to be an integer between 1 and 65535");
      c.connect = { hostname: a, port: m };
    }
    return c;
  }
  #open() {
    const c = this.#c;
    if (c.fd !== U) {
      if (owned.get(c.fd) === 1) throw sys(-Y.errno("EEXIST"), "open");
      const a = X.udpName(c.fd, 0);
      if (typeof a === "number" || kindOf(c.fd) !== "UDP") { const rc = typeof a === "number" ? a : -Y.errno("EINVAL"), e = sys(rc, "open"); e.message = "open " + e.code; throw e; }
      this.#fd = c.fd; X.udpOption(c.fd, 1, 2, 1);
    } else {
      let rc = 0;
      const l = names(c.hostname);
      if (c.connect && !names(c.connect.hostname).length) throw notFound(c.connect.hostname);
      for (const a of l) { const z = zone(a, true); if (z === null) { rc = -Y.errno("EINVAL"); continue; } rc = X.udpBind(z, c.port, (c.flags & 8 ? 1 : 0) | (c.flags & 16 ? 4 : 0) | (c.flags & 4 ? 8 : 0) | 32); if (rc >= 0) break; }
      if (rc < 0) { const e = sys(rc, "bind"); e.message = "bind " + e.code + " " + c.hostname; e.errno = -rc; e.address = c.hostname; if (c.port) e.port = c.port; throw e; }
      this.#fd = rc;
    }
    owned.set(this.#fd, 1);
    if (c.connect) { try { this.#join(c.connect.hostname, c.connect.port); } catch (e) { this.close(); throw e; } }
    const me = this;
    this.#w = { ref: this.#ref, fds: () => me.#fd < 0 ? [] : [me.#fd], ready() { me.#read(); }, check() {}, over: () => me.#fd < 0 };
    N.watch(this.#w);
  }
  #join(h, p) { const a = zone(names(h)[0]), rc = X.udpConnect(this.#fd, a, p); if (rc < 0) throw sys(rc, "connect"); this.#peer = { port: p }; this.#addr = this.#far = U; }
  #tell(f, a) { const was = N.context(); N.context(this.#ctx); try { const r = f.apply(this, a); } catch (e) { this.#fail(e); } finally { N.context(was); } }
  #fail(e) { const f = this.#on.error; if (!f) { N.throwOut(e); return; } try { f.call(this, e); } catch (x) { N.throwOut(x); } }
  #read() {
    {    // one at a time: the loop comes again at once, after what this one brought about
      const r = X.udpRecv(this.#fd, room);
      if (typeof r === "number") { if (r !== -Y.errno("EAGAIN") && r !== -Y.errno("ETIMEDOUT")) { const e = sys(r, "recv"); if (X.udpClear(this.#fd)) e.errqueue = true; this.#fail(e); } return; }
      if (!r[3] || !this.#on.data) return;
      this.#tell(this.#on.data, [this, DATA[this.#c.type](room.subarray(0, r[0])), r[3], r[1], { truncated: false, ipv6: r[2] === 6 }]);
    }
  }
  #where(p, a) { p = port(p, 1); a = String(a); if (!isIP(a)) throw bad("Invalid address"); return [zone(a), p]; }
  #put(b, a, p) { const rc = X.udpSend(this.#fd, b, a, p); if (rc === -Y.errno("EAGAIN")) { setTimeout(() => { if (this.#fd >= 0 && this.#on.drain) this.#tell(this.#on.drain, [this]); }, 1); return false; } must(rc, "send"); return true; }
  send(d, p, a) {
    if (this.#fd < 0) throw closed();
    let to = [];
    if (this.#peer) { if (p !== U || a !== U) throw bad("Cannot specify destination on connected socket"); } else to = this.#where(p, a);
    const b = payload(d, "Expected ArrayBufferView or string as first argument");
    if (this.#fd < 0) throw closed();
    return this.#put(b, ...to);
  }
  sendMany(l) {
    if (this.#fd < 0) throw closed();
    if (!Array.isArray(l)) throw bad("Expected first argument to be a array for 'sendMany'.");
    const one = this.#peer ? 1 : 3, out = [], n = l.length, m = "Expected ArrayBufferView or string as payload";
    if (n % one) throw bad("Expected 3 arguments for each packet");
    for (let i = 0; i < n; i += one) { if (l.length !== n) throw bad("Mismatch between array length property and number of items"); const v = l[i]; payload(v, m); out.push([v instanceof String ? String(v) : v, ...(one === 3 ? this.#where(l[i + 1], l[i + 2]) : [])]); }
    if (this.#fd < 0) throw closed();
    let k = 0;
    for (const [v, a, p] of out) { try { if (!this.#put(payload(v, m), a, p)) break; } catch (e) { if (k) break; throw e; } k++; }
    return k;
  }
  get #v6() { return X.udpName(this.#fd, 0)[1] === 6; }
  #set(v6, v4, v) { if (this.#fd < 0) throw closed(); must(this.#v6 ? X.udpOption(this.#fd, 41, v6, v) : X.udpOption(this.#fd, 0, v4, v), "setsockopt"); }
  setBroadcast(v) { if (this.#fd < 0) throw badFd(); must(X.udpOption(this.#fd, 1, 6, v ? 1 : 0), "setsockopt"); return v; }
  setTTL(v) { if (this.#fd < 0) throw badFd(); v |= 0; this.#set(16, 2, v); return v; }
  setMulticastTTL(v) { if (this.#fd < 0) throw badFd(); v |= 0; this.#set(18, 33, v); return v; }
  setMulticastLoopback(v) { if (this.#fd < 0) throw badFd(); this.#set(19, 34, v ? 1 : 0); return v; }
  #index(a) { const i = a.indexOf("%"); return i < 0 ? 0 : +zone(a).slice(i + 1) || 0; }
  #face(a) { const l = O.values(N.builtin("os").networkInterfaces()).flat(); return l.find(x => x.address === a.split("%")[0])?.scopeid ?? 0; }
  setMulticastInterface(a) {
    if (this.#fd < 0) throw badFd();
    a = String(a); const b = bytesOf(a); if (!b) return false;
    if (this.#fd < 0) throw closed();
    if (b.length === 4) must(X.udpOption(this.#fd, 0, 32, b), "setsockopt"); else must(X.udpOption(this.#fd, 41, 17, this.#index(a) || this.#face(a)), "setsockopt");
    return true;
  }
  #member(a, f, add) {
    if (this.#fd < 0) throw badFd();
    a = String(a); const g = bytesOf(a), inval = () => sys(-Y.errno("EINVAL"), "setsockopt");
    if (!g) throw inval();
    let i = null; if (f !== U) { f = String(f); i = bytesOf(f); if (i && i.length !== g.length) throw bad("Family mismatch between address and interface"); }
    if (this.#fd < 0) throw closed();
    if (g.length === 4) must(X.udpOption(this.#fd, 0, add ? 35 : 36, Buffer.concat([g, i ?? Buffer.alloc(4)])), "setsockopt");
    else { const n = Buffer.alloc(4); n.writeUInt32LE(i ? this.#index(f) || this.#face(f) : this.#index(a)); must(X.udpOption(this.#fd, 41, add ? 20 : 21, Buffer.concat([g, n])), "setsockopt"); }
    return true;
  }
  addMembership(a, f) { return this.#member(a, f, true); }
  dropMembership(a, f) { return this.#member(a, f, false); }
  #source(s, a, f, add) {
    if (this.#fd < 0) throw badFd();
    s = String(s); const b = bytesOf(s), inval = () => sys(-Y.errno("EINVAL"), "setsockopt"); if (!b) throw inval();
    a = String(a); const g = bytesOf(a); if (!g) throw inval();
    if (b.length !== g.length) throw bad("Family mismatch between source and group addresses");
    let i = null; if (f !== U) { f = String(f); i = bytesOf(f); if (i && i.length !== g.length) throw bad("Family mismatch among source, group and interface addresses"); }
    if (this.#fd < 0) throw closed();
    if (g.length === 4) must(X.udpOption(this.#fd, 0, add ? 39 : 40, Buffer.concat([g, i ?? Buffer.alloc(4), b])), "setsockopt");
    else { const r = Buffer.alloc(264), at = (o, v) => { r.writeUInt16LE(10, o); v.copy(r, o + 8); }; r.writeUInt32LE(i ? this.#index(f) || this.#face(f) : this.#index(a)); at(8, g); at(136, b); must(X.udpOption(this.#fd, 41, add ? 46 : 47, r), "setsockopt"); }
    return true;
  }
  addSourceSpecificMembership(s, g, f) { return this.#source(s, g, f, true); }
  dropSourceSpecificMembership(s, g, f) { return this.#source(s, g, f, false); }
  ref() { if (this.#fd >= 0) { this.#ref = true; if (this.#w) this.#w.ref = true; } }
  unref() { this.#ref = false; if (this.#w) this.#w.ref = false; }
  close() { const fd = this.#fd; if (fd < 0) return; this.#addr = U; this.address; this.port; this.#fd = -1; owned.delete(fd); Y.close(fd); }
  [Symbol.dispose]() { this.close(); }
  reload(o) { const c = this.#config(o); this.#c = { ...c, fd: this.#c.fd }; }
  get closed() { return this.#fd < 0; }
  get hostname() { return this.#c.hostname; }
  get port() { if (this.#fd < 0) return this.#port; const a = X.udpName(this.#fd, 0); return typeof a === "number" ? this.#port : this.#port = a[2]; }
  get address() { if (this.#fd < 0) return this.#addr; if (this.#addr) return this.#addr; const a = X.udpName(this.#fd, 0); return typeof a === "number" ? U : this.#addr = { address: a[0], family: family(a[1]), port: a[2] }; }
  get remoteAddress() { if (!this.#peer || this.#fd < 0) return this.#far; if (this.#far) return this.#far; const a = X.udpName(this.#fd, 1); return typeof a === "number" ? U : this.#far = { address: a[0], family: family(a[1]), port: a[2] }; }
  get binaryType() { return this.#c.type; }
  static fd(s) { return UDPSocket.of(s).#fd; }
  static of(s) { if (s === null || typeof s !== "object" || !(#fd in s)) throw bad("Expected a UDPSocket"); return s; }
  static connect(s, h, p) { UDPSocket.of(s); if (s.#peer) throw new Error("Socket is already connected"); if (s.#fd < 0) throw closed(); const l = names(h); if (X.udpConnect(s.#fd, zone(l[0]), p) < 0) throw new Error("Failed to connect socket"); s.#peer = { port: p }; s.#addr = s.#far = U; }
  static disconnect(s) { UDPSocket.of(s); if (!s.#peer) throw new Error("Socket is not connected"); if (s.#fd < 0) throw closed(); if (X.udpConnect(s.#fd) < 0) throw new Error("Failed to disconnect socket"); s.#peer = null; s.#addr = s.#far = U; }
};
const { of, connect, disconnect, fd: fdOf } = UDPSocket; ((C) => { for (const k of ["of", "connect", "disconnect", "fd"]) N.define(C, k, { enumerable: false }); return C; })(UDPSocket);
N.define(UDPSocket.prototype, Symbol.toStringTag, { value: "UDPSocket", configurable: true });
for (const k of Reflect.ownKeys(UDPSocket.prototype)) if (typeof k === "string" && k !== "constructor") N.define(UDPSocket.prototype, k, { enumerable: true });
const kindOf = fd => X.udpKind(fd);
const udpSocket = function (o) { key = {}; const k = key; try { return Promise.resolve(new UDPSocket(k, o)); } finally { key = U; } };
N.define(udpSocket, "name", { value: "udpSocket", configurable: true });
const raw = {
  getFd: s => fdOf(s), connect: (s, h, p) => { connect(s, h, p); }, disconnect: s => { disconnect(s); },
  bufferSize(s, n, recv) { const fd = fdOf(s); if (fd < 0) throw badFd(); const o = recv ? "rcvbuf" : "sndbuf"; if (n) must(X.udpBuffer(fd, o, n), "setsockopt"); return must(X.udpBuffer(fd, o), "setsockopt"); },
  dgramGetSockNameFd(fd) { const a = must(X.udpName(fd, 0), "getsockname"); return { address: a[0], port: a[2], family: family(a[1]) }; },
  dgramListenFd(fd) { must(X.udpListen(fd), "listen"); },
  dgramNewSocketFd(v6, stream) { const fd = must(X.udpBind(v6 ? "::" : "0.0.0.0", -1, stream ? 64 : 0), "socket"); owned.set(fd, 0); return fd; },
  dgramBindFd(fd, a, p, flags) { if (owned.get(fd) !== 0) throw sys(-Y.errno("EBADF"), "bind"); must(X.udpBind(zone(a), p, flags, fd), "bind"); },
  dgramAdoptFd(fd) { if (owned.get(fd) === 1) throw sys(-Y.errno("EEXIST"), "open"); owned.set(fd, 0); },
  dgramCloseFd(fd) { if (owned.get(fd) !== 0) return; owned.delete(fd); Y.close(fd); },
  dgramGuessHandleType: kindOf,
};
return { udpSocket, raw };
