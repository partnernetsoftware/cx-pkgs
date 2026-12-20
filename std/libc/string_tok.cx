unsigned long strspn(const char *s, const char *set) {
 unsigned long n = 0; while (s[n] && strchr(set, s[n])) n++; return n; }
unsigned long strcspn(const char *s, const char *set) {
 unsigned long n = 0; while (s[n] && !strchr(set, s[n])) n++; return n; }
char *strtok(char *s, const char *set) {
 static char *next;
 if (!s) s = next;
 if (!s) return 0;
 s += strspn(s, set);
 if (!*s) { next = 0; return 0; }
 next = s + strcspn(s, set);
 if (*next) *next++ = 0; else next = 0;
 return s; }
