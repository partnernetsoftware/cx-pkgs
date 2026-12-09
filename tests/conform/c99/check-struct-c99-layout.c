/* conform: C99 natural alignment struct layout (sizeof + field offsets) vs gcc */
#include <stdio.h>
#include <stddef.h>
#include <time.h>

typedef int (*fn_t)(int);
typedef int (*sfn_t)(int, const char *, const char *);
struct Tiny { char lp[5]; int k; };
struct Inner { int v; fn_t f; char lp[6]; sfn_t g; struct Tiny t; };
struct Node { int v; fn_t f; char lp[10]; sfn_t g; struct Tiny t; struct Inner in; };
struct Outer { int v; fn_t f; char lp[12]; sfn_t g; struct Tiny t; struct Inner in; struct Node *nodes[3]; struct Inner arr[2]; };

int main(void) {
    struct Tiny t;
    struct Inner in;
    struct Outer o;
    struct timespec ts;
    int fail = 0;

    if ((int)sizeof(t.lp) != 5) { printf("FAIL t.lp=%d\n", (int)sizeof(t.lp)); fail++; }
    if ((int)sizeof(t.k) != 4) { printf("FAIL t.k=%d\n", (int)sizeof(t.k)); fail++; }
    if ((int)sizeof(in.v) != 4) { printf("FAIL in.v=%d\n", (int)sizeof(in.v)); fail++; }
    if ((int)sizeof(in.lp) != 6) { printf("FAIL in.lp=%d\n", (int)sizeof(in.lp)); fail++; }
    if ((int)sizeof(o.v) != 4) { printf("FAIL o.v=%d\n", (int)sizeof(o.v)); fail++; }
    if ((int)sizeof(o.lp) != 12) { printf("FAIL o.lp=%d\n", (int)sizeof(o.lp)); fail++; }
    if ((int)sizeof(o.lp[0]) != 1) { printf("FAIL o.lp[0]=%d\n", (int)sizeof(o.lp[0])); fail++; }
    if ((int)sizeof(o.t.lp) != 5) { printf("FAIL o.t.lp=%d\n", (int)sizeof(o.t.lp)); fail++; }
    if ((int)sizeof(o.in.lp) != 6) { printf("FAIL o.in.lp=%d\n", (int)sizeof(o.in.lp)); fail++; }
    if ((int)sizeof(ts.tv_sec) != 8) { printf("FAIL ts.tv_sec=%d\n", (int)sizeof(ts.tv_sec)); fail++; }
    if ((int)sizeof(ts.tv_nsec) != 8) { printf("FAIL ts.tv_nsec=%d\n", (int)sizeof(ts.tv_nsec)); fail++; }
    if ((long)((char *)&t.k - (char *)&t) != 8) { printf("FAIL off t.k=%ld\n", (long)((char *)&t.k - (char *)&t)); fail++; }
    if ((long)((char *)&in.f - (char *)&in) != 8) { printf("FAIL off in.f=%ld\n", (long)((char *)&in.f - (char *)&in)); fail++; }
    if ((long)((char *)&in.lp - (char *)&in) != 16) { printf("FAIL off in.lp=%ld\n", (long)((char *)&in.lp - (char *)&in)); fail++; }
    if ((long)((char *)&in.g - (char *)&in) != 24) { printf("FAIL off in.g=%ld\n", (long)((char *)&in.g - (char *)&in)); fail++; }
    if ((long)((char *)&in.t - (char *)&in) != 32) { printf("FAIL off in.t=%ld\n", (long)((char *)&in.t - (char *)&in)); fail++; }

    if (fail == 0) printf("PASS struct-c99-layout\n");
    return fail ? 1 : 0;
}
