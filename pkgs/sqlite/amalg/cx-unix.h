/* cx-unix.h -- what os_unix.c, the POSIX file layer inside sqlite3.c, needs from the C library, for cx.
 * os_unix.c keeps the address of each system call in a table. Tape cannot take the address of a built-in
 * function, so each one has a function of its own here, and the names below stand for those. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/types.h>
#include <sys/stat.h>
#include <fcntl.h>
#include <unistd.h>
#include <errno.h>
#include <time.h>
#include <sys/time.h>
#include <stdarg.h>
#include <sys/mman.h>
#ifdef __linux__
static int cxu_sys(long r) {
  if (r >= 0) return 0;
  errno = (int)-r;
  return -1;
}
#ifdef __aarch64__
#define CXU_FCHMOD 52
#define CXU_FCHOWN 55
#define CXU_MMAP 222
#define CXU_MUNMAP 215
#define CXU_MPROTECT 226
#else
#define CXU_FCHMOD 91
#define CXU_FCHOWN 93
#define CXU_MMAP 9
#define CXU_MUNMAP 11
#define CXU_MPROTECT 10
#endif
static int cxu_fchmod(int fd, mode_t m) { return cxu_sys(__syscall6(CXU_FCHMOD, fd, m, 0, 0, 0, 0)); }
static int cxu_fchown(int fd, uid_t u, gid_t g) { return cxu_sys(__syscall6(CXU_FCHOWN, fd, u, g, 0, 0, 0)); }
static void *cxu_mmap(void *a, size_t n, int prot, int flags, int fd, off_t o) {
  long r = __syscall6(CXU_MMAP, a, n, prot, flags, fd, o);
  if (r < 0 && r > -4096) { errno = (int)-r; return (void *)-1; }
  return (void *)r;
}
static int cxu_munmap(void *a, size_t n) { return cxu_sys(__syscall6(CXU_MUNMAP, a, n, 0, 0, 0, 0)); }
#else
#pragma cx import "libSystem" mmap
#pragma cx import "libSystem" munmap
extern void *mmap(void *a, unsigned long n, int prot, int flags, int fd, long o);
extern int munmap(void *a, unsigned long n);
static void *cxu_mmap(void *a, size_t n, int prot, int flags, int fd, off_t o) { return mmap(a, n, prot, flags, fd, o); }
static int cxu_munmap(void *a, size_t n) { return munmap(a, n); }
#pragma cx import "libSystem" fchmod
#pragma cx import "libSystem" fchown
extern int fchmod(int fd, int m);
extern int fchown(int fd, int u, int g);
static int cxu_fchmod(int fd, mode_t m) { return fchmod(fd, (int)m); }
static int cxu_fchown(int fd, uid_t u, gid_t g) { return fchown(fd, (int)u, (int)g); }
/* without the name os_unix.c would take PRAGMA fullfsync and sync no further than fsync does */
#ifndef F_FULLFSYNC
#define F_FULLFSYNC 51
#endif
#endif
static int cxu_gettimeofday(struct timeval *t, void *zone) {
  struct timespec s;
  if (clock_gettime(CLOCK_REALTIME, &s)) return -1;
  t->tv_sec = s.tv_sec;
  t->tv_usec = s.tv_nsec / 1000;
  return 0;
}
#define gettimeofday cxu_gettimeofday
static int cxu_close(int fd) { return close(fd); }
static int cxu_access(const char *p, int m) { return access(p, m); }
static char *cxu_getcwd(char *b, size_t n) { return getcwd(b, n); }
/* "stat" is also the name of the structure, so that gets a twin */
struct cxu_stat { unsigned long st_dev, st_ino; unsigned int st_mode, st_nlink, st_uid, st_gid; long st_size, cxu_mtime; long st_blksize, st_blocks; };
static int cxu_copy(int rc, struct stat *s, struct cxu_stat *o) {
  if (rc) return rc;
  o->st_dev = (unsigned long)s->st_dev; o->st_ino = (unsigned long)s->st_ino; o->st_mode = s->st_mode; o->st_nlink = (unsigned int)s->st_nlink;
  o->st_uid = s->st_uid; o->st_gid = s->st_gid; o->st_size = s->st_size; o->cxu_mtime = s->st_mtime; o->st_blksize = s->st_blksize; o->st_blocks = s->st_blocks;
  return 0;
}
static int cxu_fstat(int fd, struct cxu_stat *o) { struct stat s; return cxu_copy(fstat(fd, &s), &s, o); }
static int cxu_stat(const char *p, struct cxu_stat *o) { struct stat s; return cxu_copy(stat(p, &s), &s, o); }
static int cxu_ftruncate(int fd, off_t n) { return ftruncate(fd, n); }
/* called through a variadic pointer: macOS arm64 passes the third argument elsewhere than a named one */
static int cxu_fcntl(int fd, int op, ...) {
  va_list ap;
  if (op == F_GETFD) return fcntl(fd, op);
  va_start(ap, op);
  if (op == F_SETLK || op == F_GETLK) {
    struct flock *l = va_arg(ap, struct flock *);
    va_end(ap);
    return fcntl(fd, op, l);
  }
  int n = va_arg(ap, int);
  va_end(ap);
  return fcntl(fd, op, n);
}
static long cxu_read(int fd, void *b, size_t n) { return read(fd, b, n); }
static long cxu_write(int fd, const void *b, size_t n) { return write(fd, b, n); }
static int cxu_unlink(const char *p) { return unlink(p); }
static int cxu_mkdir(const char *p, mode_t m) { return mkdir(p, m); }
static int cxu_rmdir(const char *p) { return rmdir(p); }
#ifdef __linux__
static long cxu_pread(int fd, void *b, size_t n, off_t o) { return pread(fd, b, n, o); }
static long cxu_pwrite(int fd, const void *b, size_t n, off_t o) { return pwrite(fd, b, n, o); }
#define pread cxu_pread
#define pwrite cxu_pwrite
#define pread64 cxu_pread
#define pwrite64 cxu_pwrite
#endif
static int cxu_lstat(const char *p, struct cxu_stat *o) { struct stat s; return cxu_copy(lstat(p, &s), &s, o); }
static long cxu_readlink(const char *p, char *b, size_t n) { return readlink(p, b, n); }
#define fchmod cxu_fchmod
#define mmap cxu_mmap
/* WAL maps its index in 32 KiB regions, and two at a time where pages are 64 KiB. It has to be the system's
 * page size: a process that believes in bigger pages than the others cannot read the index they made. */
