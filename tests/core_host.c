/* tests/core_host.c -- C wrappers for the host hooks std.core calls.
   cx v0.5.166 refuses hand-written function prototypes in .cx files, so the
   core modules import this C module instead. */
#pragma cx module core_host
#pragma cx export cx_host_panic
#pragma cx export cx_host_fetch
extern void core_host_panic(const char *);
extern int core_host_fetch(const unsigned char *, int, unsigned char **, int *);
void cx_host_panic(const char *s) { core_host_panic(s); }
int cx_host_fetch(const unsigned char *p, int n, unsigned char **b, int *len) {
    return core_host_fetch(p, n, b, len);
}
