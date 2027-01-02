const t=(n,f)=>{try{console.log(n,f())}catch(e){console.log(n,e.name,e.message)}};
const top=1;let m=2;
function f(a,b=3){let c=4;const g=()=>{let d=5;return eval("a+b+c+d+top+m")};c=10;return [g(),eval("c=20;c"),c,eval("arguments.length"),typeof eval("this")]}
t("f",()=>f.call({},1));
t("stmt",()=>eval("1;if(true){7}"));t("decl",()=>eval("let q=3;q*2"));t("fn",()=>eval("(function(){return top})()"));
t("tdz",()=>{eval("zz");let zz=1});t("none",()=>eval("nothere"));t("syntax",()=>eval("a b"));t("obj",()=>eval("({x:1})").x);t("block",()=>eval("{x:1}"));
t("indirect",()=>{let loc=1;return (0,eval)("typeof loc")});t("global",()=>(0,eval)("typeof globalThis"));t("nonstr",()=>eval(5));t("empty",()=>eval(""));
class A{#p=9;v=1;get(){return eval("this.v+this.#p")}s(){return eval("super.toString===Object.prototype.toString")}}t("cls",()=>new A().get());t("sup",()=>new A().s());
t("loop",()=>{const o=[];for(let i=0;i<3;i++)o.push(()=>eval("i"));return o.map(x=>x()).join()});
t("nested",()=>{let x=1;return eval("let y=2;eval('x+y')")});t("shadow",()=>{const eval=s=>s+"!";return eval("x")});t("Function",()=>new Function("a","return a+typeof top")(1));
t("assign",()=>{let x=1;eval("x=5");return x});t("newt",()=>{function F(){return eval("new.target===F")}return Reflect.construct(function(){return {r:new.target!==undefined}},[]).r});
(async()=>{const x=await eval("Promise.resolve(top+1)");console.log(x)})();
const u=(s)=>{try{console.log(s,(0,eval)(s))}catch(e){console.log(s,e.name,e.message)}};
["1;if(true){7}","1;if(x1=1){7}","1;{7}","7","1;7","1;if(true){'a'}else{2}","3;var a=1","for(var i=0;i<3;i++)i*2","2;switch(1){case 1:5}","do{6;break}while(0)","try{8}finally{9}","1;function q(){}","1;;;","({a:1}).a","a b","super.x","arguments","return 1","a:5","1;var b=2;b"].forEach(u);
