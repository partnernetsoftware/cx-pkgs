// bun:test: the flavour of Vitest and the test context. Loaded by js/test.js (T.ctx()) when "vitest" is imported, or
// test.for(), test.extend(), aroundEach() or aroundAll() of any module is used; a plain run of bun:test never loads it.
// Follows src/runtime/test_runner of Bun: test_context.rs (the context and its task), test_context_parameter.rs (which
// properties a callback destructures), test_context_fixtures.rs (test.extend), test_context_around.rs (aroundEach and
// aroundAll), and what ScopeFunctions.rs, bun_test.rs and jest.rs do for Flavor::Vitest.
//
// What the runner calls:
//   add(cfg, sig, a, b, c)        test() or describe() of Vitest's flavour
//   rows(cfg, sig, spread, ...)   .each() of Vitest's flavour, and .for() of any
//   define(), member()            test.extend/override/scoped, and test.beforeAll ... test.describe
//   hook(tag, vitest, fixtures)   a hook of Vitest's flavour, or aroundEach/aroundAll of any
//   mixed(s), enter(s, entry)     before an entry runs: the context, its arguments, the fixtures it destructures
//   adopt(s, entry, fn)           a function that a hook returned
//   caught(s, error), timedOut(s) what the context records
//   aroundSetUp(), aroundTimeout()
//   begin(file, vitest)           the globals of a file
//   module                        the exports of "vitest"
// On an entry of the runner: vitest (called as Vitest calls), context (takes the context), fx (fixtures), param (the
// parameter fixtures are read from: null until it is asked for), around ("each" or "all"), down (the second half of an
// around hook, or a teardown), slot (the entry that a teardown or runSuite() fills), alone (a failure skips nothing).
const T = N.T, K = T.core, U = undefined, O = Object;
const isFn = v => typeof v === "function";
const quote = s => JSON.stringify(String(s));
const own = (o, k, v) => O.defineProperty(o, k, { value: v, writable: true, enumerable: true, configurable: true });
const hidden = (o, k, v) => N.define(o, k, { value: v, writable: true, configurable: true });    // not listed: the runner walks the hooks of a scope
const named = (name, message) => { const e = new Error(message); e.name = name; return e; };
const resolvers = () => { const r = { settled: false }; r.promise = new Promise((ok, no) => { r.resolve = v => { r.settled = true; ok(v); }; r.reject = x => { r.settled = true; no(x); }; }); return r; };
const bound = (name, length, f) => { N.define(f, "name", { value: "bound " + name, configurable: true }); N.define(f, "length", { value: length, configurable: true }); return f; };
// when a thing that was put off runs; of one kind the last comes first
const TEARDOWN = 0, FIXTURE = 1, FINISHED = 2, FAILED = 3, AROUND = 4, AROUND_FIXTURE = 5;

// ---- the parameter of a callback that fixtures are read from
const ABSENT = { k: 0 }, REST = { k: 2 }, OTHER = { k: 3, name: U };    // k 1: { k: 1, names }
const idStart = /[\p{ID_Start}$_]/u, idPart = /[\p{ID_Continue}$\u200c\u200d]/u;
const regexAfter = "=(,:[!&|?{};+-*%<>~^";
// the index after the string, template, comment or regular expression that starts at i, or i
const skipText = (s, i, prev) => {
  const c = s[i];
  if (c === '"' || c === "'") { for (i++; i < s.length && s[i] !== c; i++) if (s[i] === "\\") i++; return i + 1; }
  if (c === "`") {
    for (i++; i < s.length && s[i] !== "`"; i++) {
      if (s[i] === "\\") i++;
      else if (s[i] === "$" && s[i + 1] === "{") i = skipGroup(s, i + 1) - 1;
    }
    return i + 1;
  }
  if (c === "/" && s[i + 1] === "/") { const n = s.indexOf("\n", i); return n < 0 ? s.length : n + 1; }
  if (c === "/" && s[i + 1] === "*") { const n = s.indexOf("*/", i + 2); return n < 0 ? s.length : n + 2; }
  if (c === "/" && (prev === "" || regexAfter.includes(prev))) {
    let cls = false;
    for (i++; i < s.length && s[i] !== "\n"; i++) { if (s[i] === "\\") i++; else if (s[i] === "[") cls = true; else if (s[i] === "]") cls = false; else if (s[i] === "/" && !cls) break; }
    return i + 1;
  }
  return i;
};
// s[i] opens a bracket: the index after the one that closes it
const skipGroup = (s, i) => {
  let depth = 0, prev = "";
  while (i < s.length) {
    const j = skipText(s, i, prev);
    if (j !== i) { i = j; prev = "x"; continue; }
    const c = s[i];
    if (c === "(" || c === "[" || c === "{") depth++;
    else if (c === ")" || c === "]" || c === "}") { if (--depth === 0) return i + 1; }
    if (c.trim() !== "") prev = c;
    i++;
  }
  return s.length;
};
// the pieces between the commas of s[from, to) that are in no bracket
const pieces = (s, from, to) => {
  const out = [];
  let start = from, i = from, prev = "";
  while (i < to) {
    const j = skipText(s, i, prev);
    if (j !== i) { i = j; prev = "x"; continue; }
    const c = s[i];
    if (c === "(" || c === "[" || c === "{") { i = skipGroup(s, i); prev = ")"; continue; }
    if (c === ",") { out.push(s.slice(start, i).trim()); start = i + 1; }
    if (c.trim() !== "") prev = c;
    i++;
  }
  const last = s.slice(start, to).trim();
  if (last !== "" || out.length) out.push(last);
  return out;
};
const unquote = t => { try { return t[0] === '"' ? JSON.parse(t) : t.slice(1, -1).replace(/\\(.)/g, "$1"); } catch { return t.slice(1, -1); } };
const propertiesOf = text => {
  const names = [];
  for (const p of pieces(text, 0, text.length)) {
    if (p === "") continue;
    if (p.startsWith("...")) return REST;
    if (p[0] === "[") continue;    // a computed key
    if (p[0] === '"' || p[0] === "'") { names.push(unquote(p.slice(0, skipText(p, 0, "")))); continue; }
    if (/[0-9.]/.test(p[0])) { const m = /^[0-9a-fA-FxXoObB_.+\-n]+/.exec(p), v = Number(m[0].replace(/_/g, "").replace(/n$/, "")); if (v >= 0 && v <= 4294967295 && Number.isInteger(v)) names.push(String(v)); continue; }
    let i = 0;
    while (i < p.length && (p[i] === "\\" || idPart.test(p[i]))) i++;
    if (i > 0) names.push(p.slice(0, i));
  }
  return { k: 1, names };
};
const paramOf = (fn, index) => {
  let s;
  try { s = Function.prototype.toString.call(fn); } catch { return ABSENT; }
  if (/\{\s*\[native code\]\s*\}\s*$/.test(s)) return ABSENT;
  // the parameters are in the first bracket that is in no key, or the function is an arrow of one name
  let i = 0, prev = "";
  const isFunction = /^\s*(?:async\s+)?function\b/.test(s);
  for (;;) {
    if (i >= s.length) return OTHER;
    const j = skipText(s, i, prev);
    if (j !== i) { i = j; prev = "x"; continue; }
    const c = s[i];
    if (c === "(") break;
    if (c === "[") { i = skipGroup(s, i); prev = "]"; continue; }
    if (c === "=" && s[i + 1] === ">" && !isFunction) {
      const m = /([\p{ID_Start}$_][\p{ID_Continue}$\u200c\u200d]*)\s*$/u.exec(s.slice(0, i));
      return index > 0 ? ABSENT : m ? { k: 3, name: m[1] } : OTHER;
    }
    if (c.trim() !== "") prev = c;
    i++;
  }
  const end = skipGroup(s, i) - 1, list = pieces(s, i + 1, end);
  if (index >= list.length) return ABSENT;
  const p = list[index], rest = list[list.length - 1].startsWith("..."), last = index === list.length - 1;
  if (p === "") return ABSENT;
  if (p[0] === "{") return rest && last ? OTHER : propertiesOf(p.slice(1, skipGroup(p, 0) - 1));
  if (idStart.test(p[0]) && !(rest && last)) { let q = 0; while (q < p.length && idPart.test(p[q])) q++; return { k: 3, name: p.slice(0, q) }; }
  return OTHER;
};

