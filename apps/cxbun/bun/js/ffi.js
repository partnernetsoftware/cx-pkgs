// bun:ffi: functions of C libraries, functions of ours for them, and memory by its address.  The rules and words are Bun's;
// the calls are in bun/jsdl.cx.
const L = N.lib, big = BigInt, U = undefined;
const T = { bool: 11, c_int: 5, c_uint: 6, char: 0, "char*": 12, double: 9, f32: 10, f64: 9, float: 10, i16: 3, i32: 5, i64: 7, i8: 1, int: 5, int16_t: 3, int32_t: 5, int64_t: 7, int8_t: 1, isize: 7,
  u16: 4, u32: 6, u64: 8, u8: 2, uint16_t: 4, uint32_t: 6, uint64_t: 8, uint8_t: 2, usize: 8, "void*": 12, ptr: 12, pointer: 12, void: 13, cstring: 14, i64_fast: 15, u64_fast: 16,
  function: 17, callback: 17, fn: 17, napi_env: 18, napi_value: 19, buffer: 20, buffer_length: 21, buffer_bytelength: 21 };
const FFIType = {};
for (let i = 0; i < 18; i++) FFIType[i] = i;
Object.assign(FFIType, T);
const TYPES = new Map([...Object.entries(T), ["size_t", 8]]);
const suffix = process.platform === "win32" ? "dll" : process.platform === "darwin" ? "dylib" : "so";
const arg = m => N.coded(TypeError, "ERR_INVALID_ARG_TYPE", m), val = m => N.coded(TypeError, "ERR_INVALID_ARG_VALUE", m);
const object = v => typeof v === "object" && v !== null || typeof v === "function";

// what `{ args, returns, threadsafe, ptr }` says: { args, returns, safe, ptr }; throws what is wrong with it
const signature = o => {
  const args = [];
  const d = Object.getOwnPropertyDescriptor(o, "args");
  if (d) {
    const l = o.args;
    if (!Array.isArray(l)) throw new Error('Expected an object with "args" as an array');
    for (let i = 0; i < l.length; i++) {
      const v = l[i];
      if (Number.isInteger(v)) { if (v < 0 || v > 19) throw new Error("invalid FFI type: expected a type name or an FFIType value"); args.push(v); continue; }
      if (typeof v !== "string" && !(v instanceof String)) throw new Error("param must be a string (type name) or number");
      const t = TYPES.get(String(v));
      if (t === U) throw val("Unknown type " + v);
      args.push(t);
    }
  }
  const safe = !!o.threadsafe, r = o.returns;
  let returns = 13;
  if (r) {
    if (Number.isInteger(r)) { if (r < 0 || r > 19) throw new Error("invalid ABI type"); returns = r; }
    else { returns = TYPES.get(String(r)); if (returns === U) throw val("Unknown return type " + r); }
  }
  if (returns === 18) throw new Error("Cannot return napi_env to JavaScript: a napi_env is an in-parameter for cc()-compiled C, never a return value");
  if (returns === 20) throw new Error("Cannot return a buffer to JavaScript (since byteLength and byteOffset are unknown)");
  if (returns === 21) throw new Error("buffer_length is an argument-only type; it cannot be a return type");
  let ptr = o.ptr;
  if (typeof ptr === "bigint") { if (ptr < 1n || ptr > 0xffffffffffffffffn) throw arg("ptr is out of range."); }
  else if (typeof ptr !== "number" || !(Math.trunc(ptr) !== 0)) ptr = U;
  return { args, returns, safe, ptr };
};
const signatures = o => {
  if (!object(o)) throw arg("Expected an options object with symbol names");
  const all = [];
  for (const k of Object.keys(o)) {
    if (k === "") continue;
    const v = o[k];
    if (!object(v)) throw val(`Expected an object for key "${k}"`);
    all.push([k, signature(v)]);
  }
  return all;
};
const noNapi = s => { if (s.returns === 19 || s.args.includes(18) || s.args.includes(19)) throw arg("napi_env / napi_value are only supported in bun:ffi cc() (compiled C source), not in dlopen/linkSymbols/CFunction/JSCallback"); };
const noLength = s => { if (s.args.includes(21)) throw arg("buffer_length is only supported for bun:ffi dlopen/linkSymbols/CFunction arguments (the engine reads the view's byteLength at call time), not in cc(), viewSource, or JSCallback"); };
const noPtr = name => arg(`Symbol "${name}" is missing a "ptr" field. When using linkSymbols() or CFunction(), you must provide a "ptr" field with the memory address of the native function.`);
const bytes = l => new Uint8Array(l);
const hidden = (o, k, value) => Object.defineProperty(o, k, { value, writable: true, enumerable: false, configurable: true });
const bind = (name, s) => { const f = L.make(name, s.ptr, s.returns, bytes(s.args)); hidden(f, "ptr", typeof s.ptr === "bigint" && s.ptr <= 9007199254740991n ? Number(s.ptr) : s.ptr); hidden(f, "native", f); return f; };

