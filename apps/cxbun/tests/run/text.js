import fs from "node:fs"; import net from "node:net";
const q=x=>console.log(JSON.stringify(String(x)));
q(async x=>x);q(async function(){});q(x=>({}));q(x=>y=>x+y);q((x=>y=>x+y)(1));q(Function.prototype);q(EventTarget);q(console.log);q(setTimeout);q(Promise.resolve.bind(Promise));
class B extends A0(){#p(){} static async q(){} constructor(){super()} t=()=>1; g(){return [this.#p,this.t]}} function A0(){return Object}
q(B);q(B.q);q(new B().g()[0]);q(new B().t);q(process.nextTick);q(structuredClone);q(Error);q(require);
const o={async m(){},get x(){return 1},*[Symbol.iterator](){}};q(o.m);q(o[Symbol.iterator]);
q( function  foo( a,b ){ if( a ) return 'x'; for(let i=0;i<3;i++) b+=i; return `t${b}` } ); q(new Function('a','b','return a')); q((0,eval)('(function ( x ){ return  x })'));
