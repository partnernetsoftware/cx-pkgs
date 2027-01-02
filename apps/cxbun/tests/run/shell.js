// Bun.$: the shell. Words, variables, pipes, redirects, conditions, the commands that are built in, and what a script answers with.
import { $ } from "bun";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "shell-"));
const show = (name, v) => console.log(name, "=>", typeof v === "string" ? JSON.stringify(v) : JSON.stringify(v));
const sh = new $.Shell().cwd(dir).nothrow();
const run = async (name, p) => { try { const r = await p.quiet(); show(name, { c: r.exitCode, o: r.stdout.toString().replaceAll(dir, "<dir>"), e: r.stderr.toString().replaceAll(dir, "<dir>") }); } catch (e) { show(name, { threw: e.constructor.name, m: String(e.message).replaceAll(dir, "<dir>"), code: e.code, exit: e.exitCode }); } };

// words
await run("echo", sh`echo hello   world`);
await run("quotes", sh`echo "a  b" 'c  d' e\ f`);
await run("value", sh`echo ${"a b"} ${7} ${["x", "y z"]} ${{ raw: "r1 r2" }}`);
await run("escape in value", sh`echo ${"$HOME * ; | > `x` $(y)"}`);
await run("flags of echo", sh`echo -n no newline; echo -e 'a\tb\x41\060'; echo -E 'a\tb'`);
await run("braces", sh`echo a{b,c}d {1,2}{x,y} {a,b{c,d}}`);
show("$.braces", $.braces("a{b,c{d,e}}f"));
show("$.escape", [$.escape("plain"), $.escape("a b"), $.escape('q"$`\\'), $.escape("")]);
await run("tilde", sh`echo ~ ~/x a~`.env({ HOME: "/home/someone", USERPROFILE: "/home/someone" }));

// variables
await run("assign", sh`A=1; B=$A$A; echo $A $B "$B" '$B' \$B`);
await run("local to a command", sh`A=1 sh -c 'echo $A'; echo [$A]`);
await run("export", sh`export E1=one E2=two; sh -c 'echo $E1 $E2'`);
await run("env", sh`echo $FROM_JS $MISSING.`.env({ FROM_JS: "given" }));
await run("substitution", sh`echo $(echo a; echo b) "$(echo 'c  d')" x$(echo -n y)z`);
await run("substitution code", sh`$(exit 3); echo $?`);

// pipes and lists
await run("pipe", sh`echo one two three | tr a-z A-Z | sed s/TWO/2/`);
await run("pipe of builtins", sh`seq 1 5 | sort -r | head -n 2`);
await run("yes | head", sh`yes | head -n 3`);
await run("and or", sh`true && echo t1; false && echo t2; false || echo t3; true || echo t4`);
await run("exit code of a pipe", sh`false | true; echo $?; true | false; echo $?`);
await run("subshell", sh`(cd /; pwd); pwd; (A=in; echo $A); echo [$A]`);
await run("if", sh`if true; then echo yes; else echo no; fi; if false; then echo yes; elif true; then echo elif; fi`);
await run("test", sh`[[ -d . ]] && echo dir; [[ -f . ]] || echo notfile; [[ a == a ]] && echo eq; [[ a != b ]] && echo ne; [[ -z "" ]] && echo empty; [[ -n x ]] && echo full`);
await run("not found", sh`nothing-of-this-name-here a b`);
await run("exit", sh`exit 7`);
await run("exit is not the end", sh`exit 7; echo after`);

