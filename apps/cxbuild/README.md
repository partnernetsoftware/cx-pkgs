# `cxbuild`

`cxbuild` is POSIX make written in pure `cx` from the text of IEEE Std 1003.1-2024 (the
`make` utility page), with a GNU make compatibility layer written from the GNU make manual
(see [GNU extensions](#gnu-extensions)). Invoked under the name `make` (through a link or a
copy), it behaves the same and its messages start with `make:`.

```
cx apps/cxbuild/cxbuild.cx -o cxbuild
./cxbuild [-einpqrstkSw] [-C dir]... [-f makefile]... [-j maxjobs] [macro[::[:]]=value...] [target...]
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
| `-j N` | Run up to N targets' commands at once (GNU layer; N at most 256); see Parallel builds |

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

## GNU extensions

The extensions are on unless the makefile has the `.POSIX` special target (as its first
non-comment line). After `.POSIX`, cxbuild is plain POSIX make: the conditional lines are
syntax errors, `$(subst ...)` and the other function forms are ordinary macro references,
`X := y` is a rule, and `%` is an ordinary character in target names.

| Area | Supported |
| --- | --- |
| Assignment | `:=` (simple, like `::=`); `override` (wins over the command line; later plain assignments are ignored); `export NAME...`, `export NAME = value` (any operator), `export` alone (export all names made of letters, digits and `_`), `unexport`, `.EXPORT_ALL_VARIABLES`; `sinclude` |
| Conditionals | `ifeq (a,b)`, `ifeq 'a' "b"`, `ifneq`, `ifdef NAME`, `ifndef` (empty values count as undefined), `else`, `else ifeq ...`, `endif`, nesting up to 256; they may sit inside recipes; a skipped branch is not expanded; missing or extra `else`/`endif` are errors with `file:line` |
| Pattern rules | `%.o: %.c` with GNU matching: a pattern without `/` matches the file name part and the directory is put back on the prerequisites; rules whose prerequisites exist or are targets win over rules that need chaining (up to 4 levels); then the shortest stem, then the first defined; `%` match-anything rules come last; a rule with the same target and prerequisites replaces an earlier one, and without commands cancels it; pattern rules are tried before suffix rules; `$*` is the stem |
| Static pattern rules | `targets: target-pattern: prereq-patterns` with `$*` as the stem; targets that do not match are skipped with a warning |
| Functions | `subst patsubst strip findstring filter filter-out sort word words wordlist firstword lastword dir notdir suffix basename addsuffix addprefix join wildcard realpath abspath if or and foreach origin flavor shell error warning info call value eval` |
| `define` | `define NAME` / `endef` with an optional operator (`=`, `:=`, `::=`, `:::=`, `+=`, `?=`, `!=`) and `override`/`export` prefixes; nested `define` lines are counted; the last newline before `endef` is not part of the value; a missing `endef` is an error with `file:line`. A value used in a recipe (canned recipe) gives one shell line per line: prefixes written before `$(NAME)` apply to every line, and each line may add its own |
| `call`, `value`, `eval` | `$(call NAME,a,b)` sets `$(0)`..`$(n)` while `NAME` is expanded, hides higher numbers of an outer call, may recurse, and calls a built-in function when `NAME` is one; `$(value NAME)` is the unexpanded value; `$(eval TEXT)` reads the expansion of `TEXT` as makefile lines (also inside recipes) |
| Options | `-C dir` (repeatable, relative to the previous), `-w` / `--print-directory`, `--no-print-directory` |
| Recursion | `$(MAKE)` sub-makes get the options and command-line macros through `MAKEFLAGS`, exported variables through the environment, and `MAKELEVEL` one higher |

Where GNU make's defaults differ from POSIX, cxbuild keeps the POSIX behaviour even with
the extensions on. Each row is fixed by a case in `tests/check-cxbuild-gnu.cx`; a switch can
be added later if a real project needs the GNU default.

| Behaviour | cxbuild | GNU make |
| --- | --- | --- |
| Shell for command lines | `sh -ec` (errors in the middle of a line stop it) | `sh -c` unless `.POSIX` |
| Directory lines in sub-makes | only with `-C` or `-w` | printed automatically in every sub-make |
| Nothing to do | no message | `make: 'x' is up to date.` |
| `MAKEFLAGS` | `-ks NAME=value` | `ks -- NAME=value` |
| Backslash-newline in macro values | blanks before the backslash are kept (`a  b`) | collapsed to one space |
| `t:: x` | refused | double-colon rule |
| Output under `-j` | grouped per target, printed in the order the targets started | interleaved unless `--output-sync` |
| `-j` in sub-makes | not passed on (`MAKEFLAGS` has no `-j`; a `$(MAKE)` runs serially unless given `-j`) | shared through a job server |

`$(shell ...)` converts newlines to spaces and drops one trailing newline but keeps leading
white space; `!=` also drops leading white space, as POSIX requires.

## Parallel builds

With `-j N` (N > 1) and the GNU layer on, up to N targets are updated at once; `-j 1`,
`.POSIX`, `-n`, `-q`, `-t` and a `.NOTPARALLEL:` without prerequisites keep the one-at-a-time
order. A target starts once all its prerequisites are done. `.WAIT` in a prerequisite list
holds back the prerequisites to its right until those to its left are done, and the
prerequisites of a target named in `.NOTPARALLEL: target...` are made one after another.
Each command line runs with standard input from `/dev/null`; its standard output and error
are collected and printed together when the target is done, in the order the targets started.
After a failure no new commands start (without `-k`); running ones are waited for, then
`cxbuild` exits 2. On a signal it is passed to every running command, every target being
built whose modification time changed is removed (unless phony or precious), and `cxbuild`
exits 2.

## Exit status

| Code | Meaning |
| --- | --- |
| 0 | Success (or, with `-q`, everything up to date) |
| 1 | With `-q`: a target is out of date |
| 2 | An error: syntax, missing makefile or rule, failed command, cycle |

## Limits

- Not implemented: archive members `lib(member.o)` (taken as plain names), XSI SCCS lookups.
  GNU make features not yet implemented: target-specific variables, `vpath`, double-colon
  rules, the job server, `-j` without a number, `-l`, `--output-sync`, and the removal of
  intermediate files made by chained pattern rules.
- `$(realpath)` is std `sy_realpath` (cx 0.5.128 or later: earlier x86_64 code generators
  returned the input unchanged).
- Windows: recipes run with cxsh (cxsh.exe, cxsh.com or cxsh next to cxbuild, else cxsh on PATH); SHELL = /bin/sh means that shell.
- Caps: include nesting 64, macro expansion depth 1000, prerequisite chain depth 5000,
  `!=` output 1 MiB, makefile size 64 MiB, 256 parallel jobs; going over them is an error.
  The expansion depth counts nested function calls and references too (`$(strip $(strip
  ...))`), and expansions within it run with a 4 MiB stack. Functions take any number of
  arguments and `filter`/`filter-out` any number of patterns.

## Verification

```
cx apps/cxbuild/tests/check-cxbuild.cx --
cx apps/cxbuild/tests/check-cxbuild-gnu.cx --
```

The check builds `cxbuild` with `$CX_DRIVER` (default `cx`). It runs a table of small
makefiles, each in its own directory with file times set through std, and checks the exit
code, standard output, diagnostics and files left behind. It also checks signal cleanup
(plain and `.PRECIOUS`), the `make` invocation name, and the self-hosting fixture
`tests/fixtures/selfhost.mk.txt`, which builds three cx-pkgs checks with `cx`: their outputs
must equal direct runs, and a second run must do nothing. When `/usr/bin/make` exists, the
same table is run with it and the number of agreeing cases is printed as a record only.
`check-cxbuild-gnu` does the same for the GNU layer: one case or more per function and
directive, the `.POSIX` switch, and each row of the defaults table.
