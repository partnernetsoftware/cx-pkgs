# `cxbuild`

`cxbuild` is POSIX make written in pure `cx` from the text of IEEE Std 1003.1-2024 (the
`make` utility page). It has no GNU extensions. Invoked under the name `make` (through a
link or a copy), it behaves the same and its messages start with `make:`.

```
cx apps/cxbuild/cxbuild.cx -o cxbuild
./cxbuild [-einpqrstkS] [-f makefile]... [-j maxjobs] [macro[::[:]]=value...] [target...]
```

Without `-f` it reads `./makefile`, else `./Makefile`. Without a target operand it makes
the first target that is neither a special target nor an inference rule.

## Options

| Option | Behavior |
| --- | --- |
| `-f FILE` | Read FILE (repeatable, in order); `-` is standard input |
| `-n` | Print the commands without running them; `+` lines and lines that expand `$(MAKE)` still run; `@` lines are printed |
| `-s` | Do not print commands (as `.SILENT:`) |
| `-i` | Ignore command errors (as `.IGNORE:`) |
| `-k` / `-S` | Keep going with targets that do not depend on a failed one / stop at the first error (default); the last one wins |
| `-q` | Run nothing (except `+` lines); exit 0 if the targets are up to date, 1 if not |
| `-t` | Touch out-of-date targets that have commands instead of running the commands (phony targets are not touched) |
| `-e` | Environment variables override makefile macros |
| `-r` | No built-in inference rules and an empty suffix list |
| `-p` | Print the macros, suffixes, inference rules and targets, then go on |
| `-j N` | Accepted; targets are still updated one at a time |

`MAKEFLAGS` is read before the command line, both as plain letters (`ks`) and as
`-k -s NAME=value` words, and is exported to commands with the options and the command-line
macros (blanks and backslashes escaped with a backslash).

## Makefile language

- **Lines.** Backslash-newline joins lines: outside command lines the pair and the next
  line's leading blanks become one space; inside command lines the backslash and newline are
  kept and one leading tab of the next line is dropped. `#` starts a comment except in command
  lines. Empty lines, blank lines and comment lines do not end a rule.
- **Macros.** `=` (delayed), `::=` (immediate), `:::=` (expanded now, `$$` kept, stored
  delayed), `?=` (only when undefined), `+=` (adds a space and the raw or expanded text,
  depending on the existing macro's flavor), `!=` (shell output: leading white space and one
  trailing newline removed, other newlines become spaces). References: `$(X)`, `${X}`, `$X`,
  `$$`, nested names `$($(N))`, `$(X:.c=.o)` and `$(X:src/%.c=obj/%.o)`.
- **Precedence.** Command line, then `MAKEFLAGS`, then the environment (all variables
  except `MAKEFLAGS` and `SHELL`), then the built-in macros. Makefile definitions replace
  built-in and environment values (the environment wins with `-e`) and never replace the
  command line or `MAKEFLAGS`. Command-line macros are exported to commands.
- **Special macros.** `MAKE` (`argv[0]`, made absolute when it is a relative path with a
  slash), `SHELL` (`/bin/sh`; the `SHELL` environment variable is ignored), `CURDIR`.
- **Internal macros.** `$@ $% $< $? $* $^ $+` and their `D` and `F` forms. For target
  rules `$<` is the first prerequisite and `$*` the target without a known suffix.
- **Rules.** Several targets per rule; command-less rules add prerequisites; a later command
  set replaces an earlier one (with a warning); `;` commands on the target line; command
  prefixes `-`, `@` and `+`.
- **Special targets.** `.DEFAULT`, `.IGNORE`, `.NOTPARALLEL`, `.PHONY`, `.POSIX`,
  `.PRECIOUS`, `.SILENT`, `.SUFFIXES`, `.WAIT` (skipped as a prerequisite); `.SCCS_GET` is
  accepted and ignored.
- **Inference rules.** Double-suffix (`.c.o`) and single-suffix (`.c`) rules searched in
  `.SUFFIXES` order. The implicit prerequisite must exist as a file or be the target of a
  rule. The built-in rules and macros are those of the standard (`.c`, `.sh`, `.c.o`, `.y.o`,
  `.l.o`, `.y.c`, `.l.c`, `.c.a`; `CC=c17`, `CFLAGS=-O 1`, ...), without the XSI SCCS rules.
- **Include.** `include` and `-include` with macro-expanded, blank-separated paths relative
  to the working directory, nested up to 64 levels. A missing file that a rule parsed earlier
  can make is made first ("immediate remaking").

## Execution

- A target is out of date when it is missing, phony, or older than a prerequisite.
  Modification times are compared in nanoseconds, and equal times count as up to date. A target
  that does not exist after its rule ran counts as newer than anything.
- Each command line runs as `$(SHELL) -ec LINE`, or as `$(SHELL) -c LINE` when its errors are
  ignored. The line is echoed first unless it is silent.
- A failing command stops `cxbuild` with exit status 2. With `-k`, other targets that do not
  depend on it are still made.
- On `SIGHUP`, `SIGINT`, `SIGQUIT` or `SIGTERM` while a command runs, the signal is passed to
  the command. The target being built is then removed if its modification time changed,
  unless it is phony, precious or a directory, and `cxbuild` exits 2. Otherwise `cxbuild`
  re-raises the signal.
- Errors carry `file:line` where there is one: syntax errors, missing include files,
  `don't know how to make 'x' (needed by 'y')`, circular dependencies, recursive macros, and
  failing commands.

## Exit status

| Code | Meaning |
| --- | --- |
| 0 | Success (or, with `-q`, everything up to date) |
| 1 | With `-q`: a target is out of date |
| 2 | An error: syntax, missing makefile or rule, failed command, cycle |

## Limits

- Not implemented: archive members `lib(member.o)` (taken as plain names), XSI SCCS lookups,
  parallel builds (`-j` is accepted and ignored), GNU make extensions (functions, `%` pattern
  rules, `:=`, double-colon rules).
- Windows is refused (POSIX make needs a POSIX shell).
- Caps: include nesting 64, macro expansion depth 1000, prerequisite chain depth 5000,
  `!=` output 1 MiB, makefile size 64 MiB; going over them is an error.

## Verification

```
cx apps/cxbuild/tests/check-cxbuild.cx --
```

The check builds `cxbuild` with `$CX_DRIVER` (default `cx`). It runs a table of small
makefiles, each in its own directory with file times set through std, and checks the exit
code, standard output, diagnostics and files left behind. It also checks signal cleanup
(plain and `.PRECIOUS`), the `make` invocation name, and the self-hosting fixture
`tests/fixtures/selfhost.mk.txt`, which builds three cx-pkgs checks with `cx`: their outputs
must equal direct runs, and a second run must do nothing. When `/usr/bin/make` exists, the
same table is run with it and the number of agreeing cases is printed as a record only.
