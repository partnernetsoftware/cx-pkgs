#pragma cx module sqlc
#pragma cx export sqlite3, sqlite3_stmt, sqlite3_value, sqlite3_context
#pragma cx export sqlite3_open_v2, sqlite3_close_v2, sqlite3_extended_result_codes, sqlite3_extended_errcode, sqlite3_errcode, sqlite3_errmsg, sqlite3_errstr, sqlite3_error_offset
#pragma cx export sqlite3_prepare_v3, sqlite3_finalize, sqlite3_step, sqlite3_reset, sqlite3_clear_bindings, sqlite3_sql, sqlite3_expanded_sql, sqlite3_db_handle
#pragma cx export sqlite3_stmt_readonly, sqlite3_stmt_busy, sqlite3_stmt_status, sqlite3_bind_parameter_count, sqlite3_bind_parameter_name
#pragma cx export sqlite3_bind_null, sqlite3_bind_int64, sqlite3_bind_double, sqlite3_column_count, sqlite3_column_name, sqlite3_column_decltype, sqlite3_column_type, sqlite3_column_value
#pragma cx export sqlite3_value_type, sqlite3_value_int64, sqlite3_value_double, sqlite3_value_bytes, sqlite3_value_text, sqlite3_value_blob
#pragma cx export sqlite3_result_null, sqlite3_result_int64, sqlite3_result_double, sqlite3_result_error, sqlite3_user_data, sqlite3_aggregate_context
#pragma cx export sqlite3_create_function_v2, sqlite3_create_window_function, sqlite3_update_hook, sqlite3_file_control, sqlite3_get_autocommit
#pragma cx export sqlite3_changes64, sqlite3_total_changes64, sqlite3_last_insert_rowid, sqlite3_serialize, sqlite3_deserialize, sqlite3_malloc64, sqlite3_free
#pragma cx export sqlite3_busy_timeout, sqlite3_wal_checkpoint_v2
#pragma cx export sqc_bind_text, sqc_bind_blob, sqc_result_text, sqc_result_blob, sqc_ready, sqc_name
/* SQLite for apps/cxbun as a C module: the amalgamation of pkgs/sqlite with the options that Bun 1.5.0 builds it with
 * (its scripts/build/deps/sqlite.ts), and the few calls that take a macro or a variable list of arguments. */
#define SQLITE_MAX_MMAP_SIZE 0x7fff0000
#define SQLITE_DEFAULT_MEMSTATUS 0
#define SQLITE_ENABLE_COLUMN_METADATA 1
#define SQLITE_MAX_VARIABLE_NUMBER 250000
#define SQLITE_ENABLE_RTREE 1
#define SQLITE_ENABLE_FTS3 1
#define SQLITE_ENABLE_FTS3_PARENTHESIS 1
#define SQLITE_ENABLE_FTS5 1
#define SQLITE_ENABLE_MATH_FUNCTIONS 1
#define SQLITE_ENABLE_UPDATE_DELETE_LIMIT 1
#define SQLITE_UDL_CAPABLE_PARSER 1
#define SQLITE_ENABLE_SESSION 1
#define SQLITE_ENABLE_PREUPDATE_HOOK 1
#define SQLITE_ENABLE_DBSTAT_VTAB 1
#define SQLITE_ENABLE_GEOPOLY 1
#define SQLITE_ENABLE_RBU 1
#define SQLITE_ENABLE_PERCENTILE 1
#define SQLITE_DEFAULT_SYNCHRONOUS 2    /* FULL, as SQLite itself has it */
/* From here on what cx needs, as in pkgs/sqlite/amalg/sqlite_c.c.  That module itself cannot be used: it has the options
 * of our own programs (synchronous=EXTRA, no memory-mapped files, no FTS, RTREE or sessions), which Bun's SQLite has not. */
#define SQLITE_THREADSAFE 0
#define SQLITE_OMIT_LOAD_EXTENSION 1
#define SQLITE_DISABLE_INTRINSIC 1
#define HAVE_STDINT_H 1
/* macOS: cx serves no <malloc/malloc.h>, so SQLite uses its portable allocator, not the zone one. */
#define SQLITE_WITHOUT_ZONEMALLOC 1
#if defined(__UNISA__) && !defined(_WIN32)
#include "../../../pkgs/sqlite/amalg/cx-unix.h"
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
#include "../../../pkgs/sqlite/amalg/sqlite3.c"
#ifdef CX_SQLITE_APPLE
#define __APPLE__ 1
#endif

