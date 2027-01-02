// small module programs, each in a process of its own: order of running, cycles, ambiguous names, top-level await
const at = require("./laid.js")("linking"), up = require("path").dirname(at), fs = require("fs"), { spawnSync } = require("child_process");
const all = fs.readdirSync(at).filter(f => /^\d+\.[cm]js$/.test(f)).sort((a, b) => parseInt(a) - parseInt(b));
const plain = s => process.platform === "win32" ? s.replaceAll(up, ".").replace(/\.\\linking\\/g, "./linking/") : s.replaceAll(up, ".");    // Windows writes the paths of files with its own separator
for (const f of all) { const r = spawnSync(process.execPath, ["run", f], { cwd: at, encoding: "utf8" }); console.log("== " + f + "\n" + plain(r.stdout) + "-- " + plain(r.stderr.split("\n").filter(l => /^\w*(Error|error)/.test(l)).join("\n"))); }