// ---- the tasks: what Vitest calls a test, a suite and a file
const relative = path => { try { return N.builtin("path").relative(G.process.cwd(), path).split("\\").join("/"); } catch { return path; } };
const modeName = (o, isTest) => isTest && o.label || o.mode === "skip" ? "skip" : o.mode === "todo" ? "todo" : o.only === 1 ? "only" : "run";
const names = (o, scope) => { const p = []; if (o.name !== U && o.name !== null) p.push(o.name); for (let q = scope; q && q.parent; q = q.parent) if (q.name !== U && q.name !== null) p.unshift(q.name); return p; };
const putFullNames = (task, o, scope, F) => { const p = names(o, scope); task.fullTestName = p.join(" > "); p.unshift(relative(F.path)); task.fullName = p.join(" > "); };
const suiteTask = (scope, F) => {
  if (!scope) scope = F.root;
  if (scope.task) return scope.task;
  const task = scope.task = { type: "suite", mode: modeName(scope, false), meta: O.create(null) };
  if (!scope.parent) { task.name = relative(F.path); task.fullName = task.name; task.filepath = F.path; task.file = task; return task; }
  task.name = scope.name ?? "";
  putFullNames(task, scope, scope.parent, F);
  task.file = suiteTask(F.root, F);
  if (scope.parent.parent) task.suite = suiteTask(scope.parent, F);
  return task;
};

// ---- the context of a test: a function, since Jest hands `done` where Vitest hands it
const S = new WeakMap();    // a context -> { seq, fixtures, fx, result, errors, annotations, memo, actx, abort }
const CP = O.create(Function.prototype);
let uid = 0;
const newContext = s => {
  const ctx = () => { throw new Error("done() callback is deprecated, use promise instead"); };
  delete ctx.name; delete ctx.length;
  O.setPrototypeOf(ctx, CP);
  S.set(ctx, { seq: s, file: K.file(), fixtures: [], fx: s.entry ? s.entry.fx : U, result: U, errors: U, annotations: U, memo: O.create(null), actx: U, abort: U });
  return ctx;
};
const stateOf = ctx => { const st = S.get(ctx); if (!st) throw new TypeError("Expected this to be a test context"); return st; };
// the sequence, while the context is the one of a test that runs
const running = (ctx, st) => { const s = st.seq, F = K.file(); return F === st.file && F.phase === "execution" && s.ctx === ctx ? s : null; };
const finished = name => new Error("Cannot call " + name + "() after its test has finished");
const attemptFailed = s => s.entry && s.entry.mode === "failing" ? s.threw : K.isFail(s.result);
const resultOf = st => st.result ??= {};
const sync = st => {
  const r = st.result, s = st.seq, e = s.entry;
  if (r === U || !e) return;
  r.state = s.result === "skip" ? "skip" : attemptFailed(s) ? "fail" : !s.late && s.i <= s.at ? "run" : "pass";
  r.retryCount = e.retry - s.retry;
  r.repeatCount = e.repeats - s.repeats;
};
const recordError = (st, x) => {
  if (st.errors === U) resultOf(st).errors = st.errors = [];
  st.errors.push(x !== null && (typeof x === "object" || typeof x === "function" || typeof x === "symbol") ? x : { message: String(x) });
};
const annotationsOf = st => st.annotations ??= [];
const member = (name, make) => O.defineProperty(CP, name, { get() { const st = stateOf(this); return name in st.memo ? st.memo[name] : st.memo[name] = make(this, st); }, configurable: true, enumerable: true });
member("task", (ctx, st) => {
  const s = st.seq, e = s.entry, F = st.file;
  if (!e) return U;
  const task = { id: (F.uid ??= ++uid) + "_" + (s.uid ??= ++uid), type: "test", name: e.name ?? "" };
  putFullNames(task, e, e.parent, F);
  task.mode = modeName(e, true);
  task.file = suiteTask(F.root, F);
  if (e.parent && e.parent.parent) task.suite = suiteTask(e.parent, F);
  if (e.mode === "fails") task.fails = true;
  if (e.concurrent) task.concurrent = true;
  task.timeout = e.timeout; task.retry = e.retry; task.repeats = e.repeats;
  task.meta = O.create(null);
  task.annotations = annotationsOf(st);
  task.result = resultOf(st);
  N.define(task, "context", { value: ctx, writable: true, configurable: true, enumerable: false });
  sync(st);
  return task;
});
const timeoutReason = () => new G.DOMException("The operation timed out.", "TimeoutError");
member("signal", (ctx, st) => {
  const c = st.abort = new G.AbortController(), s = running(ctx, st);
  if (s && /timeout/.test(s.result)) c.abort(timeoutReason());
  return c.signal;
});
// expect() and its kin count for the test of the context, also while other tests of its group run
// The matchers ask the runner which test runs, and refuse to count or to write a snapshot in a group of concurrent
// tests, where it cannot tell: here the test is known, so for the time of the call it is the one that runs alone.
const within = (s, f, self, a) => {
  const was = T.cur, single = s.single;
  T.cur = s; s.single = true;
  try { return f.apply(self, a); } finally { T.cur = was; s.single = single; }
};
// what expect() of a concurrent test returned: its matchers run for that test too
const matchersOf = (ctx, st, x) => new Proxy(x, {
  get(t, k) {
    const v = Reflect.get(t, k, t);
    if (isFn(v)) return function (...a) { const s = running(ctx, st), r = s ? within(s, v, t, a) : v.apply(t, a); return r === t ? this : r; };
    return typeof k === "string" && v !== null && typeof v === "object" ? matchersOf(ctx, st, v) : v;
  },
});
const inTest = (ctx, st, name, length, f, matchers) => bound(name, length, function (...a) {
  const s = running(ctx, st);
  if (!s) return f.apply(this, a);
  const r = within(s, f, this, a);
  return matchers && s.single === false && r !== null && typeof r === "object" ? matchersOf(ctx, st, r) : r;
});
member("expect", (ctx, st) => {
  const all = T.expect, e = inTest(ctx, st, "expect", 1, function (v, m) { return arguments.length > 1 ? all(v, m) : arguments.length > 0 ? all(v) : all(); }, true);
  O.setPrototypeOf(e, all);
  for (const [k, n] of [["assertions", 1], ["hasAssertions", 0], ["getState", 0], ["setState", 1], ["soft", 1], ["poll", 1]]) own(e, k, inTest(ctx, st, k, n, function (...a) { return all[k](...a); }, k === "soft" || k === "poll"));
  return e;
});
member("skip", (ctx, st) => bound("skip", 2, (condition, note) => {
  if (condition === false) return;    // as in Vitest, nothing but `false` keeps the test
  const s = running(ctx, st);
  if (!s) throw finished("skip");
  s.result = "skip";
  const r = resultOf(st);
  r.pending = true;
  const n = typeof condition === "string" ? condition : note;
  if (n !== U) r.note = n;
  sync(st);
  throw new Error("test is skipped; abort execution");
}));
const put = (s, when, fn, timeout) => { s.deferred.push({ when, e: { kind: "afterEach", fn, parent: s.scope, timeout, done: false, vitest: true, context: when === FINISHED || when === FAILED, around: when === AROUND ? "each" : U, down: true, ctx: N.context() } }); };
const ofContext = (name, when) => member(name, (ctx, st) => bound(name, 2, (fn, opt) => {
  const a = hookArgs(name, fn, opt, true), s = running(ctx, st);
  if (!s) throw finished(name);
  put(s, when, a.fn, a.timeout);
}));
ofContext("onTestFinished", FINISHED);
ofContext("onTestFailed", FAILED);
member("annotate", (ctx, st) => bound("annotate", 3, (message, kind, attachment) => {
  if (!running(ctx, st)) throw finished("annotate");
  if (kind !== null && typeof kind === "object") { attachment = kind; kind = U; }
  const a = { message, type: kind === U ? "notice" : kind };
  if (attachment !== U) a.attachment = attachment;
  annotationsOf(st).push(a);
  return Promise.resolve(a);
}));
const contextOf = s => s.ctx ??= newContext(s);
const caught = (s, x) => {
  const st = S.get(s.ctx);
  if (!st) return false;
  if (s.result === "skip") return true;    // Vitest tells a test that called skip() as skipped, whatever it throws
  recordError(st, x);
  sync(st);
  return false;
};
const timedOut = s => { const st = S.get(s.ctx); if (st && st.abort && !st.abort.signal.aborted) st.abort.abort(timeoutReason()); };

