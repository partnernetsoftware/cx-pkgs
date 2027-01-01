// bun:test: the utilities of `vi` and `jest` that are no mocks (ViUtils.cpp, vi_utils.rs and vi_wait.rs of Bun).
// Loaded by js/mocks.js at the first use; N.T is described in js/test.js.
const T = N.T, U = undefined, O = Object;
const M = T.part("mocks");
const V = {};
V.setDefaultTimeout = function (ms) { T.opt.timeout = ms; return this; };
V.hoisted = function (g) { return g(); };
return V;
