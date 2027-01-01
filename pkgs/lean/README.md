# pkgs/lean

A checker, written in cx, for the proof terms that Lean 4 exports. It reads
the text export of a Lean library (one JSON object per line, export format
3.1.0), or the compiled `.olean` files of Lean 4.37.1 directly, rebuilds every
declaration and accepts the file only when each definition and each theorem
type-checks under the rules of Lean's type theory. It does not run Lean and
does not use any code from Lean or from other checkers: the rules were taken
from the published descriptions of the theory and written from them.

`.olean` input: `lean-check Init.olean [--lean-path DIR]` (also the
`LEAN_PATH` environment variable) loads the file and the modules it imports,
validates the files before using them, and prints the same verdict line as the
text route. Measured on Linux x86_64 with cx 0.5.160: Init 62,454 declarations
in 1 min 50 s; Std 103,111 in 2 min 52 s; Mathlib 758,648 declarations
(537,346 theorems) accepted in about 69 minutes with 11.7 GB peak memory. The
text route takes about 25 to 30 minutes and 5.4 to 7 GB for Mathlib, so the
`.olean` route is currently slower and larger. Only Lean 4.37.1 files are
accepted; any other version is refused with the version found.

The point: a theorem that passes here has been checked by our own code, so a
library written for Lean can be used as it is, without rewriting its proofs.

## Files

| File | What it is |
| --- | --- |
| `kernel.cx` | module `lean.kernel`: the checker |
| `lean-check.cx` | command line tool around it |
| `check-lean-kernel.cx` | the check: a real export is accepted, wrong proofs are refused |
| `check-lean-kernel-long.cx` | its long cases (proof swaps, deep chains, review cases after a restore), a file of their own for slow runners |
| `fixtures/basics.txt` | export of 195 theorems with everything they depend on |
| `fixtures/basics.lean.txt` | the Lean source that export was made from |
| `fixtures/core.txt`, `fixtures/core-arith.txt` | two small worlds cut out of that export (`Nat`, `Eq`, `Bool`, `True`, `False`; the second with real addition, multiplication and order) for cases that declare a special name wrongly |
| `fixtures/review-cases.txt` | 46 small whole files from a review, each with the verdict it must get |
| `fixtures/shape-cases.txt` | 5 cases for shapes found by comparing verdicts with other checkers: nested types in containers that are indexed or that come in a mutual group, a nested type whose container index ranges over the type being defined (refused), and declarations under the anonymous name |
| `fixtures/shapes.lean.txt` | the Lean source of the nested types in those cases |
| `fixtures/let-cases.txt` | 10 cases for names bound by `let` and for `eagerReduce`: one accepted (a value that is never computed, a name replaced by its value, a type that mentions the name, arithmetic computed on request), three refused that differ from it in one number; then the scope of such a name: one accepted, five refused, among them proofs of `2 = 1` that repeat a comparison from an earlier declaration or from the `let` beside it |
| `fixtures/lets.lean.txt`, `fixtures/let-scope.lean.txt` | the Lean source of those cases |
| `fixtures/unfold-cases.txt` | 8 cases for unfolding a definition with universe parameters that is applied to arguments: the valid forms in one accepted case, seven false statements refused; three of those are each accepted by one wrong form of the unfolding pass (levels left out, arguments in the opposite order, arguments past the binders dropped) |
| `fixtures/unfold.lean.txt` | the Lean source of those cases |
| `fixtures/arena-verdicts.txt` | verdicts on a public collection of test files, see below; a record, no check reads it |

## Use

```
cx build pkgs/lean/lean-check.cx -o lean-check
./lean-check FILE.ndjson [--trust-arithmetic] [--quiet] [--steps N] [--terms N] [--stack-kb N]
```

The tool prints `ACCEPTED` or `REFUSED` (with the line, the declaration and
the reason), the counts, and the axioms the file declares. Exit status 0
means accepted. One file per run. A file without declarations, a directory
and a read error are not accepted. A file cut off at the end of a line cannot
be told from a whole one: compare the counts with what the exporter reported.

From cx code:

```c
#pragma cx use lean.kernel

lk_open(0, 1);                 /* step limit (0 = default), strict: 1 = no shortcut that was not checked */
while (...) if (!lk_line(p, n)) break;   /* one line of the export */
if (lk_error()[0]) ...         /* refused: the reason */
lk_count(1);                   /* theorems accepted */
lk_close();
```

`lk_limits(steps, terms)` bounds the work, `lk_kind(name)` tells what a name
is, `lk_axioms(buf, cap)` lists the axioms. One checker per process.

