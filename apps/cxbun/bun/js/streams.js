// Streams of the web, by the text of the WHATWG standard.
const O = Object, TE = TypeError, RE = RangeError, E = (c, ...a) => c === "ERR_INVALID_STATE" ? O.assign(new TypeError("Invalid state: " + a[0]), { code: c }) : N.codeError(c, ...a), U = undefined, seen = p => { N.seen(p); return p; }, no = e => Promise.reject(e), yes = v => Promise.resolve(v);
const join = l => { let n = 0; for (const b of l) n += b.length; const u = new Uint8Array(n); n = 0; for (const b of l) { u.set(b, n); n += b.length; } return u; };
const later = () => { let ok, bad; const p = new Promise((a, b) => { ok = a; bad = b; }); return { p, ok, bad }; };
const obj = v => v !== null && (typeof v === "object" || typeof v === "function");
const fn = (o, k, w) => { const f = o[k]; if (f === U) return U; if (typeof f !== "function") throw new TE(w + "." + k + " must be a function"); return f; };
const call = (f, o, ...a) => { if (!f) return yes(); try { return yes(f.call(o, ...a)); } catch (e) { return no(e); } };
const mark = (C, n) => { N.define(C.prototype, Symbol.toStringTag, { value: n, configurable: true }); for (const k of Reflect.ownKeys(C.prototype)) if (k !== "constructor" && typeof k === "string") { const d = O.getOwnPropertyDescriptor(C.prototype, k); d.enumerable = true; N.define(C.prototype, k, d); } return C; };
const KEY = Symbol(), S = Symbol("state"), st = (o, n) => { const s = o?.[S]; if (!s) throw E("ERR_INVALID_THIS", n); return s; };
const hidden = (o, v) => { N.define(o, S, { value: v, enumerable: false }); return v; };
const illegal = (k, n) => { if (k !== KEY) throw new TE(n + " is not constructable"); };

