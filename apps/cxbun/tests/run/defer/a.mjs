import defer * as ns from "./dep.mjs";
import defer * as bad from "./bad.mjs";
import defer * as tl from "./up.mjs";
import defer from "./def.mjs";
import * as plain from "./twice.mjs";
import defer * as twice from "./twice.mjs";
console.log("start", defer, Object.prototype.toString.call(ns), ns[Symbol.toStringTag], ns.then);
try{ns.value=1}catch(e){console.log(e.name,e.message)}
console.log(ns.value, "add" in ns, Object.keys(ns), ns.nope, ns===(await import.defer("./dep.mjs")), ns===(await import("./dep.mjs")));
for(let i=0;i<2;i++)try{bad.x}catch(e){console.log(e.message)}
console.log(tl.v, plain.t===twice.t, typeof bad);
const l=await import.defer("./late.mjs");console.log("got late");console.log(l.z);
