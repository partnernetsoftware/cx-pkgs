# proof: a small proof kernel in cx (Track FR, step F2)

**Status of results using the old C integer model: OPEN.** Results about C or cx source obtained
through `proof.cfront` remain open until re-established with a model that accounts for signed
values, type widths and conversions. `proof.cfront` uses natural numbers and one shared maximum,
so it can accept claims that fail under the source language's integer semantics. The kernel
itself, and theorems that do not come from C code, are not affected.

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

Natural numbers are built in, stated in the language itself (the `pk_prelude` text in `kernel.cx`)
and the only declarations taken without a term: `Nat : Type 0`, `zero`, `succ`, and three
eliminators with the dependent type of induction: `nat_ind` into `Prop` (proofs by induction),
`nat_rec0` into `Type 0` and `nat_rec1` into `Type 1` (functions by recursion, such as `add`).
`(R P z s zero)` reduces to `z` and `(R P z s (succ m))` to `(s m (R P z s m))`. That is the whole
trusted extension: six prelude lines and one reduction rule (`pk_iota`). Their names are taken.

Left out on purpose, to keep the trusted part small: general inductive types (lists, trees, the
equality type as an inductive), universe polymorphism (`Eq` and `Eq1` are two copies), eta.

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

- `corpus/logic.pf`: 44 declarations that must all be accepted: propositional logic (`And`, `Or`,
  `Not`, `False`, contraposition), Leibniz equality (symmetry, transitivity, congruence), Church
  numerals with `2 + 2 = 4` and `2 * 3 = 6` proved by computation, and the existential quantifier.
- `corpus/nat.pf`: 24 declarations over the built-in numbers: `add` and `mul` by recursion,
  `0 != S n`, injectivity of `succ`, and by induction `n + 0 = n`, `m + S n = S (m + n)`,
  commutativity and associativity of `+`, and `0 <= n`.
- `corpus/classical.pf`: excluded middle as an axiom, and double negation elimination from it; the
  kernel reports `lem` for it and nothing for the theorems that do not use it.
- A corpus of 30 false proofs, each of which must be refused for the stated reason and must leave
  the accepted count unchanged: `Type : Type`, a `Pi` over `Type 0` claimed to be in `Type 0`,
  a proof of `False` with the wrong body, a self-application, swapped arguments, `2 + 2 = 5` by
  `refl`, an unbound name, a self-referencing definition, a duplicate or reserved name, shadowing
  that must pick the inner binder, unbalanced input, an induction whose step proves its own hypothesis, a wrong base case, `0 = 1`,
  `m + 1 = m`, induction into data, recursion into a sort that is too high.
- `check-proof-diff.cx`: a second checker, written separately (named variables, capture-avoiding
  substitution, full normal forms), takes the same corpus; then 3000 random token edits of its
  declarations go through both and the verdicts must be equal (about 140 accepted, the rest refused); the second checker restates the six primitives and the
  reduction rule on its own.
  Edits of the kernel (shift cutoff, substitution index, sort order, codomain check) make it fail.
- Budgets: a small step budget and a small node budget each make the kernel refuse the true corpus.

The corpus was also checked against mutants of the kernel (no impredicativity rule, `Type : Type`,
no argument check, no declared-type check, variable types not shifted): each is caught by at least
one case.

## Next

F3 of Track FR: contracts and proof obligations feed this kernel, an agent proposes terms, the
kernel checks them. Before that the kernel needs inductive types and a way to check `Tape`-level
statements; this page will say so when they exist.

## First use: the overflow guard of `mg_append`, read from the code

`std/mem/grow.cx` has `static int mg_fits(long len, long n)`: `if (n > 0x7fffffffffffffffL - len) return 0;
return 1;`, and `mg_append` calls it before `need = b->len + n`. `proof.cfront` (`cfront.cx`) reads that
function out of the file and writes it as a kernel definition; nobody copies code by hand:

    cx -run pkgs/proof/cfront-run.cx -- std/mem/grow.cx mg_fits
    (def mg_fits (-> Nat Nat Nat Nat) (lam (MAX Nat) (v_len Nat) (v_n Nat)
      (ite (ltb (sub MAX v_len) v_n) zero (succ zero))))
    (def mg_fits_ok ...)   ; one when the arguments are in 0..MAX and no + or - that is evaluated leaves it

