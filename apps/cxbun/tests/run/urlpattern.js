// URLPattern: what it makes of patterns, what matches, and its errors
const p=new URLPattern("https://*.ex.com/a/:b(\\d+)?q=*#:h");console.log(p.hostname,p.pathname,p.search,p.hash,p.protocol,p.port,p.username,p.hasRegExpGroups);
console.log(p.exec("https://x.ex.com/a/12?q=3#z"),p.test("https://ex.com/"));console.log(p);console.log(Object.keys(p),URLPattern.length,URLPattern.name,Object.getOwnPropertyNames(URLPattern.prototype),String(p));
console.log(require("url").URLPattern===URLPattern);for(const f of [()=>URLPattern(),()=>p.test.call({}),()=>URLPattern.prototype.hash,()=>new URLPattern(),()=>new URLPattern(1)])try{console.log(f())}catch(e){console.log(e.name,e.message,e.code)}
console.log(new URLPattern({username:"a b",pathname:"/é/:x*"}).exec({pathname:"/é/1/2"}));
for(const c of ["\n","\r","\t","/","%","#","?","@"," ",":","\\","|"]) try{const p=new URLPattern({hostname:"bad"+c.replace(/[:\\?]/,"\\$&")+"hostname"});console.log(JSON.stringify(c),p.hostname)}catch(e){console.log(JSON.stringify(c),e.message)}
for(const h of ["w","W","","xn--iñvalid.com","[::1]","1.2","v"]) try{console.log(h,new URLPattern({hostname:h}).hostname)}catch(e){console.log(h,e.message)}
const u=new URL("https://w/");for(const k of ["hostname","host","pathname","search","hash","username","port","protocol"]){u[k]="9a\n\tb\r:8";console.log(k,u.href)}
const show = (a, ...b) => { try { const p = new URLPattern(...a); console.log(["protocol", "username", "password", "hostname", "port", "pathname", "search", "hash"].map(k => p[k]).join(" | "), b.map(x => { const r = p.exec(...x); return r && { ...r.hostname.groups, ...r.pathname.groups, ...r.search.groups, ...r.hash.groups }; })); } catch (e) { console.log(e.name, e.message); } };
show(["/a/:b", "https://x.y:8443/q/r"], ["https://x.y:8443/a/1"], ["https://x.y/a/1"]);
show([{ pathname: "b/*", baseURL: "https://x.y/a/c?d#e" }], ["https://x.y/a/b/1?z"], [{ pathname: "b/1", baseURL: "https://x.y/a/c" }]);
show(["data\\:foo*"], ["data:foobar"]); show(["https://{sub.}?example.com/{:a-}?:b.(png|jpg)"], ["https://example.com/x-y.png"], ["https://sub.example.com/y.jpg"]);
show([{ pathname: "/:a+/:b*" }, { ignoreCase: true }], [{ pathname: "/A/B/C" }]); show([{ hostname: "[\\:\\:1]" }], ["http://[::1]/"]); show([{ pathname: "/a(\\d" }]); show([{ pathname: "/:a/:a" }]); show([{ pathname: "/:" }]); show([{ pathname: "/(?<x>.)" }]);
show([{ port: "80", protocol: "http" }], ["http://a/"]); show([{ port: "x" }]); show([{ hash: "é" }], [{ hash: "é" }]); show(["a"]); show([{}, "https://a"]); show(["/a", "no"]);
