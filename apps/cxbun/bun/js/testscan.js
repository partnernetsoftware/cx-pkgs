// The search for the test files of `bun test`: cli/test/Scanner.rs of Bun, with what it needs of the resolver's
// listings of directories (resolver/fs.rs, resolver/lib.rs: the entries, their kinds and links, and the paths that
// are too long) and of sys.typed_spelling.  make(cwd, ignore) gives a scanner: set `filters`, call scan(path) for
// every root, read `searched`, and take() the files.  A file can be in the list more than once.
const Y = N.sys, P = N.builtin("path"), { Buffer } = N.builtin("buffer");
const win = G.process.platform === "win32";
// MAX_PATH_BYTES of bun_core
const MAX = win ? 32767 * 3 + 1 : G.process.platform === "linux" ? 4096 : 1024;
const ENOENT = Y.errno("ENOENT"), ENOTDIR = Y.errno("ENOTDIR"), ELOOP = Y.errno("ELOOP");
const ends = [".test", "_test", ".spec", "_spec"];
const scripts = new Set([".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs", ".mts", ".cts"]);
const DIR = 1, FILE = 2, DANGLING = 3;
const NAME = 1, LISTING = 2;

// ---- text as the bytes it is on disk
const wide = /[\ud800-\uffff]/;
const fits = s => s.length * 3 <= MAX || Buffer.byteLength(s) <= MAX;
const cmpBytes = (a, b) => a === b ? 0 : wide.test(a) || wide.test(b) ? Buffer.compare(Buffer.from(a), Buffer.from(b)) : a < b ? -1 : 1;
const lowerAscii = s => /[A-Z]/.test(s) ? s.replace(/[A-Z]/g, c => String.fromCharCode(c.charCodeAt(0) + 32)) : s;

// ---- paths
const isSep = c => c === "/" || win && c === "\\";
const hasTrailingSep = s => s.length > 0 && isSep(s[s.length - 1]);
const withoutTrailingSep = s => { let n = s.length; while (n > 1 && isSep(s[n - 1])) n--; return n === s.length ? s : s.slice(0, n); };
// what is left of `path` below `dir`, or null
const stripPrefix = (path, dir) => {
  if (dir === "") return P.isAbsolute(path) ? null : path;
  dir = withoutTrailingSep(dir);
  if (dir === "/") return path[0] === "/" ? path.replace(/^\/+/, "") : null;
  if (!path.startsWith(dir)) return null;
  const rest = path.slice(dir.length);
  if (rest !== "" && !isSep(rest[0])) return null;
  let i = 0;
  while (i < rest.length && isSep(rest[i])) i++;
  return rest.slice(i);
};
const components = s => s.split(win ? /[\\/]+/ : /\/+/).filter(x => x !== "");
const exists = p => Y.access(p, 0) === 0;

// sys.existing_spelling: `path` if it is there, or else with `/` for `\`; an absolute one keeps the part that exists
const fromPortableRooted = t => win || t.startsWith("/") ? t : t.replaceAll("\\", "/");
const fromPortable = t => { const c = fromPortableRooted(t); return c !== t && c.startsWith("/") ? "." + c : c; };
const existingSpelling = path => {
  const last = win ? -1 : path.lastIndexOf("\\");
  if (last < 0 || path.includes("\0")) return path;
  const endOfName = at => { const i = path.indexOf("/", at); return i < 0 ? path.length : i; };
  const there = p => exists(P.normalize(p));
  if (!P.isAbsolute(path)) return there(path.slice(0, endOfName(last))) && there(path) ? path : fromPortable(path);
  // anyone who can add a name could put `..\a` in the way of `../a`
  const isName = prefix => !P.basename(prefix).split(/[\\/]/).includes("..") || stripPrefix(G.process.cwd(), prefix) !== null;
  let kept = 0;
  for (;;) {
    const at = path.indexOf("\\", kept);
    if (at < 0) return path;
    const end = endOfName(at);
    if (end >= MAX || !isName(path.slice(0, end)) || !there(path.slice(0, end))) {
      const k = Math.max(kept, path.startsWith("//") ? 1 : 0);
      return path.slice(0, k) + "/" + path.slice(k).replaceAll("\\", "/").replace(/^\/+/, "");
    }
    kept = end;
  }
};
// sys.typed_spelling: the converted spelling of what was typed in `base`, or `path` if only that is there
const typedSpelling = (base, path) => {
  const c = P.isAbsolute(path) ? existingSpelling(path) : fromPortableRooted(path);
  if (c !== path && !P.isAbsolute(c) && !exists(P.resolve(base, c))) {
    const typed = base + (hasTrailingSep(base) ? "" : "/") + path;
    if (existingSpelling(typed) === typed) return path;
  }
  return c;
};

