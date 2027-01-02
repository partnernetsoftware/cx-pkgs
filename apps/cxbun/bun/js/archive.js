// Bun.Archive: tarballs, over bun/tar.cx. What an archive may do to the disk follows Bun's src/archive/extract: every name is
// resolved below the destination, one folder after the other, and a symlink there is followed only while it stays inside.
const TE = TypeError, U = undefined, U8 = Uint8Array, T = N.tar, path = N.builtin("path"), fs = N.builtin("fs"), Y = N.sys, stored = N.stored;
const bad = m => N.coded(TE, "ERR_INVALID_ARG_TYPE", m), quote = s => JSON.stringify(s);
const isBuffer = v => typeof v === "object" && v !== null && (N.bufInfo(v, 0) !== U || N.viewInfo(v, 0) !== U);
const isBlob = v => v instanceof G.Blob, onDisk = b => typeof b.where_ === "function";
const utf8 = s => new U8(N.encode(s, 0));
const FILE = 0o100000, FOLDER = 0o40000, LINK = 0o120000, MIB = 2 ** 20;
const WIN = process.platform === "win32", FOLDS = WIN || process.platform === "darwin";

let zipPart;
const zip = () => zipPart ??= (N.disk = { Disk, WIN, legal, failed, selects, excludes, mayLead, safeLink, makeLinks, code, idOf, resolved, taken }, N.load("unzip")(N, G));

// ---- options
const optionsOf = o => {
  if (o === U || o === null) return {};
  if (typeof o !== "object" && typeof o !== "function") throw bad("Archive: options must be an object");
  const g = N.given(o), word = k => { const v = g[k]; if (v === U || v === null || v === "") return; if (typeof v !== "string") throw bad(`Archive: ${k} option must be a string`); return v; };
  const format = word("format");
  if (format !== U && format !== "tar" && format !== "zip") throw bad('Archive: format option must be "tar" or "zip"');
  const compress = word("compress"), level = g.level === null || g.level === "" ? U : g.level, r = { format, compress, level };
  const p = g.password ?? U, e = g.encoding ?? U;
  if (p !== U) { if (typeof p !== "string" && !isBuffer(p)) throw bad("Archive: password option must be a string or a buffer"); r.password = typeof p === "string" ? utf8(p) : N.bytesOf(p).slice(); }
  if (e !== U) { if (typeof e !== "string") throw bad("Archive: encoding option must be a string"); r.encoding = zip().encodingOf(e); if (!r.encoding) throw N.coded(RangeError, "ERR_ENCODING_NOT_SUPPORTED", "Unsupported encoding label " + quote(e)); }
  if (format === "tar" || compress !== U) onlyReading(r);
  return r;
};
const reads = r => r.password !== U ? "password" : r.encoding !== U ? "encoding" : U;
const onlyReading = r => { const k = reads(r); if (k) throw bad(`Archive: ${k} option is only for reading an existing zip archive`); };
const levelOf = (r, max) => {
  if (r.level === U) return;
  if (typeof r.level !== "number") throw bad("Archive: level must be a number");
  const l = Math.trunc(r.level);
  if (!(l >= 1 && l <= max)) throw bad("Archive: level must be between 1 and " + max);
  return l;
};
const gzipOf = r => {
  if (r.compress === U) return;
  if (r.compress !== "gzip") throw bad('Archive: compress option must be "gzip", unless format is "zip"');
  return levelOf(r, 12) ?? 6;
};
const zipOf = (r, before = { name: "deflate" }) => {
  if (r.compress === U && r.level === U) return before;
  const name = r.compress ?? before.name;
  if (name === "store") return { name };
  if (name === "deflate") return { name, level: levelOf(r, 12) };
  if (name === "zstd") return { name, level: levelOf(r, 22) };
  throw bad('Archive: compress option must be "deflate", "store" or "zstd" when format is "zip"');
};
const gzipAround = (r, format, before) => {
  if (format === "zip" && (r.compress !== U || before !== U)) throw bad("Archive: compress option does not apply to an existing zip archive");
  return gzipOf(r) ?? before;
};