// ---- fixtures: test.extend()
const BUILTIN = new Set(["task", "expect", "signal", "skip", "annotate", "onTestFinished", "onTestFailed", "bench"]);
const SCOPES = ["test", "file", "worker"];    // by lifetime: a fixture may not depend on one that lives shorter
const VALUE = 0, USE = 1, BUILDER = 2;
const NOT_STARTED = 0, SETTING_UP = 1, READY = 2, FAILED_SETUP = 3, TORN_DOWN = 4;
let fixtureSets = 0;
const isOptions = v => v !== null && typeof v === "object" && !Array.isArray(v) && ("auto" in v || "scope" in v || "injected" in v);
const findIn = (defs, regs, name) => { for (const i of regs) if (defs[i].name === name) return i; return -1; };
class Fixtures {
  constructor(defs, values, regs) { this.id = ++fixtureSets; this.defs = defs; this.values = values; this.lasting = defs.length; this.regs = regs; this.overrides = []; this.scoped = []; this.cells = []; this.file = K.file(); }
  // what an earlier file left is dropped: several files can share the fixtures of a helper module
  enterFile() {
    const F = K.file();
    if (this.file === F) return;
    this.file = F;
    this.overrides = []; this.scoped = []; this.cells = [];
    if (this.defs.length > this.lasting) { this.defs = this.defs.slice(0, this.lasting); this.values = this.values.slice(0, this.lasting); }
  }
  registrationsIn(scope) {
    if (this.overrides.length) for (let q = scope; q; q = q.parent) for (const o of this.overrides) if (o.scope === q) return o.regs;
    return this.regs;
  }
  beyondTest() { return this.defs.some(d => d.scope !== 0); }
  // the fixtures that a callback destructuring `names` needs, each after those it depends on
  order(regs, wanted, inSuiteHook) {
    const defs = this.defs, order = [], stack = [];
    for (const w of regs) {
      const f = defs[w], auto = f.auto && !(inSuiteHook && f.scope === 0);
      if (!auto && !wanted.includes(f.name)) continue;
      stack.push([w, 0]);
      while (stack.length) {
        const top = stack[stack.length - 1], index = top[0], visited = top[1]++, fixture = defs[index];
        if (order.includes(index)) { stack.pop(); continue; }
        if (visited >= fixture.deps.length) { order.push(index); stack.pop(); continue; }
        const dep = fixture.deps[visited], next = dep === fixture.name ? fixture.parent : findIn(defs, regs, dep);
        if (next < 0) continue;
        const open = stack.findIndex(x => x[0] === next);
        if (open >= 0) throw new Error("Fixtures depend on each other: " + stack.slice(open).map(x => defs[x[0]].name + " <- ").join("") + defs[next].name);
        stack.push([next, 0]);
      }
    }
    return order;
  }
  // null when `into` has what the callback destructures, else a function that sets one fixture up: it runs as an entry of its own
  next(into, scope, param, timeout, st) {
    this.enterFile();
    if (param.k === 2) throw new Error("The parameter that fixtures are destructured from cannot have a rest property");
    if (param.k === 3) throw new Error("The parameter that fixtures are destructured from must be an object destructuring pattern" + (param.name !== U ? ", received " + quote(param.name) : ""));
    const defs = this.defs, regs = this.registrationsIn(scope);
    for (const index of this.order(regs, param.k === 1 ? param.names : [], !st)) {
      const f = defs[index];
      if (f.scope !== 0) {
        const at = this.scoped.indexOf(index), cell = at >= 0 ? this.cells[at] : this.startScoped(index, timeout);
        if (cell.state === READY) { own(into, f.name, cell.value); continue; }
        if (cell.state === NOT_STARTED || cell.state === SETTING_UP) return () => cell.setUp();
        if (cell.state === FAILED_SETUP) throw cell.value;
        throw new Error("The " + SCOPES[f.scope] + "-scoped fixture " + quote(f.name) + " has been torn down");
      }
      if (!st) throw new Error("The test-scoped fixture " + quote(f.name) + " cannot be used in beforeAll(), afterAll() or aroundAll(). Give it { scope: \"file\" }, or use beforeEach(), afterEach() or aroundEach()");
      if (st.fixtures.includes(index)) continue;
      if (f.kind === VALUE) { st.fixtures.push(index); own(into, f.name, this.values[index]); continue; }
      const cell = new Active(this, into, st, index, timeout);
      return () => cell.setUp();
    }
    return null;
  }
  startScoped(index, timeout) {
    const cell = new Active(this, this.scopedContext(this.defs[index].scope), null, index, timeout);
    this.cells.push(cell); this.scoped.push(index);
    if (this.defs[index].kind === VALUE) { cell.value = this.values[index]; cell.state = READY; }
    return cell;
  }
  scopedContext(scope) {
    const context = {};
    this.scoped.forEach((index, at) => { const f = this.defs[index], cell = this.cells[at]; if (f.scope >= scope && cell.state === READY) own(context, f.name, cell.value); });
    return context;
  }
  suiteContext() { this.enterFile(); return this.scopedContext(1); }
}
// a fixture between its setup and its teardown
class Active {
  constructor(fx, context, st, def, timeout) { this.fx = fx; this.context = context; this.st = st; this.def = def; this.timeout = timeout; this.file = K.file(); this.state = NOT_STARTED; this.value = U; this.ready = null; this.release = null; this.returned = U; this.cleanup = U; }
  definition() { const d = this.fx.defs[this.def]; if (!d) throw new TypeError("Expected this to be a fixture"); return d; }
  // a concurrent test may have started it already
  setUp() {
    if (this.state === NOT_STARTED) {
      this.state = SETTING_UP;
      this.ready = resolvers();
      try { this.start(this.definition().kind); } catch (x) { this.fail(x); }
    }
    return this.ready.promise;
  }
  start(kind) {
    const fn = this.fx.values[this.def];
    const second = kind === BUILDER ? { onCleanup: bound("onCleanup", 1, f => this.onCleanup(f)) } : bound("use", 1, v => this.use(v));
    const returned = this.returned = fn(this.context, second);
    const then = returned !== null && (typeof returned === "object" || typeof returned === "function") ? returned.then : U;
    if (isFn(then)) then.call(returned, v => this.onReturned(v), x => { if (this.state === SETTING_UP) this.fail(x); });
    else this.onReturned(returned);
  }
  onReturned(v) {
    if (this.state !== SETTING_UP) return;
    const d = this.definition();
    if (d.kind === BUILDER) this.provide(d, v);
    else this.fail(new Error("Fixture " + quote(d.name) + " returned without calling use()"));
  }
  use(value) {
    const d = this.definition();
    if (this.state !== SETTING_UP) throw new Error("use() of fixture " + quote(d.name) + " was called more than once");
    this.release = resolvers();
    this.provide(d, value);
    return this.release.promise;
  }
  provide(d, value) {
    const tearDown = () => this.tearDown(d.kind), st = this.st;
    let put = false;
    if (st && d.scope === 0) put = deferFixture(st, tearDown, this.timeout);
    else put = this.file === K.file() && deferToFileEnd(tearDown, this.timeout);
    this.state = READY;
    this.value = value;
    this.ready.resolve();
    if (!put) this.tearDown(d.kind);    // its test or its file has ended: it is torn down right away
    else if (st && d.scope === 0) { st.fixtures.push(this.def); own(this.context, d.name, value); }
  }
  fail(error) {
    const hadNoValue = this.state === SETTING_UP;
    this.state = FAILED_SETUP;
    this.value = error;
    if (!hadNoValue) throw error;
    this.ready.reject(error);
  }
  tearDown(kind) {
    this.state = TORN_DOWN;
    if (this.st) { const at = this.st.fixtures.indexOf(this.def); if (at >= 0) this.st.fixtures.splice(at, 1); }
    if (kind === BUILDER) return this.cleanup ? this.cleanup() : U;
    if (this.release && !this.release.settled) this.release.resolve();
    return this.returned;    // the teardown waits for the rest of the fixture, and tells what it rejects with
  }
  onCleanup(f) {
    if (!isFn(f)) { const e = new TypeError("The \"cleanup\" argument must be of type function. Received " + N.inspect(f)); e.code = "ERR_INVALID_ARG_TYPE"; throw e; }
    if (this.cleanup) throw new Error("onCleanup() of fixture " + quote(this.definition().name) + " was called more than once");
    this.cleanup = f;
  }
}
const beforeRunTest = s => { if (s.late) return false; for (let i = s.i; i < s.chain.length; i++) { const c = s.chain[i]; if (c.around === "each" && !c.down) return true; } return false; };
// false when the test has finished
const deferFixture = (st, tearDown, timeout) => {
  const s = st.seq, F = K.file();
  if (!(F === st.file && F.phase === "execution" && s.ctx !== U && S.get(s.ctx) === st)) return false;
  put(s, beforeRunTest(s) ? AROUND_FIXTURE : FIXTURE, tearDown, timeout);
  return true;
};
// the group of the end of the file is the last one; once it runs nothing can be put off to it
const deferToFileEnd = (fn, timeout) => {
  const F = K.file();
  if (!F || !F.fileEnd || F.phase !== "execution" || !F.groups || F.gi + 1 >= F.groups.length) return false;
  F.fileEnd.unshift({ kind: "afterAll", fn, parent: F.root, timeout, done: false, vitest: true, context: false, alone: true });
  return true;
};
// `parent` is the fixtures that are extended, or changed by test.override(); `F` the file while it is collected
const defineFixtures = (signature, first, second, third, override, parent, F) => {
  const active = F ? F.active : null, top = !active || !active.parent;
  if (parent) parent.enterFile();
  const defs = parent ? parent.defs.slice() : [], values = parent ? parent.values.slice() : [];
  const regs = (parent ? (override && F ? parent.registrationsIn(active) : parent.regs) : []).slice();
  const errors = [];
  const add = (name, value, options, fnKind) => {
    const replaced = findIn(defs, regs, name);
    let auto = replaced >= 0 ? defs[replaced].auto : false, scope = replaced >= 0 ? defs[replaced].scope : 0;
    if (options !== null && (typeof options === "object" || typeof options === "function")) {
      const givenAuto = !!options.auto;
      let givenScope = 0;
      if (options.scope !== U) {
        givenScope = SCOPES.indexOf(String(options.scope));
        if (givenScope < 0) { errors.push(signature + ": fixture " + quote(name) + " has the unknown scope " + quote(options.scope) + ". Expected \"test\", \"file\" or \"worker\""); givenScope = 0; }
      }
      if (replaced >= 0 && givenScope !== scope) errors.push(signature + ": fixture " + quote(name) + " is already defined with the scope \"" + SCOPES[scope] + "\"");
      if (replaced >= 0 && givenAuto !== auto) errors.push(signature + ": fixture " + quote(name) + " is already defined with { auto: " + auto + " }");
      auto = givenAuto; scope = givenScope;
    }
    if (!top && scope !== 0) errors.push(signature + ": the " + SCOPES[scope] + "-scoped fixture " + quote(name) + " cannot be defined inside describe(). Define it at the top level of the file");
    let deps = [];
    if (isFn(value)) {
      const p = paramOf(value, 0);
      if (p.k === 1) deps = p.names;
      else if (p.k === 2) errors.push(signature + ": the first parameter of fixture " + quote(name) + " cannot have a rest property");
      else if (p.k === 3) errors.push(signature + ": the first parameter of fixture " + quote(name) + " must be an object destructuring pattern" + (p.name !== U ? ", received " + quote(p.name) : ""));
    }
    const index = defs.length;
    defs.push({ name, kind: isFn(value) ? fnKind : VALUE, auto, scope, deps, parent: replaced });
    values.push(value);
    const at = replaced >= 0 ? regs.indexOf(replaced) : -1;
    if (at >= 0) regs[at] = index; else regs.push(index);
  };
  if (typeof first === "string") {
    if (third !== U) add(first, third, second, BUILDER);
    else if (isOptions(second)) add(first, {}, second, BUILDER);
    else add(first, second, U, BUILDER);
  } else if (first !== null && typeof first === "object") {
    for (const name of O.keys(first)) {
      let value = first[name], options = U;
      if (Array.isArray(value) && value.length >= 2 && isOptions(value[1])) { options = value[1]; value = value[0]; }
      add(name, value, options, USE);
    }
  } else { const e = new TypeError("The \"fixtures\" argument must be of type object or string. Received " + N.inspect(first)); e.code = "ERR_INVALID_ARG_TYPE"; throw e; }
  for (const index of regs) {
    const f = defs[index];
    for (const dep of f.deps) {
      if (BUILTIN.has(dep)) continue;
      const found = findIn(defs, regs, dep);
      if (found < 0) { errors.push(signature + ": fixture " + quote(f.name) + " depends on " + quote(dep) + ", which is not a fixture"); continue; }
      if (found === index && f.parent < 0) errors.push(signature + ": fixture " + quote(f.name) + " depends on itself, and there is no earlier " + quote(f.name) + " for it to extend");
      else if (f.scope > defs[found].scope) errors.push(signature + ": the " + SCOPES[f.scope] + "-scoped fixture " + quote(f.name) + " cannot depend on the " + SCOPES[defs[found].scope] + "-scoped fixture " + quote(dep));
    }
  }
  if (errors.length === 1) throw new Error(errors[0]);
  if (errors.length > 1) throw new AggregateError(errors.map(m => new Error(m)), signature + ": " + errors.length + " of the fixtures cannot be used");
  if (override && parent) {
    parent.defs = defs; parent.values = values;
    if (active && !T.preloading) { parent.overrides = parent.overrides.filter(o => o.scope !== active); parent.overrides.push({ scope: active, regs }); }
    else { parent.lasting = defs.length; parent.regs = regs; }
    return parent;
  }
  return new Fixtures(defs, values, regs);
};
const define = (self, cfg, k, a, b, c) => {
  const override = k !== "extend", signature = override ? "test.override()" : "test.extend()";
  if (override && !cfg.fx) throw new Error("test.override() can only be called on a function that test.extend() returned");
  if (cfg.kind === "describe") throw new Error(signature + " cannot be called on describe");
  const F = K.file(), collecting = F && F.phase === "collection" ? F : null;
  if (override && F && !collecting) throw new Error("Cannot call " + signature + " inside a test. Call it inside describe() instead.");
  const fx = defineFixtures(signature, a, b, c, override, cfg.fx ?? null, collecting);
  return override ? self : K.make({ kind: "test", mode: "normal", only: false, concurrent: U, vitest: true, fx });
};