### Without an export file

A program that makes its own proofs (a proof language, a tool that proves
statements about cx code) builds terms and declares them directly. The
declaration is checked by the same code as a line of an export, and the two
ways can be mixed: read an export for the library, declare on top of it.

```c
int nat  = lk_x_const(lk_x_dotted("Nat"), 0, 0);
int l1[1]; l1[0] = lk_x_lsucc(lk_x_lzero());
int eq   = lk_x_app(lk_x_const(lk_x_dotted("Eq"), l1, 1), nat);
int refl = lk_x_app(lk_x_const(lk_x_dotted("Eq.refl"), l1, 1), nat);
/* theorem my.self : forall n : Nat, n = n := fun n => Eq.refl n */
int type = lk_x_pi(nat, lk_x_app(lk_x_app(eq, lk_x_bvar(0)), lk_x_bvar(0)));
int proof = lk_x_lam(nat, lk_x_app(refl, lk_x_bvar(0)));
int save = lk_x_save();
if (lk_x_declare(3, lk_x_dotted("my.self"), 0, 0, type, proof, 0) != 0) {
    lk_error();                          /* "my.self: the term does not have the stated type" */
    lk_error_types(want, got, cap);      /* the two types that should have been equal, as text */
    lk_x_restore(save);                  /* as if it had not been tried; go on */
}
```

| | |
|---|---|
| names | `lk_x_name(prefix, part)`, `lk_x_dotted("A.b.c")` |
| levels | `lk_x_lzero`, `lk_x_lsucc`, `lk_x_lmax`, `lk_x_limax`, `lk_x_lparam(name)` |
| terms | `lk_x_bvar(i)` (0 = innermost binder), `lk_x_sort`, `lk_x_const(name, levels, n)`, `lk_x_app`, `lk_x_lam(type, body)`, `lk_x_pi`, `lk_x_let(type, value, body)`, `lk_x_proj(structure, field, term)`, `lk_x_nat("digits")`, `lk_x_nat_u64` |
| declare | `lk_x_declare(kind, name, lparams, n, type, value, how)`: kind 1 axiom, 2 definition, 3 theorem, 4 opaque. A name is declared once; a second time is refused. Inductive types come from an export. |
| state | `lk_x_save()`, `lk_x_restore(save)`, `lk_x_forget(save)`: up to 32 saves, one inside the other |
| ask | `lk_statement(name, buf, cap)`: kind and statement as text; `lk_axioms_of(name, buf, cap)`: the axioms this one declaration rests on; `lk_error_types` |

Every result is a number; 0 means refused, and what is not a name, level or
term made by these functions is refused, not followed. Terms are shared: the
same term built twice is the same number. A term has no binder names, so
text shows bound variables as `#0`, `#1` from the innermost binder.

A refusal stops everything, as with an export; `lk_x_restore` to an
earlier save is the one way on. It takes back every declaration, term,
number and export line since the save, and the verdicts on the arithmetic
names with them. It does not clear a refused export line or the end of
memory. The check reads every review file again after a whole library was
read and taken back, and requires the same verdicts; at development time
88 files of the public collection gave the same verdict and the same reason
that way as on a fresh start.

`lk_axioms_of` follows the statement and the proof or value of the name and
of everything they mention. A number literal counts as a use of `Nat`; a
use of division, remainder, gcd or shifting right, where those are computed
on numbers, counts as a use of the theorems that allowed it. When the checker
was opened with strict = 0, a function that was computed on numbers without
a check of its definition (`Nat.land`, `lor`, `xor`, `log2` always; division,
remainder and gcd while their theorems are not there) is an assumption of
every declaration that reaches it: it is listed as
`Nat.land (computed, taken on trust)` and counted. With strict = 1, the
default of `lean-check`, nothing is computed that way.

## What is checked

- Terms are well scoped and well typed: sorts, constants with their universe
  arguments, application, functions, dependent function types, `let`,
  projections, natural number and string literals.
- Universe levels: `succ`, `max`, `imax`, parameters; equality and ordering
  by normal form and case split.
- Definitional equality: beta, delta (unfolding guided by definition
  height), zeta, eta, eta for structures, proof irrelevance, unit-like
  types, recursor computation (with the special rule for types such as
  `Eq`), projections, quotient computation, literals.
  The body of a `let` is checked with the bound name as a variable that
  stands for its value; the value replaces it where a comparison needs it,
  and in the type of the whole term. Arithmetic on number literals is
  computed for terms without variables, and also with them where the proof
  asks for it by an argument of the form `eagerReduce _ _`. Both are the
  order of work of Lean's own kernel; neither changes what is equal.
