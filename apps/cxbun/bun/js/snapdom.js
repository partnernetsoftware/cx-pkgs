// bun:test: DOM nodes in snapshots, as pretty-format's DOMElement and DOMCollection plugins print them
// (dom_format.rs of Bun, print_in_snapshot). Loaded by js/snapshot.js when a value is a DOM node.
// Gives {print(value, o)}: the text, or undefined when the value is no DOM node. o = {indent, depth, layout: "indented"
// | "min" | "inline", format: "bun" | "jest" | "vitest", maxDepth, maxWidth, host}; host.print(value, indent, depth)
// prints what is not a DOM node.
const T = N.T;
const { classify } = T.part("snapshot");
const MAX_INDENT = 4096;
const byUnits = (a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0;
const isObject = v => v !== null && (typeof v === "object" || typeof v === "function");
const unquotable = k => k !== "__proto__" && /^[A-Za-z_][A-Za-z0-9_]*$/.test(k);
// a number as an unsigned 32-bit one that stops at its ends
const lengthOf = list => { const n = list.length; return typeof n === "number" && n > 0 ? Math.min(Math.floor(n), 4294967295) : 0; };
const forEachItem = (list, each) => {
  if (!isObject(list)) return;
  const iterator = list[Symbol.iterator];
  if (iterator !== undefined && iterator !== null) { for (const x of list) each(x); return; }
  for (let i = 0, n = lengthOf(list); i < n; i++) { const x = list[i]; if (x === undefined) break; each(x); }
};
// the entries that follow each other with one name, as groups
const groups = entries => { const g = []; for (const e of entries) { const last = g[g.length - 1]; if (last && last[0][0] === e[0]) last.push(e); else g.push([e]); } return g; };

const print = (value, o) => {
  const layout = o.layout ?? "indented", format = o.format, pretty = format !== "bun", host = o.host;
  const maxDepth = o.maxDepth ?? Infinity, maxWidth = o.maxWidth ?? Infinity, giveUpAt = o.giveUpAt ?? Infinity;
  let out = "";
  const line = indent => { if (layout === "inline") out += " "; else if (layout === "indented") out += "\n" + "  ".repeat(indent); };
  const itemLine = indent => { if (layout !== "indented") out += " "; else line(indent); };
  const separate = (first, indent) => { if (first) line(indent); else { out += ","; itemLine(indent); } };
  const close = indent => { if (layout === "indented") out += ","; line(indent); };
  const replacing = (text, special) => text.replace(special, (m, at, all) => m === "<" ? "&lt;" : m === ">" ? "&gt;" : m === '"' ? '\\"' : m === "\\" ? "\\\\" : "\n");
  // print_snapshot makes the line ends of a Jest or Vitest snapshot alike as a whole
  const writeText = text => { out += replacing(text, pretty ? /[<>]/g : /[<>]|\r\n?/g); };
  const writeQuoted = text => {
    if (layout === "inline") { out += "'" + text + "'"; return; }
    out += '"' + (layout === "min" ? replacing(text, /["\\]/g) : pretty ? text : replacing(text, /\r\n?/g)) + '"';
  };
  const capture = (v, indent, depth) => {
    if (typeof v === "string") return { text: v };
    const start = out.length;
    printValue(v, indent, depth);
    const printed = out.slice(start);
    out = out.slice(0, start);
    return { printed };
  };
  const readAttributes = (attributes, indent, depth, sorted) => {
    const entries = [];
    forEachItem(attributes, a => { if (isObject(a)) entries.push(["" + a.name, capture(a.value, indent, depth)]); });    // a symbol as a name throws
    if (sorted) entries.sort(byUnits);
    return entries;
  };
  const readProperties = (object, indent, depth) => {
    const entries = [];
    for (const k of Object.keys(object)) entries.push([k, capture(object[k], indent, depth)]);
    if (layout !== "inline") entries.sort(byUnits);
    return entries;
  };
  const printEntries = (entries, indent) => {
    const g = groups(entries);
    for (let i = 0; i < g.length; i++) {
      separate(i === 0, indent + 1);
      if (layout === "inline" && i === maxWidth) { out += "\u2026(" + (g.length - i) + ")"; break; }
      const key = g[i][0][0], last = g[i][g[i].length - 1][1];
      if (layout === "inline" && unquotable(key)) out += key; else writeQuoted(key);
      out += ": ";
      if ("text" in last) writeQuoted(last.text); else out += last.printed;
    }
    if (entries.length) close(indent);
  };
  const openCollection = (name, bracket, depth, keepsName) => {
    if (depth >= maxDepth) { out += "[" + name + "]"; return false; }
    if (layout === "indented" || keepsName) out += name + " ";
    out += bracket;
    return true;
  };
  const printItems = (list, indent, depth) => {
    let count = 0;
    forEachItem(list, item => {
      if (count <= maxWidth) {
        separate(count === 0, indent + 1);
        if (count === maxWidth) out += "\u2026"; else printValue(item, indent + 1, depth);
      }
      count++;
    });
    if (layout === "inline" && count > maxWidth) out += "(" + (count - maxWidth) + ")";
    if (count > 0) close(indent);
  };
  const printShadowRoot = (node, indent, depth) => {
    const root = node.shadowRoot;
    if (!isObject(root)) return;
    const children = root.children;
    if (!isObject(children)) return;
    for (let i = 0, n = lengthOf(children); i < n; i++) {
      if (i === 0) { line(indent); out += "#shadow-root"; }
      line(indent + 1);
      printValue(children[i], indent + 1, depth);
    }
  };
  const printElement = (node, tag, hasAttributes, indent, depth) => {
    out += "<" + tag;
    if (depth >= maxDepth) { out += " \u2026 />"; return; }
    depth++;
    const list = hasAttributes ? node.attributes : undefined;
    const attributes = list !== undefined && list !== null ? readAttributes(list, indent + 2, depth, true) : [];
    for (const same of groups(attributes)) {
      const last = same[same.length - 1][1];
      for (const [name] of same) {
        itemLine(indent + 1);
        out += name + "=";
        if ("text" in last) writeQuoted(last.text);
        else {
          const multiline = last.printed.includes("\n");
          out += "{";
          if (multiline) line(indent + 2);
          out += last.printed;
          if (multiline) line(indent + 1);
          out += "}";
        }
      }
    }
    if (attributes.length) line(indent);
    const endOfOpenTag = out.length;
    out += ">";
    if (format === "vitest" && hasAttributes) printShadowRoot(node, indent + 1, depth);
    let children = node.childNodes;
    if (!isObject(children)) children = node.children;
    if (isObject(children)) {
      for (let i = 0, n = lengthOf(children); i < n; i++) {
        const child = children[i];
        if (child === undefined || out.length >= giveUpAt) break;
        line(indent + 1);
        if (typeof child === "string") writeText(child); else printValue(child, indent + 1, depth);
      }
    }
    if (out.length === endOfOpenTag + 1) {
      out = out.slice(0, endOfOpenTag);
      if (attributes.length === 0 || layout !== "indented") out += " ";
      out += "/>";
    } else { line(indent); out += "</" + tag + ">"; }
  };
  function printDom(v, indent, depth) {
    if (indent > MAX_INDENT) throw new RangeError("Maximum call stack size exceeded.");
    if (out.length >= giveUpAt) return true;    // the caller drops this text and prints again with less
    const dom = classify(v);
    if (!dom) return false;
    switch (dom.kind) {
      case "text": writeText(dom.data); break;
      case "comment": out += "<!--"; writeText(dom.data); out += "-->"; break;
      case "element": printElement(v, dom.tag.toLowerCase(), true, indent, depth); break;
      case "fragment": printElement(v, "DocumentFragment", false, indent, depth); break;
      case "list": if (openCollection(dom.name, "[", depth, false)) { printItems(v, indent, depth + 1); out += "]"; } break;
      case "map": if (openCollection(dom.name, "{", depth, false)) { printEntries(readAttributes(v, indent + 1, depth + 1, layout !== "inline"), indent); out += "}"; } break;
      case "record": if (openCollection(dom.name, "{", depth, layout === "inline" && dom.name === "DOMTokenList")) { printEntries(readProperties(v, indent + 1, depth + 1), indent); out += "}"; } break;
    }
    return true;
  }
  function printValue(v, indent, depth) {
    if (typeof v === "string") writeQuoted(v);
    else if (!printDom(v, indent, depth)) out += host.print(v, indent, depth);
  }
  return printDom(value, o.indent ?? 0, o.depth ?? 0) ? out : undefined;
};
// A node in the message of a matcher (print_in_message): one line, at most 10 levels and 10 items of a list, and
// half of that again and again while the text has 10,000 characters or more. printOther(value) prints what is no node.
const MAX_LENGTH = 10000;
const message = (value, depth, printOther) => {
  try { if (!classify(value)) return undefined; } catch { return undefined; }    // what throws when it is asked is no node
  const host = { print: v => printOther(v) };
  for (let maxDepth = 10, maxWidth = 10; ;) {
    const out = print(value, { indent: 0, depth, layout: "min", format: "jest", maxDepth, maxWidth, host, giveUpAt: maxDepth > 1 || maxWidth > 1 ? MAX_LENGTH * 3 : Infinity });
    if (out === undefined) return undefined;
    if (out.length >= MAX_LENGTH) {
      if (maxDepth > 1) { maxDepth >>= 1; continue; }
      if (maxWidth > 1) { maxWidth >>= 1; continue; }
    }
    return out;
  }
};
return { print, message };