`corpus/guard.pf` states the contract and proves it for every width (MAX is a parameter):

- `fits_safe`: if `len <= MAX` and `mg_fits` answers 1, then `len + n <= MAX`, so `need = len + n`
  cannot overflow;
- `fits_complete`: if `len + n <= MAX`, it answers 1 (a guard that always refuses is not accepted).

`pkgs/proof/pf-check.cx` runs the kernel over files: `cx -run pkgs/proof/pf-check.cx -- corpus/logic.pf
corpus/nat.pf corpus/mint.pf <definition> corpus/guard.pf`.

`check-proof-cfront.cx` also changes the source of `mg_fits` twelve ways (`>` to `>=`, the guard removed,
the wrong operand, `+` for `-`, the answers swapped, another constant, an extra condition, ...); each is
refused, by the translator or by the kernel. Two rewrites with the same meaning (the comparison the
other way round, a local variable) are accepted. A rewrite with the same meaning in a different shape
may be refused too: the proof is tied to the shape of the comparison. That fails closed.

### What the translator adds to the trusted part

About 500 lines (`cfront.cx`): a tokenizer, a parser for the subset, and the meaning it gives to the
text. The meaning is this: every integer is a natural number; `+ - * /` are `add`, `sub` (cut off at zero), `mul` and `div` (rounded down; the side condition needs a nonzero divisor); comparisons and `! && ||` give 0 or 1; the literal that is the largest value of a type is MAX and
any other literal must be at most 2000; a body is `T x = e;`, `x = e;`, `if (e) return e;` and a final
`return e;`. Anything else (pointers, loops, calls, `*`, casts, unary minus) is refused with a reason.
It reads the text of the file, not Tape: this cx has no way to print the Tape form.

### What is covered and what is not

Covered: for every width, the checked arithmetic argument about the code that is in the file; a change of
the code that breaks the guard breaks the proof (twelve cases in the check).

Checked against cx, not proved: `check-proof-cfront.cx` runs the expression of the guard on 64-bit
values, edges and 200,000 random ones, against exact arithmetic (no difference), and the helpers `wadd`,
`wsub`, `ltb` of `corpus/mint.pf` against `unsigned char` arithmetic on 12 x 12 edge values (the
numbers are unary, so a width of 8 bits is the practical limit for such a test).

Not covered:

- the precondition `0 <= len <= MAX`: it is a hypothesis of the theorem, and nothing proves that
  `mg_buf` keeps it; the caller must;
- the translator is trusted: if it gives a C operation another meaning than cx gives it, the proof is
  about the wrong thing. The model has no wrap-around and no negative numbers, so the contract holds
  only where the real arithmetic does not wrap, which is what the theorem says for this function;
- the function is checked as a separate piece: that `mg_append` calls it with `b->len` and `n`, and uses
  its answer, is read by a person;
- the compiler and the target, and the kernel itself (700 lines that the corpora and the second checker
  attack; it is not proved).

The step after this one is a translator for loops and for pointers and memory, which is much larger.

### Side conditions (`NAME_ok`)

The model has no wrap-around, so cfront also writes `NAME_ok`: a term that is one when the arguments are
in 0..MAX and every `-` that is really evaluated has `b <= a` and every `+` stays at most MAX, following
the short-circuit of `&&`, `||` and `if`. The theorems take `NAME_ok = 1` as a hypothesis. Without it the
truncated subtraction of the model could hide an underflow of the C code. Signed values below zero are not
represented: a function that tests a negative argument (`cr_fits`: `r >= 0`) is outside what is proved.

### Second guard: `cm_range`

`std/core/memory.cx` `cm_range(length, offset, count)` is `offset <= length && count <= length - offset`,
the range check of every copy and borrow of the core memory module. `range_safe` and `range_complete` in
`corpus/guard.pf` prove that it answers 1 exactly when `offset + count <= length`. Nine broken versions are
refused, one of them `offset + count <= length` (which can wrap). `SURVEY.md` lists what else in std and
pkgs fits the subset, what does not, and why.

### Division and the size guards

