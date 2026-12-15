# `cxsh`

`cxsh` is a POSIX shell written in pure `cx` from the text of IEEE Std 1003.1-2024 (XCU 2
"Shell Command Language", the `sh` utility page and the pages of the built-in utilities). It is
the shell `cxbuild` recipes can run under (`SHELL=cxsh`, commands run as `cxsh -ec`).

```
cx build apps/cxsh/cxsh.cx -o cxsh
./cxsh [-efnuvx] [-o option]... [script [arg...]]
./cxsh [-efnuvx] [-o option]... -c command_string [command_name [arg...]]
./cxsh [-efnuvx] [-o option]... -s [arg...]
```

**POSIX systems only.** cxsh runs on Linux and macOS. On Windows it refuses at start; a Windows
version will be designed separately on process creation (CreateProcess), not by re-executing
the shell with serialized state.

## Scope

- **Non-interactive.** No job control, no command-line editing, no history. `-i` is accepted and
  ignored. Bytes are handled in the POSIX locale.
- **One command at a time.** Input is parsed one complete command, run, then the next is read,
  so `alias` and `set -n` affect what follows. Standard input is read one byte at a time, so a
  utility started by a script read from standard input reads the rest of that input.
- **No other shell.** External utilities are found on `PATH` by cxsh and started with `fork` and
  `execve`. `eval`, `.`, `$( )` and backquotes use cxsh's own parser in the same process or a
  forked copy of it. A file the system cannot execute (`ENOEXEC`) is run as a script by cxsh
  itself (the same executable).

## Language

| Area | Supported |
| --- | --- |
| Quoting | `\`, `'...'`, `"..."`, `$'...'` (2024: `\a \b \e \f \n \r \t \v \\ \' \" \cX \xHH \ooo`), line continuation, `#` comments |
| Here-documents | `<<` and `<<-` (leading tabs removed), quoted delimiters (no expansion), several on one line, inside `$( )` |
| Grammar | simple commands, pipelines, `!`, `&&`, `\|\|`, `;`, `&`, `( )`, `{ }`, `if/elif/else`, `while`, `until`, `for` (with and without `in`), `case` (`;;` and the 2024 `;&`), function definitions with any compound body and redirections |
| Aliases | expanded in command position; a value ending in a blank also checks the next word; no recursion into an alias being expanded |
| Expansions | tilde (`~`, `~/...`, `~login` from `/etc/passwd`, after `=` and `:` in assignments); parameters with `- = ? +` (with and without `:`), `# ## % %%`, `${#x}`, all special parameters; `$( )` and backquotes; `$(( ))`; field splitting by `IFS`; pathname expansion; quote removal |
| Arithmetic | signed 64-bit, C precedence: `( ) + - ~ ! * / % + - << >> < <= > >= == != & ^ \| && \|\| ?:`, `= *= /= %= += -= <<= >>= &= ^= \|=`; decimal, octal (`0`) and hexadecimal (`0x`) constants; variables by name; division by zero is an error |
| Patterns | `* ? [...]` with `!`/`^` negation, ranges and `[:class:]`; quoted characters match themselves; a leading `.` is matched only explicitly in pathnames |
| Redirections | `< > >> >| <& >& <>` with optional descriptor numbers, `n>&-` closes; noclobber (`-C`) refuses to overwrite a regular file |

## Built-in utilities

- **Special:** `:` `.` `break` `continue` `eval` `exec` `exit` `export` `readonly` `return` `set`
  `shift` `trap` `unset`. Assignments before them stay in effect; a redirection or usage error in
  one makes the (non-interactive) shell exit.
- **Regular:** `alias` `cd` `command` `echo` `false` `getopts` `printf` `pwd` `read` `test` `[`
  `true` `type` `umask` `unalias` `wait`.
- **Notes.**
  - `echo` takes `-n` as its first operand and interprets the XSI escapes (`\c` ends output).
  - `printf` supports `%s %b %c %d %i %o %u %x %X %%` with flags, width, precision and `*`;
    floating-point conversions are not supported.
  - `test` adds `-O` and `-G` (owned by the effective user/group), which real scripts use.
  - `read` supports `-r` and `-d delim`.
  - `cd` supports `-L`/`-P`, `-` and `CDPATH`, and keeps `PWD`/`OLDPWD`.
  - `umask` takes octal and symbolic modes, `-S` prints symbolically.
  - `command` supports `-p -v -V`.

## Options

`-a` allexport, `-C` noclobber, `-e` errexit, `-f` noglob, `-n` noexec, `-u` nounset, `-v`
verbose (input lines are written to standard error as they are read), `-x` xtrace (`PS4`, default
`+ `), and with `-o`: those names plus `pipefail` (2024). `-b`, `-h`, `-m`, `ignoreeof`, `nolog`
and `vi` are accepted and have no effect in a non-interactive shell.

`-e` follows XCU 2.8.1 and `set`: a failing simple command, subshell or pipeline ends the shell,
except in an `if`/`while`/`until` condition, after `!`, and in any `&&`/`||` element but the last.
Command substitutions inherit `-e`.

## Exit status

- The status of the last command.
- 127 when a utility is not found, 126 when it is found but cannot be executed.
- 128 + n when a command is ended by signal n.
- 2 for a syntax error or an expansion error (`${x?}`, unset with `-u`, bad arithmetic); the shell
  exits.
- A failed redirection gives 1 for that command (the shell exits for special built-ins).

## Traps and signals

- `trap action condition...` with `EXIT`/`0` and signal names (with or without `SIG`) or numbers:
  `HUP INT QUIT ILL ABRT FPE KILL USR1 SEGV USR2 PIPE ALRM TERM CHLD CONT STOP WINCH`. Numbers are
  those of the running system (std's generated `sys.signalnums` table).
- An action runs between commands, never inside a signal handler (the handler only records the
  signal). A signal that arrives while a foreground utility runs is handled after it finishes.
- `trap '' sig` ignores the signal and the ignoring is inherited by utilities; `trap - sig`
  restores the default. Subshells reset traps that have actions. `KILL` and `STOP` cannot be
  trapped. The `EXIT` action runs once, with `$?` the exit status, also when the shell exits
  because of an error.
- Asynchronous lists ignore `SIGINT` and read standard input from `/dev/null`.

## Limits

- Parser nesting: 6000 grammar levels (over 1000 nested compound commands); deeper input is refused
  as "nesting too deep" with status 2.
- Function and `.` nesting: 1000 levels.
- 64 saved descriptors per redirection scope.
- Not implemented: `times`, `kill`, `fc`, `jobs`, `bg`, `fg`, `ulimit`, `hash`, `LINENO`, and
  detecting signals ignored when the shell started.

## Verification

`cx apps/cxsh/tests/check-cxsh.cx --` builds cxsh and runs a table of cases whose expected output
comes from the standard's text, plus generated cases (a script read from standard input, script
file operands, deep nesting and the nesting cap, a 60-stage pipeline, a 200 KB here-document, a
5000-iteration loop). When `/bin/dash` exists the table also runs with it and differences are
printed as `RECORD` lines only.