// ---- what an archive is made of: {data, format, gzip} of one that exists, {files, gzip} of files that are read later
const wrap = (data, r, format = r.format) => ({ data, format, gzip: gzipAround(r, format), reading: r, once: {} });
const contentsOf = (v, r, expected) => {
  if (isBlob(v)) return wrap(v, r);
  if (isBuffer(v)) return wrap(new G.Blob([N.bytesOf(v)]), r);
  onlyReading(r);
  const how = r.format === "zip" ? zipOf(r) : U, gzip = how ? U : gzipOf(r);
  if (v === null || typeof v !== "object" && typeof v !== "function") throw bad("Expected " + expected);
  const c = filesOf(v, gzip, how);
  // what is in a Map, a Response or a Promise is not in its properties
  if (how && !c.files.length && !isPlain(v)) throw bad("Expected " + expected);
  return c;
};
const modeOf = m => { if (typeof m !== "number" || !Number.isInteger(m) || m < 0 || m > 0xffff) throw bad("Archive: mode must be an integer between 0 and 0o177777"); return m & 0o777; };
const isPlain = v => {
  const t = N.builtin("util").types;
  for (let p; v !== null && typeof v === "object" && (p = N.proxied(v, 0)) !== U;) { if (p === null) return false; v = p; }
  return !(typeof v === "function" || Array.isArray(v) || v instanceof Error || t.isMap(v) || t.isSet(v) || t.isWeakMap(v) || t.isWeakSet(v) || t.isPromise(v) || t.isDate(v) || t.isRegExp(v) || t.isBoxedPrimitive(v) || t.isGeneratorObject(v)
    || ["Response", "Request", "Headers", "FormData", "URLSearchParams", "ReadableStream", "WritableStream", "TransformStream", "URL"].some(k => v instanceof G[k]) || v instanceof Archive);
};
const filesOf = (o, gzip, how) => {
  const now = Date.now(), files = [], isData = v => typeof v === "string" || isBlob(v) || isBuffer(v);
  let later = false;
  for (const key of Object.keys(o)) {
    if (key === "" && !how) continue;
    const no = why => bad(`Failed to create ${how ? "zip archive" : "tarball"}: ${quote(key)} ${why}`), name = how ? zip().nameOf(key, no) : key;
    let v = o[key], mode, lacks = false;
    if (v !== null && (typeof v === "object" || typeof v === "function") && !isData(v)) {
      const d = v.data, m = v.mode;
      if (isData(d)) { v = d; if (m !== U) mode = modeOf(m); } else lacks = m !== U || Object.hasOwn(v, "data");
    }
    const file = isBlob(v) && onDisk(v), data = file ? v : isBlob(v) ? v[stored]() : isBuffer(v) ? N.bytesOf(v).slice() : utf8(String(v));
    const text = !file && typeof v === "object" && !isData(v) ? N.decode(data.subarray(0, 15), 0, 0, Math.min(data.length, 15)) : "";
    if (lacks && data.length === 15 && text === "[object Object]" || how && text.startsWith("[object ")) throw no("needs a string, a Blob or a buffer for its data");
    const folder = name.endsWith("/") || name === "";
    if (folder && (file || data.length)) throw no("is a directory and cannot have contents");
    if (name === "") continue;
    later ||= file;
    files.push({ name, data, mode: how && folder ? mode ?? 0o755 : mode, now: how && !file && v instanceof G.File ? v.lastModified : now });
  }
  if (how) {
    const twice = zip().clash(files.map(f => f.name));
    if (twice !== U) throw bad("Failed to create zip archive: more than one key stands for " + quote(twice));
    return { files, format: "zip", how };
  }
  return later ? { files, gzip, format: "tar" } : { data: new G.Blob([pack(files)]), gzip, format: "tar" };
};
// what a Bun.file() covers, and the stat of the file. Only a regular one: anything else could make everybody wait.
const readPart = (b, name) => {
  const p = b.where_(), [from, to] = b.range_(), own = typeof p !== "number", C = fs.constants, no = (n, call) => { const e = N.sysError(n, call); if (own) e.path = p; return e; };
  const fd = own ? fs.openSync(p, C.O_RDONLY | (C.O_NONBLOCK ?? 0)) : p;
  try {
    const s = fs.fstatSync(fd);
    if (!s.isFile()) throw no(-Y.errno(s.isDirectory() ? "EISDIR" : "ENODEV"), "read");
    const size = Math.max(0, Math.min(s.size, to) - from), get = (d, at) => { try { return fs.readSync(fd, d, 0, d.length, at); } catch (e) { if (own) e.path = p; throw e; } };
    if (s.size) {
      const d = new U8(size);
      for (let at = 0, n; at < size; at += n) if ((n = get(d.subarray(at), from + at)) === 0) throw new Error(name === U ? "The archive became shorter while it was being read" : `The file for ${quote(name)} became shorter while it was being read`);
      return [d, s];
    }
    // what is in /proc and /sys has no size until it is read, and some of it has no end to speak of
    const parts = [];
    for (let all = 0, n; ; all += n) {
      if (all > 64 * MIB) throw no(-Y.errno("EFBIG"), "read");
      const d = new U8(Math.min(to - from - all, Math.min(Math.max(all, 4096), 8 * MIB)));
      if (!d.length || (n = get(d, from + all)) === 0) break;
      parts.push(d.subarray(0, n));
    }
    return [N.bytesOf(new G.Blob(parts)[stored]()), s];
  } finally { if (own) fs.closeSync(fd); }
};
const streamed = b => { const p = b.where_(), s = typeof p === "number" ? fs.fstatSync(p) : fs.statSync(p); return !s.isFile() && !s.isDirectory(); };
const dataOf = c => {
  if (!onDisk(c.data)) return c.data[stored]();
  if (!streamed(c.data)) return readPart(c.data)[0];
  if (c.once.done) throw N.coded(Error, "ERR_INVALID_STATE", "Archive: what is not a regular file can be read only once. Pass its bytes() to use it more often");
  c.once.done = true;
  return c.data[stored]();
};
const taken = ({ name, data, mode, now }) => {
  if (!(data instanceof U8)) { let s; [data, s] = readPart(data, name); mode ??= WIN ? 0o644 & s.mode : 0o777 & s.mode; now = s.mtimeMs; }
  return { data, mode: mode ?? 0o644, ms: now };
};
const pack = files => {
  const l = [];
  for (const f of files) { const { data, mode, ms } = taken(f); l.push(f.name, data, mode, Math.floor(ms / 1000)); }
  return new U8(T.write(l, true));
};
const withOptions = (c, r) => {
  if (r.format !== U && c.format !== U && r.format !== c.format) throw bad("Archive: format option differs from the format of the archive");
  if (c.how) return { ...c, how: zipOf(r, c.how) };
  return { ...c, format: c.format ?? r.format, gzip: c.files ? gzipOf(r) ?? c.gzip : gzipAround(r, c.format ?? r.format, c.gzip) };
};
const raw = (c, want) => c.how ? zip().pack(want ? c.files.filter(f => { const to = placeOf(f.name); return to === "" || f.name.endsWith("/") || want(to) === YES; }) : c.files, { name: "store" }) : c.files ? pack(want ? c.files.filter(f => /[^\x01-\x7f]/.test(f.name) || placeOf(f.name) !== f.name || want(f.name) === YES) : c.files) : dataOf(c);

