// The command `bun test`: its options, the search for test files (cli/test/Scanner.rs of Bun), the files one after another
// in this process, and the summary (cli/test_command.rs). N.testMain(arguments after `test`, preloads) gives the exit code.
const T = N.T, fs = N.builtin("fs"), P = N.builtin("path");
const err = T.err, raw = T.raw;
const fail = m => { err("<r><red>error<r><d>:<r> " + m + "\n"); N.exit(1); };
const quote = s => JSON.stringify(s);

// ---- options
const flags = { "--only": "only", "--todo": "todo", "--isolate": "isolate", "--concurrent": "concurrent", "--randomize": "randomize", "--update-snapshots": "update", "-u": "update", "--pass-with-no-tests": "passWithNoTests", "--coverage": "coverage", "--dots": "dots", "--only-failures": "onlyFailures", "--watch": "watch", "--hot": "hot", "--aot": "aot", "--smol": "smol", "--no-clear-screen": "noClear", "--update-timings": "updateTimings", "--react-compiler": "reactCompiler", "--no-install": "noInstall", "--no-macros": "noMacros", "--no-env-file": "noEnvFile", "--preserve-symlinks": "preserveSymlinks", "--bun": "bun", "-b": "bun", "--silent": "silent", "--no-deprecation": "x", "--no-warnings": "x", "--expose-gc": "x" };
const values = { "-t": "filter", "--test-name-pattern": "filter", "--timeout": "timeout", "--rerun-each": "rerun", "--retry": "retry", "--reporter": "reporter", "--reporter-outfile": "reporterOutfile", "--max-concurrency": "maxConcurrency", "--seed": "seed", "--preload": "preload", "-r": "preload", "--require": "preload", "--import": "preload", "--coverage-reporter": "coverageReporter", "--coverage-dir": "coverageDir", "--shard": "shard", "--path-ignore-patterns": "ignore", "--files-from": "filesFrom", "--environment": "environment","--cwd": "cwd", "--env-file": "envFile", "--define": "define", "-d": "define", "--conditions": "conditions", "--tsconfig-override": "tsconfig", "--loader": "loader", "-l": "loader", "--parallel-delay": "parallelDelay", "--timings": "timings", "--config": "config", "-c": "config", "--dns-result-order": "x", "--user-agent": "x", "--title": "x", "--unhandled-rejections": "x", "--max-http-header-size": "x", "--port": "x", "--jsx-runtime": "x", "--jsx-import-source": "x", "--jsx-factory": "x", "--jsx-fragment": "x", "--target": "x", "--sourcemap": "x", "--outdir": "x", "--inspect": "x", "--inspect-wait": "x", "--inspect-brk": "x", "--extension-order": "x", "--main-fields": "x", "--install": "x", "--elide-lines": "x" };
const optional = { "--bail": "bail", "--parallel": "parallel", "--changed": "changed", "--coverage": "coverage", "--isolate": "isolate", "--react-compiler": "reactCompiler", "--globals": "globals" };
const envNames = ["node", "jsdom", "happy-dom"];
const many = new Set(["preload", "ignore", "coverageReporter", "define", "conditions", "envFile", "timings", "filesFrom"]);
const number = (name, v, least) => { const n = Number(v); if (v === "" || !Number.isInteger(n) || n < least) fail("Invalid " + name + ": \"" + v + "\""); return n; };
const parse = args => {
  const o = { positionals: [], preload: [] }, put = (k, v) => { if (many.has(k)) (o[k] ??= []).push(v); else o[k] = v; };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--") { o.positionals.push(...args.slice(i + 1)); break; }
    if (a[0] !== "-" || a === "-") { o.positionals.push(a); continue; }
    const eq = a.startsWith("--") ? a.indexOf("=") : -1, name = eq < 0 ? a : a.slice(0, eq);
    if (eq >= 0 && name in optional) { put(optional[name], a.slice(eq + 1)); continue; }
    if (name in values) {
      if (eq >= 0) put(values[name], a.slice(eq + 1));
      else { if (i + 1 >= args.length) { raw("error: The argument '" + a + "' requires a value but none was supplied.\n"); N.exit(1); } put(values[name], args[++i]); }
      continue;
    }
    if (name === "--no-isolate") { o.isolate = false; continue; }
    if (name in optional && !(name in flags)) { put(optional[name], true); continue; }
    if (name in flags) { o[flags[name]] = true; continue; }
    if (a.startsWith("-t") && a.length > 2) { o.filter = a.slice(2); continue; }
    o.unknown = a;
  }
  return o;
};

