# `cxawk`

`cxawk` is POSIX awk written in pure `cx` from the text of IEEE Std 1003.1-2024 (the `awk`
utility page). It can be installed under the name `awk`; the name only appears in `ARGV[0]`.

```
cx apps/cxawk/cxawk.cx -o cxawk
./cxawk [-F sepstring] [-v assignment]... program [argument...]
./cxawk [-F sepstring] -f progfile [-f progfile]... [-v assignment]... [argument...]
```

## Language

- **Programs**: `pattern { action }` items, `BEGIN` and `END` (several of each, in order),
  expression patterns, ERE patterns, range patterns `p1, p2`, and `function name(params)`
  definitions usable before they are defined. Several `-f` files are concatenated.
- **Lexer**: the standard's tokens, comments, backslash-newline, string escapes (`\" \\ \/ \a
  \b \f \n \r \t \v \ddd`), decimal numbers. A `/` is division where an operand has just ended
  (after a name, number, string, ERE, `)`, `]`, `length` or `++`/`--`) and starts an ERE
  everywhere else. A `/` inside a bracket expression does not end an ERE.
- **Newlines** are allowed after `,`, `{`, `&&`, `||`, `do`, `else`, and the `)` of `if`, `for`
  and `while`.
- **Expressions**: the standard's precedence table, from grouping and `$` down to assignment.
  This covers string concatenation (`1 " " 2+3` is `1 5`), right-associative `^` and `?:`,
  pre- and post-increment and decrement, `in` with `(i, j) in a`, the getline forms
  (`getline`, `getline var`, `getline < file`, `cmd | getline [var]`), and `~`/`!~` with an
  ERE or any expression as the right side. In a `print` list outside parentheses, `>` and `|`
  are redirections.
- **Statements**: `if`/`else`, `while`, `do`/`while`, `for(;;)`, `for (k in a)`, `break`,
  `continue`, `next`, `nextfile`, `exit [expr]`, `return [expr]`, `delete a[i]`, `delete a`,
  `print`, `printf`, with `>`, `>>` and `|` redirections.

## Values

- Numbers are doubles. Strings are byte strings, so `length`, `index`, `substr` and `match`
  count bytes (the POSIX locale).
- **Numeric strings** follow the standard's case (b). A value from a field, `getline`,
  `FILENAME`, `ARGV`, `ENVIRON`, `split()` or a command-line assignment is numeric when,
  after trimming blanks and one sign, it is a decimal `NUMBER` token. `0x10`, `inf` and
  `10abc` are not numeric.
- Comparisons are numeric when both sides are numbers, numeric strings or uninitialized;
  otherwise they compare bytes. Fields that are empty after splitting are uninitialized.
  The comparison operators do not associate (the standard's operator table gives them no
  associativity): `a < b < c` is a syntax error, `(a < b) < c` compares the 0 or 1 of the
  first comparison.
- Number to string: whole numbers print as integers, at any size (`1e30` prints all its
  digits, as `%d` of the exact value). Other numbers use `CONVFMT`, or `OFMT` in `print`.
- Array subscripts are strings (numbers convert through the rule above), and `for (k in a)`
  assigns them as plain strings. Arrays keep insertion order, so `for (k in a)` visits the
  elements in the order they were created.

## Fields and records

- `FS` is a single space (blanks and newlines separate, and leading and trailing ones are
  skipped), any other single character (a literal separator, including `.` and `|`), or an
  ERE.
- `$0` is split with the `FS` current when the record was read or assigned.
- Assigning a field rebuilds `$0` with `OFS`, and assigning past `NF` creates empty fields.
  Assigning `NF` truncates or extends the record. Assigning `$0` splits it again.
- `RS` is one character. With `RS = ""` records are separated by blank lines, leading and
  trailing newlines produce no empty records, and a newline always separates fields.
  `NR`, `FNR`, `FILENAME` and `ARGV`/`ARGC` iteration (including command-line assignments
  between files, `-` for standard input, and empty or deleted `ARGV` entries) follow the
  standard.

## Built-in functions

`length` (with or without parentheses, also of an array), `substr`, `index`, `split` (string,
single character or ERE separator), `sub`, `gsub`, `match`, `sprintf`, `tolower`, `toupper`,
`int`, `sqrt`, `exp`, `log`, `sin`, `cos`, `atan2`, `rand`, `srand`, `system`, `close`,
`fflush`.

- `sub`/`gsub`: `&` is the matched text, `\&` a literal `&`, `\\` a backslash. Matches are
  leftmost-longest. An empty match right after the previous match is not replaced again
  (`gsub(/x*/, "-", "abc")` gives `-a-b-c-`). The target may be a variable, an array element
  or a field (fields rebuild `$0`).
- `substr(s, m, n)`: `m` and `n` are truncated toward zero, and a start before 1 counts as 1
  (`substr("hello", 0, 2)` is `he`, as in other awks; the standard leaves this open).
- `index(s, t)`: the standard gives "the position, in characters, numbering from 1, of the
  first occurrence of t within s". An empty `t` occurs at position 1 of every string
  (`substr(s, 1, 0)` is `""`), so `index(s, "")` is 1, also for an empty `s`.
- `printf`/`sprintf`: `%c %d %i %o %u %x %X %e %E %f %F %g %G %s %%`, with flags `-+ #0`,
  width and precision as digits or `*`. A negative `*` width left-justifies. A `%` that does
  not start a conversion is copied. Backslash sequences in the format are not processed again.
