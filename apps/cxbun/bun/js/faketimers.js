// bun:test: fake timers (timers/FakeTimers.rs and NodeTimers.cpp of Bun). Loaded at the first use of one of its functions; N.T is described in js/test.js.
// Gives { api, vitest, setSystemTime, advance, isActive, libraryTimers, reset }: the functions of `api` are called with `this` = jest or vi.
//
// useFakeTimers() puts other functions on globalThis, as Bun does, so a function that was kept from before stays on the real clock.
// A fake timer is a timer of js/prelude.js with `fake` set: it waits in the list here and not in the heap of the loop, and it counts
// among the timers that keep the program running. Date reads the time N.setNow gives it; performance.now, process.hrtime, Bun.sleep
// and AbortSignal.timeout ask N.fake, which is there only while a fake clock stands in.
// The library keeps real timers, as in Bun: a fake function that is called by a built-in part or by a module of Bun's src/js
// passes the call on to the real one (N.caller tells who calls).
const T = N.T, kit = N.timerKit, O = Object, TE = TypeError;
const NONE = Symbol("nothing thrown"), EMPTY = Symbol("no timer");
class Halt { constructor(v) { this.v = v; } }    // what a faked tick threw, or the loop limit in the ticks: it ends the run
const isObject = v => v !== null && (typeof v === "object" || typeof v === "function");
const invalid = m => N.coded(TE, "ERR_INVALID_ARG_TYPE", m);
// a number as Rust prints it
const shown = v => v !== v ? "NaN" : v === Infinity ? "inf" : v === -Infinity ? "-inf" : Number.isInteger(v) && Math.abs(v) >= 1e21 ? String(BigInt(v)) : String(v);
const whole = v => Number.isFinite(v) ? shown(Math.round(v)) : shown(v);

// ---- what can be faked; the numbers are the bits of a set
const API = ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "setImmediate", "clearImmediate", "nextTick", "queueMicrotask", "requestAnimationFrame", "cancelAnimationFrame", "Date", "performance", "hrtime"];
const SET_TIMEOUT = 0, CLEAR_TIMEOUT = 1, SET_INTERVAL = 2, CLEAR_INTERVAL = 3, SET_IMMEDIATE = 4, CLEAR_IMMEDIATE = 5, NEXT_TICK = 6, MICROTASK = 7, FRAME = 8, CANCEL_FRAME = 9, DATE = 10, PERFORMANCE = 11, HRTIME = 12;
const PERFORMANCE_OBJECT = 13;    // `vi` of "vitest" replaces globalThis.performance; the object it replaces keeps the real clock
const FUNCTIONS = [SET_TIMEOUT, CLEAR_TIMEOUT, SET_INTERVAL, CLEAR_INTERVAL, SET_IMMEDIATE, CLEAR_IMMEDIATE, NEXT_TICK, MICROTASK, FRAME, CANCEL_FRAME, DATE, PERFORMANCE, PERFORMANCE_OBJECT];
const bit = a => 1 << a;
const DEFAULT = bit(SET_TIMEOUT) | bit(CLEAR_TIMEOUT) | bit(SET_INTERVAL) | bit(CLEAR_INTERVAL) | bit(FRAME) | bit(CANCEL_FRAME) | bit(DATE) | bit(PERFORMANCE) | bit(HRTIME);
const IMMEDIATES = bit(SET_IMMEDIATE) | bit(CLEAR_IMMEDIATE);
const NOTHING_TO_FAKE = ["requestIdleCallback", "cancelIdleCallback", "Intl", "Temporal"];
const FRAME_MS = 16, MANUAL = 0, NEXT_TIMER = -1, DEFAULT_INTERVAL = 20;    // a tick mode above 0 is the interval
const JEST = 0, VI = 1, VITEST = 2;

// ---- the state
let active = false, faked = 0, fromPreload = false, installs = 0, firing = 0;
let list = [], first = 0, order = 0, kept = 0;    // the fake timers by time, from `first` on; an entry that was stopped or armed again is passed over
let now = 0, offset = 0, loopLimit = 0;           // the clock in ms since it was set up; Date.now() is offset + the whole ms of it
let replaced = [];                                // {api, original, fake}
const originals = new WeakMap();                  // every fake ever made, to what it stood in for
const nowFakes = new WeakSet();
let reading = false, system = NaN;                // system: what setSystemTime() or the clock gave Date, NaN for the real time
let ticks = [], drives = [], lastDrive = 0, mode = MANUAL, tickTimer = null, autoPosted = false, hook = null;
let lost = [];                                    // thrown where nobody waits for it any more: told as errors that were not caught
const has = a => (faked >> a & 1) === 1;
const setDate = v => { system = v; N.setNow(v === v ? v : undefined); };

