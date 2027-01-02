const L=(...a)=>console.log(...a);
function mk(name,o={}){let n=0;return {[Symbol.iterator](){return this},next(v){L(name,"next",v,arguments.length);return n++<2?{value:n,done:false}:{value:"end",done:true}},...o}}
function*w(x){try{const r=yield*x;L("ret",r);return r}catch(e){L("caught",e?.message??e);yield "c"}finally{L("fin")}}
let i=w(mk("a"));L(i.next(1),i.next(2),i.next(3),i.next(4));
i=w(mk("b",{throw(e){L("throw",e);return{value:"t",done:false}}}));L(i.next(),i.throw(5),i.next(9));
i=w(mk("c",{throw(e){return{value:"t",done:true}}}));L(i.next(),i.throw(5));
i=w(mk("d",{return(e){L("return",e);return{}}}));L(i.next(),i.throw(5),i.next());
i=w(mk("e",{return(e){L("return",e);return{value:"r",done:false}}}));L(i.next(),i.return(5),i.next());
i=w(mk("f",{return(e){L("return",e);return{value:"r",done:true}}}));L(i.next(),i.return(5),i.next());
i=w(mk("g"));L(i.next(),i.return(6),i.next());
i=w(mk("h",{return(){return 1}}));L(i.next());L(i.return(6));
i=w([1,2]);L(i.next(),i.next(),i.return(3)); i=w("xy");L([...i]);
i=w(mk("k",{next(){return 3}}));L(i.next());
function*inner(){try{const m=yield 1;L("m",m);yield m*2;return "z"}catch(e){L("ic",e);return "q"}finally{L("if")}}
i=w(inner());L(i.next(),i.next(21),i.next());i=w(inner());L(i.next(),i.throw("E"));i=w(inner());L(i.next(),i.return("R"));
async function*ai(){try{const m=yield 1;L("am",m);yield m;return "az"}catch(e){L("aic",e);return "aq"}finally{L("aif")}}
async function*aw(x){try{const r=yield*x;L("aret",r);return r}catch(e){L("acaught",e?.message??e);yield "ac"}finally{L("afin")}}
(async()=>{let i=aw(ai());L(await i.next(),await i.next(7),await i.next(),await i.next());
i=aw(ai());L(await i.next(),await i.throw("E"));i=aw(ai());L(await i.next(),await i.return("R"));
i=aw([1,Promise.resolve(2)]);L(await i.next(),await i.next(),await i.return(Promise.resolve(8)));
i=aw(mk("s",{return(v){return{value:v,done:true}}}));L(await i.next(3),await i.return(4));
i=aw({[Symbol.asyncIterator](){return this},next(v){L("an",v);return{value:Promise.resolve(1),done:false}}});L(await i.next(1));L(await i.throw("x"));L(await i.return("y"));
})();
