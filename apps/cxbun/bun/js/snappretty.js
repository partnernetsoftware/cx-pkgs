// bun:test: the layout of Jest's and Vitest's snapshots, which is the one of the package pretty-format with the plugins
// of jest-snapshot (print_like_pretty_format in pretty_format.rs of Bun), the serializers of
// expect.addSnapshotSerializer() and how Vitest prints a value in the title of a test. Loaded by js/snapshot.js when
// a snapshot file of Jest or Vitest, a serializer or such a title needs it.
// Gives {print(value, propertyMatchers, format, plugins), serialize(plugins, value, o), inspect(value)}.
const T = N.T;
const S = T.part("snapshot");
const MAX_INDENT = 4096, MAX_LENGTH = (1 << 29) - 24, TRUNCATE = 40;
// the text of a value as a template takes it: a symbol throws
const String = v => { if (typeof v === "symbol") throw new TypeError("Cannot convert a symbol to a string"); return G.String(v); };
const isObject = v => v !== null && (typeof v === "object" || typeof v === "function");
const callable = v => typeof v === "function";
const isString = v => typeof v === "string";
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const tagOf = v => Object.prototype.toString.call(v);
const overflow = () => new RangeError("Maximum call stack size exceeded.");
// value[name], with the words of the error of pretty-format's own engine when the value is null or undefined
const get = (v, name) => { if (v === undefined || v === null) throw new TypeError("Cannot read properties of " + v + " (reading '" + String(name) + "')"); return v[name]; };
const firstTruthy = (o, names) => { for (const n of names) { const v = get(o, n); if (v) return v; } return undefined; };
const symbolIs = (v, name) => typeof v === "symbol" && v === Symbol.for(name);
const kinds = { "[object Array]": "List", "[object Map]": "Map", "[object Set]": "Set", "[object Date]": "Date", "[object Error]": "Error", "[object RegExp]": "RegExp", "[object Arguments]": "Arguments", "[object WeakMap]": "WeakMap", "[object WeakSet]": "WeakSet", "[object Function]": "Function", "[object GeneratorFunction]": "Function", "[object Symbol]": "Symbol", "[object Promise]": "Promise", "[object ArrayBuffer]": "List", "[object DataView]": "List", "[object Float32Array]": "List", "[object Float64Array]": "List", "[object Int8Array]": "List", "[object Int16Array]": "List", "[object Int32Array]": "List", "[object Uint8Array]": "List", "[object Uint8ClampedArray]": "List", "[object Uint16Array]": "List", "[object Uint32Array]": "List" };
const kindOf = v => {
  const k = kinds[tagOf(v)];
  if (k) return k;
  for (let p = v, i = 0; p !== null;) { if (N.proxied(p, 0) !== undefined && ++i > 1000) throw overflow(); p = Object.getPrototypeOf(p); if (p === Error.prototype) return "Error"; }
  return "Object";
};
// the count of `for (let i = 0; i < value.length; i++)`
const lengthOf = v => {
  let n = get(v, "length");
  if (typeof n !== "number") { if (typeof n === "bigint") { if (n > 0n) throw new TypeError("Cannot mix BigInt and other types, use explicit conversions"); return 0; } n = Number(n); }
  n = Math.ceil(n);
  return n >= 4294967295 ? 4294967295 : n > 0 ? n : 0;
};
const hasIndex = (v, i) => { if (!isObject(v)) throw new TypeError("Cannot use the 'in' operator on a value that is not an object"); return i in v; };
const isMockState = o => { const p = Object.getPrototypeOf(o); if (p === null || p === Object.prototype) return false; const d = Object.getOwnPropertyDescriptor(p, "lastCall"); return !!d && callable(d.get) && !N.isCode(d.get) && hasOwn(p, "settledResults"); };
// The enumerable properties of an object itself, names before symbols. each(key, value, rest): past maxWidth it is
// called once with the number of those left.
const forEachProperty = (value, vitest, sorted, maxWidth, each) => {
  if (value === undefined || value === null) throw new TypeError("Cannot convert undefined or null to object");
  const object = Object(value), names = [], symbols = [];
  let lastCall = false;
  for (const k of Reflect.ownKeys(object)) { const d = Reflect.getOwnPropertyDescriptor(object, k); if (d && d.enumerable) (typeof k === "symbol" ? symbols : names).push(k); }
  if (isMockState(object)) { lastCall = true; names.push("lastCall"); if (vitest) names.push("settledResults"); }
  if (sorted) names.sort((a, b) => { for (let i = 0; ; ) { const x = a.codePointAt(i), y = b.codePointAt(i); if (x === undefined || y === undefined) return (x === undefined ? 0 : 1) - (y === undefined ? 0 : 1); if (x !== y) return x - y; i += x > 0xffff ? 2 : 1; } });
  const keys = names.concat(symbols);
  let printed = 0;
  for (const key of keys) {
    if (printed++ === maxWidth) { each(undefined, undefined, keys.length - maxWidth); return; }
    const member = object[key];
    if (lastCall && key === "lastCall" && !vitest && member === undefined) continue;
    if (each(key, member) === false) return;
  }
};
const toRegExp = pattern => { if (!isString(pattern)) return pattern; try { return new RegExp(pattern); } catch { return pattern; } };
const isPlainObject = v => isObject(v) && !callable(v) && !Array.isArray(v);
// Our asymmetric matchers as Jest's and Vitest's are made: [sample, inverse, precision]
const matcherOf = v => { if (!isObject(v) || callable(v)) return null; const i = S.matcherInfo(v); return i; };
const membersOfMatcher = v => {
  const i = matcherOf(v);
  if (!i) return null;
  switch (i.kind) {
    case "StringMatching": return [toRegExp(i.sample), !!i.not];
    case "CloseTo": return [i.sample, !!i.not, i.digits];
    case "Custom": return [i.args, !!i.not];
    case "Anything": return [undefined, !!i.not];
  }
  return [i.sample, !!i.not];
};
const isAnyOrAnything = v => { const i = matcherOf(v); return !!i && (i.kind === "Any" || i.kind === "Anything"); };
const define = (o, k, v) => { Object.defineProperty(o, k, { value: v, writable: true, enumerable: true, configurable: true }); };

