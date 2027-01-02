// the input of a program: process.stdin as a stream, Bun.stdin.stream(), and descriptors that were closed at the start
const { spawn, spawnSync } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path");
const exe = process.execPath, dir = fs.mkdtempSync(path.join(os.tmpdir(), "stdin-"));
const file = path.join(dir, "in.txt");
fs.writeFileSync(file, "one\ntwo\nthree\n");
const parts = {
  data: `process.stdin.setEncoding("utf8"); let s = ""; process.stdin.on("data", d => s += d).on("end", () => console.log("end", JSON.stringify(s))).on("close", () => console.log("close"))`,
  pipe: `process.stdin.pipe(process.stdout)`,
  iterate: `let n = 0; for await (const b of process.stdin) n += b.length; console.log(n, process.stdin.readableEnded)`,
  read: `let s = ""; process.stdin.on("readable", () => { let b; while ((b = process.stdin.read(3)) !== null) s += "[" + b + "]"; }); process.stdin.on("end", () => console.log(JSON.stringify(s)))`,
  web: `const s = Bun.stdin.stream(); console.log(s === Bun.stdin.stream(), await new Response(s).text())`,
  lines: `for await (const l of console) console.log("line", l)`,
  readline: `const r = require("readline").createInterface({ input: process.stdin }); r.on("line", l => console.log("<" + l + ">")).on("close", () => console.log("closed"))`,
  text: `console.log(JSON.stringify(await Bun.stdin.text()))`,
  sync: `console.log(JSON.stringify(require("fs").readFileSync(0, "utf8")))`,
  unref: `process.stdin.on("data", () => {}); process.stdin.unref?.(); setTimeout(() => console.log("timer"), 5)`,
  what: `const i = process.stdin; console.log(i.fd, i.isTTY, i.readable, i.constructor.name, typeof i.ref, typeof i.setRawMode, i instanceof require("stream").Readable, i.readableFlowing)`,
  pause: `process.stdin.once("data", d => { process.stdin.pause(); console.log(String(d).length > 0); })`,
};
const run = (code, input, later) => new Promise(ok => {
  const c = spawn(exe, ["-e", code], { stdio: [input === "file" ? fs.openSync(file, "r") : input === "null" ? "ignore" : "pipe", "pipe", "pipe"] });
  let out = "";
  c.stdout.on("data", d => { if (!out && later) c.stdin.end("o\nthree\n"); out += d; }); c.stderr.on("data", d => out += d);
  c.on("close", (x, s) => ok(out.trimEnd() + " " + (s ?? x)));
  if (c.stdin) { c.stdin.on("error", () => {}); c.stdin.write("one\ntw"); if (!later) setTimeout(() => c.stdin.end("o\nthree\n"), 30); }
});
for (const k in parts) for (const from of ["pipe", "file", "null"]) console.log(k, from, await run(parts[k], from));
// what a paused program has not taken is there for the next one that reads the descriptor
const two = await run(`process.stdin.once("data", d => { process.stdin.pause(); setImmediate(() => { console.log("paused"); const c = require("child_process").spawn(process.execPath, ["-e", "process.stdin.pipe(process.stdout)"], { stdio: "inherit" }); c.on("close", x => console.log("child", x)); }); })`, "pipe", true);
console.log(two);
fs.rmSync(dir, { recursive: true });
