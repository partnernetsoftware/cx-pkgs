// Bun.cron(schedule, handler): a job of this process that runs at the minutes a cron expression names, in local time,
// and Bun.cron.parse(expression, from): the next such minute. Loaded at the first use. A job waits on a timer like Bun.sleep,
// so it follows the clock of bun:test when setTimeout is faked. Registering a script with the system's scheduler
// (Bun.cron(path, schedule, title) and Bun.cron.remove) is not here.
const kit = N.timerKit, D = Date;
const bad = m => N.coded(TypeError, "ERR_INVALID_ARG_TYPE", m);
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const NICK = { "@yearly": "0 0 1 1 *", "@annually": "0 0 1 1 *", "@monthly": "0 0 1 * *", "@weekly": "0 0 * * 0", "@daily": "0 0 * * *", "@midnight": "0 0 * * *", "@hourly": "0 * * * *" };
const RANGE = "Invalid cron expression: value out of range for field";
// one number of a field: digits, or a name or its first three letters
const one = (s, lo, hi, names) => {
  if (/^\d+$/.test(s)) { const v = +s; if (v < lo || v > hi) throw bad(RANGE); return v; }
  const k = s.toLowerCase(), i = names ? names.findIndex(n => n === k || n.slice(0, 3) === k) : -1;
  if (i < 0) throw bad(RANGE);
  return i + (names === MONTHS ? 1 : 0);
};
// the values a field allows, as an array of booleans; `any` when it is a star without a step
const field = (text, lo, hi, names) => {
  const on = new Array(hi + 1).fill(false);
  let any = false;
  for (const part of text.split(",")) {
    const cut = part.indexOf("/"), base = cut < 0 ? part : part.slice(0, cut);
    let step = 1, a, b;
    if (cut >= 0) { const s = part.slice(cut + 1); if (!/^\d+$/.test(s) || +s < 1) throw bad("Invalid cron expression: step value must be a positive integer"); step = +s; }
    if (base === "*") { a = lo; b = hi; if (cut < 0) any = true; }
    else {
      const dash = base.indexOf("-", 1);
      if (dash < 0) { a = one(base, lo, hi, names); b = cut < 0 ? a : hi; }
      else { a = one(base.slice(0, dash), lo, hi, names); b = one(base.slice(dash + 1), lo, hi, names); if (a > b) throw bad("Invalid cron expression: range must be ascending (use 'a,b' or 'a-max,0-b' for wrap-around)"); }
    }
    for (let v = a; v <= b; v += step) on[v] = true;
  }
  return { on, any };
};
const parse = text => {
  let s = text.trim();
  if (s[0] === "@") { s = NICK[s.toLowerCase()]; if (!s) throw bad("Invalid cron expression: unrecognized field syntax"); }
  const f = s.split(/\s+/);
  if (s === "" || f.length < 5) throw bad("Invalid cron expression: expected 5 space-separated fields (minute hour day month weekday)");
  if (f.length > 5) throw bad("Invalid cron expression: too many fields. Bun.cron uses 5 fields (minute hour day month weekday) \u2014 seconds are not supported");
  const spec = { minute: field(f[0], 0, 59), hour: field(f[1], 0, 23), day: field(f[2], 1, 31), month: field(f[3], 1, 12, MONTHS), weekday: field(f[4], 0, 7, DAYS) };
  if (spec.weekday.on[7]) spec.weekday.on[0] = true;
  return spec;
};
// when both the day of the month and the weekday are named, either one will do
const dayFits = (spec, d) => {
  const a = spec.day.on[d.getDate()], b = spec.weekday.on[d.getDay()];
  return spec.day.any ? b : spec.weekday.any ? a : a || b;
};
// the first minute after `from` that fits, in ms; null when the next eight years have none
const next = (spec, from) => {
  const d = new D(from);
  d.setSeconds(0, 0);
  d.setMinutes(d.getMinutes() + 1);
  const end = d.getFullYear() + 8;
  while (d.getFullYear() <= end) {
    if (!spec.month.on[d.getMonth() + 1]) { d.setMonth(d.getMonth() + 1, 1); d.setHours(0, 0, 0, 0); continue; }
    if (!dayFits(spec, d)) { d.setDate(d.getDate() + 1); d.setHours(0, 0, 0, 0); continue; }
    if (!spec.hour.on[d.getHours()]) { d.setHours(d.getHours() + 1, 0, 0, 0); continue; }
    if (!spec.minute.on[d.getMinutes()]) { d.setMinutes(d.getMinutes() + 1, 0, 0); continue; }
    return d.getTime();
  }
  return null;
};
const jobs = new WeakMap(), FAR = 2e9;
const wait = j => {
  j.timer = null;
  if (j.stopped) return;
  const at = next(j.spec, N.now());
  if (at === null) return;
  const ms = at - N.now(), fake = !!(N.fake && N.fake.sleep);
  j.timer = kit.start(ms > FAR ? wait : run, Math.max(Math.min(ms, FAR), 1), [j], 0, fake);
  if (!j.ref) j.timer.unref();
};
function run(j) {
  j.timer = null;
  if (j.stopped) return;
  let r;
  try { r = j.f.call(undefined); } catch (e) { wait(j); throw e; }
  if (r !== null && typeof r === "object" && typeof r.then === "function") r.then(() => wait(j), e => { wait(j); throw e; });    // the next run is counted from the end of this one
  else wait(j);
}
const proto = {
  get cron() { return jobs.get(this).text; },
  ref() { const j = jobs.get(this); j.ref = true; j.timer?.ref(); return this; },
  stop() { const j = jobs.get(this); j.stopped = true; if (j.timer) { kit.stop(j.timer); j.timer = null; } return this; },
  unref() { const j = jobs.get(this); j.ref = false; j.timer?.unref(); return this; },
  [Symbol.dispose]() { this.stop(); },
};
N.define(proto, Symbol.toStringTag, { value: "CronJob", configurable: true });
const cron = { cron(schedule, handler, title) {
  if (typeof schedule !== "string") throw bad("Bun.cron() expects a string cron expression");
  if (arguments.length > 2 && typeof handler === "string") throw new Error("Bun.cron(path, schedule, title) is not in cxbun yet: only jobs of this process");
  if (typeof handler !== "function") throw bad("Bun.cron(schedule, handler) expects a function handler as the second argument");
  const j = { text: schedule, spec: parse(schedule), f: handler, ref: true, stopped: false, timer: null }, job = Object.create(proto);
  jobs.set(job, j);
  wait(j);
  return job;
} }.cron;
cron.parse = { parse(expression) {
  const from = arguments[1];
  if (typeof expression !== "string") throw bad("Bun.cron.parse() expects a string cron expression as the first argument");
  let ms;
  if (from === undefined) ms = N.now();
  else if (typeof from === "number") ms = from;
  else if (from !== null && typeof from === "object" && N.cls(from) === 8) ms = N.prim(from);
  else throw bad("Bun.cron.parse() expects the second argument to be a Date or number (ms since epoch)");
  const spec = parse(expression);
  if (ms !== ms || Math.abs(ms) > 864e13) throw bad("Invalid date value");
  const at = next(spec, ms);
  return at === null ? null : new D(at);
} }.parse;
cron.remove = { remove(title) { return Promise.reject(new Error("Bun.cron.remove() is not in cxbun yet: only jobs of this process")); } }.remove;
return cron;
