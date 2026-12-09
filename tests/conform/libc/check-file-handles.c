#include <stdio.h>
#include <string.h>

static int g_fail;
static void ck(int ok, const char *name) {
    printf("%s\tlibc-file-handles.%s\n", ok ? "PASS" : "FAIL", name);
    if (!ok) g_fail++;
}

int main(void) {
    const char *p1 = "/tmp/conform-fh-1.tmp";
    const char *p2 = "/tmp/conform-fh-2.tmp";
    char buf[64];
    FILE *f, *g;

    /* 1. fopen("w") + fputs + fopen("r") + fgets with newline */
    f = fopen(p1, "w");
    ck(f != NULL && fputs("hello\nworld\n", f) >= 0 && fclose(f) == 0, "write-and-close");
    f = fopen(p1, "r");
    ck(f != NULL && fgets(buf, sizeof buf, f) != NULL && !strcmp(buf, "hello\n"), "fgets-with-nl");
    if (f) fclose(f);

    /* 3. fgets without trailing newline */
    f = fopen(p1, "w");
    if (f) { fputs("nonl", f); fclose(f); }
    f = fopen(p1, "r");
    ck(f != NULL && fgets(buf, sizeof buf, f) != NULL && !strcmp(buf, "nonl"), "fgets-no-nl");
    if (f) fclose(f);

    /* 4. fgets buffer truncation (n-1 bytes + NUL) */
    f = fopen(p1, "w");
    if (f) { fputs("abcdef\n", f); fclose(f); }
    f = fopen(p1, "r");
    ck(f != NULL && fgets(buf, 4, f) != NULL && !strcmp(buf, "abc"), "fgets-trunc");
    if (f) fclose(f);

    /* 5. fopen("a") append mode */
    f = fopen(p1, "a");
    if (f) { fputs("Z", f); fclose(f); }
    f = fopen(p1, "r");
    ck(f != NULL && fgets(buf, sizeof buf, f) != NULL && !strcmp(buf, "abcdef\n") &&
       fgets(buf, sizeof buf, f) != NULL && !strcmp(buf, "Z"), "fopen-append");
    if (f) fclose(f);

    /* 6. fputc + fgetc round-trip */
    f = fopen(p1, "w");
    if (f) { fputc('X', f); fputc('Y', f); fclose(f); }
    f = fopen(p1, "r");
    ck(f != NULL && fgetc(f) == 'X' && fgetc(f) == 'Y' && fgetc(f) == EOF, "fputc-fgetc");
    if (f) fclose(f);

    /* 7. ungetc pushback */
    f = fopen(p1, "r");
    {
        int c1 = f ? fgetc(f) : EOF;
        int u1 = f ? ungetc(c1, f) : EOF;
        int c2 = f ? fgetc(f) : EOF;
        ck(c1 == 'X' && u1 == 'X' && c2 == 'X', "ungetc-pushback");
    }
    if (f) fclose(f);

    /* 8. fseek + ftell + rewind */
    f = fopen(p1, "r");
    {
        int ok = f != NULL && fseek(f, 0, SEEK_END) == 0 && ftell(f) == 2;
        if (f) rewind(f);
        ok = ok && ftell(f) == 0 && fgetc(f) == 'X';
        ck(ok, "fseek-ftell-rewind");
    }
    if (f) fclose(f);

    /* 9. feof + clearerr */
    f = fopen(p1, "r");
    if (f) { while (fgetc(f) != EOF) {} }
    {
        int e1 = f ? feof(f) : 0;
        if (f) clearerr(f);
        int e2 = f ? feof(f) : 1;
        ck(e1 != 0 && e2 == 0, "feof-clearerr");
    }
    if (f) fclose(f);

    /* 10. two simultaneous FILE* handles */
    f = fopen(p1, "w");
    g = fopen(p2, "w");
    if (f && g) { fputs("ONE", f); fputs("TWO", g); }
    if (f) fclose(f);
    if (g) fclose(g);
    f = fopen(p1, "r");
    g = fopen(p2, "r");
    {
        char b1[16] = {0}, b2[16] = {0};
        int ok = f != NULL && g != NULL &&
                 fgets(b1, sizeof b1, f) != NULL && fgets(b2, sizeof b2, g) != NULL &&
                 !strcmp(b1, "ONE") && !strcmp(b2, "TWO");
        ck(ok, "two-simultaneous-handles");
    }
    if (f) fclose(f);
    if (g) fclose(g);
    remove(p1);
    remove(p2);

    printf("libc-file-handles failed=%d\n", g_fail);
    return g_fail ? 1 : 0;
}
