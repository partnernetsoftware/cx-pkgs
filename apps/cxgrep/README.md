# `cxgrep`

`cxgrep` is POSIX grep written in pure `cx` from the text of IEEE Std 1003.1-2024 (the `grep`
utility page). It can be installed under the name `grep`.

```
cx apps/cxgrep/cxgrep.cx -o cxgrep
./cxgrep [-E|-F] [-c|-l|-q] [-insvx] -e pattern_list [-e pattern_list]... [-f pattern_file]... [file...]
./cxgrep [-E|-F] [-c|-l|-q] [-insvx] [-e pattern_list]... -f pattern_file [-f pattern_file]... [file...]
./cxgrep [-E|-F] [-c|-l|-q] [-insvx] pattern_list [file...]
```

`ports/grep` is a different program: a GNU-style port with `-o`, `-w` and context lines.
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
| `-r`, `-R` | Search the files under each directory operand, in name order, without following links (`.` when there is no operand; file names then come without `./`). A GNU extension |
| `-H`, `-h` | Always / never write the file name in front of a line. A GNU extension |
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
- **Lazy DFAs:** each pattern's DFA is limited, and going past a limit never changes the output:

| Limit | Value | Past it |
| --- | --- | --- |
| States of a pattern's DFA | 4096 (`DFA_STATES`) | the run goes on line by line |
| Memory of a pattern's DFA | 64 MiB (`DFA_BYTES_MAX`) | fewer states, down to 64, then no DFA |
| Memory of all DFAs | 256 MiB (`DFA_BYTES_ALL`) | later patterns get no DFA |

## Speed

The input is read 1 MiB at a time, and each read's complete lines are searched as one block.

- **Needles:** each pattern may have needles, byte strings of which every line it matches contains one:
  - for `-F`, the string itself;
  - for an RE, the required literal of `pkgs/regex`'s prefilter, or else its literal set (`rx_prefilter_set`: `while` and `switch` for `while|switch`), one needle per literal;
  - for a back-reference pattern, the literal of its pre-test;
  - in each case, at most the first 64 bytes.
- **Literal sets:** a pattern with a literal set also gets a lazy DFA. Its needles find the lines, the DFA tells whether a line they found matches, and the matcher decides when the DFA has run out of states.
- **Block search:** when every pattern has a needle, the block is searched for the needles, not line by line. Lines with no needle are never matched: they are only counted (`-n`, `-v -c`) or copied (`-v`).
- **Matching:** only a line that holds a needle is matched, and only the patterns whose needles (or DFA) landed in it are tried. When the needle is the whole pattern (a fixed string, or an RE that is one literal) and there is no `-x`, the line is selected without running the matcher.
- **How a needle is found:** the counts of the first 64 KiB of input pick the needle's rarest byte.
  - If that byte is rarer than 1 in 256, it is looked for 32 bytes at a time (64-bit words, with a zero-byte test that may flag extra bytes but never misses one); each flag is then checked.
  - Otherwise the needle is found with Horspool.
  - A one-byte needle is found a word at a time.
  - Under `-i`, OR 0x20 folds both cases of a letter.
- **Lazy DFA:** a pattern without a needle and without back-references (a class, an alternation) gets a lazy DFA of `pkgs/regex`. It is built in LINES mode (FULL under `-x`), and finds the next line the pattern matches in the block. A line it finds is selected without the matcher.
- **Several patterns:** the earliest line any needle or DFA finds comes first.
- **DFA out of states:** cxgrep goes on line by line from the line it had reached, for the rest of the run. Its output is the same, with no line repeated or skipped.
- **Without needles or DFAs:** a null pattern, a back-reference pattern without a literal, or a pattern whose DFA would pass the memory limits means every line is matched. Line ends are still found a word at a time.
- **Output modes:** `-c`, `-l` and `-q` never build an output line.

Speed against GNU grep 3.x on 60 MB of `.cx` sources (1.35 million lines, `LC_ALL=C`). Both write their output to a file, because GNU grep stops at the first match when its output is `/dev/null`.

The host was shared, with a load of 10 to 20, so the figures are the lowest CPU time (user plus system) of five runs, and both programs printed the same counts. Times are in milliseconds. The figures are informational only:

M3 changes only the rows without a needle (the last three): see the M3 table below.

