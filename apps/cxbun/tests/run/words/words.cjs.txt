// words with a meaning of their own in some places are names everywhere else, in code that is not strict
const show = (...a) => console.log(...a);
const run = src => { try { return new Function(src)(); } catch (e) { return e.name; } };
var async = 1; { async = 2; } async += 1; async++;
show(async, async in {}, -async, typeof async, [async][0], async ? 1 : 2, async instanceof Object, async < 9, async
  + 1);
async = async () => 1; show(typeof async);
async = (...a) => a.length; show(async(1), async (1, 2), async
(1, 2, 3), async`x`, new (class { constructor(a) { this.a = a; } })(async).a === async);
for (async = 0; async < 3; async++); show(async);
for (async in { q: 1 }); show(async);
var await = 1; { await = 2; } await++; show(await, await + 1, { await }.await, [await, (await)]);
var { await } = { await: 5 }; ({ await } = { await: 6 }); [await] = [7]; show(await);
await: for (;;) { for (;;) break await; }
await = x => x; show(await(8), await (9), (await => await)(10), (function (await) { return await; })(11), (function await() { return 12; })());
for (await of [13]); show(await); for (var await of [14]); show(await);
var yield = 1; { yield = 2; } yield++; show(yield, yield * 2, { yield }.yield);
var { yield = 4 } = {}; show(yield, (yield => yield)(5)); function f(yield) { return yield; } show(f(6));
yield: for (;;) { break yield; }
var let = 1; { let = 2; } let++; show(let, let / 3, { let }.let); let
later = 3; show(later);
for (let = 0; let < 3; let++); for (let in { k: 1 }); show(let);
for (let of = 0; of < 1; of++) show(of); for (let of of [20]) show(of); for (var let of [21]) show(let);
var using = 1; { using = 2; } using++; show(using); for (using = 0; using < 2; using++); for (using of [22]); show(using); for (using in { u: 1 }); show(using);
using
plain = 23; var plain; show(plain);
for (const w of ["of", "get", "set", "accessor", "type", "as", "from", "declare", "module", "namespace", "abstract", "readonly", "target", "meta", "satisfies"])
  show(w, run(`var ${w} = 1; { ${w} = 2; } ${w}++; for (${w} of [${w}]); var { ${w} } = { ${w} }; class K { ${w} = ${w}; static ${w}() { return 5 } } ${w}: for (;;) break ${w}; return [${w}, new K().${w}, K.${w}(), (${w} => ${w})(6)].join()`));
for (const w of ["await", "yield", "let", "async"]) show(w,
  run(`"use strict"; var ${w} = 1; return ${w}`), run(`class ${w} {} return typeof ${w}`), run(`class A { m() { var ${w} = 1; return ${w} } } return new A().m()`),
  run(`async function g() { var ${w} = 1 } return 1`), run(`function* g() { var ${w} = 1 } return 1`), run(`let ${w} = 1; return ${w}`), run(`function g() { "use strict" } var ${w} = 3; return ${w}`));
async function g() { const a = await 1; return a + await (async x => await x)(2); } function* h() { const x = yield 1; yield x + 1; }
{ const i = h(); i.next(); show(i.next(4).value); } g().then(x => show(x));
