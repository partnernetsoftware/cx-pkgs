// The natives of node:vm. A context has a global object of its own; Array, Error and the other built-in classes are the
// ones of the program.
const TE = TypeError, E = (...a) => N.codeError(...a), U = undefined;
const STD = {};
for (const k of ["Object", "Array", "Function", "Error", "EvalError", "RangeError", "ReferenceError", "SyntaxError", "TypeError", "URIError", "AggregateError", "SuppressedError", "Boolean", "Number", "String", "Symbol", "BigInt", "Date", "Map", "Set", "WeakMap", "WeakSet", "WeakRef", "FinalizationRegistry", "Promise", "Proxy", "Reflect", "RegExp", "Math", "JSON", "Atomics", "Intl", "Iterator", "ArrayBuffer", "SharedArrayBuffer", "DataView", "Int8Array", "Uint8Array", "Uint8ClampedArray", "Int16Array", "Uint16Array", "Int32Array", "Uint32Array", "Float16Array", "Float32Array", "Float64Array", "BigInt64Array", "BigUint64Array", "parseInt", "parseFloat", "isNaN", "isFinite", "NaN", "Infinity", "undefined", "escape", "unescape", "encodeURI", "encodeURIComponent", "decodeURI", "decodeURIComponent", "eval", "console"])
  if (k in G) N.define(STD, k, { get: () => G[k], set(v) { N.define(this, k, { value: v, writable: true, enumerable: true, configurable: true }); }, configurable: true });
