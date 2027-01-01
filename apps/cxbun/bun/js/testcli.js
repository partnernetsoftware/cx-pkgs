// The command `bun test`: its options, the search for test files (cli/test/Scanner.rs of Bun), the files one after another
// in this process, and the summary (cli/test_command.rs). N.testMain(arguments after `test`, preloads) gives the exit code.
const T = N.T, fs = N.builtin("fs"), P = N.builtin("path");
const err = T.err, raw = T.raw;
const fail = m => { err("<r><red>error<r><d>:<r> " + m + "\n"); N.exit(1); };
const quote = s => JSON.stringify(s);

// ---- options
const flags = { "--only": "only", "--todo": "todo", "--isolate": "isolate", "--concurrent": "concurrent", "--randomize": "randomize", "--update-snapshots": "update", "-u": "update", "--pass-with-no-tests": "passWithNoTests", "--coverage": "coverage", "--dots": "dots", "--only-failures": "onlyFailures", "--watch": "watch", "--hot": "hot", "--aot": "aot", "--smol": "smol", "--no-clear-screen": "noClear", "--update-timings": "updateTimings", "--react-compiler": "reactCompiler", "--no-install": "noInstall", "--no-macros": "noMacros", "--no-env-file": "noEnvFile", "--preserve-symlinks": "preserveSymlinks", "--bun": "bun", "-b": "bun", "--silent": "silent", "--no-deprecation": "x", "--no-warnings": "x", "--expose-gc": "x" };
const values = { "-t": "filter", "--test-name-pattern": "filter", "--timeout": "timeout", "--rerun-each": "rerun", "--retry": "retry", "--reporter": "reporter", "--reporter-outfile": "reporterOutfile", "--max-concurrency": "maxConcurrency", "--seed": "seed", "--preload": "preload", "-r": "preload", "--require": "preload", "--import": "preload", "--coverage-reporter": "coverageReporter", "--coverage-dir": "coverageDir", "--shard": "shard", "--path-ignore-patterns": "ignore", "--files-from": "filesFrom", "--environment": "environment", "--globals": "globals", "--cwd": "cwd", "--env-file": "envFile", "--define": "define", "-d": "define", "--conditions": "conditions", "--tsconfig-override": "tsconfig", "--loader": "loader", "-l": "loader", "--parallel-delay": "parallelDelay", "--timings": "timings", "--config": "config", "-c": "config", "--dns-result-order": "x", "--user-agent": "x", "--title": "x", "--unhandled-rejections": "x", "--max-http-header-size": "x", "--port": "x", "--jsx-runtime": "x", "--jsx-import-source": "x", "--jsx-factory": "x", "--jsx-fragment": "x", "--target": "x", "--sourcemap": "x", "--outdir": "x", "--inspect": "x", "--inspect-wait": "x", "--inspect-brk": "x", "--extension-order": "x", "--main-fields": "x", "--install": "x", "--elide-lines": "x" };
const optional = { "--bail": "bail", "--parallel": "parallel", "--changed": "changed", "--coverage": "coverage", "--isolate": "isolate", "--react-compiler": "reactCompiler" };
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
  if (t.pathIgnorePatterns !== undefined && !o.ignore) { const l = list("pathIgnorePatterns", t.pathIgnorePatterns, false); if (l.length) o.ignore = l; }
};