// ---- bunfig.toml: [test]
const bunfig = (o, cwd) => {
  const file = o.config ? P.resolve(cwd, o.config) : P.join(cwd, "bunfig.toml");
  let text;
  try { text = fs.readFileSync(file, "utf8"); } catch { if (o.config) fail("Failed to read config file: " + quote(o.config)); return; }
  let j;
  try { j = G.Bun.TOML.parse(text); } catch (e) { raw(T.showError(e)); N.exit(1); }
  const t = j.test;
  if (t === null || typeof t !== "object") return;
  const dir = P.dirname(file);
  // The parser of TOML gives values without their places, so the place of a bad value is looked up
  // in the text: the first line that sets the key.
  const bad = (key, m) => {
    const lines = text.split("\n");
    let at = -1, col = 0;
    for (let i = 0; i < lines.length && at < 0; i++) { const q = new RegExp("^\\s*\"?" + key + "\"?\\s*=\\s*").exec(lines[i]); if (q) { at = i; col = q[0].length; } }
    if (at >= 0) { const no = String(at + 1); err("<r><b>" + no + " | <r>"); raw(lines[at].replace(/\r$/, "") + "\n" + " ".repeat(no.length + 3 + col)); err("<red><b>^<r>\n"); }
    err("<r><red>error<r><d>:<r> <b>" + m + "<r>\n" + (at >= 0 ? "<d>    at <r><cyan>" + file + "<r><d>:<r><yellow>" + (at + 1) + "<r><d>:<r><yellow>" + (col + 1) + "<r>\n" : ""));
    err("\n<r><red>Invalid Bunfig<r>: failed to load bunfig\n");
    N.exit(1);
  };
  const kind = v => v === null ? "null" : Array.isArray(v) ? "array" : typeof v === "bigint" ? "number" : typeof v;
  const want = (key, v, type) => { if (kind(v) !== type) bad(key, "expected " + type + " but received " + kind(v)); return v; };
  const list = (key, v, empty) => {
    if (typeof v === "string") { if (empty && v === "") bad(key, key + " cannot be an empty string"); return [v]; }
    if (!Array.isArray(v)) bad(key, key + " must be a string or array of strings");
    if (empty && v.length === 0) bad(key, key + " array cannot be empty");
    for (const x of v) { if (typeof x !== "string") bad(key, key + " array must contain only strings"); if (empty && x === "") bad(key, key + " patterns cannot be empty strings"); }
    return v;
  };
  if (typeof t.root === "string" && o.root === undefined) o.root = t.root;
  if (t.preload !== undefined && t.preload !== null) {
    if (typeof t.preload !== "string" && !Array.isArray(t.preload)) bad("preload", "Expected preload to be an array");
    const p = [].concat(t.preload);
    for (const x of p) want("preload", x, "string");
    o.preload.unshift(...p.filter(x => x !== "").map(x => x[0] === "." ? P.resolve(dir, x) : x));
  }
  if (t.coverage !== undefined) { want("coverage", t.coverage, "boolean"); if (o.coverage === undefined) o.coverage = t.coverage; }
  if (t.onlyFailures !== undefined) { want("onlyFailures", t.onlyFailures, "boolean"); if (o.onlyFailures === undefined) o.onlyFailures = t.onlyFailures; }
  if (t.reporter !== undefined) {
    want("reporter", t.reporter, "object");
    if (t.reporter.junit !== undefined) { want("junit", t.reporter.junit, "string"); if (t.reporter.junit !== "" && !o.reporter) { o.reporter = "junit"; o.reporterOutfile ??= P.resolve(dir, t.reporter.junit); } }
    const dots = t.reporter.dots ?? t.reporter.dot;
    if (dots !== undefined) { want(t.reporter.dots !== undefined ? "dots" : "dot", dots, "boolean"); if (dots) o.dots = true; }
  }
  o.resets = {};
  for (const k of ["restoreMocks", "mockReset", "clearMocks", "unstubEnvs", "unstubGlobals"]) if (t[k] !== undefined) o.resets[k] = want(k, t[k], "boolean");
  if (t.randomize !== undefined) { want("randomize", t.randomize, "boolean"); if (o.randomize === undefined && t.randomize) o.randomize = true; }
  if (t.seed !== undefined) { want("seed", t.seed, "number"); if (!(t.randomize ?? o.randomize)) bad("seed", "\"seed\" can only be used when \"randomize\" is true"); if (o.seed === undefined) o.seed = String(Math.trunc(Number(t.seed))); }
  if (t.rerunEach !== undefined) { want("rerunEach", t.rerunEach, "number"); if (o.rerun === undefined) { o.rerun = String(Math.trunc(Number(t.rerunEach))); o.rerunFromConfig = true; } }
  if (t.retry !== undefined) { want("retry", t.retry, "number"); if (t.rerunEach) bad("retry", "\"retry\" cannot be used with \"rerunEach\""); if (o.retry === undefined) o.retry = String(Math.trunc(Number(t.retry))); }
  if (t.concurrentTestGlob !== undefined) o.concurrentGlob = list("concurrentTestGlob", t.concurrentTestGlob, true);
  // what the command line says wins
  if (t.environment !== undefined) { const v = want("environment", t.environment, "string"); if (!envNames.includes(v)) bad("environment", "expected \"environment\" to be \"node\", \"jsdom\" or \"happy-dom\" but received \"" + v + "\""); o.environment ??= v; }
  if (t.globals !== undefined && typeof t.globals !== "boolean") { const v = want("globals", t.globals, "string"); if (v !== "bun" && v !== "vitest") bad("globals", "expected \"globals\" to be \"bun\" or \"vitest\" but received \"" + v + "\""); o.globals ??= v; }
  if (t.pathIgnorePatterns !== undefined && !o.ignore) { const l = list("pathIgnorePatterns", t.pathIgnorePatterns, false); if (l.length) o.ignore = l; }
};

