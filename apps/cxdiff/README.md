# `cxdiff`

`cxdiff` is POSIX diff written in pure `cx` from the text of IEEE Std 1003.1-2024 (the `diff`
utility page) and from E. W. Myers, "An O(ND) Difference Algorithm and Its Variations"
(Algorithmica 1(2), 1986). No diff implementation's source was read. It can be installed under
the name `diff`.

```
cx apps/cxdiff/cxdiff.cx -o cxdiff
./cxdiff [-c|-e|-f|-u|-C n|-U n] [-br] file1 file2
```

`ports/diff` is a different program: a GNU Diffutils port with GNU options. `cxdiff` follows the
standard's text only, as the other `apps/` utilities do (cxawk, cxsed, cxgrep).

## Options

| Option | Meaning |
| --- | --- |
| `-b` | Ignore white space at the end of a line; other runs of white space compare equal |
| `-c` | Copied context, three lines |
| `-C n` | Copied context, `n` lines (`n` a positive decimal integer) |
| `-e` | An `ed` script that turns file1 into file2 |
| `-f` | The `-e` commands in the opposite order, letter first, ranges with a space |
| `-r` | Enter common subdirectories |
| `-u` | Unified context, three lines |
| `-U n` | Unified context, `n` lines (`n` a non-negative decimal integer) |

Option syntax:
- Flags can be grouped (`-bu`).
- `-C` and `-U` take their argument in the same word (`-C5`) or the next one.
- `--` ends the options, and so does the first operand.
- Context sizes over 1000000000 act as 1000000000.

Where the standard leaves a choice:
- Several format options: the last one wins.
- `-b`: white space is space, tab, vertical tab, form feed and carriage return (the POSIX locale).
- Output lines keep their bytes. Under `-u` an unaffected line is written from file1.

## How changes are found

1. **Identities.** Each line gets an integer id: equal lines get equal ids.
   - Lines are hashed to 64 bits. Under `-b` the hash is taken over the normalised text.
   - Equal hashes are confirmed byte by byte, so ids are exact.
   - The common first and last lines are matched before this, so near-identical files cost little.
2. **Removal of one-sided lines.** Lines that occur in only one file are taken out; they are in no common subsequence.
3. **Myers' algorithm, linear space.**
   - Forward and backward greedy searches over the diagonals meet in a middle snake.
   - The parts before and after the snake are solved the same way, from an explicit stack (no recursion).
4. **Hunks.** The deleted and inserted lines that follow each other form a hunk. Hunks are written in the chosen format.

- **Time:** O((N + M) * D), where D is the number of deleted plus inserted lines. Near-identical files cost little.
  - The exact search is bounded by a work budget of 2^27 diagonal steps per pair of files (about 4 s measured).
  - After the budget, each middle-snake search stops at D = 256, so the rest costs O((N + M) * 256).
- **Memory:** O(N + M) beside the file bytes. That covers two diagonal arrays, the line starts, the ids, the change marks, the hash table and the stack. No N x M matrix is built.
- **Minimality.** The standard says the list "should be minimal". The list is the shortest one (a longest common subsequence is kept) unless the work budget is spent.
  - After that, a search that reaches D = 256 cuts at the point furthest from its own corner, on either side, and both parts are solved on their own.
  - The changes still turn file1 into file2, but there may then be more of them than the fewest.
- **Why a total budget, not a limit per search:**
  - An earlier limit of max(4096, 4 * sqrt(n + m)) per search was measured on 50000-line files that differ throughout.
  - With that limit it took 9.4 s and wrote 89582 changed lines. The exact search took 1.7 s and wrote 51250, the minimum.
  - The parts a cut leaves are often more expensive than the search it saved.

## Formats

- **Default:**
  - Command lines: `%da%d`, `%d,%dd%d`, `%dc%d,%d` and so on; a one-line range is a single number.
  - Lines are written as `< line` and `> line`, with `---` between the two sides of a change.
- **`-e`:**
  - The changes come last first, as `Na`, `N,Mc` and `N,Md`, each followed by its text and a line `.`.
  - A text line that is a single `.` is written as `..`. The block ends there, `s/.//` turns that line back into `.`, and a plain `a` goes on with the rest of the text. This is the method the standard's rationale describes.
- **`-f`:** the commands of `-e`, but first change first, with the letter before the numbers (`c2 3`, `a5`, `d7`). A lone `.` is written the same way as under `-e`.
- **`-c`/`-C n`:**
  - Header lines: `*** file1 date` and `--- file2 date`, where the date is `date "+%a %b %e %T %Y"` in local time (`TZ`).
  - Each hunk is `***************`, then `*** a,b ****` and `--- a,b ----`. A one-line or empty range is written as its ending line number, and an empty range ends at the line before it.
  - Markers: two spaces for unaffected lines, `- ` deleted, `! ` changed, `+ ` added.
  - Changes with at most 2n unaffected lines between them share a hunk (the merged 4.3 BSD form that the rationale allows).
  - A side without changes in a hunk writes only its range line.
