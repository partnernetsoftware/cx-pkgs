# shape-acct

A consumer-shaped program: the module set of a small bookkeeping web app in one executable
(HTTP server, SQLite, JSON, TLS client, files). It is the shape of the acctbook project, which
found on Windows that these modules did not build together on any backend.

It is a gate, not a tool. Each module has its own test; this program checks that they still
build and run **together**, on every target and on every backend that is in service. When a real
project hits a gap, the fix adds that project's shape here.

    cx build --via-tape apps/shape-acct/shape-acct.cx pkgs/sqlite/amalg/sqlite-cx.c -o shape-acct
    ./shape-acct DIR        # DIR: an existing scratch directory

The last line is `SHAPE_ACCT PASS pass=21 fail=0`. `tests/check-shape-acct.cx` builds and runs it.
SQLite needs `--via-tape`: the default backends refuse sqlite3.c (root `sqlite3-legacy`; they are
frozen, so there is no default-backend check for this program). The rows for macOS and Windows
in `facts/apps-tests-manifest.tsv` are `known-break`, each naming its root (`syscall6-darwin`,
`winbridge`) and the version it expires at; a row goes when its root closes.

Rules and background: company-dev-hub `docs/products/cx-freeze-spec.md`, section 3.2k.
