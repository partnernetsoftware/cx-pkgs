const out = []; const log = (...a) => out.push(a.map(x => typeof x === "string" ? x : JSON.stringify(x instanceof Error ? x.name + ": " + x.message + (x.code ? " " + x.code : "") : x)).join(" "));
const T = async (n, f) => { try { log(n, await f()); } catch (e) { log(n, "!", e); } };
await T("h1", () => { const h = new Headers({ "Content-Type": "a", "X-B": " q " }); h.append("x-b", "r"); h.append("Set-Cookie", "a=1"); h.append("set-cookie", "b=2"); return [[...h], h.get("X-b"), h.getSetCookie(), h.get("set-cookie"), h.count, h.toJSON()]; });
await T("h2", () => new Headers({ "a b": "1" })); await T("h3", () => new Headers({ "a": "1\n2\n" })); await T("h4", () => new Headers([["a"]])); await T("h5", () => new Headers(5)); await T("h6", () => [...new Headers([["b", "1"], ["a", "2"]]).keys()]);
await T("h7", () => { const h = new Headers; h.set("a", "é"); return h.get("a"); }); await T("h8", () => new Headers().get()); await T("h9", () => new Headers({ a: "\u0100" }));
await T("r1", async () => { const r = new Response("hi", { status: 201, statusText: "Yes", headers: { a: "b" } }); return [r.status, r.ok, r.statusText, r.type, r.url, r.redirected, r.bodyUsed, [...r.headers], await r.text(), r.bodyUsed]; });
await T("r2", async () => { const r = new Response("x"); await r.text(); return r.text(); }); await T("r3", async () => [...Response.json({ a: 1 }, { status: 202 }).headers]); await T("r4", () => { const r = Response.redirect("http://a.com/", 307); return [r.status, [...r.headers]]; }); await T("r5", () => { const r = Response.error(); return [r.type, r.status]; });
await T("r6", () => new Response("", { status: 1000 })); await T("r7", () => new Response("x", { status: 204 })); await T("r8", async () => { const a = new Response("abc"); const b = a.clone(); return [await a.text(), await b.text()]; });
await T("r9", async () => [[...new Uint8Array(await new Response(new Uint8Array([1, 2])).arrayBuffer())], [...(await new Response("ab").bytes())], (await new Response("ab").blob()).size]);
await T("r10", async () => [new Response(new URLSearchParams("a=1")).headers.get("content-type"), new Response(new Blob(["x"], { type: "text/x" })).headers.get("content-type"), new Response("s").headers.get("content-type"), new Response(null).body, await new Response(undefined).text()]);
await T("r11", async () => { const r = new Response("streamed"); return [r.body instanceof ReadableStream, await r.body.getReader().read().then(x => new TextDecoder().decode(x.value)), r.bodyUsed]; });
await T("r12", () => new Response("bad json").json()); await T("r13", () => new Response("").json());
await T("q1", () => { const q = new Request("http://a.com/x?y#z", { method: "post", body: "b", headers: { c: "d" } }); return [q.method, q.url, q.headers.get("content-type"), q.cache, q.mode, q.credentials, q.redirect, q.referrer, q.integrity, q.keepalive, q.destination]; });
await T("q2", () => new Request("http://a.com", { body: "x" })); await T("q3", () => new Request("foo")); await T("q4", () => new Request("http://a.com", { method: "b d" })); await T("q5", async () => { const q = new Request("http://a.com", { method: "PUT", body: "1" }); const r = new Request(q, { headers: { z: "1" } }); return [r.method, await r.text(), q.bodyUsed]; }); await T("q6", () => new Request({ url: "http://b.com/", method: "PATCH" }).method); await T("q7", () => new Request("http://a.com").signal.aborted);
await T("f1", () => { const f = new FormData; f.append("a", "1"); f.append("a", 2); f.set("b", new Blob(["x"])); f.append("c", new File(["y"], "n.txt")); return [[...f].map(([k, v]) => [k, typeof v === "string" ? v : [v.name, v.size, v.type]]), f.getAll("a"), f.has("z"), f.get("z"), f.length]; });
await T("f2", async () => { const f = new FormData; f.append("a", "1"); f.append("f", new File(["y\r\n"], "n\".txt", { type: "text/plain" })); const r = new Response(f); const ct = r.headers.get("content-type"); const b = ct.split("boundary=")[1].replaceAll('"', ""); const t = await r.text(); return [ct.slice(0, 30), t.replaceAll(b, "BB")]; });
await T("f3", async () => { const f = new FormData; f.append("a", "1"); f.append("f", new File(["y\r\n"], "n.txt", { type: "text/plain" })); const g = await new Response(f).formData(); return [g.get("a"), g.get("f").name, g.get("f").type, await g.get("f").text()]; });
await T("f4", async () => { const g = await new Response("a=1&b=%20+x", { headers: { "content-type": "application/x-www-form-urlencoded" } }).formData(); return [...g]; }); await T("f5", () => new Response("x").formData());
await T("b1", async () => { const b = new Blob(["hello"]); return [await b.stream().text(), await b.slice(1, 3).text(), (await b.arrayBuffer()).byteLength]; });
await T("ut", async () => { const r = new Response(new ReadableStream({ start(c) { c.enqueue("a"); c.close(); } })); return r.text(); }); await T("ig", async () => { const r = new Response((async function* () { yield "a"; yield "b"; })()); return r.text(); });
console.log(out.join("\n"));
console.log(new Headers({ a: "b", c: "d" }), new Headers); console.log(new Response("hi")); console.log(new Response(null, { status: 404, headers: { a: "b" } })); console.log(new Request("http://a.com", { method: "POST", body: "x" })); const fd = new FormData; fd.append("a", "1"); console.log(fd);
{ // where a redirect goes
const T = (...a) => { try { const r = Response.redirect(...a); console.log(JSON.stringify(a), r.status, r.headers.get("location"), [...r.headers].length); } catch (e) { console.log(JSON.stringify(a), e.name, e.code, e.message); } };
for (const s of [301, 302, 200, 400, 42, 0, 99, 1000, "307", "9999", "404", "", true, false, null, undefined, {}, { status: 200 }, { status: 99 }, { status: "308" }, { status: "x" }, { status: null }, { status: 404 }, { status: 700 }, 307.5, NaN, 1n, [], () => {}]) { try { JSON.stringify(s) } catch { } const r = (() => { try { return Response.redirect("http://x/", s).status; } catch (e) { return e.name + " " + e.code + " " + e.message; } })(); console.log(typeof s, String(s?.status ?? s), r); }
T(); T("a b"); T("/é"); T("//x/a b"); T("mailto:a b"); T("x:y z"); T(new URL("http://b/é")); T(5); T(null); T("http://"); T("http://x/", { headers: { location: "q", a: "b" } }); T("/€"); T("\n"); T("HTTP://x"); T(" http://x/a "); T("data:,a b"); T({ toString() { return "http://k"; } });
}
{ // sizes, and bodies as they are printed
for (const n of [1,999,1000,1005,1010,1020,1049,1050,1100,1500,9990,10000,10400,12345,99999,123456,999999,1e6,1234567,2e6,1500000]) console.log(n, Bun.inspect(new Response(new Uint8Array(n))).split("\n")[0], Bun.inspect(new Blob([new Uint8Array(n)])), Bun.inspect(new Response("x".repeat(n))).split("\n").at(-2));
console.log(Bun.inspect(new Response(Bun.file(import.meta.path))).replace(/\(.*\)/g, "()").replace(/FileRef.*/, "FileRef")); console.log(Bun.inspect(new Response(new Blob(["abc"], { type: "text/plain" })))); console.log(Bun.inspect(new Response("abc"))); console.log(Bun.inspect(new Response(new Uint8Array(3))));
}
{ // a connection that ends while nobody reads
const net = require("net"), { once } = require("events");
const socks = []; const s = net.createServer(k => { socks.push(k); k.resume(); k.on("error", () => {}); k.write("HTTP/1.1 200 OK\r\nContent-Length: 100\r\n\r\npartial"); });
s.listen(0, "127.0.0.1"); await once(s, "listening");
const res = await fetch(`http://127.0.0.1:${s.address().port}/`);
console.log(Bun.inspect(res).replace(/:\d{4,5}/, ""));
const b = res.body; console.log(Bun.inspect(res).replace(/:\d{4,5}/, "")); for (const k of socks) k.end(); await Bun.sleep(100);
console.log(Bun.inspect(res).replace(/:\d{4,5}/, "")); try { console.log(await b.getReader().read()); } catch (e) { console.log(e.name, e.code, e.message); } console.log(res.bodyUsed); s.close();
const r2 = new Response(new ReadableStream({ start(c) { c.error(new Error("x")); } })); console.log(Bun.inspect(r2)); const r3 = new Response("abc"); r3.body; console.log(Bun.inspect(r3)); await r3.text(); console.log(Bun.inspect(r3));
}
