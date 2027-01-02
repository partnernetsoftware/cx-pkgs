// The built-in modules, the globals that are made when they are first used, and the part of the loop that waits for more
// than timers. N.builtin(name): the exports, or undefined.
const made = new Map(), makers = {};
N.named = (n, f) => { N.define(f, "name", { value: n, configurable: true }); return f; };
N.version = "1.5.0";
N.revision = "9749a871ac9f4fec0bc51eea60116890314e5e37";
const bare = name => name.startsWith("node:") ? name.slice(5) : name;
N.builtin = name => {
  // under `bun test` the names of the packages of Vitest and Jest give the runner; they are no built-in modules to node:module
  if (N.testing && (name === "vitest" || name === "@jest/globals" || name === "bun:test/vitest")) { N.builtin("bun:test"); return name === "@jest/globals" ? N.T.exports : N.T.ctx().module; }
  const k = bare(name);
  if (made.has(k)) return made.get(k);
  const f = makers[k];
  if (!f || only.has(name) || name.startsWith("node:") && (k.startsWith("bun") || k === "ws")) return undefined;
  const m = f();
  made.set(k, m);
  return m;
};
const only = new Set(["test"]);    // found with `node:` alone
N.bunLacks = has => "$ FFI FetchSession RedisClient S3Client SQL Terminal WebView build diff isStandaloneExecutable openInEditor password postgres readableStreamToFormData redis s3 secrets sql".split(" ").filter(k => !Object.prototype.propertyIsEnumerable.call(has, k));
N.isBuiltin = name => Object.hasOwn(makers, bare(name)) && !only.has(name);
N.builtinNames = () => Object.keys(makers);
let printer;
N.inspect = (v, o, old) => (printer ??= N.load("inspect")(N, G))(v, o, old);
// a part that is asked for one of its names while it loads shows what it has by then (N.early); it never loads twice
// N.lazies: their getters by name; who asks for the descriptor of one gets it made, a plain property (N.lazy, jslib.cx)
N.lazy(N.lazies = Object.create(null));
// the names of globalThis that Bun lists (Object.keys, a spread); the classes of the language and most of the web's are not
const listed = new Set("addEventListener alert atob btoa clearImmediate clearInterval clearTimeout confirm dispatchEvent fetch postMessage prompt queueMicrotask removeEventListener reportError setImmediate setInterval setTimeout structuredClone global Bun File crypto navigator performance process Blob Buffer BuildError BuildMessage Crypto HTMLRewriter Request ResolveError ResolveMessage Response TextDecoder AbortController AbortSignal BroadcastChannel CloseEvent CompressionStream CryptoKey CustomEvent DecompressionStream DOMException ErrorEvent Event EventTarget FormData Headers MessageChannel MessageEvent MessagePort Performance PerformanceEntry PerformanceMark PerformanceMeasure PerformanceObserver PerformanceObserverEntryList PerformanceResourceTiming PerformanceServerTiming PerformanceTiming SubtleCrypto TextDecoderStream TextEncoder TextEncoderStream URLPattern WebSocket Worker self onmessage onerror".split(" "));
const late = (names, part) => { let all, busy = false; for (const k of names) Object.defineProperty(G, k, { get: N.lazies[k] = function () { if (!all) { if (busy) return N.early?.[k]; busy = true; try { all = part(); } finally { busy = false; } } const v = all[k]; N.define(G, k, { value: v, writable: true, configurable: true, enumerable: listed.has(k) }); return v; }, set(v) { N.define(G, k, { value: v, writable: true, configurable: true, enumerable: true }); }, enumerable: listed.has(k), configurable: true }); };
late(["ArrayBuffer", "SharedArrayBuffer", "Int8Array", "Uint8Array", "Uint8ClampedArray", "Int16Array", "Uint16Array", "Int32Array", "Uint32Array", "Float16Array", "Float32Array", "Float64Array", "BigInt64Array", "BigUint64Array", "DataView", "Atomics", "TextEncoder", "TextDecoder", "atob", "btoa"], () => N.load("bytes")(N, G));
late(["Buffer"], () => N.builtin("buffer"));
late(["process", "DOMException", "Event", "CustomEvent", "MessageEvent", "ErrorEvent", "CloseEvent", "EventTarget", "AbortSignal", "AbortController", "structuredClone"], () => N.load("web")(N, G));
late(["ReadableStream", "ReadableStreamDefaultReader", "ReadableStreamBYOBReader", "ReadableStreamDefaultController", "ReadableByteStreamController", "ReadableStreamBYOBRequest", "WritableStream", "WritableStreamDefaultWriter", "WritableStreamDefaultController", "TransformStream", "TransformStreamDefaultController", "CountQueuingStrategy", "ByteLengthQueuingStrategy", "TextEncoderStream", "TextDecoderStream"], () => N.load("streams")(N, G));
late(["performance", "Performance", "PerformanceEntry", "PerformanceMark", "PerformanceMeasure", "PerformanceResourceTiming", "PerformanceServerTiming", "PerformanceTiming", "PerformanceObserver", "PerformanceObserverEntryList"], () => N.load("perf")(N, G));
late(["Headers", "FormData", "Response", "Request"], () => N.load("fetch")(N, G));
// what Bun answers when one of its classes is called without `new`: [classes of the web], [its own]
const WEB = new Set("AbortController BroadcastChannel ByteLengthQueuingStrategy CloseEvent CompressionStream CountQueuingStrategy CustomEvent DOMException DecompressionStream ErrorEvent Event EventTarget FormData Headers MessageEvent ReadableStream ReadableStreamBYOBReader ReadableStreamDefaultReader TextDecoderStream TextEncoder TextEncoderStream TransformStream URL URLPattern URLSearchParams WebSocket WritableStream WritableStreamDefaultWriter Worker".split(" "));
const OURS = new Set("Blob BlockList Crypto CryptoHasher FileSystemRouter Glob HTMLRewriter RedisClient Request Response S3Client SocketAddress Terminal TextDecoder Transpiler".split(" ")), SHUT = new Set("AbortSignal CryptoKey Performance PerformanceEntry SubtleCrypto".split(" "));
N.needsNew = f => { const n = f.name; if (n === "ModuleGraph") throw new TypeError("Class constructor ModuleGraph cannot be invoked without 'new'"); const t = WEB.has(n) ? "Use `new " + n + "(...)` instead of `" + n + "(...)`" : OURS.has(n) ? n + " constructor cannot be invoked without 'new'" : SHUT.has(n) ? "Illegal constructor" : ""; if (t) throw N.coded(TypeError, "ERR_ILLEGAL_CONSTRUCTOR", t); if (n === "MessageChannel") throw N.coded(TypeError, "ERR_CONSTRUCT_CALL_REQUIRED", "Use `new MessageChannel(...)` instead of `MessageChannel(...)`"); if (n === "MessagePort") throw N.coded(TypeError, "ERR_CONSTRUCT_CALL_INVALID", "Constructor cannot be called"); if (n === "File" || n === "Script") throw new TypeError("Class constructor " + n + " cannot be invoked without 'new'"); };
// options as they were given: what somebody has put on Object.prototype is not among them
N.given = o => {
  if (o === null || typeof o !== "object" || !Object.keys(Object.prototype).length) return o;
  const r = { __proto__: null };
  for (let p = o; p && p !== Object.prototype; p = Object.getPrototypeOf(p)) for (const k of Object.getOwnPropertyNames(p)) if (!(k in r)) Object.defineProperty(r, k, { get: () => o[k], enumerable: true });
  return r;
};
N.fileURL = p => N.builtin("url").pathToFileURL(p).href;
const first = N.sys.env().find(e => e.startsWith("TZ="))?.slice(3), known = z => z === "" || z === "UTC" || /^[\w+\-]+(\/[\w+\-]+)*$/.test(z) && N.builtin("fs").existsSync("/usr/share/zoneinfo/" + z);
N.timeZone = z => N.sys.zone(z === "" ? undefined : known(z) ? z : first);    // a zone nobody knows is no change
// the value of a file of data that an import names
N.dataOf = (kind, text, path) => { const B = G.Bun; if (kind === "json") return JSON.parse(text); if (!text.trim() && kind !== "yaml") return {}; return { toml: B.TOML, yaml: B.YAML, json5: B.JSON5, jsonc: B.JSONC, xml: B.XML }[kind].parse(text); };
N.exits = [];    // what is done before the process ends
let cjs;
N.unfound = new WeakMap();    // what is printed of an error of a name that is not found
N.cjs = () => cjs ??= N.load("cjs")(N, G);
for (const k of ["tooSlow", "graphGone", "missing", "moduleFor", "requireFor", "metaResolve", "requireCache", "requireExtensions"]) N[k] = (...a) => { N.cjs(); return N[k](...a); };
late(["ResolveMessage"], () => N.cjs());
let pile;
N.pilePart = () => pile ??= N.load("transpile")(N, G);
let builder;
N.buildPart = () => builder ??= N.load("build")(N, G);
late(["BuildMessage"], () => N.pilePart());
for (const k of ["buildMessage", "buildErrors"]) N[k] = (...a) => { N.pilePart(); return N[k](...a); };
let client;
N.client = () => client ??= N.load("client")(N, G);
late(["fetch"], () => N.client());
let cryptoAll;
let zipAll;
let wsAll;
N.wsPart = () => wsAll ??= N.load("ws")(N, G);
late(["WebSocket"], () => N.wsPart());
late(["MessageChannel", "MessagePort", "BroadcastChannel", "Worker"], () => N.load("ports")(N, G));
N.zipPart = () => zipAll ??= N.load("zip")(N, G);
late(["CompressionStream", "DecompressionStream"], () => N.zipPart());
N.cryptoPart = () => cryptoAll ??= N.load("crypto")(N, G);
late(["crypto", "Crypto", "SubtleCrypto", "CryptoKey"], () => N.cryptoPart());
late(["URL", "URLSearchParams"], () => N.builtin("url"));
let rewriterAll;
late(["HTMLRewriter"], () => rewriterAll ??= N.load("rewriter")(N, G));
let patternAll;
late(["alert", "confirm", "prompt"], () => N.load("small")(N, G));
late(["URLPattern"], () => patternAll ??= N.load("urlpattern")(N, G));
const bun = () => N.load("bun")(N, G);
let bunAll;
late(["Bun", "Blob", "File"], () => bunAll ??= bun());
for (const [k, f] of Object.entries(N.load("node")(N, G))) makers[k] = f;
makers["bun:test"] = () => N.load("test")(N, G);
let core;    // once: a second one would load every file of the library again, with symbols of its own
const library = () => core ??= N.load("intr")(N, G);
let numbers;
N.consts = () => numbers ??= N.load("consts")(N, G);
N.library = library;
N.httpParser = () => { library(); return N.httpParser(); };
N.up = name => { library(); return N.up(name); };
N.codeError = (...a) => { library(); return N.codeError(...a); };
let nodePrinter;
N.nodeInspect = (v, o) => N.nodeInspect.real()(v, o);
N.nodeInspect.real = () => nodePrinter ??= N.up("internal/util/inspect").inspect;
const equality = () => N.load("equal")(N, G);
N.equals = (...a) => { equality(); return N.equals(...a); };
N.matchObject = (...a) => { equality(); return N.matchObject(...a); };

