// Bun.udpSocket and node:dgram on this machine alone
const no = g => { try { return g(); } catch (e) { return [e.name, e.code, e.syscall, e.message].join(" "); } };
const next = () => { let f; const p = new Promise(r => { f = r; }); return [p, f]; };
(async () => {
  let [got, hear] = next();
  const a = await Bun.udpSocket({ hostname: "127.0.0.1", socket: { data(s, d, p, h, f) { hear([s === a, Buffer.isBuffer(d), String(d), p === b.port, h, JSON.stringify(f)].join()); } } });
  const b = await Bun.udpSocket({ hostname: "127.0.0.1", binaryType: "uint8array", socket: { data(s, d) { hear([s === b, d.constructor.name, d.length].join()); } } });
  console.log(Object.prototype.toString.call(a), a.hostname, a.address.address, a.address.family, a.address.port === a.port, a.remoteAddress, a.binaryType, b.binaryType, a.closed);
  console.log(b.send("h\u00e9", a.port, "127.0.0.1"), await got);
  [got, hear] = next(); console.log(a.send(new Uint8Array(0), b.port, "127.1"), await got);
  [got, hear] = next(); const all = []; const c = await Bun.udpSocket({ hostname: "127.0.0.1", connect: { hostname: "127.0.0.1", port: a.port }, socket: { data(s, d) { all.push(String(d)); if (all.length === 3) hear(all.join()); } } });
  console.log(c.remoteAddress.port === a.port, no(() => c.send("x", 1, "127.0.0.1")));
  console.log(a.sendMany(["1", c.port, "127.0.0.1", Buffer.from("2"), c.port, "127.0.0.1", "3", c.port, "127.0.0.1"]), await got);
  for (const f of [() => a.send("a", 1), () => a.send("a", 0, "127.0.0.1"), () => a.send(5, 9, "127.0.0.1"), () => a.sendMany(["a"]), () => a.setTTL(300), () => a.setTTL(9), () => a.setBroadcast(true), () => a.setMulticastInterface("x"), () => a.addMembership("x"), () => a.addMembership("224.0.0.114", "::1"), () => a.setMulticastTTL(3), () => a.setMulticastLoopback(false), () => a.send(Buffer.alloc(70000), 9, "127.0.0.1")]) console.log(no(f));
  console.log(no(() => Bun.udpSocket()), "|", no(() => Bun.udpSocket({ port: -1 })), "|", no(() => Bun.udpSocket({ hostname: "8.8.8.8" })), "|", no(() => Bun.udpSocket({ hostname: "127.0.0.1", port: a.port })).replace(a.port, "P"));
  const p = a.port; a.close(); a.close(); b.close(); c.close();
  console.log(a.closed, a.port === p, no(() => a.send("a", 1, "1.1.1.1")), "|", no(() => a.setBroadcast(1)));

  const dgram = require("dgram"), s = dgram.createSocket("udp4"), t = dgram.createSocket({ type: "udp4", reuseAddr: true });
  s.on("message", (m, r) => { console.log(String(m), r.address, r.family, r.size, r.port === t.address().port); s.send("back", r.port, r.address); });
  s.bind(0, "127.0.0.1", () => {
    t.connect(s.address().port, "127.0.0.1", () => { console.log(t.remoteAddress().port === s.address().port, no(() => t.connect(1))); t.send(["he", Buffer.from("llo")], (e, n) => console.log(e, n)); });
    t.on("message", m => { console.log(String(m)); t.disconnect(); t.close(() => console.log("t")); s.close(() => console.log("s", no(() => s.address()))); });
  });
})();
