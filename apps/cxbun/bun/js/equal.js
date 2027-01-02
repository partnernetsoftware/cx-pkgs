// Equality as bun:test, node:assert and Bun.deepEquals have it: Bun__deepEquals and Bun__deepMatch of
// src/jsc/bindings/bindings.cpp of Bun. Gives {cls, isA, own, equals(a, b, strict), matches(object, pattern),
// match(object, pattern, containing), matchShown(object, pattern, replaceWhen), setCustom(f)}; N.equals(a, b, strict,
// weak, plain) and N.matchObject(object, pattern) are the ones without matchers.
//
// An asymmetric matcher of bun:test is an object with the method [isA](value); an object of a test with a method
// asymmetricMatch(value) is one too, as in Jest.
const cls = N.cls, U = undefined;
const ofVitest = () => N.T !== U && N.T.vitestEntry === true;    // what runs is a test or a hook of Vitest's flavour
const isA = Symbol.for("cxbun.asymmetric");
const own = (o, strict) => N.ownKeys(o).filter(k => Object.prototype.propertyIsEnumerable.call(o, k) && (strict || o[k] !== undefined));
// The node of a document, as Jest knows one (domNodesDequal of Bun's bindings.cpp). No getter and no trap of a Proxy
// runs unless the value has an `isEqualNode`; what the getters of a node throw goes through.
const mayBeNode = v => { if (N.proxied(v, 0) !== U) return true; return typeof v === "object" && cls(v) === 0 && Object.getPrototypeOf(v) !== Object.prototype; };
const nodeMethod = v => {
  if (!mayBeNode(v)) return U;
  let target = v;
  for (;;) { const t = N.proxied(target, 0); if (t === U) break; if (N.proxied(target, 1) === null) return U; target = t; }
  if (!("isEqualNode" in target)) return U;
  if (typeof v.nodeType !== "number" || typeof v.nodeName !== "string") return U;
  const f = v.isEqualNode;
  return typeof f === "function" ? f : U;
};
// true or false, or undefined: the properties say. how: 0 equal, 1 strictly equal, 2 a match
const nodesEqual = (a, b, how) => {
  const f1 = nodeMethod(a), f2 = nodeMethod(b);
  if (how === 2 ? !(f1 && f2) : !(f1 || f2)) return U;
  if (Object.prototype.toString.call(a) !== Object.prototype.toString.call(b)) return false;
  if (!f1 || !f2) return U;
  if (how === 1 && a.constructor !== b.constructor) return false;
  return !!f1.call(a, b);
};
const isObj = v => v !== null && (typeof v === "object" || typeof v === "function");
const isProxy = v => N.proxied(v, 0) !== U;
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const enumerable = (o, k) => Object.prototype.propertyIsEnumerable.call(o, k);
const desc = Object.getOwnPropertyDescriptor, protoOf = Object.getPrototypeOf;
let custom = null;    // the testers of expect.addEqualityTesters, asked before two values are compared: see setCustom
// An element that is not there: a hole of an array, one past its end, or one with a getter.
const EMPTY = Symbol("empty");
const given = v => v === EMPTY ? U : v;
// The ways to compare. asym: with matchers and the testers; node: as node:assert, which looks at prototypes and at the
// properties of everything; loose: two primitives with ==.
const JEST = { strict: false, asym: true, node: false, loose: false }, JEST_STRICT = { strict: true, asym: true, node: false, loose: false };
const PLAIN = { strict: false, asym: false, node: false, loose: false }, PLAIN_STRICT = { strict: true, asym: false, node: false, loose: false };
const NODE = { strict: true, asym: false, node: true, loose: false }, LOOSE = { strict: false, asym: false, node: false, loose: true };

// ---- matchers
const builtin = v => v !== null && typeof v === "object" && !isProxy(v) && v[isA] !== U;
// The method asymmetricMatch() of an object of the test, found without running a getter or a trap.
const userMethod = v => {
  if (v === null || typeof v !== "object") return U;
  for (let o = v; o !== null && o !== Object.prototype; o = protoOf(o)) {
    if (isProxy(o) || cls(o) !== 0) return U;
    const d = desc(o, "asymmetricMatch");
    if (d) return "value" in d && typeof d.value === "function" ? d.value : U;
  }
  return U;
};
// What a matcher on one side says, or undefined when neither side is one (or both have asymmetricMatch()).
const askMatcher = (a, b) => {
  if (builtin(b)) return !!b[isA](given(a));
  if (builtin(a)) return !!a[isA](given(b));
  const ma = userMethod(a), mb = userMethod(b);
  if (!ma === !mb) return U;
  return !!(ma ? ma.call(a, given(b)) : mb.call(b, given(a)));
};

