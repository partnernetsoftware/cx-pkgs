// node:fs over N.sys, whose calls answer a negative errno. The functions that take a callback and those of fs/promises do
// the work at once and answer later.
const Y = N.sys, { Buffer } = N.builtin("buffer"), path = N.builtin("path"), TE = TypeError;
const win = process.platform === "win32";
const str = p => {
  if (typeof p === "string") { if (p.includes("\0")) throw coded(TE, "ERR_INVALID_ARG_VALUE", "The argument 'path' must be a string, Uint8Array, or URL without null bytes. Received " + N.inspect(p)); return p; }
  if (N.viewInfo(p, 0) >= 0) return Y.name(p);
  if (p instanceof URL) return N.builtin("url").fileURLToPath(p);
  if (p instanceof String) return str(String(p));
  throw coded(TE, "ERR_INVALID_ARG_TYPE", "path must be a string or TypedArray");
};
const loose = p => { if (p && typeof p === "object" && p.href && p.protocol && p.auth === undefined && p.path === undefined && typeof p.pathname === "string") return N.builtin("url").fileURLToPath(p); return str(p); };    // streams and cp take a URL of another implementation as well
const coded = N.coded;
const plain = s => s.isWellFormed() ? s : N.decode(new Uint8Array(Y.nameBytes(s)), 0, 0, 1e9);    // a name for a program: what is not UTF-8 in it is lost
N.plainName = plain;
const fail = (rc, call, p, to) => { throw N.sysError(rc, call, typeof p === "string" ? plain(p) : p, typeof to === "string" ? plain(to) : to); };
const ok = (rc, call, p, to) => { if (typeof rc === "number" && rc < 0) fail(rc, call, p, to); return rc; };
const fdOf = fd => { if (typeof fd !== "number") throw coded(TE, "ERR_INVALID_ARG_TYPE", "The \"fd\" argument must be of type number. Received " + N.received(fd)); if (!Number.isInteger(fd)) throw N.codeError("ERR_OUT_OF_RANGE", "fd", "an integer", fd); if (fd < 0 || fd > 2147483647) throw N.codeError("ERR_OUT_OF_RANGE", "fd", ">= 0 && <= 2147483647", fd); return fd; };
const owner = (v, n) => { if (typeof v !== "number") throw N.codeError("ERR_INVALID_ARG_TYPE", n, "number", v); if (!Number.isInteger(v)) throw N.codeError("ERR_OUT_OF_RANGE", n, "an integer", v); if (v < -1 || v > 4294967295) throw N.codeError("ERR_OUT_OF_RANGE", n, ">= -1 && <= 4294967295", v); return v | 0; };
const encOf = o => { const e = typeof o === "string" ? o : o?.encoding; if (e != null && e !== "buffer" && !Buffer.isEncoding(e)) throw coded(TE, "ERR_INVALID_ARG_VALUE", "encoding '" + e + "' is an invalid encoding"); return e; };
const mode = (m, d) => m === undefined || m === null ? d : typeof m === "string" ? parseInt(m, 8) : m;
// the numbers of <fcntl.h> by system, in the order of ProcessBindingConstants.cpp
const constants = { UV_FS_SYMLINK_DIR: 1, UV_FS_SYMLINK_JUNCTION: 2, O_RDONLY: 0, O_WRONLY: 1, O_RDWR: 2, UV_DIRENT_UNKNOWN: 0, UV_DIRENT_FILE: 1, UV_DIRENT_DIR: 2, UV_DIRENT_LINK: 3, UV_DIRENT_FIFO: 4, UV_DIRENT_SOCKET: 5, UV_DIRENT_CHAR: 6, UV_DIRENT_BLOCK: 7, S_IFMT: 61440, S_IFREG: 32768, S_IFDIR: 16384, S_IFCHR: 8192, ...process.platform !== "win32" && { S_IFBLK: 24576 }, S_IFIFO: 4096, S_IFLNK: 40960, ...process.platform !== "win32" && { S_IFSOCK: 49152 },
  ...process.platform === "win32" ? { O_CREAT: 256, O_EXCL: 1024, UV_FS_O_FILEMAP: 536870912, O_TRUNC: 512, O_APPEND: 8 }
    : process.platform === "darwin" ? { O_CREAT: 512, O_EXCL: 2048, UV_FS_O_FILEMAP: 0, O_NOCTTY: 131072, O_TRUNC: 1024, O_APPEND: 8, O_DIRECTORY: 1048576, O_NOFOLLOW: 256, O_SYNC: 128, O_DSYNC: 4194304, O_SYMLINK: 2097152, O_NONBLOCK: 4 }
      : { O_CREAT: 64, O_EXCL: 128, UV_FS_O_FILEMAP: 0, O_NOCTTY: 256, O_TRUNC: 512, O_APPEND: 1024, O_DIRECTORY: process.arch === "arm64" ? 16384 : 65536, O_NOATIME: 262144, O_NOFOLLOW: process.arch === "arm64" ? 32768 : 131072, O_SYNC: 1052672, O_DSYNC: 4096, O_DIRECT: process.arch === "arm64" ? 65536 : 16384, O_NONBLOCK: 2048 },
  ...process.platform !== "win32" && { S_IRWXU: 448 }, S_IRUSR: 256, S_IWUSR: 128, ...process.platform !== "win32" && { S_IXUSR: 64, S_IRWXG: 56, S_IRGRP: 32, S_IWGRP: 16, S_IXGRP: 8, S_IRWXO: 7, S_IROTH: 4, S_IWOTH: 2, S_IXOTH: 1 },
  F_OK: 0, R_OK: 4, W_OK: 2, X_OK: 1, UV_FS_COPYFILE_EXCL: 1, COPYFILE_EXCL: 1, UV_FS_COPYFILE_FICLONE: 2, COPYFILE_FICLONE: 2, UV_FS_COPYFILE_FICLONE_FORCE: 4, COPYFILE_FICLONE_FORCE: 4, EXTENSIONLESS_FORMAT_JAVASCRIPT: 0, EXTENSIONLESS_FORMAT_WASM: 1 };
