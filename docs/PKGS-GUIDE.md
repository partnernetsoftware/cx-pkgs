# Small packages: what to import and what to watch for

Companion to [AGENT-GUIDE.md](AGENT-GUIDE.md). Section 5 there says how to find an API; this page
covers the general-purpose packages that have no page of their own: which module answers which
need, the rules its signatures do not show, and one tested call sequence each. It describes the
current state (cx.com v0.5.156, Linux x86_64, default and Tape backends; the examples also build
for all six targets). When a fact changes, edit this page in place.

The full contract of a module is the comment at the top of its source file, which the API
reference publishes. This page does not repeat it. Every example named below is a `*_test.cx`
file in [`skills/write-cx/examples/pkgs/`](../skills/write-cx/examples/pkgs/) and runs in CI with
`cx test skills/write-cx/examples`, so copy from there.

| Need | Import | Prefix | Example |
|---|---|---|---|
| parse a tool's command line | `argx.args` | `ax_` | `argx_test.cx` |
| read or write tar in memory | `archive.tar` | `tar_` | `tar_test.cx` |
| path text (join, normalize, containment) | `path.path` | `pt_` | `path_test.cx` |
| TSV rows, tables, three-way merge | `tsvx.read`, `tsvx.table`, `tsvx.merge3` | `tv_`, `tt_`, `tsm_` | `tsv_test.cx` |
| URLs and query strings | `url.url` | `url_` | `url_test.cx` |
| `cx.toml` text, versions, build order | `toml.toml`, `toml.semver`, `pm.pm` | `toml_`, `semver_`, `pm_` | `toml_pm_test.cx` |
| structured log lines | `log.log` | `log_` | `log_test.cx` |
| buffered readers and writers | `stream.rw` | `xs_` | `stream_rw_test.cx` |
| HTTP/1.1 server | `net.httpd` | `hs_` | `httpd_test.cx` |
| WebSocket | `net.ws`, `net.wsframe` | `ws_`, `wsf_` | |
| SQLite inside the program | `sqlite.amalg` | `sq_` | section below |
| bit readers (DEFLATE, zstd order) | `bits.bits` | `bits_` | `small_test.cx` |
| colour, tables, progress bar | `cli.cli` | `cli_` | `small_test.cx` |
| string map, DAG order | `col.map`, `col.graph` | `col_` | `small_test.cx` |
| which CPU instructions exist | `cpu.feat` | `cf_` | `small_test.cx` |
| fast byte search | `scan.bytes` | `scn_` | `small_test.cx` |
| JPEG encoding | `jpeg.jpeg` | `jpg_` | `small_test.cx` |
| public address discovery (STUN) | `stun.stun` | `stun_` | `small_test.cx` |

A project outside this repository needs a `P` row per prefix in its `cxroot.tsv` (AGENT-GUIDE
section 4), for example `P	argx	pkgs/argx`. `stream.rw` needs the longer row
`P	stream.rw	pkgs/stream/rw`, because the prefix `stream` alone belongs to std.

Error models differ; check before testing a result against `-errno`:

| Module | Failure value |
|---|---|
| `archive.tar` | `TAR_ERR_*` (-1 to -6), not errno |
| `sqlite.amalg` | `SQ_E_*` (-2 to -9), not errno |
| `tsvx.merge3` | 0 merged, 1 conflict, 2 schema or resource error |
| `col.map` `col_map_get` / `col_map_del` | 1 found, 0 absent, negative on a bad argument |
| all others on this page | 0 or a length on success, `-errno` on failure |

## argx.args

Describe the command line once as an `ax_opt` table; parsing, range checks and usage text come
from it. A row whose name starts with `-` is an option, any other row is a positional.

- Pass the whole `argc, argv`. The parser skips `argv[0]`; passing `argv + 1` loses the first
  argument.
- `ax_parse` returns 0, `AX_HELP` or `-EINVAL`, and in all three cases leaves a handle to close
  with `ax_close`. It returns `-ENOSPC` (8 parses already open) or `-EFAULT` (bad table) with no
  handle. `ax_why(h)` holds every reason of a refusal.
