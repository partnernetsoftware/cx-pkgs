// Bun.Image: made pictures through every codec and step, the written files by their hash
const { createHash } = require("crypto");
function bmp(w, h, f) {
  const r = w * 4, b = Buffer.alloc(54 + r * h);
  b.write("BM"); b.writeUInt32LE(b.length, 2); b.writeUInt32LE(54, 10); b.writeUInt32LE(40, 14);
  b.writeInt32LE(w, 18); b.writeInt32LE(-h, 22); b.writeUInt16LE(1, 26); b.writeUInt16LE(32, 28);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) b.writeUInt32LE(f(x, y) >>> 0, 54 + y * r + x * 4);
  return b;
}
let seed = 7;
const random = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 8;
const sum = b => b.length + " " + createHash("sha1").update(b).digest("hex").slice(0, 16);
const pictures = {
  noise: bmp(61, 47, () => random() | 0xff000000),
  gradient: bmp(120, 90, (x, y) => x * 2 | y * 2 << 8 | (x + y & 255) << 16 | 0xff000000),
  mixed: bmp(96, 130, (x, y) => ((x >> 4 ^ y >> 4) & 1 ? random() & 0x3f3f3f : x * 3 & 255 | y << 8) | 0xff000000),
};
(async () => {
  for (const [name, p] of Object.entries(pictures)) {
    console.log(name, await new Bun.Image(p).metadata());
    for (const compressionLevel of [0, 1, 3, 6, 7, 9]) console.log("png", compressionLevel, sum(await new Bun.Image(p).png({ compressionLevel }).bytes()));
    for (const dither of [false, true]) console.log("palette", dither, sum(await new Bun.Image(p).png({ palette: true, colors: 20, dither }).bytes()));
    for (const quality of [30, 80, 95]) {
      const j = await new Bun.Image(p).jpeg({ quality }).bytes(), w = await new Bun.Image(p).webp({ quality }).bytes();
      console.log("jpeg", quality, sum(j), "read", sum(await new Bun.Image(j).png().bytes()));
      console.log("webp", quality, sum(w), "read", sum(await new Bun.Image(w).png().bytes()));
    }
    console.log("progressive", sum(await new Bun.Image(p).jpeg({ progressive: true }).bytes()));
    console.log("lossless", sum(await new Bun.Image(p).webp({ lossless: true }).bytes()));
    for (const filter of ["nearest", "box", "bilinear", "cubic", "mitchell", "lanczos2", "lanczos3"]) console.log(filter, sum(await new Bun.Image(p).resize(37, 53, { filter }).png().bytes()));
    console.log("turned", sum(await new Bun.Image(p).rotate(90).flip().flop().png().bytes()));
    console.log("toned", sum(await new Bun.Image(p).modulate({ brightness: 1.2, saturation: 0.4 }).png().bytes()));
  }
  for (const bad of [Buffer.from("no picture at all"), pictures.noise.subarray(0, 30), Buffer.from("\x89PNG\r\n\x1a\n", "latin1")]) await new Bun.Image(bad).metadata().then(console.log, e => console.log(e.code, e.message));
  await new Bun.Image(pictures.gradient, { maxPixels: 100 }).png().bytes().then(console.log, e => console.log(e.code, e.message));
  try { new Bun.Image(pictures.noise).rotate(45); } catch (e) { console.log(e.name, e.code, e.message); }
  try { new Bun.Image(5); } catch (e) { console.log(e.name, e.code, e.message); }
})();
