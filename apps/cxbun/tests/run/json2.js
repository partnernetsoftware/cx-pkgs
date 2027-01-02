// strings with escapes in a long text need room for themselves only
const one = JSON.stringify({ a: "x\n\"\\\u0001é", b: "\ud800" }), many = "[" + Array(20000).fill(one).join(",") + "]", v = JSON.parse(many);
console.log(v.length, JSON.stringify(v[19999]) === one, process.memoryUsage().rss < 1e9);
for (const s of ['"a\\n"', '"a\\', '"a\\"', '"\\u00e9\\u12"', '"\\', '"ab\\"c"', '["\\\\","\\\\\\""]', '"\\x"', '"a\\nb', '{"a\\tb":"\\/"}', '"a\\\nb"']) try { console.log(JSON.stringify(JSON.parse(s))); } catch (e) { console.log(e.message); }
