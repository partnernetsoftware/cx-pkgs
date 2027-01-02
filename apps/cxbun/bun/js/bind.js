// The functions that src/js takes from Bun's native code, by "file:name". The rules and the messages follow
// src/runtime/node: util/parse_args.rs, util/validators.rs, assert/myers_diff.rs, node_assert.rs.
const Y = N.sys, O = Object, TE = TypeError, cls = N.cls, E = N.codeError, object = v => typeof v === "object" ? v !== null : typeof v === "function";
const coded = N.coded;
const out = {}, file = (name, all) => { for (const k of O.keys(all)) out[name + ":" + k] = all[k]; };

// ---- validators
const type = (name, want, v) => E("ERR_INVALID_ARG_TYPE", name, want, v), range = (name, want, v) => E("ERR_OUT_OF_RANGE", name, want, v);
const between = (min, max) => ">= " + min + " && <= " + max;
const whole = (v, name, min, max) => { if (typeof v !== "number") throw type(name, "number", v); if (!Number.isInteger(v)) throw range(name, "an integer", v); if (v < min || v > max) throw range(name, between(min, max), v); };
const MAX = Number.MAX_SAFE_INTEGER;
file("node_validators.bind.ts", {
  validateObject(v, name, f = 0) { if (v === null ? !(f & 1) : Array.isArray(v) ? !(f & 2) : typeof v === "function" ? !(f & 4) : typeof v !== "object") throw type(name, "object", v); },
  validateInteger(v, name, min = -MAX, max = MAX) { whole(v, name, min ?? -MAX, max ?? MAX); },
  validateNumber(v, name, min, max) { if (typeof v !== "number") throw type(name, "number", v); if (min != null && v < min || max != null && v > max || (min != null || max != null) && v !== v) throw range(name, (min != null ? ">= " + min : "") + (min != null && max != null ? " && " : "") + (max != null ? "<= " + max : ""), v); },
  validateFiniteNumber(v, name) { if (v === undefined) return false; if (Number.isFinite(v)) return true; if (v !== v) return false; if (typeof v !== "number") throw type(name, "number", v); throw range(name, "a finite number", v); },
  checkRangesOrGetDefault(v, name, lo, hi, d) { if (v === undefined || v !== v) return d; if (typeof v !== "number") throw type(name, "number", v); if (!Number.isFinite(v)) throw range(name, "a finite number", v); if (v < lo || v > hi) throw range(name, ">= " + lo + " and <= " + hi, v); return v; },
  validatePort(v, name = "Port", zero = true) { if (typeof v !== "number" && typeof v !== "string" || typeof v === "string" && v.trim() === "" || +v !== +v >>> 0 || v > 65535 || v === 0 && !zero) throw coded(RangeError, "ERR_SOCKET_BAD_PORT", name + " should be " + (zero ? ">=" : ">") + " 0 and < 65536. Received " + N.nodeInspect(v)); return v | 0; },
  validateAbortSignal(v, name) { if (v !== undefined && (v === null || typeof v !== "object" || !("aborted" in v))) throw type(name, "AbortSignal", v); },
  validateArray(v, name, min = 0) { if (!Array.isArray(v)) throw E("ERR_INVALID_ARG_TYPE", name, ["Array"], v); if (v.length < min) throw E("ERR_INVALID_ARG_VALUE", name, v, "must be longer than " + min); },
  validateInt32(v, name, min = -2147483648, max = 2147483647) { whole(v, name, min ?? -2147483648, max ?? 2147483647); },
  validateUint32(v, name, positive = false) { whole(v, name, positive ? 1 : 0, 4294967295); },
  validateEncoding(v, enc) { if (String(enc).toLowerCase() === "hex" && v.length % 2) throw E("ERR_INVALID_ARG_VALUE", "encoding", enc, "is invalid for data of length " + v.length); },
  validateBuffer(v, name = "buffer") { if (!ArrayBuffer.isView(v)) throw E("ERR_INVALID_ARG_TYPE", name, ["Buffer", "TypedArray", "DataView"], v); },
  validateOneOf(v, name, all) { if (!all.includes(v)) throw E("ERR_INVALID_ARG_VALUE", name, v, "must be one of: " + all.map(x => typeof x === "string" ? "'" + x + "'" : String(x)).join(", ")); },
});

