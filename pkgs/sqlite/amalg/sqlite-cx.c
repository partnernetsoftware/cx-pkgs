/* sqlite-cx.c -- the SQLite amalgamation (sqlite3.c, verbatim upstream, public domain) configured
 * for cx, plus a portable stdio VFS. One translation unit: compile it with the program, e.g.
 *   cx build --via-tape app.cx $CX_PKGS/pkgs/sqlite/amalg/sqlite-cx.c -o app
 * Configuration: no threads, no extension loading, no WAL, no compiler intrinsics, and
 * SQLITE_OS_OTHER=1 so that the VFS below (not the unix/win32 ones) is the default. */
#define SQLITE_THREADSAFE 0
#define SQLITE_OMIT_LOAD_EXTENSION 1
#define SQLITE_OS_OTHER 1
#define SQLITE_OMIT_WAL 1
#define SQLITE_DISABLE_INTRINSIC 1
#define HAVE_STDINT_H 1
/* macOS: cx serves no <malloc/malloc.h>, so SQLite uses its portable allocator, not the zone one. */
#define SQLITE_WITHOUT_ZONEMALLOC 1
/* macOS: this build uses none of SQLite's Apple paths (the stdio VFS stands in for os_unix, the
   portable allocator for zone malloc), so the amalgamation is read as a plain POSIX unit and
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

/* A portable SQLite VFS over C stdio, for SQLITE_OS_OTHER=1 builds.
 * A database file is locked from open to close: one writer, or any number of readers. The lock comes
 * from the program (sqlite.amalg gives sys.posix's); a program that calls sqlite3_* without setting
 * one must keep each database to one process. SQLite's own lock calls do nothing, and sync is fflush. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#ifdef _WIN32
extern unsigned int GetCurrentProcessId(void); /* kernel32; _getpid is in no DLL that Tape imports from */
#define sf_pid (int)GetCurrentProcessId
#else
extern int getpid(void);
#define sf_pid getpid
#endif

/* LOCK opens and locks PATH and returns a handle, SQLITE_BUSY negated when another holder has it, or
 * another negative value; UNLOCK gives the handle back. */
static int (*sf_lock_file)(const char *path, int write, int create);
static void (*sf_unlock_file)(int handle);

void cx_sqlite_set_lock(int (*lock)(const char *, int, int), void (*unlock)(int)) {
  sf_lock_file = lock;
  sf_unlock_file = unlock;
}

typedef struct {
  sqlite3_file base;
  FILE *fp;
  char *path;
  int del_on_close;
  int locked, lock;
} StdFile;

static int sf_close(sqlite3_file *f) {
  StdFile *s = (StdFile *)f;
  if (s->fp) fclose(s->fp);
  s->fp = 0;
  if (s->locked) sf_unlock_file(s->lock); /* after the last write has left stdio */
  s->locked = 0;
  if (s->del_on_close && s->path) remove(s->path);
  sqlite3_free(s->path);
  s->path = 0;
  return SQLITE_OK;
}

static int sf_size(StdFile *s, sqlite3_int64 *n) {
  if (fseek(s->fp, 0, SEEK_END) != 0) return SQLITE_IOERR_FSTAT;
  long e = ftell(s->fp);
  if (e < 0) return SQLITE_IOERR_FSTAT;
  *n = e;
  return SQLITE_OK;
}

static int sf_read(sqlite3_file *f, void *buf, int amt, sqlite3_int64 off) {
  StdFile *s = (StdFile *)f;
  if (fseek(s->fp, (long)off, SEEK_SET) != 0) return SQLITE_IOERR_READ;
  size_t got = fread(buf, 1, (size_t)amt, s->fp);
  if (got == (size_t)amt) return SQLITE_OK;
  if (ferror(s->fp)) { clearerr(s->fp); return SQLITE_IOERR_READ; }
  memset((char *)buf + got, 0, (size_t)amt - got);
  return SQLITE_IOERR_SHORT_READ;
}

static int sf_write(sqlite3_file *f, const void *buf, int amt, sqlite3_int64 off) {
  StdFile *s = (StdFile *)f;
  sqlite3_int64 n;
  int rc = sf_size(s, &n);
  if (rc) return SQLITE_IOERR_WRITE;
  /* Fill a hole with zeros so the write lands at its offset. */
  while (n < off) {
    static const char zero[512];
    size_t k = off - n > (sqlite3_int64)sizeof zero ? sizeof zero : (size_t)(off - n);
    if (fwrite(zero, 1, k, s->fp) != k) return SQLITE_IOERR_WRITE;
    n += (sqlite3_int64)k;
  }
  if (fseek(s->fp, (long)off, SEEK_SET) != 0) return SQLITE_IOERR_WRITE;
  if (fwrite(buf, 1, (size_t)amt, s->fp) != (size_t)amt) return SQLITE_IOERR_WRITE;
  return SQLITE_OK;
}

/* stdio has no truncate: keep the prefix, reopen the file empty, write it back. */
static int sf_truncate(sqlite3_file *f, sqlite3_int64 size) {
  StdFile *s = (StdFile *)f;
  sqlite3_int64 n;
  if (sf_size(s, &n)) return SQLITE_IOERR_TRUNCATE;
  if (size >= n) return SQLITE_OK;
  char *keep = size ? malloc((size_t)size) : 0;
  if (size && !keep) return SQLITE_NOMEM;
  if (size && (fseek(s->fp, 0, SEEK_SET) || fread(keep, 1, (size_t)size, s->fp) != (size_t)size)) {
    free(keep);
    return SQLITE_IOERR_TRUNCATE;
  }
  fclose(s->fp);
  FILE *fp = fopen(s->path, "w+b");
  s->fp = fp;
  int ok = fp && (!size || fwrite(keep, 1, (size_t)size, fp) == (size_t)size);
  free(keep);
  return ok ? SQLITE_OK : SQLITE_IOERR_TRUNCATE;
}

