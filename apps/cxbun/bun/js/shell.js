// Bun.$: the shell. The text is read by the port of Bun's lexer and parser (bun/shell.cx); what runs the tree is here,
// after Bun's src/runtime/shell (interpreter.rs, states/*.rs, builtin/*.rs) and src/js/builtins/shell.ts.
// A command that is not built in is another process: its pipes to its neighbours are pipes of the system, and what the
// script answers with is read from a pipe while the loop turns.
const Y = N.sys, X = N.net, native = N.bun, TE = TypeError, fs = N.builtin("fs"), path = N.builtin("path"), { Buffer } = N.builtin("buffer");
const win = process.platform === "win32", Blob0 = G.Blob;
const EAGAIN = Math.abs(Y.errno("EAGAIN")), EPIPE = Math.abs(Y.errno("EPIPE")), EIO = Math.abs(Y.errno("EIO")), ECONNRESET = Math.abs(Y.errno("ECONNRESET")), ENOSPC = Math.abs(Y.errno("ENOSPC"));
// what the tools of the system say of an error, as Bun's coreutils_error_map has it
const WORDS = { ENOENT: "No such file or directory", EACCES: "Permission denied", EISDIR: "Is a directory", ENOTDIR: "Not a directory", EEXIST: "File exists", ENOTEMPTY: "Directory not empty", EPERM: "Operation not permitted", EINVAL: "Invalid argument", ENAMETOOLONG: "File name too long", EBUSY: "Device or resource busy", EXDEV: "Invalid cross-device link", ELOOP: "Too many levels of symbolic links", EMFILE: "Too many open files", ENFILE: "Too many open files in system", ENOSPC: "No space left on device", EROFS: "Read-only file system", EPIPE: "Broken pipe", EBADF: "Bad file descriptor", EIO: "Input/output error", ETXTBSY: "Text file busy", EFBIG: "File too large", EMLINK: "Too many links", ENXIO: "No such device or address", ENODEV: "No such device", EAGAIN: "Resource temporarily unavailable", ENOMEM: "Cannot allocate memory", EFAULT: "Bad address", EINTR: "Interrupted system call", E2BIG: "Argument list too long", ENOEXEC: "Exec format error", ECHILD: "No child processes", ESPIPE: "Illegal seek", EDQUOT: "Disk quota exceeded", ENOTSUP: "Operation not supported", EOPNOTSUPP: "Operation not supported", ENOSYS: "Function not implemented", EOVERFLOW: "Value too large for defined data type", ERANGE: "Numerical result out of range", EDOM: "Numerical argument out of domain", ESRCH: "No such process" };
const words = e => WORDS[e?.code] ?? (e?.code !== undefined ? "unknown error " + (e.errno ?? e.code) : String(e?.message ?? e));
const sysErr = (code, call, p) => { const e = new Error(WORDS[code] ?? code); e.code = code; e.errno = -Math.abs(Y.errno(code)); e.syscall = call; if (p !== undefined) e.path = p; return e; };
const enc = s => Buffer.from(s, "utf8");
const pause = ms => new Promise(ok => setTimeout(ok, ms));
let alive = 0;    // the children of all the scripts that run
const isBytes = v => v !== null && typeof v === "object" && (N.bufInfo(v, 0) !== undefined || N.viewInfo(v, 0) !== undefined);
const loaded = k => { const d = Object.getOwnPropertyDescriptor(G, k); return d && !d.get ? d.value : undefined; };
const shut = fd => { if (fd >= 0) Y.close(fd); };

// ---- where the output goes. write() is for a command that runs here and waits for room in a pipe; push() is for what was
// read from a child.
class Mem {
  constructor(list) { this.l = list; }
  push(b) { if (b.length) this.l.push(b); }
  write(b) { this.push(b); return 0; }
}
class FdOut {
  constructor(fd, cap, pipe, it) { this.fd = fd; this.cap = cap; this.pipe = pipe; this.it = it; }
  push(b) { if (this.cap && b.length) this.cap.push(b); let at = 0; while (at < b.length) { const k = Y.write(this.fd, b, at, b.length - at, -1); if (k < 0) return -k; at += k; } return 0; }
  async write(b) {
    if (!this.pipe) return this.push(b);
    let at = 0, rc = 0;
    Y.nonblock(this.fd, 1);
    while (at < b.length) {
      const k = Y.write(this.fd, b, at, Math.min(b.length - at, 65536), -1);
      if (k === -EAGAIN) { Y.nonblock(this.fd, 0); await pause(1); if (this.it.failed || this.shut) return EPIPE; Y.nonblock(this.fd, 1); continue; }
      if (k < 0) { rc = -k; break; }
      at += k;
    }
    Y.nonblock(this.fd, 0);
    return rc;
  }
}
// a named pipe or a socket, which can be full
const waits = fd => { const s = Y.stat(fd, true), k = typeof s === "number" ? 0 : s[2] & 61440; return k === 4096 || k === 49152; };
class ArrOut {
  constructor(v) { this.b = N.bytesOf(v); this.i = 0; }
  push(b) { const n = Math.min(b.length, this.b.length - this.i); if (this.i >= this.b.length) return ENOSPC; this.b.set(b.subarray(0, n), this.i); this.i += n; return 0; }
  write(b) { return this.push(b); }
}
class Discard { push() { return 0; } write() { return 0; } }

// ---- the variables and the directory of a script, or of a part of it that has its own
// Windows takes PATH and Path for the same name; the one that is there stays as it is written
const M = Map.prototype, same = (m, k) => { if (!M.has.call(m, k)) { const u = k.toUpperCase(); for (const x of m.keys()) if (x.toUpperCase() === u) return x; } return k; };
class WinNames extends Map { get(k) { return super.get(same(this, k)); } has(k) { return super.has(same(this, k)); } set(k, v) { return super.set(same(this, k), v); } delete(k) { return super.delete(same(this, k)); } }
const Names = win ? WinNames : Map;
class Env {
  constructor(p) { this.shell = new Names(p?.shell); this.exp = new Names(p?.exp); this.local = new Names(); this.cwd = p?.cwd; this.prev = p?.prev; this.out = []; this.err = []; }
  get(k) { return this.shell.get(k) ?? this.exp.get(k); }
  home() { return this.get(win ? "USERPROFILE" : "HOME") ?? ""; }
  // the path as the system resolves it from the directory of the script: "" names nothing and "d/." stays "d/."
  abs(p) { if (p === "") throw sysErr("ENOENT", "open"); return path.isAbsolute(p) ? p : this.cwd + (this.cwd.endsWith(path.sep) ? "" : path.sep) + p; }
  chdir(to, init) {
    let d = to;
    if (!path.isAbsolute(to)) { d = path.join(this.cwd, to); while (d.length > 1 && (d.endsWith("/") || win && d.endsWith("\\"))) d = d.slice(0, -1); }
    if (enc(d).length >= 4096) throw sysErr("ENAMETOOLONG", "chdir");
    let s;
    try { s = fs.statSync(d); } catch (e) { throw sysErr(e.code ?? "ENOENT", "open", d); }
    if (!s.isDirectory()) throw sysErr("ENOTDIR", "open", d);
    if (!win && Y.access(d, 1) !== 0) throw sysErr("EACCES", "open", d);
    this.prev = this.cwd; this.cwd = d;
    if (!init) this.export("OLDPWD", this.prev);
    this.export("PWD", d);
  }
  assign(k, v, local) { if (local) this.local.set(k, v); else if (this.exp.has(k)) this.exp.set(k, v); else this.shell.set(k, v); }
  export(k, v) { const own = this.shell.get(k); this.shell.delete(k); v ??= own; if (v !== undefined) this.exp.set(k, v); else if (!this.exp.has(k)) this.exp.set(k, ""); }
}

