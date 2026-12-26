/* sqlite-cx.c -- the SQLite amalgamation (sqlite3.c, verbatim upstream, public domain) configured
 * for cx, with SQLite's own POSIX and Windows file layers. One translation unit: compile it with the program, e.g.
 *   cx build --via-tape app.cx $CX_PKGS/pkgs/sqlite/amalg/sqlite-cx.c -o app
 * Configuration: no threads, no extension loading, no WAL, no memory-mapped I/O, no compiler intrinsics,
 * synchronous=EXTRA by default. */
#define SQLITE_THREADSAFE 0
#define SQLITE_OMIT_LOAD_EXTENSION 1
#define SQLITE_OMIT_WAL 1
#define SQLITE_MAX_MMAP_SIZE 0
/* A commit that has returned stays after a power cut: with the rollback journal, FULL (SQLite's own
 * default) does not sync the directory after the journal is removed, and the last transaction can
 * roll back at the next start; EXTRA does. A program may go back with "PRAGMA synchronous=FULL". */
#define SQLITE_DEFAULT_SYNCHRONOUS 3
#define SQLITE_DISABLE_INTRINSIC 1
#define HAVE_STDINT_H 1
/* macOS: cx serves no <malloc/malloc.h>, so SQLite uses its portable allocator, not the zone one. */
#define SQLITE_WITHOUT_ZONEMALLOC 1
#if defined(__UNISA__) && !defined(_WIN32)
#include "cx-unix.h"
#elif defined(__UNISA__)
#define SQLITE_OS_WIN 1
#endif
/* macOS: this build uses none of SQLite's Apple paths (the portable allocator stands in for zone malloc,
   POSIX record locks for the locking styles of network file systems), so the amalgamation
   is read as a plain POSIX unit and
   <TargetConditionals.h> and <sys/sysctl.h> are not needed either. The #undef takes effect from
   cx 0.5.139 (C99 #undef of predefined target macros); cx's own headers keep the real target. */
#ifdef __APPLE__
#define CX_SQLITE_APPLE 1
#undef __APPLE__
#endif
#include "sqlite3.c"
#ifdef CX_SQLITE_APPLE
#define __APPLE__ 1
#endif

/* Whether the main database is in WAL mode, which this build cannot read. The engine's own handle reads the
 * header: closing another descriptor of the file would drop every POSIX lock this process has on it. */
int cx_sqlite_is_wal(sqlite3 *db) {
  sqlite3_file *f = 0;
  unsigned char v[2] = {0, 0};
  if (sqlite3_file_control(db, "main", SQLITE_FCNTL_FILE_POINTER, &f) || !f || !f->pMethods) return 0;
  return f->pMethods->xRead(f, v, 2, 18) == SQLITE_OK && (v[0] == 2 || v[1] == 2);
}

/* PRAGMA journal_mode=WAL: without WAL support the engine keeps the old mode and reports no error. Refuse
 * the statement and set *REFUSED. */
static int cx_sqlite_no_wal(void *refused, int action, const char *name, const char *value, const char *db, const char *trigger) {
  (void)db; (void)trigger;
  if (action != SQLITE_PRAGMA || !name || !value || sqlite3_stricmp(name, "journal_mode") || sqlite3_stricmp(value, "wal")) return SQLITE_OK;
  *(int *)refused = 1;
  return SQLITE_DENY;
}

int cx_sqlite_refuse_wal(sqlite3 *db, int *refused) { return sqlite3_set_authorizer(db, cx_sqlite_no_wal, refused); }
