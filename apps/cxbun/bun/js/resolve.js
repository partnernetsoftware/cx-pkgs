// How a bundle finds its modules: package.json, tsconfig.json, conditions, externals. After src/resolver of Bun 1.5.0 (MIT).
const P = N.sys, join = (...a) => P.path(0, 4, ...a), dirOf = f => P.path(0, 1, f), up = d => d === "/" ? null : dirOf(d);
const stat = f => { const s = P.stat(f, true); return typeof s === "number" ? 0 : (s[2] & 61440) === 32768 ? 1 : (s[2] & 61440) === 16384 ? 2 : 0; };
const fs = () => N.builtin("fs"), real = f => { try { return fs().realpathSync(f); } catch { return f; } };
const FIELDS = { browser: ["browser", "module", "jsnext:main", "main"], bun: ["module", "main", "jsnext:main"], node: ["main", "module"] };
const CONDITIONS = { browser: ["browser", "module"], bun: ["bun", "node", "module-sync"], node: ["node", "module-sync"] };
const ORDER = { cjs: [".tsx", ".ts", ".jsx", ".cts", ".cjs", ".js", ".mjs", ".mts", ".json"], esm: [".tsx", ".jsx", ".mts", ".ts", ".mjs", ".js", ".cts", ".cjs", ".json"],
  pkgCjs: [".jsx", ".cjs", ".js", ".mjs", ".mts", ".tsx", ".ts", ".cts", ".json"], pkgEsm: [".mjs", ".jsx", ".mts", ".js", ".cjs", ".tsx", ".ts", ".cts", ".json"], main: [".js", ".cjs", ".cts", ".tsx", ".ts", ".jsx", ".json"] };
const SWAPS = { ".js": [".ts", ".tsx"], ".jsx": [".tsx", ".ts"], ".mjs": [".mts"], ".cjs": [".cts"] };
const isPath = s => /^\.\.?(\/|$)/.test(s) || s[0] === "/" || /^[A-Za-z]:[\\/]/.test(s);
const star = (pattern, s) => { const i = pattern.indexOf("*"); return i < 0 ? pattern === s ? "" : null : s.length >= pattern.length - 1 && s.startsWith(pattern.slice(0, i)) && s.endsWith(pattern.slice(i + 1)) ? s.slice(i, s.length - (pattern.length - i - 1)) : null; };