// redirects
await run("to a file", sh`echo first > f1.txt; echo second >> f1.txt; cat f1.txt`);
await run("from a file", sh`tr a-z A-Z < f1.txt`);
await run("stderr", sh`sh -c 'echo out; echo err 1>&2' 2> f2.txt; cat f2.txt`);
await run("both", sh`sh -c 'echo out; echo err 1>&2' &> f3.txt; sort f3.txt`);
await run("2>&1", sh`sh -c 'echo err 1>&2' 2>&1 | tr a-z A-Z`);
await run("missing directory", sh`echo x > no/such/dir/f.txt`);
{
  const buf = new Uint8Array(12);
  await sh`echo into it > ${buf}`;
  show("to a buffer", new TextDecoder().decode(buf).replaceAll("\0", "."));
  await run("from a buffer", sh`tr a-z A-Z < ${Buffer.from("from a buffer\n")}`);
  await run("from a Response", sh`tr a-z A-Z < ${new Response("from a response\n")}`);
  await run("from a Blob", sh`tr a-z A-Z < ${new Blob(["from a blob\n"])}`);
  await run("to a file of Bun", sh`echo for the file > ${Bun.file(path.join(dir, "f4.txt"))}; cat f4.txt`);
  await run("to a Blob", sh`echo no > ${new Blob(["x"])}`);
}

// files
await run("mkdir touch ls", sh`mkdir -p d/e d/f; touch d/a.txt d/e/b.txt; ls d | sort; ls -a d/e | sort`);
await run("glob", sh`echo d/*.txt d/*/*.txt; echo d/**/*.txt`);
await run("no match", sh`echo *.nothing`);
await run("mv", sh`mv d/a.txt d/c.txt; mv d/c.txt d/e; ls d/e; mv d/none d/x`);
await run("rm", sh`rm d/e/c.txt; rm d; rm -r d/f; ls d; rm -v d/e/b.txt; rm nope; rm -f nope`);
await run("cd", sh`cd d/e; pwd; cd -; cd nope; cd f1.txt`);
await run("which", sh`which sh echo nothing-of-this-name-here`.env({ PATH: "/bin:/usr/bin" }));
await run("basename dirname", sh`basename /a/b/c.txt; dirname /a/b/c.txt; basename a/; dirname a`);
await run("seq", sh`seq 3; seq 2 4; seq 1 2 7; seq -s , 3; seq 3 1`);
await run("empty operands", sh`ls ""; rm -v ""; mv "" x; mv f1.txt ""`);

// what a script answers with
show("text", await sh`echo text`.text());
show("json", await sh`echo '{"a":[1,2]}'`.json());
{ const l = []; for await (const line of sh`echo a; echo b`.lines()) l.push(line); show("lines", l); }
show("bytes", [...await sh`echo -n hi`.bytes()]);
show("blob", await (await sh`echo blob`.blob()).text());
show("arrayBuffer", (await sh`echo -n abc`.arrayBuffer()).byteLength);
{ const r = await sh`echo out; sh -c 'echo err 1>&2; exit 4'`.quiet(); show("output", [r.exitCode, r.text(), r.stderr.toString(), r.constructor.name, Object.keys(r)]); }
await run("throws", sh`sh -c 'echo before; exit 5'`.throws(true));
try { await $`sh -c 'echo e1 1>&2; exit 2'`.cwd(dir).quiet(); } catch (e) { show("ShellError", [e instanceof $.ShellError, e instanceof Error, e.name, e.message, e.exitCode, e.stderr.toString(), e.text()]); }
await run("nothrow", $`false`.cwd(dir).nothrow());
await run("a directory that is not there", $`pwd`.cwd(path.join(dir, "nope")));
{ const own = new $.Shell(); own.env({ OWN: "mine" }); own.cwd(dir); own.nothrow(); await run("a shell of its own", own`echo $OWN; false`); }
try { $`echo ${{}}`; } catch (e) { show("an object", e.message); }
try { $`echo "open`; } catch (e) { show("syntax", e.message); }
try { $("not a template"); } catch (e) { show("not a template", e.message); }
show("kinds", [typeof $, typeof $.Shell, typeof $.ShellPromise, typeof $.ShellError, sh`true` instanceof Promise, Bun.$ === $]);
fs.rmSync(dir, { recursive: true, force: true });
