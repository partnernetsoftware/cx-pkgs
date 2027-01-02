// Names and values of headers, good and bad.
const t=f=>{try{console.log(f())}catch(e){console.log(e.name,e.message)}};const h=new Headers;
for(const k of ["A","a","constructor","__proto__","x y","","Ä","X-Foo","toString","Content-Type",Symbol("s"),5,null])for(const v of ["v"," v ","\tv","v\n","a\nb","","é","€","a\0b"," ",5,null,undefined])t(()=>{h.append(k,v);return JSON.stringify([h.get(k),h.has(String(k).toUpperCase())])});
t(()=>JSON.stringify([...h]));t(()=>JSON.stringify(h.toJSON()));for(let i=0;i<600;i++)h.set("Key-"+i,"v");t(()=>h.get("kEY-599"));
