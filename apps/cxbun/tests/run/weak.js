// what WeakRef, WeakMap, WeakSet and FinalizationRegistry let go of, and what they keep
const t = (n, f) => { try { console.log(n, f()); } catch (e) { console.log(n, e.name + ": " + e.message); } };
const gc = async () => { await Bun.sleep(0); Bun.gc(true); await Bun.sleep(1); Bun.gc(true); await Bun.sleep(1); };
const o = {}, F = new FinalizationRegistry(() => {});
t("call", () => WeakRef(o)); t("none", () => new WeakRef()); t("number", () => new WeakRef(1)); t("registered", () => new WeakRef(Symbol.for("x"))); t("symbol", () => new WeakRef(Symbol.iterator).deref()); t("print", () => new WeakRef({}));
t("this", () => WeakRef.prototype.deref.call({})); t("names", () => Object.getOwnPropertyNames(WeakRef.prototype).join() + WeakRef.length + WeakRef.name); t("tag", () => String(new WeakRef({})));
t("call", () => FinalizationRegistry(() => {})); t("none", () => new FinalizationRegistry()); t("print", () => F); t("target", () => F.register(1)); t("same", () => F.register(o, o)); t("token", () => F.register(o, 1, 5));
t("with token", () => F.register(o, 1, o)); t("unregister", () => F.unregister(o)); t("again", () => F.unregister(o)); t("bad", () => F.unregister(1)); t("names", () => Object.getOwnPropertyNames(FinalizationRegistry.prototype).join());
t("map key", () => new WeakMap().set(Symbol.for("q"), 2)); t("set value", () => new WeakSet().add(Symbol.for("q"))); t("symbol key", () => { const s = Symbol("z"); return new WeakMap([[s, 1]]).get(s); });
class R extends WeakRef { more = 1; } t("derived", () => new R(o).deref() === o && new R(o).more);
const few = (l, most) => l.filter(r => r.deref()).length <= most;
// refs: what nobody else has goes, what the program has stays
const kept = [], refs = (() => { const r = []; for (let i = 0; i < 2000; i++) { const v = { i }; if (i % 10 === 0) kept.push(v); r.push(new WeakRef(v)); } return r; })();
await gc();
t("refs", () => [few(refs, 220), kept.every((v, i) => refs[i * 10].deref() === v)]);
// a map: a value that holds its own key, chains both ways, a value only the map holds
const map = new WeakMap(), set = new WeakSet(), first = {}, last = {}, mine = [];
const spies = (() => {
  const r = [];
  for (let i = 0; i < 2000; i++) { const k = { i }, v = { k }; map.set(k, v); set.add(k); r.push(new WeakRef(v)); if (i % 100 === 0) mine.push(k); }
  let k = first; for (let i = 0; i < 3000; i++) { const n = { i }; map.set(k, n); k = n; }
  const l = [last]; for (let i = 0; i < 3000; i++) l.push({ i }); for (let i = 2999; i >= 0; i--) map.set(l[i], l[i + 1]);
  return r;
})();
await gc();
const long = k => { let n = 0; while ((k = map.get(k))) n++; return n; };
t("map", () => [few(spies, 40), mine.every(k => map.get(k).k === k && set.has(k)), long(first), long(last)]);
// one map's value is the key of another
const a = new WeakMap(), b = new WeakMap(), root = {};
(() => { let k = root; for (let i = 0; i < 500; i++) { const x = {}, y = { i }; a.set(k, x); b.set(x, y); k = y; } })();
await gc();
t("two maps", () => { let k = root, n = 0; for (;;) { const x = a.get(k); if (!x) return n; k = b.get(x); n += k.i === n ? 1 : 1e6; } });
// a map that only its own entry holds
const own = (() => { const m = new WeakMap(), k = {}; m.set(k, m); return [new WeakRef(k), new WeakRef(m)]; })(); await gc(); await gc();
t("its own", () => few(own, 1));
// the map is used while entries vanish
const w = new WeakMap(), hold = new Map(); let wrong = 0;
for (let i = 0; i < 20000; i++) { const k = { i }; w.set(k, [i]); if (i % 7 === 0) hold.set(i, k); if (i % 11 === 0) hold.delete(i - 77); if (i % 13 === 0) w.delete(k), hold.delete(i); if (i % 5000 === 0) Bun.gc(true); }
await gc();
for (const [i, k] of hold) if (w.get(k)?.[0] !== i) wrong++;
t("busy", () => [hold.size, wrong]);
// registries
const told = []; let count = 0;
const fr = new FinalizationRegistry(h => { count++; told.push(h.id); }), token = {}, stay = { stay: 1 };
(() => { for (let i = 0; i < 1000; i++) fr.register({ i }, { id: i }); for (let i = 0; i < 100; i++) fr.register({ i }, { id: -1 }, token); fr.register(stay, { id: -2 }); })();
t("unregister", () => fr.unregister(token));
await gc(); await Bun.sleep(20);
t("registry", () => [count > 950, count === new Set(told).size, told.every(i => i >= 0), stay.stay]);
