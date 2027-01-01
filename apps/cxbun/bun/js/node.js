// The small modules of Node.js: each name is a function that makes the module when it is first asked for.
const Y = N.sys, TE = TypeError, RE = RangeError, O = Object;
const coded = (E, code, m) => { const e = new E(m); e.code = code; return e; };
const received = N.received = v => v == null ? String(v) : typeof v === "function" ? "function " + v.name : typeof v === "object" ? v.constructor?.name ? "an instance of " + v.constructor.name : N.inspect(v) : "type " + typeof v + " (" + (typeof v === "string" ? "'" + (v.length > 28 ? v.slice(0, 25) + "..." : v) + "'" : String(v)) + ")";
const argType = (name, want, v) => coded(TE, "ERR_INVALID_ARG_TYPE", "The \"" + name + "\" " + (name.includes(".") ? "property" : "argument") + " must be " + want + ". Received " + received(v));
const ERR = { EPERM: "operation not permitted", ENOENT: "no such file or directory", ESRCH: "no such process", EINTR: "interrupted system call", EIO: "i/o error", ENXIO: "no such device or address", E2BIG: "argument list too long", ENOEXEC: "exec format error", EBADF: "bad file descriptor", EAGAIN: "resource temporarily unavailable", ENOMEM: "not enough memory", EACCES: "permission denied", EFAULT: "bad address in system call argument", EBUSY: "resource busy or locked", EEXIST: "file already exists", EXDEV: "cross-device link not permitted", ENODEV: "no such device", ENOTDIR: "not a directory", EISDIR: "illegal operation on a directory", EINVAL: "invalid argument", ENFILE: "file table overflow", EMFILE: "too many open files", ENOTTY: "inappropriate ioctl for device", EFBIG: "file too large", ENOSPC: "no space left on device", ESPIPE: "invalid seek", EROFS: "read-only file system", EMLINK: "too many links", EPIPE: "broken pipe", ENAMETOOLONG: "name too long", ENOSYS: "function not implemented", ENOTEMPTY: "directory not empty", ELOOP: "too many symbolic links encountered", ECONNREFUSED: "connection refused", ECONNRESET: "connection reset by peer", EADDRINUSE: "address already in use", ETIMEDOUT: "connection timed out", ENOTSUP: "operation not supported on socket" };
let byNo;
const errName = n => { if (!byNo) { byNo = new Map(); for (const k in ERR) byNo.set(Y.errno(k), k); } return byNo.get(Math.abs(n)) ?? "UNKNOWN"; };
N.sysError = (rc, call, p, to) => { const c = errName(rc), e = new Error(c + ": " + (ERR[c] ?? "unknown error") + ", " + call + (p !== undefined ? " '" + p + "'" : "") + (to !== undefined ? " -> '" + to + "'" : "")); e.errno = rc; e.code = c; e.syscall = call; if (p !== undefined) e.path = p; if (to !== undefined) e.dest = to; return e; };
const SIG = {};
for (const s of ["HUP", "INT", "QUIT", "ILL", "TRAP", "ABRT", "BUS", "FPE", "KILL", "USR1", "SEGV", "USR2", "PIPE", "ALRM", "TERM", "CHLD", "CONT", "STOP", "TSTP", "TTIN", "TTOU", "URG", "XCPU", "XFSZ", "VTALRM", "PROF", "WINCH", "IO", "SYS"]) { const n = Y.signo("SIG" + s); if (n > 0) SIG["SIG" + s] = n; }
N.sigName = n => { for (const k in SIG) if (SIG[k] === n) return k; return null; };
N.sigNo = s => { if (s === undefined || s === null) return SIG.SIGTERM; if (typeof s === "number") return s; const n = SIG[s] ?? SIG["SIG" + s]; if (n === undefined) throw coded(TE, "ERR_UNKNOWN_SIGNAL", "Unknown signal: " + s); return n; };
const M = {};

// ---- path: the rules are bun/nodepath.cx
const FN = ["basename", "dirname", "extname", "normalize", "join", "resolve", "relative", "toNamespacedPath", "isAbsolute", "format", "parse"];
M.path = () => {
  const one = w => {
    const str = (v, n) => { if (typeof v !== "string") throw coded(TE, "ERR_INVALID_ARG_TYPE", "The \"" + n + "\" property must be of type string, got " + typeof v); return v; };
    const c = (k, ...a) => Y.path(w, k, ...a);
    return {
      resolve(...a) { a.forEach((v, i) => str(v, "paths[" + i + "]")); return c(5, ...a); }, normalize(p) { return c(3, str(p, "path")); }, isAbsolute(p) { return c(8, str(p, "path")); },
      join(...a) { a.forEach((v, i) => str(v, "paths[" + i + "]")); return c(4, ...a); }, relative(a, b) { return c(6, str(a, "from"), str(b, "to")); }, toNamespacedPath(p) { return typeof p === "string" ? c(7, p) : p; },
      dirname(p) { return c(1, str(p, "path")); }, basename(p, s) { if (s !== undefined) str(s, "ext"); str(p, "path"); return s === undefined ? c(0, p) : c(0, p, s); }, extname(p) { return c(2, str(p, "path")); },
      format(o) { if (o === null || typeof o !== "object") throw coded(TE, "ERR_INVALID_ARG_TYPE", "The \"pathObject\" property must be of type object, got " + typeof o); let e = o.ext ? String(o.ext) : ""; if (e && e[0] !== ".") e = "." + e; return c(9, o.root ?? "", o.dir ?? "", o.base ?? "", e, o.name ?? ""); },
      parse(p) { const [root, dir, base, ext, name] = c(10, str(p, "path")); return { root, dir, base, ext, name }; },
      matchesGlob(p, g) { return N.builtin("bun").Glob ? new (N.builtin("bun").Glob)(g).match(p) : false; },
      sep: w ? "\\" : "/", delimiter: w ? ";" : ":", win32: null, posix: null, _makeLong: null,
    };
  };
  const posix = one(0), win32 = one(1);
  posix._makeLong = posix.toNamespacedPath; win32._makeLong = win32.toNamespacedPath;
  posix.posix = win32.posix = posix; posix.win32 = win32.win32 = win32;
  return process.platform === "win32" ? win32 : posix;
};
M["path/posix"] = () => N.builtin("path").posix;
M["path/win32"] = () => N.builtin("path").win32;

