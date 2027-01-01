// bun:test: fake timers (timers/FakeTimers.rs of Bun). Loaded by js/mocks.js at the first use; N.T is described in js/test.js.
const T = N.T;
const no = () => { throw new Error("fake timers are not in cxbun yet"); };
return { useFakeTimers: no, useRealTimers() {} };