- `--name=value` works for names that start with `--` only. `-n=3` is an unknown option; write
  `-n 3`. `-nv` and `-n3` need `ax_parse_ex` with `AX_PARSE_SHORT_CLUSTERS`.
- `--help` and `-h` are built in. A table that wants its own `-h` passes `AX_PARSE_NO_SHORT_HELP`.
- `AX_MULTI` on an option makes it repeatable (read with `ax_multi`); on the last positional it
  takes all remaining arguments. `ax_rest` returns every positional, not only the unclaimed ones.
- Strings from `ax_str`, `ax_multi` and `ax_rest` are the caller's `argv` entries.
- `ax_main(tool, spec, argc, argv)` is the usual entry for a tool: it prints usage or the reasons
  and exits, or returns the handle.

## archive.tar

USTAR over caller buffers, no heap. The writer makes regular files and directories; the reader
also returns symlink and hard-link entries.

- `tar_reader_next` returns names and link targets exactly as stored. Before any file system
  call, require `tar_path_safe(e.name) == 1` and refuse or inspect `TAR_TYPE_SYM` and
  `TAR_TYPE_LINK` entries. `ports/tar` shows the pattern.
- `e.data` points into the archive buffer and is 0 for an empty file.
- GNU long-name and pax extended headers are not interpreted: they arrive as entries with their
  own type flag. Skip types the program does not know.
- `tar_writer_finish` writes the two closing blocks; `tar_writer_size` is the archive length.

## path.path

Text only, no file access. Results are lengths or `-errno` (`-34`: destination too small).

- Style 0 is POSIX, 1 is Windows (both separators, drive letters), 2 is the style of the target
  the program was built for. The plain functions (`pt_join`, `pt_normalize`, ...) use style 2, so
  `pt_is_abs("C:\\a", 4)` is 0 in a Linux build. Use the `_as` form when the path's style is
  known and is not the host's.
- `pt_dirname`, `pt_basename`, `pt_ext` and `pt_stem` return a span `(off, len)` of the input,
  not a copy. The extension is from the last dot: `.gz` for `a.tar.gz`.
- `pt_has_prefix(p, n, dir, dn)` is the containment test: it normalizes both sides and compares
  whole components, so `/srv/wwwx` and `/srv/www/../etc` are outside `/srv/www`. A byte-prefix
  compare gets both wrong. It does not resolve symlinks.
- `pt_relative` and `pt_has_prefix` work in 1024-byte scratch and return `-36` beyond that.

## tsvx

One format everywhere: TAB separated, LF lines (a CR before LF is dropped), empty lines and lines
starting with `#` are not rows, no quoting or escaping.

- `tsvx.read` is an iterator over a span and allocates nothing. It uses std's `tx_iter_t`, so
  also import `text.iter`. Offsets from `tv_field` are into the original text.
- `tsvx.table` copies the text once and gives columns by name and rows by index. `tt_get` spans
  are valid until `tt_close`. `tt_index(t, col)` builds a key index and returns `-EEXIST` when a
  key repeats (`tt_dup` then gives the two rows); `tt_find` uses the index, or scans without one.
  `tt_err()` is the text of the last error. `tt_append_row` adds one row to a file in one write
  under a file lock and refuses fields that hold TAB, CR or LF.
- `tsvx.merge3`: the header argument ends in LF, and each of the three inputs starts with
  exactly that header and ends in LF, with no CR. Anything else returns 2. `out` changes only
  when the merge succeeds; on a conflict the second buffer lists each key with its base, ours
  and theirs rows. Release both buffers' `p` with `mm_free`.

## url.url

`url_parse` fills offsets and lengths into the caller's string and copies nothing. An IPv6 host
keeps its brackets. `url_query_get` and the `url_qiter_*` functions take the query span, and the
offsets they return are relative to it. `url_encode` and `url_decode` return the length;
`url_decode_form` also turns `+` into a space. For HTTP and HTTPS addresses prefer
`http.httpurl`, which refuses everything else.

## toml.toml, toml.semver, pm.pm

