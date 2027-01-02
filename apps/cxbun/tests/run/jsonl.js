// Bun.JSONL
const show = v => console.log(v);
show(Bun.JSONL.parse('{"a":1}\n{"b":[1,2]}\n"x"\n5\nnull\n'));
show(Bun.JSONL.parse(""));
show(Bun.JSONL.parse('1\r\n2\r\n\n3'));
show(Bun.JSONL.parse(new TextEncoder().encode('\ufeff{"ä":"ö€😀"}\n')));
for (const t of ['{"a":1}\n{"b":', "x\n", '1\n2\nbad\n3\n', '{"a":1} {"b":2}\n']) {
  try { show(Bun.JSONL.parse(t)); } catch (e) { console.log(e.name, e.message); }
  const r = Bun.JSONL.parseChunk(t);
  console.log(r.values, r.read, r.done, r.error?.name);
}
const bytes = Buffer.from('{"a":"é"}\n{"b":2}\n{"c"');
let r = Bun.JSONL.parseChunk(bytes);
console.log(r.values, r.read, r.done, r.error);
r = Bun.JSONL.parseChunk(bytes, 11);
console.log(r.values, r.read, r.done);
r = Bun.JSONL.parseChunk(bytes, 0, 11);
console.log(r.values, r.read, r.done);
let all = [], rest = "";
for (const part of ['{"n":', '1}\n{"n"', ':2}\n{"n":3}']) { const c = Bun.JSONL.parseChunk(rest += part); all.push(...c.values); rest = rest.slice(c.read); }
console.log(all, JSON.stringify(rest));
for (const v of [undefined, null, 5, {}]) try { show(Bun.JSONL.parse(v)); } catch (e) { console.log(e.name, e.message); }
console.log(Object.prototype.toString.call(Bun.JSONL), Object.keys(Bun.JSONL));