- Inductive types, including mutual and indexed families: parameters,
  universe of fields, strict positivity, which universes a recursor may
  eliminate into. The recursor types and computation rules are **built here
  from the constructors** and compared with the ones in the file; the file's
  version is not believed.
- Nested inductive types (the type occurs inside the parameters of an earlier
  type in its own constructors, such as `node : List Tree -> Tree`): the
  group is turned into an ordinary mutual group with one auxiliary type per
  nested use, checked as such, and the recursors are written back. Nothing
  is taken from the file here either.
- Quotients: the four constants must have exactly the expected types, and
  `Eq` must have the expected shape.
- **No name is believed.** Where the rules give a name a special meaning,
  the declaration behind the name is checked first:
  - `Quot`, `Quot.mk`, `Quot.lift` and `Quot.ind` can only be declared by the
    four quotient lines, in that order; the computation rule is on only when
    all four are there.
  - A number literal is a `Nat` only when `Nat` is the inductive type with
    exactly `zero : Nat` and `succ : Nat -> Nat`. A string literal needs
    `String.ofList`, `List.nil`, `List.cons` and `Char.ofNat` with their
    exact types.
  - Arithmetic on big numbers: `Nat.add`, `Nat.sub`, `Nat.mul`, `Nat.pow`,
    `Nat.beq`, `Nat.ble` and `Nat.shiftLeft` are computed directly only after
    the file's definition has been compared with the defining equations on
    free variables (`add x 0 = x`, `add x (succ y) = succ (add x y)`, and so
    on). `Nat.div`, `Nat.mod` and `Nat.gcd` do not unfold on free variables;
    they are computed directly only after the file has proved, as theorems
    accepted here, the statements that determine them (`Nat.div_add_mod`,
    `Nat.mod_lt`, `Nat.div_zero`, `Nat.mod_zero`, `Nat.gcd_zero_left`,
    `Nat.gcd_succ`; the statements are built by the checker and compared, and
    `Nat.le` and `Eq` must be the standard families). `Nat.shiftRight` rests
    on division. Until then the definition is unfolded like any other.
  - `Nat.land`, `Nat.lor`, `Nat.xor` and `Nat.log2` have no such check yet and
    are unfolded like any other definition. `--trust-arithmetic` (strict = 0)
    computes them, and division before its statements are proved, from name
    and type alone; the output then counts them as `arithmetic_on_trust`, and
    the verdict rests on those definitions being the standard ones.
- The axiom list prints a name so that it cannot pass for another: a part
  with a dot, a control character or only digits is quoted and escaped, and
  `propext`, `Classical.choice` and `Quot.sound` are marked when their
  statement is not the standard one.
- Counts in the file must fit (at most 100 million); the constructor index
  and each group's list of its types must be right.
- The constructor types of a group are checked while no constructor of that
  group exists, so none can mention one.
- A theorem's statement must be a proposition and its proof must have that
  statement as its type. `unsafe` and `partial` declarations are refused.

## What is not checked yet

Stated plainly, because a checker is only worth what it refuses:

1. The universe ordering test is sound but not complete: it can refuse a
   valid file, never accept a wrong one.
2. Limits, all of which refuse and never accept: 640 KB of stack per line
   (so a 1 MB stack is never used up; `lk_stack_limit` and `--stack-kb`
   allow more where the stack is larger, and `lean-check` takes 6000 KB
   unless told otherwise), universe levels nested 2000 deep, names of 1000
   parts, number literals of 200,000 digits, 256 MB of numbers computed in
   one declaration, a step budget and a term budget (200 million terms
   alive at once, about 6 GB; all of mathlib needs 116 million). There is no separate
   limit on recursion depth any more: the stack is the limit. Lean's `Init`
   and `Std` need about 0.9 MB of stack with the default back end and
   1.5 MB with the Tape back end, so they cannot be checked on a 1 MB stack
   yet. Proofs whose terms are a million applications deep need hundreds of
   megabytes of stack (`ulimit -s unlimited` and `--stack-kb`); the checker
   would have to run on a stack of its own to do that everywhere.
   A closed arithmetic term is computed on numbers wherever it is
   compared; a term with a variable in it is unfolded by the rules, and a
   short file can make that long. The budgets end it with a refusal;
   `lk_limits` sets smaller ones for input that is not trusted to be small.
