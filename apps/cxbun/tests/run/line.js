// the arguments of console.log make one line, whose length says where an array is broken; ArrayBufferSink; semver
console.log("x".repeat(85),[1,2]);console.log("x".repeat(75),[1,2]);console.log("x".repeat(81),[1,2],{a:1},[1,2]);console.log("x".repeat(60),[1,2,3,4,5,6,7,8,9]);console.log([1,2,3,4,5,6,7,8],[1,2,3,4,5,6,7,8],[1,2,3,4,5,6,7,8],[1,2,3,4,5,6,7,8]);console.log("%s",["x".repeat(85)],[1,2]);console.log("x".repeat(81)+"\n",[1,2]);console.log({a:"x".repeat(81)},[1,2]);console.log("%s "+"x".repeat(85),5,[1,2]);console.log(["x".repeat(85)],[1,2],[3]);console.log("x".repeat(40),"y".repeat(40),[1]);console.log(5,"x".repeat(90),null,["a"]);
for(const n of [72,73,74,75])console.log("x".repeat(n),[1,2]);for(const n of [72,73,74])console.log("x".repeat(n-1),"y",[1,2]);for(const n of [23,24,25,26,36,37,38,39,73,74,75])console.log("日".repeat(n),[1,2]);for(const n of [72,73,74])console.log(new String("x".repeat(n)),[1,2]);for(const n of [65,66,67,68,69,70,71,72,73,74])console.log("%s"+"x".repeat(n),"ab",[1,2]);for(const n of [68,70,71,72,73,74,80])console.log("%d"+"x".repeat(n),1,[1,2]);for(const n of [68,70,71,72,73,74,80])console.log("%o"+"x".repeat(n),[1],[1,2]);
for(const n of [60,62,64,66,68,70,72,74,76])console.log([1,2],"x".repeat(n),[1,2]);for(const n of [60,66,70,72,74,76])console.log("x".repeat(n),[1,2],"y",[1,2]);
for(const n of [60,70,72,73,74,75,76,77,78,79,80])console.log(["x".repeat(n)],[1,2]);
for(const n of [60,70,71,72,73,74,75,76,77,78,79,80])console.log(["x".repeat(n),1],[1,2]);
for(const n of [50,60,66,67,68,69,70,71,72,73,74])console.log("x".repeat(n),[1]);
const t=(f)=>{try{console.log("-",f())}catch(e){console.log("-",e.name,e.code,e.message)}};const {satisfies:s,order:o}=Bun.semver;
t(()=>s());t(()=>s("1.2.3"));t(()=>s("1.2.3",undefined));t(()=>s("1.2.3",null));t(()=>s("1.2.3","undefined"));t(()=>s(undefined,"*"));t(()=>s(5,"*"));t(()=>s("5.0.0",5));t(()=>s(Symbol("a"),"*"));t(()=>s({toString(){return "1.0.0"}},"1"));t(()=>s("1.0.0",["1"]));
t(()=>o());t(()=>o("1.0.0"));t(()=>o("1.0.0",undefined));t(()=>o(1,1));t(()=>o("x","1.0.0"));t(()=>o("1.0.0","x"));t(()=>s.length+s.name+o.length+o.name);
const A=()=>new Bun.ArrayBufferSink;
t(()=>{const k=A();return [k.start(),k.write("ab"),k.flush(),k.end(),k.end()]});t(()=>{const k=A();return [k.start({stream:true}),k.write("aé"),k.flush(),k.flush(),k.write(new Uint8Array([1])),k.end()]});
t(()=>{const k=A();return [k.start({asUint8Array:true}),k.write("aé"),k.write(new Uint16Array([1])),k.write(new ArrayBuffer(1)),k.end(),k.write("z"),k.end()]});
t(()=>{const k=A();return [k.start({asUint8Array:true,stream:true}),k.write("a"),k.flush(),k.write("b"),k.end(),k.flush()]});
t(()=>{const k=A();return k.write()});t(()=>{const k=A();return k.write(5)});t(()=>{const k=A();return k.write(null)});t(()=>{const k=A();return k.write({})});t(()=>{const k=A();k.write("a");k.start();return k.end()});t(()=>{const k=A();k.write("a");return k.close()});t(()=>A());t(()=>Object.prototype.toString.call(A()));t(()=>Bun.ArrayBufferSink);t(()=>Bun.ArrayBufferSink.length+Bun.ArrayBufferSink.name);t(()=>{const k=A();k.start({highWaterMark:"x"});k.start({highWaterMark:-1});k.start(5);k.start(null);return k.end()});t(()=>A().write.call({},"a"));t(()=>{const k=A();k.write("\ud800");return k.end()});t(()=>{const k=A();k.start({stream:true});return k.end()});t(()=>{const k=A();k.start({stream:true});k.write("q");k.flush();return k.end()});t(()=>[A().ref(),A().unref()]);t(()=>A().sinkId);
{
const A=()=>new Bun.ArrayBufferSink;const t=(f)=>{try{console.log(f())}catch(e){console.log(e.name,e.code,e.message)}};
for(const m of ["write","flush","end","start","close","ref","unref","sinkId"])t(()=>{const k=A();k.write("q");k.close();return m=="sinkId"?k.sinkId:k[m]("a")});
t(()=>{const k=A();k.start({stream:true});k.write("a");k.end();k.write("b");return [k.flush(),k.end()]});
t(()=>{const k=A();k.start({asUint8Array:true});k.write("a");k.end();k.start({stream:1});k.write("b");return [k.flush(),k.end()]});
t(()=>{const k=A();k.start({asUint8Array:1});k.write("a");return k.end()});
t(()=>{class S extends Bun.ArrayBufferSink{};const s=new S;s.write("x");return [s instanceof S,s.end()]});
t(()=>{const k=A();k.write("x");return [k.end(5),k.flush(true)]});
t(()=>["write","flush","end","start","close"].map(k=>A()[k].length));t(()=>A()._getFd());t(()=>new Bun.ArrayBufferSink(1).write(new Blob(["a"])));
}{
const {satisfies:s}=Bun.semver;
for(const r of ["latest","undefined","null","foo","u","x1","&&",">=1 && <2","1.2.3.4","[object Object]","a b","","  ","^","~",">","=","v","vx","v1","!1","-","--","1 foo","foo 1","foo || 1","foo || 2","#","next","é","1.2.3 é","undef","nul","n","un","ne","la","!","@","/","(",")",",","1,2",";","5x"]) console.log(JSON.stringify(r),s("1.2.3",r),s("1.2.3-a",r));
}
{
const show=(v,l)=>{for(const f of ["%s","%d","%i","%f","%j"])try{console.log(f+"|",v)}catch(e){console.log("threw",e.name,e.message)}};
for(const [n,v] of Object.entries({o:{a:1},a:[1,2],aa:[[1]],s:Symbol("x"),n:null,u:undefined,z:-0,b:5n,t:true,str:"Error",ts:{toString(){return "T"}},vo:{valueOf(){return 7.5}},m:new Map([[1,2]]),np:Object.create(null),n1:[null,1],so:new String("q"),no:new Number(3.7),r:/x/,hex:"0x10",sp:" 12 ",e:"1e3",inf:Infinity,big:1e21,fl:1.5,neg:-1.5,half:"12abc",em:"",j:"1.50"})){console.log(n);show(v)}
console.log("%s");console.log("%s %s","a");console.log("%","a");console.log("%%","a");console.log("%%s","a");console.log("%x","a");console.log("%c a","color:red","z");console.log("100%",5);console.log("%5d",5);
}
