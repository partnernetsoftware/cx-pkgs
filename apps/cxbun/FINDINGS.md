# What cxbun has shown about cx

The reason cxbun exists. Each entry is something met while porting a part of Bun, with a small
example that can be run again. Entries are removed when a release fixes them, and the release is
named in the commit that removes them.

Measured on cx 0.5.150, Linux x86_64, 4 cores, against gcc 13.3 compiling the same source (the
module text with the `#pragma cx` lines removed and four `#include` lines added). Times are one
or two runs each on a shared machine; where two runs differed both are given. Read them as
ratios, not as exact figures.

## Summary

| | Finding | Size |
| --- | --- | --- |
| F1 | Small `static` helpers are called, never inlined, and a call costs more than under `gcc -O0` | 10.7x `gcc -O2`, 2.6x `gcc -O0` |
| F2 | A byte scan loop is slow on the default backend; Tape is 1.5 to 2 times faster on the same loop | about 5x `gcc -O2` default, 2.4x to 3.4x Tape |
| F3 | Clearing and copying a 56-byte struct through pointers | 2.2x `gcc -O0` |
| F4 | No 128-bit integer on either backend | refused |
| F5 | A test in `tests/` cannot import the module beside the app's `main`; a local `cxroot.tsv` hides std, and the message points the wrong way | layout |
| F6 | No generics, no optional values, no slices: the port carries lengths and flags by hand | language |
| F7 | `__builtin_popcountl`, `__builtin_clzl` and `__builtin_ctzl` work but are slow loops, not one instruction | 23x, 6.5x and 2.4x `gcc -O0` |
| F8 | `realloc` that grows a block is slow: 4.5 times slower than `malloc` + `memcpy` + `free` written by hand under cx itself | 13x glibc at 4 KB |

Together, on the whole part: 6.4 million `satisfies` calls take 8.4 to 9.1 s on the default
backend and 9.3 to 9.5 s on Tape, against 1.34 s for `gcc -O2` and 4.55 s for `gcc -O0`. cx is
about 6.5 times slower than optimized C here, and about 2 times slower than C with no
optimization at all. The allocator is not the cause: 6.4 million `realloc`/`free` pairs take 0.26 s.
`order` alone, which allocates nothing: 3.31 s, against 0.67 s and 1.82 s.

    cx build apps/cxbun/bench-semver.cx -o b && time ./b 100000

The second part, glob matching (1,500 lines of bit sets, small growable arrays and a long loop
with many branches), gives the same picture from another side. 800,000 matches, half decided by
the loop alone and half by a walk over a node program:

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` | Bun's own matcher (Rust, release) |
| --- | --- | --- | --- | --- | --- |
| all | 4.27 s | 4.50 s | 1.62 s | 1.00 s | 0.43 s; 0.09 s with a prepared pattern |
| loop only | 0.47 s | 0.45 s | 0.19 s | 0.10 s | 0.06 s |
| walk only | 3.71 s | 3.95 s | 1.36 s | 0.90 s | 0.37 s |

    cx build apps/cxbun/bench-glob.cx -o b && time ./b 100000 [loop|walk]

cx is 2.6 times slower than unoptimized C on this part and 4.3 times slower than optimized C.
The last column is not a compiler comparison: upstream has shortcuts and a cache that the port
does not have yet, which is the 2.3x between it and the port under `gcc -O2`. The walk is where
F7 and F8 below were found: it counts bits for every node it settles, and builds its program in
arrays that grow.

Correctness gave no trouble in either part: the semver port passed all 864 upstream cases on its
first run, and the glob port passed all 1,492 upstream cases and agreed with upstream's matcher
on 2.5 million random cases on its first run, without one fix to the 1,500 lines. Both on both
backends, and both build for all six targets. `__builtin_mul_overflow`, 64-bit unsigned arithmetic at
the limit, structs by value, designated initializers and `qsort` callbacks all behaved.

## F1. Small helpers are not inlined, and calls are expensive

Bun's Rust leans on one-line helpers (`is_ascii_digit`, `has_pre`, `is_empty`) that its compiler
folds into the caller. The port has the same helpers, and in cx each one is a real call.

```c
/* apps/cxbun/bench/calls.cx */
static int is_digit(int c) { return c >= '0' && c <= '9'; }
static int is_ws(int c) { return c == ' ' || c == '\t' || c == '\n' || c == '\r' || c == 0x0B || c == 0x0C; }
int main(void) { long i; long s = 0;
    for (i = 0; i < 200000000; i = i + 1) s = s + is_digit((int)(i & 63)) + is_ws((int)(i & 31));
    printf("%ld\n", s); return 0; }
