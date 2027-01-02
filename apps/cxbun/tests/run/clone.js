const t=(n,f)=>{try{console.log(n,f())}catch(e){console.log(n,e.name,e.code,e.message)}};
const C=structuredClone,{BlockList,SocketAddress}=require("net");
const b=C(new Blob(["abc"],{type:"text/plain"}));t("blob",()=>[b instanceof Blob,b.size,b.type]);console.log(await b.text?.());
const f=C(new File(["xy"],"n.txt",{lastModified:5}));t("file",()=>[f instanceof File,f.name,f.lastModified,f.size]);
const g=C(Bun.file(__filename));t("bunfile",()=>[g.name===__filename,g.size>0]);
const l=new BlockList;l.addAddress("1.2.3.4");const m=C(l);t("blocklist",()=>[m instanceof BlockList,m.check("1.2.3.4"),m.rules]);l.addAddress("5.6.7.8");t("shared",()=>m.check("5.6.7.8"));
t("headers",()=>C(new Headers));t("url",()=>C(new URL("http://a")));t("fn",()=>C(()=>1));t("req",()=>C(new Request("http://a")));t("fd",()=>C(new FormData));t("nested",()=>{const x=C({a:[new Blob(["q"])]});return x.a[0].size});
t("dom",()=>{const e=C(new DOMException("m","AbortError"));return [e.name,e.message,e instanceof DOMException]});t("sa",()=>C(new SocketAddress({address:"1.1.1.1"})));t("dup",()=>{const q=new Blob(["1"]),r=C([q,q]);return r[0]===r[1]});
t("port",()=>C(new MessageChannel().port1));t("archive",()=>C(new Bun.Archive({a:"1"})));t("rs",()=>C(new ReadableStream));