int sqc_bind_text(sqlite3_stmt *st, int i, const char *p, long n) { return sqlite3_bind_text64(st, i, p, (sqlite3_uint64)n, SQLITE_TRANSIENT, SQLITE_UTF8); }
int sqc_bind_blob(sqlite3_stmt *st, int i, const void *p, long n) { return sqlite3_bind_blob64(st, i, p, (sqlite3_uint64)n, SQLITE_TRANSIENT); }
void sqc_result_text(sqlite3_context *c, const char *p, long n) { sqlite3_result_text64(c, p, (sqlite3_uint64)n, SQLITE_TRANSIENT, SQLITE_UTF8); }
void sqc_result_blob(sqlite3_context *c, const void *p, long n) { sqlite3_result_blob64(c, p, (sqlite3_uint64)n, SQLITE_TRANSIENT); }
/* a new connection as Bun sets it: a program cannot write the schema table by hand or spoil the file */
void sqc_ready(sqlite3 *db) { sqlite3_db_config(db, SQLITE_DBCONFIG_DEFENSIVE, 1, (int *)0); }
/* the name of a result code, 0 for one without */
const char *sqc_name(int rc) {
#define E(x) case SQLITE_##x: return "SQLITE_" #x;
    switch (rc) {
    E(ERROR) E(INTERNAL) E(PERM) E(ABORT) E(BUSY) E(LOCKED) E(NOMEM) E(READONLY) E(INTERRUPT) E(IOERR) E(CORRUPT)
    E(NOTFOUND) E(FULL) E(CANTOPEN) E(PROTOCOL) E(EMPTY) E(SCHEMA) E(TOOBIG) E(CONSTRAINT) E(MISMATCH) E(MISUSE) E(NOLFS)
    E(AUTH) E(FORMAT) E(RANGE) E(NOTADB) E(NOTICE) E(WARNING) E(ERROR_MISSING_COLLSEQ) E(ERROR_RETRY) E(ERROR_SNAPSHOT)
    E(IOERR_READ) E(IOERR_SHORT_READ) E(IOERR_WRITE) E(IOERR_FSYNC) E(IOERR_DIR_FSYNC) E(IOERR_TRUNCATE) E(IOERR_FSTAT)
    E(IOERR_UNLOCK) E(IOERR_RDLOCK) E(IOERR_DELETE) E(IOERR_BLOCKED) E(IOERR_NOMEM) E(IOERR_ACCESS)
    E(IOERR_CHECKRESERVEDLOCK) E(IOERR_LOCK) E(IOERR_CLOSE) E(IOERR_DIR_CLOSE) E(IOERR_SHMOPEN) E(IOERR_SHMSIZE)
    E(IOERR_SHMLOCK) E(IOERR_SHMMAP) E(IOERR_SEEK) E(IOERR_DELETE_NOENT) E(IOERR_MMAP) E(IOERR_GETTEMPPATH)
    E(IOERR_CONVPATH) E(IOERR_VNODE) E(IOERR_AUTH) E(IOERR_BEGIN_ATOMIC) E(IOERR_COMMIT_ATOMIC) E(IOERR_ROLLBACK_ATOMIC)
    E(IOERR_DATA) E(IOERR_CORRUPTFS) E(IOERR_IN_PAGE) E(LOCKED_SHAREDCACHE) E(LOCKED_VTAB) E(BUSY_RECOVERY) E(BUSY_SNAPSHOT)
    E(BUSY_TIMEOUT) E(CANTOPEN_NOTEMPDIR) E(CANTOPEN_ISDIR) E(CANTOPEN_FULLPATH) E(CANTOPEN_CONVPATH) E(CANTOPEN_DIRTYWAL)
    E(CANTOPEN_SYMLINK) E(CORRUPT_VTAB) E(CORRUPT_SEQUENCE) E(CORRUPT_INDEX) E(READONLY_RECOVERY) E(READONLY_CANTLOCK)
    E(READONLY_ROLLBACK) E(READONLY_DBMOVED) E(READONLY_CANTINIT) E(READONLY_DIRECTORY) E(ABORT_ROLLBACK)
    E(CONSTRAINT_CHECK) E(CONSTRAINT_COMMITHOOK) E(CONSTRAINT_FOREIGNKEY) E(CONSTRAINT_FUNCTION) E(CONSTRAINT_NOTNULL)
    E(CONSTRAINT_PRIMARYKEY) E(CONSTRAINT_TRIGGER) E(CONSTRAINT_UNIQUE) E(CONSTRAINT_VTAB) E(CONSTRAINT_ROWID)
    E(CONSTRAINT_PINNED) E(CONSTRAINT_DATATYPE) E(NOTICE_RECOVER_WAL) E(NOTICE_RECOVER_ROLLBACK) E(NOTICE_RBU)
    E(WARNING_AUTOINDEX) E(AUTH_USER) E(OK_LOAD_PERMANENTLY) E(OK_SYMLINK)
    }
#undef E
    return 0;
}
