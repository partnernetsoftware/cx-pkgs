# `cxgrep`

`cxgrep` is POSIX grep written in pure `cx` from the text of IEEE Std 1003.1-2024 (the `grep`
utility page). It can be installed under the name `grep`.

```
cx apps/cxgrep/cxgrep.cx -o cxgrep
./cxgrep [-E|-F] [-c|-l|-q] [-insvx] -e pattern_list [-e pattern_list]... [-f pattern_file]... [file...]
./cxgrep [-E|-F] [-c|-l|-q] [-insvx] [-e pattern_list]... -f pattern_file [-f pattern_file]... [file...]
./cxgrep [-E|-F] [-c|-l|-q] [-insvx] pattern_list [file...]
```

`ports/grep` is a different program: a GNU-style port with `-r`, `-o`, `-w` and context lines.
`cxgrep` follows the standard's text only, as the other `apps/` utilities do (cxawk, cxsed).

## Options

| Option | Meaning |
| --- | --- |
| `-E` | Patterns are EREs |
| `-F` | Patterns are fixed strings |
| `-c` | Write a count of selected lines per file |
| `-e pattern_list` | Patterns, separated by newlines |
| `-f pattern_file` | Patterns, one per line |
| `-i` | Ignore case (ASCII letters) |
| `-l` | Write the name of each file with a selected line, once |
| `-n` | Precede each line with its line number in its file |
| `-q` | Write nothing; exit 0 at the first selected line |
| `-s` | No messages for files that do not exist or cannot be read |
| `-v` | Select the lines that match no pattern |
| `-x` | A pattern must match the whole line |

Option syntax:
- Options follow the Utility Syntax Guidelines: flags can be grouped (`-in`).
- `-e` and `-f` take their argument in the same word (`-eabc`) or the next one.
- `--` ends the options, and so does the first operand.

Where the standard leaves a choice:
- `-E` and `-F` together: the last one wins.
- `-c`, `-l` and `-q` together: `-q` wins over `-l`, and `-l` wins over `-c` (the order of the STDOUT section).

## Patterns

- **Pattern lists:** the value of `-e` and the `pattern_list` operand is split at newlines. Two adjacent newlines give a null pattern, and so does a trailing newline (the patterns are *separated* by newlines).
- **`-f` files:** one pattern per line. The last newline ends the last pattern and adds no null pattern, and an empty file adds no patterns. The patterns from all `-e` and `-f` options are used together.
- **Null pattern:** matches every line. With `-x` it matches only empty lines.
- **BREs:** `rx_compile_bre_flags` of `pkgs/regex`, which uses the required-literal prefilter.
  - Patterns with back-references (`\1`..`\9`) use the library's bounded back-reference backend.
  - Each line is first tested with the pattern's `\N` widened to `.*`. A line that fails this cannot match, so it skips the backtracking.
  - GNU's `\|`, `\+` and `\?`, which the standard leaves undefined, are accepted as the library compiles them.
- **EREs:** `rx_compile_ere`.
- **`-F`:** compares bytes.
- **`-i`:** folds ASCII letters with every matcher. Back-references with `-i` are refused, because the back-reference backend does not fold case.
- **Locale:** bytes are characters (POSIX locale). NUL and bytes above 127 are ordinary characters.

## Output and exit status

- Input is read as lines. A last line without a newline is still a line, and its output gets a newline.
- **File name prefix:** `file:` when there is more than one file operand (even the same file twice), and not under `-q`.
- **Standard input:** used when there are no file operands, or for the operand `-`. It is named `(standard input)`.
- **Line format:** prefix, then the count for `-c`; otherwise `n:` for `-n` and the line.
- **`-l`:** writes each file's name once and stops reading that file.
- **`-q`:** exits at the first selected line.
- **Exit status:**

| Status | Meaning |
| --- | --- |
| 0 | A line was selected and there was no error |
| 1 | No line was selected and there was no error |
| 2 | An error: a file that cannot be opened or read (or is a directory; `-s` hides its message but not the status), an invalid pattern, a usage error, an output write error, or a line that a pattern with back-references cannot search. Under `-q`, a selected line gives 0 even after such an error (CONSEQUENCES OF ERRORS). |

## Limits

- **Back-reference lines:** a line searched by a pattern with back-references can be at most 65536 bytes, with the library's state and work limits. A longer or too complex line is an error for that file.
- **Multibyte locales:** not implemented; bytes are characters. `-i` folds ASCII only.
- **Speed:** cxgrep is a plain line-at-a-time matcher.

Speed against GNU grep 3.x, on 60 MB of `.cx` sources (1.35 million lines, `LC_ALL=C`, best of three runs, same counts from both). These figures are informational only:

| Pattern | cxgrep | GNU grep | Ratio |
| --- | --- | --- | --- |
| `static` | 0.57 s | 0.08 s | 7.2 |
| `[0-9][0-9][0-9]` | 2.08 s | 0.08 s | 25.7 |
| `-E 'while\|switch'` | 2.77 s | 0.08 s | 34.6 |
| `-i RETURN` | 0.94 s | 0.08 s | 12.2 |
| `-v -c x` | 0.55 s | 0.08 s | 6.5 |
| `-F` five words | 1.35 s | 0.08 s | 17.1 |
| `^#pragma` | 0.61 s | 0.07 s | 8.4 |
| `zzqqzz` (no match) | 0.55 s | 0.10 s | 5.7 |
| `\(ab\)\1` | 3.57 s | 0.08 s | 47 |

- **Fixed per-line cost:** the no-match literal (0.55 s) shows the cost of splitting lines and calling the matcher for each line.
- **Without a required literal** (the class, the alternation), the engine runs on every line.
- **Back-references:** before the `.*` pre-test they took 85 s.

## Verification

- **Table suite:** `cx apps/cxgrep/tests/check-cxgrep.cx --` builds `cxgrep` and runs about 140 table cases, whose expected results come from the standard's text.
  - **Matchers:** BRE (with back-references and the pre-test), ERE and `-F`, each with `-i`, `-x` and `-v`.
  - **Patterns:** null patterns, and pattern lists from `-e`, `-f` and the operand.
  - **Output and files:** `-c` `-l` `-q` `-n` `-s` and their combinations, file name prefixes, standard input and `-`.
  - **Input edges:** a line without a newline, NUL and high bytes, a line over the back-reference cap.
  - **Exit and syntax:** errors and exit statuses, option syntax, and the standard's examples.
- **GNU grep comparison:** when `/usr/bin/grep` exists, the same table is run with it, and the agreement is printed as a `RECORD` line only. With GNU grep 3.x the differences are:
  - error messages;
  - back-references with `-i` (GNU supports them);
  - `-E` with `-F` (GNU rejects the pair).
