// small module programs, each in a process of its own: order of running, cycles, ambiguous names, top-level await
const fs = require("fs"), { spawnSync } = require("child_process");
const all = fs.readdirSync(__dirname + "/linking").filter(f => /^\d+\.[cm]js$/.test(f)).sort((a, b) => parseInt(a) - parseInt(b));
for (const f of all) { const r = spawnSync(process.execPath, ["run", f], { cwd: __dirname + "/linking", encoding: "utf8" }); console.log("== " + f + "\n" + r.stdout.replaceAll(__dirname, ".") + "-- " + r.stderr.split("\n").filter(l => /^\w*(Error|error)/.test(l)).join("\n").replaceAll(__dirname, ".")); }
