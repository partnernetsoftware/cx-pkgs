// bun:test: the utilities of `vi` and `jest` that are no mocks (ViUtils.cpp, vi_utils.rs and vi_wait.rs of Bun).
// Loaded by js/mocks.js at the first use; N.T is described in js/test.js.
const T = N.T, U = undefined, O = Object;
const M = T.part("mocks");
const V = {};
const isObject = v => (typeof v === "object" && v !== null) || typeof v === "function";
const me = self => self;    // what chains is the receiver: nothing for a call by a bare name
// every entry is tried, and the first error is thrown when all are done
const forEachEntry = (map, apply) => {
  let failed = false, first;
  for (const [k, v] of [...map]) { try { apply(k, v); } catch (e) { if (!failed) { failed = true; first = e; } } }
  if (failed) throw first;
};

// ---- vi.stubEnv, vi.stubGlobal: what they change is put back by unstubAll...(), and when the file ends
let envs = null, globals = null;                // name -> what was there
let envsOfPreload = null, globalsOfPreload = null;    // name -> the stub: a preload's stubs are there again for every file
const processEnv = () => { const e = G.process.env; return isObject(e) ? e : {}; };
const setEnv = (name, value) => { const env = processEnv(); if (value === U) delete env[name]; else env[name] = value; };
const stubEnv = (name, value) => {
  name = String(name);
  if (value !== U) value = name === "DEV" || name === "PROD" || name === "SSR" ? (value ? "1" : "") : String(value);
  const env = processEnv();
  envs ??= new Map();
  if (!envs.has(name)) envs.set(name, O.hasOwn(env, name) ? env[name] : U);
  setEnv(name, value);
  if (T.preloading) (envsOfPreload ??= new Map()).set(name, value);
};
const unstubAllEnvs = () => {
  if (envs === null) return;
  const was = envs;
  envs = null;
  if (T.preloading) envsOfPreload = null;
  forEachEntry(was, setEnv);
};
const toKey = k => typeof k === "symbol" ? k : String(k);
const stubGlobal = (key, value) => {
  key = toKey(key);
  globals ??= new Map();
  if (!globals.has(key)) {
    const d = O.getOwnPropertyDescriptor(G, key);
    globals.set(key, d === U ? U : O.setPrototypeOf(d, null));
  }
  O.defineProperty(G, key, { value, writable: true, enumerable: true, configurable: true });
  if (T.preloading) (globalsOfPreload ??= new Map()).set(key, value);
};
const restoreGlobal = (key, original) => { if (original === U) delete G[key]; else O.defineProperty(G, key, original); };
const unstubAllGlobals = () => {
  if (globals === null) return;
  const was = globals;
  globals = null;
  if (T.preloading) globalsOfPreload = null;
  forEachEntry(was, restoreGlobal);
};
V.stubEnv = function (name, value) { stubEnv(name, value); return me(this, M.vi); };
V.unstubAllEnvs = function () { unstubAllEnvs(); return me(this, M.vi); };
V.stubGlobal = function (key, value) { stubGlobal(key, value); return me(this, M.vi); };
V.unstubAllGlobals = function () { unstubAllGlobals(); return me(this, M.vi); };
V.unstubEnvs = unstubAllEnvs;
V.unstubGlobals = unstubAllGlobals;

// ---- vi.dynamicImportSettled: every import() has settled when it returns here, so one turn of the timers is the wait
V.dynamicImportSettled = function () { return new Promise(resolve => { T.real.setTimeout.call(G, () => resolve(U), 0); }); };

// ---- vi.setConfig, vi.resetConfig
const RESETS = ["restoreMocks", "mockReset", "clearMocks", "unstubEnvs", "unstubGlobals"];
const noConfig = () => ({ testTimeout: U, hookTimeout: U, maxConcurrency: U, resets: [U, U, U, U, U] });
let ofPreload = noConfig();
const base = { timeout: T.opt.timeout, maxConcurrency: T.opt.maxConcurrency };
const commit = c => {
  M.viConfig = c;
  if (T.preloading) ofPreload = c;
  T.opt.timeout = c.testTimeout ?? base.timeout;
  T.opt.hookTimeout = c.hookTimeout;
  T.opt.maxConcurrency = c.maxConcurrency ?? base.maxConcurrency;
};
const numberOption = (config, name) => {
  const v = config[name];
  if (v === U) return U;
  if (typeof v !== "number") { const e = N.codeError("ERR_INVALID_ARG_TYPE", "option", "number", v); e.message = e.message.replace("\"option\"", "\"config." + name + "\""); throw e; }
  return v > 0 && v < 4294967295 ? Math.max(Math.trunc(v), 1) : 0;
};
V.setConfig = function (config) {
  if (!isObject(config)) throw N.codeError("ERR_INVALID_ARG_TYPE", "config", "object", config);
  const testTimeout = numberOption(config, "testTimeout"), hookTimeout = numberOption(config, "hookTimeout"), maxConcurrency = numberOption(config, "maxConcurrency");
  const resets = RESETS.map(name => { const v = config[name]; return v === U ? U : !!v; });
  const was = M.viConfig ?? noConfig();
  commit({ testTimeout: testTimeout ?? was.testTimeout, hookTimeout: hookTimeout ?? was.hookTimeout, maxConcurrency: maxConcurrency ?? was.maxConcurrency, resets: resets.map((v, i) => v ?? was.resets[i]) });
};
V.resetConfig = function () { commit(noConfig()); };

