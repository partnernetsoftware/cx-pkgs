# `cxserve`

`cxserve` is a static-file HTTP/1.1 server written in pure `cx`, with optional TLS 1.3.
It targets Linux x86_64; on other systems it exits with code 2 and a message.

```
cx apps/cxserve/cxserve.cx -o cxserve
./cxserve [DIR] [-l HOST:PORT] [--follow-symlinks] [--port-file PATH]
          [--idle-timeout MS] [--header-timeout MS] [--max-requests N] [--max-conns N]
          [--tls CERT KEY]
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
| TLS | `--tls CERT KEY` serves HTTPS on the listen address: TLS 1.3 only, `TLS_AES_128_GCM_SHA256` or `TLS_CHACHA20_POLY1305_SHA256`, X25519; `CERT` is a PEM chain (leaf first), `KEY` a PEM P-256 (PKCS#8 or SEC1) or Ed25519 (PKCS#8) key. A failed handshake closes the connection and logs `WARN tls_handshake_failed` |
| Logging | One access line per request on stderr: `INFO access method=... path=... status=... bytes=... ms=...` (`bytes` counts body bytes) |
| Shutdown | `SIGINT`/`SIGTERM` stop accepting, close idle connections, finish in-flight responses (at most 5 s) and exit 0 |

## Security limits

- Request paths are percent-decoded and normalized. `..` segments (also as `%2e%2e`),
  encoded `/` or `\`, NUL and other control bytes, and malformed `%` escapes answer `400`.
  Absolute-form request targets answer `400`.
- Files are opened from a directory descriptor of `DIR` taken at startup, one component at
  a time with `openat` and `O_NOFOLLOW`. A symlink met on the way is read with
  `readlinkat` and its target walked the same way; a target that leaves `DIR` (through
  `..` or an absolute path outside it) answers `404`. A component swapped for a symlink
  while a request is resolved makes that open fail instead of being followed. Symlinks
  that stay inside `DIR` are served (at most 40 per path).
- `--follow-symlinks` serves every symlink target; it resolves the path first and then
  opens it, without the guarantee above (`..` in the request is still refused).
- The request line is capped at 4096 bytes (`414`); the header block at 8192 bytes and 128
  fields (`431`).
- A request head that is not complete within `--header-timeout` (default 10000 ms) answers
  `408` and closes, so a slow sender cannot hold a connection; with `--tls` the handshake
  counts toward the same limit. A connection with no request in progress closes after
  `--idle-timeout` (default 15000 ms), as does a response that makes no write progress
  for that long.
- At most `--max-conns` connections (1..63, default 63) are served at once; more answer `503`.
  When `accept` fails for lack of descriptors, the listener is left out of the poll set for
  100 ms (`WARN accept_paused`) instead of waking the loop continuously.
- Request bodies are never read; a request that carries one gets its response and the
  connection closes.

## Design

One thread runs a readiness loop on `proxy.evloop` with non-blocking sockets. Request
heads are parsed by `net.httpd` (`hs_parse_request`), which also enforces the header byte
and field caps and HTTP/1.1 framing rules. Files are streamed in 64 KiB `pread` chunks;
with `--tls`, `proxy.tlsserver` decrypts input into the request buffer and responses are
sealed one record (16 KiB) at a time.

## Not supported

Reverse proxy, uploads, authentication, compression, HTTP/2, Windows and macOS.

## Verification

```
cx apps/cxserve/tests/check-cxserve.cx --
```

The check builds the binary, serves a scratch tree on `127.0.0.1:0`, and exercises every
behavior above over loopback sockets, including byte-exact 1 MiB and `Range` bodies over
plain HTTP and TLS (against a CA generated at run time), a directory swapped for an
escaping symlink while requests run, and the accept pause under `ulimit -n 16`. It prints
`CHECK_CXSERVE failed=N passed=M`. The default-address case is reported as `SKIP` when
port 8080 is already in use.
