# pkgs/vt/fixtures

Expected grids for `check-vt.cx`. They come from an independent reference, never from `vt`
itself: MiniCon's `vt100` 0.16.2 and `vte` 0.15.0 (the `third_party` copies at MiniCon
`253da58`; sha256 of `tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner -cf -
vt100/src vt100/Cargo.toml vte/src vte/Cargo.toml` run in MiniCon's `third_party` is
`30ebcf30c9f0d78e10e47fa7b75366d9da57d03f0cb5f67cb9f59f1bcf4f7889`) with `unicode-width` 0.2.2.
Third-party code is a test reference only: it does not enter cx-pkgs code and CI never builds
it. The reference program `vtref` is kept below as text.

| File | Content |
| --- | --- |
| `families.txt` | grids for the screen families `check-vt` generates (`check-vt --emit` prints them as records) |
| `corpus.rec` | recorded terminal output: `bash-prompt`, `ls-color`, `tput-updates`, `vim-edit`, `vim-screen`, `less-page` |
| `corpus.txt` | grids for `corpus.rec` |
| `vt100-widths.tsv` | every range whose reference width is not 1 (`vtref widths`) |

A record is `vtrec 1 ROWS COLS NAME LEN`, a newline, LEN raw bytes, a newline. A grid block is
`case`, `size`, `cursor` (row, column, hidden), `title` (a tab and the title when there is one), `alt`, a `row` line per non-empty row
(text with trailing spaces cut; `\\`, `\t`, `\n` and other controls escaped) and an `attr` line
per run of cells with a non-default colour or flag (row, first column, count, fg, bg, flags:
bold 1, dim 2, italic 4, underline 8, inverse 32), then `end`.

## Regenerating

From the repository root, with `vtref` built (below) as `VTREF`:

    cx pkgs/vt/check-vt.cx -- --emit | VTREF grids > pkgs/vt/fixtures/families.txt
    VTREF grids < pkgs/vt/fixtures/corpus.rec > pkgs/vt/fixtures/corpus.txt
    VTREF widths > widths.body   # then prepend the three comment lines of vt100-widths.tsv

The corpus was recorded on Linux with `script -q -O FILE -c "stty rows 12 cols 40; CMD"`,
`TERM=xterm-256color`, `LANG=C.UTF-8`, keystrokes piped in with 0.15 s between them; the
`Script started` line and the `Script done` trailer were cut off. `bash-prompt` ran
`env -i TERM=xterm-256color HOME=/nonexistent PS1='\[\e[32m\]demo\[\e[0m\]\$ ' bash --norc
--noprofile -i`; `vim-edit` and `vim-screen` ran `vim -u NONE -N -i NONE` on a 40-line sample
file (`vim-screen` stops inside the editor); `less-page` ran `less -S`.

## Width guard

`vt100` measures width with `unicode-width` 0.2.2 (Unicode 16); `textx.width` is Unicode 17
with the per-code-point rules of `unicode-width` 0.2. `check-vt` refuses any record that prints
a code point where the two disagree, so a family or corpus record can never compare across a
width difference. The ranges that differ today (all context rules of `unicode-width` that one
table cannot express):

| Range | textx.width | vt100 |
| --- | --- | --- |
| U+0605 | 1 | 0 |
| U+070F | 1 | 0 |
| U+0890-U+0891 | 1 | 0 |
| U+08E2 | 1 | 0 |
| U+0D4E | 1 | 0 |
| U+17A4 | 1 | 2 |
| U+17D8 | 1 | 3 |
| U+2D7F | 0 | 1 |
| U+A8FA | 1 | 0 |
| U+111C2-U+111C3 | 1 | 0 |
| U+113D1 | 1 | 0 |
| U+1193F | 1 | 0 |
| U+11941 | 1 | 0 |
| U+11A84-U+11A89 | 1 | 0 |
| U+11D46 | 1 | 0 |
| U+11F02 | 1 | 0 |

## Where vt100 and xterm differ

The families use only sequences both handle the same way; `check-vt` section 6 tests the
xterm-only ones by hand. `vt100` ignores IND, NEL, HTS, TBC, CHT, CBT, HPA, HPR, VPR, HVP,
SCOSC, SCORC, IRM, LNM, DECSTR, DSR, DA, modes 1047 and 1048, and charset designations; it
counts no combining mark it drops at the cell cap, where `vt.screen` counts them in
`vt_screen_dropped`; it wraps only when the
last cell of the line has contents, erases fill with all current attributes, and inserted,
scrolled-in and padded cells are default cells (no background colour erase); its tab stops are
fixed every 8 columns. `vt.screen` follows `vt100` on all of these where both apply.

## vtref

