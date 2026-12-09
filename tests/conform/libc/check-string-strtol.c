#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static int g_fail;
static void ck(int ok, const char *name) {
    printf("%s\tlibc-string-strtol.%s\n", ok ? "PASS" : "FAIL", name);
    if (!ok) g_fail++;
}

int main(void) {
    char *ep = NULL;

    /* 1. strcmp / strncmp */
    ck(strcmp("abc", "abd") < 0 && strcmp("abc", "abc") == 0 && strncmp("abcdef", "abcxyz", 3) == 0, "strcmp-strncmp");

    /* 2. strchr / strstr */
    {
        const char *s = "hello world";
        const char *p = strchr(s, 'w');
        const char *q = strstr(s, "llo");
        ck(p == s + 6 && q == s + 2 && strchr(s, 'z') == NULL, "strchr-strstr");
    }

    /* 3. memmove overlapping */
    {
        char b[16] = "abcdef";
        memmove(b + 2, b, 4);
        ck(!strcmp(b, "ababcd"), "memmove-overlap");
    }

    /* 4. strtol base 10 with whitespace and sign */
    {
        long v = strtol("  -42rest", &ep, 10);
        ck(v == -42L && ep != NULL && !strcmp(ep, "rest"), "strtol-base10");
    }

    /* 5. strtol base 16 with 0x */
    {
        long v = strtol("0x1fG", &ep, 16);
        ck(v == 31L && ep != NULL && !strcmp(ep, "G"), "strtol-base16");
    }

    /* 6. strtol base 0 auto-detect + invalid endptr */
    {
        const char *bad = "xyz";
        long v1 = strtol("010", &ep, 0);
        long v2 = strtol(bad, &ep, 0);
        ck(v1 == 8L && v2 == 0L && ep == bad, "strtol-base0-and-invalid");
    }

    printf("libc-string-strtol failed=%d\n", g_fail);
    return g_fail ? 1 : 0;
}
