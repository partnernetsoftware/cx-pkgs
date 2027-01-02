const el = (type, props, key = null) => ({ $$typeof: Symbol.for("react.element"), type, key, ref: null, props });
function Foo() {} class Bar {}
const L = [el("div", {}), el("div", { a: 1 }), el("div", { children: "x" }), el("div", { a: "s", children: "" }), el("div", { children: [] }), el("div", { children: ["a", 5, null, el("b", {})] }), el(Foo, { f: Foo, o: { x: 1 }, children: el(Bar, { children: "z" }) }, "k"), el("i", { a: 1, b: 2, c: 3, d: 4, e: 5, f: 6, g: 7 }), el("i", { a: 1, b: 2, c: 3, d: 4, e: 5, f: 6, g: 7, children: "q" }), el("p", { children: "y".repeat(130) }), el({}, {}), el(Symbol.for("react.fragment"), { children: [el("a", { href: "u", children: ["l"] })] }), el("x", null), el("x", { children: 5 }), { in: el("div", { a: [1, 2], children: ["t"] }) }, [el("u", { children: "k" }), 1], el("x", { children: undefined, z: 1 })];
for (const e of L) console.log(e);
for (const e of L) console.log(Bun.inspect(e, { colors: true }));
for (const e of L.slice(0, 7)) console.log(Bun.inspect(e, { compact: true }), Bun.inspect(e, { depth: 0 }));
