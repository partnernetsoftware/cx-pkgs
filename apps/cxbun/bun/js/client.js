// fetch over the sockets of js/socket.js and the parser of js/http.js. What is sent, its order and the errors follow Bun 1.5.0.
const O = Object, TE = TypeError, U = undefined, Buffer = N.builtin("buffer").Buffer, { Response, Request, Headers } = G, sockets = N.socketPart(), { HTTPParser } = N.httpParser();
const HEADERS = HTTPParser.kOnHeaders, HEAD = HTTPParser.kOnHeadersComplete, BODY = HTTPParser.kOnBody, DONE = HTTPParser.kOnMessageComplete;
const MORE = "For more information, pass `verbose: true` in the second argument to fetch()";
const coded = (code, m) => { const e = new TE(m); N.define(e, "code", { value: code, writable: true, configurable: true }); return e; };
const fault = (code, m, url, more) => O.assign(new TE(m), { code, path: url, ...more, errno: more?.errno ?? 0 });
const during = (code, url) => fault(code, code + " fetching \"" + url + "\". " + MORE, url);
const cut = url => fault("ECONNRESET", "ECONNRESET: The socket connection was closed unexpectedly. " + MORE, url);
const unreachable = (e, url) => {
  if (e?.syscall === "getaddrinfo" || e?.code === "ENOTFOUND") return fault("ENOTFOUND", "getaddrinfo ENOTFOUND " + new URL(url).hostname, url, { syscall: "getaddrinfo", hostname: new URL(url).hostname, errno: -3008 });
  const code = e?.code ?? "ECONNREFUSED";
  if (code === "ENOENT") return fault(code, "ENOENT: Was there a typo in the url or port?", url);
  return fault(code, code + ": Unable to connect. Is the computer able to access the url?", url, { syscall: "connect" });
};

const basic = u => "Basic " + Buffer.from(decodeURIComponent(u.username) + ":" + decodeURIComponent(u.password)).toString("base64");
const noTLS = url => fault("EPROTO", "EPROTO: The TLS handshake failed. Does the server speak TLS on this port?", url);
// a handshake that came to nothing
class Refused {
  constructor(e) { this.e = e; }
  for(url) {
    const e = this.e, c = e?.code;
    return !c ? e ?? cut(url) : c === "ERR_TLS_CERT_ALTNAME_INVALID" ? during(c, url) : c === "EPROTO" ? noTLS(url) : c === "ECONNRESET" ? cut(url) : O.defineProperty(fault(c, e.message, url), "cause", { value: O.assign(new Error(e.message), { code: c }), writable: true, configurable: true, enumerable: false });
  }
}

