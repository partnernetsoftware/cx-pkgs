const t=(n,f)=>{try{console.log(n,f())}catch(e){console.log(n,e.name,e.code,e.message)}};
for(const v of ["a",1,NaN,-0.9,-1,-1.5,-Infinity,undefined,null,{}])t("sleep",()=>Bun.sleepSync(v));
for(const o of [undefined,null,1,NaN,{},new Blob(["a"]),Bun.file("/etc/passwd"),"a",[]])t("hash",()=>Bun.hash(o));
for(const s of [0,1,-1,1.5,2**53,2**63,2**64,2**65,Infinity,-Infinity,NaN,-(2**63),-(2**64),5n,-5n,2n**64n+1n,"1",null,undefined,{},true])for(const k of ["wyhash","crc32","xxHash3","xxHash64","murmur32v3"])t("seed "+String(s)+k,()=>Bun.hash[k]("abc",s));
