// Small things of Bun and of the web that stand on their own: Bun.hash, navigator, self, escape, DisposableStack.
const TE = TypeError, U = undefined, O = Object, Buffer = N.builtin("buffer").Buffer;
const KINDS = ["wyhash", "adler32", "crc32", "cityHash32", "cityHash64", "xxHash32", "xxHash64", "xxHash3", "murmur32v2", "murmur32v3", "murmur64v2", "rapidhash"];
const input = v => typeof v === "string" ? Buffer.from(v) : ArrayBuffer.isView(v) || v instanceof ArrayBuffer || v instanceof SharedArrayBuffer ? N.bytesOf(v) : v instanceof Blob ? (N.isFile(v) ? (() => { throw N.coded(TE, "ERR_INVALID_ARG_TYPE", "File blob cannot be used here"); })() : N.bytesOf(v[N.stored]())) : v === U || v === null ? (() => { throw N.coded(TE, "ERR_INVALID_ARG_TYPE", "data must be a string, ArrayBuffer, ArrayBufferView or Blob"); })() : Buffer.from(String(v));
const seed = s => { if (typeof s === "number") s = s >= 2 ** 64 ? 2n ** 64n - 1n : Number.isFinite(s) ? BigInt(Math.trunc(s)) : 0n; if (typeof s !== "bigint") return [0, 0]; s = BigInt.asUintN(64, s); return [Number(s & 0xffffffffn), Number(s >> 32n)]; };
const one = k => (v, s) => { const r = N.sum(k, input(v), ...seed(s)); return typeof r === "number" ? r : BigInt(r[1]) << 32n | BigInt(r[0]); };
const hash = { hash(v, s) { return main(v, s); } }.hash, main = one(0);
N.define(hash, "length", { value: 1, configurable: true });
KINDS.forEach((k, i) => { const f = one(i); hash[k] = { [k](v, s) { return f(v, s); } }[k]; N.define(hash[k], "length", { value: 1, configurable: true }); });

class Navigator {
  get userAgent() { return "Bun/" + Bun.version; }
  get platform() { const p = process.platform; return p === "darwin" ? "MacIntel" : p === "win32" ? "Win32" : "Linux " + (process.arch === "x64" ? "x86_64" : process.arch === "arm64" ? "aarch64" : process.arch); }
  get hardwareConcurrency() { return N.builtin("os").cpus().length; }
}
const navigator = O.create(O.create(O.prototype, { [Symbol.toStringTag]: { value: "Navigator", configurable: true } }));
for (const k of ["userAgent", "platform", "hardwareConcurrency"]) N.define(navigator, k, { get: O.getOwnPropertyDescriptor(Navigator.prototype, k).get, enumerable: true, configurable: true });
const plain = /[A-Za-z0-9@*_+\-./]/;
const escape = { escape(s) { s = String(s); let r = ""; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); r += plain.test(s[i]) ? s[i] : c < 256 ? "%" + c.toString(16).toUpperCase().padStart(2, "0") : "%u" + c.toString(16).toUpperCase().padStart(4, "0"); } return r; } }.escape;
const unescape = { unescape(s) { return String(s).replace(/%u([0-9a-f]{4})|%([0-9a-f]{2})/gi, (_, a, b) => String.fromCharCode(parseInt(a ?? b, 16))); } }.unescape;

class SuppressedError extends Error {
  constructor(error, suppressed, m) { super(...(m === U ? [] : [m])); N.define(this, "error", { value: error, writable: true, configurable: true }); N.define(this, "suppressed", { value: suppressed, writable: true, configurable: true }); }
}
N.define(SuppressedError.prototype, "name", { value: "SuppressedError", writable: true, configurable: true });
N.define(SuppressedError, "length", { value: 3, configurable: true });
// ---- stacks of things to dispose of
const gone = n => new ReferenceError(n + " is already disposed");
const stack = (name, sym, wait) => {
  const C = { [name]: class {
    #l = []; #done = false;
    constructor() { }
    get disposed() { return this.#done; }
    #open() { if (this.#done) throw gone(name); }
    use(v) { this.#open(); if (v === null || v === U) { if (wait) this.#l.push(() => {}); return v; } let f = v[sym]; if (wait && f === U) { const g = v[Symbol.dispose]; if (g !== U && g !== null) f = function () { g.call(this); }; } if (typeof f !== "function") throw new TE("@@" + (wait ? "asyncDispose" : "dispose") + " must be callable"); this.#l.push(() => f.call(v)); return v; }
    adopt(v, f) { this.#open(); if (typeof f !== "function") throw new TE("onDispose must be callable"); this.#l.push(() => f(v)); return v; }
    defer(f) { this.#open(); if (typeof f !== "function") throw new TE("onDispose must be callable"); this.#l.push(() => f()); }
    move() { this.#open(); const r = new C; r.#l = this.#l; this.#l = []; this.#done = true; return r; }
    run_() { if (this.#done) return wait ? Promise.resolve() : U; this.#done = true; const l = this.#l.reverse(); this.#l = []; let bad = false, err;
      const fail = e => { err = bad ? new SuppressedError(e, err) : e; bad = true; };
      if (wait) return (async () => { for (const f of l) try { await f(); } catch (e) { fail(e); } if (bad) throw err; })();
      for (const f of l) try { f(); } catch (e) { fail(e); } if (bad) throw err; }
  } }[name], P = C.prototype, run = P.run_;
  delete P.run_;
  const k = wait ? "disposeAsync" : "dispose", f = { [k]() { return run.call(this); } }[k];
  N.define(P, k, { value: f, writable: true, configurable: true });
  N.define(P, sym, { value: f, writable: true, configurable: true });
  N.define(P, Symbol.toStringTag, { value: name, configurable: true });
  return C;
};
const out = { SuppressedError, navigator, escape, unescape, self: G, DisposableStack: stack("DisposableStack", Symbol.dispose, false), AsyncDisposableStack: stack("AsyncDisposableStack", Symbol.asyncDispose, true) };
// ---- the global scope as an EventTarget
const scope = new EventTarget;
for (const k of ["addEventListener", "removeEventListener", "dispatchEvent"]) { const f = EventTarget.prototype[k]; out[k] = { [k](...a) { return f.apply(scope, a); } }[k]; }
return { hash, out };