// ---- jest-snapshot's deepMerge and Vitest's deepMergeSnapshot: the value with the property matchers in it
const deepMergeArray = (target, source, format) => {
  const vitest = format === "vitest", merged = [], hasTarget = !(vitest && target === undefined);
  if (hasTarget) for (let i = 0, n = lengthOf(target); i < n; i++) merged[i] = target[i];
  if (vitest && source === undefined) return merged;
  if (vitest && !Array.isArray(source)) throw new TypeError("source.forEach is not a function");
  for (let i = 0, n = lengthOf(source); i < n; i++) {
    if (vitest && !hasIndex(source, i)) continue;
    const fromSource = source[i], fromTarget = hasTarget ? target[i] : undefined;
    merged[i] = Array.isArray(fromTarget) && (vitest || Array.isArray(fromSource)) ? deepMergeArray(fromTarget, fromSource, format)
      : isPlainObject(fromTarget) && (vitest || !isAnyOrAnything(fromSource)) ? deepMerge(fromTarget, fromSource, format) : fromSource;
  }
  return merged;
};
const forEachMemberOfSource = (source, format, each) => {
  const m = membersOfMatcher(source);
  if (m) {
    each("$$typeof", Symbol.for("jest.asymmetricMatcher"));
    each("inverse", m[1]);
    if (m.length > 2) each("precision", m[2]);
    each("sample", m[0]);
    return;
  }
  forEachProperty(source, format === "vitest", true, Infinity, (key, value) => { if (isString(key)) each(key, value); });
};
function deepMerge(target, source, format, depth = 0) {
  if (depth > 3000) throw overflow();
  if (Array.isArray(target) && Array.isArray(source)) return deepMergeArray(target, source, format);
  if (!isPlainObject(target) || !isPlainObject(source)) return target;
  const merged = {};
  forEachProperty(target, format === "vitest", true, Infinity, (key, value) => { define(merged, key, value); });
  forEachMemberOfSource(source, format, (key, fromSource) => {
    const isMatcher = () => !!matcherOf(fromSource) || !!fromSource.$$typeof;
    let value;
    if (isPlainObject(fromSource) && !isMatcher()) value = key in target ? deepMerge(target[key], fromSource, format, depth + 1) : fromSource;
    else if (Array.isArray(fromSource)) value = deepMergeArray(target[key], fromSource, format);
    else value = fromSource;
    define(merged, key, value);
  });
  return merged;
}

