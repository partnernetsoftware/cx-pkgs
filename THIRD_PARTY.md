# Third-Party Notices

cx-pkgs is licensed under MIT OR Apache-2.0 (see LICENSE-MIT and LICENSE-APACHE).

This repository contains no third-party source code. The items below are
acknowledged.

## DEFLATE decoder

`pkgs/textx/inflate.cx` is an independent DEFLATE (RFC 1951) and gzip (RFC 1952)
decoder written in the style of puff by Mark Adler (zlib distribution,
contrib/puff). The length and distance tables are those of RFC 1951.

## TLS 1.3 test vectors

`pkgs/crypto/fixtures/tls/rfc-*.bin` reproduce the example handshake of
RFC 8448 section 3 (IETF Trust).

## Libraries loaded at run time

`pkgs/sqlite` calls the host's libsqlite3 through the FFI. No SQLite source or
binary is included.

## Interface facts

System call numbers, socket constants and loader flags in `std/sys` and
`pkgs/sysx` describe the Linux, XNU and Windows platform interfaces.

## POSIX ustar tar (`ports/tar`)

`ports/tar/tar.cx` is a clean-room implementation of POSIX.1-1988 ustar
(`-c`/`-x`/`-t`/`-f`/`-C`/`-v`) licensed under MIT OR Apache-2.0. No GPL or
third-party tar source code is used.
