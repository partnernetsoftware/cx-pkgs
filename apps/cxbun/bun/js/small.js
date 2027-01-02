// Small parts of the Bun object: ArrayBufferSink
const U = undefined, TE = TypeError;
const over = name => new Error("This " + name + " has already been closed. A \"direct\" ReadableStream terminates its underlying socket once `async pull()` returns.");
class ArrayBufferSink {
  #parts = []; #size = 0; #shut = false; #done = false; #bare = false; #flows = false;
  static #mine(o) { if (o === null || typeof o !== "object" || !(#parts in o)) throw N.coded(TE, "ERR_INVALID_THIS", "Expected this to be instanceof ArrayBufferSink, but received an instance of " + (o === null || typeof o !== "object" ? typeof o : o.constructor?.name ?? "Object")); return o; }
  static #open(o) { if (ArrayBufferSink.#mine(o).#shut) throw over("ArrayBufferSink"); return o; }
  #take() {
    const r = new Uint8Array(this.#size);
    let at = 0;
    for (const b of this.#parts) { r.set(b, at); at += b.length; }
    this.#parts = []; this.#size = 0;
    return this.#bare ? r : r.buffer;
  }
  close() { const o = ArrayBufferSink.#mine(this); o.#shut = true; o.#parts = []; o.#size = 0; }
  flush(wait) { const o = ArrayBufferSink.#open(this); return o.#flows ? o.#take() : 0; }
  end() { const o = ArrayBufferSink.#open(this); if (o.#done) return new ArrayBuffer(0); o.#done = !o.#flows; return o.#take(); }
  start(options) {
    const o = ArrayBufferSink.#open(this);
    if (options !== null && typeof options === "object") { options.highWaterMark; ArrayBufferSink.#open(o); const a = options.asUint8Array; ArrayBufferSink.#open(o); const s = options.stream; ArrayBufferSink.#open(o); if (a === true) o.#bare = true; o.#flows = s === true; } else o.#flows = false;
    o.#parts = []; o.#size = 0; o.#done = false;
  }
  write(chunk) {
    const o = ArrayBufferSink.#open(this), wrong = "write() expects a string, ArrayBufferView, or ArrayBuffer";
    if (!arguments.length) throw N.coded(TE, "ERR_MISSING_ARGS", "The \"chunk\" argument must be specified");
    if (chunk === null) throw N.coded(TE, "ERR_STREAM_NULL_VALUES", wrong);
    let b;
    if (typeof chunk === "string" || chunk instanceof String) { b = G.Buffer.from(`${chunk}`); ArrayBufferSink.#open(o); } else if (ArrayBuffer.isView(chunk) || chunk instanceof ArrayBuffer || chunk instanceof SharedArrayBuffer) b = N.bytesOf(chunk).slice(); else throw N.coded(TE, "ERR_INVALID_ARG_TYPE", wrong);
    o.#parts.push(b); o.#size += b.length;
    return b.length;
  }
  ref() { ArrayBufferSink.#mine(this); } unref() { ArrayBufferSink.#mine(this); }
  _getFd() { return null; }
  get sinkId() { return 0; }
}
const P = ArrayBufferSink.prototype;
for (const k of Object.getOwnPropertyNames(P)) if (k !== "constructor") N.define(P, k, { enumerable: true });
N.define(P, Symbol.toStringTag, { value: "ArrayBufferSink", configurable: true });
N.shown.add(ArrayBufferSink);
return { ArrayBufferSink };
