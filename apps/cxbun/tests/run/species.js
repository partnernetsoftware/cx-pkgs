const t=(f)=>{try{console.log(f())}catch(e){console.log(e.name,e.message)}};
const o={m(){},get g(){return 1}};
t(()=>new o.m);t(()=>new (()=>1));t(()=>{const a=new Int32Array(1);a.constructor={[Symbol.species]:o.m};return a.map(x=>x)});t(()=>{const a=[1];a.constructor={[Symbol.species]:o.m};return a.map(x=>x)});t(()=>{const a=[1];a.constructor={[Symbol.species]:5};return a.map(x=>x)});t(()=>{const a=new Int32Array(1);a.constructor={[Symbol.species]:{}};return a.slice()});t(()=>{const a=new Int32Array(1);a.constructor={[Symbol.species]:5};return a.subarray(0)});t(()=>{const a=new Int32Array(1);a.constructor=5;return a.subarray(0)});t(()=>Reflect.construct(o.m,[]));t(()=>Reflect.construct(Map,[],o.m));t(()=>{class A extends o.m{}});t(()=>{const p=Promise.resolve(1);p.constructor={[Symbol.species]:o.m};return p.then(()=>1)});t(()=>{const p=new ArrayBuffer(4);p.constructor={[Symbol.species]:o.m};return p.slice()});
t(()=>{const r=/a/;r.constructor={[Symbol.species]:o.m};return "a".split(r)});t(()=>Array.from.call(o.m,[1]));t(()=>Promise.resolve.call(o.m,1));
{
class A extends Array{};const a=A.from([3,1,2]);
for(const [n,f] of Object.entries({map:x=>x.map(y=>y),filter:x=>x.filter(y=>1),slice:x=>x.slice(1),splice:x=>A.from(x).splice(0,1),concat:x=>x.concat([1]),flat:x=>x.flat(),flatMap:x=>x.flatMap(y=>y),toSorted:x=>x.toSorted(),with:x=>x.with(0,1)}))console.log(n,f(a) instanceof A,f(a).length);
class B extends ArrayBuffer{};console.log(new B(4).slice(1) instanceof B);
class R extends RegExp{exec(s){console.log("exec");return super.exec(s)}};console.log("a-b".split(new R("-")));
class P extends Promise{};console.log(P.resolve(1).then(()=>1) instanceof P);
const s=[];class C{constructor(n){s.push(n)}};const x=[1,2,3];x.constructor={[Symbol.species]:C};x.map(y=>y);x.slice(0,2);x.concat(1);x.splice(0,1);x.filter(y=>1);console.log(s);
}{
class P extends Promise{};const t3=(n,f)=>{try{const r=f();console.log(n,r instanceof P,r instanceof Promise)}catch(e){console.log(n,e.name,e.message)}};
t3("resolve",()=>P.resolve(1));t3("reject",()=>{const r=P.reject(1);r.catch(()=>{});return r});for(const k of ["all","allSettled","race"])t3(k,()=>P[k]([1]));t3("any",()=>P.any([1]));t3("with",()=>P.withResolvers().promise);t3("try",()=>P.try(()=>1));t3("same",()=>{const x=new P(()=>{});return P.resolve(x)===x?x:0});
t3("plain",()=>{const x=Promise.resolve(1);return P.resolve(x)});t3("catch",()=>new P(()=>{}).catch(()=>{}));t3("finally",()=>new P(()=>{}).finally(()=>{}));t3("bad",()=>Promise.resolve.call(1,1));t3("bad",()=>Promise.all.call({},[]));t3("fn",()=>Promise.resolve.call(function(x){x(()=>{},()=>{})},1));t3("cap",()=>Promise.resolve.call(function(){},1));
const l=[];class Q extends Promise{constructor(f){super(f);l.push("new")}then(a,b){l.push("then");return super.then(a,b)}}
(async()=>{await Q.all([Q.resolve(1),2]);console.log(l.join());l.length=0;await new Q(r=>r(1));console.log(l.join());l.length=0;await Promise.all([new Q(r=>r(1))]);console.log(l.join())})();
}
for(const C of [RegExp,Map,Promise,Array,ArrayBuffer]){const d=Object.getOwnPropertyDescriptor(C,Symbol.species);console.log(C.name,d.get.name,d.get.length,d.enumerable,d.configurable,d.set)}
