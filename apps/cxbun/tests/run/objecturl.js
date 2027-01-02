// URL.createObjectURL: made, fetched, read by resolveObjectURL, imported, dropped
const { resolveObjectURL } = require("buffer");
(async () => {
  const b = new Blob(["hello"], { type: "text/plain" }), u = URL.createObjectURL(b);
  console.log(/^blob:[0-9a-f-]{36}$/.test(u), u !== URL.createObjectURL(b), new URL(u).protocol);
  const r = await fetch(u);
  console.log(r.status, r.headers.get("content-type"), await r.text());
  const c = resolveObjectURL(u);
  console.log(c instanceof Blob, c.size, c.type, await c.text(), resolveObjectURL("blob:no"), resolveObjectURL("x"));
  const f = URL.createObjectURL(new File(["export default 6 * 7; export const t = typeof 1;"], "m.js", { type: "text/javascript" }));
  const m = await import(f);
  console.log(m.default, m.t);
  console.log(URL.revokeObjectURL(u), resolveObjectURL(u), URL.revokeObjectURL("blob:no"));
  await fetch(u).then(() => console.log("still there"), e => console.log(e instanceof Error));
  for (const v of [undefined, null, {}, "a", 5]) try { URL.createObjectURL(v); console.log("taken"); } catch (e) { console.log(e.name, e.message); }
})();