// ---- which entries
const NO = 0, YES = 1, NEVER = 2;
const filterOf = (v, where) => {
  let l;
  if (typeof v === "string") l = v === "" ? [] : [v];
  else if (Array.isArray(v)) { l = []; for (let i = 0; i < v.length; i++) { if (typeof v[i] !== "string") throw bad(where + ": glob array must contain only strings"); if (v[i] !== "") l.push(v[i]); } }
  else throw bad(where + ": glob must be a string or array of strings");
  if (!l.length) return;
  const some = [], none = [];
  for (let p of l) { const not = p[0] === "!"; if (not) p = p.slice(1); while (p.startsWith("./") && p.length > 2) p = p.slice(2); if (not && p === "") continue; (not ? none : some).push(new Bun.Glob(p)); if (not && FOLDS && !p.includes("[")) none.push({ match: (g => s => g.match(folded(s)))(new Bun.Glob(folded(p))) }); }
  const any = l.some(p => p[0] !== "!");
  return s => none.some(g => g.match(s)) ? NEVER : !any || some.some(g => g.match(s)) ? YES : NO;
};
const folded = s => s.normalize("NFD").replace(/[\u200c-\u200f\u202a-\u202e\u206a-\u206f\ufeff]/g, "").toLowerCase().toUpperCase().toLowerCase();
const selects = (want, to) => { if (!to.endsWith("/")) return want(to) === YES; const a = want(to), b = want(to.slice(0, -1)); return (a === YES || b === YES) && a !== NEVER && b !== NEVER; };
const excludes = (want, p, kind) => want(p) === NEVER || kind !== FILE && want(p + "/") === NEVER;

