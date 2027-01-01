// Bun.plugin: names and files that a program serves itself. jr_require (jsrun.cx) asks N.plugged once one plugin is there.
const made = new Map(), resolvers = [], loaders = [], TE = TypeError;
const isObj = v => v !== null && (typeof v === "object" || typeof v === "function");
const LOADERS = ["js", "jsx", "ts", "tsx", "json", "jsonc", "json5", "toml", "yaml", "text", "object"];
const hook = (list, what) => (o, f) => {
  if (!isObj(o) || !(o.filter instanceof RegExp)) throw new TE(what + "() expects first argument to be an object with a filter RegExp");
  if (typeof f !== "function") throw new TE(what + "() expects second argument to be a function");
  const ns = o.namespace ?? "file";
  if (typeof ns !== "string") throw new TE("namespace must be a string");
  list.push({ filter: o.filter, ns: ns || "file", f });
};
const wait = v => v instanceof Promise ? N.wait(v) : v;
const text = c => typeof c === "string" ? c : c instanceof ArrayBuffer || ArrayBuffer.isView(c) ? new TextDecoder().decode(c) : undefined;
// what a hook returned, as [key, loader, text or value]
const given = (key, r, what) => {
  if (!isObj(r)) throw new TE(what + "() expects an object returned");
  const loader = r.loader ?? (what === "onLoad" ? "js" : undefined);
  if (loader !== undefined && !LOADERS.includes(loader)) throw new TE("Expected loader to be one of " + LOADERS.join(", "));
  if (loader === "object" || (loader === undefined && r.exports !== undefined)) {
    if (!isObj(r.exports)) throw new TE(what + '() expects "exports" to be an object when loader: "object" is used');
    return [key, "object", r.exports];
  }
  const t = text(r.contents);
  if (t === undefined) throw new TE(what + '() expects "contents" to be a string or an ArrayBufferView');
  if (loader === "toml") return [key, "value", Bun.TOML.parse(t)];
  if (loader === "yaml") return [key, "value", Bun.YAML.parse(t)];
  if (loader === "jsonc" || loader === "json5") return [key, "value", Bun.JSON5.parse(t)];
  return [key, loader ?? "js", t];
};
const load = (path, ns) => {
  for (const l of loaders) {
    if (l.ns !== ns || !l.filter.test(path)) continue;
    const r = wait(l.f({ path }));
    if (r !== undefined && r !== null) return given(ns === "file" ? path : ns + ":" + path, r, "onLoad");
  }
};
// name: as it is written; from: the file that asks; found: the file it stands for, when it is known. Returns nothing, a path, or a triple.
N.plugged = (name, from, required, found) => {
  if (found !== undefined) return load(found, "file");
  const m = made.get(name);
  if (m) return m.got ??= given(name, wait(m.f()), "module");
  const at = /^([A-Za-z][\w-]+):(?!\/\/)/.exec(name), ns = at ? at[1] : "file", rest = at ? name.slice(at[0].length) : name;
  for (const r of resolvers) {
    const own = r.ns !== "file" && r.ns === ns, path = own ? rest : name;
    if (!own && r.ns !== "file" || !r.filter.test(path)) continue;
    const v = wait(r.f({ path, importer: from, namespace: ns, resolveDir: N.builtin("path").dirname(from), kind: required ? "require-call" : "import-statement" }));
    if (v === undefined || v === null) continue;
    if (!isObj(v) || typeof v.path !== "string" || !v.path) throw new TE("onResolve() expects \"path\" to be a non-empty string");
    const space = v.namespace ?? "file";
    if (typeof space !== "string") throw new TE("namespace must be a string");
    if (space === "file" || space === "") return v.path;
    const l = load(v.path, space);
    if (l) return l;
    throw new Error("Cannot find package '" + name + "' from '" + from + "'");
  }
  if (ns !== "file") return load(rest, ns);
};
const plugin = function (o) {
  if (!isObj(o)) throw new TE("plugin needs an object as first argument");
  if (typeof o.setup !== "function") throw new TE("plugin needs a setup() function");
  N.plugOn(true);
  const b = { target: o.target ?? "bun", onLoad(x, f) { hook(loaders, "onLoad")(x, f); return b; }, onResolve(x, f) { hook(resolvers, "onResolve")(x, f); return b; }, module(name, f) {
    if (typeof name !== "string" || !name) throw new TE("module() expects first argument to be a string");
    if (typeof f !== "function") throw new TE("module() expects second argument to be a function");
    made.set(name, { f });
    return b;
  } };
  const r = o.setup(b);
  return r instanceof Promise ? r.then(() => undefined) : undefined;
};
plugin.clearAll = () => { made.clear(); resolvers.length = loaders.length = 0; N.plugOn(false); };
return plugin;
