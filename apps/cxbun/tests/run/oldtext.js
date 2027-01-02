// every encoding of TextDecoder on systematic and random bytes, whole, in pieces and fatal
let seed=7;const rnd=n=>(seed=(seed*1103515245+12345)%2147483648,Math.floor(seed/65536)%n);
const h=s=>{let a=5381;for(let i=0;i<s.length;i++)a=(a*33^s.charCodeAt(i))>>>0;return a.toString(16)+"/"+s.length};
const E="ibm866 iso-8859-2 iso-8859-3 iso-8859-6 iso-8859-8-i iso-8859-16 koi8-u macintosh windows-874 windows-1252 windows-1255 windows-1258 x-mac-cyrillic x-user-defined gbk gb18030 big5 euc-jp shift_jis euc-kr iso-2022-jp utf-8 utf-16le utf-16be".split(" ");
for(const e of E){const D=new TextDecoder(e),o=[];
 const all=[];for(let a=128;a<256;a++)for(let b=0;b<256;b++)all.push(a,b,65);o.push(h(D.decode(new Uint8Array(all))));
 if(e==="gb18030"){const q=[];for(let a=0x81;a<0x85;a++)for(let b=0x30;b<0x3a;b++)for(let c=0x81;c<0xff;c++)for(let d=0x30;d<0x3a;d++)q.push(a,b,c,d);for(let k=0;k<4000;k++)q.push(0x81+rnd(126),0x30+rnd(10),0x81+rnd(126),0x30+rnd(10));o.push(h(D.decode(new Uint8Array(q))))}
 if(e==="euc-jp"){const q=[];for(let a=0xa0;a<256;a++)for(let b=0xa0;b<256;b++)q.push(0x8f,a,b);o.push(h(D.decode(new Uint8Array(q))))}
 const pick=e==="iso-2022-jp"?[0x1b,0x1b,0x24,0x28,0x42,0x40,0x4a,0x49,0x30,0x6c,0x21,0x7e,0x5c,0x0e,0x80,0x1b]:null;
 let bad=0;for(let r=0;r<400;r++){const n=1+rnd(12),b=new Uint8Array(n);for(let i=0;i<n;i++)b[i]=pick?pick[rnd(16)]:rnd(3)?128+rnd(128):rnd(128);
  const w=D.decode(b);let s="";const d=new TextDecoder(e);for(let i=0;i<n;){const k=1+rnd(3);s+=d.decode(b.subarray(i,i+k),{stream:true});i+=k}s+=d.decode();
  let f;try{f=new TextDecoder(e,{fatal:true}).decode(b)}catch(x){f=x.name+x.code+x.message}
  o.push(h(w+"|"+s+"|"+f));}
 console.log(e,h(o.join()),o.slice(0,2).join(" "));}
for(const l of [" GBK ","\u212aoi8-r","","latin-1","REPLACEMENT","unicodefffe"])try{console.log(new TextDecoder(l).encoding)}catch(x){console.log(x.name,x.code,x.message)}
