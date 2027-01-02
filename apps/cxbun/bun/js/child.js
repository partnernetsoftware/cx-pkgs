// Other processes: node:child_process, Bun.spawn and Bun.spawnSync over N.sys.spawn. N.watch is the part of the loop that waits for descriptors and children.
const Y = N.sys, { Buffer } = N.builtin("buffer"), EventEmitter = N.builtin("events"), TE = TypeError;
const coded = N.coded;
const INHERIT = -1, NUL = -2, PIPE = -3;
const envList = e => { const a = []; for (const k of Object.keys(e)) if (e[k] !== undefined) a.push(k + "=" + e[k]); return a; };
const find = (cmd, env, cwd) => cmd.includes("/") || process.platform === "win32" ? cmd : N.which(cmd, { PATH: env?.PATH ?? process.env.PATH, cwd }) ?? cmd;
// one child: {argv, env, cwd, io: [0, 1, 2]}; io: INHERIT, NUL, PIPE or a descriptor
function launch(o) {
  const argv = o.argv.map(String);
  for (const a of argv) if (a.includes("\0")) throw coded(TE, "ERR_INVALID_ARG_VALUE", "The argument 'args' must be a string without null bytes. Received " + N.inspect(a));
  const exe = find(argv[0], o.env, o.cwd), r = Y.spawn([exe, ...argv.slice(1)], envList(o.env ?? process.env), o.cwd === undefined ? undefined : String(o.cwd), ...o.io);
  if (typeof r === "number") { const e = N.sysError(r, "posix_spawn", argv[0]); if (e.code === "ENOENT" && exe === argv[0] && !exe.includes("/")) { e.message = "Executable not found in $PATH: \"" + argv[0] + "\""; delete e.syscall; } throw e; }
  const [h, pid, fin, fout, ferr] = r;
  return { h, pid, in: fin, out: fout, err: ferr };
}
const exitOf = h => Y.wait(h);
const chunk = Buffer.alloc(65536);
const readSome = fd => { const n = Y.read(fd, chunk, 0, chunk.length, -1); if (n <= 0) { Y.close(fd); return null; } return Buffer.from(chunk.subarray(0, n)); };
const feed = (fd, b) => { let at = 0; while (at < b.length) { const k = Y.write(fd, b, at, Math.min(4096, b.length - at), -1); if (k < 0) break; at += k; } };
// run to the end, here and now
function runSync(o) {
  const c = launch(o), got = { [c.out]: [], [c.err]: [] }, t0 = N.mono();
  let open = [c.out, c.err].filter(f => f >= 0), timedOut = false, over = false, end, input = o.input, at = 0, size = 0;
  if (c.in >= 0 && !input?.length) { Y.close(c.in); c.in = -1; }
  const kill = () => { Y.kill(c.pid, o.killSignal ?? 15); };
  while (open.length || end === undefined) {
    if (c.in >= 0) { const k = Y.write(c.in, input, at, Math.min(4096, input.length - at), -1); at = k < 0 ? input.length : at + k; if (at >= input.length) { Y.close(c.in); c.in = -1; } }
    if (open.length) for (const fd of Y.poll(open, c.in >= 0 ? 0 : 20)) { const b = readSome(fd); if (b === null) open = open.filter(f => f !== fd); else { got[fd].push(b); size += b.length; if (o.maxBuffer !== undefined && size > o.maxBuffer && !over) { over = true; kill(); } } }
    else N.sleep(1);
    end ??= exitOf(c.h);
    if (end !== undefined && open.length && !Y.poll(open, 30).length) break;    // a grandchild holds the pipe
    if (o.timeout > 0 && !timedOut && N.mono() - t0 > o.timeout) { timedOut = true; kill(); }
  }
  for (const fd of open) Y.close(fd);
  if (c.in >= 0) Y.close(c.in);
  return { pid: c.pid, code: end[1] ? null : end[0], signal: end[1] ? N.sigName(end[1]) : null, signo: end[1], out: c.out >= 0 ? Buffer.concat(got[c.out]) : null, err: c.err >= 0 ? Buffer.concat(got[c.err]) : null, timedOut, over };
}
// watch a child from the loop
function follow(c, onData, onExit) {
  const fds = new Map();
  if (c.out >= 0) fds.set(c.out, 1);
  if (c.err >= 0) fds.set(c.err, 2);
  const w = { ref: true, fds: () => [...fds.keys()], ready(fd) { const k = fds.get(fd), b = readSome(fd); if (b === null) fds.delete(fd); onData(k, b); }, check() { if (w.done) return true; const e = exitOf(c.h); if (e === undefined) return false; w.done = true; onExit(e[1] ? null : e[0], e[1] ? N.sigName(e[1]) : null); return true; }, over: () => w.done && !fds.size };
  N.watch(w);
  return w;
}
N.child = { launch, runSync, follow, feed, INHERIT, NUL, PIPE };

