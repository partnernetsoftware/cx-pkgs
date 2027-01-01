/* sqlite-cx.c -- the SQLite amalgamation (sqlite3.c, upstream, public domain; MANIFEST.tsv names its changed lines) configured
 * for cx, with SQLite's own POSIX and Windows file layers. One translation unit: compile it with the program, e.g.
 *   cx build app.cx $CX_PKGS/pkgs/sqlite/amalg/sqlite-cx.c -o app
 * Configuration: no threads, no extension loading, no memory-mapped database I/O (WAL maps only its index), no compiler intrinsics,
 * synchronous=EXTRA by default. */
#define SQLITE_THREADSAFE 0
#define SQLITE_OMIT_LOAD_EXTENSION 1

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
/* Function pointers for modules that use this C unit: cx v0.5.166 refuses hand-written
   function prototypes, so sqlite.amalg and its checks call through these. */
void *cx_sqlite_extended_errcode = (void *)sqlite3_extended_errcode;
void *cx_sqlite_libversion = (void *)sqlite3_libversion;
void *cx_sqlite_open_v2 = (void *)sqlite3_open_v2;
void *cx_sqlite_close_v2 = (void *)sqlite3_close_v2;
void *cx_sqlite_busy_timeout = (void *)sqlite3_busy_timeout;
void *cx_sqlite_errmsg = (void *)sqlite3_errmsg;
void *cx_sqlite_errstr = (void *)sqlite3_errstr;
void *cx_sqlite_prepare_v2 = (void *)sqlite3_prepare_v2;
void *cx_sqlite_finalize = (void *)sqlite3_finalize;
void *cx_sqlite_bind_parameter_count = (void *)sqlite3_bind_parameter_count;
void *cx_sqlite_bind_parameter_name = (void *)sqlite3_bind_parameter_name;
void *cx_sqlite_bind_text = (void *)sqlite3_bind_text;
void *cx_sqlite_bind_null = (void *)sqlite3_bind_null;
void *cx_sqlite_bind_int64 = (void *)sqlite3_bind_int64;
void *cx_sqlite_bind_double = (void *)sqlite3_bind_double;
void *cx_sqlite_step = (void *)sqlite3_step;
void *cx_sqlite_reset = (void *)sqlite3_reset;
void *cx_sqlite_clear_bindings = (void *)sqlite3_clear_bindings;
void *cx_sqlite_changes = (void *)sqlite3_changes;
void *cx_sqlite_last_insert_rowid = (void *)sqlite3_last_insert_rowid;
void *cx_sqlite_column_count = (void *)sqlite3_column_count;
void *cx_sqlite_column_type = (void *)sqlite3_column_type;
void *cx_sqlite_column_int64 = (void *)sqlite3_column_int64;
void *cx_sqlite_column_double = (void *)sqlite3_column_double;
void *cx_sqlite_column_decltype = (void *)sqlite3_column_decltype;
void *cx_sqlite_column_text = (void *)sqlite3_column_text;
void *cx_sqlite_column_bytes = (void *)sqlite3_column_bytes;
void *cx_sqlite_column_name = (void *)sqlite3_column_name;
void *cx_sqlite_sleep = (void *)sqlite3_sleep;
void *cx_sqlite_vfs_find = (void *)sqlite3_vfs_find;
