/* Shared conform regression case: signed 32-bit local passed by int* and reloaded. */
#include <stdio.h>

static void set_i32(int *p, int v) {
    *p = v;
}

int main(void) {
    int n = -1;
    set_i32(&n, 4);
    if (n != 4) { fprintf(stderr, "FAIL i32-neg-to-pos got=%d\n", n); return 1; }

    int m = 100;
    set_i32(&m, -7);
    if (m != -7) { fprintf(stderr, "FAIL i32-pos-to-neg got=%d\n", m); return 2; }

    int z;
    set_i32(&z, 0);
    if (z != 0) { fprintf(stderr, "FAIL i32-uninit-to-zero got=%d\n", z); return 3; }

    int neg = -42;
    set_i32(&neg, -12345);
    if (neg != -12345) { fprintf(stderr, "FAIL i32-neg-to-neg got=%d\n", neg); return 4; }

    return 0;
}