// ---- the search
// The scanner is the part testscan.
const looksLikePath = a => a.startsWith("./") || a.startsWith("../") || a.startsWith("/") || a.startsWith(".\\") || a.startsWith("..\\") || /^[A-Za-z]:[\\/]/.test(a);

// ---- the summary
const plural = (n, s = "s") => n === 1 ? "" : s;
const ran = t0 => { const s = T.sum, n = s.pass + s.fail + s.skip + s.todo, files = s.files; err("Ran " + n + " test" + plural(n) + " across " + files + " file" + plural(files) + ". <d>[" + (N.mono() - t0).toFixed(2) + "ms]<r>\n"); };
const summary = (given, files, t0) => {
  const s = T.sum, snap = T.snap, o = { agent: T.opt.agent, dots: T.opt.dots, onlyFailures: T.opt.onlyFailures, randomize: T.opt.randomize, seed: T.opt.seed, filter: given.filter };
  const all = T.filterOutAll = s.label > 0 && s.pass + s.fail + s.skip + s.todo === 0 && s.errors === 0;
  if (s.pass > 20 && !o.agent && !o.dots && !o.onlyFailures) {
    if (s.skip > 0) { err("\n<r><d>" + s.skip + " tests skipped:<r>\n"); raw(T.repeat.skip.join("")); }
    if (s.todo > 0) { if (s.skip > 0) raw("\n"); err("\n<r><d>" + s.todo + " tests todo:<r>\n"); raw(T.repeat.todo.join("")); }
    if (s.fail > 0) { if (s.skip > 0 || s.todo > 0) raw("\n"); err("\n<r><d>" + s.fail + " tests failed:<r>\n"); raw(T.repeat.fail.join("")); }
  }
  raw("\n");
  const ms = "[" + (N.mono() - t0).toFixed(2) + "ms]";
  if (!all) {
    const ind = o.dots ? "" : " ";
    if (o.dots) raw("\n");
    if (o.randomize || s.shuffled > 0) err(ind + "<r>--seed=" + o.seed + "<r>\n");
    err((s.pass > 0 ? "<r><green>" : "") + ind + s.pass + " pass<r>\n");
    if (s.skip > 0) err(ind + "<r><yellow>" + s.skip + " skip<r>\n");
    else if (s.label > 0) err(ind + "<r><d>" + s.label + " filtered out<r>\n");
    if (s.todo > 0) err(ind + "<r><magenta>" + s.todo + " todo<r>\n");
    err((s.fail > 0 ? "<r><red>" : "<r><d>") + ind + s.fail + " fail<r>\n");
    if (s.errors > 0) err(ind + "<r><red>" + s.errors + " error" + (s.errors > 1 ? "s" : "") + "<r>\n");
    let calls = T.expects > 0;
    if (snap.total > 0) {
      if (calls && snap.added === 0 && snap.failed === 0) { calls = false; err(ind + snap.total + " snapshots, " + T.expects + " expect() calls"); }
      else {
        let first = true;
        err("<d>snapshots:<r> ");
        if (snap.passed > 0) { err("<d>" + snap.passed + " passed<r>"); first = false; }
        if (snap.added > 0) { err(first ? "<b>+" + snap.added + " added<r>" : "<b>, " + snap.added + " added<r>"); first = false; }
        if (snap.failed > 0) err(first ? "<red>" + snap.failed + " failed<r>" : ", <red>" + snap.failed + " failed<r>");
      }
      raw("\n");
    }
    if (calls) raw(ind + T.expects + " expect() calls\n");
    ran(t0);
  } else {
    err("<red>error<r><d>:<r> regex <b>" + quote(o.filter) + "<r> matched 0 tests. Searched " + files + " file" + plural(files) + " (skipping " + s.label + " test" + plural(s.label) + ") <d>" + ms + "<r>\n");
  }
};

