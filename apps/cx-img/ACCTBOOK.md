# acctbook as a container image: what it would need

Status 2026-12-23: a note, nothing built; acctbook (bk8c) is not changed. Facts about acctbook come
from the project notes (built `--via-tape`, SQLite amalgamation linked in, HTTP through `net.httpd`,
inline serve mode on Windows); check each against the app before relying on it.

## What fits the image as is

- One static program: `cx build --via-tape -b lnx/x86_64 app.cx pkgs/sqlite/amalg/sqlite-cx.c`
  gives an ELF with SQLite inside, no `libsqlite`, no loader. `cx-img` accepts it if it has no
  `PT_INTERP` (checked at build time). Image content: that ELF, plus `--ca-bundle` if it calls out
  over TLS, plus `--tmp` if SQLite needs a temp directory (see below).
- Listen address from `PORT`, SIGTERM handling via `hs_serve`, as in the sample.

## What must not be in the image

The SQLite database file. The container disk is reset on sleep and restart, there is no persistent
volume, and the platform's object-store mount is not a place for a SQLite file (locking and
partial writes). Whatever file path acctbook writes today would silently lose data on the first
restart, so the image must never come up with an empty database that looks valid.

## Ways to keep the data outside (decision needed from the owner, not taken here)

1. **Keep acctbook where it is**, with the file on its own server; a container (or a Worker) in
   front only forwards over a tunnel. Nothing changes in acctbook; no image needed for the data
   path.
2. **Database behind HTTP**: the container holds no state; every read and write goes to D1 or to a
   Durable Object with SQLite through a small Worker API. Needs acctbook's storage layer to speak
   that API (an interface seam in acctbook, not a rewrite of SQL), and outbound HTTPS from the
   container (`--ca-bundle`) or a binding.
3. **Local database restored and replicated**: the container pulls a snapshot from object storage
   at start and ships WAL segments or periodic backups back on a timer and on SIGTERM; durability
   is as good as the last shipped segment, so it needs a single writer and a lease. Most work, and
   the weakest guarantee for accounting data.

Recommendation: 1 now, 2 if acctbook is to run on the platform, 3 not for accounting.

## Smaller needs whichever way

- Config only through environment variables (port, upstream URL, token names), no files baked in;
  secrets arrive from the platform, never from the image.
- A `/healthz` that checks the database connection (the sample's is static).
- Run as a non-root numeric user (`--user 65534:65534`), no writes outside `/tmp`.
- Time zone: store and compute in UTC; add zoneinfo files only if local time is formatted.
- Windows-only code paths (inline httpd was needed there) are irrelevant to the Linux image.