// ---- the text of a script from a template and its values
const KEYWORD = new Set(["if", "else", "elif", "then", "fi"]);
const nulError = (what, s) => N.coded(TE, "ERR_INVALID_ARG_VALUE", "The shell " + what + " must be a string without null bytes. Received " + (what === "argument" ? "\"" + s + "\"" : JSON.stringify(s)));
const parseScript = (raw, args) => { const b = build(raw, args); return parseText(b.src, b.strs, b.objs); };
function build(raw, args) {
  const strs = [], objs = [], parts = [];
  const src = { set add(t) { if (t !== "") parts.push(t); } };
  // whether the text so far ends in a $ and the letters of a name, which what comes next would lengthen
  const afterDollar = () => {
    for (let k = parts.length - 1; k >= 0; k--) {
      const t = parts[k];
      for (let i = t.length; i > 0; i--) { const c = t.charCodeAt(i - 1); if (!(c >= 48 && c <= 57 || c >= 65 && c <= 90 || c >= 97 && c <= 122 || c === 95)) return c === 36; }
    }
    return false;
  };
  const text = (s, esc) => {
    if (s.includes("\0")) throw nulError("argument", s);
    if (!s.isWellFormed()) throw new Error("Shell script string contains invalid UTF-16");
    if (esc && (native.escape(s) !== s || KEYWORD.has(s) || afterDollar())) { src.add = "\b__bunstr_" + strs.length + "\b"; strs.push(s); } else src.add = s;
  };
  const obj = v => { src.add = "\b__bun_" + objs.length + "\b"; objs.push(v); };
  const value = (v, depth) => {
    if (typeof v === "string") return text(v, true);
    if (v === null || typeof v !== "object" && typeof v !== "function") return text(`${v}`, true);
    if (isBytes(v)) return obj(v);
    if (v instanceof Blob) { const w = v.where_?.(); return typeof w === "string" ? text(w, true) : obj(v); }
    let K = loaded("ReadableStream");
    if (K && v instanceof K) throw new Error("ReadableStream is not supported as a shell redirect yet. Wrap it in a Response, e.g. `< ${new Response(stream)}`, or use Bun.spawn({ stdin: stream })");
    K = loaded("Response");
    if (K && v instanceof K) return obj(v);
    if (Array.isArray(v)) {
      if (depth >= 100) throw new Error("Shell script template arrays cannot be nested more than 100 levels deep");
      for (let i = 0; i < v.length; i++) { value(v[i], depth + 1); if (i < v.length - 1) src.add = " "; }
      return;
    }
    const r = Object.hasOwn(v, "raw") ? v.raw : undefined;
    if (r !== undefined) return text(`${r}`, false);
    if (typeof v.toString === "function" && v.toString !== Object.prototype.toString) return text(`${v}`, true);
    throw new Error("Invalid JS object used in shell: " + Object.prototype.toString.call(v) + ", you might need to call `.toString()` on it");
  };
  const n = raw.length;
  for (let i = 0; i < n; i++) {
    text(`${raw[i]}`, false);
    if (i < n - 1) { if (i >= args.length) throw new Error("Shell script template has fewer values than placeholders"); value(args[i], 0); }
  }
  return { src: parts.join(""), strs, objs };
}
function parseText(src, strs, objs) {
  const r = native.shell(src, strs, objs.length, 0);
  if (r[0]) throw new Error(r[1]);
  return new Parsed(JSON.parse(r[1]), objs, r[2]);
}
class Parsed {
  constructor(ast, objs, big) { this.big = new Map; for (let i = 0; i < big.length; i += 2) this.big.set(big[i], big[i + 1]); this.ast = ast; this.objs = objs; this.cwd = undefined; this.env = undefined; this.quiet = false; }
  setCwd(c) { c = `${c}`; if (c.includes("\0")) throw nulError("cwd", c); this.cwd = c; }
  setQuiet(q) { this.quiet = !!q; }
  setEnv(e) {
    if (e === null || typeof e !== "object" && typeof e !== "function") throw N.coded(TE, "ERR_INVALID_ARG_TYPE", "env must be an object");
    const m = new Map();
    for (const k of Object.keys(e)) { const v = e[k]; if (v === undefined) continue; const s = `${v}`; if (k.includes("\0")) throw nulError("env key", k); if (s.includes("\0")) throw nulError("env value", s); m.set(k, s); }
    this.env = m;
  }
}

// ---- words
const lower = s => s.charAt(0).toLowerCase() + s.slice(1);
const isSep = c => c === "/" || win && c === "\\";
// the pattern for the directory walk: only what the script wrote as a pattern is one
const neutral = (s, meta) => {
  let p = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (meta.has(i)) { p += c; continue; }
    if ("*?[]{},".includes(c)) p += "[" + c + "]";
    else if (c === "(" && p !== "" && "?*+@!".includes(p[p.length - 1])) p += "[(]";
    else if (c === "!") p += p === "" || isSep(p[p.length - 1]) ? "{!}" : "!";
    else if (c === "\\" && !win) p += "[\\\\]";
    else p += c;
  }
  return p;
};
const argvN = (it, n) => {
  if (it.argv) return n === 0 ? it.argv[0] : n < it.argv.length ? it.argv[n] : "";
  return n === 0 ? process.execPath : n === 1 ? N.main ?? "" : process.argv[n] ?? "";
};
// one word of the script to the words it stands for: {words, qe, code} or {err: the message} or {fail: true}
// A word without $(...) is done at once, so that a command without one starts before the script first waits, as in Bun.
function expand(it, env, word, assign) {
  const atoms = word.simple ? [word.simple] : word.compound.atoms;
  if (!atoms.some(a => a.cmd_subst !== undefined)) return expandWith(it, env, word, assign, null);
  return (async () => {
    const subs = new Map();
    for (const a of atoms) {
      if (a.cmd_subst === undefined) continue;
      const sub = new Env(env);
      const rc = await script(it, sub, a.cmd_subst.script, { in: it.io.in, out: new Mem(sub.out), err: it.io.err instanceof Mem ? new Mem(sub.err) : it.io.err });
      if (it.failed) return { fail: true };
      subs.set(a, { rc, b: Buffer.concat(sub.out) });
    }
    return expandWith(it, env, word, assign, subs);
  })();
}
function expandWith(it, env, word, assign, subs) {
  const atoms = word.simple ? [word.simple] : word.compound.atoms, lead = !word.simple && atoms[0]?.tilde !== undefined;
  const meta = new Set();
  let list = [], total = 0, cur = "", qe = false, code = 0;
  const push = s => { if (total === 0) list = [s]; else list.push(s); total += s.length; };
  const mark = t => { for (let i = 0; i < t.length; i++) meta.add(cur.length + i); cur += t; };
  for (let i = lead ? 1 : 0; i < atoms.length; i++) {
    const a = atoms[i];
    if (a.Text !== undefined) cur += typeof a.Text === "number" ? it.big.get(a.Text) : a.Text;
    else if (a.Var !== undefined) cur += env.get(a.Var) ?? "";
    else if (a.VarArgv !== undefined) cur += argvN(it, a.VarArgv);
    else if (a.quoted_empty) qe = true;
    else if (a.asterisk) mark("*");
    else if (a.double_asterisk) mark("**");
    else if (a.brace_begin) mark("{");
    else if (a.brace_end) mark("}");
    else if (a.comma) mark(",");
    else if (a.tilde) cur += env.home();
    else if (a.cmd_subst) {
      const quoted = a.cmd_subst.quoted, { rc } = subs.get(a);
      let { b } = subs.get(a);
      const nul = b.includes(0);
      if (nul) b = b.filter(x => x !== 0);
      let s = Buffer.from(b.buffer, b.byteOffset, b.length).toString();
      if (rc !== 0 && word.simple) code = rc;
      if (quoted || assign) { cur += s.replace(/[ \n\r\t]+$/, ""); if (nul && quoted) qe = true; }
      else {
        if (s.endsWith("\n")) s = s.slice(0, -1);
        s = s.replaceAll("\n", " ").replace(/^[ \n\r\t]+/, "").replace(/[ \n\r\t]+$/, "");
        if (s !== "") { const parts = s.split(/ +/); for (let k = 0; k < parts.length - 1; k++) { cur += parts[k]; push(cur); cur = ""; meta.clear(); } cur += parts[parts.length - 1]; }
      }
    }
  }
  if (lead) {
    const home = env.home(), was = cur.length;
    if (cur !== "" && isSep(cur[0])) cur = home + cur; else if (cur !== "") cur = "~" + cur; else if (qe) cur = home;
    const by = cur.length - was;
    if (by) { const old = [...meta]; meta.clear(); for (const o of old) meta.add(o + by); }
  }
  const brace = !word.simple && word.compound.brace_expansion_hint, glob = word.simple ? !!(word.simple.asterisk || word.simple.double_asterisk) : word.compound.glob_hint;
  if (brace) {
    let esc = "", many;
    for (let i = 0; i < cur.length; i++) esc += (!meta.has(i) && "{},\\".includes(cur[i]) ? "\\" : "") + cur[i];
    try { many = native.braces(esc, 0); } catch (e) { return { err: "bun: " + lower(e.message) }; }
    if (many.length === 1 && many[0] === esc) many = [cur];
    for (const s of many) push(s);
    if (!glob) return { words: list, qe, code };
  }
  if (glob) {
    const r = native.walk(neutral(cur, meta), env.cwd, 0);
    let bad;
    if (typeof r[0] === "number") { const e = N.sysError(-r[0], r[2], r[1]); if (e.code !== "ENOENT" && e.code !== "ENOTDIR") bad = "bun: " + words(e) + ": " + (r[1] ?? ""); r.length = 0; }
    if (!r.length) {
      if (assign) { push(cur); return { words: list, qe, code }; }
      return { err: bad ?? "bun: no matches found: " + cur };
    }
    for (const s of r) push(s);
    return { words: list, qe, code };
  }
  push(cur);
  return { words: list, qe, code };
}

