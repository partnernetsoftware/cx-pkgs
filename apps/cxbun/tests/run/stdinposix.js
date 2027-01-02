// process.stdin where it is closed, and where it is a terminal: needs /bin/sh, so not run on Windows
const { spawnSync } = require("child_process"), exe = process.execPath;
// closed: /dev/null is there instead
{
  const r = spawnSync("/bin/sh", ["-c", `"$0" -e 'const fs = require("fs"); const f = fs.openSync("/dev/null"); fs.writeFileSync(2, String(f > 2) + fs.fstatSync(0).isCharacterDevice() + "\\n"); process.stdin.on("end", () => console.error("end")).resume()' <&- >&-`, exe]);
  console.log(String(r.stderr), r.status);
}
// a terminal
{
  const code = `const i = process.stdin, say = (...a) => console.log(a.join(" ")); say(i.isTTY, i.constructor.name, i.isRaw, require("tty").isatty(null), require("tty").isatty(-1)); i.setRawMode(true); say(i.isRaw);
    i.on("data", d => { say(JSON.stringify(String(d))); if (String(d).includes("q")) { i.setRawMode(false); i.pause(); } }); say("ready")`;
  let out = "", step = 0;
  const t = new Bun.Terminal({ data(t, d) { out += Buffer.from(d); if (step === 0 && out.includes("ready")) { step = 1; t.write("a\x03"); } else if (step === 1 && out.includes("u0003")) { step = 2; t.write("q"); } } });
  const p = Bun.spawn([exe, "-e", code], { terminal: t });
  console.log(await p.exited, JSON.stringify(out));
  t.close();
}
