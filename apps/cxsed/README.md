# `cxsed`

`cxsed` is POSIX sed written in pure `cx` from the text of IEEE Std 1003.1-2024 (the `sed`
utility page). It can be installed under the name `sed`.

```
cx apps/cxsed/cxsed.cx -o cxsed
./cxsed [-En] script [file...]
./cxsed [-En] [-e script]... [-f script_file]... [file...]
```

## Options

| Option | Meaning |
| --- | --- |
| `-n` | No automatic output (also `#n` as the first two characters of the script) |
| `-e script` | Add a script piece; consecutive `-e` pieces are joined with a newline |
| `-f file` | Add the script in `file` (`-` is standard input) |
| `-E` | EREs instead of BREs (`-r` is accepted as the same option) |
| `-i[SUFFIX]` | Edit the files in place (a GNU extension): the output of each file goes to a new file that replaces it; line numbers and `$` count per file; with SUFFIX the old file is kept under its name plus SUFFIX (a `*` in SUFFIX stands for the base name) |

Options may be grouped (`-ne p`). File operands are read in order; `-` is standard input,
and with no operands standard input is read. A file that cannot be read is reported and
skipped, and the exit status becomes 2.

## Addresses

- A line number (cumulative over the files), `$` (the last line of the last file that has
  lines), `/RE/` or `\cREc` with any delimiter `c`. `\c` inside the RE is the delimiter
  itself, and the delimiter inside a bracket expression does not end the RE.
- `addr1,addr2` ranges: the second address is checked from the line after the first match.
  A second address that is a line number not greater than the line where the range
  started selects one line. Ranges start again after they end.
- `!` after the addresses negates them. Line number 0 is an error.

## Commands

`{ } a b c d D g G h H i l n N p P q r s t w x y : = #` with the address limits of the
standard (`a i q r =` take one address; `: }` and comments none).

- `a`, `i`, `c` take `\` newline and text, `\` and text on the same line, or text on the
  same line. A backslash-newline continues the text, `\\` is a backslash, and leading
  blanks of text lines are kept. `c` on a range writes its text at the end of the range
  (on every selected line when negated).
- `a` text and `r` files are written at the end of the cycle (after the automatic output),
  or before `n`, `N`, `c`, `d`, `D` fetch input, and just before `q` runs (so before the
  pattern space that `q` writes), in the order the commands ran. A missing `r` file is empty.
- `b`, `t` and `:` labels end at a newline or `;`, with trailing blanks removed; a missing
  label is an error. `t` branches if a substitution was made since the last line was read
  (by the cycle, `n` or `N`) or since the last `t`.
- `D` deletes up to the first newline and starts the next cycle without reading input
  when a newline was there. `n` at the end of input stops after the automatic output. `N`
  at the end of input stops without writing the pattern space, as the standard says.
- `l` writes `\\ \a \b \f \r \t \v`, `\n` for a newline, `\ooo` for other non-printable
  bytes, and `$` at the end. It folds lines at 69 characters plus a backslash and never
  splits an escape.
- `w` files (also `s///w`) are created and truncated before input is read; the same name
  shares one file. `/dev/stdout` and `/dev/stderr` are the standard streams.
- `y/abc/xyz/` takes `\\`, `\n` and `\delim`. Different lengths or a repeated character in
  the first string are errors.

## Substitution

`s/RE/replacement/flags` with any delimiter except backslash and newline.

- The replacement: `&` is the match and `\1`..`\9` are the groups (empty when a group did
  not take part). `\&` is a literal `&`, `\` newline or `\n` is a newline, and `\c` is `c`.
  A reference to a group the RE does not have is an error.
- Flags: `g`, `p`, a number `N` (the Nth match), `N` with `g` (the Nth and every later
  match), `i`/`I` (ignore case), and `w file` (last).
- Matches are leftmost-longest. An empty match right after the previous match does not
  count (`s/b*/-/g` on `abc` gives `-a-c-`). `^` only matches at the start of the pattern
  space, also with `g`.

## Regular expressions

- **BREs** use pkgs/regex `rx_compile_bre_flags` with `RX_DOTALL`, so `.` and bracket
  expressions match the newlines that `N` and `G` add. `\(\)`, `\{m,n\}`, the `[:class:]`
  names, and `*` at the start being literal all follow the standard.
- **BREs with back-references** (`\(.\)\1`) use `rx_compile_bre_backref_spans` and
  `rx_bre_backref_find_longest`. They are limited to 64 KiB pattern spaces, 4096 states
  per start position and 4194304 steps per search, and exceeding a limit is an error.
- **EREs** (`-E`) use `rx_compile_ere`. A backslash inside a bracket expression is an
  ordinary character, as in POSIX EREs.
- `\n` matches a newline, an empty RE is the last RE used at run time, and `\` before the
  delimiter is the delimiter. When the delimiter is special in the RE syntax (for example
  `.` in `s.a\.b.X.`), the escaped delimiter is the literal character.
- Group spans for `s` come from `rx_match_span` on the leftmost-longest match. Among the
  paths that cover that span, groups follow the first one in priority order.
- **Lazy DFA:** each RE without back-references also gets a lazy DFA of `pkgs/regex`, which
  tells whether a pattern space matches. An address, or an `s` from the start of the pattern
  space, runs the Pike engine only when the DFA finds a match.
  - **Limits:** 1024 states and 4 MiB for one DFA, and 64 MiB for all of them.
  - **Past a limit:** an RE past a limit, or whose DFA runs out of states, uses the Pike
    engine alone, with the same results.

## Output and exit status

- The pattern space is always written with a trailing newline, also when the last input
  line had none (the standard says output lines end with a newline).
- Standard output and `w` files are buffered and flushed at exit.

| Code | Meaning |
| --- | --- |
| 0 | Success |
| 1 | Usage error, script error (`script line N, column M: ...`), or a runtime error (no previous RE, an RE limit) |
| 2 | An input file could not be read (the others were still processed) |
| 4 | A write error |

## Limits

- Caps (going over them is an error): 256 distinct `w` files, line numbers up to 10^12, and
  `s` number flags up to 10^9.
- Not implemented: multibyte locales (bytes are characters), and GNU extensions such as
  `0,/re/`, `addr,+N`, `first~step`, `e`, `F`, `z`, `Q`, `q exit-code`, `-s`,
  `\U`/`\L` in replacements, and comments after a command on the same line.

## Verification

`cx apps/cxsed/tests/check-cxsed.cx --` builds `cxsed` and runs about 250 table cases. They
cover every bullet above, classic scripts (join lines, tac, uniq, cat -s, tail, reversing
characters, comma grouping), and a build in which `cxbuild` pipes through `cxsed` and
`cxawk`. When `/usr/bin/sed` exists the same table is run with it, and the agreement is
printed as a `RECORD` line only.