// ---- where an entry goes: a path below the destination, "" for the destination itself
const partsOf = name => {
  const l = [];
  for (const p of (name.includes("\\") ? name.replaceAll("\\", "/") : name).split("/")) if (p === "" || p === ".") continue; else if (p === "..") l.pop(); else l.push(p);
  return l;
};
const resolved = name => partsOf(name).join("/");
const placeOf = name => WIN ? partsOf(name).map(legal).join("/") : resolved(name);
const legal = s => {
  const keep = s.replace(/[. ]+$/, "").length;
  let r = "";
  for (let i = 0; i < s.length; i++) r += i >= keep || s.charCodeAt(i) < 32 || '"*:<>?|'.includes(s[i]) ? "_" : s[i];
  r = r.replace(/^([^.]*)~(\d+)(?=\.|$)/, (all, a, b) => a.length + b.length + 1 <= 8 ? a + "_" + b : all);
  return /^(con|prn|aux|nul|com[0-9\u00b9\u00b2\u00b3]|lpt[0-9\u00b9\u00b2\u00b3]|conin\$|conout\$)\s*(\.|:|$)/i.test(r) ? "_" + r : r;
};
const ERRNO = { EEXIST: -17, EISDIR: -21, ENOTDIR: -20, ENOENT: -2, ENAMETOOLONG: -36, EXDEV: -18, ELOOP: -40 };
// an error names the entry, not the file on this disk
const failed = (e, rel, call) => {
  const r = N.sysError(typeof e === "string" ? N.sys.errno?.(e) ?? ERRNO[e] : e.errno, typeof e === "string" ? call : e.syscall ?? call);
  if (typeof e === "string") r.code = e;
  if (r.code === "EXDEV") r.message = "A symlink in the destination is absolute or leads outside of it";
  r.path = N.plainName(WIN ? rel.replaceAll("/", "\\") : rel);
  return r;
};
const code = f => { try { f(); } catch (e) { if (e?.code === U) throw e; return e; } };

