# pkgs/lean

A checker, written in cx, for the proof terms that Lean 4 exports. It reads
the text export of a Lean library (one JSON object per line, export format
3.1.0), rebuilds every declaration and accepts the file only when each
definition and each theorem type-checks under the rules of Lean's type
theory. It does not run Lean, does not read `.olean` files and does not use
any code from Lean or from other checkers: the rules were taken from the
published descriptions of the theory and written from them.

The point: a theorem that passes here has been checked by our own code, so a
library written for Lean can be used as it is, without rewriting its proofs.

## Files

| File | What it is |
| --- | --- |
| `kernel.cx` | module `lean.kernel`: the checker |
| `lean-check.cx` | command line tool around it |
| `check-lean-kernel.cx` | the check: a real export is accepted, wrong proofs are refused |
| `fixtures/basics.txt` | export of 126 theorems with everything they depend on |
| `fixtures/basics.lean.txt` | the Lean source that export was made from |

## Use

```
cx build pkgs/lean/lean-check.cx -o lean-check
./lean-check FILE.ndjson [--strict] [--quiet] [--steps N] [--terms N]
```

The tool prints `ACCEPTED` or `REFUSED` (with the line, the declaration and
the reason), the counts, and the axioms the file declares. Exit status 0
means accepted.

From cx code:

```c
#pragma cx use lean.kernel

lk_open(0, 1);                 /* step limit (0 = default), strict */
while (...) if (!lk_line(p, n)) break;   /* one line of the export */
if (lk_error()[0]) ...         /* refused: the reason */
lk_count(1);                   /* theorems accepted */
lk_close();
```

`lk_limits(steps, terms)` bounds the work, `lk_kind(name)` tells what a name
is, `lk_axioms(buf, cap)` lists the axioms. One checker per process.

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
- Inductive types, including mutual and indexed families: parameters,
  universe of fields, strict positivity, which universes a recursor may
  eliminate into. The recursor types and computation rules are **built here
  from the constructors** and compared with the ones in the file; the file's
  version is not believed.
- Quotients: the four constants must have exactly the expected types, and
  `Eq` must have the expected shape.
- A theorem's statement must be a proposition and its proof must have that
  statement as its type. `unsafe` and `partial` declarations are refused.

## What is not checked yet

Stated plainly, because a checker is only worth what it refuses:

1. **Nested inductive types** (a type that occurs inside another type's
   arguments in its own constructors, for example `Lean.Syntax`). Their
   recursors are type-checked but taken from the file instead of rebuilt.
   Each such group is counted (`nested_groups_on_trust`), and `--strict`
   refuses them. The fixture passes in strict mode.
2. **Fast arithmetic on literals.** `Nat.add`, `Nat.mul`, `Nat.pow` and the
   like are computed on big numbers directly. That the definitions in the
   file with those names really are the standard ones is assumed, not
   verified.
3. The universe ordering test is sound but not complete: it can refuse a
   valid file, never accept a wrong one.
4. Limits: recursion depth 20000, a step budget and a term budget; a file
   that exceeds them is refused, not accepted.
5. No comparison run against other checkers on a shared collection of wrong
   proofs yet.

Axioms are accepted as axioms and listed; whether a result may rest on an
axiom is the reader's decision. `sorryAx` appears in the list when the
library declares it.

## Measured

Lean's `Init` library (toolchain 4.37.1), exported to 369 MB of text,
6.9 million lines:

| | |
| --- | --- |
| declarations accepted | 62,454 |
| of them theorems | 44,311 |
| inductive groups rebuilt | 613 (1 nested group on trust) |
| time, linux x86_64, one core | about 63 s |
| peak memory | about 0.45 GB (sampled once a second) |
| size of the checker executable | 172 KB |

The fixture (126 theorems, 541 declarations) checks in strict mode in under
a second. The check also builds about 35 wrong inputs and requires each to
be refused: a proof of `False`, `Type : Type`, `0 = 1` and `2 + 2 = 5` by
reflexivity, a witness taken out of an existence proof into data, a wrong
recursor rule, a non-positive inductive type, a field in too large a
universe, malformed lines, and more. It also gives 42 theorems the proof of
another theorem and requires all 42 to be refused.

## How the fixture is made

Lean is used on the developer's machine only, to produce the export; nothing
of it is shipped or needed to run the checker.

```
lean -o Basics.olean Basics.lean
LEAN_PATH=. leanexport Basics -- CxFix.two_add_two ... > basics.txt
```

`leanexport` is part of the Lean toolchain since the exporter moved into it.
A whole library: `leanexport Init > Init.ndjson`.
