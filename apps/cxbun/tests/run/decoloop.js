const classes = [], early = [];
for (const id of ["a", "b"]) {
  class C { accessor plain = id; @(() => ({ init: () => id })) accessor decorated; }
  classes.push(C); early.push(new C());
}
// each class of a loop keeps its own storage and initializers, also after the next round
console.log([...early, ...classes.map(C => new C())].map(c => c.plain + c.decorated));
function f() { const r = []; let i = 0; while (i < 2) { const n = i++; class D { @(() => x => x + n) a = 10; @((m, c) => function () { return c.name + n; }) m() {} } r.push(D); } return r.map(D => new D()).map(d => [d.a, d.m()]); }
console.log(f());
