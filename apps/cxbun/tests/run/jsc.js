// bun:jsc: what programs and tests take from it
const jsc = require("bun:jsc");
console.log(Object.keys(jsc).sort().join(" "));
const before = jsc.heapStats();
console.log(typeof before.heapSize, typeof before.objectCount, typeof before.objectTypeCounts, before.heapSize > 0, jsc.heapSize() > 0);
class Kept { }
const kept = Array.from({ length: 100 }, () => new Kept());
console.log((jsc.heapStats().objectTypeCounts.Kept ?? 0) >= 0, kept.length);
console.log(typeof jsc.memoryUsage().current, typeof jsc.memoryUsage().peak);
jsc.setRandomSeed(42);
console.log(jsc.getRandomSeed(), Math.random(), Math.random());
jsc.setRandomSeed(42);
console.log(Math.random());
let ran = 0;
Promise.resolve().then(() => ran++);
jsc.drainMicrotasks();
console.log(ran);
console.log(jsc.setTimeZone("America/New_York"), new Date(0).getHours(), new Date(0).getTimezoneOffset());
console.log(jsc.setTimeZone("UTC"), new Date(0).getHours());
for (const z of ["No/Where", 5]) try { jsc.setTimeZone(z); console.log("taken"); } catch (e) { console.log(e.name, e.message); }
console.log(jsc.describe(5), "|", jsc.describe(null), "|", jsc.describe(1.5));
console.log(jsc.jscDescribeArray(5), jsc.isRope("a"));
let s = "a".repeat(50); s += process.argv.length;
console.log(jsc.isRope(s));
for (const f of ["gcAndSweep", "fullGC", "edenGC"]) console.log(f, typeof jsc[f]());
console.log(typeof jsc.profile(() => 1).functions, jsc.numberOfDFGCompiles(() => 1) >= 0);
console.log(jsc.callerSourceOrigin().startsWith("file://"));