`corpus/divmul.pf` defines `div` (repeated subtraction with fuel) and proves the law that makes a size guard
readable: for `b >= 1`, `x <= a / b` exactly when `x * b <= a` (`div_le_mul`, `mul_le_div`). `corpus/sizes.pf`
uses it for three more pieces of real code, each now a small function of integers in its own file so the
translator can read it:

- `mm_mul_fits` (std/mem/vec.cx, the guard of `mm_alloc_n`): answers 1 exactly when `count * size` fits;
  safe and complete; seven broken versions refused, among them `count * size > MAX` (the product that wraps)
  and a division by `count` instead of `size`;
- `sya_ms_fits` (std/sys/aio.cx, the guard of every timer deadline and re-arm): `base + ms * 1000` fits;
  safe and complete; five broken versions refused, among them `100` for `1000` (a unit mistake);
- `cs_scr_total` (pkgs/crypto/scrypt.cx, the memory estimate of scrypt): when it does not answer 0, both
  `(n + p) * blk` and `2 * blk + (n + p) * blk` stay inside the type; safe only; five broken versions refused.
  Its preconditions are `blk >= 1`, `2 * blk <= MAX` and `n + p <= MAX`, which hold because `log2n <= 40`,
  `r <= 2^24` and `r * p < 2^30` are checked first in `cs_scrypt_mem`; that check is read by a person.

`mm_alloc_n`, `sy_aio_timer` and `cs_scrypt_mem` call these functions in place of the inline comparisons;
the tests of scrypt and the aio core pass unchanged. The theorem for `cs_scr_total` is about the model's
values; the `ok` term of the function lists the same conditions as the code's live operations.

## Loops over arrays: `pxh_find_hdr_end`

The function: `pxh_find_hdr_end` in `pkgs/proxy/httpproxy.cx` searches client-sent bytes for the end of the HTTP
header (CR LF CR LF). It was chosen because a wrong bound would read network data past the buffer.

What is proved (`corpus/loop.pf`, `corpus/hdr.pf`, theorem `hdr_safe`, checked by `check-proof-cfront.cx`):
for every `MAX`, `PX_HTTP_MAX_HDR`, buffer and `n` with `PX_HTTP_MAX_HDR + 3 <= MAX` and `n <= MAX`, every read
`buf[i]`..`buf[i + 3]` that the loop can make has an index below `n`, and no index sum passes `MAX`.

How: the translator reads a `for` loop with one early `return` as a recursion on a fuel of `MAX` steps;
`loop_ok` is a generic induction over that fuel with an invariant (`i <= lim`), and `hdr.pf` shows that the
invariant holds at the start and after each step. `hdr.pf` was written by a script from the translation; the
kernel checks it and trusts nothing of the script.

What it assumes and does not cover:
- Numbers are naturals with `MAX` the largest value; `-1` is modelled as `MAX + 1`. Signed values are not modelled.
- The array is any function from index to number; byte values are not limited to 0..255.
- Only safety of reads and index arithmetic is proved. That the result is correct (a found end really is
  CR LF CR LF, the result is at most `n`) is not.
- The two preconditions are assumptions about the callers (`PX_HTTP_MAX_HDR` is 16384, `n` is a length); the
  calls were read by a person, not checked.
- The proof is tied to the shape of the translation: a source change that alters it fails closed (six
  mutants of the bound are refused by `check-proof-cfront.cx`).
- Translator, kernel and compiler are trusted as before.

## Cursors: `pxsh_get_u32` and `pxsh_get_str`

The functions (`pkgs/proxy/ssh.cx`): read a 32-bit length from an SSH packet, then a string of that length.
The length comes from the peer, so a wrong check lets a string run past the packet. They sit under 41 call sites
of the SSH client and server, which is why these two were chosen.

New in the translator (`cfront.cx`): a pointer to one number (`long *pos`, `unsigned *out`) is read as `*p` and
written as `*p = e`, `*p += e`; the function then has, besides its value, one definition per such parameter
(`NAME_c<i>`), the number it holds when the function returns. A pointer that receives an offset into an array
(`const unsigned char **sp`, assigned `buf + e`) is the number `e`. `buf + e` handed to a callee is the shifted
array `(lam (k) (buf (e + k)))` with `len - e` bytes left, and the call needs `e <= len`. A call is declared
with the shape of its parameters (`cf_callee`), may stand once per statement and only where it is always
evaluated, and its result and the cells it changes are bound before the statement. `(long)x` is `x` with the
condition `x <= MAX`; `-NAME` is one negative number (`MAX + 1`), so two error codes are not told apart.
Assumed there: two such pointers of one function never point to the same number, and none points into an array
that is read. A literal is read as the largest value of a type only in the two sixteen-digit forms; 0x7fffffff and
0xffffffff are written out exactly.

