// bun:test, the runner: scopes, collection, the order of hooks and tests, execution and the lines it prints.
// Follows src/runtime/test_runner of Bun (Collection.rs, Order.rs, Execution.rs, ScopeFunctions.rs, bun_test.rs).
// The other parts load when they are first used: js/expect.js, js/mocks.js, js/snapshot.js, js/faketimers.js;
// js/testcli.js is the command `bun test`.
//
// N.T is what the parts share:
//   T.cur       the sequence (a test with its hooks) whose callback runs, or null. Of it: .entry (the test, or null for
//               beforeAll/afterAll), .name (the names of the scopes and the test, joined by " "), .expects, .assertions
//               (null, -1 for "at least one", or the count), .file, .pending (matchers that wait)
//   T.file      the path of the test file that loads or runs
//   T.expects   every expect() call of the run
//   T.opt       the options of the command line
//   T.snap      counts of snapshots {total, passed, failed, added}
//   T.part(n)   a part: "expect", "mocks", "snapshot", "faketimers"
//   T.atFileEnd callbacks after each file (the snapshots are written there), T.atRunEnd after the last
//   T.real      setTimeout, clearTimeout, Date and so on as they were before anybody faked them
const T = N.T = {
  cur: null, file: null, expects: 0,
  opt: { timeout: 5000, todo: false, only: false, bail: 0, retry: 0, rerun: 1, filter: null, concurrent: false, maxConcurrency: 20, update: false, ci: false, agent: false, dots: false, onlyFailures: false, randomize: false, seed: 0, isolate: false, passWithNoTests: false, concurrentGlob: null },
  sum: { pass: 0, fail: 0, skip: 0, todo: 0, label: 0, errors: 0, files: 0, shuffled: 0 },
  snap: { total: 0, passed: 0, failed: 0, added: 0 },
  atFileEnd: [], atRunEnd: [], atTestStart: [], atTestEnd: [],
  real: { setTimeout: G.setTimeout, clearTimeout: G.clearTimeout, setInterval: G.setInterval, clearInterval: G.clearInterval, setImmediate: G.setImmediate, Date: G.Date, now: N.mono },
  repeat: { fail: [], skip: [], todo: [] }, junit: null, colors: false, lastDot: false,
};
const parts = new Map();
T.part = n => { let p = parts.get(n); if (!p) { p = N.load(n)(N, G); parts.set(n, p); } return p; };
const env = () => G.process.env;

// ---- what is printed
const codes = { r: "\x1b[0m", d: "\x1b[2m", b: "\x1b[1m", red: "\x1b[31m", green: "\x1b[32m", yellow: "\x1b[33m", magenta: "\x1b[35m", blue: "\x1b[34m", cyan: "\x1b[36m", i: "\x1b[3m", u: "\x1b[4m" };
const pretty = T.pretty = s => s.replace(/<(\/?)(r|d|b|red|green|yellow|magenta|blue|cyan|i|u)>/g, (m, c, k) => T.colors ? (c ? codes.r : codes[k]) : "");
const err = T.err = s => { N.write(2, pretty(s)); };
const raw = T.raw = s => { N.write(2, s); };
T.flushOut = () => { const c = G.console; if (c && c.flush_) c.flush_(); };
T.showError = e => { let s; try { s = N.inspect(e, { raw: true, colors: T.colors }); } catch (x) { s = "error: " + String(x); } return (N.cls(e) === 3 || /^\s*(\d+ \| |error: |\w*Error: )/.test(s) || s.startsWith("\x1b") ? "" : "error: ") + s + "\n"; };
const printError = T.printError = e => { T.flushOut(); if (T.junit && T.cur) (T.cur.failures ??= []).push(e); raw(T.showError(e)); };
const elapsed = ms => ms > 0.01 ? (T.colors ? " \x1b[0m\x1b[2m[" + (ms > 1000 ? "\x1b[0m\x1b[33m" : "") + ms.toFixed(2) + "ms" + "\x1b[0m\x1b[2m]\x1b[0m" : " [" + ms.toFixed(2) + "ms]") : "";
T.elapsed = elapsed;

// ---- scopes and entries
const newHooks = () => ({ beforeAll: [], afterAll: [], beforeEach: [], afterEach: [], aroundEach: [], aroundAll: [] });
const newScope = (name, parent, cfg) => ({ scope: true, name, parent, entries: [], hooks: newHooks(), mode: cfg.mode, only: cfg.only ? 1 : 0, concurrent: cfg.concurrent, failed: false, has: false, line: 0, retry: cfg.retry, repeats: cfg.repeats, timeout: cfg.timeout });
let F = null;    // the file: {path, root, active, phase, queue, now}
const preload = newHooks();
T.preloading = false;
const newFile = path => ({ path, root: newScope("", null, { mode: "normal" }), active: null, phase: "collection", queue: [], waiting: [], groups: null, hasOnly: false, live: new Set() });
T.begin = path => { F = newFile(path); F.active = F.root; T.file = path; return F; };
T.fileOf = () => F;