3. The certificate for division, remainder and gcd is a proof in the file,
   not a comparison of definitions: computing `7 / 2` to `3` is then a
   conversion backed by a proved equation. This keeps every model of the
   file's axioms, but it is a wider conversion rule than Lean's own kernel
   states for a file with other definitions under these names.
4. Comparison with another checker (development time only): the review
   files; about 9,500 random one-place changes of the fixture, none
   accepted here and refused there for a reason that holds here; of 5,412
   changes counted by kind, 4,197 were refused (1,734 at the changed line,
   2,270 at the first declaration that uses it, 193 later), 1,212 were
   accepted by both (binder names, hints, the `all` list of a definition),
   22 refused only here. 4,500 damaged copies of a small export (cut, bytes
   changed, pieces inserted, lines swapped or repeated) under a build with
   memory checks: no crash. On mathlib: 55 inductive types and 60 theorems
   drawn at random, exported with what they depend on; 783 random changes
   to the two files with the inductive types, half of them inside
   inductive declarations (types, counts, universe levels, recursor rules):
   672 refused, 111 accepted by both checkers, none accepted only here, no
   crash; 32 refused only here: 30 set the `isUnsafe` flag, which this
   checker refuses on every declaration and the reference does not read
   on all of them; the others state a number of indices that differs from
   the type, which the reference does not compare (it counts them itself)
   and this checker requires to agree.
   The reference checker accepts the same whole-mathlib export; it needs
   12 minutes and 4.7 GB on one core where this checker, built with cx,
   needs 25 to 30 minutes and 7.0 GB (12 minutes when the same source is
   built with gcc -O2: half of the time is the code the cx back end makes).
5. The public collection leanprover/lean-kernel-arena (files that a checker
   must refuse, among them the known faults of many checkers, and files it
   must accept), used at development time only. 177 of its 184 cases could
   be run (7 need a newer Lean to export). Every case that must be refused
   is refused (107; 6 more cases allow either verdict, 5 of them refused
   here and 1 accepted, which leaves 64 that must be accepted), after one
   fault this collection found here was
   repaired: a nested type whose container index ranges over the type being
   defined was accepted. Valid files refused: 9 of 64 with the default
   stack allowance, 3 with a 4 GB stack. The three:
   `nat-pow-size` computes `2 ^ 8388610 % 3`; the file does not prove the
   division theorems, so the shortcut for `%` stays off. The same theorem
   exported together with `Nat.div_add_mod`, `Nat.mod_lt`, `Nat.div_zero`
   and `Nat.mod_zero` is accepted in under a second, and so is the file
   itself with `--trust-arithmetic`.
   `gf3-matrix-product` needs the bitwise operations on numbers of 600,000
   bits, which have no shortcut here, and more memory for numbers than the
   256 MB one declaration may use.
   `unit-like-eta-nested` needs eta for structures whose fields all have
   one element. That rule is newer than the Lean used here: Lean 4.37.1
   itself refuses the declaration when its kernel check is left on.
   These numbers are the measure to bring down.
   `fixtures/arena-verdicts.txt` has every case with its verdict.
6. The reduction order follows no published strategy in full. It decides
   `Init` and `Std`, but a valid proof can exist that it cannot decide
   within its budgets. It then refuses.

Axioms are accepted as axioms and listed; whether a result may rest on an
axiom is the reader's decision. `sorryAx` appears in the list when the
library declares it.

## Measured

Toolchain 4.37.1, linux x86_64, one core, checker built by cx (215 KB),
default mode (no arithmetic on trust), `--stack-kb 6000`:

| Library | Export | Declarations | Theorems | Inductive groups | Time | Peak memory |
| --- | --- | --- | --- | --- | --- | --- |
| `Init` | 369 MB, 6.9 million lines | 62,454 | 44,311 | 613 | 36 to 40 s | about 0.75 GB |
| `Std` (contains `Init`) | 606 MB, 10.9 million lines | 103,111 | 71,417 | 1,043 | 53 to 58 s | about 0.9 GB |

The two times are two runs on the same cloud host (50 s and 87 to 104 s
before the change described under mathlib below).

Both are accepted whole, with every inductive group rebuilt and eleven
arithmetic functions checked before use.

A library that passes whole shows only that nothing in it is refused
wrongly; it says nothing about wrong proofs being refused. That is what
the cases and comparisons above are for.

