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
| `uniq` | `-c -d -u -i -f N -s N`, input operand |

More applets (cp, mv, date, sleep, env, xargs, od, ...) follow in small steps.

Verification: `cx apps/cxbox/tests/check-cxbox.cx --` (offline).