class Disk {
  constructor(root) {
    if (root === "") throw N.sysError(-2, "open", "");
    this.root = path.resolve(root);
    const e = code(() => fs.mkdirSync(this.root, { recursive: true }));
    const l = code(() => { this.empty = !WIN && fs.readdirSync(this.root).length === 0; });
    if (l) throw l.code === "ENOENT" && e ? e : l;
  }
  at(rel) { return rel === "" ? this.root : this.root + "/" + rel; }
  // the folder rel without symlinks; what is not there is made when made is given, and made hears of it
  // `loose`: names that are not there are taken as they are
  real(rel, made, loose) {
    const left = rel === "" ? [] : rel.split("/").map(name => [name, true]), here = [];
    let links = 0, looked = 0, given = "";
    while (left.length) {
      const [name, own] = left.shift();
      if (own) given = given === "" ? name : given + "/" + name;
      if (name === "" || name === ".") continue;
      if (name === "..") { if (!here.length) throw "EXDEV"; here.pop(); continue; }
      if ((looked += here.length + 1) > 65536) throw "ELOOP";
      const p = this.at([...here, name].join("/"));
      let s = fs.lstatSync(p, { throwIfNoEntry: false });
      if (!s) {
        if (loose) { here.push(name); continue; }
        if (!made || !own) throw "ENOENT";
        const e = code(() => fs.mkdirSync(p));
        if (e && e.code !== "EEXIST") throw e;
        if (!e) made(given);
        s = fs.lstatSync(p);
      }
      if (s.isSymbolicLink()) {
        const to = fs.readlinkSync(p);
        if (path.isAbsolute(to)) throw "EXDEV";
        if (++links > 40) throw "ELOOP";
        left.unshift(...to.split("/").map(n => [n, false]));
      } else if (s.isDirectory() || loose && !left.some(([n]) => n !== "")) here.push(name);
      else throw "ENOTDIR";
    }
    return here.join("/");
  }
  split(rel) { const i = rel.lastIndexOf("/"); return i < 0 ? ["", rel] : [rel.slice(0, i), rel.slice(i + 1)]; }
  place(rel, made) { const [d, n] = this.split(rel), r = this.real(d, made); return this.at(r === "" ? n : r + "/" + n); }
  folderOf(rel, made) { const d = this.split(rel)[0]; if (d !== "") try { this.real(d, made); } catch (e) { if (typeof e !== "string" && e?.code === U) throw e; } }
  file(rel, mode) {
    try {
      const p = this.place(rel, () => {});
      for (let i = 1; ; i++) try { return [fs.openSync(p, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL, mode), p]; } catch (e) {
        if (e.code !== "EEXIST" || i === 16) throw e;
        if (fs.statSync(p, { throwIfNoEntry: false })?.isDirectory()) throw "EISDIR";
        const u = code(() => fs.unlinkSync(p));
        if (u && u.code !== "ENOENT") throw u;
      }
    } catch (e) { throw typeof e === "string" || e?.code ? failed(e, rel, "open") : e; }
  }
  folder(rel, perm) {
    try {
      const e = code(() => fs.mkdirSync(this.place(rel, () => {}), { mode: folderMode(perm) }));
      if (!e) return;
      if (e.code !== "EEXIST") throw e;
      try { this.real(rel); } catch (x) { throw x === "EXDEV" ? x : e; }
    } catch (e) { throw typeof e === "string" || e?.code ? failed(e, rel, "mkdir") : e; }
  }
  // a folder that was made for what is in it loses the permissions its entry does not have
  take(rel, perm) {
    if (WIN) return;
    try {
      const p = this.at(this.real(rel)), has = fs.statSync(p).mode & 0o7777, keep = has & (folderMode(perm) | 0o7000);
      if (keep !== has) { const e = code(() => fs.chmodSync(p, keep)); if (e && e.code !== "EPERM" && e.code !== "ENOTSUP" && e.code !== "ENOSYS") throw e; }
    } catch (e) { throw typeof e === "string" || e?.code ? failed(e, rel, "open") : e; }
  }
  time(p, s, link) { if (s !== U && Math.abs(s) < 2 ** 53) Y.utimes(p, Date.now() / 1000, s, link); }
}
const folderMode = p => { p &= 0o7777; if (p & 0o400) p |= 0o100; if (p & 0o40) p |= 0o10; if (p & 4) p |= 1; return p | 0o700; };
const idOf = s => s.dev + ":" + s.ino;

// ---- symlinks are made last, so that no entry goes through one of the same archive
const climbs = p => p === ".." || p.startsWith("../");
const safeLink = (at, to) => {
  if (to === "" || to[0] === "/" || to.split("/").length > 256) return false;
  let named = false;
  for (const p of to.split("/")) if (p === "" || p === ".") continue; else if (p === "..") { if (named) return false; } else named = true;
  const r = path.posix.join(path.posix.dirname(at), to);
  return r.length < 4096 && !climbs(r);
};
const mayLead = (want, at, to) => {
  if (!want) return true;
  if (excludes(want, at, LINK)) return false;
  const t = path.posix.join(path.posix.dirname(at), to).replace(/\/+$/, "");
  if (t === ".") return want("") === YES;
  const a = want(t), b = want(t + "/");
  return (a === YES || b === YES) && a !== NEVER && b !== NEVER;
};
const makeLinks = (disk, links, kept, want) => {
  let count = 0, room = 128 * MIB;
  for (const [rel, to] of links) if ((room -= rel.length + to.length + 18) < 0) throw new Error("The archive has too many symlinks");
  const done = (f, rel) => {
    try { f(); return true; } catch (e) {
      const c = typeof e === "string" ? e : e?.code;
      if (c === U) throw e;
      if (["ENOSPC", "EDQUOT", "EIO", "ENOMEM", "EMFILE", "ENFILE"].includes(c) || ["EACCES", "EPERM", "EROFS"].includes(c) && !takesFiles(disk, rel)) throw failed(e, rel, "symlink");
      return false;
    }
  };
  for (const [rel] of links) done(() => { disk.real(disk.split(rel)[0], () => {}); }, rel);
  for (const [rel, to, time] of links) if (done(() => {
    const [d, name] = disk.split(rel), real = disk.real(d), full = real === "" ? name : real + "/" + name, p = disk.at(full);
    if (!safeLink(full, to) || !mayLead(want, full, to)) throw "EXDEV";
    const e = code(() => fs.symlinkSync(to, p));
    if (e) {
      const s = e.code === "EEXIST" && fs.lstatSync(disk.at(rel), { throwIfNoEntry: false });
      if (!s || kept(s)) throw e;
      const draft = disk.at((real === "" ? "" : real + "/") + ".tmp-" + Math.random().toString(36).slice(2));
      fs.symlinkSync(to, draft);
      const r = code(() => fs.renameSync(draft, p));
      if (r) { code(() => fs.unlinkSync(draft)); throw r; }
    }
    disk.time(p, time, true);
  }, rel)) count++;
  return count;
};
const takesFiles = (disk, rel) => { try { const d = disk.at(disk.real(disk.split(rel)[0])) + "/.tmp-" + Math.random().toString(36).slice(2); fs.closeSync(fs.openSync(d, "wx", 0o600)); fs.unlinkSync(d); return true; } catch { return false; } };

