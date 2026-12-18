# `pkgs/vt`

A terminal emulator core in cx: feed it the bytes a program writes to its terminal and read a
cell grid back. No OS facility is used; no third-party code. Design and status:
[plans/vt.md](../../plans/vt.md). Cell widths come from `textx.width`
([pkgs/textx/width.cx](../textx/width.cx)), the one width table in cx-pkgs.

## Modules

| Module | Role |
| --- | --- |
| `vt.parse` | DEC/ANSI parser (Paul Williams' state machine, as the Rust `vte` crate implements it) with a UTF-8 decoder; allocates nothing |
| `vt.screen` | grid, cursor, scroll region, primary and alternate screens, scrollback ring, SGR, replies, title, dirty rows |

## vt.parse

| Call | Result |
| --- | --- |
| `vt_parser_init(&p)` | ground state, nothing pending |
| `vt_parse(&p, &h, ctx, buf, len)` | calls the `vt_handler` callbacks (`print`, `execute`, `csi`, `esc`, `osc`, `dcs_hook`, `dcs_put`, `dcs_unhook`; any may be 0); a sequence split across calls gives the same callbacks |
| `vt_parser_idle(&p)` | 1 in the ground state with no UTF-8 sequence pending |

`vt_csi` carries `n` values `v[]` (0 for an empty one), `sub[i]` = 1 when `v[i]` followed a
`:`, `ninter` intermediates and private markers `inter[]`, the `final` byte, and `ignored` when a
cap dropped something. Caps: 32 values (more set `ignored`), values saturate at 65535, 2
intermediates (more set `ignored`), 4096 OSC bytes (more are dropped, `truncated` is set).
Invalid UTF-8 becomes U+FFFD (maximal subpart); bytes 0x80-0x9F are never C1 controls; DEL is
ignored; CAN and SUB abort a sequence.

## vt.screen

| Call | Result |
| --- | --- |
| `vt_screen_new(rows, cols, scrollback)` | rows and columns 1..1000, scrollback 0..100000 lines; 0 when out of range or out of memory |
| `vt_screen_feed(s, buf, len)` | parse and apply |
| `vt_screen_cell(s, row, col)` | `vt_cell` at a visible row, or a scrollback row -1 (newest) .. -`vt_screen_scrollback(s)`; 0 when out of range |
| `vt_screen_row_text(s, row, out, cap)` | the row as UTF-8 (trailing spaces cut), NUL-terminated; the length, or the length needed when `cap` is too small; -1 for a bad row |
| `vt_screen_cursor(s, &row, &col, &visible)` | the column equals the width while a wrap is pending (autowrap on) |
| `vt_screen_resize(s, rows, cols)` | cuts or pads, no reflow; `VT_EINVAL` for a bad size, `VT_ENOMEM` (the screen unchanged) |
| `vt_screen_mode(s, VT_MODE_*)` | autowrap, origin, insert, newline, cursor visible and blink, application cursor and keypad, bracketed paste, alternate screen, mouse mode (9/1000/1002/1003), mouse encoding (`VT_MODE_MOUSE_ENCODING`: 0, 1005 UTF-8, 1006 SGR; 1015 is not handled), cursor style (`VT_MODE_CURSOR_STYLE`: DECSCUSR Ps 1..6, 0 and out of range give 1) |
| `vt_screen_title(s, &len)`, `vt_screen_title_seq(s)` | last OSC 0 or 2 title (cut at 1024 bytes) and the number of updates |
| `vt_screen_take_reply(s, out, cap)` | queued answers to DSR 5, DSR 6 and DA (256 bytes queued; more are dropped and counted in `vt_screen_dropped`) |
| `vt_screen_dirty(s, row)`, `vt_screen_clear_dirty(s)` | rows changed since the last clear |
| `vt_screen_bell(s)`, `vt_screen_unknown(s)` | BEL count; sequences that had no effect |
| `vt_cell_marks(s, c, out, cap)` | the cell's combining marks as code points (at most `cap` stored); returns how many it has |
| `vt_cell_text(s, c, out, cap)` | the cell's base and marks as UTF-8, NUL-terminated; empty for an empty cell or a wide right half; the length, or the length needed when `cap` is too small |
| `vt_screen_dropped(s)` | replies, scrollback lines and combining marks dropped at a cap |
| `vt_test_fail_alloc(n)` | tests only: the n-th allocation of `vt.screen` from now fails (0: none); returns the allocations made since the previous call |

A `vt_cell` has a base code point `cp` (0 when empty), `mk` (its combining marks: an index into
the screen's mark pool, 0 for none; read them with `vt_cell_marks` or `vt_cell_text`), `fg`
and `bg` (0 default, `VT_COLOR_INDEX | n` palette, `VT_COLOR_RGB | 0xRRGGBB` direct),
`attr` (`VT_ATTR_*`: bold, dim, italic, underline, blink, inverse, hidden, strike) and `width`
(1 narrow or empty, 2 left half of a wide character, 0 its right half).

Behaviour follows MiniCon's `vt100` crate where the two overlap (that is what the tests compare
against, see [fixtures/README.md](fixtures/README.md)); xterm defines the sequences `vt100`
ignores. A cell keeps combining marks while its text is under `VT_CELL_APPEND_BELOW` (18) bytes,
so at most `VT_CELL_TEXT_MAX` (21) bytes, as `vt100` does; a mark past that, or past
`VT_MARKS_MAX` (65535) distinct mark sequences in use, is dropped and counted. Known limits
until M2: no VS16 widening, ZWJ sequences take one cell per emoji, no reflow on resize.

## Tests

`cx pkgs/vt/check-vt.cx` from the repository root: parser event logs (every case also fed one
byte at a time and split at every point), UTF-8 boundaries, 900+ screen family cases and a
recorded corpus (shell, `ls --color`, `tput`, `vim`, `less`) compared with grids from the
reference, and the xterm-only behaviour and API. `cx pkgs/textx/check-textx-width.cx` checks the
width table.
