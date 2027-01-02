// small module programs, each in a process of its own: order of running, cycles, ambiguous names, top-level await
const at = require("./laid.js")("linking"), up = require("path").dirname(at), fs = require("fs"), { spawnSync } = require("child_process");
const all = fs.readdirSync(at).filter(f => /^\d+\.[cm]js$/.test(f)).sort((a, b) => parseInt(a) - parseInt(b));
for (const f of all) { const r = spawnSync(process.execPath, ["run", f], { cwd: at, encoding: "utf8" }); console.log("== " + f + "\n" + r.stdout.replaceAll(up, ".") + "-- " + r.stderr.split("\n").filter(l => /^\w*(Error|error)/.test(l)).join("\n").replaceAll(up, ".")); }