const unquotable = k => k !== "__proto__" && /^[A-Za-z_][A-Za-z0-9_]*$/.test(k);
const hiddenByVitest = s => s.startsWith("__vitest_") && /__vitest_\d+__/.test(s);
const printedByPlugin = p => { if (!isString(p)) throw new TypeError("A snapshot serializer must return a string, received " + (p === null ? "null" : typeof p)); return p; };
const indentLines = (text, indentation) => text.replace(/\n/g, "\n" + indentation);
const number = n => Object.is(n, -0) ? "-0" : String(n);
const reactTypeName = (type, legacy) => {
  const wrapped = (wrapper, name) => name ? wrapper + "(" + String(name) + ")" : wrapper;
  if (isString(type)) return type;
  if (callable(type)) { const n = firstTruthy(type, ["displayName", "name"]); return n ? String(n) : "Unknown"; }
  if (symbolIs(type, "react.fragment")) return "React.Fragment";
  if (symbolIs(type, "react.suspense")) return "React.Suspense";
  if (isObject(type)) {
    const kind = type.$$typeof;
    if (symbolIs(kind, legacy ? "react.provider" : "react.context")) return "Context.Provider";
    if (symbolIs(kind, legacy ? "react.context" : "react.consumer")) return "Context.Consumer";
    if (symbolIs(kind, "react.forward_ref")) { const n = firstTruthy(type, ["displayName"]); return n ? String(n) : wrapped("ForwardRef", firstTruthy(type.render, ["displayName", "name"])); }
    if (symbolIs(kind, "react.memo")) return wrapped("Memo", firstTruthy(type, ["displayName"]) ?? firstTruthy(type.type, ["displayName", "name"]));
  }
  return "UNDEFINED";
};

