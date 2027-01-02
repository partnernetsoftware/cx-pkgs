// iterators over maps and sets whose room is made anew while they run
const out=[];
{ const m=new Map();for(let i=0;i<20;i++)m.set(i,i);const it=m.keys();for(let i=0;i<5;i++)it.next();
  for(let i=0;i<12;i++)m.delete(i);for(let i=20;i<60;i++)m.set(i,i);out.push([...it].join(",")); }
{ const s=new Set([1,2,3]);let n=0;for(const x of s){s.delete(x);if(n++<200)s.add(x+3);}out.push(n,s.size); }
{ const s=new Set([1]);let n=0,l=[];s.forEach(x=>{s.delete(x);if(++n<100){s.add(x+1);l.push(x)}});out.push(n,s.size,l.at(-1)); }
{ const m=new Map();const its=[];let w=0;for(let i=0;i<3000;i++){m.set("k"+i,i);if(i%3)m.delete("k"+(i>>1));if(i%500===0)its.push(m.values());}out.push(m.size,its.map(i=>{let c=0,t=0;for(const v of i){c++;t+=v}return c+":"+t}).join(" ")); }
{ const m=new Map([[1,1],[2,2]]);const it=m.entries();it.next();m.clear();for(let i=0;i<30;i++)m.set(i,i);m.clear();for(let i=5;i<9;i++)m.set(i,i);out.push(JSON.stringify([...it])); }
{ const m=new Map();for(let i=0;i<40;i++){m.set(i,i);}for(let i=0;i<39;i++)m.delete(i);const it=m.keys();for(let i=100;i<140;i++)m.set(i,1);m.delete(39);out.push([...it].length,[...m.keys()].length); }
console.log(out.join("\n"));
