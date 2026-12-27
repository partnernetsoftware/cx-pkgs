# pkgs/lang/adt: sum types and exhaustive match (front end, first step)

**Not part of the cx language.** This is an experiment in a front end: its input files are named
`.adt`, never `.cx`; the form may change; neither the compiler nor std depends on it; and the Lean
kernel in `pkgs/lean` stays plain `.cx`, because a checker people trust should not depend on a
translator that has not been reviewed.

`lang.adt.tocx` reads cx source with two additions and writes plain `.cx`. cx.com is not changed;
the translator is an ordinary cx module and `adt2cx.cx` beside it is its command line. This is
level M0 of the multi-language front-end design (a front end that emits `.cx` source).

```text
cx run pkgs/lang/adt/adt2cx.cx levels.adt -o levels.cx
```

```c
type level interned = Zero | Succ(level l) | Max(level a, level b) | Param(long n);

static int never_zero(level l) {
    match (l) {
        Zero => return 0;
        Succ(_) => return 1;
        Max(a, b) => return never_zero(a) || never_zero(b);
        Param(_) => return 0;
    }
    return 0;
}
```

**What is not checked.** The translator does not know the type of an expression. Each declared
type is a struct of its own (`struct { int i; }`), so that a C compiler refuses a `level` where an
`expr` is wanted. cx 0.5.157 refuses that only with `--via-tape`; its default back end accepts the
call, and then a match on a value of the wrong type takes a wrong arm or stops the program.
A match itself is tied to a type only by the constructors named in its arms.

## What it gives

| Written | Meaning |
|---|---|
| `type T = A \| B(int x, T next);` | a value of `T` is a struct with the number of a cell in the table of `T`; number 0 is "no value" |
| `type T interned = ...` | equal constructor and fields give the same cell, so `T_eq(a, b)` compares values |
| `T_B(1, v)`, `T_A()` | a value; no value when memory is short (`T_failed()` is 1 from then on) |
| `T_eq(a, b)`, `T_none()`, `T_ok(v)`, `v.i` | the same cell; no value; is a value; the cell's number |
| `match (e) { A => ...; B(x, _) => { ... } _ => ...; }` | the arm of the value's constructor runs, fields bound by position |
| `T_tag(v)`, `T__A`, `T_name(v)` | the constructor as a number and as text |
| `T_count()`, `T_release(n)`, `T_free()` | values are numbered 1..count; release forgets those above `n` |

Rules the translator enforces (each with a `CXL-adt-*` code, file and line):

- a match without `_` has an arm for every constructor; adding a constructor to a type turns
  every such match that misses it into an error;
- an arm names a constructor of the matched type, once, with as many names as it has fields;
- no arm after `_`.

What the generated code guarantees:

- a match copies the cell before the first arm runs, so the bound fields stay valid when the arm
  creates values and the table moves (a pointer into the table is never handed out);
- a match without `_` on a value that is no value stops the program with the file and line;
- `break` and `continue` in an arm belong to the loop around the match;
- line numbers in the compiler's messages and `__LINE__` are those of the input.

## Limits of this step

- A match is a statement, not an expression. An arm is a block or one statement up to its `;`;
  a nested match needs a block.
- The type of a match is found from the constructors in its arms, so constructor names are unique
  in a file and a match needs one arm that is not `_`.
- A field is `TYPE name` without brackets (use a typedef for function pointers and arrays). The
  fields of an interned type are numbers, pointers or values of declared types. A type is
  declared before the types that have fields of it (no two types that contain each other yet).
- Everything generated is `static`: a type belongs to the file that declares it.
- 64 types per file, 64 constructors per type, 8 fields per constructor, names of 63 bytes.
- A C keyword cannot name a type, a field, or a constructor with fields, and `ad` cannot name a
  type. A type named like a library function that the program or the generated code calls (`free`,
  `memset`, `printf`, `abort`) hides that function, as in C.
- Not yet: growable tables for ordinary records, results with early return, generic containers.

## Check

`cx run pkgs/lang/adt/check-adt.cx`: the fixture program (interned levels, an expression type
whose table moves inside an arm) is translated twice, built and run; sources without the two
constructs come out unchanged; 30 wrong sources get their code and line; the no-value stop; two
types, one inside the other;
every truncation of the fixture and 4000 seeded one-byte changes are answered without a crash.
