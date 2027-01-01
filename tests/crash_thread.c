/* tests/crash_thread.c -- C wrapper for the __builtin_cx_thread_start builtin used by check-crash.
   cx v0.5.166 refuses hand-written function prototypes in .cx files, so the check
   imports this C module instead. */
#pragma cx module crash_thread
#pragma cx export cx_thread_start
extern long __builtin_cx_thread_start(void *, void *, unsigned *, void (*)(void *), void *);
long cx_thread_start(void *stack, void *tcb, unsigned *tid, void (*fn)(void *), void *arg) {
    return __builtin_cx_thread_start(stack, tcb, tid, fn, arg);
}
