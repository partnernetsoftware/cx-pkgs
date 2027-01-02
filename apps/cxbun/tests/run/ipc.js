// messages between a program and its child, by Bun.spawn and by fork()
const cp = require("child_process"), me = import.meta.path, role = process.argv[2];
const value = () => ({ t: "text \u4e2d", n: [1, null, { x: -0.5 }], u: undefined }), rich = () => ({ m: new Map([[1, new Set(["a"])]]), d: new Date(5), b: Buffer.from("hi"), big: 5n });
if (role === "echo") {
  process.on("message", (m, h) => { if (m === "bye") { process.send("going", e => { console.log("sent", e); process.disconnect(); }); return; } process.send({ echo: m }); });
  process.on("disconnect", () => console.log("child: disconnect", process.connected));
  process.send("ready");
} else if (role === "rules") {
  for (const a of [[], [Symbol("s")], [5n], [1, {}], [1, undefined, 5]]) try { process.send(...a); } catch (e) { console.log(e.name, e.code, e.message); }
  process.on("error", e => console.log("error", e.code));
  process.disconnect();
  console.log(process.connected, process.send(1)); process.disconnect();
  process.send(2, e => console.log("callback", e.code));
} else if (role === "burst") {
  for (let i = 0; i < 200; i++) process.send([i, "x".repeat(i * 50)]);
} else if (role === "takes") {
  process.on("message", (m, h) => { h.on("connection", c => { c.end("by the child"); h.close(); process.disconnect(); }); process.send("has it"); });
} else {
  for (const serialization of ["json", "advanced"]) {
    console.log("--", serialization);
    const end = Promise.withResolvers(), got = [];
    const p = Bun.spawn([process.execPath, me, "echo"], { stdout: "inherit", serialization, ipc(m, q) { got.push(m); console.log("parent:", m, q === p); if (m === "ready") p.send(value()); else if (got.length === 2) p.send(serialization === "json" ? [1, "two"] : rich()); else if (got.length === 3) p.send("bye"); }, onDisconnect: () => { console.log("parent: disconnect", p.connected); end.resolve(); } });
    console.log(p.connected);
    await end.promise; await p.exited;
    try { p.send(1); } catch (e) { console.log(e.name, e.message); }
  }
  await new Promise(ok => cp.fork(me, ["rules"]).on("close", (...a) => { console.log("close", a); ok(); }));
  { let n = 0, right = true; const f = cp.fork(me, ["burst"]); f.on("message", m => { right &&= m[0] === n && m[1].length === n * 50; n++; }); await new Promise(ok => f.on("close", ok)); console.log("burst", n, right); }
  { const f = cp.fork(me, ["echo"], { serialization: "advanced" }); f.on("message", m => { console.log("fork:", m); if (m === "ready") f.send(rich()); else f.disconnect(); }); await new Promise(ok => f.on("close", (...a) => { console.log("close", a, f.connected); ok(); })); }
  // the child takes a server over and answers who connects
  const s = require("net").createServer().listen(0, "127.0.0.1", () => {
    const port = s.address().port, f = cp.fork(me, ["takes"]);
    f.send("a server", s, e => { console.log("taken", e); s.close(); });
    f.on("message", m => { console.log(m); require("net").connect(port, "127.0.0.1").on("data", d => console.log(String(d))).on("close", () => console.log("closed")); });
    f.on("close", c => console.log("close", c));
  });
}
