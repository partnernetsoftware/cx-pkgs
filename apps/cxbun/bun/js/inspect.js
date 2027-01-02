// What console.log and Bun.inspect print. The layout is that of Bun's src/jsc/ConsoleObject.rs: one pass, and a guess of
// the length of the line (est) that says when to break it.
const ident = /^[A-Za-z_$][A-Za-z0-9_$]*$/, custom = Symbol.for("nodejs.util.inspect.custom");
const quote = s => JSON.stringify(s), REACT = ["react.element", "react.transitional.element", "react.fragment"].map(k => Symbol.for(k));
// a chain of prototypes ends, unless a Proxy answers getPrototypeOf with itself: the walks stop after CHAIN steps
const CHAIN = 1000;
const nameOf = o => { for (let p = o, n = 0; p && n < CHAIN; p = Object.getPrototypeOf(p), n++) { const d = Object.getOwnPropertyDescriptor(p, "constructor"); if (d) { if (typeof d.value === "function" && d.value.name) return d.value.name; if (d.value !== undefined) break; } } const t = o[Symbol.toStringTag]; return typeof t === "string" && t ? t : "Object"; };
const className = o => { const t = o[Symbol.toStringTag], n = nameOf(o); return n === "Object" && typeof t === "string" && t ? t : n; };
const objectName = o => { const n = className(o); return n !== "Object" ? n : Object.getPrototypeOf(o) === null ? "[Object: null prototype]" : ""; };
const errorHead = e => { const n = String(e.name ?? "Error"), m = String(e.message ?? ""); return n === "Error" && m ? "error: " + m : n + ": " + m; };
// the lines of the program around the place an error is from, with the place marked
const frame = N.frame = e => {
  const m = typeof e.stack === "string" ? /\n    at (?:[^\n]*\()?(\/[^\n]*?|[A-Za-z]:[^\n]*?):(\d+):(\d+)\)?(?:\n|$)/.exec(e.stack) : null, t = m ? N.readText(m[1]) : undefined;
  if (t === undefined) return "";
  const l = t.split("\n"), n = +m[2], c = +m[3], from = Math.max(1, n - 5), width = String(n).length;
  if (n > l.length) return "";
  let o = "";
  for (let i = from; i <= n; i++) o += String(i).padStart(width) + " | " + l[i - 1] + "\n";
  return o + " ".repeat(width + 3 + c - 1) + "^\n";
};
const iterators = ["Map Iterator", "Set Iterator"], MAPS = Object.getPrototypeOf(new Map().entries()), SETS = Object.getPrototypeOf(new Set().values());
const builtinProtos = new Set([Object.prototype, Array.prototype, Function.prototype, Error.prototype]);
function inspect(v, opt, old) {
  if (typeof opt === "boolean") opt = { depth: old };
  const max = opt?.depth === null || opt?.depth === Infinity ? Infinity : typeof opt?.depth === "number" ? opt.depth : 2;
  const single = opt?.compact === true || opt?.compact > 0 && typeof opt.compact === "number" && false, sorted = opt?.sorted;
  const seen = new Set();
  let quoted = false;
  // with colors: what a value, a name and a comma look like
  const C = !!opt?.colors, R = "\x1b[0m", tint = (c, s) => C ? R + "\x1b[" + c + "m" + s + R : s, hue = (c, s) => C ? "\x1b[" + c + "m" + s + R : s, colon = C ? "\x1b[2m:\x1b[0m " : ": ", sayIn = (c, s) => { est += s.length; w(tint(c, s)); };
  let out = "", est = opt?.carry ?? 0, ind = opt?.indent ?? 0, depth = 0;
  const w = s => { out += s; }, tab = () => { out += "  ".repeat(ind); }, say = s => { out += s; est += s.length; };
  const good = () => { if (est > 80) { est = ind * 2; return true; } return false; };
  const comma = () => { out += tint(2, ","); est++; }, space = () => { out += " "; est++; };
  const primitive = v => v === null || (typeof v !== "object" && typeof v !== "function");
  const exceeded = n => { if (!single && good()) { w("\n"); tab(); est = ind * 2; } w("[" + n + " ...]"); };
  const key = k => { if (typeof k === "symbol") { const d = k.description ?? ""; est += 12 + d.length; w(C ? R + "\x1b[2m[" + tint(34, "Symbol(" + d + ")") + "\x1b[2m]:" + R + " " : "[Symbol(" + d + ")]: "); } else if (!quoted && ident.test(k)) { est += k.length + 1; w((C ? R : "") + k + colon); } else { est += k.length + 2; w(tint(32, quote(k)) + colon); } };
  // the properties Bun shows: own ones, and what prototypes that are not built in add
  const each = (o, f) => {
    const had = new Set();
    for (let p = o, n = 0; p && n < CHAIN; p = Object.getPrototypeOf(p), n++) {
      if (p !== o && N.cls(o) === 1) break;
      if (p !== o) { const q = Object.getOwnPropertyDescriptor(p, "constructor")?.value; if (builtinProtos.has(p) || typeof q === "function" && !N.isCode(q) && !N.shown.has(q) && q !== WeakRef && q !== FinalizationRegistry) break; }
      let ks = N.ownKeys(p);
      if (sorted) ks = ks.slice().sort((a, b) => String(a) < String(b) ? -1 : 1);
      for (const k of ks) {
        if (had.has(k) || k === "constructor" && p !== o || k === "__proto__") continue;
        const d = Object.getOwnPropertyDescriptor(p, k);
        if (!d.enumerable && !(p !== o && (d.get || d.set || !N.shown.has(p.constructor)) && k !== Symbol.toStringTag)) continue;
        if (p === o && N.cls(o) === 1 && typeof k === "string" && /^\d+$/.test(k)) continue;
        had.add(k);
        const lib = p !== o && (N.shown.has(p.constructor) || N.shown.has(p));
        if (lib && typeof k === "string" && k.endsWith("_")) continue;
        f(k, lib && d.get || d.get && d.get === N.trusted ? { value: o[k] } : d);
      }
    }
  };
  const accessor = d => { const t = d.get && d.set ? "[Getter/Setter]" : d.get ? "[Getter]" : "[Setter]"; est += t.length; w(hue(36, t)); };
  const props = (v, start) => {    // handle_first_property, one line for each, print_object_tail
    let i = start;
    const quoteName = typeof v === "function" ? "" : objectName(v);
    each(v, (k, d) => {
      if (i === 0) {
        if (quoteName) w(quoteName + " ");
        est = ind * 2 + 1;
        ind++;
        depth++;
        if (single) w("{ "); else { w("{\n"); tab(); }
      } else { comma(); if (single && !good()) space(); else if (start && !good()) space(); else { w("\n"); tab(); est = ind * 2; } }
      i++;
      key(k);
      if (d.get || d.set) accessor(d); else if (C && typeof d.value === "string") { w(R + "\x1b[32m"); go(d.value); w(R); } else go(d.value);
    });
    return i;
  };
  // an element of React, as a tag
  const jsx = v => {
    const t = v.type, bare = typeof t === "string", name = bare ? t : typeof t === "symbol" ? "" : (typeof t === "object" && t !== null) || typeof t === "function" ? (typeof t.name === "string" && t.name) || "NoName" : t === undefined && !("type" in v) ? "unknown" : String(t);
    const on = C ? "\x1b[" + (bare ? 32 : 36) + "m" : "", off = C ? R : "", line = n => { w("\n" + "  ".repeat(ind + n)); }, inner = x => { ind++; go(x); ind--; };
    say(off + "<" + on + name + off);
    if (v.key !== undefined && v.key !== null) { say(" key="); go(v.key); }
    const p = v.props;
    if (p !== null && (typeof p === "object" || typeof p === "function")) {
      const keys = Object.keys(p).filter(k => k !== ""), kids = p.children, has = "children" in p && kids !== undefined, n = keys.length - (has ? 1 : 0);
      let gap = true;
      keys.forEach((k, i) => {
        if (k === "children") return;
        if (gap) say(" ");
        gap = false;
        say((C ? R + "\x1b[34m" : "") + k.slice(0, 128) + (C ? "\x1b[2m" : "") + "=" + off);
        if (C && typeof p[k] === "string") { w(R + "\x1b[32m"); inner(p[k]); w(R); } else inner(p[k]);
        if (!single && i + 1 < n && i > 3) line(1); else if (i + 1 < n) say(" ");
      });
      if (has && !single) {
        const list = N.cls(kids) === 1, el = kids !== null && typeof kids === "object" && Object.hasOwn(kids, "$$typeof") && REACT.includes(kids.$$typeof);
        if (typeof kids === "string" ? kids === "" : list && !kids.length) return;
        if (typeof kids === "string") { w(off + ">"); if (kids.length < 128) w(kids); else { line(1); w(kids); line(0); } }
        else if (el) { w(">"); line(1); inner(kids); line(0); }
        else if (list) { w(">"); line(1); for (let i = 0; i < kids.length; i++) { if (i) line(1); if (typeof kids[i] === "string") w(kids[i]); else inner(kids[i]); } line(0); }
        if (typeof kids === "string" || el || list) { w("</" + off + on + name + off + ">"); return; }
      }
    }
    say(" />");
  };
  const go = (v, top) => {
    if (v === N.cacheProxy && v) v = Object.fromEntries(Object.keys(v).map(k => [k, v[k]]));
    for (let t; v !== null && (typeof v === "object" || typeof v === "function") && (t = N.proxied(v, 0)) !== undefined;) { if (N.proxied(v, 1) === null) { say("<Revoked Proxy>"); return; } v = t; }
    switch (typeof v) {
      case "string": if (top && opt?.raw) { w(v); return; } est += N.size(v); w(tint(32, quote(v))); return;
      case "number": sayIn(33, Object.is(v, -0) ? "-0" : String(v)); return;
      case "undefined": sayIn(2, "undefined"); return;
      case "boolean": sayIn(33, String(v)); return;
      case "symbol": sayIn(34, String(v)); return;
      case "bigint": sayIn(33, v + "n"); return;
    }
    if (v === null) { sayIn(33, "null"); return; }
    const c = N.cls(v);
    if (v === G) { say("[Global Object]"); return; }
    if (N.domDepth >= 0) { const t = N.T ? N.T.part("snapdom").message(v, depth, x => inspect(x, { depth: max, compact: true })) : domText(v, N.domDepth); if (t !== undefined) { w(t); return; } }
    if (typeof v === "object" && Object.hasOwn(v, "$$typeof") && REACT.includes(v.$$typeof)) { jsx(v); return; }
    const wait = N.timerText(v);
    if (wait) { est += wait.length; w(C ? wait.replace(/^(\w+) \(#(\d+)(.*)\)$/, (m, n, i, more) => tint(34, n) + " \x1b[2m(#" + hue(33, i) + "\x1b[2m" + more + ")" + R) : wait); return; }
    const short = N.eventText?.(v);
    if (short) { const r = {}; for (const k of short[1]) r[k] = v[k]; if (seen.has(v)) { say("[Circular]"); return; } seen.add(v); w(short[0] + " "); go(r); seen.delete(v); return; }
    const j = N.jsonShown?.(v);
    if (j) { const was = quoted; quoted = true; go(j); quoted = was; return; }
    const f = v[custom];
    if (typeof f === "function" && f !== inspect) { const r = f.call(v, Math.max(0, max - depth), { stylize: x => x, depth: max, colors: C }, inspect); if (typeof r === "string") w(r); else go(r); return; }
    if (c === 2) {
      const n = typeof v.name === "string" ? v.name : "";
      if (!N.isCode(v) && N.ctor(v) && /^[A-Z]/.test(n) && n !== "Promise" && n !== "EventEmitter") { const p = Object.getPrototypeOf(v); w(hue(36, "[class " + n + (typeof p === "function" && p.name && N.ctor(p) ? " extends " + p.name : "") + "]")); return; }
      if (N.ctor(v) >= 2 || (N.isMock !== undefined && N.isMock(v))) { const p = Object.getPrototypeOf(v), up = typeof p === "function" && N.ctor(p) >= 2 && p.name ? " extends " + p.name : ""; est += n.length + Math.max(0, up.length - 9); w(hue(36, "[class " + (n || "(anonymous)") + up + "]")); return; }
      const kind = ["Function", "AsyncFunction", "GeneratorFunction", "AsyncGeneratorFunction"][N.fnKind(v)];
      w(hue(36, n && n !== kind && (n[0] !== "[" || !N.isCode(v)) ? "[" + kind + ": " + n + "]" : "[" + kind + "]"));
      return;
    }
    if (c === 8) { const t = v.getTime(); sayIn(35, t !== t ? "Invalid Date" : v.toISOString()); return; }
    if (c === 15) { sayIn(31, String(v)); return; }
    if (c === 5) { sayIn(33, "[" + className(v) + ": " + String(N.prim(v)) + "]"); return; }
    if (c === 4) { sayIn(33, "[" + className(v) + ": " + String(N.prim(v)) + "]"); return; }
    if (c === 6) { if (top && opt?.raw) w(N.prim(v)); else { est += N.prim(v).length; w(top && opt?.carry !== undefined ? "[String: " + quote(N.prim(v)) + "]" : tint(32, quote(N.prim(v)))); } return; }
    if (c === 7) { say("[Symbol: " + String(N.prim(v)) + "]"); return; }
    if (c >= 19 && c <= 21) {
      const b = c === 20 ? v : N.bytesOf(v), n = b.length;
      w((c === 21 ? "DataView" : className(v)) + "(" + n + ") ");
      if (!n) { say("[]"); return; }
      let o = "[ ";
      for (let i = 0; i < n; i++) o += (i ? tint(2, ",") + " " : "") + tint(33, typeof b[i] === "bigint" ? b[i] + "n" : b[i]);
      w(o + " ]");
      return;
    }
    if (seen.has(v)) { sayIn(36, "[Circular]"); return; }
    seen.add(v);
    try {
      if (c === 1 || c === 16) return array(v, c);
      if (c === 3 && v instanceof DOMException) { const o = Object.create(DOMException.prototype), all = { code: v.code, name: v.name, message: v.message, ...DOMException, toString: Error.prototype.toString }; for (const k of Object.keys(all)) N.define(o, k, { value: all[k], enumerable: true }); return go(o, top); }
      if (c === 3) return error(v);
      if (c === 9 || c === 10) return map(v, c);
      if (c === 11) { const s = N.promiseState(v); w("Promise { "); if (s[0] === 0) w(tint(36, "<pending>")); else w(tint(36, s[0] === 2 ? "<rejected>" : "<resolved>")); w(" }"); return; }
      if (c === 17 || c === 18) { w(c === 17 ? "WeakMap {}" : "WeakSet {}"); return; }
      if (depth > max) return exceeded(typeof v === "function" && v.name || "Object");
      if (iterators.includes(v[Symbol.toStringTag]) && steps(v)) return;
      if (!props(v, 0)) { const n = objectName(v); w((n ? n + " " : "") + "{}"); return; }
      depth--;
      if (single) { est += 2; w(" }"); } else { ind--; comma(); w("\n"); tab(); w("}"); est++; }
    } finally { seen.delete(v); }
  };
  // an iterator of a Map or a Set is used up by printing it, as in Bun
  const steps = v => {
    const types = N.builtin("util/types"), m = types.isMapIterator(v);
    if (!m && !types.isSetIterator(v)) return false;
    const next = (m ? MAPS : SETS).next;
    w(m ? "MapIterator { " : "SetIterator { ");
    ind++; depth++;
    let any = false;
    for (let r; !(r = next.call(v)).done; any = true) { if (single) { if (any) { comma(); w(" "); } } else { if (any) comma(); w("\n"); tab(); } go(r.value); }
    ind--; depth--;
    if (!single) { if (any) { comma(); w("\n"); } tab(); }
    w("}");
    return true;
  };
  const map = (v, c) => {
    const n = v.size, name = className(v);
    if (!n) { w(name + " {}"); return; }
    if (depth > max) return exceeded(c === 9 ? "Map" : "Set");
    if (single) { w(name + "(" + n + ") { "); } else w(name + "(" + n + ") {\n");
    ind++;
    depth++;
    let first = true;
    const open = () => { if (single) { if (!first) { comma(); w(" "); } first = false; } else tab(); }, close = () => { if (!single) { comma(); w("\n"); } };
    if (c === 9) for (const [k, x] of Map.prototype.entries.call(v)) { open(); go(k); w(": "); go(x); close(); } else for (const x of Set.prototype.values.call(v)) { open(); go(x); close(); }
    ind--;
    depth--;
    if (single) w(" }"); else { tab(); w("}"); }
  };
  const array = (v, c) => {
    const n = v.length;
    if (n && depth > max) { est += 11; w("[Array ...]"); return; }
    if (!n) { let any = false; each(v, () => { any = true; }); if (!any || true) { say("[]"); return; } }
    let nice = n > 10, i = 1, count = 1, hole = -1;
    ind++;
    depth++;
    est += 2;
    nice = nice || !primitive(v[0]) && ![4, 5, 6, 15].includes(N.cls(v[0])) || good();
    if (!single && nice) { est = ind * 2; w("[\n"); tab(); est++; } else say("[ ");
    const item = x => { go(x); if (C && typeof x === "string") w(R); };
    if (0 in v) item(v[0]); else hole = 0;
    const sep = () => { comma(); if (!single && good()) { w("\n"); nice = true; tab(); } else space(); };
    const holes = k => { if (hole > 0) sep(); sayIn(2, k === 1 ? "empty item" : k + " x empty items"); hole = -1; };
    for (; i < n; i++) {
      if (!(i in v)) { if (hole < 0) hole = i; continue; }
      if (count >= 100) { comma(); if (single) space(); else { w("\n"); est = 0; tab(); } sayIn(2, "... " + (n - i) + " more items"); i = n; hole = -1; break; }
      count++;
      if (hole >= 0) holes(i - hole);
      sep();
      item(v[i]);
    }
    if (hole >= 0) holes(n - hole);
    if (c === 1) props(v, n);
    ind--;
    depth--;
    if (!single && (nice)) { est = ind * 2; w("\n"); tab(); w("]"); est = ind * 2 + 1; } else { good(); say(" ]"); }
  };
  const error = e => {
    if (N.unfound.has(e)) { w("error: " + N.unfound.get(e)); return; }
    // an AggregateError is its errors
    if (e instanceof AggregateError && Array.isArray(e.errors) && e.errors.length) {
      for (const x of e.errors) if (N.cls(x) === 3) error(x); else { w(primitive(x) ? "error: " + String(x) + "\n" : "error\n"); go(x); w("\n"); }
      return;
    }
    w(opt?.level === "warn" ? errorHead(e).replace(/^error: /, "warn: ") : frame(e) + errorHead(e));
    const round = e.cause !== undefined && seen.has(e.cause), text = typeof e.code === "string", ks = Object.keys(e).filter(k => k !== "stack" && k !== "message" && k !== "name" && !(text && k === "code") && !(k === "cause" && !round && N.cls(e.cause) === 3));
    if (text) ks.push("code");
    const wide = Math.max(...ks.map(k => k.length), Object.hasOwn(e, "name") && ks.length ? 4 : 0);
    ks.forEach((k, i) => { w("\n " + k.padStart(wide) + ": "); go(e[k]); if (!(text && i === ks.length - 1)) w(","); });
    if (ks.length) w("\n");
    const st = typeof e.stack === "string" ? e.stack : "", at = st.indexOf("\n    at ");
    if (at < 0 && ks.length && e.cause === undefined) w("\n");    // the line between the properties and no frames
    if (at >= 0) w("\n" + st.slice(at + 1).split("\n").map(l => "      " + l.trim()).join("\n") + "\n");
    if (!round && N.cls(e.cause) === 3) { w("\n"); go(e.cause); }
  };
  go(v, true);
  if (opt?.carry !== undefined) opt.carry = est;
  if (opt?.raw && N.cls(v) === 3 && out.endsWith("\n")) return out.slice(0, -1);
  return out;
}
// A node of a document in the message of a matcher is one line of markup: its own properties reach the whole document.
const domKind = v => {
  if (v === null || typeof v !== "object" || typeof v.nodeType !== "number") return 0;
  const n = v.constructor?.name, t = v.nodeType;
  return typeof n !== "string" ? 0 : t === 1 && (/^((HTML|SVG)\w*)?Element$/.test(n) || (typeof v.tagName === "string" && v.tagName.includes("-"))) ? 1 : t === 3 && n === "Text" ? 3 : t === 8 && n === "Comment" ? 8 : t === 11 && n === "DocumentFragment" ? 11 : 0;
};
const angle = s => String(s).replace(/</g, "&lt;").replace(/>/g, "&gt;");
const domOne = (v, deep, wide, room) => {
  const k = domKind(v);
  if (k === 3) return angle(v.data);
  if (k === 8) return "<!--" + angle(v.data) + "-->";
  if (!k) return typeof v === "string" ? angle(v) : String(v);
  const tag = k === 11 ? "DocumentFragment" : String(v.tagName).toLowerCase();
  if (deep < 0) return "<" + tag + " \u2026 />";
  let s = "<" + tag, inner = "", i = 0;
  if (k === 1) for (const a of Array.from(v.attributes ?? []).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) s += " " + a.name + "=" + (typeof a.value === "string" ? '"' + a.value.replace(/["\\]/g, "\\$&") + '"' : "{" + String(a.value) + "}");
  for (const c of Array.from(v.childNodes ?? v.children ?? [])) {
    if (i++ >= wide) { inner += "\u2026"; break; }
    inner += domOne(c, deep - 1, wide, room);
    if (inner.length > room) break;
  }
  return inner ? s + ">" + inner + "</" + tag + ">" : s + " />";
};
const domText = (v, level) => {
  if (!domKind(v)) return undefined;
  let t;
  for (let deep = 10 - level; ; deep >>= 1) { t = domOne(v, deep, Infinity, 10000); if (t.length <= 10000 || deep < 1) break; }
  for (let wide = 32; t.length > 10000 && wide; wide >>= 1) t = domOne(v, 0, wide, 10000);
  return t;
};
N.define(inspect, "custom", { value: custom });
return inspect;