// ---- aroundEach and aroundAll: the hook runs in two entries. The first ends when the hook calls runTest(); the
// second lets the promise of runTest() go and waits for the hook to end.
const CALLED = 2, ABANDONED = 3;    // and SETTING_UP
const aroundNames = e => e.around === "each" ? ["aroundEach", "runTest", "test"] : ["aroundAll", "runSuite", "suite"];
const aroundTimeout = e => named(e.down ? "AroundHookTeardownError" : "AroundHookSetupError", "The " + (e.down ? "teardown" : "setup") + " phase of \"" + aroundNames(e)[0] + "\" hook timed out after " + e.timeout + "ms.");
const aroundSetUp = (s, e, args) => {
  const [hookName, callName, what] = aroundNames(e), F = K.file();
  const h = { state: SETTING_UP, token: s.fail, ready: resolvers(), release: null, done: null, st: U, outer: U };
  // the first entry still waits for runTest(): it has not run out of time, and its file is not over
  const settingUp = () => { if (h.state !== SETTING_UP) return false; if (s.fail !== h.token || K.file() !== F) { h.state = ABANDONED; return false; } return true; };
  const settled = (ok, x) => {
    if (settingUp()) {
      h.state = ABANDONED;
      if (!h.ready.settled) h.ready.reject(ok ? named("AroundHookSetupError", "The `" + callName + "()` callback was not called in the `" + hookName + "` hook. Make sure to call `" + callName + "()` to run the " + what + ".") : x);
      return;
    }
    const done = h.done;    // only there once the hook has called runTest()
    if (!done || done.settled) return;
    if (ok) done.resolve(); else { done.promise.catch(() => {}); done.reject(x); }    // the second entry tells it
  };
  const tearDown = () => { if (h.st) h.st.actx = h.outer; if (!h.release.settled) h.release.resolve(); return h.done.promise; };
  const run = bound(callName, 0, () => {
    if (!settingUp()) return Promise.reject(h.state === ABANDONED ? new Error("Cannot call " + callName + "() after the setup phase of the " + hookName + " hook has ended") : named("AroundHookMultipleCallsError", "The `" + callName + "()` callback was called multiple times in the `" + hookName + "` hook. The callback can only be called once per hook."));
    const box = { v: N.context() };    // what runs inside runs in the async context of this call
    if (e.around === "each") {
      const st = s.ctx !== U ? S.get(s.ctx) : U;
      if (st) { h.st = st; h.outer = st.actx; st.actx = box; put(s, AROUND, tearDown, e.timeout); }
    } else if (e.slot) {
      const scope = e.pre ? K.preload : e.parent ?? F.root, slot = e.slot;    // an aroundAll of a preload is around the whole run
      slot.fn = () => { slot.fn = U; hidden(scope, "actx", U); return tearDown(); };
      hidden(scope, "actx", box);
    }
    h.state = CALLED;
    h.release = resolvers();
    h.done = resolvers();
    if (!h.ready.settled) h.ready.resolve();
    return h.release.promise;
  });
  const suite = args.length > 1 ? args[1] : suiteTask(s.entry ? s.entry.parent : e.parent, F);
  return () => {
    try {
      const returned = e.fn.call(U, run, args[0], suite);
      const then = returned !== null && (typeof returned === "object" || typeof returned === "function") ? returned.then : U;
      if (isFn(then)) then.call(returned, () => settled(true), x => settled(false, x)); else settled(true);
    } catch (x) { settled(false, x); }
    return h.ready.promise;
  };
};

