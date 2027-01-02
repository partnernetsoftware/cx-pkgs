// Bodies whose stream was asked for stay bytes: routes, lengths. What server.fetch and locked streams say.
const o={a:()=>{const r=new Response("héllo");r.body;return r},b:()=>{const r=new Response("hello");return r.clone()},c:()=>{const r=new Response("hello");r.body;return r.clone()},d:()=>{const r=new Response("hello");return new Response(r.clone().body,r)},e:()=>new Response(new ReadableStream({start(c){c.enqueue("s");c.close()}})),f:()=>{const r=new Response(new Uint8Array([65]));r.body;return r},g:()=>{const r=new Response(new Blob(["x"]));r.body;return r}};
for(const k in o){try{const s=Bun.serve({port:0,routes:{"/":o[k]()},fetch:()=>o[k]()});const r=await fetch(s.url);console.log(k,r.headers.get("content-type"),r.headers.get("content-length"),await r.text());const q=await fetch(s.url+"x");console.log(k,q.headers.get("content-type"),q.headers.get("content-length"),await q.text());s.stop(true)}catch(e){console.log(k,e.name,e.code,e.message)}}

const S2=()=>new ReadableStream({start(c){c.enqueue("ab");c.close()}});
for(const C of [b=>new Response(b),b=>new Request("http://a",{method:"POST",body:b,duplex:"half"})]){let s=S2();s.getReader();try{C(s);console.log("ok")}catch(e){console.log(e.name,e.code,e.message)}
s=S2();const r=s.getReader();await r.read();r.releaseLock();try{C(s);console.log("ok")}catch(e){console.log(e.name,e.code,e.message)}}
const srv2=Bun.serve({port:0,fetch:()=>new Response("a")});for(const v of [{},5,null,undefined,Symbol("a"),"",[],true,()=>1,5n])try{console.log(typeof await srv2.fetch(v))}catch(e){console.log(e.name,e.code,e.message)}
process.exit(0);
