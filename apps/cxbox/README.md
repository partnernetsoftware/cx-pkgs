# `cxbox`

`cxbox` is the set of ordinary commands that scripts use, in one multi-call program, so that a machine without them (a plain Windows
install) can still run ordinary shell scripts. Each applet is written from the specification and the observed behaviour of the usual
implementations, in the C locale (a byte is a character); its output is compared with GNU coreutils in `tests/check-cxbox.cx`.

```
cx apps/cxbox/cxbox.cx -o cxbox
cxbox APPLET [ARG]...        run the applet
cxbox --list                 the applet names
cxbox --has NAME             exit 0 when NAME is an applet
```

Started under an applet's name (a copy or link called `seq`, `seq.exe`), the program runs that applet.

| Applet | Options |
| --- | --- |
| `basename` | `basename NAME [SUFFIX]`, `-a`, `-s SUFFIX`, `-z` |
| `dirname` | several operands, `-z` |
| `seq` | `[FIRST [INCR]] LAST`, decimals, `-w`, `-s SEP` |
| `wc` | `-l -w -c -m`, the column widths GNU wc uses |
| `head` | `-n N` / `-N` / `-n -N` (all but the last N), `-c N`, `-q`, `-v` |
| `tail` | `-n N` / `-N` / `-n +N`, `-c N` / `-c +N`, `-q`, `-v` (no `-f`) |
| `tee` | `-a`, `-i` |
| `tr` | `-c -d -s -t`, ranges, classes `[:alpha:]`, `[c*n]`, `\\n`-style and octal escapes |
| `cut` | `-b -c -f` lists (`N`, `N-M`, `-M`, `N-`), `-d`, `-s`, `--complement` |
| `cp` | `-r -R -a -f -n -v -p`, several sources into a directory, `-t DIR`, `-T`; links copied as links |
| `mv` | `-f -n -v`, `-t DIR`, `-T`; across volumes it copies and removes (trees included) |
| `env` | `-i -0 -u NAME`, `NAME=VALUE`, runs a utility (127 not found, 126 not runnable) |
| `echo` | `-n -e -E`; the command an `xargs` or `env` falls back to when the system has none |
| `xargs` | `-0 -t -r -n N -L N -I STR -E STR`, quotes and backslashes in the input; 123/124/125/126/127 as POSIX |
| `date` | `-u -d TEXT -r FILE -I[FMT] -R +FORMAT`; TEXT is `now`, `@SECONDS` or `YYYY-MM-DD[ T]HH:MM[:SS][Z]`; `%s %:z %U %W %V %G %g` on top of strftime; setting the clock is refused |
| `od` | `-A n o d x`, `-t a c d o u x` with sizes, `-b -c -d -o -x`, `-j -N -v`, repeated lines as `*` |
| `diff` | normal, `-u`/`-U N`, `-q -s -i -b -w -r`; files, `-` for standard input, directories, a file against a directory |
| `true` `false` | exit 0 / 1 |
| `cmp` | `-s -l -n N`, two files or `-` for standard input; the first difference by byte and line |
| `stat` | `-c FORMAT` (`%n %N %s %b %o %a %A %f %F %u %g %U %G %h %i %d %t %T %x %y %z %w %X %Y %Z %W %%`), `-L`, `-t`, the plain report |
| `which` | `-a`, searches `PATH` (`PATHEXT` names on Windows) |
| `mktemp` | `-d -u -p DIR --suffix=S`, a template ending in `XXXXXX` |
| `tac` `rev` | lines last to first; each line backwards by characters |
| `yes` | the arguments joined by spaces (or `y`), repeated until the output closes |
| `nl` | `-b -h -f` (`a t n`), `-n` (`ln rn rz`), `-w -s -v -i`, the `\:\:\:` `\:\:` `\:` section lines, several files as one text |
| `paste` | `-d LIST` (with `\n \t \0 \\`), `-s`, `-` operands share standard input |
| `comm` | `-1 -2 -3`; reports `file N is not in sorted order` and exits 1 |
| `fold` | `-w N`, `-s`, `-b`; columns count tabs and backspaces |
| `sha256sum` | `-b -t`, `-c` with `--quiet` and `--status`, standard input as `-` |
| `sha1sum` `sha512sum` | as `sha256sum` |
| `printenv` | `-0`, names (status 1 when one is missing) |
| `sync` `nice` `nohup` | `sync` does nothing; `nice [-n N] CMD` runs the command (the adjustment is not applied; no command prints `0`); `nohup CMD` runs it with SIGHUP ignored |
| `dd` | `if= of= bs= ibs= obs= count= skip= seek=` (sizes with `c w b k M G kB MB GB`), `conv=notrunc,sync,noerror`, `status=none|noxfer`, the records report on standard error |
| `install` | `-d -D -m MODE -t DIR -v` (octal modes) |
| `split` | `-l N`, `-b SIZE`, `-a N`, `-d`; prefix `x` |
| `gzip` `gunzip` `zcat` | `-c -d -f -k -t -1..-9`, `--stdout --decompress --keep --force --test`; several members and gzip made by other programs are read; the output is a gzip member with a fixed header (no stored name or time) |
| `join` | `-1 -2 -j`, `-t C`, `-a N`, `-v N`, `-e STR`, `-o LIST`, `-i`; reports unsorted input as GNU does |
| `jq` | the filter language of jq 1.7 for the usual scripts (see `pkgs/json/jq.cx`): `-r -j -c -s -n -e -S -a -R -f`, `--tab --indent N --arg --argjson --slurpfile --rawfile --args --jsonargs`, `$ENV`, `$ARGS`; exits 3 on a syntax error or a feature outside the subset (`def`, `label`, `input`, destructuring, date and regex-capture functions are named in the message), 5 on a runtime error, 2 on bad input |
| `expand` `unexpand` | `-t LIST` (`N`, `N1,N2,...`, `/N`, `+N`), `-N`, `-i` (expand: leading tabs only), `-a` / `--first-only` (unexpand; `-t` implies `-a`) |
| `cksum` | the POSIX CRC and size (`CRC SIZE NAME`) |
| `truncate` | `-s [+-<>/%]SIZE[K M G T P, KB MB...]`, `-c`, `-r REF`; creates the file unless `-c` |
| `du` | `-a -s -h -k -m -b -c -d N`, `--max-depth`, `--apparent-size`, `-0`; sizes are file sizes in 4 KiB units (`-b`: bytes), a file with several links counts once |
| `shuf` | `-e ARG...`, `-i LO-HI`, `-n N`, `-r`, `-z`, `-o FILE`; the OS random source |
| `factor` | operands or standard input, numbers up to 2^64-1, `-h` / `--exponents` |
| `strings` | `-n N` / `-N`, `-t d|o|x`, `-f`, `-a`; runs of printable characters and tabs |
| `xxd` | the dump, `-p`, `-r` (also `-r -p`), `-c COLS`, `-g BYTES`, `-l LEN`, `-s OFFSET`, `-u`, `-i` |
| `nproc` | `--all`, `--ignore=N`; honours `OMP_NUM_THREADS` and `OMP_THREAD_LIMIT` |
| `hostname` | prints the host name, `-s` the short form (setting it is refused) |
| `cat` | `-n -b -s -E -T -v -A -e -t` |
| `mkdir` `rmdir` | `-p -v -m MODE`; `rmdir -p`, `--ignore-fail-on-non-empty` |
| `rm` | `-r -R -f -d -v`; refuses `.`, `..` and the root |
| `touch` | `-a -c -m -r FILE` |
| `ln` `chmod` `pwd` | `ln -s -f -n -v -t`; `chmod -R` with octal or symbolic modes; `pwd -L -P` |
| `printf` `test` `[` | as XCU; `test` also takes `<` and `>` as the shell does |
| `more` `less` | no terminal to page on: the files (or standard input) as they are |
| `base64` | `-d`, `-i`, `-w COLS` (0: no wrapping) |
| `expr` | `+ - * / %`, comparisons, `|` `&`, `( )`, `length substr index match`, `STRING : REGEX` (anchored, a `\(...\)` group gives its text) |
| `timeout` | `-s SIGNAL`, `-k DURATION`, `--preserve-status`; 124 on a timeout, 137 after a kill |
| `id` `whoami` | `id -u -g -G -n -r`; names from `/etc/passwd` and `/etc/group` when there, else the environment |
| `realpath` | `-e -m -s -q` |
| `uname` | `-a -s -n -r -v -m -o` |
| `sleep` | `NUMBER[smhd]...`, fractions |
| `uniq` | `-c -d -u -i -f N -s N`, input operand |

