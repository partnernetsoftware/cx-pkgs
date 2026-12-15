# `cxsort`

`cxsort` is POSIX sort written in pure `cx` from the text of IEEE Std 1003.1-2024 (the `sort`
utility page). It can be installed under the name `sort`.

```
cx apps/cxsort/cxsort.cx -o cxsort
./cxsort [-m] [-o output] [-bdfinrsu] [-t char] [-k keydef]... [-S size] [file...]
./cxsort [-c|-C] [-bdfinrsu] [-t char] [-k keydef]... [file]
```

## Options

| Option | Meaning |
| --- | --- |
| `-c` | Check that the one input is sorted; on disorder write `cxsort: FILE:LINE: disorder: TEXT` to stderr and exit 1 |
| `-C` | As `-c` without the message |
| `-m` | Merge inputs that are already sorted |
| `-o output` | Write to `output` instead of standard output; it may be one of the inputs |
| `-u` | Keep one line of each set of lines with equal keys (the first in input order); with `-c`, an equal key is disorder (`duplicate key`) |
| `-b -d -f -i -n -r` | Ordering options for keys without modifiers (or the whole line without `-k`) |
| `-t char` | Field separator |
| `-k keydef` | Sort key, at most 64 |
| `-s` | Extension: no byte-wise last resort, so lines with equal keys stay in input order |
| `-S size` | Extension: bytes of lines per in-memory run (default 64 MiB); a number with `b`, `K` (the default unit), `M` or `G` |

Options may be grouped (`-nr`), and option-arguments may be attached (`-t:`, `-k2,2`,
`-ofile`). Options may also follow operands; `--` ends the options. Operands are files, and `-`
or no operand is standard input. A file that cannot be opened is an error (exit 2) before any
output is written; with `-o` the output file is not touched then.

## Ordering

- **Locale.** The C locale: bytes are characters and collate by unsigned value. The `LC_*`
  variables are not consulted.
- **Keys.** Keys are compared in command-line order. When all keys are equal, the whole lines
  are compared byte by byte as the last resort. The last resort is reversed by a global `-r`,
  and is skipped with `-u` or `-s`.
- **Modifiers.** A key with any modifier (`b d f i n r`, on its start or end) ignores every
  global ordering option. A key without modifiers takes them all, wherever they appear on the
  command line. With no `-k`, the key is the whole line (with `-b`, from its first non-blank).
- **Stability.** The sort is a merge sort, and runs merge in input order. Lines that compare
  equal keep their input order.
- `-n` reads `[blanks][-]digits[.digits]` from the start of the key and compares the arithmetic
  value exactly, at any length. An empty digit string is zero, and `-0`, `0` and `0.00` are
  equal. Leading zeros do not matter. A `+`, an exponent or a thousands separator ends the
  number (`+5` is zero).
- `-d` compares only blanks (space, tab) and letters and digits.
- `-i` ignores bytes outside 0x20..0x7e.
- `-f` compares `a`..`z` as `A`..`Z`.

## Fields and keys

- **`-t char`.** Each `char` separates two fields and belongs to neither (`a::b` has an empty
  second field).
- **Default fields.** Without `-t`, a field is a maximal run of non-blanks together with the
  blanks before it. The blanks are part of the key unless `b` applies.
- **Key syntax.** A key is `-k field_start[type][,field_end[type]]`:
  - `field_start` is `F[.C]`: character `C` (default 1) of field `F`.
  - `field_end` is `F[.C]`: character `C` of field `F`. With `C` 0 or missing, the end is the
    last character of the field. Without `field_end`, the key runs to the end of the line.
  - With `b` (or a global `-b`), characters are counted from the first non-blank of the field,
    separately for the start and for the end.
- **Edge positions.**
  - Character positions past the end of the line stop at the end of the line.
  - A key whose start is past the end of the line or after its end is empty.
  - A field past the last one is empty (as a start) or the end of the line (as an end).

## Input, output and large files

- **Line ends.** Lines end with a newline. A last line without one is sorted as a line and
  written with a newline. Lines may hold any bytes, NUL included.
- **External sort.** Lines are gathered until `-S` bytes are used. Each run is then sorted and
  written to a temporary directory made under `$TMPDIR` (or `/tmp`). Runs and `-m` inputs are
  merged 16 at a time, in several passes when needed, keeping input order among equal lines.
  A line longer than `-S` is still read whole.
- **Temporary files.** They are removed when `cxsort` exits, also after an error, `SIGINT`,
  `SIGTERM`, `SIGHUP`, and `SIGPIPE` (a closed output pipe ends `cxsort` quietly with status
  141).
- **`-o` onto an input.**
  - Without `-m`, all input is read before the output is opened.
  - With `-m`, an input that is the output file (same device and inode) is first copied to a
    temporary file.
  - The output file is opened with truncation (not replaced by a new file).

## Exit status

| Code | Meaning |
| --- | --- |
| 0 | Success, or the input is sorted under `-c`/`-C` |
| 1 | Disorder (or, with `-u`, an equal key) under `-c`/`-C` |
| 2 | A usage error, an input that cannot be read, an output that cannot be written, or no memory |
| 128+N | Ended by signal N after removing the temporary files |

## Limits and differences

- **Caps.** 64 `-k` options; more is a usage error.
- **Not implemented:**
  - locales other than C;
  - `+pos1 -pos2` keys;
  - the GNU extensions `-g -h -M -R -V -z -T`, `--parallel`, long options, `-k` options beyond
    64, and `-S` percentages.
- **Against GNU coreutils 8.32** (`LC_ALL=C`):
  - The test table agrees on every ordering, merge, check and output case.
  - It differs only in the wording of usage diagnostics, and in that GNU accepts its own
    extensions (such as `-z`) and more than 64 keys.

## Verification

`cx apps/cxsort/tests/check-cxsort.cx --` builds `cxsort` and runs about 170 table cases. Their
expected values come from the standard's text (C locale). They cover every bullet above,
including the standard's own examples (the `-t "|"` and `/etc/passwd` sorts, `-k 2.2b,2.2b`,
`-um -k 3.1,3.0`, and the tab/space `-c -k 2` note). Every case runs with `TMPDIR` pointing at
an empty directory, which must be empty again afterwards.

Generated cases:
- 20000 lines sorted with `-S 1k` (hundreds of runs, several merge passes) must equal the
  in-memory result for seven key sets.
- With `-s` and with `-u`, the output must equal an order computed in the test.
- `-o` onto the input, a line longer than the buffer, and `SIGTERM` and `SIGPIPE` while runs
  exist.

When `/usr/bin/sort` exists the table is also run with it (`LC_ALL=C`), and the agreement is
printed as a `RECORD` line only.