// ---- os
M.os = () => {
  const [plat, arch, host, cpus] = Y.host(), win = plat === "win32", fs = () => N.builtin("fs"), proc = (f, d) => { try { return fs().readFileSync(f, "utf8"); } catch { return d; } };
  const mem = k => { const m = new RegExp("^" + k + ":\\s+(\\d+)", "m").exec(proc("/proc/meminfo", "")); return m ? +m[1] * 1024 : 0; };
  const env = process.env, signals = { ...SIG }, errno = {};
  for (const k in ERR) errno[k] = Y.errno(k);
  return {
    EOL: win ? "\r\n" : "\n", devNull: win ? "\\\\.\\nul" : "/dev/null", constants: { signals, errno, priority: { PRIORITY_LOW: 19, PRIORITY_BELOW_NORMAL: 10, PRIORITY_NORMAL: 0, PRIORITY_ABOVE_NORMAL: -7, PRIORITY_HIGH: -14, PRIORITY_HIGHEST: -20 }, UV_UDP_REUSEADDR: 4, dlopen: {} },
    platform: () => plat, arch: () => arch, machine: () => arch === "x64" ? "x86_64" : plat === "darwin" ? "arm64" : "aarch64", type: () => win ? "Windows_NT" : plat === "darwin" ? "Darwin" : "Linux", hostname: () => host, endianness: () => "LE",
    release: () => proc("/proc/sys/kernel/osrelease", "").trim(), version: () => proc("/proc/sys/kernel/version", "").trim(), uptime: () => parseFloat(proc("/proc/uptime", "0")), loadavg: () => { const a = proc("/proc/loadavg", "0 0 0").split(" ").slice(0, 3).map(Number); return a; },
    totalmem: () => mem("MemTotal"), freemem: () => mem("MemAvailable"), availableParallelism: () => cpus, cpus: () => Array.from({ length: cpus }, () => ({ model: "", speed: 0, times: { user: 0, nice: 0, sys: 0, idle: 0, irq: 0 } })),
    tmpdir: () => { let t = win ? env.TEMP || env.TMP || "C:\\Windows\\temp" : env.TMPDIR || env.TMP || env.TEMP || "/tmp"; if (t.length > 1 && /[\\/]$/.test(t) && !/^[a-z]:\\$/i.test(t)) t = t.slice(0, -1); return t; },
    homedir: () => (win ? env.USERPROFILE : env.HOME) || (() => { const u = proc("/etc/passwd", "").split("\n").map(l => l.split(":")).find(l => +l[2] === Y.id(2)); return u ? u[5] : "/"; })(),
    userInfo() { const uid = Y.id(2), u = proc("/etc/passwd", "").split("\n").map(l => l.split(":")).find(l => l[2] && +l[2] === uid); return { uid, gid: Y.id(4), username: u?.[0] ?? env.USER ?? env.USERNAME ?? "unknown", homedir: u?.[5] ?? env.HOME ?? "", shell: u?.[6] ?? env.SHELL ?? null }; },
    networkInterfaces: () => ({}), getPriority: () => 0, setPriority() {},
  };
};

