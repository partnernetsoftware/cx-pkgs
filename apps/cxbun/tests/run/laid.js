// laid(NAME): the files of the folder NAME, each kept here with .txt after its name, in a folder of their own under their real names
const fs = require("fs"), os = require("os"), path = require("path");
module.exports = name => {
  const to = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cxbun-laid-"))), from = path.join(__dirname, name);
  process.on("exit", () => fs.rmSync(to, { recursive: true, force: true }));
  const put = (a, b) => { fs.mkdirSync(b, { recursive: true }); for (const e of fs.readdirSync(a, { withFileTypes: true })) { const f = path.join(a, e.name); if (e.isDirectory()) put(f, path.join(b, e.name)); else fs.writeFileSync(path.join(b, e.name.slice(0, -4)), fs.readFileSync(f)); } };
  put(from, path.join(to, name));
  return path.join(to, name);
};