// ---- hooks of Vitest's flavour, and the around hooks of any
const rejecting = error => () => Promise.reject(error);    // told when it runs, with the stack of where it was made
const hookArgs = (tag, fn, opt, vitest) => {
  if (!isFn(fn)) throw new Error(tag + "() expects a function as the first argument");
  if (opt !== U && opt !== null && typeof opt !== "number" && typeof opt !== "object") throw new Error(tag + "() expects a number or object as the second argument");
  let timeout = typeof opt === "number" ? opt : opt ? opt.timeout : U;
  if (timeout === U) timeout = vitest && T.opt.timeout !== 0 ? Math.max(T.opt.timeout, 10000) : T.opt.timeout;    // Vitest's hookTimeout
  return { fn, timeout: timeout > 0 ? Math.min(Math.trunc(timeout), 4294967295) : 0 };
};
// only the hooks of an extended test have fixtures: another callback that destructures one fails when the hook runs
const suiteHook = (name, fn, index, hasFixtures) => {
  const p = paramOf(fn, index);
  const hint = index === 0 ? "The suite is the second argument: " + name + "(({}, suite) => {})" : "The suite is the third argument: " + name + "((runSuite, {}, suite) => {})";
  const ordinal = index === 0 ? "first" : "second";
  if (p.k === 0 || p.k === 1 && (hasFixtures || p.names.length === 0)) return fn;
  if (p.k === 1) return rejecting(new Error(name + "() has no fixtures for its callback, which destructures " + p.names.map(quote).join(", ") + ". " + hint));
  if (p.k === 2) return rejecting(new Error(name + "() has no fixtures for its callback, which destructures a rest property. " + hint));
  return rejecting(new Error(name + "() expects the " + ordinal + " parameter of its callback to be an object destructuring pattern" + (p.name !== U ? ", received " + quote(p.name) : "") + ". " + hint));
};
const append = (h, tag, e, scope) => {
  const slotOf = around => ({ kind: around ? "aroundAll" : "afterAll", fn: U, parent: scope, timeout: e.timeout, done: false, vitest: true, context: false, around, down: true, pre: e.pre, isSlot: true });
  if (tag === "beforeAll") {
    // its teardown runs after every afterAll of the scope, before the teardowns of the hooks before it
    const slot = e.slot = slotOf(U), a = h.afterAll;
    let slots = 0;
    while (slots < a.length && a[a.length - 1 - slots].isSlot === true && a[a.length - 1 - slots].around === U) slots++;
    a.splice(a.length - slots, 0, slot);
    hidden(h, "slots", slots + 1);
    h.beforeAll.push(e);
  }
  else if (tag === "aroundAll") { const slot = e.slot = slotOf("all"); (h.aroundAllDown ??= []).unshift(slot); h.aroundAll.push(e); }
  else if ((tag === "afterEach" || tag === "afterAll") && !e.around) h[tag].unshift(e);    // Vitest runs the after-hooks of a scope last registered first
  else h[tag].push(e);
};
const hooks = new Map();
const hook = (tag, vitest, fx) => {
  const key = tag + (vitest ? "|v" : "|") + (fx ? fx.id : 0);
  let f = hooks.get(key);
  if (f) return f;
  const when = tag === "onTestFinished" ? FINISHED : tag === "onTestFailed" ? FAILED : -1;
  const around = tag === "aroundEach" ? "each" : tag === "aroundAll" ? "all" : U;
  f = N.named(tag, function (fn, opt) {
    if (!N.testing) throw new Error("Cannot use " + tag + "() outside of the test runner. Run \"bun test\" to run tests.");
    const a = hookArgs(tag, fn, opt, vitest), F = K.file();
    let cb = a.fn, fixtures = U;
    if (vitest && (tag === "beforeAll" || tag === "afterAll") || tag === "aroundAll") { fixtures = fx; cb = suiteHook(tag, cb, around ? 1 : 0, !!fx); }
    const e = { kind: tag, fn: cb, parent: null, timeout: a.timeout, done: false, ctx: N.context(), vitest: true, context: true, around, fx: fixtures, param: null };
    if (T.preloading && !F) {
      if (when >= 0) throw new Error("Cannot call " + tag + "() in preload. It can only be called inside a test.");
      e.pre = true;
      append(K.preload, tag, e, null);
      return;
    }
    if (!F || F.phase === "done") throw new Error("Cannot call " + tag + "() after the test run has completed");
    if (F.phase === "collection") {
      if (when >= 0) throw new Error("Cannot call " + tag + "() outside of a test. It can only be called inside a test.");
      if (fixtures) F.fileEnd ??= [];
      const m = K.modeOf("normal", F.active);
      if (m === "skip" || m === "todo" && !T.opt.todo) return;
      e.parent = F.active;
      append(F.active.hooks, tag, e, F.active);
      return;
    }
    // Vitest takes the hooks of a file when it has collected it: one that a running test registers never runs
    if (vitest && when < 0) return;
    const s = T.cur;
    if (!s || !s.single) throw new Error(when >= 0 && vitest ? "Cannot call " + tag + "() inside a concurrent test. Use the one from the test context: test(name, ({ " + tag + " }) => {})" : "Cannot call " + tag + "() here. It cannot be called inside a concurrent test. Call it inside describe() instead.");
    if (vitest && when >= 0) {
      if (!s.entry) throw new Error("Cannot call " + tag + "() here. It can only be called inside a test.");
      contextOf(s);
      put(s, when, a.fn, a.timeout);
      return;
    }
    throw new Error("Cannot call " + tag + "() inside a test. Call it inside describe() instead.");
  });
  hooks.set(key, f);
  return f;
};
// a function that Vitest's beforeEach or beforeAll returned runs after the after-hooks
const adopt = (s, e, fn) => {
  if (!s.entry) { if (e.slot && e.around === U) e.slot.fn = fn; return; }
  if (!s.late && s.i < s.at && s.chain[s.i] === e) put(s, TEARDOWN, fn, e.timeout);
};