// ---- events
M.events = () => {
  const check = f => { if (typeof f !== "function") throw argType("listener", "of type function", f); };
  function EventEmitter(o) { EventEmitter.init.call(this, o); }
  EventEmitter.init = function (o) { if (this._events === undefined || this._events === O.getPrototypeOf(this)._events) { this._events = O.create(null); this._eventsCount = 0; } this._maxListeners ??= undefined; if (o?.captureRejections) this[kCapture] = true; };
  const kCapture = Symbol("kCapture"), rejection = Symbol.for("nodejs.rejection"), errorMonitor = Symbol("events.errorMonitor");
  const add = (e, n, f, first) => {
    check(f);
    e._events ?? EventEmitter.init.call(e);
    if (e._events.newListener !== undefined) e.emit("newListener", n, f.listener ?? f);
    const a = e._events[n];
    if (a === undefined) { e._events[n] = [f]; e._eventsCount++; } else if (first) a.unshift(f); else a.push(f);
    const l = e._events[n], m = e.getMaxListeners();
    if (m > 0 && l.length > m && !l.warned) { l.warned = true; const w = new Error("Possible EventEmitter memory leak detected. " + l.length + " " + String(n) + " listeners added to " + (e.constructor?.name ?? "EventEmitter") + ". MaxListeners is " + m + ". Use emitter.setMaxListeners() to increase limit"); w.name = "MaxListenersExceededWarning"; w.emitter = e; w.type = n; w.count = l.length; process.emitWarning(w); }
    return e;
  };
  const once = (e, n, f) => { check(f); const g = function (...a) { e.removeListener(n, g); return f.apply(e, a); }; g.listener = f; return g; };
  O.assign(EventEmitter.prototype, {
    _events: undefined, _eventsCount: 0, _maxListeners: undefined,
    setMaxListeners(n) { if (typeof n !== "number" || n < 0 || n !== n) throw coded(RE, "ERR_OUT_OF_RANGE", "The value of \"n\" is out of range. It must be a non-negative number. Received " + N.inspect(n)); this._maxListeners = n; return this; },
    getMaxListeners() { return this._maxListeners ?? EventEmitter.defaultMaxListeners; },
    emit(n, ...a) {
      const ev = this._events;
      if (n === "error" && ev?.[errorMonitor]) for (const f of [...ev[errorMonitor]]) f.apply(this, a);
      const l = ev?.[n];
      if (l === undefined) { if (n === "error") { if (a[0] instanceof Error) throw a[0]; const e = coded(Error, "ERR_UNHANDLED_ERROR", "Unhandled error. (" + (typeof a[0] === "string" ? "'" + a[0] + "'" : N.inspect(a[0])) + ")"); e.context = a[0]; throw e; } return false; }
      for (const f of l.length === 1 ? [l[0]] : [...l]) { const r = f.apply(this, a); if (this[kCapture] && r != null && typeof r.then === "function") r.then(undefined, e => { if (typeof this[rejection] === "function") this[rejection](e, n, ...a); else this.emit("error", e); }); }
      return true;
    },
    addListener(n, f) { return add(this, n, f); }, on(n, f) { return add(this, n, f); }, prependListener(n, f) { return add(this, n, f, true); },
    once(n, f) { return add(this, n, once(this, n, f)); }, prependOnceListener(n, f) { return add(this, n, once(this, n, f), true); },
    removeListener(n, f) {
      check(f);
      const l = this._events?.[n];
      if (!l) return this;
      for (let i = l.length - 1; i >= 0; i--) if (l[i] === f || l[i].listener === f) { if (l.length === 1) { delete this._events[n]; this._eventsCount--; } else { const k = [...l]; k.splice(i, 1); this._events[n] = k; } if (this._events.removeListener !== undefined) this.emit("removeListener", n, f); break; }
      return this;
    },
    removeAllListeners(n) {
      if (!this._events) return this;
      if (this._events.removeListener === undefined) { if (n === undefined) { this._events = O.create(null); this._eventsCount = 0; } else if (this._events[n]) { delete this._events[n]; this._eventsCount--; } return this; }
      if (n === undefined) { for (const k of Reflect.ownKeys(this._events)) if (k !== "removeListener") this.removeAllListeners(k); this.removeAllListeners("removeListener"); return this; }
      for (const f of [...this._events[n] ?? []].reverse()) this.removeListener(n, f);
      return this;
    },
    listeners(n) { return (this._events?.[n] ?? []).map(f => f.listener ?? f); }, rawListeners(n) { return [...this._events?.[n] ?? []]; }, eventNames() { return this._events ? Reflect.ownKeys(this._events) : []; },
    listenerCount(n, f) { const l = this._events?.[n] ?? []; return f === undefined ? l.length : l.filter(g => g === f || g.listener === f).length; },
  });
  EventEmitter.prototype.off = EventEmitter.prototype.removeListener;
  N.hide(EventEmitter.prototype);
  const abort = s => { const e = new Error("The operation was aborted", { cause: s.reason }); e.name = "AbortError"; e.code = "ABORT_ERR"; return e; };
  O.assign(EventEmitter, {
    defaultMaxListeners: 10, EventEmitter, errorMonitor, captureRejectionSymbol: rejection, captureRejections: false, usingDomains: false,
    once(e, n, o) { return new Promise((ok, bad) => { const s = o?.signal; if (s?.aborted) return bad(abort(s)); if (typeof e.addEventListener === "function" && typeof e.on !== "function") { e.addEventListener(n, v => ok([v]), { once: true }); return; } const end = () => { e.removeListener("error", no); e.removeListener(n, yes); s?.removeEventListener("abort", stop); }; const yes = (...a) => { end(); ok(a); }, no = x => { end(); bad(x); }, stop = () => { end(); bad(abort(s)); }; e.once(n, yes); if (n !== "error") e.once("error", no); s?.addEventListener("abort", stop, { once: true }); }); },
    on(e, n, o) {
      const ready = [], wait = []; let err, done = false;
      const s = o?.signal;
      if (s?.aborted) throw abort(s);
      const f = (...a) => { if (wait.length) wait.shift().resolve({ value: a, done: false }); else ready.push(a); }, no = x => { if (wait.length) wait.shift().reject(x); else err = x; };
      const end = () => { done = true; e.removeListener(n, f); e.removeListener("error", no); for (const w of wait.splice(0)) w.resolve({ value: undefined, done: true }); return Promise.resolve({ value: undefined, done: true }); };
      e.on(n, f); if (n !== "error") e.on("error", no);
      s?.addEventListener("abort", () => { no(abort(s)); }, { once: true });
      for (const c of o?.close ?? []) e.on(c, end);
      return { next() { if (ready.length) return Promise.resolve({ value: ready.shift(), done: false }); if (err) { const x = err; err = undefined; end(); return Promise.reject(x); } if (done) return Promise.resolve({ value: undefined, done: true }); const w = Promise.withResolvers(); wait.push(w); return w.promise; }, return: end, throw(x) { no(x); return end(); }, [Symbol.asyncIterator]() { return this; } };
    },
    listenerCount(e, n) { return typeof e.listenerCount === "function" ? e.listenerCount(n) : 0; }, getEventListeners(e, n) { return typeof e.listeners === "function" ? e.listeners(n) : []; },
    setMaxListeners(n = 10, ...es) { if (es.length) for (const e of es) e.setMaxListeners?.(n); else EventEmitter.defaultMaxListeners = n; }, getMaxListeners(e) { return e.getMaxListeners?.() ?? 10; },
    addAbortListener(s, f) { if (s.aborted) queueMicrotask(f); else s.addEventListener("abort", f, { once: true }); return { [Symbol.dispose]() { s.removeEventListener("abort", f); } }; },
  });
  class EventEmitterAsyncResource extends EventEmitter {}
  EventEmitter.EventEmitterAsyncResource = EventEmitterAsyncResource;
  return EventEmitter;
};

