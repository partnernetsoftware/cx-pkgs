// Brotli and Zstandard: node:zlib, Bun.zstd*, the compression streams
const zlib = require("zlib");
const C = zlib.constants;
const t = (n, f) => { try { console.log(n, f()); } catch (e) { console.log(n, e.name, e.code, e.message); } };
const sum = b => b.length + " " + zlib.crc32(b).toString(16);
// the same bytes everywhere: words, a run, bytes without order, zeros
let seed = 7;
const rnd = () => (seed = (seed * 1103515245 + 12345) >>> 0) >>> 24;
const words = "the of and function return people information <div class=\"a\"> </div> 1987 3.14 compression window".split(" ");
let text = "";
while (text.length < 60000) text += words[rnd() % words.length] + (rnd() % 7 ? " " : ".\n");
const noise = Buffer.alloc(9000);
for (let i = 0; i < noise.length; i++) noise[i] = rnd();
const mixed = Buffer.concat([Buffer.from(text), noise, Buffer.alloc(20000), Buffer.from(text.slice(1000, 30000)), Buffer.alloc(7000, "period")]);
console.log("input", sum(mixed));

// streams that bun 1.5.0 wrote: words of the dictionary of the RFC with its transformations, and a frame with a checksum
const html = "<html><head><title>The test of the page</title></head><body><div class=\"content\">This is not the information about the first of the following</div></body></html>";
t("brotli of bun", () => zlib.brotliDecompressSync(Buffer.from("AhQAgKQPFRo44YC9fyBHqvRuQ3xOPUIi2pyiQRcLvF6XhL8SlY0ROP8npvW8lRi68qf3oJQ34t3RMDU=", "base64")).toString() === html);
t("brotli of bun 2", () => zlib.brotliDecompressSync(Buffer.from("QgYAgOjWKNXRrU0GFpnPPT2IIsAsFDbGpuOIv2zakt2ff4JwZQ13NTiyKg==", "base64")).toString());
t("zstd of bun", () => zlib.zstdDecompressSync(Buffer.from("KLUv/SShfQMAUscVEaBvIN1cfUnt9bEAZwO3/nsNIQhSOwXBYFt3zpfsRf0Yht5vnvQF+x3ybJ7dCgEP1UNHYMxpHOLaSZCb/AQRhGImsmrPy/mnelatEOW+X5BkVBPEvW8iBwAeE2IYY5FhDzmzGuD7mho4P8wyP0wTtw==", "base64")).toString() === html);

// every quality and level: what goes in comes out, and it is smaller
{
  const sizes = [];
  for (let q = 0; q <= 11; q++) for (const w of [10, 16, 22]) {
    const c = zlib.brotliCompressSync(mixed, { params: { [C.BROTLI_PARAM_QUALITY]: q, [C.BROTLI_PARAM_LGWIN]: w } });
    if (w === 22) sizes.push(c.length);
    if (!zlib.brotliDecompressSync(c).equals(mixed) || c.length >= mixed.length) console.log("brotli fails at", q, w);
  }
  console.log("brotli qualities", sizes.length, "smaller at 9 than at 1:", sizes[9] < sizes[1], "all below half:", sizes.every(s => s < mixed.length / 2));
  const zs = [];
  for (const l of [-5, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22]) {
    const c = zlib.zstdCompressSync(mixed, { params: { [C.ZSTD_c_compressionLevel]: l, [C.ZSTD_c_checksumFlag]: l & 1 } });
    zs.push(c.length);
    if (!zlib.zstdDecompressSync(c).equals(mixed) || c.length >= mixed.length) console.log("zstd fails at", l);
  }
  console.log("zstd levels", zs.length, "smaller at 19 than at 1:", zs[19] < zs[1], "all below half:", zs.every(s => s < mixed.length / 2));
}
for (const [n, pack, unpack] of [["brotli", zlib.brotliCompressSync, zlib.brotliDecompressSync], ["zstd", zlib.zstdCompressSync, zlib.zstdDecompressSync]]) {
  for (const d of [Buffer.alloc(0), Buffer.from("x"), Buffer.alloc(100000, 7), noise]) console.log(n, "edge", d.length, unpack(pack(d)).equals(d), pack(d).length <= d.length + 20);
  t(n + " string", () => unpack(pack("a string goes in")).toString());
  t(n + " info", () => { const r = unpack(pack(mixed), { info: true }); return [Object.keys(r).join(), r.buffer.length, r.engine.constructor.name].join(" "); });
  t(n + " maxOutputLength", () => unpack(pack(mixed), { maxOutputLength: 1000 }).length);
  t(n + " no data", () => unpack(Buffer.from("certainly not a compressed stream")).length);
  t(n + " cut", () => unpack(pack(mixed).subarray(0, 5000)).length);
  t(n + " cut, but allowed", () => unpack(pack(Buffer.from(text)).subarray(0, 5000), { finishFlush: 0 }).length > 0);
  t(n + " dictionary", () => {
    const dictionary = Buffer.from(text.slice(0, 20000)), d = Buffer.from(text.slice(500, 9000) + "and a new end");
    const c = pack(d, { dictionary }), plain = pack(d);
    let without; try { without = unpack(c).equals(d); } catch (e) { without = e.code; }
    return [unpack(c, { dictionary }).equals(d), c.length < plain.length / 4, typeof without === "string" || without === false].join(" ");
  });
  t(n + " bad dictionary", () => pack("x", { dictionary: "a string" }));
}
t("brotli bad quality", () => zlib.brotliCompressSync("x", { params: { [C.BROTLI_PARAM_QUALITY]: 99 } }).length > 0);
t("brotli bad parameter", () => zlib.brotliCompressSync("x", { params: { 999: 1 } }));
t("zstd bad level", () => zlib.zstdCompressSync("x", { params: { [C.ZSTD_c_compressionLevel]: 99 } }).length > 0);
t("zstd bad parameter", () => zlib.zstdCompressSync("x", { params: { [C.ZSTD_c_strategy]: 77 } }));
t("zstd pledged", () => zlib.zstdDecompressSync(zlib.zstdCompressSync(mixed, { pledgedSrcSize: mixed.length })).equals(mixed));
t("zstd pledged wrong", () => zlib.zstdCompressSync(mixed, { pledgedSrcSize: 5 }));
t("zstd two frames", () => sum(zlib.zstdDecompressSync(Buffer.concat([zlib.zstdCompressSync("one, "), zlib.zstdCompressSync("two")]))));
t("brotli garbage behind", () => zlib.brotliDecompressSync(Buffer.concat([zlib.brotliCompressSync("one"), Buffer.from("xyz")])).toString());