// ---- connections that wait for their next request, by where they lead
const idle = new Map(), HIGH = 1 << 20;
class Line {
  constructor(key) { this.key = key; this.job = null; this.old = false; this.queue = []; this.sock = null; this.base = null; }
  // the handlers of its socket; t: the settings of TLS, done: what to call when it may be used
  hooks(t, done) {
    const l = this, h = {
      open(s) { l.sock = s; }, data(s, d) { l.job ? l.job.read(d) : s.terminate(); },
      drain() { l.flush(); l.job?.drained?.(); }, end(s) { l.ended = true; if (l.job) l.job.cut(); else s.terminate(); },
      close(s, e) { l.gone = true; l.fail ??= e; l.drop(); l.job?.cut(); }, error(s, e) { l.fail = e; }, connectError() {},
    };
    if (t) h.handshake = (s, ok, e) => { l.sock = s; if (ok && !(e && t.reject)) done.resolve(l); else { done.reject(new Refused(e)); s.terminate(); } };
    return h;
  }
  open(at) {
    const t = at.tls, done = t && Promise.withResolvers();
    return sockets.connect({ ...at, allowHalfOpen: true, socket: this.hooks(t, done) }).then(s => { this.sock = s; return t ? done.promise : this; });
  }
  // TLS inside of another line, which has become a tunnel
  inside(outer, t) {
    const done = Promise.withResolvers(), socket = this.hooks(t, done), o = outer.sock;
    if (!outer.tls) { outer.job = { read() {}, cut() {} }; this.sock = o.upgradeTLS({ tls: t, socket })[1]; return done.promise; }
    this.outer = outer;
    const pipe = { get destroyed() { return !!outer.gone; }, writableEnded: false, write(b) { outer.send(b); }, pause() { o.pause(); }, resume() { o.resume(); }, end() { if (!this.writableEnded) { this.writableEnded = true; if (!outer.queue.length) o.shutdown(); } } }, close = socket.close;
    socket.close = () => { close(); outer.kill(); };
    const [s, [data, end, shut]] = sockets.upgradeDuplexToTLS(pipe, { tls: t, socket, strict: true }, true);
    outer.job = { read: data, drained: () => { this.flush(); if (!this.queue.length) this.job?.drained?.(); }, cut() { end(); if (outer.gone) shut(); } };
    this.sock = s; this.base = o;
    return done.promise;
  }
  ref() { (this.base ?? this.sock).ref(); }
  pause() { this.sock.pause(); this.base?.pause(); }
  resume() { this.sock.resume(); this.base?.resume(); }
  send(d) { this.queue.push(typeof d === "string" ? Buffer.from(d, "latin1") : Buffer.from(d.buffer, d.byteOffset, d.byteLength)); this.flush(); }
  flush() {
    if (this.outer?.queue.length) return;    // it waits here, without what TLS would add
    while (this.queue.length) {
      const b = this.queue[0], n = this.sock.write(b);
      if (n < 0) { this.queue = []; break; }
      if (n < b.length) { this.queue[0] = b.subarray(n); return; }
      this.queue.shift();
    }
    const f = this.room; this.room = null; f?.();
  }
  roomy() { return this.queue.length ? new Promise(r => this.room = r) : null; }
  drop() { const l = idle.get(this.key), i = l ? l.indexOf(this) : -1; if (i >= 0) { l.splice(i, 1); if (!l.length) idle.delete(this.key); } }
  rest() { this.job = null; this.old = true; this.resume(); (this.base ?? this.sock).unref(); let l = idle.get(this.key); if (!l) idle.set(this.key, l = []); l.push(this); }
  kill() { this.job = null; this.drop(); this.room?.(); this.sock?.terminate(); }
}
// a line is used again only after the loop has turned twice: the end of it may have come right behind the last answer
const line = async (key, make, fresh) => {
  for (let l; !fresh && (l = idle.get(key));) {
    const c = l.pop();
    if (!l.length) idle.delete(key);
    c.ref();
    await new Promise(setImmediate); await new Promise(setImmediate);
    if (!c.gone) return c;
  }
  return make(new Line(key));
};

// ---- the body of an answer: kept until somebody wants it, and the socket waits when that is much
class Incoming {
  constructor(job) { this.job = job; this.got = []; this.size = 0; this.done = false; this.err = U; this.all = null; this.out = null; this.cell = null; }
  push(d) {
    if (this.out) { this.out.enqueue(new Uint8Array(d)); if (!(this.out.desiredSize > 0)) this.job.hold(true); return; }
    this.got.push(d); this.size += d.length;
    if (!this.all && this.size > HIGH) this.job.hold(true);
  }
  end() {
    if (this.done || this.err) return;
    this.done = true;
    if (this.out) { this.out.close(); this.out.byobRequest?.respond(0); } else if (this.all) this.all.resolve(this.take()); else if (this.cell) { this.cell.b = this.take(); this.cell.lazy = U; }
  }
  fail(e) { if (this.done || this.err) return; this.err = e; this.got = []; if (this.out) { this.idle = !N.streamState(this.web).dist; this.out.error(e); } else this.all?.reject(e); }
  take() { const b = this.got.length === 1 ? this.got[0] : Buffer.concat(this.got); this.got = []; return b; }
  read() { if (this.err) return Promise.reject(this.err); this.all = Promise.withResolvers(); this.job.hold(false); return this.all.promise; }
  stream() {
    const me = this;
    return this.web = new ReadableStream({ type: "bytes",
      start(c) { me.out = c; if (me.err) c.error(me.err); else { for (const d of me.got) c.enqueue(new Uint8Array(d)); me.got = []; } },
      pull() { me.job.hold(false); }, cancel() { me.done = true; me.job.leave(); } });
  }
}