// ---- reading
class Tar {
  constructor(b) { const h = T.open(b); if (typeof h === "string") throw new TarError(h); this.h = h; }
  next() { const e = T.next(this.h); if (typeof e === "string") throw new TarError(e); return e; }
  read() { const e = T.read(this.h); if (typeof e === "string") throw new TarError(e); return e; }
  close() { T.close(this.h); }
}
class TarError { constructor(text) { this.text = text; } }
const using = (b, f) => { const t = new Tar(b); try { return f(t); } finally { t.close(); } };
const settle = f => new Promise((ok, no) => setImmediate(() => { try { ok(f()); } catch (e) { no(e instanceof TarError ? new Error(e.text) : e); } }));

const readFiles = (b, want) => using(b, t => {
  const r = new Map(), most = Math.min(Math.max(b.length * 1024, 64 * MIB), 1024 * MIB);
  let holes = 0;
  for (let e; (e = t.next());) {
    const [mode, size, time, given] = e, name = N.plainName(given);
    if ((mode & 0o170000) !== FILE) continue;
    if (want) { const to = placeOf(name); let v = to === "" ? NO : want(to); if (v === NO) v = want(name); if (v !== YES) continue; }
    const parts = [];
    let have = 0;
    const zeros = to => { if (to < have) throw new TarError("Encountered out-of-order sparse blocks"); const n = Math.min(to, size) - have; if (n <= 0) return; holes += n; if (holes > most) throw new TarError(`The holes of sparse files add up to more than ${most} bytes, the most that is read into memory from an archive of this size`); parts.push(new U8(n)); have += n; };
    while (have < size) {
      const d = t.read();
      zeros(d[0]);
      if (d.length === 1) break;
      const p = new U8(d[1], 0, Math.min(d[1].byteLength, size - have));
      parts.push(p); have += p.length;
    }
    r.set(name, new G.File(parts, name, { lastModified: time * 1000 }));
  }
  return r;
});
const countFiles = b => { let n = 0; try { using(b, t => { for (let e; (e = t.next());) if ((e[0] & 0o170000) === FILE) n++; }); } catch (e) { if (!(e instanceof TarError)) throw e; } return n; };