// ---- util
const index = k => typeof k === "string" && /^(?:0|[1-9]\d{0,9})$/.test(k) && +k < 4294967295;
file("UtilInspect.cpp", {
  jsFunctionGetOwnNonIndexProperties(o, f) { let k = Reflect.ownKeys(o).filter(k => !index(k)); if (f & 2) k = k.filter(k => O.getOwnPropertyDescriptor(o, k)?.enumerable); if (f & 8) k = k.filter(k => typeof k !== "string"); if (f & 16) k = k.filter(k => typeof k !== "symbol"); return k; },
});
let table;
const errors = () => { if (table) return table; table = {}; const our = N.builtin("os").constants.errno; for (const p of N.consts().uv.split(" ")) { const [k, n] = p.split(":"); table[k] = our[k] ?? -n; } return table; };
const hunks = (a, b) => {
  const d = diff(a, b, (x, y) => x === y).reverse(), r = [];
  let x = 0, y = 0;
  for (let i = 0; i < d.length;) { if (d[i].kind === 2) { x++; y++; i++; continue; } const x0 = x, y0 = y; for (; i < d.length && d[i].kind !== 2; i++) if (d[i].kind === 0) x++; else y++; r.push(x0, x, y0, y); }
  return r;
};
file("node_util_binding.bind.ts", {
  internalErrorName(n) { for (const [k, v] of O.entries(errors())) if (-v === n) return k; return "Unknown system error " + n; },
  internalErrorEntries: () => O.entries(errors()).map(([name, v]) => ({ code: -v, name })),
  etimedoutErrorCode: () => -errors().ETIMEDOUT, enobufsErrorCode: () => -errors().ENOBUFS, ecanceledErrorCode: () => -errors().ECANCELED, uvTranslateSysError: n => -Math.abs(n),
  parseEnv(s) { if (typeof s !== "string") throw type("content", "string", s); const o = {}; for (const m of s.matchAll(/^[ \t]*(?:export[ \t]+)?([\w.-]+)[ \t]*=[ \t]*(?:"([^"]*)"|'([^']*)'|`([^`]*)`|([^\r\n#]*))[^\r\n]*$/gm)) o[m[1]] = m[2] !== undefined ? m[2].replaceAll("\\n", "\n") : m[3] ?? m[4] ?? m[5].trim(); return o; },
  extractedSplitNewLinesFastPathStringsOnly(s) { const r = []; let i = 0; for (let k; (k = s.indexOf("\n", i)) >= 0; i = k + 1) r.push(s.slice(i, k + 1)); if (i < s.length || !r.length) r.push(s.slice(i)); return r; },
  diffNumbers: hunks,
  normalizeEncoding(e) { if (!e) return "utf8"; switch (String(e).toLowerCase()) { case "utf8": case "utf-8": return "utf8"; case "ucs2": case "ucs-2": case "utf16le": case "utf-16le": return "utf16le"; case "latin1": case "binary": return "latin1"; case "base64": return "base64"; case "base64url": return "base64url"; case "hex": return "hex"; case "ascii": return "ascii"; case "buffer": return "buffer"; } return undefined; },
  assertEncodingValid(e) { if (e != null && e !== "buffer" && !G.Buffer.isEncoding(e)) throw E("ERR_INVALID_ARG_VALUE", "encoding", e, "is an invalid encoding"); },
  moduleToForkInExecutable: () => undefined,
});

// ---- the difference of two texts
function diff(a, b, same, line) {
  const la = a.length, lb = b.length, trace = [[1, [0]]];
  let low = 0, high = 0;
  const above = (t, d) => (d + 1 - t[0]) / 2, fromAbove = (t, i) => i === 0 || i < t[1].length && t[1][i - 1] < t[1][i];
  search: for (;;) {
    const width = (high - low) / 2 + 1, prev = trace[trace.length - 1], first = above(prev, low), far = [];
    let nextLow = low - 1, nextHigh = high + 1;
    for (let i = 0; i < width; i++) {
      const d = low + 2 * i, k = first + i;
      let x = fromAbove(prev, k) ? prev[1][k] : prev[1][k - 1] + 1, y = x - d;
      while (x < la && y < lb && same(a[x], b[y])) { x++; y++; }
      far.push(x);
      if (x === la) { if (y === lb) break search; nextHigh = d - 1; break; }
      if (y === lb) nextLow = d + 1;
    }
    trace.push([low, far]);
    if (trace.length > 16777216 / (2 * (la + lb) + 1)) throw coded(TE, "ERR_INVALID_ARG_VALUE", "Diffing these two values would create a string that is too large. If this was intentional, please open a bug report on GitHub.");
    low = nextLow; high = nextHigh;
  }
  const r = [];
  let x = la, y = lb;
  for (let n = trace.length - 1; n >= 0; n--) {
    const t = trace[n];
    let i = above(t, x - y);
    if (!fromAbove(t, i)) i--;
    const px = t[1][i], py = px - (t[0] + 2 * i);
    while (x > px && y > py) { r.push({ __proto__: null, kind: 2, value: line && !a[x - 1].endsWith(",") ? b[y - 1] : a[x - 1] }); x--; y--; }
    if (n > 0) if (x > px) r.push({ __proto__: null, kind: 0, value: a[--x] }); else r.push({ __proto__: null, kind: 1, value: b[--y] });
  }
  return r;
}
const comma = (a, b) => a === b || a === b + "," || b === a + ",", equal = (a, b) => a === b;
file("node_assert_binding.bind.ts", {
  myersDiff(a, b, c = false, lines = false) { if (!a && !b) return []; return lines ? diff(a.split("\n"), b.split("\n"), c ? comma : equal, c) : diff(a, b, equal).map(d => ({ __proto__: null, kind: d.kind, value: d.value.charCodeAt(0) })); },
  printSimpleMyersDiff(a, b, c) { let s = "\n"; for (const d of (a || b ? diff(a, b, equal) : []).reverse()) s += [c.green, c.red, c.white][d.kind] + d.value + c.white; return s; },
  printMyersDiff(a, b, check, c) {
    const d = a || b ? diff(a.split("\n"), b.split("\n"), check ? comma : equal, check) : [], same = v => { s += c.white + "  " + v + "\n"; };
    let s = "\n", skipped = false, n = 0;
    for (let i = d.length - 1; i >= 0; i--) {
      const { kind, value } = d[i];
      if (i + 1 < d.length && d[i + 1].kind === 2 && kind !== 2) {
        if (n === 6) same(d[i + 1].value); else if (n === 7) { same(d[i + 2].value); same(d[i + 1].value); } else if (n >= 8) { s += c.blue + "..." + c.white + "\n"; same(d[i + 1].value); skipped = true; }
        n = 0;
      }
      if (kind === 0) s += c.green + "+" + c.white + " " + value + "\n"; else if (kind === 1) s += c.red + "-" + c.white + " " + value + "\n"; else { if (n < 5) same(value); n++; }
    }
    return { message: s[0] + s.slice(1).trimEnd(), skipped };
  },
});

// ---- util.parseArgs
const own = (o, k) => o != null && O.hasOwn(o, k) ? o[k] : undefined, kindOf = v => v === null ? "null" : Array.isArray(v) ? "array" : typeof v;
const must = (v, name, want) => { if (want === "object" ? v === null || typeof v !== "object" || Array.isArray(v) : typeof v !== want) throw coded(TE, "ERR_INVALID_ARG_TYPE", "The \"" + name + "\" property must be of type " + want + ", got " + kindOf(v)); return v; };
const array = (v, name, want) => { if (!Array.isArray(v)) throw coded(TE, "ERR_INVALID_ARG_TYPE", "The \"" + name + "\" property must be an instance of Array, got " + kindOf(v)); if (want) v.forEach((x, i) => { if (typeof x !== want) throw coded(TE, "ERR_INVALID_ARG_TYPE", "The \"" + name + "[" + i + "]\" property must be of type " + want + ", got " + kindOf(v)); }); };
const parseArgs = cfg => {
  let args = own(cfg, "args");
  if (args != null) array(args, "args"); else args = process.execArgv.some(a => /^(?:-e|--eval|-p|--print)$/.test(a)) ? process.argv.slice(1) : process.argv.slice(2);
  const strict = must(own(cfg, "strict") ?? true, "strict", "boolean"), free = must(own(cfg, "allowPositionals") ?? !strict, "allowPositionals", "boolean"), want = must(own(cfg, "tokens") ?? false, "tokens", "boolean"), negative = must(own(cfg, "allowNegative") ?? false, "allowNegative", "boolean");
  const given = own(cfg, "options"), defs = [];
  if (given != null) for (const k of O.keys(must(given, "options", "object"))) {
    const o = must(given[k], "options." + k, "object"), at = "options." + k + ".", d = { name: k, type: String(own(o, "type")), short: "", multiple: false, value: undefined };
    if (d.type !== "string" && d.type !== "boolean") throw coded(TE, "ERR_INVALID_ARG_TYPE", at + "type must be one of: string, boolean");
    if (O.hasOwn(o, "short")) { d.short = must(o.short, at + "short", "string"); if (d.short.length !== 1) throw coded(TE, "ERR_INVALID_ARG_VALUE", at + "short must be a single character"); }
    if (own(o, "multiple") !== undefined) d.multiple = must(o.multiple, at + "multiple", "boolean");
    if (own(o, "default") !== undefined) { if (d.multiple) array(o.default, at + "default", d.type); else must(o.default, at + "default", d.type); d.value = o.default; }
    defs.push(d);
  }
  const byShort = s => defs.find(d => d.short === s) ?? defs.findLast(d => d.name === s), byName = s => defs.find(d => d.name === s);
  const values = O.create(null), positionals = [], tokens = [];
  const option = (i, d, name, raw, v, next, no) => {
    if (strict) {
      if (!d) throw coded(TE, "ERR_PARSE_ARGS_UNKNOWN_OPTION", "Unknown option '" + raw + "'" + (free ? ". To specify a positional argument starting with a '-', place it at the end of the command after '--', as in '-- \"" + raw + "\"" : ""));
      const both = "Option '" + (d.short ? "-" + d.short + ", " : "") + "--" + name;
      if (d.type === "string" && typeof v !== "string") { if (no) throw coded(TE, "ERR_PARSE_ARGS_UNKNOWN_OPTION", "Unknown option '" + raw + "'"); throw coded(TE, "ERR_PARSE_ARGS_INVALID_OPTION_VALUE", both + " <value>' argument missing"); }
      if (d.type === "boolean" && v !== undefined) throw coded(TE, "ERR_PARSE_ARGS_INVALID_OPTION_VALUE", both + "' does not take an argument");
      if (next && v.length > 1 && v[0] === "-") throw coded(TE, "ERR_PARSE_ARGS_INVALID_OPTION_VALUE", "Option '" + raw + "' argument is ambiguous.\nDid you forget to specify the option argument for '" + raw + "'?\nTo specify an option argument starting with a dash use '" + (raw.startsWith("--") ? raw + "=-XYZ'." : "--" + name + "=-XYZ' or '" + raw + "-XYZ'."));
    }
    if (name !== "__proto__") { const w = v === undefined ? !no : v; if (d?.multiple) (values[name] ??= []).push(w); else values[name] = w; }
    tokens.push({ kind: "option", name, rawName: raw, index: i, value: v, inlineValue: v === undefined ? undefined : !next });
  };
  const plain = (i, v) => { if (!free) throw coded(TE, "ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL", "Unexpected argument '" + v + "'. This command does not take positional arguments"); positionals.push(v); tokens.push({ kind: "positional", index: i, value: v }); };
  for (let i = 0; i < args.length; i++) {
    const a = String(args[i]), more = i + 1 < args.length, at = i;
    if (a === "--") { tokens.push({ kind: "option-terminator", index: i }); while (++i < args.length) plain(i, args[i]); break; }
    if (a.length > 2 && a.startsWith("--")) {
      const e = a.indexOf("=");
      if (e >= 3) { const n = a.slice(2, e); option(i, byName(n), n, a.slice(0, e), a.slice(e + 1), false, false); continue; }
      const no = negative && a.startsWith("--no-"), n = a.slice(no ? 5 : 2), d = byName(n);
      if (d?.type === "string" && more && !no) option(at, d, n, a, args[++i], true, false); else option(at, d, n, a, undefined, false, no);
    } else if (a.length > 1 && a[0] === "-") {
      const first = byShort(a[1]);
      if (a.length > 2 && first?.type === "string") { option(i, first, first.name, a.slice(0, 2), a.slice(2), false, false); continue; }
      for (let k = 1; k < a.length; k++) {
        const d = byShort(a[k]), n = d?.name ?? a[k], raw = "-" + a[k];
        if (d?.type !== "string") option(at, d, n, raw, undefined, false, false);
        else if (k === a.length - 1) { if (more) option(at, d, n, raw, args[++i], true, false); else option(at, d, n, raw, undefined, false, false); }
        else { option(at, d, n, raw, a.slice(k + 1), false, false); break; }
      }
    } else plain(i, args[i]);
  }
  for (const d of defs) if (d.value !== undefined && d.name !== "__proto__" && !O.hasOwn(values, d.name)) values[d.name] = d.value;
  return want ? { values, positionals, tokens } : { values, positionals };
};
file("parse_args.bind.ts", { parseArgs });

// ---- MIME types
const token = /^[!#$%&'*+\-.^_`|~A-Za-z0-9]+$/, quoted = v => token.test(v) ? v : "\"" + v.replace(/(["\\])/g, "\\$1") + "\"";
class MIMEParams {
  #m = new Map();
  delete(k) { this.#m.delete(String(k)); } get(k) { return this.#m.get(String(k)) ?? null; } has(k) { return this.#m.has(String(k)); }
  set(k, v) { k = String(k); v = String(v); const bad = /[^!#$%&'*+\-.^_`|~A-Za-z0-9]/.exec(k); if (!k || bad) throw E("ERR_INVALID_MIME_SYNTAX", "parameter name", k, bad?.index ?? -1); const w = /[^\t\x20-\x7e\x80-\xff]/.exec(v); if (w) throw E("ERR_INVALID_MIME_SYNTAX", "parameter value", v, w.index); this.#m.set(k, v); }
  *entries() { yield* this.#m.entries(); } *keys() { yield* this.#m.keys(); } *values() { yield* this.#m.values(); }
  toString() { return [...this.#m].map(([k, v]) => k + "=" + (v === "" ? "\"\"" : quoted(v))).join(";"); }
  toJSON() { return this.toString(); }
  [Symbol.iterator]() { return this.entries(); }
  static read(s) { const p = new MIMEParams; for (let i = 0; i < s.length;) { while (i < s.length && /[\t\n\r ;]/.test(s[i])) i++; let e = i; while (e < s.length && s[e] !== ";" && s[e] !== "=") e++; const k = s.slice(i, e).toLowerCase(); i = e + 1; if (s[e] !== "=") continue; let v = ""; if (s[i] === "\"") { for (i++; i < s.length && s[i] !== "\""; i++) { if (s[i] === "\\" && i + 1 < s.length) i++; v += s[i]; } while (i < s.length && s[i] !== ";") i++; } else { e = s.indexOf(";", i); if (e < 0) e = s.length; v = s.slice(i, e).replace(/[\t\n\r ]+$/, ""); i = e; if (!v) continue; } if (token.test(k) && !/[^\t\x20-\x7e\x80-\xff]/.test(v) && !p.#m.has(k)) p.#m.set(k, v); } return p; }
}
class MIMEType {
  #t; #s; #p;
  constructor(s) {
    s = String(s).replace(/^[\t\n\r ]+|[\t\n\r ]+$/g, "");
    const slash = s.indexOf("/"), t = slash < 0 ? s : s.slice(0, slash);
    let bad = /[^!#$%&'*+\-.^_`|~A-Za-z0-9]/.exec(t);
    if (slash <= 0 || bad) throw E("ERR_INVALID_MIME_SYNTAX", "type", s, slash < 0 ? -1 : bad?.index ?? slash);
    const semi = s.indexOf(";", slash), sub = s.slice(slash + 1, semi < 0 ? undefined : semi).replace(/[\t\n\r ]+$/, "");
    bad = /[^!#$%&'*+\-.^_`|~A-Za-z0-9]/.exec(sub);
    if (!sub || bad) throw E("ERR_INVALID_MIME_SYNTAX", "subtype", s, bad ? slash + 1 + bad.index : -1);
    this.#t = t.toLowerCase(); this.#s = sub.toLowerCase(); this.#p = MIMEParams.read(semi < 0 ? "" : s.slice(semi + 1));
  }
  get type() { return this.#t; } set type(v) { v = String(v); const b = /[^!#$%&'*+\-.^_`|~A-Za-z0-9]/.exec(v); if (!v || b) throw E("ERR_INVALID_MIME_SYNTAX", "type", v, b?.index ?? -1); this.#t = v.toLowerCase(); }
  get subtype() { return this.#s; } set subtype(v) { v = String(v); const b = /[^!#$%&'*+\-.^_`|~A-Za-z0-9]/.exec(v); if (!v || b) throw E("ERR_INVALID_MIME_SYNTAX", "subtype", v, b?.index ?? -1); this.#s = v.toLowerCase(); }
  get essence() { return this.#t + "/" + this.#s; } get params() { return this.#p; }
  toString() { const p = this.#p.toString(); return this.essence + (p ? ";" + p : ""); } toJSON() { return this.toString(); }
}
file("MIMEType.bind.ts", { MIMEParams, MIMEType });

// ---- the small ones
file("NodeUtilTypesModule.cpp", { jsFunctionIsDeepStrictEqual: (a, b) => N.equals(a, b, true), jsFunctionIsError: v => object(v) && (cls(v) === 3 || v instanceof Error), jsFunctionIsMapIterator: v => N.builtin("util/types").isMapIterator(v), jsFunctionIsSetIterator: v => N.builtin("util/types").isSetIterator(v), jsFunctionPartialDeepStrictEqual: (a, b) => N.matchObject(a, b) });
file("stringWidth.cpp", { jsFunctionBunStringWidth: (s, o) => G.Bun.stringWidth(s, o) });
file("BunProcess.cpp", { jsFunctionReportUncaughtException: e => { N.throwOut(e); }, jsFunctionIsStandardOutputStream: s => s === process.stdout || s === process.stderr });
file("NodeAsyncHooks.cpp", { jsSetAsyncHooksEnabled() {} });
file("NodeDiagnosticsChannel.cpp", { jsObservePromise: (p, ok, bad) => p.then(ok, bad), jsSetDiagnosticsHook() {}, createOriginalRequireFunction: () => undefined });
file("node/NodeTimers.cpp", { functionSetImmediate: (...a) => setImmediate(...a) });
file("TestEnvironment.cpp", { jsFunctionHasReadOnlyBuiltins: () => false, jsFunctionTestEnvironmentModuleOfLastingRealm: () => undefined });
file("NodeModuleModule.cpp", { createStreamIterEnabledFlag: () => false });
file("ModuleGraph.cpp", { jsFunctionModuleGraphFrameOfFrame: f => f, jsFunctionModuleGraphOfFrame: () => undefined, jsFunctionIsFrameOfStoppedModuleGraph: () => false });
file("ProcessBindingTTYWrap.cpp", { createBunTTYFunctions: () => ({ isatty: fd => Y.isatty(fd | 0), setRawMode: (fd, on) => Math.abs(N.terminals().setRawMode(fd, on)), getWindowSize(fd, out) { const s = Y.ttySize(fd); if (typeof s === "number") return false; out[0] = s[0]; out[1] = s[1]; return true; }, rawModeStateSize: 64 }) });
file("EventTarget.bind.ts", { getEventListeners: (t, k) => N.listeners ? N.listeners(t, k) : [], countEventListeners: (t, k) => N.listeners ? N.listeners(t, k).length : 0 });
file("Timer.bind.ts", { monotonicNowMs: () => N.mono(), timerClockMs: () => N.fake ? N.fake.now : N.mono() });    // the clock of the timers: bun:test's while it stands in
file("jsc_hooks.bind.ts", { hotReloadGeneration: () => -1 });
file("node_fs_binding.bind.ts", { windowsHandleToFd: h => h, binding: new Proxy({}, { get: (_, k) => k === "watch" || k === "watchFile" ? N.watchPart()[k] : N.builtin("fs")[k], has: (_, k) => k in N.builtin("fs"), set: (_, k, v) => { N.builtin("fs")[k] = v; return true; } }) });    // node:fs is made when it is first used
const sock = (name, ...keys) => { for (const k of keys) O.defineProperty(out, name + ":" + k, { get: () => N.socketPart()[k], enumerable: true, configurable: true }); };
sock("node_net_binding.bind.ts", "newDetachedSocket", "doConnect");
sock("socket_body.bind.ts", "getBytesRead", "hasPendingRead");
sock("BlockList.bind.ts", "BlockList");
sock("SocketAddress.bind.ts", "SocketAddress");
sock("socket_body.bind.ts", "upgradeDuplexToTLS", "upgradeTLSDeferred", "checkServerIdentityInHandshake", "releaseHeldFlight", "firstFlightBeforeFin", "usePsk", "isNamedPipeSocket");
sock("dns_internals.bind.ts", "ChannelWrap", "globalChannel", "preferAsyncStack", "setConnectResultOrder", "getRuntimeDefaultResultOrderOption", "getaddrinfo", "getnameinfo");
sock("answer_jsc.bind.ts", "canonicalizeIP");
for (const k of ["getFd", "connect", "disconnect", "bufferSize", "dgramGetSockNameFd", "dgramNewSocketFd", "dgramBindFd", "dgramAdoptFd", "dgramCloseFd", "dgramListenFd", "dgramGuessHandleType"]) O.defineProperty(out, "udp_socket.bind.ts:" + k, { get: () => N.udpPart().raw[k], enumerable: true, configurable: true });
const sockets = k => (...a) => N.wsPart() && N.wsNatives[k](...a);
file("WebSocket.bind.ts", Object.fromEntries(["createWebSocket", "createWebSocketOverStream", "detach", "feed", "remoteAddress", "sendFrame", "setRef", "streamClosed"].map(k => [k, sockets(k)])));
file("node_http_binding.bind.ts", { upgradeSocketToWebSocket() {}, closedWithAllDataSent: () => false, sendWebSocketFrame: () => 0 });    // a WebSocket of `ws` in a server goes over the stream of node:net
let defaultCiphers = "ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES128-SHA256:ECDHE-RSA-AES256-SHA384:HIGH:!aNULL:!eNULL:!EXPORT:!DES:!RC4:!MD5:!PSK:!SRP:!CAMELLIA";
file("rare_data.bind.ts", { getTLSDefaultCiphers: () => defaultCiphers, setTLSDefaultCiphers(s) { defaultCiphers = s; } });
const secured = (name, of, ...keys) => { for (const k of keys) O.defineProperty(out, name + ":" + k, { get: () => of(N.secure ?? N.load("secure")(N, G))[k], enumerable: true, configurable: true }); };
secured("NodeTLS.cpp", x => x.natives, "getBundledRootCertificates", "getSystemCACertificates", "getExtraCACertificates", "getOpenSSLDefaultCertificates", "parseCACertificates", "selectServerName");
file("NodeTLS.cpp", { loadExtraCACertificates: () => G.process.env.NODE_EXTRA_CA_CERTS ? (N.secure ?? N.load("secure")(N, G)).natives.loadExtraCACertificates() : undefined });
secured("node_tls_binding.bind.ts", x => x.defaults, "getDefaultCA", "setDefaultCA", "getDefaultCACertificateTypes");
secured("SecureContext.bind.ts", x => x, "SecureContext");
sock("Listener.bind.ts", "addServerName", "setSecureContext");
for (const k of ["domainToASCII", "domainToUnicode"]) O.defineProperty(out, "node_url_binding.bind.ts:" + k, { get: () => N.builtin("url")[k], enumerable: true, configurable: true });
O.defineProperty(out, "node_url_binding.bind.ts:idnaToASCII", { get: () => N.builtin("url").domainToASCII, enumerable: true, configurable: true });
let maxHeader = 16384;
for (const a of N.execArgv) { const m = /^--max-http-header-size=(\d+)$/.exec(a); if (m) maxHeader = +m[1] || 16384; }
file("node_http_binding.bind.ts", { setServerAppFlags() {}, setServerCustomOptions() {}, setServerMaxHeadersCount() {}, setBunServerSocketHandlers: (...a) => N.servePart().handlers(...a), httpConnectionOf: () => N.beforeHTTP, insecureHTTPParser: N.execArgv.includes("--insecure-http-parser"), setMaxHTTPHeaderSize: n => { maxHeader = n; }, getMaxHTTPHeaderSize: () => maxHeader });
file("jest.bind.ts", { fileGeneration: () => 0, nodeTestMarkResult() {} });
file("environment.bind.ts", { isInPreload: () => false });
file("NodeVM.cpp", { "Bun::createNodeVMBinding": () => N.load("vm")(N, G), jsFunctionSetNewContextsHaveGC() {} });
file("NodeV8.cpp", { "Bun::createNodeV8Binding": () => ({ isStringOneByteRepresentation: s => !/[^\0-\xff]/.test(s), startGCProfiler: () => 1, stopGCProfiler: () => [], discardGCProfiler() {} }) });
file("NodeHTTP.cpp", { createNodeHTTPInternalBinding: () => ({ drainMicrotasks() {} }) });
file("node/NodeTimers.cpp", { functionSetImmediate: G.setImmediate });
for (const k of ["onInternalMessageChild", "onInternalMessagePrimary", "setRef", "channelIgnoreOneDisconnectEventListener", "sendHelperPrimary", "clusterRawBind", "clusterValidateFd", "clusterCloseHandle"]) file("node_cluster_binding.bind.ts", { [k]: (...a) => N.ipc().natives[k](...a) });
file("streams/BunStreamConsumers.cpp", { jsFunctionTransferToNativeReadableStream: s => N.nativeOf?.(s) });
file("Worker.bind.ts", { postMessageToParent() {} });
O.defineProperty(out, "Worker.bind.ts:binding", { get: () => { G.MessagePort; return N.workerBinding; }, enumerable: true });
file("SSLConfig.bind.ts", { protocolVersionCode: n => ({ "TLSv1": 0x301, "TLSv1.1": 0x302, "TLSv1.2": 0x303, "TLSv1.3": 0x304 })[n] ?? 0 });
let parser;
N.maxHTTPHeader = () => maxHeader;
N.httpParser = () => parser ??= N.load("http")(N, G);
file("node_crypto_binding.cpp", { createNodeCryptoBinding: () => { N.cryptoPart(); return N.cryptoBinding; } });
Object.defineProperty(out, "node_crypto_binding.bind.ts:crypto", { get: () => { N.cryptoPart(); return N.cryptoRest; }, enumerable: true });
for (const k of ["NativeZlib", "NativeBrotli", "NativeZstd", "crc32"]) Object.defineProperty(out, "node_zlib_binding.bind.ts:" + k, { get: () => N.zipPart()[k], enumerable: true });
file("Crypto.bind.ts", { timingSafeEqual: (a, b) => { N.cryptoPart(); return N.timingSafeEqual(a, b); } });

// ---- bun:sqlite: bun/jssql.cx
N.sqliteOpened = n => { N.own?.(() => N.sqliteGraphGone(n)); };
let sqlite;
file("JSSQLStatement.cpp", { createJSSQLStatementConstructor: () => sqlite ??= [N.sqliteNative(Uint8Array.prototype, G.Buffer.prototype), N.fieldTuple()] });
let pg, my;
O.defineProperty(out, "postgres.bind.ts:binding", { get: () => pg ??= N.load("postgres")(N, G), enumerable: true, configurable: true });
O.defineProperty(out, "mysql.bind.ts:binding", { get: () => my ??= N.load("mysql")(N, G), enumerable: true, configurable: true });
return out;
