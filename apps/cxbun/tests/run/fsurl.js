// an empty name, a URL of another implementation, kinds of names in a walk, and the type of a blob that came from a stream
const fs = require("fs"), path = require("path"), d = fs.mkdtempSync(path.join(require("os").tmpdir(), "fsurl-"));
const no = g => { try { return g(); } catch (e) { return e.code + " " + e.syscall; } };
console.log(no(() => fs.rmSync("")), no(() => fs.rmSync("", { force: true, recursive: true })));
fs.mkdirSync(path.join(d, "a/b"), { recursive: true }); fs.writeFileSync(path.join(d, "a/f"), "text"); fs.symlinkSync("f", path.join(d, "a/l"));
console.log(fs.readdirSync(d, { recursive: true }).map(n => n.replaceAll(path.sep, "/")).sort().join(), fs.readdirSync(d, { recursive: true, withFileTypes: true }).map(e => e.name + e.isFile() + e.isDirectory() + e.isSymbolicLink()).sort().join());
const { href, protocol, hostname, pathname } = Bun.pathToFileURL(path.join(d, "a/f"));
fs.cpSync({ href, protocol, hostname, pathname }, path.join(d, "c"));
const host = no(() => require("url").fileURLToPath({ href: "file://h/a", protocol, hostname: "h", pathname: "/a" }));    // Windows makes \\h\a of it, the others refuse a host
console.log(fs.readFileSync(path.join(d, "c"), "utf8"), no(() => fs.cpSync({ href, protocol, hostname, pathname: 1 }, "x")), no(() => fs.statSync({ href, protocol, hostname, pathname })), host === "\\\\h\\a" && path.sep === "\\" ? "ERR_INVALID_FILE_URL_HOST undefined" : host);
fs.rmSync(d, { recursive: true });
(async () => {
  const s = () => new ReadableStream({ start(c) { c.enqueue(new Uint8Array(1)); c.close(); } });
  const l = [new Response(s()), new Response(s()).clone(), new Response(new Uint8Array(1)), new Response("a"), new Response(s(), { headers: { "content-type": "image/png" } })];
  console.log(JSON.stringify(await Promise.all(l.map(async r => (await r.blob()).type))));
})();
