// Groups of the console, iterators of maps and sets, errors with causes, options of console.dir.
console.group("g\nh");
console.log("a\nb");
console.log({ a: 1, b: "x\ny" });
console.log("s", { a: 1 }, "t\nu");
console.log([{ a: 1 }]);
console.log("");
console.log();
console.group();
console.log("z", [[1]]);
console.groupEnd();
console.info(5);
console.log(Bun.inspect({ a: 1 }));
console.groupEnd();
console.groupEnd();
console.log(new Map([[1, 2]]).entries(), new Map([[1, 2]]).keys(), new Set([1]).values(), new Set().values());
const i = new Set([1, 2]).values();
i.next();
console.log(i);
console.log(i.next());
console.log([new String("a")], [new Number(1), 2], [/a/]);
console.log(new String("%s-%d"), 1, 2, new String("end"));
console.dir({ a: { b: { c: {} } } }, { depth: 1 });
console.dir("text", {});
const r = Proxy.revocable({}, {});
r.revoke();
console.log(r.proxy);
const strip = v => Bun.inspect(v).replace(/\n *\d* *\|[^\n]*|\n *\^/g, "").replace(/at .*/g, "at").replace(/^\d+ \|.*\n/gm, "");
const e = new Error("outer", { cause: 5 });
e.extra = { n: 1 };
console.log(strip(e));
const f = new TypeError("self");
f.code = "E_X";
f.cause = f;
console.log(strip(f));
const g = new Error("one");
g.cause = new RangeError("two");
console.log(strip(g));
console.log(strip(new AggregateError([new Error("p"), 7], "all")));
// What classes give their instances; no frame of a subclass' constructor in a stack.
class K { a = 1; m() {} get g() { return 1; } async z() {} }
class L extends K { b = 2; t() {} get [Symbol.toStringTag]() { return "T"; } }
console.log(new K(), new L(), [new K()]);
for (const depth of [Infinity, 1, 3n, NaN]) console.dir({ 1: { 2: { 3: { 4: { 5: 5 } } } } }, { depth });
class M extends Error { constructor(m) { super(m); } }
class N2 extends M {}
function mk() { return new N2("x"); }
console.log(mk().stack.split("\n").length, mk().stack.includes("new "), mk().stack.includes("at mk"));
