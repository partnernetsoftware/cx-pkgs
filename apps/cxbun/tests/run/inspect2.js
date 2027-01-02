// Bun.inspect with colors, depth and conversions of its options; Bun.inspect.table and console.table; randomUUIDv5
const t = (...a) => { try { console.log(JSON.stringify(Bun.inspect(...a))); } catch (e) { console.log(e.name, e.code, e.message); } };
class K { a = 1; }
const c = { n: 1 }; c.me = c;
for (const v of ["a", [1, "b", , null, undefined], { a: 1, "b-c": "x", [Symbol("s")]: 2 }, { get a() { return 1; }, set b(v) { } }, new Map([["k", 1], [{ a: 1 }, 2]]), new Set(["a", 1]), K, () => { }, async function x() { }, new K, new Date(0), /a/g, 5n, new String("s"), Promise.resolve(1), new Uint8Array([1, 2]), c, [["a", { z: 1 }]], [1, , , 2], setTimeout(() => { }, 0), Array(102).fill(7)]) { t(v, { colors: true }); t(v, { colors: 1, compact: true }); }
const v = { a: { b: { c: { d: 1 } } }, m: new Map([[1, new Map([[2, 3]])]]) };
for (const o of [1, true, null, { depth: null }, { depth: 1.5 }, { depth: -1 }, { depth: Infinity }, { depth: 0 }, { compact: 1 }, { sorted: 1 }, "x"]) t(v, o);
t();
const own = { [Bun.inspect.custom](d, o, i) { return JSON.stringify([d, o.depth, Object.keys(o), typeof i]); } };
t(own); t({ x: own }, { depth: 4 }); t(new Float64Array([-0, 1]));
const T = (...a) => { try { console.log(JSON.stringify(Bun.inspect.table(...a))); } catch (e) { console.log(e.name, e.code, e.message); } };
const rows = [{ a: 1, b: "x", c: true, n: null, u: undefined, s: Symbol("q"), big: 5n, f() { }, d: new Date(0), r: /x/ }];
T(rows,{colors:true});T(["s",new String("t"),1.5,-0,NaN],{colors:true});T([{o:{x:{y:1}},n:[[1]],e:[],p:{}}],{colors:true,depth:1});T([new Map([["k",{z:"s"}]])],{colors:true});
T(rows);T([{a:{b:{c:{d:1}}}}],{depth:0});T([{a:{b:{c:{d:1}}}}],{depth:3});T([{a:{b:{c:{d:1}}}}],{depth:1.5});T([{a:{b:{c:{d:1}}}}],{depth:-1});
T({get a(){return 1}});T([["a","b"],["c"]]);T([[1],{x:2},3]);T([]);T({});T(new Map);T("x");T([1],[]);T([{a:1}],["a","zz"]);T([1,2],["a"]);T(new Map([[1,{a:2}]]),["a"]);T([{"日本":"語"}]);T([{a:"\x1b[31mred\x1b[0m"}]);T([{a:"l1\nl2"}]);
T(new Map([["k",1]]).entries());T([{b:1,a:2}],{sorted:true});T([{b:{d:1,c:2}}],{sorted:true});T([{b:{d:1,c:2}}],{compact:false});T(function f(){});T([new Error("e").message,Buffer.from("ab"),new Uint8Array(2)]);T([{}]);T([{a:1}],null,{colors:true});T([{a:1}],{colors:1});
console.log(Bun.inspect.table.length,Bun.inspect.table.name);
try{console.table([1],"b")}catch(e){console.log(e.code,e.message)}
console.table([{a:1,b:"x"}]);console.table([{a:1,b:"x"}],["b"]);console.table("x");console.table(5);console.table();console.group("g");console.table([{a:1}]);console.groupEnd();console.table(new Set(["a"]));console.table(null);console.table([{a:{b:{c:{d:{e:{f:{g:1}}}}}}}]);
{
const D="6ba7b810-9dad-11d1-80b4-00c04fd430c8";const t=(...a)=>{try{const r=Bun.randomUUIDv5(...a);console.log(r)}catch(e){console.log(e.name,e.code,e.message)}};
t();t("a");t("a",null);t("a",undefined);t("a",5);t("a",{});t("a","");t("a","x");t("a",D.toUpperCase());t("a",D.replaceAll("-",""));t("a","{"+D+"}");t("a",D+" ");t("a","g"+D.slice(1));
t("a","dns");t("a","url");t("a","oid");t("a","x500");t("a","DNS");t("a","Url");t(5,D);t(null,D);t(undefined,D);t({},D);t(Symbol("x"),D);t([1],D);t(true,D);t("é😀\ud800",D);
t("a",D,"hex");t("a",D,"base64");t("a",D,"base64url");t("a",D,"buffer");t("a",D,"utf8");t("a",D,"latin1");t("a",D,"HEX");t("a",D,null);t("a",D,undefined);t("a",D,5);t("a",D,"");t("a",D,{});
t("a",new Uint8Array(15));t("a",new Uint8Array(16));t("a",new ArrayBuffer(16));t("a",new Uint16Array(8));t("a",new DataView(new ArrayBuffer(16)));t("a",Buffer.alloc(0));t(new Uint16Array([1,2]),D);t(new ArrayBuffer(0),D);t(new DataView(new ArrayBuffer(3),1),D);t("",D);t("a",new SharedArrayBuffer(16));t("a",new String("dns"));t(new String("a"),D);t(new Blob(["a"]),D);t(5n,D);
t("a",{toString:()=>"dns"});t("a",D,{toString:()=>"hex"});console.log(Bun.randomUUIDv5.length,Bun.randomUUIDv5.name,Bun.randomUUIDv7.length);
}
