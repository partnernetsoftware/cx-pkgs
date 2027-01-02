import * as s from "./s.mjs"; console.log(s, Object.keys(s)); const q=await import("./p.mjs"); console.log(s.q, q.q); q.setq(4); console.log(s.q,q.q,q.qq)
