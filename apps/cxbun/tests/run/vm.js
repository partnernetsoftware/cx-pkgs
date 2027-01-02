// node:vm and message channels
const vm=require("vm");const t=(n,f)=>{try{console.log(n,f())}catch(e){console.log(n,e.name,e.message)}};
t(1,()=>vm.runInThisContext("var qq=3; qq*2"));t(2,()=>globalThis.qq);
t(3,()=>vm.runInNewContext("a+1; b=a*2; function f(){return b} f()",{a:4}));
const c=vm.createContext({x:1});t(4,()=>{vm.runInContext("var y=x+1; x=10; if(y){y+5}",c);return c});t(5,()=>vm.runInContext("typeof zz+typeof x+(globalThis===this)",c));
t(10,()=>vm.compileFunction("return a+b",["a","b"])(1,2));t(11,()=>vm.runInNewContext("typeof process+typeof Array+typeof setTimeout"));
const {MessageChannel,receiveMessageOnPort}=require("worker_threads");const {port1,port2}=new MessageChannel();
port2.on("message",m=>{console.log("got",m);port2.close()});port1.on("close",()=>console.log("closed"));port1.postMessage({a:[1,new Map([[1,2]])]});
const b=new MessageChannel();b.port1.postMessage(5);console.log(receiveMessageOnPort(b.port2),receiveMessageOnPort(b.port2));