// o: target, conditions, mainFields, extensions, external, packages, cwd
return o => {
  const packages = new Map(), browser = o.target === "browser";
  const read = d => {
    if (packages.has(d)) return packages.get(d);
    let r = null;
    const t = N.readText(d + (d === "/" ? "" : "/") + "package.json");
    if (t !== undefined) try { const j = JSON.parse(N.plainJson(t)); r = { dir: d, json: j && typeof j === "object" ? j : {} }; } catch { r = { dir: d, json: {} }; }
    packages.set(d, r);
    return r;
  };
  const above = d => { for (; d; d = up(d)) { const p = read(d); if (p) return p; if (d.endsWith("/node_modules")) return null; } return null; };
  const wanted = kind => new Set([kind === "require" ? "require" : "import", ...o.conditions ?? [], ...CONDITIONS[o.target], "node-addons", "default"]);
  // the file at F, with an ending or as a folder
  const file = (f, kind, inPackage, asMain) => {
    const slash = f.endsWith("/"), orders = o.extensions ?? (asMain ? ORDER.main : inPackage ? kind === "require" ? ORDER.pkgCjs : ORDER.pkgEsm : kind === "require" ? ORDER.cjs : ORDER.esm);
    if (!slash) {
      if (stat(f) === 1) return f;
      for (const e of orders) if (stat(f + e) === 1) return f + e;
      const at = f.lastIndexOf("."), swap = at > f.lastIndexOf("/") ? SWAPS[f.slice(at)] : undefined;
      if (swap) for (const e of swap) if (stat(f.slice(0, at) + e) === 1) return f.slice(0, at) + e;
    }
    if (stat(f) === 2) {
      const d = slash && f !== "/" ? f.slice(0, -1) : f, p = read(d);
      if (p) { const m = main(p, kind); if (m) return m; }
      for (const e of orders) if (stat(d + "/index" + e) === 1) return d + "/index" + e;
    }
    return null;
  };
  const main = (p, kind) => {
    const list = o.mainFields ?? FIELDS[o.target], j = p.json, got = {};
    for (const k of list) { const v = j[k]; if (typeof v !== "string" || v === "") continue; const f = file(join(p.dir, v), kind, true, true); if (f) { got[k] ??= f; } }
    // require() of a package with both takes "main", so that the two do not exist twice
    if (!o.mainFields && kind === "require" && got.main && got.module && !got.browser) return got.main;
    for (const k of list) if (got[k]) return got[k];
    return null;
  };
  // "exports" and "imports": a path, null for "not there", undefined for "no such key"
  const pick = (p, v, rest, set) => {
    if (typeof v === "string") { if (rest !== null) v = v.includes("*") ? v.replaceAll("*", () => rest) : v.endsWith("/") ? v + rest : v; return v; }
    if (Array.isArray(v)) { for (const x of v) { const r = pick(p, x, rest, set); if (r) return r; } return null; }
    if (v && typeof v === "object") { for (const k of Object.keys(v)) if (set.has(k)) { const r = pick(p, v[k], rest, set); if (r !== undefined) return r; } return undefined; }
    return v === null ? null : undefined;
  };
  const keyed = (p, map, key, set) => {
    if (Object.hasOwn(map, key) && !key.includes("*")) return pick(p, map[key], null, set);
    let best = null, rest = null;
    for (const k of Object.keys(map)) { if (k.includes("*")) { const s = star(k, key); if (s !== null && s !== "" && (best === null || k.indexOf("*") > best.indexOf("*"))) { best = k; rest = s; } } else if (k.endsWith("/") && key.startsWith(k) && (best === null || k.length > best.length)) { best = k; rest = key.slice(k.length); } }
    return best === null ? undefined : pick(p, map[best], rest, set);
  };
  const exported = (p, sub, kind) => {
    const e = p.json.exports, set = wanted(kind), plain = e && typeof e === "object" && !Array.isArray(e) && Object.keys(e).some(k => k[0] === ".");
    const r = plain ? keyed(p, e, sub === "" ? "." : "." + sub, set) : sub === "" ? pick(p, e, null, set) : undefined;
    return typeof r === "string" && r.startsWith("./") ? join(p.dir, r) : null;
  };
  // "browser": { "./a.js": "./b.js", "x": false }: null: nothing said, false: switched off, or the new name
  const swapped = (p, name) => {
    const b = browser && p?.json.browser;
    if (!b || typeof b !== "object") return null;
    if (isPath(name)) { const rel = "./" + (name.startsWith(p.dir + "/") ? name.slice(p.dir.length + 1) : name); for (const k of Object.keys(b)) { const q = "./" + k.replace(/^\.\//, ""); if (q === rel || q === rel.replace(/\.[^./]+$/, "") || q === rel.replace(/\/index\.[^./]+$/, "") || q + ".js" === rel) return b[k]; } return null; }
    return Object.hasOwn(b, name) ? b[name] : null;
  };
  const inPackages = (name, dir, kind) => {
    const sub = name.indexOf("/", name[0] === "@" ? name.indexOf("/") + 1 || name.length : 0), pkg = sub < 0 ? name : name.slice(0, sub), rest = sub < 0 ? "" : name.slice(sub);
    const own = above(dir);
    if (own?.json.name === pkg && own.json.exports != null) { const e = exported(own, rest, kind), f = e && file(e, kind, true); if (f) return f; }
    for (let d = dir; d; d = up(d)) {
      if (d.endsWith("/node_modules")) continue;
      const at = (d === "/" ? "" : d) + "/node_modules/" + pkg;
      if (stat(at) === 2) {
        const p = read(at);
        if (p && p.json.exports != null) { const e = exported(p, rest, kind); return e && stat(e) === 1 ? e : e && file(e, kind, true); }
        if (p && !rest) { const m = main(p, kind); if (m) return m; }
        const s = p && rest ? swapped(p, at + rest) : null;
        if (s === false) return { disabled: at + rest };
        const f = file(typeof s === "string" ? join(at, s) : at + rest, kind, true);
        if (f) return f;
      } else if (!rest) { const f = file(at, kind, true); if (f) return f; }
    }
    return null;
  };
  const ext = [].concat(o.external ?? []).map(String), names = ext.filter(x => !x.includes("*")), stars = ext.filter(x => x.includes("*"));
  const isExternal = s => names.some(x => x === s || (!isPath(x) && s.startsWith(x + "/"))) || stars.some(x => star(x, s) !== null);
  const isFileExternal = f => names.some(x => isPath(x) && join(o.cwd, x) === f) || stars.some(x => isPath(x) && star(join(o.cwd, x), f) !== null);
  // what is known of a file by where it is
  const facts = f => {
    const p = above(dirOf(f)), e = /\.[^./]*$/.exec(f)?.[0], r = { type: 0, pure: false };
    if (e === ".mjs" || e === ".mts") r.type = 8; else if (e === ".cjs" || e === ".cts") r.type = 4; else if (p && /^\.[jt]sx?$/.test(e ?? "")) r.type = p.json.type === "module" ? 8 : p.json.type === "commonjs" ? 4 : 0;
    const s = p?.json.sideEffects;
    if (s === false) r.pure = true;
    else if (Array.isArray(s)) { const rel = f.slice(p.dir.length + 1); r.pure = !s.some(g => { if (typeof g !== "string") return false; g = g.replace(/^\.?\//, ""); return g === rel || new G.Bun.Glob(g.includes("/") ? g : "**/" + g).match(rel); }); }
    return r;
  };
  // { path }, { external: text }, { disabled: path } or null
  const resolve = (name, from, kind) => {
    const found = r => { if (r === null) return null; if (typeof r !== "string") return r; const f = real(r), p = above(dirOf(f)), s = swapped(p, f); if (s === false) return { disabled: f }; if (typeof s === "string") { const t = file(join(p.dir, s), kind, true); if (t) return { path: real(t) }; } if (isFileExternal(f)) return { external: isPath(name) ? f : name }; return { path: f }; };
    if (isExternal(name) || name === "bun:wrap") return { external: name };
    if (/^(https?:|\/\/)/.test(name)) return { external: name };
    if (name.startsWith("data:")) { const m = /^data:([^;,]*)/.exec(name)[1].trim().toLowerCase(), l = { "text/javascript": "js", "application/javascript": "js", "application/json": "json", "text/css": "css", "text/plain": "text" }[m]; return l && name.includes(",") && (kind !== "url") ? { path: name, ns: "dataurl", loader: l } : { external: name }; }
    if (name.startsWith("file://")) name = G.Bun.fileURLToPath(name);
    let suffix = "";
    const suffixed = (s, r) => { if (r !== null) suffix = s; return r; };
    const ownQuery = s => { const r = found(s); if (r?.path && suffix) r.suffix = suffix; return r; };
    if (isPath(name)) {
      const q = name.replace(/[?#].*$/, ""), f = name[0] === "/" ? name : from + "/" + name;
      return ownQuery(file(name.endsWith("/") || /(^|\/)\.\.?$/.test(name) ? join(f) + (stat(join(f) + "") === 2 ? "/" : "") : join(f), kind) ?? (q !== name && !/[?&](raw|url|inline|worker|sharedworker|init|no-inline|worklet)(?=$|[&#=])/.test(name.slice(q.length)) ? suffixed(name.slice(q.length), file(join(name[0] === "/" ? q : from + "/" + q), kind)) : null));
    }
    const at = above(from);
    if (name[0] === "#") { const m = at?.json.imports; if (!m || typeof m !== "object") return null; const v = keyed(at, m, name, wanted(kind)); if (typeof v !== "string") return null; return v.startsWith("./") ? found(file(join(at.dir, v), kind, true)) : resolve(v, from, kind); }
    for (const f of N.paths(from, name)) { const r = file(f, kind); if (r) return found(r); }
    const s = swapped(at, name);
    if (s === false) return { disabled: name, builtin: true };
    if (typeof s === "string") return isPath(s) ? found(file(join(at.dir, s), kind, true)) : resolve(s, from, kind);
    if (name === "bun" || /^bun:/.test(name)) { if (!browser) return { external: name }; }
    const plain = name.replace(/^node:/, "");
    if (N.builtinNames().includes(plain) && !/^(bun|undici|ws)\b/.test(plain)) {
      if (!browser) return { external: name, builtin: true };
      if (name !== plain || stat(from + "/node_modules/" + plain) !== 2) return { builtin: plain, disabled: plain };
    }
    if (o.packages === "external") return { external: name };
    const r = inPackages(name, from, kind);
    return r === null ? null : found(r);
  };
  // an entry is in the bundle, whatever is said of imports
  const entry = (name, from) => { const was = [names.splice(0), stars.splice(0), o.packages]; o.packages = undefined; try { return resolve(name, from, "import"); } finally { names.push(...was[0]); stars.push(...was[1]); o.packages = was[2]; } };
  return { resolve, entry, facts, real, isPath };
};
