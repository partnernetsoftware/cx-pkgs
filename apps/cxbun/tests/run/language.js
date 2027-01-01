const out=[]; const p=(...a)=>console.log(a.map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' '));
p(1+2,'a'+1,[1,2,3].map(x=>x*2),{a:1,b:[1,{c:2}]});
let s=0; for(let i=0;i<10;i++){ if(i===3)continue; if(i===8)break; s+=i } p(s);
const fs=[]; for(let i=0;i<3;i++) fs.push(()=>i); p(fs.map(f=>f()));
class A{ #x=1; y=2; static z=3; constructor(a){this.a=a} get x(){return this.#x} set x(v){this.#x=v} inc(){this.#x++; return this} static make(){return new this(9)} }
class B extends A{ constructor(){super(5); this.b=6} inc(){ super.inc(); super.inc(); return this} toString(){return `B(${this.x},${this.a})`} }
const b=new B(); b.inc(); p(String(b), b.x, A.z, B.make() instanceof B, b.y, Object.keys(b));
function* g(){ try{ const r=yield 1; p('got',r); yield* [2,3]; return 4 } finally { p('fin') } }
const it=g(); p(it.next(),it.next('v'),it.next(),it.next(),it.next());
const i2=g(); i2.next(); p(i2.return(7)); p([...g()]);
const {a,b:{c=5,...rest}={},...o}={a:1,b:{d:2,e:3},f:4,g:5}; p(a,c,rest,o);
const [x,,y=9,...z]=[1,2,undefined,4,5]; p(x,y,z);
try{ null.foo }catch(e){ p(e.name) } try{ undefinedVar }catch(e){ p(e.name,e.message) } try{ p(tt); let tt=1 }catch(e){ p(e.name,e.message) }
function f(a,b=a+1,...c){ return [a,b,c,arguments.length,f.length] } p(f(1),f(1,2,3,4));
p('a-b-c'.replace(/-/g,'+'),'2024-01-02'.match(/(\d+)-(\d+)/).slice(1),'aXbX'.split('X'),'x1y22'.replace(/\d+/g,m=>m*2),/(?<y>\d{4})/.exec('in 1999').groups.y,'a,b;c'.split(/[,;]/));
lab: for(const i of [1,2,3]){ for(const j of [1,2,3]){ if(j===2) continue lab; if(i===3) break lab; p(i,j)} }
switch(3){case 1:p('no');case 3:p('three');case 4:p('four');break;default:p('d')}
p(typeof null,typeof undefined,typeof (()=>1),typeof zzz,void 0===undefined,1<2,'b'>'a',NaN!==NaN,0.1+0.2,1e21,1/3,-0,5%3,-5%3,2**10,7>>1,-1>>>0);
const m=new Map([[1,'a'],['k',{}]]); m.set(NaN,1); p(m.size,[...m.keys()].length,m.get(NaN)); const st=new Set([1,1,2]); p([...st]);
let u; p(u?.a?.b, u??'def', b?.x, (()=>{ try{return 'r'}finally{p('f')} })()); u??=3; p(u);
(async()=>{ p('async1'); await null; p('async2'); try{ await Promise.reject(new Error('boo')) }catch(e){p(e.message)} for await(const v of (async function*(){yield 1; yield 2})()) p('av',v); const r=await Promise.all([1,Promise.resolve(2)]); p(r); return 5 })().then(v=>p('done',v));
setTimeout(()=>p('timeout'),5); Promise.resolve().then(()=>p('micro')); p('sync end');
p([3,1,2].sort(),[3,1,10].sort(),[3,1,10].sort((a,b)=>a-b),[1,[2,[3,[4]]]].flat(Infinity),(255).toString(16),(0.5).toFixed(0),(1.005).toFixed(2),(1234.5678).toFixed(2),(25).toString(2),(1e-7).toString(),parseInt('12px'),Number(''),+'0x1f');
p(new Date(0).toISOString(),new Date(2024,0,31,12).getMonth(),Date.UTC(2020,1,29),new Date('2024-02-30T00:00:00Z').getTime(),JSON.stringify({d:new Date(1e12)}));
p([1,2,3].includes(2),[1,2,3].indexOf(4),Array.from({length:3},(_, i)=>i*i),Object.entries({a:1,2:3,1:4}),[..."añ😀"].length,encodeURIComponent('é&'),decodeURIComponent('%E2%82%AC'));
var v1=1; { var v1=2 } p(v1); p((function(){ return typeof this })(), new (class Q { constructor(){ this.q=new.target.name } })().q);
const tagged=Object.freeze({a:1}); try{ tagged.a=2 }catch(e){p(e.message)} p([,1].length, 0 in [,1], delete {a:1}.a, `t${1}${'x'}`);
class WithBlocks{ static x=1; static{ this.q=this.x+1; try{ throw 1 }catch{ this.c=3 } } static r=this.q; static{ const z=5; this.z=z } } console.log(WithBlocks.q,WithBlocks.r,WithBlocks.c,WithBlocks.z);
class WithPrivate{ static #p=7; static{ console.log(#p in WithPrivate, WithPrivate.#p) } }