// ---- junit
const xml = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&apos;" })[c]).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "");
const junit = (outfile, cwd) => {
  const files = [];    // {name, cases: [], tests, failures, skipped, time, assertions}
  let cur = null;
  const told = e => e !== null && typeof e === "object" && e.told === true ? e : { told: true, message: (e !== null && typeof e === "object" && "message" in e ? String(e.message) : String(e)).split("\n")[0], type: e !== null && typeof e === "object" && e.name ? String(e.name) : "Error", text: T.showError(e).replace(/\x1b\[[0-9;]*m/g, "") };
  const fileOf = path => { const name = P.relative(cwd, path).split(P.sep).join("/"); if (!cur || cur.name !== name) { cur = { name, suites: new Map(), list: [], tests: 0, failures: 0, skipped: 0, time: 0, assertions: 0 }; files.push(cur); } return cur; };
  const j = {
    add(s, basic, ms) {
      const f = fileOf(s.file), scopes = [];
      for (let q = s.scope; q && q.parent; q = q.parent) scopes.unshift(q.name);
      f.list.push({ scopes, name: s.entry ? s.entry.name ?? "(unnamed)" : "(unnamed)", basic, ms, assertions: s.expects, result: s.result, failures: s.failures ?? [], line: s.entry?.line ?? 0 });
    },
    // the cases as another program of this run can take them (js/testjobs.js)
    dump() { for (const f of files) for (const c of f.list) c.failures = c.failures.map(told); return files.map(f => ({ name: f.name, list: f.list })); },
    take(l) { for (const f of l) { fileOf(P.join(cwd, f.name)).list.push(...f.list); } },
    unfinished(path, name, message, ms) { fileOf(path).list.push({ scopes: [], name, basic: "fail", ms, assertions: 0, result: "fail", failures: [{ told: true, message, type: "", text: message }], line: 0 }); },
    unhandled(path, e) { if (!path) return; fileOf(path).list.push({ scopes: [], name: "(unhandled error)", basic: "fail", ms: 0, assertions: 0, result: "fail", failures: [e], line: 0 }); },
    write() {
      let out = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n", tt = 0, tf = 0, ts = 0, ta = 0, time = 0, body = "";
      const one = (c, file, pad) => {
        const sec = (c.ms / 1000).toFixed(6).replace(/\.?0+$/, "") || "0";
        let t = pad + "<testcase name=\"" + xml(c.name) + "\" classname=\"" + xml(c.scopes.join(" &gt; ") === "" ? "" : c.scopes.join(" > ")) + "\" time=\"" + sec + "\" file=\"" + xml(file) + "\"" + (c.line ? " line=\"" + c.line + "\"" : "") + " assertions=\"" + c.assertions + "\"";
        if (c.basic === "pass") return t + " />\n";
        t += ">\n";
        if (c.basic === "skip") t += pad + "  <skipped />\n";
        else if (c.basic === "todo") t += pad + "  <skipped message=\"TODO\" />\n";
        else if (c.failures.length) for (const x of c.failures) { const e = told(x); t += pad + "  <failure message=\"" + xml(e.message) + "\" type=\"" + xml(e.type) + "\">" + xml(e.text) + "</failure>\n"; }
        else t += pad + "  <failure type=\"AssertionError\" />\n";
        return t + pad + "</testcase>\n";
      };
      for (const f of files) {
        // suites nest as the describes do
        const root = { name: f.name, kids: new Map(), cases: [], tests: 0, failures: 0, skipped: 0, time: 0, assertions: 0 };
        for (const c of f.list) {
          let at = root;
          const path = [root];
          for (const n of c.scopes) { let k = at.kids.get(n); if (!k) { k = { name: n, kids: new Map(), cases: [], tests: 0, failures: 0, skipped: 0, time: 0, assertions: 0 }; at.kids.set(n, k); at.cases.push(k); } at = k; path.push(k); }
          at.cases.push(c);
          for (const q of path) { q.tests++; if (c.basic === "fail") q.failures++; if (c.basic === "skip" || c.basic === "todo") q.skipped++; q.time += c.ms; q.assertions += c.assertions; }
        }
        const suite = (s, pad) => {
          let t = pad + "<testsuite name=\"" + xml(s.name) + "\" file=\"" + xml(f.name) + "\" tests=\"" + s.tests + "\" assertions=\"" + s.assertions + "\" failures=\"" + s.failures + "\" skipped=\"" + s.skipped + "\" time=\"" + ((s.time / 1000).toFixed(6).replace(/\.?0+$/, "") || "0") + "\" hostname=\"" + xml(N.builtin("os").hostname()) + "\">\n";
          for (const c of s.cases) t += c.kids ? suite(c, pad + "  ") : one(c, f.name, pad + "  ");
          return t + pad + "</testsuite>\n";
        };
        body += suite(root, "  ");
        tt += root.tests; tf += root.failures; ts += root.skipped; ta += root.assertions; time += root.time;
      }
      out += "<testsuites name=\"bun test\" tests=\"" + tt + "\" assertions=\"" + ta + "\" failures=\"" + tf + "\" skipped=\"" + ts + "\" time=\"" + ((time / 1000).toFixed(6).replace(/\.?0+$/, "") || "0") + "\">\n" + body + "</testsuites>\n";
      try { fs.mkdirSync(P.dirname(outfile), { recursive: true }); } catch {}
      fs.writeFileSync(outfile, out);
    },
  };
  return j;
};

// ---- the run
N.testMain = async (args, pre) => {
  const t0 = N.mono();
  const e = G.process.env;
  T.ran = () => ran(t0);
  const o = parse(args), opt = T.opt;
  // one file of a run with --isolate or --parallel: this program was started for it alone
  const task = G.process.env.CXBUN_TEST_JOB === undefined ? undefined : T.part("testjobs").task(), home = G.process.cwd();
  if (o.environment !== undefined && !envNames.includes(o.environment)) fail("--environment expects 'node', 'jsdom' or 'happy-dom', received " + quote(o.environment));
  // --globals of Vitest is a boolean, and the globals are always defined here
  if (o.globals === true || o.globals === "" || o.globals === "true" || o.globals === "false") o.globals = undefined;
  else if (o.globals !== undefined && o.globals !== "bun" && o.globals !== "vitest") fail("--globals expects 'bun' or 'vitest', received " + quote(o.globals));
  if (o.cwd) { try { G.process.chdir(o.cwd); } catch { fail("Could not change directory to \"" + o.cwd + "\""); } }
  const cwd = G.process.cwd();
  o.preload.unshift(...pre);
  bunfig(o, cwd);
  opt.globals = o.globals ?? "bun";    // "vitest": the globals are those of "vitest" in every file
  if (opt.globals === "vitest") T.ctx().begin(null, true);    // and in the preloads
  opt.agent = e.AGENT !== undefined ? e.AGENT === "1" : e.CLAUDECODE === "1" || e.CLAUDECODE === "true" || e.REPL_ID === "1" || e.REPL_ID === "true";
  T.colors = e.FORCE_COLOR !== undefined ? e.FORCE_COLOR !== "0" && e.FORCE_COLOR !== "false" : e.NO_COLOR === undefined || e.NO_COLOR === "" ? !!G.process.stderr.isTTY : false;
  opt.ci = T.inCI();
  if (N.sys.noOrphans) N.sys.noOrphans();    // a runner that is told to end takes the programs it started with it
  if (o.timeout !== undefined) { if (!/^\+?\d+$/.test(o.timeout)) fail("Invalid --timeout: \"" + o.timeout + "\". Must be a non-negative integer (milliseconds)"); opt.timeout = Number(o.timeout); }
  if (o.filter !== undefined) { try { opt.filter = new RegExp(o.filter); } catch { fail("--test-name-pattern is not a valid regular expression"); } }
  if (o.bail !== undefined) { opt.bail = o.bail === true ? 1 : Number(o.bail); if (opt.bail === 0) fail("--bail expects a number greater than 0"); if (!Number.isInteger(opt.bail) || opt.bail < 1) fail("--bail expects a number: '" + o.bail + "'"); }
  if (o.rerun !== undefined) { opt.rerun = Number(o.rerun); if (!Number.isInteger(opt.rerun) || opt.rerun < 0) fail("--rerun-each expects a number: '" + o.rerun + "'"); if (opt.rerun === 0) opt.rerun = 1; }
  if (o.retry !== undefined) { opt.retry = Number(o.retry); if (!Number.isInteger(opt.retry) || opt.retry < 0) fail("--retry expects a number: '" + o.retry + "'"); }
  if (o.maxConcurrency !== undefined) { opt.maxConcurrency = Number(o.maxConcurrency); if (!Number.isInteger(opt.maxConcurrency) || opt.maxConcurrency < 0) fail("Invalid --max-concurrency: \"" + o.maxConcurrency + "\". Must be a non-negative integer"); }
  if (o.retry && o.rerun && opt.rerun > 1) fail("--retry cannot be used with --rerun-each");
  opt.only = !!o.only; opt.todo = !!o.todo; opt.concurrent = !!o.concurrent; opt.update = !!o.update; opt.passWithNoTests = !!o.passWithNoTests; opt.isolate = !!o.isolate;
  opt.dots = !!o.dots || o.reporter === "dots"; opt.onlyFailures = !!o.onlyFailures;
  if (opt.update && opt.ci && false) opt.update = false;
  if (o.seed !== undefined) { opt.seed = Number(o.seed); if (!Number.isInteger(opt.seed) || opt.seed < 0 || opt.seed > 4294967295) fail("Invalid --seed: " + o.seed + ". Must be a non-negative integer"); opt.randomize = true; }
  if (o.randomize) { opt.randomize = true; if (o.seed === undefined) opt.seed = Math.floor(Math.random() * 4294967296); }
  if (o.reporter !== undefined && o.reporter !== "junit" && o.reporter !== "dots") fail("unsupported reporter format '" + o.reporter + "'. Available options: 'junit' (for XML test results), 'dots'");
  if (o.reporter === "junit") { if (!o.reporterOutfile) fail("--reporter=junit requires --reporter-outfile [file] to specify where to save the XML report"); T.junit = junit(P.resolve(cwd, o.reporterOutfile), cwd); }
  if (e.NODE_ENV === undefined) e.NODE_ENV = "test";
  if (e.TZ === undefined) e.TZ = "Etc/UTC";
  const ignore = (o.ignore ?? []).map(p => { const g = new G.Bun.Glob(p); return { text: p, match: s => g.match(s) }; });
  if (o.concurrentGlob) opt.concurrentGlob = o.concurrentGlob.map(p => new G.Bun.Glob(p));

  // --parallel is at least one program for each file, each on its own; the value is how many run at a time
  let jobs = 0;
  if (o.parallel !== undefined) {
    jobs = o.parallel === true ? N.builtin("os").availableParallelism() : Number(o.parallel);
    if (!/^\d+$/.test(o.parallel === true ? "1" : o.parallel) || jobs < 1) fail("--parallel expects a positive integer: '" + o.parallel + "'");
  }
  if (!task) N.write(1, T.colors && G.process.stdout.isTTY ? "\x1b[0m\x1b[1mbun test \x1b[0m\x1b[2mv" + N.version + " (" + N.revision.slice(0, 9) + ")\x1b[0m" + (jobs > 0 ? " \x1b[1;2m" + jobs + "\u00d7 PARALLEL\x1b[0m" : "") + "\n" : "bun test v" + N.version + " (" + N.revision.slice(0, 9) + ")" + (jobs > 0 ? " " + jobs + "x PARALLEL" : "") + "\n");

  // the files
  let files = [], searched = 0;
  const pos = task ? [] : o.positionals;
  if (task) o.filesFrom = o.shard = o.changed = undefined;
  if (o.filesFrom) {
    // every line is a path, never a filter; the lines join the paths of the command line
    const typed = pos.length;
    for (const list of o.filesFrom) {
      let t, n = 0;
      try { t = fs.readFileSync(P.resolve(cwd, list), "utf8"); } catch (x) { err("<r><red>error<r>: failed to read --files-from file <b>" + list + "<r>: " + (x && x.code ? x.code : "ENOENT") + "\n"); N.exit(1); }
      for (const l of t.split("\n")) { const s = l.replace(/^[ \t\r]+|[ \t\r]+$/g, ""); if (s !== "") { pos.push(looksLikePath(s) ? s : "./" + s); n++; } }
      if (n === 0) { err("<r><red>error<r>: --files-from file <b>" + list + "<r> lists no test files\n"); N.exit(1); }
    }
    const filter = pos.slice(0, typed).find(a => !looksLikePath(a));
    if (filter !== undefined) { err("<r><red>error<r>: <b>" + filter + "<r> is a filter, and --files-from can't be combined with filters. To pass the file or folder of that name, write <b>./" + filter + "<r>\n"); N.exit(1); }
  }
  const scans = T.part("testscan"), scanner = scans.make(cwd, ignore);
  if (task) scanner.take = () => [task.file];
  else if (pos.some(looksLikePath)) {
    // one of the arguments is a path, so all of them are paths and none is a filter; one of several that is not found is no error
    for (const a of pos) if (!scanner.scan(a) && pos.length === 1) { err("Test filter <b>" + quote(a) + "<r> had no matches" + (opt.agent ? " in --cwd=" + quote(cwd) : "") + "\n"); N.exit(1); }
  } else {
    // the arguments are filters, and the root is searched
    scanner.filters = pos;
    if (!scanner.scan(o.root ? o.root : cwd)) {
      let dir = cwd;
      if (o.root) { dir = P.resolve(cwd, o.root); if (o.root.endsWith(P.sep) && !dir.endsWith(P.sep)) dir += P.sep; if (G.Buffer.byteLength(dir) >= scans.MAX) dir = o.root; }
      err("<red>error<r><d>:<r> the test root directory " + quote(dir) + " does not exist" + (opt.agent ? " in --cwd=" + quote(cwd) : "") + "\n"); N.exit(1);
    }
  }
  // a file that was named twice is twice in the list: it is loaded once and counted twice
  files = scanner.take(); searched = scanner.searched;
  let quiet = false;
  if (o.shard !== undefined) {
    const m = /^(\d+)\/(\d+)$/.exec(String(o.shard));
    if (!m) fail("--shard expects <index>/<count>, e.g. --shard=1/3: '" + o.shard + "'");
    const at = +m[1], n = +m[2];
    if (n === 0) fail("--shard count must be greater than 0");
    if (at === 0 || at > n) fail("--shard index must be between 1 and " + n + ": '" + at + "'");
    if (files.length) {
      files.sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
      const all = files.length;
      files = files.filter((f, i) => i % n === at - 1);
      err("<r><d>--shard=" + at + "/" + n + ":<r> running " + files.length + "/" + all + " test file" + plural(all) + "\n");
      if (!files.length) quiet = true;
    }
  }
  const count = Math.min(jobs, files.length), apart = !task && files.length > 0 && (count > 1 || o.isolate === true || o.isolate === "true");
  if (!task) { if (jobs > 0) T.part("testjobs").ids(1); else { G.process.env.VITEST_POOL_ID = G.process.env.VITEST_WORKER_ID = "1"; } }
  if (opt.randomize && files.length > 1) { T.random = T.part("testmore").prng(opt.seed); for (let i = files.length - 1; i > 0; i--) { const j = T.random.below(i + 1); [files[i], files[j]] = [files[j], files[i]]; } }
  if (opt.randomize) { T.random ??= T.part("testmore").prng(opt.seed); T.shuffle = a => { for (let i = 0; i < a.length - 1; i++) { const j = i + T.random.below(a.length - i); [a[i], a[j]] = [a[j], a[i]]; } }; }

  let none = false;
  if (apart) {
    const J = T.part("testjobs"), flags = [...pre.flatMap(p => ["--preload", p]), ...args];
    if (o.randomize && o.seed === undefined) flags.push("--seed=" + opt.seed);
    if (count > 1) await J.parallel(flags, home, files, count, cwd, o.parallelDelay !== undefined ? number("--parallel-delay", o.parallelDelay, 0) : Math.max(0, parseInt(e.BUN_TEST_PARALLEL_SCALE_MS ?? "5", 10) || 0));
    else await J.serial(flags, home, files);
    summary(o, T.sum.files, t0);
  } else if (!files.length && !quiet) {
    none = true;
    if (!pos.length) {
      if (opt.agent) err("<r><red>error<r><d>:<r> 0 test files matching **{.test,.spec,_test_,_spec_}.{js,ts,jsx,tsx} in --cwd=" + quote(cwd) + "\n");
      else err("<yellow>No tests found!<r>\n\nTests need \".test\", \"_test_\", \".spec\" or \"_spec_\" in the filename <d>(ex: \"MyApp.test.ts\")<r>\n");
    } else {
      err("<yellow>The following filters did not match any test files" + (opt.agent ? " in --cwd=" + quote(cwd) : "") + ":<r>\n");
      let like = null;
      for (const f of pos) { raw(" " + f); if (like === null && /\.(ts|tsx|js|jsx)$/.test(f)) like = f; }
      if (searched > 0) err("\n" + searched + " files were searched <d>[" + (N.mono() - t0).toFixed(2) + "ms]<r>");
      err("\n\n<blue>note<r><d>:<r> Tests need \".test\", \"_test_\", \".spec\" or \"_spec_\" in the filename <d>(ex: \"MyApp.test.ts\")<r>\n");
      if (like !== null) err("<blue>note<r><d>:<r> To treat the \"" + like + "\" filter as a path, run \"bun test ./" + like + "\"<r>\n");
    }
    if (!opt.agent) err("\nLearn more about bun test: <magenta>https://bun.com/docs/cli/test<r>");
    raw("\n");
  } else {
    // preloads; `inFile`: they run in the environment of a file, which they fail when they throw
    const preloads = (inFile, again) => {
      T.preloading = true;
      for (const p of o.preload) {
        let path;
        try { path = N.resolve(cwd, p); } catch { err("<r><red>error<r><d>:<r> preload not found " + quote(p) + "\n"); N.exit(1); }
        if (again) N.mods.forget(path);
        try { N.mods.bring(path); } catch (x) { if (inFile) { T.preloading = false; throw x; } raw(T.showError(x)); N.exit(1); }
      }
      T.preloading = false;
    };
    // The environment of a file (js/testenv.js), when the command or bunfig.toml asks for one or the file's text may.
    // Once a file had one, every later file is asked, so that the names of the last window leave globalThis.
    const envFlags = { isolate: !!o.isolate, sharesGlobal: o.isolate === "modules" };
    const envOf = file => {
      if (!T.env && (o.environment ?? "node") === "node" && !(N.mods.text(file) ?? "").includes("-environment")) return null;
      return (T.env ??= T.part("testenv")).ofFile(file, o.environment, envFlags);
    };
    let pending = o.preload.length > 0;    // the preloads have not run yet
    // With --isolate Bun reads the preloads again for every file; here that is done for the files that have an environment.
    const again = pending && !!o.isolate ? () => { T.preloadAgain(); preloads(true, true); } : undefined;
    if (task) { T.part("testjobs").begin(task); opt.isolate = false; }
    for (const found of files) {
      // a file is loaded by its real path: one that was found twice, or through two links, is counted and loaded once
      let file = found;
      if (o.preserveSymlinks) N.mods.keepLinks(true); else try { file = fs.realpathSync(found); } catch {}
      T.sum.files++;
      const ev = envOf(file);
      if (pending && !ev) { pending = false; preloads(false); }
      for (let k = task ? task.run : 0; k < (task ? task.run + 1 : opt.rerun); k++) {
        const rel = P.relative(cwd, file).split(P.sep).join("/");
        T.flushOut();
        // with dots, --only-failures or an agent that reads, the heading waits until the file has something to say
        T.heading = T.pretty("<r>\n" + (T.gha() ? "::group::" : "") + rel + ":" + (opt.rerun > 1 ? " <d>(run #" + (k + 1) + ")<r>\n" : "\n"));
        if (task && task.captured) T.heading = null;    // the other side writes it
        if (!opt.dots && !opt.onlyFailures && !opt.agent) T.beforePrint();
        let noEnv = null;    // why the file has no environment
        if (ev) { N.main = file; try { ev.load(k > (task ? task.run : 0), pending ? () => { pending = false; preloads(true); } : k === 0 ? again : undefined); } catch (x) { noEnv = { x }; } }
        const f = T.begin(file);
        f.concurrentFile = !!opt.concurrentGlob && opt.concurrentGlob.some(g => g.match(rel) || g.match(file));
        N.main = file;
        if (k > 0 || opt.isolate) N.mods.forget(file);
        let loaded = true;
        try {
          if (noEnv) throw noEnv.x;
          N.mods.bring(file);
          // an `await` at the top level that nothing can settle anymore: the loop ran empty while the file was read
          const stuck = N.mods.unsettled();
          if (stuck.length) {
            const name = p => quote(p.startsWith(cwd + P.sep) ? p : p);
            const x = new Error(name(file) + " never finished loading\nnote: the event loop is empty, so nothing can settle it anymore" + stuck.slice(0, 5).map(p => "\nnote: unsettled top-level await in " + name(p)).join("") + (stuck.length > 5 ? "\nnote: and " + (stuck.length - 5) + " more" : ""));
            x.stack = "Error: " + x.message;
            throw x;
          }
        } catch (x) {
          loaded = false;
          T.unhandled(x, false);
          T.sum.fail++;
          f.phase = "done";
          // it has no test to list under "N tests failed:", so the file itself is listed
          if (!opt.dots && !opt.onlyFailures && !opt.agent) T.repeat.fail.push(T.pretty(T.colors ? "<r><red>\u2717<r>" : "(fail)") + " " + rel + "\n");
          await T.preloadBeforeAll();
          // what the file changed before it failed (fake timers, mocks) is undone as at the end of any file
          for (const g of T.atFileEnd) { try { await g(f); } catch {} }
          if (opt.bail && T.sum.fail >= opt.bail) await T.bailed();
        }
        if (loaded) await T.runFile();
        // the afterAll of the preloads belongs to the order of the last file, so it runs at the end of each of its runs
        if (file === files[files.length - 1]) await T.preloadAfterAll();
        // a task that was queued when the last step ended still belongs to this file: an error of it is told here
        await new Promise(ok => T.real.setImmediate(ok));
        await new Promise(ok => T.real.setImmediate(ok));
        if (T.gha() && !(task && task.captured)) { T.flushOut(); T.err("<r>\n::endgroup::\n"); }
        if (ev && k + 1 === opt.rerun) ev.teardown();
        if (opt.isolate) T.part("testmore").isolate?.();
      }
    }
    for (const f of T.atRunEnd) await f();
    if (task) { T.part("testjobs").finish(false); return 0; }
    summary(o, T.sum.files, t0);
  }
  T.flushOut();
  if (T.junit) T.junit.write();
  const s = T.sum;
  const noTests = !opt.passWithNoTests && (none || T.filterOutAll);
  return noTests || s.fail > 0 || s.errors > 0 || T.snapFailed ? 1 : 0;
};
return {};