// ---- before an entry runs
const NONE = [];
const mixed = s => s.mix ??= s.base.some(c => c.vitest === true);
const scopeContext = scope => { for (let q = scope; q; q = q.parent) if (q.actx !== U) return q.actx; return K.preload.actx; };
// a hook of a preload that runs when the files are over
const enterPreload = s => { s.vact = K.preload.actx; };
// "ok", or a promise of how the fixtures of the entry went: each is set up as an entry of its own
const enter = (s, c, single) => {
  const e = s.entry, F = K.file();
  if (e && s.ctx === U && (c.vitest || s.i === 0 && !s.late && mixed(s))) s.ctx = newContext(s);
  const ctx = s.ctx, st = ctx !== U ? S.get(ctx) : U;
  if (st) sync(st);
  const inside = () => { s.vact = (st ? st.actx : U) ?? scopeContext(e ? e.parent : c.parent); };
  if (!c.vitest) { inside(); return "ok"; }
  let args = NONE;
  if (c.context) args = ctx !== U ? [ctx] : [c.fx ? c.fx.suiteContext() : {}, suiteTask(c.parent, F)];
  const fx = st ? st.fx : c.fx;
  if (fx === U || c.param === U) { inside(); s.vargs = args; return "ok"; }
  if (c.param === null) c.param = paramOf(c.fn, c.around !== U ? 1 : 0);
  const into = ctx ?? args[0], scope = st ? e.parent : c.parent;
  const setUp = async () => {
    for (;;) {
      let next;
      try { next = fx.next(into, scope, c.param, c.timeout, st); }
      catch (x) { return K.runEntry(s, { kind: "fixture", fn: () => { throw x; }, parent: c.parent, timeout: 0, done: false, vitest: true }, single); }
      if (next === null) break;
      inside();
      const how = await K.runEntry(s, { kind: "fixture", fn: next, parent: c.parent, timeout: c.timeout, done: false, vitest: true }, single);
      if (how !== "ok") return how;
    }
    inside();
    s.vargs = args;
    return "ok";
  };
  return setUp();
};

// ---- the names of Vitest: a test is named after any value, and the title of a row is formatted as Vitest does
const nameOf = v => {
  if (isFn(v)) return v.name ? String(v.name) : "<anonymous>";
  return typeof v === "symbol" ? "Symbol(" + (v.description ?? "") + ")" : String(v);
};
const asString = v => typeof v === "symbol" ? "Symbol(" + (v.description ?? "") + ")" : String(v);
const pretty = v => T.part("snappretty").inspect(v);
const showNumber = n => String(n);    // -0 is "0": %f has its sign from the template
const TRUNCATE = 40;
const truncated = s => { if (s.length <= TRUNCATE) return s; const c = s.charCodeAt(TRUNCATE - 2), high = c >= 0xd800 && c <= 0xdbff; return s.slice(0, TRUNCATE - 1 - (high ? 1 : 0)) + "\u2026"; };
const placeholder = (sp, v) => {
  const isObject = v !== null && typeof v === "object";
  switch (sp) {
    case "%": return "% " + (isObject ? pretty(v) : asString(v));    // formatTitle hands an item for `%%` too, and format appends what it did not use
    case "c": return "";
    case "o": case "O": return pretty(v);
  }
  if (typeof v === "bigint" && (sp === "s" || sp === "d" || sp === "i")) return v + "n";
  if (sp === "s") {
    if (O.is(v, -0)) return "-0";
    if (!isObject) return asString(v);
    const f = v.toString;
    return !isFn(f) || f === O.prototype.toString ? pretty(v) : String(f.call(v));
  }
  if (sp === "j") { try { const t = JSON.stringify(v); return t === U ? "undefined" : t; } catch (x) { if (x && /cyclic|circular/i.test(String(x.message))) return "[Circular]"; throw x; } }
  if (sp === "d") return showNumber(typeof v === "symbol" ? NaN : Number(v));
  if (sp === "i") return showNumber(parseInt(asString(v)));
  return showNumber(parseFloat(asString(v)));
};
const keyRun = /[.\p{ID_Continue}$\u200c\u200d]*/uy;
const attribute = (source, path, fallback) => { let r = source; for (const key of path.split(".")) { r = O(r === null ? {} : r)[key]; if (r === U) return fallback; } return r; };
const attributes = (text, items, objectItem) => {
  let out = "", rest = text;
  for (;;) {
    const dollar = rest.indexOf("$");
    if (dollar < 0) break;
    keyRun.lastIndex = dollar + 1;
    const key = keyRun.exec(rest)[0], end = dollar + 1 + key.length, isArrayKey = /^[0-9]*$/.test(key);
    if (key === "" || objectItem === U && !isArrayKey) { out += rest.slice(0, end); rest = rest.slice(end); continue; }
    out += rest.slice(0, dollar);
    rest = rest.slice(end);
    const isIndex = isArrayKey && !(key.length > 1 && key[0] === "0");    // items["01"] is no index
    const element = isIndex ? items[Number(key)] : U;
    const value = objectItem !== U ? attribute(objectItem, key, element) : element;
    out += typeof value === "string" ? truncated(value) : pretty(value);
  }
  return out + rest;
};
const titleOf = (template, items, index) => {
  if (template.includes("%#") || template.includes("%$")) { const esc = "__vitest_escaped_%__"; template = template.replaceAll("%%", esc).replaceAll("%#", String(index)).replaceAll("%$", String(index + 1)).replaceAll(esc, "%%"); }
  const count = template.split("%").length - 1;
  if (template.includes("%f") && items.some(v => O.is(v, -0))) { let n = 0; template = template.replace(/%f/g, m => (O.is(items[n++], -0) ? "-" : "") + m); }    // the n-th %f has the sign of the n-th item
  const objectItem = items.length > 0 && items[0] !== null && typeof items[0] === "object" && !Array.isArray(items[0]) ? items[0] : U;
  let title = "", taken = 0, rest = template, searched = 0;
  for (;;) {
    const p = rest.indexOf("%", searched);
    if (p < 0) break;
    const sp = rest[p + 1];
    if (sp === U || !"sdjifoOc%".includes(sp)) { searched = p + 1; continue; }
    title += attributes(rest.slice(0, p), items, objectItem);
    if (taken < count) title += placeholder(sp, items[taken++]); else title += rest.slice(p, p + 2);
    rest = rest.slice(p + 2);
    searched = 0;
  }
  return title + attributes(rest, items, objectItem);
};

