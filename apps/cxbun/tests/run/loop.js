// loops, steps and conditions in every kind of value
const show = (...a) => console.log(...a);
function f() {
  let n = 0; for (let i = 0; i < 5; i++) n += i; for (let i = 5; i >= 0; --i) n += i; for (let i = 9; i > 3; i -= 2) n += i; for (let i = 0; i <= 3; ++i) n++;
  let b = 3n; b++; ++b; b--; let s = "7"; s++; let u; u++; let o = { valueOf() { return 41; } }; o++; let z = -0; z--; z++;
  let inf = Infinity; inf++; let nan = NaN; nan++; let big = 2 ** 53; big++; let nul = null; nul--; let t = true; t++;
  show(n, b, s, u, o, Object.is(z, 0), inf, nan, big, nul, t);
  let c = 0; while (c < 3n) c++; while ("b" < "c" && c < 6) c++; show(c);
  const r = []; for (const [x, y] of [[1, NaN], [NaN, 1], ["a", "b"], ["10", 9], [undefined, 1], [null, 0], [1n, 2], [2, 1n]]) { let q = ""; if (x < y) q += "<"; if (x <= y) q += "="; if (x > y) q += ">"; if (x >= y) q += "g"; r.push(q + (x < y ? 1 : 0) + (x >= y ? 1 : 0)); } show(r.join(" "));
  const fs = []; for (let i = 0; i < 3; i++) { fs.push(() => i++); } show(fs.map(g => g() + g()));
  if (n > 3 && (n < 1000 || s < 2)) show("and"); if (!(n < 3)) show("not"); if ((n, n > 2)) show("comma"); if ((n < 3) === false) show("eq");
  show(Infinity - Infinity, 0 * Infinity, Infinity + -Infinity, [1, 2, 3].reduce((a, v) => a + v / 0 * 0, 0));
}
f();
for (const g of [() => { const k = 1; k++; }, () => { let y = Symbol("q"); y++; }, () => { let w = {}; if (w < Symbol()) ; }, () => { undeclared++; }, () => { if (v1 < 3) ; let v1; }]) try { g(); } catch (e) { show(e.name, e.message); }
function args(a) { a++; arguments[0]++; return [a, arguments[0]]; } show(args(1));
function* gen() { for (let i = 0; i < 3; i++) yield i; } show([...gen()]);
(async () => { let k = 0; for (; k < 3; k++) await k; show("async", k); })();
switch (3) { case 3: let m = 1; m++; show(m); } var gl = 1; gl++; show(gl);
label: for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) { if (j > i) continue label; if (i >= 2) break label; show(i, j); } }
