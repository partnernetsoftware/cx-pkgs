// Bun.Image over bun/jsimage.cx. Each method of the chain sets one slot; the methods that give a promise hand all slots to the
// native part, whose order of steps is fixed. The work is done in the call and the promise settles on a later turn.
const TE = TypeError, U = undefined, T = N.image, fs = N.builtin("fs"), stored = N.stored, { Buffer } = N.builtin("buffer");
const bad = m => N.coded(TE, "ERR_INVALID_ARG_TYPE", m);
const NAMES = ["jpeg", "png", "webp", "heic", "avif", "bmp", "tiff", "gif"], MAX_FILE = 256 * 2 ** 20;
const FORMAT = { jpg: 0, jpeg: 0, png: 1, webp: 2, heic: 3, heif: 3, avif: 4 };
const FILTER = { box: 0, bilinear: 1, linear: 1, lanczos3: 2, mitchell: 3, nearest: 4, cubic: 5, lanczos2: 6, mks2013: 7, mks2021: 8 }, FIT = { fill: 0, inside: 1 };
const FILTERS = "'box', 'bilinear', 'linear', 'lanczos3', 'mitchell', 'nearest', 'cubic', 'lanczos2', 'mks2013' or 'mks2021'";
const FAILED = [U,
  ["ERR_IMAGE_UNKNOWN_FORMAT", "Image: unrecognised format (expected JPEG, PNG, WebP, GIF, BMP, TIFF, HEIC or AVIF)"],
  ["ERR_IMAGE_DECODE_FAILED", "Image: decode failed"],
  ["ERR_IMAGE_ENCODE_FAILED", "Image: encode failed"],
  ["ERR_IMAGE_TOO_MANY_PIXELS", "Image: input exceeds maxPixels limit"],
  ["ERR_IMAGE_FORMAT_UNSUPPORTED", "Image: format not supported on this machine (HEIC/AVIF/TIFF require the OS codec; AVIF encode needs an AV1 encoder)"],
  ["ERR_OUT_OF_MEMORY", "Image: out of memory"]];
