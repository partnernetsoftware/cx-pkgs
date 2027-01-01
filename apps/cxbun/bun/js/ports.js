// MessageChannel, MessagePort, BroadcastChannel and the natives of node:worker_threads. Everything is in one thread:
// there is no Worker yet.
const TE = TypeError, later = G.setImmediate, KEY = Symbol("port"), dom = (m, n) => new G.DOMException(m, n);
const states = new WeakMap(), hold = () => G.setInterval(() => {}, 2147483647);
const named = (C, n) => N.define(C.prototype, Symbol.toStringTag, { value: n, configurable: true });
const copy = (v, list) => {    // the value as the other side sees it, and the ports that moved there
  const transfer = Array.isArray(list) ? list : list?.transfer ? [...list.transfer] : [], moved = new Map(), ports = [];
  for (const t of transfer) {
    if (t === null || typeof t !== "object") throw new TE("transfer list must contain objects");
    if (moved.has(t) || transfer.indexOf(t) !== transfer.lastIndexOf(t)) throw dom("Duplicate transferable for structured clone", "DataCloneError");
    const s = states.get(t);
    if (s) { if (s.closed || s.port !== t) throw dom("MessagePort in transfer list is already detached", "DataCloneError"); moved.set(t, null); }
    else if (untransferable.has(t)) throw dom("The object can not be cloned.", "DataCloneError");
  }
  const give = new Map();
  for (const t of moved.keys()) { const p = new MessagePort(KEY); give.set(t, p); ports.push(p); }
  const data = G.structuredClone(v, { transfer, moved: give });
  for (const [t, p] of give) { const s = states.get(t); s.rest(); states.set(t, { closed: true, queue: [] }); s.port = p; s.live = false; states.set(p, s); }
  return { data, ports };
};
const untransferable = new WeakSet(), uncloneable = new WeakSet();
class MessagePort extends G.EventTarget {
  #on = null; #bad = null;
  constructor(k) { if (k !== KEY) throw new TE("Illegal constructor"); super(); }
  get onmessage() { return this.#on; }
  set onmessage(f) { if (this.#on) super.removeEventListener("message", this.#on); this.#on = typeof f === "function" ? f : null; if (this.#on) { super.addEventListener("message", this.#on); this.start(); } }
  get onmessageerror() { return this.#bad; }
  set onmessageerror(f) { if (this.#bad) super.removeEventListener("messageerror", this.#bad); this.#bad = typeof f === "function" ? f : null; if (this.#bad) super.addEventListener("messageerror", this.#bad); }
  addEventListener(t, ...a) { super.addEventListener(t, ...a); if (t === "message") this.start(); }
  postMessage(v, list) {
    if (!arguments.length) throw new TE("Not enough arguments");
    const s = states.get(this);
    if (Array.isArray(list) ? list.includes(this) : list?.transfer?.includes?.(this)) throw dom("Transfer list contains source port", "DataCloneError");
    const m = copy(v, list);
    if (s.closed || !s.peer || s.peer.closed) return;
    s.peer.queue.push(m);
    s.peer.wake();
  }
  start() { const s = states.get(this); if (s.closed || s.live) return; s.live = true; s.keep(); s.wake(); }
  close() { const s = states.get(this); if (s.closed) return; const p = s.peer; for (const x of [s, p]) if (x && !x.closed) { x.closing = true; later(() => x.end()); } }
  ref() { const s = states.get(this); if (!s.closed) { s.wanted = true; s.keep(); } }
  unref() { const s = states.get(this); s.wanted = false; s.rest?.(); }
  hasRef() { return !!states.get(this).timer; }
}
class Side {
  queue = []; peer; port; live = false; closed = false; closing = false; wanted = true; timer; busy = false;
  keep() { if (this.wanted && !this.timer && !this.closed) this.timer = hold(); }
  rest() { if (this.timer) G.clearInterval(this.timer); this.timer = undefined; }
  wake() { if (!this.live || this.busy || !this.queue.length) return; this.busy = true; later(() => { this.busy = false; if (this.closed || !this.live || !this.queue.length) return; const m = this.queue.shift(); this.wake(); this.port.dispatchEvent(new G.MessageEvent("message", { data: m.data, ports: m.ports })); }); }
  end() { if (this.closed) return; while (this.live && this.queue.length) { const m = this.queue.shift(); this.port.dispatchEvent(new G.MessageEvent("message", { data: m.data, ports: m.ports })); } this.closed = true; this.rest(); this.port.dispatchEvent(new G.Event("close")); }
}
class MessageChannel {
  constructor() {
    const a = new Side(), b = new Side();
    a.peer = b; b.peer = a;
    for (const s of [a, b]) { s.port = new MessagePort(KEY); states.set(s.port, s); }
    for (const [k, s] of [["port1", a], ["port2", b]]) N.define(this, k, { value: s.port, enumerable: true, configurable: true });
  }
}
const rooms = new Map();
class BroadcastChannel extends G.EventTarget {
  #name; #on = null; #closed = false; #timer;
  constructor(name) { if (!arguments.length) throw new TE("Not enough arguments"); super(); this.#name = String(name); let r = rooms.get(this.#name); if (!r) rooms.set(this.#name, r = new Set()); r.add(this); this.#timer = hold(); }
  get name() { return this.#name; }
  get onmessage() { return this.#on; }
  set onmessage(f) { if (this.#on) this.removeEventListener("message", this.#on); this.#on = typeof f === "function" ? f : null; if (this.#on) this.addEventListener("message", this.#on); }
  postMessage(v) {
    if (!arguments.length) throw new TE("Not enough arguments");
    if (this.#closed) throw dom("This BroadcastChannel is closed", "InvalidStateError");
    const m = copy(v);
    for (const c of rooms.get(this.#name) ?? []) if (c !== this) later(() => { if (!c.#closed) c.dispatchEvent(new G.MessageEvent("message", { data: G.structuredClone(m.data) })); });
  }
  close() { if (this.#closed) return; this.#closed = true; rooms.get(this.#name)?.delete(this); G.clearInterval(this.#timer); }
  ref() { this.#timer.ref(); return this; } unref() { this.#timer.unref(); return this; }
}
class WebSocket extends G.EventTarget { constructor() { super(); throw new Error("cxbun: WebSocket is not there yet"); } }
["CONNECTING", "OPEN", "CLOSING", "CLOSED"].forEach((k, i) => { for (const o of [WebSocket, WebSocket.prototype]) N.define(o, k, { value: i, enumerable: true }); });
named(WebSocket, "WebSocket");
class Worker extends G.EventTarget { constructor() { super(); throw new Error("cxbun: Worker is not there yet"); } }
named(MessagePort, "MessagePort"); named(MessageChannel, "MessageChannel"); named(BroadcastChannel, "BroadcastChannel"); named(Worker, "Worker");
const take = p => { const s = states.get(p); if (!s) throw N.codeError("ERR_INVALID_ARG_TYPE", "port", "MessagePort", p); const m = s.queue.shift(); return m === undefined ? undefined : { message: m.data }; };
N.workerBinding = [null, 0, take, new Map(), "", p => { const s = states.get(p); return !!s && !s.closed; }, v => { if (v !== null && typeof v === "object") untransferable.add(v); }, v => v !== null && typeof v === "object" && untransferable.has(v), v => { if (v !== null && typeof v === "object") uncloneable.add(v); }, () => {}, false, () => {}, () => {}, MessagePort, MessageChannel, BroadcastChannel, Worker];
N.uncloneable = v => uncloneable.has(v);
return { WebSocket, MessageChannel, MessagePort, BroadcastChannel, Worker };