// ---- the tree
const put = (sink, s) => sink.write(enc(s));
async function script(it, env, n, io) { let code = 0; for (const s of n.stmts) { if (it.failed) return 1; code = await stmt(it, env, s, io); } return code; }
async function stmt(it, env, s, io) { let code = 0; for (const e of s.exprs) { if (it.failed) return 1; code = await expr(it, env, e, io); } return code; }
async function stmts(it, env, l, io) { let code = 0; for (const s of l) code = await stmt(it, env, s, io); return code; }
async function expr(it, env, e, io) {
  if (e.cmd) return cmd(it, env, e.cmd, io);
  if (e.assign) return assigns(it, env, e.assign, false);
  if (e.binary) {
    // a chain leans to the left and can be long: down in a loop
    const up = [];
    let n = e;
    while (n.binary) { up.push(n.binary); n = n.binary.left; }
    let code = await expr(it, env, n, io);
    for (let i = up.length - 1; i >= 0; i--) { if (it.failed) return 1; if (up[i].op === "And" ? code === 0 : code !== 0) code = await expr(it, env, up[i].right, io); }
    return code;
  }
  if (e.pipeline) return pipeline(it, env, e.pipeline, io);
  if (e.subshell) return script(it, new Env(env), e.subshell.script, io);
  if (e.if) return cond(it, env, e.if, io);
  if (e.condexpr) return test(it, env, e.condexpr, io);
  return 0;
}
async function assigns(it, env, list, local) {
  for (const a of list) { let x = expand(it, env, a.value, true); if (x instanceof Promise) x = await x; if (x.err || x.fail) return 1; env.assign(a.label, x.words.join(" "), local); }
  return 0;
}
async function cond(it, env, n, io) {
  let c = await stmts(it, env, n.cond, io);
  if (c === 0) return stmts(it, env, n.then, io);
  const el = n.else_parts;
  if (el.length === 0) return 0;
  if (el.length === 1) return stmts(it, env, el[0], io);
  for (let i = 0; ;) {
    c = await stmts(it, env, el[i], io);
    if (c === 0) return stmts(it, env, el[i + 1], io);
    i += 2;
    if (i >= el.length) return 0;
    if (i === el.length - 1) return stmts(it, env, el[i], io);
  }
}
async function test(it, env, n, io) {
  const a = [];
  for (const w of n.args) { let x = expand(it, env, w, false); if (x instanceof Promise) x = await x; if (x.fail) return 1; if (x.err) { await put(io.err, x.err + "\n"); return 1; } a.push(x.words.join("")); }
  const kind = k => { if (!a[0]) return 1; try { return (fs.statSync(env.abs(a[0])).mode & 61440) === k ? 0 : 1; } catch { return 1; } };
  switch (n.op) {
    case "-c": return kind(8192);
    case "-d": return kind(16384);
    case "-f": return kind(32768);
    case "-z": return a[0] ? 1 : 0;
    case "-n": return a[0] ? 0 : 1;
    case "==": return a.length === 0 || a.length >= 2 && a[0] === a[1] ? 0 : 1;
    case "!=": return a.length >= 2 && a[0] !== a[1] ? 0 : 1;
  }
  return 1;
}
async function pipeline(it, env, n, io) {
  const items = n.items.filter(x => !x.assigns), last = items.length - 1, pipes = [];
  if (!items.length) return 0;
  for (let i = 0; i < last; i++) {
    const p = Y.pipe();
    if (typeof p === "number") { for (const q of pipes) { shut(q[0]); shut(q[1]); } await put(io.err, "bun: " + words(N.sysError(-p, "pipe")) + "\n"); return 1; }
    pipes.push(p);
  }
  const runs = items.map(async (x, i) => {
    const out = i < last ? new FdOut(pipes[i][1], null, true, it) : io.out;
    try { return await expr(it, new Env(env), x, { in: i > 0 ? { fd: pipes[i - 1][0] } : io.in, out, err: io.err }); }
    catch (e) { it.fail(e); return 1; }
    finally { if (i < last) { out.shut = true; shut(pipes[i][1]); } if (i > 0) shut(pipes[i - 1][0]); }
  });
  const codes = await Promise.all(runs);
  return items.length >= 2 ? codes[last] : 0;
}

// ---- one command
const isExport = w => w.simple?.Text === "export";
const isAssignWord = (it, w) => { const f = w.simple ?? w.compound.atoms[0]; return f?.Text !== undefined && /^[A-Za-z_][A-Za-z0-9_]*=/.test(typeof f.Text === "number" ? it.big.get(f.Text) : f.Text); };
const failing = async (io, s) => { await put(io.err, s); return 1; };
async function cmd(it, env, n, io) {
  env.local.clear();
  if (n.assigns.length && await assigns(it, env, n.assigns, true) !== 0) return 1;
  let target, code;
  if (n.redirect_file?.atom) {
    let x = expand(it, env, n.redirect_file.atom, false);
    if (x instanceof Promise) x = await x;
    if (x.fail) return 1;
    if (x.err) return failing(io, x.err + "\n");
    target = x.words.length <= 1 ? x.words[0] ?? "" : "";
  }
  const args = [], all = n.name_and_args;
  for (let i = 0; i < all.length; i++) {
    let x = expand(it, env, all[i], i > 0 && isExport(all[0]) && isAssignWord(it, all[i]));
    if (x instanceof Promise) x = await x;
    if (x.fail) return 1;
    if (x.err) return failing(io, x.err + "\n");
    if (i === 0 && all.length === 1 && all[0].simple?.cmd_subst) code = x.code;
    if (x.words.length <= 1) { if (x.words.length && x.words[0] !== "" || x.qe) args.push(x.words[0] ?? ""); } else args.push(...x.words);
  }
  if (it.failed) return 1;
  const first = args[0] ?? "";
  if (first === "") return code ?? 0;
  const run = here(first) ? builtins[first] : undefined;
  let exe;
  if (!run) {
    exe = N.which(first, { PATH: env.local.get("PATH") ?? env.exp.get("PATH") ?? process.env.PATH ?? "", cwd: env.cwd });
    if (exe === null && (first === "bun" || first === "bun-debug")) exe = process.execPath;
    if (exe === null) {
      // when not even this can be written, the script fails with the reason
      const rc = await io.err.write(enc("bun: command not found: " + first + "\n"));
      if (rc && io.err instanceof FdOut) throw new Error(words(N.sysError(-rc, "write")));
      return 1;
    }
  }
  // where it reads and writes
  const f = n.redirect, shuts = [];
  let cin = io.in, out = io.out, err = io.err;
  try {
    if (n.redirect_file?.atom) {
      if (target === "") return await failing(io, "bun: ambiguous redirect: at `" + (run ? first : exe) + "`\n");
      let fd;
      try { fd = fs.openSync(env.abs(target), f.stdin ? "r" : f.append ? "a" : "w", 0o666); } catch (e) { return await failing(io, "bun: " + words(e) + ": " + target); }
      shuts.push(fd);
      if (f.stdin) cin = { fd };
      else { const to = new FdOut(fd, null, waits(fd), it); if (f.duplicate_out || f.stdout) out = to; if (f.duplicate_out || f.stderr) err = to; }
    } else if (n.redirect_file?.jsbuf) {
      const v = it.objs[n.redirect_file.jsbuf.idx], R = loaded("Response"), Q = loaded("Request");
      if (n.redirect_file.jsbuf.idx >= it.objs.length) throw new Error("Invalid JS object reference in shell");
      if (isBytes(v)) {
        if (f.stdin) { const i = n.redirect_file.jsbuf.idx; cin = { bytes: it.snap?.get(i) ?? N.bytesOf(v).slice() }; it.snap?.delete(i); }
        if (f.duplicate_out || f.stdout) out = new ArrOut(v);
        if (f.duplicate_out || f.stderr) err = new ArrOut(v);
      } else if (v instanceof Blob || R && v instanceof R || Q && v instanceof Q) {
        const w = v instanceof Blob ? v.where_?.() : undefined;
        if ((f.stdout || f.stderr || f.duplicate_out) && w === undefined) throw run ? new Error("Cannot redirect stdout/stderr to an immutable blob. Expected a file") : new TE("Blobs are immutable, and cannot be used for stdout/stderr");
        if (f.stdin) {
          const inner = v instanceof Blob ? v : N.bodyBlob?.(v), at = inner?.where_?.();
          if (v instanceof Blob && typeof w === "number") cin = { fd: w };
          else if (inner) {
            // a file is opened when the command starts; one that is not there is the command's error
            try { cin = { bytes: v instanceof Blob ? v[N.stored]() : new Uint8Array(await v.arrayBuffer()) }; } catch (e) { if (e?.syscall === undefined && typeof e?.errno !== "number") throw e; return await failing(io, "bun: " + words(e) + ": " + (typeof at === "string" ? at : e.path)); }
          } else if (v.bodyUsed) throw N.coded(TE, "ERR_BODY_ALREADY_USED", "Body already used");
          else if (v.body === null) cin = { bytes: new Uint8Array(0) };
          else { const rd = v.body.getReader(), stop = () => { rd.cancel().catch(() => {}); }; cin = { rd, stop }; it.stops.add(stop); shuts.push(stop); }
        } else { const to = typeof w === "number" ? new FdOut(w, null, false, it) : new Discard(); if (f.stdout) out = to; else if (f.stderr) err = to; }
      } else throw new Error("Unknown JS value used in shell: " + String(v));
    } else if (f.duplicate_out) { if (f.stdout) err = out; else if (f.stderr) out = err; }
    if (run) {
      const rc = await run({ it, env, name: first, in: cin, out, err }, args.slice(1));
      return rc;
    }
    // once the command has its own, the script holds no end of a file or a pipe
    return await spawn(it, env, [exe, ...args.slice(1)], cin, out, err, () => { for (let i = shuts.length; i-- > 0;) if (typeof shuts[i] === "number") shut(shuts.splice(i, 1)[0]); });
  } finally { for (const x of shuts) if (typeof x === "function") { it.stops.delete(x); x(); } else shut(x); }
}
// Starts a command: io is what it has as 0, 1 and 2, a descriptor, SAME (ours) or NONE (nothing). Gives its pid; ended(code) is
// told once.
const SAME = -1, NONE = -2;
function begin(argv, env, cwd, io, ended) {
  const p = N.kin().spawn({ cmd: argv, env, cwd, stdio: io.map(f => f === SAME ? "inherit" : f === NONE ? "ignore" : f) });
  p.exited.then(ended);
  return p.pid;
}
const wire = s => s instanceof FdOut && !s.cap ? s.fd : s instanceof Discard ? NONE : undefined;
// what a command writes into a pipe goes to the sink as it comes; done(errno or 0) at the end
const drain = (fd, sink, done) => {
  Y.nonblock(fd, 1);
  const id = X.open(fd);
  N.held.n++;
  N.conn.set(id, (k, n, b) => {
    if (n > 0) { sink.push(b); X.read(id); return; }
    N.conn.delete(id); X.close(id, 0); N.held.n--;
    done(n === -EIO || n === -ECONNRESET ? 0 : -n);
  });
  X.read(id);
};
// the other way: write(bytes) answers when they are gone, true as long as somebody may read more
class Feed {
  constructor(fd) { Y.nonblock(fd, 1); this.id = X.open(fd); N.conn.set(this.id, (k, n) => this.said(n >= 0)); }
  said(ok) { const w = this.wait; this.wait = undefined; if (!ok) this.close(); if (w) { N.held.n--; w(ok); } }
  write(b) {
    if (!this.id) return false;
    const k = b.length ? X.send(this.id, b, 0, b.length) : 0;
    if (k < 0) { this.close(); return false; }
    if (k === b.length) return true;
    X.queue(this.id, b, k, b.length - k); N.held.n++;
    return new Promise(ok => { this.wait = ok; });
  }
  close() { if (this.id) { N.conn.delete(this.id); X.close(this.id, 0); this.id = 0; if (this.wait) this.said(false); } }
}
async function spawn(it, env, argv, cin, out, err, started) {
  const e = {}, its = [], ours = [];
  for (const [k, v] of env.exp) if (!env.local.has(k)) e[k] = v;
  for (const [k, v] of env.local) e[k] = v;
  const pair = () => { const p = Y.pipe(); if (typeof p === "number") throw N.sysError(-p, "pipe"); ours.push(p[0]); its.push(p[1]); return p; };
  let i = SAME, o = wire(out), r = wire(err), into = -1, feed, left = 1;
  const reads = [];
  try {
    if (cin) { if (cin.fd !== undefined) i = cin.fd; else if (cin.bytes && !cin.bytes.length) i = NONE; else { feed = cin.bytes; const p = Y.pipe(2); if (typeof p === "number") throw N.sysError(-p, "pipe"); i = p[0]; into = p[1]; its.push(i); ours.push(into); } }
    if (o === undefined) { const p = pair(); o = p[1]; reads.push([p[0], out]); if (err === out) r = o; }
    if (r === undefined) { const p = pair(); r = p[1]; reads.push([p[0], err]); }
  } catch (x) { its.forEach(shut); ours.forEach(shut); return failing({ err }, "bun: " + words(x) + "\n"); }
  let code = 0, bad = 0, gone = false, pid, one, feeder;    // bad: what the system said when the output could not be read, which is then the exit code
  const ended = c => { code = c; gone = true; feeder?.close(); alive--; it.live.delete(pid); one(); };
  for (;;) {
    try { pid = begin(argv, e, env.cwd, [i, o, r], ended); break; } catch (x) {
      // the engine's table of children is full: ours end, and then there is room
      if (x?.code === "EAGAIN" && alive > 0 && !it.failed) { await pause(1); continue; }
      its.forEach(shut); ours.forEach(shut);
      if (x?.errno === undefined) throw x;
      return failing({ err }, "bun: " + words(x) + ": " + argv[0] + "\n");
    }
  }
  its.forEach(shut);
  started();
  it.live.add(pid);
  alive++;
  if (into >= 0) (async () => {
    // what it reads is written as the pipe has room; a body that fails is the failure of the script
    const f = feeder = new Feed(into), give = async b => !it.failed && !gone && await f.write(b) && !it.failed && !gone;
    try {
      if (feed) await give(feed);
      else for (;;) { const x = await cin.rd.read(); if (x.done || !await give(typeof x.value === "string" ? enc(x.value) : N.bytesOf(x.value))) break; }
    } catch (e) { it.fail(e); }
    f.close();
    cin.stop?.();
  })();
  await new Promise(ok => {
    left += reads.length;
    one = e => { if (e) bad = e; if (--left === 0) ok(); };
    for (const [fd, sink] of reads) drain(fd, sink, one);
  });
  return bad || code;
}

