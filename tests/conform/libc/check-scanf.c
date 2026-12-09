#include <stdio.h>
#include <string.h>

static int g_fail;
static void ck(int ok, const char *name) {
    printf("%s\tlibc-scanf.%s\n", ok ? "PASS" : "FAIL", name);
    if (!ok) g_fail++;
}

int main(void) {
    int a = 0, b = 0, n = -1;
    unsigned int u = 0;
    char s1[32], s2[32];

    /* 1. width-limited %3d */
    a = 0; b = 0;
    ck(sscanf("123456", "%3d%d", &a, &b) == 2 && a == 123 && b == 456, "width-3d");

    /* 2. width-limited %4s */
    s1[0] = s2[0] = 0;
    ck(sscanf("abcdef", "%4s%s", s1, s2) == 2 && !strcmp(s1, "abcd") && !strcmp(s2, "ef"), "width-4s");

    /* 3. scanset %[a-z] */
    s1[0] = 0; a = 0;
    ck(sscanf("abc123", "%[a-z]%d", s1, &a) == 2 && !strcmp(s1, "abc") && a == 123, "scanset-az");

    /* 4. negated scanset %[^,] */
    s1[0] = s2[0] = 0;
    ck(sscanf("foo,bar", "%[^,],%s", s1, s2) == 2 && !strcmp(s1, "foo") && !strcmp(s2, "bar"), "scanset-neg-comma");

    /* 5. width-limited scanset %3[0-9] */
    s1[0] = s2[0] = 0;
    ck(sscanf("98765", "%3[0-9]%s", s1, s2) == 2 && !strcmp(s1, "987") && !strcmp(s2, "65"), "scanset-width-3");

    /* 6. %n byte count (not counted in return value) */
    a = 0; n = -1;
    ck(sscanf("  42xyz", "%d%n", &a, &n) == 1 && a == 42 && n == 4, "percent-n");

    /* 7. assignment suppression %*d */
    a = 0;
    ck(sscanf("10 20 30", "%*d %d %*d", &a) == 1 && a == 20, "suppress-star-d");

    /* 8. hex %x */
    u = 0;
    ck(sscanf("0x1aF", "%x", &u) == 1 && u == 0x1aFu, "hex-x");

    /* 9. octal %o */
    u = 0;
    ck(sscanf("755", "%o", &u) == 1 && u == 493u, "oct-o");

    /* 10. auto-base %i */
    a = 0; b = 0;
    ck(sscanf("0x10 010", "%i %i", &a, &b) == 2 && a == 16 && b == 8, "auto-base-i");

    /* 11. partial match return value */
    a = 0; b = 99;
    ck(sscanf("77 abc", "%d %d", &a, &b) == 1 && a == 77 && b == 99, "partial-match");

    /* 12. empty input returns EOF */
    a = 0;
    ck(sscanf("", "%d", &a) == EOF, "empty-eof");

    printf("libc-scanf failed=%d\n", g_fail);
    return g_fail ? 1 : 0;
}