`toml.toml` reads the subset `cx.toml` uses: `[section]` headers, `key = "string"`, integers,
`true`/`false`, arrays of strings, `#` comments. Inline tables, floats, single-quoted strings,
arrays of numbers and dates return `-EINVAL`. `toml_get_str` gives a span into the source without
a NUL. `semver_match` takes `^`, `~`, `>=`, `<=`, `>`, `<`, `=` and comma-joined lists, each with a
full `X.Y.Z`; `^1.2` and `*` are refused. `pm.pm` needs `pm_resolver_init` first;
`pm_resolver_add_manifest` returns the package's index, and `pm_resolver_resolve` returns the
number of packages with dependencies before their users (`-ELOOP` on a cycle, `-ENOENT` for a
dependency that was not added, `-ERANGE` when the version does not satisfy the requirement).
The command for a workspace is `cx pkg`; this is the library.

## log.log

A record is `log_begin`, `log_kv_str` / `log_kv_int` / `log_kv_bool`, `log_end`. A logger writes
to a caller buffer (`log_init_buf`) or a callback (`log_init_sink`), as JSON lines or text.

- There is no timestamp field: add one with `log_kv_int` when needed.
- A record is at most 4095 bytes. A longer one sets `rec.truncated` and loses its end, closing
  brace and newline included, so test `truncated` where long values are possible.
- A buffer logger stops when the buffer is full and keeps what fitted; `log_end` returns the
  bytes it stored. Empty it with `log_buf_reset`.
- Strings are escaped for `"`, `\`, LF, CR and TAB only. Do not log raw bytes.
- Keep credentials out of log strings. `sec.redact` (`rd_apply`) rewrites `name=value` pairs and
  `Authorization` / `Cookie` lines for text that comes from elsewhere; it is a net, not a guarantee.

## stream.rw

Buffered readers and writers behind int handles (16 of each). `xs_reader_fd` and `xs_writer_fd`
borrow the descriptor, `xs_reader_mem` borrows the bytes, `xs_writer_buf` appends to the
caller's `mg_buf`; only `xs_pipe_pair` owns its descriptors. `xs_read_line` clears the line
buffer first, strips LF or CRLF, and returns `-EMSGSIZE` for a line longer than `max`.
`xs_writer_close` flushes: check its result. `xs_copy` with more input than its limit copies
the limit and returns `-EMSGSIZE`.

## net.httpd

HTTP/1.1 over plain TCP. For TLS put a TLS-terminating proxy in front.

- `hs_config_init` sets loopback, a header limit of 64 KiB, body limits and timeouts. Binding
  any other address needs `cfg.allow_non_loopback = 1` (`-EACCES` otherwise).
- `cfg.serve_mode`: `HS_SERVE_AUTO` forks one worker per connection where the system can fork
  and serves inline elsewhere; `HS_SERVE_INLINE` is one thread on all six targets;
  `HS_SERVE_FORK` returns `-ENOSYS` on Windows. In inline mode the handler runs inside the loop:
  keep it short.
- Run with `hs_serve(srv, handler, ud)`, or one round at a time with `hs_step`. Stop with
  `hs_close(srv, drain_ms)`.
- The handler returns `HS_HANDLED` after `hs_res_send`, or `HS_DEFAULT_404`. Read the request
  with `hs_req_method`, `hs_req_path`, `hs_req_query`, `hs_req_header(req, name, out, cap)` and
  `hs_req_body(req, &buf, &len, cap)`; release that buffer with `mm_free`. Set the status with
  `hs_res_status(res, code, 0)` before sending. Streaming replies use `hs_res_begin_stream`,
  `hs_res_write_chunk`, `hs_res_end_stream`.

## net.ws, net.wsframe

`net.ws` is the blocking API over a connected descriptor: `ws_server_handshake` or
`ws_client_handshake`, then `ws_conn_init(&c, fd, is_server, max_msg)` and
`ws_recv_msg(&c, buf, cap, &op, &len)`, which joins fragments, answers Ping and Close, checks
UTF-8 and enforces masking by role. Send with `ws_send_frame(fd, opcode, data, len, masked)`; a
client passes `masked = 1`. Close with `ws_close`. `ws_recv_frame` and `ws_recv_frame_role`
return raw frames and are for codec tests. `net.wsframe` is the same codec without I/O, for
programs that own their socket loop. `pkgs/net/check-ws.cx` has a complete client and server.

## sqlite.amalg

SQLite compiled into the program. `sqlite.amalg` imports the C engine module `sqlite.amalg.sqlite_c`
(`pkgs/sqlite/amalg/sqlite_c.c`), so `cx` builds need no separate C input on the command line.
`pkgs/sqlite/amalg/sqlite-cx.c` stays as an empty stub so old `cx` command lines keep building with
one copy of SQLite (nobody can get two copies). Plain C programs calling `sqlite3_*` directly list
`pkgs/sqlite/amalg/sqlite_c.c` instead (listing only `sqlite-cx.c` fails at link time with missing
`sqlite3_*` names). Needs cx v0.5.164 or later (cx v0.5.160 cannot resolve `sqlite.amalg.sqlite_c`):

```sh
# cx program using sqlite.amalg (new; old lines listing sqlite-cx.c still build with one SQLite):
cx run app.cx
cx build app.cx -o app

