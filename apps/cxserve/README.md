# `cxserve`

`cxserve` is a static-file HTTP/1.1 server written in pure `cx`. Milestone 1 targets
Linux x86_64; on other systems it exits with code 2 and a message.

```
cx apps/cxserve/cxserve.cx -o cxserve
./cxserve [DIR] [-l HOST:PORT] [--follow-symlinks] [--port-file PATH]
          [--idle-timeout MS] [--header-timeout MS] [--max-requests N] [--max-conns N]
```

`DIR` defaults to `.`. The default listen address is `127.0.0.1:8080` (loopback);
a non-loopback address must be given explicitly with `-l`, for example `-l 0.0.0.0:8080`
or `-l [::]:8080`. `-l :PORT` binds `127.0.0.1`.

## Behavior

| Area | Behavior |
| --- | --- |
| Methods | `GET` and `HEAD`; every other method answers `405` with `Allow: GET, HEAD` |
| Headers | `Content-Type` by file extension (`application/octet-stream` otherwise), `Content-Length`, `Last-Modified`, `ETag` (size and mtime), `Accept-Ranges: bytes`, `Date` |
| Conditional | `If-None-Match` (weak comparison, lists, `*`) and `If-Modified-Since` answer `304`; `If-None-Match` takes precedence |
| Range | One `bytes=a-b`, `a-` or `-n` range answers `206` with `Content-Range`; an unsatisfiable range answers `416` with `Content-Range: bytes */SIZE`; several ranges or a malformed header answer `200` with the full body; `If-Range` (entity tag or date) |
| Directories | `index.html` when present; otherwise an HTML listing, sorted by name, with names HTML-escaped and links percent-encoded; a directory path without a trailing slash answers `301` to the slash form |
| Connections | HTTP/1.1 keep-alive and pipelining; a connection closes after `--max-requests` requests (default 100); HTTP/1.0 closes unless it asks for keep-alive |
| Logging | One access line per request on stderr: `INFO access method=... path=... status=... bytes=... ms=...` (`bytes` counts body bytes) |
| Shutdown | `SIGINT`/`SIGTERM` stop accepting, close idle connections, finish in-flight responses (at most 5 s) and exit 0 |

## Security limits

- Request paths are percent-decoded and normalized. `..` segments (also as `%2e%2e`),
  encoded `/` or `\`, NUL and other control bytes, and malformed `%` escapes answer `400`.
  Absolute-form request targets answer `400`.
- A path whose resolved target leaves `DIR` through a symlink answers `404`. Symlinks
  that stay inside `DIR` are served. `--follow-symlinks` serves every symlink target
  (`..` is still refused).
- The request line is capped at 4096 bytes (`414`); the header block at 8192 bytes and 128
  fields (`431`).
- A request head that is not complete within `--header-timeout` (default 10000 ms) answers
  `408` and closes, so a slow sender cannot hold a connection. A connection with no request
  in progress closes after `--idle-timeout` (default 15000 ms), as does a response that
  makes no write progress for that long.
- At most `--max-conns` connections (1..63, default 63) are served at once; more answer `503`.
- Request bodies are never read; a request that carries one gets its response and the
  connection closes.

## Design

One thread runs a readiness loop on `proxy.evloop` with non-blocking sockets. Request
heads are parsed by `net.httpd` (`hs_parse_request`), which also enforces the header byte
and field caps and HTTP/1.1 framing rules. Files are streamed in 64 KiB `pread` chunks.

## Known limitations

- Symlink containment is checked on the resolved path before the file is opened. A user
  with write access inside `DIR` can race a path component swap between the check and the
  open and reach a file outside `DIR`. Opening component by component with `openat` and
  `O_NOFOLLOW` is planned for milestone 2.
- When `accept` fails with `EMFILE`, the loop keeps polling the listener without backing
  off. With the 63-connection cap far below the descriptor limit this is not reachable in
  practice; a backoff is planned for milestone 2.

## Not in milestone 1

TLS (`--tls` is refused), reverse proxy, uploads, authentication, compression, Windows and
macOS.

## Verification

```
cx apps/cxserve/tests/check-cxserve.cx --
```

The check builds the binary, serves a scratch tree on `127.0.0.1:0`, and exercises every
behavior above over loopback sockets, including a byte-exact 1 MiB body and byte-exact
`Range` bodies. It prints `CHECK_CXSERVE failed=N passed=M`. The default-address case is
reported as `SKIP` when port 8080 is already in use.
