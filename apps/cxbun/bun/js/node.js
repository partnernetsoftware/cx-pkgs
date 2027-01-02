// The small modules of Node.js: each name is a function that makes the module when it is first asked for.
const Y = N.sys, TE = TypeError, RE = RangeError, O = Object;
const coded = N.coded;
const received = N.received = v => v == null ? String(v) : typeof v === "function" ? "function " + v.name : typeof v === "object" ? v.constructor?.name ? "an instance of " + v.constructor.name : N.inspect(v) : "type " + typeof v + " (" + (typeof v === "string" ? "'" + (v.length > 28 ? v.slice(0, 25) + "..." : v) + "'" : String(v) + (typeof v === "bigint" ? "n" : "")) + ")";
const argType = (name, want, v) => coded(TE, "ERR_INVALID_ARG_TYPE", "The \"" + name + "\" " + (name.includes(".") ? "property" : "argument") + " must be " + want + ". Received " + received(v));
const ERR = { ENOTSUP: "operation not supported on socket", EPERM: "operation not permitted", ENOENT: "no such file or directory", ESRCH: "no such process", EINTR: "interrupted system call", EIO: "i/o error", ENXIO: "no such device or address", E2BIG: "argument list too long", ENOEXEC: "exec format error", EBADF: "bad file descriptor", EAGAIN: "resource temporarily unavailable", ENOMEM: "not enough memory", EACCES: "permission denied", EFAULT: "bad address in system call argument", EBUSY: "resource busy or locked", EEXIST: "file already exists", EXDEV: "cross-device link not permitted", ENODEV: "no such device", ENOTDIR: "not a directory", EISDIR: "illegal operation on a directory", EINVAL: "invalid argument", ENFILE: "file table overflow", EMFILE: "too many open files", ENOTTY: "inappropriate ioctl for device", EFBIG: "file too large", ENOSPC: "no space left on device", ESPIPE: "invalid seek", EROFS: "read-only file system", EMLINK: "too many links", EPIPE: "broken pipe", ENAMETOOLONG: "name too long", ENOSYS: "function not implemented", ENOTEMPTY: "directory not empty", ELOOP: "too many symbolic links encountered", ECONNREFUSED: "connection refused", ECONNRESET: "connection reset by peer", EADDRINUSE: "address already in use", ETIMEDOUT: "connection timed out", EMSGSIZE: "message too long", EADDRNOTAVAIL: "address not available", ENETUNREACH: "network is unreachable", EHOSTUNREACH: "host is unreachable", ENOTCONN: "socket is not connected", EISCONN: "socket is already connected", EDESTADDRREQ: "destination address required", EAFNOSUPPORT: "address family not supported", ENOPROTOOPT: "protocol not available", ENOTSUP: "operation not supported on socket" };
let byNo;
const errName = n => { if (!byNo) { byNo = new Map(); for (const k of Object.keys(ERR)) byNo.set(Y.errno(k), k); byNo.set(process.platform === "darwin" ? 45 : 95, "ENOTSUP"); } return byNo.get(Math.abs(n)) ?? "UNKNOWN"; };
N.sysError = (rc, call, p, to) => { const c = errName(rc), e = new Error(c + ": " + (ERR[c] ?? "unknown error") + ", " + call + (p !== undefined ? " '" + p + "'" : "") + (to !== undefined ? " -> '" + to + "'" : "")); e.code = c; if (p !== undefined) e.path = p; if (to !== undefined) e.dest = to; e.syscall = call; e.errno = rc; return e; };
const SIG = {};
for (const s of ["HUP", "INT", "QUIT", "ILL", "TRAP", "ABRT", "BUS", "FPE", "KILL", "USR1", "SEGV", "USR2", "PIPE", "ALRM", "TERM", "CHLD", "CONT", "STOP", "TSTP", "TTIN", "TTOU", "URG", "XCPU", "XFSZ", "VTALRM", "PROF", "WINCH", "IO", "SYS"]) { const n = Y.signo("SIG" + s); if (n > 0) SIG["SIG" + s] = n; }
N.sigName = n => { for (const k of Object.keys(SIG)) if (SIG[k] === n) return k; return null; };
N.sigNo = s => { if (s === undefined || s === null) return SIG.SIGTERM; if (typeof s === "number") return s; const n = SIG[s] ?? SIG["SIG" + s]; if (n === undefined) throw coded(TE, "ERR_UNKNOWN_SIGNAL", "Unknown signal: " + s); return n; };
N.sigNo.known = s => SIG[s] !== undefined;
const M = {};