```

| cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- |
| 2.69 to 2.78 s | 2.74 to 3.30 s | 1.08 s | 0.26 s |

Two things are visible. No inlining of a `static` function with one return statement, on either
backend. And the call itself is heavy: `gcc -O0` does not inline either and is still 2.6 times
faster. This is the largest single cost in the port, and it will be larger in the transpiler,
where the lexer calls such helpers for every byte.

## F2. Byte scan loop

```c
/* apps/cxbun/bench/scan.cx */
static int all_ascii(const char *s, long n) { long i;
    for (i = 0; i < n; i = i + 1) { if (((unsigned char)s[i]) >= 0x80) return 0; } return 1; }
```

4 million calls over 64 bytes:

| cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- |
| 0.86 to 0.94 s | 0.42 to 0.61 s | 0.62 s | 0.18 s |

The default backend is slower than unoptimized gcc on the most common loop in any parser. Tape
is 1.5 to 2 times faster than the default backend on it, so the two backends differ in something basic
here (the load, the compare or the loop counter), which should make the cause easy to find.

## F3. Struct clear and copy

```c
/* apps/cxbun/bench/structs.cx: clear a comparator field by field, then y = x, 50 million times */
```

| cx default | cx `--via-tape` | `gcc -O0` |
| --- | --- | --- |
| 0.69 to 0.77 s | 0.65 to 0.67 s | 0.31 s |

(`gcc -O2` removes the loop, so it is not a fair number.) The range reader builds and copies
these structs for every comparator.

## F4. No 128-bit integers

```c
int main(void) { unsigned __int128 x = 1; x <<= 100; printf("%d\n", (int)(x >> 99)); return 0; }
```

    cx: x86_64 codegen error near: ` main(void) { unsigned __int128 <<<x = 1; ...
    cx: CXM-legacy-reject target=lnx/x86_64
    cx: Tape parser stopped near x = 1; ...            (with --via-tape)

Upstream reads every unsigned number into a `u128` and narrows it afterwards. The port checks for
overflow by hand before each multiply and add. The glob matcher keeps the members of an ASCII
character class in one `u128` and tests `/` and `\` with one mask; the port has two 64-bit
halves and a branch on which half. It matters more in the parts to come: wyhash and
the 64x64 to 128 multiply in the hash maps, and the float printer of the JSON and TOML readers.

## F5. An app's own module cannot be imported from its tests directory

`apps/cxbun/cxbun.cx` imports `bun.semver` because `bun/semver.cx` is beside it. A unit test in
`apps/cxbun/tests/` cannot:

    cx: tests/_probe.cx:1: module bun.semver: no file tests/bun/semver.cx; searched tests/bun/semver.cx;
        no cxroot.tsv in any ancestor directory resolving this module

Adding `apps/cxbun/cxroot.tsv` with the one row `R bun bun` makes `bun.semver` resolve and
breaks everything else, std included, because only the nearest `cxroot.tsv` is read:

    cx: tests/_probe.cx:2: module sys.fs: no file tests/sys/fs.cx; searched tests/sys/fs.cx;
        no cxroot.tsv in any ancestor directory resolving this module

The message is also misleading: there is a `cxroot.tsv` in an ancestor directory that resolves
`sys.fs` (the repository root); it was not read because a nearer one exists. The ways out today are
a row in the repository's root table (which puts an app's private module into the registry's
backend matrix) or testing through the built program, which is what cxbun does: the check replays
the vectors through `cxbun semver vectors`. A parent lookup that continues past a `cxroot.tsv`
that has no row for the prefix, or a relative form of `use`, would let an app be unit tested.

## F6. What the language does not have, seen from a Rust original

Not defects, but the cost of each port, and worth knowing when choosing what cx grows next.

- Generics: upstream's `VersionType<T>` exists for `u32` (old lockfiles) and `u64`. The port has
  the `u64` one only; the other would be a second copy of the file.
- Optional values and tagged unions: `Option<u64>` became an `int has_major` next to
  `unsigned long major`, and every `match` on a pair of options became an if-chain. The reader
  has to keep the two fields in step by hand.
- Slices: every `&[u8]` became a pointer and a length passed separately, with the lengths
  subtracted by hand at each call (`bsv_tag_parse(in + i, n - i, ...)`). cx checks array bounds,
  but nothing checks these: a wrong length here reads past the text silently.
- Compile-time tables: upstream fills `IS_PLAIN: [bool; 256]` in a `const` block. C99 has no
  such thing, so the port fills the table on the first call and tests a flag on every call
  (and the table is not `const`, so two threads could fill it at once: harmless here, since they
  write the same bytes, but it is the kind of thing a reader has to stop and check).
- Const generics: upstream's loop is `run::<const STRICT: bool>`, compiled twice, once with every
  `if STRICT` folded away. The port passes `strict` at run time and tests it at each of those places.
- Growable arrays: seven `SmallVec`s of five element types became one untyped `bgl_vec` with
  `memcpy` in and casts out. Nothing checks that an array is read with the type it was filled with.
- `cx fmt` does not exist, so layout is by hand.

## F7. Bit-count builtins are loops

```c
/* apps/cxbun/bench/bits.cx: 100 million rounds */
s = s + (unsigned long)__builtin_popcountl(x) + (unsigned long)__builtin_ctzl(x | 1UL) + (unsigned long)__builtin_clzl(x | 1UL);
```

| | cx default | cx `--via-tape` | `gcc -O0` |
| --- | --- | --- | --- |
| all three | 7.25 s | 7.32 s | 0.28 s |
| `__builtin_popcountl` alone | 5.02 s | | 0.22 s |
| `__builtin_clzl` alone | 1.74 s | | 0.27 s |
| `__builtin_ctzl` alone | 0.63 s | | 0.26 s |

All three are accepted on both backends, also by 0.5.147, and give right answers. But a popcount
costs about 50 ns, which is a loop over the bits; `gcc -O0` without any `-m` flag calls a table
routine for popcount and uses `bsf`/`bsr` for the other two. Every bit-set algorithm pays this:
the glob walk, and later the hash maps (group probing), the UTF-8 fast paths and the bundler's
bit sets. x86_64 has `popcnt`/`tzcnt`/`lzcnt` (and `bsf`/`bsr` everywhere), arm64 has `clz`,
`rbit` and `cnt`; where the instruction may be missing, the table method is still 20 times faster
than what is there now.

## F8. Growing a block with realloc

```c
/* apps/cxbun/bench/grow.cx: malloc(64), then double up to TOP items of 8 bytes, 5 million times */
```

| TOP (final size) | cx `realloc` | cx `malloc` + `memcpy` + `free` | cx `malloc` + `free`, no copy | glibc `realloc` |
| --- | --- | --- | --- | --- |
| 64 (512 bytes) | 0.98 s | 0.48 s | 0.40 s | 0.26 s |
| 512 (4 KB) | 5.67 s | 1.25 s | 0.80 s | 0.43 s |

    ./grow 5000000 512 0     # realloc;  ... 512 2 does the same by hand

`malloc`, `free` and `memcpy` are fine (1.5 to 2 times glibc; a 2 KB `memcpy` takes 28 ns).
`realloc` is not: growing to 4 KB in six steps costs 4.5 times more than allocating a new block,
copying the old one into it and freeing it, written out by hand under cx itself, and 13 times
more than glibc. So the time is not the copy; something in `realloc` itself gets slow as the
block grows. Every growable array in every
port goes through this call. This is in the libc that cx ships (base), so it goes to cc.
