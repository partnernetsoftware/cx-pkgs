/* sqlite-cx.c -- the SQLite amalgamation (sqlite3.c, upstream, public domain; MANIFEST.tsv names its changed lines) configured
 * for cx, with SQLite's own POSIX and Windows file layers. One translation unit: compile it with the program, e.g.
 *   cx build app.cx $CX_PKGS/pkgs/sqlite/amalg/sqlite-cx.c -o app
 * Configuration: no threads, no extension loading, no memory-mapped database I/O (WAL maps only its index), no compiler intrinsics,
 * synchronous=EXTRA by default. */
#define SQLITE_THREADSAFE 0
#define SQLITE_OMIT_LOAD_EXTENSION 1

#ifndef SQLITE_MAX_MMAP_SIZE
#define SQLITE_MAX_MMAP_SIZE 0
#endif
/* A commit that has returned stays after a power cut: with the rollback journal, FULL (SQLite's own
 * default) does not sync the directory after the journal is removed, and the last transaction can
 * roll back at the next start; EXTRA does. A program may go back with "PRAGMA synchronous=FULL". */
#ifndef SQLITE_DEFAULT_SYNCHRONOUS    /* a C module that includes this file may have its own */
#define SQLITE_DEFAULT_SYNCHRONOUS 3
#endif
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
