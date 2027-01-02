// Private keys in the old encrypted PEM form, and the lattice keys (ML-DSA, ML-KEM) from a fixed seed.
const c = require("crypto");
const hash = b => c.createHash("sha256").update(b).digest("hex").slice(0, 24);
const T = (name, f) => { try { const r = f(); console.log(name, Buffer.isBuffer(r) ? r.length + " " + hash(r) : r); } catch (e) { console.log(name, "!", e.name, e.code, e.message); } };
const seed = n => Buffer.from(Array.from({ length: n }, (_, i) => i * 7 + 1 & 255));

const rsa = c.generateKeyPairSync("rsa", { modulusLength: 1024 }).privateKey, ec = c.generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey;
for (const [k, type] of [[rsa, "pkcs1"], [ec, "sec1"]]) for (const cipher of ["aes-128-cbc", "aes-192-cbc", "aes-256-cbc", "des-ede3-cbc", "des-cbc", "aes-256-gcm", "aes-128-ecb", "nope"]) T(type + " " + cipher, () => {
  const p = k.export({ type, format: "pem", cipher, passphrase: "top" });
  T("  none", () => c.createPrivateKey({ key: p }));
  return p.split("\n").slice(0, 3).map(x => x.replace(/,[0-9A-F]+/, m => "," + m.length)).join("|") + " " + c.createPrivateKey({ key: p, passphrase: "top" }).equals(k);
});
T("der", () => rsa.export({ type: "pkcs1", format: "der", cipher: "aes-128-cbc", passphrase: "x" }));

for (const k of ["ml-dsa-44", "ml-dsa-65", "ml-dsa-87", "ml-kem-768", "ml-kem-1024"]) {
  const n = k.includes("dsa") ? 32 : 64, s = c.createPrivateKey({ key: seed(n), format: "raw-seed", asymmetricKeyType: k }), q = c.createPublicKey(s);
  T(k, () => s.asymmetricKeyType + " " + JSON.stringify(s.asymmetricKeyDetails));
  T(k + " public", () => q.export({ format: "raw-public" }));
  T(k + " spki", () => q.export({ type: "spki", format: "der" }));
  T(k + " pkcs8", () => s.export({ type: "pkcs8", format: "der" }));
  T(k + " jwk", () => hash(JSON.stringify(s.export({ format: "jwk" }))));
  T(k + " sec1", () => s.export({ type: "sec1", format: "pem" }));
  T(k + " short", () => c.createPrivateKey({ key: seed(5), format: "raw-seed", asymmetricKeyType: k }));
  if (n === 32) T(k + " sign", () => { const m = Buffer.from("hi"), g = c.sign(null, m, s), ok = c.verify(null, m, q, g); g[40] ^= 1; return g.length + " " + ok + " " + c.verify(null, m, q, g); });
}