What is proved (`corpus/cursor.pf`, `ssh0.pf`, `ssh.pf`), for every `MAX`, buffer, `len`, `pos` with
`len + 4 <= MAX` and `pos <= len`:
- `get_u32_safe`, `get_str_safe`: every read is inside the buffer and no sum passes `MAX`.
- `get_u32_pos`, `get_str_pos`: the cursor afterwards is still at most `len`.
- `get_str_post`: when `pxsh_get_str` answers 0, the offset and length it returns add up to exactly the new
  cursor, so the string ends where the cursor is.
The proof found one precondition the code leaves unwritten: `*pos + 4 > len` itself overflows when `len` is within
4 of the largest `long`; the theorems carry `len + 4 <= MAX`. The callers bound `len` by the packet size.

What it assumes and does not cover:
- `pxsh_be32` is not translated (the translator reads shifts and `|` of `(x << k) | e` since; not yet tried on it). `ssh0.pf` states it as an unknown function that reads
  `p[0] .. p[3]`; that is an axiom, and the checks list it as the only one these proofs use. Its result is
  assumed to fit in a `long` (`hfit` in `get_u32_fit`, `get_str_safe`): an unsigned 32-bit number is below
  the largest `long`.
- That `pos` advances by exactly 4, and that the length read is the number in the bytes, are not proved.
- Callers are read by a person: that each passes `pos <= len` (it starts at 0) and a `len` below `MAX - 4`.
- The same limits as before: naturals, byte values not limited to 0..255, translator, kernel and compiler trusted.
  The three proofs of the form `X_safe` were written by a script from the translation; the kernel checks them.
- Not yet reached: a field of a struct (`in->p`, `in->n` in `crypto/der.cx`), pointer increments, bit
  operations, stores into an array.

### The caller of `pxh_find_hdr_end`

`px_http_parse_connect_resp` (pkgs/proxy/httpproxy.cx) hands the result of `pxh_find_hdr_end` to the code that reads
`s[8] .. s[11]`. The whole function is now translated and `connect_safe` (corpus/connectp.pf, generated from the
translation, checked by the kernel) says that every read of `buf` in it is inside the buffer, every subtraction
has room and nothing overflows, given:

- every number parameter and named constant is at most `MAX` (the translation's usual hypotheses);
- `PX_HTTP_MAX_HDR + 3 <= MAX` (the hypothesis of `hdr_safe`, a number against the largest `long`) and `1000 <= MAX`
  (for the three digits of the status).

What it rests on: `hdr_safe` and `hdr_result` (the result is at most `n`, or the failure value above `MAX`),
and the contract of `mm_same` (corpus/mm0.pf, an axiom, the one the theorem depends on): it reads `n` bytes of each
range, so `n` must be at most both readable lengths; its answer is any number.

New in the translator for this: string literals passed by length only (`L`, the length is the number of bytes;
an escape is refused; a literal as data, shape `S`, is refused because its bytes are not modelled), pure calls
(shape `~...`: the call is the term itself and its conditions
sit where the call stands, so a call after `||` is only required when it is reached), a callee's own named
constants (`{NAME}`), a pointer local that is another name of an array parameter (`const char *s = (const char *)buf;`,
never set again), `{ if (c) return a; return b; }`, a local declared without a value and set later, and the
test of a pointer parameter for null. A negative number is written above `MAX`: `x < 0` is `MAX < x` and
`x >= 0` is `x <= MAX`; this is what lets `hend < 0` catch the failure value, and it holds for the values that
reach such a test (parameters, results of a callee that returns `-1`).

Not covered: byte values (chars are not signed here, so `s[9] < '0'` is read on 0..255), what the function
returns or stores (only that it stays in range), the real value of the error constants, and the callers of
`px_http_parse_connect_resp` itself. `px_http_parse_req` still reads through a struct (`out->`) and is not translated.

## What a next stage would need

The subset now covers a pure function of integers. Most guards in std and pkgs read fields and buffers
(`m->tx_len + 12 + plen > PX_MUX_TX_CAP`, `wlen - pos < clen + TAG`), have loops, or call other functions. A
rough size for the first stage that reaches them (estimates, not measurements):

- **Structs and fields (pointers to numbers and calls are done, see above; a field of a struct is not):** a state is a record of numbers; a function takes the record and returns the changed one.
  Translator: field read and write, `s->f += x`, a function call that is itself translated. About 400 lines
  more in cfront. No kernel change. Contracts then state an invariant of the record (for `mg_buf`:
  `0 <= len <= cap`, and `data` has `cap` bytes) and that each function keeps it. Cost: about 1 week for
  `mg_buf` (`mg_append`, `mg_push`, `mg_reserve`) once the translator reads fields.
- **Loops (first case done, see above; general loops with a written measure and more than one exit remain):** a loop is a recursive definition with an invariant and a measure written by a person; the
  translator makes the verification conditions. About 600 lines more, plus the invariants per loop. Needed for
  UTF-8 and base64 lengths, `mm_find`, the HPACK and yamux frame loops.
- **Pointers and memory:** a heap as a map from address to byte, a block as base and size, non-overlap of
  blocks as a hypothesis, loads and stores as map reads and writes. This is the large piece: a library of
  map lemmas (about 1,500 to 3,000 lines of `.pf`), and the part of the translator for pointer arithmetic and
  casts (about 800 lines). It also needs lists or finite maps in the kernel, which today has only `Nat`
  built in; a general inductive type would add to the trusted part (about 300 lines of kernel).
- **Bit operations and signed numbers:** `& | ^ << >>`, casts between widths, negative values: numbers become
  pairs of a width and a residue, about 600 lines of translator and 1,000 lines of lemmas.
- **Trusted part after all of it:** the translator grows from about 500 to about 2,500 lines, the kernel from
  about 750 to about 1,000. Each is checked against cx's own arithmetic on edge values, as now.

Order of value for the cost: structs and fields first (it reaches `mg_buf`, the mux and ssh frame state),
then loops, then bit operations; pointers last, because the memory model is a large new assumption and most
size bugs are caught by the arithmetic guards that this stage already covers. In the survey (SURVEY.md) five guards are
proved; the next dozen need fields only.

## A general loop, proved in three pieces

`cf_loop` (cfront.cx) cuts a function that holds one `for (i = e; C; i++)` loop into three straight
functions, with an invariant given by the caller: entry (the invariant holds at the start), step (one turn
keeps it) and exit (what follows, knowing the invariant and not C). Each goes through the usual translator.
When a translated piece reads one array parameter and writes another, its generated terms take
`(H_disjoint Nat)`. Its safety guard conjoins `H_disjoint` with the other checks. The checked
safety and invariant statements for that piece require `(Eq Nat H_disjoint one)`: the caller
must establish that no written byte range overlaps a read byte range. This is a premise of the
model and supplies no runtime pointer check. Read-only and write-only pieces have no such binder.
A function whose returned value uses a read array element after an array write is refused,
because overlap is not modelled. A constant char table element is refused when used as data
rather than as the value stored by an array write; memcpy, memmove and memset on arrays are refused.

First use: `cs_hex_encode` of crypto/b64 with the invariant `i <= n`, proved in `corpus/hex.pf` for every
length, with no axiom. No index, no multiplication or addition leaves its range. A length whose output does
not fit in `int` is refused by the code itself. What is still assumed: the constant of that limit is small
enough for the type (`2 * CS_HEX_MAX_IN + 1 <= MAX`), every input byte is at most MAX, and the step requires `H_disjoint = one` for `out` and `in`.

Contradictory premises prove anything, so every loop in the checks must also name one assignment that
satisfies its invariant and condition (`witness` in check-proof-cfront.cx, `cf_loop` part -1).

`check-proof-attack.cx` attacks the translator with random small functions, many of them wrong on
purpose, and compares what the definitions accept with what an interpreter sees. The checks run a small
fixed round; `-- SEED CASES INPUTS` runs larger ones. Add new syntax to its generator before relying on it.

`cs_b64_encode` is proved the same way (`corpus/b64e.pf`), with the invariant
`i == 3 * q && o == 4 * q && i <= n` where q counts the turns (a ghost number of cf_loop): every index, the
four table lookups, the `|` of two parts and all the arithmetic stay in range for every accepted length,
with no axiom. Assumed: the two facts that the length limit fits the type, 256 <= MAX, every input byte is
below 256, `H_disjoint = one` for `out` and `in` in the step and exit, and the ghost products `3 * q` and `4 * q` are at most MAX (true
whenever the invariant holds).

`corpus/range.pf`: the character values of the two decoders (`cs_b64_val`, `cs_hex_val`) are at most 63 and 15
when they are not refused.

`corpus/hexd.pf`: `cs_hex_decode` with the invariant `i == 2 * q && i <= n`. The evenness test on the length is
what keeps the second read `in[i + 1]` inside the buffer. The check refuses the code without it,
and the step requires `H_disjoint = one` for `out` and `in`.

`corpus/b64d.pf`: `cs_b64_decode` with the invariant `i == 4 * q && o == 3 * q && i <= data`, where data is the
number of characters before the padding. With this file every function of crypto/b64 is covered: no index,
addition, multiplication or shift in the module leaves its range. Assumed: the limit on the number of groups
fits the type (`4 * CS_B64_MAX_GROUPS + 8 <= MAX`), 256 <= MAX, the length is at most MAX, every input byte is
below 256, `H_disjoint = one` for `out` and `in` in the step, exit and skip, and the ghost products fit. Not covered: that the decoder returns the
right bytes, and that the loop ends.

A term nested more than 2000 calls deep, as text or during reduction, is refused with `term too deep`.

## New integer model: cs_hex_val and cs_b64_val (`corpus/b64val*.pf`)

For every byte, `cs_hex_val` and `cs_b64_val` of `pkgs/crypto/b64.cx` do no signed operation that leaves `int`, and
return the value in the table at the top of each value theorem, -1 for every other byte. Trusted: the kernel, the
translator `proof.ctrans` and the compiler; the byte range of the argument is given by its type `unsigned char`.
The value theorems are read with 1 <= B. `check-proof-b64val.cx` has the kernel check the proofs (no axioms),
translates `b64.cx` again and compares the result with the definitions proved about, and holds the compiled
functions against the alphabets written out, over all 256 bytes.

Constant tables: `ctrans` bounds every index of a `static const` `unsigned char` table with a brace list, but
does not read the contents; a theorem holds for any contents. A theorem that uses the size of an element
(`t[a] + 1` stays in `int`) therefore needs the assumption that the elements are bytes; for a table that is a
property of the file, not of the caller, the statement has to name it until the contents are read as a
definition of their own. Plain `char` tables and tables initialized from a C string literal are refused because
C string bytes are not modelled; `cfront` likewise refuses a char table element used as data (not as the value
written to an array), string literals as data, and memcpy/memmove/memset on arrays. Both translators refuse a
function that reads one array, writes another, and whose returned value uses the read array: overlap is not
modelled.

Bit operations: `ctrans` reads `&`, `|` and `^` on operands that are not negative (anything else is refused).
The model gives `a & b` as a sum over the bits and derives the other two from it (`corpus/cint.pf`). `check-proof-int`
evaluates these three on small values only, because checking the sum over many bits is expensive for the kernel;
larger values are covered by the comparison of the underlying C operations with compiled code.

## cr_rld

The proofs in [corpus/cr-rld.pf](corpus/cr-rld.pf) concern the translation of
`int cr_rld(long long v)` in [std/core/coregate.cx](../../std/core/coregate.cx).
They quantify over natural numbers `B, S8, S16, S32, S64, U8, U16, U32, U64,
W32, W64, v`. The model represents an integer `x` by `B + x`, so the
proof's `v` is already encoded. The specification defines `rld_limit`
independently of the translation as `2^8`, and `rld_in B v` is the
Boolean test for `B <= v <= B + rld_limit`, with both endpoints included.

In these statements, `v` denotes the encoded input and the result denotes
the value of the generated term. The encoded return value `B + 256` is
shared by the in-range input 256 and every out-of-range input.

- `cr_rld_value` equates the result to `v` when `rld_in B v` is one and
  to `B + rld_limit` otherwise.
- `cr_rld_range` says that applying `rld_in B` to the result gives one.
- `cr_rld_identity` says the result equals `v` given `LE B v` and
  `LE v (add B rld_limit)`.
- `cr_rld_sentinel` says the result equals `B + rld_limit` given
  `rld_in B v = zero`.
- `cr_rld_safe` proves that the generated guard term `cr_rld_ok` equals
  one given `u_hyp B U64 = one`,
  `i_in (sub B (succ S64)) (add B S64) v = one`, and
  `LE rld_limit S32`. These premises say `U64 <= B + 1`, that the encoded
  input is in `[max(0, B - (S64 + 1)), B + S64]`, and that `S32 >= 256`.
  In the model, the signed narrowing obligation is selected only on the
  branch returning `(int)v`.

### Reading the terms as cx behavior

For the target interpretation with signed 32-bit `int` and signed 64-bit
`long long`, take `S32 = 2^31 - 1`, `S64 = 2^63 - 1`, `U64 = 2^64`,
and `B >= 2^64 - 1`. Applying the statements to cx requires that
[proof.ctrans](ctrans.cx) faithfully reads the relevant raw source and
emits the value and guard for the function the cx frontend sees, including
literal typing, short-circuit evaluation and signed conversions. It also
requires the [integer model](corpus/cint.pf) and target parameters to match
cx. Applying the result to the running program further assumes correct cx
frontend, Tape and target execution. The scope ends at `cr_rld`. The
caller's register read, result store and remaining RLD instruction
behavior are outside the checked statements.

### Merge gate evidence

The CI [manifest](../../facts/apps-tests-manifest.tsv) registers
[check-proof-cr-rld.cx](check-proof-cr-rld.cx) in the `pkgs` shard for six
targets. When a planned cell runs that manifest row, a proof-check failure
fails the apps step and is counted as a test failure by `ci-ok`. Pull
request coverage depends on the [workflow's cell and check plan](../../.github/workflows/ci.yml).

The `proof-cr-rld.source-matches` check translates `cr_rld` from the
current `std/core/coregate.cx` with `ct_function` and compares the length
and bytes of the generated `cr_rld` and `cr_rld_ok` definitions with
[corpus/cr-rld-fns.pf](corpus/cr-rld-fns.pf). The
`proof-cr-rld.kernel-accepts` check loads `logic.pf`, `nat.pf`, `mint.pf`,
`cint.pf` and `b64val-lemmas.pf` in that order, then checks the freshly
generated definitions and the proof file.

The checker reports zero dependencies on user-declared axioms for the
five theorems and prints the outer binders from each checked type,
including parameters and hypotheses. Kernel primitives are outside that
count, and the printed trust list is fixed text. The gate exercises
selected literal and narrowing cases, checks that deleting the `S32`
hypothesis changes the binder report or causes a type mismatch, and checks
that the existing value proof is rejected for six specific source-body
variants.

The gate relies on sound [kernel](kernel.cx) parsing, binding, typing and
reduction, including the built-in natural numbers and their eliminators.
It also relies on correct artifact selection, file reads, byte comparison,
dependency reporting and exit handling, and on correct compilation and
execution of the translator, checker and their dependencies.

## cx_path_join source observation

The `cr_rld` check covers only `cr_rld`. In
[std/libc/string_extra.cx](../../std/libc/string_extra.cx), `la` and `lb`
are the source lengths and `need_sep` is 0 or 1. If the mathematical sum
`la + need_sep + lb + 1` fits in `size_t` and is at most `cap`, then the
arithmetic is exact, including the final `+ 1`. With
`tot = la + need_sep + lb`, the first copy uses offsets `[0, la)`, the
optional slash uses offset `la`, the second copy uses offsets
`[la + need_sep, tot)`, and the terminator is at `tot < cap`. A
memory-safety claim would also require valid NUL-terminated sources,
enough writable destination storage for those offsets, and the
non-overlap required by each `memcpy`. No checked theorem for this
function was identified in this checkout.
