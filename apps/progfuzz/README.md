# progfuzz

A differential fuzzer for whole programs built by cx. A trusted compiler (gcc or clang, used only
in CI or on a developer machine, never shipped) builds the reference; cx builds the test program;
both read the same generated case on stdin and print a deterministic digest. Any difference is a
compiler finding, and `reduce` shrinks it to a minimal red case.

```
progfuzz gen sql --seed N
progfuzz run --ref EXE --test EXE --dir DIR [--gen sql] [--seed S] [--start K] [--cases N]
             [--time-ms T] [--keep N]
progfuzz reduce --ref EXE --test EXE --dir DIR --in CASE --out MIN [--time-ms T]
progfuzz run --gen cidiom --c-ref CC --c-cx CX.COM [--c-flags F] [--skip-refused] ...
progfuzz run --gen intops --c-ref CC --c-cx CX.COM [--c-flags F] [--c-run RUNNER] [--skip-refused] ...
progfuzz run --gen layout --c-ref CC --c-cx CX.COM [--c-flags F] [--c-run RUNNER] [--skip-refused] ...
progfuzz run --gen ptrinc --c-ref CC --c-cx CX.COM [--c-flags F] [--c-run RUNNER] [--skip-refused] ...
progfuzz run --gen bitf --c-ref CC --c-cx CX.COM [--c-flags F] [--c-run RUNNER] [--skip-refused] ...
progfuzz run --gen flow --c-ref CC --c-cx CX.COM [--c-flags F] [--c-run RUNNER] [--skip-refused] ...
progfuzz run --gen mfile --c-ref CC --c-cx CX.COM [--c-flags F] [--c-run RUNNER] [--skip-refused] ...
progfuzz run --gen oob --c-ref CC --c-cx CX.COM [--c-flags F] [--c-run RUNNER] [--skip-refused] --keep 600 ...
progfuzz run --gen narrow --c-ref CC --c-cx CX.COM [--c-flags F] [--c-run RUNNER] [--skip-refused] ...
progfuzz run --gen initr --c-ref CC --c-cx CX.COM [--c-flags F] [--c-run RUNNER] [--skip-refused] ...
progfuzz run --gen fpinc --c-ref CC --c-cx CX.COM [--c-flags F] [--c-run RUNNER] [--skip-refused] ...
progfuzz run --gen incdec --c-ref CC --c-cx CX.COM [--c-flags F] [--c-run RUNNER] [--skip-refused] ...
progfuzz run --gen structs --c-ref CC --c-cx CX.COM [--c-flags F] [--c-run RUNNER] [--skip-refused] ...
progfuzz run --gen typedef --c-ref CC --c-cx CX.COM [--c-flags F] [--c-run RUNNER] [--skip-refused] ...
progfuzz run --gen variadic --c-ref CC --c-cx CX.COM [--c-flags F] [--c-run RUNNER] [--skip-refused] ...
progfuzz run --gen callconv --c-ref CC --c-cx CX.COM [--c-flags F] [--c-run RUNNER] [--skip-refused] ...
progfuzz locate --c-ref CC --c-cx CX.COM --dir DIR --in CASE.c [--qemu-a64 PATH]
progfuzz prep-sqlite --src pkgs/sqlite/amalg --c-ref CC --c-cx CX.COM --dir DIR [--c-flags F]
```

- `--gen cidiom`: the case is a C program (trailing arrays `[1]`, `[0]`, `[]`, nested tails, a 2-D tail,
  pointer to array, container_of, union and string tails, array parameters; each read and written
  through several access forms). `--c-ref` and `--c-cx` make progfuzz write wrapper scripts that
  compile the case with the reference compiler and with cx and run both. `--skip-refused` counts
  cx's own refusals (exit 90) separately instead of as findings; when every case was refused the run
  prints `PROGFUZZ FAIL` and exits 2, so an empty comparison is never read as clean.
- `--gen callconv`: the case is a C program whose functions take 1-6 parameters from int, long long,
  unsigned, short, unsigned char, _Bool, float, double and six by-value structs, and return one of
  eight types. Each function is called through a typedef pointer, `(*p)(...)`, a struct member, an
  array of pointers, a global pointer and as a callback parameter, with arguments of other types
  (so the call converts), and then directly. It also converts float and double to integers in ten
  places (assignment, initialisers, compound assignment, `?:`, store through a pointer, return,
  argument) and prints through printf, fprintf(stdout), snprintf+fputs and fprintf to a file the
  program opened (padded widths, strings, floats). Values are dyadic and in range, so the
  reference output is the only valid one. `--c-run RUNNER` puts a prefix before each built program:
  `--c-flags "-b win/x86_64" --c-run cx-windows` for the Windows calling convention on Linux,
  `--c-flags "-b lnx/arm64" --c-run qemu-aarch64` for arm64. Against v0.5.148 it reports
  wrong values in 99 of 100 cases (default) and 73 (`--via-tape`); v0.5.149 reports none.
