// fake timers of bun:test: the clock, the order of timers, intervals, ticks, the Async functions and the way back
import { jest, vi, setSystemTime } from "bun:test";
const log = [];
const say = (...a) => console.log(...a);
const kept = setTimeout;
jest.useFakeTimers({ now: 1000 });
say("active", jest.isFakeTimers(), Date.now(), new Date().getTime(), performance.now(), kept === setTimeout);
setTimeout(() => log.push("b " + Date.now()), 20);
setTimeout(() => log.push("a " + Date.now()), 10);
setTimeout(() => log.push("a2 " + Date.now()), 10);
const iv = setInterval(() => { log.push("i " + Date.now()); if (Date.now() >= 1030) clearInterval(iv); }, 15);
setTimeout(() => { log.push("zero"); setTimeout(() => log.push("nested " + Date.now()), 0); }, 0);
say("count", jest.getTimerCount());
jest.advanceTimersByTime(5);
say(log.join(", "), "|", Date.now(), performance.now());
jest.advanceTimersByTime(30);
say(log.join(", "), "|", Date.now(), jest.getTimerCount());
log.length = 0;

// a timer that throws does not stop the others
setTimeout(() => { throw new Error("first"); }, 1);
setTimeout(() => log.push("after the throw"), 2);
try { jest.advanceTimersByTime(5); } catch (e) { say("thrown", e.message, log.join()); }
log.length = 0;

// next timer, pending timers, all timers
setTimeout(() => { log.push("p1"); setTimeout(() => log.push("p3"), 100); }, 50);
setTimeout(() => log.push("p2"), 70);
jest.advanceTimersToNextTimer();
say(log.join(), Date.now());
jest.runOnlyPendingTimers();
say(log.join(), Date.now());
jest.runAllTimers();
say(log.join(), Date.now(), jest.getTimerCount());
log.length = 0;

// the loop limit
jest.useFakeTimers({ timerLimit: 5 });
const forever = () => setTimeout(forever, 1);
forever();
try { jest.runAllTimers(); } catch (e) { say(e.message); }
jest.clearAllTimers();
say("cleared", jest.getTimerCount());

// the system time
jest.useFakeTimers();
jest.setSystemTime(new Date("2020-01-01T00:00:00Z"));
say(new Date().toISOString(), Date.now(), jest.now(), jest.getMockedSystemTime().toISOString(), jest.getRealSystemTime() > 1.7e12);
jest.advanceTimersByTime(1500);
say(new Date().toISOString(), new Date(5).getTime(), new Date(2001, 0, 1).getFullYear(), typeof Date.parse("2001-01-01"), Date.UTC(2000, 0) === 946684800000);
setSystemTime(0);
say(Date.now());

// ticks and immediates
jest.useFakeTimers({ toFake: ["nextTick", "queueMicrotask", "setImmediate", "setTimeout"] });
process.nextTick(() => log.push("tick"));
queueMicrotask(() => log.push("micro"));
setImmediate(() => log.push("immediate"));
setTimeout(() => log.push("timeout"), 0);
say("count", jest.getTimerCount());
jest.runAllTicks();
say(log.join());
jest.runAllImmediates();
say(log.join());
jest.runAllTimers();
say(log.join());
log.length = 0;

// the Async functions let promises run between the timers
vi.useFakeTimers();
setTimeout(() => { Promise.resolve().then(() => { log.push("then"); setTimeout(() => log.push("late " + performance.now()), 5); }); log.push("first " + performance.now()); }, 10);
say((await vi.advanceTimersByTimeAsync(20)) === vi, log.join());
log.length = 0;
setTimeout(async () => { log.push("x"); await null; setTimeout(() => log.push("y"), 1000); }, 1);
say(await jest.runAllTimersAsync(), log.join(), performance.now());
say(vi.useRealTimers() === vi, vi.isFakeTimers(), setTimeout === kept, Math.abs(Date.now() - jest.getRealSystemTime()) < 1000);
try { jest.advanceTimersByTime(1); } catch (e) { say(e.message); }
try { jest.useFakeTimers({ toFake: ["nope"] }); } catch (e) { say(e.code, e.message); }
say(await new Promise(ok => setTimeout(ok, 1, "real again")));