// ---- the names of the properties that are compared
const isIndex = k => typeof k === "string" && k !== "" && String(k >>> 0) === k && (k >>> 0) !== 4294967295;
const ownNames = o => N.ownKeys(o).filter(k => enumerable(o, k));
// own and inherited, as for-in sees them, and the own symbols
const allNames = o => { const names = []; for (const k in o) names.push(k); for (const k of Object.getOwnPropertySymbols(o)) if (enumerable(o, k)) names.push(k); return names; };
// A plain object lists what it owns; what it inherits is not compared.
const isSimple = o => !isProxy(o) && cls(o) === 0;
const isStackOfError = (o, name) => name === "stack" && !isProxy(o) && cls(o) === 3;

// Whether the matcher that the first object has under a name takes what the second inherits under it.
const isMatcherOfUnlisted = (value, object, name) => {
  const isBuiltin = builtin(value);
  if (!isBuiltin && !userMethod(value)) return false;
  if (hasOwn(object, name)) return false;
  if (!(name in object)) return false;
  const received = object[name];
  return isBuiltin ? !!value[isA](received) : equal(value, received, JEST, null, true);
};
const unpaired = (m, seen, o1, o2, name, inFirst) => {
  if (m.strict) return false;
  if (isStackOfError(o1, name)) return true;
  const value = (inFirst ? o1 : o2)[name];
  if (value === U) return true;
  if (isProxy(o1) || cls(o1) !== 3 || name === "__proto__") return m.asym && inFirst && isMatcherOfUnlisted(value, o2, name);
  const from = inFirst ? o2 : o1;
  if (!(name in from)) return false;
  const other = from[name];
  return equal(inFirst ? value : other, inFirst ? other : value, m, seen, true);
};
const namesEqual = (m, seen, o1, names1, o2, names2) => {
  if (m.strict && names1.length !== names2.length) return false;
  let same = 0;
  while (same < names1.length && same < names2.length && names1[same] === names2[same]) same++;
  const rest2 = same < names2.length ? new Set(names2.slice(same)) : null;
  let paired = 0;
  for (let i = 0; i < names1.length; i++) {
    const name = names1[i];
    if (i < same || rest2 && rest2.has(name)) {
      paired++;
      if (isStackOfError(o1, name)) continue;
      if (!equal(o1[name], o2[name], m, seen, true)) return false;
    } else if (!unpaired(m, seen, o1, o2, name, true)) return false;
  }
  if (paired === names2.length) return true;
  const rest1 = new Set(names1.slice(same));
  for (let i = same; i < names2.length; i++) if (!rest1.has(names2[i]) && !unpaired(m, seen, o1, o2, names2[i], false)) return false;
  return true;
};
// the own properties that are not elements, for node:assert
const nonIndexEqual = (m, seen, o1, o2) => {
  const a1 = ownNames(o1).filter(k => !isIndex(k)), a2 = ownNames(o2).filter(k => !isIndex(k));
  if (a1.length !== a2.length) return false;
  for (const k of a1) {
    if (!hasOwn(o2, k) || !enumerable(o2, k)) return false;
    const v2 = o2[k];
    if (!hasOwn(o1, k) || !enumerable(o1, k)) return false;
    if (!equal(o1[k], v2, m, seen, true)) return false;
  }
  return true;
};

