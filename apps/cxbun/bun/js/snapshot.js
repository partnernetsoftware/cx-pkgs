// bun:test: snapshots. The layout Bun gives a value (pretty_format.rs), the files __snapshots__/NAME.snap in the three
// formats (snapshot.rs), inline snapshots, which are written into the source of the test, and the snapshot matchers
// (expect.rs, expect/snapshots.rs). Loaded by js/test.js at the first use; N.T is described there.
//
// Gives {format(value), oneLine(value), inspect(value), matchers, addSnapshotSerializer(plugin), match(value, hint)}.
// A matcher is called as matchers[name](x, args) with x = {received, not, mode, name, fail(message), stack}: x.fail
// throws the error of a matcher, x.stack (optional) is the stack of the call when the matcher runs later than it.
// The layouts of Jest and Vitest (pretty-format) are in js/snappretty.js, DOM nodes in js/snapdom.js; both load when
// a value or a file needs them.
//
// An asymmetric matcher is known by the symbol of js/equal.js. What it is made of is read from the property
// Symbol.for("cxbun.asymmetric.info"): {kind: "Any" | "Anything" | "StringContaining" | "StringMatching" |
// "ArrayContaining" | "ObjectContaining" | "CloseTo" | "Custom", not, promise: "" | "resolves" | "rejects", sample,
// digits, name, args, print}. Without it the text of String(matcher) is printed.
const T = N.T;
const { cls, isA } = N.load("equal")(N, G);
const INFO = Symbol.for("cxbun.asymmetric.info");
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const isProxy = v => N.proxied(v, 0) !== undefined;
const fs = () => N.builtin("fs");
const part = n => T.part(n);
const typedTag = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(Uint8Array.prototype), Symbol.toStringTag).get;
const isOf = (v, name) => { const C = G[name]; try { return typeof C === "function" && v instanceof C; } catch { return false; } };