const inner = new WeakMap();
const FFI = { FFI: class {} }.FFI;
delete FFI.prototype.constructor;
Object.defineProperties(FFI.prototype, {
  close: { value: { close() { const l = inner.get(this); if (!l) throw new TypeError("Expected this to be instanceof FFI"); if (l.handle) { const h = l.handle; l.handle = null; L.close(h); } } }.close, writable: true, enumerable: true, configurable: true },
  symbols: { get: Object.getOwnPropertyDescriptor({ get symbols() { return inner.get(this)?.symbols; } }, "symbols").get, enumerable: true, configurable: true },
  [Symbol.toStringTag]: { value: "FFI", configurable: true },
});
N.shown.add(FFI.prototype);
const library = (symbols, handle) => { const l = new FFI(); inner.set(l, { symbols, handle }); return l; };

const open = (path, options) => {
  if (path === U || path === null) throw arg("dlopen() expects a library path or name as its first argument");
  const name = String(path);
  if (!object(options)) throw arg("Expected an options object with symbol names");
  if (name === "") throw arg("Invalid library name");
  const all = signatures(options);
  if (!all.length) throw arg("Expected at least one symbol");
  let h = L.open(name);
  if (typeof h === "string") h = L.open(N.builtin("path").resolve(name));
  if (typeof h === "string") { const e = new Error(`Failed to open library "${name}": ${h}`); e.code = "ERR_DLOPEN_FAILED"; e.syscall = "dlopen"; throw e; }
  const symbols = {};
  for (const [k, s] of all) {
    s.ptr ??= L.sym(h, k);
    if (s.ptr === null) throw arg(`Symbol "${k}" not found in "${name}"`);
    noNapi(s);
    symbols[k] = bind(k, s);
  }
  return library(symbols, h);
};
const link = options => {
  const all = signatures(options), symbols = {};
  if (!all.length) throw arg("Expected at least one symbol");
  for (const [k, s] of all) { if (s.ptr === U) throw noPtr(k); noNapi(s); symbols[k] = bind(k, s); }
  return library(symbols, null);
};

const path = p => {
  if (typeof p === "string") return p.startsWith("file:") ? Bun.fileURLToPath(p) : p;
  if (typeof p === "object" && p) return p instanceof Blob ? p.name : p instanceof URL ? Bun.fileURLToPath(p) : p;
  return p;
};
function dlopen(p, options) { const l = open(path(p), options); l.close = l.close.bind(l); return l; }
function linkSymbols(options) { return link(options); }
let count = 0;
function closed() {}
function CFunction(options) {
  const name = "CFunction" + count++;
  if (!object(options)) throw arg('Expected an options object with a "ptr"');
  const s = signature(options);
  if (s.ptr === U) throw noPtr("CFunction");
  noNapi(s);
  const f = bind(name, s);
  f.close = closed;
  return f;
}

