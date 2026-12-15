# Source of the age test vectors

This directory holds the age test vectors of the C2SP Community Cryptography Test Vectors
(CCTV). Each upstream file `age/testdata/NAME` is stored here as `NAME.txt`: its bytes in
base64 (RFC 4648, 64-column lines). Storing base64 keeps the repository text-only: some vectors
contain NUL bytes or CRLF on purpose, and binary test fixtures would also count as deleted
lines for the test-shrink gate. `manifest.tsv` lists each upstream file's name, size and
SHA-256. `check-cxvault-cctv.cx` decodes every file and checks it against the manifest before
using it, so the bytes under test are exactly the upstream bytes.

- Upstream: <https://github.com/C2SP/CCTV>, directory `age/testdata`
- Commit: `b88c4b206254ac543df240097e0f1fcc6a664821`
- Taken on: 2026-12-15
- Vectors: 147
- License: the upstream README for these files offers Zero-Clause BSD (0BSD), CC0 1.0, or the
  Unlicense, at the user's choice; they may be copied without attribution. This copy uses them
  under 0BSD:

  > Permission to use, copy, modify, and/or distribute this software for any purpose with or
  > without fee is hereby granted.
  >
  > THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO
  > THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT
  > SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR
  > ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF
  > CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE
  > OR PERFORMANCE OF THIS SOFTWARE.

The vector format is described in the upstream `age/README.md`: a textual header of
`key: value` lines, an empty line, then the age file, possibly zlib-compressed.

`skip.tsv` lists the vectors `check-cxvault-cctv.cx` does not run, each with the missing
feature.

To update:

1. Store each file of the newer upstream commit as `base64 -w 64 NAME > NAME.txt`.
2. Rewrite `manifest.tsv` (name, size, `sha256sum`).
3. Update the commit, the date and the count here, and `CCTV_COUNT` in
   `../check-cxvault-cctv.cx`.
4. Rerun the check.