// ---- vi.waitFor, vi.waitUntil: the callback is tried again and again until it succeeds or the time is over
const clampDelay = ms => ms >= 1 && ms <= 2147483647 ? Math.trunc(ms) : 1;
const wait = (until, callback, options) => {
  if (typeof callback !== "function") throw N.codeError("ERR_INVALID_ARG_TYPE", "callback", "function", callback);
  let interval, timeout;
  if (typeof options === "number") timeout = options;
  else if (isObject(options)) { interval = options.interval; timeout = options.timeout; }
  else if (options !== U) throw N.codeError("ERR_INVALID_ARG_TYPE", "options", ["number", "object"], options);
  let intervalMs = 50;
  if (interval !== U) { const ms = +interval; intervalMs = ms === 0 ? 0 : clampDelay(ms); }
  const timeoutMs = timeout === U ? 1000 : clampDelay(+timeout);
  const timeoutError = new Error(until ? "Timed out in waitUntil!" : "Timed out in waitFor!");
  const file = T.file, now = T.real.now;
  let pending = true, callbackPending = false, lastError, timer, deadline = 0, resolve, reject;
  const promise = new Promise((a, b) => { resolve = a; reject = b; });
  const finish = () => { pending = false; if (timer !== U) { T.real.clearTimeout.call(G, timer); timer = U; } };
  const settle = (ok, v) => { if (!pending) return; finish(); if (ok) resolve(v); else reject(v); };
  const onValue = v => { if (until && !v) return; settle(true, v); };
  const onError = e => { if (until) settle(false, e); else lastError = e; };
  const poll = () => {
    const fake = T.part("faketimers");
    if (fake.isActive()) fake.api.advanceTimersByTime.call(M.vi, intervalMs);
    if (callbackPending || !pending) return;
    let r;
    try {
      r = callback();
      if (isObject(r) && typeof r !== "function") {
        const then = r.then;
        if (typeof then === "function") {
          callbackPending = true;
          try { then.call(r, v => { if (callbackPending) { callbackPending = false; onValue(v); } }, e => { if (callbackPending) { callbackPending = false; onError(e); } }); }
          catch (e) { callbackPending = false; throw e; }
          return;
        }
      }
    } catch (e) { onError(e); return; }
    onValue(r);
  };
  const arm = () => { const t = now(), next = Math.min(t + Math.max(intervalMs, 1), deadline); timer = T.real.setTimeout.call(G, fire, Math.max(next - t, 0), next); };
  const fire = next => {
    timer = U;
    if (!pending) return;
    if (T.file !== file) { finish(); return; }
    try {
      if (next < deadline) poll();
      else if (lastError) settle(false, lastError);
      else settle(false, timeoutError);
    } catch (e) { settle(false, e); }
    if (pending) arm();
  };
  try { poll(); } catch (e) { settle(false, e); }
  if (pending) { deadline = now() + timeoutMs; arm(); }
  return promise;
};
V.waitFor = function (callback, options) { return wait(false, callback, options); };
V.waitUntil = function (callback, options) { return wait(true, callback, options); };

// ---- jest.setTimeout, vi.hoisted
V.setDefaultTimeout = function (ms) { T.opt.timeout = ms; base.timeout = ms; return me(this, M.jest); };
V.hoisted = function (g) { if (typeof g !== "function") throw new TypeError("vi.hoisted(factory) requires a function"); return g(); };

// ---- when a file ends: the configuration and the stubs are those of the preloads again
M.fileEnd.push(() => {
  commit(ofPreload);
  let failed = false, first;
  const run = g => { try { g(); } catch (e) { if (!failed) { failed = true; first = e; } } };
  run(unstubAllEnvs);
  run(unstubAllGlobals);
  run(() => { if (envsOfPreload !== null) forEachEntry(envsOfPreload, stubEnv); });
  run(() => { if (globalsOfPreload !== null) forEachEntry(globalsOfPreload, stubGlobal); });
  if (failed) throw first;
});
return V;