More applets follow in small steps.

Verification: `cx apps/cxbox/tests/check-cxbox.cx --` (offline).

## With cxsh on Windows

When no directory of `PATH` has a command, cxsh looks for `cxbox` beside itself, then on `PATH`, and runs the command as `cxbox NAME ARG...` if `cxbox --has NAME` says it is an applet. If it is not an applet, cxsh looks for the tool of this repository that does the job, beside itself or on `PATH`: `grep` and `egrep` (`cxgrep`, `-E` for `egrep`), `sed` (`cxsed`), `find` (`cxfind`), `sort` (`cxsort`), `awk` (`cxawk`), `tar` and `pax` (`cxpax`), `diff` (`cxdiff`) when `cxbox` has no `diff`. `type`, `command -v` and `command -V` answer for such a command. So `seq 3 | wc -l` and `grep -r todo src` work with an empty `PATH`, and nothing has to be installed under those names. A program found on `PATH` always wins, and an explicit `PATH` that lacks the directory means "not found" only when the shell has no tool of its own for it.

A whole session of an agent that works on a bare Windows machine (list, search, edit and compare files, unpack an archive, copy, move, clean up) runs in `apps/cxsh/tests/check-cxsh-platform.cx` (agent-session-with-the-shell-and-our-tools) with one directory on `PATH`.