// ---- objects that are more than their properties. Gives true or false, or undefined when the properties decide.
const ERRORS = ["TypeError", "RangeError", "SyntaxError", "ReferenceError", "EvalError", "URIError", "AggregateError"];
const errorType = e => { for (const n of ERRORS) if (e instanceof G[n]) return n; return "Error"; };
const className = o => { const c = o.constructor; return typeof c === "function" ? String(c.name) : ""; };
const kindOf = v => isProxy(v) ? -1 : cls(v);
const hasExtras = o => { if (Object.getOwnPropertySymbols(o).length) return true; const n = o.length; return n <= 4096 && N.ownKeys(o).length !== n; };
const isShared = b => typeof G.SharedArrayBuffer === "function" && b instanceof G.SharedArrayBuffer;
const web = (name, a, b, m, same) => {
  const C = G[name];
  if (typeof C !== "function") return U;
  const x = a instanceof C, y = b instanceof C;
  if (x && y) return same(a, b) ? U : false;
  if (x !== y && m.strict) return false;
  return U;
};
const sameList = (a, b) => { const x = [...a], y = [...b]; return x.length === y.length && x.every((e, i) => e[0] === y[i][0] && e[1] === y[i][1]); };
const special = (a, b, c1, c2, m, seen) => {
  switch (c1) {
    case 10: {
      if (c2 !== 10) return false;
      if (a.size !== b.size) return false;
      // the value at the same place first: two sets are mostly filled in the same order
      let list = null, i = -1;
      outer: for (const v of a) {
        i++;
        if (b.has(v)) continue;
        list ??= [...b];
        if (equal(v, list[i], m, seen, false)) continue;
        for (const w of list) if (equal(v, w, m, seen, false)) continue outer;
        return false;
      }
      return m.node ? U : true;
    }
    case 9: {
      if (c2 !== 9) return false;
      if (a.size !== b.size) return false;
      for (const [k, v] of a) {
        let w = b.get(k);
        if (w === U) {
          let found = false;
          for (const [q, x] of b) if (equal(k, q, m, seen, false)) { found = true; w = x; break; }
          if (!found) return false;
        }
        if (!equal(v, w, m, seen, false)) return false;
      }
      return m.node ? U : true;
    }
    case 19: {
      if (c2 !== 19) return false;
      if (a.byteLength !== b.byteLength) return false;
      if (isShared(a) !== isShared(b)) return false;
      if (a.detached || b.detached) { if (!m.asym) throw new TypeError("Cannot perform Construct on a detached ArrayBuffer"); return false; }
      if (N.compare(a, b) !== 0) return false;
      return m.node ? U : true;
    }
    case 21: {
      if (!m.node) return U;
      if (c2 !== 21) return false;
      if (a.byteLength !== b.byteLength) return false;
      for (let i = 0; i < a.byteLength; i++) if (a.getUint8(i) !== b.getUint8(i)) return false;
      return nonIndexEqual(m, seen, a, b);
    }
    case 8: {
      if (c2 !== 8) return false;
      const t1 = a.getTime(), t2 = b.getTime();
      if (m.node) return t1 !== t2 && !(t1 !== t1 && t2 !== t2) ? false : U;
      return t1 === t2;
    }
    case 15: {
      if (c2 !== 15) return false;
      if (a.source !== b.source || a.flags !== b.flags) return false;
      if (m.node) return Object.is(a.lastIndex, b.lastIndex) ? U : false;
      return true;
    }
    case 3: {
      if (c2 !== 3) return false;
      if (errorType(a) !== errorType(b)) return false;
      if (String(a.name) !== String(b.name)) return false;
      if (String(a.message) !== String(b.message)) return false;
      // Vitest compares the causes only if the expected error has one, and the errors of an AggregateError
      const vitest = m.asym && ofVitest();
      if (m.strict && !vitest && ("cause" in a) !== ("cause" in b)) return false;
      const cause = a.cause, wanted = b.cause;
      if (!(vitest && wanted === U) && !equal(cause, wanted, m, seen, true)) return false;
      if (vitest && errorType(a) === "AggregateError" && !equal(a.errors, b.errors, m, seen, true)) return false;
      return namesEqual(m, seen, a, m.node ? ownNames(a) : allNames(a), b, m.node ? ownNames(b) : allNames(b));
    }
    case 20: {
      if (c2 !== 20) return false;
      const code = N.viewInfo(a, 0);
      if (code !== N.viewInfo(b, 0)) return false;
      const extras = m.strict && !m.node && (hasExtras(a) || hasExtras(b));
      const done = () => m.node ? nonIndexEqual(m, seen, a, b) : extras ? U : true;
      if (a.byteLength !== b.byteLength) return false;
      if (a.byteLength === 0) return done();
      if (m.asym && custom) {
        for (let i = 0; i < a.length; i++) if (!equal(a[i], b[i], m, seen, true)) return false;
        return extras ? U : true;
      }
      if (code < 7) { if (N.compare(a, b) !== 0) return false; }
      else if (m.strict) { for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) return false; }
      else for (let i = 0; i < a.length; i++) if (a[i] != b[i]) return false;
      return done();
    }
    case 6: {
      if (c2 !== 6) return false;
      if (!m.node && className(a) !== className(b)) return false;
      if (N.prim(a) !== N.prim(b)) return false;
      if ((m.node || m.strict) && (N.ownKeys(a).length !== N.prim(a).length + 1 || N.ownKeys(b).length !== N.prim(b).length + 1)) return U;
      return true;
    }
    case 2: return false;
    case 4: case 5: case 7: case 22:
      if (c1 !== c2) return false;
      return Object.is(N.prim(a), N.prim(b)) ? U : false;
    case 11: case 17: case 18:
      return m.node ? false : U;
    case 0: {
      if (a === G || b === G) return false;
      if (c2 !== 0) return U;
      const p = protoOf(a);
      if (p === Object.prototype || p === null) return U;
      let r = web("URL", a, b, m, (x, y) => x.href === y.href);
      if (r === U) r = web("URLSearchParams", a, b, m, sameList);
      if (r === U) r = web("Headers", a, b, m, sameList);
      return r;
    }
  }
  return U;
};

