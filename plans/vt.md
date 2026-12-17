# pkgs/vt: terminal parser and screen model (MiniCon G7, G8)

| module | version | state |
|---|---|---|
| `textx.width` | 0.1.0 | M1 implemented (G8) |
| `vt.parse` | 0.1.0 | M1 implemented (G7) |
| `vt.screen` | 0.1.0 | M1 implemented (G7) |
| grapheme clusters, VS16, ZWJ, reflow | - | M2, not started |

Design accepted by 2:cc for cx v0.5.136 (G7 and G8). Author 2:omp-cc2.

## Goal

A pure-cx terminal emulator core that MiniCon (and cx tools such as test harnesses that record
TUI output) can feed raw PTY bytes into and read a cell grid back from. MiniCon today uses the
Rust `vte` parser and `vt100` screen crates; `pkgs/vt` covers the same two layers with no
third-party code. It touches no OS facility: input is a byte buffer, output is the model.

## Non-goals (M1)

- No PTY, process or terminal I/O (that stays in MiniCon and `std/sys`).
- No rendering, fonts, selection, hyperlinks (OSC 8), sixel/kitty graphics, DCS payload meaning.
- No reflow of wrapped lines on resize (rows and columns are cut or padded, like `vt100`).
- No 8-bit C1 controls: input is UTF-8, bytes 0x80-0x9F are UTF-8 continuation bytes.
- No grapheme clustering beyond one combining mark per cell. Known limits until M2: a VS16
  (U+FE0F) after a narrow emoji does not widen it, and ZWJ sequences occupy one cell per
  emoji (the width each code point has on its own).

## Modules