// ---- the commands that run here. (what it was called with and where it writes, its arguments): the exit code
const WRITE_CODE = new Set(["echo", "which", "cat", "rm"]);
const finish = async (c, sink, s, code) => { const rc = await sink.write(typeof s === "string" ? enc(s) : s); return rc && sink instanceof FdOut ? c.name === "echo" || c.name === "which" ? 65536 - rc : WRITE_CODE.has(c.name) ? rc : 1 : code; };
const fail = (c, s) => finish(c, c.err, c.name + ": " + s, 1);
const badFlag = (c, flag, unsupported) => fail(c, (unsupported ? "unsupported option, please open a GitHub issue" : "illegal option") + " -- " + flag + "\n");
const ESCAPES = { "\\": 92, a: 7, b: 8, e: 27, E: 27, f: 12, n: 10, r: 13, t: 9, v: 11 };
const builtins = {
  true: async () => 0,
  false: async () => 1,
  pwd: (c, a) => a.length ? fail(c, "too many arguments\n") : finish(c, c.out, c.env.cwd + "\n", 0),
  exit(c, a) {
    if (!a.length) return 0;
    if (a.length > 1) return fail(c, "too many arguments\n");
    return /^\d+$/.test(a[0]) && a[0].length < 20 ? Number(BigInt(a[0]) % 256n) : fail(c, "numeric argument required\n");
  },
  basename(c, a) {
    if (!a.length) return finish(c, c.err, "usage: basename string\n", 1);
    return finish(c, c.out, a.map(p => (path.basename(p) || (p.replace(/[\/\\]+$/, "") || p)) + "\n").join(""), 0);
  },
  dirname(c, a) {
    if (!a.length) return finish(c, c.err, "usage: dirname string\n", 1);
    return finish(c, c.out, a.map(p => (path.dirname(p) || ".") + "\n").join(""), 0);
  },
  cd(c, a) {
    let dir;
    if (a.length > 1) return fail(c, "too many arguments\n");
    try {
      if (!a.length) { dir = c.env.home(); if (dir === "") return fail(c, "HOME not set\n"); c.env.chdir(dir); }
      else if (a[0] === "-") { dir = c.env.prev; c.env.chdir(dir); dir = c.env.prev; }
      else { dir = a[0]; c.env.chdir(dir); }
    } catch (e) {
      if (e.code === "ENOTDIR" || e.code === "ENOENT") return fail(c, "not a directory: " + dir + "\n");
      if (e.code === "ENAMETOOLONG") return fail(c, "file name too long\n");
      return fail(c, words(e) + ": " + dir + "\n");
    }
    return 0;
  },
  echo(c, a) {
    let nl = true, esc = false, at = 0;
    for (; at < a.length && a[at].length < 64 && /^-[neE]+$/.test(a[at]); at++) for (const ch of a[at].slice(1)) { if (ch === "n") nl = false; else esc = ch === "e"; }
    const parts = [], n = a.length;
    for (let i = at; i < n; i++) {
      const s = a[i];
      if (i > at) parts.push(enc(" "));
      if (esc) {
        const b = enc(s), o = [];
        let stop = false;
        for (let k = 0; k < b.length; k++) {
          if (b[k] !== 92 || k + 1 >= b.length) { o.push(b[k]); continue; }
          const ch = String.fromCharCode(b[++k]);
          if (ch === "c") { stop = true; break; }
          if (Object.hasOwn(ESCAPES, ch)) o.push(ESCAPES[ch]);
          else if (ch === "0") { let v = 0, d = 0; while (d < 3 && k + 1 < b.length && b[k + 1] >= 48 && b[k + 1] <= 55) { v = v * 8 + b[++k] - 48 & 255; d++; } o.push(v); }
          else if (ch === "x" && k + 1 < b.length && /[\da-fA-F]/.test(String.fromCharCode(b[k + 1]))) { let h = ""; while (h.length < 2 && k + 1 < b.length && /[\da-fA-F]/.test(String.fromCharCode(b[k + 1]))) h += String.fromCharCode(b[++k]); o.push(parseInt(h, 16)); }
          else o.push(92, b[k]);
        }
        parts.push(Buffer.from(o));
        if (stop) { nl = false; break; }
      } else if (i === n - 1) { if (s.endsWith("\n")) nl = false; let e = s.length; while (e > 1 && s.charCodeAt(e - 1) === 10) e--; parts.push(enc(e < s.length ? s.slice(0, e) + "\n" : s)); }
      else parts.push(enc(s));
    }
    if (nl) parts.push(enc("\n"));
    return finish(c, c.out, Buffer.concat(parts), 0);
  },
  export(c, a) {
    if (!a.length) return finish(c, c.out, [...c.env.exp].sort((x, y) => Buffer.compare(enc(x[0]), enc(y[0]))).map(([k, v]) => k + "=" + v + "\n").join(""), 0);
    for (const s of a) { if (s === "") continue; const eq = s.indexOf("="); if (eq >= 0) c.env.export(s.slice(0, eq), s.slice(eq + 1)); else c.env.export(s, c.env.local.get(s)); }
    return 0;
  },
  async which(c, a) {
    if (!a.length) return finish(c, c.out, "\n", 1);
    const fd = c.out instanceof FdOut, PATH = c.env.exp.get("PATH") ?? "";
    let missing = false, all = "";
    for (const s of a) {
      const p = N.which(s, { PATH, cwd: c.env.cwd });
      const line = p !== null ? p + "\n" : (fd ? "" : "which: ") + s + " not found\n";
      if (p === null) missing = true;
      if (fd) { const rc = await c.out.write(enc(line)); if (rc) return 65536 - rc; } else all += line;
    }
    if (!fd) await c.out.write(enc(all));
    return missing ? 1 : 0;
  },
  seq(c, a) {
    let sep = "\n", term = "", at = 0;
    for (; at < a.length; at++) {
      const s = a[at];
      if (s === "-s" || s === "--separator") { if (at + 1 >= a.length) return fail(c, "option requires an argument -- s\n"); sep = a[++at]; }
      else if (s === "-t" || s === "--terminator") { if (at + 1 >= a.length) return fail(c, "option requires an argument -- t\n"); term = a[++at]; }
      else if (s.startsWith("-s")) sep = s.slice(2);
      else if (s.startsWith("-t")) term = s.slice(2);
      else if (s !== "-w" && s !== "--fixed-width") break;
    }
    const rest = a.slice(at), v = [0, 0, 0];
    if (!rest.length) return finish(c, c.err, "usage: seq [-w] [-f format] [-s string] [-t string] [first [incr]] last\n", 1);
    for (let i = 0; i < 3 && i < rest.length; i++) { const x = /^[+-]?(\d+\.?\d*([eE][+-]?\d+)?|\.\d+([eE][+-]?\d+)?)$/.test(rest[i]) ? Math.fround(Number(rest[i])) : NaN; if (!Number.isFinite(x)) return fail(c, "invalid argument\n"); v[i] = x; }
    let start, incr, end;
    if (rest.length === 1) { start = 1; end = v[0]; incr = start > end ? -1 : 1; } else if (rest.length === 2) { start = v[0]; end = v[1]; incr = start > end ? -1 : 1; } else [start, incr, end] = v;
    if (incr === 0) return fail(c, "zero increment\n");
    if (start > end && incr > 0) return fail(c, "needs negative decrement\n");
    if (start < end && incr < 0) return fail(c, "needs positive increment\n");
    const o = [];
    for (let x = start; incr > 0 ? x <= end : x >= end;) { o.push(f32(x), sep); const y = Math.fround(x + incr); if (y === x) break; x = y; }
    o.push(term);
    return finish(c, c.out, o.join(""), 0);
  },
  async yes(c, a) {
    const line = enc(a.length ? a.join(" ") + "\n" : "y\n"), chunk = Buffer.concat(Array(Math.max(1, Math.floor(8192 / line.length))).fill(line));
    for (let n = 0; ; n++) {
      if (c.it.failed) return 1;
      const rc = await c.out.write(chunk);
      if (rc) return c.out instanceof FdOut ? 1 : fail(c, N.sysError(rc, "write").code + "\n");
      if (!(c.out instanceof FdOut && c.out.pipe) && n % 4 === 3 || n % 64 === 63) await pause(0);
    }
  },
};
// ---- what a command that runs here reads: next() gives the bytes that came, null at the end, or throws
const block = new Uint8Array(65536);
const reading = cin => {
  if (cin?.bytes) { let b = cin.bytes; return { next: async () => { const r = b; b = null; return r && r.length ? r : null; } }; }
  if (cin?.rd) return { next: async () => { const x = await cin.rd.read(); return x.done ? null : typeof x.value === "string" ? enc(x.value) : N.bytesOf(x.value); } };
  const fd = cin ? cin.fd : 0, s = Y.stat(fd, true), plain = typeof s !== "number" && (s[2] & 61440) === 32768;
  const once = () => { const n = Y.read(fd, block, 0, block.length, -1); if (n === -EAGAIN) return undefined; if (n < 0) throw N.sysError(n, "read"); return n === 0 ? null : Buffer.from(block.subarray(0, n)); };
  if (plain) return { next: async () => once() };
  return { next: () => new Promise((ok, bad) => { let got = false; N.watch({ ref: true, fds: () => got ? [] : [fd], ready() { try { const b = once(); if (b !== undefined) { got = true; ok(b); } } catch (e) { got = true; bad(e); } }, check: () => got, over: () => got }); }) };
};
const flagged = /^(1|true)$/i.test(process.env.BUN_ENABLE_EXPERIMENTAL_SHELL_BUILTINS ?? "");
const here = name => Object.hasOwn(builtins, name) && (win || flagged || name !== "cat" && name !== "cp");
builtins.cat = async (c, a) => {
  const [flags] = splitFlags(a);
  if (flags.length) { const f = flags[0]; return f.length <= 1 ? badFlag(c, f) : "benstuv".includes(f[1]) ? badFlag(c, f.slice(0, 2), true) : badFlag(c, f.slice(2)); }
  const copy = async cin => {
    const r = reading(cin);
    for (;;) {
      let b;
      try { b = await r.next(); } catch (e) { if (typeof e?.errno !== "number") throw e; return Math.abs(e.errno); }
      if (b === null) return 0;
      const rc = await c.out.write(b);
      if (rc) return c.out instanceof FdOut ? rc : 0;
      if (c.it.failed) return 1;
    }
  };
  if (!a.length) return copy(c.in);
  for (const p of a) {
    let fd;
    try { fd = fs.openSync(c.env.abs(p), "r"); } catch (e) { return finish(c, c.err, taskError(c, e, p), 1); }
    try { const rc = await copy({ fd }); if (rc) return rc; } finally { shut(fd); }
  }
  return 0;
};

