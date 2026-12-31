#pragma cx module sq_resolver
#pragma cx export sq_test_dlopen, sq_test_dlsym, sq_test_dlclose, sq_test_hide, sq_test_refs
#include "../../pkgs/sqlite/amalg/sqlite-cx.c"

/* Test-only loader over the vendored SQLite. */
static const char *sq_test_hidden;
static int sq_test_ref_count;

void sq_test_hide(const char *name) {
    sq_test_hidden = name;
}

int sq_test_refs(void) {
    return sq_test_ref_count;
}

void *sq_test_dlopen(const char *path, int mode) {
    (void)path;
    (void)mode;
    sq_test_ref_count++;
    return &sq_test_ref_count;
}

int sq_test_dlclose(void *handle) {
    if (handle != &sq_test_ref_count || sq_test_ref_count <= 0) return -1;
    sq_test_ref_count--;
    return 0;
}

void *sq_test_dlsym(void *handle, const char *name) {
    if (handle != &sq_test_ref_count || sq_test_ref_count <= 0) return 0;
    if (sq_test_hidden && strcmp(name, sq_test_hidden) == 0) return 0;
#define RESOLVE(sym) if (strcmp(name, #sym) == 0) return (void *)sym
    RESOLVE(sqlite3_open_v2);
    RESOLVE(sqlite3_close_v2);
    RESOLVE(sqlite3_prepare_v2);
    RESOLVE(sqlite3_step);
    RESOLVE(sqlite3_reset);
    RESOLVE(sqlite3_clear_bindings);
    RESOLVE(sqlite3_finalize);
    RESOLVE(sqlite3_bind_text);
    RESOLVE(sqlite3_bind_int64);
    RESOLVE(sqlite3_bind_null);
    RESOLVE(sqlite3_column_count);
    RESOLVE(sqlite3_column_type);
    RESOLVE(sqlite3_column_int64);
    RESOLVE(sqlite3_column_text);
    RESOLVE(sqlite3_column_bytes);
    RESOLVE(sqlite3_column_name);
    RESOLVE(sqlite3_errmsg);
    RESOLVE(sqlite3_extended_errcode);
    RESOLVE(sqlite3_changes);
    RESOLVE(sqlite3_last_insert_rowid);
    RESOLVE(sqlite3_libversion);
    RESOLVE(sqlite3_column_decltype);
    RESOLVE(sqlite3_bind_parameter_count);
    RESOLVE(sqlite3_bind_parameter_name);
    RESOLVE(sqlite3_column_double);
    RESOLVE(sqlite3_bind_double);
#undef RESOLVE
    return 0;
}
