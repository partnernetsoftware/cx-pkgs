const mk=n=>({[Symbol.dispose](){console.log('disp',n)},n}); const am=n=>({async [Symbol.asyncDispose](){await 0;console.log('adisp',n)}});
{ using a=mk('a'); using b=mk('b'); console.log(a.n,b.n) }
function f(){ using q=mk('q'); return 'ret' } console.log(f());
try{ using t=mk('t'); throw new Error('E') }catch(e){ console.log(e.message) }
for(using x of [mk(1),mk(2)]){ console.log('in',x.n); if(x.n===1)continue; break }
await (async()=>{ await using z=am('z'); using n=null; console.log('body') })();
const tag=(s,...v)=>[s.slice(),s.raw.slice(),v]; console.log(tag`a${1}\n${2}c`, tag`\u{1F600}x`); console.log(String.raw`\n${5}x`, ({t(s){return this.q+s[0]},q:'Q'}).t`z`);
const same=()=>tag2`x`; const tag2=s=>s; console.log(same()===same());
using top=mk('top'); console.log('end');