// ---- the commands about files. Bun gives each operand to a thread; here they go one after the other.
const splitFlags = a => { let n = 0; while (n < a.length && a[n].startsWith("-")) n++; return [a.slice(0, n), a.slice(n)]; };
const taskError = (c, e, p) => c.name + ": " + (p === undefined || p === "" ? "" : p + ": ") + (WORDS[e.code] ?? "unknown error " + Math.abs(e.errno ?? 0)) + "\n";
const under = (dir, name) => dir.endsWith("/") || win && dir.endsWith("\\") ? dir + name : dir + "/" + name;
const batch = async (c, list, one) => {
  let failed = false;
  for (const x of list) { if (c.it.failed) break; const r = one(x); if (r.err) { failed = true; await put(c.err, r.err); } if (r.out) await put(c.out, r.out); }
  return failed ? 1 : 0;
};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const longLine = (name, s, now) => {
  const m = s.mode, kind = { 16384: "d", 40960: "l", 24576: "b", 8192: "c", 4096: "p", 49152: "s" }[m & 61440] ?? "-";
  const three = (r, w, x, sp, ch) => (m & r ? "r" : "-") + (m & w ? "w" : "-") + (m & sp ? m & x ? ch : ch.toUpperCase() : m & x ? "x" : "-");
  const secs = Math.max(0, Math.floor(s.mtimeMs / 1000)), d = new Date(secs * 1000), two = v => String(v).padStart(2, "0");
  const recent = secs > Math.max(0, now - 15552000) && secs <= now + 15552000;
  const when = MONTHS[d.getUTCMonth()] + " " + two(d.getUTCDate()) + (recent ? " " + two(d.getUTCHours()) + ":" + two(d.getUTCMinutes()) : "  " + String(d.getUTCFullYear()).padStart(4, " "));
  return kind + three(256, 128, 64, 2048, "s") + three(32, 16, 8, 1024, "s") + three(4, 2, 1, 512, "t") + " " + String(s.nlink).padStart(3) + " " + String(s.uid).padStart(5) + " " + String(s.gid).padStart(5) + " " + String(s.size).padStart(8) + " " + when + " " + name + "\n";
};
const pathError = (e, p) => { const x = new Error(e.message); x.code = e.code; x.errno = e.errno; x.at = p; return x; };
Object.assign(builtins, {
  async ls(c, a) {
    const [flags, paths] = splitFlags(a);
    let dots = 0, only = false, long = false, deep = false, failed = false;
    for (const f of flags) {
      if (f.length < 2) return badFlag(c, f);
      for (const ch of f.slice(1)) { if (ch === "a") dots = 2; else if (ch === "A") dots = 1; else if (ch === "d") only = true; else if (ch === "l") long = true; else if (ch === "R") deep = true; else if (!"r1bBcCDfFgGhHiIkLmnNopqQsStTuUvwxXZ".includes(ch)) return badFlag(c, f[1]); }
    }
    const now = Math.floor(Date.now() / 1000), queue = paths.length ? paths.map(p => [p, paths.length > 1]) : [[".", false]];
    const one = (p, head) => {
      let list, full;
      try { full = c.env.abs(p); } catch (e) { return { err: taskError(c, e, p) }; }
      try { list = fs.readdirSync(full, { withFileTypes: true }); } catch (e) {
        try { if (fs.statSync(full).isDirectory()) return { err: taskError(c, e, p) }; } catch (e2) { if (e2.code !== "ENOENT" && e2.code !== "ELOOP") return { err: taskError(c, e2, p) }; }
        try { const s = fs.lstatSync(full); return { out: long ? longLine(p, s, now) : p + "\n" }; } catch (e3) { return { err: taskError(c, e3, p) }; }
      }
      if (only) return { out: p + "\n" };
      let out = head ? p + ":\n" : "";
      const add = name => {
        if (dots === 0 ? name[0] === "." : dots === 1 && (name === "." || name === "..")) return;
        if (!long) { out += name + "\n"; return; }
        try { out += longLine(name, fs.lstatSync(under(full, name)), now); } catch { out += "?????????? ? ? ? ?            ? " + name + "\n"; }
      };
      add("."); add("..");
      for (const d of list) { add(d.name); if (deep && d.isDirectory()) queue.push([under(p, d.name), true]); }
      return { out };
    };
    while (queue.length && !c.it.failed) { const [p, head] = queue.shift(), r = one(p, head); if (r.err) { failed = true; await put(c.err, r.err); } if (r.out) await put(c.out, r.out); }
    return failed ? 1 : 0;
  },
  mkdir(c, a) {
    const [flags, dirs] = splitFlags(a);
    let parents = false, verbose = false;
    for (const f of flags) {
      if (f === "-") return badFlag(c, f);
      if (f === "--mode") return badFlag(c, f, true);
      if (f === "--parents") parents = true; else if (f === "--vebose") verbose = true;
      else for (let i = 1; i < f.length; i++) { const ch = f[i]; if (ch === "m") return badFlag(c, "-m ", true); if (ch === "p") parents = true; else if (ch === "v") verbose = true; else return badFlag(c, f.slice(i + 1)); }
    }
    if (!dirs.length) return finish(c, c.err, "usage: mkdir [-pv] [-m mode] directory_name ...\n", 1);
    return batch(c, dirs, d => {
      const full = path.isAbsolute(d) ? d : path.join(c.env.cwd, d), made = [];
      const deep = p => {
        try { fs.mkdirSync(p); made.push(p); } catch (e) {
          if (e.code === "ENOENT") { const up = path.dirname(p); if (up === p) throw e; deep(up); fs.mkdirSync(p); made.push(p); }
          else if (e.code !== "EEXIST" || !fs.statSync(p).isDirectory()) throw e;
        }
      };
      const out = () => verbose ? made.map(p => p + "\n").join("") : "";
      try { if (enc(full).length >= 4096) throw sysErr("ENAMETOOLONG", "mkdir"); if (parents) deep(full); else { fs.mkdirSync(full); made.push(full); } } catch (e) { return { err: taskError(c, e, full), out: out() }; }
      return { out: out() };
    });
  },
  touch(c, a) {
    const [flags, files] = splitFlags(a);
    if (flags.length) {
      const f = flags[0];
      if (f.length <= 1) return badFlag(c, f);
      if (f === "--no-create" || f === "--date") return badFlag(c, f, true);
      if (f === "--reference" || f === "--time") return badFlag(c, "--reference=FILE", true);
      return "acdhmrt".includes(f[1]) ? badFlag(c, f.slice(0, 2), true) : badFlag(c, f.slice(2));
    }
    if (!files.length) return finish(c, c.err, "usage: touch [-A [-][[hh]mm]SS] [-achm] [-r file] [-t [[CC]YY]MMDDhhmm[.SS]]\n       [-d YYYY-MM-DDThh:mm:SS[.frac][tz]] file ...\n", 1);
    return batch(c, files, f => {
      const full = path.isAbsolute(f) ? path.join(f) : path.join(c.env.cwd, f), now = Date.now() / 1000;
      try { fs.utimesSync(full, now, now); } catch (e) {
        if (e.code !== "ENOENT") return { err: taskError(c, e, full) };
        try { fs.closeSync(fs.openSync(full, "a", 0o664)); } catch (e2) { return { err: taskError(c, e2, full) }; }
      }
      return {};
    });
  },
  rm(c, a) {
    const [flags, paths] = splitFlags(a);
    let force = false, ask = false, deep = false, verbose = false, empty = false;
    for (const f of flags) {
      if (f === "--preserve-root" || f === "--no-preserve-root") continue;
      if (f === "--recursive") deep = true; else if (f === "--verbose") verbose = true; else if (f === "--dir") empty = true; else if (f === "--interactive=never") ask = false; else if (f === "--interactive=once" || f === "--interactive=always") ask = true;
      else if (f[1] === "-") return badFlag(c, "-");
      else for (const ch of f.slice(1)) { if (ch === "f") { force = true; ask = false; } else if (ch === "r" || ch === "R") deep = true; else if (ch === "v") verbose = true; else if (ch === "d") empty = true; else if (ch === "i" || ch === "I") ask = true; else return badFlag(c, f.slice(1)); }
    }
    if (!paths.length) return finish(c, c.err, "usage: rm [-f | -i] [-dIPRrvWx] file ...\n       unlink [--] file\n", 1);
    if (ask) return fail(c, "\"-i\" is not supported yet");
    for (const p of paths) { const r = path.isAbsolute(p) ? p : path.join(c.env.cwd, p), whole = path.resolve(r), up = path.dirname(whole); if (up === whole || up.length === 1) return fail(c, "\"" + r + "\" may not be removed\n"); }
    return batch(c, paths, p => {
      let out = "";
      const said = q => { if (verbose) out += q + "\n"; };
      const forgive = (e, q) => { if (e.code !== "ENOENT" || !force) throw pathError(e, q); said(q); };
      const isDir = q => { try { return fs.lstatSync(c.env.abs(q)).isDirectory(); } catch { return false; } };
      // true when it is gone, false when it is a directory
      const file = q => { try { fs.unlinkSync(c.env.abs(q)); said(q); } catch (e) { if (e.code === "EISDIR" || (e.code === "EPERM" && process.platform !== "linux" || e.code === "EACCES" && win) && isDir(q)) return false; forgive(e, q); } return true; };
      const tree = q => {
        let list;
        try { list = fs.readdirSync(c.env.abs(q), { withFileTypes: true }); } catch (e) { if (e.code === "ENOTDIR") file(q); else forgive(e, q); return; }
        for (const d of list) { const k = under(q, d.name); if (d.isDirectory() || !file(k)) tree(k); }
        try { fs.rmdirSync(c.env.abs(q)); said(q); } catch (e) { if (e.code === "ENOENT") forgive(e, q); else throw pathError(e, q); }
      };
      try {
        if (!file(p)) {
          if (deep) tree(p);
          else if (!empty) throw pathError({ code: "EISDIR" }, p);
          else try { fs.rmdirSync(c.env.abs(p)); said(p); } catch (e) { if (e.code === "ENOTDIR") file(p); else forgive(e, p); }
        }
      } catch (e) { if (e.at === undefined) throw e; return { err: taskError(c, e, e.at), out }; }
      return { out };
    });
  },
  mv(c, a) {
    const [flags, ops] = splitFlags(a);
    let keep = false;
    for (const f of flags) for (const ch of f.slice(1)) { if (ch === "n") keep = true; else if (ch === "f") keep = false; else if (!"hiv".includes(ch)) return badFlag(c, "-"); }
    if (ops.length < 2) return finish(c, c.err, "usage: mv [-f | -i | -n] [-hv] source target\n       mv [-f | -i | -n] [-v] source ... directory\n", 1);
    const target = ops[ops.length - 1], sources = ops.slice(0, -1);
    let dir = false, T = "";
    try { T = c.env.abs(target); dir = fs.statSync(T).isDirectory(); } catch (e) {
      if (e.code !== "ENOENT" && e.code !== "ENOTDIR") return fail(c, target + ": " + words(e) + "\n");
      if (e.code === "ENOENT" && sources.length > 1) return fail(c, target + ": No such file or directory\n");
    }
    if (!dir && sources.length > 1) return fail(c, target + " is not a directory\n");
    const same = (x, y) => x.ino !== 0 && x.dev === y.dev && x.ino === y.ino;
    // the directory that `to` is made in, which is not the source nor inside it: up by ".." to the root
    const madeIn = (to, s) => {
      let at = path.dirname(to), d = fs.statSync(at), below = d;
      if (same(s, d)) throw sysErr("EINVAL", "rename");
      while (at.length < 4096) {
        at += "/..";
        let up;
        try { up = fs.statSync(at); } catch { break; }
        if (up.dev === below.dev && up.ino === below.ino) break;
        if (same(s, up)) throw sysErr("EINVAL", "rename");
        below = up;
      }
      return d;
    };
    const across = (from, to, output) => {
      const s = fs.lstatSync(from);
      if (output && s.isDirectory() && same(s, output)) throw sysErr("EINVAL", "rename");
      try { const d = fs.lstatSync(to); if (d.dev === s.dev && d.ino === s.ino) return; } catch {}
      if (s.isSymbolicLink()) { const l = fs.readlinkSync(from); try { fs.unlinkSync(to); } catch {} fs.symlinkSync(l, to); fs.unlinkSync(from); return; }
      if (s.isDirectory()) {
        const names = fs.readdirSync(from);    // before anything is made: a directory that cannot be read stays alone
        output ??= madeIn(to, s);
        try { fs.mkdirSync(to, s.mode & 0o7777 | 0o700); } catch (e) { if (e.code !== "EEXIST") throw e; fs.rmdirSync(to); fs.mkdirSync(to, s.mode & 0o7777 | 0o700); }
        for (const name of names) across(under(from, name), under(to, name), output);
        try { fs.chmodSync(to, s.mode & 0o7777); } catch {}
        fs.rmdirSync(from);
        return;
      }
      if (!s.isFile()) throw sysErr("ENOTSUP", "rename");
      try { fs.unlinkSync(to); } catch {}
      fs.copyFileSync(from, to);
      try { fs.chmodSync(to, s.mode & 0o7777); } catch {}
      fs.unlinkSync(from);
    };
    const rename = (src, from, to) => {
      if (keep) { let there = true; try { fs.lstatSync(to); } catch { there = false; } if (there) { try { fs.lstatSync(from); } catch (e) { throw pathError(e, src); } return; } }
      try { fs.renameSync(from, to); } catch (e) { if (e.code !== "EXDEV") throw e; try { across(from, to); } catch (e2) { throw e2.at === undefined ? pathError(e2, src) : e2; } }
    };
    for (const src of sources) {
      let e;
      if (dir) { const base = path.basename(src); try { if (base === "" || base === "." || base === "..") throw sysErr("ENOENT", "rename"); rename(src, c.env.abs(src), under(T, base)); } catch (x) { e = pathError(x, path.join(target, base)); } }
      else try { if (T === "") throw sysErr("ENOENT", "rename"); rename(src, c.env.abs(src), T); } catch (x) { e = x.at !== undefined ? x : pathError(x, x.code === "ENOTDIR" ? target : src); }
      if (e) return finish(c, c.err, taskError(c, e, e.at), Math.abs(e.errno ?? Y.errno(e.code)) || 1);
    }
    return 0;
  },
});
// cp, after builtin/cp.rs; the copy itself is what node:fs cp does there: links stay links, a missing directory is made
const SKIP = Symbol("skip"), LONGEST = win ? 32767 : process.platform === "linux" ? 4096 : 1024;
builtins.cp = (c, a) => {
  const [flags, ops] = splitFlags(a);
  let deep = false, verbose = false, keep = false;
  for (const f of flags) {
    const k = f[1];
    if (k === undefined) return badFlag(c, f);
    if ("fHiLP".includes(k)) return badFlag(c, f.slice(0, 2), true);
    if (k === "p") return badFlag(c, "-P", true);
    if (!"Rvn".includes(k)) return badFlag(c, f.slice(1));
    for (const ch of f) { if (ch === "R") deep = true; else if (ch === "v") verbose = true; else if (ch === "n") keep = true; }
  }
  if (ops.length < 2) return finish(c, c.err, "usage: cp [-R [-H | -L | -P]] [-fi | -n] [-aclpsvXx] source_file target_file\n       cp [-R [-H | -L | -P]] [-fi | -n] [-aclpsvXx] source_file ... target_directory\n", 1);
  const target = ops[ops.length - 1];
  const say = s => ({ say: s }), sys = (e, p) => say(words(e) + (p ? ": " + p : ""));
  const sized = p => { if (Buffer.byteLength(p) >= LONGEST) throw sys({ code: "ENAMETOOLONG" }, p); return p; };
  const resolve = op => { if (op === "") throw sys({ code: "ENOENT" }); return sized(path.isAbsolute(op) ? path.join(op) : path.join(c.env.cwd, op)); };
  const there = p => { try { fs.lstatSync(p); return true; } catch { return false; } };
  const same = (x, y) => x.ino !== 0 && x.ino === y.ino && x.dev === y.dev;
  return batch(c, ops.slice(0, -1), s => {
    let out = "";
    const said = (x, y) => { if (verbose) out += x + " -> " + y + "\n"; };
    const make = (how, from, to) => {
      try { how(); } catch (e) {
        if (e.code !== "ENOENT") throw sys(e, to);
        if (!there(from)) throw sys(e, from);
        try { fs.mkdirSync(path.dirname(to), { recursive: true }); how(); } catch (e2) { throw sys(e2, to); }
      }
    };
    const one = (from, to, st) => {
      if (st.isDirectory()) {
        said(from, to);
        let names;
        try { names = fs.readdirSync(from); } catch (e) { throw sys(e, from); }
        try { fs.mkdirSync(to, { recursive: true }); } catch (e) { throw sys(e, to); }
        for (const n of names) { const f = under(from, n); let s2; try { s2 = fs.lstatSync(f); } catch (e) { throw sys(e, f); } one(f, under(to, n), s2); }
        return;
      }
      if (keep && there(to)) return;
      if (st.isSymbolicLink()) {
        const l = path.resolve(path.dirname(from), fs.readlinkSync(from));
        make(() => { try { fs.symlinkSync(l, to); } catch (e) { if (e.code !== "EEXIST") throw e; fs.unlinkSync(to); fs.symlinkSync(l, to); } }, from, to);
      } else make(() => fs.copyFileSync(from, to), from, to);
      said(from, to);
    };
    const check = (src, tgt, appended) => {
      let ss, ts;
      try { ss = fs.lstatSync(src); } catch { return; }
      const srcDir = ss.isDirectory(), shown = () => appended === undefined ? target : under(target, appended);
      try { ts = fs.lstatSync(tgt); } catch {}
      if (ts) {
        if (keep && !srcDir) return SKIP;
        if (same(ss, ts) || src === tgt) { if (keep || appended !== undefined || src !== tgt) return SKIP; throw say(s + " and " + shown() + " are identical (not copied)"); }
        if (srcDir && !ts.isDirectory()) throw say("cannot overwrite non-directory " + shown() + " with directory " + s);
        if (!srcDir && ts.isDirectory()) throw say("cannot overwrite directory " + shown() + " with non-directory " + s);
      }
      if (!srcDir) return;
      const into = () => say("cannot copy a directory, '" + s + "', into itself, '" + shown() + "'");
      let from = src;
      while (from.length > 1 && (from.endsWith("/") || win && from.endsWith("\\"))) from = from.slice(0, -1);
      if (tgt.length > from.length + 1 && tgt.startsWith(from) && (tgt[from.length] === "/" || win && tgt[from.length] === "\\")) throw into();
      const stop = path.dirname(from);
      for (let p = path.dirname(tgt); p !== stop;) {
        let st;
        try { st = fs.statSync(p); } catch {}
        if (st && same(ss, st)) throw into();
        const up = path.dirname(p);
        if (up === p) break;
        p = up;
      }
    };
    try {
      const src = resolve(s);
      let tgt = resolve(target), srcDir, tgtDir, exists = true, appended;
      try { srcDir = fs.lstatSync(src).isDirectory(); } catch (e) { throw sys(e, src); }
      if (srcDir && !deep) throw say(s + " is a directory (not copied)");
      try { tgtDir = fs.lstatSync(tgt).isDirectory(); } catch (e) { if (e.code !== "ENOENT") throw sys(e, tgt); exists = false; tgtDir = tgt.endsWith("/") || win && tgt.endsWith("\\"); }
      const join = () => { appended = path.basename(src); tgt = sized(path.join(tgt, appended)); };
      if (!srcDir && !tgtDir && ops.length === 2) {}
      else if (deep) { if (exists) join(); else if (ops.length !== 2) throw say("directory " + target + " does not exist"); }
      else { if (!exists || !tgtDir) throw say(target + " is not a directory"); join(); }
      if (check(src, tgt, appended) === SKIP) return { out };
      one(src, tgt, fs.lstatSync(src));
    } catch (e) { if (e?.say === undefined) throw e; return { err: "cp: " + e.say + "\n", out }; }
    return { out };
  });
};
// a number as Rust prints an f32: the shortest text that reads back to it
const f32 = x => { if (Number.isInteger(x) && Math.abs(x) < 1e16) return String(x); for (let p = 1; p < 10; p++) { const s = x.toPrecision(p); if (Math.fround(Number(s)) === x) return String(Number(s)); } return String(x); };