// ---- names, as JSC gives them
const tagName = o => { let t; try { t = o[Symbol.toStringTag]; } catch { return ""; } return typeof t === "string" ? t : ""; };
const fnName = f => { const d = Object.getOwnPropertyDescriptor(f, "name"), n = d && typeof d.value === "string" ? d.value : ""; return n.startsWith("bound ") ? n.slice(6) : n; };
const nameProperty = v => {
  if (v === null || typeof v !== "object" && typeof v !== "function") return "";
  const t = tagName(v);
  return t ? t : typeof v === "function" ? declared(v) : "";
};
const ctorName = c => { const d = Object.getOwnPropertyDescriptor(c, "displayName"); return d && typeof d.value === "string" && d.value ? d.value : fnName(c); };
const classNames = { 1: "Array", 3: "Error", 4: "Boolean", 5: "Number", 6: "String", 7: "Symbol", 8: "Date", 9: "Map", 10: "Set", 11: "Promise", 15: "RegExp", 17: "WeakMap", 18: "WeakSet" };
const className = v => {
  if (typeof v === "function") return nameProperty(v);
  let n = null;
  for (let p = v, i = 0; p !== null && n === null && i < 2000; p = Object.getPrototypeOf(p), i++) {
    const d = Object.getOwnPropertyDescriptor(p, "constructor");
    if (!d) continue;
    if (typeof d.value === "function") n = ctorName(d.value);
    else if (p === v && (d.get || d.set)) continue;    // an own accessor is not asked: the prototype names the class
    break;
  }
  if (n === null || n === "" || n === "Object") { const t = tagName(v); return t && t !== "Object" ? t : classNames[cls(v)] ?? "Object"; }
  return n;
};
const isMock = f => !!N.isMock && N.isMock(f);
const isNative = f => !N.isCode(f) && !Object.getOwnPropertyDescriptor(f, "name")?.value?.startsWith?.("bound ");
const isClass = f => { const k = N.ctor(f); return k >= 2 || k !== 0 && isNative(f); };
// The name a function was written with: JSC does not give the name a function got from the property or the variable
// it was assigned to, nor the name of a getter.
const declared = f => {
  const n = fnName(f);
  if (n === "" || !N.isCode(f)) return n;
  let s;
  try { s = Function.prototype.toString.call(f); } catch { return n; }
  const m = /^(?:async\s+)?function\s*\*?\s*([\w$\u0080-\uffff]*)/.exec(s);
  if (m) return m[1];
  if (/^class\b/.test(s)) return n;
  if (/^(?:get|set)\s+[\w$"'\[#]/.test(s)) return "";
  return /^(?:async\s*)?\*?\s*(?:[\w$#\u0080-\uffff]+|\[[^\n]*?\]|"[^"\n]*"|'[^'\n]*')\s*\(/.test(s) && !/^(?:async\s*)?\([^\n]*\)\s*=>/.test(s) && !/^async\s*\(/.test(s) ? n : "";
};
// a class of the library: its own members that end in "_" are its private state
const isLib = v => { let c; try { c = v.constructor; } catch { return false; } return typeof c === "function" && c !== Object && !N.isCode(c) && N.shown.has(c); };

// ---- what kind of value: Tag::get
const REACT19 = Symbol.for("react.transitional.element"), REACT = [REACT19, Symbol.for("react.element"), Symbol.for("react.fragment")];
const STRING = 1, UNDEF = 2, DOUBLE = 3, INTEGER = 4, NULL = 5, BOOLEAN = 6, ARRAY = 7, OBJECT = 8, FUNCTION = 9, CLASS = 10, ERROR = 11, TYPED = 12, MAP = 13, SET = 14, SYMBOL = 15, BIGINT = 16, PRIVATE = 17, PROMISE = 18, JSON_ = 19, NATIVE = 20, JSX = 21, EVENT = 22;
const byClass = [OBJECT, ARRAY, FUNCTION, ERROR, BOOLEAN, DOUBLE, STRING, OBJECT, JSON_, MAP, SET, PROMISE, JSON_, JSON_, NATIVE, STRING, JSON_, MAP, SET, TYPED, TYPED, TYPED, OBJECT];
const tagOf = v => {
  switch (typeof v) {
    case "undefined": return UNDEF;
    case "number": return (v | 0) === v && !Object.is(v, -0) ? INTEGER : DOUBLE;
    case "boolean": return BOOLEAN;
    case "string": return STRING;
    case "symbol": return SYMBOL;
    case "bigint": return BIGINT;
    case "function": return isMock(v) || isClass(v) ? CLASS : FUNCTION;
  }
  if (v === null) return NULL;
  if (isProxy(v)) return JSON_;
  const c = cls(v);
  if (c !== 0) return byClass[c] ?? OBJECT;
  if (v[isA]) return PRIVATE;
  const d = Object.getOwnPropertyDescriptor(v, "$$typeof");
  if (d) { const t = "value" in d ? d.value : v.$$typeof; if (t !== undefined && REACT.includes(t)) return JSX; }
  if (isOf(v, "URLSearchParams")) return JSON_;
  if (isOf(v, "Event")) return EVENT;
  if (isLib(v) || isOf(v, "Blob") || isOf(v, "Response") || isOf(v, "Request") || isOf(v, "FormData")) return PRIVATE;
  return OBJECT;
};
const isStringLike = v => typeof v === "string" || v !== null && typeof v === "object" && cls(v) === 6 && !isProxy(v);

// ---- numbers of typed arrays, as Rust writes them: no exponent
const plain = s => {
  const m = /^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(s);
  if (!m) return s;
  const d = m[2] + (m[3] ?? ""), e = +m[4];
  if (e < 0) return m[1] + "0." + "0".repeat(-e - 1) + d;
  return m[1] + (d.length > e + 1 ? d.slice(0, e + 1) + "." + d.slice(e + 1) : d.padEnd(e + 1, "0"));
};
const float = (v, single) => {
  if (v !== v) return "NaN";
  if (v === Infinity) return "inf";
  if (v === -Infinity) return "-inf";
  if (Object.is(v, -0)) return "-0";
  if (single) for (let p = 1; p < 10; p++) { const s = +v.toPrecision(p); if (Math.fround(s) === v) return plain(String(s)); }
  return plain(String(v));
};

// ---- asymmetric matchers
const infoOf = v => {
  const i = v[INFO];
  if (i && typeof i === "object") return i;
  // js/expect.js keeps {kind, not, promise, a, b} under a symbol of its own
  for (let p = v; p !== null; p = Object.getPrototypeOf(p)) {
    for (const k of Object.getOwnPropertySymbols(p)) {
      if (k.description !== "matcher") continue;
      const m = p[k];
      if (m === null || typeof m !== "object" || typeof m.kind !== "string") continue;
      const kind = m.kind.replace(/^Expect/, ""), promise = ["", "resolves", "rejects"][m.promise | 0];
      if (kind === "CustomAsymmetricMatcher") return { kind: "Custom", not: m.not, promise, name: m.a?.name, args: m.b };
      return { kind, not: m.not, promise, sample: m.a, digits: m.b };
    }
  }
  let s;
  try { s = String(v); } catch { s = "AsymmetricMatcher"; }
  return { kind: "Text", text: s };
};

// ---- DOM nodes: dom_format.rs classify(). The printer is js/snapdom.js.
const domNames = { element: /^((HTML|SVG)\w*)?Element$/, list: /^(HTML\w*Collection|NodeList)$/ };
const classify = v => {
  if (v === null || typeof v !== "object") return null;
  const c0 = cls(v);
  if (c0 !== 0 && c0 !== 1 && !isProxy(v)) return null;
  const c = v.constructor;
  if (c === undefined || c === null || c === Object || c === Array) return null;
  if (typeof c === "function" ? !N.isCode(c) : typeof c !== "object") return null;
  const n0 = c.name, name = typeof n0 === "string" ? n0 : "";
  const t0 = v.nodeType, type = typeof t0 === "number" ? t0 : 0;
  const str = k => { const s = v[k]; return typeof s === "string" ? s : null; };
  if (type === 1) {
    const tag = str("tagName");
    if (tag === null) return null;
    if (domNames.element.test(name) || tag.includes("-")) return { kind: "element", tag };
    const h = v.hasAttribute;
    return typeof h === "function" && h.call(v, "is") ? { kind: "element", tag } : null;
  }
  if (type === 3 && name === "Text") { const data = str("data"); return data === null ? null : { kind: "text", data }; }
  if (type === 8 && name === "Comment") { const data = str("data"); return data === null ? null : { kind: "comment", data }; }
  if (type === 11 && name === "DocumentFragment") return { kind: "fragment" };
  if (name === "NamedNodeMap") return { kind: "map", name };
  if (name === "DOMStringMap" || name === "DOMTokenList") return { kind: "record", name };
  return domNames.list.test(name) ? { kind: "list", name } : null;
};
const isDom = v => { try { return classify(v); } catch { return null; } };

// ---- the serializers of expect.addSnapshotSerializer(), the last one first
let serializers = [], serializersFile = null;
const callerFile = () => { const m = /\n\s+at (?:[^\n]*\()?(\/[^\n]*?):\d+:\d+\)?/.exec(new Error().stack ?? ""); return m ? m[1] : null; };
// drops those an earlier test file added itself
const plugins = () => {
  if (serializersFile !== T.file) { serializersFile = T.file; if (serializers.some(s => s.ofFile)) serializers = serializers.filter(s => !s.ofFile); }
  return serializers.length ? serializers.map(s => s.plugin) : null;
};
const addSnapshotSerializer = plugin => {
  const fn = k => plugin !== null && (typeof plugin === "object" || typeof plugin === "function") && typeof plugin[k] === "function";
  if (!fn("test") || !(fn("serialize") || fn("print"))) throw N.codeError("ERR_INVALID_ARG_TYPE", "serializer", "object with a test() and a serialize() or print() function", plugin);
  const ofFile = T.file !== null && callerFile() === T.file;
  plugins();
  // a helper that every test file calls would add its serializer once for each file
  if (!ofFile) for (const s of serializers) if (s.plugin === plugin && !s.ofFile) return;
  serializers.unshift({ plugin, ofFile });
};

// The classes that WebCore makes in Bun, whose constructors an older Bun printed as [class Function]. The classes of
// JavaScript itself and those Bun generates (Response, Request, Blob) always had their names.
const domClasses = new Set(["Buffer", "URL", "URLSearchParams", "Headers", "FormData", "AbortController", "AbortSignal", "Event", "EventTarget", "CustomEvent", "MessageEvent", "ErrorEvent", "CloseEvent", "TextEncoder", "DOMException", "WebSocket", "Worker", "BroadcastChannel", "MessageChannel", "MessagePort", "Performance", "ReadableStream", "WritableStream", "TransformStream", "Crypto", "SubtleCrypto", "CryptoKey"]);

class ImportMetaEnv {}

// ---- Bun's own layout: Formatter::format and print_as of pretty_format.rs
// opt.older: as Bun printed before it called getters and knew DOM nodes (did_older_bun_print)
const printBun = (value, opt) => {
  const older = !!opt?.older, plug = older ? null : opt?.plugins ?? null;
  let out = "", indent = opt?.indent ?? 0, quote = true, est = 0, same = true, config = null;
  const visited = new Set();
  const w = s => { out += s; };
  const tab = () => { out += "  ".repeat(indent < 32 ? indent : 32); };
  const add = n => { est += n; };
  const reset = () => { est = indent * 2; };
  const good = () => { if (est > 80) { reset(); return true; } return false; };
  const comma = () => { out += ","; est++; };
  const key = k => {
    if (typeof k === "symbol") { const d = k.description ?? ""; add(12 + d.length); w("[Symbol(" + d + ")]: "); return; }
    add(k.length + 2);
    // a name that has to be escaped is written as JSON writes it, unless it has characters above U+00FF
    w((/^[A-Za-z_$][\w$]*$/.test(k) || /[^\0-\u00ff]/.test(k) ? '"' + k + '"' : JSON.stringify(k)) + ": ");
  };
  // the properties in the order of their names, a symbol by its description
  const properties = v => {
    const lib = isLib(v), list = [];
    // an older Bun listed nothing of the namespace of a module
    if (older && Object.getPrototypeOf(v) === null && tagName(v) === "Module" && !Object.isExtensible(v)) return list;
    for (const k of N.ownKeys(v)) {
      if (k === "constructor") continue;
      const d = Object.getOwnPropertyDescriptor(v, k);
      if (!d) continue;
      if (lib && typeof k === "string" && k.endsWith("_")) continue;
      // an older Bun printed what is not enumerable too, and did not call getters
      if (!d.enumerable) { if (!older) { same = false; continue; } if (k === "__proto__" || k === Symbol.toStringTag) continue; }
      list.push([typeof k === "symbol" ? k.description ?? "" : k, k, d]);
    }
    list.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
    return list;
  };
  const ACCESSOR = {};
  const valueOf = (v, k, d) => {
    if ("value" in d) return d.value;
    if (!older) same = false;
    if (older) return ACCESSOR;
    if (!d.get) return undefined;
    try { return v[k]; } catch { return ACCESSOR; }
  };
  const object = v => {
    const list = properties(v);
    let i = 0;
    good();
    for (const [, k, d] of list) {
      const x = valueOf(v, k, d);
      if (i === 0) {
        // handle_first_property
        const t = tagName(v);
        if (t && t !== "Object") w(t + " ");
        est = indent * 2 + 1;
        if (indent === 0) w("\n");
        const c = className(v);
        if (c && c !== "Object") w(c + " ");
        w("{\n");
        indent++;
        tab();
      } else { comma(); w("\n"); tab(); reset(); }
      key(k);
      if (x === ACCESSOR) { add(13); w("[native code]"); } else format(x);
      i++;
    }
    if (i === 0) { const c = className(v); w(c !== "Object" ? c + " {}" : "{}"); return; }
    comma();
    indent--;
    w("\n"); tab(); w("}");
    est++;
    if (indent === 0) w("\n");
  };
  const string = (v, regexp) => {
    const isObject = typeof v === "object", s = isObject && !regexp ? String(N.prim(v)) : String(v);
    add(s.length);
    if (isObject && !regexp) {
      if (s.length === 0) { w("String {}"); return; }
      if (indent === 0) w("\n");
      w("String {\n");
      indent++; reset(); tab();
      for (let i = 0; i < s.length; i++) { w('"' + i + '": "' + s[i] + '",\n'); if (i !== s.length - 1) tab(); }
      indent--; est = (indent + 1) * 2;
      w("}\n");
      return;
    }
    if (quote && !regexp) {
      if (s.length === 0) { w('""'); return; }
      const lines = /[\n\r]/.test(s);
      if (lines) w("\n");
      w('"' + (s.includes("\r") ? s.replace(/\r\n?/g, "\n") : s) + '"');
      if (lines) w("\n");
      return;
    }
    w(s);
  };
  const matcher = v => {
    const i = infoOf(v), not = !!i.not;
    const prefix = () => { if (i.promise === "resolves") { add(20); w("promise resolved to "); } else if (i.promise === "rejects") { add(20); w("promise rejected to "); } };
    const named = s => { add(s.length); w(s); };
    switch (i.kind) {
      case "Anything": prefix(); named(not ? "NotAnything" : "Anything"); return;
      case "Any": { prefix(); named(not ? "NotAny<" : "Any<"); const n = className(i.sample); add(n.length + 1); w(n + ">"); return; }
      case "CloseTo": { prefix(); named(not ? "NumberNotCloseTo" : "NumberCloseTo "); const d = i.digits | 0; w((i.sample | 0) + " (" + d + " digit" + (d === 1 ? "" : "s") + ")"); return; }
      case "ObjectContaining": prefix(); named(not ? "ObjectNotContaining " : "ObjectContaining "); printAs(OBJECT, i.sample); return;
      case "StringContaining": prefix(); named(not ? "StringNotContaining " : "StringContaining "); printAs(STRING, i.sample); return;
      case "StringMatching": {
        prefix(); named(not ? "StringNotMatching " : "StringMatching ");
        const was = quote, re = i.sample !== null && typeof i.sample === "object" && cls(i.sample) === 15;
        if (re) quote = false;
        try { printAs(STRING, i.sample, re); } finally { quote = was; }
        return;
      }
      case "Custom": {
        const own = typeof i.print === "function" ? i.print() : undefined;
        if (typeof own === "string") { w(own); return; }
        prefix();
        if (not) named("not ");
        named(String(i.name) + " ");
        printAs(ARRAY, i.args ?? []);
        return;
      }
      case "ArrayContaining": w("ExpectArrayContaining {}"); return;
      case "Text": w(i.text); return;
    }
    printAs(OBJECT, v);
  };
  const jsx = v => {
    w("<");
    const type = v.type;
    let name;
    if (typeof type === "symbol") name = "";
    else if (isStringLike(type)) name = String(type);
    else if (type !== null && (typeof type === "object" || typeof type === "function")) name = nameProperty(type) || "NoName";
    else name = type === undefined ? "unknown" : String(type);
    w(name);
    const k = v.key;
    if (k !== undefined && k !== null) { w(" key="); const was = quote; quote = true; try { format(k); } finally { quote = was; } }
    const props = v.props;
    const done = () => { w("</" + name + ">"); };
    if (props !== null && typeof props === "object") {
      const was = quote;
      quote = true;
      try {
        const keys = Object.keys(props).filter(x => x !== ""), children = props.children, hasChildren = hasOwn(props, "children");
        if (keys.length > 0) {
          // print_jsx_props
          indent++;
          const count = keys.length - (hasChildren ? 1 : 0);
          let n = 0, space = true;
          try {
            for (const p of keys) {
              n++;
              if (p === "children") continue;
              if (space) w(" ");
              space = false;
              w(p.slice(0, 128) + "=");
              format(props[p]);
              if (n + 1 < count && n > 3) { w("\n"); tab(); } else if (n + 1 < count) w(" ");
            }
          } finally { indent--; }
          if (hasChildren) {
            const t = tagOf(children);
            if (t === STRING) {
              const s = String(typeof children === "object" ? N.prim(children) : children);
              if (s.length) {
                w(">");
                if (s.length < 128) w(s); else { w("\n"); indent++; tab(); indent--; w(s); w("\n"); tab(); }
                done();
                return;
              }
            } else if (t === JSX) { w(">\n"); indent++; tab(); try { format(children); } finally { indent--; } w("\n"); tab(); done(); return; }
            else if (t === ARRAY) {
              const n = children.length;
              if (n > 0) {
                w(">\n");
                indent++; quote = false; tab();
                try { for (let j = 0; j < n; j++) { format(children[j]); if (j + 1 < n) { w("\n"); tab(); } } } finally { indent--; quote = true; }
                w("\n"); tab(); done();
                return;
              }
            }
          }
        }
      } finally { quote = was; }
    }
    w(" />");
  };
  const typed = v => {
    const c = cls(v), kind = c === 19 ? "ArrayBuffer" : c === 21 ? "DataView" : typedTag.call(v);
    const items = c === 19 ? new Uint8Array(v) : c === 21 ? new Uint8Array(v.buffer, v.byteOffset, v.byteLength) : v, n = items.length;
    if (indent === 0 && n > 0) w("\n");
    if (kind === "Uint8Array" && className(v) === "Buffer") {
      if (n === 0 && indent === 0) w("\n");
      w("{\n");
      indent++; tab(); w('"data": [');
      indent++;
      for (let i = 0; i < n; i++) { w("\n"); tab(); w(items[i] + ","); }
      indent--;
      if (n > 0) { w("\n"); tab(); }
      w("],\n");
      tab(); w('"type": "Buffer",\n');
      indent--;
      tab(); w("}");
      if (indent === 0) w("\n");
      return;
    }
    w(kind + " [");
    const isFloat = kind.startsWith("Float"), single = kind === "Float32Array";
    indent++;
    for (let i = 0; i < n; i++) { w("\n"); tab(); w((isFloat ? float(items[i], single) : String(items[i])) + ","); }
    indent--;
    if (n > 0) { w("\n"); tab(); w("]"); if (indent === 0) w("\n"); } else w("]");
  };
  const event = v => {
    const t = v.type, name = t === "message" ? "MessageEvent" : t === "error" ? "ErrorEvent" : null;
    if (typeof t !== "string" || name === null) {
      // in JSC isTrusted is a property of the event itself
      const o = Object.create(Object.getPrototypeOf(v));
      for (const k of Object.keys(v)) if (!k.endsWith("_")) o[k] = v[k];
      Object.defineProperty(o, "isTrusted", { value: !!v.isTrusted, enumerable: true, configurable: true });
      printAs(OBJECT, o);
      return;
    }
    w(name + " {\n");
    const was = quote;
    indent++; quote = true;
    try {
      tab(); w('type: "' + t + '",\n');
      const m = v.message;
      if (typeof m === "string") { tab(); w("message: "); format(m); w(", \n"); }
      if (name === "MessageEvent") { tab(); w("data: "); format(v.data); w(", \n"); }
      else if ("error" in v) { tab(); w("error: "); format(v.error); w("\n"); }
    } finally { indent--; quote = was; }
    tab(); w("}");
  };
  const circular = new Set([ARRAY, OBJECT, MAP, SET, JSX]);
  function printAs(tag, v, flag) {
    if (circular.has(tag) && v !== null && typeof v === "object") {
      if (visited.has(v)) { w("[Circular]"); return; }
      visited.add(v);
      try { printed(tag, v, flag); } finally { visited.delete(v); }
    } else printed(tag, v, flag);
  }
  function printed(tag, v, flag) {
    switch (tag) {
      case STRING: string(v, flag ?? (typeof v === "object" && v !== null && cls(v) === 15)); return;
      case INTEGER: { const s = String(v); add(s.length); w(s); return; }
      case BIGINT: { const s = String(v); add(s.length); w(s + "n"); return; }
      case DOUBLE: {
        if (typeof v === "object") { printAs(OBJECT, v); return; }
        const s = Object.is(v, -0) ? "-0" : String(v);
        add(s.length); w(s);
        return;
      }
      case UNDEF: add(9); w("undefined"); return;
      case NULL: add(4); w("null"); return;
      case SYMBOL: { const d = v.description ?? ""; add(6); if (d) { add(d.length + 2); w("Symbol(" + d + ")"); } else w("Symbol"); return; }
      case ERROR: {
        const c = className(v), m0 = v.message, m = m0 === undefined ? "" : String(m0);
        w(m === "" ? "[" + c + "]" : "[" + c + ": " + m + "]");
        return;
      }
      case CLASS: {
        // older versions printed a mock function, URL and the like as [class Function]
        const mock = isMock(v), native = mock || domClasses.has(fnName(v)) && G[fnName(v)] === v;
        if (native && !older) same = false;
        const n = native && older ? "Function" : mock ? "Mock" : className(v);
        add(n.length);
        w(n === "" ? "[class]" : "[class " + n + "]");
        return;
      }
      case FUNCTION: {
        const k = N.fnKind(v), n = nameProperty(v) || (k === 3 ? "AsyncGeneratorFunction" : k === 2 ? "GeneratorFunction" : k === 1 ? "AsyncFunction" : "");
        const t = k === 3 ? "AsyncGeneratorFunction" : k === 2 ? "GeneratorFunction" : k === 1 ? "AsyncFunction" : "";
        const name = t && !tagName(v) ? t : n;
        w(name === "" ? "[Function]" : "[Function: " + name + "]");
        return;
      }
      case ARRAY: {
        const n = v.length >>> 0;
        if (n === 0) { w("[]"); add(2); return; }
        if (indent === 0) w("\n");
        const was = quote;
        indent++; quote = true;
        try {
          add(2);
          reset();
          w("[\n"); tab(); add(1);
          for (let i = 0; i < n; i++) {
            if (i > 0) { comma(); w("\n"); tab(); }
            format(v[i]);
            if (i === n - 1) comma();
          }
        } finally { indent--; quote = was; }
        reset();
        w("\n"); tab(); w("]");
        if (indent === 0) w("\n");
        reset(); add(1);
        return;
      }
      case PRIVATE: {
        if (v[isA]) { matcher(v); return; }
        if (isOf(v, "Response") || isOf(v, "Request") || isOf(v, "Blob")) { w(N.inspect(v)); return; }
        if (isOf(v, "FormData")) {
          const f = v.toJSON;
          if (typeof f === "function") { add(19); w("FormData (entries) "); printAs(OBJECT, Object.setPrototypeOf(Object.defineProperty(f.call(v), Symbol.toStringTag, { value: "FormData", configurable: true }), G.FormData.prototype)); return; }
        }
        printAs(OBJECT, v);
        return;
      }
      case NATIVE: add(13); w("[native code]"); return;
      case PROMISE: if (good()) { w("\n"); tab(); } w("Promise {}"); return;
      case BOOLEAN: {
        if (typeof v === "object") { printAs(OBJECT, v); return; }
        add(v ? 4 : 5); w(v ? "true" : "false");
        return;
      }
      case MAP: case SET: {
        const c = cls(v), weak = c === 17 || c === 18, name = (weak ? "Weak" : "") + (tag === MAP ? "Map" : "Set");
        const size = weak ? 0 : tag === MAP ? Object.getOwnPropertyDescriptor(Map.prototype, "size").get.call(v) : Object.getOwnPropertyDescriptor(Set.prototype, "size").get.call(v);
        if (tag === SET) tab();
        if (size === 0) { w(name + " {}"); return; }
        w("\n" + name + " {\n");
        const was = quote;
        indent++; quote = true;
        try {
          if (tag === MAP) for (const [k, x] of Map.prototype.entries.call(v)) { tab(); format(k); w(" => "); format(x); comma(); w("\n"); }
          else for (const x of Set.prototype.values.call(v)) { tab(); format(x); comma(); w("\n"); }
        } finally { indent--; quote = was; }
        tab(); w("}\n");
        return;
      }
      case JSON_: {
        const s = JSON.stringify(v, null, indent) ?? "";
        add(s.length);
        w(cls(v) === 8 && !isProxy(v) && s.length > 2 ? s.slice(1, -1) : s);
        return;
      }
      case EVENT: event(v); return;
      case JSX: jsx(v); return;
      case OBJECT: { const was = quote; quote = true; try { object(v); } finally { quote = was; } return; }
      case TYPED: typed(v); return;
    }
  }
  const host = { print: (v, at) => { const a = out, b = indent, q = quote; out = ""; indent = at; quote = true; try { format(v); return out; } finally { out = a; indent = b; quote = q; } } };
  function format(v) {
    let tag = tagOf(v);
    if (tag === JSX && v.$$typeof === REACT19) { if (older) tag = OBJECT; else same = false; }
    if (plug) {
      const p = part("snappretty").serialize(plug, v, { indent, format: "bun", refs: [], config, keep: c => { config = c; } });
      if (p !== undefined) { w(indent === 0 && p.includes("\n") ? "\n" + p + "\n" : p); return; }
    }
    if (tag === JSON_ && N.testing && N.metaEnv && v === N.metaEnv()) {
      // import.meta.env, which is an object of its own class upstream: the environment and the variables of Vite
      const o = new ImportMetaEnv();
      for (const k of Object.keys(v).concat(["BASE_URL", "DEV", "MODE", "PROD", "SSR"])) o[k] = v[k];
      printAs(OBJECT, o);
      return;
    }
    if (!older && (tag === OBJECT || tag === ARRAY || tag === JSON_)) {
      const d = isDom(v);
      if (d) {
        const p = part("snapdom").print(v, { indent, depth: 0, layout: "indented", format: "bun", host });
        if (p !== undefined) { same = false; w(indent === 0 && p.includes("\n") ? "\n" + p + "\n" : p); return; }
      }
    }
    printAs(tag, v);
  }
  format(value);
  return { text: out, same: same && !plug };
};

// ---- print_snapshot: the text of a value in the format of the file
const normalize = s => s.includes("\r") ? s.replace(/\r\n?/g, "\n") : s;
const printSnapshot = (value, matchers, format) => {
  if (format === "bun") return printBun(value, { plugins: plugins() });
  const p = part("snappretty").print(value, matchers, format, plugins());
  return { text: /[\r\n]/.test(p) ? "\n" + normalize(p) + "\n" : p, same: false };
};
const wellFormed = s => s.isWellFormed() ? s : s.toWellFormed();
const format = value => printBun(value).text;    // for the diff of a matcher: serializers are for snapshots only
const oneLine = v => cls(v) === 3 ? "[" + String(v) + "]" : N.inspect(v, { depth: 32, compact: true });
const inspect = v => part("snappretty").inspect(v);

// ---- property matchers: Bun__deepMatch with what matched recorded, and the copy that holds the matchers
const enumerable = o => { const ks = []; for (const k in o) ks.push(k); for (let p = o; p !== null && p !== undefined; p = Object.getPrototypeOf(p)) for (const s of Object.getOwnPropertySymbols(p)) if (Object.getOwnPropertyDescriptor(p, s).enumerable && !ks.includes(s)) ks.push(s); return ks; };
const isObj = v => v !== null && (typeof v === "object" || typeof v === "function");
const deepMatch = (obj, subset, records, seen, depth = 0) => {
  if (depth > 2000) throw new RangeError("Maximum call stack size exceeded.");
  if (obj === subset) return true;
  const keys = enumerable(subset);
  if (Array.isArray(obj) && Array.isArray(subset) && obj.length !== subset.length) return false;
  for (const k of keys) {
    if (!(k in obj)) return false;
    const prop = obj[k], want = subset[k];
    if (isObj(want) && want[isA]) { if (!want[isA](prop)) return false; records.push([obj, subset, k, want, undefined]); continue; }
    if (isObj(prop) && prop[isA]) { if (!prop[isA](want)) return false; continue; }
    if (isObj(want) && isObj(prop)) {
      records.push([obj, subset, k, prop, want]);
      let s = seen.get(prop);
      if (!s) seen.set(prop, s = new Set());
      if (s.has(want)) continue;
      s.add(want);
      if (!deepMatch(prop, want, records, seen, depth + 1)) return false;
    } else if (!Object.is(prop, want)) return false;
  }
  return true;
};
const shallowCopy = o => {
  let copy;
  if (Array.isArray(o) && !isProxy(o)) copy = [];
  else if (cls(o) === 0 && !isProxy(o)) copy = Object.create(Object.getPrototypeOf(o));
  else return null;
  for (const k of N.ownKeys(o)) {
    const d = Object.getOwnPropertyDescriptor(o, k);
    if (!d || k === "length" && Array.isArray(o)) continue;
    d.configurable = true;
    if ("value" in d) d.writable = true;
    Object.defineProperty(copy, k, d);
  }
  if (Array.isArray(o)) copy.length = o.length;
  return copy;
};
const replaceMatched = (records, root, rootPattern) => {
  const copies = new Map();    // object -> pattern -> its copy
  const has = (o, p) => copies.get(o)?.has(p) ?? false;
  const put = (o, p) => { let m = copies.get(o); if (!m) copies.set(o, m = new Map()); if (m.has(p)) return false; m.set(p, null); return true; };
  for (const r of records) if (r[4] === undefined) put(r[0], r[1]);
  for (let changed = true; changed;) { changed = false; for (let i = records.length; i-- > 0;) { const r = records[i]; if (r[4] !== undefined && has(r[3], r[4]) && put(r[0], r[1])) changed = true; } }
  for (const [o, m] of copies) for (const p of m.keys()) m.set(p, shallowCopy(o));
  for (const r of records) {
    const holder = copies.get(r[0])?.get(r[1]);
    if (!holder) continue;
    let v = r[3];
    if (r[4] !== undefined) { const nested = copies.get(r[3])?.get(r[4]); if (!nested) continue; v = nested; }
    Object.defineProperty(holder, r[2], { value: v, writable: true, enumerable: true, configurable: true });
  }
  return copies.get(root)?.get(rootPattern) ?? root;
};

// ---- the snapshot file of a test file
const headers = { bun: "// Bun Snapshot v1, https://bun.sh/docs/test/snapshots\n", jest: "// Jest Snapshot v1, https://jestjs.io/docs/snapshot-testing\n", vitest: "// Vitest Snapshot v1, https://vitest.dev/guide/snapshot.html\n" };
const formatOfFile = text => { const i = text.indexOf("\n"), l = i < 0 ? text : text.slice(0, i); return l.startsWith("// Vitest Snapshot v") ? "vitest" : l.startsWith("// Jest Snapshot v") && !l.includes("//bun.sh/") ? "jest" : "bun"; };
const matches = (format, saved, received) => format === "vitest" ? saved.trim() === received.trim() : saved === received;
// The text inside the quotes of a template of JavaScript, for Bun's files and for inline snapshots.
const hex = (c, n) => c.toString(16).toUpperCase().padStart(n, "0");
const escapeTemplate = s => {
  let o = "";
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0x20 && c <= 0x7f) { o += c === 0x5c ? "\\\\" : c === 0x60 ? "\\`" : c === 0x24 && s[i + 1] === "{" ? "\\$" : s[i]; continue; }
    if (c > 0x7f) {
      if (c === 0xfeff || c === 0x2028 || c === 0x2029) o += "\\u" + hex(c, 4);
      else if (c >= 0xd800 && c <= 0xdfff) { const d = s.charCodeAt(i + 1); if (c < 0xdc00 && d >= 0xdc00 && d <= 0xdfff) { o += s[i] + s[i + 1]; i++; } else o += "\ufffd"; }
      else o += s[i];
      continue;
    }
    o += c === 8 ? "\\b" : c === 12 ? "\\f" : c === 10 ? "\n" : c === 13 ? "\\r" : c === 11 ? "\\v" : c === 9 ? "\t" : "\\x" + hex(c, 2);
  }
  return o;
};
const backtick = s => "`" + s.replace(/[`\\]|\$(?=\{)/g, "\\$&") + "`";    // jest-snapshot's printBacktickString
// natural-compare, the order of the keys in the files of Jest and Vitest
const rank = c => c < 45 || c >= 128 ? c : c === 45 ? 65 : c < 48 ? c - 1 : c < 58 ? c + 18 : c < 65 ? c - 11 : c < 91 ? c + 11 : c < 97 ? c - 37 : c < 123 ? c + 5 : c - 63;
const naturalCompare = (a, b) => {
  if (a === b) return 0;
  const at = (s, i) => i < s.length ? rank(s.charCodeAt(i)) : 0;
  const number = (s, i) => { let e = i; while (at(s, e) >= 66 && at(s, e) < 76) e++; return [+s.slice(i, e), e]; };
  for (let i = 0, j = 0;;) {
    const x = at(a, i), y = at(b, j);
    if (x >= 67 && x < 76 && y >= 67 && y < 76) { const [p, e] = number(a, i), [q, f] = number(b, j); if (p !== q) return p < q ? -1 : 1; i = e; j = f; continue; }
    if (x !== y) return x < y ? -1 : 1;
    if (y === 0) return 0;
    i++; j++;
  }
};

// The entries of a file: every statement `exports[KEY] = VALUE;` whose key and value are strings without ${}.
const unescapes = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", v: "\v" };
const readString = (t, i) => {    // a string that starts at t[i]: [its value or null, the index behind it]
  const q = t[i];
  let o = "", plainText = true;
  for (i++; i < t.length; i++) {
    const c = t[i];
    if (c === q) return [plainText ? o : null, i + 1];
    if (c === "\\") {
      const d = t[++i];
      if (d === "x") { o += String.fromCharCode(parseInt(t.slice(i + 1, i + 3), 16)); i += 2; }
      else if (d === "u") { if (t[i + 1] === "{") { const e = t.indexOf("}", i); o += String.fromCodePoint(parseInt(t.slice(i + 2, e), 16)); i = e; } else { o += String.fromCharCode(parseInt(t.slice(i + 1, i + 5), 16)); i += 4; } }
      else if (d === "\r") { if (t[i + 1] === "\n") i++; }
      else if (d === "\n" || d === "\u2028" || d === "\u2029") ;
      else if (d === "0" && !(t[i + 1] >= "0" && t[i + 1] <= "9")) o += "\0";
      else o += d in unescapes ? unescapes[d] : d;
      continue;
    }
    if (q === "`") {
      if (c === "$" && t[i + 1] === "{") { plainText = false; let depth = 1; for (i += 2; i < t.length && depth > 0; i++) { const e = t[i]; if (e === "{") depth++; else if (e === "}") depth--; else if (e === "`" || e === '"' || e === "'") i = readString(t, i)[1] - 1; } i--; continue; }
      if (c === "\r") { o += "\n"; if (t[i + 1] === "\n") i++; continue; }
    } else if (c === "\n") return [null, i];
    o += c;
  }
  return [null, i];
};
const space = (t, i) => {
  for (;;) {
    while (i < t.length && /\s/.test(t[i])) i++;
    if (t[i] === "/" && t[i + 1] === "/") { const e = t.indexOf("\n", i); i = e < 0 ? t.length : e; continue; }
    if (t[i] === "/" && t[i + 1] === "*") { const e = t.indexOf("*/", i + 2); i = e < 0 ? t.length : e + 2; continue; }
    return i;
  }
};
const isQuote = c => c === "`" || c === '"' || c === "'";
const parseFile = (text, values) => {
  try { new Function("exports", "module", "require", text); } catch { return false; }
  let i = 0;
  const n = text.length;
  while (i < n) {
    i = space(text, i);
    if (i >= n) break;
    if (text.startsWith("exports", i)) {
      let j = space(text, i + 7);
      if (text[j] === "[") {
        j = space(text, j + 1);
        if (isQuote(text[j])) {
          const [k, e] = readString(text, j);
          j = space(text, e);
          if (text[j] === "]") {
            j = space(text, j + 1);
            if (text[j] === "=" && text[j + 1] !== "=") {
              j = space(text, j + 1);
              if (isQuote(text[j])) {
                const [v, f] = readString(text, j);
                const g = space(text, f);
                if (g >= n || text[g] === ";" || /[\r\n]/.test(text.slice(f, g)) || text.startsWith("exports", g)) {
                  if (k !== null && v !== null) values.set(k, { value: v, checked: false, stays: false });
                  i = text[g] === ";" ? g + 1 : g;
                  continue;
                }
              }
            }
          }
        }
      }
    }
    // another statement: to its end
    for (let depth = 0; i < n; i++) {
      const c = text[i];
      if (isQuote(c)) { i = readString(text, i)[1] - 1; continue; }
      if (c === "/" && (text[i + 1] === "/" || text[i + 1] === "*")) { i = space(text, i) - 1; continue; }
      if (c === "(" || c === "[" || c === "{") depth++;
      else if (c === ")" || c === "]" || c === "}") depth--;
      else if (c === ";" && depth <= 0) { i++; break; }
    }
  }
  return true;
};

const files = new Map();    // the path of a test file -> the state of its snapshot file
const snapPath = file => { const i = file.lastIndexOf("/"); return file.slice(0, i) + "/__snapshots__" + file.slice(i) + ".snap"; };
class SnapshotError extends Error {}
const problem = code => { const e = new SnapshotError(code); e.code = code; return e; };
const keysAreSorted = values => { let last; for (const k of values.keys()) { if (last !== undefined && naturalCompare(last, k) > 0) return false; last = k; } return true; };
const entryOf = s => s.chain && s.chain[s.i] ? s.chain[s.i] : s.entry;
const isVitest = s => { if (!s) return false; const e = s.entry ?? entryOf(s); return !!(e && e.vitest); };
const fileOf = s => {
  const path = s && s.file || T.file;
  let f = files.get(path);
  if (f) return f;
  const snap = snapPath(path);
  let text = "";
  try { text = fs().readFileSync(snap, "utf8"); } catch (e) { if (e?.code !== "ENOENT") throw problem("open"); }
  const format = text !== "" ? formatOfFile(text) : isVitest(s) ? "vitest" : "bun";
  f = { path, snap, format, values: new Map(), counts: new Map(), buf: "", was: text, opened: false, dirty: false, mayHoldBun: false };
  if (text === "" || T.opt.update && format === "bun") f.buf = headers[format];
  else { f.buf = text; if (!parseFile(text, f.values)) throw problem("parse"); }
  if (format !== "bun") f.buf = "";
  f.mayHoldBun = format === "bun" || !keysAreSorted(f.values);
  files.set(path, f);
  return f;
};
const openToAppend = f => {
  if (f.opened) return;
  const m = fs(), dir = f.snap.slice(0, f.snap.lastIndexOf("/"));
  try { m.mkdirSync(dir, { mode: 0o777 }); } catch (e) { if (e?.code !== "EEXIST") throw problem("mkdir"); }
  try { m.closeSync(m.openSync(f.snap, m.constants.O_CREAT | m.constants.O_RDWR, 0o644)); } catch { throw problem("open"); }
  f.opened = true;
};
const nameOfEntry = (e, sep, keepEmpty) => { const p = [e.name ?? ""]; for (let q = e.parent; q && q.parent; q = q.parent) if (keepEmpty || q.name !== "") p.unshift(q.name); return p.join(sep); };
const jestKey = n => /[\r\n]/.test(n) ? n.replace(/\r/g, "\\r").replace(/\n/g, "\\n") : n;
const nameOf = (s, format, hint) => {
  if (!s) throw problem("concurrent");    // while the file loads nothing is active, which upstream takes for a concurrent group
  if (s.done) throw problem("inactive");
  if (s.single === false) throw problem("concurrent");
  const e = s.entry ?? entryOf(s);
  if (!e) throw problem("notest");
  let name = s.entry ? nameOfEntry(e, format === "vitest" ? " > " : " ", format === "jest") : "";
  if (hint !== "" && !(format === "jest" && name === "")) name += (format === "vitest" ? " > " : ": ") + hint;    // Jest drops the hint of a test without a name
  return format === "jest" ? jestKey(name) : name;
};
// the total counts also a snapshot that then has no name (a concurrent test)
const addCount = (f, s, format, hint, counted) => {
  if (!counted) T.snap.total++;
  const name = nameOf(s, format, hint), count = (f.counts.get(name) ?? 0) + 1;
  f.counts.set(name, count);
  if (s.retry > 0 || s.repeats > 0) (s.snaps ??= []).push([f, name]);
  return [name, count];
};
// a test that runs again counts from where its first attempt began
T.atTestStart.push(s => { if (s.snaps) { for (const [f, name] of s.snaps) { const c = f.counts.get(name); if (c > 0) f.counts.set(name, c - 1); } s.snaps = null; } });
const bunEntry = (k, v) => "\nexports[`" + escapeTemplate(wellFormed(k)) + "`] = `" + escapeTemplate(v) + "`;\n";
// [0] "passed" | "written" | "mismatch", [1] what the file has
const matchOrWrite = (s, received, hint) => {
  const f = fileOf(s), format = f.format;
  T.snap.total++;
  nameOf(s, format, hint);
  if (format === "bun") openToAppend(f);
  const [name, counter] = addCount(f, s, format, hint, true), key = name + " " + counter;
  let earlier, keyInFile;
  if (f.values.has(key)) keyInFile = key;
  else if (format !== "bun" && f.mayHoldBun) { const k = nameOf(s, "bun", hint) + " " + counter; if (f.values.has(k)) keyInFile = k; }
  if (keyInFile !== undefined) {
    const e = f.values.get(keyInFile);
    e.checked = true;
    const rename = T.opt.update && keyInFile !== key;
    if (matches(format, e.value, received) && !rename) { T.snap.passed++; return ["passed"]; }
    if (!T.opt.update) return ["mismatch", e.value];
    if (rename) f.values.delete(keyInFile); else if (format === "bun") earlier = e.value;
  } else if (T.opt.ci && !T.opt.update) { const e = problem("ci"); e.key = key; throw e; }
  if (format === "bun") {
    const was = earlier === undefined ? "" : bunEntry(key, earlier), old = was === "" ? -1 : f.buf.lastIndexOf(was);
    if (old >= 0) f.buf = f.buf.slice(0, old) + bunEntry(key, received) + f.buf.slice(old + was.length);
    else f.buf += bunEntry(key, received);
  } else if (!f.dirty) { openToAppend(f); f.dirty = true; }
  if (earlier === undefined) T.snap.added++;
  f.values.set(key, { value: received, checked: true, stays: false });
  return ["written"];
};
// With --update-snapshots the entries no test asked for go. Those of tests that were skipped or failed stay.
const removeObsolete = (f, run) => {
  if (!T.opt.update || f.format === "bun") return;
  let all = true;
  for (const e of f.values.values()) if (!e.checked) { all = false; break; }
  if (all) return;
  const done = new Set(), names = new Set(), sep = f.format === "vitest" ? " > " : " ", hintSep = f.format === "vitest" ? " > " : ": ";
  for (const g of run.groups ?? []) for (const s of g.seqs) if (s.entry && (s.result === "pass" || s.result === "todo")) done.add(s.entry);
  const walk = scope => { for (const e of scope.entries) { if (e.scope) walk(e); else if (!done.has(e)) { const n = nameOfEntry(e, sep, f.format === "jest"); names.add(f.format === "jest" ? jestKey(n) : n); } } };
  walk(run.root);
  for (const [key, e] of f.values) {
    const end = key.lastIndexOf(" ");
    if (end < 0 || !/^\d+$/.test(key.slice(end + 1))) continue;
    const name = key.slice(0, end);
    let is = names.has(name);
    for (let from = 0, at; !is && (at = name.indexOf(hintSep, from)) >= 0; from = at + 1) is = names.has(name.slice(0, at));
    e.stays = is;
  }
  f.dirty = true;
  for (const [key, e] of [...f.values]) if (!e.checked && !e.stays) f.values.delete(key);
};
const writeSorted = f => {
  const m = fs();
  if (f.values.size === 0) { try { m.unlinkSync(f.snap); } catch (e) { if (e?.code !== "ENOENT") throw problem("write"); } return; }
  const keys = [...f.values.keys()];
  let stays = false;
  if (f.mayHoldBun) for (const e of f.values.values()) if (!e.checked) { stays = true; break; }
  if (!stays) { const at = new Map(keys.map((k, i) => [k, i])); keys.sort((a, b) => naturalCompare(a, b) || at.get(a) - at.get(b)); }
  let text = headers[f.format];
  for (const k of keys) text += "\nexports[" + backtick(wellFormed(k)) + "] = " + backtick(f.values.get(k).value) + ";\n";
  try { m.writeFileSync(f.snap, text); } catch { throw problem("write"); }
};
const writeFile = f => {
  try {
    if (f.dirty) writeSorted(f);
    else if (f.opened && f.format === "bun" && f.buf !== f.was) fs().writeFileSync(f.snap, f.buf);
  } catch { return false; }
  return true;
};
const snapshotError = (e, s, text) => {
  const path = s ? s.file || T.file : T.file;
  switch (e.code) {
    case "open": return new Error("Failed to open snapshot file for test file: " + path);
    case "mkdir": return new Error("Failed to make snapshot directory for test file: " + path);
    case "write": return new Error("Failed write to snapshot file: " + path);
    case "parse": return new Error("Failed to parse snapshot file for: " + path);
    case "ci": return new Error("Snapshot creation is disabled in CI environments unless --update-snapshots is used\nTo override, set the environment variable CI=false.\n\n" + (e.key !== undefined ? 'Snapshot name: "' + e.key + '"\n' : "") + "Received: " + text);
    case "concurrent": return new Error("Snapshot matchers are not supported in concurrent tests");
    case "inactive": return new Error("Snapshot matchers are not supported after the test has finished executing");
    case "notest": return new Error("Snapshot matchers cannot be used outside of a test");
  }
  return new Error("Failed to snapshot value: " + text);
};

// ---- the text of a failure
const diffOf = (received, expected) => {
  try { const d = part("expectdiff").print(false, received, expected); if (typeof d === "string") return d; } catch {}
  const trim = s => s.replace(/^\n/, "").replace(/\n$/, "");
  return T.pretty("Expected: <green>") + trim(expected) + T.pretty("<r>\nReceived: <red>") + trim(received) + T.pretty("<r>");
};

// ---- inline snapshots
const inline = new Map();    // the path of a test file -> what to write into it
const trimInline = s => {    // trim_leading_whitespace_for_inline_snapshot: [the text, the indent or null]
  const first = s.indexOf("\n");
  if (first < 0 || /[^ \t]/.test(s.slice(0, first))) return [s, null];
  let src = s.slice(first + 1);
  const indent = /^[ \t]*/.exec(src)[0], n = indent.length, giveUp = [s, { start: indent, end: indent }];
  if (n === 0) return giveUp;
  let o = "\n";
  src = src.slice(n);
  const nl = src.indexOf("\n");
  if (nl < 0) return giveUp;
  o += src.slice(0, nl + 1);
  src = src.slice(nl + 1);
  while (src.length) {
    const max = Math.min(src.length, n);
    let k = 0;
    while (k < max && (src[k] === " " || src[k] === "\t")) k++;
    src = src.slice(k);
    if (k < max) {
      if (src.length === 0) break;
      if (src[0] === "\n") { o += "\n"; src = src.slice(1); continue; }
      return giveUp;
    }
    const e = src.indexOf("\n");
    if (e < 0) { if (/[^ \t]/.test(src)) return giveUp; break; }
    o += src.slice(0, e + 1);
    src = src.slice(e + 1);
  }
  const last = s.lastIndexOf("\n"), end = s.slice(last + 1);
  if (/[^ \t]/.test(end)) return giveUp;
  return [o, { start: indent, end }];
};
// the place of the call: the first frame of the stack that is a file
const callSite = stack => {
  const m = /\n\s+at (?:[^\n]*\()?(\/[^\n]*?):(\d+):(\d+)\)?/.exec(stack ?? "");
  return m ? { file: m[1], line: +m[2], col: +m[3] } : null;
};
// A scanner of JavaScript that is enough to find the arguments of a call. skipExpr returns the index of the token
// behind the expression that starts at i, and whether the expression is one string without ${}.
const regexAllowed = last => last === "" || /[(,=:[!&|?{};+\-*%<>~^]$/.test(last) || /^(return|typeof|instanceof|in|of|new|delete|void|throw|case|do|else|yield|await)$/.test(last);
const skipExpr = (t, i) => {
  let depth = 0, last = "", tokens = 0, literal = false;
  for (; i < t.length;) {
    i = space(t, i);
    if (i >= t.length) break;
    const c = t[i];
    if (depth === 0 && (c === "," || c === ")" || c === "]" || c === "}")) return { end: i, literal: tokens === 1 && literal, bad: false };
    tokens++;
    if (isQuote(c)) { const [v, e] = readString(t, i); literal = tokens === 1 && v !== null; i = e; last = "x"; continue; }
    if (c === "/" && regexAllowed(last)) {
      let e = i + 1, inClass = false;
      for (; e < t.length && t[e] !== "\n"; e++) { if (t[e] === "\\") e++; else if (t[e] === "[") inClass = true; else if (t[e] === "]") inClass = false; else if (t[e] === "/" && !inClass) break; }
      i = e + 1;
      while (i < t.length && /[a-z]/i.test(t[i])) i++;
      last = "x";
      continue;
    }
    if (c === "(" || c === "[" || c === "{") depth++;
    else if (c === ")" || c === "]" || c === "}") depth--;
    if (/[\w$]/.test(c)) { let e = i; while (e < t.length && /[\w$]/.test(t[e])) e++; last = t.slice(i, e); i = e; continue; }
    last = c;
    i++;
  }
  return { end: i, literal: false, bad: true };
};
const reportInline = (path, text, at, message) => {
  T.flushOut();
  if (at === undefined) { T.err("\n<red>error<r><d>:<r> <b>Failed to update inline snapshot: <r>"); T.raw(message + "\n"); T.err("<d>    at " + path + "<r>\n"); return; }
  const before = text.slice(0, at), line = before.split("\n").length, col = at - before.lastIndexOf("\n");
  T.raw("\n" + line + " | " + (text.split("\n")[line - 1] ?? "") + "\n" + " ".repeat(String(line).length + 3 + col - 1) + "^\n");
  T.err("<red>error<r><d>:<r> <b>Failed to update inline snapshot: <r>"); T.raw(message + "\n"); T.err("<d>    at " + path + ":" + line + ":" + col + "<r>\n");
};
// the index in the text of a line and a column, where the column counts bytes of UTF-8 or units of UTF-16
const indexOfPlace = (text, line, col, name) => {
  let at = 0;
  for (let l = 1; l < line; l++) { at = text.indexOf("\n", at); if (at < 0) return -1; at++; }
  let end = text.indexOf("\n", at);
  if (end < 0) end = text.length;
  let i = at;
  for (let bytes = 1; bytes < col && i < end; i++) { const c = text.charCodeAt(i); bytes += c < 0x80 ? 1 : c < 0x800 ? 2 : c >= 0xd800 && c <= 0xdbff ? 4 : c >= 0xdc00 && c <= 0xdfff ? 0 : 3; }
  if (text.startsWith(name, i)) return i;
  return at + col - 1 <= end ? at + col - 1 : -1;
};
const writeInline = (path, list) => {
  list.sort((a, b) => a.line - b.line || a.col - b.col);
  const m = fs();
  let text;
  try { text = m.readFileSync(path, "utf8"); } catch (e) { reportInline(path, "", undefined, "Failed to open file: " + (e?.code ?? "ENOENT")); return false; }
  let out = "", committed = 0, ok = true, lastLine = 0, lastCol = 0, lastValue = "", added = 0;
  const bad = (at, message) => { reportInline(path, text, at, message); ok = false; };
  for (const ils of list) {
    if (ils.line === lastLine && ils.col === lastCol) {
      if (ils.value !== lastValue) bad(committed, "Multiple inline snapshots on the same line must all have the same value:\n" + diffOf(ils.value, lastValue));
      continue;
    }
    let at = indexOfPlace(text, ils.line, ils.col, ils.kind);
    if (at < 0) { bad(committed, "Ln " + ils.line + ", Col " + ils.col + " not found"); continue; }
    lastLine = ils.line; lastCol = ils.col; lastValue = ils.value;
    if (!text.startsWith(ils.kind, at)) { bad(at, "Could not find '" + ils.kind + "' here"); continue; }
    at = space(text, at + ils.kind.length);
    if (text[at] !== "(") { bad(at, 'Expected "(" but found "' + (text[at] ?? "end of file") + '"'); continue; }
    const afterOpen = space(text, at + 1);
    let start, end, preComma = false;
    if (text[afterOpen] === ")") {
      if (ils.hasMatchers) { bad(afterOpen, "Snapshot has matchers and yet has no arguments"); continue; }
      start = end = afterOpen;
    } else {
      if (text.startsWith("...", afterOpen)) { bad(afterOpen, "Spread is not allowed"); continue; }
      const a = skipExpr(text, afterOpen);
      if (a.bad) { bad(afterOpen, "Unexpected end of file"); continue; }
      let one = true, afterComma = a.end;
      if (text[a.end] === ",") { afterComma = space(text, a.end + 1); one = text[afterComma] === ")"; }
      if (one) {
        if (ils.hasMatchers) { start = a.end; end = afterComma; preComma = true; }
        else { if (!a.literal) { bad(afterOpen, "Argument must be a string literal"); continue; } start = afterOpen; end = a.end; while (end > start && /\s/.test(text[end - 1])) end--; }
      } else {
        if (text.startsWith("...", afterComma)) { bad(afterComma, "Spread is not allowed"); continue; }
        const b = skipExpr(text, afterComma);
        if (b.bad) { bad(afterComma, "Unexpected end of file"); continue; }
        if (!ils.hasMatchers) { bad(afterComma, "Snapshot does not have matchers and yet has two arguments"); continue; }
        if (!b.literal) { bad(afterComma, "Argument must be a string literal"); continue; }
        let close = b.end;
        if (text[close] === ",") close = space(text, close + 1);
        if (text[close] !== ")") { bad(close, "Snapshot expects at most two arguments"); continue; }
        start = afterComma; end = b.end;
        while (end > start && /\s/.test(text[end - 1])) end--;
      }
    }
    if (end < start || start < committed) { bad(start, "Did not advance."); continue; }
    out += text.slice(committed, start);
    committed = end;
    let more = false, startIndent, endIndent;
    if (ils.indent) { startIndent = ils.indent.start; endIndent = ils.indent.end; }
    else { const lineStart = text.lastIndexOf("\n", start - 1) + 1; startIndent = endIndent = /^[ \t]*/.exec(text.slice(lineStart, start))[0]; more = true; }
    let value = ils.value;
    if (value.startsWith("\n")) {
      let o = "\n", src = value.slice(1);
      while (src.length) {
        const e = src.indexOf("\n"), next = e < 0 ? src.length : e + 1;
        if (e >= 0 || true) { if (src[0] !== "\n" && e >= 0) { o += startIndent; if (more) o += ils.vitest && startIndent.includes("\t") ? "\t" : "  "; } }
        o += src.slice(0, next);
        src = src.slice(next);
      }
      value = o + endIndent;
    }
    if (preComma) out += ", ";
    out += "`" + escapeTemplate(value) + "`";
    if (ils.added) added++;
  }
  out += text.slice(committed);
  if (!ok) return false;
  try { m.writeFileSync(path, out); } catch (e) { reportInline(path, text, undefined, "Write file error: " + (e?.code ?? "EIO")); return false; }
  T.snap.added += added;
  return true;
};

T.atFileEnd.push(async run => {
  const path = run?.path ?? T.file, list = inline.get(path), f = files.get(path);
  if (list) { inline.delete(path); if (!writeInline(path, list)) T.snapFailed = true; }
  if (f) {
    files.delete(path);
    if (run?.root) removeObsolete(f, run);
    if (!writeFile(f)) { T.snapFailed = true; T.err("<red>error<r><d>:<r> Failed write to snapshot file: " + path + "\n"); }
  }
});

// ---- the matchers
// x.fail(body, params) of js/expect.js puts the signature of the matcher above the body
const failWith = (x, params, body) => { x.fail(body, params); throw new Error(body); };
const unsigned = (x, text) => { const e = new Error((x.label ?? "") + "\n\nMatcher error: " + text + "\n"); x.fail(e); throw e; };
const HINT = "<green>properties<r><d>, <r>hint", EXPECTED = "<green>expected<r>";
const begin = x => { if (x.not) failWith(x, "", T.pretty("<b>Matcher error<r>: Snapshot matchers cannot be used with <b>not<r>\n")); };
// no file is running, or the expect() was made while another file ran (x.file, when js/expect.js gives it, is
// `T.cur ? T.cur.file : T.file` at the time of expect())
const away = x => !T.cur && !T.file || x.file !== undefined && x.file !== (T.cur ? T.cur.file : T.file);
const outside = (x, not) => failWith(x, "", T.pretty("<b>Matcher error<r>: Snapshot matchers cannot be used outside of a test\n"), not);
const isString = v => typeof v === "string";
const isError = v => v !== null && typeof v === "object" && cls(v) === 3;
// what the received function threw, or with .rejects the reason itself
const thrown = x => {
  const v = x.received;
  if (typeof x.thrown === "function") { const [threw, e] = x.thrown(); if (threw) return e; failWith(x, "", T.pretty("<b>Matcher error<r>: Received function did not throw\n")); }
  if (x.mode) return v;
  if (typeof v !== "function") throw new Error("Expected value must be a function");
  let r;
  try { r = v(); } catch (e) { return e; }
  if (r !== null && typeof r === "object" && cls(r) === 11) {
    try { N.wait(r); } catch (e) { return e; }
  }
  failWith(x, "", T.pretty("<b>Matcher error<r>: Received function did not throw\n"));
};
const messageWithCauses = e => {
  if (!isObj(e)) return undefined;
  const message = e.message;
  if (!("cause" in e)) return message;
  let text = String(message), cause = e.cause;
  const seen = [e];
  while (!seen.includes(cause) && seen.length <= 100) {
    let line;
    if (isError(cause)) line = cause.message; else if (isString(cause)) line = cause; else break;
    text += "\nCause: " + String(line);
    seen.push(cause);
    if (isObj(cause) && "cause" in cause) cause = cause.cause; else break;
  }
  return text;
};
const valueToSnapshot = (r, format) => {
  if (!r.isThrown) return r.value;
  const e = r.value;
  if (format === "vitest") return e;
  if (format === "bun") { if (!isError(e)) return undefined; const m = e.message; return m ? m : undefined; }
  return messageWithCauses(e);
};
// [the value with the matchers in it, the text, whether an older Bun printed the same]
const matchAndFormat = (x, value, matchers, format) => {
  let shown = value;
  if (matchers !== undefined) {
    if (!isObj(value)) failWith(x, HINT, T.pretty("<b>Matcher error: <red>received<r> values must be an object when the matcher has <green>properties<r>\n"));
    const records = [], ok = deepMatch(value, matchers, records, new Map());
    if (!ok) failWith(x, "<green>propertyMatchers<r>", T.pretty("Expected <green>propertyMatchers<r> to match properties from received object\n\nReceived: ") + N.inspect(value) + "\n");
    shown = replaceMatched(records, value, matchers);
  }
  const p = printSnapshot(format === "bun" ? shown : value, matchers, format);
  return [shown, wellFormed(p.text), p.same];
};
const olderPrinted = (v, saved) => printBun(v, { older: true }).text === saved;
const writtenByAnother = (formats, same, r, shown, matchers, saved) => {
  for (const format of (!same || matchers !== undefined ? [null] : []).concat(formats)) {
    try {
      const value = valueToSnapshot(r, format ?? "bun");
      // an older Bun wrote the matchers into the object in place, which did not stick for getters or frozen objects
      if (format === null) { if (matchers !== undefined && olderPrinted(shown, saved) || olderPrinted(value, saved)) return true; }
      else if (wellFormed(printSnapshot(value, matchers, format).text) === saved) return true;
    } catch {}
  }
  return false;
};
const guarded = (s, text, f) => { try { return f(); } catch (e) { if (e instanceof SnapshotError) throw snapshotError(e, s, text); throw e; } };
const snapshot = (x, r, matchers, hint) => {
  const s = T.cur;
  const f = guarded(s, "", () => fileOf(s));
  const format = f.format, value = valueToSnapshot(r, format);
  const [shown, text, same] = matchAndFormat(x, value, matchers, format);
  const outcome = guarded(s, text, () => matchOrWrite(s, text, hint));
  if (outcome[0] !== "mismatch") return;
  const saved = outcome[1];
  if (f.mayHoldBun && writtenByAnother([], same, r, shown, matchers, saved)) { T.snap.passed++; return; }
  T.snap.failed++;
  failWith(x, EXPECTED, diffOf(text, saved) + "\n");
};
const inlineSnapshot = (x, r, matchers, saved) => {
  const s = T.cur, update = T.opt.update;
  const vitest = !!(s && isVitest(s)), format = vitest ? "vitest" : "bun";
  const value = valueToSnapshot(r, format);
  const [shown, text, same] = matchAndFormat(x, value, matchers, format);
  if (away(x)) outside(x);
  // an inline snapshot takes a number among the snapshots of its test, as in Jest
  if (s) {
    try { const f = fileOf(s); addCount(f, s, f.format, ""); }
    catch (e) { if (!(e instanceof SnapshotError)) throw e; if (!["notest", "concurrent", "inactive", "open", "parse"].includes(e.code)) throw snapshotError(e, s, ""); }
  }
  let indent = null;
  if (saved !== undefined) {
    const [trimmed, ind] = trimInline(saved);
    if (matches(format, trimmed, text)) { T.snap.passed++; return; }
    if (update) { T.snap.passed++; indent = ind; }
    // Jest and Vitest print a plain value alike, so one of them is enough
    else if (writtenByAnother(!r.isThrown ? (vitest ? [] : ["jest"]) : vitest ? ["jest"] : ["jest", "vitest"], same, r, shown, matchers, trimmed)) { T.snap.passed++; return; }
    else { T.snap.failed++; failWith(x, EXPECTED, diffOf(text, trimmed) + "\n"); }
  }
  if (T.opt.ci && !update) failWith(x, "", T.pretty("<b>Matcher error<r>: Inline snapshot creation is disabled in CI environments unless --update-snapshots is used.\nTo override, set the environment variable CI=false.\n\nReceived: ") + text);
  const path = s && s.file || T.file, site = callSite(x.stack ?? new Error().stack);
  if (!site || site.file !== path) failWith(x, "", T.pretty("<b>Matcher error<r>: Inline snapshot matchers must be called from the test file:\n  Expected to be called from file: <green>") + JSON.stringify(path) + T.pretty("<r>\n  ") + x.name + T.pretty(" called from file: <red>") + JSON.stringify(site ? site.file : "") + T.pretty("<r>\n"));
  let list = inline.get(path);
  if (!list) inline.set(path, list = []);
  list.push({ line: site.line, col: site.col, value: text, hasMatchers: matchers !== undefined, added: saved === undefined, kind: x.name, indent, vitest });
};
const toMatchFileSnapshot = (x, args) => {
  begin(x);
  const s = T.cur;
  if (away(x)) outside(x, true);
  const [path, hint] = args;
  if (!isString(path)) unsigned(x, "Expected first argument to be a string");
  if (hint !== undefined && !isString(hint)) unsigned(x, "Expected second argument to be a string");
  if (path.includes("\0")) unsigned(x, "Expected first argument to be a string without null bytes");
  const value = x.received;
  let received;
  if (isString(value)) received = value;
  else { received = printSnapshot(value, undefined, "vitest").text; if (received.length > 2 && received.startsWith("\n") && received.endsWith("\n")) received = received.slice(1, -1); }
  received = wellFormed(received);
  const f = guarded(s, received, () => fileOf(s));
  const m = fs(), dir = f.path.slice(0, f.path.lastIndexOf("/")) || "/";
  // a test is shared with other machines, so a path may have the separators of another system
  // (what it appends to its own directory or to one above; the names of those directories stay as they are)
  let portable = path.replace(/\\/g, "/");
  for (let d = dir; ; d = d.slice(0, d.lastIndexOf("/")) || "/") { if (path.startsWith(d)) { portable = d + path.slice(d.length).replace(/\\/g, "/"); break; } if (d === "/") break; }
  let resolved = N.builtin("path").resolve(dir, portable);
  if (path.endsWith("/") && !resolved.endsWith("/")) resolved += "/";
  if (resolved === f.snap) throw new Error("toMatchFileSnapshot() can't write to the test file's own .snap file: " + path);
  // an error of the system names the file
  const withPath = e => { if (e && typeof e.code === "string" && typeof e.message === "string") { e.message = e.message.replace(/ '[^']*'$/, "") + " '" + resolved + "'"; e.path = resolved; } return e; };
  let saved;
  try { saved = m.readFileSync(resolved, "utf8"); } catch (e) { if (e?.code !== "ENOENT") throw withPath(e); }
  guarded(s, received, () => addCount(f, s, f.format, hint ?? ""));
  if (saved !== undefined) {
    if (saved.includes("\r\n") && !received.includes("\r\n")) saved = saved.replace(/\r\n/g, "\n");
    if (saved === received) { T.snap.passed++; return Promise.resolve(); }
    if (!T.opt.update) { T.snap.failed++; failWith(x, "<green>path<r>", diffOf(received, saved) + "\n"); }
  } else if (T.opt.ci && !T.opt.update) throw new Error('Snapshot creation is disabled in CI environments unless --update-snapshots is used\nTo override, set the environment variable CI=false.\n\nSnapshot file: "' + path + '"\nReceived: ' + received);
  try { m.mkdirSync(resolved.slice(0, resolved.lastIndexOf("/")) || "/", { recursive: true }); m.writeFileSync(resolved, received); } catch (e) { throw withPath(e); }
  T.snap.added++;
  return Promise.resolve();
};
const matchers = {
  toMatchSnapshot(x, args) {
    begin(x);
    if (away(x)) outside(x, true);
    const [first, second] = args;
    let properties, hint = "";
    if (args.length >= 2 && second !== undefined) {
      if (!isObj(first)) failWith(x, HINT, T.pretty("Matcher error: Expected <green>properties<r> must be an object\n"));
      if (!isString(second)) unsigned(x, "Expected second argument to be a string");
      properties = first; hint = second;
    } else if (isString(first)) hint = first;
    else if (isObj(first)) properties = first;
    else if (first !== undefined) unsigned(x, "Expected first argument to be a string or object");
    return snapshot(x, { isThrown: false, value: x.received }, properties, hint);
  },
  toMatchInlineSnapshot(x, args) {
    begin(x);
    let properties, saved;
    if (args.length === 1) {
      if (isString(args[0])) saved = args[0];
      else if (isObj(args[0])) properties = args[0];
      else unsigned(x, "Expected first argument to be a string or object");
    } else if (args.length > 1) {
      if (!isObj(args[0])) failWith(x, HINT, T.pretty("Matcher error: Expected <green>properties<r> must be an object\n"));
      properties = args[0];
      if (isString(args[1])) saved = args[1];
    }
    return inlineSnapshot(x, { isThrown: false, value: x.received }, properties, saved);
  },
  toThrowErrorMatchingSnapshot(x, args) {
    begin(x);
    if (away(x)) outside(x, true);
    const hint = args[0];
    if (hint !== undefined && !isString(hint)) unsigned(x, "Expected first argument to be a string");
    return snapshot(x, { isThrown: true, value: thrown(x) }, undefined, hint ?? "");
  },
  toThrowErrorMatchingInlineSnapshot(x, args) {
    begin(x);
    let saved;
    if (args.length === 1) { if (isString(args[0])) saved = args[0]; else unsigned(x, "Expected first argument to be a string"); }
    else if (args.length > 1) unsigned(x, "Expected zero or one arguments");
    return inlineSnapshot(x, { isThrown: true, value: thrown(x) }, undefined, saved);
  },
  toMatchFileSnapshot,
};
// the call of js/expect.js before it gives the matchers their arguments as they are
const match = (v, hint) => {
  let message;
  const x = { received: v, not: false, mode: "", name: "toMatchSnapshot", fail(m) { message = String(m?.message ?? m); throw new SnapshotError(message); } };
  try { matchers.toMatchSnapshot(x, hint === undefined ? [] : [hint]); return { pass: true }; }
  catch (e) { if (message === undefined) throw e; return { pass: false, expected: message }; }
};
const matcherInfo = v => { if (!v[isA]) return null; const i = infoOf(v); return i.kind === "Text" ? null : i; };
return { format, oneLine, inspect, matchers, matcherInfo, addSnapshotSerializer, addSerializer: addSnapshotSerializer, match, printSnapshot, classify, className, tagName, escapeTemplate };
