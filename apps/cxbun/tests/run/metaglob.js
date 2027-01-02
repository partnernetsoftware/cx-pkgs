// the program metaglob/metaglob.js, in the folder above the one with its files
const at = require("./laid.js")("metaglob"), path = require("path");
require("fs").renameSync(at + "/metaglob.js", path.dirname(at) + "/metaglob.js");
const r = require("child_process").spawnSync(process.execPath, ["run", "metaglob.js"], { cwd: path.dirname(at), encoding: "utf8" });
const own = s => process.platform === "win32" ? s.replaceAll("metaglob\\assets\\", "metaglob/assets/") : s;    // path.join writes the separator of the system
process.stdout.write(own(r.stdout.replaceAll(path.dirname(at), "."))); process.stderr.write(r.stderr);
