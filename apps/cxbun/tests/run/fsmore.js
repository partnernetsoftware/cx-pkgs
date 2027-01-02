// fs.glob, times and owners through an open file, statfs, directories that go by themselves, and questions at an empty stdin
const fs = require("fs"), path = require("path"), d = fs.mkdtempDisposableSync(path.join(require("os").tmpdir(), "fsmore-")), f = path.join(d.path, "a.txt");
const no = g => { try { return g(); } catch (e) { return (e.code ?? e.name) + " " + e.message.split(d.path).join("DIR").replaceAll("DIR\\", "DIR/"); } };
console.log(Object.keys(d).join());
fs.mkdirSync(path.join(d.path, "s/t"), { recursive: true });
for (const n of ["a.txt", "b.js", "s/c.js", "s/t/d.js", "s/.h.js"]) fs.writeFileSync(path.join(d.path, n), "x");
const at = { cwd: d.path }, line = l => l.map(n => n.replaceAll(path.sep, "/")).sort().join(" ");
console.log(line(fs.globSync("**/*.js", at)), "|", line(fs.globSync(["*.txt", "s/*"], at)), "|", line(fs.globSync("**/*.js", { ...at, exclude: ["s/t/**"] })), "|", fs.globSync("**/*.js", { ...at, withFileTypes: true }).map(e => e.name + e.isFile()).sort().join());
console.log(no(() => fs.globSync(1)), "|", no(() => fs.globSync("*", { exclude: "x" })));
for (const v of ["1", 1.5, new Date(5000), "x", NaN, null, {}]) console.log(no(() => { fs.utimesSync(f, v, v); return fs.statSync(f).mtimeMs; }));
const fd = fs.openSync(f, "r+");    // Windows sets no times through a file that is open to read
 fs.futimesSync(fd, 7, 8); console.log(fs.fstatSync(fd).atimeMs, fs.fstatSync(fd).mtimeMs); fs.closeSync(fd);
console.log(no(() => fs.futimesSync(999, 1, 1)), "|", no(() => fs.futimesSync("a", 1, 1)));
const s = fs.statfsSync(d.path), b = fs.statfsSync(d.path, { bigint: true });
console.log(Object.keys(s).join(), s.bsize > 0, s.blocks >= s.bfree, typeof b.bsize, no(() => fs.statfsSync("/none/here")));
console.log(no(() => fs.rmSync(path.join(d.path, "none"))), fs.rmSync(path.join(d.path, "none"), { force: true }));
console.log(fs._toUnixTimestamp("5"), fs._toUnixTimestamp(new Date(9000)), fs._toUnixTimestamp(-1) > 1e9);
(async () => {
  const l = []; for await (const p of fs.promises.glob("s/**", at)) l.push(p);
  console.log(line(l));
  const it = fs.promises.glob(1); console.log(await it.next().catch(e => e.code));
  await new Promise(r => fs.glob("*", at, (e, l) => { console.log(e, line(l)); r(); }));
  await new Promise(r => fs.futimes(fs.openSync(f, "r+"), 3, 4, e => { console.log(e, fs.statSync(f).mtimeMs); r(); }));
  const t = await fs.promises.mkdtempDisposable(path.join(d.path, "q-")); console.log(fs.existsSync(t.path)); await t[Symbol.asyncDispose](); await t.remove(); console.log(fs.existsSync(t.path));
  console.log(await fs.promises.lchmod("a", 1).catch(e => e.code + " " + e.message));
  d[Symbol.dispose](); console.log(fs.existsSync(d.path));
  const r = Bun.spawnSync({ cmd: [process.execPath, "-e", "console.log(JSON.stringify([confirm('a'), confirm(), prompt('n'), prompt('n', 'd'), prompt(), prompt('e'), prompt('end', 1), prompt('over'), alert('x'), alert()]))"], stdin: Buffer.from("y\nno\nb\u00fcb\r\n\n\r\nz\n\n") });
  console.log(r.stdout.toString());
})();
