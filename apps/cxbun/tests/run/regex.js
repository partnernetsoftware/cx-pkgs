// regular expressions: what each pattern finds or why it is refused, then 4,000 made at random
const t=(n,f)=>{try{const v=f();console.log(n,typeof v==="string"?JSON.stringify(v):v)}catch(e){console.log(n,e.name+": "+e.message)}};
t("up",()=>["ǆ","ß","ŉ","ΐ","ᾳ","ﬁ","ꭰ","𐐨","ա","ı"].map(x=>x.toUpperCase()).join("|"));
t("low",()=>["İ","Σ","ΑΣ","Ꭰ","𐐀","ẞ","Ა"].map(x=>x.toLowerCase()).join("|"));
t("nfc",()=>"e\u0301\u1100\u1161\u11a8".normalize()); t("nfd",()=>"é각ǖ".normalize("NFD").length); t("nfkc",()=>"ﬁ①Å".normalize("NFKC"));t("nfkd",()=>"ﷺ".normalize("NFKD").length);
t("bad",()=>"a".normalize("x"));
for(const s of ["\\p{L}","\\p{Script=Greek}","\\p{scx=Deva}","\\p{Emoji}","\\P{Lu}","\\p{gc=Nd}","[\\p{L}--[a-z]]","[\\w&&\\d]","\\p{RGI_Emoji}","[\\q{abc|d}x]","(?i:a)b","(?<a>x)|(?<a>y)","\\p{Foo}","[[a-z]&&[aeiou]]","\\p{lu}","(?-i:a)B","[^\\p{L}]","\\u{1F600}","[a-\\d]","\\-","{","a{1","]","(?<𝒜>.)","\\k<a>","(?<a>.)\\k<a>","[(]","a**","\\1(a)","(?=a)*","x{2,1}","\\c","[\\c]","[\\b]","\\u{110000}","(?<a>.)(?<a>.)","(?ii:a)","(?i-i:a)","(?<=a)*"]) for(const f of ["","u","v","i","iu"]) { let r; try{const m=new RegExp(s,f).exec("aB1Ωअ😀é abcd x\u212aſ"); r=m?JSON.stringify([m.index,...m]):null}catch(e){r=e.message} console.log(s,f,r); }
t("ic",()=>["K/iu".length,/\u212a/i.test("k"),/\u212a/iu.test("k"),/ſ/i.test("s"),/ſ/iu.test("s"),/[^x]/iu.test("X"),/\w/iu.test("ſ"),/\W/iu.test("ſ"),/ß/iu.test("ẞ"),/Σ/i.test("ς"),/ǅ/i.test("ǆ"),/[ǅ]/i.test("Ǆ"),/\u0390/i.test("\u1fd3"),/\u0390/ui.test("\u1fd3")]);
{
let s = 5; const R = n => (s = (Math.imul(s, 1103515245) + 12345) >>> 0, (s >>> 8) % n), P = a => a[R(a.length)];
const at = ["a","b","c","A","B","k","K","s","\\w","\\W","\\d","\\D","\\s","\\b","\\B","^","$",".","é","É","ß","ſ","σ","Σ","ς","\u212a","😀","\\u{1F600}","\\ud83d","\\u0061","\\x41","[a-c]","[^a-c]","[^]","[]","[\\w-z]","[\\d-]","[k-s]","[σ]","[^é]","\\1","\\2","\\3","\\k<n>","\\0","\\01","\\8","\\c","\\cA","[\\b]","[\\c1]","[\\c]","\\-","]","}","{","{1","a{,2}","\\p{Lu}","\\P{Lu}","[\\p{L}]","[^\\P{Lu}]","[[a-c]--b]","[\\w&&\\D]","[\\q{ab|c}]","[^\\q{a|b}]","[a--b]","[a-c--b]","[a&&&b]","[(]","[a|b]","[!!]","\\/","/","\\_","[\\-a]","[a-\\d]","[😀-😂]","[b-a]", "\\u", "\\x", "\\u{110000}","\\u{}","(?<=a)","(?<!b)","(?=a)","(?!b)"];
const q = ["*","+","?","{2}","{1,2}","{0}","{0,1}","{2,}","{3,1}","*?","+?","??","{1,2}?","{2,}?","{0,3}","{1,3}"];
const g = d => { let n = 1 + R(3), o = ""; while (n--) { const k = R(12); let t; if (k < 7 || d > 3) t = P(at); else t = P(["(","(","(?:","(?=","(?!","(?<=","(?<!","(?<n>","(?i:","(?-i:","(?s-m:","(?m:","(?<é>","(?i-i:","(?<1>"]) + g(d + 1) + (R(4) ? "" : "|" + g(d + 1)) + ")"; if (R(3) == 0) t += P(q); o += t; } return R(5) ? o : o + "|" + g(d + 1); };
const tx = ["a","b","c","A","B","k","K","s","S","1","_"," ","\n","é","É","ß","ſ","σ","Σ","ς","\u212a","😀","\ud83d","\ude00","-","ab","aa","bb","abab"];
const N = 4000; let sum = require("crypto").createHash("sha256");
for (let i = 0; i < N; i++) {
  const p = g(0), f = P(["","i","u","v","iu","iv","m","s","g","imsu","y","d"]); let t = ""; for (let k = R(9); k-- > 0;) t += P(tx);
  let r; try { const e = new RegExp(p, f); const m = e.exec(t); r = m && [m.index, [...m], m.groups && { ...m.groups }, e.lastIndex]; if (f == "g") r = [t.replace(e, "<$&>"), t.split(e)]; } catch (e) { r = e.message; }
  sum.update([JSON.stringify([p, f, t]), JSON.stringify(r)].join(" ") + "\n"); if (i % 200 == 199) { console.log(i, sum.digest("hex").slice(0, 16)); sum = require("crypto").createHash("sha256"); }
}
}
