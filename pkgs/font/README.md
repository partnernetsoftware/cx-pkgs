# `pkgs/font`

Font files to anti-aliased glyph coverage, in cx, for a terminal cell grid (MiniCon, gap G9).
TrueType and OpenType fonts, single faces and collections, glyf and CFF outlines (CID-keyed CFF
included, as in Noto Sans CJK). No OS font API and no third-party code: written from the OpenType,
CFF and Type 2 charstring specifications. Font files are read from paths the caller gives (system
fonts are fine); discovery (fontconfig, CoreText, DirectWrite) is the application's job.

## Modules

| Module | Role |
| --- | --- |
| `font.outline` | `fo_outline`, the glyph outline buffer (move, line, quadratic, cubic, close) shared by the parsers and the rasterizer; the package's `FO_*` error codes |
| `font.cff` | CFF table: Top/Private DICTs, INDEXes, global and local subrs, CID-keyed fonts (FDArray, FDSelect 0 and 3), every Type 2 charstring operator |
| `font.sfnt` | sfnt and `ttcf` files: faces, vertical metrics, cmap (formats 0, 4, 6, 12, 13), hmtx, glyf (simple and composite) or CFF outlines, `kern` format 0 |
| `font.raster` | outline to 8-bit coverage: exact signed area per pixel, nonzero winding, ab_glyph's flattening and pixel box |
| `font.glyph` | font set for a terminal: primary face plus fallbacks (files opened lazily, collections searched face by face), cell metrics, wide glyphs, a bounded FIFO glyph cache |

## Use

```c
#pragma cx use font.glyph

fg_set *fs;
fg_metrics m;
fg_glyph_t g;
fg_new(&fs, 4096);                                        /* cache 4096 glyphs */
fg_add_file(fs, "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf");  /* primary */
fg_add_file(fs, "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"); /* fallback, lazy */
fg_metrics_get(fs, 18, &m);              /* m.cell_w x m.cell_h, m.baseline */
if (fg_glyph(fs, 0x4E2D, 18, &g) == 1) {
    /* g.alpha: g.w x g.h coverage at (cell_x + g.x, cell_y + g.y); g.cells == 2 */
}
fg_free(fs);
```

Lower layers work on bytes in memory: `sf_faces`, `sf_open(&face, bytes, n, index)`,
`sf_glyph(&face, cp)`, `sf_advance`, `sf_kern`, `sf_outline(&face, gid, &outline)`, then
`fr_render(&outline, scale, scale, out, cap, &box)` with scale = px / (ascent - descent).

Placement is MiniCon's (`crates/minicon-platform/src/adapters/unix/font_raster.rs`, ab_glyph
0.2): pixel height px maps ascent - descent, the cell is px rows high and the advance of `M`
wide, and a glyph's box is relative to the cell's top-left. Not done (a terminal grid does not
need them): hinting, GPOS/GSUB (ligatures, mark positioning), CFF2 and variable fonts, colour
glyphs (COLR, sbix, CBDT), subpixel positioning. Glyph 0 (.notdef) counts as missing so the
fallback chain is tried.

## Tests

`cx pkgs/font/check-font.cx --` (all six CI cells): the fonts built by
[fixtures/mkfont.cx](fixtures/mkfont.cx) against [fixtures/expected.txt](fixtures/expected.txt),
which ab_glyph drew from the same bytes (glyph ids, advances, metrics, kerning and every bitmap:
same box, coverage within 8 levels; measured worst difference 1 level); the font set and cache;
every truncation and seeded corruption of every test font; and whatever of DejaVu Sans Mono,
Menlo, Consolas, Noto Sans CJK, PingFang and Microsoft YaHei the machine has (ASCII and CJK
render with ink).

`-- --ref FILE NAME=PATH...` compares with fontref output (see
[fixtures/README.md](fixtures/README.md)) for any fonts. Measured 2026-12-17 on Linux: DejaVu Sans
Mono, JetBrains Mono, Liberation Mono, IPAGothic (TrueType), Inter (CFF), Unifont JP (CID-keyed
CFF) and WenQuanYi Zen Hei (both faces of the collection), 94 ASCII + 14 CJK/Greek/Cyrillic/box
code points at 13, 16 and 22 px: 1748 glyphs, all with the reference's box, worst pixel difference
1 of 255. font.cff alone matched ttf-parser's outlines on 461,463 of 461,467 glyphs of 51 fonts
(the 4 are empty glyphs ttf-parser refuses).