const MADE = 1, PASSED = 2, SETTLED = 3;
const extractAll = (b, root, want, times) => using(b, t => {
  const disk = new Disk(root), folders = new Map(), links = [], out = new Set();
  let passed = false, room = Math.max(b.length * 1032, 64 * MIB), followed = false, lastFolder, lastReal, count = 0;
  const note = (p, s) => { if (!folders.has(p) && (room -= 4096) < 0) throw new Error("The archive has too many directories"); folders.set(p, s); };
  const imply = rel => disk.folderOf(rel, p => { if (!folders.has(p)) note(p, [MADE]); });
  const folderFor = rel => {
    const d = disk.split(rel)[0];
    if (d === "") return;
    const s = folders.get(d)?.[0];
    if (s === MADE || s === SETTLED) return;
    if (passed) for (let i = rel.indexOf("/"); i >= 0; i = rel.indexOf("/", i + 1)) { const o = rel.slice(0, i), f = folders.get(o); if (f?.[0] === PASSED) { imply(o); code(() => disk.folder(o, f[1])); note(o, [SETTLED]); } }
    imply(rel);
  };
  // a symlink that was there before leads to a place the patterns exclude
  const astray = (rel, kind) => {
    if (followed && !want) return false;
    const folder = kind === FOLDER ? rel : disk.split(rel)[0];
    if (folder !== lastFolder) {
      lastFolder = folder; lastReal = U;
      if (folder !== "") try { const r = disk.real(folder, U, true); if (r !== folder) lastReal = [r]; } catch (e) { const c = typeof e === "string" ? e : e.code; if (c === U) throw e; if (c !== "ENOENT") lastReal = [U, e]; }
      followed ||= lastReal !== U;
    }
    if (!want || !lastReal) return false;
    if (lastReal[1] === U) return excludes(want, path.posix.join(lastReal[0], rel.slice(folder.length)), kind);
    if (kind === LINK) return true;
    throw failed(lastReal[1], rel, "open");
  };
  for (let e; (e = t.next());) {
    const [mode, size, mtime, name, link] = e, kind = mode & 0o170000;
    if (kind !== FILE && kind !== FOLDER && kind !== LINK) continue;
    const rel = placeOf(name);
    if (rel === "") continue;
    const to = kind === FOLDER ? rel + "/" : rel, perm = mode & 0o777 || 0o600, time = times ? mtime : U, chosen = !want || selects(want, to);
    if (rel.length > 1365 && Y.nameBytes(rel).byteLength >= 4096 || rel.split("/").length > 256) { if (!chosen) continue; throw failed("ENAMETOOLONG", rel, "open"); }
    if (!chosen || !disk.empty && astray(rel, kind)) {
      if (kind === FOLDER) { const s = folders.get(rel)?.[0]; if (s === U) { passed = true; note(rel, [PASSED, perm]); } else if (s === MADE) { disk.take(rel, perm); note(rel, [SETTLED]); } }
      continue;
    }
    if (kind === LINK) { if (!WIN && Y.nameBytes(link ?? "").byteLength < 4096 && safeLink(rel, link ?? "") && !link.includes("\0") && mayLead(want, rel, link)) { links.push([rel, link, time]); folderFor(rel); } continue; }
    if (kind === FILE && name.endsWith("/")) throw failed("EISDIR", rel, "open");
    folderFor(rel);
    count++;
    if (kind === FOLDER) { if (folders.get(rel)?.[0] === MADE) disk.take(rel, perm); else disk.folder(rel, perm); note(rel, [SETTLED, time]); continue; }
    const [fd, p] = disk.file(rel, perm);
    try {
      if (size > 0) for (let end = 0; ;) {
        const d = t.read();
        if (d.length === 1) { if (d[0] > end) fs.ftruncateSync(fd, d[0]); break; }
        const b = new U8(d[1]);
        for (let at = 0; at < b.length;) at += fs.writeSync(fd, b, at, b.length - at, d[0] + at);
        end = d[0] + b.length;
      }
      if (!disk.empty) out.add(idOf(fs.fstatSync(fd)));
    } catch (x) { fs.closeSync(fd); code(() => fs.unlinkSync(p)); throw x?.code ? failed(x, rel, "write") : x; }
    fs.closeSync(fd);
    disk.time(p, time);
  }
  count += makeLinks(disk, links, s => s.isSymbolicLink() ? followed : disk.empty || out.has(idOf(s)), want);
  for (const [p, [s, time]] of folders) if (s === SETTLED && time !== U) try { disk.time(disk.at(disk.real(p)), time); } catch { }
  return count;
});

