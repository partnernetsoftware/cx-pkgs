# proof: a small proof kernel in cx (Track FR, step F2)

`proof.kernel` checks proofs. It does not find them. A proof is a complete term in a small type
theory; the kernel type-checks it against the statement and either accepts or refuses. Everything
else (tactics, search, language models writing proofs, contracts turned into obligations) sits
outside and is untrusted: whatever it produces has to pass here.

## Type theory

The Calculus of Constructions with a universe hierarchy, the core under Coq and Lean without their
inductive types.

- Sorts: `Prop`, `Type 0`, `Type 1`, ... with `Prop : Type 0` and `Type i : Type (i+1)`.
- Terms: a sort, a variable, a constant, `(pi (x A) B)`, `(lam (x A) b)`, `(f a)`.
- `Prop` is impredicative: `(pi (x A) B)` is in `Prop` whenever `B` is. Otherwise it is in the larger
  of the sorts of `A` and `B`. This is what lets `And`, `Or`, `False`, `Eq` and `Ex` be defined as
  terms (see `corpus/logic.pf`).
- Cumulativity: a term of `Prop` is also of `Type 0`, a term of `Type i` also of `Type (i+1)`. The
  domains of two `pi` types must be convertible, not merely related.
- Equality of terms: beta reduction and unfolding of `def`. No eta, no proof irrelevance. All
  terms are strongly normalising, so the check terminates; a step budget makes it stop (and refuse)
  anyway, so a hostile input cannot hang the checker.

Left out on purpose, to keep the trusted part small: inductive types and recursion (numbers are
Church numerals, in `Type 1`), universe polymorphism (`Eq` and `Eq1` are two copies), eta.

## Source format

S-expressions, `;` starts a comment. A file is a list of declarations, checked in order:

| Form | Meaning |
|---|---|
| `(axiom N T)` | `N` has type `T`, taken as true. Listed in the trusted base of everything that uses it. |
| `(def N T V)` | `V` has type `T`; `N` unfolds to `V` in later conversions. |
| `(theorem N T V)` | `V` has type `T`; `N` stays opaque, only its type is used later. |

Sugar: `(-> A B C)` is `A -> (B -> C)`; `(pi (x A) (y B) C)` and `(lam (x A) (y B) b)` bind several
variables, the last item being the body; `(Type n)` is the sort `Type n`. Names may not repeat, and
`Prop`, `Type`, `pi`, `lam`, `->` are reserved. A name is in scope only after its declaration, so a
definition cannot refer to itself.

## What is trusted

Only `kernel.cx`: the parser, the typing rules, conversion, and the bookkeeping of axioms. Nothing
generated is believed. `pk_axioms_of(k, "name", ...)` lists the axioms a declaration depends on,
through every definition and theorem it uses: a proof that uses no axiom says so.

## Use

```c
#pragma cx use proof.kernel
pk_t *k = pk_new(5000000 /* steps */, 400000 /* nodes */);
if (pk_run(k, src, len) != 0) printf("refused: %s\n", pk_error(k));   /* "line 12: argument type mismatch" */
long accepted = pk_accepted(k);
pk_free(k);
```

`pk_run` stops at the first declaration it refuses; declarations before it stay accepted.

## Checks

`check-proof-kernel.cx` (run from the repository root, both backends):

- `corpus/logic.pf`: 43 declarations that must all be accepted: propositional logic (`And`, `Or`,
  `Not`, `False`, contraposition), Leibniz equality (symmetry, transitivity, congruence), Church
  numerals with `2 + 2 = 4` and `2 * 3 = 6` proved by computation, and the existential quantifier.
- `corpus/classical.pf`: excluded middle as an axiom, and double negation elimination from it; the
  kernel reports `lem` for it and nothing for the theorems that do not use it.
- A corpus of 19 false proofs, each of which must be refused for the stated reason and must leave
  the accepted count unchanged: `Type : Type`, a `Pi` over `Type 0` claimed to be in `Type 0`,
  a proof of `False` with the wrong body, a self-application, swapped arguments, `2 + 2 = 5` by
  `refl`, an unbound name, a self-referencing definition, a duplicate or reserved name, shadowing
  that must pick the inner binder, unbalanced input.
- Budgets: a small step budget and a small node budget each make the kernel refuse the true corpus.

The corpus was also checked against mutants of the kernel (no impredicativity rule, `Type : Type`,
no argument check, no declared-type check, variable types not shifted): each is caught by at least
one case.

## Next

F3 of Track FR: contracts and proof obligations feed this kernel, an agent proposes terms, the
kernel checks them. Before that the kernel needs inductive types and a way to check `Tape`-level
statements; this page will say so when they exist.
