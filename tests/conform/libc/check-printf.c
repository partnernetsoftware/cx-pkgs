#include <stdio.h>
#include <string.h>

static int g_fail;
static void ck(int ok, const char *name) {
    printf("%s\tlibc-printf.%s\n", ok ? "PASS" : "FAIL", name);
    if (!ok) g_fail++;
}

int main(void) {
    char buf[64];
    int n;

    /* 1. right-aligned width */
    snprintf(buf, sizeof buf, "%6d", 42);
    ck(!strcmp(buf, "    42"), "width-right-6d");

    /* 2. left-aligned width */
    snprintf(buf, sizeof buf, "%-6d|", 42);
    ck(!strcmp(buf, "42    |"), "width-left-6d");

    /* 3. zero-padded positive */
    snprintf(buf, sizeof buf, "%05d", 7);
    ck(!strcmp(buf, "00007"), "zero-pad-pos");

    /* 4. zero-padded negative */
    snprintf(buf, sizeof buf, "%05d", -7);
    ck(!strcmp(buf, "-0007"), "zero-pad-neg");

    /* 5. hex lower */
    snprintf(buf, sizeof buf, "%x", 0xdeadbeefu);
    ck(!strcmp(buf, "deadbeef"), "hex-lower");

    /* 6. hex upper */
    snprintf(buf, sizeof buf, "%X", 0x1a2bu);
    ck(!strcmp(buf, "1A2B"), "hex-upper");

    /* 7. octal */
    snprintf(buf, sizeof buf, "%o", 493u);
    ck(!strcmp(buf, "755"), "octal");

    /* 8. unsigned */
    snprintf(buf, sizeof buf, "%u", 4000000000u);
    ck(!strcmp(buf, "4000000000"), "unsigned-u");

    /* 9. 64-bit signed %lld */
    snprintf(buf, sizeof buf, "%lld", -1234567890123LL);
    ck(!strcmp(buf, "-1234567890123"), "signed-lld");

    /* 10. string precision %.3s */
    snprintf(buf, sizeof buf, "%.3s", "abcdef");
    ck(!strcmp(buf, "abc"), "string-prec-3");

    /* 11. literal %% */
    snprintf(buf, sizeof buf, "100%%");
    ck(!strcmp(buf, "100%"), "literal-percent");

    /* 12. snprintf truncation returns full length */
    n = snprintf(buf, 5, "abcdefgh");
    ck(n == 8 && !strcmp(buf, "abcd"), "snprintf-trunc-rc");

    printf("libc-printf failed=%d\n", g_fail);
    return g_fail ? 1 : 0;
}
