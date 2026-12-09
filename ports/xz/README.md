# xz

`xz -d [--] [FILE|-]`: decompress `.xz` to stdout.

## Scope

- Concatenated xz streams: each stream is parsed with its own header, blocks,
  index, footer and check. Stream padding of zero bytes in multiples of four
  between or after streams is accepted; trailing non-zero data is rejected.
- xz container per block: block header, LZMA2 compressed data, block padding,
  block check.
- LZMA2: range coder, literal and match decoding, rep distances, state
  machine, uncompressed chunks, dictionary/state/properties resets.
- Decode filter chains: `LZMA2` alone, `x86 BCJ + LZMA2` (filter ID 0x04), and
  `delta + LZMA2` (filter ID 0x03, distance 1..256). Filters are applied in
  reverse after LZMA2.
- Checks: none (0x00), CRC32 (0x01), CRC64 (0x04), SHA-256 (0x0A).
- Input and output are each bounded at 16 MiB.

## Rejected (exit 2)

- Other BCJ filters (PowerPC, IA64, ARM, ARM-Thumb, SPARC, ARM64, RISC-V),
  delta or x86 combined with any further filter, and any chain whose last
  filter is not LZMA2.
- Malformed delta/x86 properties, reserved stream/block flags, reserved check
  IDs, and any corrupt container field (header CRC, block padding, index,
  stream footer).
- Any failing block check (CRC32/CRC64/SHA-256), including in a later stream.

## Build and check

From the repository root:

```sh
cx -b lnx/x86_64 ports/xz/xz.cx -o /tmp/xz
cx -b lnx/x86_64 ports/xz/tests/check-xz.cx -o /tmp/check-xz
/tmp/check-xz /tmp/xz
```

The check embeds its fixtures and covers the stdin and file entry points:
plain/crc64/sha256/none, LZMA2 chunks, x86 BCJ, delta distance 1 and 100,
two concatenated streams, stream padding, and rejection of truncated input,
bad magic, bad arms, a wrong delta distance, trailing garbage and a checksum
failure in the second stream. `gcc_cx.com` and `clang_cx.com` build the same
check:

```sh
CX_ROOT=<unisacc> sh <unisacc>/gcc_cx.com ports/xz/tests/check-xz.cx -o /tmp/check-xz-gcc
```

Code and fixtures are written independently from the xz file format and
LZMA2 specifications; no upstream source is copied. License statement
pending review.