// ---- one request on one line
const codings = s => s.toLowerCase().split(",").map(x => x.trim()).filter(x => x && x !== "identity");
const unpack = (kinds, job) => {
  const Z = N.builtin("zlib");
  let made = null;
  const body = job.body, make = first => {
    const k = kinds[0], z = k === "br" ? Z.createBrotliDecompress() : k === "zstd" ? Z.createZstdDecompress() : k === "deflate" && (first[0] & 15) !== 8 ? Z.createInflateRaw() : k === "deflate" ? Z.createInflate() : Z.createGunzip();
    z.on("data", d => body.push(d)); z.on("end", () => job.whole()); z.on("error", e => { if ((k === "br" || k === "zstd") && e.code === "Z_BUF_ERROR") { job.whole(); return; } body.fail(k === "br" ? during("BrotliDecompressionError", job.url) : k === "zstd" ? during("ZstdDecompressionError", job.url) : fault("ZlibError", "ZlibError: Decompression error: ZlibError", job.url)); job.leave(); });
    return z;
  };
  return { push(d) { (made ??= make(d)).write(d); }, end() { if (made) made.end(); else job.whole(); } };
};
class Job {
  constructor(l, r) {
    this.line = l; this.r = r; this.url = r.first; this.body = new Incoming(this); this.seen = false; this.over = false; this.sentAll = false; this.p = Promise.withResolvers(); this.list = [];
    const me = this, q = this.parser = new HTTPParser;
    q.initialize(HTTPParser.RESPONSE, {}, 1 << 30, 0);
    q[HEADERS] = h => { me.list.push(...h); };
    q[HEAD] = (major, minor, h, method, url, status, text, upgrade, keep) => me.head(status, text, h ? me.list.concat(h) : me.list, keep);
    q[BODY] = d => { (me.zip ?? me.body).push(Buffer.from(d)); };
    q[DONE] = () => { if (me.more) { me.more = false; me.list = []; return; } me.finished = true; me.zip ? me.zip.end() : me.whole(); };
    l.job = this;
  }
  head(status, text, h, keep) {
    if (status >= 100 && status < 200 && status !== 101) { this.more = true; return 1; }
    const H = new Headers, r = this.r;
    for (let i = 0; i < h.length; i += 2) H.append(h[i], h[i + 1]);
    const none = r.method === "HEAD" || status === 204 || status === 304 || status === 101;
    this.keep = keep && r.keep;
    this.seen = true;
    const kinds = r.decode && !none ? codings(H.get("content-encoding") ?? "") : [];
    if (kinds.length === 1 && ["gzip", "x-gzip", "deflate", "br", "zstd"].includes(kinds[0])) this.zip = unpack(kinds, this);
    else if (kinds.length && ["br", "zstd", "gzip", "deflate"].includes(kinds[0])) { this.p.reject(new Error("cxbun: fetch cannot decode content-encoding " + kinds.join(", ") + " yet")); this.leave(); return 1; }
    this.p.resolve({ status, text, headers: H, none, body: this.body, job: this });
    return none ? 1 : 0;
  }
  read(d) {
    const e = this.parser.execute(d);
    if (e instanceof Error && !this.over) this.broken(during("Malformed_HTTP_Response", this.url));
  }
  // the message is complete and unpacked
  whole() { this.body.end(); this.free(); }
  free() {
    if (this.over || !this.sentAll) return;
    this.over = true;
    this.r.quiet?.();
    const l = this.line;
    if (this.keep && !l.ended && !l.gone) l.rest(); else l.kill();
  }
  sent() { this.sentAll = true; if (this.finished && (!this.zip || this.body.done)) this.free(); }
  hold(on) { const l = this.line; if (this.over) return; if (on) l.pause(); else l.resume(); }
  cut() {
    if (this.over) return;
    if (this.seen && !this.finished) { this.parser.finish(); if (this.finished) { this.keep = false; this.sentAll = true; if (this.body.done) this.free(); return; } }
    if (this.finished) { this.sentAll = true; if (this.body.done) this.free(); return; }
    this.again = this.line.old && !this.seen;
    this.broken(this.line.fail?.code === "EPROTO" && !this.seen ? noTLS(this.url) : cut(this.url));
  }
  broken(e) { this.p.reject(e); this.body.fail(e); this.leave(); }
  // nobody wants the body, which is read to its end so that the line can serve again
  skip() { this.body.all = { resolve() {}, reject() {} }; }
  leave() { if (this.over) return; this.over = true; this.r.quiet?.(); this.line.kill(); }
}
const KNOWN = { "content-md5": "Content-MD5", dnt: "DNT", te: "TE", etag: "ETag", "www-authenticate": "WWW-Authenticate", "x-xss-protection": "X-XSS-Protection", "x-dns-prefetch-control": "X-DNS-Prefetch-Control", "sec-websocket-key": "Sec-WebSocket-Key", "sec-websocket-accept": "Sec-WebSocket-Accept", "sec-websocket-extensions": "Sec-WebSocket-Extensions", "sec-websocket-protocol": "Sec-WebSocket-Protocol", "sec-websocket-version": "Sec-WebSocket-Version" };
const said = new Map(O.entries(KNOWN));
const spelled = k => { let s = said.get(k); if (s === U) { s = k.replace(/(^|-)[a-z]/g, c => c.toUpperCase()); if (said.size < 500) said.set(k, s); } return s; };
const headText = (r, u) => {
  const through = r.proxy && !r.secure;
  let s = r.method + " " + (through ? u.origin : "") + u.pathname + u.search + " HTTP/1.1\r\n";
  const has = k => r.headers.has(k), skip = new Set(["content-length", "transfer-encoding"]);
  if (through) {
    const p = r.proxy;
    s += "Proxy-Connection: Keep-Alive\r\n";
    if ((p.username || p.password) && !has("proxy-authorization") && !p.more.some(x => x[0] === "proxy-authorization")) s += "Proxy-Authorization: " + basic(p) + "\r\n";
    for (const [k, v, as] of p.more) s += (as ?? spelled(k)) + ": " + v + "\r\n";
  }
  for (const [k, v, as] of N.headerList(r.headers, true)) if (!skip.has(k)) s += (as ?? spelled(k)) + ": " + v + "\r\n";
  if (!has("connection") && r.keep) s += "Connection: keep-alive\r\n";
  if (!has("user-agent")) s += "User-Agent: Bun/" + Bun.version + "\r\n";
  if (!has("accept")) s += "Accept: */*\r\n";
  if (!has("host")) s += "Host: " + u.host + "\r\n";
  if (!has("accept-encoding") && r.decode) s += "Accept-Encoding: gzip, deflate, br, zstd\r\n";
  if (r.stream) s += "Transfer-Encoding: chunked\r\n"; else if (r.bytes || !["GET", "HEAD", "TRACE"].includes(r.method) && METHODS.has(r.method)) s += "Content-Length: " + (r.bytes?.length ?? 0) + "\r\n";
  return s + "\r\n";
};
const METHODS = new Set(N.httpParser().allMethods);
const pour = async (job, r) => {
  const l = job.line, rd = r.stream.getReader();
  r.stop = e => { rd.cancel(e).catch(() => {}); };
  try {
    for (;;) {
      const { done, value } = await rd.read();
      if (job.over) { rd.cancel().catch(() => {}); return; }
      if (done) break;
      const b = typeof value === "string" ? Buffer.from(value) : N.bytesOf(value);
      if (!b.length) continue;
      l.send(b.length.toString(16) + "\r\n"); l.send(b); l.send("\r\n");
      await l.roomy();
    }
    l.send("0\r\n\r\n");
  } catch (e) { job.broken(e); return; }
  job.sent();
};
const safety = () => N.secure ?? N.load("secure")(N, G);
const numbers = new WeakMap();
let count = 0;
const number = o => { let n = numbers.get(o); if (!n) numbers.set(o, n = ++count); return n; };
const proxyText = (to, p) => {
  const own = k => p.more.find(x => x[0] === k)?.[1].trim(), auth = own("proxy-authorization") ?? (p.username || p.password ? basic(p) : undefined);
  let s = "CONNECT " + to + " HTTP/1.1\r\nHost: " + (own("host") ?? to) + "\r\nProxy-Connection: " + (own("proxy-connection") ?? "Keep-Alive") + "\r\n";
  if (auth !== undefined) s += "Proxy-Authorization: " + auth + "\r\n";
  for (const [k, v, as] of p.more) if (k !== "host" && k !== "proxy-connection" && k !== "proxy-authorization") s += (as ?? k) + ": " + v.trim() + "\r\n";
  return s + "\r\n";
};
// a proxy is asked for a tunnel to this place
const tunnel = (l, to, p, url) => {
  const { promise, resolve, reject } = Promise.withResolvers(), told = e => { N.define(e, "told", { value: true }); reject(e); };
  let got = "";
  l.job = {
    read(d) {
      got += Buffer.from(d).toString("latin1");
      const m = /^HTTP\/1\.[01] (\d{3}) ?([^\r\n]*)\r?\n/.exec(got);
      if (!got.includes("\r\n\r\n")) { if (got.length > 65536) told(during("Malformed_HTTP_Response", url)); return; }
      if (!m) told(during("Malformed_HTTP_Response", url)); else if (m[1][0] === "2") resolve(); else told(O.assign(new Error("Proxy refused to open a tunnel: " + m[1] + " " + m[2]), { code: "ERR_PROXY_TUNNEL" }));
    },
    cut() { told(cut(url)); },
  };
  l.send(proxyText(to, p));
  return promise;
};
// one exchange; a line that was kept and turns out to be closed is replaced once
const exchange = async r => {
  const u = new URL(r.url), safe = r.secure = u.protocol === "https:", port = +(u.port || (safe ? 443 : 80)), host = u.hostname.replace(/^\[|\]$/g, ""), p = r.proxy;
  const at = r.unix ? { unix: r.unix } : p ? { hostname: p.hostname.replace(/^\[|\]$/g, ""), port: +(p.port || (p.protocol === "https:" ? 443 : 80)) } : { hostname: host, port };
  let key = r.unix ? "unix:" + r.unix : at.hostname + ":" + at.port, t, tp;
  if (safe || p?.protocol === "https:") {
    if (r.tls === null) throw fault("FailedToOpenSocket", "FailedToOpenSocket: Was there a typo in the url or port?", r.first);
    const X = safety(), base = r.tls ?? X.settings({}, false), H1 = { protocols: new Uint8Array(Buffer.from("\x08http/1.1")) };
    if (safe) t = O.assign(X.aimed(base, host, r.check && (c => { const e = r.check(host, N.keys.legacy(c)); return e instanceof Error ? { own: e, code: "", reason: e.message } : null; })), H1);
    if (p?.protocol === "https:") tp = O.assign(X.aimed({ ...base, name: U }, at.hostname), H1);
    key += "|" + [number(base.ctx), base.name ?? "", base.reject, r.check ? number(r.check) : "", safe, !!tp].join();
  }
  if (p && safe) key += "|" + u.host + "|" + [p.username, p.password, JSON.stringify(p.more)].join("|");
  const make = async l => {
    if (!p || !safe) { at.tls = tp ?? t; return l.open(at); }
    const outer = new Line("");
    await outer.open({ ...at, tls: tp });
    outer.tls = !!tp;
    const drop = () => outer.kill();
    r.signal?.addEventListener("abort", drop, { once: true });
    try { await tunnel(outer, u.hostname + ":" + port, p, r.first); return await l.inside(outer, t); } catch (e) { outer.kill(); throw e; } finally { r.signal?.removeEventListener("abort", drop); }
  };
  for (let fresh = !r.keep; ; fresh = true) {
    let l;
    try { l = await line(key, make, fresh); } catch (e) { if (r.signal?.aborted) throw r.signal.reason; throw e instanceof Refused ? e.for(r.first) : e.told ? e : unreachable(e, r.first); }
    if (r.signal?.aborted) { l.kill(); throw r.signal.reason; }
    if (l.gone) continue;
    const job = new Job(l, r);
    if (r.signal) { const f = () => { r.stop?.(r.signal.reason); job.broken(r.signal.reason); }; r.signal.addEventListener("abort", f, { once: true }); r.quiet = () => r.signal.removeEventListener("abort", f); }
    const head = Buffer.from(headText(r, u), "latin1");
    if (r.stream) { l.send(head); pour(job, r); } else if (r.bytes?.length && r.bytes.length < 65536) { l.send(Buffer.concat([head, r.bytes])); job.sent(); } else { l.send(head); if (r.bytes?.length) l.send(r.bytes); job.sent(); }
    try { return await job.p.promise; } catch (e) { if (!job.again || fresh || r.stream) throw e; }
  }
};
const noProxy = (host, port) => { const E = process.env, no = (E.no_proxy ?? E.NO_PROXY ?? "").split(",").map(x => x.trim()).filter(Boolean); return no.some(x => x === "*" || host === x.replace(/^\./, "") || host.endsWith(x[0] === "." ? x : "." + x) || host + ":" + port === x); };
const proxyFor = (o, u) => {
  const E = process.env, q = o.proxy, given = typeof q === "string" ? q || U : q !== null && typeof q === "object" ? q instanceof URL ? q.href : q.url === U || q.url === null ? U : q.url instanceof URL ? q.url.href : q.url : U;
  const wrong = () => coded("ERR_INVALID_ARG_VALUE", "fetch() proxy URL is invalid"), p = given === U ? u.protocol === "https:" ? E.https_proxy || E.HTTPS_PROXY : E.http_proxy || E.HTTP_PROXY : given;
  if (given === U) {
    if (!p) return null;
    if (noProxy(u.hostname, u.port || (u.protocol === "https:" ? 443 : 80))) return null;
  }
  let r;
  try { if (typeof p !== "string" || !p) throw 0; r = new URL(p); if (!r.hostname && !p.includes("://")) r = new URL("http://" + p); } catch { throw wrong(); }    // `localhost:80` is a URL too, of a scheme nobody knows
  if (r.protocol !== "http:" && r.protocol !== "https:") throw during("UnsupportedProxyProtocol", u.href);
  r.more = given !== U && q.headers ? N.headerList(new Headers(q.headers), true) : [];
  return r;
};
const TYPES = ["content-encoding", "content-language", "content-location", "content-type"], SECRET = ["authorization", "cookie", "host", "proxy-authorization"];
const answer = (a, url, moved) => {
  const x = a.none ? { b: null } : { lazy: a.body, from: a.body }, n = a.headers.get("content-length");
  if (!a.none && n !== null) a.body.expected = +n;
  if (!a.none) { if (a.body.done) { x.b = a.body.take(); x.lazy = U; } else a.body.cell = x; }
  return Response[N.remade](x, { status: a.status, statusText: a.text, headers: a.headers }, { url, redirected: moved, type: "basic" });
};
const data = url => {
  const m = /^data:([^,]*?)(;\s*base64)?,(.*)$/is.exec(url.replace(/#.*$/s, ""));
  if (!m) throw coded("ERR_INVALID_URL", "fetch() URL is invalid");
  const raw = Buffer.from(m[3].replace(/%([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))), "latin1"), b = m[2] ? Buffer.from(raw.toString("latin1").replace(/\s/g, ""), "base64") : raw;
  return Response[N.remade]({ b }, { status: 200, statusText: "OK", headers: { "content-type": m[1] || "text/plain;charset=US-ASCII" } }, { url, type: "basic" });
};
async function run(input, o) {
  if (input === U) throw coded("ERR_MISSING_ARGS", "The \"input\" argument must be specified");
  const from = input instanceof Request ? input : null;
  o = o === null || typeof o !== "object" ? {} : N.given(o);
  let url = from ? from.url : String(input instanceof URL ? input.href : typeof input === "object" && typeof input?.url === "string" ? input.url : input), u;
  if (!url) throw coded("ERR_INVALID_URL", "fetch() URL must not be a blank string.");
  try { u = new URL(url); } catch { throw coded("ERR_INVALID_URL", "fetch() URL is invalid"); }
  if (u.protocol === "data:") return data(u.href.replace(/#.*$/s, ""));
  if (u.protocol === "blob:") { const s = u.href.replace(/#.*$/s, ""), b = N.objectURL.find(s); if (!b) throw coded("ERR_INVALID_ARG_VALUE", "Failed to resolve " + s); return Response[N.remade]({ blob: b }, { status: 200, statusText: "", headers: b.type ? { "content-type": N.makeBody(b).type } : {} }, { url: s, type: "basic" }); }
  if (u.protocol === "file:") { const f = Bun.file(N.builtin("url").fileURLToPath(u)); if (!await f.exists()) throw O.assign(new TE("Failed to open file"), { code: "ENOENT", path: f.name }); return Response[N.remade]({ blob: f }, { status: 200, statusText: "", headers: { "content-type": f.type } }, { url: u.href.replace(/#.*$/s, ""), type: "basic" }); }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw coded("ERR_INVALID_ARG_VALUE", "protocol must be http:, https: or s3:");
  const m = o.method === U ? from ? from.method : "GET" : String(o.method), up = m.toUpperCase();
  const r = { method: METHODS.has(up) ? up : m, headers: new Headers(o.headers ?? from?.headers ?? U), decode: o.decompress !== false, keep: o.keepalive !== false && !/close/i.test(new Headers(o.headers ?? from?.headers ?? U).get("connection") ?? ""), signal: o.signal ?? (from ? N.signalOf(from) : U) ?? null, unix: o.unix };
  if (r.signal !== null && !(r.signal instanceof AbortSignal)) throw coded("ERR_INVALID_ARG_TYPE", "signal is not of type AbortSignal.");
  const x = o.body !== U && o.body !== null ? N.makeBody(o.body) : from ? N.bodyOf(from) : { b: null };
  if (x.b !== null && (r.method === "GET" || r.method === "HEAD")) throw coded("ERR_INVALID_ARG_VALUE", "fetch() request with GET/HEAD method cannot have body.");
  if (r.signal?.aborted) throw r.signal.reason;
  if (x.type && !x.text && !x.guess && !r.headers.has("content-type")) r.headers.set("content-type", x.type);
  if (x.s) { if (x.s.locked || N.streamState(x.s).dist) throw coded("ERR_BODY_ALREADY_USED", "Body already used"); r.stream = x.s; } else if (x.b !== null) r.bytes = await N.readBody(x);
  if (u.username || u.password) { if (!r.headers.has("authorization")) r.headers.set("authorization", basic(u)); }
  const redirect = o.redirect ?? from?.redirect ?? "follow";
  const clean = v => { const w = new URL(v); w.hash = ""; return w.href; };
  r.url = r.first = clean(u);
  if (o.tls === true || o.tls !== null && typeof o.tls === "object") {
    const X = safety(), f = o.tls.checkServerIdentity;
    if (f !== U && typeof f !== "function") throw coded("ERR_INVALID_ARG_TYPE", "The \"tls.checkServerIdentity\" property must be of type function. Received " + typeof f);
    r.check = f;
    try { r.tls = X.settings({ ...X.strict(o.tls === true ? {} : o.tls), ALPNProtocols: U }, false); } catch (e) { if (e?.code === "ERR_INVALID_ARG_TYPE") throw e; r.tls = null; }
  }
  for (let n = 0; ; n++) {
    r.proxy = proxyFor(o, new URL(r.url));
    const a = await exchange(r), to = a.headers.get("location");
    if (![301, 302, 303, 307, 308].includes(a.status) || to === null || redirect === "manual") return answer(a, r.url, n > 0);
    a.job.skip();
    if (redirect === "error") throw during("UnexpectedRedirect", r.first);
    if (n >= 127) throw fault("TooManyRedirects", "TooManyRedirects: The response redirected too many times. " + MORE, r.first);
    const turns = a.status === 303 && r.method !== "HEAD" || a.status < 303 && r.method === "POST";
    if (r.stream && !turns) throw new TE("Request body is a ReadableStream and cannot be replayed for this redirect");
    let next;
    try { next = new URL(Buffer.from(to, "latin1").toString(), r.url); } catch { throw during("RedirectURLInvalid", r.first); }
    if (next.protocol !== "http:" && next.protocol !== "https:") throw during("UnsupportedRedirectProtocol", r.first);
    if (turns && r.method !== "GET") { r.method = "GET"; r.bytes = r.stream = U; for (const k of TYPES) r.headers.delete(k); }
    if (next.origin !== new URL(r.url).origin) for (const k of SECRET) r.headers.delete(k);
    r.url = clean(next);
  }
}
const made = { fetch(input, init) { return run(input, init); } }.fetch;
N.define(made, "length", { value: 1, configurable: true });
const warm = { preconnect(url) { if (url === U) throw new TE("fetch.preconnect expects 1 argument"); const u = new URL(String(url)); if (u.protocol === "http:") { const at = { hostname: u.hostname.replace(/^\[|\]$/g, ""), port: +(u.port || 80) }; new Line(at.hostname + ":" + at.port).open(at).then(l => l.rest(), () => {}); } } }.preconnect;
made.preconnect = warm;
const second = { fetch(input, init) { return run(input, init); } }.fetch;
N.define(second, "length", { value: 1, configurable: true });
second.preconnect = warm;
return { fetch: made, bun: second, Incoming, spelled, Line, Refused, unreachable, proxyText, noProxy };