- `--gen typedef`: integer parameters and locals whose type is a typedef (of unsigned long, long long,
  unsigned, short, unsigned char, size_t, uint64_t, int, or of another typedef) driven through `w--`,
  `--w`, `w -= 1`, `for (; w; w--)`, `do ... while (--w)` and `T k = w--` in counted loops that also
  stop at 64 steps. On v0.5.147 and v0.5.148 the default x86_64 backend loops or miscounts in 147 of
  150 cases; v0.5.149 and `--via-tape` report none.
- `--gen intops`: integer expressions over operands of all eight standard widths and signedness (usual
  arithmetic conversions, mixed-width comparisons, shifts, division, casts, `?:`, unary minus and
  complement), compound assignment on unsigned narrow variables, and bit-fields. Nothing is
  undefined (arithmetic and division only see values that cannot overflow, left shifts run on an
  unsigned copy). Clean so far on v0.5.148 and v0.5.149, both backends, lnx/arm64 under qemu-user and
  win/x86_64 under cx-win32 (about 700 cases).
- `--gen structs`: by-value structs of up to five members (signed char, short, int, long long, float,
  double, small arrays, earlier structs nested) built, passed, returned, assigned, copied through
  arrays, ternaries, pointers and function pointers, folded member by member. On v0.5.148 and v0.5.149
  the default x86_64 backend reports 2 of 100 cases: two struct-returning calls in one argument list
  share a temporary (`sw3(mk3(29), mk3(25), 1)` returns the second); `--via-tape` and arm64 are
  clean.