const failure = (code, text) => { const e = new Error(text); e.code = code; return e; }, failed = n => failure(...FAILED[n]);
const detached = () => failure("ERR_INVALID_STATE", "Image: source ArrayBuffer was detached");
const isObj = v => typeof v === "object" && v !== null || typeof v === "function";
// NaN is the lower bound, and the fraction is cut off
const whole = (v, lo, hi) => v !== v ? lo : Math.trunc(Math.min(Math.max(v, lo), hi));
const among = (v, map, name, all) => {
  if (v === U || v === null) return;
  if (typeof v !== "string") throw bad(name + " must be a string");
  if (!Object.hasOwn(map, v)) throw bad(name + " must be one of " + all);
  return map[v];
};
const fromDataUrl = s => {
  const at = s.indexOf(",");
  if (at < 0) throw bad("Image(): malformed data: URL (no comma)");
  if (!s.slice(5, at).includes(";base64")) throw bad("Image(): only base64 data: URLs are supported");
  const t = s.slice(at + 1).replace(/[ \t\n\f\r]+/g, "");
  if (!/^[A-Za-z0-9+\/_-]*={0,2}$/.test(t) || t.replace(/=+$/, "").length % 4 === 1) throw bad("Image(): invalid base64 in data: URL");
  return Buffer.from(t, "base64");
};
// what a picture comes from: { view } of the caller's, { bytes } of our own, { path } or { blob }
const sourceOf = v => {
  if (typeof v === "string") {
    if (v.startsWith("data:")) return { bytes: fromDataUrl(v) };
    if (v.includes("\0")) throw N.coded(TE, "ERR_INVALID_ARG_VALUE", "The argument 'path' must be a string, Uint8Array, or URL without null bytes. Received " + N.inspect(v));
    return { path: v };
  }
  if (isObj(v)) {
    const b = N.viewInfo(v, 0) !== U ? N.viewInfo(v, 1) : N.bufInfo(v, 0) !== U ? v : U;
    if (b !== U) {
      if (b instanceof SharedArrayBuffer || b.resizable) throw bad("Image(): resizable / shared ArrayBuffer is not supported; pass a fixed-length view (e.g. buf.slice())");
      return { view: v };
    }
    if (v instanceof G.Blob) { if (!v[stored] || typeof v.where_ === "function") return { blob: v }; if (v.size) return { bytes: N.bytesOf(v[stored]()).slice() }; }
  }
  throw bad("Image() input must be a path string, data: URL, ArrayBuffer, TypedArray or Blob");
};
const readPath = p => {
  const C = fs.constants, fd = fs.openSync(p, C.O_RDONLY | (C.O_NONBLOCK ?? 0));
  try {
    const s = fs.fstatSync(fd);
    if (!s.isFile()) { const e = N.sysError(-(N.builtin("os").constants.errno.ENODEV), "read", p); e.path = p; throw e; }
    if (s.size > MAX_FILE) throw failed(4);
    return fs.readFileSync(fd);
  } catch (e) { if (e.syscall && e.path === U) e.path = p; throw e; } finally { fs.closeSync(fd); }
};
const numbers = (i, out, thumb) => {
  const r = i.resize, m = i.tone;
  return new Float64Array([i.most, i.orient, i.rotate, i.flip, i.flop, r ? r.filter : -1, r ? r.w : 0, r ? r.h : 0, r ? r.fit : 0, r ? r.keep : 0, m ? 1 : 0, m ? m.brightness : 1, m ? m.saturation : 1,
    out ? out.format : -1, out ? out.quality : 80, out ? out.lossless : 0, out ? out.level : 6, out ? out.palette : 0, out ? out.colors : 256, out ? out.dither : 0, out ? out.progressive : 0, out ? out.most : -1, thumb]);
};
const bytesNow = i => {
  const s = i.source, b = s.path !== U ? readPath(s.path) : s.bytes ?? N.bytesOf(s.view);
  if (s.view !== U && !b.length) throw detached();
  return b;
};
// [ArrayBuffer, format]
const run = (i, out, thumb = 0) => {
  const r = T.run(bytesNow(i), numbers(i, out, thumb));
  if (typeof r === "number") throw failed(r);
  i.w = r[1]; i.h = r[2];
  return [r[0], NAMES[r[3]]];
};
const probe = (i, b) => {
  const r = T.probe(b, i.most, i.orient);
  if (typeof r === "number") throw failed(r);
  i.w = r[0]; i.h = r[1];
  return { width: r[0], height: r[1], format: NAMES[r[2]] };
};
const job = (i, f) => {
  const s = i.source;
  if (s.blob) return (async () => {
    const own = s.blob, file = typeof own.where_ === "function" ? own.where_() : U;
    if (file !== U) {    // before any of it is read
      const [from, to] = own.range_();
      let size = 0;
      try { size = (typeof file === "number" ? fs.fstatSync(file) : fs.statSync(file)).size; } catch {}    // reading tells why
      if (Math.min(size, to) - from > MAX_FILE) throw failed(4);
    }
    const b = await own.bytes();
    if (file !== U && b.length > MAX_FILE) throw failed(4);
    if (i.source.blob) i.source = { bytes: b };
    return f();
  })();
  let v, e, ok = true;
  try { v = f(); v?.then?.(U, () => {}); } catch (x) { e = x; ok = false; }
  // a buffer that is being read is not detached by transfer()
  const held = s.view === U ? U : N.bufInfo(s.view, 0) !== U ? s.view : s.view.buffer;
  if (held) N.pin(held, 1);
  return new Promise((yes, no) => setImmediate(() => { if (held) N.pin(held, -1); ok ? yes(v) : no(e); }));
};
const given = (o, k) => { const v = o[k]; return v === U ? U : v; }, number = v => typeof v === "number";
const setFormat = (i, o, format) => {
  const e = { format, quality: 80, lossless: 0, level: 6, palette: 0, colors: 256, dither: 0, progressive: 0, ...i.out };
  e.format = format;
  e.most = -1;
  if (isObj(o)) {
    let v;
    if (number(v = given(o, "quality"))) e.quality = whole(v, 1, 100);
    if ((v = given(o, "lossless")) !== U) e.lossless = +!!v;
    if (number(v = given(o, "compressionLevel"))) e.level = whole(v, 0, 9);
    if ((v = given(o, "palette")) !== U) e.palette = +!!v;
    if (number(v = given(o, "colors"))) e.colors = whole(v, 2, 256);
    if ((v = given(o, "dither")) !== U) e.dither = +!!v;
    if ((v = given(o, "progressive")) !== U) e.progressive = +!!v;
    if (format === 0 && (v = given(o, "maxBytes")) !== U) { if (!number(v) || !(v >= 0)) throw bad("jpeg(): options.maxBytes must be a number >= 0"); e.most = whole(v, 0, 1e15); }
  }
  i.out = e;
};
let backend = "bun";
class Image {
  #i;
  constructor(input, options) {
    if (input === U || input === null) throw bad("Image() expects a path, ArrayBuffer, TypedArray, Blob or data: URL");
    const i = { source: sourceOf(input), most: 0x3fff * 0x3fff, orient: 1, w: -1, h: -1, rotate: 0, flip: 0, flop: 0 };
    if (isObj(options)) {
      const m = given(options, "maxPixels"), a = given(options, "autoOrient");
      if (number(m)) i.most = whole(m, 0, 1e15);
      if (a !== U) i.orient = +!!a;
    }
    this.#i = i;
  }
  static of_(v) { return isObj(v) && #i in v ? v.#i : U; }
  get width() { return my(this, "width").w; }
  get height() { return my(this, "height").h; }
  resize(width, height, options) {
    const i = my(this);
    if (!number(width)) throw bad("image.resize() expects a width in pixels as its first argument: resize(width, height?, options?)");
    const r = { w: whole(width, 1, 0x3ffff), h: number(height) ? whole(height, 0, 0x3ffff) : 0, filter: 2, fit: 0, keep: 0 };
    if (isObj(options)) {
      r.filter = among(given(options, "filter"), FILTER, "filter", FILTERS) ?? 2;
      r.fit = among(given(options, "fit"), FIT, "fit", "'fill' or 'inside'") ?? 0;
      r.keep = +!!given(options, "withoutEnlargement");
    }
    i.resize = r;
    return this;
  }
  rotate(degrees) {
    const i = my(this);
    if (!number(degrees)) throw bad("rotate(degrees) expects 90, 180 or 270");
    const d = (whole(degrees, -1e15, 1e15) % 360 + 360) % 360;
    if (d % 90) throw bad("rotate: only multiples of 90 are supported");
    i.rotate = d;
    return this;
  }
  flip() { my(this).flip = 1; return this; }
  flop() { my(this).flop = 1; return this; }
  modulate(options) {
    const i = my(this), m = { brightness: 1, saturation: 1, ...i.tone };
    if (isObj(options)) for (const k of ["brightness", "saturation"]) { const v = given(options, k); if (number(v)) m[k] = Number.isFinite(v) ? Math.min(Math.max(v, 0), 1e4) : 1; }
    i.tone = m;
    return this;
  }
  jpeg(options) { setFormat(my(this), options, 0); return this; }
  png(options) { setFormat(my(this), options, 1); return this; }
  webp(options) { setFormat(my(this), options, 2); return this; }
  heic(options) { setFormat(my(this), options, 3); return this; }
  avif(options) { setFormat(my(this), options, 4); return this; }
  metadata() {
    const i = my(this), s = i.source, b = s.bytes ?? (s.view && N.bytesOf(s.view));
    if (b) { try { return Promise.resolve(probe(i, b)); } catch (e) { if (e.code !== FAILED[5][0]) return Promise.reject(e); } }
    return job(i, () => probe(i, bytesNow(i)));
  }
  bytes() { const i = my(this), o = i.out; return job(i, () => new Uint8Array(run(i, o)[0])); }
  buffer() { const i = my(this), o = i.out; return job(i, () => Buffer.from(run(i, o)[0])); }
  blob() { const i = my(this), o = i.out; return job(i, () => { const [b, f] = run(i, o); return new G.Blob([b], { type: "image/" + f }); }); }
  toBase64() { const i = my(this), o = i.out; return job(i, () => Buffer.from(run(i, o)[0]).toString("base64")); }
  dataurl() { const i = my(this), o = i.out; return job(i, () => { const [b, f] = run(i, o); return "data:image/" + f + ";base64," + Buffer.from(b).toString("base64"); }); }
  placeholder(format) {
    const i = my(this);
    if (format !== U && format !== null && String(format) !== "dataurl") throw bad('Image.placeholder(): only "dataurl" is supported');
    return job(i, () => "data:image/png;base64," + Buffer.from(run(i, U, 1)[0]).toString("base64"));
  }
  write(dest) {
    const i = my(this);
    let o = i.out;
    if (dest === U || dest === null) throw bad("Image.write(dest): expected a path, Bun.file, Bun.s3 or fd");
    if (!o && typeof dest === "string") { const f = /\.([^.]*)$/.exec(dest)?.[1].toLowerCase(); if (Object.hasOwn(FORMAT, f)) { const t = {}; setFormat(t, U, FORMAT[f]); o = t.out; } }
    return job(i, () => G.Bun.write(dest, Buffer.from(run(i, o)[0])));
  }
  static get backend() { return backend; }
  static set backend(v) { among(v ?? 0, { system: 0, bun: 1 }, "Bun.Image.backend", "'system' or 'bun'"); backend = v; }
  static clipboardChangeCount() { return -1; }
  static fromClipboard() { return null; }
  static hasClipboardImage() { return false; }
}
const P = Image.prototype, { of_ } = Image;
delete Image.of_;
const my = (v, name) => {
  const i = of_(v);
  if (i) return i;
  if (name) throw new TE("The Image." + name + " getter can only be used on instances of Image");
  throw N.coded(TE, "ERR_INVALID_THIS", "Expected this to be instanceof Image" + (isObj(v) ? ", but received an instance of " + (v.constructor?.name || "Object") : v === U ? "" : ", but received " + N.inspect(v)));
};
P.toBuffer = P.buffer;
N.define(P, "toBuffer", { value: { toBuffer() { return P.buffer.call(this); } }.toBuffer });
for (const k of Object.getOwnPropertyNames(P).sort()) if (k !== "constructor") { const d = Object.getOwnPropertyDescriptor(P, k); delete P[k]; N.define(P, k, { ...d, enumerable: true, configurable: false }); }
for (const k of ["backend", "clipboardChangeCount", "fromClipboard", "hasClipboardImage"]) N.define(Image, k, { enumerable: true, configurable: false });
for (const [f, n] of [[Image, 0], [P.resize, 2], [P.placeholder, 0]]) N.define(f, "length", { value: n, configurable: true });
N.define(P, Symbol.toStringTag, { value: "Image", configurable: true });

// a picture as the body of a Response or a Request: the bytes at once
N.imageBody = v => {
  const i = of_(v);
  if (!i) return;
  const REFUSED = "Image: fd/S3-backed Bun.file as a Response body — pass `await file.bytes()` or a path string";
  if (i.source.blob) { const p = i.source.blob.where_?.(); if (typeof p !== "string") throw new Error(REFUSED); i.source = { path: p }; }
  try { const [b, f] = run(i, i.out); return { b: new Uint8Array(b), type: "image/" + f }; }
  catch (e) { throw e.syscall ? e : new Error(e.message); }
};
const Callable = new Proxy(Image, { apply() { throw N.coded(TE, "ERR_ILLEGAL_CONSTRUCTOR", "Image constructor cannot be invoked without 'new'"); } });
N.define(P, "constructor", { value: Callable });
return { Image: Callable };