// what the bytes are, when nobody said. A zip archive can start with anything, so it is what remains.
const detect = b => {
  const at = N.zipFile.zeros(b);
  const first = b.subarray(at, at + 512), like = first[0] === 80 && first[1] === 75 && first[2] === 3 && first[3] === 4, both = () => new Error("The archive can be read as a tarball and as a zip archive");
  const h = T.open(first);
  if (typeof h !== "string") T.close(h);
  if (h !== "Unrecognized archive format" || first[0] === 31 && first[1] === 139) { if (like) throw both(); return "tar"; }
  if (like) { if (at) throw both(); return "zip"; }
  let r, e;
  try { r = zip().probe(b); } catch (x) { e = x; }
  if (r >= 0) { if (at) throw both(); return "zip"; }
  if (at) return "tar";
  if (e) throw e;
  throw new TarError(h);
};
const isZip = (b, c) => {
  const format = c.format ?? detect(b), k = c.reading && reads(c.reading);
  if (format === "tar" && k) throw N.coded(TE, "ERR_INVALID_ARG_VALUE", `The ${k} option is for zip archives, and this is a tarball`);
  return format === "zip";
};
const claimed = b => { const r = zip().probe(b); if (r === U) throw zip().noEnd(); return r < 0 ? -1 - r : r; };
const made = c => {
  if (c.how) return zip().pack(c.files, c.how);
  const b = raw(c);
  if (c.data && c.reading) if (c.format === "tar") using(b, () => { }); else if (c.format === "zip") claimed(b);
  return c.gzip === U ? b : N.bytesOf(Bun.gzipSync(b, { level: Math.min(c.gzip, 9) }));
};
const get = Symbol("contents");
class Archive {
  #c;
  constructor(data, options) { const r = optionsOf(options); this.#c = contentsOf(data, r, "an object, Blob, TypedArray, or ArrayBuffer"); }
  static [get](a) { return a.#c; }
  blob() { const c = this.#c; return settle(() => new G.Blob([made(c)])); }
  bytes() { const c = this.#c; return settle(() => N.builtin("buffer").Buffer.from(made(c))); }
  extract(to, options) {
    const c = this.#c;
    if (typeof to !== "string") throw bad("Archive.extract requires a path argument");
    if (to.includes("\0")) throw N.codeError("ERR_INVALID_ARG_VALUE", "path", to, "must be a string without null bytes");
    let want, times = true;
    if (options !== U && options !== null) {
      if (typeof options !== "object" && typeof options !== "function") throw bad("Archive.extract: second argument must be an options object");
      const g = N.given(options), glob = g.glob, m = g.mtime;
      if (glob !== U && glob !== null && glob !== "") want = filterOf(glob, "Archive.extract");
      if (m !== U) { if (typeof m !== "boolean") throw N.codeError("ERR_INVALID_ARG_TYPE", "mtime", "boolean", m); times = m; }
    }
    if (to !== "") to = path.resolve(to);
    return settle(() => { const b = raw(c, want); let z; try { z = isZip(b, c); } catch (e) { throw e instanceof TarError ? new Error("ReadError") : e; } if (z) return zip().extract(b, to, want, times, c.reading ?? {}); try { return extractAll(b, to, want, times); } catch (e) { throw e instanceof TarError ? new Error("ReadError") : e; } });
  }
  files(glob) { const c = this.#c, want = glob === U || glob === null ? U : filterOf(glob, "Archive.files"); return settle(() => { const b = raw(c, want); return isZip(b, c) ? zip().readFiles(b, want, c.reading ?? {}) : readFiles(b, want); }); }
  static write(to, data, options) {
    if (typeof to !== "string") throw bad("Archive.write: first argument must be a string path");
    if (to.includes("\0")) throw N.codeError("ERR_INVALID_ARG_VALUE", "path", to, "must be a string without null bytes");
    const r = optionsOf(options);
    onlyReading(r);
    let c;
    if (data instanceof Archive) c = withOptions(data.#c, r);
    else { if (/\.zip$/i.test(to) && r.compress !== "gzip" && !isBlob(data) && !isBuffer(data)) r.format ??= "zip"; c = contentsOf(data, r, "an object, Blob, TypedArray, ArrayBuffer, or Archive"); }
    return settle(() => { fs.writeFileSync(to, made(c), { mode: 0o644 }); });
  }
  [Symbol.for("nodejs.util.inspect.custom")]() {
    const c = this.#c;
    if (c.files) return "Archive {\n  files: " + c.files.filter(f => !f.name.endsWith("/")).length + "\n}";
    if (onDisk(c.data)) return "Archive {}";
    const b = c.data[stored]();
    let n = 0;
    try { n = (c.format ?? detect(b)) === "zip" ? claimed(b) : countFiles(b); } catch { }
    return "Archive (" + N.human(b.length) + ") {\n  files: " + n + "\n}";
  }
}
N.define(Archive, "length", { value: 0, configurable: true });
N.define(Archive.write, "length", { value: 2, configurable: true });
N.define(Archive.prototype.files, "length", { value: 0, configurable: true });
for (const k of ["blob", "bytes", "extract", "files"]) N.define(Archive.prototype, k, { enumerable: true });
N.define(Archive.prototype, Symbol.toStringTag, { value: "Archive", configurable: true });
return { Archive, bytesOf: a => { try { return a instanceof Archive ? made(Archive[get](a)) : U; } catch (e) { throw e instanceof TarError ? new Error(e.text) : e; } } };