// ---- path: the rules are bun/nodepath.cx
const FN = ["basename", "dirname", "extname", "normalize", "join", "resolve", "relative", "toNamespacedPath", "isAbsolute", "format", "parse"];
M.path = () => {
  const one = w => {
    const str = (v, n) => { if (typeof v === "string") return v; if (v instanceof String) return String(v); throw coded(TE, "ERR_INVALID_ARG_TYPE", "The \"" + n + "\" property must be of type string, got " + (Array.isArray(v) ? "array" : typeof v)); };
    const list = a => { for (let i = 0; i < a.length; i++) if (typeof a[i] !== "string") a[i] = str(a[i], "paths[" + i + "]"); return a; };
    const c = (k, ...a) => Y.path(w, k, ...a);
    return {
      resolve(...a) { return c(5, ...list(a)); }, normalize(p) { return c(3, str(p, "path")); }, isAbsolute(p) { return c(8, str(p, "path")); },
      join(...a) { return c(4, ...list(a)); }, relative(a, b) { return c(6, str(a, "from"), str(b, "to")); }, toNamespacedPath(p) { return typeof p === "string" ? c(7, p) : p; },
      dirname(p) { return c(1, str(p, "path")); }, basename(p, s) { if (s !== undefined) s = str(s, "ext"); p = str(p, "path"); return s === undefined ? c(0, p) : c(0, p, s); }, extname(p) { return c(2, str(p, "path")); },
      format(o) { if (o === null || typeof o !== "object") throw coded(TE, "ERR_INVALID_ARG_TYPE", "The \"pathObject\" property must be of type object, got " + typeof o); let e = o.ext ? String(o.ext) : ""; if (e && e[0] !== ".") e = "." + e; return c(9, String(o.root ?? ""), String(o.dir ?? ""), String(o.base ?? ""), e, String(o.name ?? "")); },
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
  for (const k of Object.keys(ERR)) errno[k] = Y.errno(k);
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
    isEventTarget: v => v instanceof G.EventTarget, isNumberObject: v => c(v) === 5, isStringObject: v => c(v) === 6, isBooleanObject: v => c(v) === 4, isSymbolObject: v => c(v) === 7, isBigIntObject: () => false, isBoxedPrimitive: v => c(v) >= 4 && c(v) <= 7, isMapIterator: v => tag(v, "Map Iterator"), isSetIterator: v => tag(v, "Set Iterator"), isProxy: v => (typeof v === "object" && v !== null || typeof v === "function") && N.proxied(v, 0) !== undefined, isExternal: () => false, isModuleNamespaceObject: v => tag(v, "Module"), isKeyObject: v => !!N.isKeyObject?.(v), isCryptoKey: v => !!N.isCryptoKey?.(v),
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
M.module = () => N.cjs().Module;
// parts that are not written yet: the names are there, and using one says so
const absent = (mod, ...names) => { const o = {}; for (const n of names) o[n] = { [n]: function () { throw new Error(mod + "." + n + " is not in cxbun yet"); } }[n]; return o; };
M["bun:ffi"] = () => ({ ...absent("bun:ffi", "dlopen", "ptr", "toBuffer", "toArrayBuffer", "cc", "linkSymbols", "viewSource", "CString", "JSCallback", "CFunction"), suffix: process.platform === "win32" ? "dll" : process.platform === "darwin" ? "dylib" : "so", FFIType: {}, read: {} });
M["bun:wrap"] = () => N.wrap();
M["bun:sqlite"] = () => N.up("bun:sqlite");
M["bun:jsc"] = () => N.load("jsc")(N, G);
// the tar reader and writer themselves, with the rules of any system
const tarTools = {
  readTar(data, o = {}) { return N.tar.log(data, (o.macos ? 16 : o.windows ? 32 : 0) + (o.npm ? 8 : 0) + (o.stream ? 4 : 0) + ["none", "all", "odd", "otherThanFiles"].indexOf(o.skip ?? "none"), o.pieceSize ?? 0, !!o.lateEnd); },
  writeTar(files, names, contents, o = {}) { const b = N.tar.writeRaw(files.flatMap(f => [f.size, f.given, f.perm, f.mtime]), names, contents, !!o.windows, o.writeSize ?? 8192, o.finish ?? true, o.gzipLevel === undefined); return o.gzipLevel === undefined ? b : N.bytesOf(G.Bun.gzipSync(new Uint8Array(b), { level: o.gzipLevel })).slice().buffer; },
};
// "cpu" and "os" of a package.json: names, of which "!" takes one away
const fits = (known, own) => list => {
  let all = false, odd = false;
  const on = new Set, off = new Set;
  for (const s of list) { const no = s[0] === "!", n = no ? s.slice(1) : s; if (!no && n === "any") all = true; else if (!known.includes(n)) { if (n) odd = true; } else (no ? off : on).add(n); }
  if (!all && !on.size) { if (odd && !off.size) return false; all = true; }
  return (all || on.has(own)) && !off.has(own);
};
// Bun's own inner parts, under the names which the tests of node take them by
const exposed = () => { const r = {}; for (const [k, f] of Object.entries({ "streams/add-abort-signal": 0, "util/debuglog": 0, async_context_frame: 0, async_hooks: 0, "webstreams/adapters": () => N.up("internal/webstreams_adapters"), dgram: 0, primordials: 0, validators: 0, "util/inspect": 0, freelist: 0, fixed_queue: () => N.up("internal/fixed_queue").FixedQueue, "assert/myers_diff": 0, errors: () => ({ ...N.up("internal/errors"), get DNSException() { return N.up("internal/dns").DNSException; } }) })) N.define(r, "internal/" + k, { get: f || (() => N.up("internal/" + k)), enumerable: true, configurable: true }); return r; };
const pattern = s => String(s).replace(/[\\^$*+?.()|{}[\]]/g, "\\$&").replace(/-/g, "\\x2d");
const forTesting = () => ({ ...tarTools, escapeRegExp: pattern, escapeRegExpForPackageNameMatching: s => pattern(s).replace(/\\\*/g, ".*"), highlightJavaScript: s => N.fmt.highlight(s, false), highlightJavaScriptRedacted: s => N.fmt.highlight(s, true), get SQL() { return N.natives["JSSQLStatement.cpp:createJSSQLStatementConstructor"](); }, setSQLiteColumnNameTransform: (s, f) => s.native["\x01$setColumnNameTransform"](f), setMaxMarkdownBlockBytesForTesting(n) { N.fmtPart(); return N.mdLimit(n); }, jscInternals: { isLatin1String: N.narrow, isUTF16String: s => typeof s === "string" && !N.narrow(s) }, get shellInternals() { return N.shellPart().internals; }, dgramInternals: { newRawSocketFd: (six, stream) => N.udpPart().raw.dgramNewSocketFd(six, stream), closeRawFd: fd => N.udpPart().raw.dgramCloseFd(fd) }, get exposedInternals() { return exposed(); }, semverIntersects: (a, b) => N.bun.intersects(String(a), String(b)), isArchitectureMatch: fits(["arm", "arm64", "ia32", "mips", "mipsel", "ppc", "ppc64", "s390", "s390x", "x32", "x64"], process.arch), isOperatingSystemMatch: fits(["aix", "darwin", "freebsd", "linux", "openbsd", "sunos", "win32", "android"], process.platform), setSyntheticAllocationLimitForTesting(n) { const was = N.synthetic(); N.synthetic = () => n; return was; }, up: N.up, isASANEnabled: () => false, timerInternals: { timerClockMs: () => Math.floor(N.fake ? N.fake.now : N.mono()), monotonicNowMs: () => N.mono(), setNextTimerId() {} }, fakeLibraryTimers: on => { N.T?.part("faketimers").libraryTimers(on); }, setSocketOptions: (s, k, n) => { s = s._socket ?? s; N.socketOptions(s[N.up("internal/http").kHandle] ?? s._handle ?? s[Symbol.for("::bunternal::")] ?? s, k, n); }, socketFaultInjection: { available: () => false }, decodeURIComponentSIMD: v => N.cookies().decode(v), lowercaseHeaderNameSIMD: s => { s = String(s); return /[A-Z]/.test(s) ? s.replace(/[A-Z]+/g, x => x.toLowerCase()) : s; }, xxHash3ForTesting: (v, s) => { if (s !== undefined && typeof s !== "number" && typeof s !== "bigint") throw new TypeError("seed must be a number or bigint"); return G.Bun.hash.xxHash3(v, s); } });
// Bun's own tests reach into it here. What cxbun has no such inside for says so when it is called: a file that imports
// one of these for a single test has all its other tests.
const INSIDE = "addBlockedSPKIForTesting aotBuiltinEntries aotBuiltinMismatches aotBuiltinValue aotNameClass aotRunEveryLibraryModule arrayBufferViewHasBuffer bindgen builtinFeatureUses bundlerWorkerLiveCount BunString_makeThreadShareableRefCountDelta BunString_threadIsolatedCopyRefCountDelta bytecodeOrderNames byteStreamInternals canonicalizeIP clearBlockedSPKIsForTesting crash_handler createSocketPair createStatsForIno cssInternals declaredResults decodeURIComponentSIMD dedicatedByteRange Dequeue describeCheckerQueries describeCodeGraph describeRejectedValuesWithoutScript dgramInternals dnsCacheSeed dnsGetaddrinfoError dnsIsAllLoopbackOfOneFamily dnsIsLocalhostName duplexTLSInternals emitMemoryPressure escapePowershell escapeRegExp escapeRegExpForPackageNameMatching exposedInternals fakeLibraryTimers fetchH2Internals fetchH3Internals fileSinkInternals frameworkRouterInternals getCounters getDevServerDeinitCount getEventLoopStats getWebStreamState hasNonReifiedStatic heapProfilerHasSnapshot highlightJavaScript highlightJavaScriptRedacted highwayStringsForTesting hostedGitInfo iniInternals install_test_helpers internalModuleBytecode internalModulesCompiledFromSource internalModulesLoadedFromBytecode internalSourceMap isArchitectureMatch isASANEnabled isMemoryPressureWatcherInstalled isModuleResolveFilenameSlowPathEnabled isolatedModuleCacheSourceType isOperatingSystemMatch jscInternals linearFifoOrderedRemoveProbe lowercaseHeaderNameSIMD membersUnderNamesOfTheRuntime memfd_create memoryPressurePsiFilter memoryPressurePsiTrigger memoryPressureWatcherHasOsBackend memoryPressureWatchEvents namedPipeInternals napiThreadsafeFunctionLiveCount nativeFrameForTesting nativeStackTrace noOpForTesting npm_manifest_test_helpers patchInternals proxyInternals putBoringSSLErrorForTesting readFreedStringUnderASAN readTar readTarball readTrimTable Record<string, resolveComputedSpecifier runWhenProcessExits semverIntersects setMaxMarkdownBlockBytesForTesting setSocketOptions setSQLiteColumnNameTransform setSyntheticAllocationLimitForTesting shellInternals sigactionLayout socketFaultInjection sourceHasLineStarts spawnThreadsForTesting SQL sslCtxLiveCount storedOutgoingHeaders stringsInternals structuredCloneAdvanced subprocessInternals sweepSocketTimers takeBoringSSLErrorQueueForTesting timerInternals translateNtStatusToE trimExecutable upgrade_test_helpers writeTar xxHash3ForTesting".split(" ");
M["bun:internal-for-testing"] = () => { const o = forTesting(); for (const k of INSIDE) if (!(k in o)) o[k] = N.named(k, () => { throw new Error("bun:internal-for-testing." + k + " is not in cxbun yet"); }); return o; };
M.url = () => { const u = N.load("url")(N, G); N.define(u, "URLPattern", { get: () => G.URLPattern, set(v) { N.define(u, "URLPattern", { value: v, writable: true, enumerable: true, configurable: true }); }, enumerable: true, configurable: true }); return u; };
// the longest text, which tests make shorter
N.synthetic = () => { const n = +process.env.BUN_FEATURE_FLAG_SYNTHETIC_MEMORY_LIMIT; return n > 0 ? n : 2147483647; };
M.buffer = () => N.load("buffer")(N, G);
M.fs = () => N.load("fs")(N, G);
M["fs/promises"] = () => N.builtin("fs").promises;
M.bun = () => G.Bun;
M.console = () => G.console;
// ---- the modules that are Bun's own text
for (const [k, f] of O.entries({ util: 0, assert: 0, "assert/strict": "assert.strict", events: 0, timers: 0, "timers/promises": "timers.promises", querystring: 0, async_hooks: 0, diagnostics_channel: 0, perf_hooks: 0, tty: 0, stream: 0, "stream/promises": "stream.promises", "stream/consumers": "stream.consumers", "stream/web": "stream.web", _stream_duplex: 0, _stream_passthrough: 0, _stream_readable: 0, _stream_transform: 0, _stream_writable: 0, readline: 0, "readline/promises": "readline.promises", punycode: 0, test: 0, domain: 0, trace_events: 0, v8: 0, vm: 0, repl: 0, inspector: 0, "inspector/promises": "inspector.promises", net: 0, dgram: 0, dns: 0, "dns/promises": "dns.promises", tls: 0, http: 0, https: 0, http2: 0, zlib: 0, crypto: 0, cluster: 0, worker_threads: 0, child_process: 0, wasi: 0, _http_agent: 0, _http_client: 0, _http_common: 0, _http_incoming: 0, _http_outgoing: 0, _http_server: 0, _tls_common: 0, _tls_wrap: 0 })) M[k] = () => N.up("node:" + (f || k));
M["internal/test/binding"] = () => N.up("internal/test/binding");
M.ws = () => N.up("thirdparty/ws");
return M;