// callbacks.  They are kept until they are closed.  Calls that other threads made are taken by the loop, one for each turn.
const live = new Map();
let waiter;
const wait = () => {
  waiter ??= { ref: false, most: 1000, over: () => false, fds: () => [], check() { for (let n = L.waiting() - this.due; n > 0; n--) { this.due++; N.due.push(() => { this.due--; L.next(); }); } }, due: 0 };
  N.watch(waiter);
  N.calls = () => waiter.check();    // a call that has come goes before the timers
};
class JSCallback {
  constructor(fn, options) {
    if (!object(options)) throw arg("Expected object");
    if (typeof fn !== "function") throw arg("Expected callback function");
    const s = signature(options);
    noNapi(s); noLength(s);
    const [ptr, id] = L.back(fn, s.returns, bytes(s.args), s.safe);
    hidden(this, "ptr", ptr);
    hidden(this, "threadsafe", s.safe);
    live.set(this, [fn, id]);
    if (s.safe) wait();
  }
  [Symbol.toPrimitive]() { const { ptr } = this; return typeof ptr === "number" ? ptr : 0; }
  close() {
    if (!(this instanceof JSCallback)) throw new TypeError("JSCallback.prototype.close called on an incompatible receiver");
    const l = live.get(this);
    if (!l) return;
    live.delete(this);
    L.end(l[1]);
    this.ptr = null;
  }
  [Symbol.dispose]() { this.close(); }
}

// memory
const whole = v => Number.isFinite(v) ? Math.trunc(v) : 0;
const invalid = a => a === 0xdeadbeef || a === 0xaaaaaaaa;
const part = (p, off, len) => {    // [address, bytes]
  if (typeof p === "bigint") { if (p < 0n || p > 0xffffffffffffffffn) throw arg("ptr is out of range."); if (p <= 9007199254740991n) p = Number(p); }
  else if (typeof p !== "number" || p < 0 || p > 18446744073709551615) throw arg("ptr must be a number.");
  else p = whole(p);
  if (!p) throw arg("ptr cannot be zero, that would segfault Bun :(");
  if (typeof off === "number") {
    p = typeof p === "bigint" ? p + big(whole(off)) : Math.max(0, p + whole(off));
    if (!p) throw arg("ptr cannot be zero, that would segfault Bun :(");
    if (!Number.isFinite(off)) throw arg("ptr must be a finite number.");
  } else if (off !== U && off !== null) throw arg("Expected number for byteOffset");
  if (invalid(p)) throw arg("ptr to invalid memory, that would segfault Bun :(");
  if (len !== U && len !== null) {
    if (typeof len !== "number") throw arg("length must be a number.");
    if (!(whole(len) > 0)) throw arg("length must be > 0. This usually means a bug in your code.");
    if (len > 2 ** 56 - 1) throw arg("length exceeds max addressable memory. This usually means a bug in your code.");
    return [p, whole(len)];
  }
  return [p, L.length(p)];
};
const pointer = v => typeof v === "number" ? whole(v) > 0 : typeof v === "bigint" && v > 0n && v <= 0xffffffffffffffffn;
let freed;
const over = (p, off, len, ctx, free) => {
  const [a, n] = part(p, off, len);
  let data = null;
  if (free !== U) {
    if (pointer(free)) { if (pointer(ctx)) data = ctx; else if (ctx !== U && ctx !== null) throw arg("Expected user data to be a C pointer (number or BigInt)"); }
    else if (free !== null) throw arg("Expected callback to be a C pointer (number or BigInt)");
    else free = U;
  } else if (ctx !== U) {
    if (pointer(ctx)) free = ctx; else if (ctx !== null) throw arg("Expected callback to be a C pointer (number or BigInt)");
  }
  return [a, n, free, data];
};
const outside = ([a, n, free, data]) => {
  const b = L.over(a, n);
  if (free !== U) (freed ??= new FinalizationRegistry(([f, a, data]) => f(a, data))).register(b, [L.make("", free, 13, bytes([12, 12])), a, data]);
  return b;
};
const first = f => Object.defineProperty(f, "length", { value: 1 });
const toArrayBuffer = first(function toArrayBuffer(ptr, byteOffset, byteLength, context, deallocator) { return outside(over(ptr, byteOffset, byteLength, context, deallocator)); });
const toBuffer = first(function toBuffer(ptr, byteOffset, byteLength, context, deallocator) {
  const o = over(ptr, byteOffset, byteLength, context, deallocator);
  if (o[1] > 2 ** 32) throw new RangeError("Invalid typed array length: " + o[1]);
  return Buffer.from(outside(o));
});
// a text of C; the same with and without `new`
const CString = L.reader("CString", -1, (p, off, len) => {
  if (!p) return "";
  const [a, n] = part(p, typeof off === "number" && !Number.isFinite(off) ? 0 : off, typeof len === "number" && len <= 2 ** 53 ? len : U);
  return L.string(a, n);
});

