const { AsyncLocalStorage } = require("async_hooks");
const s = new AsyncLocalStorage, t = new AsyncLocalStorage;
const log = (...a) => console.log(...a, s.getStore(), t.getStore());
s.run(1, () => { log("run"); setTimeout(() => log("timeout"), 2); setImmediate(() => log("immediate")); process.nextTick(() => log("tick")); queueMicrotask(() => log("micro")); Promise.resolve().then(() => log("then")); (async () => { await 1; log("await"); await null; t.run(2, () => log("inner")); log("await2"); })(); });
log("out");
const p = new Promise(r => setTimeout(r, 1));
s.run(7, () => p.then(() => log("late")));
s.run(8, () => p.finally(() => log("finally")));
(async function () { s.enterWith(9); await 0; log("enter"); })().then(() => log("after"));
async function* g() { for (let i = 0; i < 2; i++) { log("gen"); yield i; } }
s.run(5, async () => { for await (const x of g()) log("x" + x); });
setTimeout(() => { const AIP = Object.getPrototypeOf(Object.getPrototypeOf(async function* () {}).prototype); console.log(typeof AIP[Symbol.asyncIterator], Object.prototype.toString.call(Object.getPrototypeOf(async function* () {}))); }, 9);
