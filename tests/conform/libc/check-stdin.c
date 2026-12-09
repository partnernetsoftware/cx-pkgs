#include <stdio.h>
#include <string.h>

static int g_fail;
static void ck(int ok, const char *name) {
    printf("%s\tlibc-stdin.%s\n", ok ? "PASS" : "FAIL", name);
    if (!ok) g_fail++;
}

int main(void) {
    char buf[64], word[32];
    int c1, c2, v = 0;

    /* 1. stdin != NULL */
    ck(stdin != NULL, "stdin-non-null");

    /* 2. getchar() from stdin */
    c1 = getchar();
    ck(c1 == 'A', "getchar-first-byte");

    /* 3. ungetc() onto stdin */
    {
        int u = ungetc(c1, stdin);
        c2 = getchar();
        ck(u == 'A' && c2 == 'A', "ungetc-stdin");
    }

    /* 4. fgets() with newline from stdin */
    ck(fgets(buf, sizeof buf, stdin) != NULL && !strcmp(buf, "line1\n"), "fgets-with-nl");

    /* 5. fgets() buffer truncation from stdin (n-1 bytes + NUL) */
    {
        char b1[4] = {0}, b2[16] = {0};
        int ok = fgets(b1, 4, stdin) != NULL && !strcmp(b1, "abc") &&
                 fgets(b2, sizeof b2, stdin) != NULL && !strcmp(b2, "def\n");
        ck(ok, "fgets-trunc");
    }

    /* 6. fgets(stdin) + sscanf int + string (note: unisacc stdio.h lacks scanf/fscanf) */
    word[0] = 0;
    {
        char ln[64] = {0};
        ck(fgets(ln, sizeof ln, stdin) != NULL && sscanf(ln, "%d %31s", &v, word) == 2 && v == 42 && !strcmp(word, "hello"), "fgets-sscanf-int-str");
    }

    /* 7. reading stdin and a separate file together */
    {
        const char *fp = "conform-stdin-side.tmp";
        FILE *f = fopen(fp, "w");
        if (f) { fputs("FILEOK\n", f); fclose(f); }
        f = fopen(fp, "r");
        char fb[32] = {0}, sb[32] = {0};
        int ok = f != NULL && fgets(fb, sizeof fb, f) != NULL && !strcmp(fb, "FILEOK\n");
        if (f) fclose(f);
        remove(fp);
        ok = ok && fgets(sb, sizeof sb, stdin) != NULL && !strcmp(sb, "tail\n");
        ck(ok, "stdin-and-file-together");
    }

    /* 8. EOF and feof(stdin) */
    {
        int e = getchar();
        ck(e == EOF && feof(stdin) != 0, "eof-and-feof");
    }

    printf("libc-stdin failed=%d\n", g_fail);
    return g_fail ? 1 : 0;
}
