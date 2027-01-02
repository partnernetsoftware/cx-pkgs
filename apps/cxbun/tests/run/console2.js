const {Writable}=require("stream");let s="";const w=new Writable({write(c,e,d){s+=c;d()}});const c=new console.Console({stdout:w,stderr:w});
c.log("a",{b:1},"%s");c.error("x %d",5);c.group("g");c.table([{a:1,b:2},{a:3}]);c.table(new Map([[1,2]]));c.groupEnd();c.count();c.assert(false,"no");c.dir({a:{b:{c:{d:1}}}},{depth:0});c.trace===undefined;c.warn(new Map([[1,{a:2}]]));console.log(s);console.log(c instanceof console.Console,Object.keys(c).length);
const d=new console.Console(process.stdout,process.stderr);d.log("direct");d.info("%o",[1]);try{new console.Console()}catch(e){console.log(e.code)}
import("node:console").then(m=>console.log(typeof m.Console,typeof m.default.log));
console.log(console instanceof console.Console, console._stdout === process.stdout, console._stderr === process.stderr, JSON.stringify(Object.getOwnPropertyDescriptor(console, "_stderr"), (k, v) => k === "value" ? typeof v : v));
