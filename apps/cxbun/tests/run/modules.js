// The modules and the value types of 1.5.0.3; the expected output is what bun 1.5.0 prints.
import { posix as path, win32 } from "path"; import fs from "fs"; import os from "os"; import util from "util"; import assert from "assert"; import { EventEmitter } from "events"; 
const say = (...a) => console.log(...a), err = f => { try { f(); return "no error"; } catch (e) { return e.name + ": " + e.message; } };
// BigInt
let f = 1n; for (let i = 1n; i <= 40n; i++) f *= i; say(f, -f / 7n ** 20n, -f % 1000003n, f >> 90n, -f >> 90n, f & 0xffffffffffn, ~f, 5n < 6, 2n == 2, typeof f);
say(BigInt.asIntN(8, 255n), BigInt.asUintN(8, -1n), BigInt("0xff"), (255n).toString(16), Number(2n ** 70n), err(() => 1n + 1), err(() => 1n / 0n), [3n, 1, 2n].sort().join());
// Proxy and Reflect
const log = [], px = new Proxy({ a: 1 }, { get(t, k, r) { log.push("get " + String(k)); return Reflect.get(t, k, r); }, has(t, k) { log.push("has " + String(k)); return k in t; }, set(t, k, v) { log.push("set " + k); t[k] = v * 2; return true; }, deleteProperty(t, k) { log.push("delete " + k); return delete t[k]; } });
px.b = 4; say(px.a, px.b, "a" in px, delete px.a, "a" in px, log.join("|"), Array.isArray(new Proxy([], {})));
say(err(() => { const r = Proxy.revocable({}, {}); r.revoke(); r.proxy.x; }).split(":")[0], Reflect.ownKeys({ b: 1, 2: 1, a: 1, 1: 1 }).join());
// bytes
const u = new Uint8Array([1, 2, 300, -1]), dv = new DataView(new ArrayBuffer(16)); dv.setFloat64(0, Math.PI); dv.setBigInt64(8, -2n, true);
say(u, new Float32Array([1.1, 2.5]), new Uint8Array(dv.buffer), dv.getUint16(1), new Uint8ClampedArray([300, -5, 1.5]), u.subarray(1, 3).length);
const b = Buffer.from("h\u00e9llo \u{1f600}"); say(b, b.toString("hex"), b.toString("base64"), Buffer.from("aGk", "base64").toString(), Buffer.concat([b, Buffer.alloc(2, "x")]).length, b.indexOf("llo"), b.readUInt32BE(1), Buffer.compare(Buffer.from("a"), Buffer.from("b")));
// path, url, fs, os
say(path.join("/a/b", "../c", "./d.txt"), path.relative("/a/b/c", "/a/d"), path.parse("/x/y.tar.gz"), win32.join("C:\\a", "..", "b"), path.normalize("a//b/../c/"));
say(new URL("../x?q=1#h", "https://u:p@example.com:8080/a/b/c").href, [...new URLSearchParams("a=1&b=2&a=3").getAll("a")]);
const d = fs.mkdtempSync(path.join(os.tmpdir(), "cxbun-")), g = path.join(d, "s", "t.txt"); fs.mkdirSync(path.dirname(g), { recursive: true }); fs.writeFileSync(g, "one\n"); fs.appendFileSync(g, "two\n");
say(fs.readFileSync(g, "utf8").split("\n"), fs.statSync(g).size, fs.readdirSync(d), fs.existsSync(g), (() => { try { fs.readFileSync(d + "/no"); } catch (e) { return [e.code, e.syscall]; } })()); fs.rmSync(d, { recursive: true }); say(fs.existsSync(d));
// util, assert, events
say(util.format("%s %i %j %%", "a", 2.9, { x: 1 }), util.isDeepStrictEqual({ a: [1, new Map([[1, 2]])] }, { a: [1, new Map([[1, 2]])] }), util.types.isProxy(px));
say(err(() => assert.strictEqual(1, 1)), err(() => assert.throws(() => { throw new TypeError("t"); }, TypeError)), err(() => assert(false, "said so")));
const em = new EventEmitter(); em.once("x", v => say("once", v)); em.on("x", v => say("on", v)); em.emit("x", 1); em.emit("x", 2); say(em.listenerCount("x"), em.emit("none"));
// formats
say(Bun.YAML.parse("a: [1, two]\nb: {c: null}"), Bun.TOML.parse("x = 1\n[t]\ny = 'z'"), Bun.JSON5.parse("{a: +1, /* c */ b: 'x',}"), Bun.YAML.stringify({ a: [1, { b: "yes" }] }, null, 2));
say(Bun.markdown.html("# T\n\n*e* `c`"), Bun.color("rebeccapurple", "hex"), Bun.stringWidth("\u4f60\u597d\u001b[31m!"), Bun.stripANSI("\u001b[1mb\u001b[0m"));