// ---- the loop. A watcher: {ref, fds(), ready(fd), check(), over()}
const watchers = new Set(), timer = N.tick, L = N.net;
let looks; N.watchPart = () => looks ??= N.load("watch")(N, G);
let udp; N.udpPart = () => udp ??= N.load("udp")(N, G);
let sockets, turns = 0;     // how many of the events that came with the last look are still to be told
let serving, plugins;
N.pluginPart = () => plugins ??= N.load("plugin")(N, G);
N.servePart = () => serving ??= N.load("serve")(N, G);
N.socketPart = () => sockets ??= N.load("socket")(N, G);
N.watch = w => { watchers.add(w); };
N.ready = fd => { const f = N.awaits.get(fd); if (f) { N.awaits.delete(fd); f(); return; } for (const w of watchers) if (w.fds().includes(fd)) { w.ready(fd); w.check(); break; } };
N.conn = new Map();       // what is read and written besides sockets: the number of a connection to what hears its events
N.awaits = new Map();     // a descriptor that N.net.watch() looks at, to what is called once it can be read
N.held = { n: 0 };        // how many of them, and of the children, keep the program running
N.due = [];               // what has a turn of its own, before the events
N.children = () => 0;     // js/child.js: 1 when the end of a child was told, -1 when one will be told soon, -2: before the timers
N.served = () => { const e = L.take(); if (!e) return false; if (e[0] === 5) N.ready(e[1]); else N.conn.get(e[1])?.(e[0], e[2], e[3] && N.builtin("buffer").Buffer.from(e[3])); return true; };    // js/socket.js knows more kinds
N.holds = N.listens = () => false;
// One event, or else one timer and a look at what came. What an event brings about at once is told after the timers, as in Bun,
// whose setImmediate() runs before the next look; under a load of events they have a turn after each 64.
N.flushes = new Set();    // connections with something to send when the program has had its turn
N.outs = new Set();       // writers of files that hold something back until the turn is over
const lastWords = () => { for (const o of N.outs) o.soon(); };
N.lastWords = lastWords;
N.tick = () => {
  if (N.outs.size) lastWords();
  if (N.flushes.size) { const l = [...N.flushes]; N.flushes.clear(); for (const c of l) { c.queued = false; c.flushes(); } return 0; }
  if (N.calls) N.calls();
  if (N.due.length) { N.due.shift()(); return 0; }
  if (turns > 0 && N.served()) { turns--; return 0; }
  turns = 0;
  const ends = N.children();
  if (ends > 0) return 0;
  if (ends === -2) { L.step(0); N.children(true); turns = Math.min(L.pending(), 64); return 0; }
  let live = N.holds() || N.held.n > 0 || ends < 0, ms = -1;
  for (const w of watchers) if (w.over()) watchers.delete(w); else if (w.ref) live = true;
  if (N.signals) N.signals();
  const wait = timer(live);
  if (wait === 0 && N.moreTimers()) return 0;
  if (wait < 0 && !live && !L.pending()) return -1;
  if (wait >= 0) ms = Math.ceil(wait);
  if (ends < 0) ms = 0;
  else if (!watchers.size && !N.conn.size && !N.awaits.size && !N.held.n && !N.listens() && ms <= 0 && !L.pending()) return 0;
  for (const w of watchers) { const f = w.fds(); for (const fd of f) L.watch(fd); const most = w.most ?? (f.length ? 50 : 3); if (ms < 0 || ms > most) ms = most; }
  L.step(L.pending() ? 0 : ms < 0 || ms > 1000 ? 1000 : ms);
  if (ends < 0) N.children(true);
  turns = Math.min(L.pending(), 64);
  for (const w of watchers) w.check();
  return 0;
};
// the property `process` as it is now: asking this way does not make it, so a program that never used it ends without it
const processNow = () => { N.lazy(); try { return Object.getOwnPropertyDescriptor(G, "process"); } finally { N.lazy(N.lazies); } };
// an error nobody caught: true when the program takes it
N.uncaught = e => { if (N.graphError?.(e, "uncaughtException")) return true; const p = processNow(); if (p.get) return false; if (p.value?.listenerCount?.("uncaughtException") > 0) { p.value.emit("uncaughtException", e, "uncaughtException"); return true; } return false; };
G.reportError = function reportError(e) { N.throwOut(e); };
N.ticks = [];
N.drain = () => { while (N.ticks.length) { const t = N.ticks.shift(); N.context(t.ctx); try { t.f(...t.a); } catch (e) { if (!N.uncaught(e)) throw e; } } N.context(undefined); };
N.shown = new Set();    // classes of the library whose methods are printed, as Bun does with those of the web
N.rejected = (e, promise) => { if (N.graphError?.(e, "unhandledRejection")) return true; const p = processNow(); if (!p.get && p.value?.listenerCount?.("unhandledRejection") > 0) { p.value.emit("unhandledRejection", e, promise); return true; } return false; };
// the program has come to its end: the exit code
N.finish = code => { const p = processNow(); if (p.get || !p.value?.emit) return code; if (code === 0 && p.value.listenerCount("beforeExit") > 0) { p.value.emit("beforeExit", +(p.value.exitCode ?? 0)); return -1; } return code; };
// what an error that nobody caught prints, and the last line of a program that had one
N.report = e => { if (N.cls(e) === 3 || e instanceof Error) return N.inspect(e); const o = e !== null && (typeof e === "object" || typeof e === "function"); return (o ? "error" : "error: " + String(e)) + "\n" + (typeof e === "string" ? e : N.inspect(e, { thrown: true })) + "\n"; };
N.footer = () => "\nBun v" + Bun.version + " (" + ({ linux: "Linux", darwin: "macOS", win32: "Windows" }[process.platform] ?? process.platform) + " " + (process.arch === "arm64" && process.platform === "darwin" ? "Silicon" : process.arch) + ")\n";
N.ending = code => { const p = processNow(); if (p.get || !p.value?.emit) return code; if (code) p.value.exitCode = code; p.value.emit("exit", +(p.value.exitCode ?? code)); lastWords(); return +(p.value.exitCode ?? code); };