// ---- test() and describe() of Vitest's flavour
const kindOf = v => v === U || v === null ? 0 : isFn(v) ? 1 : typeof v === "number" ? 2 : typeof v === "object" ? 3 : 4;    // nothing, a callback, a timeout, options, something else
const count = v => { v = Number(v); return v > 0 ? Math.min(Math.trunc(v), 4294967295) : 0; };
const flag = v => v === U ? U : !!v;
const parse = (cfg, sig, first, second, third) => {
  const k2 = kindOf(second), k3 = kindOf(third);
  if (k2 === 4) throw new TypeError("The second argument must be a function, number, or object");
  if (k3 === 4) throw new TypeError("The third argument must be a function, number, or object");
  let isName = !(k2 === 0 && k3 === 0), described = first !== U && first !== null, fn, opt;
  if (isFn(first) && k2 !== 1 && k3 === 0) { isName = false; described = false; fn = first; opt = second; }    // (callback, options?)
  else if ((k2 === 2 || k2 === 3) && k3 === 0) { fn = U; opt = second; }                                          // (name, options): a todo
  else if (k2 === 1 || k3 === 0) { fn = second; opt = third; }                                                    // (name, callback?, options?)
  else { fn = third; opt = second; }                                                                              // (name, options, callback)
  if (fn === null) fn = U;
  if (fn !== U && !isFn(fn)) throw new Error(sig + " expects a function as the second argument");
  const r = { name: isName || described ? nameOf(first) : U, fn, timeout: U, retry: U, repeats: U, only: U, skip: U, todo: U, concurrent: U, fails: cfg.mode === "fails" ? true : U, shuffle: cfg.shuffle ? true : U };
  const ko = kindOf(opt);
  if (ko === 1) throw new Error(sig + "() expects options to be a number or object, not a function");
  if (ko === 2) r.timeout = count(opt);
  else if (ko === 3) {
    if (opt.timeout !== U) r.timeout = count(opt.timeout);
    const retry = opt.retry;
    if (retry !== U) r.retry = retry !== null && typeof retry === "object" ? count(retry.count ?? 0) : count(retry);
    if (opt.repeats !== U) r.repeats = count(opt.repeats);
    r.only = flag(opt.only); r.skip = flag(opt.skip); r.todo = flag(opt.todo);
    r.concurrent = opt.sequential === true ? false : flag(opt.concurrent);
    if (opt.fails !== U) r.fails = !!opt.fails;
    if (r.shuffle === U) r.shuffle = flag(opt.shuffle);
  }
  return r;
};
const ciOnly = () => { if (K.inCI()) throw new Error(".only is disabled in CI environments to prevent accidentally skipping tests. To override, set the environment variable CI=false."); };
// one test or one describe: `args` is the row of .each() or .for()
const enqueue = (cfg, sig, p, name, args, takesContext, shared) => {
  const F = K.file(), scope = F.active, isTest = cfg.kind === "test";
  let mode = cfg.mode, only = !!cfg.only, concurrent = cfg.concurrent;
  if (p.concurrent !== U) concurrent = p.concurrent;
  // { skip: true } is test.skip, and { skip: false } undoes test.skip
  const fails = isTest ? p.fails ?? K.inherited(scope, "fails") : U;
  if (!(p.only === U && p.skip === U && p.todo === U && fails === U)) {
    if (p.only === true) ciOnly();
    only = p.only ?? only;
    const has = (option, m) => option ?? mode === m;
    mode = !only && has(p.skip, "skip") ? "skip" : !only && has(p.todo, "todo") ? "todo" : has(fails, "fails") ? "fails" : mode === "failing" ? "failing" : "normal";
  }
  let fn = p.fn;
  if (!fn && (mode === "normal" || mode === "failing" || mode === "fails")) mode = "todo";    // in Vitest what has no callback is a todo
  if (!isTest) {
    const g = fn && args ? function () { return fn.apply(this, args); } : fn;
    K.addDescribe({ kind: "describe", mode, only, concurrent, args: U }, sig, name ?? "", g, U);
    const s = scope.entries[scope.entries.length - 1];
    // the options of a describe are the defaults of what is inside
    if (p.timeout !== U) s.timeout = p.timeout;
    if (p.retry !== U) s.retry = p.retry;
    if (p.repeats !== U) s.repeats = p.repeats;
    if (p.fails !== U) s.fails = p.fails;
    if (p.shuffle !== U) s.shuffle = p.shuffle;
    s.vitest = true;
    return;
  }
  let param = null;
  const fx = cfg.fx;
  if (fx && fn) {
    // fixtures are chosen by what the callback destructures: the rows of a table share what is read of it
    const q = shared.param ??= args === U ? paramOf(fn, 0) : takesContext ? paramOf(fn, 1) : ABSENT;
    const call = args === U ? "()" : "", ordinal = args === U ? "first" : "second", why = "fixtures are chosen by the properties it destructures";
    if (q.k === 2) { fn = rejecting(new Error(sig + call + " expects the " + ordinal + " parameter of its callback not to have a rest property: " + why)); param = U; }
    else if (q.k === 3) { fn = rejecting(new Error(sig + call + " expects the " + ordinal + " parameter of its callback to be an object destructuring pattern" + (q.name !== U ? ", received " + quote(q.name) : "") + ": " + why)); param = U; }
    else param = q;
    if (fx.beyondTest()) F.fileEnd ??= [];
  }
  const e = K.putTest({ kind: "test", mode, only, concurrent, args, vitest: true }, name, fn, { timeout: p.timeout, retry: p.retry, repeats: p.repeats }, mode);
  e.context = takesContext;
  e.fx = e.fn ? fx : U;
  e.param = param;
};
const add = (cfg, sig, first, second, third) => {
  const bad = K.phaseError(cfg.kind);
  if (bad) throw bad;
  const p = parse(cfg, sig, first, second, third);
  enqueue(cfg, sig, p, p.name, U, true, {});
};
const rows = (cfg, sig, spread, table, rest) => {
  if (!Array.isArray(table)) throw new Error("Expected array, got " + (typeof table === "string" ? table : N.inspect(table)));
  const name = spread ? "each" : "for", c = cfg.vitest ? cfg : { ...cfg, vitest: true }, sig2 = sig + "." + name + "()";
  let list = table;
  if (rest.length > 0) {
    // a tagged template: the headings are on the first line, and a last row that is not whole is dropped
    const text = table.map(t => t === U || t === null ? "" : String(t)).join("").trim(), nl = text.indexOf("\n");
    const heads = (nl < 0 ? text : text.slice(0, nl)).replace(/ /g, "").split("|");
    list = [];
    for (let i = 0; i + heads.length <= rest.length; i += heads.length) { const o = {}; heads.forEach((h, k) => { o[h] = rest[i + k]; }); list.push(o); }
  }
  const f = function (first, second, third) {
    const bad = K.phaseError(c.kind);
    if (bad) throw bad;
    const p = parse(c, sig2, first, second, third), shared = {};
    const spreads = spread && list.every(r => Array.isArray(r));    // Vitest spreads the rows only if each is an array
    for (let k = 0; k < list.length; k++) {
      const item = list[k], items = Array.isArray(item) ? Array.from(item) : [item];
      const title = p.name === U ? U : titleOf(p.name, !spread && (item === U || item === null) ? [] : items, k);
      enqueue(c, sig2, p, title, spreads ? items : [item], !spread, shared);
    }
  };
  for (const k of ["each", "for"]) N.define(f, k, { value() { throw new Error("Cannot " + k + " on " + sig2); }, writable: true, configurable: true });
  return f;
};

