# Third-Party Notices

cx-pkgs is licensed under MIT OR Apache-2.0 (see LICENSE-MIT and LICENSE-APACHE).

This repository contains one third-party source file, the SQLite amalgamation
(below). The other items are acknowledged.

## DEFLATE decoder

`pkgs/textx/inflate.cx` is an independent DEFLATE (RFC 1951) and gzip (RFC 1952)
decoder written in the style of puff by Mark Adler (zlib distribution,
contrib/puff). The length and distance tables are those of RFC 1951.

## TLS 1.3 test vectors

`pkgs/crypto/fixtures/tls/rfc-*.bin` reproduce the example handshake of
RFC 8448 section 3 (IETF Trust).

## SQLite

`pkgs/sqlite/amalg/sqlite3.c` is the SQLite 3.54.1 amalgamation, unmodified. SQLite
is in the public domain (https://sqlite.org/copyright.html). Its SHA-256 and origin
are in `pkgs/sqlite/amalg/MANIFEST.tsv`. `pkgs/sqlite/amalg/sqlite_c.c` (the cx module and its
cx configuration), `pkgs/sqlite/amalg/sqlite-cx.c` (empty stub kept for the released tool and
old cx command lines), `cx-unix.h` and `windows.h` (what SQLite's own POSIX and Windows file
layers need from cx) are ours.

## Bun and node-semver (`apps/cxbun`)

`apps/cxbun` is a rewrite in cx of parts of Bun (MIT), and its test vectors are taken from Bun's
tests, parts of which come from node-semver (ISC) and, for glob, from micromatch, glob-match,
globlin and fast-glob (MIT), as is part of Bun's glob matcher itself, and for node:path from Node.js (MIT), which Bun's path code follows. No upstream source file is included. The
notices are in `apps/cxbun/NOTICE.md`; the upstream commit and paths are in `apps/cxbun/upstream.tsv`.

One test data file there is not under this repository's licence:
`apps/cxbun/tests/vectors/md-spec.vectors.tsv` holds the examples of the CommonMark Spec 0.31.2
(John MacFarlane) and of the GitHub Flavored Markdown Spec 0.29, as Bun's tests carry them, and
is under CC-BY-SA 4.0 like the two specifications. Bun's Markdown code, which `apps/cxbun/bun/md.cx`
follows, is a port of MD4C (MIT, Martin Mitáš).

Seven source files there are not under this repository's licences either:
`apps/cxbun/bun/color.cx`, `colortab.cx`, `csstok.cx`, `cssel.cx`, `csstl.cx`, `cssrule.cx`, `cssprop.cx`, `csscalc.cx`, `cssmq.cx`, `csssup.cx`, `cssbox.cx`, `cssfont.cx`, `cssxform.cx`, `csstrans.cx`, `cssbg.cx`, `cssborder.cx`, `cssflex.cx`, `cssalign.cx`, `cssmisc.cx` and `cssshadow.cx` follow Bun's CSS code, which is a
port of Lightning CSS (Devon Govett and the Parcel contributors) with the tokenizer of
rust-cssparser and the selector code of the selectors crate (the Servo project), and are under the
Mozilla Public License 2.0 like those. `apps/cxbun/tests/vectors/css.vectors.tsv`, the tests of
Lightning CSS as Bun's test file has them, is under the MPL 2.0 too.

## Libraries loaded at run time

`sqlite.db` (`pkgs/sqlite/db.cx`) calls the host's libsqlite3 at run time. No
SQLite binary is included.

## Interface facts

System call numbers, socket constants and loader flags in `std/sys` and
`pkgs/sysx` describe the Linux, XNU and Windows platform interfaces.

## POSIX ustar tar (`ports/tar`)

`ports/tar/tar.cx` is a clean-room implementation of POSIX.1-1988 ustar
(`-c`/`-x`/`-t`/`-f`/`-C`/`-v`) licensed under MIT OR Apache-2.0. No GPL or
third-party tar source code is used.