// ---- the printer. o: {format, indent, depth, maxDepth, maxWidth, inline, callToJSON, plugins, config, ancestors}
const printer = o => {
  const format = o.format, vitest = format === "vitest", inline = !!o.inline;
  let out = "", indent = o.indent ?? 0, depth = o.depth ?? 0, maxDepth = o.maxDepth ?? Infinity, maxWidth = o.maxWidth ?? Infinity;
  let basicProto = false, fnNames = false, isInline = inline, items = 0, config = o.config ?? null;
  const callToJSON = o.callToJSON ?? true, plugins = o.plugins ?? null, ancestors = o.ancestors ? o.ancestors.slice() : [], outputAtDepth = [];
  const newLine = () => { out += isInline ? " " : "\n" + "  ".repeat(indent); };
  const startItem = () => { if (isInline && items > 0) out += ","; items++; newLine(); };
  const endItem = () => { if (!isInline) out += ","; };
  const atMaxDepth = () => depth >= maxDepth;
  const deeper = f => { depth++; try { return f(); } finally { depth--; } };
  const indented = f => {
    const empty = out.length, was = items;
    indent++; items = 0;
    try { f(); } finally { indent--; items = was; }
    if (out.length !== empty) newLine();
  };
  const rest = n => { out += "\u2026" + (n === undefined || n === null ? "" : "(" + number(n) + ")"); };
  const checkLength = () => { if (out.length > MAX_LENGTH) throw new RangeError("The value is too large to print in a snapshot"); };

  // a serializer of expect.addSnapshotSerializer(): call_serializer
  const callSerializer = (plugin, value) => {
    if (!config) {
      const none = { close: "", open: "" };
      config = { callToJSON: true, colors: { comment: none, content: none, prop: none, tag: none, value: none }, compareKeys: undefined, escapeRegex: true, escapeString: false, indent: "  ", maxDepth: Infinity, maxWidth: Infinity, min: false, plugins, printBasicPrototype: false, printFunctionName: false, spacingInner: "\n", spacingOuter: "\n" };
      if (vitest) config.printShadowRoot = true;
      if (o.keep) o.keep(config);
    }
    const indentation = "  ".repeat(indent), refs = ancestors.slice(), cfg = config;
    const serialize = plugin.serialize;
    if (callable(serialize)) return serialize.call(plugin, value, cfg, indentation, ancestors.length, refs, function printer(v, c, i, d, r, called) { return printForSerializer(v, c, i, r, !!called); });
    const print = plugin.print;
    if (!callable(print)) return undefined;
    const inner = "  ".repeat(indent + 1);
    return print.call(plugin, value, N.named("bound print", v => printForSerializer(v, cfg, indentation, refs, false)), N.named("bound indent", text => inner + indentLines(String(text), inner)), { edgeSpacing: "\n", min: false, spacing: "\n" }, cfg.colors);
  };
  const withSerializer = value => {
    if (!plugins) return false;
    for (let i = 0; i < plugins.length; i++) {
      const plugin = plugins[i];
      if (!isObject(plugin)) continue;
      const test = plugin.test;
      if (!callable(test) || !test.call(plugin, value)) continue;
      out += printedByPlugin(callSerializer(plugin, value));
      return true;
    }
    return false;
  };

  const printFunction = f => {
    if (!isInline && !fnNames) { out += "[Function]"; return; }
    const name = firstTruthy(f, ["name"]);
    out += "[Function " + (name ? String(name) : "anonymous") + "]";
  };
  const constructorName = (value, basic) => {
    const c = value.constructor, name = callable(c) ? firstTruthy(c, ["name"]) : undefined, text = name ? String(name) : "Object";
    if (!(text === basic && !basicProto)) out += text + " ";
  };
  const listItems = list => indented(() => {
    const tag = isObject(list) ? tagOf(list) : "";
    if (tag === "[object ArrayBuffer]" || tag === "[object DataView]") {
      let bytes;
      try { bytes = tag === "[object DataView]" ? new Int8Array(list.buffer, list.byteOffset, list.byteLength) : new Int8Array(list); } catch { return; }
      for (let i = 0; i < bytes.length; i++) {
        startItem();
        if (i === maxWidth) { rest(bytes.length - i); break; }
        out += bytes[i];
        endItem();
      }
      return;
    }
    const length = lengthOf(list);
    for (let i = 0; i < length; i++) {
      checkLength();
      startItem();
      if (i === maxWidth) { rest(length - i); break; }
      const value = isObject(list) ? list[i] : undefined;
      if (value !== undefined || hasIndex(list, i)) child(value);
      endItem();
    }
  });
  // hasSize: Vitest gives the size of a Map or Set, so the ellipsis can say how many items are left
  const iterated = (collection, method, separator, hasSize) => {
    const f = collection[method];
    let left;
    if (hasSize && vitest) { const size = collection.size; if (typeof size === "number") left = size - maxWidth; }
    indented(() => {
      if (!callable(f)) throw new TypeError(method + " is not a function");
      const iterator = f.call(collection);
      for (;;) {
        const current = iterator.next();
        if (get(current, "done")) return;
        checkLength();
        startItem();
        if (items - 1 === maxWidth) { rest(left); return; }
        const value = current.value;
        if (separator !== null) { child(get(value, 0)); out += separator; child(get(value, 1)); } else child(value);
        endItem();
      }
    });
  };
  const objectProperties = object => indented(() => {
    forEachProperty(object, vitest, !isInline, maxWidth, (key, value, left) => {
      startItem();
      if (key === undefined) { rest(left); return; }
      if (isInline && isString(key) && unquotable(key)) out += key; else child(key);
      out += ": ";
      child(value);
      endItem();
    });
  });
  const mockFunction = f => {
    const name = f.getMockName();
    out += "[MockFunction" + (name === (vitest ? "vi.fn()" : "jest.fn()") ? "" : " " + String(name)) + "]";
    const calls = get(get(f, "mock"), "calls"), length = get(calls, "length");
    if (!(vitest ? length !== 0 : Number(length) > 0)) return;
    out += " {";
    indented(() => { newLine(); out += '"calls": '; child(calls); out += ","; newLine(); out += '"results": '; child(get(get(f, "mock"), "results")); out += ","; });
    out += "}";
  };
  const ownMatcher = value => {
    const i = matcherOf(value);
    if (!i) return false;
    const not = !!i.not;
    switch (i.kind) {
      case "ArrayContaining":
        if (atMaxDepth()) { out += not ? "[ArrayNotContaining]" : "[ArrayContaining]"; return true; }
        out += not ? "ArrayNotContaining [" : "ArrayContaining [";
        deeper(() => listItems(i.sample));
        out += "]";
        return true;
      case "ObjectContaining":
        if (atMaxDepth()) { out += not ? "[ObjectNotContaining]" : "[ObjectContaining]"; return true; }
        out += not ? "ObjectNotContaining {" : "ObjectContaining {";
        deeper(() => objectProperties(i.sample));
        out += "}";
        return true;
      case "StringContaining": out += not ? "StringNotContaining " : "StringContaining "; child(i.sample); return true;
      case "StringMatching": out += not ? "StringNotMatching " : "StringMatching "; child(toRegExp(i.sample)); return true;
      case "CloseTo": { const d = i.digits | 0; out += (not ? "NumberNotCloseTo " : "NumberCloseTo ") + String(i.sample) + " (" + d + " digit" + (d === 1 ? "" : "s") + ")"; return true; }
      case "Custom": {
        out += (not ? "not." : "") + String(i.name ?? "") + "<";
        const args = i.args ?? [];
        for (let k = 0; k < args.length; k++) {
          if (k > 0) out += ", ";
          if (vitest) {
            const outer = [indent, basicProto, fnNames, isInline, maxDepth, maxWidth];
            indent = 0; basicProto = true; fnNames = true; isInline = false; maxDepth = Infinity; maxWidth = Infinity;
            try { child(args[k]); } finally { [indent, basicProto, fnNames, isInline, maxDepth, maxWidth] = outer; }
          } else out += String(args[k]);
        }
        out += ">";
        return true;
      }
      case "Any": { const n = S.className(i.sample); out += "Any<" + (n === "" ? "<anonymous>" : n) + ">"; return true; }
      case "Anything": out += "Anything"; return true;
    }
    return false;
  };
  const foreignMatcher = m => {
    const name = m.toString(), text = isString(name) ? name : "";
    const isList = text === "ArrayContaining" || text === "ArrayNotContaining", isRecord = text === "ObjectContaining" || text === "ObjectNotContaining";
    if ((isList || isRecord) && atMaxDepth()) out += "[" + String(name) + "]";
    else if (isList) { out += String(name) + " ["; const sample = m.sample; deeper(() => listItems(sample)); out += "]"; }
    else if (isRecord) { out += String(name) + " {"; const sample = m.sample; deeper(() => objectProperties(sample)); out += "}"; }
    else if (["StringMatching", "StringNotMatching", "StringContaining", "StringNotContaining"].includes(text)) { out += String(name) + " "; child(m.sample); }
    else {
      const f = m.toAsymmetricMatcher;
      if (!callable(f)) throw new TypeError("Asymmetric matcher " + String(get(get(m, "constructor"), "name")) + " does not implement toAsymmetricMatcher()");
      out += printedByPlugin(f.call(m));
    }
  };
  const immutableRecord = record => {
    const leaf = atMaxDepth(), name = firstTruthy(record, ["_name"]);
    out += (leaf ? "[Immutable." : "Immutable.") + (name ? String(name) : "Record");
    if (leaf) { out += "]"; return; }
    out += " {";
    deeper(() => indented(() => {
      for (let i = 0; i < lengthOf(record._keys);) {
        const key = get(record._keys, i++), value = record.get(key);
        checkLength();
        startItem();
        if (i - 1 === maxWidth) { rest(); break; }
        child(key); out += ": "; child(value);
        endItem();
      }
    }));
    out += "}";
  };
  const immutable = value => {
    if (value["@@__IMMUTABLE_ITERABLE__@@"] !== true && value["@@__IMMUTABLE_RECORD__@@"] !== true) return false;
    const has = names => firstTruthy(value, names) !== undefined;
    let name, keyed, listed = true;
    if (has(["@@__IMMUTABLE_MAP__@@"])) { name = has(["@@__IMMUTABLE_ORDERED__@@"]) ? "OrderedMap" : "Map"; keyed = true; }
    else if (has(["@@__IMMUTABLE_LIST__@@"])) { name = "List"; keyed = false; }
    else if (has(["@@__IMMUTABLE_SET__@@"])) { name = has(["@@__IMMUTABLE_ORDERED__@@"]) ? "OrderedSet" : "Set"; keyed = false; }
    else if (has(["@@__IMMUTABLE_STACK__@@"])) { name = "Stack"; keyed = false; }
    else if (!has(["@@__IMMUTABLE_SEQ__@@"])) { immutableRecord(value); return true; }
    else if (has(["@@__IMMUTABLE_KEYED__@@"])) { name = "Seq"; keyed = true; listed = has(["_iter", "_object"]); }
    else { name = "Seq"; keyed = false; listed = has(["_iter", "_array", "_collection", "_iterable"]); }
    if (atMaxDepth()) { out += "[Immutable." + name + "]"; return true; }
    out += "Immutable." + name + (keyed ? " {" : " [");
    if (!listed) out += "\u2026";
    else if (keyed) deeper(() => iterated(value, "entries", ": ", false));
    else deeper(() => iterated(value, "values", null, false));
    out += keyed ? "}" : "]";
    return true;
  };
  const markupChild = c => {
    checkLength();
    newLine();
    if (!isString(c)) { child(c); return; }
    out += c.replace(/[<>]/g, m => m === "<" ? "&lt;" : "&gt;");
  };
  const flattened = (c, level = 0) => {
    if (level > 3000) throw overflow();
    if (Array.isArray(c)) { for (let i = 0, n = lengthOf(c); i < n; i++) flattened(c[i], level + 1); return; }
    if (c === undefined || c === null || c === false || c === "") return;
    markupChild(c);
  };
  const mapped = children => {
    if (!Array.isArray(children)) throw new TypeError("children.map is not a function");
    for (let i = 0, n = lengthOf(children); i < n; i++) if (hasIndex(children, i)) markupChild(children[i]);
  };
  const markup = (tag, props, skipChildren, children, hasChildren) => {
    out += "<" + tag;
    const afterTag = out.length;
    if (props !== markup) {    // markup itself stands for "no props"
      indent++;
      try {
        forEachProperty(props, vitest, true, Infinity, (key, value) => {
          if (!isString(key) || value === undefined) return;
          if (skipChildren && key === "children") return;
          if (vitest && isString(value) && hiddenByVitest(value)) return;
          newLine();
          out += key + "=";
          // on a line of its own inside the braces; the line break goes when it fitted on one line
          const braces = !isString(value), open = out.length + 1;
          let start;
          indent++;
          try {
            if (braces) { out += "{"; newLine(); }
            start = out.length;
            child(value);
          } finally { indent--; }
          if (braces) {
            if (out.indexOf("\n", start) >= 0) newLine(); else out = out.slice(0, open) + out.slice(start);
            out += "}";
          }
        });
      } finally { indent--; }
    }
    const hasProps = out.length !== afterTag;
    if (hasProps) newLine();
    const endOfOpenTag = out.length;
    out += ">";
    if (hasChildren) { indent++; try { if (skipChildren) flattened(children); else mapped(children); } finally { indent--; } }
    if (out.length === endOfOpenTag + 1) { out = out.slice(0, endOfOpenTag) + (hasProps && !isInline ? "/>" : " />"); return; }
    newLine();
    out += "</" + tag + ">";
  };
  const reactTestJson = object => {
    const tag = String(object.type);
    if (atMaxDepth()) { out += "<" + tag + " \u2026 />"; return; }
    const props = object.props, children = object.children;
    deeper(() => markup(tag, props ? props : markup, false, children, !!children));
  };
  const reactElement = (element, legacy) => {
    const tag = reactTypeName(element.type, legacy);
    if (atMaxDepth()) { out += "<" + tag + " \u2026 />"; return; }
    const props = element.props, none = props === undefined || props === null, children = none ? undefined : props.children;
    deeper(() => markup(tag, props, true, children, !none));
  };
  const dom = value => {
    if (!S.classify(value)) return false;
    const host = { print: (v, at, level) => { const a = out, b = indent, c = depth; out = ""; indent = at; depth = level; try { print(v, false); return out; } finally { out = a; indent = b; depth = c; } } };
    const p = T.part("snapdom").print(value, { indent, depth, layout: isInline ? "inline" : "indented", format, maxDepth, maxWidth, host });
    if (p === undefined) return false;
    out += p;
    return true;
  };
  // jest-snapshot's plugins, in its order
  const withPlugin = value => {
    const type = value.$$typeof;
    if (symbolIs(type, "react.test.json")) { reactTestJson(value); return true; }
    if (!callable(value) && (symbolIs(type, "react.element") || symbolIs(type, "react.transitional.element"))) { reactElement(value, symbolIs(type, "react.element")); return true; }
    if (dom(value) || immutable(value)) return true;
    if (ownMatcher(value)) return true;
    if (symbolIs(type, "jest.asymmetricMatcher")) { foreignMatcher(value); return true; }
    if (!isInline && value._isMockFunction) { mockFunction(value); return true; }
    return false;
  };
  const complex = (value, kind, calledToJSON) => {
    const hit = depth > maxDepth;
    if (callToJSON && !hit && !calledToJSON && !(value instanceof G.Headers || value instanceof G.FormData || value instanceof G.URLSearchParams)) {
      const toJSON = value.toJSON;
      if (callable(toJSON)) { print(toJSON.call(value), true); return; }
    }
    switch (kind) {
      case "Arguments":
        if (hit) { out += "[Arguments]"; return; }
        out += isInline ? "[" : "Arguments [";
        listItems(value);
        out += "]";
        return;
      case "List": {
        const name = get(value.constructor, "name");
        if (hit) { out += "[" + String(name) + "]"; return; }
        if (basicProto || name !== "Array") out += String(name) + " ";
        out += "[";
        listItems(value);
        out += "]";
        return;
      }
      case "Map": if (hit) { out += "[Map]"; return; } out += "Map {"; iterated(value, "entries", " => ", true); out += "}"; return;
      case "Set": if (hit) { out += "[Set]"; return; } out += "Set {"; iterated(value, "values", null, true); out += "}"; return;
    }
    if (hit || value === G) { out += "["; constructorName(value, ""); out = out.slice(0, -1) + "]"; return; }
    constructorName(value, "Object");
    out += "{";
    objectProperties(value);
    out += "}";
  };
  const object = (value, calledToJSON) => {
    if (withPlugin(value)) return;
    if (callable(value)) { printFunction(value); return; }
    const kind = kindOf(value);
    switch (kind) {
      case "WeakMap": out += "WeakMap {}"; return;
      case "WeakSet": out += "WeakSet {}"; return;
      case "Function": printFunction(value); return;
      case "Symbol": { const text = G.String(value); out += text.startsWith("Symbol(") && !text.includes("\n") && text.includes(")") ? text.slice(0, text.lastIndexOf(")") + 1) : text; return; }
      case "Date": { let iso; try { iso = Date.prototype.toISOString.call(value); } catch { iso = "Date { NaN }"; } out += iso; return; }
      case "Error": {
        // Error.prototype.toString.call(value)
        const name = value.name, message = value.message, n = name === undefined ? "Error" : String(name), m = message === undefined ? "" : String(message);
        out += "[" + (m === "" ? n : n === "" ? m : n + ": " + m) + "]";
        return;
      }
      case "RegExp": { const text = "/" + String(value.source) + "/" + String(value.flags); out += isInline ? text : text.replace(/[$()*+.?[\\\]^{|}]/g, "\\$&"); return; }
      case "Promise": if (format === "jest") { out += "Promise {}"; return; }
    }
    if (ancestors.includes(value)) { out += "[Circular]"; return; }
    ancestors.push(value);
    try { deeper(() => complex(value, kind, calledToJSON)); } finally { ancestors.pop(); }
  };
  function print(value, calledToJSON) {
    if (indent > MAX_INDENT) throw overflow();
    checkLength();
    if (plugins && withSerializer(value)) return;
    const start = out.length;
    if (value === undefined) out += "undefined";
    else if (value === null) out += "null";
    else if (typeof value === "boolean") out += value ? "true" : "false";
    else if (typeof value === "number") out += number(value);
    else if (typeof value === "string") out += isInline ? "'" + value + "'" : '"' + value + '"';
    else if (typeof value === "bigint") out += String(value) + "n";
    else if (typeof value === "symbol") out += "Symbol(" + (value.description ?? "") + ")";
    else object(value, calledToJSON);
    if (isInline) {
      // Vitest's maxOutputLength
      outputAtDepth[depth] = (outputAtDepth[depth] ?? 0) + out.length - start;
      if (outputAtDepth[depth] > 1000000) maxDepth = 0;
    }
  }
  function child(value) { print(value, false); }
  return { run(value, calledToJSON) { print(value, !!calledToJSON); return out; }, withSerializer(value) { return withSerializer(value) ? out : undefined; } };
};

