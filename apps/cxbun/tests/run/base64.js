const t=f=>{try{const r=f();console.log(JSON.stringify(r))}catch(e){console.log(e.name,e.message)}};
const U=Uint8Array,u=n=>new U(n);
for(const s of["Zg=","Z","Zg==x","Z!","Zh==","Zg==","Zm9v","Zm9vZ","Zm9vZg"," Zm9 v Zg = = ","=","Zg=="+"=","Zm=9"])for(const l of["loose","strict","stop-before-partial"]){t(()=>U.fromBase64(s,{lastChunkHandling:l}));t(()=>{const b=u(5);try{return[b.setFromBase64(s,{lastChunkHandling:l}),b]}catch(e){return[e.name+e.message,b]}})}
t(()=>U.fromBase64(1));t(()=>U.fromBase64("",null));t(()=>U.fromBase64("",1));t(()=>U.fromBase64("",{alphabet:"x"}));t(()=>U.fromBase64("",{alphabet:null}));t(()=>U.fromBase64("",{lastChunkHandling:"x"}));t(()=>U.fromBase64("+/",{alphabet:"base64url"}));t(()=>U.fromBase64("-_-_",{alphabet:"base64url"}));
t(()=>u(2).setFromBase64(1));t(()=>u(2).setFromBase64("",2));t(()=>u(2).setFromBase64("",{alphabet:"x"}));t(()=>u(2).setFromBase64("",{lastChunkHandling:"x"}));
t(()=>u(2).setFromBase64.call([],""));t(()=>u(2).setFromHex.call([],""));t(()=>u(2).toHex.call([]));t(()=>u(2).toBase64.call([]));
t(()=>u(2).toBase64(1));t(()=>u(2).toBase64(null));t(()=>u(2).toBase64({alphabet:"x"}));t(()=>u(2).toBase64({alphabet:"base64url"}));t(()=>u(2).toBase64({omitPadding:1}));
for(const s of["a","abc","zz","abzz","abcdef",""]){t(()=>U.fromHex(s));t(()=>{const b=u(2);try{return[b.setFromHex(s),b]}catch(e){return[e.name+e.message,b]}})}
t(()=>u(2).setFromHex(1));t(()=>U.fromHex(1));t(()=>u(0).setFromHex("zz"));t(()=>u(0).setFromHex("z"));t(()=>u(0).setFromBase64("!"));
const d=u(3);structuredClone(d.buffer,{transfer:[d.buffer]});t(()=>d.setFromHex(""));t(()=>d.setFromBase64(""));t(()=>d.toHex());t(()=>d.toBase64());
t(()=>[U.fromBase64.length,U.fromHex.length,d.setFromBase64.length,d.setFromHex.length,d.toBase64.length,d.toHex.length]);
