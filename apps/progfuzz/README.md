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
progfuzz run --gen cidiom --c-ref CC --c-cx CX.COM [--c-flags "--via-tape"] [--skip-refused] ...
progfuzz locate --c-ref CC --c-cx CX.COM --dir DIR --in CASE.c [--qemu-a64 PATH]
progfuzz prep-sqlite --src pkgs/sqlite/amalg --c-ref CC --c-cx CX.COM --dir DIR [--c-flags F]
```

- `--gen cidiom`: the case is a C program (trailing arrays `[1]`, `[0]`, `[]`, nested tails, a 2-D tail,
  pointer to array, container_of, union and string tails, array parameters; each read and written
  through several access forms). `--c-ref` and `--c-cx` make progfuzz write wrapper scripts that
  compile the case with the reference compiler and with cx and run both. `--skip-refused` counts
  cx's own refusals (exit 90) separately instead of as findings.
- `--gen layout`: self-checking programs with K + 1 functions, initialized data with relocations,
  read-only and zero data (case K = `--start K`; prints `OK n` or `BAD got want`; no reference
  compiler). `apps/progfuzz/tests/check-layout-sweep.cx` builds and runs them natively with
  `--via-tape`: 24 cases on every target in CI, 800 in the nightly (Windows x86_64 and arm64 on
  native hosts, Linux in `progfuzz-nightly`). This is the class where an image writer lays
  sections out from a stale size (0.5.144 Windows Tape PE: .data off by 4 KiB for about 1 function
  count in 341, rare by construction, so only a sweep finds it).
- `locate`: builds one C case with every variant (default, Tape, Tape without the bounds check,
  and arm64 under qemu-user when `--qemu-a64` is given) and prints which layer the pattern of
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
cx build --via-tape digest.c pkgs/sqlite/amalg/sqlite-cx.c -o digest-test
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
C-idiom cases per backend and 400 SQLite seeds against gcc on the latest release, reduces and
locates the first finding, and writes it to the run summary and a 14-day artifact. Findings never
turn the job red (a red night mails the owner); the reduced case is what goes to the compiler owners.

## Verification

`cx apps/progfuzz/tests/check-progfuzz.cx --` (offline; stand-in shell programs; a few seconds).
