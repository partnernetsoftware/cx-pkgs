# pkgs/font/fixtures

Test fonts and expected rasterizations for the font package. No font file is committed and no
third-party code enters cx-pkgs: `mkfont.cx` (module `font.fixtures.mkfont`) builds the fonts in
code at test time, and `expected.txt` holds what ab_glyph 0.2.33 (ttf-parser 0.25.1, the crates
MiniCon's `font_raster.rs` uses) draws for them. The reference program `fontref` that made
`expected.txt` is kept below as text; it is a dev-time oracle only and CI never builds it.

| File | Content |
| --- | --- |
| `mkfont.cx` | `mk_ttf`, `mk_otf`, `mk_otf_cid`, `mk_ttc`: write a complete font into a caller buffer, return its length (or -7 when the buffer is too small) |
| `expected.txt` | fontref output for the five faces, 14 code points, px 9, 16, 23 and 40, and 4 kern pairs |

The fonts are deterministic: the same bytes on every call, on both backends (`cx run`,
`cx run --via-tape`) and in native builds. At the time `expected.txt` was made:

| Font | Bytes | sha256 |
| --- | --- | --- |
| `mk_ttf` (test.ttf) | 1416 | `bb4879d7583c3f9e2d9d33f373a8f46e03e0d35832b771e85e1c31cfb5e98975` |
| `mk_otf` (test.otf) | 1256 | `0659c9749c88a51b10dd34c41a2c6488863b50e53b7258bf6b093690d19cb4e6` |
| `mk_otf_cid` (test-cid.otf) | 1308 | `ecafd4fd213c2510ea5101fdef46439ba2769c94a88f8b7ab4d47868decb328f` |
| `mk_ttc` (test.ttc) | 2692 | `1f1417a990a3f71ad82740047fdfa04df9c8f3263b481b058119890bbb2d7e4c` |

A change to `mkfont.cx` changes these bytes: regenerate `expected.txt` (below) in the same commit.

## The fonts

All have unitsPerEm 1000 and advance 600 (wide glyphs 1200).

| Font | Tables | Points to test |
| --- | --- | --- |
| `mk_ttf` | OS/2 cmap glyf head hhea hmtx kern loca maxp(1.0) name post(3) | loca long; cmap format 4 (3,1) + format 12 (3,10); hmtx with numberOfHMetrics 4 of 13 (glyphs 4-12 take advance 600 from glyph 3); hhea 850/-250/0, OS/2 typo 800/-200/0 without USE_TYPO_METRICS, so ascent 850 |
| `mk_otf` | CFF OS/2 cmap head hhea hmtx maxp(0.5) name post(3) | name-keyed CFF, charset format 0, 2 global + 2 local subrs; cmap format 4 only; hhea 900/-300/0, OS/2 typo 800/-200/90 with USE_TYPO_METRICS (fsSelection bit 7), so ascent 800, gap 90 |
| `mk_otf_cid` | as `mk_otf` | CID-keyed CFF: ROS Adobe-Identity-0, CIDCount 12, charset format 2, FDArray of 2 Font DICTs, FDSelect format 3 (glyphs 0-6 FD 0, 7-11 FD 1), per-FD Private DICT and local subrs: FD 0 = [ring hole], FD 1 = [return-only, square]; same charstrings as `mk_otf`, so the same bitmaps |
| `mk_ttc` | `ttcf` 1.0, 2 faces | face 0 = `mk_otf`, face 1 = `mk_ttf`; no shared tables; table offsets from the file start |

The format 4 subtable groups code points fewer than 4 apart into one segment; a segment with holes
uses `glyphIdArray` (idRangeOffset non-zero) and maps the holes to 0. So `U+0042` (inside the
`A`..`C` segment) and `U+0050`, `U+0052` resolve to glyph 0 through the array, `U+005A` through no
segment. Checksums and `head.checkSumAdjustment` are correct (for each face of the collection,
computed over that face's directory and tables).

## Glyph table

Coordinates in font units, y up. Bounds include off-curve and control points (ttf-parser and
ab_glyph compute bounds that way, so the pixel box of `U+3042` in the TTF reaches y 900 although
the curve peaks at 450).

TrueType (`mk_ttf`, face 1 of `mk_ttc`):

| Code point | gid | Glyph | Advance | Bounds |
| --- | --- | --- | --- | --- |
| (none) | 0 | `.notdef`: box (50,0)-(550,700) with an opposite-wound hole (100,50)-(500,650) | 600 | 50,0,550,700 |
| U+4E2D | 1 | wide, CJK-like: frame (100,100)-(1100,600) with hole, plus a vertical bar (575,-100)-(625,800) wound like the outer contour (overlap = winding 2) | 1200 | 100,-100,1100,800 |
| U+3042 | 2 | wide: one quadratic arch (50,0) off (600,900) (1150,0) | 1200 | 50,0,1150,900 |
| U+0020 | 3 | space: no contours (empty glyf entry) | 600 | - |
| U+0053 `S` | 4 | filled square (100,100)-(500,500) | 600 | 100,100,500,500 |
| U+004F `O` | 5 | ring: outer and inner circles of 4 quadratics each, opposite winding (hole) | 600 | 50,100,550,600 |
| U+006F `o` | 6 | circle: 8 off-curve points only (every on-curve point implied, contour starts off-curve, ends off-curve) | 600 | 40,20,560,540 |
| U+0041 `A` | 7 | triangle (50,0) (300,700) (550,0) | 600 | 50,0,550,700 |
| U+002F `/` | 8 | thin diagonal stroke, 40 units wide | 600 | 100,-100,500,750 |
| U+0051 `Q` | 9 | lens whose contour starts on an off-curve point and ends on-curve, plus a separate box (420,-80)-(520,120) below the baseline | 600 | 50,-80,550,750 |
| U+0043 `C` | 10 | composite: gid 12 through a 2x2 matrix (xscale 0.5, scale01 0, scale10 0.5, yscale 0.5) with byte args (-40, 10), then gid 4 with word args (-60, 280); both ARGS_ARE_XY_VALUES | 600 | 40,10,460,780 |
| U+0067 `g` | 11 | descender: box with a quadratic bottom down to y -180 | 600 | 100,-180,500,450 |
| U+1F600 | 12 | diamond (format 12 only: supplementary plane) | 600 | 50,0,550,700 |

Glyph flags use short and same-as-previous coordinates and REPEAT runs. kern format 0
(horizontal): `S S` +25, `O A` -40, `A /` -80.

CFF (`mk_otf`, `mk_otf_cid`, face 0 of `mk_ttc`); defaultWidthX 600, nominalWidthX 0:

| Code point | gid | Glyph | Advance | Bounds | Charstring operators |
| --- | --- | --- | --- | --- | --- |
| (none) | 0 | `.notdef`: box with hole | 600 | 50,0,550,700 | width 600 on rmoveto, hlineto, rmoveto, hlineto |
| U+0020 | 1 | space: no outline | 600 | - | endchar |
| U+0053 `S` | 2 | square (100,100)-(500,500) | 600 | 100,100,500,500 | hstemhm, implicit vstem + hintmask (1 byte), cntrmask, rmoveto, hintmask, vlineto |
| U+004F `O` | 3 | ring: outer circle, inner circle (hole) from local subr 0 | 600 | 50,100,550,600 | hstem, vstem, rmoveto, hvcurveto (4 curves), callsubr; subr 0: vmoveto, rrcurveto (4 curves), return |
| U+006F `o` | 4 | circle | 600 | 40,20,560,540 | rmoveto, vhcurveto (4 curves) |
| U+0041 `A` | 5 | triangle, body in global subr 0 | 600 | 50,0,550,700 | width 600 on hmoveto, callgsubr; gsubr 0: rlineto, return |
| U+002F `/` | 6 | thin diagonal with fractional x | 600 | 100,-100,500.5,750 | rmoveto, rlineto with 16.16 fixed (255) 360.5, 40.0, -360.5 and shortint (28) 850, -850 |
| U+0051 `Q` | 7 | box with flexed bottom and top edges | 600 | 100,60,500,540 | rmoveto, flex, vlineto, flex1 |
| U+0043 `C` | 8 | two 200-unit squares from local subr 1, which calls global subr 1 (nested) | 600 | 100,100,500,600 | rmoveto, callsubr, rmoveto, callsubr; subr 1: rlineto, callgsubr, return; gsubr 1: rlineto, return |
| U+0067 `g` | 9 | descender with a curved bottom | 600 | 100,-180,500,450 | rmoveto, rlinecurve, rcurveline |
| U+4E2D | 10 | wide: frame with hole plus overlapping bar | 1200 | 100,-100,1100,800 | width 1200 (shortint) on hstemhm, vstemhm (10 stems), hintmask (2 bytes), rmoveto, hlineto x3, hintmask mid-glyph |
| U+3042 | 11 | wide: flexed bottom, bulged sides, wavy top | 1200 | 50,40,1150,700 | width 1200 on rmoveto, hflex, hflex1, vvcurveto (with dx1), hhcurveto (with dy1), vvcurveto |

U+1F600 is not mapped in the CFF fonts (format 4 only), so it prints as glyph 0 there.

## expected.txt

Format (one block per face, all text, lower-case hex):

    font NAME face I upem U asc A desc D gap G          unscaled, %.1f
    glyph NAME CP PX gid G adv ADV w W h H x X y Y      ADV = h_advance in px, %.4f
    H lines of W bytes, two hex digits each, no spaces  coverage = round(clamp(c, 0, 1) * 255)
    kern NAME CP1 CP2 VALUE                             kern_unscaled, %.1f

The scale is ab_glyph's `PxScale` = px, that is px / (ascent - descent), not px per em.
`X = round(bounds.min.x)`, `Y = round(scaled.ascent() + bounds.min.y)` with `bounds` the glyph's
`px_bounds()` at position (0, 0): exactly MiniCon's `font_raster.rs`. Glyph 0 (an unmapped code
point) and a glyph without outline print `w 0 h 0 x 0 y 0` and no bitmap lines, as MiniCon treats
glyph 0 as missing.

Faces in order: `ttf` (mk_ttf face 0), `otf` (mk_otf face 0), `cid` (mk_otf_cid face 0), `ttc`
face 0, `ttc` face 1. Code points: 20 2f 41 42 43 4f 51 53 5a 67 6f 3042 4e2d 1f600 (42 and 5a
are unmapped everywhere, 1f600 in the CFF faces). Kern pairs: `A /`, `O A`, `S S`, `A O` (the
last has no entry; the CFF fonts have no kern table, so all four are 0 there).

## Regenerating

Write the four fonts to a directory DIR as `test.ttf`, `test.otf`, `test-cid.otf` and
`test.ttc` (the font check's `--emit DIR`, or any program that calls the four `mk_` functions and
writes the bytes). Then, with fontref built (below) as `FONTREF`, from the repository root:

    CPS="20 2f 41 42 43 4f 51 53 5a 67 6f 3042 4e2d 1f600"
    K="-- kern 41 2f 4f 41 53 53 41 4f"
    { FONTREF DIR/test.ttf 0 ttf 9 16 23 40 -- $CPS $K
      FONTREF DIR/test.otf 0 otf 9 16 23 40 -- $CPS $K
      FONTREF DIR/test-cid.otf 0 cid 9 16 23 40 -- $CPS $K
      FONTREF DIR/test.ttc 0 ttc 9 16 23 40 -- $CPS $K
      FONTREF DIR/test.ttc 1 ttc 9 16 23 40 -- $CPS $K
    } > pkgs/font/fixtures/expected.txt

The fonts were checked when this file was made with fontTools 4.69.1 (`ttx` decodes every table;
glyph bounds from drawing every glyph, CFF charstrings and subrs included, equal the `head`,
`glyf` and `hmtx` values above), fontconfig `fc-scan` (all mapped code points listed in the
charset of every face), a table checksum and checkSumAdjustment recomputation, and fontref
itself (`otf`, `cid` and `ttc` face 0 give identical bitmaps; `ttf` and `ttc` face 1 likewise).

## fontref

Build outside the repository, offline once the crates are in `~/.cargo/registry`:

    mkdir -p fontref/src     # Cargo.toml and src/main.rs below
    cd fontref && cargo build --offline --release
    # binary: fontref/target/release/fontref

`Cargo.toml`:

    [package]
    name = "fontref"
    version = "0.1.0"
    edition = "2021"

    [dependencies]
    ab_glyph = "=0.2.33"
    ttf-parser = "=0.25.1"

    [workspace]

`src/main.rs`:

    // fontref: ab_glyph reference rasterization for pkgs/font (cx-pkgs). Test reference only; CI never builds it.
    // Uses ab_glyph 0.2.33 (ttf-parser 0.25.1) exactly as MiniCon's font_raster.rs does.
    //   fontref PATH FACE NAME PX... -- CP... [-- kern CP1 CP2 ...]
    // CP is hex (no 0x). Prints one "font" line, then for each CP and each PX a "glyph" block, then the
    // requested kern pairs. A code point the face maps to glyph 0, or a glyph without outline, prints
    // "w 0 h 0 x 0 y 0" and no bitmap (MiniCon treats glyph 0 as missing).
    use ab_glyph::{Font, FontRef, GlyphId, PxScale, ScaleFont};
    
    fn main() {
        let args: Vec<String> = std::env::args().collect();
        if args.len() < 6 {
            eprintln!("usage: fontref PATH FACE NAME PX... -- CP... [-- kern CP1 CP2 ...]");
            std::process::exit(2);
        }
        let data = std::fs::read(&args[1]).expect("read font");
        let face: u32 = args[2].parse().expect("face index");
        let name = &args[3];
        let mut parts = args[4..].split(|a| a == "--");
        let pxs: Vec<f32> = parts.next().unwrap().iter().map(|s| s.parse().expect("px")).collect();
        let cps: Vec<u32> = parts
            .next()
            .unwrap_or(&[])
            .iter()
            .map(|s| u32::from_str_radix(s, 16).expect("hex code point"))
            .collect();
        let kern: Vec<u32> = parts
            .next()
            .unwrap_or(&[])
            .iter()
            .skip(1) // the word "kern"
            .map(|s| u32::from_str_radix(s, 16).expect("hex code point"))
            .collect();
        let font = FontRef::try_from_slice_and_index(&data, face).expect("parse font");
        println!(
            "font {} face {} upem {} asc {:.1} desc {:.1} gap {:.1}",
            name,
            face,
            font.units_per_em().unwrap_or(0.0),
            font.ascent_unscaled(),
            font.descent_unscaled(),
            font.line_gap_unscaled()
        );
        for &cp in &cps {
            let ch = char::from_u32(cp).expect("scalar value");
            for &px in &pxs {
                let scaled = font.as_scaled(px);
                let glyph_id = scaled.glyph_id(ch);
                let adv = scaled.h_advance(glyph_id);
                let head = format!("glyph {} {:x} {} gid {} adv {:.4}", name, cp, px, glyph_id.0, adv);
                let outlined = if glyph_id == GlyphId(0) {
                    None
                } else {
                    scaled.outline_glyph(glyph_id.with_scale(PxScale::from(px)))
                };
                let Some(outlined) = outlined else {
                    println!("{} w 0 h 0 x 0 y 0", head);
                    continue;
                };
                let bounds = outlined.px_bounds();
                let width = bounds.width() as u32;
                let height = bounds.height() as u32;
                let mut alpha = vec![0u8; (width * height) as usize];
                outlined.draw(|x, y, coverage| {
                    if x < width && y < height {
                        alpha[(y * width + x) as usize] = (coverage.clamp(0.0, 1.0) * 255.0).round() as u8;
                    }
                });
                println!(
                    "{} w {} h {} x {} y {}",
                    head,
                    width,
                    height,
                    bounds.min.x.round() as i32,
                    (scaled.ascent() + bounds.min.y).round() as i32
                );
                for row in alpha.chunks(width.max(1) as usize) {
                    let mut line = String::with_capacity(row.len() * 2);
                    for b in row {
                        line.push_str(&format!("{:02x}", b));
                    }
                    println!("{}", line);
                }
            }
        }
        for pair in kern.chunks(2) {
            if pair.len() != 2 {
                break;
            }
            let a = font.glyph_id(char::from_u32(pair[0]).unwrap());
            let b = font.glyph_id(char::from_u32(pair[1]).unwrap());
            println!("kern {} {:x} {:x} {:.1}", name, pair[0], pair[1], font.kern_unscaled(a, b));
        }
    }
