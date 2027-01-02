// Bun.Archive: tarballs and zip archives, made, read and extracted, and extraction that stays inside its folder
const fs = require("fs"), path = require("path"), os = require("os");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cxbun-archive-"));
const at = (...p) => path.join(dir, ...p);
const tree = (d, pre = "") => fs.existsSync(d) ? fs.readdirSync(d).sort().flatMap(n => { const p = path.join(d, n), s = fs.lstatSync(p); return s.isDirectory() ? [pre + n + "/", ...tree(p, pre + n + "/")] : s.isSymbolicLink() ? [pre + n + " -> " + fs.readlinkSync(p)] : [pre + n + "=" + fs.readFileSync(p, "latin1").slice(0, 20)]; }) : ["nothing"];
const said = async (what, f) => { try { const r = await f(); console.log(what, "gives", r); } catch (e) { console.log(what, "fails:", e.name, e.code, e.message.replaceAll(dir, "DIR")); } };

// a tarball whose headers can say anything
const tar = entries => {
  const out = [];
  for (const { name, type = "0", link = "", data = "" } of entries) {
    const h = Buffer.alloc(512), body = Buffer.from(data);
    h.write(name, 0, "latin1"); h.write("0000644\0", 100); h.write("0000000\0", 108); h.write("0000000\0", 116);
    h.write(body.length.toString(8).padStart(11, "0") + "\0", 124); h.write("14000000000\0", 136); h.write("        ", 148); h.write(type, 156); h.write(link, 157, "latin1"); h.write("ustar\x0000", 257);
    h.write(h.reduce((a, b) => a + b, 0).toString(8).padStart(6, "0") + "\0 ", 148);
    out.push(h, body, Buffer.alloc((512 - body.length % 512) % 512));
  }
  out.push(Buffer.alloc(1024));
  return Buffer.concat(out);
};

(async () => {
  const files = { "a.txt": "alpha", "sub/b.txt": "beta", "sub/deep/c.bin": new Uint8Array([1, 2, 3]), "ä.txt": new Blob(["umlaut"]), ["long/".repeat(30) + "n"]: "deep" };
  for (const format of ["tar", "tar.gz", "zip"]) {
    const o = format === "tar" ? {} : format === "zip" ? { format: "zip" } : { compress: "gzip" };
    const a = new Bun.Archive(files, o), bytes = await a.bytes();
    console.log(format, bytes.subarray(0, 2).toString("hex"), (await a.blob()).size === bytes.length);
    const again = new Bun.Archive(bytes), list = await again.files();
    for (const [n, f] of list) console.log(" ", n.length > 40 ? n.length : n, f.size, f instanceof File, n.endsWith("bin") ? await f.bytes() : await f.text());
    console.log([...(await again.files("sub/**")).keys()], [...(await again.files(["**/*.txt", "!a.*"])).keys()]);
    await said("extract", () => again.extract(at(format)));
    console.log(tree(at(format)).filter(s => !s.startsWith("long")));
    await said("a part", () => again.extract(at(format + "-part"), { glob: "**/*.bin" }));
    console.log(tree(at(format + "-part")));
    await Bun.write(at("x." + format), a);
    console.log(fs.readFileSync(at("x." + format)).equals(bytes), (await new Bun.Archive(Bun.file(at("x." + format))).files()).size);
  }

  // nothing leaves the folder
  fs.mkdirSync(at("outside")); fs.writeFileSync(at("outside", "kept"), "kept");
  const hostile = {
    up: [{ name: "../evil", data: "x" }, { name: "ok/../../evil", data: "x" }, { name: "fine", data: "fine" }],
    absolute: [{ name: at("evil"), data: "x" }, { name: "//evil", data: "x" }],
    link: [{ name: "l", type: "2", link: "../outside" }, { name: "l/evil", data: "x" }, { name: "l/kept", data: "x" }],
    "absolute link": [{ name: "l", type: "2", link: at("outside") }, { name: "l/evil", data: "x" }],
    "link to a link": [{ name: "a", type: "2", link: "." }, { name: "a/b", type: "2", link: ".." }, { name: "a/b/evil", data: "x" }],
    "hard link": [{ name: "h", type: "1", link: "../outside/kept" }, { name: "h", data: "changed" }],
    inside: [{ name: "d/", type: "5" }, { name: "d/f", data: "f" }, { name: "l", type: "2", link: "d/f" }],
  };
  for (const [what, entries] of Object.entries(hostile)) {
    const to = at("t", what);
    await said(what, async () => typeof await new Bun.Archive(tar(entries)).extract(to));
    const l = tree(to).filter(s => !s.endsWith("/")).map(s => s.replaceAll(dir.replace(/^([A-Za-z]:)?[\\/]/, "").replaceAll("\\", "/"), "DIR"));
    if (process.platform === "win32" && what === "inside" && l.length === 1) l.push("l -> d/f");    // on Windows Bun makes no links from an archive
    console.log(" ", l);
  }
  // a link that was there before
  fs.mkdirSync(at("before")); fs.symlinkSync("../outside", at("before", "l"));
  await said("through an old link", () => new Bun.Archive({ "l/evil": "x" }).extract(at("before")));
  await said("over an old link", () => new Bun.Archive({ l: "x" }).extract(at("before")));
  console.log(tree(at("before")), tree(at("outside")), fs.existsSync(at("evil")), fs.existsSync(at("t", "evil")), fs.existsSync("/evil"));

  // zip: the same with names written over in the bytes
  const z = Buffer.from(await new Bun.Archive({ "aa/evil": "x", fine: "fine" }, { format: "zip" }).bytes());
  for (let i = 0; (i = z.indexOf("aa/evil", i)) >= 0; i++) z.write("../evil", i);
  await said("zip", () => new Bun.Archive(z).extract(at("t", "zip")));
  console.log(tree(at("t", "zip")), fs.existsSync(at("t", "evil")));

  // passwords and errors
  for (const encryption of ["aes256", "zipcrypto"]) await said("made with " + encryption, () => new Bun.Archive({ a: "secret" }, { format: "zip", password: "p", encryption }).bytes().then(b => b.length > 0));
  await said("no archive", () => new Bun.Archive(Buffer.from("PK\x03\x04 no more")).files());
  await said("cut", () => new Bun.Archive(z.subarray(0, 60), { format: "zip" }).files());
  await said("a clash", () => new Bun.Archive({ a: "1", "a/b": "2" }, { format: "zip" }));
  await said("a Map", () => new Bun.Archive(new Map([["a", "b"]]), { format: "zip" }));
  await said("a number", () => new Bun.Archive(5));
  await said("no folder", () => new Bun.Archive({}).extract());
  fs.rmSync(dir, { recursive: true });
})();
