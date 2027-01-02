// What Bun.serve writes: slices of files, statuses without a body, HEAD, answers that are not fit to send, errors.
const net = require("net"), fs = require("fs"), dir = fs.mkdtempSync(require("os").tmpdir() + "/framing-"), path = dir + "/f.txt";
fs.writeFileSync(path, "0123456789abcdefghij");
const F = () => Bun.file(path), S = () => new ReadableStream({ start(c) { c.enqueue("ab"); c.close(); } });
const none = (status, headers) => () => new Response(null, { status, headers });
const cases = {
  slice: () => new Response(F().slice(2, 5)), open: () => new Response(F().slice(2)), whole: () => new Response(F().slice(0, 20)), empty: () => new Response(F().slice(3, 3)),
  beyond: () => new Response(F().slice(30, 40)), bad: () => new Response(F().slice(10, NaN)), end: () => new Response(F().slice(-5, -2)), named: () => new Response(F().slice(2, 5), { headers: { "content-range": "bytes 2-5/20" } }),
  file: () => new Response(F()), file205: () => new Response(F(), { status: 205 }), missing: () => new Response(Bun.file(dir + "/no")), length: () => new Response(F(), { headers: { "content-length": "5" } }),
  null200: none(200), null204: none(204), null205: none(205), null304: none(304), l304: none(304, { "content-length": "1234" }), l204: none(204, { "content-length": "12" }), l200: none(200, { "content-length": "12" }), te200: none(200, { "transfer-encoding": "chunked" }),
  s306: () => new Response("x", { status: 306 }), stream304: () => new Response(S(), { status: 304 }), stream205: () => new Response(S(), { status: 205 }),
  error: () => Response.error(), thrown: () => { throw new Error("q"); }, late: async () => { throw new Error("q"); }, fails: () => new Response(new ReadableStream({ pull() { throw new Error("p"); } })),
  used: async () => { const r = new Response("a"); await r.text(); return r; }, locked: () => { const r = new Response(S()); r.body.getReader(); return r; }, text: () => "x",
};
for (const handler of [false, true]) {
  const srv = Bun.serve({
    port: 0, development: false, fetch(q) { const f = cases[q.url.split("/").pop()]; return f ? f() : new Response(q.url); },
    ...(handler ? { error(e) { return new Response([e.name, e.message.replace(dir, ""), e.code].join("|"), { status: 500 }); } } : {}),
    routes: { "/r/205": new Response("x", { status: 205 }), "/r/304": new Response(null, { status: 304, headers: { "content-length": "12" } }), "/r/file": new Response(F()), "/r/slice": new Response(F().slice(2, 5)) },
  });
  const ask = (m, p, extra = "", host = "a") => new Promise(res => {
    let o = "", end = "kept", t;
    const s = net.connect(srv.port, "127.0.0.1", () => s.write(m + " " + p + " HTTP/1.1\r\nHost: " + host + "\r\n" + extra + "\r\n"));
    const leave = () => { end = "kept"; s.destroy(); };
    s.on("data", d => { o += d.toString("latin1"); clearTimeout(t); t = setTimeout(leave, 25); });
    s.on("end", () => { end = "ended"; }); s.on("error", () => { end = "reset"; });
    s.on("close", () => { clearTimeout(t); res("## " + [handler, m, p, extra.trim()].join(" ") + "\n" + o.replace(/Date: .*\r\n/, "").replace(/(etag|last-modified): .*\r\n/i, "$1\r\n").replaceAll("\r", "") + "<" + (o || end !== "ended" ? o ? "" : "reset" : "reset") + ">"); });
  });
  const all = [];
  for (const k in cases) if (!handler || /error|thrown|late|missing|fails|used|locked/.test(k)) for (const m of ["GET", "HEAD"]) all.push([m, "/" + k]);
  if (!handler) {
    for (const k of ["205", "304", "file", "slice"]) for (const m of ["GET", "HEAD"]) all.push([m, "/r/" + k]);
    for (const k of ["file", "slice"]) for (const r of ["1-2", "-3", "50-"]) all.push(["GET", "/" + k, "Range: bytes=" + r + "\r\n"]);
    all.push(["CONNECT", "/null200"], ["GET", "/r/file", "If-Modified-Since: Sat, 02 Jan 2100 00:00:00 GMT\r\n"], ["GET", "/host", "", "a/b"], ["GET", "/host", "", "a"]);
  }
  for (const a of all) console.log(await ask(...a));
  const url = (await srv.fetch("/host")).url;
  console.log(url.replace(/:\d+\//, "/"), (await srv.fetch(new Request(url, { method: "LIST" }))).status);
  srv.stop(true);
}
try { Bun.serve({ port: 0, routes: { "/": Response.error() } }); } catch (e) { console.log(e.name, e.code, e.message); }
for (const m of ["LIST", "list", "get", "a b"]) console.log(new Request("http://a", { method: m }).method);
for (const a of [[2, 5], [30, 40], [10, NaN], [NaN, 5], [5, 2], [-3, -1]]) { const f = F().slice(...a); console.log(f.size, await f.text(), f.slice(1, 100).size, await f.slice(1, 100).text()); }
fs.rmSync(dir, { recursive: true });
process.exit(0);
