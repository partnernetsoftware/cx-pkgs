// every character: its case and its normal forms
const H = require("crypto"), h = {}, w = {}; const up = (k, t) => { const a = (w[k] ??= []); a.push(t); if (a.length > 9999) { (h[k] ??= H.createHash("sha256")).update(a.join("\n")); w[k] = []; } };
for (let c = 0; c < 0x31400; c++) { if (c === 0x3400) c = 0x9ff0; if (c === 0xac10) c = 0xd7a0; if (c === 0xD800) c = 0xF900; if (c === 0x17000) c = 0x1b000; if (c === 0x20000) c = 0x2F800; const t = String.fromCodePoint(c); up("upper", t.toUpperCase()); up("lower", t.toLowerCase()); for (const f of ["NFC", "NFD", "NFKC", "NFKD"]) up(f, t.normalize(f)); }
let s = 7; const R = n => (s = (Math.imul(s, 1103515245) + 12345) >>> 0, (s >>> 8) % n);
for (let i = 0; i < 8000; i++) { let t = ""; for (let k = R(8); k >= 0; k--) t += String.fromCodePoint([0x300 + R(112), 97 + R(26), 0xC0 + R(320), 0x1100 + R(19), 0x1161 + R(21), 0x11A7 + R(28), 0xAC00 + R(11172), 0x900 + R(128), 0x3A3, 0x1E00 + R(256), 0x0F40 + R(100), 0x1D15E + R(8)][R(12)]); for (const f of ["NFC", "NFD", "NFKC", "NFKD"]) up("mixed " + f, t.normalize(f)); up("mixed lower", t.toLowerCase()); }
for (const k in w) { up(k, ""); h[k] ??= H.createHash("sha256"); h[k].update(w[k].join("\n")); }
for (const k in h) console.log(k, h[k].digest("hex").slice(0, 16));
