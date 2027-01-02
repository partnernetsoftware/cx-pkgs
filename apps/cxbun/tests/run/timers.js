// Timers: their order, intervals that are changed while they run, and net.BlockList.
process.on("warning",w=>console.log(w.name));setTimeout(()=>{},NaN);setTimeout(()=>{},-3);setTimeout(()=>{},2**31);
await new Promise(done=>{const o=[],L=x=>o.push(x);const a=setTimeout(()=>L("a"),40);a.refresh();setTimeout(L,20,"b");const c=setTimeout(()=>L("never"),1);clearTimeout(c);c.refresh();setImmediate(()=>{L("im1");setImmediate(()=>L("im3"))});const x=setImmediate(()=>L("no"));setImmediate(()=>L("im2"));clearImmediate(x);setTimeout(()=>{},100000).unref();
setTimeout(()=>{console.log(o.join(),typeof +a,a.hasRef(),a._repeat,a);done()},120)});
const said=[];    // four timers of their own, printed in one order: which ends first is up to the clock of the system
let ordered;const inOrder=new Promise(r=>ordered=r);const order=[];let c=0;const t=setInterval(()=>{order.push("i");if(++c===3){clearInterval(t);setTimeout(()=>{said[3]=order.join();ordered()},15);return}Bun.sleepSync(25);setTimeout(()=>order.push("t"),10);t.refresh()},20);
let k=0;const r=setTimeout(()=>{if(++k<3)r.refresh();else said[1]="r "+k},3);const q=setTimeout(()=>{if(++k2===1)q._repeat=2;else{clearInterval(q);said[0]="rep "+k2}},2);let k2=0;
const v=setInterval(()=>{v._repeat=null;n++},2);let n=0;setTimeout(()=>said[2]="once "+n,40);
await Promise.all([inOrder,new Promise(r=>setTimeout(r,200))]);console.log(said.join("\n"));
const {BlockList,SocketAddress}=require("net");const b=new BlockList();b.addAddress("fe80::9%eth0","ipv6");b.addSubnet("10.0.0.0",8);b.addRange("1.1.1.1","1.1.1.9");b.addSubnet("::ffff:9.0.0.0",104,"ipv6");console.log(b.rules,b.check("::ffff:10.1.2.3","ipv6"),b.check("9.1.1.1"),b.check("1.1.1.5"),b.check("2.2.2.2"),b.check("x"));
for(const s of ["256","1:2","[1:0::]","0x.0x.0","1.2.3.4:81","x"])console.log(s,SocketAddress.parse(s)?.toJSON());
for(const h of ["this is not","localhost:80","a..b","[127.0.0.1]"])try{Bun.listen({hostname:h,port:0,socket:{data(){}}}).stop();console.log("ok",h)}catch(e){console.log(h,e.code,e.message,e.syscall,e.errno)}
