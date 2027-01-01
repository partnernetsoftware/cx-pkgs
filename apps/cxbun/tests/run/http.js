// The HTTP parser: whole and split messages, both kinds, three leniencies. The expected text was printed by Bun 1.5.0.
const { HTTPParser:P } = process.binding("http_parser");
const run=(type,parts,len)=>{const p=new P();p.initialize(type,{},0,len);const log=[];for(const k of [0,1,2,3,4])p[k]=(...a)=>{log.push([k,...a.map(x=>Buffer.isBuffer(x)?x.toString('latin1'):x)])};
 for(const t of parts){const r=p.execute(Buffer.from(t,'latin1'));log.push(r instanceof Error?[r.code,r.reason,r.bytesParsed]:r)} const f=p.finish();log.push(f&&f.code);return JSON.stringify(log)};
const T=["GET /a?b#c HTTP/1.1\r\nHost: x\r\nA:  b \t\r\n\r\n","POST / HTTP/1.1\r\nTransfer-Encoding: gzip, chunked\r\n\r\n3;a=\"b\\\"c\"\r\nabc\r\n0\r\nT: z\r\n\r\nGET http://u@h:1/p HTTP/1.0\r\nConnection: keep-alive, foo\r\n\r\n","HTTP/1.1 200 \xe9k\r\nContent-Length: 3\r\nConnection: close\r\n\r\nabcd","HTTP/1.1 200\r\nTransfer-Encoding: chunked\r\n\r\nA\r\n0123456789\r\n0\r\n\r\n","CONNECT h:1 HTTP/1.1\r\n\r\nxx","GET /a b HTTP/1.1\r\n\r\n","GET / HTTP/1.1\nA: b\n\n","PUT / HTTP/1.1\r\nContent-Length: 1\r\nTransfer-Encoding: chunked\r\n\r\n","GET / HTTP/1.1\r\nA: b\r\n c\r\n\r\n","M-SEARCH * HTTP/1.1\r\n\r\n","HTTP/1.1 101 S\r\nUpgrade: w\r\nConnection: Upgrade\r\n\r\n\x01\x02"];
for(const t of T)for(const type of [1,2])for(const len of [0,1023]){const whole=run(type,[t],len);console.log(whole);for(const n of [1,7]){const s=[];for(let i=0;i<t.length;i+=n)s.push(t.slice(i,i+n));console.log(run(type,s,len))}}
{ const p = new P(), b = Buffer.from("PUT / HTTP/1.1\r\nContent-Length: 2\r\n\r\nab"); p.initialize(1, {}); p[2] = () => { b.buffer.transfer?.(); }; p[3] = x => console.log(String(x)); console.log(p.execute(b), p.getCurrentBuffer().length); }
const http = require("http"), net = require("net");
const s = net.createServer(c => c.once("data", d => { console.log(String(d).split("\r\n")[0]); c.end("HTTP/1.1 200 OK\r\nX-A: b\r\nTransfer-Encoding: chunked\r\n\r\n5\r\nhello\r\n0\r\n\r\n"); })).listen(0, "127.0.0.1", () => {
  http.get({ port: s.address().port, host: "127.0.0.1", path: "/x" }, r => { console.log(r.statusCode, r.headers["x-a"]); r.setEncoding("utf8"); r.on("data", d => console.log(d)); r.on("end", () => { console.log("end"); s.close(); }); });
});

// the library is made once, whatever asks for it first
{
  const net = require("net");
  process.binding("constants");
  Buffer.from("a").toString("latin1");
  const http = require("http"), s = http.createServer((q, r) => { let b = ""; q.on("data", d => b += d); q.on("end", () => r.end(q.method + q.url + b)); });
  s.on("close", () => console.log("server closed"));
  s.listen(0, "127.0.0.1", () => http.request({ port: s.address().port, method: "POST", path: "/p" }, r => { let b = ""; r.on("data", d => b += d); r.on("end", () => { console.log(r.statusCode, b, r.headers["content-length"], s.address().family); s.close(); }); }).end("body"));
}
// what node:events counts on an EventTarget, and process being the one that every part knows
{
  const { getEventListeners, listenerCount } = require("events"), t = new EventTarget(), s = new AbortController().signal;
  t.addEventListener("x", () => {}); s.addEventListener("abort", () => {});
  console.log(getEventListeners(t, "x").length, listenerCount(t, "x"), listenerCount(t, "y"), listenerCount(s, "abort"), process === globalThis.process, process instanceof require("events"));
  console.log(new URL("http://a%60b{}\"c.d/").hostname);
}