const fullName = (name, scope, sep) => { const p = [name]; for (let q = scope; q && q.parent; q = q.parent) if (q.name !== "") p.unshift(q.name); return p.join(sep); };
const inherited = (scope, k) => { for (let q = scope; q; q = q.parent) if (q[k] !== undefined && q[k] !== null) return q[k]; return undefined; };
const modeOf = (mode, scope) => { for (let q = scope; q; q = q.parent) if (q.mode === "skip" || q.mode === "todo") return mode === "todo" ? mode : q.mode; return mode; };
const markOnly = scope => { for (let q = scope; q; q = q.parent) { if (q.only === 0) q.only = 2; } F.hasOnly = true; };
const markHas = scope => { for (let q = scope; q && !q.has; q = q.parent) q.has = true; };

const phaseError = what => {
  if (!F || F.phase === "done") return new Error("Cannot call " + what + "() after the test run has completed");
  if (F.phase === "execution") return new Error("Cannot call " + what + "() inside a test. Call it inside describe() instead.");
  return null;
};
const inCI = () => { const c = env().CI; return c !== undefined && c !== "false" && c !== "0" && c !== ""; };
T.inCI = inCI;

const nameOf = (v, sig) => {
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "bigint") return String(v);
  if (typeof v === "function") { if (v.name) return v.name; }
  if (v === undefined || v === null) return undefined;
  throw new TypeError(sig + "() expects first argument to be a named class, named function, number, or string");
};
const optionsOf = (o, sig) => {
  const r = { timeout: undefined, retry: undefined, repeats: undefined };
  if (o === undefined || o === null) return r;
  if (typeof o === "number") { r.timeout = o; return r; }
  if (typeof o === "function") throw new TypeError(sig + "() expects options to be a number or object, not a function");
  if (typeof o !== "object") throw new TypeError(sig + "() expects options to be a number or object");
  if (o.timeout !== undefined) { if (typeof o.timeout !== "number") throw new TypeError(sig + "() expects timeout to be a number"); r.timeout = o.timeout; }
  if (o.retry !== undefined) { if (typeof o.retry !== "number") throw new TypeError(sig + "() expects retry to be a number"); r.retry = o.retry; }
  if (o.repeats !== undefined) { if (typeof o.repeats !== "number") throw new TypeError(sig + "() expects repeats to be a number"); r.repeats = o.repeats; }
  if (r.retry !== undefined && r.repeats !== undefined && r.retry !== 0 && r.repeats !== 0) throw new TypeError(sig + "(): Cannot set both retry and repeats");
  for (const k of ["concurrent", "skip", "todo", "only", "fails", "sequential"]) if (o[k] !== undefined) r[k] = o[k];
  return r;
};
const ordinal = ["first", "second", "third", "fourth"];

const addDescribe = (cfg, sig, name, fn, opt) => {
  const bad = phaseError("describe");
  if (bad) throw bad;
  if (typeof fn !== "function" && typeof opt === "function") [fn, opt] = [opt, fn];
  if (typeof name === "function" && fn === undefined && !name.name) { fn = name; name = undefined; }
  const n = nameOf(name, sig) ?? "";
  if (fn !== undefined && typeof fn !== "function") throw new TypeError(sig + "() expects a function as the second argument");
  const o = optionsOf(opt, sig);
  if (cfg.only) { if (inCI()) throw new Error(".only is disabled in CI environments to prevent accidentally skipping tests. To override, set the environment variable CI=false."); }
  const s = newScope(n, F.active, { mode: cfg.mode, only: cfg.only, concurrent: cfg.concurrent, retry: o.retry, repeats: o.repeats, timeout: o.timeout });
  if (cfg.only) markOnly(F.active);
  F.active.entries.push(s);
  if (fn) F.waiting.push({ fn, from: F.active, scope: s, args: cfg.args });
};
const addTest = (cfg, sig, name, fn, opt) => {
  const bad = phaseError("test");
  if (bad) throw bad;
  if (typeof fn !== "function" && typeof opt === "function") [fn, opt] = [opt, fn];
  else if (fn !== undefined && fn !== null && typeof fn !== "function" && opt === undefined) { opt = fn; fn = undefined; }
  if (typeof name === "function" && fn === undefined && opt === undefined && cfg.mode !== "todo") { fn = name; }
  const n = nameOf(name, sig);
  const o = optionsOf(opt, sig);
  let mode = cfg.mode;
  if (o.skip) mode = "skip"; else if (o.todo) mode = "todo"; else if (o.fails) mode = "failing";
  if (typeof fn !== "function") {
    if (mode !== "todo") throw new TypeError(sig + " expects a function as the second argument");
    fn = undefined;
  }
  const only = cfg.only || !!o.only;
  if (only && inCI()) throw new Error(".only is disabled in CI environments to prevent accidentally skipping tests. To override, set the environment variable CI=false.");
  const scope = F.active;
  let concurrent = cfg.concurrent ?? (o.concurrent === undefined ? (o.sequential ? false : undefined) : !!o.concurrent) ?? inherited(scope, "concurrent") ?? (T.opt.concurrent || F.concurrentFile || false);
  const e = {
    kind: "test", name: n, parent: scope, fn, mode: modeOf(mode, scope), only: only ? 1 : 0, concurrent,
    timeout: o.timeout ?? inherited(scope, "timeout") ?? T.opt.timeout, retry: o.retry ?? inherited(scope, "retry") ?? T.opt.retry, repeats: o.repeats ?? inherited(scope, "repeats") ?? 0,
    args: cfg.args, done: false, label: false, line: 0, vitest: cfg.vitest, whole: cfg.whole,
  };
  if (fn) e.done = fn.length > (cfg.args ? cfg.args.length : 0) && !cfg.vitest;
  if (T.opt.filter && !T.opt.filter.test(fullName(n ?? "", scope, " "))) { e.fn = undefined; e.label = true; }
  if (e.fn && !(e.mode === "todo" && !T.opt.todo)) markHas(scope);
  else if (e.fn && e.mode === "todo") markHas(scope);
  if (only) markOnly(scope);
  scope.entries.push(e);
};