// ---- "paths" and "baseUrl" of the tsconfig.json above a file: where a name could be
const configs = new Map();
const plain = s => { let o = "", q = false; for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { o += c; if (c === "\\") o += s[++i]; else if (c === "\"") q = false; } else if (c === "\"") { q = true; o += c; } else if (c === "/" && s[i + 1] === "/") { while (i < s.length && s[i] !== "\n") i++; o += "\n"; } else if (c === "/" && s[i + 1] === "*") { i = s.indexOf("*/", i + 2) + 1; if (!i) break; } else if (c === ",") { let j = i + 1; for (;;) { while (/\s/.test(s[j] ?? "")) j++; if (s[j] === "/" && s[j + 1] === "/") { while (j < s.length && s[j] !== "\n") j++; continue; } if (s[j] === "/" && s[j + 1] === "*") { j = s.indexOf("*/", j) + 2; continue; } break; } if (s[j] !== "}" && s[j] !== "]") o += c; } else o += c; } return o; };
N.plainJson = plain;
// what the engine reads of the language in the compilerOptions C: JSX and decorators
N.langOf = c => {
  const l = {};
  if (typeof c.jsx === "string" && ["classic", "automatic", "react", "react-jsx", "react-jsxdev"].includes(c.jsx.toLowerCase())) l.jsx = c.jsx.toLowerCase();
  if (typeof c.jsxFactory === "string" && /^[\w$]+(\.[\w$]+)*$/.test(c.jsxFactory)) l.factory = c.jsxFactory;
  if (typeof c.jsxFragmentFactory === "string" && /^[\w$]+(\.[\w$]+)*$/.test(c.jsxFragmentFactory)) l.fragment = c.jsxFragmentFactory;
  if (typeof c.jsxImportSource === "string" && !/[\n"\\]/.test(c.jsxImportSource)) l.source = c.jsxImportSource;
  if (typeof c.experimentalDecorators === "boolean") l.decorators = +c.experimentalDecorators;
  if (typeof c.emitDecoratorMetadata === "boolean") l.metadata = +c.emitDecoratorMetadata;
  if (typeof c.useDefineForClassFields === "boolean") l.define = +c.useDefineForClassFields;
  return l;
};
const config = (file, deep) => {
  const t = N.readText(file);
  if (t === undefined || deep > 8) return undefined;
  let j;
  try { j = JSON.parse(plain(t)); } catch { return undefined; }
  const dir = N.sys.path(0, 1, file), r = { dir, base: null, paths: null, lang: {} };
  for (const up of [].concat(j.extends ?? [])) if (typeof up === "string" && up[0] === ".") { const f = N.sys.path(0, 4, dir, up), u = config(f.endsWith(".json") ? f : f + ".json", deep + 1); if (u?.paths) { r.paths = u.paths; r.dir = u.dir; } if (u?.base) r.base = u.base; if (u) Object.assign(r.lang, u.lang); }
  const c = j.compilerOptions ?? {};
  Object.assign(r.lang, N.langOf(c));
  const from = s => /^\$\{configDir\}/.test(s) ? "\0" + s.slice(12) : s;    // the folder of the file that is read first, which may extend this one
  if (typeof c.baseUrl === "string") r.base = c.baseUrl.startsWith("${configDir}") ? from(c.baseUrl) : N.sys.path(0, 4, dir, c.baseUrl);
  if (c.paths && typeof c.paths === "object") { r.paths = c.paths; r.dir = dir; }
  if (!deep) {
    const own = s => s[0] === "\0" ? N.sys.path(0, 4, dir, "./" + s.slice(1)) : s;
    if (r.base) r.base = own(r.base);
    if (r.paths) r.paths = Object.fromEntries(Object.entries(r.paths).map(([k, v]) => [k, Array.isArray(v) ? v.map(t => typeof t === "string" ? own(from(t)) : t) : v]));
  }
  return r;
};
const above = dir => { if (configs.has(dir)) return configs.get(dir); let r = config(dir + (dir === "/" ? "" : "/") + "tsconfig.json", 0); if (!r) { const up = N.sys.path(0, 1, dir); r = up === dir ? null : above(up); } configs.set(dir, r); return r; };
// the lines bje_configure reads (bun/jsparse.cx) for a file of the folder DIR
// `import defer`: a namespace like TARGET, whose module runs (WAKE) when somebody first asks for one of its names
N.deferred = (target, wake) => {
  const named = k => typeof k === "string" && k !== "then";
  return new Proxy(target, {
    get(t, k) { if (named(k)) wake(); return Reflect.get(t, k); },
    has(t, k) { if (named(k)) wake(); return Reflect.has(t, k); },
    getOwnPropertyDescriptor(t, k) { if (named(k)) wake(); return Reflect.getOwnPropertyDescriptor(t, k); },
    defineProperty(t, k, d) { if (named(k)) wake(); return Reflect.defineProperty(t, k, d); },
    deleteProperty(t, k) { if (named(k)) wake(); return Reflect.deleteProperty(t, k); },
    ownKeys(t) { wake(); return Reflect.ownKeys(t); },
    set() { throw new TypeError("Attempted to assign to readonly property."); },
  });
};
N.whenAll = (all, v) => Promise.all(all).then(() => v);
N.noSource = path => new SyntaxError("Source phase import object is not defined for module '" + path + "'");
N.tsconfig = above;
let globs;
N.metaGlob = (...a) => (globs ??= N.load("metaglob")(N, G)).replace(...a);
N.metaGlobFn = meta => { meta.glob = (globs ??= N.load("metaglob")(N, G)).glob; };
N.lang = dir => { const l = above(dir)?.lang ?? {}; let s = "dev=" + (G.process.env.NODE_ENV === "production" ? 0 : 1) + "\n"; for (const k in l) s += k + "=" + l[k] + "\n"; return s; };
N.paths = (from, name) => {
  const c = above(from), out = [];
  if (!c) return out;
  const root = c.base ?? c.dir;
  let best = null, star = "";
  if (c.paths) for (const k of Object.keys(c.paths)) { const i = k.indexOf("*"); if (i < 0) { if (k === name) { best = k; star = ""; break; } } else if (name.length >= k.length - 1 && name.startsWith(k.slice(0, i)) && name.endsWith(k.slice(i + 1)) && (best === null || i > best.indexOf("*"))) { best = k; star = name.slice(i, name.length - (k.length - i - 1)); } }
  if (best !== null) for (const t of c.paths[best]) { const f = t.replace("*", () => star); out.push(f[0] === "/" ? N.sys.path(0, 4, f) : N.sys.path(0, 4, root, f)); }
  if (c.base) out.push(N.sys.path(0, 4, c.base, name));
  return out;
};

// the parts of the path stay as they are given
const under = (d, f) => f[0] === "/" ? f : d && d.replace(/\/$/, "") + "/" + f;
N.which = (c, o) => { const P = N.sys, win = process.platform === "win32", ok = f => { const s = P.stat(f, true); return typeof s !== "number" && (s[2] & 61440) === 32768 && (win || P.access(f, 1) === 0); }; if (c === "") return null; const cwd = o.cwd ?? process.cwd(); if (c.includes("/") || win && c.includes("\\")) { const f = !win ? c[0] === "/" ? c : cwd.replace(/\/$/, "") + "/" + c.replace(/^\.\//, "") : P.path(1, 5, cwd, c); for (const e of win ? ["", ".exe", ".cmd", ".bat"] : [""]) if (ok(f + e)) return f + e; return null; } for (const d of String(o.PATH ?? process.env.PATH ?? "").split(win ? ";" : ":")) { if (d === "") continue; const f = win ? P.path(1, 4, P.path(1, 5, cwd, d), c) : under(under(cwd, d), c); for (const e of win ? ["", ".exe", ".cmd", ".bat"] : [""]) if (ok(f + e)) return f + e; } return null; };
// the code of -e and -p names the modules without asking for them
if (N.noFile) for (const k of N.builtinNames()) if (/^[a-z]\w*$/.test(k) && !["test", "repl", "undici", "ws", "bun"].includes(k) && !(k in G)) Object.defineProperty(G, k, { get() { const v = N.builtin(k); N.define(G, k, { value: v, writable: true, configurable: true }); return v; }, set(v) { N.define(G, k, { value: v, writable: true, enumerable: true, configurable: true }); }, configurable: true });
let shell;
N.shellPart = () => shell ??= N.load("shell")(N, G);
N.shellFile = (file, text, zero) => {
  // `bun FILE.sh ARGS` and `bun exec SCRIPT`
  const bad = e => { console.error(`error: Failed to run ${text === undefined ? zero.slice(zero.lastIndexOf("/") + 1) : "script " + file}: ${e?.message ?? e}`); process.exitCode = 1; };
  try { N.shellPart().runFile(text ?? N.readText(file), [zero, ...(text === undefined ? process.argv.slice(2) : [])]).then(code => { process.exitCode = code; }, bad); } catch (e) { bad(e); }
};
let archives, graphs, images;
N.graphs = () => graphs ??= N.load("graph")(N, G);
N.own = () => () => {};    // js/graph.js: what was opened in the context of a graph is closed with it
N.silent = () => false;
let more, jar, rare, cloning, kin, channel, tty;
N.kin = () => kin ??= N.load("child")(N, G);
N.channelOf = () => undefined;    // js/child.js: that of a child
N.fdStream = fd => { N.kin(); return N.inputOf(fd); };
N.ipc = () => channel ??= N.load("ipc")(N, G);
N.terminals = () => tty ??= N.load("term")(N, G);
{ // started by Bun.spawn with `ipc`, or by fork()
  let fd, clones = false, worker = false;
  for (const e of N.sys.env()) if (e.startsWith("NODE_CHANNEL_FD=")) fd = +e.slice(16); else if (e === "NODE_CHANNEL_SERIALIZATION_MODE=advanced") clones = true; else if (e.startsWith("NODE_UNIQUE_ID=")) worker = true;
  if (fd >= 0) { N.parent = [fd, clones]; N.sys.cloexec(fd); if (worker) N.startWorker = () => N.ipc().mine.worker(); }
}
N.clone = () => cloning ??= N.load("clone")(N, G);
N.archives = () => archives ??= N.load("archive")(N, G);
let foreign; N.foreign = () => foreign ??= N.load("ffi")(N, G);    // bun:ffi
N.images = () => images ??= N.load("image")(N, G);
N.more = () => rare ??= N.load("more")(N, G);
let wrapped;
N.wrap = () => wrapped ??= N.load("wrap")(N, G);    // the helpers of lowered decorators
N.cookies = () => jar ??= N.load("cookie")(N, G);
N.extra = () => more ??= N.load("extra")(N, G);
late(["navigator", "self", "escape", "unescape", "SuppressedError", "DisposableStack", "AsyncDisposableStack", "addEventListener", "removeEventListener", "dispatchEvent"], () => N.extra().out);
N.startWorker?.();
for (const k of listed) if (!(k in N.lazies) && Object.hasOwn(G, k)) { const d = Object.getOwnPropertyDescriptor(G, k); if (d.configurable && !d.enumerable) { d.enumerable = true; Object.defineProperty(G, k, d); } }
if (N.testing) N.builtin("bun:test");    // its names stand for themselves in the files of `bun test` (N.testNames)
