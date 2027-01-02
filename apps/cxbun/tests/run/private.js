const T = (n, f) => { try { console.log(n, f()); } catch (e) { console.log(n, e.name, e.message); } };
class A { #x = 1; #m() { return 5; } get #g() { return 1; } set #s(v) {} static #t = 3; static gx(o) { return o.#x; } static sx(o) { o.#x = 2; } static cx(o) { return o.#m(); } static ix(o) { return #x in o; } static gg(o) { return o.#g; } static sg(o) { o.#g = 1; } static gs(o) { return o.#s; } static ss(o) { o.#s = 1; } static sm(o) { o.#m = 1; } static inc(o) { return o.#x++; } static opt(o) { return o?.#x; } static st(o) { return o.#t; } static add(o) { o.#x += 1; } }
for (const o of [new A, {}, null, undefined, 5, "s", A]) for (const k of Object.getOwnPropertyNames(A).filter(k => typeof A[k] === "function" && k !== "prototype")) T(k + " " + (o === A ? "A" : typeof o), () => A[k](o));
class B extends (class { constructor(o) { return o; } }) { #y = 1; static g(o) { return o.#y; } }
const q = {}; new B(q); T("stamp", () => B.g(q)); T("frozen", () => B.g(new B(Object.freeze({}))));
class B2 extends Promise { #h; [Symbol("a")]; constructor() { super(() => {}); this.#h = 3; } get h() { return this.#h; } }
console.log(new B2().h);
class C extends Promise { #h; constructor() { let r; super(a => { r = a; }); this.#h = 3; } static get [Symbol.species]() { return Promise; } get h() { return this.#h; } }
console.log(new C().h);
class D { static { this.q = o => o.#z; } #z = 4; }
console.log(D.q(new D()));
class E { @((v, c) => x => x + 1) #a = 1; get a() { return this.#a; } @((v, c) => v) #m() { return 7; } m() { return this.#m(); } @((v, c) => v) b = 2; @((v, c) => v) accessor #k = 5; get k() { return this.#k; } set k(v) { this.#k = v; } }
const e = new E(); e.k = 9; console.log(e.a, e.m(), e.b, e.k);
class F { @((v, c) => v) m() {} } console.log(typeof new F().m);