const couldBeTestFile = (name, needsSuffix) => {
  const e = P.extname(name);
  if (e === "" || !scripts.has(e)) return false;
  if (!needsSuffix) return true;
  const b = name.slice(0, name.length - e.length);
  return ends.some(s => b.endsWith(s));
};

// A directory that was scanned through a link, by its real path.  `parent` is the directory it was listed in, which
// for a link is not the parent of `real`.
const resolved = (real, parent) => ({ real, parent });
const childAt = (dir, real) => resolved(real, dir);
const childNamed = (dir, name) => resolved(P.join(dir.real, name), dir);
const isAtOrAboveAncestor = dir => { for (let a = dir.parent; a; a = a.parent) if (stripPrefix(a.real, dir.real) !== null) return true; return false; };

const make = (cwd, ignore) => {
  // ---- the listings of the resolver: one for a spelling of a directory, read once
  const lists = new Map();
  // The resolver has read the working directory and those above it before the search starts.
  const readBefore = key => key === withoutTrailingSep(cwd) || stripPrefix(cwd, key) !== null;
  // fs.join_dir_entry: the absolute path of the entry `name` of `dir`, or null if it is longer than MAX
  const joinDirEntry = (dir, name) => { const d = P.resolve(cwd, dir), p = d + (hasTrailingSep(d) ? "" : "/") + name; return fits(p) ? p : null; };
  // RealFS.kind: lstat, and for a link what it leads to and the real path of that
  const statEntry = e => {
    if (!e.needStat) return;
    e.needStat = false;
    const abs = joinDirEntry(e.dir, e.name);
    if (abs === null) return;
    const s = Y.stat(abs, false);
    if (typeof s === "number") return;
    let m = s[2] & 61440;
    if (m === 40960) {
      const t = Y.stat(abs, true);
      if (typeof t === "number") { if (t === -ENOENT || t === -ENOTDIR || t === -ELOOP) e.kind = DANGLING; return; }
      const real = Y.realpath(abs);
      if (typeof real === "number") return;
      e.symlink = real;
      m = t[2] & 61440;
    }
    e.kind = m === 16384 ? DIR : FILE;
  };

  const s = {
    filters: [],          // when empty, no filters are applied
    searched: 0,
    files: [],
    firstFoundBy: new Map(),
    hasIterated: false,
    dirsToScan: [],
    rootPath: "",
    resolvedRoot: null,
    // ordered by path, shortest first, because --shard needs the same result for any order of readdir
    symlinkedDirsToScan: [],
    currentSymlinkedDir: null,
    dirsInCycles: new Set(),       // real paths of scanned directories that are part of a cycle of links
    scannedTargetKeys: new Set(),

    // one argument can name a file in the directory that another one names
    addTestFile(path, by) {
      let first = s.firstFoundBy.get(path);
      if (first === undefined) { first = by; s.firstFoundBy.set(path, by); }
      if (first === by) s.files.push(path);
    },
    take() { const f = s.files; s.files = []; return f; },

    // false: the entrypoint does not exist or is too long; never for the directories below it
    scan(pathLiteral) {
      let path = P.resolve(cwd, typedSpelling(cwd, pathLiteral));
      if (hasTrailingSep(pathLiteral) && !hasTrailingSep(path)) path += P.sep;
      if (!fits(path)) return false;
      s.rootPath = path;
      s.resolvedRoot = null;
      s.dirsInCycles = new Set();
      s.scannedTargetKeys = new Set();

      const root = s.readDirWithName(path);
      if (root.err !== undefined) {
        if (root.err === ENOTDIR) { const file = withoutTrailingSep(path); if (s.isTestFile(file)) s.addTestFile(file, NAME); }
        else if (root.err === ENOENT) return false;
      }

      for (let i = 0; i < s.dirsToScan.length; i++) {
        const e = s.dirsToScan[i], path2 = joinDirEntry(e.dir, e.name);
        if (path2 !== null) s.readDirWithName(path2);
      }
      s.dirsToScan = [];

      while (s.symlinkedDirsToScan.length) {
        const q = s.symlinkedDirsToScan.shift(), entry = q.entry;
        if (s.reentersCycle(entry)) continue;
        if (entry.targetKey !== undefined) s.scannedTargetKeys.add(entry.targetKey);
        s.currentSymlinkedDir = entry.dir;
        s.readDirWithName(q.path);
        s.currentSymlinkedDir = null;
      }
      return true;
    },

    // `target` is empty unless `dirPath` is a link
    enqueueSymlinkedDir(dirPath, target) {
      let entry;
      const parent = s.currentSymlinkedDir;
      if (parent) {
        entry = target === "" ? { dir: childNamed(parent, P.basename(dirPath)), kind: "directory" } : { dir: childAt(parent, target), kind: "nested" };
        let start = -1, i = 0;
        for (let a = parent; a; a = a.parent, i++) if (a.real === entry.dir.real) { start = i; break; }
        if (start >= 0) {
          i = 0;
          for (let a = parent; a && i <= start; a = a.parent, i++) s.dirsInCycles.add(a.real);
          return;
        }
      } else {
        const dir = childAt(s.resolveFromRoot(P.dirname(dirPath)), target);
        entry = isAtOrAboveAncestor(dir) ? { dir, kind: "ancestor", targetKey: s.targetKey(dirPath, target) } : { dir, kind: "symlink" };
      }
      // a map in the order (length, path), in which the same path replaces what was there
      const q = { len: Buffer.byteLength(dirPath), path: dirPath, entry }, list = s.symlinkedDirsToScan;
      let lo = 0, hi = list.length;
      while (lo < hi) { const mid = lo + hi >> 1, o = list[mid]; if (o.len < q.len || o.len === q.len && cmpBytes(o.path, q.path) < 0) lo = mid + 1; else hi = mid; }
      if (lo < list.length && list[lo].path === dirPath) list[lo] = q; else list.splice(lo, 0, q);
    },

    // `dirPath` has no link in it below the root
    resolveFromRoot(dirPath) {
      if (!s.resolvedRoot) { const real = Y.realpath(s.rootPath); s.resolvedRoot = resolved(typeof real === "number" ? s.rootPath : real, null); }
      let dir = s.resolvedRoot;
      for (const name of components(stripPrefix(dirPath, s.rootPath) ?? "")) dir = childNamed(dir, name);
      return dir;
    },

    // equal for links to one target below which every filter matches the same files
    targetKey(symlinkPath, target) {
      let rel = P.relative(cwd, symlinkPath);
      if (rel !== "" && !hasTrailingSep(rel)) rel += P.sep;
      let key = target;
      for (const f of s.filters) {
        let n = 0;
        if (rel.includes(f)) n = f.length;
        else for (let len = f.length - 1; len >= 1; len--) if (rel.endsWith(f.slice(0, len))) { n = len; break; }
        key += "\0" + n;
      }
      return key;
    },

    // the check of the ancestors alone leaves n! paths through n directories that link to each other
    reentersCycle(entry) {
      if (!s.dirsInCycles.has(entry.dir.real)) return false;
      if (entry.kind === "ancestor") return s.scannedTargetKeys.has(entry.targetKey);
      if (entry.kind === "nested") return !!entry.dir.parent && s.dirsInCycles.has(entry.dir.parent.real) || isAtOrAboveAncestor(entry.dir);
      return false;
    },

    // RealFS.read_directory_with_iterator, and the entries of a listing that was there already in the order of
    // their names.  Gives { err } for a directory that can not be read.
    readDirWithName(name) {
      s.hasIterated = false;
      const key = withoutTrailingSep(name);
      let l = lists.get(key);
      if (l === undefined) {
        const names = Y.readdir(key, true);
        if (typeof names === "number") { l = { err: -names }; lists.set(key, l); return l; }
        l = { dir: name, byName: new Map() };
        lists.set(key, l);
        const fresh = !readBefore(key);
        for (let i = 0; i < names.length; i += 2) {
          const k = names[i + 1];
          if (k < 0) continue;       // a device, a pipe, a socket: not kept
          const lower = lowerAscii(names[i]);
          const e = { dir: name, name: names[i], lower, kind: k === DIR ? DIR : FILE, needStat: k === 0, symlink: "", seen: false };
          if (!l.byName.has(lower)) l.byName.set(lower, e);
          if (fresh) s.next(e);
        }
      }
      if (!s.hasIterated && l.byName) {
        const entries = [...l.byName.values()].sort((a, b) => cmpBytes(a.lower, b.lower));
        for (const e of entries) s.next(e);
      }
      return l;
    },

    doesAbsolutePathMatchFilter(name) { return !s.filters.length || s.filters.some(f => name.startsWith(f)); },
    doesPathMatchFilter(name) { return !s.filters.length || s.filters.some(f => name.includes(f)); },
    // the path is matched as it is below the working directory
    matchesPathIgnorePattern(abs) {
      if (!ignore.length) return false;
      const rel = P.relative(cwd, abs);
      for (const g of ignore) {
        if (g.match(rel)) return true;
        // Only a pattern with ** is tried with a separator at the end ("vendor/**"): "vendor/*" must not prune
        // the whole directory, because * does not cross a separator.
        if (rel !== "" && g.text.includes("**") && g.match(rel + "/")) return true;
      }
      return false;
    },
    isTestFile(name) { return couldBeTestFile(name, false) && s.doesPathMatchFilter(name) && !s.matchesPathIgnorePattern(name); },

    next(e) {
      const name = e.lower;
      s.hasIterated = true;
      statEntry(e);
      if (e.kind === DIR) {
        if (name[0] === "." || name === "node_modules") return;
        const dirPath = joinDirEntry(e.dir, e.name);
        if (dirPath === null) return;
        // ignored trees are pruned early, so that they are never walked
        if (s.matchesPathIgnorePattern(dirPath)) return;
        s.searched++;
        if (e.symlink !== "" || s.currentSymlinkedDir) { s.enqueueSymlinkedDir(dirPath, e.symlink); return; }
        s.dirsToScan.push(e);
      } else if (e.kind === FILE) {
        if (e.seen) return;         // already seen it
        s.searched++;
        if (!couldBeTestFile(name, true)) return;
        const path = joinDirEntry(e.dir, e.name);
        if (path === null) return;
        if (!s.doesAbsolutePathMatchFilter(path) && !s.doesPathMatchFilter(P.relative(cwd, path))) return;
        if (s.matchesPathIgnorePattern(path)) return;
        e.seen = true;
        s.addTestFile(path, LISTING);
      }
    },
  };
  return s;
};
return { make, couldBeTestFile, MAX };
