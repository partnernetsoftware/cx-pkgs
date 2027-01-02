// bun:test: --isolate and --parallel (cli/test/parallel/ of Bun). Every file runs in a program of its own, so nothing that
// a file leaves behind reaches the next one: modules, globals, environment, listeners, timers, sockets, child processes.
// The program is this one again with the same arguments and a task in $CXBUN_TEST_JOB; what it counted comes back in a file.
const T = N.T, fs = N.builtin("fs"), P = N.builtin("path"), O = Object, U = undefined;
const err = T.err, raw = T.raw;
const IDS = ["JEST_WORKER_ID", "BUN_TEST_WORKER_ID", "VITEST_POOL_ID", "VITEST_WORKER_ID"];
const X = {};
// what the program was asked to do: {file, run, out, end, dot, captured, fail}, or undefined
X.task = () => { const e = G.process.env, t = e.CXBUN_TEST_JOB; if (t === U) return U; delete e.CXBUN_TEST_JOB; return JSON.parse(t); };
X.ids = n => { const e = G.process.env; for (const k of IDS) if (n > 0 || k[0] === "V") e[k] = String(n || 1); };

// ---- in the program of one file
// In what is captured this stands after every line about a test: what comes before it can be shown.
const MARK = "\x1e\x1e";
X.begin = task => {
  T.lastDot = task.dot === true;
  T.sum.fail = task.fail;    // --bail counts the failures of the files before
  if (task.captured) T.mark = MARK;
  X.finish = bailed => {
    N.sys.endChildren();
    T.flushOut();
    const s = { ...T.sum, fail: T.sum.fail - task.fail, files: 0 };
    fs.writeFileSync(task.end, JSON.stringify({ sum: s, expects: T.expects, snap: T.snap, snapFailed: !!T.snapFailed, repeat: T.repeat, junit: T.junit ? T.junit.dump() : null, dot: T.lastDot, bailed: !!bailed }));
  };
  T.bailed = () => T.halt ??= T.preloadAfterAll().then(() => {}, () => {}).then(async () => { for (const f of T.atRunEnd) try { await f(); } catch {} X.finish(true); N.exit(1); });
};

// ---- in the program that hands out the files
const temp = () => fs.mkdtempSync(P.join(N.builtin("os").tmpdir(), "cxbun-test-"));
const start = (args, dir, task, id, out) => {
  const e = { ...G.process.env, CXBUN_TEST_JOB: JSON.stringify(task) };
  if (id > 0) for (const k of IDS) e[k] = String(id);
  if (T.colors) e.FORCE_COLOR = "1";
  return G.Bun.spawn({ cmd: [G.process.execPath, "test", ...args], env: e, cwd: dir, stdio: out === U ? ["inherit", "inherit", "inherit"] : ["ignore", out, out], detached: out !== U });
};
const take = end => {
  let r;
  try { r = JSON.parse(fs.readFileSync(end, "utf8")); } catch { return U; }
  const s = T.sum;
  for (const k of O.keys(r.sum)) s[k] = (s[k] ?? 0) + r.sum[k];
  T.expects += r.expects;
  for (const k of O.keys(r.snap)) if (typeof r.snap[k] === "number") T.snap[k] = (T.snap[k] ?? 0) + r.snap[k];
  T.snapFailed ||= r.snapFailed;
  for (const k of O.keys(r.repeat)) T.repeat[k].push(...r.repeat[k]);
  return r;
};
// --isolate: one after another, each with the streams of this program
X.serial = async (args, dir, files) => {
  const tmp = temp(), rerun = T.opt.rerun;
  try {
    for (let i = 0; i < files.length; i++) for (let k = 0; k < rerun; k++) {
      const end = P.join(tmp, "end"), file = files[i];
      try { fs.unlinkSync(end); } catch {}
      T.flushOut();
      if (k === 0) T.sum.files++;
      const p = start(args, dir, { file, run: k, end, dot: T.lastDot, fail: T.sum.fail, captured: false }, 0);
      await p.exited;
      const r = take(end);
      if (r === U) {    // the file ended the program
        try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
        N.exit(p.signalCode ? 128 + (N.builtin("os").constants.signals[p.signalCode] ?? 0) : p.exitCode ?? 1);
      }
      T.lastDot = r.dot;
      if (T.junit && r.junit) T.junit.take(r.junit);
      if (r.bailed) { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} T.bailed(); }
    }
  } finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} }
};