const kindOf = v => {    // the numbers JavaScriptCore has for its cells, which the message shows
  switch (typeof v) { case "string": return 2; case "bigint": return 3; case "symbol": return 4; case "function": return 37; }
  return typeof v !== "object" || v === null ? 0 : Array.isArray(v) ? 48 : v instanceof Date ? 75 : 35;
};
const address = (v, off) => {
  let a = L.addr(v);
  if (a === U) return arg(`Expected ArrayBufferView but received JSType(${kindOf(v)})`);
  const n = v.byteLength;
  if (!n) return arg("ArrayBufferView must have a length > 0. A pointer to empty memory doesn't work");
  if (off !== U && off !== null) {
    if (typeof off !== "number") return arg("Expected number for byteOffset");
    const at = Math.max(0, a + whole(off));
    if (at > a + n) return arg("byteOffset out of bounds");
    a = at;
  }
  if (!a) return arg("Pointer must not be 0");
  return invalid(a) ? arg("ptr to invalid memory, that would segfault Bun :(") : a;
};
const ptr = { ptr: (arg1, arg2) => address(arg1, arg2) }.ptr;

const where = (p, off) => {
  if (typeof p === "bigint" ? p < 1n || p > 0xffffffffffffffffn : typeof p !== "number") throw arg("Expected a pointer");
  let a = typeof p === "bigint" ? p : big(whole(p));
  if (typeof off === "number") { if (!Number.isFinite(off)) throw arg("byteOffset must be a finite number"); a += big(whole(off)); }
  else if (off !== U && off !== null) throw arg("Expected number for byteOffset");
  if (a < 0n && typeof p === "number" && p < 0) a += 1n << 64n;
  if (a <= 0n) throw arg("ptr cannot be zero, that would segfault Bun :(");
  return a;
};
const read = {};
for (const [k, t] of [["u8", 2], ["u16", 4], ["u32", 6], ["ptr", 30], ["i8", 1], ["i16", 3], ["i32", 5], ["i64", 7], ["u64", 8], ["intptr", 31], ["f32", 10], ["f64", 9]]) read[k] = L.reader(k, t, where);