// Bun.zstd*
t("Bun.zstdCompressSync", () => { const c = Bun.zstdCompressSync(mixed, { level: 5 }); return [c.constructor.name, Bun.zstdDecompressSync(c).equals(mixed), zlib.zstdDecompressSync(c).equals(mixed)].join(" "); });
t("Bun.zstd level", () => Bun.zstdCompressSync("x", { level: 23 }));
t("Bun.zstd data", () => Bun.zstdCompressSync(5));
t("Bun.zstd no frame", () => Bun.zstdDecompressSync("nothing of the kind"));
t("Bun.zstd cut", () => Bun.zstdDecompressSync(Bun.zstdCompressSync(mixed).subarray(0, 900)));
t("Bun.zstd cut stream", () => Bun.zstdDecompressSync(zlib.zstdCompressSync(mixed, { params: { [C.ZSTD_c_contentSizeFlag]: 0 } }).subarray(0, 900)));
t("Bun.zstd empty", () => Bun.zstdDecompressSync(Bun.zstdCompressSync("")).length);
console.log("Bun.zstd names", Bun.zstdCompress.name, Bun.zstdDecompress.name, Bun.zstdCompressSync.length, Bun.zstdDecompressSync.length);

// streams, with flushes in the middle and pieces of every size
const through = (s, d, step, flush) => new Promise((ok, no) => {
  const parts = [];
  let flushed = 0;
  s.on("data", c => parts.push(c)); s.on("end", () => ok([Buffer.concat(parts), flushed])); s.on("error", no);
  let at = 0;
  const go = () => {
    if (at >= d.length) { s.end(); return; }
    const more = s.write(d.subarray(at, at += step)), next = () => (flush && at % (step * 4) === 0 ? s.flush(() => { flushed++; go(); }) : setImmediate(go));
    if (more) next(); else s.once("drain", next);
  };
  go();
});
for (const [n, make, unmake, unpack] of [["brotli", zlib.createBrotliCompress, zlib.createBrotliDecompress, zlib.brotliDecompressSync], ["zstd", zlib.createZstdCompress, zlib.createZstdDecompress, zlib.zstdDecompressSync]]) {
  const [c, flushed] = await through(make(), mixed, 7001, true);
  console.log(n, "stream", unpack(c).equals(mixed), flushed > 0);
  for (const step of [1, 13, 4096]) { const [d] = await through(unmake(), step === 1 ? c.subarray(0, 3000) : c, step, false).catch(e => [e.code]); console.log(n, "unstream", step, typeof d === "string" ? d : step === 1 ? d.length > 0 : d.equals(mixed)); }
  const e = await through(unmake(), Buffer.from("no stream of any kind at all"), 5, false).catch(e => e);
  console.log(n, "bad stream", e.name, e.code, e.message, e.errno);
  const r = await new Promise(ok => (n === "brotli" ? zlib.brotliCompress : zlib.zstdCompress)(mixed, (err, c) => (n === "brotli" ? zlib.brotliDecompress : zlib.zstdDecompress)(c, (err2, d) => ok([err, err2, d.equals(mixed)].join(" ")))));
  console.log(n, "callbacks", r);
}
const all = async s => { const parts = []; for await (const c of s) parts.push(c); return Buffer.concat(parts); };
for (const f of ["brotli", "zstd"]) {
  const c = await all(new Blob([mixed]).stream().pipeThrough(new CompressionStream(f)));
  console.log(f, "CompressionStream", c.length < mixed.length / 2, (await all(new Blob([c]).stream().pipeThrough(new DecompressionStream(f)))).equals(mixed));
  try { await all(new Blob(["no stream of any kind at all"]).stream().pipeThrough(new DecompressionStream(f))); } catch (e) { console.log(f, "DecompressionStream", e.name, e.code, e.message); }
}
