# xz

`xz -d [--] [FILE|-]`: decompress a single-stream `.xz` file to stdout.

## Scope

- xz container: stream header, block header, LZMA2 compressed data, block
  padding, block check, index, stream footer.
- LZMA2: range coder, literal and match decoding, rep distances, state
  machine, uncompressed chunks, dictionary resets.
- Checks: none (0x00), CRC32 (0x01), CRC64 (0x04), SHA-256 (0x0A).
- Input and output are each bounded at 16 MiB.

## Rejected (exit 2)

- BCJ filters (x86, PowerPC, IA64, ARM, ARM-Thumb, SPARC, ARM64, RISC-V),
  delta filters, and any filter chain other than a single LZMA2 filter.
- Multi-stream input and trailing non-zero data.
- Reserved stream/block flags, reserved check IDs, and any corrupt
  container field (header CRC, block padding, index, stream footer).
- Any failing block check (CRC32/CRC64/SHA-256).

## Build and check

From the repository root:

```sh
cx -b lnx/x86_64 ports/xz/xz.cx -o /tmp/xz
cx -b lnx/x86_64 ports/xz/tests/check-xz.cx -o /tmp/check-xz
/tmp/check-xz /tmp/xz
```

The check embeds its fixtures and runs both the stdin and the file entry
points. `gcc_cx.com` and `clang_cx.com` build the same check:

```sh
CX_ROOT=<unisacc> sh <unisacc>/gcc_cx.com ports/xz/tests/check-xz.cx -o /tmp/check-xz-gcc
```

Code and fixtures are written independently from the xz file format and
LZMA2 specifications; no upstream source is copied. License statement
pending review.
