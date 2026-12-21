#include <stdio.h>
#include <errno.h>
#include <unistd.h>
#include <signal.h>

/* SIGPIPE ignored: a buffered stream accepts the byte, and fflush reports EPIPE. */
static int step(void) {
    int p[2];
    FILE *f;
    signal(13, SIG_IGN);
    if (pipe(p)) return 1;
    close(p[0]);
    f = fdopen(p[1], "w");
    if (!f) return 2;
    if (fwrite("x", 1, 1, f) != 1) return 3;
    if (fflush(f) == 0) return 4;
    if (errno != EPIPE) return 5;
    return 0;
}

int main(void) {
    int bad = step();
    if (bad) fprintf(stderr, "libc-sigpipe-ign: failed at step %d\n", bad);
    printf("%s\tlibc-sigpipe-ign.flush-epipe\n", bad ? "FAIL" : "PASS");
    printf("libc-sigpipe-ign failed=%d\n", bad != 0);
    return bad != 0;
}