- `system`, `close` of a pipe: the command's exit status, or 256 plus the signal number.
  `close` returns 0 for a file and -1 when nothing of that name is open.
- `srand()` seeds with the time and returns the previous seed (0 at start). `rand()` is
  deterministic for a given seed.

## Regular expressions

EREs use `pkgs/regex` (`rx_compile_ere`): the extended syntax with bracket expressions,
`[:class:]` names, `[.c.]` and `[=c=]`, intervals, and `.` matching every byte including a
newline. `match`, `sub`, `gsub`, `split` and field splitting use leftmost-longest spans
(`rx_ere_find_longest`).

The awk escapes are applied first: `\/`, `\"`, `\ddd` and the C escapes stand for their
characters, so `/\056/` matches only a period. `\.` and the other escaped ERE characters
stay escaped. A string used as an ERE has its escapes applied twice (once as a string
literal), as the standard says. Compiled dynamic EREs are cached (512 at a time).

Each ERE also gets a lazy DFA of `pkgs/regex` that tells whether a record matches. A pattern
test, or a `match`/`sub`/`gsub` from the start of a string, runs the Pike engine only when the
DFA finds a match. The limits are 1024 states and 4 MiB for one DFA, and 64 MiB for all of them.
An ERE past a limit, or whose DFA runs out of states, uses the Pike engine alone, with the same
results.

## Input and output

- `print > file` truncates on first use and `>> file` appends. `| cmd` writes to `sh -c cmd`.
  A stream stays open until `close()` or the end.
- `getline < file`, `cmd | getline`; `-` and `/dev/stdin` read standard input.
  `/dev/stdout`, `-` and `/dev/stderr` as output names are standard output and standard error.
- Standard output is buffered and flushed before `system()`, before a command is started, by
  `fflush()`, and at exit. At exit, files and pipes close in the reverse of their opening order.
- `getline var < file` and `cmd | getline` do not change `NR`; plain `getline` and
  `getline var` from the main input set `NR` and `FNR`.

## Errors and exit status

| Code | Meaning |
| --- | --- |
| 0 | Success, or the value of `exit expr` |
| 2 | Syntax error (`syntax error at source line N: ...`), runtime error (`... (source line N)`: division by zero, an invalid ERE, a scalar used as an array, an output file that cannot be opened, `next` in `BEGIN`), an input file that cannot be opened, a usage error |

## Limits

- Caps (going over them is an error): user function calls nested 3000 deep, 256 open files
  and pipes, field number 1000000. Dynamic EREs: 512 kept compiled (the cache is then cleared).
- Program nesting (a syntax error over the cap, instead of a stack overflow): 2500 levels of
  parentheses, statements, prefix operators, `$` operands, subscripts and getline operands,
  and expression trees 5000 deep (an operator chain such as `1 + 1 + ...` counts one level per
  operator). Programs within both caps run with a 4 MiB stack.
- Recursion: a user function call is also refused (an error, not a stack overflow) once the
  stack in use passes the stack limit (`RLIMIT_STACK`) less 2 MiB, kept for the deepest
  expression one call can evaluate; where the limit is unknown or under 4 MiB the budget is
  1 MiB. With the usual 8 MiB stack, plain recursion runs to the 3000-call cap; recursion
  whose calls each evaluate deeply nested expressions stops earlier.
- Not implemented: multibyte locales (bytes are characters), a multi-character `RS` (only the
  first character is used), hexadecimal constants (the standard allows but does not require
  them), and Windows (commands need a POSIX shell).
- Speed: records are split only when a field or `NF` is used, only as far as the field used
  (a blank or one-character `FS`), and a field becomes a string value on first use. A sum of
  `$1` over 300 000 five-field records (6.7 MB) takes about 0.35 s on x86_64 (gawk: 0.14 s);
  reading the records alone about 0.17 s.

## Verification

`cx apps/cxawk/tests/check-cxawk.cx --` builds `cxawk` and runs about 400 table cases. They
cover every bullet above, classic one-liners, and a build in which `cxbuild` runs `cxawk`
from a recipe. When `/usr/bin/awk` exists the same table is run with it, and the agreement is
printed as a `RECORD` line only. The differences are error messages and points where the
standard and that awk differ: octal `010`, `\056` in an ERE, an empty field compared with 0,
a trailing backslash in an assignment operand, and `FILENAME` for standard input.