// ---- a queue with sizes
const queue = () => ({ q: [], total: 0 });
const put = (c, v, n) => { n = +n; if (!(n >= 0) || n === Infinity) throw E("ERR_INVALID_ARG_VALUE", "size", n); c.q.push([v, n]); c.total += n; };
const take = c => { const [v, n] = c.q.shift(); c.total = Math.max(0, c.total - n); return v; };
const clear = c => { c.q.length = 0; c.total = 0; };
const mark1 = (o, d) => { const h = o?.highWaterMark; if (h === U) return d; const n = +h; if (!(n >= 0)) throw new RE("highWaterMark value is negative or not a number"); return n; };
const sizer = o => { const f = o?.size; if (f === U) return () => 1; if (typeof f !== "function") throw new TE("size must be a function"); return v => f(v); };
class CountQueuingStrategy { #h; constructor(o) { if (!obj(o) || o.highWaterMark === U) throw new TE("CountQueuingStrategy requires a highWaterMark"); this.#h = +o.highWaterMark; } get highWaterMark() { return this.#h; } get size() { return countSize; } }
class ByteLengthQueuingStrategy { #h; constructor(o) { if (!obj(o) || o.highWaterMark === U) throw new TE("ByteLengthQueuingStrategy requires a highWaterMark"); this.#h = +o.highWaterMark; } get highWaterMark() { return this.#h; } get size() { return byteSize; } }
const { size: countSize } = { size() { return 1; } }, { size: byteSize } = { size(c) { return c.byteLength; } };

// ---- readable. State: {s: "readable"|"closed"|"errored", e, reader, c (controller), dist}
const rClose = r => { if (r.s !== "readable") return; r.s = "closed"; const d = r.reader; if (d) { d.end.ok(); if (!d.byob) { const q = d.asks; d.asks = []; for (const a of q) a.close(); } } };
const rError = (r, e) => { if (r.s !== "readable") return; r.s = "errored"; r.e = e; const d = r.reader; if (d) { d.end.bad(e); seen(d.end.p); const q = d.asks; d.asks = []; for (const a of q) a.error(e); } };
const rCancel = (r, why) => {
  r.dist = true;
  if (r.s === "closed") return yes();
  if (r.s === "errored") return no(r.e);
  const d = r.reader;
  rClose(r);
  if (d?.byob) { const q = d.asks; d.asks = []; for (const a of q) a.close(U); }
  return r.c.cancel(why).then(() => U);
};
const attach = (reader, stream, byob) => {
  const r = stream?.[S];
  if (!r || !(stream instanceof ReadableStream)) throw E("ERR_INVALID_ARG_TYPE", "stream", "ReadableStream", stream);
  if (r.reader) throw E("ERR_INVALID_STATE", "ReadableStream is locked");
  if (r.lazy) r.lazy();
  if (byob && !r.c.bytes) throw E("ERR_INVALID_ARG_VALUE", "stream", stream, "must be a byte stream");
  const d = hidden(reader, { r, byob, asks: [], end: later() });
  r.reader = d;
  if (r.s === "closed") d.end.ok(); else if (r.s === "errored") { d.end.bad(r.e); seen(d.end.p); }
  return d;
};
const release = d => {
  const r = d.r, e = new TE("Releasing reader");
  e.code = "ERR_INVALID_STATE";
  if (r.s === "readable") d.end.bad(e); else { d.end = later(); d.end.bad(e); }
  seen(d.end.p);
  r.c.released?.();
  r.reader = d.r = U;
  const q = d.asks; d.asks = []; for (const a of q) a.error(e);
};
const freed = () => E("ERR_INVALID_STATE", "The reader is not attached to a stream");
const ask = (d, a) => { const r = d.r; r.dist = true; if (r.s === "closed") a.close(); else if (r.s === "errored") a.error(r.e); else r.c.pullInto ? r.c.pullAsk(a) : r.c.ask(a); };
const reading = () => { const l = later(); return { p: l.p, chunk: v => l.ok({ value: v, done: false }), close: v => l.ok({ value: v, done: true }), error: l.bad }; };
class ReadableStreamDefaultReader {
  constructor(s) { attach(this, s, false); }
  get closed() { const d = this?.[S]; return d ? d.end.p : no(E("ERR_INVALID_THIS", "ReadableStreamDefaultReader")); }
  cancel(why) { const d = this?.[S]; if (!d) return no(E("ERR_INVALID_THIS", "ReadableStreamDefaultReader")); return d.r ? rCancel(d.r, why) : no(freed()); }
  read() { const d = this?.[S]; if (!d) return no(E("ERR_INVALID_THIS", "ReadableStreamDefaultReader")); if (!d.r) return no(freed()); const a = reading(); ask(d, a); return a.p; }
  readMany() { const d = st(this, "ReadableStreamDefaultReader"); if (!d.r) throw freed(); const r = d.r; if (r.s === "readable" && r.c.all && r.c.q.length) { r.dist = true; const value = r.c.all(); return { value, size: value.length, done: false }; } return this.read().then(({ value, done }) => { if (done) return { value: [], size: 0, done: true }; const more = d.r?.s === "readable" && r.c.all && r.c.q.length ? r.c.all() : []; const all = [value, ...more]; return { value: all, size: all.length, done: false }; }); }
  releaseLock() { const d = st(this, "ReadableStreamDefaultReader"); if (d.r) release(d); }
}
class ReadableStreamBYOBReader {
  constructor(s) { attach(this, s, true); }
  get closed() { const d = this?.[S]; return d ? d.end.p : no(E("ERR_INVALID_THIS", "ReadableStreamBYOBReader")); }
  cancel(why) { const d = this?.[S]; if (!d) return no(E("ERR_INVALID_THIS", "ReadableStreamBYOBReader")); return d.r ? rCancel(d.r, why) : no(freed()); }
  read(view, o) {
    const d = this?.[S];
    if (!d) return no(E("ERR_INVALID_THIS", "ReadableStreamBYOBReader"));
    if (!ArrayBuffer.isView(view)) return no(E("ERR_INVALID_ARG_TYPE", "view", ["Buffer", "TypedArray", "DataView"], view));
    if (view.byteLength === 0) return no(E("ERR_INVALID_STATE", "view byteLength can not be 0"));
    const min = o?.min ?? 1, size = view.BYTES_PER_ELEMENT ?? 1;
    if (!(min > 0)) return no(new TE("options.min must be greater than 0"));
    if (min * size > view.byteLength) return no(new RE("options.min must not be larger than the view"));
    if (!d.r) return no(freed());
    const a = reading(), r = d.r;
    r.dist = true;
    if (r.s === "errored") a.error(r.e); else r.c.pullInto(view, min * size, a);
    return a.p;
  }
  releaseLock() { const d = st(this, "ReadableStreamBYOBReader"); if (d.r) release(d); }
}
// what both controllers share: when to call pull()
const puller = (c, r) => {
  c.pump = () => {
    if (!c.want()) return;
    if (c.pulling) { c.again = true; return; }
    c.pulling = true;
    call(c.pull, c.src, c.face).then(() => { c.pulling = false; if (c.again) { c.again = false; c.pump(); } }, e => c.fail(e));
  };
  c.begin = (start) => { const v = start ? start.call(c.src, c.face) : U; yes(v).then(() => { c.started = true; c.pump(); }, e => c.fail(e)); };
  c.drop = () => { c.pull = c.stop = U; };
};
class ReadableStreamDefaultController {
  constructor(k) { illegal(k, "ReadableStreamDefaultController"); }
  get desiredSize() { return st(this, "ReadableStreamDefaultController").room(); }
  close() { const c = st(this, "ReadableStreamDefaultController"); if (!c.open()) throw E("ERR_INVALID_STATE", "Controller is already closed"); c.close(); }
  enqueue(v) { const c = st(this, "ReadableStreamDefaultController"); if (!c.open()) throw E("ERR_INVALID_STATE", "Controller is already closed"); c.enqueue(v); }
  error(e) { st(this, "ReadableStreamDefaultController").fail(e); }
}
const plainController = (r, o, hwm, size) => {
  const face = new ReadableStreamDefaultController(KEY), c = hidden(face, { ...queue(), face, hwm, size, src: o.src, pull: o.pull, stop: o.cancel, closing: false, started: false });
  r.c = c;
  puller(c, r);
  c.open = () => !c.closing && r.s === "readable";
  c.room = () => r.s === "errored" ? null : r.s === "closed" ? 0 : c.hwm - c.total;
  c.want = () => c.open() && c.started && (r.reader?.asks.length > 0 || c.room() > 0);
  c.close = () => { if (!c.open()) return; c.closing = true; if (!c.q.length) { c.drop(); rClose(r); } };
  c.enqueue = v => { if (!c.open()) return; if (r.reader?.asks.length) r.reader.asks.shift().chunk(v); else { let n; try { n = c.size(v); put(c, v, n); } catch (e) { c.fail(e); throw e; } } c.pump(); };
  c.fail = e => { if (r.s !== "readable") return; clear(c); c.drop(); rError(r, e); };
  c.cancel = why => { clear(c); const f = c.stop; c.drop(); return call(f, c.src, why); };
  c.ask = a => { if (c.q.length) { const v = take(c); if (c.closing && !c.q.length) { c.drop(); rClose(r); } else c.pump(); a.chunk(v); } else { r.reader.asks.push(a); c.pump(); } };
  c.all = () => { const v = c.q.map(x => x[0]); clear(c); if (c.closing) { c.drop(); rClose(r); } else c.pump(); return v; };
  c.begin(o.start);
};
class ReadableStreamBYOBRequest {
  constructor(k) { illegal(k, "ReadableStreamBYOBRequest"); }
  get view() { return st(this, "ReadableStreamBYOBRequest").view; }
  respond(n) { const q = st(this, "ReadableStreamBYOBRequest"); if (!q.c) throw E("ERR_INVALID_STATE", "This BYOB request has been invalidated"); if (n === U) throw E("ERR_MISSING_ARGS", "bytesWritten"); q.c.respond(+n); }
  respondWithNewView(v) { const q = st(this, "ReadableStreamBYOBRequest"); if (!ArrayBuffer.isView(v)) throw E("ERR_INVALID_ARG_TYPE", "view", ["Buffer", "TypedArray", "DataView"], v); if (!q.c) throw E("ERR_INVALID_STATE", "This BYOB request has been invalidated"); q.c.respond(v.byteLength, v); }
}
class ReadableByteStreamController {
  constructor(k) { illegal(k, "ReadableByteStreamController"); }
  get byobRequest() { return st(this, "ReadableByteStreamController").request(); }
  get desiredSize() { return st(this, "ReadableByteStreamController").room(); }
  close() { const c = st(this, "ReadableByteStreamController"); if (!c.open()) throw E("ERR_INVALID_STATE", "Controller is already closed"); c.close(); }
  enqueue(v) { const c = st(this, "ReadableByteStreamController"); if (!ArrayBuffer.isView(v)) throw E("ERR_INVALID_ARG_TYPE", "buffer", ["Buffer", "TypedArray", "DataView"], v); if (v.byteLength === 0) throw E("ERR_INVALID_STATE", "chunk byteLength can not be 0"); if (!c.open()) throw E("ERR_INVALID_STATE", "Controller is already closed"); c.enqueue(v); }
  error(e) { st(this, "ReadableByteStreamController").fail(e); }
}
const bytesOf = v => new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
const byteController = (r, o, hwm) => {
  const face = new ReadableByteStreamController(KEY), c = hidden(face, { ...queue(), face, hwm, bytes: true, src: o.src, pull: o.pull, stop: o.cancel, closing: false, started: false, into: [], req: null });
  const auto = o.auto;
  if (auto !== U && !(auto > 0 && Number.isInteger(auto))) throw E("ERR_INVALID_ARG_VALUE", "source.autoAllocateChunkSize", auto);
  r.c = c;
  puller(c, r);
  c.open = () => !c.closing && r.s === "readable";
  c.room = () => r.s === "errored" ? null : r.s === "closed" ? 0 : c.hwm - c.total;
  c.want = () => c.open() && c.started && (r.reader?.asks.length > 0 || c.into.length > 0 || c.room() > 0);
  const stale = () => { if (c.req) { const q = c.req[S]; q.c = null; q.view = null; c.req = null; } };
  c.request = () => { if (!c.req && c.into.length) { const d = c.into[0]; c.req = new ReadableStreamBYOBRequest(KEY); hidden(c.req, { c, view: new Uint8Array(d.buffer, d.at + d.have, d.size - d.have) }); } return c.req; };
  const view = d => d.C === DataView ? new DataView(d.buffer, d.at, d.have) : new d.C(d.buffer, d.at, d.have / d.el);
  const give = d => { const v = d.have || r.s !== "closed" ? view(d) : d.none ? U : view(d); if (r.s === "closed" && !d.have) d.a.close(v); else d.a.chunk(v); };
  const fill = d => { while (c.q.length && d.have < d.size) { const e = c.q[0], n = Math.min(e[1], d.size - d.have); new Uint8Array(d.buffer, d.at + d.have, n).set(e[0].subarray(0, n)); d.have += n; c.total -= n; if (n === e[1]) c.q.shift(); else { e[0] = e[0].subarray(n); e[1] -= n; } } const whole = d.have - d.have % d.el; if (d.have >= d.min && whole >= d.el) { const rest = d.have - whole; if (rest) { const b = new Uint8Array(d.buffer.slice(d.at + whole, d.at + d.have)); c.q.unshift([b, rest]); c.total += rest; d.have = whole; } return true; } return false; };
  const ended = () => { if (c.closing && c.total === 0 && r.s === "readable") { c.drop(); rClose(r); for (const d of c.into.splice(0)) give(d); } };
  const serve = () => { while (c.into.length && c.total > 0) { if (!fill(c.into[0])) return; give(c.into.shift()); } };
  c.close = () => { if (!c.open()) return; if (c.total > 0) { c.closing = true; return; } const d = c.into[0]; if (d && d.have % d.el) { const e = E("ERR_INVALID_STATE", "Partial read"); c.fail(e); throw e; } c.closing = true; c.drop(); rClose(r); };
  c.enqueue = v => {
    if (!c.open()) return;
    const b = new Uint8Array(v.buffer.transfer ? v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength) : bytesOf(v).slice());
    stale();
    if (c.into.length && c.into[0].none) { const d = c.into.shift(); if (d.have) { c.q.push([new Uint8Array(d.buffer, d.at, d.have), d.have]); c.total += d.have; } }
    if (r.reader && !r.reader.byob) { if (r.reader.asks.length) r.reader.asks.shift().chunk(b); else put(c, b, b.length); } else { put(c, b, b.length); serve(); }
    c.pump();
  };
  c.fail = e => { if (r.s !== "readable") return; clear(c); stale(); const w = c.into.splice(0); c.drop(); rError(r, e); for (const d of w) d.a?.error(e); };
  c.cancel = why => { clear(c); stale(); const w = c.into.splice(0), f = c.stop; c.drop(); for (const d of w) d.a?.close(U); return call(f, c.src, why); };
  c.released = () => { if (c.into.length) { const d = c.into[0]; for (const x of c.into) x.a?.error(E("ERR_INVALID_STATE", "Releasing reader")); d.none = true; d.a = null; c.into = [d]; } };
  c.pullAsk = a => {
    if (c.total > 0) { const e = c.q.shift(); c.total -= e[1]; if (c.closing && c.total === 0) { c.drop(); rClose(r); } else c.pump(); a.chunk(e[0]); return; }
    if (auto !== U) c.into.push({ buffer: new ArrayBuffer(auto), at: 0, size: auto, have: 0, el: 1, min: 1, C: Uint8Array, none: true, a: null });
    r.reader.asks.push(a);
    c.pump();
  };
  c.pullInto = (v, min, a) => {
    const d = { buffer: U, at: v.byteOffset, size: v.byteLength, have: 0, el: v.BYTES_PER_ELEMENT ?? 1, min, C: v.constructor, a };
    d.buffer = v.buffer.transfer ? v.buffer.transfer() : v.buffer;
    if (c.into.length) { c.into.push(d); return; }
    if (r.s === "closed") { a.close(view(d)); return; }
    if (c.total > 0) { if (fill(d)) { ended(); if (!c.closing) c.pump(); give(d); return; } if (c.closing) { const e = new TE("Insufficient bytes to fill elements in the given buffer"); c.fail(e); a.error(e); return; } }
    c.into.push(d);
    c.pump();
  };
  c.respond = (n, v) => {
    const d = c.into[0];
    if (!(n >= 0)) throw E("ERR_INVALID_ARG_VALUE", "bytesWritten", n);
    if (r.s === "closed") { if (n !== 0) throw E("ERR_INVALID_STATE", "Controller is already closed"); stale(); for (const x of c.into.splice(0)) if (x.a) give(x); return; }
    if (n === 0) throw E("ERR_INVALID_STATE", "View cannot be zero-length");
    if (d.have + n > d.size) throw new RE("bytesWritten out of range");
    if (v) { if (v.buffer !== d.buffer) { new Uint8Array(d.buffer, d.at + d.have, n).set(bytesOf(v)); } }
    d.have += n;
    stale();
    if (d.none) { c.into.shift(); const b = new Uint8Array(d.buffer.slice(d.at, d.at + d.have)); const q = r.reader?.asks; if (q?.length && !r.reader.byob) q.shift().chunk(b); else put(c, b, b.length); serve(); }
    else if (d.have >= d.min) { c.into.shift(); const rest = d.have % d.el; if (rest) { put(c, new Uint8Array(d.buffer.slice(d.at + d.have - rest, d.at + d.have)), rest); d.have -= rest; } give(d); serve(); }
    c.pump();
  };
  c.begin(o.start);
};
// Bun's own sort: `type: "direct"`, a sink that is written to while the reader waits
const direct = (r, src, hwm) => {
  const parts = [];
  let c, flushWait, dead = false;
  const d = r.direct = { src, begun: false };
  const flush = () => { if (!parts.length) return 0; const b = join(parts.splice(0).map(v => typeof v === "string" ? G.Buffer.from(v) : v)), u = new Uint8Array(b.buffer, b.byteOffset, b.length); if (u.length) c.enqueue(u); return u.length; };
  const face = { write(v) { if (dead) throw new TE("This HTTPResponseSink has already been closed"); const b = typeof v === "string" ? G.Buffer.from(v) : v instanceof ArrayBuffer || v instanceof SharedArrayBuffer ? new Uint8Array(v.slice(0)) : ArrayBuffer.isView(v) ? bytesOf(v).slice() : null; if (!b) throw new TE("write() expects a string, ArrayBufferView, or ArrayBuffer"); parts.push(b); return b.length; }, flush() { return flush(); }, end() { if (dead) return; flush(); dead = true; c.close(); }, close(e) { if (dead) return; if (e !== U) { dead = true; c.fail(e); return; } face.end(); }, start() {}, error(e) { dead = true; c.fail(e); } };
  plainController(r, { src: U, start: U, pull: () => { if (d.begun) return; d.begun = true; const p = call(src.pull, src, face); return p.then(() => { face.end(); }); }, cancel: why => { dead = true; return call(src.cancel, src, why); } }, 0, () => 1);
  c = r.c;
};
class ReadableStream {
  constructor(src, strategy) {
    if (src === KEY) return;
    if (src !== U && !obj(src)) throw new TE("ReadableStream constructor takes an object as first argument");
    if (strategy !== U && strategy !== null && !obj(strategy)) throw new TE("ReadableStream constructor takes an object as second argument, if any");
    src ??= {};
    const r = hidden(this, { s: "readable", e: U, reader: U, c: U, dist: false }), type = src.type === U ? U : String(src.type);
    if (type === "direct") { if (typeof src.pull !== "function") throw new TE("pull must be a function"); direct(r, src, mark1(strategy, 0)); return; }
    const o = { src, start: fn(src, "start", "underlyingSource"), pull: fn(src, "pull", "underlyingSource"), cancel: fn(src, "cancel", "underlyingSource"), auto: src.autoAllocateChunkSize };
    if (type === "bytes") { if (strategy?.size !== U) throw new RE("Strategy for a ReadableByteStreamController cannot have a size"); byteController(r, o, mark1(strategy, 0)); }
    else if (type !== U) throw E("ERR_INVALID_ARG_VALUE", "source.type", type);
    else { const size = sizer(strategy); plainController(r, o, mark1(strategy, 1), size); }
  }
  static { N.define(this, "length", { value: 0, configurable: true }); }
  static from(it) {
    if (it == null) throw new TE("ReadableStream.from() takes a non-null value");
    const f = it[Symbol.asyncIterator] ?? it[Symbol.iterator];
    if (typeof f !== "function") throw E("ERR_ARG_NOT_ITERABLE", "iterable");
    const g = f.call(it), next = g.next;
    return new ReadableStream({ async pull(c) { const r = await next.call(g); if (!obj(r)) throw E("ERR_INVALID_STATE", "The promise returned by the iterator.next() method must fulfill with an object"); const v = await r.value; if (r.done) c.close(); else c.enqueue(v); }, async cancel(why) { const f = g.return; if (f == null) return; const r = await f.call(g, why); if (!obj(r)) throw new TE("iterator.return() must fulfill with an object"); } }, { highWaterMark: 0 });
  }
  get locked() { return !!st(this, "ReadableStream").reader; }
  cancel(why) { const r = this?.[S]; if (!r) return no(E("ERR_INVALID_THIS", "ReadableStream")); return r.reader ? no(E("ERR_INVALID_STATE", "ReadableStream is locked")) : rCancel(r, why); }
  getReader(o) { st(this, "ReadableStream"); if (o !== U && o !== null && !obj(o)) throw new TE("options must be an object"); const m = o?.mode; if (m === U) return new ReadableStreamDefaultReader(this); if (String(m) !== "byob") throw E("ERR_INVALID_ARG_VALUE", "options.mode", m); return new ReadableStreamBYOBReader(this); }
  pipeThrough(t, o) { const r = st(this, "ReadableStream"); if (!obj(t) || !(t.readable instanceof ReadableStream)) throw E("ERR_INVALID_ARG_TYPE", "transform.readable", "ReadableStream", t?.readable); if (!(t.writable instanceof WritableStream)) throw E("ERR_INVALID_ARG_TYPE", "transform.writable", "WritableStream", t?.writable); if (r.reader) throw E("ERR_INVALID_STATE", "The ReadableStream is locked"); if (t.writable.locked) throw E("ERR_INVALID_STATE", "The WritableStream is locked"); seen(pipe(this, t.writable, o ?? {})); return t.readable; }
  pipeTo(w, o) { const r = this?.[S]; if (!r) return no(E("ERR_INVALID_THIS", "ReadableStream")); try { if (!(w instanceof WritableStream)) throw E("ERR_INVALID_ARG_TYPE", "destination", "WritableStream", w); if (o !== U && o !== null && !obj(o)) throw new TE("options must be an object"); if (r.reader) throw E("ERR_INVALID_STATE", "The ReadableStream is locked"); if (w.locked) throw E("ERR_INVALID_STATE", "The WritableStream is locked"); return pipe(this, w, o ?? {}); } catch (e) { return no(e); } }
  tee() { st(this, "ReadableStream"); return tee(this); }
  values(o) { const d = this.getReader(), keep = !!o?.preventCancel; return iterator(d, keep); }
  blob() { st(this, "ReadableStream"); return this.locked ? no(busy()) : all(this, "blob"); } bytes() { st(this, "ReadableStream"); return this.locked ? no(busy()) : all(this, "bytes"); } json() { st(this, "ReadableStream"); return this.locked ? no(busy()) : all(this, "json"); } text() { st(this, "ReadableStream"); return this.locked ? no(busy()) : all(this, "text"); }
}
const busy = () => E("ERR_INVALID_STATE", "ReadableStream is locked");
const custom = Symbol.for("nodejs.util.inspect.custom"), look = (C, f) => N.define(C.prototype, custom, { value(d, o, p) { return this?.[S] ? this.constructor.name + " " + N.nodeInspect(f(this[S], this), o) : this; }, writable: true, configurable: true });
N.define(ReadableStream.prototype, Symbol.asyncIterator, { value: ReadableStream.prototype.values, writable: true, configurable: true });
const itProto = O.create(O.getPrototypeOf(O.getPrototypeOf(async function* () {}.prototype)), {
  next: { value() { return this.step("next"); }, writable: true, enumerable: true, configurable: true }, return: { value(v) { return this.step("return", v); }, writable: true, enumerable: true, configurable: true }, [Symbol.toStringTag]: { value: "ReadableStream AsyncIterator", configurable: true },
});
const iterator = (d, keep) => {
  let over = false, last = yes();
  const next = async () => { if (over) return { value: U, done: true }; let r; try { r = await d.read(); } catch (e) { over = true; try { d.releaseLock(); } catch {} throw e; } if (r.done) { over = true; d.releaseLock(); return { value: U, done: true }; } return r; };
  const back = async v => { if (over) return { value: v, done: true }; over = true; if (keep) { d.releaseLock(); return { value: v, done: true }; } const p = d.cancel(v); d.releaseLock(); await p; return { value: v, done: true }; };
  const it = O.create(itProto);
  N.define(it, "step", { value: (k, v) => { const go = () => k === "next" ? next() : back(v); return last = last.then(go, go); } });
  return it;
};
const all = async (s, how) => {
  const d = s.getReader(), parts = [];
  for (;;) { const { value, done } = await d.read(); if (done) break; parts.push(typeof value === "string" ? G.Buffer.from(value) : value instanceof ArrayBuffer || ArrayBuffer.isView(value) ? N.bytesOf(value) : bad(value)); }
  const b = join(parts);
  if (how === "text") return new TextDecoder().decode(b);
  if (how === "json") return N.parseBytes(new TextDecoder().decode(b));
  if (how === "blob") return new Blob([b]);
  const u = new Uint8Array(b.length); u.set(b);
  return how === "buffer" ? u.buffer : u;
};
const bad = v => { throw new TE("ReadableStream chunk must be a string, ArrayBuffer or view"); };
const tee = s => {
  const r0 = s[S], d = s.getReader(), stop = later(), gone = [false, false], why = [];
  let pulling = false, again = false;
  const bytes = !!r0.c.bytes, out = [];
  const pull = () => {
    if (pulling) { again = true; return yes(); }
    pulling = true;
    ask(d[S], { chunk(v) { queueMicrotask(() => { again = false; out.forEach((o, i) => { if (!gone[i]) o[S].c.enqueue(bytes && i ? v.slice() : v); }); pulling = false; if (again) pull(); }); }, close() { pulling = false; out.forEach((o, i) => { if (!gone[i]) o[S].c.close(); }); if (!gone[0] || !gone[1]) stop.ok(); }, error() { pulling = false; } });
    return yes();
  };
  const cancel = i => e => { gone[i] = true; why[i] = e; if (gone[0] && gone[1]) stop.ok(rCancel(r0, why)); return stop.p; };
  for (const i of [0, 1]) out.push(new ReadableStream({ type: bytes ? "bytes" : U, pull, cancel: cancel(i) }, bytes ? { highWaterMark: 0 } : U));
  d[S].end.p.then(U, e => { out.forEach(o => o[S].c.fail(e)); if (!gone[0] || !gone[1]) stop.ok(); });
  return out;
};
const pipe = (from, to, o) => {
  const { preventClose, preventAbort, preventCancel, signal } = o;
  if (signal !== U && !(signal instanceof AbortSignal)) return no(E("ERR_INVALID_ARG_TYPE", "options.signal", "AbortSignal", signal));
  const d = from.getReader(), w = to.getWriter(), r = from[S], t = to[S], done = later();
  r.dist = true;
  let over = false, writes = yes();
  const end = (act, bad, e) => {
    if (over) return;
    over = true;
    const last = () => { w.releaseLock(); d.releaseLock(); signal?.removeEventListener("abort", onAbort); if (bad) done.bad(e); else done.ok(); };
    const go = () => act ? act().then(last, x => { bad = true; e = x; last(); }) : last();
    if (t.s === "writable" && !closing(t)) writes.then(go, go); else go();
  };
  const onAbort = () => { const e = signal.reason; end(() => Promise.all([preventAbort || t.s !== "writable" ? yes() : wAbort(t, e), preventCancel || r.s !== "readable" ? yes() : rCancel(r, e)]), true, e); };
  if (signal?.aborted) { onAbort(); return done.p; }
  signal?.addEventListener("abort", onAbort);
  const srcBad = e => end(preventAbort ? null : () => wAbort(t, e), true, e), srcEnd = () => end(preventClose ? null : () => closing(t) || t.s === "closed" ? yes() : t.s === "errored" ? no(t.e) : w.close()), dstBad = e => end(preventCancel ? null : () => rCancel(r, e), true, e);
  if (r.s === "errored") srcBad(r.e); else if (t.s === "erroring" || t.s === "errored") dstBad(t.e); else if (r.s === "closed") srcEnd(); else if (closing(t) || t.s === "closed") dstBad(new TE("the destination writable stream closed before all data could be piped to it"));
  seen(d[S].end.p.then(srcEnd, srcBad)); seen(w[S].end.p.then(() => { if (!over) dstBad(new TE("the destination writable stream closed before all data could be piped to it")); }, dstBad));
  const loop = () => {
    if (over) return;
    w.ready.then(() => { if (over) return; ask(d[S], { chunk(v) { writes = seen(wWrite(w[S], v)).catch(() => {}); loop(); }, close() {}, error() {} }); }, () => {});
  };
  loop();
  return done.p;
};

// ---- writable. State: {s: writable|erroring|errored|closed, e, w (writer), c, reqs, doing, closeReq, closeDoing, abort, full}
const closing = t => !!(t.closeReq || t.closeDoing);
const busyW = t => !!(t.doing || t.closeDoing);
const refuse = t => { if (t.closeReq) { t.closeReq.bad(t.e); t.closeReq = U; } const w = t.w; if (w) { w.end.bad(t.e); seen(w.end.p); } };
const startError = (t, e) => { t.s = "erroring"; t.e = e; const w = t.w; if (w) notReady(w, e); if (!busyW(t) && t.c.started) finishError(t); };
const finishError = t => {
  t.s = "errored";
  clear(t.c);
  const q = t.reqs; t.reqs = [];
  for (const l of q) l.bad(t.e);
  const a = t.abort;
  if (!a) { refuse(t); return; }
  t.abort = U;
  if (a.was) { a.l.bad(t.e); refuse(t); return; }
  const f = t.c.abort; t.c.drop();
  call(f, t.c.sink, a.why).then(() => { a.l.ok(); refuse(t); }, e => { a.l.bad(e); refuse(t); });
};
const dealError = (t, e) => { if (t.s === "writable") startError(t, e); else if (t.s === "erroring") finishError(t); };
const notReady = (w, e) => { if (w.isReady) { w.ready = later(); } w.isReady = true; w.ready.bad(e); seen(w.ready.p); };
const pressure = (t, full) => { const w = t.w; if (w && full !== t.full) { if (full) { w.ready = later(); w.isReady = false; } else { w.ready.ok(); w.isReady = true; } } t.full = full; };
const wAbort = (t, why) => {
  if (t.s === "closed" || t.s === "errored") return yes();
  t.c.signal.abort(why);
  if (t.s === "closed" || t.s === "errored") return yes();
  if (t.abort) return t.abort.l.p;
  const was = t.s === "erroring", l = later();
  t.abort = { l, why: was ? U : why, was };
  if (!was) startError(t, why);
  return l.p;
};
const wClose = t => {
  if (t.s === "closed" || t.s === "errored") return no(E("ERR_INVALID_STATE", "Cannot close a stream that is " + t.s));
  const l = t.closeReq = later(), w = t.w;
  if (w && t.full && t.s === "writable") { w.ready.ok(); w.isReady = true; }
  t.c.q.push([S, 0]);
  t.c.pump();
  return l.p;
};
const wWrite = (w, v) => {
  const t = w.t, c = t.c;
  let n;
  try { n = c.size(v); } catch (e) { if (t.s === "writable") c.fail(e); n = 1; }
  if (t !== w.t) return no(E("ERR_INVALID_STATE", "Writer is not bound to a WritableStream"));
  if (t.s === "errored") return no(t.e);
  if (closing(t) || t.s === "closed") return no(E("ERR_INVALID_STATE", "WritableStream is closed"));
  if (t.s === "erroring") return no(t.e);
  const l = later();
  t.reqs.push(l);
  try { put(c, v, n); } catch (e) { c.fail(e); return l.p; }
  if (!closing(t) && t.s === "writable") pressure(t, c.room() <= 0);
  c.pump();
  return l.p;
};
class WritableStreamDefaultController {
  constructor(k) { illegal(k, "WritableStreamDefaultController"); }
  get signal() { return st(this, "WritableStreamDefaultController").signal.signal; }
  error(e) { const c = st(this, "WritableStreamDefaultController"); if (c.t.s === "writable") c.fail(e); }
}
const writeController = (t, sink, hwm, size) => {
  const face = new WritableStreamDefaultController(KEY), c = hidden(face, { ...queue(), t, face, sink, signal: new AbortController(), started: false });
  const start = fn(sink, "start", "underlyingSink");
  c.write = fn(sink, "write", "underlyingSink"); c.close = fn(sink, "close", "underlyingSink"); c.abort = fn(sink, "abort", "underlyingSink"); c.size = size;
  t.c = c;
  c.drop = () => { c.write = c.close = c.abort = U; c.size = () => 1; };
  c.room = () => hwm - c.total;
  c.fail = e => { c.drop1?.(); startError(t, e); };
  pressure(t, c.room() <= 0);
  c.pump = () => {
    if (!c.started || t.doing) return;
    if (t.s === "erroring") { finishError(t); return; }
    if (!c.q.length) return;
    if (c.q[0][0] === S) {
      t.closeDoing = t.closeReq; t.closeReq = U;
      c.q.shift();
      const f = c.close; c.drop();
      call(f, sink).then(() => { t.closeDoing.ok(); t.closeDoing = U; if (t.s === "erroring") { t.e = U; if (t.abort) { t.abort.l.ok(); t.abort = U; } } t.s = "closed"; t.w?.end.ok(); }, e => { t.closeDoing.bad(e); t.closeDoing = U; if (t.abort) { t.abort.l.bad(e); t.abort = U; } dealError(t, e); });
      return;
    }
    t.doing = t.reqs.shift();
    call(c.write, sink, c.q[0][0], face).then(() => { t.doing.ok(); t.doing = U; take(c); if (!closing(t) && t.s === "writable") pressure(t, c.room() <= 0); c.pump(); }, e => { if (t.s === "writable") c.drop(); t.doing.bad(e); t.doing = U; dealError(t, e); });
  };
  const v = start ? start.call(sink, face) : U;
  yes(v).then(() => { c.started = true; c.pump(); }, e => { c.started = true; dealError(t, e); });
};
class WritableStream {
  constructor(sink, strategy) {
    if (sink !== U && !obj(sink)) throw new TE("WritableStream constructor takes an object as first argument");
    if (strategy !== U && strategy !== null && !obj(strategy)) throw new TE("WritableStream constructor takes an object as second argument, if any");
    sink ??= {};
    if (sink.type !== U) throw new RE("Invalid type is specified");
    const t = hidden(this, { s: "writable", e: U, w: U, c: U, reqs: [], doing: U, closeReq: U, closeDoing: U, abort: U, full: false }), size = sizer(strategy);
    writeController(t, sink, mark1(strategy, 1), size);
  }
  get locked() { return !!st(this, "WritableStream").w; }
  abort(why) { const t = this?.[S]; if (!t) return no(E("ERR_INVALID_THIS", "WritableStream")); return t.w ? no(E("ERR_INVALID_STATE", "WritableStream is locked")) : wAbort(t, why); }
  close() { const t = this?.[S]; if (!t) return no(E("ERR_INVALID_THIS", "WritableStream")); if (t.w) return no(E("ERR_INVALID_STATE", "WritableStream is locked")); if (closing(t)) return no(E("ERR_INVALID_STATE", "Failure closing WritableStream")); return wClose(t); }
  getWriter() { st(this, "WritableStream"); return new WritableStreamDefaultWriter(this); }
}
class WritableStreamDefaultWriter {
  constructor(s) {
    if (!(s instanceof WritableStream)) throw E("ERR_INVALID_ARG_TYPE", "stream", "WritableStream", s);
    const t = s[S];
    if (t.w) throw E("ERR_INVALID_STATE", "WritableStream is locked");
    const w = hidden(this, { t, end: later(), ready: later(), isReady: true });
    t.w = w;
    if (t.s === "writable") { if (!closing(t) && t.full) w.isReady = false; else w.ready.ok(); }
    else if (t.s === "erroring") { w.ready.bad(t.e); seen(w.ready.p); }
    else if (t.s === "closed") { w.ready.ok(); w.end.ok(); }
    else { w.ready.bad(t.e); seen(w.ready.p); w.end.bad(t.e); seen(w.end.p); }
  }
  get closed() { const w = this?.[S]; return w ? w.end.p : no(E("ERR_INVALID_THIS", "WritableStreamDefaultWriter")); }
  get ready() { const w = this?.[S]; return w ? w.ready.p : no(E("ERR_INVALID_THIS", "WritableStreamDefaultWriter")); }
  get desiredSize() { const w = st(this, "WritableStreamDefaultWriter"); if (!w.t) throw E("ERR_INVALID_STATE", "Writer is not bound to a WritableStream"); const { s } = w.t; return s === "errored" || s === "erroring" ? null : s === "closed" ? 0 : w.t.c.room(); }
  abort(why) { const w = this?.[S]; if (!w) return no(E("ERR_INVALID_THIS", "WritableStreamDefaultWriter")); return w.t ? wAbort(w.t, why) : no(E("ERR_INVALID_STATE", "Writer is not bound to a WritableStream")); }
  close() { const w = this?.[S]; if (!w) return no(E("ERR_INVALID_THIS", "WritableStreamDefaultWriter")); if (!w.t) return no(E("ERR_INVALID_STATE", "Writer is not bound to a WritableStream")); return closing(w.t) ? no(E("ERR_INVALID_STATE", "Failure to close WritableStream")) : wClose(w.t); }
  write(v) { const w = this?.[S]; if (!w) return no(E("ERR_INVALID_THIS", "WritableStreamDefaultWriter")); return w.t ? wWrite(w, v) : no(E("ERR_INVALID_STATE", "Writer is not bound to a WritableStream")); }
  releaseLock() { const w = st(this, "WritableStreamDefaultWriter"); if (!w.t) return; const e = E("ERR_INVALID_STATE", "Writer has been released"); notReady(w, e); if (w.t.s === "closed" || w.t.s === "errored") w.end = later(); w.end.bad(e); seen(w.end.p); w.t.w = U; w.t = U; }
}

// ---- transform
class TransformStreamDefaultController {
  constructor(k) { illegal(k, "TransformStreamDefaultController"); }
  get desiredSize() { return st(this, "TransformStreamDefaultController").r.c.room(); }
  enqueue(v) { st(this, "TransformStreamDefaultController").enqueue(v); }
  error(e) { st(this, "TransformStreamDefaultController").fail(e); }
  terminate() { const c = st(this, "TransformStreamDefaultController"); c.r.c.close(); c.stop(new TE("TransformStream terminated")); }
}
class TransformStream {
  #r; #w;
  constructor(t = {}, ws, rs) {
    t ??= {};
    if (!obj(t)) throw new TE("TransformStream constructor takes an object as first argument");
    if (t.readableType !== U) throw new RE("TransformStream transformer has a readableType");
    if (t.writableType !== U) throw new RE("TransformStream transformer has a writableType");
    const begin = later(), face = new TransformStreamDefaultController(KEY), c = hidden(face, { t }), start = fn(t, "start", "transformer"), change = fn(t, "transform", "transformer"), flush = fn(t, "flush", "transformer"), cancel = fn(t, "cancel", "transformer");
    let room = later(), full = true, ended = null;
    const press = f => { if (f === full) return; room.ok(); room = later(); full = f; };
    this.#w = new WritableStream({
      start: () => begin.p,
      async write(v) { if (full) { await room.p; if (c.w.s === "erroring") throw c.w.e; } try { if (change) await change.call(t, v, face); else c.enqueue(v); } catch (e) { c.fail(e); throw e; } },
      close() { return ended ??= (async () => { try { if (flush) await flush.call(t, face); } catch (e) { c.r.c.fail(e); throw e; } if (c.r.s === "errored") throw c.r.e; c.r.c.close(); })(); },
      abort(why) { return ended ??= (async () => { try { if (cancel) await cancel.call(t, why); } catch (e) { c.r.c.fail(e); throw e; } if (c.r.s === "errored") throw c.r.e; c.r.c.fail(why); })(); },
    }, { highWaterMark: mark1(ws, 1), size: ws?.size });
    this.#r = new ReadableStream({
      start: () => begin.p, pull() { press(false); return room.p; },
      cancel(why) { return ended ??= (async () => { try { if (cancel) await cancel.call(t, why); } catch (e) { c.stop(e); throw e; } if (c.w.s === "errored") throw c.w.e; c.stop(why); })(); },
    }, { highWaterMark: mark1(rs, 0), size: rs?.size });
    c.r = this.#r[S]; c.w = this.#w[S];
    c.stop = e => { if (c.w.s === "writable") c.w.c.fail(e); if (full) press(false); };
    c.fail = e => { c.r.c.fail(e); c.stop(e); };
    c.enqueue = v => { if (!c.r.c.open()) throw E("ERR_INVALID_STATE", "Readable side is not in a state that permits enqueue"); try { c.r.c.enqueue(v); } catch (e) { c.stop(e); throw c.r.e; } const f = !(c.r.reader?.asks.length > 0 || c.r.c.room() > 0); if (f !== full) press(f); };
    begin.ok(start ? start.call(t, face) : U);
  }
  get readable() { return this.#r; } get writable() { return this.#w; }
}
class TextEncoderStream { #t; constructor() { let high = ""; this.#t = new TransformStream({ transform(v, c) { let s = high + String(v); high = ""; if (/[\ud800-\udbff]$/.test(s)) { high = s.slice(-1); s = s.slice(0, -1); } if (s) c.enqueue(new TextEncoder().encode(s)); }, flush(c) { if (high) c.enqueue(new Uint8Array([239, 191, 189])); } }); } get encoding() { return "utf-8"; } get readable() { return this.#t.readable; } get writable() { return this.#t.writable; } }
class TextDecoderStream { #t; #d; constructor(l, o) { const d = this.#d = new TextDecoder(l, o); this.#t = new TransformStream({ transform(v, c) { const s = d.decode(v, { stream: true }); if (s) c.enqueue(s); }, flush(c) { const s = d.decode(); if (s) c.enqueue(s); } }); } get encoding() { return this.#d.encoding; } get fatal() { return this.#d.fatal; } get ignoreBOM() { return this.#d.ignoreBOM; } get readable() { return this.#t.readable; } get writable() { return this.#t.writable; } }
const out = { ReadableStream, ReadableStreamDefaultReader, ReadableStreamBYOBReader, ReadableStreamDefaultController, ReadableByteStreamController, ReadableStreamBYOBRequest, WritableStream, WritableStreamDefaultWriter, WritableStreamDefaultController, TransformStream, TransformStreamDefaultController, CountQueuingStrategy, ByteLengthQueuingStrategy, TextEncoderStream, TextDecoderStream };
look(ReadableStream, (r, s) => ({ locked: s.locked, state: r.s, supportsBYOB: !!r.c.bytes })); look(WritableStream, (t, s) => ({ locked: s.locked, state: t.s }));
for (const [k, f] of [["readable", r => r.s === "readable"], ["errored", r => r.s === "errored"], ["disturbed", r => !!r.dist]]) N.define(ReadableStream.prototype, Symbol.for("nodejs.stream." + k), { get() { return f(st(this, "ReadableStream")); }, configurable: true });
N.define(WritableStream, "length", { value: 0, configurable: true });
for (const k of O.keys(out)) { mark(out[k], k); N.shown.add(out[k]); }
N.readAll = all;
N.join = join;
N.streamState = s => s?.[S];
return out;
