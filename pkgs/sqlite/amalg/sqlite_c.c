#pragma cx module sqlite_c
#pragma cx export sqlite3_extended_errcode
#pragma cx export sqlite3_libversion
#pragma cx export sqlite3_open_v2
#pragma cx export sqlite3_close_v2
#pragma cx export sqlite3_busy_timeout
#pragma cx export sqlite3_errmsg
#pragma cx export sqlite3_errstr
#pragma cx export sqlite3_prepare_v2
#pragma cx export sqlite3_finalize
#pragma cx export sqlite3_bind_parameter_count
#pragma cx export sqlite3_bind_parameter_name
#pragma cx export sqlite3_bind_text
#pragma cx export sqlite3_bind_null
#pragma cx export sqlite3_bind_int64
#pragma cx export sqlite3_bind_double
#pragma cx export sqlite3_step
#pragma cx export sqlite3_reset
#pragma cx export sqlite3_clear_bindings
#pragma cx export sqlite3_changes
#pragma cx export sqlite3_last_insert_rowid
#pragma cx export sqlite3_column_count
#pragma cx export sqlite3_column_type
#pragma cx export sqlite3_column_int64
#pragma cx export sqlite3_column_double
#pragma cx export sqlite3_column_decltype
#pragma cx export sqlite3_column_text
#pragma cx export sqlite3_column_bytes
#pragma cx export sqlite3_column_name
#pragma cx export sqlite3_sleep
#pragma cx export sqlite3_vfs_find
/* sqlite_c.c -- C module sqlite.amalg.sqlite_c wrapping the SQLite amalgamation (sqlite3.c, upstream,
 * public domain; MANIFEST.tsv names its changed lines) configured for cx, with SQLite's own POSIX and
 * Windows file layers. Needs cx >= 0.5.164:
 *   cx program with sqlite.amalg (new): cx build app.cx -o app
 *   cx program with sqlite.amalg (old): cx build app.cx $CX_PKGS/pkgs/sqlite/amalg/sqlite-cx.c -o app
 *     (sqlite-cx.c is an empty stub so old cx command lines keep building with one SQLite)
 *   plain C program calling sqlite3_* directly:
 *     cx build prog.c $CX_PKGS/pkgs/sqlite/amalg/sqlite_c.c -o prog
 * Configuration: no threads, no extension loading, no memory-mapped database I/O (WAL maps only its index),
 * no compiler intrinsics, synchronous=EXTRA by default. */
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
