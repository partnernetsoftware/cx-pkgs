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
let X = null;    // js/testctx.js, once the flavour of Vitest, a test context, fixtures or an around hook is used
T.ctx = () => X ??= T.part("testctx");
const env = () => G.process.env;

// ---- what is printed
const codes = { r: "\x1b[0m", d: "\x1b[2m", b: "\x1b[1m", red: "\x1b[31m", green: "\x1b[32m", yellow: "\x1b[33m", magenta: "\x1b[35m", blue: "\x1b[34m", cyan: "\x1b[36m", i: "\x1b[3m", u: "\x1b[4m" };
const pretty = T.pretty = s => s.replace(/<(\/?)(r|d|b|red|green|yellow|magenta|blue|cyan|i|u)>/g, (m, c, k) => T.colors ? (c ? codes.r : codes[k]) : "");
const err = T.err = s => { N.write(2, pretty(s)); };
const raw = T.raw = s => { N.write(2, s); };
T.flushOut = () => { const c = G.console; if (c && c.flush_) c.flush_(); };
delete G.console.timeStamp;    // not there under `bun test`, as in Bun
// Bun prints an error that a test threw at the end of the `new` expression that made it, while the stack of the
// error names the start of the class. Read from the text of the line: the column of the closing parenthesis, or 0.
const endOfNew = (file, line, col) => {
  const t = N.readText(file);
  if (t === undefined) return 0;
  const l = t.split("\n")[line - 1];
  if (l === undefined || !/new\s+$/.test(l.slice(0, col - 1))) return 0;
  let i = col - 1, deep = 0;
  while (i < l.length && /[\w$.]/.test(l[i])) i++;
  if (l[i] !== "(") return 0;
  for (; i < l.length; i++) {
    const c = l[i];
    if (c === "\"" || c === "'" || c === "`") { const q = c; for (i++; i < l.length && l[i] !== q; i++) if (l[i] === "\\") i++; if (i >= l.length) return 0; }
    else if (c === "(") deep++;
    else if (c === ")" && --deep === 0) return i + 1;
  }
  return 0;
};
const atEndOfNew = (e, s) => {
  let st;
  try { st = e !== null && typeof e === "object" ? e.stack : undefined; } catch { return s; }
  const m = typeof st === "string" ? /\n    at (?:[^\n]*\()?(\/[^\n]*?|[A-Za-z]:[^\n]*?):(\d+):(\d+)\)?(?:\n|$)/.exec(st) : null;
  if (!m) return s;
  const line = +m[2], col = +m[3], end = endOfNew(m[1], line, col);
  if (!end || end === col) return s;
  const from = m[1] + ":" + line + ":" + col, i = s.indexOf(from);
  if (i < 0) return s;
  s = s.slice(0, i) + m[1] + ":" + line + ":" + end + s.slice(i + from.length);
  // the mark under the line moves with it
  return s.replace(new RegExp("(\\n" + line + " \\| [^\\n]*\\n)( *)\\^"), (all, a, b) => a + b + " ".repeat(end - col) + "^");
};
// the first line for a value that is no Error: "error: 42", "error", "Name: message"
const plainHead = e => {
  if (e === null || typeof e !== "object" && typeof e !== "function") return "error: " + (typeof e === "symbol" ? e.description ?? "" : String(e));
  let name = "", msg = "";
  try { const n = e.name, m = e.message; if (typeof n === "string") name = n; if (typeof m === "string") msg = m; } catch {}
  return name !== "" ? name + ": " + msg : msg !== "" ? "error: " + msg : "error";
};
const isPlain = e => { try { return e === null || typeof e !== "object" && typeof e !== "function" || N.cls(e) !== 3 && !(e instanceof G.Error) && typeof e.stack !== "string" && !isThenable(e); } catch { return false; } };
// an object or array literal that is thrown is marked at its closing bracket
const endOfLiteral = at => at.replace(/^(\s*at (?:[^\n]*\()?)(\/[^\n]*?|[A-Za-z]:[^\n]*?):(\d+):(\d+)/, (all, a, file, line, col) => {
  const t = N.readText(file), l = t === undefined ? undefined : t.split("\n")[line - 1];
  if (l === undefined) return all;
  let i = col - 1, deep = 0;
  if (l[i] !== "{" && l[i] !== "[") return all;
  for (; i < l.length; i++) {
    const c = l[i];
    if (c === "\"" || c === "'" || c === "`") { const q = c; for (i++; i < l.length && l[i] !== q; i++) if (l[i] === "\\") i++; if (i >= l.length) return all; }
    else if (c === "{" || c === "[" || c === "(") deep++;
    else if ((c === "}" || c === "]" || c === ")") && --deep === 0) return a + file + ":" + line + ":" + (i + 1);
  }
  return all;
});
T.showError = (e, thrown) => {
  let s;
  thrown = thrown && T.sync;    // given to done() or the reason of a rejection: shown where it was made
  if (isPlain(e)) {
    let at = T.sync ? N.thrownAt(e) : undefined;
    if (typeof at === "string" && at.includes("\n    at ")) {
      if (e !== null && typeof e === "object") at = endOfLiteral(at);
      if (!N.frame) N.inspect(0);    // the part that shows the lines of the source
      return N.frame({ stack: "Error" + at }) + plainHead(e) + "\n" + at.split("\n").filter(l => l.trim() !== "").map(l => "      " + l.trim()).join("\n") + "\n";
    }
    try { s = typeof e === "string" ? e : N.inspect(e, { colors: T.colors }); } catch { s = ""; }
    return plainHead(e) + "\n" + s + "\n";
  }
  try { s = N.inspect(e, { raw: true, colors: T.colors }); } catch (x) { try { s = "error: " + String(x); } catch { s = "error: an error that throws when it is printed"; } }
  s = (N.cls(e) === 3 || /^\s*(\d+ \| |error: |\w*Error: )/.test(s) || s.startsWith("\x1b") ? "" : "error: ") + s;
  // a value without a stack of its own is shown at the `throw` that threw it
  const at = T.sync ? N.thrownAt(e) : undefined;    // T.sync: thrown, not rejected
  if (typeof at === "string" && at.includes("\n    at ") && !s.includes("\n      at ")) s = N.frame({ stack: "Error" + at }) + s + "\n" + at.split("\n").filter(l => l.trim() !== "").map(l => "      " + l.trim()).join("\n");
  else if (thrown) s = atEndOfNew(e, s);
  return s + "\n";
};
// before a line about a test: the row of dots ends, and the heading of the file comes if it waited for something to say
T.beforePrint = () => { T.flushOut(); if (T.lastDot) { raw("\n"); T.lastDot = false; } if (T.heading) { const h = T.heading; T.heading = null; raw(h); } };
// In GitHub Actions every error is also told in a workflow command (VirtualMachine.rs, print_github_annotation).
T.gha = () => { const v = env().GITHUB_ACTIONS; return (v === "true" || v === "1") && !T.opt.agent; };
const ghData = s => s.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
const ghProp = s => ghData(s).replace(/:/g, "%3A").replace(/,/g, "%2C");
const stackOf = e => { let st = ""; try { if (e !== null && (typeof e === "object" || typeof e === "function") && typeof e.stack === "string") st = e.stack; } catch {} return st !== "" && st.includes("\n    at ") ? st : T.sync ? N.thrownAt(e) ?? st : st; };
T.annotate = (e, thrown) => {
  if (!T.gha()) return;
  let name = "", msg = "";
  try { if (e !== null && (typeof e === "object" || typeof e === "function")) { name = String(e.name ?? ""); msg = String(e.message ?? ""); } else msg = String(e); } catch {}
  msg = msg.replace(/\x1b\[[0-9;]*m/g, "");    /* the message of a matcher has colours; a workflow command has none */
  const frames = [];
  for (const l of stackOf(e).split("\n")) {
    const m = /^\s+at (.*)$/.exec(l);
    if (!m) continue;
    const q = /^(?:(.*) \()?(.*?):(\d+):(\d+)\)?$/.exec(m[1]);
    frames.push(q ? { fn: q[1] ?? "", file: q[2], line: q[3], col: q[4], loc: q[2] + ":" + q[3] + ":" + q[4] } : { fn: "", file: "", line: "", col: "", loc: m[1] });
  }
  if (thrown && frames[0] && frames[0].line !== "") { const f = frames[0], end = endOfNew(f.file, +f.line, +f.col); if (end) { f.col = String(end); f.loc = f.file + ":" + f.line + ":" + end; } }
  const top = frames[0], P = N.builtin("path"), ws = env().GITHUB_WORKSPACE, dir = ws && P.isAbsolute(ws) ? ws : G.process.cwd();
  let o = top && top.line !== "" ? "\n::error file=" + ghProp(P.isAbsolute(top.file) ? P.relative(dir, top.file) : top.file) + ",line=" + top.line + ",col=" + top.col + ",title=" : "\n::error title=";
  o += name === "" || name === "Error" ? "error" : ghProp(name);
  if (msg !== "") {
    const i = msg.indexOf("\n");
    let at = 0;
    if (i >= 0) { at = i + 1; o += ": " + ghProp(msg.slice(0, i)) + "::"; } else o += ": " + ghProp(msg) + "::";
    const j = msg.indexOf("\n", at);
    if (j >= 0) at = j + 1;
    if (at > 0) o += ghData(msg.slice(at));
  } else o += "::";
  for (const f of frames) { if (f.loc === "" && f.fn === "") continue; o += f.fn !== "" ? "%0A      at " + ghData(f.fn) + " (" + ghData(f.loc) + ")" : "%0A      at " + ghData(f.loc); }
  raw(o + "\n");
};
const printError = T.printError = e => { T.beforePrint(); if (T.junit && T.cur) (T.cur.failures ??= []).push(e); raw(T.showError(e, true)); T.annotate(e, T.sync); };
const elapsed = ms => ms > 0.01 ? (T.colors ? " \x1b[0m\x1b[2m[" + (ms > 1000 ? "\x1b[0m\x1b[33m" : "") + ms.toFixed(2) + "ms" + "\x1b[0m\x1b[2m]\x1b[0m" : " [" + ms.toFixed(2) + "ms]") : "";
T.elapsed = elapsed;

// ---- scopes and entries
const newHooks = () => ({ beforeAll: [], afterAll: [], beforeEach: [], afterEach: [], aroundEach: [], aroundAll: [] });
const newScope = (name, parent, cfg) => ({ scope: true, name, parent, entries: [], hooks: newHooks(), mode: cfg.mode, only: cfg.only ? 1 : 0, concurrent: cfg.concurrent, failed: false, has: false, line: 0, retry: cfg.retry, repeats: cfg.repeats, timeout: cfg.timeout });
let F = null;    // the file: {path, root, active, phase, queue, now}
const preload = newHooks();
T.preloading = false;
const newFile = path => ({ path, root: newScope("", null, { mode: "normal" }), active: null, phase: "collection", queue: [], waiting: [], groups: null, hasOnly: false, live: new Set() });
// a file that imports "vitest" has the globals of Vitest, and so has what it loads
const VITEST = /(?:\bfrom|\bimport\s*\(?|\brequire\s*\()\s*["']vitest["']/;
const TESTING = /(?:\bfrom|\bimport\s*\(?|\brequire\s*\()\s*["'](?:vitest|bun:test|@jest\/globals)["']/;
const namesVitest = path => { let t; try { t = N.readText(path); } catch {} return typeof t === "string" && (t.includes("\"vitest\"") || t.includes("'vitest'")) && VITEST.test(t); };    // the name in quotes is looked for first: the pattern alone takes seconds on megabytes
T.vitestEntry = false;
T.begin = path => { T.vitestEntry = false; F = newFile(path); F.active = F.root; if (T.opt.only) F.root.only = 2; T.file = path; T.ownGlobals(); const v = T.opt.globals === "vitest" || namesVitest(path); if (v || X !== null) T.ctx().begin(F, v); return F; };
T.fileOf = () => F;

const fullName = (name, scope, sep) => { const p = [name]; for (let q = scope; q && q.parent; q = q.parent) if (q.name !== "") p.unshift(q.name); return p.join(sep); };
const inherited = (scope, k) => { for (let q = scope; q; q = q.parent) if (q[k] !== undefined && q[k] !== null) return q[k]; return undefined; };
const modeOf = (mode, scope) => { for (let q = scope; q; q = q.parent) if (q.mode === "skip" || q.mode === "todo") return mode === "todo" ? mode : q.mode; return mode; };
const markOnly = scope => { for (let q = scope; q; q = q.parent) q.only = 2; F.hasOnly = true; };    // 2: holds an only, so what is not marked in it does not run
const markHas = scope => { for (let q = scope; q && !q.has; q = q.parent) q.has = true; };

const phaseError = what => {
  if (!N.testing) return new Error("Cannot use " + what + " outside of the test runner. Run \"bun test\" to run tests.");
  if (T.preloading && (!F || F.phase === "done")) return new Error("Cannot use " + what + " during preload.");
  if (!F || F.phase === "done") return new Error("Cannot call " + what + "() after the test run has completed");
  if (F.phase === "execution") return new Error("Cannot call " + what + "() inside a test. Call it inside describe() instead.");
  return null;
};
// asked once, from the environment the process started with: a preload that writes process.env.CI changes nothing
let ciKnown;
const inCI = () => { if (ciKnown === undefined) { const c = env().CI; ciKnown = c !== undefined && c !== "false" && c !== "0" && c !== ""; } return ciKnown; };
T.inCI = inCI;

const nameOf = (v, sig) => {
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "bigint") return String(v);
  if (typeof v === "function") { if (v.name) return v.name; }
  if (v === undefined || v === null) return undefined;
  throw new Error(sig + "() expects first argument to be a named class, named function, number, or string");
};
const optionsOf = (o, sig) => {
  const r = { timeout: undefined, retry: undefined, repeats: undefined };
  if (o === undefined || o === null) return r;
  if (typeof o === "number") { r.timeout = o; return r; }
  if (typeof o === "function") throw new Error(sig + "() expects options to be a number or object, not a function");
  if (typeof o !== "object") throw new Error(sig + "() expects options to be a number or object");
  if (o.timeout !== undefined) { if (typeof o.timeout !== "number") throw new Error(sig + "() expects timeout to be a number"); r.timeout = o.timeout; }
  if (o.retry !== undefined) { if (typeof o.retry !== "number") throw new Error(sig + "() expects retry to be a number"); r.retry = o.retry; }
  if (o.repeats !== undefined) { if (typeof o.repeats !== "number") throw new Error(sig + "() expects repeats to be a number"); r.repeats = o.repeats; }
  if (r.retry !== undefined && r.repeats !== undefined && r.retry !== 0 && r.repeats !== 0) throw new Error(sig + "(): Cannot set both retry and repeats");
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
  if (fn !== undefined && typeof fn !== "function") throw new Error(sig + "() expects a function as the second argument");
  const o = optionsOf(opt, sig);
  if (cfg.only) { if (inCI()) throw new Error(".only is disabled in CI environments to prevent accidentally skipping tests. To override, set the environment variable CI=false."); }
  const s = newScope(n, F.active, { mode: cfg.mode, only: cfg.only, concurrent: cfg.concurrent, retry: o.retry, repeats: o.repeats, timeout: o.timeout });
  if (cfg.only) markOnly(F.active);
  F.active.entries.push(s);
  if (fn) F.waiting.push({ fn, from: F.active, scope: s, args: cfg.args });
};
const addTest = (cfg, sig, name, fn, opt) => {
  if (typeof fn !== "function" && typeof opt === "function") [fn, opt] = [opt, fn];
  else if (fn !== undefined && fn !== null && typeof fn !== "function" && opt === undefined) { opt = fn; fn = undefined; }
  if (typeof name === "function" && fn === undefined && opt === undefined && cfg.mode !== "todo") { fn = name; }
  const n = nameOf(name, sig);
  const o = optionsOf(opt, sig);
  let mode = cfg.mode;
  if (o.skip) mode = "skip"; else if (o.todo) mode = "todo"; else if (o.fails) mode = "failing";
  if (typeof fn !== "function") {
    if (mode !== "todo") throw new Error(sig + " expects a function as the second argument");
    fn = undefined;
  }
  putTest(cfg, n, fn, o, mode);
};
// the test of a scope, once its arguments are told apart; js/testctx.js comes here too
const putTest = (cfg, n, fn, o, mode) => {
  const bad = phaseError("test");
  if (bad) throw bad;
  const only = cfg.only || !!o.only;
  if (only && inCI()) throw new Error(".only is disabled in CI environments to prevent accidentally skipping tests. To override, set the environment variable CI=false.");
  const scope = F.active;
  let concurrent = cfg.concurrent ?? (o.concurrent === undefined ? (o.sequential ? false : undefined) : !!o.concurrent) ?? inherited(scope, "concurrent") ?? (T.opt.concurrent || F.concurrentFile || false);
  const e = {
    kind: "test", name: n, parent: scope, fn, mode: modeOf(mode, scope), only: only ? 1 : 0, concurrent,
    timeout: o.timeout ?? inherited(scope, "timeout") ?? T.opt.timeout, retry: o.retry ?? inherited(scope, "retry") ?? T.opt.retry, repeats: o.repeats ?? inherited(scope, "repeats") ?? 0,
    args: cfg.args, done: false, label: false, line: 0, vitest: cfg.vitest, whole: cfg.whole, ctx: N.context(),
  };
  if (e.mode === "skip" || e.mode === "todo" && !T.opt.todo) e.fn = fn = undefined;    // a callback that never runs is not kept, and the hooks around it do not run
  if (fn) e.done = fn.length > (cfg.args ? cfg.args.length : 0) && !cfg.vitest;
  if (T.opt.filter && modeOf("normal", scope) === "normal" && !T.opt.filter.test(fullName(n ?? "", scope, " "))) { e.fn = undefined; e.label = true; }    // a test of describe.skip or describe.todo is told as that, whatever its name
  if (e.fn) markHas(scope);
  if (only) markOnly(scope);
  scope.entries.push(e);
  return e;
};

// `%s` and `$name` in the name of a row
const line1 = v => { if (N.cls(v) === 3) return "[" + v.name + ": " + v.message + "]"; N.domDepth = 0; try { return N.inspect(v, { depth: 32, compact: true }); } finally { N.domDepth = -1; } };    // a DOM node is markup, as in the message of a matcher
const num = n => Object.is(n, -0) ? "-0" : String(n);
const str = v => {
  if (typeof v === "string") return v;
  if (v === null || typeof v !== "object") return typeof v === "bigint" ? v + "n" : typeof v === "number" ? num(v) : String(v);
  const f = v.toString;
  if (typeof f !== "function" || f === Object.prototype.toString || Array.isArray(v) && f === Array.prototype.toString || N.cls(v) === 8 && f === Date.prototype.toString) return line1(v);
  return String(v);
};
const idStart = /[\p{ID_Start}_$]/u, idPart = /[\p{ID_Continue}$]/u;
const fmtName = (name, a, index) => {
  const s = String(name), o = a.length > 0 && a[0] !== null && typeof a[0] === "object" && !Array.isArray(a[0]) ? a[0] : undefined;
  let out = "", i = 0;
  for (let p = 0; p < s.length; p++) {
    const c = s[p], d = s[p + 1];
    if (c === "$" && o !== undefined && d !== undefined) {
      if (d === "#") { out += index; p++; continue; }
      if (!idStart.test(d)) { out += c; continue; }
      // the longest path of names that the row has
      let q = p + 1, v = o, end = -1, val;
      for (;;) {
        let e = q;
        while (e < s.length && idPart.test(s[e])) e++;
        if (e === q) break;
        const k = s.slice(q, e);
        if (v === null || v === undefined || !(k in Object(v))) { end = -1; q = e; while (s[q] === "." && q + 1 < s.length && idPart.test(s[q + 1])) { q++; while (q < s.length && idPart.test(s[q])) q++; } break; }
        v = Object(v)[k]; val = v; end = e; q = e;
        if (s[q] === "." && q + 1 < s.length && idPart.test(s[q + 1])) q++; else break;
      }
      if (end < 0) { out += s.slice(p, q); p = q - 1; continue; }
      out += typeof val === "string" ? val : val !== null && (typeof val === "object" || typeof val === "function") ? line1(val) : str(val);
      p = end - 1;
      continue;
    }
    if (c !== "%" || d === undefined) { out += c; continue; }
    p++;
    if (d === "%") { out += "%"; continue; }
    if (d === "#") { out += index; continue; }
    if (d === "$") { out += index + 1; continue; }
    if (!"sdifjoOpc".includes(d)) { out += c + d; continue; }
    if (i >= a.length) { out += c + d; continue; }
    const v = a[i++];
    switch (d) {
      case "s": out += str(v); break;
      case "d": out += typeof v === "bigint" ? v + "n" : typeof v === "symbol" ? "NaN" : num(Number(v)); break;
      case "i": out += typeof v === "bigint" ? v + "n" : typeof v === "symbol" ? "NaN" : num(parseInt(v)); break;
      case "f": out += typeof v === "symbol" ? "NaN" : num(parseFloat(v)); break;
      case "j": { let t; try { t = JSON.stringify(v); } catch (x) { const m = x instanceof TypeError ? String(x.message) : ""; if (m.includes("BigInt")) t = line1(v); else if (m.includes("cyclic")) t = "[Circular]"; else throw x; } out += t === undefined ? "undefined" : t; break; }
      case "c": break;
      default: out += typeof v === "string" ? JSON.stringify(v) : typeof v === "object" && v !== null || typeof v === "function" ? line1(v) : str(v);
    }
  }
  return out;
};
T.fmtName = fmtName;

// ---- test, describe and what can follow them
const CFG = Symbol("cfg");
const SP = Object.create(Function.prototype);
const show = c => c.kind + (c.only ? ".only" : "") + (c.mode !== "normal" ? "." + c.mode : "") + (c.concurrent === true ? ".concurrent" : c.concurrent === false ? ".serial" : "");
const make = cfg => {
  const sig = show(cfg);
  const f = function (name, a, b) {
    if (cfg.vitest) X.add(cfg, sig, name, a, b, arguments.length);    // the flavour of Vitest: js/testctx.js
    else if (cfg.kind === "describe") addDescribe(cfg, sig, name, a, b); else addTest(cfg, sig, name, a, b);
  };
  N.define(f, CFG, { value: cfg });
  N.define(f, "name", { value: cfg.kind, configurable: true });
  Object.setPrototypeOf(f, SP);
  return f;
};
const made = new Map();    // test.skip is the same function each time it is asked for
const keyOf = c => c.kind + "|" + c.mode + "|" + (c.only ? 1 : 0) + "|" + c.concurrent + (c.vitest ? "|v" + (c.fx ? c.fx.id : 0) + (c.shuffle ? "s" : "") : "");
const derive = (name, how) => Object.defineProperty(SP, name, { get() { const c = how(this[CFG]); if (c.args) return make(c); const k = keyOf(c); let v = made.get(k); if (!v) { v = make(c); made.set(k, v); } return v; }, configurable: true, enumerable: false });
derive("skip", c => ({ ...c, mode: "skip" }));
derive("todo", c => ({ ...c, mode: c.mode === "skip" ? "skip" : "todo" }));
derive("only", c => ({ ...c, only: true }));
derive("failing", c => ({ ...c, mode: c.mode === "skip" || c.mode === "todo" ? c.mode : "failing" }));
derive("fails", c => ({ ...c, mode: c.mode === "skip" || c.mode === "todo" ? c.mode : "fails" }));    // Vitest's: passes when anything of the attempt failed
derive("concurrent", c => ({ ...c, concurrent: true }));
derive("serial", c => ({ ...c, concurrent: false }));
derive("sequential", c => ({ ...c, concurrent: false }));
const cond = (name, how) => N.define(SP, name, { value(y) { const c = how(this[CFG], !!y); if (c.args) return make(c); const k = keyOf(c); let v = made.get(k); if (!v) { v = make(c); made.set(k, v); } return v; }, writable: true, configurable: true });
cond("if", (c, y) => y ? c : { ...c, mode: "skip" });
cond("runIf", (c, y) => y ? c : { ...c, mode: "skip" });
cond("skipIf", (c, y) => y ? { ...c, mode: "skip" } : c);
cond("todoIf", (c, y) => y ? { ...c, mode: c.mode === "skip" ? "skip" : "todo" } : c);
cond("failingIf", (c, y) => y && c.mode === "normal" ? { ...c, mode: "failing" } : c);
cond("concurrentIf", (c, y) => y ? { ...c, concurrent: true } : c);
cond("serialIf", (c, y) => y ? { ...c, concurrent: false } : c);
const rowsOf = (table, rest, sig) => {
  if (Array.isArray(table) && table.raw && Array.isArray(table.raw)) {    // a template: a | b | expected \n ${1} | ${2} | ${3}
    // the headings are the first line before the first value; without a value for each in every row the table is refused
    // (no heading at all made this loop run for ever)
    const line = String(table[0]).trim().split(/[\r\n]/)[0], heads = line.split("|").map(s => s.trim());
    if (rest.length === 0 || rest.length % heads.length !== 0) throw new Error("Expected a value for each of the " + heads.length + " headings \"" + line + "\" in every row of the table, received " + rest.length + " values");
    const rows = [];
    for (let i = 0; i + heads.length <= rest.length; i += heads.length) { const o = {}; heads.forEach((h, k) => { o[h] = rest[i + k]; }); rows.push(o); }
    return rows;
  }
  if (table === null || typeof table !== "object" || typeof table[Symbol.iterator] !== "function" && typeof table.length !== "number") throw new Error("Expected array, got " + (typeof table === "string" ? table : N.inspect(table)));
  return Array.isArray(table) ? table : Array.from(table);
};
// what test.each(table) returns takes no second table: test.each(a).for(b) throws
const noRows = (sig, f) => { for (const k of ["each", "for"]) N.define(f, k, { value() { throw new Error("Cannot " + k + " on " + sig + "()"); }, writable: true, configurable: true }); return f; };
const eachOf = spread => function (table, ...rest) {
  const c = this[CFG], sig = show(c) + (spread ? ".each" : ".for");
  if (c.vitest || !spread) return T.ctx().rows(c, show(c), spread, table, rest);    // .for() is Vitest's in every flavour
  const rows = rowsOf(table, rest, sig);
  return noRows(sig, (name, fn, opt) => {
    if (typeof fn !== "function" && typeof opt === "function") [fn, opt] = [opt, fn];
    rows.forEach((row, k) => {
      const a = spread && Array.isArray(row) ? row : [row];
      const n = typeof name === "function" ? name.name : fmtName(name, a, k);
      const g = typeof fn === "function" ? (c.kind === "describe" ? function () { return fn.apply(this, a); } : fn) : fn;
      make({ ...c, args: a })(n, g, opt);
    });
  });
};
N.define(SP, "each", { value: eachOf(true), writable: true, configurable: true });
N.define(SP, "for", { value: eachOf(false), writable: true, configurable: true });
// fixtures, and the hooks and describe as members of test: js/testctx.js has them
for (const k of ["extend", "override", "scoped"]) N.define(SP, k, { value: N.named(k, function (a, b, c) { return T.ctx().define(this, this[CFG], k, a, b, c); }), writable: true, configurable: true });
for (const k of ["beforeAll", "beforeEach", "afterEach", "afterAll", "aroundEach", "aroundAll", "describe", "suite", "shuffle"]) Object.defineProperty(SP, k, { get() { return T.ctx().member(this, this[CFG], k); }, configurable: true, enumerable: false });
const first = c => { const f = make(c); made.set(keyOf(c), f); return f; };
const test = first({ kind: "test", mode: "normal", only: false, concurrent: undefined });
const describe = first({ kind: "describe", mode: "normal", only: false, concurrent: undefined });

// ---- hooks
const hookOf = (tag) => N.named(tag, function (fn, opt) {
  if (!N.testing) throw new Error("Cannot use " + tag + "() outside of the test runner. Run \"bun test\" to run tests.");
  if (T.preloading && (!F || F.phase === "done")) { if (typeof fn !== "function") throw new Error(tag + "() expects a function as the first argument"); preload[tag].push({ kind: tag, fn, parent: null, timeout: typeof opt === "number" ? opt : opt?.timeout ?? T.opt.timeout, done: fn.length > 0, pre: true }); return; }
  if (!F || F.phase === "done") throw new Error("Cannot call " + tag + "() after the test run has completed");
  if (typeof fn !== "function") throw new Error(tag + "() expects a function as the first argument");
  if (opt !== undefined && typeof opt !== "number" && (typeof opt !== "object" || opt === null)) throw new Error(tag + "() expects a number or object as the second argument");
  const e = { kind: tag, fn, parent: F.active, timeout: typeof opt === "number" ? opt : opt?.timeout ?? T.opt.timeout, done: fn.length > 0, ctx: N.context() };
  if (F.phase === "execution") {
    const s = T.cur;
    if (tag === "beforeAll" || tag === "beforeEach") throw new Error("Cannot call " + tag + "() inside a test. Call it inside describe() instead.");
    if (!s || !s.single) throw new Error("Cannot call " + tag + "() here. It cannot be called inside a concurrent test. Call it inside describe() instead.");
    s.chain.splice(Math.max(s.at, s.i) + 1, 0, e);    // right after the test, or after the hook that runs
    return;
  }
  const m = modeOf("normal", F.active);
  if (m === "skip" || m === "todo" && !T.opt.todo) return;    // as the tests of such a describe, it has no callback
  const h = F.active.hooks;
  if (tag === "afterAll" && h.slots) h.afterAll.splice(h.afterAll.length - h.slots, 0, e);    // before the teardowns of Vitest's beforeAll
  else h[tag].push(e);
});
const deferOf = (tag, key) => N.named(tag, function (fn, opt) {
  if (T.preloading && (!F || F.phase === "done")) throw new Error("Cannot call " + tag + "() in preload. It can only be called inside a test.");
  if (!F || F.phase === "done") throw new Error("Cannot call " + tag + "() after the test run has completed");
  if (F.phase !== "execution") throw new Error("Cannot call " + tag + "() here. It can only be called inside a test.");
  const s = T.cur;
  if (!s || !s.single) throw new Error("Cannot call " + tag + "() here. It cannot be called inside a concurrent test. Use test.serial or remove test.concurrent.");
  if (typeof fn !== "function") throw new Error(tag + "() expects a function as the first argument");
  if (key === 3) throw new Error("Cannot call " + tag + "() inside a test. Call it inside describe() instead.");
  s.chain.push({ kind: tag, fn, parent: s.scope, timeout: typeof opt === "number" ? opt : opt?.timeout ?? T.opt.timeout, done: fn.length > 0, ctx: N.context() });    // after everything the sequence holds now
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
      if (r !== null && (typeof r === "object" || typeof r === "function")) await Promise.race([r instanceof Promise ? r : new Promise(ok => ok(r)), new Promise(ok => { F.giveUp = ok; })]);    // `then` of a thenable is read once
      F.giveUp = null;
    } catch (e) {
      q.scope.failed = true;
      T.sync = true;
      T.unhandled(e, true);
      T.sync = false;
    }
    F.collecting = null;
    F.active = q.from;
  }
};

// ---- the order: groups of sequences
const newSeq = (chain, at, e, scope) => ({ base: chain, chain, at, i: 0, entry: e, scope, result: "pending", attempt: 0, expects: 0, assertions: null, deferred: [], extra: [], pending: 0, name: e ? fullName(e.name ?? "", scope, " ") : "", file: F.path, start: 0, snaps: null, retry: e ? e.retry : 0, repeats: e ? e.repeats : 0, run: 0, done: false, ctx: undefined });
const order = () => {
  const groups = [];
  let wasConcurrent = false;
  const always = F.root.only === 0 && !T.opt.filter;    // without an only and without a filter, the hooks of a describe run even when none of its tests does
  // `runs`: a hook of Vitest's flavour is left out where no test runs
  const all = (hooks, scope, runs) => { const a = groups.length; for (const h of hooks) { if (h.vitest && !runs && !h.pre) continue; groups.push({ seqs: [newSeq([h], -1, null, scope)], skipTo: groups.length + 1 }); wasConcurrent = false; } return [a, groups.length]; };
  const skipTo = r => { if (r[0] === r[1]) return; for (let i = r[0]; i < r[1]; i++) groups[i].skipTo = groups.length; };
  // the hooks around each test of a scope: those of the scopes above it come first before, last after
  const enter = (scope, up) => {
    if (scope.failed) return null;
    const use = always || scope.has;
    const ras = !scope.parent && !preloadRan && preload.aroundAll.length ? preload.aroundAll.concat(scope.hooks.aroundAll) : scope.hooks.aroundAll;    // an aroundAll of a preload goes around the whole run
    const around = use && ras.length ? all(ras, scope, scope.has) : [0, 0];    // aroundAll goes around beforeAll
    const before = use ? all([...(scope.parent ? [] : preloadOnce("beforeAll")), ...scope.hooks.beforeAll], scope, scope.has) : [0, 0];
    let kids = scope.entries;
    const mix = X === null ? undefined : inherited(scope, "shuffle");    // describe.shuffle, or { shuffle: false }
    if (mix === true) kids = X.shuffled(kids, scope);
    else if (T.opt.randomize && mix !== false) { kids = kids.slice(); T.shuffle(kids); }
    const bs = scope.hooks.beforeEach, as = scope.hooks.afterEach, rs = scope.hooks.aroundEach;
    return { scope, kids, next: 0, use, before, around, ar: up ? (rs.length ? up.ar.concat(rs) : up.ar) : preload.aroundEach.concat(rs), pre: up ? (bs.length ? up.pre.concat(bs) : up.pre) : preload.beforeEach.concat(bs), post: up ? (as.length ? as.concat(up.post) : up.post) : as.concat(preload.afterEach) };
  };
  const open = [];
  const first = enter(F.root, null);
  if (first) open.push(first);
  while (open.length) {
    const f = open[open.length - 1], scope = f.scope;
    if (f.next >= f.kids.length) {
      open.pop();
      skipTo(f.before);
      if (f.use) { const after = all(scope.hooks.afterAll, scope, scope.has); skipTo(after); }
      skipTo(f.around);    // an aroundAll that fails before runSuite() goes on at the teardowns of those around it
      if (f.use && scope.hooks.aroundAllDown) all(scope.hooks.aroundAllDown, scope, scope.has);
      continue;
    }
    const k = f.kids[f.next++];
    if (scope.only === 2 && k.only === 0) continue;
    if (k.scope) { const g = enter(k, f); if (g) open.push(g); continue; }
    let chain, at = 0;
    if (k.fn) { chain = f.ar.length ? f.ar.concat(f.pre, [k], f.post) : f.pre.concat([k], f.post); at = f.ar.length + f.pre.length; } else chain = [k];    // aroundEach goes around every beforeEach
    const s = newSeq(chain, at, k, scope);
    const last = groups[groups.length - 1];
    if (k.concurrent && wasConcurrent && last) last.seqs.push(s);
    else groups.push({ seqs: [s], skipTo: groups.length + 1 });
    wasConcurrent = !!k.concurrent;
  }
  if (F.fileEnd) groups.push({ seqs: [newSeq(F.fileEnd, -1, null, F.root)], skipTo: groups.length + 1 });    // the teardowns of the fixtures of the file
  return groups;
};
let preloadRan = false;
const preloadOnce = k => { if (k !== "beforeAll" || preloadRan) return []; preloadRan = true; return preload.beforeAll; };
// the preloads are read again (with --isolate, for a file that has an environment): their hooks are registered anew
T.preloadAgain = () => { for (const k in preload) if (k !== "beforeAll" || preloadRan) preload[k].length = 0; };

// ---- execution
const isFail = r => r.startsWith("fail");
const label = s => { const e = s.entry, n = e ? e.name ?? "(unnamed)" : "(unnamed)"; let o = ""; const p = []; for (let q = s.scope; q && q.parent; q = q.parent) if (q.name !== "") p.unshift(q.name); for (const x of p) o += T.colors ? " \x1b[0m" + x + "\x1b[2m >" : " " + x + " >"; return o + (T.colors ? "\x1b[0m\x1b[1m " + n + "\x1b[0m" : " " + n); };
const status = { pass: ["(pass)", "<r><green>\u2713<r>"], fail: ["(fail)", "<r><red>\u2717<r>"], skip: ["(skip)", "<r><yellow>\u00bb<r>"], todo: ["(todo)", "<r><magenta>\u270e<r>"] };
const report = (s, ms) => { reportTo(s, ms); if (T.mark) raw(T.mark); };    // T.mark: see js/testjobs.js
const reportTo = (s, ms) => {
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
  else if (r.startsWith("fail-timeout") && T.gha()) printRaw("::error title=error: Test \"" + (e?.name ?? "(unnamed)") + "\" timed out after " + (e?.timeout) + "ms::\n");
  line = pretty(status[basic][T.colors ? 1 : 0]) + label(s);
  if (s.attempt > 1 && basic !== "skip" && basic !== "todo") line += pretty(" <d>(attempt " + s.attempt + ")<r>");
  if (s.run > 1) line += pretty(" <d>(run " + s.run + ")<r>");
  if (basic === "pass" || basic === "fail") line += elapsed(ms);
  line += "\n";
  const t = (e ?? s.chain[0]).timeout;
  if (r === "fail-failing-passed") line += pretty("  <d>^<r> <red>this test is marked as failing but it passed.<r> <d>Remove `.failing` if tested behavior now works<r>\n");
  else if (r === "fail-fails-passed") line += pretty("  <d>^<r> <red>this test is marked as failing but it passed.<r> <d>Remove `.fails` if tested behavior now works<r>\n");
  else if (r === "fail-todo-passed") line += pretty("  <d>^<r> <red>this test is marked as todo but passes.<r> <d>Remove `.todo` if tested behavior now works<r>\n");
  else if (r === "fail-timeout") line += pretty("  <d>^<r> <red>this test timed out after " + t + "ms.<r>\n");
  else if (r === "fail-hook-timeout") line += pretty("  <d>^<r> <red>a beforeEach/afterEach hook timed out for this test.<r>\n");
  else if (r === "fail-timeout-done") line += pretty("  <d>^<r> <red>this test timed out after " + t + "ms, before its done callback was called.<r> <d>If a done callback was not intended, remove the last parameter from the test callback function<r>\n");
  else if (r === "fail-hook-timeout-done") line += pretty("  <d>^<r> <red>a beforeEach/afterEach hook timed out before its done callback was called.<r> <d>If a done callback was not intended, remove the last parameter from the hook callback function<r>\n");
  T.beforePrint();
  raw(line);
  if (basic !== "pass") T.repeat[basic].push(line);
  if (basic === "fail" && o.bail && sum.fail >= o.bail) { T.bailed(); }
};
const printRaw = s => { T.beforePrint(); raw(s); };
// The run stops here; the afterAll of the preloads still runs. T.halt is set from now on and nothing else starts.
T.bailed = () => {
  if (T.halt) return T.halt;
  const last = () => { T.flushOut(); if (T.lastDot) { raw("\n"); T.lastDot = false; } T.ran?.(); err("\nBailed out after " + T.opt.bail + " failure" + (T.opt.bail === 1 ? "" : "s") + "<r>\n"); if (T.junit) T.junit.write(); for (const f of T.atRunEnd) try { f(); } catch {} N.exit(1); };
  if (!preload.afterAll.length) last();
  return T.halt = T.preloadAfterAll().then(last, last);
};
const never = () => new Promise(() => {});

// The processes a test has started and not seen end are ended when the test runs out of time. Not in a
// concurrent group: there nobody knows whose they are.
// s.before: the processes that ran already when the test began.
N.spawnLimit = t => { const s = T.cur; if (!s || !s.single || !s.deadline || !F || F.phase !== "execution") return t; const left = Math.max(1, Math.ceil(s.deadline - N.mono())); if (t > 0 && t <= left) return t; s.cut = true; return left; };
const killDangling = s => {
  let n = s.cut ? 1 : 0;
  s.cut = false;
  if (s.before !== undefined) n += N.sys.endChildren(s.before);
  if (n > 0) { T.beforePrint(); err("<d>killed " + n + " dangling process" + (n !== 1 ? "es" : "") + "<r>\n"); }
};
const resolved = Promise.resolve();
// one callback of a sequence: "ok", "fail" or "timeout"
// Bun calls every callback from a task of the loop, not from a job of a promise: what the callback gives to
// process.nextTick() then runs before its microtasks. Here the call is made from a tick, which has the same order.
const runEntry = (s, e, single) => new Promise(resolve => { N.ticks.push({ f: () => { runEntryNow(s, e, single).then(resolve); }, a: [], ctx: undefined }); });
const runEntryNow = (s, e, single) => new Promise(resolve => {
  let over = false, timer, returned = false, doneCalled = false, doneError, settled = false;
  const end = (how, x) => {
    if (over) return;
    over = true;
    // a callback that held the thread past its time has run out of time all the same
    if (how === "ok" && s.deadline && N.mono() > s.deadline) { how = "timeout"; if (single) killDangling(s); }
    // the engine stopped a callback that never gave the thread back: that is the timeout of the test, not an error of it
    if (how === "fail" && single && s.deadline && N.cls(x) === 3 && x.message === "timed out after " + (e.timeout + 50) + "ms" && N.mono() > s.deadline) { how = "timeout"; killDangling(s); }
    if (timer !== undefined) T.real.clearTimeout(timer);
    if (single) N.within();
    s.fail = null;
    if (how !== "ok" && s.pending > 0 && T.matchersEnd) T.matchersEnd(s);    // matchers that still wait reject: js/expect.js
    if (X !== null && s.ctx !== undefined) {
      if (how === "timeout") X.timedOut(s);
      else if (how === "fail" && X.caught(s, x)) { resolve(how); return; }    // the context has it; after skip() nothing is told
    }
    if (how === "fail" && e.kind === "test" && s.entry === e && (e.mode === "failing" || e.mode === "todo")) { s.threw = true; if (e.mode === "todo") printError(x); resolve("threw"); return; }
    if (how === "fail" && !(s.entry && s.entry.mode === "fails")) printError(x);    // a test that is to fail does not tell how
    resolve(how);
  };
  s.fail = x => end("fail", x);
  s.now = e;
  T.vitestEntry = e.vitest === true;    // stays until the next entry starts, as is_running_vitest_entry
  s.doneCalled = false;
  const ms = e.timeout;
  s.deadline = ms > 0 && ms < 2 ** 31 ? N.mono() + ms : 0;
  if (s.deadline) timer = T.real.setTimeout(() => { if (single) killDangling(s); if (e.around !== undefined) { if (s.ctx !== undefined) X.timedOut(s); end("fail", X.aroundTimeout(e)); } else end("timeout"); }, ms);
  // what process.nextTick() holds runs before the callback counts as over
  // and so does the rest of the function that called done()
  // and so do the matchers that wait for a promise and were not awaited: T.matcherDone() wakes
  const finish2 = () => { if (!over && single && s.pending > 0) { s.wake = finish2; return; } if (!over && N.ticks.some(t => t.f.ends !== true)) { N.ticks.push({ f: finish2, a: [], ctx: undefined }); return; } if (!over) { s.doneCalled = true; N.unheard(); } if (over) return; if (doneError !== undefined) end("fail", doneError.e); else end("ok"); };
  finish2.ends = true;    // tests of a concurrent group that end together do not wait for each other
  const finish = () => { if (!over) resolved.then(finish2); };
  const args = e.args ? e.args.slice() : [];
  if (e.kind === "test" && e.whole) args.length = 0, args.push(e.args[0]);
  if (e.done) args.push(function done(x) {
    if (doneCalled) return;
    doneCalled = true;
    s.doneCalled = true;    // what is thrown after done() is no longer of this test
    if (arguments.length > 0 && x !== undefined && x !== null) doneError = { e: x };
    if (returned && settled) finish();
  });
  else if (e.vitest && s.vargs !== undefined) { for (const a of s.vargs) args.push(a); s.vargs = undefined; }    // the context, or what a hook of a suite gets: X.enter() left it
  const was = T.cur, ctx = N.context(s.vact !== undefined ? s.vact.v : e.ctx);    // s.vact: inside runTest() or runSuite() of an around hook
  s.vact = undefined;
  const fn = e.around !== undefined && e.down !== true ? X.aroundSetUp(s, e, args) : e.fn;
  T.cur = s;
  let r;
  try {
    r = single && ms > 0 ? N.within(fn, ms + 50, ...args) : fn.apply(undefined, args);
  } catch (x) {
    N.context(ctx);
    if (!single) T.cur = was;
    T.sync = true;    // thrown, not rejected: a value without a stack is shown at its throw
    end("fail", x);
    T.sync = false;
    return;
  }
  N.context(ctx);
  if (!single) T.cur = was;
  returned = true;
  // A thenable that is no promise is followed as `await` would follow it, its `then` read once. A callback that takes
  // `done` ends through it: then() of what it also returns is not called.
  if (r !== null && (typeof r === "object" || typeof r === "function") && !(r instanceof Promise)) {
    if (e.done) r = undefined;
    else {
      let then;
      try { then = r.then; } catch (x) { end("fail", x); return; }
      if (typeof then === "function") { const t = r; r = new Promise((ok, no) => { resolved.then(() => { try { then.call(t, ok, no); } catch (x) { no(x); } }); }); }
    }
  }
  if (isThenable(r)) {
    r.then(v => { settled = true; if (e.vitest && typeof v === "function" && !over) X.adopt(s, e, v); if (!e.done || doneCalled) finish(); }, x => {
      // done(error) came first and the promise rejects as well: both are told
      if (!over && doneError !== undefined && !(s.entry === e && (e.mode === "failing" || e.mode === "todo")) && !(s.entry && s.entry.mode === "fails")) printError(doneError.e);
      // one turn later, as a callback that returns: in a concurrent group the results come in the order of the tests
      if (single) end("fail", x); else resolved.then(() => end("fail", x));
    });
  } else {
    settled = true;
    if (e.vitest && typeof r === "function") X.adopt(s, e, r);    // a function that Vitest's beforeEach or beforeAll returns is a teardown
    if (!e.done || doneCalled) finish();
  }
});
const checkAssertions = s => {
  if (s.assertions === null) return;
  const bad = s.assertions < 0 ? s.expects === 0 : s.expects !== s.assertions;
  if (bad && !isFail(s.result) && s.result !== "skip") s.result = s.assertions < 0 ? "fail-has-assertions" : "fail-assertions";
  else if (!bad) s.assertions = null;
};
const runSeq = async (g, s, single) => {
  const e = s.entry;
  s.single = single;
  if (e) {
    if (e.label) { s.result = "label"; report(s, 0); return; }
    if (e.mode === "skip") { s.result = "skip"; report(s, 0); return; }
    if (e.mode === "todo" && (!T.opt.todo || !e.fn)) { s.result = "todo"; report(s, 0); return; }
  }
  for (;;) {
    s.attempt++;
    s.result = "pending"; s.expects = 0; s.assertions = null; s.deferred = []; s.extra = []; s.pending = 0; s.late = false; s.failures = undefined; s.threw = false;    // s.ctx, the context of Vitest, stays for the retries and the repeats
    s.start = N.mono();
    if (single) s.before = N.sys.children();
    if (e) for (const f of T.atTestStart) f(s);
    const chain = s.chain = s.base.slice();    // hooks that a test adds belong to this attempt
    let i = 0;
    while (i < chain.length) {
      const c = chain[i];
      s.i = i;
      if (c.fn === undefined && c !== e) { i++; continue; }    // a teardown of Vitest that nothing has filled
      // X.enter(): the context and the fixtures of an entry of Vitest's flavour; what fails there fails as the entry would
      let how = X !== null ? X.enter(s, c, single) : "ok";
      if (how !== "ok") how = await how;
      const own = how === "ok";
      if (own) how = await runEntry(s, c, single);
      if (i === s.at && e && own) {
        if (s.pending > 0 && how === "ok") await waitMatchers(s);
        checkAssertions(s);
      }
      if (how === "ok") { i++; continue; }
      if (how === "threw") { i = s.at + 1; continue; }
      if (how === "timeout") s.result = i === s.at && e && own ? (c.done ? "fail-timeout-done" : "fail-timeout") : !e ? "fail-timeout" : c.done ? "fail-hook-timeout-done" : "fail-hook-timeout";
      else if (s.result === "pending") s.result = "fail";    // not after skip() of the context
      if (c.alone) i++; else if (i <= s.at && c.around === undefined) i = s.at + 1; else break;    // nothing inside an aroundEach that fails runs
    }
    // what was put off: teardowns, fixtures, onTestFinished, onTestFailed, then the rest of the aroundEach hooks; of a kind the last comes first
    s.late = true;
    while (s.deferred.length) {
      let k = -1;
      for (let j = s.deferred.length - 1; j >= 0; j--) if (k < 0 || s.deferred[j].when < s.deferred[k].when) k = j;
      const d = s.deferred.splice(k, 1)[0];
      if (d.when === 3 && !(e && e.mode === "failing" ? s.threw : isFail(s.result))) continue;
      let how = X !== null ? X.enter(s, d.e, single) : "ok";
      if (how !== "ok") how = await how;
      if (how === "ok") how = await runEntry(s, d.e, single);
      if (how === "timeout" && !isFail(s.result)) s.result = "fail-hook-timeout";
      else if (how !== "ok" && s.result === "pending") s.result = "fail";
    }
    if (e) {
      if (e.mode === "fails") { if (s.result !== "skip") { checkAssertions(s); s.assertions = null; s.result = isFail(s.result) ? "pass" : "fail-fails-passed"; } }
      else if (e.mode === "failing") { if (s.result === "pending") s.result = s.threw ? "pass" : "fail-failing-passed"; }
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
  s.ctx = undefined;
  if (single) T.cur = null;
  if (!e && isFail(s.result)) g.failed = true;
};
const waitMatchers = s => new Promise(ok => { s.wake = ok; });
T.matcherDone = s => { if (--s.pending <= 0 && s.wake) { const w = s.wake; s.wake = null; w(); } };
const runGroups = async groups => {
  let i = 0;
  while (i < groups.length) {
    const g = groups[i];
    if (F) F.gi = i;    // js/testctx.js asks whether the last group runs
    if (T.halt) await never();
    if (g.seqs.length === 1) await runSeq(g, g.seqs[0], true);
    else {
      const max = T.opt.maxConcurrency === 0 ? g.seqs.length : T.opt.maxConcurrency;
      let next = 0;
      const worker = async () => { while (next < g.seqs.length) { if (T.halt) await never(); const s = g.seqs[next++]; await runSeq(g, s, false); } };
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
  T.beforePrint();
  err("\n<r><d>#<r> <red><b>Unhandled error<r><d> between tests<r>\n<d>-------------------------------<r>\n");
  raw(T.showError(e));
  T.annotate(e);
  err("<r><d>-------------------------------<r>\n\n");
  T.sum.errors++;
  if (T.junit) T.junit.unhandled(F?.path, e);
};
T.caught = e => {
  if (!F) return false;
  const s = T.cur;
  // only a test takes the blame; what escapes while a hook runs is told as an error between the tests
  if (F.phase === "execution" && s && s.fail && s.now === s.entry && s.entry.mode !== "failing" && s.entry.mode !== "fails") { s.fail(e); return true; }    // the failure a failing test expects comes from its own callback, not from a stray error (jest.rs, on_unhandled_rejection)
  if (F.phase === "execution" && !s && F.live.size) { for (const q of F.live) if (q.fail && q.now === q.entry) { q.fail(e); return true; } }
  T.unhandled(e, false);
  return true;
};
{
  const a = N.uncaught, b = N.rejected;
  // the listeners of process are asked first only while a test or a hook of Vitest's flavour runs; what they throw is the runner's
  const first = f => { if (!T.vitestEntry || busy) return false; busy = true; try { return f(); } catch (x) { T.caught(x); return true; } finally { busy = false; } };
  let busy = false;
  // an error of the runner itself while it tells another one is told too, and the run goes on
  const taken = e => { try { return T.caught(e); } catch (x) { T.sum.errors++; try { raw("error: " + String(x?.stack ?? x) + "\n"); } catch { raw("error: an error that can not be shown\n"); } return true; } };
  N.uncaught = e => { if (N.graphError?.(e, "uncaughtException") || first(() => a(e))) return true; T.sync = true; try { return taken(e); } finally { T.sync = false; } };
  N.rejected = (e, p) => N.graphError?.(e, "unhandledRejection") || first(() => b(e, p)) || taken(e);
}

// The loop has nothing left to wait for and the run is not over: something waits for what can never come.
// A test that runs alone fails and the run goes on; a describe, a hook or a concurrent group ends its file.
// True when the run can go on.
N.testIdle = () => {
  const f = F;
  if (!f || T.halt) return false;
  const stuck = what => { const x = new Error(what + " never settled in " + JSON.stringify(f.path) + "\nnote: the event loop is empty, so nothing can settle it anymore"); x.stack = "Error: " + x.message; return x; };
  if (f.phase === "collection" && f.giveUp) { const g = f.giveUp; f.giveUp = null; T.unhandled(stuck("A describe() callback"), true); g(); return true; }
  if (f.phase !== "execution") return false;
  const s = T.cur;
  if (s && s.single && s.fail && s.now === s.entry) { s.fail(stuck("A test or hook with no timeout")); return true; }
  if (!f.giveUp) return false;
  const g = f.giveUp;
  f.giveUp = null;
  T.unhandled(stuck("A test or hook with no timeout"), false);
  g();
  return true;
};

// a file that has been read: collect, order, run
T.runFile = async () => {
  const f = F;
  await collect();
  f.phase = "execution";
  f.active = f.root;
  const groups = f.groups = order();
  await Promise.race([runGroups(groups), new Promise(ok => { f.giveUp = ok; })]);
  f.giveUp = null;
  f.phase = "done";
  T.cur = null;
  for (const g of T.atFileEnd) await g(f);
};
// a file that did not load has no order of its own, and the beforeAll of the preloads still runs before anything else
T.preloadBeforeAll = async () => { for (const h of preloadOnce("beforeAll")) { const s = newSeqFree(h); const how = await runEntry(s, h, true); if (how !== "ok") { s.result = how === "timeout" ? "fail-timeout" : "fail"; report(s, 0); } } };
T.preloadAfterAll = async () => { for (const h of preload.aroundAllDown ? preload.afterAll.concat(preload.aroundAllDown) : preload.afterAll) { if (h.fn === undefined) continue; const s = newSeqFree(h); if (X !== null) X.enterPreload(s); const how = await runEntry(s, h, true); if (how !== "ok") { s.result = how === "timeout" ? "fail-timeout" : "fail"; report(s, 0); } } };
const newSeqFree = h => ({ base: [h], chain: [h], at: -1, i: 0, entry: null, scope: null, result: "pending", attempt: 1, expects: 0, assertions: null, deferred: [], extra: [], pending: 0, name: "", file: "", start: N.mono(), run: 0 });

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
const viNames = ["fn", "spyOn", "mock", "unmock", "doMock", "doUnmock", "module", "restoreAllMocks", "clearAllMocks", "resetAllMocks", "resetModules", "isMockFunction", "mocked", "requireActual", "importActual", "importMock", "hoisted", "stubEnv", "unstubAllEnvs", "stubGlobal", "unstubAllGlobals", "waitFor", "waitUntil", "setConfig", "resetConfig", "dynamicImportSettled", "mockObject", "dontMock", "requireMock",
  "useFakeTimers", "useRealTimers", "isFakeTimers", "setSystemTime", "getRealSystemTime", "getMockedSystemTime", "advanceTimersByTime", "advanceTimersByTimeAsync", "advanceTimersToNextTimer", "advanceTimersToNextTimerAsync", "advanceTimersToNextFrame", "runAllTimers", "runAllTimersAsync", "runOnlyPendingTimers", "runOnlyPendingTimersAsync", "runAllTicks", "runAllImmediates", "clearAllTimers", "getTimerCount", "now", "setTimerTickMode"];
const jest = lazy({}, [...viNames, "setTimeout", "retryTimes", "getSeed", "isEnvironmentTornDown", "setMock", "createMockFromModule", "replaceProperty", "restoreMocks"], "mocks", "jest");
const vi = lazy({}, [...viNames, "setConfig"], "mocks", "vi");
const exports = {
  test, it: test, describe, expect, mock, spyOn, jest, vi,
  beforeAll: hookOf("beforeAll"), afterAll: hookOf("afterAll"), beforeEach: hookOf("beforeEach"), afterEach: hookOf("afterEach"),
  onTestFinished: deferOf("onTestFinished", 2),    // onTestFailed is only of "vitest": js/testctx.js
  aroundEach: N.named("aroundEach", function (fn, opt) { return T.ctx().hook("aroundEach", false).apply(this, arguments); }),
  aroundAll: N.named("aroundAll", function (fn, opt) { return T.ctx().hook("aroundAll", false).apply(this, arguments); }),
  setDefaultTimeout(ms) { T.opt.timeout = ms; },
  setSystemTime: function setSystemTime(v) { return T.part("faketimers").setSystemTime(v); },
  xit: test.skip, xtest: test.skip, xdescribe: describe.skip,
  expectTypeOf: function expectTypeOf(v) { return T.part("expect").expectTypeOf.apply(this, arguments); },
};
T.exports = exports;
// what js/testctx.js takes of the runner
T.core = { CFG, make, putTest, addDescribe, hookOf, newHooks, preload, runEntry, isFail, inherited, modeOf, fullName, phaseError, inCI, fmtName, isThenable, test, describe, file: () => F };
// The names that stand for themselves in the files of `bun test` (Jest::GLOBALS of parser.rs). They are no properties of
// globalThis, unless the option globals = "vitest" asks for that (js/testctx.js). In a file that imports a test module a
// name that globalThis had before the file was loaded is left to globalThis.
const SHARED = ["test", "it", "describe", "expect", "expectTypeOf", "beforeAll", "beforeEach", "afterEach", "afterAll", "vi", "onTestFinished", "aroundEach", "aroundAll"];
const OF_BUN = ["jest", "xit", "xtest", "xdescribe"], OF_VITEST = ["suite", "vitest", "onTestFailed", "assertType"];
T.globalsOfVitest = [...SHARED, ...OF_VITEST];
let taken = "";    // the names that globalThis had when the file was begun, each between commas
T.ownGlobals = () => { taken = ","; for (const k of [...SHARED, ...OF_BUN, ...OF_VITEST]) if (Object.hasOwn(G, k)) taken += k + ","; };
const nameSets = new Map();
N.testNames = path => {
  let text = "";
  try { text = N.readText(path) ?? ""; } catch {}
  const vitest = T.opt.globals === "vitest" || F !== null && F.vitest === true || namesVitest(path);
  const own = /vitest|bun:test|@jest\/globals/.test(text) && TESTING.test(text) ? taken : "";
  const key = (vitest ? "v" : "b") + own;
  let o = nameSets.get(key);
  if (o === undefined) {
    nameSets.set(key, o = Object.create(null));
    const from = vitest ? T.ctx().module : exports;
    for (const k of vitest ? T.globalsOfVitest : [...SHARED, ...OF_BUN]) if (!own.includes("," + k + ",")) o[k] = from[k];
  }
  return o;
};
return exports;
