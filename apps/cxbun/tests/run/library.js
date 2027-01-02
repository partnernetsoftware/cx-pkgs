const p = (...a) => console.log(a.map(x => typeof x === "string" ? x : JSON.stringify(x)).join(" "));
p("abcabc".replaceAll("b", "$&$&"), "a1b2".replace(/(\w)(\d)/g, "$2$1"), "x".padStart(3, "ab"), " a ".trim() + "|", "abc".at(-1), "a-b".split("-", 1), "aXb".split(/(X)/));
p([..."a1b22".matchAll(/[a-z](\d+)/g)].map(m => m[1]), "aaa".lastIndexOf("a"), /^[\w.]+@\w+\.\w+$/.test("a.b@c.de"), /(a+)+$/.test("aaaab"), /(?<=\$)\d+/.exec("cost $42")[0], /(?<!a)b/.exec("abcb").index, /\bfoo\b/i.test("a FOO b"), /a{2,3}?/.exec("aaaa")[0], /(\w)\1/.exec("hello")[0]);
p([5, 1, 4].toSorted(), [1, 2, 3].with(1, 9), [1, 2, 3, 4].findLast(x => x % 2), [[1, 2], [3]].flatMap(x => x), Object.groupBy([1, 2, 3], x => x % 2 ? "odd" : "even"), [1, 2, 3].reduceRight((a, b) => a + "-" + b), Array.of(7).fill(3), [1, 2, 3, 4, 5].copyWithin(0, 3));
p(Object.fromEntries(new Map([["a", 1]])), Object.getOwnPropertyDescriptor({ get a() { return 1; } }, "a").get.name, Object.is(-0, 0), structuredLike({ a: [1] }));
function structuredLike(x) { return JSON.parse(JSON.stringify(x)); }
p(JSON.stringify({ a: [1, { b: 2 }], c: undefined, d: () => 1, e: null, f: NaN, g: "\u2028\n\"" }, null, 2), JSON.stringify([undefined]), JSON.stringify({ a: 1, b: 2 }, ["b"]), JSON.parse("[1,2,{\"a\":null}]", (k, v) => typeof v === "number" ? v + 1 : v));
for (const t of ["{", "[1,]", "{\"a\" 1}", "01", "\"\\x\"", "tru"]) try { JSON.parse(t); } catch (e) { p(e.name); }
p((1e21).toString(), (123.456).toFixed(1), (0.000001234).toString(), (1e-10).toFixed(3), (1234.5678).toExponential(2), (0.00001).toPrecision(1), (123456).toPrecision(2), (-7.5).toString(2), (255).toString(36), 0.1 * 3, 5e-324, 1.7976931348623157e308, 123456789012345680000, (2.5).toFixed(0), (8.345).toFixed(2), (1.45).toFixed(1));
p(Math.max(), Math.min(1, NaN), Math.hypot(3, 4), Math.sign(-3), Math.round(-0.5), Math.round(2.5), Math.trunc(-4.7), Math.clz32(1), Math.imul(0xffffffff, 5), Math.cbrt(27), Math.log2(8), Math.fround(5.5));
p(parseInt("0x1f"), parseInt("z", 36), parseFloat("3.14abc"), Number("  12  "), Number("1_0"), +[], +{}, +"", [] + {}, [1] == 1, null == undefined, null >= 0, "b" > "a", "10" < "9", 10 < "9");
const d = new Date(Date.UTC(2024, 1, 29, 12, 34, 56, 789));
p(d.toISOString(), d.getUTCDay(), new Date("2024-02-29T12:34:56.789+02:00").toISOString(), new Date(NaN).getTime(), d.toUTCString(), Date.parse("Thu, 01 Jan 1970 00:00:10 GMT"), new Date(8.64e15 + 1).getTime());
d.setUTCMonth(0); d.setUTCDate(31); p(d.toISOString());
const s = new Set([1, 2, 3]), t = new Set([2, 3, 4]); p([...s.union(t)], [...s.intersection(t)], [...s.difference(t)], [...s.symmetricDifference(t)]);
const order = []; const m = new Map([[1, 1], [2, 2]]); for (const [k] of m) { order.push(k); if (k === 1) { m.delete(2); m.set(3, 3); } } p(order);
p([1, 2, 3, 4].values().filter(x => x % 2).map(x => x * 10).toArray(), [...Array(3).keys()], Iterator.from([1, 2]).take(1).toArray());
class Temp { static #n = 0; static next() { return ++Temp.#n; } } p(Temp.next(), Temp.next());
class L extends Array { sum() { return this.reduce((a, b) => a + b, 0); } } const l = new L(); l.push(1, 2, 3); p(l.sum(), l.length, l instanceof Array, Array.isArray(l));
class E1 extends Error { constructor(m) { super(m); this.name = "E1"; } } try { throw new E1("x"); } catch (e) { p(String(e), e instanceof E1, e instanceof Error, Object.keys(e)); }
p(new Function("a", "b", "return a*b")(3, 4));
const log = []; setTimeout(() => log.push("t2"), 2); setTimeout(() => log.push("t0"), 0); setImmediate(() => log.push("i")); queueMicrotask(() => log.push("m")); await new Promise(r => setTimeout(r, 15)); p(log);
const r = await Promise.allSettled([1, Promise.reject(new Error("n")), new Promise(k => setTimeout(k, 1, "late"))]); p(r.map(x => x.status + ":" + (x.value ?? x.reason.message)));
p(await Promise.race([new Promise(k => setTimeout(k, 9, "slow")), new Promise(k => setTimeout(k, 1, "fast"))]), await Promise.any([Promise.reject(1), 2]));