# plain C program calling sqlite3_* directly, without sqlite.amalg (must list sqlite_c.c):
cx build prog.c $CX_PKGS/pkgs/sqlite/amalg/sqlite_c.c -o prog
```

```c
#pragma cx use sqlite.amalg
int main(void) {
    sq_db *db = 0; sq_stmt *st = 0;
    if (sq_open(":memory:", SQ_READWRITE | SQ_CREATE, &db) < 0) return 1;
    sq_prepare(db, "CREATE TABLE t(k TEXT PRIMARY KEY, v INTEGER)", &st);
    sq_run(st); sq_finalize(st);
    sq_prepare(db, "INSERT INTO t VALUES(?1, ?2)", &st);
    sq_bind_text(st, 1, "a", 1); sq_bind_i64(st, 2, 41); sq_run(st); sq_finalize(st);
    sq_prepare(db, "SELECT k, v FROM t ORDER BY k", &st);
    while (sq_step(st) > 0) printf("%s=%ld\n", sq_col_text(st, 0), sq_col_i64(st, 1));   /* a=41 */
    sq_finalize(st); sq_close(db);
    return 0;
}
```

- `sq_step` is positive for a row and 0 when done. `sq_col_text` is valid until the next step;
  `sq_errmsg(db)` until the next call on the connection.
- A `COMMIT` that returns `SQ_E_BUSY` leaves the transaction open: run it again or roll back.
  Set `sq_busy_timeout` when several processes write one file.
- WAL mode works (`PRAGMA journal_mode=WAL`): readers run beside one writer. The processes that
  share a WAL database must be on one machine, not on a network file system. Needs cx v0.5.157 or later.
- A `COMMIT` that has returned survives a power cut: this build's default is `synchronous=EXTRA`.
  SQLite's own default, FULL, may lose the last transaction with a rollback journal (it does not
  sync the directory after the journal is removed). `PRAGMA synchronous=FULL` on a connection
  gives that back for one sync less per commit. With `sqlite.db` the system's library decides:
  run `PRAGMA synchronous=EXTRA` after `sq_open` when a commit must not be lost.
- `sqlite.db` has the same API over the system's libsqlite3 and returns `SQ_E_NOLIB` where there
  is none. Use one of the two in a program, not both.

Both SQLite modules expose these statement APIs.

| Function | SQLite operation and result |
| --- | --- |
| `int sq_col_decltype(sq_stmt *st, int c, const char **out)` | [Declared column type](https://www.sqlite.org/c3ref/column_decltype.html), with a valid zero-based column index for a live statement. Writes NULL for expressions, columns and subquery results without a declared type, and a null statement. |
| `int sq_param_count(sq_stmt *st)` | [Largest parameter index](https://www.sqlite.org/c3ref/bind_parameter_count.html), or 0 for no parameters or a null statement. Numbered parameters can leave gaps. |
| `int sq_param_name(sq_stmt *st, int idx, const char **out)` | [Parameter name](https://www.sqlite.org/c3ref/bind_parameter_name.html) at a one-based index, including its prefix, such as `@name`. Writes NULL for anonymous `?`, an out-of-range index, or a null statement. Match the name to its index to bind it. |
| `int sq_col_f64(sq_stmt *st, int c, double *out)` | Writes a double using SQLite's conversion. For a live statement, pass a valid zero-based column index and obtain a current row from `sq_step` first. Writes 0.0 for SQL NULL or a null statement. |
| `int sq_bind_f64(sq_stmt *st, int idx, double v)` | Binds a double at a one-based parameter index. Returns 0 on success or a negative `SQ_E_*` error, including `SQ_E_ARG` for a null statement or an out-of-range index. |

The three getters with an output parameter return 0 on success or `SQ_E_ARG` if the output
pointer is NULL. They leave the output unchanged on error.

In `sqlite.db`, the original SQLite symbols are required to open the database. The five
operations above resolve their symbols independently. If a symbol is unavailable, its operation
on a live statement returns `SQ_E_NOLIB` (-1). The database and other operations remain usable.

Treat the declared type and parameter name as borrowed UTF-8 strings. Do not free them or use
them after finalization or automatic re-prepare.
SQLite can [automatically reprepare on step](https://www.sqlite.org/c3ref/prepare.html).

A direct `SELECT` of a bound `-0.0` preserves the sign bit. SQLite can store `-0.0` as
`+0.0` in a `REAL` column, so a round trip through a table can lose the sign bit.

## crypto.tls13, http.tlsconn

For a TLS connection use `http.tlsconn` (or `http.httpc` above it). It runs the handshake and
then checks the server's chain with `http.x509chain` against the trust store or the pins.

`crypto.tls13` is the handshake only. It checks that the server holds the key of the certificate
it sent, that the certificate names the host, and that its dates are valid. It does not check who
issued the certificate, so on its own it also connects to a server with a self-signed certificate
for the host. A program that drives `crypto.tls13` itself must pass the chain to
`hc_verify_chain_identity` before it sends or trusts any data, as `http.tlsconn` and
`proxy.tlsclient` do.

## The rest, in one line each

- `bits.bits`: bit 0 is the least significant bit of byte 0. A read takes 0 to 64 bits; a
  refused read (`BITS_EINVAL`, `BITS_ERANGE`) leaves the position unchanged. `bits_fwd_align`
  and `bits_bwd_skip_padding` return the number of bits they dropped.
- `cli.cli`: everything writes into the caller's buffer and returns the length. Measure coloured
  text with `cli_visible_len` before padding. A table has at most 64 columns.
- `col.map`: keys are copied; values are `long`. `col.graph`: `col_graph_topo` returns the node
  count or `-ELOOP`. Both allocate: call `col_map_free` / `col_graph_free`.
- `cpu.feat`: test `cf_mask()` where a fast path would be called and keep the portable code.
  `cf_limit(0)` forces the portable path (tests use it), `cf_limit(-1)` lifts the limit.
  Background: [INSTRUCTION-UNITS.md](INSTRUCTION-UNITS.md).
- `scan.bytes`: offsets or -1; reads nothing outside the span; the same results on the portable
  and the AVX2 path.
- `jpeg.jpeg`: encoder only, baseline 4:4:4, pixels as `0x00RRGGBB`. Size the output with
  `jpg_bound(w, h)`; too small a buffer is `-ENOBUFS`.
- `stun.stun`: Binding only. `stun_binding(fd, &server, &mapped, timeout_ms)` asks a server over
  a UDP socket and ignores answers that do not match its transaction; `stun_serve_once` answers
  one request.

## Packages with their own pages

`pkgs/proxy` (the engine of `px`): [`apps/px/README.md`](../apps/px/README.md). `pkgs/crypto`:
[CRYPTO.md](CRYPTO.md). `pkgs/p2p`: [P2P.md](P2P.md). `pkgs/mail`: [MAIL-SMTP.md](MAIL-SMTP.md).
`pkgs/vm`, `pkgs/win` and `pkgs/ctr` are the machine and container models of `apps/cxemu` and
`apps/cx-ctr`; import them only to build such a tool. Several packages carry a `README.md` next
to their sources (`pkgs/http`, `pkgs/json`, `pkgs/png`, `pkgs/regex`, `pkgs/kv`, `pkgs/ipc`,
`pkgs/proc` and others): look there first.
