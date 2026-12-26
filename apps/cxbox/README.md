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
| `sleep` | `NUMBER[smhd]...`, fractions |
| `uniq` | `-c -d -u -i -f N -s N`, input operand |

More applets (date, od, diff, ...) follow in small steps.

Verification: `cx apps/cxbox/tests/check-cxbox.cx --` (offline).

## With cxsh on Windows

When no directory of `PATH` has a command, cxsh (POSIX layer, Windows) looks for `cxbox.exe` beside itself, then on `PATH`, and runs the command as `cxbox NAME ARG...` if `cxbox --has NAME` says it is an applet. `type`, `command -v` and `command -V` answer for such a command. So `seq 3 | wc -l` works with an empty `PATH`, and nothing has to be installed under the applet names.
