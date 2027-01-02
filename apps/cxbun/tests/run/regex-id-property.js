// \p{ID_Start} and \p{ID_Continue} in regular expressions with the u flag.
const a = /[\p{ID_Start}_$]/u, b = /^[\p{ID_Continue}]+$/u, c = /\P{ID_Start}/u;
console.log(a.test("\u00e9"), a.test("\u540d"), a.test("\u2192"), a.test("1"), a.test("$"), a.test("\u{1D400}"));
console.log(b.test("a1\u00e9\u540d"), b.test("a-b"), b.test("_"), b.test("\u200d"));
console.log(c.test("a"), c.test("\u2192"), c.test("1"), /\p{IDS}\p{IDC}/u.test("x9"), /^\P{IDC}$/u.test("\u{1F600}"));