`Cargo.toml` (the `vt100` path is MiniCon's `third_party/vt100`):

    [package]
    name = "vtref"
    version = "0.1.0"
    edition = "2021"

    [dependencies]
    vt100 = { path = "MINICON/third_party/vt100" }
    unicode-width = "=0.2.2"

    [workspace]

`src/main.rs`:

    // vtref: reference grids for pkgs/vt (cx-pkgs plans/vt.md). Test reference only; never built by CI.
    // Uses MiniCon's third_party vt100 0.16.2 and vte 0.15.0 (MiniCon 253da58) with unicode-width 0.2.2.
    //   vtref widths          ranges whose vt100 placement width is not 1 (LO HI W; W -1 = not printed)
    //   vtref grids < F       one grid per record of F; a record is "vtrec 1 ROWS COLS NAME LEN\n",
    //                         LEN raw bytes fed to a fresh vt100::Parser, then "\n"
    use std::io::Read;

    fn color(c: vt100::Color) -> u32 {
        match c {
            vt100::Color::Default => 0,
            vt100::Color::Idx(i) => 0x0100_0000 | u32::from(i),
            vt100::Color::Rgb(r, g, b) => 0x0200_0000 | (u32::from(r) << 16) | (u32::from(g) << 8) | u32::from(b),
        }
    }

    fn esc(s: &[u8]) -> String {
        let mut o = String::new();
        for ch in String::from_utf8_lossy(s).chars() {
            match ch {
                '\\' => o.push_str("\\\\"),
                '\t' => o.push_str("\\t"),
                '\n' => o.push_str("\\n"),
                c if (c as u32) < 0x20 || c as u32 == 0x7f => o.push_str(&format!("\\x{:02x}", c as u32)),
                c => o.push(c),
            }
        }
        o
    }

    fn widths() {
        let w = |cp: u32| -> i32 {
            match char::from_u32(cp) {
                None => 1,
                Some(c) => match vt100::Screen::scalar_width(c) { None => -1, Some(n) => i32::from(n) },
            }
        };
        let mut cp = 0u32;
        while cp <= 0x10FFFF {
            let v = w(cp);
            let mut e = cp;
            while e < 0x10FFFF && w(e + 1) == v { e += 1; }
            if v != 1 { println!("{:04X}\t{:04X}\t{}", cp, e, v); }
            cp = e + 1;
        }
    }

    fn grid(name: &str, rows: u16, cols: u16, input: &[u8]) {
        let mut p = vt100::Parser::new(rows, cols, 0);
        p.set_window_title_tracking(true);
        p.process(input);
        let title = p.take_window_title_update().unwrap_or_default();
        let s = p.screen();
        let (cr, cc) = s.cursor_position();
        println!("case\t{}", name);
        println!("size\t{}\t{}", rows, cols);
        println!("cursor\t{}\t{}\t{}", cr, cc, u8::from(s.hide_cursor()));
        if title.is_empty() { println!("title"); } else { println!("title\t{}", esc(&title)); }
        println!("alt\t{}", u8::from(s.alternate_screen()));
        for r in 0..rows {
            let mut text = String::new();
            let mut runs: Vec<(u16, u16, u32, u32, u32)> = Vec::new();
            for c in 0..cols {
                let cell = s.cell(r, c).unwrap();
                if !cell.is_wide_continuation() {
                    if cell.has_contents() { text.push_str(cell.contents()); } else { text.push(' '); }
                }
                let fl = u32::from(cell.bold()) | (u32::from(cell.dim()) << 1) | (u32::from(cell.italic()) << 2)
                    | (u32::from(cell.underline()) << 3) | (u32::from(cell.inverse()) << 5);
                let (fg, bg) = (color(cell.fgcolor()), color(cell.bgcolor()));
                if fg == 0 && bg == 0 && fl == 0 { continue; }
                match runs.last_mut() {
                    Some(l) if l.0 + l.1 == c && l.2 == fg && l.3 == bg && l.4 == fl => l.1 += 1,
                    _ => runs.push((c, 1, fg, bg, fl)),
                }
            }
            let t = text.trim_end_matches(' ');
            if !t.is_empty() { println!("row\t{}\t{}", r, esc(t.as_bytes())); }
            for (c, n, fg, bg, fl) in runs {
                println!("attr\t{}\t{}\t{}\t{:08x}\t{:08x}\t{:02x}", r, c, n, fg, bg, fl);
            }
        }
        println!("end");
    }

    fn grids() {
        let mut buf = Vec::new();
        std::io::stdin().read_to_end(&mut buf).unwrap();
        let mut at = 0;
        println!("# expected grids; generated by vtref (cx-pkgs plans/vt.md, pkgs/vt/fixtures/README.md):");
        println!("# MiniCon 253da58 third_party vt100 0.16.2 + vte 0.15.0, unicode-width 0.2.2");
        while at < buf.len() {
            let nl = at + buf[at..].iter().position(|&b| b == b'\n').expect("header");
            let head = String::from_utf8(buf[at..nl].to_vec()).unwrap();
            let f: Vec<&str> = head.split(' ').collect();
            assert!(f.len() == 6 && f[0] == "vtrec" && f[1] == "1", "header: vtrec 1 ROWS COLS NAME LEN");
            let rows: u16 = f[2].parse().unwrap();
            let cols: u16 = f[3].parse().unwrap();
            let len: usize = f[5].parse().unwrap();
            let body = &buf[nl + 1..nl + 1 + len];
            assert!(buf[nl + 1 + len] == b'\n', "record must end with a newline");
            grid(f[4], rows, cols, body);
            at = nl + 2 + len;
        }
    }

    fn main() {
        let a: Vec<String> = std::env::args().collect();
        match a.get(1).map(String::as_str) {
            Some("widths") => widths(),
            Some("grids") => grids(),
            _ => { eprintln!("usage: vtref widths | vtref grids < FILE.vtrec"); std::process::exit(2) }
        }
    }
