# `pkgs/png`

PNG decoder and encoder in cx (`png.png`), over `textx.inflate` and `textx.deflate`. No OS facility,
no third-party code. Written for MiniCon's GUI (icons, screenshots; plan gap G10), usable anywhere.

| Call | Result |
| --- | --- |
| `png_info(in, n, &img)` | header only: `w`, `h`, `depth`, `ctype`, `interlace`; `img.px` stays 0 |
| `png_decode(in, n, PNG_RGBA8, &img)` | pixels as 8-bit RGBA, `img.stride = w * 4`; free with `png_free(&img)` |
| `png_decode(in, n, PNG_RGBA16, &img)` | pixels as 4 `unsigned short` per pixel in host order, `img.stride = w * 8` |
| `png_decode_max(in, n, fmt, max_pixels, &img)` | as `png_decode`, with the caller's cap on width x height: over it, `-E2BIG` before any buffer is allocated. Use it for pictures from strangers: the built-in cap of 2^28 pixels lets a file of one megabyte ask for gigabytes |
| `png_encode(rows, w, h, stride, &opts, &out, &outlen)` | rows in PNG sample layout for `opts.ctype`/`opts.depth` (sub-byte packed MSB first, 16-bit big-endian), optional `plte`/`trns`, `interlace` 0 or 1, `filter` 0-4 or `PNG_FILTER_AUTO`; free `out` with `mm_free` |
| `png_encode_rgba8(px, w, h, stride, &out, &outlen)` | 8-bit RGBA in, color type 6 out, adaptive filters |

Results are 0 or `-errno`: `-EINVAL` bad data or argument, `-EIO` truncated stream (also a missing
IEND or too little image data), `-E2BIG` more than `PNG_MAX_PIXELS` (2^28) pixels, `-ENOMEM`.

Decoding covers every color type at every depth it allows (gray 1/2/4/8/16, RGB 8/16, palette
1/2/4/8, gray+alpha 8/16, RGBA 8/16), Adam7, all five filters and tRNS (palette alpha, gray and RGB
keys). Samples widen by bit replication; 16-bit narrows to 8 by keeping the high byte. Every chunk
CRC, the zlib header and the Adler-32 are checked; ancillary chunks other than tRNS are skipped,
so gamma and ICC profiles are the caller's business. Strict where the spec is: unknown critical
chunks, out-of-range palette indices, misplaced PLTE/tRNS/IDAT and oversize image data are errors.

Limits: one decode or encode at a time (the inflate and deflate state is static in textx); the
whole file and the inflated image are held in memory; the Tape backend cannot run it yet
(`textx.deflate` is refused by the Tape parser, `CXM-tape-unsupported`).

## Checks

`cx run pkgs/png/check-png.cx` from the repository root (CI: all six cells via
`facts/apps-tests-manifest.tsv`):

1. 180 fixtures in [`fixtures/`](fixtures/README.md): 139 valid files (every format, both interlace
   modes, sizes 1-40, each filter, tRNS kinds, compression levels and windows, IDAT split down to
   1 byte and a zero-length IDAT, ancillary and private chunks, a suggested palette) whose RGBA8 and
   RGBA16 CRC-32 must equal the reference's, and 41 broken files that must fail with the named
   error.
2. Encoder round trips: 180 combinations of color type x depth x interlace x filter (with and
   without tRNS) on ragged strides plus three larger images; every decoded pixel is compared with
   the sample it came from. `png_encode_rgba8` round-trips 300x200 bytes exactly.
3. Argument refusals.

`check-png --emit DIR` writes the encoder's files; on 2026-12-17 all 184 decoded in Pillow 13.0 to
the same pixels as `png_decode` (Pillow is an outside check, never part of CI or the package).