- **`-u`/`-U n`:**
  - Header lines: `--- file1\tYYYY-MM-DD HH:MM:SS.nnnnnnnnn +hhmm` and `+++ ...`. The fraction always has nine digits, and the zone is `%z` of the local time.
  - Hunks are `@@ -r +r @@`. A range is the start line alone for one line, `s,0` with s the line before for an empty range, and `s,count` otherwise.
  - Unaffected lines start with a space (an empty one too). Deleted lines start with `-`, and added lines with `+`; all deleted lines of a change come before its added lines.
  - Changes with at most 2n unaffected lines between them share a hunk.
- **Last line without a newline:** the line is written, then `\ No newline at end of file`, in the default, `-c` and `-u` formats. An `ed` script cannot express a missing newline, so `-e` and `-f` write the line with one.
- **Standard input:** named `-`, and dated now.
- **Binary files:** a file holding a NUL byte is not a text file. If its bytes differ from the other file's, the output is `Files X and Y differ`.

## Directories

- **Pairing.** Both operands directories: their entries are paired by name, in byte order.
  - An entry in one directory only: `Only in DIR: NAME`.
  - Two subdirectories: `Common subdirectories: DIR1/NAME and DIR2/NAME`. With `-r` they are compared at once, so the output is depth first in name order.
  - Two regular files that differ: `diff OPTIONS PATH1 PATH2` (the options as given, `diff PATH1 PATH2` without any), then the differences.
  - A directory and a regular file: `File X is a directory while file Y is a regular file` (or the reverse), counted as a difference.
  - Block and character special files, FIFOs and sockets are never opened: `File X and file Y are not compared (special file)`. This does not change the exit status.
- **Symbolic links** in a directory are followed (the standard says nothing about them): a link to a file is compared as that file, and with `-r` a link to a directory is entered. Each directory entered is checked against its ancestors on the same side by device and inode. A directory that is its own ancestor is reported, `PATH: directory loop: an ancestor of itself`, and skipped, and the exit status becomes 2 (the standard asks for a diagnostic and a recovered position).
- **One operand a directory:** the other operand is compared with the file of the same last name inside it. When they differ, the output starts with `diff OPTIONS PATH1 PATH2` using the paths compared. Standard input cannot be compared with a directory.
- **File operands** must be regular files or `-` for standard input. A special file supplied directly or found as the same-named file in a directory is refused with `PATH: not a regular file` and exit status 2.
- **Paths** are written relative to the operands as given (`d1/` gives `d1/a`).

## Limits

| Limit | Value | Past it |
| --- | --- | --- |
| Bytes per input file | 1073741824 (1 GiB) | `PATH: larger than 1073741824 bytes`, exit 2 (a regular file is refused by its size before it is read) |
| Lines per input file | 16777216 (2^24) | `PATH: more than 16777216 lines`, exit 2 |
| Directories entered below an operand (`-r`) | 1024 deep | `PATH: directories nested more than 1024 deep`, that directory skipped, exit 2 |
| Exact search work per pair of files | 2^27 diagonal steps | not an error: after it, searches that reach D = 256 cut (see Minimality) |

The line limit keeps line numbers and diagonal indices in 32-bit integers. At the limit the memory
is about 40 bytes per line, beside the files' bytes.

## Exit status

- `0`: no differences (directory summaries such as `Common subdirectories` may still be written).
- `1`: differences were found and written.
- `2`: an error. The causes are a usage error, a file that cannot be opened or read, a limit, a directory loop and an output error. Comparison goes on with the other entries of a directory.

## Verification

`cx apps/cxdiff/tests/check-cxdiff.cx --` (offline) with `check-cxdiff-random.cx` and
`check-cxdiff-random2.cx` beside it. The two others run the random pairs of
that same program (it takes `CXDIFF_CHECK_PART=random`, `random2` or `all`): the pairs start
`cxdiff` 2,030 times, and where starting a process is slow the three parts need a time limit
each.
- **Table:** 108 cases built from the standard's text, covering every format, `-b`, ranges and context merging, missing newlines, lone `.` lines, directories, standard input, errors and option syntax.
- **Replay:** 290 random pairs of files (three generators, fixed seeds). The output in each of seven formats (default, `-u`, `-c`, `-e`, `-f`, `-U0`, `-C1`) is applied to file1 by appliers written in the suite, and must give file2. The default format must change exactly n + m - 2*LCS lines, with the LCS from a quadratic table in the suite.
- **Links, special files and binary files:** links followed, a link loop reported, FIFOs skipped in directory pairs and refused as file operands, NUL files.
- **Limits:** one past each limit is an error; the line and depth limits are also run at the boundary. The 1 GiB file is sparse and the run gets 512 MiB of address space, so the file must be refused by its size, unread.
- **Exact search past D = 256:** a 600-line block moved in 2000 lines (every third line `}`) must give exactly 1200 changed lines, as GNU `diff --minimal` does; a search that cut at D = 256 gives 2132.
- **Work budget:** 40000 lines against the same lines reversed (an exact search would take 1.6 * 10^9 diagonal steps).
  - With the budget it must finish in 20 s (4.3 s measured); without it, it takes 50 s.
  - The output must replay.

When `/usr/bin/diff` exists the table is also run with it, and the agreement is printed as a
record only. GNU diff differs where it writes other `-c` dates, refuses conflicting formats, does
not write `Common subdirectories` under `-r`, or words its messages differently.
