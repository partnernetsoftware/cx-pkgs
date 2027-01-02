// Bun.inspect.table and console.table: the table of Bun's src/jsc/ConsoleObject.rs (TablePrinter). Every cell is read and printed once.
const U = undefined, TE = TypeError, O = Object;
const isObject = v => typeof v === "object" ? v !== null : typeof v === "function";
const width = s => G.Bun.stringWidth(s, { ambiguousIsNarrow: true });
const isMap = v => N.cls(v) === 9;
const names = o => N.ownKeys(o).filter(k => typeof k === "string" && O.getOwnPropertyDescriptor(o, k)?.enumerable);
const rep = (c, n) => c.repeat(Math.max(0, n));
const table = (data, props, o) => {
  const how = { depth: o.depth, compact: o.compact ?? true, sorted: o.sorted, colors: o.colors };
  const columns = [{ name: " ", width: 1 }], rows = [], keyed = isMap(data);
  let values = -1;
  if (keyed) columns.push({ name: "Key", width: 1 });
  if (props) for (const p of Array.prototype.slice.call(props)) columns.push({ name: String(p), width: 1 });
  const cell = v => { const text = N.inspect(v, { ...how, raw: typeof v === "string" || v instanceof String }); return { text, width: width(text) }; };
  const collect = (key, v) => {
    const row = { key, cells: [], value: U };
    columns[0].width = Math.max(columns[0].width, width(key));
    rows.push(row);
    if (keyed) {
      const k = cell(v[0]), x = cell(v[1]);
      columns[1].width = Math.max(columns[1].width, k.width);
      values = Math.max(values, 0, x.width);
      row.cells.push(k); row.value = x;
      return;
    }
    if (isObject(v)) {
      if (props) {
        for (const c of columns.slice(1)) {
          const x = O.hasOwn(v, c.name) ? cell(v[c.name]) : U;
          if (x) c.width = Math.max(c.width, x.width);
          row.cells.push(x);
        }
        return;
      }
      for (const k of names(v)) {
        let i = columns.findIndex((c, i) => i && c.name === k);
        if (i < 0) i = columns.push({ name: k, width: 1 }) - 1;
        const x = cell(v[k]);
        columns[i].width = Math.max(columns[i].width, x.width);
        row.cells[i - 1] = x;
      }
    } else if (!props) {
      row.value = cell(v);
      values = Math.max(values, 1, row.value.width);
    }
  };
  if (typeof data[Symbol.iterator] === "function") { let n = 0; for (const v of data) collect(String(n++), v); } else for (const k of names(data)) collect(k, data[k]);
  const last = values < 0 ? -1 : columns.push({ name: "Values", width: values }) - 1;
  for (const c of columns) c.width = Math.max(c.width, width(c.name));
  const rule = (a, b, c) => a + columns.map(c => rep("\u2500", c.width + 2)).join(b) + c + "\n";
  const [on, off] = o.colors ? ["\x1b[0m\x1b[1m", "\x1b[0m"] : ["", ""];
  let s = rule("\u250c", "\u252c", "\u2510");
  s += "\u2502" + columns.map(c => " " + on + c.name + off + rep(" ", c.width - width(c.name) + 1)).join("\u2502") + "\u2502\n" + rule("\u251c", "\u253c", "\u2524");
  for (const r of rows) {
    s += "\u2502" + rep(" ", columns[0].width - width(r.key) + 1) + r.key + " ";
    for (let i = 1; i < columns.length; i++) { const c = columns[i], x = i === last ? r.value : r.cells[i - 1]; s += "\u2502" + (x ? " " + x.text + rep(" ", c.width - x.width + 1) : rep(" ", c.width + 2)); }
    s += "\u2502\n";
  }
  return s + rule("\u2514", "\u2534", "\u2518");
};
// Bun.inspect.table: the depth of its options counts from the other end, as in Bun
const inspectTable = function table(data, properties, options) {
  return shown(data, properties, options);
};
const shown = (data, props, o) => {
  if (!isObject(data)) return "";
  if (!Array.isArray(props)) { o = props; props = U; }
  const r = N.inspectOptions(isObject(o) ? o : U, 5);
  r.depth = 5 - Math.min(5, r.depth);
  return table(data, props, r);
};
return { inspectTable, table: (data, props) => table(data, Array.isArray(props) ? props : U, { depth: 5 }) };
