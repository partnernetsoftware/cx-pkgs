// Equality as bun:test, node:assert and Bun.deepEquals have it.
const cls = N.cls;
const isA = Symbol.for("cxbun.asymmetric");
const own = (o, strict) => N.ownKeys(o).filter(k => Object.prototype.propertyIsEnumerable.call(o, k) && (strict || o[k] !== undefined));
const isNode = v => v !== null && typeof v === "object" && typeof v.nodeType === "number" && typeof v.nodeName === "string" && typeof v.isEqualNode === "function";
let full = false;    // util.isDeepStrictEqual looks at the names that an array has beside its elements
let loose = false, nodes = true;    // nodes: the matchers ask isEqualNode(), Bun.deepEquals and node:assert compare properties
function equals(a, b, strict, seen = []) {
  if (b !== null && typeof b === "object" && b[isA]) return b[isA](a);
  if (a !== null && typeof a === "object" && a[isA]) return a[isA](b);
  if (Object.is(a, b)) return true;
  if (loose && (typeof a !== "object" || a === null) && (typeof b !== "object" || b === null)) return a == b;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  for (let t; (t = N.proxied(a, 0)) !== undefined && cls(t) !== 0;) a = t;
  for (let t; (t = N.proxied(b, 0)) !== undefined && cls(t) !== 0;) b = t;
  if (nodes) { const n = isNode(a); if (n !== isNode(b)) return false; if (n) return (!strict || a.constructor === b.constructor) && !!a.isEqualNode(b); }
  const c = cls(a);
  if (c !== cls(b) && !(c === 0 || cls(b) === 0 ? false : false)) return false;
  for (const [x, y] of seen) if (x === a && y === b) return true;
  seen = [...seen, [a, b]];
  if (strict && Object.getPrototypeOf(a) !== Object.getPrototypeOf(b) && !(a instanceof Uint8Array && b instanceof Uint8Array)) return false;    // Bun: a Buffer is strictly equal to a Uint8Array of the same bytes
  if (c === 19) return cls(b) === 19 && N.compare(a, b) === 0;
  if (c === 20 || c === 21) { if (N.viewInfo(a, 0) !== N.viewInfo(b, 0) || a.byteLength !== b.byteLength) return false; if (N.viewInfo(a, 0) < 7) return N.compare(a, b) === 0; for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) return false; return true; }
  if (c === 8) return Object.is(a.getTime(), b.getTime());
  if (c === 15) return String(a) === String(b);
  if (c >= 4 && c <= 7) { if (!Object.is(N.prim(a), N.prim(b))) return false; }
  if (c === 3) { if (a.message !== b.message || a.name !== b.name) return false; if (!equals(a.cause, b.cause, strict, seen)) return false; }
  if (c === 9) { if (a.size !== b.size) return false; outer: for (const [k, v] of a) { if (b.has(k)) { if (!equals(v, b.get(k), strict, seen)) return false; continue; } for (const [q, w] of b) if (equals(k, q, strict, seen) && equals(v, w, strict, seen)) continue outer; return false; } return true; }
  if (c === 10) { if (a.size !== b.size) return false; outer: for (const v of a) { if (b.has(v)) continue; for (const w of b) if (equals(v, w, strict, seen)) continue outer; return false; } return true; }
  if (c === 1) { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) { if (strict && (i in a) !== (i in b)) return false; if (!equals(a[i], b[i], strict, seen)) return false; } }
  let ka = own(a, strict), kb = own(b, strict);
  if (c === 1 && !full) { const sym = k => typeof k === "symbol"; ka = ka.filter(sym); kb = kb.filter(sym); }    // as Bun: of an array only the elements count, and symbols
  if (ka.length !== kb.length) return false;
  for (const k of ka) { if (!Object.prototype.hasOwnProperty.call(b, k)) return false; if (!equals(a[k], b[k], strict, seen)) return false; }
  return true;
}
const matches = (a, b, seen = []) => {
  if (b !== null && typeof b === "object" && b[isA]) return b[isA](a);
  if (typeof b !== "object" || b === null) return Object.is(a, b);
  if (typeof a !== "object" || a === null) return false;
  if (cls(b) === 1) return cls(a) === 1 && a.length === b.length && b.every((x, i) => matches(a[i], x, seen));
  if (cls(b) >= 3 && cls(b) <= 15) return equals(a, b, false);
  for (const k of own(b, true)) if (!(k in a) || !matches(a[k], b[k], seen)) return false;
  return true;
};
N.equals = (a, b, strict, weak, all) => { const was = loose, had = nodes, f = full; loose = !!weak; nodes = false; full = !!all; try { return equals(a, b, strict); } finally { loose = was; nodes = had; full = f; } };
N.matchObject = matches;
return { cls, isA, own, equals, matches };