| Pattern | M1 (line at a time) | M2 (needles) | GNU grep | M2 / GNU |
| --- | --- | --- | --- | --- |
| `static` | 484 | 131 | 61 | 2.1 |
| `zzqqzz` (no match) | 437 | 56 | 25 | 2.2 |
| `-i RETURN` | 911 | 204 | 101 | 2.0 |
| `-F` five words | 1339 | 606 | 212 | 2.8 |
| `^#pragma` | 521 | 137 | 55 | 2.4 |
| `-v -c x` | 423 | 236 | 58 | 4.0 |
| `-n static` | 518 | 257 | 85 | 3.0 |
| `[0-9][0-9][0-9]` | 1903 | 1863 | 117 | 15.9 |
| `-E 'while\|switch'` | 2669 | 2640 | 57 | 46.3 |
| `\(ab\)\1` | 3250 | 3082 | 70 | 44.0 |

M3 (lazy DFA), the same way, in another session (load 6 to 9):

| Pattern | M2 | M3 | GNU grep | M3 / GNU |
| --- | --- | --- | --- | --- |
| `[0-9][0-9][0-9]` | 1844 | 307 | 117 | 2.6 |
| `-E 'while\|switch'` | 2607 | 303 | 54 | 5.6 |
| `static` (a needle, unchanged) | 126 | 131 | 60 | 2.2 |

- **The DFA loop:** about 8 ns per byte built by cx, because each step's load depends on the previous one.
- **Classes:** most bytes are skipped from a state with nothing under way. For `[0-9]...`, they are bytes outside the digits, looked at one by one.
- **Alternation:** `while|switch` stops at every `w` and `s` (3.6% of this text, 2.2 million times). The 8-byte word test of those bytes keeps it at 5.6x; GNU grep searches for the two words themselves.

M4 (literal sets: one needle per branch, the DFA confirms the lines found), the same way (load 7 to 8):

| Pattern | M3 | M4 | GNU grep | M4 / GNU |
| --- | --- | --- | --- | --- |
| `-E 'while\|switch'` | 305 | 155 | 56 | 2.7 |
| `-i -E 'while\|switch'` | 278 | 167 | 66 | 2.5 |
| `'return\|break\|continue'` | 490 | 482 | 180 | 2.6 |
| `[0-9][0-9][0-9]` (no set, the DFA) | 303 | 303 | 113 | 2.6 |

Where the rest of the time goes:
- **No match:** the time is the read plus the 32-byte scan. GNU grep scans with vector instructions. The same scan loop takes 28 ms built by cx, 17 ms with gcc -O0 and 11 ms with gcc -O2.
- **`-F` with several words:** each word is searched on its own.
- **`-n`:** the skipped lines are counted.
- **Patterns without a needle:** in M2 the class and the alternation matched line by line in the engine; M3 gives them the lazy DFA (table above).
- **Back-references:** before the `.*` pre-test they took 85 s.

## Verification

- **Table suite:** `cx apps/cxgrep/tests/check-cxgrep.cx --` builds `cxgrep` and runs 159 checks: 145 table cases, whose expected results come from the standard's text, and generated inputs.
  - **Matchers:** BRE (with back-references and the pre-test), ERE and `-F`, each with `-i`, `-x` and `-v`.
  - **Patterns:** null patterns, and pattern lists from `-e`, `-f` and the operand.
  - **Output and files:** `-c` `-l` `-q` `-n` `-s` and their combinations, file name prefixes, standard input and `-`.
  - **Input edges:** a line without a newline, NUL and high bytes, a line over the back-reference cap.
  - **Needle searches:** a rare needle at the start and at the very end of the input, with `-i` and `-n`; Horspool shifts for uppercase input; one-byte needles; a fixed string longer than its needle; two needles in order; `-x`, which a needle alone never satisfies; `-v`, `-c` and `-n` over skipped lines; lines across the 1 MiB reads.
  - **Exit and syntax:** errors and exit statuses, option syntax, and the standard's examples.
- **GNU grep comparison:** when `/usr/bin/grep` exists, the same table is run with it, and the agreement is printed as a `RECORD` line only. With GNU grep 3.x the differences are:
  - error messages;
  - back-references with `-i` (GNU supports them);
  - `-E` with `-F` (GNU rejects the pair).