// what a serializer gets to print a value with: print_for_serializer
function printForSerializer(value, config, indentation, refs, calledToJSON) {
  const o = { format: "jest", ancestors: Array.isArray(refs) ? refs : [] };
  if (isObject(config)) {
    if (config.printShadowRoot) o.format = "vitest";
    if (Array.isArray(config.plugins)) { o.plugins = config.plugins; o.config = config; }
  }
  const text = isString(indentation) ? indentation : "", levels = text.length % 2 === 0 && /^ *$/.test(text);
  if (levels) o.indent = text.length / 2;
  const printed = printer(o).run(value, calledToJSON);
  return levels ? printed : indentLines(printed, text);
}

const print = (value, matchers, format, plugins) => printer({ format, plugins }).run(matchers !== undefined ? deepMerge(value, matchers, format) : value, false);
// For Bun's own layout: the text of a serializer that takes the value, or undefined. o: {indent, refs, config, keep}
const serialize = (plugins, value, o) => printer({ format: "bun", plugins, indent: o.indent, ancestors: o.refs, config: o.config, keep: o.keep }).withSerializer(value);

// ---- how Vitest prints a value in the title of a test of test.each: inspect() with taskTitleValueFormatTruncate
const stringify = (value, maxDepthOption, maxWidth, maxLength) => {
  for (let maxDepth = 10; ; maxDepth = Math.floor(maxDepth / 2)) {
    const run = callToJSON => printer({ format: "vitest", inline: true, maxDepth: maxDepthOption ?? maxDepth, maxWidth, callToJSON }).run(value, false);
    let printed;
    try { printed = run(true); } catch { printed = run(false); }    // Vitest tries once more without toJSON, whatever was thrown
    if (maxDepth <= 1 || printed.length < maxLength) return printed;
  }
};
const inspect = value => {
  const fits = s => s.length <= TRUNCATE;
  let printed = stringify(value, undefined, Infinity, TRUNCATE);
  if (fits(printed)) return printed;
  if (isString(value)) {
    let end = TRUNCATE - 2;
    const c = value.charCodeAt(end - 1);
    if (c >= 0xd800 && c <= 0xdbff) end--;
    return "'" + value.slice(0, end) + "\u2026'";
  }
  // Vitest's asymmetric matchers are plain objects, so they are cut like one
  const tag = isObject(value) ? tagOf(value) : "";
  if (membersOfMatcher(value) || tag === "[object Object]" || tag === "[object Array]" || tag === "[object Map]" || tag === "[object Set]") {
    let fitting = 0, tooWide = TRUNCATE;
    while (fitting + 1 < tooWide) { const width = (fitting + tooWide) >> 1; if (fits(stringify(value, 1, width, 10000))) fitting = width; else tooWide = width; }
    return stringify(value, 1, fitting, 10000);
  }
  return stringify(value, 0, Infinity, 10000);
};
return { print, serialize, inspect, deepMerge };
