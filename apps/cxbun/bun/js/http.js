// process.binding("http_parser"): HTTPParser and ConnectionsList over bun/jshttp.cx. The calls and their order follow
// Bun's src/runtime/node/node_http_parser.rs and JSConnectionsList.cpp.
const H = N.http, U = undefined, TE = TypeError, O = Object, apply = Reflect.apply, GONE = {};
const BEGIN = 1, LIMIT = 2, FULL = 3, HEAD = 4, BODY = 5, BODY_DONE = 6, COMPLETE = 7, DONE = 8;    // the events of H.step
const NEW = 0, READY = 1, REMOVED = 2, CLOSED = 3;
const CB_HEAD = 1, CB_BEGIN = 2, CB_COMPLETE = 3, CUT_SHORT = 23, PAUSED_HEAD = 54, THROWN = 69;    // errors of bun/jshttp.cx
const kBegin = 0, kHeaders = 1, kHead = 2, kBody = 3, kComplete = 4;
const Buffer = N.builtin("buffer").Buffer, none = new Uint8Array(0);
const bytes = v => new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
const copy = (v, a, b) => Buffer.from(v.slice(a, b).buffer);
const coded = (C, code, m) => { const e = new C(m); e.code = code; return e; };
const expired = () => {};
const uninitialized = () => coded(Error, "ERR_INVALID_STATE", "HTTPParser is not initialized");
const errorOf = (k, n) => { const e = new Error("Parse Error"), [code, reason] = H.error(k); e.bytesParsed = n; e.code = code; e.reason = reason; return e; };