// ---- a script from start to end
// one buffer with memory of its own
const all = l => l.length === 1 && l[0].length === l[0].buffer.byteLength ? l[0] : Buffer.concat(l);
function start(parsed, resolve, reject, argv) {
  const root = new Env();
  const it = { failed: false, live: new Set(), stops: new Set(), objs: parsed.objs, big: parsed.big, argv, io: null, fail(e) { if (it.failed) return; it.failed = true; for (const pid of it.live) Y.kill(pid, 9); for (const f of it.stops) f(); reject(e); } };
  if (parsed.env) root.exp = new Names(parsed.env); else for (const k of Object.keys(process.env)) root.exp.set(k, String(process.env[k]));
  root.cwd = root.prev = process.cwd();
  if (parsed.cwd !== undefined) root.chdir(parsed.cwd, true);
  // the buffers of the script stay attached while it runs, and what the first command reads from one is what is in it now
  const held = [];
  for (const v of parsed.objs) if (isBytes(v)) { const b = N.bufInfo(v, 0) !== undefined ? v : v.buffer; N.pin(b, 1); held.push(b); }
  const free = () => { for (const b of held.splice(0)) N.pin(b, -1); };
  const ok = resolve, bad = reject;
  resolve = (...a) => { free(); ok(...a); };
  reject = e => { free(); bad(e); };
  let head = parsed.ast.stmts[0]?.exprs[0];
  while (head?.binary) head = head.binary.left;
  for (const x of head?.cmd ? [head.cmd] : head?.pipeline ? head.pipeline.items.map(i => i.cmd) : []) {
    const r = x?.redirect_file?.jsbuf, v = r && x.redirect.stdin ? parsed.objs[r.idx] : undefined;
    if (isBytes(v)) (it.snap ??= new Map()).set(r.idx, N.bytesOf(v).slice());
  }
  it.io = { in: null, out: parsed.quiet ? new Mem(root.out) : new FdOut(1, root.out, false, it), err: parsed.quiet ? new Mem(root.err) : new FdOut(2, root.err, false, it) };
  script(it, root, parsed.ast, it.io).then(code => { if (!it.failed) resolve(code, all(root.out), all(root.err)); }, e => it.fail(e));
}

