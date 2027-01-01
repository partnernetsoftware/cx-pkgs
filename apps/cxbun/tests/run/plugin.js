const zed = require("path").join(require("os").tmpdir(), "cxbun-plugin-" + process.pid + ".zed");
console.log(Object.keys(Bun.plugin), typeof Bun.plugin.clearAll, Bun.plugin.length);
const r=Bun.plugin({name:'a',setup(b){console.log(Object.keys(b).sort().join());b.module('virt/a',()=>({loader:'object',exports:{x:1,default:2}}));b.module('virt/b',()=>({loader:'ts',contents:'export const y:number=5;export default 7'}));
b.onLoad({filter:/\.zed$/},a=>{console.log('load',Object.keys(a).join(),a.loader);return{contents:'module.exports='+JSON.stringify(require('fs').readFileSync(a.path,'utf8')),loader:'js'}});
b.onResolve({filter:/^magic:/},a=>{console.log('res',Object.keys(a).join(),a.kind);return{path:zed}});return 1}});
console.log(r);require('fs').writeFileSync(zed,'hello');
console.log(require('virt/a'),require('virt/b'),require(zed));try{console.log(require('magic:q'))}catch(e){console.log(e.message)}
import('virt/a').then(async m=>{console.log(m);console.log(await import('virt/b'));try{Bun.plugin({})}catch(e){console.log(e.name,e.message)}try{Bun.plugin(1)}catch(e){console.log(e.name,e.message)}});
process.on("exit", () => require("fs").unlinkSync(zed));
