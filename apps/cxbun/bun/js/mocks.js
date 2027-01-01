// bun:test: mock functions, spies, module mocks and what stands on `jest` and `vi`. Loaded by js/test.js at the first use.
// Gives {mock, spyOn, jest, vi, context(sequence)}; the timers of jest and vi come from js/faketimers.js.
const T = N.T;
let total = 0;
const spies = [];
const mock = impl => {
  let once = [];
  const st = { calls: [], results: [], instances: [], contexts: [], invocationCallOrder: [], get lastCall() { return st.calls.at(-1); } };
  const f = function (...a) {
    st.calls.push(a); st.instances.push(this); st.contexts.push(this); st.invocationCallOrder.push(++total);
    const g = once.length ? once.shift() : impl;
    try { const v = g ? new.target ? new g(...a) : g.apply(this, a) : undefined; st.results.push({ type: "return", value: v }); return v; } catch (e) { st.results.push({ type: "throw", value: e }); throw e; }
  };
  const first = impl;
  f.mock = st;
  return Object.assign(f, { mockImplementation(g) { impl = g; return f; }, mockImplementationOnce(g) { once.push(g); return f; }, mockReturnValue(v) { impl = () => v; return f; }, mockReturnValueOnce(v) { once.push(() => v); return f; }, mockResolvedValue(v) { impl = async () => v; return f; }, mockResolvedValueOnce(v) { once.push(async () => v); return f; }, mockRejectedValue(e) { impl = async () => { throw e; }; return f; }, mockRejectedValueOnce(e) { once.push(async () => { throw e; }); return f; }, mockReturnThis() { impl = function () { return this; }; return f; }, mockClear() { st.calls = []; st.results = []; st.instances = []; st.contexts = []; st.invocationCallOrder = []; return f; }, mockReset() { f.mockClear(); once = []; impl = undefined; return f; }, mockRestore() { f.mockReset(); impl = first; }, getMockImplementation: () => impl, mockName(n) { f.n_ = n; return f; }, getMockName: () => f.n_ ?? "mock" });
};
const spyOn = (o, k) => { const was = o[k], own = Object.hasOwn(o, k), f = mock(was); f.mockRestore = () => { if (own) o[k] = was; else delete o[k]; }; spies.push(f); o[k] = f; return f; };
mock.restore = () => { for (const s of spies) s.mockRestore(); spies.length = 0; };
mock.clearAllMocks = () => { for (const s of spies) s.mockClear(); };
mock.module = () => { throw new Error("mock.module is not in cxbun yet"); };
const timers = k => (...a) => T.part("faketimers")[k](...a);
const jest = { fn: mock, spyOn, restoreAllMocks: mock.restore, clearAllMocks: mock.clearAllMocks, setTimeout(ms) { T.opt.timeout = ms; }, useFakeTimers: timers("useFakeTimers"), useRealTimers: timers("useRealTimers") };
return { mock, spyOn, jest, vi: jest, context: () => undefined };