Mathlib (the release for the same toolchain, 9,211 modules, exported whole
with everything it imports: 6.2 GB, 114.8 million lines) is accepted in
default mode: 758,648 declarations, 537,346 of them theorems, 7,308 inductive
groups, in 25 to 30 minutes with a peak of 7.0 GB on the same kind of host
(it was 39 to 43 minutes and 7.8 GB before terms that live for one
declaration only got a table of their own and the per-declaration notes
moved out of the term cells). (The
reference checker reports 740,809 for the same file: it counts the records
of the file, where one inductive record holds its types, constructors and
recursors; 758,648 counts every constant.) Single
modules with their imports take one to three minutes (for example
`Mathlib.Analysis.Asymptotics.Defs`: 259,150 declarations, 155 s, 1.9 GB).

On Windows (native arm64, one processor, 4 GB; tool built for win/arm64 with
the default back end, `--stack-kb 6000`): `Init` accepted in 142 s with a
peak of 863 MB, `Std` in 94 s with 958 MB, and two wrong files refused.

The fixture (195 theorems, 654 declarations, two nested groups) checks in
under a second. The check also builds about 35 wrong inputs and requires each to
be refused: a proof of `False`, `Type : Type`, `0 = 1` and `2 + 2 = 5` by
reflexivity, a witness taken out of an existence proof into data, a wrong
recursor rule, a non-positive inductive type, a field in too large a
universe, malformed lines, and more. It gives 65 theorems the proof of
another theorem and requires all 65 to be refused. It declares each of the
fifteen arithmetic names as another definition, as an axiom, as an opaque
constant and not at all, and requires that a true statement about the real
function is then refused (60 cases); the same for `Nat`, `String`, `Eq`
and the quotient names (13 cases) and for division whose statements are
only axioms or say something else. Then the review files: fake
quotients, a fake `Nat` or `String` behind literals, numbered names that
used to collide, counts that used to be cut to 32 bits, recursors with
ill-typed types, axioms hidden behind look-alike names, and constructor
types that mention a constructor of their own group; and the five shape
cases. Chains 300,000 deep of
applications, `let`, projections, universe levels and name parts, and a
literal of a million digits, must be refused without a crash. The
special-name cases and the review files then run once more with every table
of the checker moving at each growth (`lk_test_tight`); under
`cx run --check` that finds a pointer kept across a growth.

## How the fixture is made

Lean is used on the developer's machine only, to produce the export; nothing
of it is shipped or needed to run the checker.

```
lean -o Basics.olean Basics.lean
LEAN_PATH=. leanexport Basics -- CxFix.two_add_two ... > basics.txt
```

`leanexport` is part of the Lean toolchain since the exporter moved into it.
A whole library: `leanexport Init > Init.ndjson`.

## Roadmap

Plans only. None of these is implemented yet.

1. Find out why the `.olean` route needs more time and memory than the text route, and bring it down to the text route
   (section "Memory plan").
2. Build and check a small `.lean` file with cx alone.
3. Build Lean `Init` and `Std` from source with cx.
4. Build and check mathlib from source with cx.

## Memory plan

Goal: a large library is checked on a machine that has less memory than the library needs today. What can be read again from
the disk does not stay in memory; the operating system keeps as much of it as there is room (`sy_map_file` and
`sy_map_shared` of `sys.mem`).

Where the memory goes on the `.olean` route, by reading the source; to be confirmed by measurement: each file is read into
a buffer, and the buffer is given back after its module. What stays is a second copy of all expressions in the reader
(`lo_e`: 36 bytes for each expression and its hash table), about 4.5 GB for the 110 million expressions of mathlib. The
kernel keeps its own terms beside it. So mapping the input files alone saves a copy, but hardly lowers the peak.

| Step | Change | Done when |
| --- | --- | --- |
| M0 | Measure `Init` and `Std`: time of reading, converting and checking apart; memory of each table | a report; no change of the source |
| M1 | Input files are mapped, not copied | same verdicts, time not longer |
| M2 | The reader keeps no second copy: an expression goes from the mapped file to the kernel, and only a table for the module in work remains | peak on mathlib not above the text route |
| M3 | Large tables of the kernel that are seldom read live in a mapped file on the disk. Only after a measurement of which ones are seldom read: a table that is read at random becomes many times slower when it does not fit | mathlib is checked in a box with 4 GB of memory; the time is recorded |

For every step: each case with a wrong proof is still refused, and the number of accepted declarations stays the same. A
mapped file can change or get shorter while it is read, after it was validated. The reader must then refuse or stop, never
accept; a test changes and cuts a file during the run. Windows maps files in its own way and is tested natively.

M1 and M2 touch `olean.cx` only. M3 touches `kernel.cx` and waits until the open changes of it are merged.
