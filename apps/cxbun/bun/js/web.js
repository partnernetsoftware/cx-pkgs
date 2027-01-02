// process, and the small classes of the web platform: events, AbortController, DOMException, structuredClone.
const Y = N.sys, TE = TypeError;
const coded = N.coded;
const codes = { IndexSizeError: 1, HierarchyRequestError: 3, WrongDocumentError: 4, InvalidCharacterError: 5, NoModificationAllowedError: 7, NotFoundError: 8, NotSupportedError: 9, InUseAttributeError: 10, InvalidStateError: 11, SyntaxError: 12, InvalidModificationError: 13, NamespaceError: 14, InvalidAccessError: 15, TypeMismatchError: 17, SecurityError: 18, URLMismatchError: 21, InvalidNodeTypeError: 24, TimeoutError: 23, DataCloneError: 25, AbortError: 20, NetworkError: 19, QuotaExceededError: 22 };
class DOMException extends Error { #n; constructor(m = "", n = "Error") { super(m); if (n !== null && typeof n === "object") { if ("cause" in n) this.cause = n.cause; n = n.name ?? "Error"; } this.#n = String(n); } get code() { return codes[this.#n] ?? 0; } get name() { return #n in this ? this.#n : "Error"; } }
for (const [k, v] of Object.entries(codes)) { const c = k.replace(/Error$/, "").replace(/([a-z])([A-Z])/g, "$1_$2").toUpperCase() + "_ERR"; N.define(DOMException, c, { value: v, enumerable: true }); N.define(DOMException.prototype, c, { value: v, enumerable: false }); }
N.define(DOMException.prototype, Symbol.toStringTag, { value: "DOMException", configurable: true });
// every event has an own `isTrusted`, and all of them the same getter for it
const trusted = Object.getOwnPropertyDescriptor({ get isTrusted() { return !!this.t_?.sure; } }, "isTrusted").get;
N.trusted = N.named("isTrusted", trusted);
const init = o => { if (o !== undefined && o !== null && typeof o !== "object" && typeof o !== "function") throw new TE("Type error"); return o ?? {}; };
class Event {
  constructor(type, options_ = undefined) {
    if (!arguments.length) throw N.coded(TE, "ERR_MISSING_ARGS", "Not enough arguments");
    const o = init(options_);
    N.define(this, "t_", { value: { type: String(type), bubbles: !!o.bubbles, cancelable: !!o.cancelable, composed: !!o.composed, target: null, now: null, stop: false, prevented: false, sure: false, at: 0, o } });
    N.define(this, "isTrusted", { get: trusted, set: undefined, enumerable: true, configurable: false });
  }
  get type() { return this.t_.type; } get target() { return this.t_.target; } get currentTarget() { return this.t_.now; } get eventPhase() { return this.t_.now ? 2 : 0; }
  get cancelBubble() { return this.t_.stop; } set cancelBubble(v) { if (v) this.t_.stop = true; }
  get bubbles() { return this.t_.bubbles; } get cancelable() { return this.t_.cancelable; } get defaultPrevented() { return this.t_.prevented; } get composed() { return this.t_.composed; } get timeStamp() { return this.t_.at; } get srcElement() { return this.t_.target; }
  get returnValue() { return !this.t_.prevented; } set returnValue(v) { if (!v) this.preventDefault(); }
  composedPath() { return this.t_.now ? [this.t_.now] : []; } stopPropagation() { this.t_.stop = true; } stopImmediatePropagation() { this.t_.stop = this.t_.halt = true; } preventDefault() { if (this.t_.cancelable) this.t_.prevented = true; }
  initEvent(type, bubbles = false, cancelable = false) { if (this.t_.now) return; Object.assign(this.t_, { type: String(type), bubbles: !!bubbles, cancelable: !!cancelable, prevented: false, stop: false, halt: false, target: null }); }
}
for (const [k, v] of [["NONE", 0], ["CAPTURING_PHASE", 1], ["AT_TARGET", 2], ["BUBBLING_PHASE", 3]]) { N.define(Event, k, { value: v, enumerable: true }); N.define(Event.prototype, k, { value: v, enumerable: true }); }
const ushort = v => { v = Math.trunc(+v); return Number.isFinite(v) ? ((v % 65536) + 65536) % 65536 : 0; }, ulong = v => +v >>> 0, text = v => String(v), any = v => v;
// the classes with fields: [name, default, conversion]
const withFields = (name, l, more) => {
  const C = { [name]: class extends Event { constructor(type, options_ = undefined) { if (!arguments.length) throw N.coded(TE, "ERR_MISSING_ARGS", "Not enough arguments"); super(type, options_); const t = this.t_, o = t.o; for (const [k, d, f] of l) { const v = o[k]; t["f_" + k] = v === undefined ? typeof d === "object" && d ? Object.freeze([]) : d : f(v); } } } }[name];
  for (const [k] of l) N.define(C.prototype, k, { ...Object.getOwnPropertyDescriptor({ get [k]() { return this.t_["f_" + k]; } }, k), configurable: true });
  for (const k of Object.keys(more ?? {})) N.define(C.prototype, k, { value: more[k], writable: true, configurable: true });
  N.define(C.prototype, Symbol.toStringTag, { value: name, configurable: true });
  return C;
};
const ports = v => { const l = [...v]; l.forEach((x, i) => { if (!(x instanceof G.MessagePort)) throw new TE("MessageEvent constructor: Expected eventInitDict.ports[" + i + "] (" + (typeof x === "string" ? JSON.stringify(x) : '"' + String(x) + '"') + ") to be an instance of MessagePort."); }); return Object.freeze(l); };
const again = (e, type, b, c, o) => { if (e.t_.now) return; e.initEvent(type, b, c); for (const k of Object.keys(o ?? {})) e.t_["f_" + k] = o[k]; };
const CustomEvent = withFields("CustomEvent", [["detail", null, any]], { initCustomEvent(type, bubbles = false, cancelable = false, detail = null) { again(this, type, bubbles, cancelable, { detail }); } });
const MessageEvent = withFields("MessageEvent", [["origin", "", text], ["lastEventId", "", text], ["source", null, any], ["data", null, any], ["ports", [], ports]], { initMessageEvent(type, bubbles = false, cancelable = false, data = null, origin = "", lastEventId = "", source = null, l = []) { again(this, type, bubbles, cancelable, { data, origin: String(origin), lastEventId: String(lastEventId), source, ports: ports(l) }); } });
const ErrorEvent = withFields("ErrorEvent", [["message", "", text], ["filename", "", text], ["lineno", 0, ulong], ["colno", 0, ulong], ["error", null, any]]);
const CloseEvent = withFields("CloseEvent", [["wasClean", false, v => !!v], ["code", 0, ushort], ["reason", "", text]]);
N.define(Event.prototype, Symbol.toStringTag, { value: "Event", configurable: true });
// Bun prints these two in short
N.eventText = v => v instanceof ErrorEvent ? ["ErrorEvent", ["type", "message", "error"]] : v instanceof MessageEvent ? ["MessageEvent", ["type", "data"]] : undefined;
class EventTarget {
  #m = new Map();
  static { N.listeners = (t, k) => (#m in t ? t.#m.get(String(k)) ?? [] : []).map(x => x.f); }
  addEventListener(t, f, o) { if (f === null || f === undefined) return; if (typeof f !== "function" && typeof f !== "object") throw new TE("Argument 2 ('callback') to EventTarget.addEventListener must be an instance of EventListener"); t = String(t); const c = typeof o === "boolean" ? o : !!o?.capture, l = this.#m.get(t) ?? []; if (o?.signal?.aborted || l.some(x => x.f === f && x.c === c)) return; const e = { f, c, once: !!o?.once }; this.#m.set(t, [...l, e]); o?.signal?.addEventListener("abort", () => this.removeEventListener(t, f, o), { once: true }); }
  removeEventListener(t, f, o) { t = String(t); const c = typeof o === "boolean" ? o : !!o?.capture, l = this.#m.get(t); if (l) this.#m.set(t, l.filter(x => !(x.f === f && x.c === c))); }
  dispatchEvent(e) {
    if (!(e instanceof Event)) throw new TE("Argument 1 ('event') to EventTarget.dispatchEvent must be an instance of Event");
    e.t_.target = e.t_.now = this;
    for (const x of this.#m.get(e.type) ?? []) { if (!(this.#m.get(e.type) ?? []).includes(x)) continue; if (x.once) this.removeEventListener(e.type, x.f, x.c); try { if (typeof x.f === "function") x.f.call(this, e); else x.f.handleEvent(e); } catch (err) { N.throwOut(err); } if (e.t_.halt) break; }
    e.t_.now = null;
    return !e.defaultPrevented;
  }
}
N.define(EventTarget.prototype, Symbol.toStringTag, { value: "EventTarget", configurable: true });
const key = Symbol("signal");
class AbortSignal extends EventTarget {
  #on = null; #aborted = false; #reason;
  constructor(k) { if (k !== key) throw new TE("Illegal constructor"); super(); }
  get aborted() { return this.#aborted; } get reason() { return this.#reason; } get onabort() { return this.#on; } set onabort(f) { if (this.#on) this.removeEventListener("abort", this.#on); this.#on = typeof f === "function" ? f : null; if (this.#on) this.addEventListener("abort", f); }
  throwIfAborted() { if (this.#aborted) throw this.#reason; }
  fire_(r) { if (this.#aborted) return; this.#aborted = true; this.#reason = r === undefined ? new DOMException("The operation was aborted.", "AbortError") : r; this.dispatchEvent(new Event("abort")); }
  static abort(r) { const s = new AbortSignal(key); s.fire_(r === undefined ? new DOMException("The operation was aborted.", "AbortError") : r); return s; }
  static timeout(ms) { const s = new AbortSignal(key); N.timerKit.start(() => s.fire_(new DOMException("The operation timed out.", "TimeoutError")), ms, [], 0, N.fake && N.fake.abort).unref(); return s; }
  static any(l) { const s = new AbortSignal(key); for (const x of l) { if (x.aborted) { s.fire_(x.reason); return s; } } for (const x of l) x.addEventListener("abort", () => s.fire_(x.reason), { once: true }); return s; }
}
class AbortController { #s = new AbortSignal(key); get signal() { return this.#s; } abort(r) { this.#s.fire_(r); } }
N.define(AbortSignal.prototype, Symbol.toStringTag, { value: "AbortSignal", configurable: true }); N.define(AbortController.prototype, Symbol.toStringTag, { value: "AbortController", configurable: true });
let uvAll;
const uv = () => {
  if (uvAll) return uvAll;
  uvAll = {};
  const map = new Map(), text = N.uvTexts?.() ?? {};
  for (const w of N.consts().uv.split(" ")) { const i = w.indexOf(":"), k = w.slice(0, i), n = +w.slice(i + 1); uvAll["UV_" + k] = n; map.set(n, [k, text[k] ?? k]); }
  uvAll.errname = n => map.get(n)?.[0] ?? "Unknown system error " + n;
  uvAll.getErrorMap = () => map;
  uvAll.getErrorMessage = n => map.get(n)?.[1];
  return uvAll;
};
// what the platform made and has no copy: an object of one of its global classes. Classes that have one give it under N.copy.
const made = v => { for (let p = Object.getPrototypeOf(v); p && p !== Object.prototype; p = Object.getPrototypeOf(p)) { const c = Object.getOwnPropertyDescriptor(p, "constructor")?.value; if (typeof c === "function" && N.isLib(c)) { const k = c.name, d = Object.getOwnPropertyDescriptor(G, k) ?? (G.Bun && Object.getOwnPropertyDescriptor(G.Bun, k)); if (d && (d.value === c || d.get && N.isLib(d.get) && (G[k] ?? G.Bun[k]) === c) || k === "SocketAddress") return true; } } return false; };
const structuredClone = (v, o) => {
  const seen = new Map(), no = w => { throw new DOMException("The object can not be cloned.", "DataCloneError"); };
  const keepOf = (v, r) => { seen.set(v, r); return r; };
  const go = v => {
    if (typeof v === "function" || typeof v === "symbol") no();
    if (v === null || typeof v !== "object") return v;
    if (seen.has(v)) return seen.get(v);
    if (o?.moved?.has(v)) return o.moved.get(v);
    const key = N.cloneKey?.(v);
    if (key) { seen.set(v, key); return key; }
    if (typeof v[N.copy] === "function") return keepOf(v, v[N.copy]());
    if (N.workerBinding && v instanceof G.MessagePort) throw new DOMException("Object that needs transfer was found in message but not listed in transferList", "DataCloneError");
    if (N.workerBinding && (v instanceof G.MessagePort || N.uncloneable(v))) no();
    const c = N.cls(v); let r;
    const keep = x => { seen.set(v, x); return x; };
    if (c === 1) { r = keep([]); r.length = v.length; for (const k of Object.keys(v)) r[k] = go(v[k]); return r; }
    if (c === 8) return keep(new Date(v.getTime()));
    if (c === 15) return keep(new RegExp(v.source, v.flags));
    if (c === 9) { r = keep(new Map()); for (const [k, x] of v) r.set(go(k), go(x)); return r; }
    if (c === 10) { r = keep(new Set()); for (const x of v) r.add(go(x)); return r; }
    if (c === 4 || c === 5 || c === 6) return keep(Object(N.prim(v)));
    if (v instanceof DOMException) { r = keep(new DOMException(v.message, v.name)); N.define(r, "stack", { value: v.stack, writable: true, configurable: true }); return r; }
    if (c === 3) { const E = { EvalError, RangeError, ReferenceError, SyntaxError, TypeError, URIError }[v.name] ?? Error; r = keep(new E(v.message)); N.define(r, "stack", { value: v.stack, writable: true, configurable: true }); if ("cause" in v) N.define(r, "cause", { value: go(v.cause), writable: true, configurable: true }); return r; }
    if (c === 19) { const t = o?.transfer?.includes(v); return keep(t ? v.transfer() : v.slice(0)); }
    if (c === 20) return keep(new G[v[Symbol.toStringTag]](go(v.buffer), v.byteOffset, v.length));
    if (c === 21) return keep(new DataView(go(v.buffer), v.byteOffset, v.byteLength));
    if (c !== 0 && c !== 16 || made(v)) no();
    r = keep({});
    for (const k of Object.keys(v)) r[k] = go(v[k]);
    return r;
  };
  return go(v);
};

// ---- process
const process = Object.create(Object.create(Object.prototype, { constructor: { value: { process: function () {} }.process, writable: true, configurable: true } }));
N.early = { process };    // node:events puts its own prototype under that of process when it loads
N.define(process, "mainModule", { get: () => N.mods.main(), set(v) { N.define(process, "mainModule", { value: v, writable: true, configurable: true, enumerable: true }); }, configurable: true, enumerable: true });
const [plat, arch] = Y.host(), EventEmitter = N.builtin("events");
if (!(process instanceof EventEmitter)) Object.setPrototypeOf(Object.getPrototypeOf(process), EventEmitter.prototype);
const env = {};
for (const e of Y.env()) { const i = e.indexOf("=", 1); env[e.slice(0, i)] = e.slice(i + 1); }
if (N.parent) { delete env.NODE_CHANNEL_FD; delete env.NODE_CHANNEL_SERIALIZATION_MODE; }
const speaks = n => N.parent && (n === "message" || n === "disconnect");    // the channel to the parent opens for who listens
// a new time zone counts at once for every Date: TZ is a name that hears of it, once it is there and before
let zone;
const TZ = { get: () => zone, set(v) { zone = String(v); N.timeZone(zone); if (!Object.hasOwn(env, "TZ")) N.define(env, "TZ", TZ); }, enumerable: true, configurable: true };
if ("TZ" in env) { zone = env.TZ; N.define(env, "TZ", TZ); }
Object.setPrototypeOf(env, Object.create(Object.prototype, { TZ: { get() {}, set: TZ.set } }));
// a listener for a signal: the loop looks whether one came
const sigs = new Set(), isSig = n => typeof n === "string" && /^SIG[A-Z0-9]+$/.test(n) && n !== "SIGKILL" && n !== "SIGSTOP" && N.sigNo.known(n);
const heed = n => { if (!isSig(n) || sigs.has(n)) return; sigs.add(n); Y.sigHandle(N.sigNo(n), 1); N.signals = () => { for (let s; (s = Y.sigTake());) { const k = N.sigName(s); if (sigs.has(k)) process.emit(k, k, s); } }; };
const quiet = n => { if (sigs.has(n) && process.listenerCount(n) === 0) { sigs.delete(n); Y.sigHandle(N.sigNo(n), 0); } };
for (const k of ["on", "addListener", "once", "prependListener", "prependOnceListener"]) N.define(Object.getPrototypeOf(process), k, { value: N.named(k, function (n, f) { const r = EventEmitter.prototype[k].call(this, n, f); heed(n); if (speaks(n)) N.ipc().mine.changed(true); return r; }), writable: true, configurable: true });
for (const k of ["off", "removeListener", "removeAllListeners"]) N.define(Object.getPrototypeOf(process), k, { value: N.named(k, function (...a) { const r = EventEmitter.prototype[k].apply(this, a); if (a.length) quiet(a[0]); else for (const s of [...sigs]) quiet(s); if (N.parent && (!a.length || speaks(a[0]))) N.ipc().mine.changed(false); return r; }), writable: true, configurable: true });
let warned = false;
const t0 = N.mono(), ok = (rc, c, p) => { if (typeof rc === "number" && rc < 0) throw N.sysError(rc, c, p); return rc; };
const out = fd => { let s; return () => s ??= Object.assign(new EventEmitter(), { fd, isTTY: Y.isatty(fd) || undefined, writable: true, columns: 80, rows: 24, _type: "fs", _writableState: { errorEmitted: false }, write(v, e, cb) { if (typeof e === "function") cb = e; if (typeof v === "string") N.write(fd, v); else { const b = N.bytesOf(v); let at = 0; while (at < b.length) { const k = Y.write(fd, b, at, b.length - at, -1); if (k <= 0) break; at += k; } } if (cb) process.nextTick(cb); return true; }, end(v, e, cb) { if (v !== undefined && typeof v !== "function") this.write(v, e); (typeof v === "function" ? v : cb)?.(); return this; }, cork() {}, uncork() {}, getColorDepth: () => 1, hasColors: () => false, getWindowSize: () => [80, 24], ref() { return this; }, unref() { return this; } }); };
const so = out(1), se = out(2);
// whole ms and the ns after them; the clock of bun:test (N.fake) keeps whole ns in the fraction of its ms
const hrNow = () => { const c = N.fake, fake = c && c.hr, t = fake ? c.now : N.mono(), ms = Math.floor(t), x = (t - ms) * 1e6; return [ms, fake ? Math.round(x) : Math.floor(x)]; };
const hr = Object.assign(p => { if (p !== undefined) { if (!Array.isArray(p)) throw N.codeError("ERR_INVALID_ARG_TYPE", "time", "Array", p); if (p.length !== 2) throw N.codeError("ERR_OUT_OF_RANGE", "time", 2, p.length); } const [ms, ns] = hrNow(), s = Math.floor(ms / 1000), n = (ms - s * 1000) * 1e6 + ns; if (!p) return [s, n]; let a = s - p[0], b = n - p[1]; if (b < 0) { a--; b += 1e9; } return [a, b]; }, { bigint() { const [ms, ns] = hrNow(); return BigInt(ms) * 1000000n + BigInt(ns); } });
let title = Y.exe(), exiting = false, exitCode;
const exit = c => { if (c !== undefined) process.exitCode = c; if (!exiting) { exiting = true; process.emit("exit", process.exitCode ?? 0); } for (const f of N.exits.splice(0)) try { f(); } catch {} N.exit(+(process.exitCode ?? 0)); };
const P = {
  env, platform: plat, arch, argv: N.noFile ? [Y.exe(), ...N.argv.slice(1)] : [Y.exe(), N.main, ...N.argv.slice(1)], argv0: Y.exe(), execArgv: N.execArgv, execPath: Y.exe(), pid: Y.id(0), ppid: Y.id(1), version: "v26.12.1",
  versions: { node: "26.12.1", bun: N.version, v8: "14.6.202.34-node.40", modules: "147", uv: "1.48.0", napi: "10", openssl: "1.1.0", boringssl: "3b0ec9f1c48faf732ff266a876053a503da3cb2d", zlib: "1.3.2.1-motley", llhttp: "9.4.4", ares: "1.34.9", unicode: "18.0" }, release: { name: "node", sourceUrl: "", headersUrl: "" }, config: { target_defaults: {}, variables: { v8_enable_i18n_support: 1, enable_lto: false, node_module_version: 147, napi_build_version: 10, node_builtin_shareable_builtins: [], node_byteorder: "little", node_without_node_options: true, clang: 0, coverage: false, debug_node: false, host_arch: arch, target_arch: arch, asan: 0 } }, features: { inspector: true, debug: false, uv: true, ipv6: true, tls_alpn: true, tls_sni: true, tls_ocsp: true, tls: true, cached_builtins: true, openssl_is_boringssl: true, quic: false, require_module: true, typescript: "transform" }, allowedNodeEnvironmentFlags: new Set(), exitCode: undefined, moduleLoadList: [], noDeprecation: false, isBun: true, revision: N.revision, browser: false,
  get title() { return title; }, set title(v) { title = String(v); }, get stdout() { return so(); }, get stderr() { return se(); }, get stdin() { return stdin(); },
  cwd: () => ok(Y.cwd(), "getcwd"), chdir(d) { if (typeof d !== "string") throw coded(TE, "ERR_INVALID_ARG_TYPE", "The \"directory\" argument must be of type string. Received " + N.received(d)); const r = Y.chdir(d); if (r < 0) throw N.sysError(r, "chdir", Y.cwd(), d); }, exit, reallyExit: c => N.exit(c), abort() { Y.kill(Y.id(0), N.sigNo("SIGABRT")); },
  nextTick(f, ...a) { if (typeof f !== "function") throw coded(TE, "ERR_INVALID_ARG_TYPE", "The \"callback\" argument must be of type function. Received " + N.received(f)); N.ticks.push({ f, a, ctx: N.context() }); },
  hrtime: hr, uptime: () => (N.mono() - t0) / 1000, umask(m) { if (m === undefined) { const w = Y.umask(0); Y.umask(w); return w; } if (typeof m === "string") { if (!/^[0-7]+$/.test(m) || parseInt(m, 8) > 4294967295) throw N.codeError("ERR_INVALID_ARG_VALUE", "mask", m, "must be a 32-bit unsigned integer or an octal string"); m = parseInt(m, 8); } else if (typeof m !== "number") throw N.codeError("ERR_INVALID_ARG_TYPE", "mask", "number", m); else if (!Number.isInteger(m)) throw N.codeError("ERR_OUT_OF_RANGE", "mask", "an integer", m); else if (m < 0 || m > 4294967295) throw N.codeError("ERR_OUT_OF_RANGE", "mask", ">= 0 && <= 4294967295", m); return Y.umask(m & 0o777); },
  memoryUsage: Object.assign(() => { const r = Y.times()[2] * 1024; return { rss: r, heapTotal: r, heapUsed: N.sys.heap(), external: 0, arrayBuffers: 0 }; }, { rss: () => Y.times()[2] * 1024 }), cpuUsage(p) { const [u, s] = Y.times(); return { user: u * 1000 - (p?.user ?? 0), system: s * 1000 - (p?.system ?? 0) }; }, resourceUsage: () => { const [u, s, m] = Y.times(); return { userCPUTime: u * 1000, systemCPUTime: s * 1000, maxRSS: m }; }, constrainedMemory: () => 0, availableMemory: () => N.builtin("os").freemem(), getActiveResourcesInfo: () => [],
  kill(pid, s) { if (typeof pid !== "number") throw coded(TE, "ERR_INVALID_ARG_TYPE", "The \"pid\" argument must be of type number. Received " + N.received(pid)); const r = Y.kill(pid, N.sigNo(s)); if (r < 0) { const c = N.sysError(r, "kill"), e = new Error("kill() failed: " + c.code + ": " + ({ ESRCH: "No such process", EPERM: "Operation not permitted", EINVAL: "Invalid argument" }[c.code] ?? c.message)); e.syscall = "kill"; e.errno = -r; e.code = c.code; throw e; } return true; },
  emitWarning(w, t, c) { if (t !== null && typeof t === "object") ({ type: t, code: c } = t); const e = w instanceof Error ? w : new Error(String(w)); if (!(w instanceof Error)) { e.name = typeof t === "string" ? t : "Warning"; if (c) e.code = c; } queueMicrotask(() => { N.write(2, "(node:" + process.pid + ") " + (e.code ? "[" + e.code + "] " : "") + e.name + ": " + e.message + "\n" + (warned ? "" : "(Use `bun --trace-warnings ...` to show where the warning was created)\n")); warned = true; process.emit("warning", e); }); },
  report: { getReport: () => ({ libuv: [], header: { glibcVersionRuntime: plat === "linux" ? "2.35" : undefined } }) }, binding(n) { if (n === "constants") { N.library(); return N.bindingConstants; } if (n === "uv") return uv(); if (n === "http_parser") return N.httpParser(); if (n === "crypto/x509") return { isX509Certificate: v => N.asymParts().isX509(v) }; throw new Error("No such binding: " + n); }, getBuiltinModule: n => N.isBuiltin(n) ? N.builtin(n) : undefined, setUncaughtExceptionCaptureCallback() {}, hasUncaughtExceptionCaptureCallback: () => false, setSourceMapsEnabled() {}, loadEnvFile() {}, assert(c, m) { if (!c) throw new Error(m ?? "assertion error"); },
};
if (plat !== "win32") Object.assign(P, { getuid: () => Y.id(2), geteuid: () => Y.id(3), getgid: () => Y.id(4), getegid: () => Y.id(5), getgroups: () => [Y.id(4)], setuid() {}, setgid() {} });
Object.defineProperties(process, Object.getOwnPropertyDescriptors(P));
{ const C = N.parent && N.ipc().mine, own = (k, v) => N.define(process, k, { value: v, writable: true, enumerable: true, configurable: true });
  own("send", C ? { send(message) { return C.send(...arguments); } }.send : undefined); own("disconnect", C ? { disconnect() { C.disconnect(); } }.disconnect : undefined);
  N.define(process, "connected", { get: N.named("connected", () => !!C && C.connected()), set: N.named("connected", v => { own("connected", v); }), enumerable: true, configurable: true });
  if (C) N.define(process, "channel", { get() { const v = C.channel(); own("channel", v); return v; }, set(v) { own("channel", v); }, enumerable: true, configurable: true }); else own("channel", undefined); }
N.define(process, Symbol.toStringTag, { value: "process", configurable: true });
N.define(process, "_events", { value: Object.create(null), writable: true, enumerable: false }); N.define(process, "_eventsCount", { value: 0, writable: true, enumerable: false });
let input;
const stdin = () => input ??= Object.assign(new EventEmitter(), { fd: 0, isTTY: Y.isatty(0) || undefined, on(n, f) { EventEmitter.prototype.on.call(this, n, f); if ((n === "data" || n === "end" || n === "readable") && !this.w) { const b = new Uint8Array(65536); let open = true; N.watch(this.w = { ref: true, fds: () => open ? [0] : [], ready: () => { const k = Y.read(0, b, 0, b.length, -1); if (k <= 0) { open = false; this.emit("end"); this.emit("close"); } else { const q = N.builtin("buffer").Buffer.from(b.slice(0, k)); this.emit("data", this.e ? q.toString(this.e) : q); } }, check: () => true, over: () => !open }); } return this; }, setEncoding(e) { this.e = e; return this; }, resume() { return this; }, pause() { return this; }, unref() { return this; }, ref() { return this; }, async *[Symbol.asyncIterator]() { const b = new Uint8Array(65536); for (;;) { const k = Y.read(0, b, 0, b.length, -1); if (k <= 0) return; const q = N.builtin("buffer").Buffer.from(b.slice(0, k)); yield this.e ? q.toString(this.e) : q; } } });
for (const C of [Event, CustomEvent, MessageEvent, ErrorEvent, CloseEvent, EventTarget, AbortSignal, AbortController]) for (const k of Object.getOwnPropertyNames(C.prototype)) if (k !== "constructor") N.define(C.prototype, k, { enumerable: true });
for (const C of [Event, CustomEvent, CloseEvent, EventTarget, AbortSignal, AbortController]) N.shown.add(C);
return { process, DOMException, Event, CustomEvent, MessageEvent, ErrorEvent, CloseEvent, EventTarget, AbortSignal, AbortController, structuredClone };