// ---- Bun__deepEquals. seen: the pairs of objects that are being compared around this one, the innermost first
function equal(a, b, m, seen, push) {
  if (m.asym) {
    const r = askMatcher(a, b);
    if (r !== U) return r;
    if (custom) { const r = custom(given(a), given(b)); if (r !== U) return r; }
  }
  if (a === EMPTY || b === EMPTY) return a === b;
  if (Object.is(a, b)) return true;
  if (!isObj(a) || !isObj(b)) return m.loose && !isObj(a) && !isObj(b) ? a == b : false;
  for (let s = seen; s; s = s.up) { const first = s.a === a, second = s.b === b; if (first) return second; if (second) return false; }
  if (push) seen = { a, b, up: seen };
  if (m.node) {
    if (protoOf(a) !== protoOf(b)) return false;
    if (Object.prototype.toString.call(a) !== Object.prototype.toString.call(b)) return false;
  }
  const c1 = kindOf(a), c2 = kindOf(b);
  let r = special(a, b, c1, c2, m, seen);
  if (r !== U) return r;
  if (c1 !== c2) { r = special(b, a, c2, c1, m, seen); if (r !== U) return r; }
  const isArray = Array.isArray(a);
  if (isArray !== Array.isArray(b)) return false;
  if (isArray && c1 !== -1 && c2 !== -1) {
    const n1 = a.length, n2 = b.length;
    if (n1 !== n2 && (m.strict || m.asym && ofVitest())) return false;    // Jest takes an item that is not there for undefined, Vitest does not
    // an element that is not there, or that a getter gives, is EMPTY
    const at = (o, i) => { const d = desc(o, i); return d && "value" in d ? d.value : EMPTY; };
    let i = 0;
    for (; i < n1; i++) {
      let left = at(a, i), right = at(b, i);
      if (m.strict) { if (left === EMPTY && right === EMPTY) continue; if (left === EMPTY || right === EMPTY) return false; }
      else if ((left === EMPTY || right === EMPTY) && (left === U || right === U)) continue;
      if (m.asym) {
        // a matcher gets what reading the element gives
        if (left === EMPTY && builtin(right)) left = a[i];
        else if (right === EMPTY && builtin(left)) right = b[i];
      }
      if (!equal(left, right, m, seen, true)) return false;
    }
    for (; i < n2; i++) { const right = at(b, i); if (right !== EMPTY && right !== U) return false; }
    if (m.node) return nonIndexEqual(m, seen, a, b);
    const s1 = Object.getOwnPropertySymbols(a).filter(k => enumerable(a, k)), s2 = Object.getOwnPropertySymbols(b).filter(k => enumerable(b, k));
    if (!s1.length && !s2.length) return true;
    return namesEqual(m, seen, a, s1, b, s2);
  }
  if (m.asym && (mayBeNode(a) || mayBeNode(b))) { const r = nodesEqual(a, b, m.strict ? 1 : 0); if (r !== U) return r; }
  if (m.strict && !m.node && className(a) !== className(b)) return false;
  const lists = m.node || isSimple(a) && isSimple(b);
  return namesEqual(m, seen, a, lists ? ownNames(a) : allNames(a), b, lists ? ownNames(b) : allNames(b));
}
const equals = (a, b, strict) => equal(a, b, strict ? JEST_STRICT : JEST, null, true);