| index row | file | role |
|---|---|---|
| `vt.parse` | `pkgs/vt/parse.cx` | DEC/ANSI state machine (Paul Williams' diagram, the one `vte` implements) with a UTF-8 decoder in the ground state |
| `textx.width` | `pkgs/textx/width.cx` | `tw_cp_width(cp)` -> -1, 0, 1 or 2; generated table; the one width table for vt and MiniCon rendering (G8) |
| `vt.screen` | `pkgs/vt/screen.cx` | grid, cursor, modes, scrollback, replies; consumes `vt.parse` |

### vt.parse

```c
typedef struct vt_parser vt_parser;      /* fixed size, no allocation */
typedef struct { int n; long v[VT_MAX_PARAMS]; unsigned char sub[VT_MAX_PARAMS];
                 int ninter; unsigned char inter[VT_MAX_INTER]; int final; int ignored; } vt_csi;
typedef struct {
    void (*print)(void *ctx, unsigned cp);
    void (*execute)(void *ctx, int byte);
    void (*csi)(void *ctx, const vt_csi *c);
    void (*esc)(void *ctx, const vt_csi *c);        /* intermediates and final only */
    void (*osc)(void *ctx, const unsigned char *s, long n, int truncated);
    void (*dcs_hook)(void *ctx, const vt_csi *c);
    void (*dcs_put)(void *ctx, int byte);
    void (*dcs_unhook)(void *ctx);
} vt_handler;                                     /* any callback may be 0 */
void vt_parser_init(vt_parser *p);
void vt_parse(vt_parser *p, const vt_handler *h, void *ctx, const void *buf, long len);
```

- Caps (each with an over-cap rule, 2x headroom over observed use): 32 parameters (more set
  `ignored`; `vte` uses 32), parameter value saturates at 65535, 2 intermediates (more set
  `ignored`), OSC payload 4096 bytes (more are dropped and `truncated` is set).
- Colon sub-parameters (`38:2::R:G:B`) are kept: `sub[i]` marks a value joined to the previous
  one by ':'.
- UTF-8: invalid input becomes U+FFFD using the maximal-subpart rule (Unicode 15 section 3.9,
  the WHATWG decoder); overlongs, surrogates and values above U+10FFFF are invalid. A control
  byte or ESC inside a sequence ends it with U+FFFD and is then handled. A sequence split across
  `vt_parse` calls decodes the same as one call.
- OSC ends on BEL or ST (ESC \\); CAN and SUB abort any sequence.

### textx.width

There is one width table in cx-pkgs and it lives in `textx` (pure computation, no OS):
`vt.screen` and later MiniCon rendering both `#pragma cx use textx.width`; `pkgs/vt` has no copy.

Generated, like `std/sys/sysnums.cx`: `facts/textx-width.tsv` (ranges `lo hi width`; the header
records the Unicode version and the sha256 of the six UCD files it is built from:
`EastAsianWidth.txt`, `emoji-data.txt`, `DerivedGeneralCategory.txt`,
`DerivedCoreProperties.txt`, `HangulSyllableType.txt`, `PropList.txt`) ->
`tools/gen-textx-width.cx` -> `pkgs/textx/width.cx`. Unicode 17.0.0. The rules are the
per-code-point rules of `unicode-width` 0.2, the width MiniCon uses today; first match wins:

1. C0, DEL and C1 controls: -1 (never printed);
2. Prepended_Concatenation_Mark or Regional_Indicator: 1 (a regional indicator pair is a
   grapheme, M2); Hangul_Syllable_Type L: 2 (so the Default_Ignorable filler U+115F stays wide);
3. general category Mn or Me, Grapheme_Extend, Default_Ignorable_Code_Point, or
   Hangul_Syllable_Type V or T (U+1160-U+11FF and U+D7B0-U+D7FB): 0;
4. East_Asian_Width W or F, or Emoji_Presentation: 2. The reserved CJK blocks
   (U+3400-U+4DBF, U+4E00-U+9FFF, U+F900-U+FAFF, planes 2 and 3) default to W; the 17.0 file
   lists their unassigned code points explicitly; `check-textx-width` asserts the block ends and
   the first and last reserved code point of each block that has reserved ones are 2;
5. everything else, unassigned code points included: 1.

`unicode-width` also has a few context rules that one table cannot express. Measured against
the reference (`vtref widths`, below) 16 ranges still differ, all listed in
`pkgs/vt/fixtures/README.md`: some Grapheme_Cluster_Break=Prepend characters (U+0605, U+070F,
U+0890-U+0891, U+08E2, U+0D4E, U+111C2-U+111C3, ...), U+17A4, U+17D8, U+2D7F and U+A8FA.

`gen-textx-width --check` regenerates from the TSV and compares; it joins
`facts/check-all-gates.tsv` and the ci.yml static steps. `--from-ucd DIR` rebuilds the TSV from
the six UCD files in DIR (developer step; the files are not committed, their sha256 is).

### vt.screen

```c
typedef struct { unsigned cp, cp2; unsigned fg, bg; unsigned short attr; unsigned char width; } vt_cell;
vt_screen *vt_screen_new(int rows, int cols, int scrollback);   /* 0 on bad size or no memory */
void vt_screen_free(vt_screen *s);
void vt_screen_feed(vt_screen *s, const void *buf, long len);
int  vt_screen_resize(vt_screen *s, int rows, int cols);
const vt_cell *vt_screen_cell(const vt_screen *s, int row, int col);   /* row < 0: scrollback */
long vt_screen_row_text(const vt_screen *s, int row, char *out, long cap); /* UTF-8, trailing blanks cut */
/* cursor, modes, title, bell count, dirty rows, pending replies */
```

- Colours: 0 = default, `0x01000000 | index` for the 256 palette, `0x02000000 | rgb` for direct.
- Attributes: bold, dim, italic, underline, blink, inverse, hidden, strike.
- `width` 2 marks the left half of a wide character, 0 its right half (spacer). Writing over
  either half blanks the other half.
- Caps: rows and columns 1..1000, scrollback 0..100000 lines (ring buffer), title 1024 bytes.
- Sequences (M1): C0 BS HT LF VT FF CR BEL; ESC 7 8 D E H M c = ( ) (charset designations
  accepted, DEC line drawing `0` mapped); CSI @ A B C D E F G H I J K L M P S T X Z ` a d e f g
  h l m n r s u; DECSET/DECRST 1 (cursor keys, recorded), 6, 7, 12, 25, 47, 1047, 1048, 1049,
  2004 (recorded); SM/RM 4 (insert) and 20 (newline); DECSTR (CSI ! p); DSR 5 and 6, DA1 and DA2
  replies queued for `vt_screen_take_reply`; OSC 0 and 2 set the title.
- Unknown sequences are ignored and counted (`vt_screen_unknown`), never fatal.

## Tests

`pkgs/vt/check-vt.cx` (testx, all six cells, apps-tests manifest rows). Families, not single
cases:

- parser: every state transition in the diagram, parameter and intermediate caps (at, just over),
  sub-parameters, OSC BEL/ST/truncation, CAN/SUB aborts;
- UTF-8: 1 to 4 byte forms at each boundary, each invalid class, and every split point of a
  mixed corpus fed one byte at a time equals the one-call result;
- cursor movement x (default, 0, 1, huge) x (inside, at edge of, outside the scroll region) x
  origin mode on/off;
- erase and insert/delete (ED, EL, ECH, ICH, DCH, IL, DL, SU, SD) x (each mode) x (wide character
  on the boundary);
- autowrap x (narrow, wide at last column) x (DECAWM on/off), pending wrap cleared by movement;
- SGR x (each attribute on/off, 8/16/256/direct colours, colon and semicolon forms, reset);
- alternate screen 47/1047/1049 x cursor save/restore, scrollback only from the primary screen;
- resize smaller and larger with the cursor and the scroll region clamped;
- replies (DA1, DA2, DSR 5, DSR 6 with origin mode);
- a recorded corpus (`pkgs/vt/fixtures/corpus.rec`: a bash prompt, `ls --color`, `tput`
  partial updates, `vim` full-screen redraws with scroll regions, `less`) compared against
  committed expected grids.

The expected grids come from an independent reference, never from `vt` itself: MiniCon's
current `vt100` 0.16.2 and `vte` 0.15.0 (its `third_party` copies at MiniCon `253da58`) run each
record of `corpus.rec` and of the generated families (`check-vt --emit`) and write
`corpus.txt` and `families.txt` (rows as text, cursor, title, alternate-screen flag, and
per-cell colours and attributes as runs). Their header names the reference and the MiniCon
commit; `fixtures/README.md` records the sha256 of the reference sources. The fixture names use
the extensions `tools/check-purity.cx` allows (`.rec`, `.txt`; `.gitignore` drops `.out`). The reference program is kept as text in
`pkgs/vt/fixtures/README.md`; third-party code is a test reference only and does not enter
cx-pkgs code, and CI never builds it. Where `vt100` and xterm differ, the corpus follows
`vt100` and the difference is listed in that README.

`vt100` measures width with `unicode-width` 0.2.2 (Unicode 16), so a corpus code point whose
width differs between the two (a 16 -> 17 change or one of the 16 ranges above) would make the
comparison meaningless. This is a check, not a convention: `vtref widths` writes
`pkgs/vt/fixtures/vt100-widths.tsv` (every range whose reference width is not 1), and
`check-vt` refuses any record that prints a code point where `tw_cp_width` and that table
disagree.

Red first: the T commit carries the tests and API stubs that do nothing, so every behaviour case
fails; F carries the implementation.

## Later (M2, not this lane)

Reflow on resize, grapheme clusters (VS16 widening, ZWJ sequences), OSC 8 hyperlinks, kitty
keyboard flags, mouse mode reporting, a `vt_screen_diff` for renderers.
