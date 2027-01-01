// performance, its entries and its observers; histograms.
const O = Object, TE = TypeError, KEY = Symbol(), t0 = N.mono(), E = N.codeError;
class PerformanceEntry { #n; #t; #s; #d; constructor(k, n, t, s, d) { if (k !== KEY) throw new TE("Illegal constructor"); this.#n = n; this.#t = t; this.#s = s; this.#d = d; } get name() { return this.#n; } get entryType() { return this.#t; } get startTime() { return this.#s; } get duration() { return this.#d; } toJSON() { const o = { name: this.name, entryType: this.entryType, startTime: this.startTime, duration: this.duration }; if (this.detail !== undefined) o.detail = this.detail; return o; } }
const own = d => d == null ? null : structuredClone(d);
class PerformanceMark extends PerformanceEntry { #d; constructor(n, o) { if (!arguments.length) throw E("ERR_MISSING_ARGS", "name"); n = String(n); const s = o?.startTime; if (s !== undefined && !(+s >= 0)) throw new TE("startTime cannot be negative"); super(KEY, n, "mark", s === undefined ? performance.now() : +s, 0); this.#d = own(o?.detail); } get detail() { return this.#d; } }
class PerformanceMeasure extends PerformanceEntry { #d; constructor(k, n, s, d, x) { super(k, n, "measure", s, d); this.#d = own(x); } get detail() { return this.#d; } }
class PerformanceResourceTiming extends PerformanceEntry {}
class PerformanceServerTiming {}
class PerformanceTiming {}
let all = [];
const watchers = new Set();
const add = e => { all.push(e); for (const w of watchers) w.see(e); return e; };
const at = v => { if (typeof v === "number") { if (v < 0) throw new TE("The timestamp cannot be negative"); return v; } const m = all.findLast(e => e.entryType === "mark" && e.name === String(v)); if (!m) throw new DOMException("No mark named '" + v + "' exists", "SyntaxError"); return m.startTime; };
const sorted = l => l.toSorted((a, b) => a.startTime - b.startTime);
class Performance extends EventTarget {
  constructor(k) { if (k !== KEY) throw new TE("Illegal constructor"); super(); }
  get timeOrigin() { const c = N.fake; return c && c.origin !== undefined ? c.origin : start; } get onresourcetimingbufferfull() { return null; } set onresourcetimingbufferfull(v) {}
  now() { const c = N.fake; return c && c.perf ? c.now : N.mono() - t0; }    // N.fake: the clock of bun:test while it stands in
  mark(n, o) { return add(new PerformanceMark(n, o)); }
  measure(n, a, b) {
    n = String(n);
    let s = 0, e, d;
    if (a !== null && typeof a === "object") { if (b !== undefined) throw new TE("If a PerformanceMeasureOptions object was passed, |endMark| must not be provided"); if (a.start === undefined && a.end === undefined && O.keys(a).length) throw new TE("At least one of |start| and |end| must be provided"); if (a.start !== undefined && a.end !== undefined && a.duration !== undefined) throw new TE("If a PerformanceMeasureOptions object was passed, |start|, |end| and |duration| must not all be provided"); d = a.detail; e = a.end !== undefined ? at(a.end) : a.start !== undefined && a.duration !== undefined ? at(a.start) + a.duration : this.now(); s = a.start !== undefined ? at(a.start) : a.duration !== undefined ? e - a.duration : 0; }
    else { e = b === undefined ? this.now() : at(b); s = a === undefined ? 0 : at(a); }
    return add(new PerformanceMeasure(KEY, n, s, e - s, d));
  }
  clearMarks(n) { all = all.filter(e => e.entryType !== "mark" || n !== undefined && e.name !== String(n)); }
  clearMeasures(n) { all = all.filter(e => e.entryType !== "measure" || n !== undefined && e.name !== String(n)); }
  clearResourceTimings() { all = all.filter(e => e.entryType !== "resource"); } setResourceTimingBufferSize() {}
  getEntries() { return sorted(all); } getEntriesByType(t) { return sorted(all.filter(e => e.entryType === String(t))); } getEntriesByName(n, t) { return sorted(all.filter(e => e.name === String(n) && (t === undefined || e.entryType === String(t)))); }
  toJSON() { return { timeOrigin: this.timeOrigin, eventCounts: {}, navigation: {}, timing: {} }; }
  get timing() { return {}; } get navigation() { return {}; } get eventCounts() { return new Map(); }
}
const start = N.now() - N.mono() + t0;
class PerformanceObserverEntryList { #l; constructor(k, l) { if (k !== KEY) throw new TE("Illegal constructor"); this.#l = l; } getEntries() { return sorted(this.#l); } getEntriesByType(t) { return sorted(this.#l.filter(e => e.entryType === t)); } getEntriesByName(n, t) { return sorted(this.#l.filter(e => e.name === n && (t === undefined || e.entryType === t))); } }
class PerformanceObserver {
  #f; #types = new Set(); #q = []; #wait = false; #w;
  constructor(f) { if (typeof f !== "function") throw E("ERR_INVALID_ARG_TYPE", "callback", "function", f); this.#f = f; this.#w = { see: e => { if (!this.#types.has(e.entryType)) return; this.#q.push(e); if (this.#wait) return; this.#wait = true; setImmediate(() => { this.#wait = false; const l = this.takeRecords(); if (l.length) this.#f.call(this, new PerformanceObserverEntryList(KEY, l), this); }); } }; }
  static get supportedEntryTypes() { return ["mark", "measure", "resource"]; }
  observe(o) { if (!o || o.entryTypes === undefined && o.type === undefined) throw new TE("no type or entryTypes were provided"); if (o.entryTypes) { this.#types = new Set(o.entryTypes); } else this.#types.add(String(o.type)); watchers.add(this.#w); if (o.buffered && o.type) for (const e of all) this.#w.see(e); }
  disconnect() { watchers.delete(this.#w); this.#types.clear(); this.#q = []; } takeRecords() { const l = this.#q; this.#q = []; return l; }
}
const out = { PerformanceEntry, PerformanceMark, PerformanceMeasure, PerformanceResourceTiming, PerformanceServerTiming, PerformanceTiming, Performance, PerformanceObserver, PerformanceObserverEntryList };
for (const k of O.keys(out)) N.define(out[k].prototype, Symbol.toStringTag, { value: k, configurable: true });
N.performance = out.performance = new Performance(KEY);    // kept for js/faketimers.js: a test may put another object on globalThis
N.define(N.performance, "now", { value: Performance.prototype.now, writable: true, enumerable: true, configurable: true });    // its own, as in Bun
return out;