// viewSource: the C that Bun makes around a function.  Nothing here compiles it
const C = ["char", "int8_t", "uint8_t", "int16_t", "uint16_t", "int32_t", "uint32_t", "int64_t", "uint64_t", "double", "float", "bool", "void*", "void", "void*", "int64_t", "uint64_t", "void*", "napi_env", "napi_value", "void*", "uint64_t"];
const IN = { 7: "INT64", 8: "UINT64", 9: "DOUBLE", 10: "FLOAT", 11: "BOOL", 12: "PTR", 14: "PTR", 15: "INT64", 16: "UINT64", 17: "PTR", 20: "BUFFER" };
const mayThrow = t => t === 7 || t === 8 || t === 12 || t === 14 || t === 15 || t === 16 || t === 17 || t === 20;
const given = (t, v) => t === 18 ? "((napi_env)&Bun__thisFFIModuleNapiEnv)" : t === 19 ? v + ".asNapiValue" : mayThrow(t) ? `JSVALUE_TO_${IN[t]}(JS_GLOBAL_OBJECT, ${t}, &threw, ${v})` : `JSVALUE_TO_${IN[t] ?? "INT32"}(${v})`;
const back = t => {
  const v = "return_value";
  if (t < 6) return `INT32_TO_JSVALUE((int32_t)${v})`;
  switch (t) {
    case 6: return `UINT32_TO_JSVALUE(${v})`;
    case 7: return `INT64_TO_JSVALUE_SLOW(JS_GLOBAL_OBJECT, ${v})`;
    case 8: return `UINT64_TO_JSVALUE_SLOW(JS_GLOBAL_OBJECT, ${v})`;
    case 9: return `DOUBLE_TO_JSVALUE(${v})`;
    case 10: return `FLOAT_TO_JSVALUE(${v})`;
    case 11: return `BOOLEAN_TO_JSVALUE(${v})`;
    case 15: return `INT64_TO_JSVALUE(JS_GLOBAL_OBJECT, (int64_t)${v})`;
    case 16: return `UINT64_TO_JSVALUE(JS_GLOBAL_OBJECT, ${v})`;
    case 19: return `(${v} ? ((EncodedJSValue) {.asNapiValue = ${v} }) : ValueUndefined)`;
  }
  return `PTR_TO_JSVALUE(${v})`;
};
const source = (name, { args, returns }) => {
  const n = args.length, napi = args.includes(18) || args.includes(19) || returns === 19, real = t => t === 9 || t === 10;
  let s = (n ? "#define HAS_ARGUMENTS\n" : "") + (real(returns) || args.some(real) ? "#define USES_FLOAT 1\n" : "") + N.load("ffihead")(N, G);
  s += `/* --- The Function To Call */\n${C[returns]} ${name}(${args.map((t, i) => `${C[t]} arg${i}`).join(", ")});\n\n/* ---- Your Wrapper Function ---- */\nZIG_REPR_TYPE JSFunctionCall(void* JS_GLOBAL_OBJECT, void* callFrame) {\n`;
  if (n) s += `  LOAD_ARGUMENTS_FROM_CALL_FRAME(${n});\n`;
  args.forEach((t, i) => {
    const last = i === n - 1;
    if (t === 18) s += `  napi_env arg${i} = (napi_env)&Bun__thisFFIModuleNapiEnv;\n  argsPtr++;\n`;
    else if (t === 19 || t > 6 && !last) s += `  EncodedJSValue arg${i} = { .asInt64 = *argsPtr++ };\n`;
    else if (t > 6) s += `  EncodedJSValue arg${i};\n  arg${i}.asInt64 = *argsPtr;\n`;
    else s += `  int64_t arg${i} = *argsPtr${last ? "" : "++"};\n`;
  });
  if (args.some(mayThrow)) s += "  bool threw = false;\n";
  args.forEach((t, i) => { if (mayThrow(t)) s += `  ${C[t]} converted${i} = ${given(t, "arg" + i)};\n  if (threw) return 0;\n`; });
  if (napi) s += "  void* handleScope = NapiHandleScope__open(&Bun__thisFFIModuleNapiEnv, false);\n";
  s += "    " + (returns === 13 ? "" : C[returns] + " return_value = ") + name + "(" + args.map((t, i) => "    " + (mayThrow(t) ? "converted" + i : t > 6 ? given(t, "arg" + i) : "arg" + i)).join(", ") + ");\n" + (n ? "\n" : "") + "    ";
  if (napi) s += "  NapiHandleScope__close(&Bun__thisFFIModuleNapiEnv, handleScope);\n    if (NapiEnv__throwPendingException(&Bun__thisFFIModuleNapiEnv)) return 0;\n";
  return s + "return " + (returns === 13 ? "ValueUndefined" : back(returns)) + ".asZigRepr;\n}\n\n";
};
const view = (symbols, callback) => {
  if (callback) {
    if (!object(symbols)) throw arg("Expected an object");
    signature(symbols);
    return "// bun:ffi callbacks are compiled by JavaScriptCore (no C source is generated)\n";
  }
  const all = signatures(symbols);
  for (const [, s] of all) noLength(s);
  return all.map(([k, s]) => source(k, s));
};
function viewSource(symbols, isCallback) { return view(symbols, isCallback); }
function cc(options) {
  if (!object(options)) throw new Error("cc() expects an options object");
  if (!options.source) throw new Error("cc() expects options.source to be the path of a C file, or an array of paths");
  throw new Error("bun:ffi.cc is not in cxbun yet");
}

// Bun.FFI has the same, but what is wrong is given back instead of thrown
const gives = (name, f) => Object.defineProperties(function (...a) { try { return f(...a); } catch (e) { if (e instanceof Error) return e; throw e; } }, { name: { value: name }, length: { value: 1 } });
const object1 = { viewSource: gives("viewSource", view), dlopen: gives("dlopen", open), linkSymbols: gives("linkSymbols", link), toBuffer, toArrayBuffer, CString,
  ptr: { ptr(a, b) { return arguments.length ? address(a, b) : null; } }.ptr, read };
const native = { dlopen: object1.dlopen, callback: () => { throw new Error("Deprecated. Use new JSCallback(options, fn) instead"); } };
return { FFI: object1, module: { CFunction, CString, FFIType, JSCallback, dlopen, linkSymbols, native, ptr, read, suffix, toArrayBuffer, toBuffer, viewSource, cc } };
