# sqlite3

Read-only SQLite 3 database file reader and single-table query tool. This is a
native engine port (B-tree and record decoding), not an FFI wrapper.

```
sqlite3 [--wal] [--keep-journal] [--synchronous=off|normal|full|extra] FILE ".tables"
sqlite3 FILE ".indexes TABLE"
sqlite3 FILE "SELECT <col,...|*> FROM <table> [WHERE ...] [ORDER BY ...] [LIMIT n [OFFSET m]]"
sqlite3 FILE "INSERT INTO <table> VALUES (<lit>, ...)"
sqlite3 FILE "DELETE FROM <table> [WHERE col OP literal | col IS [NOT] NULL]"
sqlite3 FILE "UPDATE <table> SET col = <lit> [WHERE col OP literal | col IS [NOT] NULL]"
```

Options precede the file and SQL: `--wal` forces the WAL write path and
`--keep-journal` leaves the rollback journal in place after a successful commit
(for inspection); the environment variables `SQLITE3_WAL=1` and
`SQLITE3_KEEP_JOURNAL=1` remain as fallbacks.

A single trailing semicolon (plus surrounding whitespace) is accepted after every
statement and dot command; statements without one are unchanged.  `rowid` is a
pseudo-column usable in the SELECT list, WHERE, UPDATE ... WHERE and
DELETE ... WHERE; it maps to the record rowid and compares as an integer.

Slice 15 supports:

- the 100-byte header: magic, page size (512..65536), read/write format
  version, reserved space, page count;
- table B-trees: leaf (0x0D) and interior (0x05) pages, varint decoding, the
  record serial types NULL, INTEGER (1..6, 8, 9), REAL (7), TEXT and BLOB;
- index B-trees: leaf (0x0A) and interior (0x02) pages, including the rowid
  field appended to each index record; index entries created by an explicit
  `CREATE INDEX` and implicit indexes from UNIQUE / PRIMARY KEY constraints are
  both listed by `.indexes`;
- `INSERT INTO table VALUES (...)` on a rollback-journal database: values are
  encoded with the same serial types, the cell is appended to the table root
  leaf page when it fits, the cell count and content-area pointer are updated,
  and the file change counter is bumped.  Before any page changes a
  `FILE-journal` (magic 0xd9d505f920a163d7, page count, nonce, sector size, page
  size, original page images) is written and removed after the database write
  succeeds.  When the target right-most leaf has no free space the page is
  split: a full root leaf becomes a table interior page with two new leaves
  (+2 pages), while a full child leaf keeps its lower half, a new page takes the
  upper half, and the parent interior page gains one divider cell (+1 page).  If
  the parent interior page is also full it splits: the upper half of its cells
  moves to a new page and the middle separator is promoted to the grandparent;
  a full root interior page is replaced by two new children and one promoted
  separator, so the tree grows another level.  The tree may therefore have any
  depth, and SELECT still returns rows in rowid order.
  A non-rollback header, a WAL database, a hot journal written by another program, a leaf with a freeblock,
  and a parent interior page without room for the divider are refused instead
  of risking a torn write;