// ---- members of test: the hooks, describe and shuffle
const made = new Map();
const member2 = (self, cfg, k) => {
  if (k === "shuffle") {
    if (cfg.kind === "test") return U;
    const key = "shuffle|" + cfg.mode + "|" + (cfg.only ? 1 : 0) + "|" + cfg.concurrent + "|" + (cfg.vitest ? 1 : 0);
    let f = made.get(key);
    if (!f) {
      if (cfg.vitest) f = K.make({ ...cfg, shuffle: true });
      else {
        // a describe of the other flavours: the scope it makes is marked
        const plain = self;
        f = function (name, a, b) { const F = K.file(), n = F ? F.active.entries.length : 0; plain.apply(this, arguments); if (F && F.active.entries.length > n) F.active.entries[F.active.entries.length - 1].shuffle = true; };
        N.define(f, K.CFG, { value: cfg });
        N.define(f, "name", { value: "describe", configurable: true });
        O.setPrototypeOf(f, O.getPrototypeOf(self));
      }
      made.set(key, f);
    }
    return f;
  }
  if (cfg.kind === "describe") return U;
  if (k === "describe" || k === "suite") {
    const key = "describe|" + (cfg.vitest ? 1 : 0);
    let f = made.get(key);
    if (!f) { f = K.make({ kind: "describe", mode: "normal", only: false, concurrent: U, vitest: cfg.vitest ? true : U }); made.set(key, f); }
    return f;
  }
  if (cfg.vitest || k === "aroundEach" || k === "aroundAll") return hook(k, !!cfg.vitest, cfg.fx);
  return T.exports[k];
};
const strHash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; return h; };
// describe.shuffle has random numbers of its own, so that --seed gives the order again
const shuffled = (kids, scope) => {
  const a = kids.slice(), r = T.part("testmore").prng((T.opt.seed >>> 0) + strHash(scope.name ?? ""));
  for (let i = 0; i < a.length - 1; i++) { const j = i + r.below(a.length - i); const t = a[i]; a[i] = a[j]; a[j] = t; }
  T.sum.shuffled++;
  return a;
};

// ---- the module "vitest": what "bun:test" exports, with its own test, describe and hooks
const vtest = K.make({ kind: "test", mode: "normal", only: false, concurrent: U, vitest: true });
const vdescribe = K.make({ kind: "describe", mode: "normal", only: false, concurrent: U, vitest: true });
const vi = {};
for (const k of O.getOwnPropertyNames(T.exports.vi)) O.defineProperty(vi, k, O.getOwnPropertyDescriptor(T.exports.vi, k));
O.defineProperty(vi, "useFakeTimers", { get() { return T.part("faketimers").vitest.useFakeTimers; }, set(v) { N.define(vi, "useFakeTimers", { value: v, writable: true, configurable: true, enumerable: true }); }, configurable: true, enumerable: true });
T.vitestVi = vi;
const currentTest = () => {
  const F = K.file();
  let s = T.cur;
  if (!F || F.phase !== "execution" || !s || !s.entry || s.done) return U;
  return contextOf(s).task;
};
const module = {};
for (const k of O.keys(T.exports)) module[k] = T.exports[k];
O.assign(module, {
  test: vtest, it: vtest, xtest: vtest.skip, xit: vtest.skip, describe: vdescribe, xdescribe: vdescribe.skip, suite: vdescribe,
  TestRunner: { getCurrentTest: N.named("getCurrentTest", () => currentTest()) },
  vi, vitest: vi,
  assertType: N.named("assertType", () => {}), inject: N.named("inject", () => {}),
});
for (const tag of ["beforeEach", "beforeAll", "afterAll", "afterEach", "aroundEach", "aroundAll", "onTestFinished", "onTestFailed"]) module[tag] = hook(tag, true, U);

// ---- the globals of a file: those of "vitest" in a file that imports it, and in what it loads
const SHARED = ["test", "it", "describe", "expect", "expectTypeOf", "beforeAll", "beforeEach", "afterEach", "afterAll", "vi", "onTestFinished", "aroundEach", "aroundAll"];
const ONLY_VITEST = ["suite", "vitest", "onTestFailed", "assertType"], ONLY_BUN = ["jest", "xit", "xtest", "xdescribe"];
let kept = null, globalsOf = false;
// `F` is null when the option globals = "vitest" asks for them before the preloads: they are then listed on globalThis,
// as with `globals: true` in Vitest
const begin = (F, vitest) => {
  if (F) F.vitest = vitest;
  if (vitest === globalsOf) return;
  globalsOf = vitest;
  if (vitest) {
    kept = {};
    const listed = T.opt.globals === "vitest";
    for (const k of [...SHARED, ...ONLY_VITEST]) { kept[k] = O.getOwnPropertyDescriptor(G, k); N.define(G, k, { value: module[k], writable: true, configurable: true, enumerable: listed }); }
    for (const k of ONLY_BUN) { const d = O.getOwnPropertyDescriptor(G, k); if (d && d.value === T.exports[k]) { kept[k] = d; delete G[k]; } }
  } else if (kept) {
    for (const k of O.keys(kept)) { if (kept[k]) O.defineProperty(G, k, kept[k]); else delete G[k]; }
    kept = null;
  }
};

return { add, rows, define, member: member2, hook, mixed, enter, enterPreload, adopt, caught, timedOut, aroundSetUp, aroundTimeout, shuffled, begin, module, paramOf, titleOf };
