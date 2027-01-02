// fs.watch over inotify and fs.watchFile over a look from time to time: what Bun's internal/fs/watch and internal/fs/watchfile ask of the system.
// Without inotify (not Linux) fs.watch answers ENOSYS.
const Y = N.sys, fs = N.builtin("fs"), path = N.builtin("path"), { Buffer } = N.builtin("buffer"), TE = TypeError, U = undefined;
const bad = m => N.coded(TE, "ERR_INVALID_ARG_TYPE", m);
// MODIFY, ATTRIB, MOVED_FROM, MOVED_TO, CREATE, DELETE, DELETE_SELF, MOVE_SELF
const ALL = 0xfc6, NEW = 0x180, GONE = 0xc00, RENAME = 0xfc0, OVER = 0x4000, IGNORED = 0x8000, DIR = 0x40000000;
const named = p => typeof p === "string" ? p : Buffer.isBuffer(p) || ArrayBuffer.isView(p) ? Y.name(p) : p instanceof G.URL ? N.builtin("url").fileURLToPath(p) : (() => { throw bad("filename must be a string or TypedArray"); })();
const isDir = (p, follow) => { const s = Y.stat(p, follow); return typeof s !== "number" && (s[2] & 61440) === 16384; };
function watch(p, o, f) {
  if (typeof o === "function") { f = o; o = {}; }
  p = named(p);
  if (o !== U && o !== null && typeof o !== "object") throw bad("Expected \"listener\" callback to be a function");
  let { persistent, recursive, encoding, signal } = o ?? {};
  if (persistent !== U && persistent !== null && typeof persistent !== "boolean") throw bad("persistent must be a boolean");
  if (recursive !== U && recursive !== null && typeof recursive !== "boolean") throw bad("recursive must be a boolean");
  if (encoding !== U && encoding !== null && encoding !== "buffer" && !Buffer.isEncoding(encoding)) throw N.coded(TE, "ERR_INVALID_ARG_VALUE", "The argument 'encoding' is invalid encoding. Received '" + encoding + "'");
  if (signal !== U && signal !== null && !(signal instanceof AbortSignal)) throw bad("signal is not of type AbortSignal");
  const fail = rc => { const e = N.sysError(rc, "watch", p); e.filename = p; return e; };
  const root = path.resolve(p), dir = isDir(root, true), base = path.basename(root), where = new Map(), ctx = N.context(), room = new Uint8Array(65536), view = new DataView(room.buffer);
  let fd = Y.inotify(), last = "", at = 0;
  if (fd < 0) throw fail(fd);
  const add = (abs, rel) => { const wd = Y.inotifyAdd(fd, abs, ALL); if (wd >= 0) where.set(wd, rel); return wd; };
  const rc = add(root, "");
  if (rc < 0) { Y.close(fd); throw fail(rc); }
  const walk = (abs, rel, tell) => { const l = Y.readdir(abs, true); if (typeof l === "number") return; const kinds = new Map(); for (let i = 0; i < l.length; i += 2) kinds.set(l[i], l[i + 1]); for (const k of [...kinds.keys()].sort()) { const a = abs + "/" + k, r = rel ? rel + "/" + k : k, t = kinds.get(k); if (t === 4 || (t === 0 && isDir(a, false))) { add(a, r); tell?.(r); walk(a, r, tell); } else tell?.(r); } };
  if (recursive && dir) walk(root, "");
  const call = (...a) => { const was = N.context(); N.context(ctx); try { f(...a); } finally { N.context(was); } };
  const out = r => encoding === "buffer" ? Buffer.from(Y.nameBytes(r)) : encoding && !/^utf-?8$/i.test(encoding) ? Buffer.from(Y.nameBytes(r)).toString(encoding) : r;
  const emit = (kind, rel, always) => { const k = kind + rel, t = N.mono(); if (!always && k === last && t - at <= 1) return; last = k; at = t; queue.push([kind, out(rel)]); };
  const queue = [];
  const take = () => {
    const n = Y.read(fd, room, 0, room.length, -1);
    for (let i = 0; i < n;) {
      const wd = view.getInt32(i, true), mask = view.getUint32(i + 4, true), len = view.getUint32(i + 12, true);
      let end = i + 16; while (end < i + 16 + len && room[end]) end++;
      const name = Y.name(room.slice(i + 16, end));
      i += 16 + len;
      if (mask & OVER) { queue.push(["change", null]); continue; }
      const sub = where.get(wd);
      if (sub === U) continue;
      if (mask & IGNORED) { where.delete(wd); if (sub === "" && (!dir || !recursive)) emit("rename", base, true); continue; }
      const rel = !dir ? base : sub === "" ? (name === "" && !recursive ? base : name) : name === "" ? sub : sub + "/" + name;
      emit(mask & RENAME ? "rename" : "change", rel);
      if (recursive && mask & DIR && mask & NEW && name) { add(path.join(root, rel), rel); walk(path.join(root, rel), rel, r => emit("rename", r)); }
    }
  };
  const tell = () => { while (queue.length && fd >= 0) { const [k, r] = queue.shift(); call(k, r); } };
  const w = { ref: persistent !== false, fds: () => fd < 0 ? [] : [fd], ready() { take(); tell(); }, check() {}, over: () => fd < 0 };
  const onAbort = () => { if (fd < 0) return; try { call("error", signal.reason, true); } finally { h.close(); } };
  const h = { close() { if (fd < 0) return; const k = fd; fd = -1; queue.length = 0; Y.close(k); signal?.removeEventListener("abort", onAbort); call("close", U); }, ref() { w.ref = true; }, unref() { w.ref = false; } };
  N.watch(w);
  if (signal) { if (signal.aborted) process.nextTick(onAbort); else signal.addEventListener("abort", onAbort, { once: true }); }
  return h;
}
function watchFile(p, o, f) {
  p = named(p);
  let every = 5007, { persistent, interval, bigint } = o ?? {};
  if (persistent !== U && persistent !== null && typeof persistent !== "boolean") throw N.coded(TE, "ERR_INVALID_ARG_TYPE", "The \"persistent\" argument must be of type boolean. Received " + N.received(persistent));
  if (interval !== U) { if (typeof interval !== "number") throw bad("interval must be a number"); every = Math.max(5, interval | 0); }
  const full = path.resolve(p.startsWith("file://") ? p.slice(7) : p), ctx = N.context();
  const look = () => { const a = Y.stat(full, true, !!bigint); return typeof a === "number" ? null : a; };
  const same = (a, b) => a === b || (a !== null && b !== null && a.every((v, i) => i === 8 || v === b[i]));
  let was = look(), shown = N.statsOf(was, bigint), live = true;
  const call = (a, b) => { const c = N.context(); N.context(ctx); try { f(a, b); } finally { N.context(c); } };
  const first = was === null ? setImmediate(() => { if (live) call(shown, N.statsOf(null, bigint)); }) : U;
  const timer = setInterval(() => { const now = look(); if (same(now, was)) return; was = now; const prev = shown; shown = N.statsOf(now, bigint); call(shown, prev); }, every);
  const h = { close() { live = false; clearInterval(timer); clearImmediate(first); }, ref() { timer.ref(); first?.ref?.(); }, unref() { timer.unref(); } };
  if (persistent === false) h.unref();
  return h;
}
// fs.promises.watch: the watcher is there at once, and what happens before it is asked for waits in a row
function watchAll(p, o = {}) {
  if (typeof p !== "string") { const q = Buffer.isBuffer(p) ? p.toString() : N.up("internal/url").toPathIfFileURL(p); if (typeof q !== "string") throw N.codeError("ERR_INVALID_ARG_TYPE", "filename", ["string", "Buffer", "URL"], p); p = q; }
  if (typeof o === "string") o = { encoding: o };
  const skip = N.up("internal/fs/watch").createIgnoreMatcher(o?.ignore), signal = o?.signal, done = { value: U, done: true };
  if (signal !== U && (signal === null || typeof signal !== "object" || !("aborted" in signal))) throw N.codeError("ERR_INVALID_ARG_TYPE", "options.signal", "AbortSignal", signal);
  const stopped = () => { const e = new Error("The operation was aborted", { cause: signal.reason }); e.name = "AbortError"; e.code = "ABORT_ERR"; return e; };
  if (signal?.aborted) return { [Symbol.asyncIterator]() { let over = false; return { async next() { if (over) return done; over = true; throw stopped(); }, return() { over = true; return done; } }; } };
  const row = []; let wake = null;
  const stir = () => { const f = wake; wake = null; f?.(); };
  const h = watch(p, o ?? {}, (kind, name) => { if (kind !== "close" && kind !== "error" && name != null && skip?.(name)) return; row.push({ __proto__: null, eventType: kind, filename: name }); stir(); });
  const halt = () => { h.close(); stir(); }, leave = () => signal?.removeEventListener("abort", halt);
  signal?.addEventListener("abort", halt, { once: true });
  return { [Symbol.asyncIterator]() {
    let over = false;
    return {
      async next() {
        while (!over) {
          if (signal?.aborted) { over = true; throw stopped(); }
          const e = row.shift();
          if (e) { if (e.eventType === "close") { over = true; leave(); return done; } if (e.eventType === "error") { over = true; h.close(); leave(); throw e.filename; } return { value: e, done: false }; }
          await new Promise(r => { wake = r; });
        }
        return done;
      },
      return() { if (!over) { h.close(); over = true; leave(); stir(); } return done; },
    };
  } };
}
return { watch, watchFile, watchAll };