// ---- node:child_process
const way = (v, i) => { if (v === undefined || v === null || v === "pipe" || v === "overlapped") return PIPE; if (v === "inherit") return INHERIT; if (v === "ignore") return NUL; if (typeof v === "number") return v; if (typeof v?.fd === "number") return v.fd; if (v === "ipc") throw new Error("stdio \"ipc\" is not in cxbun yet"); throw coded(TE, "ERR_INVALID_ARG_VALUE", "The argument 'stdio' is invalid. Received " + N.inspect(v)); };
const io = s => { if (typeof s === "string") s = [s, s, s]; s ??= []; return [0, 1, 2].map(i => way(s[i], i)); };
const shellOf = (cmd, args, o) => { if (!o.shell) return [cmd, ...args]; const line = [cmd, ...args].join(" "); return process.platform === "win32" ? [typeof o.shell === "string" ? o.shell : process.env.comspec ?? "cmd.exe", "/d", "/s", "/c", line] : [typeof o.shell === "string" ? o.shell : "/bin/sh", "-c", line]; };
const norm = (cmd, args, o) => { if (typeof cmd !== "string") throw coded(TE, "ERR_INVALID_ARG_TYPE", "The \"file\" argument must be of type string. Received " + N.received(cmd)); if (cmd === "") throw coded(TE, "ERR_INVALID_ARG_VALUE", "The argument 'file' cannot be empty. Received ''"); if (!Array.isArray(args)) { if (args != null && typeof args === "object") o = args; args = []; } o = { ...o }; if (o.cwd instanceof URL) o.cwd = N.builtin("url").fileURLToPath(o.cwd); return [args, o]; };
const dec = (b, e) => b === null ? null : e && e !== "buffer" ? b.toString(e) : b;
function spawnSync(cmd, args, o) {
  [args, o] = norm(cmd, args, o);
  const s = io(o.stdio);
  let r;
  try { r = runSync({ argv: shellOf(cmd, args, o), env: o.env, cwd: o.cwd, io: s, input: o.input === undefined ? undefined : typeof o.input === "string" ? Buffer.from(o.input) : N.bytesOf(o.input), timeout: o.timeout, killSignal: N.sigNo(o.killSignal), maxBuffer: o.maxBuffer }); } catch (e) { if (e.errno === undefined) throw e; e.syscall = "spawnSync " + cmd; e.spawnargs = args; return { error: e, status: null, signal: null, output: null, pid: 0, stdout: null, stderr: null }; }
  const out = dec(r.out, o.encoding), err = dec(r.err, o.encoding), a = { pid: r.pid, output: [null, out, err], stdout: out, stderr: err, status: r.code, signal: r.signal };
  if (r.timedOut || r.over) a.error = Object.assign(new Error("spawnSync " + cmd + (r.over ? " ENOBUFS" : " ETIMEDOUT")), { code: r.over ? "ENOBUFS" : "ETIMEDOUT", syscall: "spawnSync " + cmd, path: cmd, spawnargs: args });
  return a;
}
const checked = (r, cmd, o) => { if (r.stderr?.length && !o.stdio) process.stderr.write(r.stderr); if (r.error) throw Object.assign(r.error, { status: r.status, signal: r.signal, output: r.output, stdout: r.stdout, stderr: r.stderr }); if (r.status !== 0) throw Object.assign(new Error("Command failed: " + cmd + (r.stderr?.length ? "\n" + r.stderr.toString() : "")), r); return r.stdout; };
const execFileSync = (cmd, args, o) => { [args, o] = norm(cmd, args, o); return checked(spawnSync(cmd, args, o), [cmd, ...args].join(" "), o); };
const execSync = (cmd, o = {}) => checked(spawnSync(cmd, [], { ...o, shell: o.shell ?? true }), cmd, o);
// the ends of pipes, until streams are here: what most programs use of them
class Output extends EventEmitter {
  constructor() { super(); this.readable = true; this.destroyed = false; this.q = []; this.ended = false; this.flowing = false; }
  setEncoding(e) { const D = N.builtin("string_decoder").StringDecoder; this.dec = new D(e); return this; }
  on(n, f) { super.on(n, f); if (n === "data") this.resume(); return this; }
  addListener(n, f) { return this.on(n, f); }
  resume() { if (!this.flowing) { this.flowing = true; queueMicrotask(() => this.flush()); } return this; } pause() { this.flowing = false; return this; }
  push(b) { this.q.push(b); if (this.flowing) this.flush(); }
  flush() { while (this.flowing && this.q.length) { const b = this.q.shift(); if (b === null) { const t = this.dec?.end(); if (t) this.emit("data", t); this.ended = true; this.readable = false; this.emit("end"); this.emit("close"); this.onDone?.(); } else { const v = this.dec ? this.dec.write(b) : b; if (v.length) this.emit("data", v); } } }
  pipe(to) { this.on("data", b => to.write(b)); this.on("end", () => { if (to !== process.stdout && to !== process.stderr) to.end?.(); }); return to; }
  destroy() { this.destroyed = true; return this; } ref() { return this; } unref() { return this; } read() { const b = this.q[0]; if (b == null) return null; this.q.shift(); return b; }
  async *[Symbol.asyncIterator]() { const wait = []; let end = false, wake; this.on("data", b => { wait.push(b); wake?.(); }); this.on("end", () => { end = true; wake?.(); }); for (;;) { while (wait.length) yield wait.shift(); if (end) return; await new Promise(ok => { wake = ok; }); } }
}
class Input extends EventEmitter {
  constructor(fd) { super(); this.fd = fd; this.writable = true; this.destroyed = false; }
  write(v, e, cb) { if (typeof e === "function") cb = e; if (this.fd < 0) return false; feed(this.fd, typeof v === "string" ? Buffer.from(v, typeof e === "string" ? e : undefined) : N.bytesOf(v)); if (cb) process.nextTick(cb); return true; }
  end(v, e, cb) { if (typeof v === "function") { cb = v; v = undefined; } if (v !== undefined && v !== null) this.write(v, e); if (this.fd >= 0) { Y.close(this.fd); this.fd = -1; this.writable = false; process.nextTick(() => { this.emit("finish"); this.emit("close"); cb?.(); }); } return this; }
  destroy() { return this.end(); } ref() { return this; } unref() { return this; } cork() {} uncork() {}
}
class ChildProcess extends EventEmitter {
  constructor() { super(); this.exitCode = null; this.signalCode = null; this.killed = false; this.connected = false; }
  kill(s) { const n = N.sigNo(s); if (!this.pid || this.exitCode !== null || this.signalCode !== null) return false; const rc = Y.kill(this.pid, n); if (rc === 0 && n !== 0) this.killed = true; return rc === 0; }
  ref() { if (this.w) this.w.ref = true; } unref() { if (this.w) this.w.ref = false; } [Symbol.dispose]() { if (!this.killed) this.kill(); } send() { throw new Error("IPC is not in cxbun yet"); } disconnect() {}
}
function spawn(cmd, args, o) {
  [args, o] = norm(cmd, args, o);
  const p = new ChildProcess(), argv = shellOf(cmd, args, o), s = io(o.stdio);
  p.spawnfile = argv[0]; p.spawnargs = argv; p.stdin = p.stdout = p.stderr = null;
  let c;
  try { c = launch({ argv, env: o.env, cwd: o.cwd, io: s }); } catch (e) { if (e.errno === undefined) throw e; e.syscall = "spawn " + argv[0]; e.spawnargs = argv.slice(1); if (s[1] === PIPE) p.stdout = new Output(); if (s[2] === PIPE) p.stderr = new Output(); if (s[0] === PIPE) p.stdin = new Input(-1); p.stdio = [p.stdin, p.stdout, p.stderr]; process.nextTick(() => { p.exitCode = e.errno; p.emit("error", e); p.emit("close", e.errno, null); }); return p; }
  p.pid = c.pid;
  let left = 1;
  const close = () => { if (--left === 0) p.emit("close", p.exitCode, p.signalCode); };
  if (c.in >= 0) p.stdin = new Input(c.in);
  for (const [fd, k] of [[c.out, "stdout"], [c.err, "stderr"]]) if (fd >= 0) { left++; const q = p[k] = new Output(); q.onDone = close; }
  p.stdio = [p.stdin, p.stdout, p.stderr];
  p.w = follow(c, (k, b) => { p[k === 1 ? "stdout" : "stderr"].push(b); }, (code, sig) => { p.exitCode = code; p.signalCode = sig; clearTimeout(timer); p.emit("exit", code, sig); for (const q of [p.stdout, p.stderr]) if (q && !q.flowing) q.resume(); close(); });
  const timer = o.timeout > 0 ? setTimeout(() => p.kill(o.killSignal), o.timeout) : undefined;
  if (o.signal) { const stop = () => { p.kill(o.killSignal); const e = new Error("The operation was aborted", { cause: o.signal.reason }); e.name = "AbortError"; e.code = "ABORT_ERR"; p.emit("error", e); }; if (o.signal.aborted) process.nextTick(stop); else o.signal.addEventListener("abort", stop, { once: true }); }
  process.nextTick(() => p.emit("spawn"));
  return p;
}
function execFile(cmd, args, o, cb) {
  if (typeof args === "function") { cb = args; args = []; o = {}; } else if (typeof o === "function") { cb = o; o = {}; }
  [args, o] = norm(cmd, args, o);
  const p = spawn(cmd, args, o), out = [], err = [], e = o.encoding === undefined ? "utf8" : o.encoding;
  let bad = null;
  p.stdout?.on("data", b => out.push(b)); p.stderr?.on("data", b => err.push(b)); p.on("error", x => { bad = x; });
  p.on("close", (code, sig) => { const a = dec(Buffer.concat(out), e), b = dec(Buffer.concat(err), e); if (!bad && (code !== 0 || sig)) { const line = [cmd, ...args].join(" "); bad = Object.assign(new Error("Command failed: " + line + "\n" + b), { code, killed: p.killed, signal: sig, cmd: line }); } cb?.(bad, a, b); });
  return p;
}
const exec = (cmd, o, cb) => { if (typeof o === "function") { cb = o; o = {}; } return execFile(cmd, [], { ...o, shell: o?.shell ?? true }, cb); };
for (const f of [exec, execFile]) N.define(f, Symbol.for("nodejs.util.promisify.custom"), { value: (...a) => new Promise((ok, bad) => f(...a, (e, stdout, stderr) => e ? bad(Object.assign(e, { stdout, stderr })) : ok({ stdout, stderr }))) });
return { ChildProcess, spawn, spawnSync, exec, execSync, execFile, execFileSync, fork() { throw new Error("child_process.fork is not in cxbun yet"); } };