#ifdef __linux__
/* mprotect takes only an address that starts a page: in a fresh mapping, the smallest of the three arm64 and
 * x86_64 page sizes it accepts as an offset is the page size. No /proc is needed, and the mapping stays whole
 * until it is unmapped, so no other thread can get memory inside it. -1 if the map fails. */
static int cxu_getpagesize(void) {
  static const int sizes[3] = { 4096, 16384, 65536 };
  static int page;
  if (!page) {
    char *m = cxu_mmap(0, 196608, PROT_NONE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    if (m == (char *)-1) return -1;
    for (int i = 0; i < 3 && !page; i++) {
      /* from an address aligned to 64 KiB inside the mapping, so that only the offset is tried */
      char *at = (char *)(((unsigned long)m + 65535) & ~65535UL);
      if (!__syscall6(CXU_MPROTECT, at + sizes[i], sizes[i], PROT_NONE, 0, 0, 0)) page = sizes[i];
    }
    cxu_munmap(m, 196608);
  }
  return page ? page : -1;
}
#else
#pragma cx import "libSystem" getpagesize
extern int getpagesize(void);
static int cxu_getpagesize(void) { return getpagesize(); }
#endif
#define _BSD_SOURCE 1
#define getpagesize cxu_getpagesize
#define HAVE_MREMAP 0
#define munmap cxu_munmap
#define lstat cxu_lstat
#define readlink cxu_readlink
static uid_t cxu_geteuid(void) { return geteuid(); }
#define fchown cxu_fchown
#define geteuid cxu_geteuid
#define close cxu_close
#define access cxu_access
#define getcwd cxu_getcwd
#define fstat cxu_fstat
#define ftruncate cxu_ftruncate
#define fcntl cxu_fcntl
#define read cxu_read
#define write cxu_write
#define unlink cxu_unlink
#define mkdir cxu_mkdir
#define rmdir cxu_rmdir
#define stat cxu_stat
#undef st_mtime
#define st_mtime cxu_mtime
#ifndef FILENAME_MAX
#define FILENAME_MAX 4096
#endif
/* only the dot-file lock method, which nothing here selects, sets a file time */
static int cxu_utimes(const char *p, void *t) { errno = ENOSYS; return -1; }
#define utimes cxu_utimes
