// Bun.ModuleGraph: the modules of a program a second time, in the same global object. bun/jsrun.cx keeps the list of
// modules of each graph and gives its files the values for their free names. Here: the class, whose context the running
// code is in, what was opened there, and where its errors go.
// A context is a chain of frames, see AsyncLocalStorage: one of ours has the graph as `storage`; the global object
// there means that the program has left every graph.
const K = N.mods, O = Object, AP = Promise, states = new WeakMap();
const of = (g, name) => { const s = typeof g === "object" && g !== null ? states.get(g) : undefined; if (!s) throw N.coded(TypeError, "ERR_INVALID_THIS", "Can only call ModuleGraph." + name + " on instances of ModuleGraph"); return s; };
const within = ctx => { for (let f = ctx; f; f = f.prev) { const s = states.get(f.storage); if (s) return s; if (f.storage === G) return undefined; } return undefined; };
const gone = () => N.coded(Error, "ERR_INVALID_STATE", "ModuleGraph has been disposed");
const frame = (s, prev) => ({ __proto__: null, storage: s ? s.graph : G, value: s?.graph, prev, masked: prev?.masked });
const inside = (s, f, ...a) => { const was = N.context(); N.context(frame(s, was)); try { return f(...a); } catch (e) { thrown = { e, s }; throw e; } finally { N.context(was); } };
let thrown;    // what run() let through last: when nobody takes it, it is still the graph's
const typed = (name, want, v) => { throw N.codeError("ERR_INVALID_ARG_TYPE", name, want, v); };
class ModuleGraph {
  constructor(options) {
    let onError, globals;
    if (options !== undefined) {
      if (options === null || typeof options !== "object" && typeof options !== "function") typed("options", "object", options);
      globals = options.globals;
      if (globals !== undefined && (globals === null || typeof globals !== "object" && typeof globals !== "function")) typed("options.globals", "object", globals);
      onError = options.onError;
      if (onError !== undefined && typeof onError !== "function") typed("options.onError", "function", onError);
    }
    const own = { __proto__: null };
    if (globals !== undefined) for (const k of O.keys(globals)) own[k] = globals[k];
    const s = { graph: this, onError, home: N.context(), things: new Set(), dead: false, mods: K.graph(own) };
    states.set(this, s);
    within(s.home)?.things.add(s.end = () => end(s));
  }
  static get current() { return within(N.context())?.graph; }
  import(specifier) {
    const s = of(this, "import");
    try {
      if (typeof specifier !== "string") typed("specifier", "string", specifier);
      if (s.dead) throw gone();
      const url = specifier.startsWith("file:") ? N.builtin("url").fileURLToPath(specifier) : specifier;
      return inside(s, () => K.import(N.sys.path(0, 4, G.process.cwd(), "[graph]"), url, s.mods));
    } catch (e) { return AP.reject(e); }
  }
  run(fn, ...args) {
    const s = of(this, "run");
    if (typeof fn !== "function") typed("fn", "function", fn);
    if (s.dead) throw gone();
    return inside(s, fn, ...args);
  }
  dispose() { end(of(this, "dispose")); }
  [Symbol.dispose]() { end(of(this, "dispose")); }
}
N.define(ModuleGraph.prototype, Symbol.toStringTag, { value: "ModuleGraph", configurable: true });
function end(s) {
  if (s.dead) return;
  s.dead = true;
  within(s.home)?.things.delete(s.end);
  K.gone(s.mods);
  N.stopTimers(ctx => within(ctx) === s);
  for (const f of [...s.things].reverse()) try { f(); } catch {}
  s.things.clear();
}
// Something was opened: `close` ends it without a word when the graph goes. The answer: to be called when it ended by itself.
N.own = close => {
  const s = within(N.context());
  if (!s) return () => {};
  if (s.dead) { close(); return () => {}; }
  s.things.add(close);
  return () => s.things.delete(close);
};
N.silent = ctx => within(ctx)?.dead === true;    // nothing that comes in there is told any more
// an error nobody caught: true when a graph takes it
N.graphError = (e, kind) => {
  let s = thrown && thrown.e === e ? thrown.s : within(N.context());
  thrown = undefined;
  while (s) {
    const up = s.home, f = s.onError;
    if (f) { N.context(up); try { f(e, kind); } catch (x) { e = x; kind = "uncaughtException"; s = within(up); continue; } N.context(undefined); return true; }
    s = within(up);
  }
  return false;
};
return { ModuleGraph };