static int sf_sync(sqlite3_file *f, int flags) {
  (void)flags;
  return fflush(((StdFile *)f)->fp) ? SQLITE_IOERR_FSYNC : SQLITE_OK;
}

static int sf_file_size(sqlite3_file *f, sqlite3_int64 *n) { return sf_size((StdFile *)f, n); }
static int sf_lock(sqlite3_file *f, int level) { (void)f; (void)level; return SQLITE_OK; }
static int sf_check_lock(sqlite3_file *f, int *out) { (void)f; *out = 0; return SQLITE_OK; }
static int sf_control(sqlite3_file *f, int op, void *arg) { (void)f; (void)op; (void)arg; return SQLITE_NOTFOUND; }
static int sf_sector(sqlite3_file *f) { (void)f; return 4096; }
static int sf_device(sqlite3_file *f) { (void)f; return 0; }

static const sqlite3_io_methods sf_methods = {
  1, sf_close, sf_read, sf_write, sf_truncate, sf_sync, sf_file_size,
  sf_lock, sf_lock, sf_check_lock, sf_control, sf_sector, sf_device,
};

static int sv_temp_name(char *out, int n) {
  static unsigned counter;
  return snprintf(out, (size_t)n, "sqlite-tmp-%d-%u-%u", sf_pid(), (unsigned)time(0), ++counter) < n;
}

static int sv_open(sqlite3_vfs *vfs, const char *name, sqlite3_file *f, int flags, int *out) {
  (void)vfs;
  StdFile *s = (StdFile *)f;
  memset(s, 0, sizeof *s);
  char tmp[64];
  if (!name) {
    if (!sv_temp_name(tmp, sizeof tmp)) return SQLITE_CANTOPEN;
    name = tmp;
    s->del_on_close = 1;
  }
  if (flags & SQLITE_OPEN_DELETEONCLOSE) s->del_on_close = 1;
  s->path = sqlite3_mprintf("%s", name);
  if (!s->path) return SQLITE_NOMEM;
  if ((flags & SQLITE_OPEN_MAIN_DB) && sf_lock_file) {
    /* Before fopen: the lock creates a missing file, so "w+b" cannot empty one that another process
     * has just made. */
    s->lock = sf_lock_file(name, (flags & SQLITE_OPEN_READWRITE) != 0, (flags & SQLITE_OPEN_CREATE) != 0);
    if (s->lock < 0) {
      sqlite3_free(s->path);
      s->path = 0;
      return s->lock == -SQLITE_BUSY ? SQLITE_BUSY : SQLITE_CANTOPEN;
    }
    s->locked = 1;
  }
  s->fp = fopen(name, "r+b");
  if (!s->fp && (flags & SQLITE_OPEN_CREATE)) s->fp = fopen(name, "w+b");
  if (!s->fp && (flags & SQLITE_OPEN_READONLY)) s->fp = fopen(name, "rb");
  if (!s->fp) {
    if (s->locked) sf_unlock_file(s->lock);
    s->locked = 0;
    sqlite3_free(s->path);
    s->path = 0;
    return SQLITE_CANTOPEN;
  }
  if (out) *out = flags;
  s->base.pMethods = &sf_methods;
  return SQLITE_OK;
}

static int sv_delete(sqlite3_vfs *vfs, const char *name, int sync) {
  (void)vfs; (void)sync;
  remove(name);
  return SQLITE_OK;
}

static int sv_access(sqlite3_vfs *vfs, const char *name, int what, int *out) {
  (void)vfs; (void)what;
  FILE *fp = fopen(name, "rb");
  *out = fp != 0;
  if (fp) fclose(fp);
  return SQLITE_OK;
}

static int sv_full(sqlite3_vfs *vfs, const char *name, int n, char *out) {
  (void)vfs;
  sqlite3_snprintf(n, out, "%s", name);
  return SQLITE_OK;
}

static int sv_random(sqlite3_vfs *vfs, int n, char *out) {
  (void)vfs;
  unsigned x = (unsigned)time(0) * 2654435761u;
  for (int i = 0; i < n; i++) { x = x * 1103515245u + 12345u; out[i] = (char)(x >> 16); }
  return n;
}

static int sv_sleep(sqlite3_vfs *vfs, int us) { (void)vfs; return us; }

static int sv_time(sqlite3_vfs *vfs, double *out) {
  (void)vfs;
  *out = 2440587.5 + (double)time(0) / 86400.0;
  return SQLITE_OK;
}

static int sv_error(sqlite3_vfs *vfs, int n, char *out) { (void)vfs; (void)n; (void)out; return 0; }

static sqlite3_vfs sv_vfs = {
  1, sizeof(StdFile), 512, 0, "stdio",
  0, sv_open, sv_delete, sv_access, sv_full,
  0, 0, 0, 0, sv_random, sv_sleep, sv_time, sv_error,
};

int sqlite3_os_init(void) { return sqlite3_vfs_register(&sv_vfs, 1); }
int sqlite3_os_end(void) { return SQLITE_OK; }
