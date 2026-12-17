# pkgs/vt: terminal parser and screen model (MiniCon G7, G8)

| module | version | state |
|---|---|---|
| `textx.width` | 0.1.0 | M1 implemented (G8) |
| `vt.parse` | 0.1.0 | M1 implemented (G7) |
| `vt.screen` | 0.1.0 | M1 implemented (G7) |
| `vt.screen` combining marks (M2a) | 0.2.0 | M2a implemented |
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
- No grapheme clustering beyond combining marks in a cell (M1 kept one mark per cell; M2a below
  keeps as many as the reference). Known limits until M2: a VS16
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
typedef struct { unsigned cp; unsigned fg, bg; unsigned short attr; unsigned char width, pad;
                 unsigned short mk, pad2; } vt_cell;               /* mk: M2a mark pool index */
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

## M2a: combining marks

Approved by 2:cc (MiniCon M2/M3, cx v0.5.136 train). A cell keeps every combining mark the
reference keeps, instead of one.

### Behaviour (the reference's observable behaviour)

- A character of width 0 is appended to the cell before the cursor (the left half when that cell
  is the right half of a wide character; the last cell of the previous row when the cursor is
  in column 0 of a row that the previous one wrapped into). An empty cell first gets a space.
- A mark is appended only while the cell text (base and marks, UTF-8) is shorter than
  `VT_CELL_APPEND_BELOW` = 18 bytes, so a cell holds at most `VT_CELL_TEXT_MAX` = 21 bytes. These
  two numbers are what `vtref` shows, measured black-box on records whose text is 17, 18, 19 and
  21 bytes before one more mark (kept, dropped, dropped, dropped); they are named constants, not
  derived from the reference's code. A dropped mark is counted in `vt_screen_dropped` (the
  reference counts nothing).
- Writing a base character into a cell, erasing it, or blanking it as the other half of a wide
  character removes its marks; moving cells (ICH, DCH, IL, DL, scrolling, scrollback, resize,
  alternate screen) keeps them.

### Data structure

`vt_cell` stays 20 bytes: `cp2` (4 bytes) becomes `mk` (a 16-bit index, 0 for no marks) and 2
bytes of padding. Each screen has its own mark pool: entry `i` holds the marks of a cell as UTF-8
(at most `VT_CELL_TEXT_MAX - 1` = 20 bytes, since the base takes at least one), and equal mark
sequences share one entry (a hash table finds them). At most `VT_MARKS_MAX` = 65535 entries. The
pool and its table are allocated on the first mark, so a screen that never sees one pays nothing;
a full pool takes 65535 x 24 bytes plus a 128 KiB table, about 1.7 MB.

When an entry is needed and the pool is full, the screen scans the primary and alternate grids
and the scrollback, keeps the entries some cell uses, renumbers them and rewrites the cells'
indices (their text does not change). If that frees nothing the mark is dropped and counted.
After a scan that frees fewer than `VT_MARKS_MAX / 16` entries the next scan waits for that many
further misses, so an input that keeps the pool full of live entries cannot force a scan per
mark.

Memory, per cell: columns x (primary rows + alternate rows + scrollback lines) x cell size. At the
caps (1000 columns, 1000 + 1000 rows, 100000 scrollback lines) that is 1000 x 102000 x 20 B =
2.04 GB, unchanged by M2a; an inline 21-byte text per cell (36-byte cells) would make it 3.67 GB.
A common 200 x 50 screen with 10000 lines of scrollback is 40 MB (72 MB with 36-byte cells). That
is why the marks live in the pool.

### API

```c
int  vt_cell_marks(const vt_screen *s, const vt_cell *c, unsigned *out, int cap); /* count; CAP stored */
long vt_cell_text(const vt_screen *s, const vt_cell *c, char *out, long cap);    /* base and marks */
```

`vt_screen_row_text` writes each cell's base and marks. The cell no longer has `cp2`; there was
no caller outside `pkgs/vt`.

`vt_screen_resize` is all or nothing: it makes every allocation (both grids and every scrollback
row) before it changes anything, so on `VT_ENOMEM` the screen is as it was. Before M2a a failed
scrollback row allocation kept that row at the old width (and a failed second grid left the first
resized) while the screen took the new size, so a later read past the old width was out of
bounds; a pool reclaim scans every row at the screen width and would have written there
(found by 2:omp-cc1 in review). `vt_test_fail_alloc(n)` (tests only) makes the n-th allocation of
`vt.screen` fail and returns how many were made since the previous call; every allocation goes
through one function for this.

### Tests

- `marks_family` (reference grids in `families.txt`): bases narrow, wide, three-byte, four-byte, an
  empty cell and column 0, x marks of 2, 3 and 4 bytes and a mix, x 1 to 12 marks; the cap edge at
  17 and 18 bytes for a narrow and a wide base and at 21 bytes; and two marks and twelve marks in
  25 contexts (pending wrap, no autowrap, after a narrow or wide wrap, on a wide character,
  overwritten, either half of a wide character overwritten, ICH, DCH, ECH, EL, SU, SD, IL, DL, an
  SGR change, the alternate screen, scrolling off the top and inside a region, after BS, column 0).
- API cases: 21 bytes kept and the next mark dropped with `vt_screen_dropped` + 1; the counts;
  short output buffers; empty cells and wide halves; scrollback and resize; the pool reclaiming
  (a cell rewritten with all 65536 two-mark sequences while the other cells' text stays byte for
  byte the same, nothing dropped) and the pool full of live entries (a new sequence dropped and
  counted, every other cell unchanged).
- Resize under allocation failure: every allocation of a resize made to fail in turn gives
  `VT_ENOMEM` with the size and every row (scrollback included) unchanged, and the retry equals a
  resize that never failed; a failed scrollback row allocation while the columns grow, then a pool
  reclaim over every row, leaves the other rows unchanged.
- Mutants killed (recorded in the commit): the append limit 17 or 19 instead of 18; the old,
  partial resize.

### Provenance (clean room)

The behaviour above is taken from `vtref` output only. Before 2:cc's clean-room ruling (2026-12-17,
during the design of this step) the author had read about 80 lines of MiniCon's
`third_party/vt100/src/cell.rs` (the cell's `set` and `append`) and about 150 lines of
`screen.rs` (`text`, how a zero-width character is placed); nothing of it was read afterwards.
The implementation keeps its own structure (a shared pool and a 16-bit index instead of a fixed
in-cell buffer) and was reviewed for independence by 2:omp-cc1 before it merged.

## Later (M2, not this lane)

Reflow on resize, grapheme clusters (VS16 widening, ZWJ sequences), OSC 8 hyperlinks, kitty
keyboard flags, mouse mode reporting, a `vt_screen_diff` for renderers.