class Parser {
  #state = NEW; #h; #turn = 0; #flushed = false; #progress = 0; #start = 0; #list; #input; #view;    // #progress: 0 before the first message, 1 in a head, 2 after it
  #set(state, h) { this.#state = state; this.#h = h; this.#turn++; }
  #listed() { this.#list?.[UPDATE](this, this.#state !== REMOVED, this.#state !== REMOVED && this.#start !== 0); }
  close() { this.#set(CLOSED); }
  free() { this.#state; }
  remove() { if (this.#state === READY) { this.#set(REMOVED); this.#listed(); } }
  execute(...a) {
    const input = a[0], state = this.#state;
    if (!ArrayBuffer.isView(input)) return U;
    if (state === NEW) throw uninitialized();
    if (state === CLOSED) return U;
    if (state === REMOVED) return input.byteLength;
    if (this.#input) throw new TE("HTTPParser.execute is not reentrant");
    const old = H.num(this.#h, 9);
    if (old) return this.#report(old, input.byteLength);
    if (N.bufInfo(input.buffer, 3)) throw new TE("Buffer is detached");
    this.#input = this.#view = bytes(input);
    try { return this.#read(input.byteLength); } finally { this.#input = this.#view = U; }
  }
  #report(k, n) { return H.num(this.#h, 6) ? n : errorOf(k, n); }
  #read(size) {
    const turn = this.#turn, h = this.#h;
    let pinned;    // the program cannot take away the bytes that are read
    try { for (;;) {
      if (this.#turn !== turn) return size;
      const e = H.step(h, this.#view);
      if (e === DONE) return H.num(h, 0);
      if (e > DONE) return this.#report(H.num(h, 1), H.num(h, 0));
      if (!pinned && e !== BODY_DONE) { if (N.bufInfo(this.#view.buffer, 2)) this.#input = this.#view = this.#view.slice(); pinned = this.#view.buffer; N.bufPin(pinned, 1); }
      try {
        if (e === BODY) this.#body(turn, H.num(h, 0), H.num(h, 1));
        else if (e === BODY_DONE) { this.#body(turn, H.num(h, 0), size); return size; }
        else if (e === BEGIN) this.#begin(turn);
        else if (e === HEAD) { const r = this.#head(turn); if (r !== U) return r; }
        else if (e === COMPLETE) this.#complete(turn, this.#view);
        else if (e === FULL) this.#flush(turn, this.#view);
        else { const max = this.maxHeaderPairs; this.#check(turn); if (typeof max === "number" && max > 0) H.act(h, U, 2, max / 2); }
      } catch (x) {
        if (this.#turn === turn) H.act(h, U, 7, e === BEGIN ? CB_BEGIN : e === HEAD ? CB_HEAD : e === COMPLETE ? CB_COMPLETE : THROWN);
        if (x === GONE) return size;
        throw x;
      }
    } } finally { if (pinned) N.bufPin(pinned, -1); }
  }
  #check(turn) { if (this.#turn !== turn) throw GONE; }
  #slot(turn, k) { const f = this[k]; this.#check(turn); return typeof f === "function" ? f : U; }
  #call(turn, f, ...a) { const r = apply(f, this, a); this.#check(turn); return r; }
  #begin(turn) {
    this.#progress = 1;
    this.#start = N.mono();
    this.#listed();
    const f = this.#slot(turn, kBegin);
    if (f) this.#call(turn, f);
  }
  #body(turn, a, b) { const part = copy(this.#view, a, b), f = this.#slot(turn, kBody); if (f) this.#call(turn, f, part); }
  #flush(turn, view) {
    const f = this.#slot(turn, kHeaders);
    if (!f) return;
    this.#call(turn, f, H.fields(this.#h, view), this.#request ? H.text(this.#h, view) : "");
    this.#flushed = true;
    H.act(this.#h, view, 1);
  }
  #request = true;
  #head(turn) {
    this.#progress = 2;
    const h = this.#h, view = this.#view, f = this.#slot(turn, kHead), ours = this.#request;
    let fields, url;
    if (!f) return U;
    if (this.#flushed) this.#flush(turn, view);
    else { fields = H.fields(h, view); if (ours) url = H.text(h, view); }
    const text = ours ? U : H.text(h, view);
    H.act(h, view, 0);
    const answer = this.#call(turn, f, H.num(h, 3), H.num(h, 4), fields, ours ? H.num(h, 2) : U, url, ours ? U : H.num(h, 5), text, H.num(h, 6), H.num(h, 7)) | 0;
    if (!answer) return U;
    this.#check(turn);
    if (answer === 1) H.act(h, view, 3);
    else if (answer === 2) H.act(h, view, 4);
    else { const k = answer === 21 ? PAUSED_HEAD : CB_HEAD; return this.#report(k, H.act(h, view, 7, k)); }
    return U;
  }
  #complete(turn, view) {
    this.#start = 0;
    this.#listed();
    if (H.num(this.#h, 8) > 0) this.#flush(turn, view);
    const f = this.#slot(turn, kComplete);
    if (f) this.#call(turn, f);
  }
  finish() {
    if (this.#state === NEW) throw uninitialized();
    const end = this.#state === READY ? H.act(this.#h, U, 8) : 0;
    if (end === 2) return H.num(this.#h, 6) ? U : errorOf(CUT_SHORT, 0);
    if (end === 1) try { this.#complete(this.#turn, none); } catch (x) { if (x !== GONE) throw x; }
    return U;
  }
  initialize(...a) {
    if (this.#state === CLOSED) return;
    const type = a[0] | 0, size = a[2], flags = a[3], list = a[4];
    if (type !== 1 && type !== 2) throw coded(TE, "ERR_INVALID_ARG_VALUE", `The "type" argument is invalid. Received ${N.received(a[0])}`);
    if (list != null && !List.is(list)) return;
    this.#list = list ?? U;
    const max = typeof size === "number" && size >= 1 ? Math.floor(size) : N.maxHTTPHeader();
    this.#set(READY, H.open(type === 1, typeof flags === "number" && (flags | 0) === flags ? flags & 2047 : 0, Math.min(max, 2147483647)));
    this.#request = type === 1;
    if (this.#request) this[6] = expired;    // kOnTimeout: node:_http_server keeps the time itself, this only shows
    this.#flushed = false;
    this.#progress = 0;
    if (list == null) return;
    this.#start = N.mono();    // so that a connection that sends nothing expires
    this.#listed();
  }
  pause() { if (this.#state === READY) H.act(this.#h, U, 5); }
  resume() { if (this.#state === READY) H.act(this.#h, U, 6); }
  consume() { this.#state; }
  unconsume() { this.#state; }
  getCurrentBuffer() { return this.#state === CLOSED ? U : this.#input?.byteLength ? copy(this.#input, 0) : Buffer.alloc(0); }
  duration() { return this.#state === CLOSED ? U : this.#start ? N.mono() - this.#start : 0; }
  headersCompleted() { return this.#state === CLOSED ? U : this.#progress === 2; }
  static idle(p) { return p.#state !== CLOSED && (p.#start === 0 || p.#progress === 0); }
  static expired(p, head, all) { return p.#state !== CLOSED && (p.#start < all || (p.#start < head && p.#progress !== 2)); }
}
const UPDATE = Symbol("update");
class List {
  #all = new Set(); #active = new Set();
  static is(v) { return typeof v === "object" && v !== null && #all in v; }
  [UPDATE](p, listed, active) { for (const [s, on] of [[this.#all, listed], [this.#active, active]]) { s.delete(p); if (on) s.add(p); } }    // a member moves to the end
  all() { return List.is(this) ? [...this.#all] : U; }
  idle() { return List.is(this) ? [...this.#all].filter(Parser.idle) : U; }
  active() { return List.is(this) ? [...this.#active] : U; }
  expired(headers, request) {
    if (!List.is(this)) return U;
    headers >>>= 0;
    request >>>= 0;
    if (request > 0 && headers > request) [headers, request] = [request, headers];
    const now = N.mono(), head = headers && now > headers ? now - headers : 0, all = request && now > request ? now - request : 0;
    if (!head && !all) return [];
    const out = [...this.#active].filter(p => Parser.expired(p, head, all));
    for (const p of out) this.#active.delete(p);
    return out;
  }
}
// a class of Bun can be called, which does nothing
const open = (Inner, name, make, enumerable) => {
  N.define(make, "name", { value: name, configurable: true });
  const proto = Inner.prototype;
  make.prototype = proto;
  for (const k of Reflect.ownKeys(proto)) if (typeof k === "string") N.define(proto, k, { value: k === "constructor" ? make : proto[k], writable: true, configurable: true, enumerable: enumerable && k !== "constructor" });
  N.define(proto, Symbol.toStringTag, { value: name, configurable: true });
  return make;
};
const HTTPParser = open(Parser, "HTTPParser", function () { if (new.target) return Reflect.construct(Parser, [], new.target); }, true);
const ConnectionsList = open(List, "ConnectionsList", function () { if (new.target) return Reflect.construct(List, [], new.target); }, false);
O.assign(HTTPParser, { REQUEST: 1, RESPONSE: 2, kOnMessageBegin: 0, kOnHeaders: 1, kOnHeadersComplete: 2, kOnBody: 3, kOnMessageComplete: 4, kOnExecute: 5, kOnTimeout: 6, kLenientNone: 0, kLenientHeaders: 1, kLenientChunkedLength: 2,
  kLenientKeepAlive: 4, kLenientTransferEncoding: 8, kLenientVersion: 16, kLenientDataAfterClose: 32, kLenientOptionalLFAfterCR: 64, kLenientOptionalCRLFAfterChunk: 128, kLenientOptionalCRBeforeLF: 256, kLenientSpacesAfterChunkSize: 512,
  kLenientHeaderValueRelaxed: 1024, kLenientAll: 1023 });
return { methods: H.methods(false), allMethods: H.methods(true), HTTPParser, ConnectionsList };
