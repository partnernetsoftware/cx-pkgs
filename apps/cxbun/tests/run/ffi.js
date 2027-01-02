// bun:ffi without a library of the host, so that it says the same everywhere: functions of ours, called through C
const { JSCallback, CFunction, CString, ptr, read, toBuffer, toArrayBuffer, linkSymbols, viewSource, suffix, FFIType } = require("bun:ffi");
const show = v => typeof v === "bigint" ? v + "n" : v instanceof Error ? v.name + "|" + v.code + "|" + v.message : typeof v === "string" ? JSON.stringify(v) : String(v);
const t = (n, f) => { let r; try { r = show(f()); } catch (e) { r = "THROW " + show(e); } console.log(n, r); };
for (const ty of ["char", "u8", "i16", "u32", "i64", "u64", "f64", "f32", "bool", "i64_fast", "u64_fast", "ptr"]) {
  const cb = new JSCallback(x => x, { args: [ty], returns: ty }), fn = new CFunction({ ptr: cb.ptr, args: [ty], returns: ty });
  for (const v of [0, -1, 1.9, 255, 4294967296, 2 ** 53, NaN, 5n, 2n ** 64n - 1n, true, null, undefined, "7", {}]) t(ty + " " + show(v), () => fn(v));
  cb.close();
}
const many = []; for (let i = 0; i < 20; i++) many.push(i % 3 === 0 ? "f64" : i % 3 === 1 ? "i32" : i % 2 ? "f32" : "u64_fast");
const all = new JSCallback((...a) => { console.log(a.join()); return a.reduce((x, y) => x + y); }, { args: many, returns: "f64" });
console.log(new CFunction({ ptr: all.ptr, args: many, returns: "f64" })(...many.map((_, i) => i + 1)));
const outer = new JSCallback(n => n ? new CFunction({ ptr: outer.ptr, args: ["i32"], returns: "i32" })(n - 1) + 1 : 0, { args: ["i32"], returns: "i32" });
console.log(linkSymbols({ deep: { ptr: outer.ptr, args: ["i32"], returns: "i32" } }).symbols.deep(20));
t("throws", () => { const c = new JSCallback(() => { throw new RangeError("inside"); }, { returns: "i32" }); return new CFunction({ ptr: c.ptr, returns: "i32" })(); });
const u8 = new Uint8Array([104, 105, 0, 120, 1, 2, 3, 4, 5, 6, 7, 200]), a = ptr(u8);
console.log(String(new CString(a)), CString(a, 1), CString(a, 0, 4).length, read.u8(a, 11), read.i8(a + 11), read.u16(a, 4), read.i64(a), read.f32(a, 4), toBuffer(a, 4, 3), new Uint8Array(toArrayBuffer(a, 3, 2)));
toBuffer(a, 0, 2)[0] = 72; console.log(u8[0], suffix.length > 1, FFIType.cstring);
for (const f of [() => ptr(1), () => ptr(new Uint8Array()), () => ptr(u8, 99), () => read.u8(0), () => read.u8(a, "x"), () => toBuffer(a, 0, 0), () => toBuffer("x"), () => CFunction({}), () => linkSymbols({}), () => linkSymbols({ a: 1 }), () => new JSCallback(1, {}), () => new JSCallback(() => 1, { args: ["zz"] }), () => viewSource({ a: { returns: "buffer" } })]) t("bad", f);
console.log(Bun.hash(viewSource({ foo: { args: ["i32", "ptr", "f32", "u64", "bool", "cstring"], returns: "u64" } })[0]));
const late = new JSCallback(x => { console.log("late", x); }, { args: ["i32"], threadsafe: true }), call = new CFunction({ ptr: late.ptr, args: ["i32"] });
setImmediate(() => console.log("immediate")); Promise.resolve().then(() => console.log("micro")); console.log(call(1), call(2));