const PANIC = new Set(["SIGILL", "SIGTRAP", "SIGABRT", "SIGBUS", "SIGFPE", "SIGSEGV", "SIGSYS"]);
X.parallel = async (args, dir, files, count, cwd, delay) => {
  const tmp = temp(), n = files.length, sorted = T.opt.randomize ? files.slice() : files.slice().sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
  const rel = f => P.relative(cwd, f).split(P.sep).join("/");
  // every worker has a stretch of the list; one that is through takes the last half of the longest
  const queues = [], slots = [], results = new Map();
  for (let i = 0; i < count; i++) queues.push(sorted.slice(Math.floor(i * n / count), Math.floor((i + 1) * n / count)));
  const next = i => {
    if (!queues[i].length) { let best = 0; for (let j = 0; j < count; j++) if (queues[j].length > queues[best].length) best = j; const q = queues[best]; if (!q.length) return U; queues[i] = q.splice(q.length - Math.ceil(q.length / 2)); }
    return queues[i].shift();
  };
  let shown = U, stop = U, over, made = 0;
  const done = new Promise(ok => { over = ok; });
  const breakDots = () => { if (T.lastDot) { raw("\n"); T.lastDot = false; } };
  const endGroup = () => { if (shown !== U && T.gha()) raw("\n::endgroup::\n"); shown = U; };
  const header = f => { if (shown === f) return; endGroup(); shown = f; raw("\n" + (T.gha() ? "::group::" : "") + rel(f) + ":\n"); };
  const show = (f, t) => {
    if (t === "") return;
    if (T.opt.dots && /^(?:\x1b\[[0-9;]*m)*\.(?:\x1b\[[0-9;]*m)*$/.test(t)) { raw(t); T.lastDot = true; return; }
    breakDots(); header(f); raw(t.endsWith("\n") ? t : t + "\n");
  };
  // what the worker has written since the last look, up to the last line about a test (all of it when LAST)
  const look = (w, last) => {
    const size = fs.fstatSync(w.fd).size;
    if (size > w.at) { const b = G.Buffer.allocUnsafe(size - w.at); let k = 0; while (k < b.length) { const r = fs.readSync(w.read, b, k, b.length - k, w.at + k); if (r <= 0) break; k += r; } w.at += k; w.rest = w.rest.length ? G.Buffer.concat([w.rest, b.subarray(0, k)]) : b.subarray(0, k); }
    for (let i; (i = w.rest.indexOf(MARK)) >= 0;) { show(w.file, w.rest.subarray(0, i).toString("utf8")); w.rest = w.rest.subarray(i + MARK.length); }
    if (last && w.rest.length) { show(w.file, w.rest.toString("utf8")); w.rest = w.rest.subarray(0, 0); }
  };
  const unfinished = (f, why, name, message, ms) => {
    err("<r><red>\u2717<r> <b>" + rel(f) + "<r> <d>(" + why + ")<r>\n");
    T.sum.fail++; T.sum.files++;
    results.set(f, [...results.get(f) ?? [], { unfinished: [name, message], ms: ms ?? 0 }]);
  };
  const kill = (w, sig) => { try { G.process.kill(-w.p.pid, sig); } catch { try { w.p.kill(sig); } catch {} } };
  const bail = () => {
    const b = T.opt.bail;
    if (!b || stop !== U || T.sum.fail < b) return;
    stop = "bail"; breakDots();
    err("\nBailed out after " + b + " failure" + (b === 1 ? "" : "s") + "<r>\n");
    for (const q of queues) q.length = 0;
  };
  const open = () => queues.some(q => q.length);
  const grow = () => {
    if (made >= count || stop !== U || !open()) return;
    const now = N.mono();
    if (slots.some(w => w && now - w.since < delay)) return;
    const want = Math.min(count, queues.reduce((a, q) => a + q.length, 0) + slots.filter(Boolean).length);
    while (made < want) { const i = made++; if (!give(i)) break; }
  };
  const give = i => {
    const f = stop === U ? next(i) : U;
    slots[i] = U;
    if (f === U) { if (!slots.some(Boolean)) over(); return false; }
    begin(i, f, 0);
    return true;
  };
  const begin = (i, f, run) => {
    const out = P.join(tmp, "out" + i), end = P.join(tmp, "end" + i);
    try { fs.unlinkSync(end); } catch {}
    try { fs.unlinkSync(out); } catch {}
    const fd = fs.openSync(out, "a"), read = fs.openSync(out, "r");
    const w = slots[i] = { file: f, run, fd, read, at: 0, rest: G.Buffer.alloc(0), since: N.mono(), p: U };
    w.p = start(args, dir, { file: f, run, end, dot: false, fail: 0, captured: true }, i + 1, fd);
    w.p.exited.then(() => ended(i, w, end));
  };
  const ended = (i, w, end) => {
    if (slots[i] !== w) return;
    const f = w.file, r = take(end), sig = w.p.signalCode, ms = N.mono() - w.since;
    look(w, true);
    fs.closeSync(w.fd); fs.closeSync(w.read);
    kill(w, "SIGTERM");    // what it has started and left
    if (r !== U) {
      if (r.junit) results.set(f, [...results.get(f) ?? [], r.junit]);
      if (w.run === 0) T.sum.files++;
      if (w.run + 1 < T.opt.rerun && stop === U && !r.bailed) { begin(i, f, w.run + 1); return; }
      if (shown === f) endGroup();
    } else {
      const panic = sig && PANIC.has(sig);
      breakDots(); header(f);
      if (stop === "panic" && !panic) unfinished(f, "aborted: sibling worker panicked", "(aborted)", "aborted: sibling worker panicked");
      else {
        const how = sig ?? "exit code " + (w.p.exitCode ?? 1);
        unfinished(f, "worker crashed: " + how, "(worker crashed)", "worker process crashed before reporting results", ms);
        bail();
        if (panic) {
          breakDots();
          err("\n<red>error<r>: a test worker process crashed with <b>" + how + "<r> while running <b>" + rel(f) + "<r>.\nThis indicates a bug in Bun or in a native addon, not in the test itself. Aborting.\n");
          const first = stop === U;
          stop = "panic";
          for (const o of slots) if (o && o !== w) kill(o, "SIGTERM");
          if (first) for (const q of queues) for (const g of q.splice(0)) unfinished(g, "aborted: worker panicked", "(aborted)", "aborted: worker panicked");
        }
      }
    }
    bail();
    if (!give(i)) return;
  };
  // ^C or a polite kill: what runs is named, and the run ends with the signal's code
  const interrupt = sig => {
    const left = slots.filter(Boolean), wait = queues.flat();
    if (left.length) {
      err("<r>\n<red>Interrupted<r> while still running:\n");
      for (const w of left) { err("  " + rel(w.file) + " <d>(" + Math.trunc((N.mono() - w.since) / 1000) + "s)<r>\n"); }
      if (wait.length) { raw(wait.length + " file(s) had not started:\n"); for (const f of wait) raw("  " + rel(f) + "\n"); }
    }
    for (const w of left) { results.set(w.file, [{ unfinished: ["(interrupted)", "interrupted while still running"], ms: N.mono() - w.since }]); kill(w, "SIGTERM"); }
    for (const f of wait) results.set(f, [{ unfinished: ["(aborted)", "interrupted before it started"], ms: 0 }]);
    finish();
    N.exit(128 + N.builtin("os").constants.signals[sig]);
  };
  const finish = () => {
    if (T.junit) { for (const f of sorted) for (const r of results.get(f) ?? []) if (r.unfinished) T.junit.unfinished(f, r.unfinished[0], r.unfinished[1], r.ms); else T.junit.take(r); if (stop !== U || slots.some(Boolean)) T.junit.write(); }
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  };
  const signals = ["SIGINT", "SIGTERM"].map(s => { const f = () => interrupt(s); G.process.on(s, f); return [s, f]; });
  const clock = T.real.setInterval(() => { for (const w of slots) if (w) look(w, false); grow(); }, 5);
  made = 1;
  give(0);
  if (delay === 0) grow();
  await done;
  T.real.clearInterval(clock);
  for (const [s, f] of signals) G.process.removeListener(s, f);
  endGroup();
  finish();
};
return X;
