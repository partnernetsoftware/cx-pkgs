// The listener under http.Server. Bun's node:_http_server asks Bun.serve for one and gives it a handler for requests that
// native code has parsed. Here every connection is a net.Socket that gets Node's own listener, which is in the same file:
// HTTPParser (js/http.js) reads, and the response writes to the socket.
const Listener = N.socketPart(), U = undefined;
// Until its handshake is done a connection has what Bun calls its HTTP handle: http.Server leaves it alone while that is there.
let mark = null;
const guarded = f => (srv, c) => {
  const h = N.beforeHTTP = { stopParsing() {}, closeIfIdle() {}, detachParser() {} };
  try { f(srv, c); } finally { N.beforeHTTP = U; }
  mark ??= Object.getOwnPropertySymbols(c).find(k => c[k] === h);
};
class HTTPServer {
  #l; #address; #safe;
  constructor(o) {
    const h = { data() {}, drain: U }, at = { socket: h, allowHalfOpen: true, ipv6Only: o.ipv6Only, reusePort: o.reusePort };
    if (o.fd !== U) at.fd = o.fd; else if (o.unix) at.unix = o.unix; else { at.hostname = o.hostname ?? "::"; at.port = o.port ?? 0; }
    this.#safe = !!o.tls;
    if (o.tls) at.tls = o.tls;
    this.#l = Listener.listen(at);
    N.define(this, N.under, { value: this.#l });
    const a = {};
    this.#address = o.unix ? o.unix : this.#l.getsockname(a) === 0 && a.family ? { address: a.address, family: a.family, port: a.port } : null;
  }
  get id() { return ""; }
  get address() { return this.#address; }
  get hostname() { return this.#l.hostname; }
  get port() { return this.#l.port; }
  get development() { return false; }
  get pendingRequests() { return 0; }
  ref() { this.#l.ref(); return this; }
  unref() { this.#l.unref(); return this; }
  closeIdleConnections() { return 0; }    // http.Server closes those of its own parsers
  stop(all) { this.#l.stop(!!all); return Promise.resolve(); }
  // the handlers of node:net for the sockets that are accepted
  take(handlers, data, alpn) {
    const l = this.#l;
    if (alpn?.length) Listener.setProtocols(l, N.bytesOf(alpn).slice());
    l.data = data;
    l.reload({ socket: handlers, foreign: true });    // a handshake asks the socket, not the listener
    // http.Server hooks in where a socket is accepted, for connections that native code parses. None is.
    const own = o => Object.getOwnPropertySymbols(o), server = own(data._handle).map(k => data._handle[k]).find(v => v && typeof v === "object");
    for (const k of own(server)) { const v = server[k]; if (v && typeof v === "object") for (const q of own(v)) {
      if (q.description === "kOnAccepted") v[q] = this.#safe ? guarded(v[q]) : U;
      if (q.description === "kOnSecure" && this.#safe) v[q] = (srv, c) => { if (mark) c[mark] = U; };
    } }
  }
}
// ---- Bun.serve. The checks, the order of the headers and the answers for errors follow Bun 1.5.0.
const O = Object, TE = TypeError, Buffer = N.builtin("buffer").Buffer, { Response, Request, Headers } = G, { HTTPParser } = N.httpParser(), { Incoming, spelled } = N.client();
const STATUS0 = " with status 0. HTTP status codes must be between 100 and 999 (Response.error() returns status 0).", nullBody = s => s === 204 || s === 205 || s === 304;
const HEADERS = HTTPParser.kOnHeaders, HEAD = HTTPParser.kOnHeadersComplete, BODY = HTTPParser.kOnBody, DONE = HTTPParser.kOnMessageComplete, CODES = { ...N.builtin("http").STATUS_CODES, 306: "Switch Proxy" };
const bad = m => { const e = new TE(m); N.define(e, "code", { value: "ERR_INVALID_ARG_TYPE", writable: true, configurable: true }); return e; };
const NEEDS = `Bun.serve() needs either:

  - A routes object:
     routes: {
       "/path": {
         GET: (req) => new Response("Hello")
       }
     }

  - Or a fetch handler:
     fetch: (req) => {
       return new Response("Hello")
     }

Learn more at https://bun.com/docs/api/http`;
const ROUTES = `'routes' expects a Record<string, Response | HTMLBundle | {[method: string]: (req: BunRequest) => Response|Promise<Response>}>

To bundle frontend apps on-demand with Bun.serve(), import HTML files.

Example:

\`\`\`js
import { serve } from "bun";
import app from "./app.html";

serve({
  routes: {
    "/index.json": Response.json({ message: "Hello World" }),
    "/app": app,
    "/path/:param": (req) => {
      const param = req.params.param;
      return Response.json({ message: \`Hello \${param}\` });
    },
    "/path": {
      GET(req) {
        return Response.json({ message: "Hello World" });
      },
      POST(req) {
        return Response.json({ message: "Hello World" });
      },
    },
  },

  fetch(request) {
    return new Response("fallback response");
  },
});
\`\`\`

See https://bun.com/docs/api/http for more information.`;

// ---- the routes: a part that is written out goes before :name, and that before *
const METHODS = new Set(N.httpParser().allMethods);
const table = R => {
  const out = [];
  if (R === U || R === null) return out;
  if (typeof R !== "object") throw bad(ROUTES);
  for (const path of O.keys(R)) {
    let v = R[path];
    if (v === U) continue;
    if (path[0] !== "/") throw bad("Invalid route \"" + path + "\". Path must start with '/'");
    const parts = path.slice(1).split("/"), names = parts.filter(x => x[0] === ":").map(x => x.slice(1));
    if (new Set(names).size !== names.length) throw bad("Support for duplicate route parameter names is not yet implemented.");
    const one = f => { if (typeof f === "function") return f; if (f instanceof Response) { if (!f.status) throw bad("Cannot use a Response" + STATUS0.replace(" with status 0", " with status 0 as a static route")); return new Still(f); } throw bad(ROUTES); };
    let by = null, all = null;
    if (v === false) all = false;
    else if (typeof v === "function" || v instanceof Response) all = one(v);
    else if (v !== null && typeof v === "object" && O.keys(v).length && O.keys(v).every(k => METHODS.has(k))) { by = {}; for (const k of O.keys(v)) by[k] = one(v[k]); if (by.GET && !by.HEAD) by.HEAD = by.GET; }
    else throw bad(ROUTES);
    out.push({ parts, by, all, rank: parts.map(x => x[0] === ":" ? "1" : x === "*" ? "2" : "0").join("") });
  }
  return out.sort((a, b) => a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0);
};
const plain = s => { try { return decodeURIComponent(s); } catch { return s; } };
const Params = Object.create(null, { [Symbol.toStringTag]: { value: "RequestParams" } });
const matches = (parts, at) => {
  const got = Object.create(Params);
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (p === "*" && i === parts.length - 1) return at.length >= i ? got : null;
    if (i >= at.length) return null;
    if (p[0] === ":") { if (at[i] === "") return null; got[p.slice(1)] = plain(at[i]); } else if (p !== "*" && p !== at[i] && p !== plain(at[i])) return null;
  }
  return parts.length === at.length ? got : null;
};
// an answer that is always the same: its bytes are taken once
// the bytes of a body of which only the stream was asked for
const solid = x => { const t = x.s && !x.s.locked && N.streamState(x.s); return t?.kept && !t.dist ? { ...x, s: U, ...t.kept } : x; };
const isFile = b => typeof b.exists === "function";
class Still {
  constructor(r) {
    const x = solid(N.bodyOf(r));
    if (r.bodyUsed || x.s || x.lazy) throw bad("Body must be fully buffered before it can be used in a static route. Consider calling new Response(await response.blob()) to buffer the body.");
    this.status = r.status; this.headers = new Headers(r.headers); this.blob = x.blob && isFile(x.blob) ? x.blob : null;
    this.bytes = this.blob || x.b === null ? null : x.b ? N.bytesOf(x.b) : N.bytesOf(x.blob[N.stored]());
    if (x.type && !this.headers.has("content-type")) this.headers.set("content-type", x.type);
    if (this.bytes && (this.status === 200 || this.status === 205) && !this.headers.has("etag")) this.tag = "\"" + N.builtin("crypto").createHash("sha1").update(this.bytes).digest("hex").slice(0, 16) + "\"";
  }
}

// ---- one request and its answer
let day = 0, date = "";
const now = () => { const t = Math.floor(Date.now() / 1000); if (t !== day) { day = t; date = new Date(t * 1000).toUTCString(); } return date; };
const late = (w, fails) => { if (fails) N.reported(w); else N.write(2, N.report(w)); };    // FAILS: the program ends with 1 when it is done
class Exchange {
  constructor(c, method, target, H, keep, minor) {
    this.c = c; this.method = method; this.target = target; this.headers = H; this.keep = keep && method !== "CONNECT"; this.minor = minor; this.body = null; this.size = 0; this.state = 0;    // 1: its head has gone, 2: all of it has
  }
  hold(on) { const s = this.c.sock; if (this.read) return; if (on) s.pause(); else { this.promise(); s.resume(); } }
  promise() { if (this.expects && !this.state) { this.expects = false; this.c.send("HTTP/1.1 100 Continue\r\n\r\n"); } }
  leave() { this.body.all = { resolve() {}, reject() {} }; this.body.out = null; this.c.sock.resume(); }
  request() {
    const host = this.headers.get("host"), abs = /^https?:\/\/[^\/?#]*/i.exec(this.target), path = abs ? this.target.slice(abs[0].length) || "/" : this.target;
    const url = host && !/[\/\\\s?#@]/.test(host) ? (this.c.srv.tls ? "https://" : "http://") + host + (path[0] === "/" ? path : "/" + path) : path, me = this;
    const q = N.requestOf({ url: (() => { try { return new URL(url).href; } catch { return path; } })(), method: this.method, headers: this.headers, body: this.cell ?? { b: null }, signal: () => (me.ac ??= new AbortController, me.gone && me.ac.abort(), me.ac.signal) });
    this.c.srv.asked.set(q, this); N.askedOf.set(q, this);
    return q;
  }
  // the lines of the head; LEN: how long the body is, -1: in chunks, null: it has none to speak of
  head(status, H, auto, len, more, small) {
    let s = "HTTP/1.1 " + status + " " + (CODES[status] ?? "HM") + "\r\n", closes = !this.keep;
    const l = N.headerList(H);
    for (const [k, v] of l) if (k === "set-cookie") s += "set-cookie: " + v + "\r\n";
    for (const [k, v, as] of l) { if (k === "set-cookie" || k === "content-length" || k === "transfer-encoding") continue; if (k === "content-type" && v === this.drop) continue; if (k === "connection" && /close/i.test(v)) { closes = true; this.said = true; } if (k === "date") this.dated = true; s += (k === "content-type" && v === auto ? this.cap ? "Content-Type" : k : as ?? spelled(k)) + ": " + v + "\r\n"; }
    if (this.route) for (const v of N.cookies().lines(this.route)) s += "Set-Cookie: " + v + "\r\n";
    if (auto && !H.has("content-type")) s += (this.cap ? "Content-Type: " : "content-type: ") + auto + "\r\n";
    if (this.since) s += "last-modified: " + this.since + "\r\n";
    if (small && !this.is && len >= 0 && len !== null) s += "content-length: " + len + "\r\n";
    for (const [k, v] of more ?? []) if (!H.has(k)) s += k + ": " + v + "\r\n";
    if (small && this.is && len >= 0 && len !== null) s += "Content-Length: " + len + "\r\n";
    if (this.extra) s += this.extra;
    if (!this.dated) s += "Date: " + now() + "\r\n";
    if (closes) { this.keep = false; if (!this.said) s += "Connection: close\r\n"; }
    if (len === -1) { if (this.minor === 0) this.keep = false; else s += "Transfer-Encoding: chunked\r\n"; } else if (len !== null && !small) s += "Content-Length: " + len + "\r\n";
    this.state = 1;
    return s + "\r\n";
  }
  whole(status, H, auto, bytes, more, small) {
    if (status === 205) bytes = null;
    const none = this.method === "HEAD" || status === 204 || status === 304 || status < 200;
    const head = Buffer.from(this.head(status, H, auto, status === 204 || status === 304 || status < 200 ? null : bytes ? bytes.length : 0, more, small ?? this.method === "HEAD"), "latin1");
    if (none || !bytes?.length) this.c.send(head); else if (bytes.length < 65536) this.c.send(Buffer.concat([head, bytes])); else { this.c.send(head); this.c.send(bytes); }
    this.finish();
  }
  still(r) {
    this.is = !r.blob; this.cap = true;
    const more = r.tag ? [["etag", r.tag]] : U;
    if (r.tag ?? r.headers.get("etag")) { const t = r.tag ?? r.headers.get("etag"), want = this.headers.get("if-none-match"); if (want && (want.trim() === "*" || want.split(",").some(x => x.trim().replace(/^W\//, "") === t.replace(/^W\//, "")))) return this.whole(304, r.headers, U, null, more); }
    if (r.blob) return this.file(r.status, r.headers, r.blob, true);
    this.whole(r.status, r.headers, U, r.bytes, more);
  }
  async file(status, H, f, still) {
    if (!await f.exists()) {
      if (!still && this.c.srv.o.error && !this.erred) { let e; try { const m = N.builtin("fs"); m.closeSync(m.openSync(f.where_())); } catch (x) { e = x; } if (e) return this.failed(e); }
      return this.whole(404, new Headers, U, null, U, false);
    }
    let [a0, b0] = f.range_();
    const whole = a0 === 0 && b0 === Infinity ? f.size : Bun.file(f.where_()).size;
    a0 = Math.min(a0, whole); b0 = Math.max(a0, Math.min(b0, whole));
    const part = a0 > 0 || b0 < whole;
    if (still) {
      const t = Math.floor(f.lastModified / 1000) * 1000, want = Date.parse(this.headers.get("if-modified-since") ?? "");
      this.since = new Date(t).toUTCString();
      if (status === 200 && want >= t && (this.method === "GET" || this.method === "HEAD") && !this.headers.has("if-none-match")) return this.whole(304, H, f.type, null);
    } else {
      this.cap = [...H.keys()].some(k => k !== "content-type");
      if (part) { const has = H.has("content-range"); return this.whole(206, H, f.type, this.method === "HEAD" ? { length: b0 - a0 } : await f.bytes(), has ? [] : [["content-range", "bytes " + a0 + "-" + Math.max(a0, b0 - 1) + "/*"]], true); }
    }
    const n = f.size, m = status === 200 && !part && /^bytes=(\d*)-(\d*)$/.exec(this.headers.get("range") ?? "");
    let d = f, more = [];
    if (m && (m[1] || m[2])) {
      const a = m[1] ? +m[1] : Math.max(0, n - +m[2]), b = m[1] && m[2] ? Math.min(n - 1, +m[2]) : n - 1;
      if (a > b || a >= n) this.drop = f.type;
      if (a > b || a >= n) return this.whole(416, H, U, null, [["content-range", "bytes */" + n], ["accept-ranges", "bytes"]]);
      status = 206; d = f.slice(a, b + 1); more = [["content-range", "bytes " + a + "-" + b + "/" + n], ["accept-ranges", "bytes"]];
      return this.whole(status, H, f.type, this.method === "HEAD" ? { length: b + 1 - a } : await d.bytes(), more, true);
    }
    this.whole(status, H, f.type, this.method === "HEAD" ? { length: n } : await d.bytes(), more, true);
  }
  async answer(r) {
    if (this.state || this.c.gone) return;
    let x = N.bodyOf(r), soft = false;
    const H = r.headers, status = r.status;
    if (!status) return this.failed(new Error("Cannot send a Response" + STATUS0));
    const only = this.method === "HEAD", spent = r.bodyUsed;
    if (spent && !only) return this.failed(N.coded(TypeError, "ERR_BODY_ALREADY_USED", x.s ? "Body already used" : "Response body already used. A Response body can only be sent once; create a new Response for each request."));
    if (x.s?.locked && !only) return this.failed(N.coded(Error, "ERR_STREAM_CANNOT_PIPE", "Stream already used, please create a new one"));
    if (nullBody(status)) {
      if (x.s || x.lazy) { x.used = true; (x.s ?? x.lazy.stream()).cancel().catch(() => {}); }
      if (status === 304 && /^\d+$/.test(H.get("content-length") ?? "")) this.extra = "content-length: " + H.get("content-length") + "\r\n";
      this.drop = x.type ?? x.blob?.type;
      return this.whole(status, H, U, null, U, false);
    }
    if (this.method === "HEAD" && x.lazy?.again && !x.failed) { this.c.send(this.head(status, H, x.type, -1)); return this.finish(); }
    x.used = x.b !== null;
    { const y = solid(x); if (y !== x) { x.s.getReader(); x = y; } }
    const auto = x.type;
    if (x.b === null || only && spent && !x.s && !x.lazy) {
      if (!only) return this.whole(status, H, U, null);
      // how long the answer to a GET would be is not known
      const te = H.has("transfer-encoding"), cl = te ? null : H.get("content-length");
      if (cl !== null && /^\d+$/.test(cl)) this.extra = "content-length: " + cl + "\r\n"; else if (!te && this.keep && !H.has("connection")) this.extra = "Connection: keep-alive\r\n";
      this.c.send(this.head(status, H, U, te ? -1 : null));
      return this.finish();
    }
    if (x.blob && isFile(x.blob)) return this.file(status, H, x.blob);
    if (x.b || x.blob) { const b = N.bytesOf(x.b ?? x.blob[N.stored]()); return this.whole(status, H, !b.length && x.text ? U : auto ?? (!b.length ? U : x.blob ? "text/plain;charset=utf-8" : "application/octet-stream"), b); }
    if (x.lazy) { soft = !!x.lazy.again; x.s = x.lazy.stream(); x.lazy = U; }
    if (this.method === "HEAD") { this.c.send(this.head(status, H, auto, -1)); x.s.cancel().catch(() => {}); return this.finish(); }
    await this.pour(x.s, status, H, auto, soft);
  }
  // what a stream has at once goes with its length, the rest in chunks
  async pour(s, status, H, auto, soft) {
    const rd = s.getReader(), have = [], c = this.c;
    this.stop = e => { rd.cancel(e).catch(() => {}); };
    let open = false;
    const chunk = b => { if (this.minor === 0) c.send(b); else { c.send(b.length.toString(16) + "\r\n"); c.send(b); c.send("\r\n"); } };
    const begin = () => { if (open || this.state || c.gone) return; open = true; c.send(this.head(status, H, auto, -1)); for (const b of have) chunk(b); have.length = 0; };
    const turn = setImmediate(begin);
    try {
      for (;;) {
        const { done, value } = await rd.read();
        if (c.gone) { clearImmediate(turn); return; }
        if (done) break;
        const b = typeof value === "string" ? Buffer.from(value) : N.bytesOf(value);
        if (!b.length) continue;
        if (open) { chunk(b); await c.roomy(); } else { have.push(b); if (have.length > 16) { clearImmediate(turn); begin(); } }
      }
    } catch (e) { clearImmediate(turn); this.stop = U; if (soft && !this.state) return this.failed(e); if (!c.gone) { if (e !== U) late(e); c.kill(); } return; }
    clearImmediate(turn);
    this.stop = U;
    if (!open) return this.whole(status, H, auto, Buffer.concat(have));
    if (this.minor !== 0) c.send("0\r\n\r\n");
    this.finish();
  }
  failed(e) {
    const srv = this.c.srv;
    if (this.erred) return this.broke(this.first);
    if (srv.o.error) {
      this.erred = true; this.first = e;
      let r;
      try { r = srv.o.error.call(srv.me, e); } catch (x) { return this.broke(x); }
      if (this.left) return;
      if (r instanceof Promise) { r.then(v => v instanceof Response ? this.answer(v) : this.broke(e), x => this.broke(x)); return; }
      if (r instanceof Response) return this.answer(r);
    }
    this.broke(e);
  }
  broke(e) {
    if (this.c.gone) return;
    late(e, true);
    if (this.state) { this.c.kill(); return; }
    const H = new Headers, text = this.c.srv.dev ? "<!doctype html>\n<title>Error</title><pre>" + Bun.escapeHTML(N.inspect(e)) + "</pre>" : "Something went wrong!";
    this.whole(500, H, this.c.srv.dev ? "text/html;charset=utf-8" : "text/plain", Buffer.from(text));
  }
  result(r) {
    if (r instanceof Promise) { r.then(v => this.result(v), e => this.failed(e)); return; }
    if (r instanceof Response) { this.answer(r).catch(e => this.broke(e)); return; }
    if (this.taken || this.c.gone) return;
    let t;
    try { t = N.inspect(r); } catch (e) { N.write(2, "error: Expected a Response object\n"); this.failed(e); return; }
    N.write(2, "error: Expected a Response object, but received '" + t + "'\n");
    if (this.c.srv.dev) this.whole(200, new Headers, "text/plain;charset=utf-8", Buffer.from("Welcome to Bun! To get started, return a Response object.")); else this.whole(204, new Headers, U, null);
  }
  run() {
    const srv = this.c.srv, abs = /^https?:\/\/[^\/?#]*/i.exec(this.target), path = (abs ? this.target.slice(abs[0].length) || "/" : this.target).replace(/[?#].*$/s, "");
    let f = srv.o.fetch, params = null, own = null;
    if (srv.routes.length) {
      const at = path.slice(1).split("/");
      for (const r of srv.routes) { const g = matches(r.parts, at); if (!g) continue; const h = r.by ? r.by[this.method] : r.all; if (h === U) continue; if (h !== false) { own = h; params = g; } break; }
    }
    if (own instanceof Still) { this.still(own); return; }
    if (!own && !f) { this.whole(404, new Headers, U, null); return; }
    const q = this.request();
    if (own) { this.route = N.cookies().route(q, params); f = own; }
    let r;
    try { r = f.call(srv.me, q, srv.me); } catch (e) { this.failed(e); return; }
    if (this.left) return;    // nobody waits for what the handler of a WebSocket returns: a promise it rejects stays unhandled
    this.result(r);
  }
  finish() { this.state = 2; if (this.read || !this.body) this.c.next(this); else { this.expects = false; if (!this.body.out) this.body.all ??= { resolve() {}, reject() {} }; this.c.sock.resume(); } }
}
class Conn {
  constructor(srv, sock) {
    this.srv = srv; this.sock = sock; this.early = null; this.list = []; this.queue = []; this.gone = false; this.room = null;
    const p = this.parser = new HTTPParser, me = this;
    let more = [], path = "", x = null;    // a head of many lines, or one that came in parts, is given in pieces
    p.initialize(HTTPParser.REQUEST, {}, N.maxHTTPHeader(), 0);
    p[HEADERS] = (h, u) => { if (x && !x.ended) return; more.push(...h); path += u; };
    p[HEAD] = (major, minor, h, method, u, a, b, upgrade, keep) => {
      const url = path + (u ?? "");
      path = "";
      const H = new Headers, l = h ? more.concat(h) : more;
      more = [];
      for (let i = 0; i < l.length; i += 2) H.append(l[i], l[i + 1]);
      if (minor === 1 && !H.has("host")) { me.refuse(); return 0; }
      x = new Exchange(me, typeof method === "string" ? method : N.httpParser().allMethods[method], url, H, keep, minor);
      const n = H.get("content-length"), body = H.has("transfer-encoding") || n !== null && +n > 0;
      const idle = +n > srv.limit && (x.method === "GET" || x.method === "HEAD") && /100-continue/i.test(H.get("expect") ?? "");    // a body that will not come
      if (idle) { x.keep = false; x.read = true; }
      if (+n > srv.limit && !idle) { x.keep = false; me.list.push(x); me.only("413 Request Entity Too Large"); return 0; }
      if (body && !idle) { x.body = new Incoming(x); x.cell = x.body.cell = { lazy: x.body }; x.expects = /100-continue/i.test(H.get("expect") ?? ""); if (x.expects) x.promise(); } else x.read = true;
      // a proxy may have dropped `Connection`, so `Upgrade` alone will do
      x.ups = srv.hub !== null && (upgrade || !body && /(^|,)[ \t]*websocket[ \t]*(,|$)/i.test(H.get("upgrade") ?? ""));
      me.list.push(x);
      if (me.list.length === 1) me.start(x);
      return x.ups && !upgrade ? 2 : 0;
    };
    p[BODY] = d => { if (!x?.body) return; x.size += d.length; if (x.size > srv.limit) { x.keep = false; if (!x.state) me.only("413 Payload Too Large"); return; } x.body.push(Buffer.from(d)); };
    p[DONE] = () => { if (x) x.ended = true; if (x?.body) { x.read = true; x.body.end(); if (x.state === 2) me.next(x); } };
  }
  start(x) { this.srv.pending++; this.sock.timeout(0); x.run(); }
  next(x) {
    if (this.list[0] !== x || x.past) return;
    x.past = true;
    this.srv.pending--;
    this.list.shift();
    if (!x.keep || this.srv.stopping) { this.shut(); return; }
    if (this.wrong && !this.list.length) { this.refuse(); return; }
    this.sock.timeout(this.srv.idle);
    if (this.early) { const e = this.early; this.early = null; if (!this.list.length) queueMicrotask(() => this.read(e)); }
    if (this.list.length) { const y = this.list[0]; queueMicrotask(() => { if (!this.gone) this.start(y); }); } else this.srv.calm();
  }
  only(line) { if (this.gone) return; for (const x of this.list) { x.state = 2; x.taken = true; } this.send("HTTP/1.1 " + line + "\r\nDate: " + now() + "\r\nConnection: close\r\n\r\n"); this.shut(); }
  // what was asked in full before the fault is answered first
  refuse() { if (this.list.length && this.list.every(x => x.ended)) { this.wrong = true; return; } this.send("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n"); this.shut(); }
  read(d) {
    if (this.closing || this.gone || this.wrong) return;
    if (this.list.at(-1)?.ups) { this.early = this.early ? Buffer.concat([this.early, d]) : Buffer.from(d); return; }    // behind the head of a request that may become a WebSocket
    const e = this.parser.execute(d);
    if (this.gone) { const p = this.sock.data; if (p !== this && e < d.length) p.behind(Buffer.from(d.subarray(e))); return; }
    if (e instanceof Error) { if (!this.closing && !this.gone) this.refuse(); } else if (e < d.length && this.list.length) this.early = Buffer.from(d.subarray(e));
  }
  // its socket goes to a WebSocket: what came behind the head is the answer
  leave(x) { const e = this.early; this.early = null; this.gone = true; this.srv.pending--; this.srv.conns.delete(this); this.list = []; this.queue = []; x.state = 2; x.taken = x.left = true; return e; }
  send(d) { if (this.gone || this.closing) return; this.queue.push(typeof d === "string" ? Buffer.from(d, "latin1") : Buffer.from(d.buffer, d.byteOffset, d.byteLength)); this.flush(); }
  flush() {
    while (this.queue.length) {
      const b = this.queue[0], n = this.sock.write(b);
      if (n < 0) { this.queue = []; break; }
      if (n < b.length) { this.queue[0] = b.subarray(n); return; }
      this.queue.shift();
    }
    const f = this.room; this.room = null; f?.();
    if (this.closing) this.sock.end();
  }
  roomy() { return this.queue.length ? new Promise(r => this.room = r) : null; }
  shut() { if (this.closing) return; this.closing = true; this.flush(); }
  kill() { this.sock.terminate(); }
  closed() {
    if (this.gone) return;
    this.gone = true;
    this.srv.conns.delete(this);
    const x = this.list[0], e = new DOMException("The connection was closed.", "AbortError");
    if (x) { this.srv.pending--; x.gone = true; x.stop?.(e); x.body?.fail(e); if (!x.past && x.state !== 2) x.ac?.abort(e); }
    this.list = [];
    this.room?.();
    this.srv.calm();
  }
}
const check = (o, old) => {
  const R = table(o.routes ?? o.static), f = o.fetch ?? U;
  if (f !== U && typeof f !== "function") throw bad("Expected fetch() to be a function");
  if (o.error !== U && o.error !== null && typeof o.error !== "function") throw bad("Expected error to be a function");
  if (!f && !R.length && !old) throw bad(NEEDS);
  return R;
};
class Inner {
  constructor(o) { this.conns = new Set; this.asked = new WeakMap; this.pending = 0; this.hub = null; this.take(o = N.given(o)); this.waits = null; }
  take(o, old) { this.routes = check(o, old); this.o = { fetch: o.fetch ?? (old ? this.o.fetch : U), error: o.error ?? U }; if (o.websocket) { const W = N.wsPart(), w = W.settings(o.websocket); if (this.hub) this.hub.ws = w; else this.hub = new W.Hub(w, () => this.calm()); } }
  // whether the server and its connections keep the program running
  hold(on) { this.idles = !on; if (this.hub) this.hub.idle = !on; for (const x of [this.l, ...[...this.conns].map(c => c.sock), ...[...this.hub?.peers ?? []].map(p => p.sock)]) on ? x.ref() : x.unref(); }
  calm() { if (this.stopping && this.waits && !this.conns.size && !this.hub?.peers.size) { const w = this.waits; this.waits = null; w.resolve(); } }
}
// the certificates of a server: the first is for all names that no other one is for
const secured = t => {
  if (!t || Array.isArray(t) && !t.length) return null;
  const X = N.secure ?? N.load("secure")(N, G), one = v => { if (v === null || typeof v !== "object") throw bad("TLSOptions must be an object"); if (v.key === "" || v.cert === "") throw X.noStart(); if (v.ca === "") throw new Error("Failed to create HTTP server"); return O.keys(v).some(k => v[k] !== U && v[k] !== null) ? X.settings({ ...X.strict(v), ALPNProtocols: U }, true) : null; };
  if (!Array.isArray(t)) { const s = one(t); return s && [s]; }
  const l = t.map(one).filter(Boolean);
  for (const s of l.slice(1)) if (!s.name) throw bad("SNI tls object must have a serverName");
  return l.length ? l : null;
};
const I = Symbol("server");
N.askedOf = new WeakMap; N.httpDate = now;
N.spelled = spelled;
class Server {
  constructor(o) {
    const s = new Inner(o), E = process.env;
    N.define(this, I, { value: s });
    s.me = this;
    s.dev = o.development === U ? E.NODE_ENV !== "production" : !!o.development;
    s.limit = typeof o.maxRequestBodySize === "number" ? o.maxRequestBodySize : 128 * 1024 * 1024;
    if (o.idleTimeout > 255) throw bad("Bun.serve expects idleTimeout to be 255 or less");
    s.idle = typeof o.idleTimeout === "number" ? o.idleTimeout : 10;
    if (o.unix !== U && o.hostname !== U) throw bad("Cannot specify both hostname and unix");
    let port = o.port;
    if (port === U || port === null) port = E.BUN_PORT ?? E.PORT ?? E.NODE_PORT ?? 3000;
    port = Math.trunc(Number(port)) || 0;
    if (port < 0 || port > 65535) throw N.codeError("ERR_OUT_OF_RANGE", "options.port", ">= 0 and <= 65535", port);
    const certs = secured(o.tls);
    s.tls = !!certs;
    const at = { allowHalfOpen: true, reusePort: o.reusePort, ipv6Only: o.ipv6Only, socket: {
      open(c) { const x = new Conn(s, c); c.data = x; s.conns.add(x); if (s.idles) c.unref(); c.timeout(s.idle); }, data(c, d) { c.data.read(d); }, drain(c) { c.data.flush(); }, end(c) { const x = c.data; if (x.ended) x.ended(); else if (!x.list.length) x.shut(); else { const y = x.list[0]; x.list[x.list.length - 1].keep = false; if (!x.list[x.list.length - 1].read || y.state !== 2 && !x.queue.length) { x.closed(); c.end(); } } },
      close(c) { c.data?.closed(); }, timeout(c) { const x = c.data; if (x?.timedOut) x.timedOut(); else x?.kill(); }, error() {},
    } };
    if (certs) { at.tls = certs[0]; at.socket.handshake = (c, ok, e) => { if (!ok || e && certs[0].request && certs[0].reject) c.data?.kill(); }; }
    if (o.unix !== U) at.unix = o.unix; else { at.port = port; at.hostname = o.hostname === U ? "::" : String(o.hostname); }
    s.any = o.hostname === U && o.unix === U; if (typeof o.baseURI === "string" && o.baseURI) s.base = o.baseURI;
    s.host = o.hostname === U ? "localhost" : String(o.hostname);
    try { s.l = Listener.listen(at); } catch (e) {
      if (e?.code === "EADDRINUSE") throw O.assign(new Error("Failed to start server. Is port " + port + " in use?"), { code: "EADDRINUSE", syscall: "listen", errno: 0 });
      if (o.hostname === U && e?.code === "EAFNOSUPPORT") { at.hostname = "0.0.0.0"; s.l = Listener.listen(at); } else throw e;
    }
    if (certs) for (const t of certs.slice(1)) Listener.addServerName(s.l, t.name, new N.secure.SecureContext(t.ctx));
    s.unix = o.unix; s.port = s.l.port;
  }
  get address() { const s = this[I], a = {}; if (s.unix !== U) return s.unix; return !s.stopping && s.l.getsockname(a) === 0 ? { address: a.address, family: a.family, port: a.port } : null; }
  closeIdleConnections() { let n = 0; for (const c of [...this[I].conns]) if (!c.list.length) { n++; c.kill(); } return n; }
  get development() { return this[I].dev; }
  fetch(q, o) {
    const s = this[I];
    if (q === "") return Promise.reject(new Error("fetch() URL must not be a blank string."));
    if (typeof q !== "string" && !(q instanceof Request) && !(q instanceof URL)) return Promise.reject(bad("fetch() expects a string, but received " + (q === null ? "Null" : typeof q === "bigint" ? "BigInt" : typeof q === "object" || typeof q === "function" ? "Object" : (typeof q)[0].toUpperCase() + (typeof q).slice(1))));
    if (!(q instanceof Request)) q = new Request(typeof q === "string" && q[0] === "/" ? new URL(q, s.base ?? (s.any ? (s.tls ? "https" : "http") + "://0.0.0.0:" + s.port : this.url)).href : q, o);
    if (!s.o.fetch) return Promise.reject(new TE("fetch() requires the server to have a fetch handler"));
    try { return Promise.resolve(s.o.fetch.call(this, q, this)).then(r => { if (!(r instanceof Response)) throw new TE("fetch() returned an empty value"); return N.located(r, q.url); }); } catch (e) { return Promise.reject(e); }
  }
  get hostname() { const s = this[I]; return s.unix === U ? s.host : U; }
  get id() { return ""; }
  get pendingRequests() { return this[I].pending; }
  get pendingWebSockets() { return this[I].hub?.count ?? 0; }
  get port() { const s = this[I]; return s.unix === U ? s.port : U; }
  get protocol() { const s = this[I]; return s.tls ? "https" : s.unix === U ? "http" : "unix"; }
  publish(...a) { return N.wsPart().publish(this[I].hub, a); }
  ref() { this[I].hold(true); return this; }
  reload(o) { if (o === null || typeof o !== "object") throw bad("Not enough arguments"); this[I].take(o, true); return this; }
  requestIP(q) { const x = N.askedOf.get(q); if (!x || x.c.gone || this[I].unix !== U) return null; const s = x.c.sock; return { address: s.remoteAddress, family: s.remoteFamily, port: s.remotePort }; }
  stop(all) {
    const s = this[I];
    if (!s.stopping) { s.stopping = true; s.l.stop(false); }
    s.waits ??= Promise.withResolvers();
    const p = s.waits.promise;
    if (all && s.hub) { s.hub.stopped = true; s.hub.end(); }
    for (const c of [...s.conns]) if (all) c.kill(); else if (!c.list.length) c.shut();
    s.calm();
    return p;
  }
  subscriberCount(t) { if (typeof t !== "string") throw bad("subscriberCount requires a topic name as a string"); return this[I].hub?.topics.get(t)?.size ?? 0; }
  timeout(q, secs) { const x = this[I].asked.get(q); if (typeof secs !== "number") throw bad("timeout() expects a number"); if (x && !x.c.gone) x.c.sock.timeout(secs); }
  unref() { this[I].hold(false); return this; }
  upgrade(q, o) {
    const s = this[I];
    if (!s.hub) throw bad("To enable websocket support, set the \"websocket\" object in Bun.serve({})");
    if (s.hub.stopped) return false;
    if (!(q instanceof Request)) throw bad("upgrade requires a Request object");
    const x = s.asked.get(q);
    if (!x) { if (N.askedOf.get(q)) throw bad("upgrade() must be called on the same server that received the request"); return false; }
    if (x.c.gone || x.state || x.taken || !x.ups) return false;
    return N.wsPart().upgrade(s.hub, x, o);
  }
  get url() { const s = this[I]; return new URL(s.unix !== U ? "unix://" + s.unix : (s.tls ? "https://" : "http://") + (s.host.includes(":") ? "[" + s.host + "]" : s.host === "0.0.0.0" || s.host === "::" ? "localhost" : s.host) + ":" + s.port + "/"); }
  [Symbol.dispose]() { this.stop(true); }
  [Symbol.asyncDispose]() { return this.stop(true); }
}
N.define(Server, "name", { value: "HTTPServer", configurable: true });
for (const k of Reflect.ownKeys(Server.prototype)) if (k !== "constructor") { const d = O.getOwnPropertyDescriptor(Server.prototype, k); d.enumerable = true; N.define(Server.prototype, k, d); }
N.shown?.add(Server);
const serve = function serve(o) {
  if (o === U || o === null || typeof o !== "object" && typeof o !== "function") throw bad("Bun.serve expects an object");
  if (typeof o.onNodeHTTPRequest === "function") return new HTTPServer(o);
  return new Server(o);
};
return { serve, handlers: (server, h, alpn, data) => server.take(h, data, alpn) };
