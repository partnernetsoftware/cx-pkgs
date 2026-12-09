# sqlite3

Read-only SQLite 3 database file reader and single-table query tool. This is a
native engine port (B-tree and record decoding), not an FFI wrapper.

```
sqlite3 FILE ".tables"
sqlite3 FILE "SELECT <col,...|*> FROM <table>"
```

Slice 1 supports:

- the 100-byte header: magic, page size (512..65536), read/write format
  version, reserved space, page count;
- page reads bounded by the declared page count;
- table B-trees: leaf (0x0D) and interior (0x05) pages, varint decoding, the
  record serial types NULL, INTEGER (1..6, 8, 9), REAL (7), TEXT and BLOB;
- `sqlite_master` on page 1 to list tables (`.tables`, sorted) and to find a
  table root page and its column names;
- `SELECT cols|* FROM table` for a single table, no WHERE, ORDER BY, JOIN or
  alias; output is the SQLite CLI default `|`-separated row text.

Limits (exit 2 when crossed): database file 16 MiB, page size 512..65536,
65536 rows per table, one field 1 MiB.

Not supported in slice 1 (rejected by name or out of grammar):

- overflow pages are rejected with "overflow page is unsupported"; records must
  fit on their leaf page;
- index B-trees (0x02/0x0A), WITHOUT ROWID tables, views/inner joins;
- WAL journal replay (read version 2 headers are accepted, but a database whose
  latest page changes live only in a `-wal` file reads stale data);
- multi-byte text encodings other than UTF-8 pass through as raw bytes;
- REAL affinity on INTEGER-stored integral reals is not re-applied, so a stored
  integer in a REAL column prints as an integer.

The parser rejects unknown file format versions, bad page sizes, truncated
files and malformed records with exit 2.

## Build and check

```sh
cx -b lnx/x86_64 ports/sqlite3/sqlite3.cx -o /tmp/sqlite3
cx -b lnx/x86_64 ports/sqlite3/tests/check-sqlite3.cx -o /tmp/check-sqlite3
/tmp/check-sqlite3 /tmp/sqlite3
```

The check embeds a 1536-byte page-size-512 fixture, so it runs on every native
target without a host `sqlite3` binary; the last line is
`CHECK_SQLITE3 passed=N failed=0`. The native matrix registration is
`tools/ports.tsv` and `.github/workflows/ports-native.yml`.

Code and fixture are written independently; no upstream source was copied.
License declaration pending review.