const { O_RDONLY: RD, O_WRONLY: WR, O_RDWR: RW, O_CREAT: CR, O_EXCL: EX, O_TRUNC: TR, O_APPEND: AP } = constants;
const FLAGS = { r: RD, "rs": RD, "r+": RW, "rs+": RW, w: WR | CR | TR, wx: WR | CR | TR | EX, "w+": RW | CR | TR, "wx+": RW | CR | TR | EX, a: WR | CR | AP, ax: WR | CR | AP | EX, "a+": RW | CR | AP, "ax+": RW | CR | AP | EX, as: WR | CR | AP };
const flags = (f, d) => { if (f === undefined || f === null) return d; if (typeof f === "number") return f; if (!(f in FLAGS)) throw coded(TE, "ERR_INVALID_ARG_VALUE", "The argument 'flags' is invalid. Received '" + f + "'"); return FLAGS[f]; };

const STAT = ["dev", "ino", "mode", "nlink", "uid", "gid", "rdev", "size", "blksize", "blocks"], TIMES = ["atime", "mtime", "ctime", "birthtime"];
const statKind = (name, big) => {
  const C = { [name]: function (dev, mode, nlink, uid, gid, rdev, blksize, ino, size, blocks, ...times) { const t = new.target ? this : Object.create(C.prototype); [dev, ino, mode, nlink, uid, gid, rdev, size, blksize, blocks].forEach((v, i) => { t[STAT[i]] = v; }); TIMES.forEach((k, i) => { t[k + "Ms"] = times[i]; }); if (!new.target) return t; } }[name];
  N.define(C, "length", { value: 0, configurable: true });
  for (const k of Object.keys(kinds).sort()) { const v = big ? BigInt(kinds[k]) : kinds[k], m = big ? 61440n : 61440; C.prototype[k] = { [k]() { return (this.mode & m) === v; } }[k]; }
  for (const k of TIMES) N.define(C.prototype, k, { get() { if (this === C.prototype) return new Date(NaN); return this[k] = new Date(Number(this[k + "Ms"])); }, set(v) { N.define(this, k, { value: v, writable: true, enumerable: true, configurable: true }); }, enumerable: true, configurable: true });
  N.shown.add(C);
  return C;
};
// what the system said of a file: a has its numbers in the order of STAT up to size, the three times, and then the blocks where the system has them
const shown = (a, o) => {
  const big = !!o?.bigint, blocks = a[11] ?? (big ? (a[7] + 511n) / 512n : Math.ceil(a[7] / 512)), t = [a[8], a[9], a[10], a[10]];
  const r = new (big ? BigIntStats : Stats)(a[0], a[2], a[3], a[4], a[5], a[6], a[12] ?? (big ? 4096n : 4096), a[1], a[7], blocks, ...(big ? t.map(v => v / 1000000n) : t));
  if (big) TIMES.forEach((k, i) => { r[k + "Ns"] = t[i]; });
  return r;
};
const kinds = { isFile: 32768, isDirectory: 16384, isSymbolicLink: 40960, isFIFO: 4096, isSocket: 49152, isCharacterDevice: 8192, isBlockDevice: 24576 };
class Dirent { #m; constructor(name, parentPath, m) { this.name = name; this.parentPath = parentPath; this.#m = m; } get path() { return this.parentPath; } get kind_() { return this.#m; } }
const Stats = statKind("Stats", false), BigIntStats = statKind("BigIntStats", true);
// what was said of a file, or a file that is not there: nothing but noughts
N.statsOf = (a, big) => shown(a ?? Array(13).fill(big ? 0n : 0), { bigint: big });
for (const [k, v] of Object.entries(kinds)) { N.define(Dirent.prototype, k, { value: { [k]() { return this.kind_ === v; } }[k], writable: true, configurable: true }); }

const bytes = (v, e) => typeof v === "string" ? Buffer.from(v, e) : N.viewInfo(v, 0) !== undefined || N.bufInfo(v, 0) !== undefined ? N.bytesOf(v) : (() => { throw coded(TE, "ERR_INVALID_ARG_TYPE", "The \"data\" argument must be of type string or an instance of Buffer, TypedArray, or DataView"); })();
const stat = (p, o, follow, call) => { const s = str(p), a = Y.stat(s, follow, !!o?.bigint); if (typeof a === "number") { if (o?.throwIfNoEntry === false && (a === Y.errno("ENOENT") * -1 || a === Y.errno("ENOTDIR") * -1)) return undefined; fail(a, call, s); } return shown(a, o); };
const all = (fd, size) => { const parts = []; let n = 0; for (;;) { const b = Buffer.alloc(size > 0 ? size + 1 : 65536), k = ok(Y.read(fd, b, 0, b.length, -1), "read"); if (k === 0) break; parts.push(b.subarray(0, k)); n += k; size = 0; } return parts.length === 1 ? parts[0] : Buffer.concat(parts, n); };
const writeAll = (fd, b, call, p) => { let at = 0; while (at < b.length) at += ok(Y.write(fd, b, at, b.length - at, -1), call, p); };
const text = (b, e) => e && e !== "buffer" ? b.toString(e) : b;

const fs = {
  constants, F_OK: 0, R_OK: 4, W_OK: 2, X_OK: 1, Stats, Dirent,
  openSync(p, f, m) { p = str(p); return ok(Y.open(p, flags(f, RD), mode(m, 0o666)), "open", p); },
  closeSync(fd) { ok(Y.close(fdOf(fd)), "close"); },
  readSync(fd, b, at, n, pos) {
    if (at !== null && typeof at === "object") ({ offset: at, length: n, position: pos } = at);
    fdOf(fd); at = at ?? 0; n = n ?? b.byteLength - at;
    if (at < 0 || at > b.byteLength) throw coded(RangeError, "ERR_OUT_OF_RANGE", "The value of \"offset\" is out of range. It must be >= 0 && <= " + b.byteLength + ". Received " + at);
    return ok(Y.read(fd, b, at, n, pos == null ? -1 : Number(pos)), "read");
  },
  writeSync(fd, b, at, n, pos) {
    fdOf(fd);
    if (typeof b === "string") { const q = Buffer.from(b, n); return ok(Y.write(fd, q, 0, q.length, typeof at === "number" ? at : -1), "write"); }
    if (at !== null && typeof at === "object") ({ offset: at, length: n, position: pos } = at);
    at = at ?? 0; n = n ?? b.byteLength - at;
    return ok(Y.write(fd, b, at, n, pos == null ? -1 : pos), "write");
  },
  readFileSync(p, o) {
    if (typeof p === "number") fdOf(p);
    const e = encOf(o);
    if (typeof p === "number") return text(all(p, 0), e);
    if (typeof p !== "string" && N.viewInfo(p, 0) === undefined && !(p instanceof URL) && !(p instanceof String)) throw coded(TE, "ERR_INVALID_ARG_TYPE", "path must be a string or a file descriptor");
    p = str(p);
    const fd = ok(Y.open(p, flags(o?.flag, RD), 0o666), "open", p);
    try { const s = Y.stat(fd, true); if (typeof s !== "number" && (s[2] & 61440) === 16384) fail(-Y.errno("EISDIR"), "read"); return text(all(fd, typeof s === "number" ? 0 : s[7]), e); } finally { Y.close(fd); }
  },
  writeFileSync(p, v, o, d = "w") {
    const e = encOf(o), b = bytes(v, e ?? "utf8");
    if (typeof p === "number") { writeAll(fdOf(p), b, "write"); return; }
    p = str(p);
    const fd = ok(Y.open(p, flags(o?.flag, FLAGS[d]), mode(o?.mode, 0o666)), "open", p);
    try { writeAll(fd, b, "write", p); } finally { Y.close(fd); }
  },
  appendFileSync(p, v, o) { fs.writeFileSync(p, v, o, "a"); },
  existsSync(p) { try { return Y.access(str(p), 0) === 0; } catch { return false; } },
  accessSync(p, m = 0) { p = str(p); ok(Y.access(p, m), "access", p); },
  statSync(p, o) { return stat(p, o, true, "stat"); }, lstatSync(p, o) { return stat(p, o, false, "lstat"); },
  fstatSync(fd, o) { const a = Y.stat(fdOf(fd), true, !!o?.bigint); ok(a, "fstat"); return shown(a, o); },
  mkdirSync(p, o) {
    p = str(p);
    const m = mode(typeof o === "object" ? o?.mode : o, 0o777);
    if (!o?.recursive) { ok(Y.mkdir(p, m), "mkdir", p); return; }
    const todo = [];
    let q = path.resolve(p), first;
    for (;;) { const s = Y.stat(q, true); if (typeof s !== "number") { if ((s[2] & 61440) !== 16384) fail(-Y.errno(todo.length ? "ENOTDIR" : "EEXIST"), "mkdir", p); break; } const up = path.dirname(q); todo.push(q); if (up === q) break; q = up; }
    while (todo.length) { q = todo.pop(); const rc = Y.mkdir(q, m); if (rc < 0 && rc !== -Y.errno("EEXIST")) fail(rc, "mkdir", p); first ??= q; }
    return first;
  },
  rmdirSync(p, o) { p = str(p); if (o?.recursive) return fs.rmSync(p, { recursive: true }); ok(Y.rmdir(p), "rmdir", p); },
  unlinkSync(p) { p = str(p); ok(Y.unlink(p), "unlink", p); },
  rmSync(p, o) {
    p = str(p);
    const s = p === "" ? -Y.errno("ENOENT") : Y.stat(p, false);
    if (typeof s === "number") { if (o?.force && (s === -Y.errno("ENOENT") || s === -Y.errno("ENOTDIR"))) return; fail(s, s === -Y.errno("ENOENT") ? "lstat" : "rm", p); }
    if ((s[2] & 61440) !== 16384) { const rc = Y.unlink(p); if (!(o?.force && rc === -Y.errno("ENOENT"))) ok(rc, "rm", p); return; }
    if (!o?.recursive) { const e = coded(Error, "ERR_FS_EISDIR", "Path is a directory: rm returned EISDIR (is a directory) " + p); e.name = "SystemError"; e.errno = Y.errno("EISDIR"); e.syscall = "rm"; e.path = p; throw e; }
    // by the names in open directories, so that a tree whose paths are too long for the system leaves too
    const below = (fd, at) => {
      const l = ok(Y.readdir(fd, true), "rm", at);
      for (let i = 0; i < l.length; i += 2) {
        const k = l[i], q = path.join(at, k);
        if (l[i + 1] !== 4) {
          const rc = Y.unlinkat(fd, k, false);
          if (rc === 0 || rc === -Y.errno("ENOENT")) continue;
          if (l[i + 1] !== 0 || rc !== -Y.errno("EISDIR") && rc !== -Y.errno("EPERM")) fail(rc, "rm", q);
        }
        const sub = Y.opendirat(fd, k, true);
        if (sub === -Y.errno("ENOENT")) continue;
        ok(sub, "rm", q);
        try { below(sub, q); } finally { Y.close(sub); }
        const rc = Y.unlinkat(fd, k, true);
        if (rc !== -Y.errno("ENOENT")) ok(rc, "rm", q);
      }
    };
    const fd = ok(Y.opendirat(-1, p, true), "rm", p);
    try { below(fd, p); } finally { Y.close(fd); }
    ok(Y.rmdir(p), "rm", p);
  },
  renameSync(a, b) { a = str(a); b = str(b); ok(Y.rename(a, b), "rename", a, b); },
  copyFileSync(a, b, m = 0) {
    a = str(a); b = str(b);
    const s = Y.stat(a, true);
    ok(s, "copyfile", a, b);
    const fd = ok(Y.open(b, WR | CR | (m & 1 ? EX : 0), s[2] & 511), "copyfile", a, b);
    try { const d = fs.readFileSync(a); ok(Y.truncate(fd, 0), "copyfile", a, b); writeAll(fd, d, "copyfile", a); } finally { Y.close(fd); }
  },
  cpSync(a, b, o) {
    a = loose(a); b = loose(b);
    if (o?.filter && !o.filter(a, b)) return;
    const s = Y.stat(a, !!o?.dereference);
    ok(s, "lstat", a);
    const t = s[2] & 61440;
    if (t === 16384) { if (!o?.recursive) throw coded(Error, "ERR_FS_EISDIR", "Recursive option not enabled, cannot copy a directory: cp returned EISDIR (" + a + " is a directory (not copied)) " + a); fs.mkdirSync(b, { recursive: true }); for (const k of Y.readdir(a)) fs.cpSync(path.join(a, k), path.join(b, k), o); return; }
    if (o?.force === false && fs.existsSync(b)) { if (o.errorOnExist) throw coded(Error, "ERR_FS_CP_EEXIST", "Target already exists: cp returned EEXIST (" + b + " already exists) " + b); return; }
    fs.mkdirSync(path.dirname(b), { recursive: true });
    if (t === 40960) { fs.rmSync(b, { force: true }); ok(Y.symlink(Y.readlink(a), b), "cp", a, b); return; }
    fs.copyFileSync(a, b);
  },
  symlinkSync(t, p) { t = str(t); p = str(p); ok(Y.symlink(t, p), "symlink", t, p); }, linkSync(a, b) { a = str(a); b = str(b); ok(Y.link(a, b), "link", a, b); },
  readlinkSync(p, o) { p = str(p); return text2(ok(Y.readlink(p), "readlink", p), encOf(o)); },
  realpathSync(p, o) { p = str(p); return text2(ok(Y.realpath(p), "realpath", p), encOf(o)); },
  chmodSync(p, m) { p = str(p); ok(Y.chmod(p, mode(m, 0)), "chmod", p); }, lchownSync() {}, chownSync(p, u, g) { p = str(p); ok(Y.chown(p, owner(u, "uid"), owner(g, "gid")), "chown", p); }, fchmodSync(fd, m) { ok(Y.fchmod(fdOf(fd), mode(m, 0) & 0o7777), "fchmod"); }, fchownSync() {},
  truncateSync(p, n = 0) { if (typeof p === "number") return fs.ftruncateSync(p, n); p = str(p); const fd = ok(Y.open(p, RW, 0), "open", p); try { ok(Y.truncate(fd, n), "truncate", p); } finally { Y.close(fd); } },
  ftruncateSync(fd, n = 0) { ok(Y.truncate(fdOf(fd), n), "ftruncate"); }, fsyncSync(fd) { ok(Y.fsync(fdOf(fd)), "fsync"); }, fdatasyncSync(fd) { ok(Y.fsync(fdOf(fd)), "fdatasync"); },
  utimesSync(p, a, m) { p = str(p); ok(Y.utimes(p, time(a, "atime"), time(m, "mtime")), "utime", p); }, lutimesSync(p, a, m) { p = str(p); ok(Y.utimes(p, time(a, "atime"), time(m, "mtime"), true), "lutime", p); },
  futimesSync(fd, a, m) { fdOf(fd); a = time(a, "atime"); m = time(m, "mtime"); ok(Y.utimes(inHand(fd, "futime"), a, m), "futime"); },
  // the kind of the file system and the count of its files stay 0: sys.fs does not say them
  statfsSync(p, o) { p = str(p); const [bsize, frsize, blocks, bfree, bavail] = ok(Y.statfs(p), "statfs", p), r = { type: 0, bsize, frsize, blocks, bfree, bavail, files: 0, ffree: 0 }; if (o?.bigint) for (const k in r) r[k] = BigInt(r[k]); return r; },
  mkdtempSync(p, o) {
    p = str(p);
    const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    for (let k = 0; ; k++) { let q = p; for (let i = 0; i < 6; i++) q += abc[Math.floor(Math.random() * 62)]; const rc = Y.mkdir(q, 0o700); if (rc === 0) return text2(q, encOf(o)); if (rc !== -Y.errno("EEXIST") || k > 50) fail(rc, "mkdtemp", p + "XXXXXX"); }
  },
  readdirSync(p, o) {
    p = str(p);
    const e = encOf(o), out = [];
    const need = !!(o?.withFileTypes || o?.recursive);
    const walk = (dir, rel) => {
      let l = ok(Y.readdir(dir, need), "scandir", p), kinds;
      if (need) { kinds = new Map(); const n = []; for (let i = 0; i < l.length; i += 2) { n.push(l[i]); kinds.set(l[i], l[i + 1]); } l = n; }    // the kind comes with the name; a file system that does not say it is asked
      for (const k of l.sort((a, b) => a < b ? -1 : 1)) {
        const q = path.join(dir, k); let m = 0;
        if (need) { const t = kinds.get(k); if (t > 0) m = t << 12; else { const s = Y.stat(q, false); if (typeof s !== "number") m = s[2] & 61440; } }
        out.push(o?.withFileTypes ? new Dirent(plain(k), dir, m) : text2(rel ? rel + path.sep + k : k, e));
        if (o?.recursive && m === 16384) walk(q, rel ? rel + path.sep + k : k);
      }
    };
    walk(p, "");
    return out;
  },
  openAsBlob(path, options) { return Promise.resolve(Bun.file(path, options)); },
  opendirSync(p) { const a = fs.readdirSync(p, { withFileTypes: true }); let i = 0; const d = { path: str(p), readSync: () => a[i++] ?? null, read: async () => a[i++] ?? null, closeSync() {}, close: async () => {}, async *[Symbol.asyncIterator]() { while (i < a.length) yield a[i++]; } }; return d; },
  readvSync(fd, bs, pos) { let n = 0; for (const b of bs) { const k = fs.readSync(fd, b, 0, b.byteLength, pos == null ? null : pos + n); n += k; if (k < b.byteLength) break; } return n; },
  writevSync(fd, bs, pos) { let n = 0; for (const b of bs) n += fs.writeSync(fd, b, 0, b.byteLength, pos == null ? null : pos + n); return n; },
  watch(p, o, f) { return N.up("internal/fs/watch").watch(p, o, f); }, watchFile(p, o, f) { return N.up("internal/fs/watchfile").watchFile(p, o, f); }, unwatchFile(p, f) { return N.up("internal/fs/watchfile").unwatchFile(p, f); },
};
fs.realpathSync.native = fs.realpathSync;
const time = (t, n) => { if (t === undefined) throw coded(TE, "ERR_INVALID_ARG_TYPE", n + " is required"); const v = t instanceof Date ? t.getTime() / 1000 : typeof t === "string" ? +t : t; if (typeof v !== "number" || !isFinite(v)) throw coded(TE, "ERR_INVALID_ARG_TYPE", n + " must be a number or a Date"); return v < 0 ? Date.now() / 1000 : v; };
// a file that is open, as a name: times and owners are set through it
const inHand = (fd, call) => { ok(Y.stat(fdOf(fd)), call); return (process.platform === "linux" ? "/proc/self/fd/" : "/dev/fd/") + fd; };
const text2 = (s, e) => e && e !== "utf8" && e !== "utf-8" ? (b => e === "buffer" ? b : b.toString(e))(Buffer.from(Y.nameBytes(s))) : plain(s);
const kFd = Symbol("kFd"), kRef = Symbol("kRef"), kUnref = Symbol("kUnref");
let handles;
const makeHandle = (...a) => new (handles ??= handleClass())(...a);
const handleClass = () => class FileHandle extends N.builtin("events") {
  #n = 1; #wait;
  constructor(fd) { super(); N.define(this, kFd, { value: fd ?? -1, writable: true }); } get #fd() { return this[kFd]; } set #fd(v) { this[kFd] = v; } get fd() { return this[kFd]; }
  [kRef]() { this.#n++; } [kUnref]() { if (--this.#n === 0 && this.#fd >= 0) { const f = this.#fd; this.#fd = -1; fs.closeSync(f); this.#wait?.(); } }
  async close() { if (this.#fd >= 0) { if (--this.#n > 0) { await new Promise(r => { this.#wait = r; }); return; } const f = this.#fd; this.#fd = -1; fs.closeSync(f); this.emit("close"); } }
  createReadStream(o) { return new (fs.ReadStream)(undefined, { ...(typeof o === "string" ? { encoding: o } : o), fd: this }); } createWriteStream(o) { return new (fs.WriteStream)(undefined, { ...(typeof o === "string" ? { encoding: o } : o), fd: this }); }
  readLines(o) { return N.builtin("readline").createInterface({ input: this.createReadStream(o), crlfDelay: Infinity }); }
  readableWebStream() { const me = this; return new ReadableStream({ type: "bytes", async pull(c) { const b = new Uint8Array(65536), { bytesRead: k } = await me.read(b, 0, b.length); if (k) c.enqueue(b.subarray(0, k)); else { c.close(); c.byobRequest?.respond(0); } } }); } async [Symbol.asyncDispose]() { await this.close(); }
  async read(b, at, n, pos) { if (b === undefined || N.viewInfo(b, 0) === undefined) { const o = b ?? {}; b = o.buffer ?? Buffer.alloc(16384); at = o.offset; n = o.length; pos = o.position; } return { bytesRead: fs.readSync(this.#fd, b, at, n, pos), buffer: b }; }
  async write(b, at, n, pos) { return { bytesWritten: fs.writeSync(this.#fd, b, at, n, pos), buffer: b }; }
  async readFile(o) { return fs.readFileSync(this.#fd, o); } async writeFile(v, o) { return promises.writeFile(this.#fd, v, o); } async appendFile(v, o) { fs.writeFileSync(this.#fd, v, o); }
  async stat(o) { return fs.fstatSync(this.#fd, o); } async truncate(n) { fs.ftruncateSync(this.#fd, n); } async sync() { fs.fsyncSync(this.#fd); } async datasync() { fs.fsyncSync(this.#fd); } async chmod(m) { fs.fchmodSync(this.#fd, m); } async chown() {}
  async readv(bs, p) { return { bytesRead: fs.readvSync(this.#fd, bs, p), buffers: bs }; } async writev(bs, p) { return { bytesWritten: fs.writevSync(this.#fd, bs, p), buffers: bs }; }
};
const promises = { constants, async open(p, f, m) { return makeHandle(fs.openSync(p, f, m)); }, async exists(p) { return fs.existsSync(p); },
  async writeFile(p, v, o) {
    const signal = typeof o === "object" ? o?.signal : undefined, check = () => { if (signal?.aborted) { const e = new Error("The operation was aborted", { cause: signal.reason }); e.name = "AbortError"; e.code = "ABORT_ERR"; throw e; } };
    if (v === null || typeof v !== "object" || N.viewInfo(v, 0) !== undefined || typeof (v[Symbol.asyncIterator] ?? v[Symbol.iterator]) !== "function") { check(); return fs.writeFileSync(p, v, o); }
    check();
    const e = encOf(o) ?? "utf8", own = typeof p !== "number", fd = own ? fs.openSync(p, o?.flag || "w", o?.mode ?? 0o666) : p;
    try {
      const w = Bun.file(fd).writer();
      try {
        for await (let c of v) {
          check();
          if (typeof c === "string") c = Buffer.from(c, e);
          else if (c == null) throw N.coded(TypeError, "ERR_INVALID_ARG_TYPE", `The "chunk" argument must be of type string or an instance of ArrayBufferView or ArrayBuffer. Received ${c}`);
          const r = w.write(c);
          if (r instanceof Promise) await r;
        }
      } finally { await w.end(); }
    } finally { if (own) fs.closeSync(fd); check(); }
  } };
for (const k of Object.keys(fs)) {
  if (!k.endsWith("Sync")) continue;
  const f = fs[k], n = k.slice(0, -4);
  if (!(n in promises) && !/^(close|read|write|fstat|fsync|fdatasync|ftruncate|fchmod|fchown|readv|writev)$/.test(n)) promises[n] = { async [n](...a) { return f(...a); } }[n];
  fs[n] = { [n](...a) {
    const cb = a.pop();
    if (typeof cb !== "function") throw coded(TE, "ERR_INVALID_ARG_TYPE", "The \"callback\" argument must be of type function. Received " + N.received(cb));
    if (n === "exists") { const r = f(...a); setImmediate(() => cb(r)); return; }
    let r, e = null;
    try { r = f(...a); } catch (x) { if (x.errno === undefined) throw x; e = x; }
    setImmediate(() => { if (e) cb(e); else if (n === "read" || n === "write" || n === "readv" || n === "writev") cb(null, r, a[1]); else if (r === undefined) cb(null); else cb(null, r); });
  } }[n];
}
fs.realpath.native = fs.realpath;
for (const n of ["readFile", "writeFile", "appendFile"]) { const f = promises[n]; promises[n] = { async [n](p, ...a) { return f(handles !== undefined && p instanceof handles ? p.fd : p, ...a); } }[n]; }
fs.promises = promises;
N.define(promises, "$data", { value: { kRef, kUnref, kFd, get FileHandle() { return handles ??= handleClass(); } } });
// the streams over files are Bun's own text; they come when they are asked for
const lazy = (k, get) => N.define(fs, k, { get() { const v = get(); N.define(fs, k, { value: v, writable: true, enumerable: true, configurable: true }); return v; }, set(v) { N.define(fs, k, { value: v, writable: true, enumerable: true, configurable: true }); }, enumerable: true, configurable: true });
const streams = () => N.up("internal/fs/streams");
const globs = () => N.up("internal/fs/glob");
fs.globSync = function globSync(p, o) { return Array.from(globs().globSync(p, o ?? {})); };
fs.glob = function glob(p, o, cb) { if (typeof o === "function") { cb = o; o = undefined; } if (typeof cb !== "function") throw coded(TE, "ERR_INVALID_ARG_TYPE", "The \"callback\" argument must be of type function. Received " + N.received(cb)); Array.fromAsync(globs().glob(p, o ?? {})).then(r => process.nextTick(cb, null, r), e => process.nextTick(cb, e)); };
promises.watch = function watch(p, o) { return N.watchPart().watchAll(p, o); };
promises.glob = async function* glob(p, o) { yield* new (globs().Glob)(p, o).glob(); };
promises.lchmod ??= async function lchmod(_path, _mode) { throw N.codeError("ERR_METHOD_NOT_IMPLEMENTED", "lchmod()"); };
fs._toUnixTimestamp = function _toUnixTimestamp(t, name = "time") { if (typeof t === "string" && +t == t) return +t; if (isFinite(t)) return t < 0 ? Date.now() / 1000 : t; if (t instanceof Date) return t.getTime() / 1000; throw N.codeError("ERR_INVALID_ARG_TYPE", name, "number or Date", t); };
fs.mkdtempDisposableSync = function mkdtempDisposableSync(p, o) { const d = fs.mkdtempSync(p, o), full = path.resolve(d), remove = () => { fs.rmSync(full, { recursive: true, force: true }); }; return { path: d, remove, [Symbol.dispose]: remove }; };
promises.mkdtempDisposable = async function mkdtempDisposable(p, o) { const d = await promises.mkdtemp(p, o), full = path.resolve(d), remove = async () => { await promises.rm(full, { recursive: true, force: true }); }; return { path: d, remove, [Symbol.asyncDispose]: remove }; };
for (const k of ["ReadStream", "WriteStream"]) { lazy(k, () => streams()[k]); lazy("File" + k, () => streams()[k]); }
fs.createReadStream = function createReadStream(p, o) { return new fs.ReadStream(p, o); };
fs.createWriteStream = function createWriteStream(p, o) { return new fs.WriteStream(p, o); };
return fs;
