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
N.sigNo.known = s => SIG[s] !== undefined;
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

// ---- util
M["util/types"] = () => {
  const c = N.cls;
  const tag = (v, t) => v !== null && typeof v === "object" && v[Symbol.toStringTag] === t;
  const types = {
    isDate: v => c(v) === 8, isRegExp: v => c(v) === 15, isMap: v => c(v) === 9, isSet: v => c(v) === 10, isWeakMap: v => c(v) === 17, isWeakSet: v => c(v) === 18, isPromise: v => c(v) === 11, isNativeError: v => c(v) === 3,
    isArrayBuffer: v => N.bufInfo(v, 2) === false, isSharedArrayBuffer: v => N.bufInfo(v, 2) === true, isAnyArrayBuffer: v => c(v) === 19, isTypedArray: v => N.viewInfo(v, 0) >= 0, isArrayBufferView: v => N.viewInfo(v, 0) !== undefined, isDataView: v => N.viewInfo(v, 0) === -1,
    isGeneratorObject: v => c(v) === 12, isGeneratorFunction: v => typeof v === "function" && N.fnKind(v) >= 2, isAsyncFunction: v => typeof v === "function" && (N.fnKind(v) & 1) === 1, isArgumentsObject: v => c(v) === 16,
    isNumberObject: v => c(v) === 5, isStringObject: v => c(v) === 6, isBooleanObject: v => c(v) === 4, isSymbolObject: v => c(v) === 7, isBigIntObject: () => false, isBoxedPrimitive: v => c(v) >= 4 && c(v) <= 7, isMapIterator: v => tag(v, "Map Iterator"), isSetIterator: v => tag(v, "Set Iterator"), isProxy: v => (typeof v === "object" && v !== null || typeof v === "function") && N.proxied(v, 0) !== undefined, isExternal: () => false, isModuleNamespaceObject: v => tag(v, "Module"), isKeyObject: () => false, isCryptoKey: () => false,
  };
  ["Int8", "Uint8", "Uint8Clamped", "Int16", "Uint16", "Int32", "Uint32", "Float16", "Float32", "Float64", "BigInt64", "BigUint64"].forEach((k, i) => { types["is" + k + "Array"] = v => N.viewInfo(v, 0) === i; });
  return types;
};
M.sys = () => N.builtin("util");

// ---- assert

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
M.process = () => process;
M.constants = () => ({ ...N.builtin("os").constants.errno, ...N.builtin("os").constants.signals, ...N.builtin("fs").constants });
M.module = () => { function Module(id) { this.id = id; this.exports = {}; } Module.createRequire = f => N.requireFrom(f instanceof URL || String(f).startsWith("file:") ? N.builtin("url").fileURLToPath(f) : String(f)); Module.builtinModules = N.builtinNames(); Module.isBuiltin = n => typeof n === "string" && N.isBuiltin(n); Module.Module = Module; Module._extensions = { ".js": null, ".json": null, ".node": null }; Module._cache = {}; Module.findPackageJSON = () => undefined; Module.register = () => {}; return Module; };
// parts that are not written yet: the names are there, and using one says so
const absent = (mod, ...names) => { const o = {}; for (const n of names) o[n] = { [n]: function () { throw new Error(mod + "." + n + " is not in cxbun yet"); } }[n]; return o; };
M.net = () => { const v4 = s => /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?!$)|$)){4}$/.test(s) && !/(?:^|\.)0\d/.test(s), v6 = s => { s = String(s).replace(/%[\w.-]+$/, ""); if (!/^[\da-f:.]+$/i.test(s) || (s.match(/::/g) ?? []).length > 1 || /:::/.test(s)) return false; let p = s.split(":"); const l = p[p.length - 1]; let n = 8; if (l.includes(".")) { if (!v4(l)) return false; p.pop(); n = 6; } const has = s.includes("::"); if (s.startsWith("::")) p.shift(); if (s.endsWith("::")) p.pop(); if (p.some(x => x !== "" && !/^[\da-f]{1,4}$/i.test(x))) return false; const k = p.filter(x => x !== "").length; return has ? k < n : k === n && !p.includes(""); }; const isIP = s => v4(String(s)) ? 4 : v6(s) ? 6 : 0; return { ...absent("net", "Socket", "Server", "createServer", "connect", "createConnection", "Stream", "BlockList", "SocketAddress"), isIP, isIPv4: s => isIP(s) === 4, isIPv6: s => isIP(s) === 6 }; };
M["bun:ffi"] = () => ({ ...absent("bun:ffi", "dlopen", "ptr", "toBuffer", "toArrayBuffer", "cc", "linkSymbols", "viewSource", "CString", "JSCallback", "CFunction"), suffix: process.platform === "win32" ? "dll" : process.platform === "darwin" ? "dylib" : "so", FFIType: {}, read: {} });
M["bun:jsc"] = () => ({ heapStats: () => ({ heapSize: 0, heapCapacity: 0, extraMemorySize: 0, objectCount: 0, protectedObjectCount: 0, globalObjectCount: 1, protectedGlobalObjectCount: 1, objectTypeCounts: {}, protectedObjectTypeCounts: {} }), memoryUsage: () => ({ current: process.memoryUsage().rss, peak: process.memoryUsage().rss }), gcAndSweep: () => 0, fullGC: () => 0, edenGC: () => 0, describe: v => N.inspect(v), drainMicrotasks() {}, setTimeZone: z => z, ...absent("bun:jsc", "generateHeapSnapshotForDebugging", "serialize", "deserialize", "startSamplingProfiler", "profile", "jscDescribe", "jscDescribeArray", "noInline", "optimizeNextInvocation", "numberOfDFGCompiles", "reoptimizationRetryCount", "callerSourceOrigin", "isRope", "getProtectedObjects", "getRandomSeed", "setRandomSeed", "totalCompileTime", "releaseWeakRefs", "startRemoteDebugger") });
M["bun:internal-for-testing"] = () => ({ up: N.up, isASANEnabled: () => false });
M.child_process = () => N.load("child")(N, G);
M.url = () => N.load("url")(N, G);
M.buffer = () => N.load("buffer")(N, G);
M.fs = () => N.load("fs")(N, G);
M["fs/promises"] = () => N.builtin("fs").promises;
M.bun = () => G.Bun;
// ---- the modules that are Bun's own text
for (const [k, f] of O.entries({ util: 0, assert: 0, "assert/strict": "assert.strict", events: 0, timers: 0, "timers/promises": "timers.promises", querystring: 0, async_hooks: 0, diagnostics_channel: 0, perf_hooks: 0, tty: 0, stream: 0, "stream/promises": "stream.promises", "stream/consumers": "stream.consumers", "stream/web": "stream.web", _stream_duplex: 0, _stream_passthrough: 0, _stream_readable: 0, _stream_transform: 0, _stream_writable: 0, readline: 0, "readline/promises": "readline.promises", punycode: 0, test: 0, domain: 0, trace_events: 0, v8: 0, vm: 0, repl: 0, inspector: 0, "inspector/promises": "inspector.promises", dgram: 0, dns: 0, "dns/promises": "dns.promises", tls: 0, http: 0, https: 0, http2: 0, zlib: 0, crypto: 0, cluster: 0, worker_threads: 0, wasi: 0, _http_agent: 0, _http_client: 0, _http_common: 0, _http_incoming: 0, _http_outgoing: 0, _http_server: 0 })) M[k] = () => N.up("node:" + (f || k));
return M;
