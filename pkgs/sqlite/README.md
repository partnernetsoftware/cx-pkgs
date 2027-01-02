# sqlite

SQLite3 modules for cx:

- `sqlite.amalg` (`pkgs/sqlite/amalg.cx`): statically compiled SQLite from the vendored
  amalgamation (`pkgs/sqlite/amalg/sqlite3.c`), no system library required. Needs cx >= 0.5.164.
- `sqlite.db` (`pkgs/sqlite/db.cx`): same `sq_*` API over the host's `libsqlite3` / `winsqlite3.dll`
  loaded at run time through `sys.ffi`. Use `sqlite.amalg` or `sqlite.db` in one program, not both.

## Build command lines

`sqlite.amalg` imports the C module `sqlite.amalg.sqlite_c` (`pkgs/sqlite/amalg/sqlite_c.c`)
automatically. `pkgs/sqlite/amalg/sqlite-cx.c` stays as an empty file with one comment only, for
the released backend-split tool and old `cx` command lines: old `cx` command lines keep building
with one copy of SQLite, and nobody can link two copies.

cx program using `sqlite.amalg` or `sqlite.amalg.sqlite_c` (cx >= 0.5.164):

```sh
# new:
cx build app.cx -o app
cx run app.cx

# old (still builds with one copy of SQLite; sqlite-cx.c is empty):
cx build app.cx $CX_PKGS/pkgs/sqlite/amalg/sqlite-cx.c -o app
cx run app.cx $CX_PKGS/pkgs/sqlite/amalg/sqlite-cx.c
```

Plain C program calling `sqlite3_*` directly (without `sqlite.amalg` or `sqlite.amalg.sqlite_c`):

A plain C program that lists only `pkgs/sqlite/amalg/sqlite-cx.c` fails at link time with missing
`sqlite3_*` names. List `pkgs/sqlite/amalg/sqlite_c.c` instead:

```sh
cx build prog.c $CX_PKGS/pkgs/sqlite/amalg/sqlite_c.c -o prog
```

C `#include` callers (such as `tests/sqlite/sq_resolver.c`) include `pkgs/sqlite/amalg/sqlite_c.c`.
