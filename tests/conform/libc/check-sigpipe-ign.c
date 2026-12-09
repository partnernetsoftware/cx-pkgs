#include <stdio.h>
#include <errno.h>
#include <unistd.h>
#include <signal.h>

int main(void) {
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
    printf("PASS\tlibc-sigpipe-ign\n");
    return 0;
}