// ---- Bun__deepMatch: whether an object has what a pattern has. state: {seen, records}
const below = (o, name) => {
  for (let n = 0; o !== Object.prototype;) {
    if (hasOwn(o, name)) return true;
    const p = protoOf(o);
    if (!isObj(p)) return false;
    if (++n > 1000) throw new RangeError("Maximum call stack size exceeded.");
    o = p;
  }
  return false;
};
function deepMatch(obj, subset, state, asym, containing) {
  if (asym && !containing && custom) { const r = custom(obj, subset); if (r !== U) return r; }
  if (obj === subset) return true;
  if (asym && mayBeNode(obj) && mayBeNode(subset)) { const r = nodesEqual(obj, subset, 2); if (r !== U) return r; }
  const names = allNames(subset);
  if (Array.isArray(subset) && !Array.isArray(obj)) return false;
  if (Array.isArray(obj) && Array.isArray(subset)) {
    if (obj.length !== subset.length) return false;
    if (allNames(obj).length !== names.length) return false;
  }
  for (const name of names) {
    // only expect.objectContaining() takes the prototype for a `__proto__` property
    if (name === "__proto__" && !containing && hasOwn(subset, name) && !below(obj, name)) return false;
    if (!(name in obj)) return false;
    const prop = obj[name], pattern = subset[name];
    if (asym) {
      if (builtin(pattern)) { if (!pattern[isA](prop)) return false; if (state.records) state.records.push([obj, subset, name, pattern, U, true]); continue; }
      if (builtin(prop)) { if (!prop[isA](pattern)) return false; continue; }
      const ma = userMethod(prop), mb = userMethod(pattern);
      if (!ma !== !mb) { if (!(ma ? ma.call(prop, pattern) : mb.call(pattern, prop))) return false; continue; }
    }
    if (isObj(pattern) && isObj(prop)) {
      if (asym && containing) { if (!equal(prop, pattern, JEST, null, true)) return false; continue; }
      if (state.records) state.records.push([obj, subset, name, prop, pattern, false]);
      let of = state.seen.get(prop);
      if (!of) state.seen.set(prop, of = new Set());
      if (of.has(pattern)) continue;    // this pair matched already, or is being compared: a cycle
      of.add(pattern);
      if (!deepMatch(prop, pattern, state, asym, containing)) return false;
    } else {
      if (asym && custom) { const r = custom(prop, pattern); if (r !== U) { if (!r) return false; continue; } }
      if (!Object.is(prop, pattern)) return false;
    }
  }
  return true;
}
const match = (obj, subset, containing) => deepMatch(obj, subset, { seen: new Map(), records: null }, true, !!containing);
const matches = (obj, subset) => isObj(obj) && isObj(subset) ? match(obj, subset, false) : equals(obj, subset, false);
// A copy of an array or a plain object that can take other values, or null for what is not copied.
const shallowCopy = o => {
  let copy;
  if (isProxy(o)) return null;
  if (cls(o) === 1) copy = [];
  else if (cls(o) === 0) copy = Object.create(protoOf(o));
  else return null;
  for (const k of Reflect.ownKeys(o)) {
    const d = desc(o, k);
    if (!d || k === "length" && cls(o) === 1) continue;
    d.configurable = true;
    if ("value" in d) d.writable = true;
    Object.defineProperty(copy, k, d);
  }
  if (cls(o) === 1) copy.length = o.length;
  return copy;
};
// toMatchObject(): [matched, shown]. When the answer is replaceWhen, shown is the object with each property that
// matched a matcher replaced by that matcher, so that the diff leaves it out; only objects that change are copied.
const matchShown = (obj, subset, replaceWhen) => {
  const state = { seen: new Map(), records: [] };
  const matched = deepMatch(obj, subset, state, true, false);
  if (matched !== replaceWhen) return [matched, obj];
  const copies = new Map();    // object -> pattern -> copy
  const has = (o, p) => { const of = copies.get(o); return !!of && of.has(p); };
  const add = (o, p) => { let of = copies.get(o); if (!of) copies.set(o, of = new Map()); if (of.has(p)) return false; of.set(p, null); return true; };
  const records = state.records;
  for (const r of records) if (r[5]) add(r[0], r[1]);
  for (let changed = true; changed;) {
    changed = false;
    for (let i = records.length; i-- > 0;) { const r = records[i]; if (!r[5] && has(r[3], r[4]) && add(r[0], r[1])) changed = true; }
  }
  for (const [o, of] of copies) for (const p of of.keys()) of.set(p, shallowCopy(o));
  const copyOf = (o, p) => { const of = copies.get(o); return of ? of.get(p) ?? null : null; };
  for (const r of records) {
    const holder = copyOf(r[0], r[1]);
    if (!holder) continue;
    let value = r[3];
    if (!r[5]) { value = copyOf(r[3], r[4]); if (!value) continue; }
    Object.defineProperty(holder, r[2], { value, writable: true, enumerable: true, configurable: true });
  }
  return [matched, copyOf(obj, subset) ?? obj];
};

// weak: assert.deepEqual; plain: Bun.deepEquals, which does not look at prototypes as node:assert does
N.equals = (a, b, strict, weak, plain) => equal(a, b, weak ? LOOSE : strict ? plain ? PLAIN_STRICT : NODE : PLAIN, null, true);
N.matchObject = (obj, subset) => isObj(obj) && isObj(subset) ? deepMatch(obj, subset, { seen: new Map(), records: null }, false, false) : Object.is(obj, subset);
return { cls, isA, own, equals, matches, match, matchShown, setCustom(f) { custom = f; } };