// ---- the search
const ends = [".test", "_test", ".spec", "_spec"];
const scripts = new Set([".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs", ".mts", ".cts"]);
const isScript = name => scripts.has(P.extname(name));
const isTestName = name => { const e = P.extname(name); if (!scripts.has(e)) return false; const b = name.slice(0, name.length - e.length); return ends.some(s => b.endsWith(s)); };
const scan = (root, filters, ignore, cwd) => {
  const found = [], dirs = [root];
  let searched = 0;
  const ignored = abs => { if (!ignore.length) return false; const rel = P.relative(cwd, abs); return ignore.some(g => g.match(rel) || g.text.includes("**") && g.match(rel + "/")); };
  try { if (!fs.statSync(root).isDirectory()) return null; } catch { return null; }
  while (dirs.length) {
    const dir = dirs.shift();
    let list;
    try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    list.sort((a, b) => { const x = a.name.toLowerCase(), y = b.name.toLowerCase(); return x < y ? -1 : x > y ? 1 : 0; });
    for (const e of list) {
      const abs = dir + (dir.endsWith("/") ? "" : "/") + e.name;
      let isDir = e.isDirectory(), isFile = e.isFile();
      if (e.isSymbolicLink()) { try { const s = fs.statSync(abs); isDir = s.isDirectory(); isFile = s.isFile(); } catch { continue; } }
      if (isDir) {
        if (e.name[0] === "." || e.name === "node_modules") continue;
        if (ignored(abs)) continue;
        searched++;
        dirs.push(abs);
      } else if (isFile) {
        if (!isTestName(e.name)) continue;
        searched++;
        if (filters.length && !filters.some(f => abs.includes(f))) continue;
        if (ignored(abs)) continue;
        found.push(abs);
      }
    }
  }
  return { found, searched };
};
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
  const fileOf = path => { const name = P.relative(cwd, path).split(P.sep).join("/"); if (!cur || cur.name !== name) { cur = { name, suites: new Map(), list: [], tests: 0, failures: 0, skipped: 0, time: 0, assertions: 0 }; files.push(cur); } return cur; };
  const j = {
    add(s, basic, ms) {
      const f = fileOf(s.file), scopes = [];
      for (let q = s.scope; q && q.parent; q = q.parent) scopes.unshift(q.name);
      f.list.push({ scopes, name: s.entry ? s.entry.name ?? "(unnamed)" : "(unnamed)", basic, ms, assertions: s.expects, result: s.result, failures: s.failures ?? [], line: s.entry?.line ?? 0 });
    },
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
        else if (c.failures.length) for (const e of c.failures) { const m = e !== null && typeof e === "object" && "message" in e ? String(e.message) : String(e), n = e !== null && typeof e === "object" && e.name ? String(e.name) : "Error"; t += pad + "  <failure message=\"" + xml(m.split("\n")[0]) + "\" type=\"" + xml(n) + "\">" + xml(T.showError(e).replace(/\x1b\[[0-9;]*m/g, "")) + "</failure>\n"; }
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
  if (o.cwd) { try { G.process.chdir(o.cwd); } catch { fail("Could not change directory to \"" + o.cwd + "\""); } }
  const cwd = G.process.cwd();
  o.preload.unshift(...pre);
  bunfig(o, cwd);
  opt.agent = e.AGENT !== undefined ? e.AGENT === "1" : e.CLAUDECODE === "1" || e.CLAUDECODE === "true" || e.REPL_ID === "1" || e.REPL_ID === "true";
  T.colors = e.FORCE_COLOR !== undefined ? e.FORCE_COLOR !== "0" && e.FORCE_COLOR !== "false" : e.NO_COLOR === undefined || e.NO_COLOR === "" ? !!G.process.stderr.isTTY : false;
  opt.ci = T.inCI();
  if (o.timeout !== undefined) opt.timeout = number("timeout", o.timeout, 0);
  if (o.filter !== undefined) { try { opt.filter = new RegExp(o.filter); } catch { fail("--test-name-pattern is not a valid regular expression"); } }
  if (o.bail !== undefined) { opt.bail = o.bail === true ? 1 : Number(o.bail); if (!Number.isInteger(opt.bail) || opt.bail < 1) fail("--bail expects a number: '" + o.bail + "'"); }
  if (o.rerun !== undefined) { opt.rerun = Number(o.rerun); if (!Number.isInteger(opt.rerun) || opt.rerun < 0) fail("--rerun-each expects a number: '" + o.rerun + "'"); if (opt.rerun === 0) opt.rerun = 1; }
  if (o.retry !== undefined) { opt.retry = Number(o.retry); if (!Number.isInteger(opt.retry) || opt.retry < 0) fail("--retry expects a number: '" + o.retry + "'"); }
  if (o.maxConcurrency !== undefined) { opt.maxConcurrency = Number(o.maxConcurrency); if (!Number.isInteger(opt.maxConcurrency) || opt.maxConcurrency < 0) fail("--max-concurrency expects a number: '" + o.maxConcurrency + "'"); }
  if (o.retry && o.rerun && opt.rerun > 1) fail("--retry cannot be used with --rerun-each");
  opt.only = !!o.only; opt.todo = !!o.todo; opt.concurrent = !!o.concurrent; opt.update = !!o.update; opt.passWithNoTests = !!o.passWithNoTests; opt.isolate = !!o.isolate;
  opt.dots = !!o.dots || o.reporter === "dots"; opt.onlyFailures = !!o.onlyFailures;
  if (opt.update && opt.ci && false) opt.update = false;
  if (o.seed !== undefined) { opt.seed = Number(o.seed); if (!Number.isInteger(opt.seed) || opt.seed < 0 || opt.seed > 4294967295) fail("Invalid seed value: " + o.seed); opt.randomize = true; }
  if (o.randomize) { opt.randomize = true; if (o.seed === undefined) opt.seed = Math.floor(Math.random() * 4294967296); }
  if (o.reporter !== undefined && o.reporter !== "junit" && o.reporter !== "dots") fail("unsupported reporter format '" + o.reporter + "'. Available options: 'junit' (for XML test results), 'dots'");
  if (o.reporter === "junit") { if (!o.reporterOutfile) fail("--reporter=junit requires --reporter-outfile [file] to specify where to save the XML report"); T.junit = junit(P.resolve(cwd, o.reporterOutfile), cwd); }
  if (e.NODE_ENV === undefined) e.NODE_ENV = "test";
  if (e.TZ === undefined) e.TZ = "Etc/UTC";
  const ignore = (o.ignore ?? []).map(p => { const g = new G.Bun.Glob(p); return { text: p, match: s => g.match(s) }; });
  if (o.concurrentGlob) opt.concurrentGlob = o.concurrentGlob.map(p => new G.Bun.Glob(p));

  N.write(1, T.colors && G.process.stdout.isTTY ? "\x1b[0m\x1b[1mbun test \x1b[0m\x1b[2mv" + N.version + " (" + N.revision.slice(0, 9) + ")\x1b[0m\n" : "bun test v" + N.version + " (" + N.revision.slice(0, 9) + ")\n");

  // the files
  let files = [], searched = 0;
  const pos = o.positionals;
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
  if (pos.some(looksLikePath)) {
    for (const a of pos) {
      let abs = P.resolve(cwd, a);
      let st = null;
      try { st = fs.statSync(abs); } catch {}
      // a path that was written on Windows
      if (!st && a.includes("\\")) { const other = P.resolve(cwd, a.replaceAll("\\", "/")); try { st = fs.statSync(other); abs = other; } catch {} }
      if (st && st.isFile()) { if (isScript(abs) && !ignore.some(g => g.match(P.relative(cwd, abs)))) files.push(fs.realpathSync(abs)); searched++; }
      else if (st && st.isDirectory()) { const r = scan(abs, [], ignore, cwd); files.push(...r.found); searched += r.searched; }
      else {
        // without its ending: ./a for ./a.test.ts
        let hit = false;
        if (!st) for (const x of scripts) { try { if (fs.statSync(abs + x).isFile()) { files.push(abs + x); hit = true; break; } } catch {} }
        if (!hit && pos.length === 1) { err("Test filter <b>" + quote(a) + "<r> had no matches" + (opt.agent ? " in --cwd=" + quote(cwd) : "") + "\n"); N.exit(1); }
      }
    }
  } else {
    const root = o.root ? P.resolve(cwd, o.root) : cwd;
    const r = scan(root, pos, ignore, cwd);
    if (!r) { err("<red>error<r><d>:<r> the test root directory " + quote(o.root ? root : cwd) + " does not exist" + (opt.agent ? " in --cwd=" + quote(cwd) : "") + "\n"); N.exit(1); }
    files = r.found; searched = r.searched;
  }
  files = [...new Set(files)];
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
  if (opt.randomize && files.length > 1) { T.random = T.part("testmore").prng(opt.seed); for (let i = files.length - 1; i > 0; i--) { const j = T.random.below(i + 1); [files[i], files[j]] = [files[j], files[i]]; } }
  if (opt.randomize) { T.random ??= T.part("testmore").prng(opt.seed); T.shuffle = a => { for (let i = 0; i < a.length - 1; i++) { const j = i + T.random.below(a.length - i); [a[i], a[j]] = [a[j], a[i]]; } }; }

  let none = false;
  if (!files.length && !quiet) {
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
    // preloads
    T.preloading = true;
    for (const p of o.preload) {
      let path;
      try { path = N.resolve(cwd, p); } catch { err("<r><red>error<r><d>:<r> preload not found " + quote(p) + "\n"); N.exit(1); }
      try { N.mods.import(path); } catch (x) { raw(T.showError(x)); N.exit(1); }
    }
    T.preloading = false;
    for (const file of files) {
      T.sum.files++;
      for (let k = 0; k < opt.rerun; k++) {
        const rel = P.relative(cwd, file).split(P.sep).join("/");
        T.flushOut();
        // with dots, --only-failures or an agent that reads, the heading waits until the file has something to say
        T.heading = T.pretty("<r>\n" + rel + ":" + (opt.rerun > 1 ? " <d>(run #" + (k + 1) + ")<r>\n" : "\n"));
        if (!opt.dots && !opt.onlyFailures && !opt.agent) T.beforePrint();
        const f = T.begin(file);
        f.concurrentFile = !!opt.concurrentGlob && opt.concurrentGlob.some(g => g.match(rel) || g.match(file));
        N.main = file;
        if (k > 0 || opt.isolate) N.mods.drop(file);
        let loaded = true;
        try { N.mods.import(file); } catch (x) { loaded = false; T.unhandled(x, false); T.sum.fail++; f.phase = "done"; if (opt.bail && T.sum.fail >= opt.bail) T.bailed(); }
        if (loaded) await T.runFile();
        if (opt.isolate) T.part("testmore").isolate?.();
      }
    }
    await T.preloadAfterAll();
    for (const f of T.atRunEnd) await f();
    summary(o, T.sum.files, t0);
  }
  T.flushOut();
  if (T.junit) T.junit.write();
  const s = T.sum;
  const noTests = !opt.passWithNoTests && (none || T.filterOutAll);
  return noTests || s.fail > 0 || s.errors > 0 || T.snapFailed ? 1 : 0;
};
return {};