- `--gen layout`: structs and unions of up to five members (scalars, small arrays, bit-fields of
  five declared types and any width, typedef'd arrays and enums, earlier aggregates nested), printed
  as `sizeof`, the offset of a member after a `char` and the offset of every non-bit-field member,
  and passed, returned and copied by value. The reference is the host compiler on Linux (SysV
  layout), so it is meaningful for lnx targets and for arm64 under qemu-user, not for Windows (the
  Microsoft layout of bit-fields of different types differs on purpose). Unnamed zero-width
  bit-fields are left out because the arm64 and x86_64 SysV rules differ. On v0.5.149 the default
  x86_64 backend reports 12 of 300 cases (the size of a typedef'd enum, the alignment of a member
  that is an array typedef), v0.5.150 reports none; `--via-tape` and arm64 are clean. The default
  x86_64 backend refuses an index into a member whose type is an array typedef (`a.m[1]`,
  `CXM-addr-path deref-nonptr`), so about a third of the cases are skipped there with
  `--skip-refused`.
- `--gen incdec`: `n++` and `n--` whose old value is used (loop conditions, a value, an index, a
  comparison, do-while) on `int`, `unsigned`, `short`, `long long`, `unsigned char` and enum
  variables, local and file-scope, written through their address (`sscanf`, `memcpy`, a function
  that gets `&n`, a pointer, a volatile pointer). Enums are only incremented (their underlying type
  is implementation-defined). Reports 12 of 200 cases on the default x86_64 backend of v0.5.148,
  v0.5.149 and v0.5.150 (and on win/x86_64 under cx-win32); `--via-tape`, lnx/arm64 and win/x86_64
  `--via-tape` are clean. Two shapes found: a file-scope `int` that is first drained by
  `while (g--)` and then set through `setv(&g, 8)` runs the next `while (g--)` 41 times instead of
  8, and an `unsigned` old value from `n--` after the wrap to 4294967295 is read as -1.
  64-bit `unsigned long long` and `unsigned long` variables are covered too, with values that have the
  top bit set or sit just below the maximum, prefix and postfix forms, quotient, remainder, shift and
  `double` conversion of the result, and a constant-bound reverse loop `for (i = 3; --i < 3; )`: 59 of
  200 cases differ on the default x86_64 backend of v0.5.150 (the value of `++n` on a 64-bit unsigned is
  treated as signed), `--via-tape` and lnx/arm64 are clean.
- `--gen fpinc`: `++` and `--` (prefix and postfix, as a statement and with the value used) on `double`
  and `float` variables of every storage class: local, parameter, file scope, function `static`, struct
  member, array element and through a pointer; results are printed as `(long long)(x * 8.0)`. On the
  default x86_64 backend of v0.5.149 and v0.5.150, 141 of 200 cases differ from gcc, all through
  function-`static` variables (`static double n; ++n;` moves by the smallest step instead of 1);
  `--via-tape` and lnx/arm64 are clean.
- `--gen ptrinc`: reads through a prefix `++` or `--` on a pointer (`*++p`, `*--p`, `*(++p)`, in a
  condition, a comparison, a `return`, an assignment to a variable of another type, a `while` over a
  zero-terminated array) with a pointer parameter or a local pointer, over arrays of signed and
  unsigned char, short, int and long long, float and double. Every case differs from gcc on the
  default x86_64 backend of v0.5.150 (the read takes eight bytes instead of one element, for example
  `long long f(int *p) { return (long long)*(++p); }` on `{7, 9, 13, 15}` from index 2 gives a wrong
  value); `--via-tape` and lnx/arm64 are clean. Also covers stores through `*++p = v` / `*--p = v` after a statement of another
  type (the whole array is printed afterwards, to see an overwritten neighbour), the value of `p++` (`(p++) == q`, `p - q`) and
  `p++;` / `++p;` as their own statements (the step of a `float *` parameter).
- `--gen initr`: array initializers with fewer rows or elements than the array (`int a[3][3] = {{1}, {5, 6}}` inside a function), `static` local arrays with an omitted size that must keep their changes across calls, `sizeof` of parameters, locals and expressions of every scalar type, a struct member that is a function pointer called with a floating argument, and `static` locals of other kinds. On v0.5.151 59 of 60 default x86_64 cases differ from gcc (in the kept findings: the short rows, `sizeof` of a `float` parameter and the member call with a floating argument); v0.5.152 and `--via-tape` are clean.
- `--gen bitf`: structs mixing plain members and bit-fields of `int`, `unsigned`, `long long` and `unsigned long long` (widths up to 40), each with a union over a plain `unsigned long long` array: stores that must be cut to the width, signed fields read back sign-extended, `+=`, `-=`, `*=`, `<<=`, `>>=`, `++`/`--` with their values, `~` and `^=`, whole-struct copies, stores through a pointer, writing the array and reading the fields (and the reverse), the struct passed by value. Arithmetic and comparisons between fields wider than `int` are not generated: gcc does them at the width of the field and promotes an unsigned one to the signed type, clang and cx use the declared type. Clean on v0.5.152 and later on both back ends and lnx/arm64 (v0.5.151 `--via-tape` differs).
- `--gen flow`: functions built from `if`, `for`, `while`, `do`, `break`, `continue`, `switch` (on `int`, `unsigned char`, `long long` with labels above 32 bits and negative ones, unsigned selectors; default in any position, fall-through), forward `goto` over statements, backward `goto` loops and `goto` to the function end; every function folds its state into a hash that main prints for three arguments. Clean on v0.5.150 to v0.5.153 on both back ends and lnx/arm64.
- `--gen mfile`: three C files per case (the case text holds them after `/*@@ uN.c */` marker lines, compiled together in name order): inline definitions beside an external one, weak definitions replaced by strong ones (in the weak-first and the strong-first command-line order), weak definitions alone, two weak definitions (the first file wins, as with ld; --via-tape refuses them), `extern` weak functions defined elsewhere or nowhere, `extern weak int f(int), g(int);` in one declaration, weak and strong objects, with return and parameter types from `signed char` to `long long`, `float`, `double`, two structs and a pointer. Only a fraction of the cases use the shapes some paths refuse (inline beside an external definition under `--via-tape`, undefined weak objects, a struct defined in several files on lnx/arm64), so a part of the cases still compares on every target. Not in the nightly yet: v0.5.150 to v0.5.153 print the wrong value when a weak definition is replaced by a strong one in some order (reported on company-dev-hub #9); it goes into the nightly with the fix.
- `--gen oob`: one out-of-range array index per program (a few cases per hundred use an index in range as a control), in 15 shapes: local, global and static arrays, a struct member (local, global, nested, in an array of structs, through a pointer, through a pointer parameter, a struct passed by value), an array of structs indexed out of range, a pointer to an array, and two-dimensional arrays; read, write, `+=` and `++`; index types from `signed char` to `unsigned long long`; values one past the end, far away, negative, and ones that become in range when cut to 32 bits. The expected result is spec/safety-model.md S0-OOB (the access traps), not a C compiler's: the reference script answers TRAP, the test script answers TRAP for exit 125 (Tape), SIGILL or SIGTRAP, OK for a normal exit, SEGV for a segment fault. Use `--c-ref /usr/bin/gcc` only as a placeholder (it is not run). Each finding is a shape where the back end under test does not trap; `--keep` large enough keeps them all, and the first line of each kept case names the shape. Not in the nightly: v0.5.150 to v0.5.153 trap on every shape with Tape and with the default arm64 back end, but the default x86_64 back end traps only on local and static local arrays.
- `--gen narrow`: functions whose parameters and results are any of the eight integer types, called with arguments that are out of range for the parameter (converted at the call), changed inside the callee (`a += b`, `a <<= n`, `t++` on a narrow parameter, which must be cut back to its type), results cut to the return type, narrow loop counters that wrap, calls through function pointers and nested calls (the result of one call is the argument of the next). Clean on v0.5.150 and later on both back ends and lnx/arm64.
- `--gen variadic`: variadic functions with 1-7 variadic arguments (int, long long, unsigned, double,
  string pointers) behind a fixed lead that is a plain int, a `double` or a by-value struct (16 and
  24 bytes). Each is called directly, through a pointer to a variadic function type and through a
  wrapper that forwards its `va_list` to a helper. On v0.5.148 and v0.5.149 the default x86_64
  backend reports wrong values when the lead is the 24-byte struct (the second `va_arg` is lost);
  `--via-tape` and arm64 are clean. The nightly runs it report-only until that is fixed.
- `locate`: builds one C case with every variant (x86_64, x86_64 without the bounds check, and
  arm64 under qemu-user when `--qemu-a64` is given) and prints which layer the pattern of
  failures points to. A pointer for the reader, not a proof.
- `prep-sqlite`: writes the digest driver and builds it with the SQLite amalgamation twice, so no
  C driver is kept in this repository.

Why it exists: see [docs/DIFF-TESTING.md](../../docs/DIFF-TESTING.md). In short, single-construct
tests cannot reach states that only a large real program reaches, so the real program
(SQLite) becomes the test, with generated inputs.

## Findings

A case where REF exits 0 and TEST ends by a signal (`crash`), runs out of time (`hang`), exits
non-zero (`exit`) or prints other output (`diff`). Cases where REF itself fails are skipped
(`ref-bad`). Case K of seed S is always the same text. Findings are kept in
`DIR/findings/<gen>-<case>/` (`case.txt`, `ref.out`, `test.out`, `test.err`).

## SQLite recipe

The digest driver reads SQL statements (each ending in `;` at the end of a line) from stdin,
runs them with `sqlite3_exec` against `:memory:` and prints one line per statement
(`rc=.. rows=.. h=<fnv1a of all result values>`). It is about 20 lines of C that call
`sqlite3_open`, `sqlite3_exec` and hash the callback values; keep it next to the amalgamation
and build it twice:

```
gcc -O1 -DSQLITE_THREADSAFE=0 -DSQLITE_OMIT_LOAD_EXTENSION -DSQLITE_OMIT_WAL \
    -DSQLITE_DISABLE_INTRINSIC -DSQLITE_OS_OTHER=1 \
    pkgs/sqlite/amalg/sqlite-cx.c digest.c -o digest-ref
cx build digest.c pkgs/sqlite/amalg/sqlite-cx.c -o digest-test
cx build apps/progfuzz/progfuzz.cx -o progfuzz
./progfuzz run --ref $PWD/digest-ref --test $PWD/digest-test --dir /tmp/pf --seed 1 --cases 4000
```

Measured (cx 0.5.143, lnx/x86_64, 2026-12-20): 4000 seeds found one case in the first 3700,
a segmentation fault that reduced (`progfuzz reduce`) to two statements, a table creation and a
300000-row INSERT .. SELECT. Cause: the Tape bounds check trapped on a trailing-array idiom
(`T a[1]` over-allocated) in SQLite's b-tree code. With `--no-bounds-check`, 8000 more seeds
(10000-13999 and 18000-21999) gave no difference. One seed ran 7x slower than the reference
(7 s against 49 s), which is a speed matter, not a finding.

## C idiom results (cx 0.5.144, lnx/x86_64, seed 1, 300 cases)

- Tape: 134 of the 151 accepted cases crash; every one is the bounds check (`locate` says so; with
  `--no-bounds-check` all 151 agree with gcc). The smallest: `struct T { int len; char s[1]; } *t =
  malloc(offsetof(struct T, s) + 41); t->s[40] = 0;`.
- Default backend: no wrong value; 249 of 300 refused (named): `CXM-ptr-arr-decl` for a cast to a
  pointer-to-array type (`(long (*)[8])malloc(..)`), `CXM-array-extent` for a zero-length array
  `[0]`, and a parse stop on a parenthesised address subscript used as an lvalue
  (`(&a[0])[2] = 7;`). A zero-length array is also refused by Tape with no named reason.

## Nightly

`progfuzz-nightly` in `.github/workflows/ports-native.yml` (schedule and manual only) runs 400
C-idiom cases and 400 SQLite seeds against gcc on the latest release, reduces and
locates the first finding, and writes it to the run summary and a 14-day artifact. Findings never
turn the job red (a red night mails the owner); the reduced case is what goes to the compiler owners.

## Results by back end

Results above that name the default back end or `--via-tape` are for the version they state. From cx v0.5.160
on Tape is the only back end and the option has no effect.

## Verification

`cx apps/progfuzz/tests/check-progfuzz.cx --` (offline; stand-in shell programs; a few seconds).