// ---- the real things
const dateNow = N.now, realMicrotask = G.queueMicrotask, promisify = Symbol.for("nodejs.util.promisify.custom");
const realPerformance = () => { if (!N.performance) void G.Performance; return N.performance ?? N.builtin("perf_hooks").performance; };
const perfNow = () => { const p = realPerformance(); return O.getPrototypeOf(p).now.call(p); };
const realTick = (f, a) => { N.ticks.push({ f, a, ctx: N.context() }); };
const needFunction = f => { if (typeof f !== "function") throw invalid("The \"callback\" argument must be of type function. Received " + N.received(f)); };
// whether a program calls and not the library: the nearest function that is not of this part or of the mocks decides
const PACKAGES = /^(?:node|thirdparty)\/(ws|undici|node-fetch|isomorphic-fetch|vercel_fetch|abort-controller)$/;    // what Bun has in place of a package is not its library
let library = false;
const program = () => { if (library) return true; const p = N.caller("faketimers,mocks,"); return p === undefined || p === "" || /^(?:[\/[]|[A-Za-z]:[\\/])/.test(p) || PACKAGES.test(p); };

// The clock counts whole nanoseconds, as Bun's does: a time is a number of ms with the nanoseconds as its fraction, and sums
// are made of the two parts so that no nanosecond is lost (process.hrtime shows them).
const NS = 1e6;
const wholeNs = d => Math.floor(d) + Math.floor(d * NS % NS) / NS;    // of a number of ms a program gave: what is less than 1 ns is cut off
const add = (x, y) => { const a = Math.floor(x), b = Math.floor(y); return a === x && b === y ? x + y : a + b + (Math.round((x - a) * NS) + Math.round((y - b) * NS)) / NS; };
const sub = (x, y) => { const a = Math.floor(x), b = Math.floor(y); return a === x && b === y ? x - y : a - b + (Math.round((x - a) * NS) - Math.round((y - b) * NS)) / NS; };

// ---- the list of fake timers
const valid = e => e.seq === e.t.seq && !e.t.off;
const minDelay = () => active && (firing > 0 || drives.some(d => d.during)) ? 1 : 0;    // sinon's rule: 1 while a fake timer's callback runs
const link = (t, at) => {
  t.at = at;
  const e = { at, ms: Math.floor(at), late: t.immediate ? 0 : 1, seq: t.seq = ++order, t };    // an immediate runs before the timeouts of its instant
  if (list.length - first > 2 * kept + 64) { let k = 0; for (let i = first; i < list.length; i++) if (valid(list[i])) list[k++] = list[i]; list.length = k; first = 0; kept = k; }
  let lo = first, hi = list.length;
  while (lo < hi) { const m = (lo + hi) >> 1, x = list[m]; if (x.ms < e.ms || x.ms === e.ms && x.late <= e.late) lo = m + 1; else hi = m; }
  list.splice(lo, 0, e);
  postAuto();
};
const arm = (t, ms, immediate) => { if (immediate) t.immediate = true; t.from = Math.floor(now); link(t, add(now, Math.max(ms, minDelay()))); };
const peek = () => { while (first < list.length && !valid(list[first])) first++; if (first > 512 && first * 2 > list.length) { list.splice(0, first); first = 0; } return list[first]; };
const lastDeadline = () => { for (let i = list.length; i-- > first;) if (valid(list[i])) return list[i].at; return undefined; };
const firstImmediate = () => { for (let i = first; i < list.length; i++) if (list[i].late === 0 && valid(list[i])) return list[i]; return undefined; };
const count = () => { let n = ticks.length; for (let i = first; i < list.length; i++) if (valid(list[i])) n++; return n; };
const isEmpty = () => peek() === undefined && ticks.length === 0;
const clear = () => {
  ticks = [];
  const all = list.slice(first);
  list = []; first = 0; kept = 0;
  for (const e of all) if (valid(e)) kit.stop(e.t.h);
};

// ---- the clock
const publish = () => {
  if (!hook) return;
  hook.now = now;
  if (has(DATE)) setDate(offset + Math.floor(now));
  if (has(PERFORMANCE)) hook.origin = offset;
};
const advanceTo = to => { if (to > now) now = to; publish(); };    // never back: a run inside a callback may have taken the clock further
const forget = () => {
  setDate(NaN);
  N.fake = undefined; hook = null;
  active = false; faked = 0; fromPreload = false; installs++;
  mode = MANUAL;
  if (tickTimer) { kit.stop(tickTimer); tickTimer = null; }
};

// ---- running
const limitError = n => new Error("Aborting after running " + n + " timers, assuming an infinite loop!");
const call = (f, self, a, ctx) => { const was = N.context(); N.context(ctx); try { f.apply(self, a); return NONE; } catch (e) { return e; } finally { N.context(was); } };
// the timer of an entry that has just left the list; what its callback threw, or NONE
const fire = e => {
  const t = e.t;
  t.seq = -1;
  advanceTo(e.at);
  const f = t.f;
  if (!f) { kit.stop(t.h); return NONE; }
  const was = t.again, next = add(now, t.ms), clock = installs;
  t.runs = true;
  const thrown = call(f, t.h, t.a, t.ctx);
  t.runs = false;
  if (installs !== clock) kit.stop(t.h);    // clear() does not see a timer that is in its callback
  if (!t.off) {
    if (!was) { if (t.again && t.ms !== -1) arm(t, t.ms); }    // a timeout repeats once its callback has set _repeat
    else if (t.again && t.ms !== -1) link(t, next);
    if (t.seq < 0) kit.over(t);
  }
  return thrown;
};
const FIRST = 0, FIRST_IF_DUE = 1, FIRST_IMMEDIATE = 2;
// EMPTY when the list has no such timer
const popAndFire = (which, until) => {
  let e;
  if (which === FIRST_IMMEDIATE) { e = firstImmediate(); if (e) list.splice(list.indexOf(e, first), 1); }
  else { e = peek(); if (e && which === FIRST_IF_DUE && e.at > until) e = undefined; if (e) first++; }
  if (!e) return EMPTY;
  firing++;
  try { return fire(e); } finally { firing--; }
};
// the faked process.nextTick() and queueMicrotask() calls; those it did not get to stay queued
const runTicks = () => {
  let ran = 0;
  while (ticks.length) {
    if (ran === loopLimit) throw new Halt(limitError(loopLimit));
    ran++;
    const tick = ticks.shift(), thrown = call(tick.f, undefined, tick.a, tick.ctx);
    if (thrown !== NONE) throw new Halt(thrown);
  }
};
// sinon's next()
const runNext = () => {
  runTicks();
  firing++;
  try {
    const thrown = popAndFire(FIRST);
    if (thrown === NONE) runTicks();
    return thrown;
  } finally { firing--; }
};
// sinon's tick(): goes on when a timer throws and answers the first thing thrown
const runUntil = until => {
  const clock = installs;
  let thrown = NONE;
  firing++;
  try {
    while (installs === clock) {
      runTicks();
      if (installs !== clock) break;
      const t = popAndFire(FIRST_IF_DUE, until);
      if (t === EMPTY) { advanceTo(until); break; }
      if (thrown === NONE) thrown = t;
    }
  } finally { firing--; }
  return thrown;
};
const runOnlyPending = () => { const last = lastDeadline(); if (last !== undefined) return runUntil(last); runTicks(); return NONE; };
const runAll = () => {
  for (let i = 0; i < loopLimit; i++) { const t = runNext(); if (t === EMPTY) return NONE; if (t !== NONE) return t; }
  return isEmpty() ? NONE : limitError(loopLimit);
};
const runToNextTimer = steps => {
  for (let i = 0; i < steps; i++) {
    let t = runNext();
    if (t === EMPTY) break;
    if (t !== NONE) return t;
    t = runUntil(now);
    if (t !== NONE) return t;
  }
  return NONE;
};
const runAllImmediates = () => {
  for (let i = 0; i < loopLimit; i++) { const t = popAndFire(FIRST_IMMEDIATE); if (t === EMPTY) return NONE; if (t !== NONE) return t; }
  return firstImmediate() ? limitError(loopLimit) : NONE;
};
const advance = ms => runUntil(add(now, wholeNs(ms)));

// ---- the Async functions: each turn of the loop runs one fake timer at most
const AGAIN = 1, FINISHED = 2;
const post = id => { kit.start(postStep, 0, [id], 2, false); };    // after the loop has had a whole turn, with its immediates
function postStep(id) { kit.start(runStep, 0, [id], 2, false); }
const startDrive = (drive, result) => {
  const d = Promise.withResolvers();
  d.id = ++lastDrive; d.drive = drive; d.result = result; d.thrown = NONE; d.during = false;
  drives.push(d);
  post(d.id);
  return d.promise;
};
const there = d => drives.includes(d);    // not so once useRealTimers() has settled it
const driveThrew = (d, thrown) => { if (thrown === NONE || thrown === EMPTY) return; if (!there(d)) lost.push(thrown); else if (d.thrown === NONE) d.thrown = thrown; };
const settle = d => { if (d.thrown !== NONE) d.reject(d.thrown); else d.resolve(d.result); };
const nextOfTick = d => {
  const x = d.drive;
  if (!there(d)) return 0;
  const until = add(now, x.left), e = peek();
  if (!e || e.at > until) { advanceTo(until); return FINISHED; }
  x.left = sub(until, Math.max(e.at, now));
  d.during = true;
  return AGAIN;
};
const stepDrive = d => {
  const x = d.drive;
  if (x.kind === "tick") {
    if (x.left === null) { const last = lastDeadline(); x.left = last === undefined ? 0 : Math.max(sub(last, now), 0); }    // aimed before the first ticks run
    d.during = true;
    runTicks();
    const step = nextOfTick(d);
    if (step === AGAIN) driveThrew(d, popAndFire(FIRST));
    return step;
  }
  if (x.kind === "all") {
    const ran = x.ran++;
    d.during = false;
    if (ran >= loopLimit && !isEmpty()) { driveThrew(d, limitError(loopLimit)); return FINISHED; }
    const t = runNext();
    if (t === EMPTY) return FINISHED;
    if (t !== NONE) { driveThrew(d, t); return FINISHED; }
    return AGAIN;
  }
  if (x.steps === 0) return FINISHED;
  if (x.step === 0) {
    x.step = 1; d.during = false;
    const t = popAndFire(FIRST);
    if (t === EMPTY) return FINISHED;
    driveThrew(d, t);
    return AGAIN;
  }
  if (x.step === 1 && d.thrown !== NONE) return FINISHED;
  x.step = 2; d.during = true;
  runTicks();
  const t = popAndFire(FIRST_IF_DUE, now);
  if (t !== EMPTY) { driveThrew(d, t); return AGAIN; }
  const none = isEmpty();
  if (!there(d)) return 0;
  if (x.steps === 1 || none || d.thrown !== NONE) return FINISHED;
  x.steps--; x.step = 0; d.during = false;
  return AGAIN;
};
const postAuto = () => { if (mode === NEXT_TIMER && !autoPosted && drives.length === 0 && !isEmpty()) { autoPosted = true; post(0); } };
const stopAdvancing = clock => { if (installs === clock) setTickMode(MANUAL); };    // the ticks that stopped this advance would stop the next one too
const autoStep = () => {
  autoPosted = false;
  if (mode !== NEXT_TIMER || drives.length) return;
  const clock = installs;
  let thrown;
  try { thrown = runNext(); } catch (e) { if (!(e instanceof Halt)) throw e; stopAdvancing(clock); thrown = e.v; }
  postAuto();
  if (thrown !== NONE && thrown !== EMPTY) throw thrown;
};
function runStep(id) {
  if (id === 0) return autoStep();
  const d = drives.find(x => x.id === id);
  if (!d) return;
  let step;
  try { step = stepDrive(d); } catch (e) {
    if (!(e instanceof Halt)) throw e;
    d.thrown = NONE;    // like sinon, it is refused with this one even if a timer threw earlier
    driveThrew(d, e.v);
    step = FINISHED;
  }
  if (step === AGAIN) { if (there(d)) post(id); }
  else if (step === FINISHED && there(d)) { drives.splice(drives.indexOf(d), 1); settle(d); postAuto(); }
  if (lost.length) { const e = lost.shift(); throw e; }
}
const armTickTimer = () => { if (mode > 0 && !tickTimer) tickTimer = kit.start(onTickTimer, mode, [], 0, false).unref(); };
function onTickTimer() {
  tickTimer = null;
  if (mode <= 0) return;
  const clock = installs;
  let thrown;
  try { thrown = advance(mode); } catch (e) { if (!(e instanceof Halt)) throw e; stopAdvancing(clock); thrown = e.v; }
  armTickTimer();
  if (thrown !== NONE) throw thrown;
}
function setTickMode(m) {
  if (mode === m) return;
  mode = m;
  if (tickTimer) { kit.stop(tickTimer); tickTimer = null; }
  armTickTimer();
  postAuto();
}

// ---- the functions that stand in. One that was kept after useRealTimers() behaves like the real function.
const installed = f => replaced.some(r => r.fake === f);
const own = (o, k, v) => { N.define(o, k, { value: v, writable: true, enumerable: true, configurable: true }); };
const clockNow = () => now;
const create = api => {
  switch (api) {
    case SET_TIMEOUT: {
      const f = { setTimeout(callback, ...a) { return kit.start(callback, a[0], a.slice(1), 0, installed(f) && program()); } }.setTimeout;    // written so, they have no `prototype`
      own(f, promisify, { setTimeout(ms, v) { return new Promise(ok => { kit.start(ok, ms, [v], 0, installed(f)); }); } }.setTimeout);
      own(f, "clock", true);    // @testing-library/dom knows Jest's fake timers by it
      return f;
    }
    case SET_INTERVAL: { const f = { setInterval(callback, ...a) { return kit.start(callback, a[0], a.slice(1), 1, installed(f) && program()); } }.setInterval; return f; }
    case SET_IMMEDIATE: {
      const f = { setImmediate(callback, ...a) { return kit.start(callback, 0, a, 2, installed(f) && program()); } }.setImmediate;
      own(f, promisify, { setImmediate(v) { return new Promise(ok => { kit.start(ok, 0, [v], 2, installed(f)); }); } }.setImmediate);
      return f;
    }
    case CLEAR_TIMEOUT: return { clearTimeout(timer) { if (!(timer instanceof kit.Immediate)) kit.stop(timer); } }.clearTimeout;
    case CLEAR_INTERVAL: return { clearInterval(timer) { if (!(timer instanceof kit.Immediate)) kit.stop(timer); } }.clearInterval;
    case CANCEL_FRAME: return { cancelAnimationFrame(timer) { if (!(timer instanceof kit.Immediate)) kit.stop(timer); } }.cancelAnimationFrame;
    case CLEAR_IMMEDIATE: return { clearImmediate(immediate) { if (immediate instanceof kit.Immediate) kit.stop(immediate); } }.clearImmediate;
    case NEXT_TICK: { const f = { nextTick(callback, ...a) { needFunction(callback); if (installed(f) && program()) { ticks.push({ f: callback, a, ctx: N.context() }); postAuto(); } else realTick(callback, a); } }.nextTick; return f; }
    case MICROTASK: { const f = { queueMicrotask(callback) { if (installed(f) && program()) { needFunction(callback); ticks.push({ f: callback, a: [], ctx: N.context() }); postAuto(); } else realMicrotask(callback); } }.queueMicrotask; return f; }
    case FRAME: {
      const f = { requestAnimationFrame(callback) {
        needFunction(callback);
        const fake = installed(f), at = fake ? clockNow() : perfNow(), wait = FRAME_MS - Math.floor(at) % FRAME_MS;
        return +kit.start(callback, wait, [at + wait], 0, fake);
      } }.requestAnimationFrame;
      return f;
    }
    case DATE: { const f = { now() { return dateNow(); } }.now; nowFakes.add(f); return f; }
    default: { const f = { now() { return has(PERFORMANCE_OBJECT) ? clockNow() : perfNow(); } }.now; nowFakes.add(f); return f; }
  }
};
// the same object @sinonjs/fake-timers replaces `performance` with
const createPerformance = (original, nowOf, timeOrigin) => {
  const fake = { __proto__: null };
  for (const name of O.getOwnPropertyNames(O.getPrototypeOf(original) ?? {})) fake[name] = name.startsWith("getEntries") ? () => [] : () => {};
  fake.mark = name => ({ name, entryType: "mark", startTime: 0, duration: 0 });
  fake.measure = name => ({ name, entryType: "measure", startTime: 0, duration: 100 });
  fake.now = nowOf;
  fake.timeOrigin = timeOrigin;
  return fake;
};
let proc;
const owner = api => api === NEXT_TICK ? (proc ??= G.process) : api === DATE ? O.getOwnPropertyDescriptor(N.DateProto, "constructor")?.value : api === PERFORMANCE ? realPerformance() : G;
const property = api => api === DATE || api === PERFORMANCE ? "now" : api === PERFORMANCE_OBJECT ? "performance" : API[api];
const isBuiltinNow = (api, f) => api === DATE ? f === dateNow : isObject(f) && f === O.getPrototypeOf(realPerformance()).now;
// keeps the attributes of the property: Date.now is not enumerable
const put = (api, v) => {
  const o = owner(api);
  if (!isObject(o)) return;
  const k = property(api), d = O.getOwnPropertyDescriptor(o, k);
  try { N.define(o, k, { value: v, writable: d && "writable" in d ? d.writable : true, enumerable: d ? d.enumerable : true, configurable: d ? d.configurable : true }); } catch {}
};
// Each `original` is what useRealTimers() will leave on the global, never another fake. What can throw here does so before anything changes.
const fakes = (set, timeOrigin) => {
  reading = true;
  try {
    const out = [];
    for (const api of FUNCTIONS) {
      if ((set >> api & 1) === 0) continue;
      const o = owner(api);
      if (!isObject(o)) continue;    // a test can take Date.prototype.constructor away
      const r = replaced.find(x => x.api === api);
      let original;
      if (r) original = r.original;
      else { const on = o[property(api)]; original = isObject(on) && originals.has(on) ? originals.get(on) : on; }
      if ((api === FRAME || api === CANCEL_FRAME) && typeof original !== "function") continue;    // only a DOM library defines these two
      // These two clocks are faked below the built-in `now`, which stays. A spy on it makes way.
      if ((api === DATE || api === PERFORMANCE) && isBuiltinNow(api, original)) { out.push({ api, original, fake: original }); continue; }
      let fake;
      if (api === PERFORMANCE_OBJECT) { if (!isObject(original)) continue; fake = createPerformance(original, create(PERFORMANCE), timeOrigin); }
      else fake = create(api);
      originals.set(fake, original);
      out.push({ api, original, fake });
    }
    return out;
  } finally { reading = false; }
};
const ALWAYS = 0, WHERE_STILL_INSTALLED = 1;
// answers the Async calls that were on their way, for the caller to settle
const uninstall = restore => {
  clear();
  forget();
  let un = replaced;
  const ds = drives;
  replaced = []; drives = [];
  for (const r of un) if (r.api === SET_TIMEOUT) { try { delete r.fake.clock; } catch {} }    // a test can put this fake back later
  if (restore === WHERE_STILL_INSTALLED) {    // passes over the globals vi.unstubAllGlobals() has restored already
    reading = true;
    try { un = un.filter(r => { const o = owner(r.api); if (!isObject(o)) return false; try { return o[property(r.api)] === r.fake; } catch (e) { lost.push(e); return false; } }); } finally { reading = false; }
  }
  const M = T.part("mocks");
  for (const r of un) {
    const clock = r.api === DATE || r.api === PERFORMANCE;
    if (clock && M.isRestoredSpy && M.isRestoredSpy(r.original)) continue;    // restored while the clock was faked, it has put back what it replaced
    if (clock && r.fake === r.original) { const o = owner(r.api); if (!isObject(o) || o.now === r.original) continue; }
    put(r.api, r.original);
  }
  return ds;
};
const install = (opt, start) => {
  void N.builtin("timers"); void N.builtin("timers/promises");    // they take the functions of globalThis when they are first loaded
  const made = fakes(opt.faked, Math.floor(start));
  const ds = uninstall(ALWAYS);
  active = true; faked = opt.faked; fromPreload = !!T.preloading; installs++; loopLimit = opt.loopLimit;
  now = 0; offset = Math.floor(start);
  hook = N.fake = { arm, now: 0, origin: undefined, perf: has(PERFORMANCE), hr: has(HRTIME), sleep: has(SET_TIMEOUT), abort: opt.abort && has(SET_TIMEOUT) };
  publish();
  for (const r of made) if (r.fake !== r.original) put(r.api, r.fake);
  replaced = made;
  setTickMode(opt.mode);
  return ds;
};
// a stale fake that was put back on a global makes way for what it stood in for
const takeOffStaleFakes = () => {
  for (const api of FUNCTIONS) {
    const o = owner(api);
    if (!isObject(o)) continue;
    const on = O.getOwnPropertyDescriptor(o, property(api))?.value;
    if (isObject(on) && !installed(on) && originals.has(on)) put(api, originals.get(on));
  }
};

// ---- the options
const setOf = (name, v) => {
  if (!Array.isArray(v)) throw invalid("'" + name + "' must be an array of strings");
  let set = null;
  for (const k of v) {
    if (typeof k !== "string") throw invalid("'" + name + "' must be an array of strings");
    const i = API.indexOf(k);
    if (i < 0 && !NOTHING_TO_FAKE.includes(k)) throw invalid("'" + name + "' contains \"" + k + "\", which can't be faked");
    set ??= 0;
    if (i >= 0) set |= bit(i);
  }
  return set;
};
// 0 means the default, like @sinonjs/fake-timers
const intervalOf = (what, v) => {
  if (typeof v !== "number") throw invalid(what + " must be a number of milliseconds");
  if (!(v >= 0 && v <= 2147483647)) throw invalid(what + " is out of range. It must be >= 0 and <= 2147483647. Received " + shown(v));
  return Math.trunc(v) || DEFAULT_INTERVAL;
};
const optionsOf = (v, flavor, set) => {
  const o = { now: undefined, faked: set, abort: true, mode: MANUAL, loopLimit: flavor === JEST ? 100000 : 10000 };
  if (v === undefined || typeof v === "string") return o;    // Jest 26: useFakeTimers("modern" | "legacy")
  if (!isObject(v)) throw invalid("useFakeTimers() expects an options object");
  let x = v.now;
  if (x !== undefined) {
    if (typeof x !== "number") { if (!isObject(x) || N.cls(x) !== 8) throw invalid("'now' must be a number or Date"); x = N.prim(x); }
    if (!Number.isFinite(x)) throw invalid("'now' must be a finite number or a valid Date");
    o.now = x;
  }
  x = v.toFake;
  if (x !== undefined && x !== null) { const s = setOf("toFake", x); if (s !== null) o.faked = s; }    // an empty array is a missing one
  for (const k of ["toNotFake", "doNotFake"]) { x = v[k]; if (x !== undefined && x !== null) o.faked &= ~(setOf(k, x) ?? 0); }
  x = v.shouldAdvanceTime;
  if (x !== undefined && typeof x !== "boolean") throw invalid("'shouldAdvanceTime' must be a boolean");
  const delta = v.advanceTimeDelta === undefined ? DEFAULT_INTERVAL : intervalOf("'advanceTimeDelta'", v.advanceTimeDelta);
  if (x) o.mode = delta;
  x = v.advanceTimers;
  if (x !== undefined) {
    if (typeof x === "boolean") { if (x) o.mode = DEFAULT_INTERVAL; }
    else if (typeof x === "number") { if (x !== 0) o.mode = intervalOf("'advanceTimers'", x); }
    else throw invalid("'advanceTimers' must be a boolean or a number of milliseconds");
  }
  for (const k of ["loopLimit", "timerLimit"]) {
    x = v[k];
    if (x === undefined) continue;
    if (typeof x !== "number") throw invalid("'" + k + "' must be a number of timers");
    if (!(x >= 0 && x <= 4294967295)) throw invalid("'" + k + "' is out of range. It must be >= 0 and <= 4294967295. Received " + shown(x));
    if (Math.trunc(x) !== 0) o.loopLimit = Math.trunc(x);
  }
  return o;
};

// ---- jest and vi
// `vi` of "vitest" is T.vitestVi, or it has `vitest.useFakeTimers` of this part in place of `api.useFakeTimers`
const flavorOf = self => self !== undefined && self === T.vitestVi ? VITEST : self === T.exports?.jest || self === T.part("mocks").jest ? JEST : VI;
const chain = self => self === G ? undefined : self;    // a function that is called by a bare name answers undefined
const needActive = () => { if (!active) throw new Error("Fake timers are not active. Call useFakeTimers() first."); };
const needNotReading = () => { if (reading) throw new Error("useFakeTimers() and useRealTimers() can't be called from the getter of a global they replace."); };
const room = n => n > 0 ? room(n - 1) + 1 : 0;    // throws where the stack is too near its end to fire a timer and keep the list whole
const rethrow = (self, run) => {
  let thrown;
  room(32);
  try { thrown = run(); } catch (e) { if (!(e instanceof Halt)) throw e; thrown = e.v; }
  if (thrown !== NONE) throw thrown;
  return chain(self);
};
// What Vitest starts its clock from: setSystemTime(), else Date.now(), which can be the previous fake clock's or a test's own spy.
const dateNowOfScript = () => {
  const date = owner(DATE);
  if (!isObject(date) || !active && system === system) return dateNow();
  const f = date.now;
  if (typeof f !== "function" || f === dateNow || nowFakes.has(f)) return dateNow();
  const v = f.call(date), ms = typeof v === "number" ? Math.floor(v) : isObject(v) && N.cls(v) === 8 ? N.prim(v) : 0;
  return Number.isFinite(ms) ? ms : 0;    // @sinonjs/fake-timers treats anything falsy as 0
};
const useFakeTimers = (self, options, flavor) => {
  const opt = optionsOf(options, flavor, flavor === VITEST ? DEFAULT | IMMEDIATES : DEFAULT);
  opt.abort = flavor !== VITEST;    // Vitest has nothing that fakes AbortSignal.timeout(), so tests written for it wait for one
  if (flavor === VITEST && opt.faked >> PERFORMANCE & 1) opt.faked ^= bit(PERFORMANCE) | bit(PERFORMANCE_OBJECT);
  let start;
  if (flavor === JEST) start = opt.now ?? N.day();
  else { start = dateNowOfScript(); if (opt.now !== undefined) start = opt.now; }    // Vitest calls Date.now() even when there is a `now` option
  needNotReading();
  for (const d of install(opt, start)) settle(d);
  return chain(self);
};
const millisecondsOf = (v, name) => {
  if (!(v >= 0 && v <= 4294967295)) throw invalid(name + "() ms is out of range. It must be >= 0 and <= 4294967295. Received " + whole(v));
  return v;
};
const stepsOf = (v, name) => {
  if (v === undefined) return 1;
  if (!(v >= 0 && v <= 4294967295)) throw invalid(name + "() steps is out of range. It must be >= 0 and <= 4294967295. Received " + shown(v));
  return Math.ceil(v);
};
const needNumber = (v, what) => { if (typeof v !== "number") throw invalid(what); };
// the Async functions refuse where the others throw; Vitest's answer `vi`, Jest's answer nothing
const driven = (self, make) => { try { return startDrive(make(), flavorOf(self) === JEST ? undefined : chain(self)); } catch (e) { return Promise.reject(e); } };
const systemTimeOf = v => {
  let ms;
  if (isObject(v) && N.cls(v) === 8) ms = N.prim(v);
  else if (typeof v === "string") { ms = new T.real.Date(v).getTime(); if (ms !== ms) throw invalid("setSystemTime() expects a finite number, a Date or a date string. Received \"" + v + "\""); }
  else ms = typeof v === "number" ? v : NaN;
  if (ms === Infinity || ms === -Infinity) throw invalid("setSystemTime() expects a finite number, a Date or a date string. Received " + (ms > 0 ? "Infinity" : "-Infinity"));
  return ms;
};
// An omitted argument, NaN or an invalid Date gives Date back to the real clock, until the fake clock next moves.
// performance.now() does not move, so performance.timeOrigin follows.
function setSystemTime(v) {
  const ms = systemTimeOf(v);
  setDate(ms);
  if (!active) { fromPreload = !!T.preloading; return chain(this); }
  if (ms !== ms) { hook.origin = undefined; return chain(this); }
  offset = ms - Math.floor(now);
  publish();
  if (!has(DATE)) setDate(NaN);
  return chain(this);
}
const api = {
  useFakeTimers(options) { return useFakeTimers(this, options, flavorOf(this)); },
  useRealTimers() { needNotReading(); for (const d of uninstall(ALWAYS)) settle(d); return chain(this); },
  advanceTimersToNextTimer(steps) { if (steps !== undefined) needNumber(steps, "advanceTimersToNextTimer() expects a number of steps"); needActive(); const n = stepsOf(steps, "advanceTimersToNextTimer"); return rethrow(this, () => runToNextTimer(n)); },
  advanceTimersByTime(ms) { needNumber(ms, "advanceTimersByTime() expects a number of milliseconds"); needActive(); const n = millisecondsOf(ms, "advanceTimersByTime"); return rethrow(this, () => advance(n)); },
  advanceTimersToNextFrame() { needActive(); return rethrow(this, () => advance(FRAME_MS - Math.floor(now) % FRAME_MS)); },
  runOnlyPendingTimers() { needActive(); return rethrow(this, runOnlyPending); },
  runAllTimers() { needActive(); return rethrow(this, runAll); },
  runAllTicks() { needActive(); return rethrow(this, () => (runTicks(), NONE)); },
  runAllImmediates() { needActive(); return rethrow(this, runAllImmediates); },
  advanceTimersByTimeAsync(ms) { return driven(this, () => { needNumber(ms, "advanceTimersByTimeAsync() expects a number of milliseconds"); needActive(); return { kind: "tick", left: wholeNs(millisecondsOf(ms, "advanceTimersByTimeAsync")) }; }); },
  advanceTimersToNextTimerAsync(steps) { return driven(this, () => { if (steps !== undefined) needNumber(steps, "advanceTimersToNextTimerAsync() expects a number of steps"); needActive(); return { kind: "next", steps: stepsOf(steps, "advanceTimersToNextTimerAsync"), step: 0 }; }); },
  runAllTimersAsync() { return driven(this, () => (needActive(), { kind: "all", ran: 0 })); },
  runOnlyPendingTimersAsync() { return driven(this, () => (needActive(), { kind: "tick", left: null })); },
  // Vitest: (mode, interval?) with "manual" | "nextTimerAsync" | "interval"; Jest: ({ mode, delta? }) with "manual" | "nextAsync" | "interval"
  setTimerTickMode(m, interval) {
    if (isObject(m)) { interval = m.delta; m = m.mode; }
    const names = "setTimerTickMode() expects \"manual\", \"nextTimerAsync\" or \"interval\"";
    if (typeof m !== "string") throw invalid(names);
    let to;
    if (m === "manual") to = MANUAL;
    else if (m === "nextTimerAsync" || m === "nextAsync") to = NEXT_TIMER;
    else if (m !== "interval") throw invalid(names + ". Received \"" + m + "\"");
    else to = interval === undefined ? DEFAULT_INTERVAL : intervalOf("setTimerTickMode() interval", interval);
    needActive();
    setTickMode(to);
    return chain(this);
  },
  getTimerCount() { needActive(); return count(); },
  clearAllTimers() { if (active) clear(); return chain(this); },    // as in Jest and Vitest: a shared afterEach calls this after a test that faked no timers too
  isFakeTimers() { return active; },
  getMockedSystemTime() { const ms = active ? offset + Math.floor(now) : system; return ms === ms ? new T.real.Date(ms) : null; },
  getRealSystemTime() { return N.day(); },
  now() { return dateNow(); },
  setSystemTime,
};

// ---- the runner: a file does not leave its fakes to the next one, unless a preload script set them up
const fileEnd = () => {
  if ((active || system === system) && !fromPreload) uninstall(WHERE_STILL_INSTALLED);    // the promises of Async calls on their way stay pending
  takeOffStaleFakes();
  const l = lost;
  lost = [];
  for (const e of l) T.unhandled(e, false);
};
T.atFileEnd.push(async () => { fileEnd(); });
const vitestUseFakeTimers = { useFakeTimers(options) { return useFakeTimers(this, options, VITEST); } }.useFakeTimers;
return {
  api,
  vitest: { useFakeTimers: vitestUseFakeTimers },
  setSystemTime(v) { setSystemTime.call(undefined, v); },
  // For vi.waitFor(), vi.waitUntil() and expect.poll() (advance_by_ms of Bun): moves an active fake clock. Answers null, or
  // { thrown, stop }: what a timer threw, or with `stop` what a faked tick threw or the loop limit, after which another try is no use.
  advance(ms) {
    if (!active) return null;
    let thrown;
    try { thrown = advance(ms); } catch (e) { if (!(e instanceof Halt)) throw e; return { thrown: e.v, stop: true }; }
    return thrown === NONE ? null : { thrown, stop: false };
  },
  isActive: () => active,
  libraryTimers(on) { library = !!on; },    // fakeLibraryTimers() of bun:internal-for-testing: the library's own timers follow the fake clock too
  reset() { uninstall(ALWAYS); takeOffStaleFakes(); lost = []; },
};
