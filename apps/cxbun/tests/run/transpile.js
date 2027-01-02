// Bun.Transpiler: the changes, the exports and imports it finds, and its errors
const show = f => { try { console.log(f()); } catch (e) { console.log(e?.name, e?.message); } };
const t = new Bun.Transpiler({ loader: "tsx" }), plain = new Bun.Transpiler();
show(() => t.transformSync(`import { a, type B } from "x"; import C from "c"; export const q: B = a as B; enum E { A, B = 5, C } console.log(E.C);`));
show(() => plain.transformSync("const x = 1 + 2; if (false) { gone() } export default () => x;"));
show(() => t.scan(`import { a } from "x"; import "./side"; export const q = a, r = 1; export default class {} ; const z = require("z"); import("dyn");`));
show(() => plain.scanImports(`import a from "a"; export * from "b"; a; require("c"); await import("d")`));
show(() => new Bun.Transpiler({ loader: "js", define: { "process.env.NODE_ENV": '"production"' } }).transformSync(`if (process.env.NODE_ENV === "production") yes(); else no();`));
show(() => new Bun.Transpiler({ loader: "ts", exports: { eliminate: ["gone"] } }).transformSync(`export const gone = 1; export const kept = 2;`));
show(() => new Bun.Transpiler({ loader: "js", deadCodeElimination: false }).transformSync("if (false) { kept() }"));
show(() => new Bun.Transpiler({ loader: "js", minifyWhitespace: true }).transformSync("const a = 1;\nconsole.log( a , 2 );"));
show(() => t.transformSync("class A { constructor(private x: number, public y = 2) {} }"));
show(() => new Bun.Transpiler({ loader: "wat" }));
console.log(await t.transform("let v: number = 1 as any; console.log(v!);", "ts"));
await t.transform("let = = 1").catch(e => console.log(e.name));
