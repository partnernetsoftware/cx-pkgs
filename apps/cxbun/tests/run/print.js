class P{constructor(){this.a=1;this.b={c:[1,2,{d:{e:{f:1}}}]}} get g(){return 1}} class E2 extends P{}
console.log({},[],{a:1},[1,2,3],"s",["s",'q"'],null,undefined,-0,[undefined,null],true);
console.log(new P,new E2,[{a:1},{b:2}],{a:{b:{c:{d:1}}}},[[1,[2,[3,[4]]]]]);
console.log(()=>1,function foo(){},class A{},class B extends P{},async()=>{},function*g(){},Symbol('x'),[Symbol.iterator]);
console.log(new Map([[1,{a:2}],['k','v']]),new Set([1,'a']),new Map,new Set,new Date(0),/a+/gi,[new Date(0)]);
console.log({f(){},get x(){return 1},set x(v){},'a-b':1,[Symbol('s')]:2,1:3},Object.create(null),Object.create({a:1}));
const c={n:1};c.self=c;console.log(c);console.log([,1,,,2],[1.5,-1],Array(3),Array.from({length:120},(_, i)=>i));
console.log("%s is %d and %i %j %o %%","x",1.5,2.7,{a:1},[1],"rest",{z:1});console.log(new String('a'),new Number(1),new Boolean(false),Promise.resolve(1),new Promise(()=>{}),new WeakMap);
console.log(['aaaaaaaaaaaaaaaaaaaaaaaa','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb','cccccccccccccccccccccccccc','ddddddd'],{a:'x\ny',b:"it's",c:undefined,d:null});
console.log([[]],[{}],{a:[]},{a:{}},Math,JSON,globalThis===global,[function(){}],{f:()=>{}},Object.assign(()=>{},{a:1}));
