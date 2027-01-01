// What a refused call says: name, code, message, and the fields that can be listed.
const fs = require("fs"), cp = require("child_process");
const say = (n, e) => console.log(n, e.name, e.code, e.syscall, e.path, Object.keys(e).join(), "|", e.message);
const T = (n, f) => { try { f(); console.log(n, "fine"); } catch (e) { say(n, e); } };
T("open", () => fs.openSync("/nope"));
T("rename", () => fs.renameSync("/nope", "/nope2"));
T("fstat", () => fs.fstatSync(999));
T("readdir", () => fs.readdirSync("/nope"));
T("write", () => fs.writeFileSync("/nope/x", "a"));
T("chdir", () => { try { process.chdir("/nope"); } catch (e) { const c = process.cwd(); e.message = e.message.replaceAll(c, "HERE"); if (e.path === c) e.path = "HERE"; throw e; } });
T("rm", () => fs.rmSync("/nope"));
T("readFile", () => fs.readFileSync(5.5));
T("url", () => new URL("zz"));
T("url, base", () => new URL("zz", "yy"));
T("join", () => require("path").join(1));
T("alloc", () => Buffer.alloc("a"));
T("on", () => new (require("events"))().on("a", 1));
T("inherits", () => require("util").inherits(1));
T("decoder", () => new TextDecoder("zz"));
T("gunzip", () => require("zlib").gunzipSync("abc"));
T("port", () => require("net").connect({ port: 1e9 }));
T("errno", () => { throw require("util")._errnoException(-2, "open", "x"); });
T("signal", () => process.kill(process.pid, "zz"));
for (const p of ["/nope/x", "nopex"]) { T("spawnSync " + p, () => Bun.spawnSync([p, "q"])); T("spawn " + p, () => Bun.spawn([p, "q"])); }
say("child spawnSync", cp.spawnSync("/nope/x", ["a"]).error);
await new Promise(done => cp.spawn("/nope/x", ["a"]).on("error", e => done(say("child spawn", e))));
await fs.promises.readFile("/nope").catch(e => say("promise", e));
await new Promise(done => require("net").connect(1, "127.0.0.1").on("error", e => done(say("connect", e))));
