# shape-acct

A consumer-shaped program: the module set of a small bookkeeping web app in one executable
(HTTP server, SQLite, JSON, TLS client, files). It is the shape of the acctbook project, which
found on Windows that these modules did not build together on any backend.

It is a gate, not a tool. Each module has its own test; this program checks that they still
build and run **together**, on every target. When a real
project hits a gap, the fix adds that project's shape here.

    cx build apps/shape-acct/shape-acct.cx -o shape-acct
    ./shape-acct DIR        # DIR: an existing scratch directory

The last line is `SHAPE_ACCT PASS pass=21 fail=0`. `tests/check-shape-acct.cx` builds and runs it.

## SQLite command lines (cx >= 0.5.164)

`sqlite.amalg` imports `sqlite.amalg.sqlite_c` (`pkgs/sqlite/amalg/sqlite_c.c`) automatically.
`pkgs/sqlite/amalg/sqlite-cx.c` is kept as an empty stub so old `cx` command lines and the released
backend-split tool keep building with one copy of SQLite; a plain C program must list `sqlite_c.c`
instead (listing only `sqlite-cx.c` fails at link time with missing `sqlite3_*` names):

- cx program with `sqlite.amalg` (such as `shape-acct`):
  - old (still builds with one SQLite): `cx build apps/shape-acct/shape-acct.cx pkgs/sqlite/amalg/sqlite-cx.c -o shape-acct`
  - new: `cx build apps/shape-acct/shape-acct.cx -o shape-acct`
- plain C program calling `sqlite3_*` directly (without `sqlite.amalg`):
  - list `sqlite_c.c` (not `sqlite-cx.c`): `cx build prog.c pkgs/sqlite/amalg/sqlite_c.c -o prog`

Rules and background: company-dev-hub `docs/products/cx-freeze-spec.md`, section 3.2k.
