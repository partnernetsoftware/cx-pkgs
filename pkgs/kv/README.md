# `pkgs/kv`

`kv.kv` (`#pragma cx use kv.kv`): an embedded key-value store in one file, a copy-on-write
B+ tree written in cx. One write transaction and any number of read transactions at a time in
one process; the file is locked against other processes. File format:
[FORMAT.md](FORMAT.md).

## API

| Call | Result |
| --- | --- |
| `kv_open(path, flags, &db)` | `KV_CREATE` creates a missing file, `KV_RDONLY` opens for reading (shared lock). `KV_E_LOCKED` when another process holds the file, `KV_E_FORMAT` for a file that is not a store, `KV_E_NOFILE` |
| `kv_open_io(path, flags, &io, &db)` | `kv_open` with the `kv_io` below used from the start, file creation included |
| `kv_close(db)` | ends a running write txn (abort) and releases the lock |
| `kv_begin(db, write, &txn)` | a read txn sees the state committed when it began; a second write txn gets `KV_E_BUSY`, a read-only store `KV_E_RDONLY` |
| `kv_get(txn, k, kn, &v, &vn)` | 1 and the value (valid until the next call on the txn), 0 when absent |
| `kv_put(txn, k, kn, v, vn)` | keys 1..1024 bytes, values 0..`KV_VALUE_MAX` (64 MiB) bytes; `KV_E_TOOBIG` past them |
| `kv_del(txn, k, kn)` | 1 deleted, 0 absent |
| `kv_commit(txn)`, `kv_abort(txn)` | both end the txn; a read txn ends with either |
| `kv_cursor_open(txn, &c)` | read txns: `kv_first`, `kv_last`, `kv_seek` (first key >= K), `kv_next`, `kv_prev` return 1 positioned, 0 past an end; `kv_cursor_key`, `kv_cursor_val` give the entry until the next move; `kv_cursor_close` |
| `kv_stat(db, &st)` | txid, pages, free pages, keys, depth, file size |
| `kv_check(db, err, cap)` | walks the committed state: page checksums, cells, key order, separator bounds, leaf depth, key count, overflow chains, and every page accounted for exactly once; `KV_E_CORRUPT` with a message |
| `kv_set_io(db, &io)` | replaces pread, pwrite and sync (`kv_io`), for fault injection; `kv_io_default` fills the defaults |
| `kv_strerror(code)` | message for a `KV_E_*` code |

Errors are negative `KV_E_*` codes: `INVAL`, `IO`, `CORRUPT`, `LOCKED`, `NOMEM`, `TOOBIG`,
`BUSY`, `RDONLY`, `FAILED`, `FORMAT`, `NOFILE`.

## Guarantees and limits

- Crash consistency: a commit writes changed pages to pages no committed state uses, syncs,
  then writes the other meta page and syncs. After a crash at any point the file reopens to the
  last committed state or the one being committed, never a mix. A commit that returns 0 is
  durable once the OS keeps synced data.
- A failed write or sync before the meta page leaves the committed state as it was and the
  handle usable. A failed meta write or sync makes the handle refuse write txns
  (`KV_E_FAILED`): whether the meta page reached the disk is unknown, so only a reopen may
  continue.
- Pages freed by a commit are reused once no read txn and no crash can need them; the file
  grows only for live data plus the pages the open snapshots hold.
- Every page read is checked against its CRC-32C (`KV_E_CORRUPT`).
- No mmap: pages are read and written with pread/pwrite. Decoded pages are cached, 256 pages
  (1 MiB) at most.
- Single process: the lock is `flock` (exclusive for writing, shared for `KV_RDONLY`); it does
  not coordinate threads.
- Windows: kv runs natively on win/x86_64 (`check-kv` and the crash test pass on windows-2025
  in CI). win/arm64 is not supported yet: cx 0.5.127 refuses `sys.io` for that target
  (unresolved `strerror`), so kv does not build there (see Verification). On Windows the lock
  is `LockFileEx` over the whole file. An exclusive lock blocks reads and writes through other
  handles, even in the same process. A shared lock (`KV_RDONLY`) permits other readers but
  blocks writes.
- A new file gets its two meta pages, a sync, then a sync of its directory, so the file name
  survives a power loss; `kv_open` fails when either sync fails (a file system that cannot sync
  directories, `EINVAL`, counts as done). A directory that does not open as a file (`EACCES`: no
  read permission; every directory on Windows) cannot be synced and also counts as done. A
  creation cut short is finished by the next open.
- Cursors run on read txns only.

## Verification

- `cx pkgs/kv/check-kv.cx --`: splits and merges (ascending, descending, shuffled, 1 KiB
  keys), overflow values around every size boundary and the limits, cursor order and seek,
  freelist reuse and bounded file growth over 58 rewrites, reader snapshots kept while 28 later
  commits rewrite and delete, abort, reopen, the lock, a damaged meta page and leaf, a foreign
  file, a store created in a directory that does not open, a model test (3 seeds x 6000
  random operations against a sorted map; `--long`: 50000)
  where every get and every full scan in both directions must match, and fault injection
  (each of the 57 writes and syncs of a commit fails in turn, whole or after half a page).
  `kv_check` runs after every case and commit.
- `cx pkgs/kv/check-kv-crash.cx --`: crash consistency. Each iteration runs random txns in a
  child process that stops at a write or sync chosen by the seed (before, after, or after a
  torn prefix of the page) and is killed there by the parent (`sy_proc_kill`: SIGKILL, on
  Windows TerminateProcess); the parent reopens the file, runs `kv_check`, and
  requires the state of the acknowledged commits or the next one, then one more commit. 500
  iterations by default; `--iterations N --start I --seed S` for more (10000 iterations take
  about 30 s in four parallel parts).
- CI: the Ports native workflow (job `kv-windows`) builds `check-kv` and
  `check-kv-crash --iterations 100` for win/x86_64 on windows-2025 and runs them natively.
  win/arm64 (windows-11-arm) is a known break of cx 0.5.127, which refuses `sys.io` and
  `testx.check` for that target (unresolved `strerror`, `INT_MAX`, `cx_rmtree`); the cell checks
  for exactly that refusal until 0.5.128.
