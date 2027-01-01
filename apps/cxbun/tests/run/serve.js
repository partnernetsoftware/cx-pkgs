// Bun.serve reads heads of many lines, heads and bodies in pieces, and trailers: what bun 1.5.0 prints is in serve.txt.
import net from 'net';
const s=Bun.serve({port:0,async fetch(q){return new Response(new URL(q.url).pathname+' '+[...q.headers].length+' '+(await q.text()))}});
const H=Array.from({length:80},(_,i)=>`x-${i}: ${i}\r\n`).join('');
const raw=parts=>new Promise(r=>{let b='';const c=net.connect(s.port,'127.0.0.1',async()=>{for(const p of parts){c.write(p);await new Promise(r=>setTimeout(r,15))}});c.on('data',d=>b+=d);c.on('close',()=>r(b.slice(b.indexOf('\r\n\r\n')+4).replace(/\r/g,'')))});
console.log(await raw([`GET /many HTTP/1.1\r\nHost: h\r\nConnection: close\r\n${H}\r\n`]));
console.log(await raw([`GET /spl`,`it?a=1 HTT`,`P/1.1\r\nHo`,`st: h\r\nConnection: cl`,`ose\r\n\r`,`\n`]));
console.log(await raw([`POST /a HTTP/1.1\r\nHost: h\r\nContent-Length: 2\r\n${H}\r\nhiPOST /b HTTP/1.1\r\nHost: h\r\nConnection: close\r\nContent-Length: 1\r\n\r\nx`]).then(t=>t.replace(/Date: .*/g,'')));
console.log(await raw([`POST /t HTTP/1.1\r\nHost: h\r\nTransfer-Encoding: chunked\r\n\r\n2\r\nhi\r\n0\r\nX-T: 1\r\n\r\nGET /after HTTP/1.1\r\nHost: h\r\nConnection: close\r\n\r\n`]).then(t=>t.replace(/Date: .*/g,'')));
console.log((await (await fetch(s.url+'big',{headers:Object.fromEntries(H.trim().split('\r\n').map(l=>l.split(': ')))})).text()));s.stop(true);
