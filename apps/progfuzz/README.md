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
```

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

## Verification

`cx apps/progfuzz/tests/check-progfuzz.cx --` (offline; stand-in shell programs; a few seconds).
