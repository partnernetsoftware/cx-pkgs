// node:child_process
const cp = require("child_process"), once = (c, n) => new Promise(ok => c.on(n, (...a) => ok(a)));
{ const l = [], c = cp.spawn("sh", ["-c", "echo out; echo err >&2; exit 3"]); let o = "", e = ""; c.stdout.on("data", d => o += d); c.stderr.on("data", d => e += d); for (const n of ["spawn", "exit", "close"]) c.on(n, (...a) => l.push([n, ...a])); await once(c, "close"); console.log(l, o, e); }
{ const c = cp.spawn("cat"); let o = ""; c.stdout.setEncoding("utf8").on("data", d => o += d); c.stdin.write("hello "); c.stdin.end("world"); await once(c, "close"); console.log(o, c.exitCode, c.killed); }
{ const c = cp.spawn("sleep", ["30"]); console.log(c.kill("SIGTERM"), c.killed, await once(c, "exit"), c.signalCode); }
await new Promise(ok => cp.exec("echo hi; exit 2", (e, o, s) => { console.log(e.message, e.code, o, s); ok(); }));
await new Promise(ok => cp.execFile("nonexist", [], e => { console.log(e.message, e.code, e.syscall, e.path, e.spawnargs); ok(); }));
await new Promise(ok => cp.exec("sleep 30", { timeout: 50 }, e => { console.log(e.killed, e.signal, e.code); ok(); }));
console.log(await require("util").promisify(cp.exec)("echo p"));
console.log(cp.execSync("echo sync").toString(), cp.execFileSync("cat", { input: "in", encoding: "utf8" }));
try { cp.execSync("echo bad >&2; exit 4", { stdio: "pipe" }); } catch (e) { console.log(e.status, e.message, String(e.stderr)); }
{ const r = cp.spawnSync("sh", ["-c", "echo a; kill -15 $$"]); console.log(r.status, r.signal, r.output.map(String), cp.spawnSync("nonexist").error.code); }
{ const a = new AbortController, c = cp.spawn("sleep", ["30"], { signal: a.signal }); setTimeout(() => a.abort(), 10); console.log((await once(c, "error"))[0].name); }
