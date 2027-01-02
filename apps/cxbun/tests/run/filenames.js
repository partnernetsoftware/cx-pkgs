const fs = require("fs"), path = require("path"); const d = fs.mkdtempSync(require("os").tmpdir() + "/w120cc-");
const n = Buffer.concat([Buffer.from(d + "/"), Buffer.from([0x63, 0xe9, 0xff, 0x61, 0xed, 0xa0, 0x80])]);
fs.writeFileSync(n, "raw"); fs.writeFileSync(d + "/caf\u00e9\u{1F600}", "u"); fs.writeFileSync(d + "/x\ud800", "l");
for (const e of ["buffer", "utf8", "latin1", "hex", undefined]) console.log(e, fs.readdirSync(d, e).map(x => typeof x === "string" ? JSON.stringify(x) : x.toString("hex")).sort().join(" "));
console.log(fs.readFileSync(n, "utf8"), fs.statSync(n).size, fs.existsSync(n)); fs.symlinkSync(n, d + "/ln"); console.log(fs.readlinkSync(d + "/ln", "buffer").subarray(d.length).toString("hex"), JSON.stringify(fs.readlinkSync(d + "/ln").slice(d.length)), fs.realpathSync(d + "/ln", "buffer").subarray(d.length).toString("hex"));
console.log(fs.readdirSync(d, { withFileTypes: true }).map(x => JSON.stringify(x.name) + x.isFile()).sort().join(" "));
try { fs.openSync(Buffer.concat([n, Buffer.from("zz")])); } catch (e) { console.log(JSON.stringify(e.message.replaceAll(d, "")), JSON.stringify(e.path.replaceAll(d, ""))); }
console.log(path.join("a\ud800", "b") === "a\ufffd/b", JSON.stringify(path.basename("x/a\udc90")));
fs.renameSync(n, d + "/new"); fs.writeFileSync(n, "2"); fs.rmSync(d, { recursive: true }); console.log(fs.existsSync(d));
// what a file is: numbers and big integers, holes, permissions through a descriptor, the mask
{
  const d = fs.mkdtempSync(require("os").tmpdir() + "/w120cc-"), f = d + "/a"; fs.writeFileSync(f, "abc"); fs.utimesSync(f, 1, 2.5);
  const s = fs.statSync(f), b = fs.statSync(f, { bigint: true });
  console.log(Object.keys(b).map(k => k + ":" + typeof b[k]).join(" "), b.isFile(), b.size, b.mtimeMs, b.mtimeNs, b.mtime.toISOString(), b instanceof fs.Stats, s instanceof fs.Stats);
  console.log(Object.keys(s).join(" "), s.mtimeMs, s.isDirectory(), Object.keys(s).includes("mtime"), s.mtime.toISOString(), Object.keys(s).includes("mtime"));
  const fd = fs.openSync(f, "r+"); fs.writeSync(fd, new Uint8Array(10), 0, 10, 50000000); fs.fchmodSync(fd, 0o741); fs.closeSync(fd);
  console.log(fs.statSync(f).size, fs.statSync(f).blocks < 1000, (fs.statSync(f).mode & 0o777).toString(8));
  const was = process.umask(0o027); fs.writeFileSync(d + "/m", "", { mode: 0o777 }); console.log((fs.statSync(d + "/m").mode & 0o777).toString(8), process.umask("22"), process.umask(was));
  for (const m of [-1, "9", 1.5, null]) try { process.umask(m); } catch (e) { console.log(e.code, e.message); }
  fs.rmSync(d, { recursive: true });
  console.log(typeof process.hrtime.bigint()); try { process.hrtime([1]); } catch (e) { console.log(e.code, e.message); }
}
