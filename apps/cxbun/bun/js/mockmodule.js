// bun:test: module mocks (mock.module, jest.mock, vi.mock and what goes with them).
// Loaded by js/mocks.js at the first use; N.T is described in js/test.js.
const T = N.T, U = undefined, O = Object;
const M = T.part("mocks");
const X = {};
X.holderOf = (ns, key) => ns;
X.setExport = (ns, key, v) => { throw new Error("spies on module namespaces are not in cxbun yet"); };
return X;