Object.setPrototypeOf(STD, null);
const contexts = new WeakMap();
const DONT_CONTEXTIFY = Symbol("vm_dont_contextify"), USE_MAIN_CONTEXT_DEFAULT_LOADER = Symbol("vm_dynamic_import_main_context_default");
const flag = (v, name) => { if (v !== U && typeof v !== "boolean") throw E("ERR_INVALID_ARG_TYPE", name, "boolean", v); };
const whole = (v, name, min, max) => N.natives["node_validators.bind.ts:validateInteger"](v, name, min, max);
const options = o => {    // [file name, lines to skip]
  if (o === U) return ["evalmachine.<anonymous>", 0];
  if (typeof o === "string") return [o, 0];
  if (o === null || typeof o !== "object") throw E("ERR_INVALID_ARG_TYPE", "options", "object", o);
  const f = o.filename ?? "evalmachine.<anonymous>";
  if (typeof f !== "string") throw E("ERR_INVALID_ARG_TYPE", "options.filename", "string", f);
  for (const k of ["lineOffset", "columnOffset"]) if (o[k] !== U) whole(o[k], "options." + k, -2147483648, 2147483647);
  if (o.cachedData !== U && !ArrayBuffer.isView(o.cachedData)) throw E("ERR_INVALID_ARG_TYPE", "options.cachedData", ["Buffer", "TypedArray", "DataView"], o.cachedData);
  flag(o.produceCachedData, "options.produceCachedData");
  if (o.importModuleDynamically !== U && typeof o.importModuleDynamically !== "function" && o.importModuleDynamically !== USE_MAIN_CONTEXT_DEFAULT_LOADER) throw E("ERR_INVALID_ARG_TYPE", "options.importModuleDynamically", "function", o.importModuleDynamically);
  return [f, o.lineOffset ?? 0];
};
const running = o => {
  if (o === U) return;
  if (o === null || typeof o !== "object") throw E("ERR_INVALID_ARG_TYPE", "options", "object", o);
  if (o.timeout !== U) whole(o.timeout, "options.timeout", 1, 4294967295);
  flag(o.displayErrors, "options.displayErrors"); flag(o.breakOnSigint, "options.breakOnSigint");
};
const env = c => { const e = contexts.get(c); if (!e) throw E("ERR_INVALID_ARG_TYPE", "contextifiedObject", "vm.Context", c); return e; };
const ours = new WeakSet();
class Script {
  #t; #f;
  constructor(code, o) {
    this.#t = code === U ? "undefined" : String(code);
    this.#f = options(o)[0];
    N.script(this.#t, this.#f, U, true);    // what is wrong in the text is said here
    ours.add(this);
    if (o?.cachedData !== U) this.cachedDataRejected = true;
    if (o?.produceCachedData) { this.cachedDataProduced = true; this.cachedData = this.createCachedData(); }
  }
  runInThisContext(o) { if (!ours.has(this)) throw new TE("Illegal invocation"); running(o); return N.script(this.#t, this.#f); }
  runInContext(c, o) { if (!ours.has(this)) throw new TE("Illegal invocation"); const e = env(c); running(o); return N.script(this.#t, this.#f, e); }
  runInNewContext(c, o) { running(o); return this.runInContext(contexts.has(c) ? c : createContext(c ?? {}, o)); }
  createCachedData() { return G.Buffer.from(this.#t); }
  get sourceMapURL() { const m = [...this.#t.matchAll(/\/\/[#@] sourceMappingURL=(\S+)[ \t]*$/gm)]; return m.length ? m[m.length - 1][1] : U; }
}
N.define(Script.prototype, Symbol.toStringTag, { value: "Script", configurable: true });
const createContext = (o, opt) => {
  if (o === DONT_CONTEXTIFY) { o = {}; }
  else if (o === U) o = {};
  else if (o === null || (typeof o !== "object" && typeof o !== "function")) throw E("ERR_INVALID_ARG_TYPE", "contextObject", "object", o);
  if (contexts.has(o)) return o;
  if (opt !== U) {
    if (opt === null || typeof opt !== "object") throw E("ERR_INVALID_ARG_TYPE", "options", "object", opt);
    for (const k of ["name", "origin"]) if (opt[k] !== U && typeof opt[k] !== "string") throw E("ERR_INVALID_ARG_TYPE", "options." + k, "string", opt[k]);
  }
  contexts.set(o, [o, STD]);
  return o;
};
const isContext = o => { if (o === null || (typeof o !== "object" && typeof o !== "function")) throw E("ERR_INVALID_ARG_TYPE", "object", "object", o); return contexts.has(o); };
const compileFunction = (code, params, o) => {
  if (typeof code !== "string") throw E("ERR_INVALID_ARG_TYPE", "code", "string", code);
  if (params !== U) { if (!Array.isArray(params)) throw E("ERR_INVALID_ARG_TYPE", "params", "Array", params); params.forEach((p, i) => { if (typeof p !== "string") throw E("ERR_INVALID_ARG_TYPE", `params[${i}]`, "string", p); }); }
  const [f] = o === U ? [""] : options({ ...o, filename: o.filename ?? "" });
  let c;
  if (o?.parsingContext !== U) { if (!contexts.has(o.parsingContext)) throw E("ERR_INVALID_ARG_TYPE", "options.parsingContext", "Context", o.parsingContext); c = contexts.get(o.parsingContext); }
  if (o?.contextExtensions !== U) { if (!Array.isArray(o.contextExtensions)) throw E("ERR_INVALID_ARG_TYPE", "options.contextExtensions", "Array", o.contextExtensions); o.contextExtensions.forEach((x, i) => { if (x === null || typeof x !== "object") throw E("ERR_INVALID_ARG_TYPE", `options.contextExtensions[${i}]`, "object", x); c = [Object.assign(Object.create(c?.[0] ?? G), x), STD]; }); }
  N.script("(function (" + (params ?? []).join(",") + "\n) {\n" + code + "\n})", f, c, true);
  const r = N.script("(function (" + (params ?? []).join(",") + ") {" + code + "\n})", f, c);
  N.define(r, "name", { value: "", configurable: true });
  if (o?.produceCachedData) { r.cachedDataProduced = true; r.cachedData = G.Buffer.from(code); }
  if (o?.cachedData !== U) r.cachedDataRejected = true;
  return r;
};
class Module { constructor() { throw new Error("cxbun: vm.Module is not there yet"); } }
N.vmBinding = { Script, Module, createContext, isContext, compileFunction, isModuleNamespaceObject: v => N.natives["node_util_binding.bind.ts:isModuleNamespaceObject"]?.(v) ?? false, kUnlinked: 0, kLinking: 1, kLinked: 2, kEvaluating: 3, kEvaluated: 4, kErrored: 5, DONT_CONTEXTIFY, USE_MAIN_CONTEXT_DEFAULT_LOADER };
return N.vmBinding;
