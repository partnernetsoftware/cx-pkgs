# sqlite3

Read-only SQLite 3 database file reader and single-table query tool. This is a
native engine port (B-tree and record decoding), not an FFI wrapper.

```
sqlite3 FILE ".tables"
sqlite3 FILE "SELECT <col,...|*> FROM <table> [WHERE ...] [ORDER BY ...] [LIMIT n [OFFSET m]]"
```

Slice 2 supports:

- the 100-byte header: magic, page size (512..65536), read/write format
  version, reserved space, page count;
- table B-trees: leaf (0x0D) and interior (0x05) pages, varint decoding, the
  record serial types NULL, INTEGER (1..6, 8, 9), REAL (7), TEXT and BLOB;
- overflow page chains: payloads that do not fit on the leaf are reassembled
  from the overflow pages, capped at a 4 MiB payload, 4096 chain pages and one
  visit per page (a repeated page is rejected as a cycle);
- `sqlite_master` on page 1 to list tables (`.tables`, sorted) and to find a
  table root page and its column names;
- `SELECT cols|* FROM table` with an optional
  - `WHERE col OP literal` for `=`, `<>`, `<`, `<=`, `>`, `>=` over integer,
    real and single-quoted text literals, plus `col IS [NOT] NULL`;
  - `ORDER BY col [ASC|DESC]` on one column;
  - `LIMIT n [OFFSET m]`.

Ordering and comparison follow SQLite's type order NULL < INTEGER/REAL < TEXT
< BLOB. Comparisons use the literal's own type; column affinity is not applied,
so `id = '1'` does not match an integer column. Output is the SQLite CLI default
`|`-separated row text.

Limits (exit 2 when crossed): database file 16 MiB, page size 512..65536,
65536 rows per table, one field 1 MiB, payload 4 MiB.

Not supported in slice 2 (rejected by name or out of grammar):

- index B-trees (0x02/0x0A) and index-assisted scan; WITHOUT ROWID tables;
- joins, aliases, subqueries, GROUP BY, aggregates, expressions in the select
  list or WHERE (only `col OP literal` and `col IS [NOT] NULL`);
- multiple WHERE terms (`AND`/`OR`), ORDER BY on more than one column;
- writes: INSERT/UPDATE/DELETE, page allocation, journals, freelist;
- WAL replay (read version 2 headers are accepted, but a database whose latest
  page changes live only in a `-wal` file reads stale data);
- text encodings other than UTF-8 pass through as raw bytes;
- REAL affinity on INTEGER-stored integral reals is not re-applied, so a stored
  integer in a REAL column prints as an integer.

The parser rejects unknown file format versions, bad page sizes, truncated
files, malformed records and overflow cycles with exit 2.

## Build and check

```sh
cx -b lnx/x86_64 ports/sqlite3/sqlite3.cx -o /tmp/sqlite3
cx -b lnx/x86_64 ports/sqlite3/tests/check-sqlite3.cx -o /tmp/check-sqlite3
/tmp/check-sqlite3 /tmp/sqlite3
```

The check embeds three fixtures: a 1536-byte page-size-512 table database, a
3072-byte database whose single record spans overflow pages, and a 3072-byte
copy whose overflow chain points back at itself. It runs on every native target
without a host `sqlite3` binary; the last line is
`CHECK_SQLITE3 passed=N failed=0`. The native matrix registration is
`tools/ports.tsv` and `.github/workflows/ports-native.yml`.

Code and fixtures are written independently; no upstream source was copied.
License declaration pending review.
