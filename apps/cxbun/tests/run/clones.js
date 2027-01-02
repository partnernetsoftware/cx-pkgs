const j=require("bun:jsc");const h=(n,v)=>{try{console.log(n.padEnd(12),Buffer.from(j.serialize(v,{binaryType:"nodebuffer"})).toString("hex"))}catch(e){console.log(n,String(e),e.code)}};
h("undef",undefined);h("null",null);h("0",0);h("1",1);h("2",2);h("-1",-1);h("1.5",1.5);h("-0",-0);h("NaN",NaN);h("true",true);h("false",false);
h("''","");h("abc","abc");h("u16","\u4e00b");h("latin","\xe9");h("big",5n);h("big-",-(2n**70n));h("big0",0n);
h("{}",{});h("[]",[]);h("[1,,3]",[1,,3]);h("[a]",["a","a"]);h("{a}",{a:1,b:"a",c:"xy",d:"xy"});h("{0}",{0:1,a:2});
const o={};o.o=o;h("cyc",o);const s={x:1};h("same",[s,s,1]);
const ar=[1];ar.foo=2;h("arrprop",ar);
h("date",new Date(5));h("re",/a+/gi);h("map",new Map([[1,2]]));h("set",new Set([1,"q"]));const m=new Map([[1,2]]);m.z=1;h("mapprop",m);
h("Bool",Object(true));h("BoolF",Object(false));h("Num",Object(3));h("Str",Object("s"));h("Str0",Object(""));h("BigO",Object(3n));
h("ab",new Uint8Array([1,2,3]).buffer);h("u8",new Uint8Array([1,2,3]));h("u8sub",new Uint8Array([1,2,3]).subarray(1,2));h("buf",Buffer.from("hi"));h("f64",new Float64Array([1]));h("dv",new DataView(new ArrayBuffer(2)));
h("i8",new Int8Array(1));h("u8c",new Uint8ClampedArray(1));h("i16",new Int16Array(1));h("u16a",new Uint16Array(1));h("i32",new Int32Array(1));h("u32",new Uint32Array(1));h("f32",new Float32Array(1));h("bi64",new BigInt64Array(1));h("bu64",new BigUint64Array(1));h("f16",new Float16Array(1));
h("rab",new ArrayBuffer(2,{maxByteLength:4}));h("rabv",new Uint8Array(new ArrayBuffer(2,{maxByteLength:4})));h("sab",new SharedArrayBuffer(2));
h("inst",new (class Q{a=1}));h("getter",{get a(){return 4}});h("proxy",new Proxy({a:1},{}));h("nest",{a:{a:[{}]}});h("args",(function(){return arguments})(1));h("inti",2147483648);h("u32v",4294967295);h("arrhole",[,1]);h("empties",["",""]);h("longsame",["ab\u4e00","ab\u4e00"]);
// and back
const back = v => j.deserialize(j.serialize(v)), all = [{ a: [1, , "x"], d: new Date(5), r: /a/g }, new Map([[1, new Set(["q"])]]), new Float32Array([1, 2]), 2n ** 70n, new Blob(["ab"]).size];
for (const v of all) console.log(back(v));
const ring = { name: "ring" }; ring.me = ring; console.log(back(ring).me.me.name, back(new TypeError("no")) instanceof TypeError);
const v8 = require("v8"); console.log(v8.deserialize(v8.serialize({ b: Buffer.from("hi"), n: null })));
for (const bad of [new Uint8Array(3), Buffer.from("0f000000ff", "hex")]) try { console.log(j.deserialize(bad)); } catch (e) { console.log(e.name, e.message); }
