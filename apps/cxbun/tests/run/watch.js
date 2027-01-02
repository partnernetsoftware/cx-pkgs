// fs.watch, fs.promises.watch and fs.watchFile
const fs = require("fs"), path = require("path"), d = fs.mkdtempSync(path.join(require("os").tmpdir(), "watch-")), at = (...p) => path.join(d, ...p);
const no = g => { try { return g(); } catch (e) { return [e.name, e.code, e.syscall, e.message.split(d).join("DIR")].join(" "); } };
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  fs.mkdirSync(at("s")); fs.writeFileSync(at("a.txt"), "1");
  const seen = [], w = fs.watch(d, { recursive: true, ignore: "*.log" }, (k, n) => { const t = k + " " + n; if (!seen.includes(t)) seen.push(t); });
  let ends = 0; w.on("close", () => { ends++; });
  fs.writeFileSync(at("a.txt"), "2"); fs.writeFileSync(at("x.log"), "2"); fs.writeFileSync(at("s/b.txt"), "2"); fs.mkdirSync(at("n")); await wait(30);
  fs.writeFileSync(at("n/c.txt"), "3"); await wait(30);
  fs.unlinkSync(at("a.txt")); await wait(30);
  w.close(); w.close(); await wait(5); console.log(seen.sort().join(", "), ends, w.ref() === w);
  const one = [], f = fs.watch(at("s/b.txt"), { encoding: "buffer" }, (k, n) => one.push(k + Buffer.isBuffer(n) + n)); fs.appendFileSync(at("s/b.txt"), "z"); await wait(30); f.close(); console.log([...new Set(one)].join());
  console.log(no(() => fs.watch(at("none"))), "|", no(() => fs.watch(d, { persistent: 1 })), "|", no(() => fs.watch(d, { recursive: 1 })), "|", no(() => fs.watch(d, { ignore: 1 })));
  const c = new AbortController(), g = fs.watch(d, { signal: c.signal }); g.on("close", () => console.log("aborted")); c.abort(); await wait(5);
  const it = fs.promises.watch(d)[Symbol.asyncIterator](), first = it.next(); fs.writeFileSync(at("p.txt"), ""); const e = await first; console.log(e.done, e.value.eventType, e.value.filename, await it.return(), (await it.next()).done);
  const q = new AbortController(); setTimeout(() => q.abort(), 5); try { for await (const _ of fs.promises.watch(d, { signal: q.signal })) ; } catch (e) { console.log(e.name, e.code); }
  const looks = [], same = fs.watchFile(at("s/b.txt"), { interval: 10 }, (a, b) => looks.push([a.size, b.size, a instanceof fs.Stats])); console.log(same === fs.watchFile(at("s/b.txt"), { interval: 10 }, () => {}));
  await wait(40); fs.writeFileSync(at("s/b.txt"), "12345"); await wait(60); fs.unwatchFile(at("s/b.txt")); fs.writeFileSync(at("s/b.txt"), ""); await wait(30); console.log(JSON.stringify(looks));
  await new Promise(r => fs.watchFile(at("none"), { bigint: true }, (a, b) => { console.log(a.size, b.mtimeMs, a.isFile()); fs.unwatchFile(at("none")); r(); }));
  fs.watch(d, { persistent: false }); fs.watchFile(at("s/b.txt"), { persistent: false }, () => {});
  process.on("exit", () => fs.rmSync(d, { recursive: true }));
})();
