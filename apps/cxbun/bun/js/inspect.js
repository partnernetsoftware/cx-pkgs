// What console.log and Bun.inspect print. The layout is that of Bun's src/jsc/ConsoleObject.rs: one pass, and a guess of
// the length of the line (est) that says when to break it.
const ident = /^[A-Za-z_$][A-Za-z0-9_$]*$/, custom = Symbol.for("nodejs.util.inspect.custom");
const quote = s => JSON.stringify(s), REACT = ["react.element", "react.transitional.element", "react.fragment"].map(k => Symbol.for(k));
// a chain of prototypes ends, unless a Proxy answers getPrototypeOf with itself: the walks stop after CHAIN steps
const CHAIN = 1000;
const nameOf = o => { for (let p = o, n = 0; p && n < CHAIN; p = Object.getPrototypeOf(p), n++) { const d = Object.getOwnPropertyDescriptor(p, "constructor"); if (d) { if (typeof d.value === "function" && d.value.name) return d.value.name; if (d.value !== undefined) break; } } const t = o[Symbol.toStringTag]; return typeof t === "string" && t ? t : "Object"; };
const className = o => { const t = o[Symbol.toStringTag], n = nameOf(o); return n === "Object" && typeof t === "string" && t ? t : n; };
const objectName = o => { const n = className(o); return n !== "Object" ? n : Object.getPrototypeOf(o) === null ? "[Object: null prototype]" : ""; };
const said = (e, k, d) => { try { return String(e[k] ?? d); } catch { return d; } };    // an error is printed whatever its getters do
const errorHead = e => { const n = said(e, "name", "Error"), m = said(e, "message", ""); return n === "Error" && m ? "error: " + m : n + ": " + m; };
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
const paint = (s, style) => { const I = N.nodeInspect.real(), c = I.colors[I.styles[style]]; return c ? "\x1b[" + c[0] + "m" + s + "\x1b[" + c[1] + "m" : s; };    // stylize of the options a custom inspect function gets
const iterators = ["Map Iterator", "Set Iterator"], MAPS = Object.getPrototypeOf(new Map().entries()), SETS = Object.getPrototypeOf(new Set().values());
const builtinProtos = new Set([Object.prototype, Array.prototype, Function.prototype, Error.prototype]);
function inspect(v, opt, old) {
  if (typeof opt === "boolean") opt = { depth: old };
  const max = opt?.depth === null || opt?.depth === Infinity ? Infinity : typeof opt?.depth === "number" ? opt.depth : 2;
  const single = opt?.compact === true || opt?.compact > 0 && typeof opt.compact === "number" && false, sorted = opt?.sorted;
  const seen = new Set();
  let cap = max, outer, plain = !!opt?.thrown, had = false;    // how deep objects go, how deep errors go inside the properties of one, inspect.custom is not asked, an error is being printed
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
      if (N.vmBinding?.isContext(p)) { if (p !== o) break; n = CHAIN; }    // the global of node:vm shows its own
      let ks = N.keysAsMade(p);
      if (sorted) ks = ks.slice().sort((a, b) => String(a) < String(b) ? -1 : 1);
      for (const k of ks) {
        if (had.has(k) || k === "constructor" && p !== o || k === "__proto__") continue;
        let d;
        try { d = Object.getOwnPropertyDescriptor(p, k); } catch (e) { if (e instanceof ReferenceError) continue; throw e; }
        if (p === o && !d.enumerable) had.add(k);
        if (!d.enumerable && !(p !== o && (d.get || d.set || !N.shown.has(p.constructor)) && k !== Symbol.toStringTag)) continue;
        if (p === o && N.cls(o) === 1 && typeof k === "string" && /^\d+$/.test(k)) continue;
        had.add(k);
        // what cannot be read is left out: a name of a module before its time, a trap or a getter behind a Proxy
        if (p !== o && N.proxied(p, 0) !== undefined) { try { d = { value: p === o ? o[k] : Reflect.get(p, k, o) }; } catch { continue; } }
        else if (d.value === undefined && !d.get && !d.set) { try { d = { value: o[k] }; } catch { continue; } }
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
    const t = v.type, bare = typeof t === "string", name = bare ? t : typeof t === "symbol" ? "" : (typeof t === "object" && t !== null) || typeof t === "function" ? typeof t === "function" && /^(?:(?:async\s+)?function\s*\*?|class)\s+(?!extends\b)[\w$]/.test(Function.prototype.toString.call(t)) && t.name || "NoName" : t === undefined && !("type" in v) ? "unknown" : String(t);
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
    if (typeof v === "object" && Object.hasOwn(v, "$$typeof") && REACT.includes(v.$$typeof)) { if (seen.has(v)) { sayIn(36, "[Circular]"); return; } seen.add(v); try { jsx(v); } finally { seen.delete(v); } return; }
    const wait = N.timerText(v);
    if (wait) { est += wait.length; w(C ? wait.replace(/^(\w+) \(#(\d+)(.*)\)$/, (m, n, i, more) => tint(34, n) + " \x1b[2m(#" + hue(33, i) + "\x1b[2m" + more + ")" + R) : wait); return; }
    const short = N.eventText?.(v);
    if (short) { if (depth > cap) return exceeded(short[0]); const r = {}; for (const k of short[1]) r[k] = v[k]; if (seen.has(v)) { say("[Circular]"); return; } seen.add(v); w(short[0] + " "); go(r); seen.delete(v); return; }
    const j = N.jsonShown?.(v);
    if (j) { const was = quoted; quoted = true; go(j); quoted = was; return; }
    const f = plain ? customOf(v) : v[custom];
    if (typeof f === "function" && f !== inspect) {
      const lib = N.isLib(f);
      if (lib) {
        const k = v[Symbol.toStringTag];
        if (depth > cap) { if (k === "URL") return say("URL [Object]"); if (k === "Headers") { w("Headers "); return exceeded("Object"); } if (k === "URLSearchParams") return exceeded(k); }
        if ((k === "URLSearchParams" || k === "Headers" || k === "FormData") && Object.hasOwn(v, "toJSON")) { const j = v.toJSON(), was = quoted; if (k !== "URLSearchParams") w(k + " "); quoted = true; go(j); quoted = was; return; }
      }
      const r = lib ? f.call(v, Math.max(0, cap - depth), { stylize: x => x, depth: max, colors: C }, inspect) : f.call(v, Math.max(0, cap - depth), { stylize: C ? paint : x => x, depth: max, colors: C }, N.nodeInspect.real()); if (typeof r === "string") w(lib && ind ? r.replace(/\n/g, "\n" + "  ".repeat(ind)) : r); else go(r);
      return;
    }
    if (c === 2) {
      let n = typeof v.name === "string" ? v.name : "";
      if (n.startsWith("bound ") && !N.isCode(v)) n = n.slice(6);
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
      const VIEWS = ["Int8", "Uint8", "Uint8Clamped", "Int16", "Uint16", "Int32", "Uint32", "Float16", "Float32", "Float64", "BigInt64", "BigUint64"];
      const b = c === 20 ? v : N.bytesOf(v), n = b.length;
      w((c === 21 ? "DataView" : c === 20 ? VIEWS[N.viewInfo(v, 0)] + "Array" : className(v)) + "(" + n + ") ");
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
      if (c === 3) return errors(v);
      if (c === 9 || c === 10) return map(v, c);
      if (c === 11) { const s = N.promiseState(v); w("Promise { "); if (s[0] === 0) w(tint(36, "<pending>")); else w(tint(36, s[0] === 2 ? "<rejected>" : "<resolved>")); w(" }"); return; }
      if (c === 17 || c === 18) { w(c === 17 ? "WeakMap {}" : "WeakSet {}"); return; }
      const mark = v[Symbol.toStringTag];
      if (iterators.includes(mark) && steps(v)) return;
      if (depth > cap) { if (mark === "Generator") w("{}"); else exceeded(typeof mark === "string" && mark || "Object"); return; }
      if (!props(v, 0)) { const n = objectName(v); w((n ? n + " " : "") + "{}"); return; }
      depth--;
      if (single) { est += 2; w(" }"); } else { ind--; comma(); w("\n"); tab(); w("}"); est++; }
    } finally { seen.delete(v); }
  };
  // an iterator of a Map or a Set is used up by printing it, as in Bun
  const steps = v => {
    const types = N.builtin("util/types"), m = types.isMapIterator(v);
    if (!m && !types.isSetIterator(v)) return false;
    if (depth > cap) { exceeded(m ? "MapIterator" : "SetIterator"); return true; }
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
    const n = typeof v.size === "number" ? v.size : 0, name = className(v);
    if (!n) { w(name + " {}"); return; }
    if (depth > cap) return exceeded(c === 9 ? "Map" : "Set");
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
    if (n && depth > cap) { est += 11; w("[Array ...]"); return; }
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
    const far = n > 1e6 ? Object.keys(v).map(Number).filter(k => k > 0 && k < n && Number.isInteger(k)) : null;    // long and mostly empty: from one element to the next
    let at = 0;
    for (; i < n; i++) {
      if (far) { const k = at < far.length ? far[at++] : n; if (k > i) { if (hole < 0) hole = i; i = k; if (i === n) break; } }
      else if (!(i in v)) { if (hole < 0) hole = i; continue; }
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
  // inspect.custom as it can be found without running anything of the program
  const customOf = v => { for (let p = v, n = 0; p && n < CHAIN; p = Object.getPrototypeOf(p), n++) { const d = Object.getOwnPropertyDescriptor(p, custom); if (d) return typeof d.value === "function" && N.isLib(d.value) ? d.value : undefined; } };
  const limit = () => outer ?? max, more = () => tint(36, "[Error ...]");
  // print_errorlike_object of Bun's VirtualMachine.rs: an AggregateError is its errors, and itself only where those are too deep
  const errors = e => {
    let list;
    if (N.cls(e) === 3 && e instanceof AggregateError) try { list = e.errors; } catch {}
    if (Array.isArray(list)) {
      const past = depth + 1 > limit();
      if (past) error(e);
      const d = depth;
      for (const x of list) {
        const err = N.cls(x) === 3;
        if (err && seen.has(x)) { w(tint(36, "[Circular]") + "\n"); continue; }
        if (past) { w(more() + "\n"); continue; }
        const at = out.length;
        depth = d + 1;
        if (err) seen.add(x);
        try { errors(x); } catch (r) { if (!(r instanceof RangeError)) throw r; out = out.slice(0, at); w(more() + "\n"); } finally { depth = d; if (err) seen.delete(x); }
      }
      if (list.length || past) return;
    }
    error(e);
  };
  const error = e => {
    if (N.cls(e) !== 3) { const was = plain; w(primitive(e) ? "error: " + String(e) + "\n" : "error\n"); plain = true; go(e); plain = was; w("\n"); return; }
    if (N.unfound.has(e)) { w("error: " + N.unfound.get(e)); return; }
    w(opt?.level === "warn" ? errorHead(e).replace(/^error: /, "warn: ") : frame(e) + errorHead(e));
    const before = had, text = typeof e.code === "string", fields = N.ownKeys(e).filter(k => Object.getOwnPropertyDescriptor(e, k).enumerable), rest = [], nameOfKey = k => typeof k === "symbol" ? k.description ?? "" : k;
    const wide = Math.min(10, Math.max(0, ...fields.map(k => nameOfKey(k).length)));
    let any = false, cause = false;
    const field = (k, x) => { any = true; w("\n " + nameOfKey(k).padStart(wide) + ": "); x(); };
    had = true;
    for (const k of fields) {
      if (k === "message" || k === "name" || k === "stack" || text && k === "code") continue;
      const x = e[k], err = N.cls(x) === 3, round = err && (x === e || seen.has(x));
      if (k === "cause" && err) cause = true;
      if (err && !before && !round) { rest.push(x); continue; }
      field(k, () => {
        const was = [cap, outer, plain];
        outer = limit(); depth++; cap = depth; plain = true;
        try { if (C && typeof x === "string") { w(R + "\x1b[32m"); go(x); w(R); } else go(x); } finally { depth--; [cap, outer, plain] = was; }
        w(",");
      });
    }
    if (text) field("code", () => go(e.code));
    const why = cause ? undefined : Object.getOwnPropertyDescriptor(e, "cause")?.value;
    if (N.cls(why) === 3) { if (why === e || seen.has(why)) field("cause", () => w(tint(36, "[Circular]") + ",")); else rest.push(why); }
    if (any) w("\n");
    const st = typeof e.stack === "string" ? e.stack : "", at = st.indexOf("\n    at ");
    if (at < 0 && fields.length && e.cause === undefined) w("\n");    // the line between the properties and no frames
    if (at >= 0) w("\n" + st.slice(at + 1).split("\n").map(l => "      " + l.trim()).join("\n") + "\n");
    const d = depth;
    for (const x of rest) {
      w("\n");
      if (d + 1 > limit()) { w(more()); continue; }
      const from = out.length;
      depth = d + 1;
      seen.add(x);
      try { error(x); } catch (r) { if (!(r instanceof RangeError)) throw r; out = out.slice(0, from); w(more()); } finally { depth = d; seen.delete(x); }
    }
    had = before;
  };
  if (opt?.thrown) { try { go(v, true); } catch { w("[threw while printing]"); } } else   go(v, true);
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
