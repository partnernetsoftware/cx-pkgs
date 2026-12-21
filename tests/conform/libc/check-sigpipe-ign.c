#include <stdio.h>
#include <errno.h>
#include <unistd.h>
#include <signal.h>

/* SIGPIPE ignored: a write to a pipe with no reader reports EPIPE instead of killing the process.
   C leaves the buffering of an fdopen stream to the implementation, so EPIPE may come from the
   fwrite or from the fflush that follows; the test fails only if neither reports it. (Death by
   SIGPIPE shows as a missing result line.) */
static int step(void) {
    int p[2];
    FILE *f;
    int w, fl, e = 0;
    signal(13, SIG_IGN);
    if (pipe(p)) return 1;
    close(p[0]);
    f = fdopen(p[1], "w");
    if (!f) return 2;
    errno = 0;
    w = (int)fwrite("x", 1, 1, f);
    if (w != 1) e = errno;
    errno = 0;
    fl = fflush(f);
    if (fl != 0 && !e) e = errno;
    if (w == 1 && fl == 0) return 4;
    if (e != EPIPE) return 5;
    return 0;
}

int main(void) {
    int bad = step();
    if (bad) fprintf(stderr, "libc-sigpipe-ign: failed at step %d\n", bad);
    printf("%s\tlibc-sigpipe-ign.flush-epipe\n", bad ? "FAIL" : "PASS");
    printf("libc-sigpipe-ign failed=%d\n", bad != 0);
    return bad != 0;
}