// ---- util
M.util = () => {
  const c = N.cls, I = (v, o, old) => N.inspect(v, o, old);
  const format = (...a) => N.format(a, v => typeof v === "string" ? v : I(v)), big = v => typeof v === "bigint" ? v + "n" : Object.is(v, -0) ? "-0" : String(v);
  const tag = (v, t) => v !== null && typeof v === "object" && v[Symbol.toStringTag] === t;
  const types = {
    isDate: v => c(v) === 8, isRegExp: v => c(v) === 15, isMap: v => c(v) === 9, isSet: v => c(v) === 10, isWeakMap: v => c(v) === 17, isWeakSet: v => c(v) === 18, isPromise: v => c(v) === 11, isNativeError: v => c(v) === 3,
    isArrayBuffer: v => N.bufInfo(v, 2) === false, isSharedArrayBuffer: v => N.bufInfo(v, 2) === true, isAnyArrayBuffer: v => c(v) === 19, isTypedArray: v => N.viewInfo(v, 0) >= 0, isArrayBufferView: v => N.viewInfo(v, 0) !== undefined, isDataView: v => N.viewInfo(v, 0) === -1,
    isGeneratorObject: v => c(v) === 12, isGeneratorFunction: v => typeof v === "function" && N.fnKind(v) >= 2, isAsyncFunction: v => typeof v === "function" && (N.fnKind(v) & 1) === 1, isArgumentsObject: v => c(v) === 16,
    isNumberObject: v => c(v) === 5, isStringObject: v => c(v) === 6, isBooleanObject: v => c(v) === 4, isSymbolObject: v => c(v) === 7, isBigIntObject: () => false, isBoxedPrimitive: v => c(v) >= 4 && c(v) <= 7, isMapIterator: v => tag(v, "Map Iterator"), isSetIterator: v => tag(v, "Set Iterator"), isProxy: v => (typeof v === "object" && v !== null || typeof v === "function") && N.proxied(v, 0) !== undefined, isExternal: () => false, isModuleNamespaceObject: v => tag(v, "Module"), isKeyObject: () => false, isCryptoKey: () => false,
  };
  ["Int8", "Uint8", "Uint8Clamped", "Int16", "Uint16", "Int32", "Uint32", "Float16", "Float32", "Float64", "BigInt64", "BigUint64"].forEach((k, i) => { types["is" + k + "Array"] = v => N.viewInfo(v, 0) === i; });
  const custom = Symbol.for("nodejs.util.promisify.custom");
  const promisify = f => { if (typeof f !== "function") throw argType("original", "of type function", f); if (f[custom]) return f[custom]; const g = function (...a) { return new Promise((ok, bad) => { f.call(this, ...a, (e, ...r) => { if (e) bad(e); else ok(r[0]); }); }); }; O.setPrototypeOf(g, O.getPrototypeOf(f)); return O.defineProperties(g, O.getOwnPropertyDescriptors(f)); };
  promisify.custom = custom;
  const colors = { reset: [0, 0], bold: [1, 22], dim: [2, 22], italic: [3, 23], underline: [4, 24], blink: [5, 25], inverse: [7, 27], hidden: [8, 28], strikethrough: [9, 29], black: [30, 39], red: [31, 39], green: [32, 39], yellow: [33, 39], blue: [34, 39], magenta: [35, 39], cyan: [36, 39], white: [37, 39], gray: [90, 39], grey: [90, 39], bgRed: [41, 49], bgGreen: [42, 49] };
  const inspect = N.inspect;
  inspect.custom ??= Symbol.for("nodejs.util.inspect.custom"); inspect.defaultOptions ??= { depth: 2 }; inspect.colors ??= colors; inspect.styles ??= {};
  const warned = new Set();
  const util = {
    format, formatWithOptions: (o, ...a) => format(...a), inspect, types, promisify,
    callbackify(f) { return function (...a) { const cb = a.pop(); f.apply(this, a).then(v => process.nextTick(cb, null, v), e => process.nextTick(cb, e ?? O.assign(new Error("Promise was rejected with a falsy value"), { reason: e, code: "ERR_FALSY_VALUE_REJECTION" }))); }; },
    inherits(a, b) { if (typeof a !== "function") throw argType("ctor", "of type function", a); if (typeof b !== "function") throw argType("superCtor", "of type function", b); N.define(a, "super_", { value: b, writable: true, configurable: true }); O.setPrototypeOf(a.prototype, b.prototype); },
    deprecate(f, m, code) { let said = false; return O.setPrototypeOf(function (...a) { if (!said && !warned.has(code)) { said = true; if (code) warned.add(code); process.emitWarning(m, "DeprecationWarning", code); } return new.target ? Reflect.construct(f, a, new.target) : f.apply(this, a); }, f); },
    isDeepStrictEqual: (a, b) => N.equals(a, b, true), debuglog: () => O.assign(() => {}, { enabled: false }), debug: () => () => {}, stripVTControlCharacters(s) { if (typeof s !== "string") throw argType("str", "of type string", s); return s.replace(/[\x1b\x9b][[\]()#;?]*(?:(?:(?:(?:;[-a-zA-Z\d\/#&.:=?%@~_]+)*|[a-zA-Z\d]+(?:;[-a-zA-Z\d\/#&.:=?%@~_]*)*)?(?:\x07|\x1b\\|\x9c))|(?:(?:\d{1,4}(?:;\d{0,4})*)?[\dA-PR-TZcf-nq-uy=><~]))/g, ""); },
    styleText(k, s) { let a = "", b = ""; for (const q of [].concat(k)) { const x = colors[q]; if (!x) throw coded(TE, "ERR_INVALID_ARG_VALUE", "The argument 'format' must be one of: " + O.keys(colors).map(z => "'" + z + "'").join(", ") + ". Received '" + q + "'"); a += "\x1b[" + x[0] + "m"; b = "\x1b[" + x[1] + "m" + b; } return a + s + b; },
    toUSVString: s => String(s).toWellFormed(), getSystemErrorName: n => errName(n), getSystemErrorMap: () => { const m = new Map(); for (const k in ERR) m.set(-Y.errno(k), [k, ERR[k]]); return m; }, aborted: s => new Promise(ok => s.aborted ? ok() : s.addEventListener("abort", () => ok(), { once: true })),
    isArray: Array.isArray, isBoolean: v => typeof v === "boolean", isNull: v => v === null, isNullOrUndefined: v => v == null, isNumber: v => typeof v === "number", isString: v => typeof v === "string", isSymbol: v => typeof v === "symbol", isUndefined: v => v === undefined, isRegExp: types.isRegExp, isObject: v => v !== null && typeof v === "object", isDate: types.isDate, isError: v => v instanceof Error, isFunction: v => typeof v === "function", isPrimitive: v => v === null || typeof v !== "object" && typeof v !== "function", isBuffer: v => N.builtin("buffer").Buffer.isBuffer(v), _extend: O.assign, log: (...a) => console.log(...a),
    parseEnv(s) { const o = {}; for (const l of String(s).split(/\r?\n/)) { const m = /^\s*(?:export\s+)?([\w.-]+)\s*=\s*(.*?)\s*$/.exec(l); if (m) o[m[1]] = m[2].replace(/^(['"`])(.*)\1$/, "$2"); } return o; },
    parseArgs, TextEncoder: G.TextEncoder, TextDecoder: G.TextDecoder, MIMEType: undefined,
  };
  return util;
};
const parseArgs = (cfg = {}) => {
  const { args = process.argv.slice(2), options = {}, strict = true, allowPositionals = !strict, tokens: want = false, allowNegative = false } = cfg, values = O.create(null), positionals = [], tokens = [];
  const bad = (code, m) => { throw coded(TE, code, m); };
  const set = (name, v, raw) => { const o = options[name]; if (!o && strict) bad("ERR_PARSE_ARGS_UNKNOWN_OPTION", "Unknown option '" + raw + "'" + (allowPositionals ? ". To specify a positional argument starting with a '-', place it at the end of the command after '--', as in '-- \"" + raw + "\"" : "")); if (strict && o) { if (o.type === "string" && typeof v !== "string") bad("ERR_PARSE_ARGS_INVALID_OPTION_VALUE", "Option '" + (o.short ? "-" + o.short + ", " : "") + "--" + name + " <value>' argument missing"); if (o.type === "boolean" && v !== undefined && typeof v === "string") bad("ERR_PARSE_ARGS_INVALID_OPTION_VALUE", "Option '" + (o.short ? "-" + o.short + ", " : "") + "--" + name + "' does not take an argument"); } const x = v ?? true; if (o?.multiple) (values[name] ??= []).push(x); else values[name] = x; };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--") { tokens.push({ kind: "option-terminator", index: i }); for (const p of args.slice(i + 1)) { positionals.push(p); } break; }
    if (a.startsWith("--")) { const e = a.indexOf("="); let name = e < 0 ? a.slice(2) : a.slice(2, e), v = e < 0 ? undefined : a.slice(e + 1); const at = i; if (e < 0 && allowNegative && name.startsWith("no-") && options[name.slice(3)]?.type === "boolean") { values[name.slice(3)] = false; continue; } if (v === undefined && options[name]?.type === "string" && i + 1 < args.length) v = args[++i]; tokens.push({ kind: "option", name, rawName: "--" + name, index: at, value: v, inlineValue: v === undefined ? undefined : e >= 0 }); set(name, v, "--" + name); continue; }
    if (a[0] === "-" && a.length > 1) { for (let k = 1; k < a.length; k++) { const s = a[k], name = O.keys(options).find(n => options[n].short === s) ?? s; let v; const at = i; if (options[name]?.type === "string") { if (k + 1 < a.length) v = a.slice(k + 1); else if (i + 1 < args.length) v = args[++i]; tokens.push({ kind: "option", name, rawName: "-" + s, index: at, value: v, inlineValue: v === undefined ? undefined : k + 1 < a.length }); set(name, v, "-" + s); break; } tokens.push({ kind: "option", name, rawName: "-" + s, index: i, value: undefined, inlineValue: undefined }); set(name, undefined, "-" + s); } continue; }
    if (!allowPositionals) bad("ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL", "Unexpected argument '" + a + "'. This command does not take positional arguments");
    positionals.push(a); tokens.push({ kind: "positional", index: i, value: a });
  }
  for (const k in options) if (values[k] === undefined && options[k].default !== undefined) values[k] = options[k].default;
  return want ? { values, positionals, tokens } : { values, positionals };
};
M["util/types"] = () => N.builtin("util").types;
M.sys = () => N.builtin("util");

// ---- assert
M.assert = () => {
  const I = v => N.inspect(v);
  class AssertionError extends Error {
    constructor(o) { if (o === null || typeof o !== "object") throw argType("options", "of type object", o); super(o.message !== undefined ? String(o.message) : I(o.actual) + " " + o.operator + " " + I(o.expected)); this.name = "AssertionError"; this.code = "ERR_ASSERTION"; this.generatedMessage = o.message === undefined; this.actual = o.actual; this.expected = o.expected; this.operator = o.operator; }
  }
  N.define(AssertionError.prototype, "name", { value: "AssertionError", writable: true, configurable: true });
  const fail = (m, d, actual, expected, operator) => { if (m instanceof Error) throw m; const e = new AssertionError({ message: m ?? d, actual, expected, operator }); e.generatedMessage = m === undefined; throw e; };
  const two = (n, m) => { if (n < 2) throw coded(TE, "ERR_MISSING_ARGS", "The \"actual\" and \"expected\" arguments must be specified"); };
  const diff = (h, a, b) => h + "\n\n" + I(a) + "\n\nshould " + (h.includes(" not ") ? "not " : "") + "loosely deep-equal\n\n" + I(b);
  const matches = (e, want, m, who) => {
    if (want === undefined) return;
    if (typeof want === "function") { if (want.prototype !== undefined && e instanceof want) return; if (Error.isPrototypeOf?.(want) || want === Error) throw e; if (want.call({}, e) !== true) fail(m, "The " + (want.name ? "\"" + want.name + "\"" : "") + " validation function is expected to return \"true\". Received " + I(want.call({}, e)), e, want, who); return; }
    if (N.cls(want) === 15) { if (!want.test(String(e))) fail(m, "The input did not match the regular expression " + I(want) + ". Input:\n\n'" + String(e) + "'\n", e, want, who); return; }
    const keys = O.keys(want);
    if (want instanceof Error) keys.push("name", "message");
    for (const k of keys) if (!(typeof e?.[k] === "string" && N.cls(want[k]) === 15 ? want[k].test(e[k]) : N.equals(e?.[k], want[k], true))) fail(m, "Expected values to be strictly deep-equal:\n+ actual - expected\n\n  Comparison {\n+   " + k + ": " + I(e?.[k]) + "\n-   " + k + ": " + I(want[k]) + "\n  }\n", e, want, who);
  };
  const make = strict => {
    const assert = (...a) => { if (!a.length) fail(undefined, "No value argument passed to `assert.ok()`", undefined, true, "=="); if (!a[0]) fail(a[1], "The expression evaluated to a falsy value:\n\n  assert.ok(" + I(a[0]) + ")\n", a[0], true, "=="); };
    O.assign(assert, {
      AssertionError, ok: (...a) => assert(...a),
      fail(m = "Failed") { if (m instanceof Error) throw m; const e = new AssertionError({ message: m, operator: "fail" }); e.generatedMessage = m === "Failed"; throw e; },
      equal(a, b, m) { two(arguments.length); if (!(a == b || a !== a && b !== b)) fail(m, I(a) + " == " + I(b), a, b, "=="); }, notEqual(a, b, m) { two(arguments.length); if (a == b || a !== a && b !== b) fail(m, I(a) + " != " + I(b), a, b, "!="); },
      strictEqual(a, b, m) { two(arguments.length); if (!Object.is(a, b)) fail(m, "Expected values to be strictly equal:\n\n" + I(a) + " !== " + I(b) + "\n", a, b, "strictEqual"); }, notStrictEqual(a, b, m) { two(arguments.length); if (Object.is(a, b)) fail(m, "Expected \"actual\" to be strictly unequal to: " + I(b), a, b, "notStrictEqual"); },
      deepEqual(a, b, m) { two(arguments.length); if (!N.equals(a, b, false)) fail(m, diff("Expected values to be loosely deep-equal:", a, b), a, b, "deepEqual"); }, notDeepEqual(a, b, m) { two(arguments.length); if (N.equals(a, b, false)) fail(m, diff("Expected \"actual\" not to be loosely deep-equal to:", a, b), a, b, "notDeepEqual"); },
      deepStrictEqual(a, b, m) { two(arguments.length); if (!N.equals(a, b, true)) fail(m, "Expected values to be strictly deep-equal:\n" + I(a) + "\n\nshould equal\n\n" + I(b), a, b, "deepStrictEqual"); }, notDeepStrictEqual(a, b, m) { two(arguments.length); if (N.equals(a, b, true)) fail(m, "Expected \"actual\" not to be strictly deep-equal to: " + I(b), a, b, "notDeepStrictEqual"); },
      partialDeepStrictEqual(a, b, m) { if (!N.matchObject(a, b)) fail(m, "Expected values to be partially and strictly deep-equal:\n" + I(a) + "\n\n" + I(b), a, b, "partialDeepStrictEqual"); },
      throws(f, want, m) { if (typeof f !== "function") throw argType("fn", "of type function", f); if (typeof want === "string") { m = want; want = undefined; } let e, hit = false; try { f(); } catch (x) { e = x; hit = true; } if (!hit) fail(m, "Missing expected exception" + (want?.name ? " (" + want.name + ")" : "") + ".", undefined, want, "throws"); matches(e, want, m, "throws"); },
      doesNotThrow(f, want, m) { if (typeof f !== "function") throw argType("fn", "of type function", f); if (typeof want === "string") m = want; try { f(); } catch (e) { fail(undefined, "Got unwanted exception" + (m ? ": " + m : ".") + "\nActual message: \"" + e?.message + "\"", e, want, "doesNotThrow"); } },
      async rejects(p, want, m) { if (typeof want === "string") { m = want; want = undefined; } if (typeof p === "function") { p = p(); if (typeof p?.then !== "function") throw coded(TE, "ERR_INVALID_RETURN_VALUE", "Expected instance of Promise to be returned from the \"promiseFn\" function but got " + received(p) + "."); } let e, hit = false; try { await p; } catch (x) { e = x; hit = true; } if (!hit) fail(m, "Missing expected rejection" + (want?.name ? " (" + want.name + ")" : "") + ".", undefined, want, "rejects"); matches(e, want, m, "rejects"); },
      async doesNotReject(p, want, m) { try { await (typeof p === "function" ? p() : p); } catch (e) { fail(undefined, "Got unwanted rejection.\nActual message: \"" + e?.message + "\"", e, want, "doesNotReject"); } },
      ifError(e) { if (e != null) { const x = new AssertionError({ message: "ifError got unwanted exception: " + (e.message ?? I(e)), actual: e, expected: null, operator: "ifError" }); x.generatedMessage = true; throw x; } },
      match(s, r, m) { if (N.cls(r) !== 15) throw argType("regexp", "an instance of RegExp", r); if (typeof s !== "string" || !r.test(s)) fail(m, typeof s !== "string" ? "The \"string\" argument must be of type string. Received " + received(s) : "The input did not match the regular expression " + I(r) + ". Input:\n\n" + I(s) + "\n", s, r, "match"); },
      doesNotMatch(s, r, m) { if (typeof s === "string" && r.test(s)) fail(m, "The input was expected to not match the regular expression " + I(r) + ". Input:\n\n" + I(s) + "\n", s, r, "doesNotMatch"); },
    });
    if (strict) { assert.equal = assert.strictEqual; assert.notEqual = assert.notStrictEqual; assert.deepEqual = assert.deepStrictEqual; assert.notDeepEqual = assert.notDeepStrictEqual; }
    return assert;
  };
  const a = make(false), s = make(true);
  a.strict = s; s.strict = s;
  return a;
};
M["assert/strict"] = () => N.builtin("assert").strict;

// ---- small ones
M.string_decoder = () => {
  const { Buffer } = N.builtin("buffer");
  function StringDecoder(e) { const k = String(e ?? "utf8").toLowerCase(); if (!Buffer.isEncoding(k)) throw coded(TE, "ERR_UNKNOWN_ENCODING", "Unknown encoding: " + e); this.encoding = k === "utf-8" ? "utf8" : k === "ucs2" || k === "ucs-2" || k === "utf-16le" ? "utf16le" : k === "binary" ? "latin1" : k; N.define(this, "rest", { value: Buffer.alloc(0), writable: true }); }
  StringDecoder.prototype.write = function (b) {
    if (typeof b === "string") return b;
    if (N.viewInfo(b, 0) === undefined) throw argType("buf", "an instance of Buffer, TypedArray, or DataView", b);
    const e = this.encoding;
    b = Buffer.concat([this.rest, N.bytesOf(b)]);
    if (e === "utf8" || e === "utf16le") { const [s, used] = N.stream(b, e === "utf8" ? 0 : 1, true); this.rest = b.subarray(used); return s; }
    const keep = e.startsWith("base64") ? b.length % 3 : 0;
    this.rest = b.subarray(b.length - keep);
    return b.toString(e, 0, b.length - keep);
  };
  StringDecoder.prototype.end = function (b) { let s = b === undefined ? "" : this.write(b); if (this.rest.length) { s += this.encoding === "utf8" ? "\ufffd" : this.rest.toString(this.encoding); this.rest = Buffer.alloc(0); } return s; };
  return { StringDecoder };
};
M.timers = () => ({ setTimeout, setInterval, setImmediate, clearTimeout, clearInterval, clearImmediate, get promises() { return N.builtin("timers/promises"); } });
M["timers/promises"] = () => {
  const wait = f => (ms, v, o) => new Promise((ok, bad) => { const s = o?.signal, no = () => { const e = new Error("The operation was aborted", { cause: s.reason }); e.name = "AbortError"; e.code = "ABORT_ERR"; clearTimeout(t); bad(e); }; let t; if (s?.aborted) return no(); t = f(() => ok(v), ms); if (o?.ref === false) t.unref(); s?.addEventListener("abort", no, { once: true }); });
  const sleep = wait((f, ms) => setTimeout(f, ms));
  return { setTimeout: sleep, setImmediate: (v, o) => wait(f => setImmediate(f))(0, v, o), async *setInterval(ms, v) { for (;;) { await sleep(ms); yield v; } }, scheduler: { wait: (ms, o) => sleep(ms, undefined, o), yield: () => sleep(0) } };
};
M.querystring = () => {
  const un = s => { try { return decodeURIComponent(s.replace(/\+/g, " ")); } catch { return s; } }, esc = s => encodeURIComponent(typeof s === "string" ? s : typeof s === "number" && isFinite(s) || typeof s === "boolean" || typeof s === "bigint" ? String(s) : "").replace(/[!'()*]/g, c => "'()*!".includes(c) ? c : c);
  const parse = (s, sep = "&", eq = "=", o) => { const r = O.create(null); if (typeof s !== "string" || !s) return r; let parts = s.split(sep); const max = o?.maxKeys ?? 1000; if (max > 0) parts = parts.slice(0, max); const d = o?.decodeURIComponent ?? un; for (const p of parts) { if (!p) continue; const i = p.indexOf(eq), k = d(i < 0 ? p : p.slice(0, i)), v = i < 0 ? "" : d(p.slice(i + eq.length)); if (k in r) { if (Array.isArray(r[k])) r[k].push(v); else r[k] = [r[k], v]; } else r[k] = v; } return r; };
  const stringify = (v, sep = "&", eq = "=", o) => { const e = o?.encodeURIComponent ?? esc; return v === null || typeof v !== "object" ? "" : O.keys(v).map(k => Array.isArray(v[k]) ? v[k].map(x => e(k) + eq + e(x)).join(sep) : e(k) + eq + e(v[k])).filter(Boolean).join(sep); };
  return { parse, stringify, decode: parse, encode: stringify, escape: esc, unescape: un };
};
M.perf_hooks = () => ({ performance, PerformanceObserver: class PerformanceObserver { observe() {} disconnect() {} }, constants: {}, monitorEventLoopDelay: () => ({ enable() {}, disable() {}, min: 0, max: 0, mean: 0, percentile: () => 0 }) });
M.process = () => process;
M.constants = () => ({ ...N.builtin("os").constants.errno, ...N.builtin("os").constants.signals, ...N.builtin("fs").constants });
M.tty = () => ({ isatty: fd => Number.isInteger(fd) && fd >= 0 && Y.isatty(fd), ReadStream: class ReadStream {}, WriteStream: class WriteStream {} });
M.module = () => { function Module(id) { this.id = id; this.exports = {}; } Module.createRequire = f => N.requireFrom(f instanceof URL || String(f).startsWith("file:") ? N.builtin("url").fileURLToPath(f) : String(f)); Module.builtinModules = N.builtinNames(); Module.isBuiltin = n => typeof n === "string" && N.isBuiltin(n); Module.Module = Module; Module._extensions = { ".js": null, ".json": null, ".node": null }; Module._cache = {}; Module.findPackageJSON = () => undefined; Module.register = () => {}; return Module; };
M.async_hooks = () => {
  class AsyncLocalStorage { #v; run(v, f, ...a) { const w = this.#v; this.#v = v; try { return f(...a); } finally { this.#v = w; } } getStore() { return this.#v; } enterWith(v) { this.#v = v; } exit(f, ...a) { return this.run(undefined, f, ...a); } disable() { this.#v = undefined; } static bind(f) { return f; } static snapshot() { return (f, ...a) => f(...a); } }
  class AsyncResource { constructor(type) { this.type = type; } runInAsyncScope(f, self, ...a) { return f.apply(self, a); } emitDestroy() { return this; } asyncId() { return 0; } triggerAsyncId() { return 0; } bind(f) { return f.bind(this); } static bind(f) { return f; } }
  return { AsyncLocalStorage, AsyncResource, createHook: () => ({ enable() { return this; }, disable() { return this; } }), executionAsyncId: () => 0, triggerAsyncId: () => 0, executionAsyncResource: () => ({}) };
};
M.diagnostics_channel = () => { const all = new Map(); class Channel { constructor(name) { this.name = name; this.s = []; } get hasSubscribers() { return this.s.length > 0; } subscribe(f) { this.s.push(f); } unsubscribe(f) { const i = this.s.indexOf(f); if (i < 0) return false; this.s.splice(i, 1); return true; } publish(m) { for (const f of [...this.s]) f(m, this.name); } } const channel = n => { if (!all.has(n)) all.set(n, new Channel(n)); return all.get(n); }; return { channel, Channel, hasSubscribers: n => channel(n).hasSubscribers, subscribe: (n, f) => channel(n).subscribe(f), unsubscribe: (n, f) => channel(n).unsubscribe(f) }; };
// parts that are not written yet: the names are there, and using one says so
const absent = (mod, ...names) => { const o = {}; for (const n of names) o[n] = { [n]: function () { throw new Error(mod + "." + n + " is not in cxbun yet"); } }[n]; return o; };
M.net = () => { const v4 = s => /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?!$)|$)){4}$/.test(s) && !/(?:^|\.)0\d/.test(s), v6 = s => { s = String(s).replace(/%[\w.-]+$/, ""); if (!/^[\da-f:.]+$/i.test(s) || (s.match(/::/g) ?? []).length > 1 || /:::/.test(s)) return false; let p = s.split(":"); const l = p[p.length - 1]; let n = 8; if (l.includes(".")) { if (!v4(l)) return false; p.pop(); n = 6; } const has = s.includes("::"); if (s.startsWith("::")) p.shift(); if (s.endsWith("::")) p.pop(); if (p.some(x => x !== "" && !/^[\da-f]{1,4}$/i.test(x))) return false; const k = p.filter(x => x !== "").length; return has ? k < n : k === n && !p.includes(""); }; const isIP = s => v4(String(s)) ? 4 : v6(s) ? 6 : 0; return { ...absent("net", "Socket", "Server", "createServer", "connect", "createConnection", "Stream", "BlockList", "SocketAddress"), isIP, isIPv4: s => isIP(s) === 4, isIPv6: s => isIP(s) === 6 }; };
M["bun:ffi"] = () => ({ ...absent("bun:ffi", "dlopen", "ptr", "toBuffer", "toArrayBuffer", "cc", "linkSymbols", "viewSource", "CString", "JSCallback", "CFunction"), suffix: process.platform === "win32" ? "dll" : process.platform === "darwin" ? "dylib" : "so", FFIType: {}, read: {} });
M["bun:jsc"] = () => ({ heapStats: () => ({ heapSize: 0, heapCapacity: 0, extraMemorySize: 0, objectCount: 0, protectedObjectCount: 0, globalObjectCount: 1, protectedGlobalObjectCount: 1, objectTypeCounts: {}, protectedObjectTypeCounts: {} }), memoryUsage: () => ({ current: process.memoryUsage().rss, peak: process.memoryUsage().rss }), gcAndSweep: () => 0, fullGC: () => 0, edenGC: () => 0, describe: v => N.inspect(v), drainMicrotasks() {}, setTimeZone: z => z, ...absent("bun:jsc", "generateHeapSnapshotForDebugging", "serialize", "deserialize", "startSamplingProfiler", "profile", "jscDescribe", "jscDescribeArray", "noInline", "optimizeNextInvocation", "numberOfDFGCompiles", "reoptimizationRetryCount", "callerSourceOrigin", "isRope", "getProtectedObjects", "getRandomSeed", "setRandomSeed", "totalCompileTime", "releaseWeakRefs", "startRemoteDebugger") });
M["bun:internal-for-testing"] = () => ({ isASANEnabled: () => false });
M.child_process = () => N.load("child")(N, G);
M.url = () => N.load("url")(N, G);
M.buffer = () => N.load("buffer")(N, G);
M.fs = () => N.load("fs")(N, G);
M["fs/promises"] = () => N.builtin("fs").promises;
M.bun = () => G.Bun;
return M;
