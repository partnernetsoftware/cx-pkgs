# xz

`xz [options] [--] [FILE|-]`: compress or decompress `.xz` to stdout.

## Options

- `-d`, `--decompress`: decode (default is encode).
- `-0`..`-9`: accepted as no-ops (the encoder runs one fixed greedy search).
- `-c`, `--stdout`: accepted; output always goes to stdout.
- `--x86`: encode with the x86 BCJ pre-filter.
- `--delta[=DIST]`: encode with the delta pre-filter (distance 1..256,
  default 1).
- `-o FILE`: write output to FILE (open with `O_WRONLY|O_CREAT|O_TRUNC`)
  instead of stdout; works
  for both encode and decode. Used by the check so it does not depend on spawn
  file redirection on Windows.
- `--parse=lazy|dp`: select the parser (default lazy; `dp` is experimental).
- `--check=crc32|crc64|sha256|none`: block check type (default CRC32).
- `--`: end of options; the next argument is always a path.

Input and output are each bounded at 16 MiB.

## Decoder scope

- Concatenated xz streams: each stream is parsed with its own header, blocks,
  index, footer and check. Stream padding of zero bytes in multiples of four
  between or after streams is accepted; trailing non-zero data is rejected.
- LZMA2: range coder, literal and match decoding, rep distances, state
  machine, uncompressed chunks, dictionary/state/properties resets.
- Decode filter chains: `LZMA2`, `x86 BCJ + LZMA2` (0x04), `delta + LZMA2`
  (0x03, distance 1..256), applied in reverse after LZMA2.
- Checks: none (0x00), CRC32 (0x01), CRC64 (0x04), SHA-256 (0x0A).

## Encoder scope

- A single stream written with the standard container: stream header, one
  block (12-byte block header, CRC32), LZMA2 data, block padding, block check,
  index, stream footer with backward size and CRC32.
- Real LZMA2 compression: a range encoder with the standard probability model
  (is_match, is_rep and rep selection, is_rep0_long, literal coder including
  matched literals, length coder, position slots, direct and align bits) and
  the same state machine and rep-distance updates as the decoder.
- Match finder over a rolling 8 MiB block window (the LZMA2 dictionary size
  property is 8 MiB): 3-byte hash chain with adaptive depth (start shallow,
  extend while the best length keeps growing, cap 64), matches 3..273 for normal
  and 2..273 for rep, rep preferred on ties. Matches may reach into earlier
  chunks up to the window.
- Parsing: the default is the lazy parser (greedy match with a one-step
  lookahead, rep preferred on ties), which is fast and does not regress
  line-structured text. `--parse=dp` selects the experimental bounded optimal
  parser: long matches (> 16 bytes) are greedy and shorter decisions use a
  16-position dynamic program with a static price model. Both parsers carry a
  hard per-chunk work budget (4,000,000 byte comparisons); the DP is opt-in
  because the static prices can lose on some text shapes.
- Cross-chunk state: the first chunk resets dictionary, state and properties
  (control 0xE0). Later compressed chunks keep the dictionary and emit with
  control 0x80 (no reset) so state, probabilities and history continue; after
  an uncompressed chunk the next compressed chunk uses 0xC0 (reset state and
  properties, keep dictionary). Uncompressed chunks use 0x01 only for the first
  chunk of a block and 0x02 afterwards; they also feed the match history.
- Chunk payload stays at 64 KiB of uncompressed data so the 16-bit compressed
  size field fits; a chunk falls back to an uncompressed chunk when the
  compressed form is not smaller. Encode-side pre-filters `--x86` and
  `--delta[=DIST]` transform the data first and appear in the block filter
  chain; the block check is computed over the original data.
- Empty input produces an index-only stream with no block.

## Rejected (exit 2)

- Decoder: other BCJ filters (PowerPC, IA64, ARM, ARM-Thumb, SPARC, ARM64,
  RISC-V), delta or x86 chained with further filters, a chain whose last filter
  is not LZMA2, malformed delta/x86 properties, reserved flags, reserved check
  IDs, corrupted container fields, and any failing block check, including in a
  later stream.
- Encoder: output above the 16 MiB cap (and input above the cap), and
  `--delta=N` outside 1..256.

## Build and check

From the repository root:

```sh
cx -b lnx/x86_64 ports/xz/xz.cx -o /tmp/xz
cx -b lnx/x86_64 ports/xz/tests/check-xz.cx -o /tmp/check-xz
/tmp/check-xz /tmp/xz
```

The check embeds decoder fixtures plus encoder round trips: empty, 1 byte,
1 KiB text, 1 MiB random, each check type, compressed text and zeros, chunk
boundaries, forced uncompressed fallback, rep-heavy and lazy-matched text,
`--x86` and `--delta=4`, a 300 KiB and a 1 MiB repeated file whose matches cross
chunk boundaries, a random-then-repeat history case, a mixed random/text file,
an optimal-parse size case (encoded size must stay within the DP bound), and a
2 MiB frame whose repeated half is only reachable through the 8 MiB window (the
first chunk's control byte and the encoded size are asserted). A line-structured
64 KiB regression case encodes the same fixture with `--parse=lazy`,
`--parse=dp` and the default, then asserts the default output is no larger than
either single parser and still round trips.
Encoder output was also validated locally with system `xz -t` and `xz -dc`
over 20 input/check combinations and the filter modes; that interop is not part
of the check because native runners do not ship xz. `gcc_cx.com` and
`clang_cx.com` build the same check:

```sh
CX_ROOT=<unisacc> sh <unisacc>/gcc_cx.com ports/xz/tests/check-xz.cx -o /tmp/check-xz-gcc
```

Code and fixtures are written independently from the xz file format and
LZMA2 specifications; no upstream source is copied. License statement
pending review.

## Native matrix

Run 48275453566 at commit a8cbd08 passed on all six targets
(lnx/x86_64, lnx/arm64, osx/x86_64, osx/arm64, win/x86_64, win/arm64):

    PORT_NATIVE target=<target> port=xz commit=a8cbd08 result=PASS