// `%s` and `$name` in the name of a row
const fmtName = (name, a, index) => {
  let i = 0;
  let s = String(name);
  if (a.length === 1 && a[0] !== null && typeof a[0] === "object" && !Array.isArray(a[0]) || a.length === 1 && Array.isArray(a[0]) && false) {
    const o = a[0];
    s = s.replace(/\$(#|[A-Za-z_$][\w$]*(?:\.[\w$]+|\[\d+\])*)/g, (m, p) => {
      if (p === "#") return String(index);
      let v = o;
      for (const q of p.replace(/\[(\d+)\]/g, ".$1").split(".")) { if (v === null || v === undefined || !(q in Object(v))) return m; v = v[q]; }
      return typeof v === "string" ? v : T.part("snapshot").oneLine(v);
    });
  } else s = s.replace(/\$#/g, String(index));
  return s.replace(/%([%sdifjoOp#])/g, (m, c) => {
    if (c === "%") return "%";
    if (c === "#") return String(index);
    if (i >= a.length) return m;
    const v = a[i++];
    switch (c) {
      case "s": return typeof v === "string" ? v : typeof v === "symbol" ? String(v) : typeof v === "object" && v !== null || typeof v === "function" ? N.inspect(v, { depth: 0, compact: true }) : Object.is(v, -0) ? "-0" : String(v);
      case "d": return typeof v === "bigint" ? v + "n" : typeof v === "symbol" ? "NaN" : String(Number(v));
      case "i": return typeof v === "bigint" ? v + "n" : typeof v === "symbol" ? "NaN" : String(parseInt(v));
      case "f": return typeof v === "symbol" ? "NaN" : String(parseFloat(v));
      case "j": try { return JSON.stringify(v) ?? "undefined"; } catch { return "[Circular]"; }
      case "p": return T.part("snapshot").oneLine(v);
      default: return N.inspect(v, { depth: c === "o" ? 4 : 2 });
    }
  });
};
T.fmtName = fmtName;

// ---- test, describe and what can follow them
const CFG = Symbol("cfg");
const SP = Object.create(Function.prototype);
const show = c => c.kind + (c.only ? ".only" : "") + (c.mode !== "normal" ? "." + c.mode : "") + (c.concurrent === true ? ".concurrent" : c.concurrent === false ? ".serial" : "");
const make = cfg => {
  const sig = show(cfg);
  const f = function (name, a, b) {
    if (cfg.kind === "describe") addDescribe(cfg, sig, name, a, b); else addTest(cfg, sig, name, a, b);
  };
  N.define(f, CFG, { value: cfg });
  N.define(f, "name", { value: cfg.kind, configurable: true });
  Object.setPrototypeOf(f, SP);
  return f;
};
const derive = (name, how) => Object.defineProperty(SP, name, { get() { const c = this[CFG]; const v = make(how(c)); return v; }, configurable: true, enumerable: false });
derive("skip", c => ({ ...c, mode: "skip" }));
derive("todo", c => ({ ...c, mode: c.mode === "skip" ? "skip" : "todo" }));
derive("only", c => ({ ...c, only: true }));
derive("failing", c => ({ ...c, mode: c.mode === "skip" || c.mode === "todo" ? c.mode : "failing" }));
derive("fails", c => ({ ...c, mode: c.mode === "skip" || c.mode === "todo" ? c.mode : "failing" }));
derive("concurrent", c => ({ ...c, concurrent: true }));
derive("serial", c => ({ ...c, concurrent: false }));
derive("sequential", c => ({ ...c, concurrent: false }));
const cond = (name, how) => N.define(SP, name, { value(c) { return make(how(this[CFG], !!c)); }, writable: true, configurable: true });
cond("if", (c, y) => y ? c : { ...c, mode: "skip" });
cond("runIf", (c, y) => y ? c : { ...c, mode: "skip" });
cond("skipIf", (c, y) => y ? { ...c, mode: "skip" } : c);
cond("todoIf", (c, y) => y ? { ...c, mode: c.mode === "skip" ? "skip" : "todo" } : c);
cond("failingIf", (c, y) => y && c.mode === "normal" ? { ...c, mode: "failing" } : c);
cond("concurrentIf", (c, y) => y ? { ...c, concurrent: true } : c);
cond("serialIf", (c, y) => y ? { ...c, concurrent: false } : c);
const rowsOf = (table, rest, sig) => {
  if (Array.isArray(table) && table.raw && Array.isArray(table.raw)) {    // a template: a | b | expected \n ${1} | ${2} | ${3}
    const heads = table.join("").split("|").map(s => s.trim()).filter(s => s !== "");
    const rows = [];
    for (let i = 0; i + heads.length <= rest.length; i += heads.length) { const o = {}; heads.forEach((h, k) => { o[h] = rest[i + k]; }); rows.push(o); }
    return rows;
  }
  if (table === null || typeof table !== "object" || typeof table[Symbol.iterator] !== "function" && typeof table.length !== "number") throw new Error("Expected array, got " + T.part("snapshot").oneLine(table));
  return Array.isArray(table) ? table : Array.from(table);
};
const eachOf = spread => function (table, ...rest) {
  const c = this[CFG], sig = show(c) + (spread ? ".each" : ".for");
  const rows = rowsOf(table, rest, sig);
  return (name, fn, opt) => {
    if (typeof fn !== "function" && typeof opt === "function") [fn, opt] = [opt, fn];
    rows.forEach((row, k) => {
      const a = spread && Array.isArray(row) ? row : [row];
      const n = typeof name === "function" ? name.name : fmtName(name, a, k);
      const g = typeof fn === "function" ? (c.kind === "describe" ? function () { return fn.apply(this, a); } : fn) : fn;
      make({ ...c, args: a })(n, g, opt);
    });
  };
};
N.define(SP, "each", { value: eachOf(true), writable: true, configurable: true });
N.define(SP, "for", { value: eachOf(false), writable: true, configurable: true });
const test = make({ kind: "test", mode: "normal", only: false, concurrent: undefined });
const describe = make({ kind: "describe", mode: "normal", only: false, concurrent: undefined });

// ---- hooks
const hookOf = (tag) => N.named(tag, function (fn, opt) {
  if (T.preloading && !F) { if (typeof fn !== "function") throw new TypeError(tag + "() expects a function as the first argument"); preload[tag].push({ kind: tag, fn, parent: null, timeout: typeof opt === "number" ? opt : opt?.timeout ?? T.opt.timeout, done: fn.length > 0, pre: true }); return; }
  if (!F || F.phase === "done") throw new Error("Cannot call " + tag + "() after the test run has completed");
  if (typeof fn !== "function") throw new TypeError(tag + "() expects a function as the first argument");
  if (opt !== undefined && typeof opt !== "number" && (typeof opt !== "object" || opt === null)) throw new TypeError(tag + "() expects a number or object as the second argument");
  const e = { kind: tag, fn, parent: F.active, timeout: typeof opt === "number" ? opt : opt?.timeout ?? T.opt.timeout, done: fn.length > 0 };
  if (F.phase === "execution") {
    const s = T.cur;
    if (tag === "beforeAll" || tag === "beforeEach") throw new Error("Cannot call " + tag + "() inside a test. Call it inside describe() instead.");
    if (!s) throw new Error("Cannot call " + tag + "() here. It cannot be called inside a concurrent test. Call it inside describe() instead.");
    if (tag === "afterAll") { e.parent = s.scope; (s.scope.late ??= []).push(e); return; }
    s.extra.push(e);
    return;
  }
  F.active.hooks[tag].push(e);
});
const deferOf = (tag, key) => N.named(tag, function (fn, opt) {
  if (T.preloading && !F) throw new Error("Cannot call " + tag + "() in preload. It can only be called inside a test.");
  if (!F || F.phase === "done") throw new Error("Cannot call " + tag + "() after the test run has completed");
  if (F.phase !== "execution") throw new Error("Cannot call " + tag + "() here. It can only be called inside a test.");
  const s = T.cur;
  if (!s) throw new Error("Cannot call " + tag + "() here. It cannot be called inside a concurrent test. Use test.serial or remove test.concurrent.");
  if (typeof fn !== "function") throw new TypeError(tag + "() expects a function as the first argument");
  s.deferred.push({ when: key, e: { kind: tag, fn, parent: s.scope, timeout: typeof opt === "number" ? opt : opt?.timeout ?? T.opt.timeout, done: false, vitest: true } });
});

// ---- collection: the callback of a describe runs after the one that holds it, a child before the next sibling
const isThenable = v => v !== null && (typeof v === "object" || typeof v === "function") && typeof v.then === "function";
const collect = async () => {
  for (;;) {
    for (let i = F.waiting.length - 1; i >= 0; i--) if (!F.waiting[i].scope.failed) F.queue.push(F.waiting[i]);
    F.waiting.length = 0;
    let q;
    do q = F.queue.pop(); while (q && q.from.failed);
    if (!q) break;
    F.active = q.scope;
    F.collecting = q;
    try {
      const r = q.fn.apply(undefined, q.args ?? []);
      if (isThenable(r)) await r;
    } catch (e) {
      q.scope.failed = true;
      T.unhandled(e, true);
    }
    F.collecting = null;
    F.active = q.from;
  }
};

// ---- the order: groups of sequences
const newSeq = (chain, at, e, scope) => ({ chain, at, entry: e, scope, result: "pending", attempt: 0, expects: 0, assertions: null, deferred: [], extra: [], pending: 0, name: e ? fullName(e.name ?? "", scope, " ") : "", file: F.path, start: 0, snaps: null, retry: e ? e.retry : 0, repeats: e ? e.repeats : 0, run: 0, done: false, ctx: undefined });
const order = () => {
  const groups = [];
  let wasConcurrent = false;
  const all = (hooks, scope) => { const a = groups.length; for (const h of hooks) { groups.push({ seqs: [newSeq([h], -1, null, scope)], skipTo: groups.length + 1 }); wasConcurrent = false; } return [a, groups.length]; };
  const skipTo = r => { if (r[0] === r[1]) return; for (let i = r[0]; i < r[1]; i++) groups[i].skipTo = groups.length; };
  const walk = (scope, open) => {
    if (scope.failed) return;
    const use = scope.has;
    const before = use ? all([...(scope.parent ? [] : preloadOnce("beforeAll")), ...scope.hooks.beforeAll], scope) : [0, 0];
    let kids = scope.entries;
    if (T.opt.randomize) { kids = kids.slice(); T.shuffle(kids); }
    open.push(scope);
    for (const k of kids) {
      if (scope.only === 2 && k.only === 0) continue;
      if (k.scope) { walk(k, open); continue; }
      const chain = [];
      let at = 0;
      if (k.fn) {
        const up = open.slice().reverse();
        for (const p of [...up.map(s => s.hooks), preload]) for (let i = p.beforeEach.length - 1; i >= 0; i--) chain.unshift(p.beforeEach[i]);
        at = chain.length;
        chain.push(k);
        for (const p of [...up.map(s => s.hooks), preload]) for (const h of p.afterEach) chain.push(h);
      } else chain.push(k);
      const s = newSeq(chain, at, k, scope);
      const last = groups[groups.length - 1];
      if (k.concurrent && wasConcurrent && last) last.seqs.push(s);
      else groups.push({ seqs: [s], skipTo: groups.length + 1 });
      wasConcurrent = !!k.concurrent;
    }
    open.pop();
    skipTo(before);
    if (use) { const after = all(scope.hooks.afterAll, scope); skipTo(after); groups[groups.length - 1] && (scope.lastGroup = groups.length); scope.afterAt = groups.length; }
  };
  walk(F.root, []);
  return groups;
};
let preloadRan = false;
const preloadOnce = k => { if (k !== "beforeAll" || preloadRan) return []; preloadRan = true; return preload.beforeAll; };

// ---- execution
const isFail = r => r.startsWith("fail");
const label = s => { const e = s.entry, n = e ? e.name ?? "(unnamed)" : "(unnamed)"; let o = ""; const p = []; for (let q = s.scope; q && q.parent; q = q.parent) if (q.name !== "") p.unshift(q.name); for (const x of p) o += T.colors ? " \x1b[0m" + x + "\x1b[2m >" : " " + x + " >"; return o + (T.colors ? "\x1b[0m\x1b[1m " + n + "\x1b[0m" : " " + n); };
const status = { pass: ["(pass)", "<r><green>\u2713<r>"], fail: ["(fail)", "<r><red>\u2717<r>"], skip: ["(skip)", "<r><yellow>\u00bb<r>"], todo: ["(todo)", "<r><magenta>\u270e<r>"] };
const report = (s, ms) => {
  const r = s.result, e = s.entry, sum = T.sum;
  const basic = r === "pass" ? "pass" : r === "skip" ? "skip" : r === "todo" ? "todo" : r === "label" ? "label" : "fail";
  if (basic === "label") { sum.label++; return; }
  sum[basic]++;
  for (const f of T.atTestEnd) f(s, basic, ms);
  if (T.junit) T.junit.add(s, basic, ms);
  const o = T.opt;
  let line = "";
  if (o.dots && basic !== "fail") { T.flushOut(); raw(pretty(basic === "pass" ? "<r><green>.<r>" : basic === "skip" ? "<r><yellow>.<d>" : "<r><magenta>.<r>")); T.lastDot = true; return; }
  if (basic !== "fail" && (o.onlyFailures || o.agent)) return;
  if (r === "fail-assertions") printRaw("AssertionError: expected " + pretty("<green>") + s.assertions + " assertion" + (s.assertions === 1 ? "" : "s") + pretty("<r>") + ", but test ended with " + pretty("<red>") + s.expects + " assertion" + (s.expects === 1 ? "" : "s") + pretty("<r>") + "\n");
  else if (r === "fail-has-assertions") printRaw("AssertionError: received " + pretty("<red>0 assertions<r>") + ", but expected " + pretty("<green>at least one assertion<r>") + " to be called\n");
  else if (r.startsWith("fail-timeout") && env().GITHUB_ACTIONS && !o.agent) printRaw("::error title=error: Test \"" + (e?.name ?? "(unnamed)") + "\" timed out after " + (e?.timeout) + "ms::\n");
  line = pretty(status[basic][T.colors ? 1 : 0]) + label(s);
  if (s.attempt > 1 && basic !== "skip" && basic !== "todo") line += pretty(" <d>(attempt " + s.attempt + ")<r>");
  if (s.run > 1) line += pretty(" <d>(run " + s.run + ")<r>");
  if (basic === "pass" || basic === "fail") line += elapsed(ms);
  line += "\n";
  const t = (e ?? s.chain[0]).timeout;
  if (r === "fail-failing-passed") line += pretty("  <d>^<r> <red>this test is marked as failing but it passed.<r> <d>Remove `.failing` if tested behavior now works<r>\n");
  else if (r === "fail-todo-passed") line += pretty("  <d>^<r> <red>this test is marked as todo but passes.<r> <d>Remove `.todo` if tested behavior now works<r>\n");
  else if (r === "fail-timeout") line += pretty("  <d>^<r> <red>this test timed out after " + t + "ms.<r>\n");
  else if (r === "fail-hook-timeout") line += pretty("  <d>^<r> <red>a beforeEach/afterEach hook timed out for this test.<r>\n");
  else if (r === "fail-timeout-done") line += pretty("  <d>^<r> <red>this test timed out after " + t + "ms, before its done callback was called.<r> <d>If a done callback was not intended, remove the last parameter from the test callback function<r>\n");
  else if (r === "fail-hook-timeout-done") line += pretty("  <d>^<r> <red>a beforeEach/afterEach hook timed out before its done callback was called.<r> <d>If a done callback was not intended, remove the last parameter from the hook callback function<r>\n");
  T.flushOut();
  if (T.lastDot) { raw("\n"); T.lastDot = false; }
  raw(line);
  if (basic !== "pass") T.repeat[basic].push(line);
  if (basic === "fail" && o.bail && sum.fail >= o.bail) { T.bailed(); }
};
const printRaw = s => { T.flushOut(); if (T.lastDot) { raw("\n"); T.lastDot = false; } raw(s); };
T.bailed = () => { T.flushOut(); err("\nBailed out after " + T.sum.fail + " failure" + (T.sum.fail === 1 ? "" : "s") + "<r>\n"); for (const f of T.atRunEnd) try { f(); } catch {} N.exit(1); };

// one callback of a sequence: "ok", "fail" or "timeout"
const runEntry = (s, e, single) => new Promise(resolve => {
  let over = false, timer, returned = false, doneCalled = false, doneError, settled = false;
  const end = (how, x) => {
    if (over) return;
    over = true;
    if (timer !== undefined) T.real.clearTimeout(timer);
    if (single) N.within();
    s.fail = null;
    if (how === "fail" && e.kind === "test" && s.entry === e && (e.mode === "failing" || e.mode === "todo")) { s.threw = true; resolve("threw"); return; }
    if (how === "fail") printError(x);
    resolve(how);
  };
  s.fail = x => end("fail", x);
  const ms = e.timeout;
  if (ms > 0 && ms < 2 ** 31) timer = T.real.setTimeout(() => end("timeout"), ms);
  const finish = () => { if (doneError !== undefined) end("fail", doneError.e); else end("ok"); };
  const args = e.args ? e.args.slice() : [];
  if (e.kind === "test" && e.whole) args.length = 0, args.push(e.args[0]);
  if (e.done) args.push(function done(x) {
    if (doneCalled) return;
    doneCalled = true;
    if (arguments.length > 0 && x !== undefined && x !== null) doneError = { e: x };
    if (returned && settled) finish();
  });
  else if (e.kind === "test" && !e.args || e.vitest) args.push(context(s));
  const was = T.cur;
  T.cur = s;
  let r;
  try {
    r = single && ms > 0 ? N.within(e.fn, ms + 50, ...args) : e.fn.apply(undefined, args);
  } catch (x) {
    if (!single) T.cur = was;
    end("fail", x);
    return;
  }
  if (!single) T.cur = was;
  returned = true;
  if (isThenable(r)) {
    r.then(v => { settled = true; if (e.kind === "beforeEach" && typeof v === "function") s.deferred.push({ when: 0, e: { kind: "afterEach", fn: v, parent: e.parent, timeout: e.timeout, done: false, vitest: true } }); if (!e.done || doneCalled) finish(); }, x => end("fail", x));
  } else {
    settled = true;
    if ((e.kind === "beforeEach" || e.kind === "beforeAll") && typeof r === "function" && e.vitestHook) s.deferred.push({ when: 0, e: { kind: "afterEach", fn: r, parent: e.parent, timeout: e.timeout, done: false, vitest: true } });
    if (!e.done || doneCalled) finish();
  }
});
const context = s => s.ctx ??= T.part("mocks").context?.(s);
const checkAssertions = s => {
  if (s.assertions === null) return;
  const bad = s.assertions < 0 ? s.expects === 0 : s.expects !== s.assertions;
  if (bad && !isFail(s.result) && s.result !== "skip") s.result = s.assertions < 0 ? "fail-has-assertions" : "fail-assertions";
  else if (!bad) s.assertions = null;
};
const runSeq = async (g, s, single) => {
  const e = s.entry;
  const t0 = N.mono();
  if (e) {
    if (e.label) { s.result = "label"; report(s, 0); return; }
    if (e.mode === "skip") { s.result = "skip"; report(s, 0); return; }
    if (e.mode === "todo" && (!T.opt.todo || !e.fn)) { s.result = "todo"; report(s, 0); return; }
  }
  for (;;) {
    s.attempt++;
    s.result = "pending"; s.expects = 0; s.assertions = null; s.deferred = []; s.extra = []; s.pending = 0; s.ctx = undefined; s.failures = undefined; s.threw = false;
    s.start = N.mono();
    if (e) for (const f of T.atTestStart) f(s);
    const chain = s.chain;
    let i = 0;
    while (i < chain.length) {
      const c = chain[i];
      const how = await runEntry(s, c, single);
      if (i === s.at && e) {
        if (s.pending > 0 && how === "ok") await waitMatchers(s);
        checkAssertions(s);
      }
      if (how === "ok") { i++; continue; }
      if (how === "threw") { i = s.at + 1; continue; }
      if (how === "timeout") s.result = i === s.at && e ? (c.done ? "fail-timeout-done" : "fail-timeout") : !e ? "fail-timeout" : c.done ? "fail-hook-timeout-done" : "fail-hook-timeout";
      else if (!isFail(s.result)) s.result = "fail";
      if (i <= s.at) i = s.at + 1; else break;
    }
    for (const x of s.extra) { const how = await runEntry(s, x, single); if (how !== "ok" && !isFail(s.result)) s.result = how === "timeout" ? "fail-hook-timeout" : "fail"; }
    while (s.deferred.length) {
      let k = -1;
      for (let j = s.deferred.length - 1; j >= 0; j--) if (k < 0 || s.deferred[j].when < s.deferred[k].when) k = j;
      const d = s.deferred.splice(k, 1)[0];
      if (d.when === 3 && !isFail(s.result)) continue;
      const how = await runEntry(s, d.e, single);
      if (how !== "ok" && !isFail(s.result)) s.result = how === "timeout" ? "fail-hook-timeout" : "fail";
    }
    if (e) {
      if (e.mode === "failing") { if (s.result === "pending") s.result = s.threw ? "pass" : "fail-failing-passed"; }
      else if (e.mode === "todo") { if (s.result === "pending") s.result = s.threw ? "todo" : "fail-todo-passed"; else if (isFail(s.result)) s.result = "todo"; }
    }
    const failed = isFail(s.result);
    if (failed && s.retry > 0) { s.retry--; continue; }
    if (!failed && s.repeats > 0 && s.result !== "skip" && s.result !== "todo") { s.repeats--; s.run++; s.retry = e ? e.retry : 0; s.attempt = 0; continue; }
    break;
  }
  if (s.run > 0) s.run++;
  checkAssertions(s);
  if (s.result === "pending") s.result = "pass";
  s.done = true;
  if (e || s.result !== "pass") report(s, N.mono() - s.start);
  if (single) T.cur = null;
  if (!e && isFail(s.result)) g.failed = true;
};
const waitMatchers = s => new Promise(ok => { s.wake = ok; });
T.matcherDone = s => { if (--s.pending <= 0 && s.wake) { const w = s.wake; s.wake = null; w(); } };
const runGroups = async groups => {
  let i = 0;
  while (i < groups.length) {
    const g = groups[i];
    if (g.seqs.length === 1) await runSeq(g, g.seqs[0], true);
    else {
      const max = Math.max(1, T.opt.maxConcurrency);
      let next = 0;
      const worker = async () => { while (next < g.seqs.length) { const s = g.seqs[next++]; await runSeq(g, s, false); } };
      const w = [];
      for (let k = 0; k < Math.min(max, g.seqs.length); k++) w.push(worker());
      await Promise.all(w);
      T.cur = null;
    }
    i = g.failed ? g.skipTo : i + 1;
  }
};

// an error that nobody caught: it fails the test that runs, else it is told between the tests
T.unhandled = (e, inDescribe) => {
  T.flushOut();
  if (T.lastDot) { raw("\n"); T.lastDot = false; }
  err("\n<r><d>#<r> <red><b>Unhandled error<r><d> between tests<r>\n<d>-------------------------------<r>\n");
  raw(T.showError(e));
  err("<r><d>-------------------------------<r>\n\n");
  T.sum.errors++;
  if (T.junit) T.junit.unhandled(F?.path, e);
};
T.caught = e => {
  if (!F) return false;
  const s = T.cur;
  if (F.phase === "execution" && s && s.fail) { s.fail(e); return true; }
  if (F.phase === "execution" && !s && F.live.size) { for (const q of F.live) if (q.fail) { q.fail(e); return true; } }
  T.unhandled(e, false);
  return true;
};
{
  const a = N.uncaught, b = N.rejected;
  N.uncaught = e => a(e) || T.caught(e);
  N.rejected = e => b(e) || T.caught(e);
}

// a file that has been read: collect, order, run
T.runFile = async () => {
  const f = F;
  await collect();
  f.phase = "execution";
  f.active = f.root;
  const groups = f.groups = order();
  await runGroups(groups);
  f.phase = "done";
  T.cur = null;
  for (const g of T.atFileEnd) await g(f);
};
T.preloadAfterAll = async () => { for (const h of preload.afterAll) { const s = newSeqFree(h); const how = await runEntry(s, h, true); if (how !== "ok") { s.result = how === "timeout" ? "fail-timeout" : "fail"; report(s, 0); } } };
const newSeqFree = h => ({ chain: [h], at: -1, entry: null, scope: null, result: "pending", attempt: 1, expects: 0, assertions: null, deferred: [], extra: [], pending: 0, name: "", file: "", start: N.mono(), run: 0 });

// ---- the module
const lazy = (o, names, part, key) => { for (const k of names) Object.defineProperty(o, k, { get() { const p = T.part(part); const v = (key ? p[key] : p)[k]; return v; }, set(v) { N.define(o, k, { value: v, writable: true, configurable: true, enumerable: true }); }, configurable: true, enumerable: true }); return o; };
const expect = function expect(v, m) { return T.part("expect").make(arguments.length, v, m); };
T.expect = expect;
for (const k of ["extend", "any", "anything", "arrayContaining", "objectContaining", "stringContaining", "stringMatching", "closeTo", "arrayOf", "not", "resolvesTo", "rejectsTo", "assertions", "hasAssertions", "unreachable", "addSnapshotSerializer", "getState", "setState", "addEqualityTesters", "soft", "poll", "element"]) Object.defineProperty(expect, k, { get() { T.part("expect"); return Object.getOwnPropertyDescriptor(expect, k).get ? undefined : expect[k]; }, configurable: true, enumerable: false });
const mockNames = ["module", "restore", "clearAllMocks", "resetAllMocks", "restoreAllMocks"];
const mock = function mock(impl) { return T.part("mocks").mock.apply(this, arguments); };
T.mock = mock;
for (const k of mockNames) Object.defineProperty(mock, k, { get() { return T.part("mocks").mock[k]; }, configurable: true, enumerable: false });
const spyOn = function spyOn(o, k, a) { return T.part("mocks").spyOn.apply(this, arguments); };
const viNames = ["fn", "spyOn", "mock", "unmock", "doMock", "doUnmock", "module", "restoreAllMocks", "clearAllMocks", "resetAllMocks", "resetModules", "isMockFunction", "mocked", "requireActual", "importActual", "importMock", "hoisted", "stubEnv", "unstubAllEnvs", "stubGlobal", "unstubAllGlobals", "waitFor", "waitUntil", "setConfig", "resetConfig", "dynamicImportSettled",
  "useFakeTimers", "useRealTimers", "isFakeTimers", "setSystemTime", "getRealSystemTime", "getMockedSystemTime", "advanceTimersByTime", "advanceTimersByTimeAsync", "advanceTimersToNextTimer", "advanceTimersToNextTimerAsync", "advanceTimersToNextFrame", "runAllTimers", "runAllTimersAsync", "runOnlyPendingTimers", "runOnlyPendingTimersAsync", "runAllTicks", "clearAllTimers", "getTimerCount", "now", "setTimerTickMode"];
const jest = lazy({}, [...viNames, "setTimeout", "retryTimes", "getSeed", "isEnvironmentTornDown", "setMock", "createMockFromModule", "replaceProperty", "restoreMocks"], "mocks", "jest");
const vi = lazy({}, [...viNames, "setConfig"], "mocks", "vi");
const exports = {
  test, it: test, describe, expect, mock, spyOn, jest, vi,
  beforeAll: hookOf("beforeAll"), afterAll: hookOf("afterAll"), beforeEach: hookOf("beforeEach"), afterEach: hookOf("afterEach"),
  onTestFinished: deferOf("onTestFinished", 2), onTestFailed: deferOf("onTestFailed", 3),
  setDefaultTimeout(ms) { T.opt.timeout = ms; },
  xit: test.skip, xtest: test.skip, xdescribe: describe.skip,
  expectTypeOf: function expectTypeOf(v) { return T.part("expect").expectTypeOf.apply(this, arguments); },
  assertType: function assertType() {},
};
T.exports = exports;
T.globals = () => { for (const k of ["test", "it", "describe", "expect", "beforeAll", "afterAll", "beforeEach", "afterEach", "jest", "xit", "xtest", "xdescribe", "vi", "mock", "spyOn", "onTestFinished", "onTestFailed", "setDefaultTimeout", "expectTypeOf"]) N.define(G, k, { value: exports[k], writable: true, configurable: true }); };
if (N.testing) T.globals();
return exports;