// ---- what a program sees: Bun's src/js/builtins/shell.ts
function lazyBufferToHumanReadableString() { return this.toString(); }
class ShellError extends Error {
  #output = undefined;
  info; exitCode; stdout; stderr;
  constructor() { super(""); }
  initialize(output, code) {
    this.message = `Failed with exit code ${code}`;
    this.#output = output;
    this.name = "ShellError";
    Object.defineProperty(this, "info", { value: { exitCode: code, stderr: output.stderr, stdout: output.stdout }, writable: true, enumerable: false, configurable: true });
    this.info.stdout.toJSON = lazyBufferToHumanReadableString;
    this.info.stderr.toJSON = lazyBufferToHumanReadableString;
    this.stdout = output.stdout;
    this.stderr = output.stderr;
    this.exitCode = code;
  }
  text(encoding) { return this.#output.text(encoding); }
  json() { return this.#output.json(); }
  arrayBuffer() { return this.#output.arrayBuffer(); }
  bytes() { return this.#output.bytes(); }
  blob() { return this.#output.blob(); }
}
class ShellOutput {
  stdout; stderr; exitCode;
  constructor(stdout, stderr, exitCode) { this.stdout = stdout; this.stderr = stderr; this.exitCode = exitCode; }
  text(encoding) { return this.stdout.toString(encoding); }
  json() { return JSON.parse(this.stdout.toString()); }
  arrayBuffer() { return this.stdout.buffer; }
  bytes() { return new Uint8Array(this.arrayBuffer()); }
  blob() { return new Blob0([this.stdout]); }
}
let defaultEnv = process.env || {}, defaultCwd;
const originalDefaultEnv = defaultEnv;
class ShellPromise extends Promise {
  #args = undefined; #hasRun = false; #throws = true; #resolve; #reject;
  constructor(args, throws) {
    let potentialError = new ShellError(), resolve, reject;
    super((res, rej) => {
      resolve = (code, stdout, stderr) => {
        const out = new ShellOutput(stdout, stderr, code);
        if (this.#throws && code !== 0) { potentialError.initialize(out, code); rej(potentialError); } else { potentialError = undefined; res(out); }
      };
      reject = error => { potentialError = undefined; rej(error); };
    });
    this.#throws = throws;
    this.#args = args;
    this.#hasRun = false;
    this.#resolve = resolve;
    this.#reject = reject;
  }
  cwd(newCwd) {
    this.#throwIfRunning();
    if (typeof newCwd === "undefined" || newCwd === "." || newCwd === "" || newCwd === "./") newCwd = defaultCwd ?? process.cwd();
    this.#args.setCwd(newCwd);
    return this;
  }
  env(newEnv) {
    this.#throwIfRunning();
    if (typeof newEnv === "undefined") newEnv = defaultEnv;
    this.#args.setEnv(newEnv);
    return this;
  }
  #run() {
    if (!this.#hasRun) {
      this.#hasRun = true;
      try { const a = this.#args; this.#args = undefined; start(a, this.#resolve, this.#reject); } catch (e) { this.#args = undefined; this.#reject(e); }
    }
  }
  #quiet(isQuiet = true) { this.#throwIfRunning(); this.#args.setQuiet(isQuiet); return this; }
  quiet(isQuiet) { return this.#quiet(isQuiet ?? true); }
  nothrow() { this.#throws = false; return this; }
  throws(doThrow) { this.#throws = !!doThrow; return this; }
  async text(encoding) { const { stdout } = await this.#quiet(true); return stdout.toString(encoding); }
  async json() { const { stdout } = await this.#quiet(true); return JSON.parse(stdout.toString()); }
  async *lines() { const { stdout } = await this.#quiet(true); if (win) yield* stdout.toString().split(/\r?\n/); else yield* stdout.toString().split("\n"); }
  async arrayBuffer() { const { stdout } = await this.#quiet(true); return stdout.buffer; }
  async bytes() { return this.arrayBuffer().then(x => new Uint8Array(x)); }
  async blob() { const { stdout } = await this.#quiet(true); return new Blob0([stdout]); }
  #throwIfRunning() { if (this.#hasRun) throw new Error("Shell is already running"); }
  run() { this.#run(); return this; }
  then(onfulfilled, onrejected) { this.#run(); return super.then(onfulfilled, onrejected); }
  static get [Symbol.species]() { return Promise; }
}
const cwdSymbol = Symbol("cwd"), envSymbol = Symbol("env"), throwsSymbol = Symbol("throws");
class ShellPrototype {
  env(newEnv) {
    if (typeof newEnv === "undefined" || newEnv === originalDefaultEnv) this[envSymbol] = originalDefaultEnv;
    else if (newEnv) this[envSymbol] = Object.assign({}, newEnv);
    else throw new TE("env must be an object or undefined");
    return this;
  }
  cwd(newCwd) {
    if (typeof newCwd === "undefined" || typeof newCwd === "string") { if (newCwd === "." || newCwd === "" || newCwd === "./") newCwd = defaultCwd ?? process.cwd(); this[cwdSymbol] = newCwd; }
    else throw new TE("cwd must be a string or undefined");
    return this;
  }
  nothrow() { this[throwsSymbol] = false; return this; }
  throws(doThrow) { this[throwsSymbol] = !!doThrow; return this; }
}
const template = (first, rest, self) => {
  if (first?.raw === undefined) throw new Error("Please use '$' as a tagged template function: $`cmd arg1 arg2`");
  const parsed = parseScript(first.raw, rest), cwd = self[cwdSymbol], env = self[envSymbol];
  if (cwd) parsed.setCwd(cwd);
  if (env) parsed.setEnv(env);
  return new ShellPromise(parsed, self[throwsSymbol]);
};
const BunShell = function BunShell(first, ...rest) { return template(first, rest, BunShell); };
function Shell() {
  if (!new.target) throw new TE("Class constructor Shell cannot be invoked without 'new'");
  const Shell = function Shell(first, ...rest) { return template(first, rest, Shell); };
  const prototype = new.target.prototype;
  Object.setPrototypeOf(Shell, prototype !== null && (typeof prototype === "object" || typeof prototype === "function") ? prototype : ShellPrototype.prototype);
  Object.defineProperty(Shell, "name", { value: "Shell", configurable: true, enumerable: true });
  Shell[cwdSymbol] = defaultCwd;
  Shell[envSymbol] = defaultEnv;
  Shell[throwsSymbol] = true;
  return Shell;
}
Shell.prototype = ShellPrototype.prototype;
Object.setPrototypeOf(Shell, ShellPrototype);
Object.setPrototypeOf(BunShell, ShellPrototype.prototype);
BunShell[cwdSymbol] = defaultCwd;
BunShell[envSymbol] = defaultEnv;
BunShell[throwsSymbol] = true;
Object.defineProperties(BunShell, {
  Shell: { value: Shell, enumerable: true }, ShellPromise: { value: ShellPromise, enumerable: true }, ShellError: { value: ShellError, enumerable: true },
  braces: { value: N.named("braces", function (s, o) {
    s = `${s}`;
    if (o != null && typeof o !== "object" && typeof o !== "function") throw N.coded(TE, "ERR_INVALID_ARG_TYPE", "BracesOptions must be an object");
    const how = o?.tokenize ? 1 : o?.parse ? 2 : 0;
    return !how && !s.includes("{") ? [s] : native.braces(s, how);
  }), enumerable: true, writable: true, configurable: true },
  escape: { value: N.named("escape", function (s) {
    // a half of a pair has no UTF-8: what needs no escaping does not go through it
    s = `${s}`;
    const w = s.toWellFormed(), e = native.escape(w);
    return e === w ? s : e;
  }), enumerable: true, writable: true, configurable: true },
});
// `bun run FILE.sh`: the text of a file as a script; the exit code
const runFile = (text, argv) => new Promise((ok, bad) => { const p = parseText(text, [], []); start(p, code => ok(code), bad, argv); });
const lexOrParse = (raw, args, tokens) => {
  // the template as Bun.$ reads it, then the tokens or the tree as JSON
  const b = build(raw, args), r = native.shell(b.src, b.strs, b.objs.length, tokens);
  if (r[0] === 2) throw new RangeError("Maximum call stack size exceeded.");
  if (r[0]) throw new Error(r[1]);
  return r[1];
};
return { $: BunShell, runFile, internals: { lex: (a, ...b) => lexOrParse(a.raw, b, 1), parse: (a, ...b) => lexOrParse(a.raw, b, 2), builtinDisabled: name => !win && !flagged && (name === "cat" || name === "cp") } };