- `DELETE FROM table [WHERE ...]`: matching cells are removed, each changed
  leaf is rebuilt with the surviving cells compacted to the content area, and
  the freeblock chain and fragmented-byte count are reset to zero.  An emptied
  non-root leaf is added to the freelist and its separator cell is dropped from
  the parent interior page (or the right-most child is replaced by the last
  cell's child).  An emptied leaf that would leave the parent interior with no
  cells is retained as an empty leaf instead ("empty leaf retained").  All
  pages are journalled before the change, the change counter is bumped, and the
  journal is removed on success;
- `UPDATE table SET col = literal [WHERE ...]`: matching records are re-encoded
  with the same rowid and all other columns unchanged, then the leaf is rebuilt
  with the surviving cells.  A new cell that is the same size, smaller, or
  larger-but-still-fitting is written in place; if the rebuilt leaf no longer
  fits, the leaf is split (the root leaf becomes an interior page with two new
  children) and the update continues;
- index maintenance on writes: after INSERT, DELETE or UPDATE the affected
  single-column indexes are rebuilt from the current table rows.  Entries are
  sorted by SQLite key order (NULL < numeric < text < blob, rowid tie-break)
  and written as key+rowid index records; an index leaf that overflows is split
  into two leaves with a promoted separator under a new 0x02 root.  An index
  whose root is already interior is rebuilt into freshly appended pages, its
  root page rewritten in place, and only then are the old child pages released
  to the freelist; the index reader also follows the interior page's right-most
  child, so indexed lookups after such a write find the new keys.  An implicit
  UNIQUE / PRIMARY KEY index is rebuilt from its inferred column and a duplicate
  non-NULL key refuses the whole statement with "unique constraint".  Indexes
  whose keys would need overflow pages are left unchanged ("overflow-key index
  not maintained");
- freelist: page 1 header offsets 32/36 hold the first trunk page and the total
  freelist page count; trunk pages hold a next pointer, a 4-byte big-endian leaf
  count and 4-byte page numbers (capacity page size / 4 - 2).  A DELETE collects
  the pages it frees and writes one deterministic trunk at commit, so the count
  always equals the slot count.  INSERT allocates a freelist page before
  appending at EOF, so a freed page is reused without growing the file.  A slot
  whose page number is below 2 or past the file is skipped and the trunk's count
  is compacted, so a stale slot never yields page 1 or an out-of-range page.
  Page 1 is never recorded or returned by the allocator;
- WAL write side for single commits: under `--wal` (or `SQLITE3_WAL=1`) or when
  a non-empty `FILE-wal` is present, a write creates the WAL header (magic 0x377f0682,
  version 3007000, page size, checkpoint sequence, salts, header checksum) if
  absent, or continues the existing salts and rolling checksum, then appends one
  commit frame per page with the database size after commit on the last frame
  only.  The main database file is not written while the WAL commit is in force,
  and the reader sees the new rows through replay.  Checkpointing is out of
  scope: the WAL keeps growing until an external checkpoint;
- read-side WAL replay: when `FILE-wal` exists, its header and frames are
  parsed (magic 0x377f0682/0x377f0683, version, page size, salts, rolling
  checksums), only frames with matching salts up to the last commit frame are
  applied, and the newest frame per page wins; replay builds an in-memory page
  view and never writes the database or WAL file.  A header or frame checksum
  mismatch is rejected with exit 2; a salt mismatch ends replay at that frame;
- overflow page chains for table and index payloads, capped at a 4 MiB payload,
  4096 chain pages and one visit per page (a repeated page is rejected as a
  cycle);
- `sqlite_master` on page 1 to list tables (`.tables`, sorted), list indexes
  (`.indexes TABLE`, sorted), and find table/index root pages and column names;
- `SELECT cols|* FROM table` with an optional
  - `WHERE col OP literal` for `=`, `<>`, `<`, `<=`, `>`, `>=` over integer,
    real and single-quoted text literals, plus `col IS [NOT] NULL`;
  - `ORDER BY col [ASC|DESC]` on one column;
  - `LIMIT n [OFFSET m]`.

Query planning: a single-column explicit index on the WHERE equality column, or
on the ORDER BY column, is walked instead of the table scan; matched index
rowids are then resolved against the table so the output is identical to the
scan path. Implicit (UNIQUE / PRIMARY KEY) indexes have no CREATE INDEX text, so
they are listed but not chosen by the planner; multi-column indexes and
non-equality predicates fall back to the scan. Ordering and comparison follow
SQLite's type order NULL < INTEGER/REAL < TEXT < BLOB. Comparisons use the
literal's own type; column affinity is not applied, so `id = '1'` does not match
an integer column. Output is the SQLite CLI default `|`-separated row text.

Limits (exit 2 when crossed): database file 16 MiB, page size 512..65536,
65536 rows per table (or entries per index), one field 1 MiB, payload 4 MiB.

Not supported in slice 3 (rejected by name or out of grammar):

- WITHOUT ROWID tables, covering/partial/expression indexes, index order or
  collation other than the default;
- joins, aliases, subqueries, GROUP BY, aggregates, expressions in the select
  list or WHERE (only `col OP literal` and `col IS [NOT] NULL`);
- multiple WHERE terms (`AND`/`OR`), ORDER BY on more than one column;
- an append-only index rebuild grows the file by the new leaves even when the
  freelist holds released pages; those released pages are reused by later table
  allocations, not by the next index rebuild;
- checkpointing, WAL truncation and the `-shm` wal-index are not implemented; a
  WAL write appends every page of the database, so the WAL grows by the whole
  database per commit;
- an emptied leaf is reported upward, so deleting every row of a multi-level
  table now collapses the root interior page to an empty leaf and returns every
  freed page to the freelist; host integrity_check passes and the file can grow
  a new row from the freelist afterwards;
- interior-page rebalancing (merging under-full pages), UPDATE that would need
  a page split or a different leaf, secure_delete/zeroing of deleted or updated
  payload bytes, and checkpointing or creating WAL frames (WAL replay is
  read-only);
- DELETE across a multi-level tree can leave leaf pages unreachable and not on
  the freelist when an emptied interior subtree is retained; INSERT and SELECT
  stay correct, but a host integrity check reports unused pages in that case;
- freelist trunk pages are not compacted or validated;
- WAL frames beyond the last commit, and a `-shm` wal-index are not used; a
  WAL that mixes committed frames after a corrupt or salt-mismatched tail is
  read only up to the last clean commit;
- text encodings other than UTF-8 pass through as raw bytes;
- REAL affinity on INTEGER-stored integral reals is not re-applied, so a stored
  integer in a REAL column prints as an integer.

The parser rejects unknown file format versions, bad page sizes, truncated
files, malformed records and overflow cycles with exit 2.

## Durability

A write is reported done only when it is on the disk. `--synchronous` takes SQLite's levels; the default is
`extra`. `off` syncs nothing. `normal` syncs the journal and the database. `full` also syncs the journal header
before the page count, the directory after the database is renamed into place, and the WAL at commit; in
rollback mode a power cut may still undo the last commit, as in SQLite. `extra` also syncs the directory after
the journal is removed. On macOS the sync is `F_FULLFSYNC`. A sync that fails fails the command.

A journal left by a command of this program that did not finish is rolled back by the next command. So a
journal kept with `--keep-journal` is rolled back too. A journal of another program is still refused. A journal
with a page number out of place is refused and both files are kept (SQLite applies such a record). A record with a
bad checksum, or a missing one, ends the rollback there, as in SQLite. As in
SQLite, a WAL frame with a bad checksum ends the log.

## Build and check

```sh
cx -b lnx/x86_64 ports/sqlite3/sqlite3.cx -o /tmp/sqlite3
cx -b lnx/x86_64 ports/sqlite3/tests/check-sqlite3.cx -o /tmp/check-sqlite3
/tmp/check-sqlite3 /tmp/sqlite3
```

The check embeds the earlier four fixtures (a small table database, an overflow
database, a self-cyclic overflow database, and an indexed database), six WAL
scenarios (no WAL, a single committed frame, two frames for the same page, an
uncommitted tail frame, a frame salt mismatch, and a bad frame checksum), and a
page-filling fixture used to force a root-leaf split and a child-leaf split.
Insert cases inspect the rollback journal's presence and removal, its size
during a split, and the hot-journal refusal.  Delete cases cover one row,
several rows, a text predicate, deleting every row and reinserting, journal
presence during a delete, and freeing a middle leaf then reusing its page for a
later INSERT without growing the file.  Update cases cover a same-width integer,
a text shrink, a text grow that still fits, a text predicate, a no-match, and
trailing-semicolon acceptance for SELECT, INSERT, UPDATE, DELETE and `.tables`.
Three-level cases build a tree with 80 leaf splits, check the full readback
order, verify the root's rightmost child is another interior page, inspect the
journal during a deepening insert, and mix a delete and an insert across
levels.  Index cases cover an indexed INSERT, DELETE and UPDATE with lookup
through the index, a refused UNIQUE duplicate, a table-scan readback, the
journal during an indexed insert, and an explicit index driven to a leaf split
whose early key is still found through the new 0x02 root.  Slice-11 cases add an
UPDATE that grows a row past its leaf (split, readback, file grows two pages), a
middle-leaf delete whose freelist count is non-zero and whose freed page a later
INSERT reuses without growing the file, and a mixed INSERT/UPDATE/DELETE on an
indexed table with index and scan lookups agreeing.  Slice-12 cases add rowid in
SELECT, WHERE, UPDATE and DELETE, a page-1 magic check after those writes, and a
freelist walk after a middle-leaf delete that asserts no zero or duplicate page
number.  Slice-13 cases corrupt a freelist slot with page 1 and require the next
INSERT to skip and compact it while keeping the file size and page-1 magic, and
delete every row of a multi-level table, requiring the root to collapse to an
empty leaf and a consistent, duplicate-free freelist.  Slice-14 cases continue
after an index split with an INSERT whose new key must be found through the
index, an old key still found, a non-empty freelist with an intact page-1 magic,
then a DELETE and an UPDATE whose lookups also go through the rebuilt tree.
Slice-15 cases create a WAL header, make one commit frame visible through the
reader, append a second commit that grows the WAL, check the main file is
unchanged and the page-1 magic stays intact, and confirm a non-WAL write still
uses and removes the rollback journal.  `--keep-journal` (or `SQLITE3_KEEP_JOURNAL=1`) leaves the journal after a commit
so a check can observe it; without it the journal is removed. It runs on every native target without
a host `sqlite3` binary; the last line is `CHECK_SQLITE3 passed=N failed=0`.
The native matrix registration is `tools/ports.tsv` and
`.github/workflows/ports-native.yml`.

Code and fixtures are written independently; no upstream source was copied.
License declaration pending review.

## Native matrix

Run 48275453566 at commit a8cbd08 passed on all six targets
(lnx/x86_64, lnx/arm64, osx/x86_64, osx/arm64, win/x86_64, win/arm64):

    PORT_NATIVE target=<target> port=sqlite3 commit=a8cbd08 result=PASS
