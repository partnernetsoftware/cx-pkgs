// bun:jsc: what a program can ask the engine about itself. The heap is that of cxbun; where the answer tells of a compiler
// that cxbun does not have, it is the one for a function that was never compiled.
const TE = TypeError, KIND = ["Object", "Array", "Function", "Error", "Boolean", "Number", "String", "Symbol", "Date", "Map", "Set", "Promise", "Generator", "Iterator", "GetterSetter", "RegExp", "Arguments", "WeakMap", "WeakSet", "ArrayBuffer", "Uint8Array", "DataView", "BigInt"];
const text = Function.prototype.toString, given = new Map();
// the name of the class of the library that objects with this prototype belong to
const nameOf = (cls, p) => {
  if (cls !== 0 && cls !== 20) return KIND[cls];
  const first = p;
  if (given.has(p)) return given.get(p);
  let name = KIND[cls];
  for (; p; p = Object.getPrototypeOf(p)) { const c = Object.getOwnPropertyDescriptor(p, "constructor")?.value; if (typeof c === "function" && text.call(c).includes("[native code]")) { name = c.name || name; break; } if (N.isProxy?.(p)) break; }
  if (first) given.set(first, name);
  return name;
};
const counts = () => { const l = N.sys.alive(), m = { __proto__: null }; given.clear(); let all = 0; for (let i = 0; i < l.length; i += 3) { const k = nameOf(l[i], l[i + 1]); m[k] = (m[k] ?? 0) + l[i + 2]; all += l[i + 2]; } given.clear(); return [Object.fromEntries(Object.entries(m).sort((a, b) => b[1] - a[1])), all]; };
const used = () => N.sys.heap(), three = n => ({ total: n, peak: n, current: n });
const heapStats = () => {
  const [objectTypeCounts, objectCount] = counts(), n = used(), rss = process.memoryUsage().rss;
  objectTypeCounts.GlobalObject = 1;
  const q = N.sqliteStats();
  if (q[0]) objectTypeCounts.SQLDatabase = q[0];
  return { objectTypeCounts, protectedObjectTypeCounts: { GlobalObject: 1 }, heapSize: n, heapCapacity: n, extraMemorySize: q[2], objectCount, protectedObjectCount: 1, globalObjectCount: 1, protectedGlobalObjectCount: 1, mimalloc: { process: { rss_current: rss, rss_peak: rss }, allocated: three(n), committed: three(rss), heaps: three(1), threads: three(1) } };
};
// the same counts as a snapshot: nodes without the edges between them
const snapshot = type => {
  const [c] = counts(), names = ["<root>", ...Object.keys(c)], nodes = [0, 0, 0, 0];
  let id = 1;
  const more = type === "GCDebugging" ? [0, "0x0", "0x0"] : [];
  nodes.push(...more);
  names.forEach((k, i) => { if (i) for (let n = c[k]; n > 0; n--) { nodes.push(id++, 64, i, 0); for (const x of more) nodes.push(x); } });
  const r = { version: 3, type, nodes, nodeClassNames: names, edges: [], edgeTypes: ["Internal", "Property", "Index", "Variable"], edgeNames: [] };
  if (type === "GCDebugging") { r.roots = []; r.labels = [""]; }
  return r;
};
// the same in the form of V8: every object hangs on the root
const v8text = () => {
  const [c] = counts(), names = Object.keys(c), all = names.reduce((n, k) => n + c[k], 0), strings = ["", "(GC roots)", ...names], nodes = [9, 0, 1, 0, 1, 0, 0, 9, 1, 2, 0, all, 0, 0], edges = [1, 1, 7];
  let id = 3, at = 0;
  names.forEach((k, i) => { const kind = k === "string" ? 2 : k === "Function" ? 5 : k === "RegExp" ? 6 : k === "symbol" ? 12 : 3; for (let n = c[k]; n > 0; n--) { nodes.push(kind, i + 2, id++, 64, 0, 0, 0); edges.push(1, at, 14 + 7 * at++); } });
  const number = n => Array(n).fill("number"), meta = {
    node_fields: ["type", "name", "id", "self_size", "edge_count", "trace_node_id", "detachedness"],
    node_types: [["hidden", "array", "string", "object", "code", "closure", "regexp", "number", "native", "synthetic", "concatenated string", "sliced string", "symbol", "bigint", "object shape"], "string", ...number(5)],
    edge_fields: ["type", "name_or_index", "to_node"],
    edge_types: [["context", "element", "property", "internal", "hidden", "shortcut", "weak"], "string_or_number", "node"],
    trace_function_info_fields: ["function_id", "name", "script_name", "script_id", "line", "column"], trace_node_fields: ["id", "function_info_index", "count", "size", "children"],
    sample_fields: ["timestamp_us", "last_assigned_id"], location_fields: ["object_index", "script_id", "line", "column"],
  };
  return JSON.stringify({ snapshot: { meta, node_count: nodes.length / 7, edge_count: edges.length / 3, trace_function_count: 0 }, nodes, edges, trace_function_infos: [], trace_tree: [], samples: [], locations: [], strings });
};
N.heapSnapshot = (format, encoding) => {
  if (typeof format !== "string" || format === "jsc") return snapshot("Inspector");
  if (format !== "v8") throw new TE('Bun.generateHeapSnapshot() expects "jsc", "v8" or undefined as its first argument');
  if (encoding !== undefined && encoding !== "arraybuffer") throw new TE('Bun.generateHeapSnapshot("v8") expects "arraybuffer" or undefined as its second argument');
  const t = v8text();
  return encoding ? new TextEncoder().encode(t).buffer : t;
};
const at = new Map();
const address = v => { let a = at.get(v); if (!a) { a = "0x" + (0x10000000 + at.size * 64).toString(16); if (at.size > 1e4) at.clear(); at.set(v, a); } return a; };
const jscDescribe = v => {
  switch (typeof v) {
    case "undefined": return "Undefined";
    case "boolean": return v ? "True" : "False";
    case "number": if (Number.isInteger(v) && Math.abs(v) < 2147483648.5 && v === (v | 0) && !Object.is(v, -0)) return "Int32: " + v; return "Double: " + new BigUint64Array(new Float64Array([v]).buffer)[0] + ", " + (v !== v ? "nan" : Number.isFinite(v) ? v.toFixed(6) : v > 0 ? "inf" : "-inf");
    case "string": { const rope = N.sys.rope(v), wide = /[^\0-\xff]/.test(v); return "String" + (rope ? " (rope) (unresolved)" : v.length <= 1 ? " (atomic)" : "") + ",8Bit:(" + (wide ? 0 : 1) + "),length:(" + v.length + "): " + (rope ? "(null StringImpl*)" : v) + ", StructureID: 66176"; }
    case "symbol": return "Symbol: " + address(v) + ", StructureID: 69376";
    case "bigint": return "BigInt[heap-allocated]: addr=" + address(v) + ", length=" + Math.ceil((v < 0n ? -v : v).toString(16).length / 16) + ", sign=" + (v < 0n) + ", StructureID: 72192";
  }
  if (v === null) return "Null";
  const k = Object.keys(v), p = Object.getPrototypeOf(v), a = Array.isArray(v), name = typeof v === "function" ? "Function" : nameOf(N.cls(v), p), id = 65536 + 256 * (1 + (N.cls(v) * 31 + k.length) % 300), hex = id.toString(16);
  return "Object: " + address(v) + " with butterfly " + (a ? address(v) + "8" : "(nil)") + " (Structure 0x7f00000" + hex + ":[0x" + hex + "/" + id + ", " + name + ", (" + (a ? 0 : k.length) + "/" + (a ? 0 : Math.max(2, k.length)) + ", 0/0){" + (a ? "" : k.map((x, i) => x + ":" + i).join(", ")) + "}, " + (a ? "ArrayWithContiguous" : "NonArray") + ", Unknown, Proto:" + (p ? address(p) : "0x0") + "]), StructureID: " + id;
};
// one sample: that of the whole call
const profile = function profile(f, every, ...a) {
  if (typeof f !== "function") throw new TE("First argument must be a function.");
  const t0 = N.mono(), us = typeof every === "number" && every > 0 ? every : 1000;
  const report = () => ({ functions: "\n\nSampling rate: " + us.toFixed(6) + " microseconds. Total samples: 1\nTop functions as <numSamples  'functionName#hash:sourceID'>\n     1    '" + (f.name || "<anonymous>") + "#<nil>:1'\n", bytecodes: "\n\nSampling rate: " + us.toFixed(6) + " microseconds. Total samples: 1\n\nTier breakdown:\n-----------------------------------\nLLInt:                     1  (100.000000%)\n", stackTraces: { interval: us / 1e6, traces: [{ timestamp: t0 / 1000, frames: [{ name: f.name, location: "", category: "LLInt" }] }] } });
  const r = f(...a);
  return r instanceof Promise ? r.then(report) : report();
};
const zone = function setTimeZone(z) {
  if (typeof z !== "string") throw new TE("setTimeZone requires a timezone string");
  let real;
  try { real = new Intl.DateTimeFormat("en", { timeZone: z }).resolvedOptions().timeZone; } catch { }
  if (real === undefined && !(z === "UTC" || z === "GMT" || /^[A-Za-z_]+(\/[A-Za-z_+\-0-9]+)+$/.test(z) && N.builtin("fs").existsSync("/usr/share/zoneinfo/" + z))) throw new TE("Invalid timezone: " + JSON.stringify(z));
  z = { UTC: "Etc/UTC", GMT: "Etc/GMT" }[z] ?? z;
  N.timeZone(z);
  return z;
};
const memory = () => { const n = process.memoryUsage().rss; return { current: n, peak: n, currentCommit: n, peakCommit: n, pageFaults: 0 }; };
const named = o => { const r = {}; for (const k of Object.keys(o)) r[k] = k === "profile" || k === "setTimeZone" ? o[k] : { [k]: (...a) => o[k](...a) }[k]; for (const k of Object.keys(r)) N.define(r[k], "length", { value: 1, configurable: true }); return r; };
return named({
  bytecodeOrderStats() {},
  callerSourceOrigin() { for (const l of String(new Error().stack).split("\n").slice(1)) { const m = /\(?((?:\/|[A-Za-z]:[\\/])[^()]*?):\d+:\d+\)?$/.exec(l); if (m) return N.fileURL(m[1]); } return ""; },
  jscDescribe, jscDescribeArray: v => Array.isArray(v) ? "<Butterfly: " + address(v) + "; public length: " + v.length + "; vector length: " + v.length + ">" : v !== null && typeof v === "object" ? "<Butterfly: (nil); public length: 0; vector length: 0>" : "<not object>",
  drainMicrotasks: () => N.drainMicrotasks?.(), edenGC: () => N.sys.gc(), fullGC: () => N.sys.gc(), gcAndSweep: () => N.sys.gc(),
  getRandomSeed: () => N.seed(), heapSize: used, heapStats, startSamplingProfiler() {}, samplingProfilerStackTraces: () => ({ interval: 0.001, traces: [] }),
  noInline() {}, isRope: v => N.sys.rope(v), memoryUsage: memory, noFTL() {}, noOSRExitFuzzing() {}, numberOfDFGCompiles: () => 0, optimizeNextInvocation() {}, releaseWeakRefs() {}, reoptimizationRetryCount: () => 0,
  setRandomSeed(n) { N.seed(Number(n)); }, startRemoteDebugger() { throw new Error("bun:jsc.startRemoteDebugger is not in cxbun yet"); }, totalCompileTime: () => 0, getProtectedObjects: () => [],
  generateHeapSnapshotForDebugging: () => snapshot("GCDebugging"), profile, codeCoverageForFile() {}, setTimeZone: zone,
  serialize: (...a) => N.clone().jsc.serialize(...a), deserialize: (...a) => N.clone().jsc.deserialize(...a),
  estimateShallowMemoryUsageOf: v => N.footprint?.(v) ?? (v !== null && typeof v === "object" ? 64 + (v instanceof G.Blob && !v.where_ ? v.size : 0) : 0), percentAvailableMemoryInUse: () => process.memoryUsage().rss / N.builtin("os").totalmem(),
  describe: jscDescribe, describeArray: v => "<Butterfly: " + address(v) + ">", setTimezone: zone,
});
