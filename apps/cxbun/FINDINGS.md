# What cxbun has shown about cx

The reason cxbun exists. Each entry is something met while porting a part of Bun, with a small
example that can be run again. Entries are removed when a release fixes them, and the release is
named in the commit that removes them.

Measured on cx 0.5.150, Linux x86_64, 4 cores, against gcc 13.3 compiling the same source (the
module text with the `#pragma cx` lines removed and four `#include` lines added). Times are one
or two runs each on a shared machine; where two runs differed both are given. Read them as
ratios, not as exact figures.

Every example was run again on cx 0.5.152, the newest release, on 2026-12-23. Three entries
are gone because that release compiles what they showed: F9 (a struct initialised from
`a.b[i]`), F11 (a member name of 32 characters or more on arm64) and F22 (a struct
initialised from a member of a member, `T t = p->a.b;`). The other refusals (F4, F13, F14,
F15, F17, F27) are refused as before, and no timing moved by more than the difference
between two runs.

## Summary

| | Finding | Size |
| --- | --- | --- |
| F1 | Small `static` helpers are called, never inlined, and a call costs more than under `gcc -O0` | 10.7x `gcc -O2`, 2.6x `gcc -O0` |
| F2 | A byte scan loop is slow on the default backend; Tape is 1.5 to 2 times faster on the same loop. A loop over an array of structs with a counter (sixteenth part) is slow on both | about 5x `gcc -O2` default, 2.4x to 3.4x Tape; structs: 4.3x and 3.6x, and 1.4x and 1.2x `gcc -O0` |
| F3 | Clearing and copying a 56-byte struct through pointers | 2.2x `gcc -O0` |
| F4 | No 128-bit integer on either backend | refused |
| F5 | A test in `tests/` cannot import the module beside the app's `main`; a local `cxroot.tsv` hides std, and the message points the wrong way | layout |
| F6 | No generics, no optional values, no slices: the port carries lengths and flags by hand | language |
| F7 | `__builtin_popcountl`, `__builtin_clzl` and `__builtin_ctzl` work but are slow loops, not one instruction | 23x, 6.5x and 2.4x `gcc -O0` |
| F8 | `realloc` that grows a block is slow: 4.5 times slower than `malloc` + `memcpy` + `free` written by hand under cx itself | 13x glibc at 4 KB |
| F10 | std has no directory handles on all six targets: no listing or `stat` relative to an open directory on Windows, no link kind in a Windows listing, no file identity from `sy_stat` there, names above 255 bytes end a listing || std, closed |
| F12 | The libc routines for small blocks are slow: `memmove` to an overlapping place, `memcmp`, `strlen`, and to a lesser degree `memcpy`, `malloc` and `free` | 14x, 5x to 10x, 6x to 10x, 3x and 2.5x glibc |
| F13 | Under `--via-tape`, a call to a function that is `static` in another module is reported as "Tape parser stopped near" some other statement; the default backend names the function and the cause | message |
| F14 | A module is refused when an exported function has `#ifdef` inside its body ("exports F under #if"), though the function itself is declared unconditionally | refused |
| F15 | The default backend for x86_64 refuses a variable that is a two-dimensional array of structs, `T rows[4][3];`; arm64, Tape, the same array as a struct member and two-dimensional arrays of numbers compile | refused |
| F16 | A program cannot ask how much stack is left. A recursive reader has to pick a fixed depth limit; past the stack the default backend dies with a segmentation fault, Tape stops with a message and exit 125, and Tape needs 1.3 to 1.7 times the stack per call | missing |
| F17 | `strtoull` is not in the libc; `ldexp` and `sqrtf` are known to Tape and refused by the default backend | missing, backends differ |
| F18 | Reading a number is slow: `strtod` takes 2.5 microseconds, whatever the text. `%.17g` is 3 times glibc on the default backend and 18 times on Tape. (Printing the shortest form that reads back took 30 to 34 microseconds; `text.num` does it in 0.3 since cx-pkgs PR 432) | 26x glibc reading |
| F19 | std knows no Unicode property: nothing says whether a code point is a letter, may start an identifier, or is white space | std, missing |
| F20 | On win/arm64 the default backend converts an `unsigned long long` of 2^63 or more to `double` wrongly: the low bits are dropped before rounding, so `0x8000000000000401` becomes 2^63 and not the next double above it. Seen on a real machine in CI; Tape and the five other targets are right | wrong value, one target, one backend |
| F21 | `mem.map`, std's map from a text to a pointer, looks at every entry for each lookup and allows 64 maps at a time: putting in 40,000 keys takes 3.6 s. A reader that must find a key in a table of any size writes its own index. **Fixed in std**: `mem.map` has a hash table now, 40,000 keys take 0.014 s, and any number of maps | std, quadratic, closed |
| F23 | Nothing finds the first byte of a set quickly. `strcspn` in the libc is 40 times glibc and 3 times slower than a table loop written in cx; std has no such routine; a reader's stop finder is a byte loop at the speed of `gcc -O0`, where upstream looks at 64 bytes at a time | 40x glibc; loop 4.7x `gcc -O2` |
| F24 | `calloc` clears its block far slower than `memset` does: a block from `calloc` costs 6.5 times (Tape 8 times) what `malloc` and `memset` of the same block cost, at every size from 4 KB to 1 MB | 6.5x glibc, 6.5x cx's own `memset` |
| F25 | `__builtin_add_overflow` is there and right, and slow: a 256-bit addition written with it takes 4 times as long as the same addition with the carries found by comparing, and 6.4 times `gcc -O0` | 4x cx itself, 14x `gcc -O2` |
| F26 | The default backend returns a struct by value through a shared area with a counter and a string copy: a function that returns twelve bytes costs 3.5 times the same function returning a pointer. Tape is level with `gcc -O0` here, but refuses a returned struct of 2,048 bytes | 5x `gcc -O0`, default backend |
| F27 | The default backend refuses a struct with more than 64 members, with a message that names neither the struct nor the limit; Tape compiles it | refused |
| F28 | The math library is thin and the two backends do not agree. The default backend has no `cbrt`, `atan2`, `fmod`, `hypot` and no function of `float` at all; Tape has those four and `sqrtf`, no other `float` function. Where both have a function their answers differ in the last place (`cos`, `tan`, `asin`, `pow`). std has no shortest printing of a `float` | missing, backends differ, value differs by backend |
| F29 | On the default backend (x86_64) every `float` operation converts both operands from double and the result back: `a * 0.5f + 1.0f` is two operations and nine conversions, and runs 4 times slower than the same line in `double`. Tape does it as unoptimized C does. The values are right | slow |
| F30 | The default backend for x86_64 refuses a program with more than 256 struct types ("type-capacity", no file, no name); arm64 and Tape take them. cxbun reached it at part 33 | refused |
| F31 | Two modules may not use each other, and a module may not declare a function that another defines: code that calls both ways needs a function pointer handed over at run time, or one module | language |
| F32 | Tape takes at most about 8,192 data records in a program (8,171 different string literals are refused, ".str: invalid data record or data limit") and refuses one `&&` chain of 66 terms ("unresolved branch target"); the default backend builds both. cxbun's own check met both | open: cx 0.5.150 to 0.5.155, x86_64 and arm64; cc plans v0.5.157 |
| F33 | The default backend for arm64 takes at most 4,095 pointers to string literals in initialised arrays in a whole program ("arm64 reject at merged:N near ...", no limit named); x86_64 and Tape take more. cxbun's case generator met it at part 54 | open: cx 0.5.152 and 0.5.155, lnx/arm64 and osx/arm64 |
| F34 | The default backend for arm64 refuses cxbun's check file once it passes about 1 MB of source ("arm64 rt reject i=0 name=strstr ... slen=533244"); which limit is hit is not found. The cases from part 56 on are a check file of their own | open: cx 0.5.152 to 0.5.156, lnx/arm64; cc plans equal limits for the arm64 targets in v0.5.158 |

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

The third part, the directory walk of `Glob.scan` (1,200 lines: a work stack, bit sets, path
joins, links and their cycles), is bound by the file system and not by the compiler, and there cx
keeps up. Over the checkouts of three repositories (26,000 files), one scan as a whole process,
with start, sort and output, against one warm `scanSync` call inside Bun 1.5.0:

| pattern | paths | cx default | cx `--via-tape` | Bun 1.5.0 |
| --- | --- | --- | --- | --- |
| `**/*.cx` | 2,755 | 31 ms | 28 ms | 21 ms |
| `**/*` | 27,450 | 64 ms | 70 ms | 27 ms |
| `**/tests/**/*.{cx,tsv}` | 1,019 | 27 ms | 31 ms | 18 ms |

Both make the same system calls for the first pattern (cx 2,919 `openat` and 5,943 `getdents64`,
Bun 2,942 and 5,886), so what is left is the matching and the path building. Correctness: the
port agreed with Bun 1.5.0 itself on all 133 upstream cases and on 17,000 random scans of a tree
with links, cycles, hidden and odd names (but for one scan that left the tree and read a
directory while it changed). Two things had to be fixed on the way, both found by
that comparison within minutes and neither a cx problem: the port opened `link/..` afresh where
upstream goes on with the directory it holds open, and a test harness of mine dropped an empty
field. F10 below came out of this part, and a refusal by the default backend that 0.5.152
has since repaired (a struct initialised from `a.b[i]`).

The fourth part, `node:path` (900 lines: byte loops over short texts, with small copies around
them), is the first where cx falls behind unoptimized C by more than the usual factor. 2.4
million rounds of `normalize`, `join`, `relative`, `parse`, `basename`, `dirname` and `extname`
on eight paths (16.8 million calls):

| cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` | Bun 1.5.0, the same calls from JavaScript |
| --- | --- | --- | --- | --- |
| 7.2 to 7.5 s | 5.5 to 5.7 s | 2.7 to 4.0 s | 1.5 s | 2.5 s |

    cx build apps/cxbun/bench-path.cx -o b && time ./b 300000

Tape is the faster backend here by a quarter. Next to the calls and byte loops of F1 and F2, the
functions lean on `memmove`, `memcpy`, `memcmp`, `strlen` and `malloc` for blocks of a few dozen
bytes, and those are where cx's libc is furthest from glibc (F12). How the 7 seconds divide
between the two was not measured. Correctness again gave no trouble: all 754 cases taken from
Bun's tests and 220,000 random calls compared with Bun 1.5.0 itself passed on the first run, on
both backends and with the floor compiler. F12 and F13 came out of this part.

The fifth part, `which` (400 lines: path building and questions to the file system, with the
POSIX and the Windows rules side by side), is bound by `stat` calls and was not timed. The POSIX
rules agreed with Bun 1.5.0 itself on 11,000 random lookups on the first run. One thing in the
tests was not a cx matter but worth knowing: the cloud machine sets
`NoDefaultCurrentDirectoryInExePath`, the variable that turns the Windows working-directory
lookup off, so that rule looked broken until the variable was found. F14 came out of this part.

The sixth part, dotenv (700 lines: one pass over the bytes of a file, a hash map that keeps the
order of its keys, and a small recursive expansion), allocates two blocks for every variable.
An env file of 50,000 lines (1.8 MB; plain, quoted and expanded values in equal shares), parsed
and expanded 20 times:

| cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- |
| 0.67 s | 0.68 s | 0.53 s | 0.27 s |

    cx build apps/cxbun/bench-dotenv.cx -o b && time ./b 50000

1.3 times unoptimized C and 2.5 times optimized C: the closest cx has come in these parts, on
code that is mostly one long loop with few calls in it, which fits F1. Correctness gave no
trouble: 60,000 random env files and 9,300 random directories of env files gave the same
variables as Bun 1.5.0 itself on the first run, on both backends, and the port was not changed
once after it first compiled. The extractor for this part reads a test file that is a program
(1,500 lines of TypeScript) and is itself 1,300 lines of cx; F15 was met there.

The seventh part is the JSON reader of `src/parsers` (2,300 lines of cx for 2,800 of Rust without its unit tests: an
index pass over every byte, then a recursive descent over the index that builds a tree; numbers
in every JavaScript spelling, both quotes, escapes, comments, messages with their places). A
document of 40,000 records (9.7 MB: short keys, strings with and without escapes, integers,
fractions, a nested array and object) read 10 times:

| cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- |
| 4.2 to 4.6 s | 4.3 to 5.3 s | 1.6 to 1.9 s | 0.9 to 1.1 s |

    cx build apps/cxbun/bench-json.cx -o b && time ./b 40000

2.5 times unoptimized C and 4.5 times optimized C, the widest gap to `gcc -O0` since the glob
matcher, and the reason is the same as there (F1): the port reads the source through a
one-line bounds-checked helper, 15 million calls for one read of this document, and the other
functions near the top of the profile are as small. Under gcc the profile says the same thing
in small: that helper alone is 15% of the time at `-O0`. Nothing here separates the cost of calls
from that of `realloc` (F8), which grows the index and the tree.

Correctness again gave no trouble, and this is the part where it was most likely to: the
reader depends on `strtod` and the printer on the shortest round-trip form of a double.
`strtod` gave the correctly rounded value for 20,000 decimal texts on both backends, and `tx_dtoa_shortest` of `text.num` printed every number as
JavaScript does. 220,000 random documents gave the same value or the same error message as
`Bun.JSONC.parse` of Bun 1.5.0, and 7,500 more, read as plain JSON, gave the same warnings and
errors at the same line and column as `bun build`, on both backends and with the floor
compiler; the port compiled on the first try and no difference found was the port's. F16 and
F17 came out of this part.

The eighth part, ini (900 lines: the reader of `.npmrc`, on top of the JSON reader and the
dotenv map), was not timed: it is line splitting around two parts that were. All 58 cases of
Bun's ini tests passed on the first build. It is the first part with a tree of nodes that
point at each other (`struct bni_node` with `bni_node **items`), and both backends took the
self-referential type, the arrays of pointers and 512 levels of recursion over them without
comment. What it showed is not in the compiler but in the layout: F5, for the third time.

The ninth part is the JSON5 reader of `src/parsers` (1,000 lines of cx for 1,260 of Rust: a
scanner that hands out one token at a time and a recursive descent over the tokens that builds
a tree of nodes, one allocation each; identifiers in every script through two tables of code
point ranges). A document of 40,000 records (9.5 MB: keys without quotes, both quotes, a
comment per record, hex and signed numbers, commas after the last item) read 10 times:

| cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- |
| 5.0 to 6.1 s | 4.9 to 7.2 s | 2.5 to 3.1 s | 2.0 to 2.2 s |

    cx build apps/cxbun/bench-json5.cx -o b && time ./b 40000

About 2 times unoptimized C and 2.5 times optimized C. The two gcc columns are close because
most of the time under gcc is the allocator, 1.6 million small blocks for one read: the
reader's own functions are 0.9 s of the 2.8 s at `-O0`. So this part is half an allocator
benchmark, and cx's allocator holds up (F12 has the figures); the other half is F1 again,
21 million calls of the scanner and 37 million of a one-line `peek` for ten reads.

Correctness gave no trouble in the reader: it compiled on the first try, and the one
difference the first 20,000 random documents showed was the port's (which token an error
is charged to when a token fails half way). After that, 320,000 documents gave the same
value or message as `Bun.JSON5.parse`, on both backends and with the floor compiler, hex
numbers of 26 digits rounded to the nearest double included: a `uint64_t` converts to
`double` correctly on both backends. What the part showed is around the reader. Printing
a document with fractions took 6 to 7 times as long as reading it, which is F18. The tables it
needed are F19. And its extractor is the fourth file with a copy of code that a sibling
already has (F5).

The tenth part is the TOML reader of `src/parsers` (1,660 lines of cx for 2,150 of Rust: a
scanner with one function for each place a token can stand in, since `3.14` is a number
after `=` and two keys before it, and a parser that builds tables and keeps TOML's rules on
what may be defined twice). A document of 40,000 records the shape of a lock file (14.4 MB:
an array of tables, strings in three of the four spellings, hex, a float, a date, an array,
an inline table with a dotted key, a sub-table, a comment) read 10 times:

| cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- |
| 7.2 to 7.3 s | 7.4 to 8.3 s | 5.5 to 5.7 s | 3.5 to 3.7 s |

    cx build apps/cxbun/bench-toml.cx -o b && time ./b 40000

1.3 times unoptimized C and 2 times optimized C, the closest of all parts, and for the
reason the JSON5 part gave: the port allocates one block for every key, string and node
(about 2.5 million for one read), so more than half of the time under `gcc -O0` is the
allocator too, and what is left is F1 (243 million calls of a one-line `peek` in ten reads).

This is the first part where nothing had to be fixed after the first build. The first
20,000 random documents gave the same value or the same message as `Bun.TOML.parse`, and so
did the next 500,000, on both backends and with the floor compiler: 64-bit unsigned
arithmetic with its overflow checks, the integer limits at 2^53 and 2^63, floats, 500
levels of nesting, tables of a thousand keys. What cx itself showed here is small: the
integer to `double` step is written through a signed value because of F20. What std
showed is F21: upstream keeps a hash map beside every large table so that a table of any
size is read in linear time, std's map cannot do that job, and the port has its own index,
the fourth hash table written by hand in this app. And F5 once more: the fourth copy of the
reader of JavaScript literals, the third of the buffer type.

The eleventh part is the YAML reader of `src/parsers` (3,100 lines of cx for 6,200 of
Rust: a tokenizer that is told by the parser what may stand where it is, scalar scanners
that fold lines and resolve numbers as they go, a parser for the block and flow forms with
anchors, aliases, merge keys and tags) and, from `YAMLObject.rs`, the document as
JavaScript gets it. A stream of 40,000 records the shape of a lock file (15 MB: a sequence
of mappings, plain and quoted strings, numbers in three forms, a literal scalar, a flow
sequence, a flow mapping with an anchor and its alias, a nested mapping, a comment) read
10 times:

| cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` | Bun 1.5.0, `Bun.YAML.parse`, objects included |
| --- | --- | --- | --- | --- |
| 12.3 to 12.5 s | 12.6 to 12.7 s | 5.1 to 5.2 s | 2.6 s | 3.3 s |

    cx build apps/cxbun/bench-yaml.cx -o b && time ./b 40000

2.4 times unoptimized C and 4.7 times optimized C: with the glob matcher the widest gap to
`gcc -O0` of all parts, and the opposite of the TOML part before it. The allocator is not
in the way this time, since the nodes come from blocks of 64 KB. What is left is the
reader's own shape, which is upstream's: one call of a one-line function for nearly every
byte (`next` 73 million times and `inc` 55 million for 75 MB), 27 million appends of a few
bytes to a buffer, and a profile with no function above 9%. That is F1 with nothing else
in front of it: under `gcc -O2` those helpers are gone, under `gcc -O0` each is a cheap
call, under cx each is a call that costs twice that.

The reader was right from its first build. 1.8 million random streams gave the same value
or message as `Bun.YAML.parse`, on both backends and with the floor compiler, and all
2,028 cases from Bun's tests passed on the first replay (after the extractor learned to
leave out tests marked `todo`). Everything the comparison found was one step later, in how
JavaScript sees the document, and none of it had to do with cx. What cx showed:

- One line that did not compile, and only on x86_64: a struct initialised from a member of
  a member, `T t = p->a.b;` (repaired in 0.5.152).
- F21's fix at work: anchors, tag handles, the index of merged keys and the identity of
  shared nodes are all `mem.map` now. It is the first reader in this app with no hash
  table of its own.
- F16 again, sharper than before: upstream records with every anchor how deep its node
  is, so that an alias cannot smuggle in depth, and then asks the stack. The port can only
  count, and 500 nodes inside one another is far less than Bun takes (a block mapping 250
  levels deep is refused here and read there).
- F5 again: `tools/extract-yaml-vectors.cx` is the fifth copy of the reader of JavaScript
  literals.

The twelfth part is the XML reader of `src/parsers` (2,700 lines of cx for 4,250 of Rust
and 420 of index: a scanner over a stack of input frames, one for the document and one for
each entity being replaced, a parser for the declaration, the DOCTYPE with its internal
subset and the element tree, and two sinks, the compact object and the tree of nodes). A
feed of 40,000 entries (18.6 MB: a DOCTYPE with two entities, and per entry three
attributes, short children, entity and character references, a CDATA section, a comment,
an empty element and a repeated child) read 10 times as the compact object:

| cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` | Bun 1.5.0, `Bun.XML.parse`, objects included |
| --- | --- | --- | --- | --- |
| 7.2 to 7.3 s | 6.2 s | 3.9 to 4.1 s | 1.3 s | 1.2 s |

    cx build apps/cxbun/bench-xml.cx -o b && time ./b 40000

1.8 times unoptimized C and 5.5 times optimized C on the default backend, 1.5 and 4.7 on
Tape. Tape runs this part 15% faster than the default backend, which it did for neither
the semver nor the YAML part, and it is the first part where Bun, which also has to make the JavaScript objects, is ahead of the
port compiled by `gcc -O2`. Both have one cause. A third of the time (in the profile of
the C build) is three loops over bytes: the check that the document is UTF-8, the search for the next byte at which text or
an attribute value stops, and the class lookup inside it. Those loops are F2, where Tape is
the better backend, and they are what upstream does not do one byte at a time: its
`xml_index.rs` marks the stop positions of 64 bytes at once, and the port has nothing to
put in its place (F23). The rest is F1 once more: `peek`, `at_end`, `here` and the
character tests are called 49 to 140 million times each.

The reader was right nearly from its first build. 750,000 random documents gave the same
value or message as `Bun.XML.parse` in all four ways of calling it, except for one rule
that upstream has without meaning to (U+FFFE and U+FFFF are not noticed inside the XML
declaration, which is read before the index exists), and all 2,086 cases from Bun's tests
passed on the first replay. What cx showed:

- F23, the missing stop finder.
- The refusal met in the YAML reader did not come back only because the port now writes
  `T t; t = p->a.b;` by habit (0.5.152 takes both spellings).
- F16 from the other side: this reader keeps its own stack of open elements, as upstream
  does, so depth costs memory and not stack, and the limit is upstream's 100,000. It is
  Bun that cannot follow: it gives up near 21,000 elements when it builds the JavaScript
  value. The DOCTYPE's content models are still read by recursion, and there the port
  counts to 1,000.
- F21's fix again: the entities, the attribute lists and the gathering of children that
  share a name are `mem.map`.
- F5 again: `tools/extract-xml-vectors.cx` is the sixth copy of the reader of JavaScript
  literals.

The thirteenth part is the patch half of `src/text_diff`: `Bun.diff.parsePatch` and
`Bun.diff.applyPatch` (1,560 lines of cx for the 1,200 lines of `patch.rs` that read and
apply a patch and the rules of the JavaScript layer for what may be applied; the half that
makes a diff is the next part). A source of 200,000 lines (4.7 MB) and a patch of 2,000
hunks, parsed and applied 10 times as the hunks say and 10 times with every hunk 1,000
lines from where it says, so that its place has to be found through the index of line
hashes:

| cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` | Bun 1.5.0, the 20 calls alone |
| --- | --- | --- | --- | --- |
| 1.26 to 1.29 s | 1.10 to 1.14 s | 0.79 to 0.90 s | 0.24 to 0.27 s | 0.12 s |

    cx build apps/cxbun/bench-patch.cx -o b && time ./b 200000

Writing the source and the patch is 0.05 to 0.10 s of each figure. 1.5 times unoptimized C
and 5 times optimized C on the default backend, 1.3 and 4.4 on Tape, which is 12% faster
here as it was for XML, and for the same reason: what is left in the profile of the C
build is loops over the text, 38% in the one that looks for line ends to see which line
endings the source has, 19% in the hash of each line. A JavaScript string is 16-bit units,
so these loops are over `unsigned short`, where even C has nothing to call: `memchr` is
for bytes and `wmemchr` for 32 bits. Upstream goes over the same text in its 8-bit form
when the string has one, and with vector instructions. F23 asks for the first byte of a
set; the same routine for 16-bit units is what this part and the diff search after it
would use.

The port was right from its first build: 353,000 random cases and the five that use up
the limit on the search gave Bun's answer, message for message, and all 187 cases from
Bun's tests passed on the first replay. What cx showed:

- F1, measured by accident. The first build copied the unchanged stretches of the source
  to the result one unit at a time through a ten-line `push`: 99 million calls, 0.40 s of
  1.66 s under cx, 0.24 s under `gcc -O0` and 0.09 s under `gcc -O2`. One `memcpy` in its
  place took a quarter off the whole run. The original writes `extend_from_slice` and
  never sees the difference.
- F4 by way of a hash. Upstream hashes each line with wyhash, which is built on the
  128-bit product of two 64-bit numbers. Only equal hashes are ever looked at, and every
  place they point to is compared in full, so the port uses another hash (FNV-1a with a
  last mix) and gives the same answers; a port that had to give the same hash values could
  not have been written this way.
- F5 again, and further: the tests are tables whose rows are written with templates,
  spreads and small functions, so `tools/extract-patch-vectors.cx` is no longer a reader
  of literals but a small evaluator of JavaScript values (1,400 lines), the seventh program
  in `tools/` that begins with the same 300 lines.
- Nothing was refused by either backend, on any of the six targets, at the floor compiler
  or the current one.

The fourteenth part is the other half of `src/text_diff`, the search: `Bun.diff.lines`,
`words`, `chars`, `hunks` and `createPatch` (2,190 lines of cx for `tokens.rs`, `lines.rs`,
`bit_rows.rs` and what `lib.rs` puts around them). Three kinds of work on texts made from a
fixed seed: 200,000 lines with one in a hundred changed, compared by lines 10 times;
50,000 pairs of 48 letters that differ in every sixth place, by characters; and 20,000
words against 20,000 of which a third are the same, by words:

| cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` | Bun 1.5.0, the calls alone |
| --- | --- | --- | --- | --- |
| 1.49 to 1.62 s | 1.52 to 1.59 s | 1.19 to 1.42 s | 0.52 to 0.76 s | 0.34 s |

    cx build apps/cxbun/bench-diff.cx -o b && time ./b 200000      # ./b 200000 short for one kind

1.25 times unoptimized C and 2.8 times optimized C, the smallest gap of any part so far,
and the two backends level. The reason is the shape of the code: upstream's search is
written as loops over words of 64 bits (a row of the table is one add with carry, two
ands and an or for 64 tokens at once), with few calls, and that is what cx compiles best.
The long kind by itself is 1.13 times `gcc -O0`; the two kinds with many small diffs are
1.8 times, where the time goes to calls and small allocations rather than to the search
(F1, F12). Bun is
4 times faster than this port on the whole and 9 times on the first kind, where upstream
has the text in its 8-bit form and hashes it eight bytes at a time, and the port goes over
16-bit units one by one (F23 for 16-bit units, as in the thirteenth part; and F4: the hash
is FNV-1a again because wyhash needs the 128-bit product).

The port needed more comparing than any before it, because a wrong diff is still a
diff: it applies, it has the right length, and only the choice among equal scripts
differs. The first full comparison differed from Bun in 98 of 2,000 cases, all of them one
number (the default context is 3 lines, not 4, in `DiffObject.rs` and not in the files
that were ported); after that 120,000 random pairs and both runs over all of UTF-16 were
the same. What cx showed:

- F24, new, found by the benchmark and not by reading. The first build spent 2.3 s on the
  50,000 small diffs, 5 times `gcc -O0`. Each one cleared a table of 262,144 bytes (an id
  for every 16-bit unit) that it got from `calloc`, and `calloc` under cx takes 35
  microseconds for that where `malloc` and `memset` take 5. The port now makes that table
  only for texts of 4,096 tokens or more, which is right in any case (0.35 s), but nothing
  in the source said that `calloc` was the expensive line: the same code is fast under
  glibc.
- F19 is now a hole in a result and not only extra work. `ignoreCase` lowercases with
  Unicode's full mapping (and the final sigma rule); cx has no case mapping, so the port
  lowercases Latin-1 and refuses a text with anything above it. 7 of upstream's 96 cases
  are refused for this, the only cases from Bun's tests that any part so far cannot
  answer. A `text.unicode` with `to_lower` would close it.
- F6 at its most visible. Upstream is generic twice over: over the unit (`u8` or `u16`)
  and over the number of words in a row (`diff_short::<1>`, `<2>`, `<4>`, which the Rust
  compiler turns into three straight-line routines). The port has one width of unit and
  one routine with the word count as a variable, so its short diffs run a loop of one
  turn where upstream has none.
- F7 did not come back: the rows of bits need an add with carry, not a count of bits.
  There is no way to ask for the carry of an addition in cx either, so it is two
  comparisons (`sum < x`), which costs little here.
- F5 was avoided this time: the tests of the diff are in the same file as the tests of
  patches, so `tools/extract-patch-vectors.cx` grew a second output instead of an eighth
  copy being made.
- Not ported, and said so in the result: `search_bounded` of `lib.rs` with `bits.rs`
  (1,700 lines), which upstream reaches only for long texts that are far apart, after
  both other searches have spent their work. A diff that gets there is refused, exit 3,
  because the script it would give is one of many and only upstream's code picks
  upstream's. That is the next part.
- Nothing was refused by either backend, on any of the six targets, at the floor compiler
  or the current one.

The fifteenth part is what the fourteenth left out: upstream's last resort, the search with
bounded work (`search_bounded` of `lib.rs` and all of `bits.rs`, 1,600 lines of Rust, 1,380
of cx in `bun/diff.cx`). It answers for texts too long for the rows of bits and too far
apart for the search by diagonals: it solves a box exactly when it can, cuts it at tokens
that both sides have once when it cannot, then at the points of furthest progress, and
gives up what is left when its budget of steps is spent. Ten diffs of 100,000 lines
against 100,000 unrelated ones:

| cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` | Bun 1.5.0 |
| --- | --- | --- | --- | --- |
| 1.62 to 1.66 s | 1.67 to 1.71 s | 1.03 to 1.06 s | 0.38 to 0.40 s | 0.40 s |

    cx build apps/cxbun/bench-diff.cx -o b && time ./b 200000 last     # one such diff, with the texts made first

Here `gcc -O2` on the port and Bun take the same time, so nothing separates the two but
the compiler: no vector instructions, no 8-bit text, the same loops. That makes this the
cleanest measure of cx so far: 1.6 times unoptimized C and 4.2 times optimized C. A third
of the C build's time is one function of twelve lines, the step that adds two rows of 256
bits (7.6 million calls in the ten diffs), and the rest is short loops over arrays of
32-bit numbers.

The port gave Bun's answer on its first build, and on every pair tried after it (33 that
reach this search, 10 to 30 MB of answers a run, compared byte for byte). What cx showed:

- F25, new. Upstream writes the 256-bit addition with `carrying_add` and a 128-bit sum,
  which Rust turns into four `adc` instructions. cx has neither a 128-bit integer (F4) nor
  a way to reach the carry flag, except `__builtin_add_overflow`, which is the builtin
  made for this; it is accepted on both backends, gives the right answer, and is four times
  slower than two comparisons. The port uses the comparisons.
- F7 again, avoided: the search counts the bits of a word in every block of every strip.
  The port has its own count (shifts and one multiplication) because the builtin is a loop.
- F17 again: `sqrtf` (above). Upstream picks a depth with single-precision arithmetic and a
  square root, and the port has to get the same number; each step is stored in a `float`
  before the next, and no answer has differed.
- A rule of modules, met for the first time: a constant that a type of the module uses
  (`uint64_t w[BDF_ROW_WORDS]`) must be an enum constant; as a `#define` it is refused
  ("exported bdf_brow uses macro BDF_WORDS; make it an enum constant"), on both backends,
  because every type of a module is exported. The message is exact and the fix is one line.
  The check goes by name over the whole file, though: a macro defined at line 1,792 made
  it refuse an enum at line 163 that happened to have a constant of the same name ("exported
  enum uses macro"), which that enum does not. In a file that is not a module cx does what C
  does with the same text: the enum keeps its value and the `#define` changes what follows.
- F6 again: upstream passes three closures to one `sweep`; the port passes a kind and a
  struct with what each closure had captured, and a switch.
- F5 in a new form: the answers of these cases are megabytes, too long to keep, so the
  check keeps a length and a hash of each. The hash is twelve lines in `cxbun.cx` because
  an app's check cannot share code with the app (and so cannot hash for itself what the
  app printed without a copy).
- Nothing was refused by either backend, on any of the six targets, at the floor compiler
  or the current one, once the constants were enums.

The sixteenth part is the brace expansion of Bun's shell, `src/shell_parser/braces.rs`
(1,100 lines of Rust, 770 of cx in `bun/braces.cx`): a lexer that takes back the groups
that turn out not to be groups, a count of the answers, and two ways to make them, over
the tokens and over a tree. It is the first half of `shell_parser`; the shell's own lexer
and parser are the second, and the released Bun does not let a program call them, so they
will be checked against upstream's tests alone.

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` | Bun 1.5.0 |
| --- | --- | --- | --- | --- | --- |
| 16 groups side by side, 65,536 words, 20 times | 0.14 s | 0.14 s | 0.14 s | 0.10 s | 0.20 s |
| 8 groups of two groups, 65,536 words, 20 times | 0.14 s | 0.14 s | 0.13 s | 0.09 s | 0.16 s |
| 20,000 groups, 10,000 never closed, once | 1.10 s | 1.03 to 1.07 s | 0.75 s | 0.40 to 0.42 s | 0.40 s |

    cx build apps/cxbun/bench-braces.cx -o b && time ./b 20 flat     # or nested, or open

The first two rows are the best cx has looked in this list: level with unoptimized C, 1.4
times optimized C, and ahead of Bun, whose time includes making 65,536 JavaScript strings
each round. The work there is 65,536 small blocks that grow once or twice and a copy of a
few bytes into each, so it is the libc that is measured, and at this size `malloc`,
`realloc` and `free` hold up (F8 and F12 are about larger blocks and about many more calls).

The third row is F2 in another shape, and the one place where this part is slow. Upstream's
lexer, when a group is never closed, walks every token after it to turn the commas of its
level back into text, once for each such group; the port does the same, so the two do the
same 400 million steps of a loop of eight lines that reads one field of a 24-byte struct
and keeps a count. Optimized C and Bun take the same time for it, cx 2.7 times that and 1.45
times unoptimized C. `bench/structscan.cx` is that loop alone (600 million steps):

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `T->t[i].tag` read through the struct | 1.71 s | 1.45 s | 1.20 to 1.25 s | 0.40 s |
| array and length copied into locals first | 1.62 to 1.68 s | 1.34 s | 1.19 s | 0.58 s |

    cx build apps/cxbun/bench/structscan.cx -o structscan && time ./structscan 10000 60000     # a fourth argument: the locals

There is no call in it, no library and no byte load, so nothing of F1, F12 or the byte
half of F2 is in these numbers: it is what a counter, an index and a compare-and-branch
cost when each lives in memory. Copying the pointer and the length into locals by hand
changes nothing under cx, as it changes nothing under `gcc -O0`.

What else cx showed:

- The port gave Bun's answers from its first build, the third part in a row to do so, on
  520,000 random texts (both backends, the floor compiler and the current one). The code is
  arrays of small structs, indexes instead of pointers into them, and recursion a few
  hundred frames deep; none of it met a limit of the compiler on any of the six targets.
- F6 again, and this time it made the port shorter than the original: upstream needs a
  `Cell` and lifetimes for a tree whose groups point back at their parents, and two
  encodings of the text because a Rust iterator over code points cannot share a type with
  one over bytes. In cx the tree is two arrays with indexes and the text is bytes.
- F5 again: `tools/extract-braces-vectors.cx` carries the sixth copy of a reader of
  JavaScript string literals, and `tools/gen-braces-cases.cx` the seventh copy of the same
  random number generator and text buffer, because tools cannot share a module either.
- A small one, not sent anywhere: a 16-bit member read into `%u` needs a cast in cx as in
  C, and cx says nothing when it is left out; the output was right on x86_64 because of
  how the value happened to be widened. `gcc -Wformat` does not warn here either, since
  the promotion makes it an `int`, so this is C being C and not a finding.

The seventeenth part is the lexer and the parser of Bun's shell, `src/shell_parser/parse.rs`
with `json_fmt.rs` (4,300 lines of Rust, 1,200 of cx in `bun/shell.cx`): bytes to tokens,
tokens to a tree, both printed as JSON, and `Bun.$.escape`. With it `shell_parser` is done.

| 2,000 lines of script, 100 times | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` | Bun 1.5.0 |
| --- | --- | --- | --- | --- | --- |
| tokens | 0.74 to 0.90 s | 0.50 to 0.65 s | 0.40 s | 0.13 s | |
| tokens and tree | 1.73 to 2.01 s | 1.57 to 2.19 s | 0.65 to 0.69 s | 0.20 s | 0.38 s |
| tokens, tree, and the tree printed (2.5 MB) | 2.43 s | 2.18 s | 1.00 s | 0.61 s | |

    cx build apps/cxbun/bench-shell.cx -o b && time ./b 100 lex     # or parse, or json

The lexer is 1.3 to 2 times unoptimized C, as the other readers are. The parser is the
worst step of any part so far: by itself (second row less the first) it takes about 1.1 s
where unoptimized C takes 0.27 s and optimized C 0.07 s, so 4 times and 15 times, on both
backends. It does nothing heavy: it looks at the next token, a few times for each token,
through helpers of one to three lines, and adds a node of 40 bytes to an array. Three things
already in this list meet in it, and one new one:

- F26 (new): `bsh_peek_n` returns a token, a struct of twelve bytes, by value. The default
  backend returns a struct through a shared area with a counter, and that makes this one
  call 5 times what it costs in unoptimized C. It is the first function in the profile
  (13% of all instructions).
- F1: every look at a token is two or three calls deep (`bsh_at_end` calls `bsh_tag` calls
  `bsh_peek_n`), none of them inlined.
- F8: the tokens (780 KB) and the nodes (2.8 MB) are arrays that grow by doubling through
  `realloc`, which is the first function in the profile of the Tape build (14%).

Writing `bsh_tag` without the struct return, as an experiment and not in the port, takes
the Tape build from 1.57 to 1.19 s. The port keeps upstream's shape.

What else cx showed:

- The port gave Bun's verdict on 170,000 random scripts from its first build, and all of
  upstream's 113 cases passed once the extractor read them rightly; the fourth part in a
  row. Upstream's lexer copies itself to look ahead and makes a second lexer for what is
  inside `$( )`; in cx the first is a struct assignment and the second a recursive call on
  the same state, and neither needed anything the compiler does not have.
- Under `--via-tape` a function may not return a struct of 2,048 bytes or more by value
  ("Tape parser stopped near"); 1,025 bytes work, and the default backend takes any size.
  Met while testing F26, not in the port. It is noted under F26.
- F16 again: upstream stops deep nesting by asking how much stack is left. cx cannot ask,
  so the port counts statements and stops at 1,000, far below what the stack would bear,
  and that is the one answer that differs from Bun's on purpose.
- F5 again: the extractor carries a third copy of a small reader of JavaScript values
  (after the patch and the braces extractors), the generator an eighth copy of the random
  number generator.

The eighteenth part is the reading half of source maps: the numbers of a mappings text
(`src/base64/lib.rs`), the text read into rows, the rows sorted, and the row for a place
(`src/sourcemap/Mapping.rs`); 300 lines of cx in `bun/sourcemap.cx`. It is what
`node:module`'s `SourceMap` does in Bun, which made the released Bun a full oracle.

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` | Bun 1.5.0 |
| --- | --- | --- | --- | --- | --- |
| 400,000 segments on 20,000 lines (2.5 MB), read 20 times | 0.98 to 1.15 s | 1.10 to 1.60 s | 0.62 s | 0.30 to 0.40 s | 0.16 s |
| 500,000 places looked up in them, 20 times | 4.16 s | 3.95 s | 3.31 s | 2.33 s | 2.25 s |
| 400,000 segments that run backwards, read and sorted 20 times | 2.60 s | 2.07 s | 1.49 s | 0.47 s | 0.58 s |

    cx build apps/cxbun/bench-sourcemap.cx -o b && time ./b 20 parse     # or find, or sort

- Reading: cx is 1.7 times unoptimized C and 3 times optimized C, the usual place for a
  loop that calls a small function for each number (F1). Bun is twice as fast again as
  optimized C, and that is not the compiler: upstream reads texts of 128 bytes and more
  with a kernel that classifies 16 to 64 bytes at a time with vector instructions
  (`src/jsc/bindings/highway_sourcemap.cpp`, 1,000 lines) and falls back to the loop this
  port is. cx has no way to write such a kernel: no vector types, no access to the
  instructions. This is F23's point with a second, larger example, and the first place
  where a ported part is slower than upstream for a reason no code generator would fix.
- Looking up: a binary search over 9.6 MB of rows is memory, not code; cx is 1.25 times
  unoptimized C and everything is within a factor of two.
- Sorting: a merge of rows of 24 bytes, 5.5 times optimized C on the default backend and
  4.4 times on Tape. It is copies of a small struct and a comparison through two pointers,
  the ground of F3 and F1; it was not taken apart further.

What else cx showed:

- The port gave Bun's answers from its first build, the fifth part in a row: 120,000
  texts (100,000 on the default backend, 60,000 on Tape). Upstream's rules that look like accidents (a number read from at
  most eight bytes whose eighth digit wraps onto low bits, 32-bit sums that wrap and are
  then tested for a sign) are a few casts to `unsigned` in cx and came out right at once.
- Nothing was refused by either backend on any of the six targets.
- F5 again: the generator has its own copy of the VLQ writer that `bun/sourcemap.cx`
  exports, because a tool cannot use the app's module.

The nineteenth part, Markdown to HTML (`bun/md.cx`, 3,900 lines: a line-by-line block
pass with a stack of containers, then a pass over the text of each block with marks,
brackets, emphasis and links), is the largest so far and the one with the strictest
comparison: any bytes are valid input and the answer is a page of HTML that must be the
same to the byte. A text of 1 MB converted 20 times:

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` | Bun 1.5.0 |
| --- | --- | --- | --- | --- | --- |
| like a README: headings, lists, a quote, a code block, a table | 0.88 to 0.91 s | 1.06 to 1.09 s | 0.65 to 0.85 s | 0.25 s | 0.27 s |
| plain words only | 0.25 to 0.27 s | 0.27 to 0.48 s | 0.17 to 0.20 s | 0.07 s | 0.06 s |
| reference links, images and nested emphasis | 1.6 to 2.4 s | 1.4 to 1.6 s | 0.86 to 0.99 s | 0.37 to 0.61 s | 0.40 s |

    cx build apps/cxbun/bench-md.cx -o b && time ./b 20 doc     # or prose, or links

- cx is 1.2 to 1.4 times unoptimized C on the README text and 3.6 times optimized C; on
  links and emphasis it is about 2 times and 4 times. Bun is where `gcc -O2` is: here
  upstream has no vector kernel and no cache the port lacks, so the last two columns are
  the same program compiled by two good compilers, and the first column is how far cx is
  from them on 3,900 lines of ordinary code.
- The plain text is the scan of F2 and nothing else: one loop that looks each byte up in a
  table of 256 marks. 20 MB in 0.25 s is 80 MB a second, against 290 MB a second for
  optimized C.
- F27 is new: the reader's state had 77 members and the default backend refused the file
  at line 1 without saying what was wrong with it.

What else cx showed:

- The port gave Bun's bytes from its first build that ran: all 827 examples of upstream's
  spec files under ten option sets, then 500,000 random texts under random options, with
  no fix to the 3,900 lines. The only change the comparison asked for was not in the
  reader: Bun's result is a string of JavaScript, so input that is not UTF-8 comes out
  with U+FFFD, and the port now does the same (180,000 more texts with such bytes).
- Nothing else was refused by either backend on any of the six targets, in a file that
  uses about everything C99 has for this kind of work: 15 struct types, arrays that grow,
  a hash map from std for link definitions and
  heading ids, and three generated tables.
- F6 in practice: upstream's reader leans on Rust slices and the iterators over them; the
  port carries a base offset beside each view of the text (the label of a link is a view
  into its paragraph, and the marks found in the paragraph are places in the paragraph),
  and nothing in cx checks that an index is used with the view it belongs to. The random
  comparison found no such mistake, but only it could have.
- upstream's documentation lists four options of `Bun.markdown.html` that do nothing in
  1.5.0 (`underline`, `latexMath`, `hardSoftBreaks`, `collapseWhitespace`). That is a
  finding about Bun, not about cx, and is in README.md.

The twentieth part, CSS colours (`bun/color.cx`, 3,600 lines: what `Bun.color` does with
a text or a number), is the first with floating point at its centre: fourteen colour
spaces, matrices, powers and cube roots, angles, a search for the nearest colour a screen
can show, and floats printed with the fewest digits. 300,000 colours each:

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` | Bun 1.5.0 |
| --- | --- | --- | --- | --- | --- |
| `#rrggbb` to `css`: reading and printing, no float work | 0.35 s | 0.20 s | 0.12 s | 0.11 s | 0.11 s |
| `oklch()` and `lab()` to `hsl` | 15.5 s | 15.4 s | 9.3 s | 2.5 s | 0.46 s |
| `color-mix()` of two names in oklch to `css` | 17.4 s | 17.2 s | 8.3 s | 2.2 s | 0.44 s |

    cx build apps/cxbun/bench-color.cx -o b && time ./b 300000 convert     # or hex, or mix

- The last two rows are not the same program in every column: Bun calls the C library's
  float functions, and the port carries its own (F28), built for the same bits everywhere
  and not for speed: a power is a logarithm and an exponential in double, each a series.
  Optimized C runs that code 5 times slower than Bun runs its own, and that factor is the
  port's choice, not cx. What is cx is the step from there: 1.7 to 2.1 times unoptimized
  C and 6 to 8 times optimized C, on code that is almost only double arithmetic in small
  functions (F1 again; in a profile of the C build a quarter of the time is one function of
  17 lines, the exponential).
- On the first row, which is the tokenizer and the printing of six hex digits, the default
  backend is 1.75 times Tape and 3 times C.
- F28 is new: no cube root, no arc tangent of two arguments and no float functions on the
  default backend, and two backends that give different last digits for `cos` and `pow`.

What else cx showed:

- The float code is right. A gcc build of the same source and cx builds of 0.5.150 and
  0.5.152 on both backends give the same bytes for all 820,000 colours: every float
  operation, every conversion between float, double and integer, every comparison with a
  NaN in it came out as IEEE 754 and C99 say, in 3,600 lines that had never run on cx.
- The port's logic is the same as upstream's to the last case that could be tried: with
  the C library's four float functions put in for its own (a development build only), it
  gives Bun's bytes for all 820,000 random colours (806,473 answers; the others need
  `calc()`, which is the next part). With its own, 806,080 are the same bytes, 377 differ
  in the last digits of a printed float, which is the C library's rounding and not Bun's
  code (F28), and 16 by more: a hue near 0 that magnifies such a digit, an 8-bit channel
  one step off, and five that land on the other side of a test in the search for a colour
  the screen can show.
- A random generator written in cx gave different cases under cx and under gcc at first:
  `snprintf(b, n, "%ld.%ld", rnd(), rnd())` draws its two numbers in an order C leaves
  open, and cx works out arguments left to right where gcc on x86_64 goes right to left.
  Not a fault of either; the generator now draws one number a statement.
- Nothing was refused by either backend on any of the six targets.
- F5 again: the tables extractor and the generator each carry a few lines the module has.

The twenty-first part, `calc()` and the twenty other math functions inside a colour (1,200
more lines in `bun/color.cx`, from `src/css/values/calc.rs`), is float work in `float`
where part 20 did its float work in double. 120,000 random colours with a math function
in half of their channels:

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` | Bun 1.5.0 |
| --- | --- | --- | --- | --- | --- |
| `cxbun color lines` on the file | 1.55 s | 1.42 s | 0.76 s | 0.34 s | 0.56 s |

    cx build apps/cxbun/tools/gen-color-cases.cx -o g && ./g 1 120000 calc > k.txt && time cxbun color lines k.txt > /dev/null

- 2.0 times unoptimized C and 4.6 times optimized C on the default backend. Bun's column
  has its start-up and a JavaScript loop in it.
- F29 is new, and was found by asking why: on the default backend a `float` costs four
  times a `double`.
- Tape is 8% faster than the default backend on this file, as F29 and part 20's first row
  lead one to expect. (This table first said 2.17 s for Tape, "a third slower, not
  explained". That number was one run taken while another job was running. Measured again
  as the best of five, with both compilers: 1.55 to 1.59 s on the default backend, 1.42 s
  on Tape. There was nothing to explain.)
- Built on both compilers and both backends at the first try, and all four builds give the
  bytes of the gcc build for 240,000 cases: `float` arithmetic, `float` to and from
  integer, NaN and the two infinities through every comparison, as C99 says.
- F28 again: the port had to write eight more functions that a C library has (tangent, arc
  sine, arc cosine, arc tangent, the logarithm and exponential in `float`, `hypot`,
  `fmod`), about 150 lines.
- The random comparison found a rule of upstream no reading had: a block that failed and
  ran to the end of the text is remembered, and every later try inside it fails at once.
  It decides between a colour and null for an unclosed `calc()`. Part 20 had not needed
  it: its 820,000 cases agreed without.

The twenty-second part, the selectors of a style rule (`bun/cssel.cx`, 1,750 lines, from
`src/css/selectors`), is the first that shares code with another part: the tokenizer of
part 20 moved out of `bun/color.cx` into a module of its own, `bun/csstok.cx`, which both
now use. 120,000 random style rules (12 MB), each read and written:

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 1.03 s | 1.01 s | 0.65 s | 0.32 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 4 40000 > c.txt && cat c.txt c.txt c.txt > c3.txt && time cxbun css lines c3.txt > /dev/null

- 1.6 times unoptimized C and 3.2 times optimized C, the two backends alike. There is no
  column for Bun: its door to this code is `bun build`, a file and a bundler run for each
  rule.
- Splitting a module in two cost nothing that can be measured. The types and the `enum`
  constants of `csstok` are seen in `color` and `cssel` through `use`, on both backends,
  and 280,000 colours come out the same bytes before and after. The colour part runs 0 to
  3% slower with the tokenizer now called across a module boundary; they were not inlined
  before either (F1), so there was little to lose.
- Built on both compilers and both backends at the first try, and all four builds give the
  bytes of the gcc build for 120,000 rules.
- No new finding. What the port wanted and cx does not have is F6 again: a selector is a
  list of variants with different payloads (a name, two numbers, a list of selectors), and
  in C that is one struct with every field any variant needs and a kind to say which are
  meant.

The twenty-third part, style rules with values kept as tokens (`bun/csstl.cx`, 1,100 lines,
`bun/cssrule.cx`, 820 lines, and the generated `bun/cssprop.cx`, from
`src/css/properties/custom.rs`, `declaration.rs` and `rules/mod.rs`), makes the CSS part
five modules that use one another. 80,000 random style sheets (14 MB), each read, its
rules merged, and written:

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 2.25 s | 2.16 s | 1.38 s | 0.65 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 4 40000 sheet > t.txt && cat t.txt t.txt > t2.txt && time cxbun css lines t2.txt > /dev/null

- 1.6 times unoptimized C and 3.4 times optimized C, best of five runs each, Tape 4%
  ahead of the default backend: the ratios of part 22, on code that allocates far more
  (every token of every value is a node in an arena).
- 2,200 new lines in three modules built on both compilers and both backends at the first
  try, and both builds give the bytes of the gcc build for the 80,000 sheets.
- No new finding. F6 is felt once more: a token of a value is a variant (a colour, a
  length with its unit, a `var()` with a fallback list, a raw text), and upstream compares
  two declarations with a derived `eql`; here each comparison is written out by hand, and
  the one mistake of the part was there (two `none` channels must compare equal, which a
  float `==` does not give).

The twenty-fourth part, lengths and math functions that stay written (`bun/csscalc.cx`,
1,050 lines, from `src/css/values/calc.rs`, `length.rs` and `percentage.rs`) with the size
properties (`properties/size.rs`, 160 lines more in `bun/cssrule.cx`), is the first where a
`calc()` is a tree and not one number. 60,000 random sheets of size declarations (14 MB):

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 2.81 s | 2.70 s | 1.75 s | 0.81 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 3 60000 size > t.txt && time cxbun css lines t.txt > /dev/null

- 1.6 times unoptimized C and 3.5 times optimized C, best of five runs each, Tape 4%
  ahead: the ratios of parts 22 and 23 once more, so the cost is still the calls (F1) and
  not the trees.
- The module and the changes built on both compilers and both backends at the first try,
  gave Bun's bytes for the first sixteen sheets tried and for 240,000 random ones with no
  fix, and both builds give the bytes of the gcc build for the 60,000 sheets.
- No new finding. Upstream's `Calc<V>` is generic over the value it holds (a length, an
  angle, a time, a number), and one body of Rust serves all; cx has no such thing, so the
  folded reader of `bun/color.cx` and the tree of `bun/csscalc.cx` are two readers of one
  grammar, and the second is written for lengths alone. A third value type that needs the
  tree (a time in `transition`, an angle in `transform`) means a unit field wide enough for
  all, or a third copy. That is F6 from another side.

The twenty-fifth part, `@media` rules and their queries (`bun/cssmq.cx`, 900 lines, from
`src/css/media_query.rs`; 370 lines more in `bun/cssrule.cx` for rules inside rules, from
`rules/media.rs`, `rules/mod.rs`, `rules/mangle.rs` and the bundler's
`findDuplicateCSSRules.rs`), is the first where a rule holds rules. 60,000 random sheets
with `@media` rules (11 MB):

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 1.60 s | 1.51 s | 0.97 s | 0.48 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 3 60000 media > t.txt && time cxbun css lines t.txt > /dev/null

- 1.65 times unoptimized C and 3.4 times optimized C, best of five runs each, Tape 5%
  ahead: the same ratios as parts 22 to 24.
- The module built on both compilers and both backends at the first try, and both builds
  give the bytes of the gcc build for the 60,000 sheets. Of the first 38 sheets tried
  against Bun, 4 differed: one was upstream behaviour not yet read (the bundler's cut of a
  repeated rule), three were one mistake of the port in the unwrapping of nested rules.
  After that 260,000 random sheets gave no difference. One more mistake was found by hand
  afterwards, where the generator had not looked: a comment before a condition kept as
  written was kept with it.
- No new finding. Two old ones from another side. Upstream derives the equality of two
  media queries (`#[derive(PartialEq)]` over five nested types); here it is 55 lines
  written by hand (`cmq_list_eq` and what it calls), and every new value kind has to be
  remembered there (F6). And a rule that holds rules is, in Rust, a `Vec` inside an enum;
  here the rule struct carries a pointer and a count, the lists are swapped in and out of
  the sheet by hand while a nested list is minified, and a copy of a rule is a copy of
  the whole struct with its query inside, 136 bytes at a time.

The twenty-sixth part, `@supports` rules (`bun/csssup.cx`, 200 lines, from
`src/css/rules/supports.rs`; 60 lines more in `bun/cssrule.cx`), is the smallest so far.
60,000 random sheets with `@supports` and `@media` rules (15 MB):

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 1.47 s | 1.38 s | 0.90 s | 0.44 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 3 60000 supports > t.txt && time cxbun css lines t.txt > /dev/null

- 1.6 times unoptimized C and 3.4 times optimized C, best of five runs each, Tape 6%
  ahead; both builds give the bytes of the gcc build.
- The module gave Bun's bytes for the first 15 sheets at the first build. Of 33 harder
  ones written by hand 1 differed (a comment before a condition), and the same mistake
  was then found in part 25's media queries, which 260,000 random sheets had passed:
  the generator never put a comment there. After the fix, 260,000 sheets of the new mode,
  which puts a gap wherever one may stand, gave no difference.
- No new finding about cx. One about the method: random cases prove only what the
  generator can write, and a hand-written list of hard cases found in a minute what a
  quarter of a million generated ones had not.

The twenty-seventh part, `@layer` (`rules/layer.rs`; 180 lines more in `bun/cssrule.cx`,
where the pass that runs before the minifier is now one function over a list of rules,
as upstream's `mangle_rules` is). 60,000 random sheets with `@layer`, `@supports` and
`@media` rules (8 MB):

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 1.00 s | 0.98 s | 0.61 s | 0.31 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 3 60000 layer > t.txt && time cxbun css lines t.txt > /dev/null

- 1.6 times unoptimized C and 3.3 times optimized C, best of five runs each, Tape 3%
  ahead; both builds give the bytes of the gcc build.
- 64 of 65 sheets written by hand gave Bun's bytes at the first build (the last is
  answered "not ported"), and 260,000 random ones gave no difference; the four older
  modes were run again after the pass was rewritten, 120,000 sheets, none different.
- No new finding. The part adds no passing case of Bun's own tests (368 before and
  after): the rows that mention `@layer` need `@import` or properties not ported yet.

The twenty-eighth part, `@container` (`rules/container.rs`; 60 lines more in
`bun/cssmq.cx`, 30 in `bun/cssrule.cx`). 60,000 random sheets with `@container`,
`@layer`, `@supports` and `@media` rules (14 MB):

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 1.48 s | 1.41 s | 0.85 s | 0.41 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 7 60000 container > t.txt && time cxbun css lines t.txt > /dev/null

- 1.7 times unoptimized C and 3.6 times optimized C, best of five runs each, Tape 4%
  ahead; both builds give the bytes of the gcc build.
- 35 of 36 sheets written by hand, and then 40 of 41 hard ones with comments and gaps,
  gave Bun's bytes at the first build (the one left each time is a `style()` query,
  answered "not ported"); 260,000 random ones gave no difference. Bun's own tests
  passing went from 368 to 383, none failing.
- F6 again, in its mildest form so far. Upstream's `parse_query_condition` is one
  generic function, used for `@media` with one feature table and for `@container` with
  another, and the feature type carries its table in its type. The port has no generics,
  so the reader got a flag in its context and every feature a flag saying which table
  its number points into; three places read the table through one helper. It cost
  ninety lines instead of a second copy of nine hundred, but nothing checks that a
  feature read under one table is never printed under the other.

The twenty-ninth part, `@page` (`rules/page.rs`, 368 lines; 210 lines more in
`bun/cssrule.cx`). 60,000 random sheets with `@page` rules among the others (9.5 MB):

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 1.07 s | 0.98 s | 0.64 s | 0.32 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 7 60000 page > t.txt && time cxbun css lines t.txt > /dev/null

- 1.7 times unoptimized C and 3.3 times optimized C, best of five runs each, Tape 9%
  ahead; both builds give the bytes of the gcc build.
- 126 sheets written by hand (85 plain, 41 hard ones with comments and gaps in every
  place) gave Bun's bytes or "not ported", none a different answer, and 260,000 random
  ones gave no difference. Bun's own tests passing stay at 383: its `@page` cases set
  `margin`, a property not ported yet.
- No new finding about the compiler. One mistake of mine that the language let through
  and a test caught at once: the block reader scans ahead for the end of an item with
  the same parser object that holds the name of the token just read, so the name of a
  margin rule was gone by the time it was looked up. In the original the name is a
  borrowed slice the scan cannot touch; here it is a field of a struct that every
  helper may overwrite, and nothing says which calls keep it (F6: no slices).

The thirtieth part, margin, padding and inset (`properties/margin_padding.rs`, 1,225
lines; `bun/cssbox.cx`, 150 lines, and 190 more in `bun/cssrule.cx`). 20,000 random
sheets full of such declarations (9.1 MB):

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 1.72 s | 1.69 s | 1.10 s | 0.53 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 20000 box > t.txt && time cxbun css lines t.txt > /dev/null

- 1.6 times unoptimized C and 3.2 times optimized C, best of five runs each, Tape 2%
  ahead; both builds give the bytes of the gcc build.
- Bun's own tests passing rise from 383 to 451 of 1,065. 111 sheets written by hand
  gave Bun's bytes and 260,000 random ones gave no difference.
- No new finding about the compiler. Upstream writes the 55 properties and four
  handlers with macros over one generic handler type; here it is one table of names,
  a family number and a role number in each declaration, and one handler function
  that takes them (F6: no generics, again answered with a table and a flag).
- Two things the tests found. Bun's own case 289 (`margin:0.50px /**/ min(1e30px,...)`)
  showed a mistake that part 24 left in `bun/csscalc.cx`: a math function kept as
  written took a comment before it into its text. It is fixed here, and `width` had
  it too. And random sheets showed that upstream's handlers outlive a rule: the first
  20,000 gave 42 differences, all from a rule that began with what the rule before it
  had left (logical or physical). Nothing in the source says so in one place; it
  follows from a flush that leaves one field alone.

The thirty-first part, the font properties (`properties/font.rs`, 1,074 lines;
`bun/cssfont.cx`, 480 lines, and 120 more in `bun/cssrule.cx`). 30,000 random sheets
full of such declarations (11 MB):

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 2.46 s | 2.55 s | 1.50 s | 0.88 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 30000 font > t.txt && time cxbun css lines t.txt > /dev/null

- 1.6 times unoptimized C and 2.8 times optimized C, best of five runs each, Tape 4%
  behind this time; both builds give the bytes of the gcc build.
- Bun's own tests passing rise from 451 to 493 of 1,065. 156 sheets written by hand
  gave Bun's bytes (one, an oblique angle from a math function, is answered "not
  ported") and 260,000 random ones gave no difference.
- No new finding about the compiler. What the language made me write by hand again
  (F6): upstream's handler holds `Option<T>` fields and an enum of "longhands or a
  shorthand", and a macro sets a field in whichever is held. Here it is one struct of
  all fields, a flag array beside it and a function that copies the fields of one
  property; the first random run found 167 sheets where a flag outlived the value it
  stood for (a longhand, then a `font`, then a flush wrote the longhand again). An
  optional type would have made that state unrepresentable.

The thirty-second part, the transform properties (`properties/transform.rs`, 1,001
lines, with `values/angle.rs`; `bun/cssxform.cx`, 600 lines, and 60 more in
`bun/cssrule.cx`). 40,000 random sheets full of such declarations (11 MB):

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 2.34 s | 2.42 s | 1.45 s | 0.75 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 40000 transform > t.txt && time cxbun css lines t.txt > /dev/null

- 1.6 times unoptimized C and 3.1 times optimized C, best of five runs each, Tape 3%
  behind; all four builds give the same bytes.
- Bun's own tests passing rise from 493 to 608 of 1,065. 201 sheets written by hand
  gave Bun's bytes on the first or second build, and the first 20,000 random ones gave
  no difference: the angle arithmetic was there already, written for colours in part 21.
- No new finding about the compiler. Two notes on the method. The random sheets of a
  part keep testing the parts before it: sheet 5,559 of seed 12 differed in a selector,
  not in a transform, a mistake that had been on main since part 22 and that 2,000,000
  earlier sheets had not reached (`:has(b :scope:hover)`). And upstream's writer has a
  slip of its own there, which the port now repeats to the byte: after that `:scope`
  every combinator is written one compound early, so `:has(:scope:hover > b)` comes
  out as `:has(>:hoverb)`, which no longer reads back as the same selector. A port
  that follows a project this closely also finds what is wrong in it.
- What the language made me write by hand again (F6): `Option<(TransformList,
  VendorPrefix)>` and three more options in the handler are a flag array beside four
  declarations here; an enum of 21 function variants with their own fields is one
  struct with every field any variant needs (136 bytes a function where upstream's
  largest variant, the 4x4 matrix, takes about 68).

The thirty-third part, transitions and `color-scheme` (`properties/transition.rs`, 864
lines, `values/easing.rs`, `values/time.rs`, `properties/ui.rs`; `bun/csstrans.cx`, 410
lines, and 130 more in `bun/cssrule.cx`). 40,000 random sheets full of such
declarations (12 MB):

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 2.11 s | 2.19 s | 1.31 s | 0.68 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 40000 transition > t.txt && time cxbun css lines t.txt > /dev/null

- 1.6 times unoptimized C and 3.1 times optimized C, best of five runs each, Tape 4%
  behind; all four builds give the same bytes.
- Bun's own tests passing rise from 608 to 696 of 1,065. 234 sheets written by hand
  gave Bun's bytes on the first build, vendor prefixes aside, and 260,000 random ones
  found one thing the hand sheets had not: upstream's enum keeps the `all` it puts in
  itself apart from one that was written, which shows only when two rules would merge.
- F30 is new, and it came from the size of the program, not from this part's code: with
  five more struct types the build for Windows x86_64 was refused, because the default
  backend takes 256 struct types in a program and no more. Three older types with the
  same members as another became another name for it.
- What the language made me write by hand again
  (F6): upstream's handler is two macros over four `Option<(SmallList<T, 1>,
  VendorPrefix)>` fields of four element types; here the four lists are one item type
  with every field, and a property number says which field of an item a list means.
  The time arithmetic, like the angle arithmetic of part 32, was there already from
  part 21: one numeric `calc()` with a unit kind as a parameter stands for upstream's
  `Calc<V>` over five types.

The thirty-fourth part, backgrounds with gradients, images and positions
(`properties/background.rs`, 1,185 lines, `values/gradient.rs`, 1,518,
`values/image.rs`, `values/position.rs` and the image half of `small_list.rs`;
`bun/cssbg.cx`, 1,364 lines, and 245 more in `bun/cssrule.cx`). 30,000 random sheets
full of such declarations (13 MB):

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 2.51 s | 2.51 s | 1.50 s | 0.76 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 30000 background > t.txt && time cxbun css lines t.txt > /dev/null

- 1.7 times unoptimized C and 3.3 times optimized C, best of five runs each, Tape level
  with the default backend; all four builds give the same bytes.
- Bun's own tests passing rise from 696 to 808 of 1,065, the largest step of any part.
  Of 414 sheets written by hand 411 gave Bun's bytes and three are answered "not
  ported" (`url()`, the prefixed clip). 260,000 random sheets then found three things neither
  the reading nor the hand sheets had: a list of images with a prefixed gradient in it
  is written again for each prefix (code I had read as "only with browser targets":
  with no targets the function hands a prefix back as it came, and the copies are
  made all the same); an unread `background-clip` does not count as a property already
  written, though every other unread background property does, because one table
  upstream has no row for it; and a function that is no image fails the whole sheet
  when the input ends inside it, because upstream enters the function before it looks
  at the name. The third showed in six sheets of the 260,000.
- F30 shaped this part's types. Upstream has seven gradient types, three direction
  types, two shape types and four position types, more than a dozen `struct`s and
  `enum`s with fields, for what one struct with a kind number and every field any kind
  needs does here:
  seven new struct types went in, and the build for Windows x86_64 has room for three
  more. The next part with a value type of its own must first free places again.
- What the language made me write by hand again (F6): upstream's `get_fallbacks<T:
  ImageFallback>` serves a list of images and a list of whole layers through one trait;
  here both lists are lists of layers, an image list being layers of which only the
  image is looked at, which is also what let one handler array hold all nine
  properties. `SmallList<T, 1>` (one item kept inline) is a pointer and a count from
  the sheet's arena each time.

The thirty-fifth part, the border of the eight sides (`properties/border.rs`, 1,727
lines; `bun/cssborder.cx`, 316 lines, and 350 more in `bun/cssrule.cx`). 30,000
random sheets full of such declarations (11.6 MB):

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 2.46 s | 2.60 s | 1.51 s | 0.75 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 30000 border > t.txt && time cxbun css lines t.txt > /dev/null

- 1.6 times unoptimized C and 3.3 times optimized C, best of five runs each; Tape is
  6% behind the default backend here; all four builds give the same bytes.
- Bun's own tests passing rise from 808 to 860 of 1,065. Of 200 sheets written by hand
  197 gave Bun's bytes and three are answered "not ported" (`border-radius`,
  `border-image`, `border-spacing` beside a border). The first 4,000 random sheets
  found the one thing the reading and the hand sheets had missed: a width property of
  its own is read as a non-negative length, the width inside `border` is not. That
  rule is not in `border.rs` at all but in the table of properties, 3,000 lines away.
  After it 260,000 random sheets gave no difference.
- The one crash on the way was mine and plain C: a table of 44 names declared with 45
  places, so the last name was a null pointer. Neither backend says anything about an
  array with fewer initializers than places, which is legal C; `gcc -Wall -Wextra` is
  silent too. A count taken from the table (`sizeof t / sizeof t[0]`) is the habit that
  avoids it.
- F6 again, and the most of any part: upstream's `flush_category!` is one macro of 290
  lines with six macros inside it (`shorthand!`, `logical_shorthand!`, `is_eq!`,
  `side_diff!`, `prop_diff!`, `side!`), expanded twice, once for the physical and once
  for the logical sides, each time with the property names as arguments. Here it is
  seven functions over an array of four sides and a number for the kind of side, and
  the name of a property is found from kind, side and part in one table of 44 rows.
  This once the lack of macros over names made the port shorter than the original,
  not longer.
- F30: two new struct types (one side, and the handler). The build for Windows x86_64
  has room for one more. The next part frees places before it adds a type.

The thirty-sixth part, the flex properties with their vendor prefixes
(`properties/flex.rs`, 963 lines; `bun/cssflex.cx`, 321 lines, and 209 more in
`bun/cssrule.cx`). 30,000 random sheets full of such declarations (8.7 MB):

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 1.76 s | 2.00 s | 1.09 s | 0.58 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 30000 flex > t.txt && time cxbun css lines t.txt > /dev/null

- 1.6 times unoptimized C and 3.1 times optimized C, best of five runs each; Tape is
  14% behind the default backend, the widest gap of the CSS parts; all four builds
  give the same bytes.
- Bun's own tests passing rise from 860 to 884 of 1,065. Of 339 sheets written by hand
  338 gave Bun's bytes; the other one needs `align-items`, which is the next part. The
  random sheets found two things. The first 4,000 showed that a name of the old drafts
  is read without a prefix too: the word `legacy` in upstream's property table, which
  I had read as "prefixed forms only", says only that the name has no entry in the
  browser data. I had already changed the table extractor for my reading and took
  that back. The second showed in four of the first 80,000 sheets: I wrote a value held under two
  prefixes as two declarations, which prints the same, but upstream keeps it as one
  property with a set of prefixes, and a rule that takes in a later rule is minified
  a second time; the one declaration then asks for both prefixes at once and makes
  the handler write out where my two did not. A declaration here now carries the set.
- F6: `Option<(T, VendorPrefix)>` fifteen times over, with `maybe_flush!` and
  `property_helper!` taking a field name, is here three arrays indexed by the property
  number, and one struct holds any of the seven kinds of value. That is shorter
  than the original, but every reader of the struct must know which members a
  property uses, and nothing checks it: `cfx_shape` says it in one place by hand.
- F30: this part first freed places. Six struct types with one of two member lists
  (a growing buffer in braces, the directory scan and Markdown; a piece of text in
  node:path, semver and the shell) became two shared types in `bun/bytes.cx`, which
  gave room for five on Windows x86_64; the part added two, so three are left.

The thirty-seventh part, the alignment and gap properties (`properties/align.rs`,
1,490 lines; `bun/cssalign.cx`, 436 lines, and 187 more in `bun/cssrule.cx`). 30,000
random sheets full of such declarations (9.8 MB):

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 2.09 s | 2.47 s | 1.42 s | 0.81 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 30000 align > t.txt && time cxbun css lines t.txt > /dev/null

- 1.5 times unoptimized C and 2.6 times optimized C, best of five runs each; all four
  builds give the same bytes. Tape is 18% behind the default backend: the gap was
  nothing at the thirty-fourth part, 6% at the thirty-fifth and 14% at the
  thirty-sixth. I do not know why it grows. It is not the larger declaration struct
  passed by value: a struct of 720 bytes passed to a function and copied into an
  array 3 million times takes 0.15 s on the default backend, 0.13 s under Tape and
  0.13 s as `gcc -O0`.
- Bun's own tests passing rise from 884 to 904 of 1,065. At the first build the port gave Bun's bytes on
  777 of 780 sheets written by hand (the other three hold a property that is not
  ported), and then on 520,000 random sheets: this is the first CSS part where the random sheets found nothing I had
  not read in the source. The odd thing here was found by reading: `PlaceContent::parse`
  reads its second value without `try_parse`, so one token that is no value is
  swallowed (`place-content: center 5px` is `place-content:center`).
- F26 again, measured on the port's own habit. Every value reader here saves the place
  in the text, looks at a token and goes back when it is not what it wanted, and
  `bco_save` returns two fields by value. That loop alone, 40 million rounds: 3.21 s
  on the default backend, 1.16 s under Tape, 0.70 s as `gcc -O0`. With the state
  filled in through a pointer and only passed back by value it is 1.53 s, with
  pointers both ways 0.87 s (Tape 1.04 s, `gcc -O0` 0.65 s). So on the default backend
  a struct of 16 bytes costs about 21 ns to return (80 million returns, 1.68 s), and
  passing it costs most of the rest. In this part's run the port saves 2.9 million
  times and goes back 1.7 million times, which by those numbers is about 0.1 s of the
  2.09 s: some 5%, not the reason the default backend is 1.5 times `gcc -O0` here.
- F30: no new value type. An alignment value is a number in a member of the flex
  module's value struct, and the declaration struct got one more member of that type
  for the column of `gap`; the handler is the one new struct type. Room on Windows
  x86_64 after this part: two.

The thirty-eighth part, `transition` and `transform` under their vendor prefixes (the
handlers of `properties/transition.rs` and `properties/transform.rs`; no new module,
about 70 lines more in `bun/cssrule.cx` and `bun/csstrans.cx`). 30,000 random sheets of prefixed
declarations (15.6 MB):

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 3.39 s | 3.32 s | 1.98 s | 0.99 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 30000 prefixed > t.txt && time cxbun css lines t.txt > /dev/null

- 1.7 times unoptimized C and 3.4 times optimized C, best of five runs each; all four
  builds give the same bytes. Tape is level with the default backend here, and was within
  4% on the transition and transform sheets of the earlier parts; the handlers are
  the same code that trails by 14% and 18% on flex and alignment sheets. So what Tape
  is slow at is in reading those values, which are nearly all single words tried
  against lists of words one after another; I have not narrowed it further.
- Bun's own tests passing rise from 904 to 913 of 1,065. Of 163 sheets written
  by hand 155 gave Bun's bytes at the first build and 8 hold `transform-origin` or
  `perspective-origin`, which are not ported; 260,000 random sheets found nothing. The work was small
  because the thirty-sixth part had made the pieces: a set of prefixes on a
  declaration, the rule for when a new value joins, replaces or writes out, and one
  line written for each prefix of a set.
- No new struct type (F30): the two handlers got an array of prefix sets each.

The thirty-ninth part, `border-radius` and its eight corners (`properties/
border_radius.rs` with `Size2D` of `values/size.rs`; about 130 lines more in
`bun/cssborder.cx` and 160 in `bun/cssrule.cx`). 30,000 random sheets of radius
declarations (13.3 MB):

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 2.50 s | 2.74 s | 1.47 s | 0.74 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 30000 radius > t.txt && time cxbun css lines t.txt > /dev/null

- 1.7 times unoptimized C and 3.4 times optimized C, best of five runs each; all four
  builds give the same bytes. Tape is 9% behind the default backend.
- Why Tape trails on some of these sheets and not on others, which the three parts
  before left open, is found: it is `strlen`. The tokenizer's test of a name against a
  word (`bco_name_is` in `bun/csstok.cx`) calls `strlen` on the word, and a reader of
  keyword values tries a name against a list of words one after another. `strlen` is
  about twice as slow under Tape as on the default backend at every length (F12 has the
  numbers). With the call taken out of that one function, Tape reads the 30,000
  alignment sheets of the thirty-seventh part in 2.08 s instead of 2.45 s, and the
  default backend in 2.18 s instead of 2.02 s, so the function stays as it is and the
  finding goes to cc.
- Bun's own tests passing rise from 913 to 920 of 1,065. Of 192 sheets written by hand
  191 gave Bun's bytes at the first build and one holds a nested rule, which is not
  ported; 260,000 random sheets found nothing.
- No new struct type (F30; room on win/x86_64 stays at two). Upstream keeps the radius
  handler as a field of the border handler; here its fields are in the border
  handler's struct and the rule reader keeps a second value of that type for them. A
  radius is a pointer to the tree `bun/csscalc.cx` makes, so a corner is two pointers
  and the shorthand eight. Without the limit this would have been a struct of its own.

The fortieth part, `opacity`, `aspect-ratio`, `box-sizing` and `border-spacing` (`values/
alpha.rs`, `values/ratio.rs`, `values/size.rs` and two types of `properties/size.rs`;
new module `bun/cssmisc.cx`, 160 lines, and 40 more in `bun/cssrule.cx`). 30,000
random sheets of these declarations (7.6 MB):

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 1.68 s | 1.96 s | 1.00 s | 0.50 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 30000 misc > t.txt && time cxbun css lines t.txt > /dev/null

- 1.7 times unoptimized C and 3.4 times optimized C, best of five runs each; all four
  builds give the same bytes. Tape is 17% behind the default backend; I did not look
  for the cause again here (the thirty-ninth part found `strlen` for sheets of words).
- Bun's own tests passing rise from 920 to 936 of 1,065. All 164 sheets written by
  hand gave Bun's bytes at the first build, and 260,000 random sheets found nothing:
  the readers of numbers, percentages, math functions and lengths were all there from
  the parts before, and upstream gives these four to no handler.
- No new struct type (F30; room on win/x86_64 stays at two): the four values share the
  value struct of `bun/cssflex.cx`, a number in one of its floats, a ratio in two.
  That works and reads badly: a field named for flex-grow holds an opacity.

The forty-first part, `box-shadow` and `text-shadow` (`properties/box_shadow.rs`, the
`TextShadow` type of `properties/text.rs` and the second field of `prefix_handler.rs`;
new module `bun/cssshadow.cx`, 210 lines, and 110 more in `bun/cssrule.cx`). 30,000
random sheets of these declarations (11.2 MB), cx 0.5.150:

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 2.73 s | 2.82 s | 1.62 s | 0.92 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 30000 shadow > t.txt && time cxbun css lines t.txt > /dev/null

- 1.7 times unoptimized C and 3.0 times optimized C, best of five runs each; all four
  builds give the same bytes. Tape is 3% behind the default backend here: these sheets
  are lengths and colours, with few words to try.
- Bun's own tests passing rise from 936 to 946 of 1,065. Of 157 sheets written by
  hand, 156 gave Bun's bytes at the first build; the one that did not was
  `text-shadow:none` after a shadow, which upstream counts as always valid. 260,000
  random sheets found nothing more.
- No new struct type (F30; room on win/x86_64 stays at two). A list of shadows is the
  natural array of a struct of four lengths, a colour and a flag. With two places left
  for struct types it is three arrays side by side instead, and every function that
  takes a list takes three pointers and a count; comparing two lists takes eight
  arguments. The limit now shapes the code of each new part.

The forty-second part, `style()` queries in the condition of an `@container`
(`StyleQuery` of `rules/container.rs`; 60 more lines in `bun/cssmq.cx` and 80 in
`bun/cssrule.cx`). 30,000 random sheets with such rules (7.8 MB), cx 0.5.150:

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 1.12 s | 1.01 s | 0.73 s | 0.35 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 30000 style > t.txt && time cxbun css lines t.txt > /dev/null

- 1.5 times unoptimized C and 3.2 times optimized C, best of five runs each; all four
  builds give the same bytes. Tape is 10% ahead of the default backend here.
- Bun's own tests passing rise from 946 to 959 of 1,065. Of 71 sheets written by hand,
  69 gave Bun's bytes at the first build, one is not ported (`display`) and one
  differed (an empty value after a space). The random sheets found the rule the hand
  sheets missed, at the first 6,000: before `!important` a value stays tokens.
  260,000 sheets after that fix found nothing.
- F31 is new. Upstream's condition reader in `media_query.rs` calls the declaration
  reader in `properties/`, and the rules call the condition reader. In cx the rule
  module uses the media-query module, so the way back is a function pointer in the
  context struct, with `void *` for the sheet. It worked on both backends at the first
  build.
- That one function pointer took one of the two places left for struct types on
  win/x86_64 (F30 has the measurement): room for one.

The forty-third part, `@font-palette-values` rules (`rules/font_palette_values.rs`,
294 lines upstream; 270 more lines in `bun/cssrule.cx`). 30,000 random sheets with
such rules (4.1 MB), cx 0.5.150:

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 0.65 s | 0.64 s | 0.39 s | 0.20 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 30000 palette > t.txt && time cxbun css lines t.txt > /dev/null

- 1.7 times unoptimized C and 3.3 times optimized C, best of five runs each; all four
  builds give the same bytes. Tape and the default backend are level here.
- Bun's own tests passing rise from 959 to 972 of 1,065, all 13 rows of the rule. Of
  153 sheets written by hand, 150 gave Bun's bytes at the first build and 3 are not
  ported (a `url()`, and two sheets Bun refuses that the port does not judge). The
  random sheets found one thing the hand sheets missed, in the first 4,000: a value
  of white space alone is written as one space, and only nothing at all is written as
  nothing. 260,000 sheets after that fix found nothing.
- No compiler problem met this part. What F30 costs shows in the shape of the code:
  upstream holds a rule's properties as an enum of typed values. A cx struct for that
  would be the 257th type on win/x86_64 with the default backend, so the port keeps
  each property as two texts, the one it is written as when minifying and the one when
  not, and reads every declaration twice to make them. That is correct, because
  nothing in this rule is merged or compared except byte for byte, and it is wasteful.
  When v0.5.155 lifts the limit, this is the first thing to turn back into values.
- The room on win/x86_64 is still one struct type (measured: one more builds, two are
  refused).

The forty-fourth part, `@property` rules (`rules/property.rs` and `values/syntax.rs`,
734 lines upstream; 440 more lines in `bun/cssrule.cx`). 30,000 random sheets with
such rules (4.3 MB), cx 0.5.150:

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 0.46 s | 0.44 s | 0.27 s | 0.15 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 30000 property > t.txt && time cxbun css lines t.txt > /dev/null

- 1.7 times unoptimized C and 3.1 times optimized C, best of five runs each; all four
  builds give the same bytes. Tape and the default backend are level here.
- Bun's own tests passing rise from 972 to 980 of 1,065, all 8 rows of the rule. Of
  132 sheets written by hand, 124 gave Bun's bytes at the first build and 8 are not
  ported; none differed. The random sheets found one thing the hand sheets missed: a
  value of comments alone is empty, as one of white space alone is. 260,000 sheets
  after that fix found nothing.
- No compiler problem met this part. F30 shaped the code a second time: upstream's
  syntax string is a list of components, each a kind and a multiplier, and its initial
  value an enum with one arm per kind. Here the components are four plain arrays that
  the rule reader keeps on its stack and hands to every function that needs them
  (seven parameters where upstream passes `&self`), and the value is again two texts.
  The readers of every kind of value were there already (lengths, colours, images,
  transform lists, times), so the part is mostly calls; what it could not do is name
  the thing it reads.
- The room on win/x86_64 is still one struct type (measured: one more builds, two are
  refused).

The forty-fifth part, `url()` values (`values/url.rs`, 86 lines upstream, and what the
tokenizer, the token list and the image reader do with a url; 150 more lines in
`bun/csstok.cx`, `bun/csstl.cx` and `bun/cssbg.cx`). 30,000 random sheets with such
values (3.3 MB), cx 0.5.150:

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 0.77 s | 0.68 s | 0.46 s | 0.25 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 30000 url > t.txt && time cxbun css lines t.txt > /dev/null

- 1.7 times unoptimized C and 3.1 times optimized C on the default backend, best of
  five runs each; all four builds give the same bytes. Tape is 12% faster than the
  default backend on this file.
- Bun's own tests passing rise from 980 to 987 of 1,065. Of 201 sheets written by
  hand, 180 gave Bun's bytes and 21 are not ported; none differed, and 260,000 random
  sheets found nothing either. One mistake was caught by the first build: the
  tokenizer cleared the name it had just read (`url`) before it knew whether a quote
  follows, so `url("a")` lost its name.
- No compiler problem met this part. F30 shaped it a third time: upstream's image is
  an enum of a url, a gradient and an image set. Here a url is one more kind of the
  gradient struct, with two fields no gradient uses, because a struct for it would be
  the 257th type on win/x86_64 with the default backend.
- What the part could not port is not a matter of the compiler: `bun build` loads the
  file a `url()` names and writes the name of its copy. cxbun has no bundler, so it
  answers "not ported" for such a url when it stands in for `bun build`, and writes
  the url as it stands only where Bun's own tests do (they bundle nothing).
- The room on win/x86_64 is still one struct type (measured: one more builds, two are
  refused).

The forty-sixth part, `@font-face` rules (`rules/font_face.rs`, 740 lines upstream;
550 more lines in `bun/cssrule.cx`). 30,000 random sheets with such rules (3.7 MB),
cx 0.5.150:

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 0.75 s | 0.73 s | 0.47 s | 0.25 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 30000 face > t.txt && time cxbun css lines t.txt > /dev/null

- 1.6 times unoptimized C and 3.0 times optimized C on the default backend, best of
  five runs each; all four builds give the same bytes. Tape is 3% faster than the
  default backend on this file.
- Bun's own tests passing rise from 987 to 998 of 1,065. Of 343 sheets written by
  hand, 337 gave Bun's bytes and 6 are not ported; none differed, and 260,000 random
  sheets found nothing. The one mistake of the part was found by a hand sheet: a
  value that is not read keeps its name as it was written (`SRC:foo(1)`), where the
  first build wrote it small.
- No compiler problem met this part. F30 shaped it a fourth time: upstream's rule is
  a list of an enum of seven kinds, with a source that is itself an enum of two
  structs. Here each declaration is read and at once written to two texts, minified
  and not, and the rule keeps only the texts, because the first struct for it would
  fit on win/x86_64 with the default backend and the second would not.
- The cost of that shape is measurable but small: every declaration is read twice,
  and the part still runs at the ratio to C the parts before it had (1.6 and 3.0
  against 1.7 and 3.1 for `url()`).
- The room on win/x86_64 is still one struct type (measured: one more builds, two are
  refused).

The forty-seventh part, `border-image` and its five longhands
(`properties/border_image.rs`, 728 lines upstream, and the part of the border handler
that drives them; 465 more lines in `bun/cssrule.cx`, 30 in `bun/cssbg.cx`). 30,000
random sheets with such declarations (10.6 MB), cx 0.5.150:

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 2.74 s | 2.61 s | 1.62 s | 0.78 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 30000 bimage > t.txt && time cxbun css lines t.txt > /dev/null

- 1.7 times unoptimized C and 3.5 times optimized C on the default backend, best of
  five runs each; all four builds give the same bytes. Tape is 5% faster than the
  default backend on this file.
- 3.5 is the widest gap to optimized C of the CSS parts. The same two builds on
  30,000 sheets of the generator's `border` mode are 3.2 apart and on its `radius`
  mode 2.5. Profiled afterwards with cx 0.5.154 (2.55 s against 0.88 s): the gap is
  spread over the whole port, every group of functions 3.2 to 5.4 times slower, with
  the property-name lookup (`bcp_find`, a double loop over 251 names) the largest
  single function at 15% of the time and 5.4 times its C cost. On its own that loop
  is 4.5 times `gcc -O2` (1,000,000 lookups: 1.18 s against 0.26 s). This is F1 and
  F2 again. Copying and zeroing structs of the port's sizes was guessed first and
  measured: it is level with gcc on the default backend, so that was not it.
- Bun's own tests passing rise from 998 to 1,006 of 1,065. Of 315 sheets written by
  hand, 308 gave Bun's bytes at the first build and 7 are not ported; none differed,
  and 260,000 random sheets found nothing.
- No compiler problem met this part. F30 shaped it a fifth time, as above: no new
  struct type, the handler's state in the border handler's own struct.
- The room on win/x86_64 is still one struct type (measured: one more builds, two are
  refused).

The forty-eighth part, `@import` and `@charset` (`rules/import.rs`, 184 lines
upstream, and their part of `css_parser.rs`; 350 more lines in `bun/cssrule.cx`).
30,000 random sheets that begin with such rules (7.4 MB), cx 0.5.150:

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 0.53 s | 0.52 s | 0.34 s | 0.18 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 30000 import > t.txt && time cxbun css lines t.txt > /dev/null

- 1.6 times unoptimized C and 3.0 times optimized C on the default backend, best of
  five runs each; all four builds give the same bytes. Tape is 3% faster than the default backend on this file.
- Bun's own tests passing rise from 1,006 to 1,013 of 1,065. Of 221 sheets written by
  hand, 163 gave Bun's bytes and 58 are not ported; none differed. 260,000 random
  sheets found one kind of difference, four times: a bracket left open in an import
  runs to the end of the sheet and takes the rest of the sheet into the rule. That is
  now answered "not ported".
- What the part showed is where the edge of a port lies, not a compiler problem. Bun's
  CSS tests do not bundle; `bun build`, the only way to ask Bun 1.5.0 from outside,
  does. For an import the bundler has 888 lines of its own
  (`findImportedFilesInCSSOrder.rs`: hoisting, dropping an import a later one makes
  redundant, layers left in its place). One rule of it is ported, because a probe
  could pin it down; the rest is refused by name instead of guessed.
- No compiler problem met this part, and no new struct type: an import keeps its url
  and, as two texts, what follows the url.
- The room on win/x86_64 is still one struct type (measured: one more builds, two are
  refused).

The forty-ninth part, `@namespace` (`rules/namespace.rs`, 35 lines upstream, and its
part of `css_parser.rs`; 73 more lines in `bun/cssrule.cx`). 30,000 random sheets
with such rules (4.4 MB), cx 0.5.150:

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 0.65 s | 0.54 s | 0.34 s | 0.24 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 30000 namespace > t.txt && time cxbun css lines t.txt > /dev/null

- 1.9 times unoptimized C and 2.7 times optimized C on the default backend, best of
  five runs each; all four builds give the same bytes. Tape is 17% faster than the
  default backend on this file.
- Bun's own tests passing rise from 1,013 to 1,014 of 1,065. Of 66 sheets written by
  hand, 63 gave Bun's bytes at the first build and 3 are not ported; none differed,
  and 260,000 random sheets found no difference either.
- The part is small because the earlier ones left the right seams: the rule shares
  the scan of a prelude with `@import`, the order of the head of a sheet was already
  a state, and the selector reader already took `prefix|name`.
- No compiler problem met this part, and no new struct type (the url and the prefix
  are two texts of the rule). The Windows x86_64 build passes with the count of
  struct types unchanged.

The fiftieth part, `@keyframes` (`rules/keyframes.rs`, 363 lines upstream; 298 more
lines in `bun/cssrule.cx`). 30,000 random sheets with such rules (5.5 MB), cx 0.5.150:

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 1.41 s | 1.62 s | 0.83 s | 0.38 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 30000 keyframes > t.txt && time cxbun css lines t.txt > /dev/null

- 1.7 times unoptimized C and 3.7 times optimized C on the default backend, best of
  five runs each; all four builds give the same bytes. Tape is 14% slower than the
  default backend on this file. 3.7 is the widest gap to optimized C among the CSS
  parts (border-image had 3.5). Measured afterwards: the cx build runs 3.7 times as
  many instructions as the `gcc -O2` build on these sheets (1,258 million against 338
  million for 3,000 of them, counted with callgrind) and 3.8 times on the
  border-image sheets, so the gap is instructions, not something slow in one place;
  time samples agree (the hottest pair of addresses holds 4%). This is F1 and F2
  again. The property-name lookup, which part 47's profile had named, is 2 to 5% of
  the instructions in either build: it now tries only the names with the same first
  letter.
- Bun's own tests passing rise from 1,014 to 1,025 of 1,065. Of 174 sheets written by
  hand before the port, 165 gave Bun's bytes at the first build and 9 are not ported;
  none differed. The first 6,000 random sheets then found what no hand sheet had: an
  empty keyframe is not dropped by the parser but by a later pass, and that pass does
  not run once `revert-rule` stands anywhere in the sheet. The port had dropped it
  while reading.
- No new struct type, again because of F30: a keyframe is a rule of the rule struct
  that already is there, with its selectors as two texts, and the rule's place among
  the prefixes sits in a member that `@page` margins use for something else. With
  room for types the selectors would be a typed list. cx v0.5.155, which lifts the
  limit, is not out yet.
- No compiler problem met this part. The Windows x86_64 build passes with the count
  of struct types unchanged.

The fifty-first part, `animation` and `animation-name` (`properties/animation.rs`, 469
lines upstream; 367 more lines in `bun/csstrans.cx` and `bun/cssrule.cx`). 30,000
random sheets with such declarations (3.0 MB), cx 0.5.150:

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 1.51 s | 1.88 s | 0.88 s | 0.42 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 30000 animation > t.txt && time cxbun css lines t.txt > /dev/null

- 1.7 times unoptimized C and 3.6 times optimized C on the default backend, best of
  seven runs each; all four builds give the same bytes. Tape is 24% slower on this file.
  In instructions (callgrind, the first 3,000 sheets) the default backend runs 2.9
  times those of `gcc -O2` (1,611 million against 556 million) and Tape 3.3 times.
- Bun's own tests passing rise from 1,025 to 1,043 of 1,065: all eighteen rows about
  animations. Of 307 sheets written by hand before the port, 305 gave Bun's bytes at
  the first build and 2 were not ported; none differed, and none of the 260,000
  random sheets did.
- No new struct type, again because of F30: the nine parts of an animation are nine
  more members of the struct a transition already has, so every transition now
  carries them unused. With room for types an animation would be its own struct.
- No compiler problem met this part. The Windows x86_64 build passes with the count
  of struct types unchanged.

The fifty-second part, the vendor forms of selectors (`selectors/selector.rs` and
`rules/style.rs`, 2,083 lines upstream of which about 300 are this part; 263 more lines
in `bun/cssel.cx` and `bun/cssrule.cx`). 30,000 random sheets with such selectors
(2.8 MB), cx 0.5.150:

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 0.74 s | 0.83 s | 0.48 s | 0.26 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 30000 vendor > t.txt && time cxbun css lines t.txt > /dev/null

- 1.5 times unoptimized C and 2.9 times optimized C on the default backend, best of
  seven runs each; all four builds give the same bytes. Counted in instructions on
  the first 3,000 sheets: 1,052 million for cx, 1,101 million through Tape, 434
  million for `gcc -O2`, 2.4 times.
- Bun's own tests passing rise from 1,043 to 1,046 of 1,065. Of 91 sheets written by
  hand before the port, 63 give Bun's bytes and 28 are not ported (namespaces in
  attributes, `::picker()`, view transitions, forms of nesting). The first 6,000
  random sheets found what reading the source had missed: 360 differed because
  upstream collects a rule's prefixes in matching order, not in written order; the
  full run then found 3 of 260,000 where `:is()` joins a rule written for
  `-webkit-`. Both are fixed and none differs now.
- The prefix being written is a variable of the selector module, set by the rule
  writer before each pass, where upstream keeps it in its printer. The port's output
  type belongs to the colour module, the lowest one, and a member there for
  selectors would be read by nobody else; with F30 a second output type is not to
  be had on Windows x86_64 either.
- No compiler problem met this part. The Windows x86_64 build passes with the count
  of struct types unchanged.

The fifty-third part, three more forms of selectors (`selectors/parser.rs`: attributes
with a namespace, `::picker()`, the `::view-transition-*()` functions; 120 more lines in
`bun/cssel.cx`). 30,000 random sheets with such selectors (3.8 MB), cx 0.5.150:

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 0.71 s | 0.78 s | 0.44 s | 0.23 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 30000 picker > t.txt && time cxbun css lines t.txt > /dev/null

- 1.6 times unoptimized C and 3.1 times optimized C on the default backend, best of
  seven runs each; all four builds give the same bytes. In instructions on the first
  3,000 sheets: 965 million for cx, 1,008 million through Tape, 379 million for
  `gcc -O2`, 2.5 times.
- Bun's own tests passing rise from 1,046 to 1,050 of 1,065. Of 185 sheets written by
  hand before the port, 183 gave Bun's bytes at the first build that compiled and 2
  are not ported (nesting); none differed. Of 260,000 random sheets 2 differed, both
  from a rule the port had missed in an earlier part (an unknown function after an
  element-backed pseudo-element is an error); none differs now.
- No new struct type and no new member (F30): the namespace of an attribute is kept
  in front of its name in one text, with the length of the prefix packed into an
  integer the attribute did not use, and the parts of a view transition share the
  members of other components. A struct of its own for each would read better.
- A function of the token-list module had to lose `static` to be called from the
  selector module; the compiler's message named the function, the file and the line
  that defines it, and said why.
- No compiler problem met this part. The Windows x86_64 build passes with the count
  of struct types unchanged.

The fifty-fourth part, `rgb()` and `hsl()` whose alpha is not resolved (`UnresolvedColor`
of `properties/custom.rs`; 70 lines in `bun/color.cx`, 50 in `bun/csstl.cx`). 30,000
random sheets with such colours (3.1 MB), cx 0.5.150:

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 1.44 s | 1.38 s | 0.77 s | 0.34 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 30000 ucolor > t.txt && time cxbun css lines t.txt > /dev/null

- 1.9 times unoptimized C and 4.2 times optimized C on the default backend, best of
  seven runs, three times over; all four builds give the same bytes. It is the widest
  gap of the CSS parts. In instructions on the first 3,000 sheets: 1,813 million for
  cx, 1,951 million through Tape, 484 million for `gcc -O2`, 3.7 times.
- Counted apart, the gap grows with the share of `float` work: 3.4 times on the 1,381
  sheets with plain channels, 3.7 times on the 515 with `calc()` and 4.0 times on the
  1,104 with a relative colour, which converts its origin between colour spaces. That
  agrees with F29 (a `float` operation on the default backend goes through `double`)
  but does not prove it: no single function stands out, and Tape, which F29 does not
  touch, runs 8% more instructions and still finishes 4% sooner.
- Bun's own tests passing rise from 1,050 to 1,055 of 1,065. Of 75 sheets written by
  hand before the port, 74 gave Bun's bytes at the first build and one is not ported
  (a `url()` beside the colour); of 260,000 random sheets none differed, at the first
  run.
- The colour module keeps its readers `static`, so the token-list module could not
  read three channels and stop at the `/`. The port adds one function to the colour
  module that does only that. A module cannot hand out a group of its internals to
  one other module; it is all callers or none.
- One struct member more (three channels in the token item), no new struct type
  (F30). The Windows x86_64 build passes.
- No compiler problem met this part.

The fifty-fifth part, style rules inside style rules (`NestedRuleParser` of
`css_parser.rs`, `rules/style.rs`, `rules/nesting.rs`; 190 lines in `bun/cssrule.cx`,
54 in `bun/cssel.cx`). 30,000 random sheets with nesting (2.6 MB), cx 0.5.150:

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 0.68 s | 0.77 s | 0.46 s | 0.28 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 30000 nest > t.txt && time cxbun css lines t.txt > /dev/null

- 1.5 times unoptimized C and 2.4 times optimized C on the default backend, best of
  seven runs, three times over; all four builds give the same bytes. In instructions
  on the first 3,000 sheets: 1,418 million for cx, 1,483 million through Tape, 540
  million for `gcc -O2`, 2.6 times. It is the narrowest gap of the late CSS parts:
  these sheets are mostly structure and short declarations, with little number work.
- Bun's own tests passing rise from 1,055 to 1,059 of 1,065. Of 124 sheets written by
  hand before the port, 112 gave Bun's bytes at the first build and 12 are not ported;
  of 260,000 random sheets none differed, at the first run. The port follows
  upstream's three passes (read, minify, write) function by function, and that is
  what made a first run without a difference possible.
- The reader of a rule list calls itself for the block of a style rule and swaps the
  list it fills in and out of the sheet by hand, member by member, before and after. cx has no way to say "this group of members, saved for the length of this
  call"; a struct member that is itself a struct would do it, but costs a struct type,
  and none is left on Windows x86_64 until v0.5.155 (F30).
- Four members more in the sheet, one rule kind, no new struct type. The Windows
  x86_64 build passes.
- No compiler problem met this part.

The fifty-sixth part, `@custom-media` and at-rules upstream does not know
(`rules/custom_media.rs`, `rules/unknown.rs`; 210 lines in `bun/cssrule.cx`). 30,000
random sheets with such rules (1.8 MB), cx 0.5.150:

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 0.42 s | 0.43 s | 0.28 s | 0.17 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 30000 unknown > t.txt && time cxbun css lines t.txt > /dev/null

- 1.5 times unoptimized C and 2.5 times optimized C on the default backend, best of
  seven runs, three times over; all four builds give the same bytes. In instructions
  on the first 3,000 sheets: 654 million for cx, 676 million through Tape, 244 million
  for `gcc -O2`, 2.7 times.
- Bun's own tests passing rise from 1,059 to 1,061 of 1,065. Of 134 sheets written by
  hand before the port, 117 gave Bun's bytes after one correction (the two dashes of
  the name) and 17 are not ported; the first 6,000 random sheets found one more thing the reading had missed, a
  block of white space alone, which Bun writes as `{ }` when minifying and as an empty
  block when not. After that none of 260,000 differed.
- The part is small because it reuses what earlier parts built: the token list of
  custom properties, the media query list of `@media`, and the rule list's "any other
  rule ends a run of style rules".
- One member more in the sheet, two rule kinds, no new struct type. The Windows x86_64
  build passes.
- No compiler problem met this part.

The fifty-seventh part, `@counter-style` (`rules/counter_style.rs`; 39 lines added to
`bun/cssrule.cx`). 30,000 random sheets with such rules (3.3 MB), cx 0.5.150:

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 0.45 s | 0.45 s | 0.28 s | 0.15 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 30000 counter > t.txt && time cxbun css lines t.txt > /dev/null

- 1.6 times unoptimized C and 3.0 times optimized C on the default backend, best of
  seven runs, three times over; all four builds give the same bytes. In instructions
  on the first 3,000 sheets: 628 million for cx, 657 million through Tape, 207 million
  for `gcc -O2`, 3.0 times.
- Bun's own tests passing rise from 1,061 to 1,063 of 1,065. Of 60 sheets written by
  hand before the port, 57 gave Bun's bytes at the first build and 3 are not ported;
  none of 260,000 random sheets differed, from the first run on.
- The part is 39 lines because the block reader of `@page` margin rules and the
  declaration writer were there to use: one flag beside the other at-rules, one rule
  kind, one writer arm.
- The generator's lists for this mode are packed strings from the start (F33), and
  the pre-push script now builds the tools for arm64 as well.
- No new struct type. The Windows x86_64 build passes.
- No compiler problem met this part.

The fifty-eighth part, `image-set()` (`ImageSet` and `ImageSetOption` of
`values/image.rs`; about 200 lines added to `bun/cssbg.cx`). 30,000 random sheets with
such images (11.1 MB), cx 0.5.150:

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 2.45 s | 2.45 s | 1.36 s | 0.65 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 30000 imageset > t.txt && time cxbun css lines t.txt > /dev/null

- 1.8 times unoptimized C and 3.8 times optimized C on the default backend, best of
  seven runs, three times over; all four builds give the same bytes. In instructions
  on the first 3,000 sheets: 3,220 million for cx, 3,651 million through Tape, 833
  million for `gcc -O2`, 3.9 times.
- Bun's own tests passing rise from 1,063 to 1,064 of 1,065. Of 80 sheets written by
  hand before the port, 75 gave Bun's bytes at the first build and 5 are not ported.
  The first 6,000 random sheets showed 89 differences, all of one cause: a prefixed
  set has to count as a prefixed image where the background properties write their
  fallbacks. With that, none of 260,000 differed.
- The set is one more kind in the struct that already holds every gradient and a
  `url()`, with its options in six parallel arrays, and the option's image is held
  as `void *` because a typedef of an unnamed struct cannot point to itself. A type
  of its own would have been the natural form; the count of struct types the default
  backend takes is the reason again (F30).
- No compiler problem met this part. The Windows x86_64 build passes.

The fifty-ninth part, the mask properties (`properties/masking.rs`; about 230 lines
added to `bun/cssbg.cx` and about 150 to `bun/cssrule.cx`). 30,000 random sheets with
them (3.8 MB), cx 0.5.150:

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 1.40 s | 1.48 s | 0.85 s | 0.41 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 30000 mask > t.txt && time cxbun css lines t.txt > /dev/null

- 1.7 times unoptimized C and 3.4 times optimized C on the default backend, best of
  seven runs, three times over; all four builds give the same bytes. In instructions
  on the first 3,000 sheets: 1,908 million for cx, 2,191 million through Tape, 587
  million for `gcc -O2`, 3.3 times.
- Bun's own tests passing rise from 1,064 to 1,065 of 1,065: every row passes, none
  fails and none is counted as not ported. Of 297 sheets written by hand before the
  port, 294 gave Bun's bytes at the first build and 3 are not ported (a file to load);
  none of 260,000 random sheets differed, from the first run on.
- What the full count does not say: the rows are the cases upstream's tests happen to
  hold. `display`, `overflow`, `outline`, `visibility`, `direction`,
  `view-transition-name`, `composes` and `text-overflow` under `-o-` are in Bun's
  property table, have no row, and are still answered "not ported" here. So the
  count of passing rows has stopped being a measure of how much is left; the list of
  refused properties is the measure from here on.
- It went in without a new struct type (F30): a mask layer is the background's layer
  with one more member, and the border-image members of the declaration serve
  `mask-border` and `mask-box-image` with one more member for the mode.
- Six older check cases used a mask property as their example of something not
  ported. Each got an added line that puts another property in the file; no line was
  taken out.
- No compiler problem met this part. The Windows x86_64 build passes.

The sixtieth part, the last 21 properties of upstream's table (`display`, `overflow`,
`outline`, `position` and the others; `properties/display.rs`, `overflow.rs`,
`position.rs`, `outline.rs`; about 220 lines added to `bun/cssmisc.cx` and about 60
to `bun/cssborder.cx`). 30,000 random sheets with them (3.0 MB), cx 0.5.150:

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `cxbun css lines` on the file | 0.97 s | 1.17 s | 0.61 s | 0.32 s |

    cx build apps/cxbun/tools/gen-css-cases.cx -o g && ./g 77 30000 display > t.txt && time cxbun css lines t.txt > /dev/null

- 1.6 times unoptimized C and 3.0 times optimized C on the default backend, best of
  seven runs, three times over; all four builds give the same bytes. In instructions
  on the first 3,000 sheets: 1,453 million for cx, 1,725 million through Tape, 501
  million for `gcc -O2`, 2.9 times.
- Tape is a fifth slower than the default backend on this file, in time (1.17 s
  against 0.97 s, the same in all three rounds) and in instructions (19% more). In
  parts 57 to 59 the two were within 6% in time. Where the difference comes from was
  not looked into; the file and the command above repeat it.
- Of 363 sheets written by hand before the port, all 363 gave Bun's bytes at the first
  build, and none of 260,000 random sheets differed, from the first run on. Because
  older random sheets held these properties as "not ported", the 37 older modes of
  the generator were compared with Bun again (148,000 sheets): none different.
- With this part no name of the 251 in upstream's table is refused for being that
  name: each was given 42 values of all kinds (10,542 sheets), 10,541 came out as Bun
  writes them, one is not ported (`-webkit-background-clip`) and none differs. What
  `cxbun css` still answers "not ported" is a file the bundler would load, the
  lowering for browser targets, and the at-rules named in the README.
- One thing learned about upstream on the way, not about cx: Bun 1.5.0's property
  table gives `transform-origin` and `perspective-origin` the value type of the
  `position` property. So `transform-origin:STATIC` comes out as `static`, and a real
  origin such as `left top` is never read and stays as written. The port follows it,
  since the measure here is Bun's bytes; the weekly check of upstream will show when
  that changes.
- No new struct type (F30): the words live in the value struct the flex properties
  use, the outline in the border's side struct.
- Eight older check cases used one of these properties as their example of something
  not ported. Each got an added line that puts a file to load in its place.
- No compiler problem met this part. The Windows x86_64 build passes.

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

A second loop, from the sixteenth part (`apps/cxbun/bench/structscan.cx`): no bytes and no
call, one `int` member of a 24-byte struct read in each step, a counter and two branches.

```c
for (i = start + 1; i < T->n; i = i + 1) {
    int tag = T->t[i].tag;
    if (braces > 0) { if (tag == 0) braces = braces + 1; else if (tag == 3) braces = braces - 1; continue; }
    if (tag == 0) braces = braces + 1; else if (tag == 3 || tag == 1) changed = changed + 1;
}
```

600 million steps:

| cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- |
| 1.71 s | 1.45 s | 1.20 to 1.25 s | 0.40 s |

Here Tape is ahead by a sixth, not by half, and both backends are behind unoptimized gcc: 2.8
and 2.4 ns a step against 2.0. So the byte load is not all of it; a step that only keeps
an index, a counter and a flag in memory already costs more than it does under `gcc -O0`.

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

Met again in the seventh part from the other side: a tool in `apps/cxbun/tools/` cannot use the
app's module either. `tools/extract-json-vectors.cx` has to print numbers and strings the way
`bun/json.cx` does and carries its own copy of those two functions. And a third time in the
eighth part, between two tools: `tools/extract-ini-vectors.cx` reads the same JavaScript
literals as the JSON extractor (strings, template texts, object literals) and has its own
copy of that reader, about 550 lines, because a file in `tools/` can share code with a file
beside it only as a module, and a module there is found only through the root table.
The JSON5 extractor of the ninth part is the third copy of that reader, and
`bun/json5.cx` has a buffer type and a node tree that `bun/ini.cx` also has, because a
module can share a `static` helper with its sibling only by exporting it to everyone.
The tenth part repeats both: `tools/extract-toml-vectors.cx` is the fourth copy of the
literal reader, `bun/toml.cx` the third module with that buffer and tree. The eleventh
adds the fifth copy of the reader (`tools/extract-yaml-vectors.cx`) and the fourth buffer,
the twelfth the sixth copy (`tools/extract-xml-vectors.cx`) and the fifth buffer. The
thirteenth has the seventh copy (`tools/extract-patch-vectors.cx`), grown into an evaluator, and
a sixth buffer, this one of 16-bit units.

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
- Traits with associated types: upstream's walker is generic over an `Accessor` (the real file
  system, or the files packed into a standalone executable) with its own handle and iterator
  types. The port has the real file system only; the second one would be function pointers and
  `void *` handles, checked by nobody.
- Enums that carry data: the iterator's state (`GetNext`, `Directory(dir)`, `Matched(path)`) and
  `FollowedLink` (`Pending(path)`, `Target(stat)`) became an `int kind` beside fields of which
  only some are valid, and the owner of each `char *` is a matter of comments.
- Ownership: every `Box<[u8]>` that upstream moves into a work item is a `malloc` that the port
  must free on each of a dozen early exits. The port has `goto done` blocks for this; a missed
  one leaks silently, and nothing in cx (no leak check in `cx run`) would say so.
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

## F10. Directories in std: by path only, and thinner on Windows

Upstream's walk holds a directory open and asks relative to it: `openat`, `fstatat` with and
without following a link, and a listing of the open handle that gives each entry's kind. That is
how a walk stays correct while the tree is renamed under it, and how it avoids resolving the
same long path again for every entry. cx std has pieces of this, but not on all six targets:

- `sys.posix` `sy_openat`, `sy_readlinkat`, `sy_lstatat`, `sy_dir_names` exist for Linux and
  macOS. On Windows `sy_lstatat` is `-ENOSYS`, and `sy_dir_names` has no system call behind it. There
  is no `fstatat` that follows a link on any target, and `sy_dir_names` gives names without kinds.
- `sy_dir_open` / `sy_dir_next` list a directory with kinds on all six targets, by path. That is
  what the port uses, so every question it asks is a full path again.
- On Windows `sy_dir_next` reports a link to a directory as `'d'` and a link to a file as `'f'`
  (the reparse attribute is not looked at). The port asks `sy_lstat` again for every entry that
  could match there, as upstream does for a file system that gives no kinds.
- On Windows `sy_stat` returns no device and file number (both 0), so two directories cannot be
  told apart by it. The port compares `sy_realpath` results on Windows to end a link cycle.
- `sy_dir_next` keeps a name in 256 bytes. A Windows name can be 255 UTF-16 units, up to 765
  bytes of UTF-8; such an entry is `-ENAMETOOLONG`, and the walk stops there with that error
  rather than leave the entry out silently.
- 32 iterators can be open at once (a fixed table), and the comment above `sy_dir_t` still says
  that Windows is `-ENOSYS` for these calls, which the code below it no longer is.

None of it stopped the port. This is std, not base: a handle-based iterator with kinds
(`sy_dir_openat`, `sy_dir_next` on it, `sy_statat`) on six targets, the link kind and a file
identity on Windows would close it, and cxsh, cxpax and cxdiff walk directories too.

**Closed in std** (cx-pkgs PR 395): `sy_openat_dir`, `sy_statat`, `sy_dir_openat`,
`sy_dir_next_name` and `sy_dir_fd` are on all six targets, with
`std/sys/tests/check-dir-handles.cx`. The walk now uses them, and its link cases are judged on
Windows. The first Windows run of that test also showed what the 256-byte name field cost
elsewhere: `sy_remove_all` stopped at an entry with a 765-byte name, which is fixed too. Still
open from this list: the walk opens each directory by its path, not below its parent's handle;
`sy_fstat` fails on a Windows directory descriptor; 32 iterators at once.

## F12. Small blocks in libc

```c
/* apps/cxbun/bench/smallmem.cx: 40 million calls on blocks of 20 to 51 bytes */
```

| 40 million of | cx default | cx `--via-tape` | glibc (`gcc -O0 -fno-builtin`) |
| --- | --- | --- | --- |
| `memmove`, to a place one byte up that overlaps | 3.76 s | 2.68 s | 0.27 s |
| `memcpy` | 0.38 s | 0.39 s | 0.13 s |
| `memcmp`, equal blocks | 1.18 s | 0.60 s | 0.11 s |
| `strlen`, 16 to 47 bytes | 0.95 s | 1.23 s | 0.16 s |
| `malloc` + `free`, 40 to 103 bytes | 1.27 s | 1.28 s | 0.50 s |

    ./smallmem 40000000 0     # memmove; 1 memcpy, 2 memcmp, 3 strlen, 4 malloc and free

A `memmove` that has to copy from the top down takes 94 ns for 36 bytes on average, 14 times
glibc and ten times cx's own `memcpy` of the same block, so that direction is copied a byte at a
time. `memcmp` and `strlen` are byte loops too by their cost (24 to 30 ns for some 30 bytes).
Path code does these all day: `normalize` puts a `/` in front of its result with an overlapping
`memmove`, every command line argument goes through `strlen`, every comparison of two short
names through `memcmp`. F8 found the same for `realloc`. All of this is the libc that cx ships
(base), so it goes to cc: word-at-a-time versions of these five would lift every text-handling
program, not only this one.

**The two backends, measured again with the thirty-ninth part** (cx 0.5.152, lnx/x86_64, the
same program): `strlen` on 16 to 47 bytes takes 0.56 s on the default backend and 1.17 s under
`--via-tape`, and it is about twice as slow under Tape at 1, 8 and 64 bytes as well. `memcmp`
of equal blocks is the other way round, 0.99 s and 0.35 s, but a call of it costs more under
Tape before the first byte is compared: 53 million calls on blocks that differ at once take
0.14 s on the default backend and 0.52 s under Tape, some 3 ns and 10 ns a call. Both show in
the CSS reader, where a name is tried against one short word after another (the thirty-ninth
part above).

## F13. Tape's message for a function that is static in another module

```c
/* lib/m.cx */
#pragma cx module m
typedef struct { const char *p; long n; } sl;
static sl mk(const char *p, long n) { sl s; s.p = p; s.n = n; return s; }
long total(sl a) { return a.n + mk("x", 1).n; }

/* main.cx */
#pragma cx use lib.m
int main(void) {
    sl a[2];
    long i = 0;
    if (i < 1) a[i] = mk("ab", 2);
    else { a[i].n = 0; a[i].p = ""; }
    printf("%ld\n", total(a[0]));
    return 0;
}
```

    cx run main.cx
    cx: main.cx: CXM-static-cross-unit: unresolved reference to 'mk'; lib/m.cx:3 defines it as static, visible only in that unit. ...
    cx run --via-tape main.cx
    cx: Tape parser stopped near  a[i].n = 0; a[i].p = ""; }

The mistake is mine (`mk` should not be `static`), and the default backend says so in one line.
Tape points at the statement after the call and says nothing of `mk` or of `static`. Met with
`bnp_make` in the path part: with only the Tape message, the natural reading is that Tape cannot
compile the `else` block, which is what I first looked for.

## F14. `#ifdef` inside the body of an exported function

```c
/* lib/h.cx */
#pragma cx module h
int host_is_windows(void) {
#ifdef _WIN32
    return 1;
#else
    return 0;
#endif
}

/* main.cx */
#pragma cx use lib.h
int main(void) { printf("%d\n", host_is_windows()); return 0; }
```

    cx run main.cx
    cx: lib/h.cx:2: module lib.h exports host_is_windows under #if (conditional interface)

Both backends, 0.5.150 and 0.5.147. The rule behind the message is a good one: what a module
exports must not depend on the target. But here the function is exported on every target with
one signature, and only its body differs. The same refusal meets an `enum` constant defined
under `#ifdef` (there the message is right). The way out is a `static` function that holds the
`#ifdef` and an exported one that calls it, which is what std does (`sy_stat` and
`sy_stat_os`) and what `bun/which.cx` now does for `bwh_host`; that costs a call (F1) for every
such function. Met in the fifth part, `which`, the first module here that asks which system it
runs on. Neither the message nor the agent guide says that the body counts.

## F15. A two-dimensional array of structs, x86_64 only

```c
typedef struct { char *p; long n; } s_t;
int main(void) {
    s_t rows[4][3];
    rows[1][2].n = 7;
    printf("%ld\n", rows[1][2].n);
    return 0;
}
```

    cx run a.cx
    cx: x86_64 codegen error near: `int main(void) {|    s_t rows[4]<<<[3];|    rows[1][2].n = 7;| ...
    cx: CXM-legacy-reject target=lnx/x86_64
    cx: lnx/x86_64 logic compiler rejected input

    cx run --via-tape a.cx
    7

The default backend for x86_64 (`lnx` and `win`), 0.5.152, 0.5.150 and 0.5.147, for a local variable and
for a `static` one alike. The same file builds with the default backend for arm64 and with Tape
everywhere. `long rows[4][3]` and `char names[4][16]` compile, and so does the same array as a
member, `struct { s_t cell[4][3]; }`. The message names the place but not the reason. The way
out is one row of `4 * 3` and the index by hand, which is what
`tools/extract-dotenv-vectors.cx` does for the rows of a `describe.each` table. Met in the
sixth part, dotenv. (`s_t (*row)[3]`, a pointer to such a row, is refused too, with a message
that says so: "CXM-fnptr-decl pointer-to-record-array declarator".)

## F16. No way to ask how much stack is left

```c
static long down(long n, const char *s) {
    char pad[64];
    pad[0] = s[0];
    if (n == 0) return pad[0];
    return down(n - 1, s) + 1;
}
int main(int argc, char **argv) {
    long n = argc > 1 ? atol(argv[1]) : 1000;
    printf("%ld\n", down(n, "x"));
    return 0;
}
```

    cx build a.cx -o a && ./a 100000
    Segmentation fault                                  (exit 139)

    cx build --via-tape a.cx -o a && ./a 100000
    cx: stack limit exceeded at a.cx:1                  (exit 125)

With the usual 8 MB stack on Linux x86_64, the deepest call that returns is about 86,900 on the
default backend (96 bytes a level), 64,800 on Tape (129 bytes) and 74,400 for `gcc -O0`.

Bun's JSON reader is a recursive descent and guards it with a stack check: each value asks
whether enough stack is left and reports "JSON document is too deeply nested" when it is not, so
the released binary reads 20,000 nested arrays and refuses 50,000 with an error a program can
catch. cx gives a program nothing to ask. The port counts levels and stops at a fixed 500
(`BJS_MAX_DEPTH`), which is a guess that has to hold for the smallest stack on six targets and
for whatever the caller has already used. With the limit taken out for a test, the same
document of nested `[` was read to 32,000 levels by the default build and died without a word
at 34,000; the Tape build read 18,000 and stopped at 20,000 with its message, so in the reader
Tape spends about 1.7 times the stack per level.

Three things, in the order they would help a port like this one: a call that says how many
bytes of stack are left (Tape already knows its limit, since it reports crossing it); the same
clean stop on the default backend instead of a fault; and Tape's larger frames.

## F17. Two library functions a number reader reaches for

```c
int main(void) {
    printf("%llu\n", strtoull("18446744073709551615", 0, 10));
    return 0;
}
```

    cx run a.cx
    cx: CXM-implicit-function-declaration: strtoull

On both backends, 0.5.150. `strtol`, `strtoul`, `strtoll` and `strtod` are there. The port
reads hexadecimal, octal and binary numbers of any length (`0xffffffffffffffffffff` is a valid
number to Bun), so it folds the digits into a double by hand and did not need it in the end.

```c
int main(void) {
    printf("%g\n", ldexp(1.5, 10));
    return 0;
}
```

    cx run a.cx
    cx: CXM-implicit-function-declaration: ldexp

    cx run --via-tape a.cx
    1536

The two backends disagree about what a `.cx` file may call without a declaration. A file
tried on Tape alone would not build for the default backend. The port multiplies by two in a
loop instead.

`sqrtf` is the same case (fifteenth part): Tape knows it, the default backend answers
`CXM-implicit-function-declaration: sqrtf`. `sqrt` is on both, so the port writes
`(float)sqrt((double)x)`, which gives the same float.

## F18. Reading and printing a number

```c
#pragma cx use text.num
int main(int argc, char **argv) {
    int mode = argc > 1 ? argv[1][0] : 'r';
    long i; double sum = 0; char text[64]; char dg[32]; int point = 0; long k = 0;
    for (i = 0; i < 200000; i = i + 1) {
        double v = 437.389 + (double)i * 0.000123456789;
        if (mode == 'r') sum = sum + strtod(i % 2 ? "437.38912345678901" : "0.1", 0);
        else if (mode == 'w') k = k + tx_dtoa_shortest(v, dg, (int)sizeof dg, &point, TX_TIE_EVEN);
        else if (mode == 'g') k = k + snprintf(text, sizeof text, "%.17g", v);
        else k = k + (long)v;
    }
    printf("%f %ld\n", sum, k);
    return 0;
}
```

200,000 numbers each, the loop alone taking 0.004 s everywhere:

| | cx default | cx `--via-tape` | `gcc -O0` with glibc |
| --- | --- | --- | --- |
| `r`: `strtod` | 0.51 s | 0.50 s | 0.019 s |
| `g`: `snprintf("%.17g")` | 0.32 s | 1.79 s | 0.10 s |
| `w`: `tx_dtoa_shortest` | 0.067 s | 0.059 s | (glibc has none) |

`strtod` is 2.5 microseconds a number, 26 times glibc, for a short text like `0.1` as much
as for a long one. `%.17g` is 3 times glibc on the default backend and 18 times on Tape.
Both give correct answers (the JSON part checked 20,000 texts and every printed number);
the cost is the finding. In the port it shows as soon as a document has fractions: a 10 MB
JSON5 file with three fractions a record is read in 1.0 s, more than half of it in `strtod`.
The known fast method for reading (a table of powers of ten and 128-bit products) needs a
64 by 64 to 128 bit multiply, which is F4.

The third row was the worst when this was found: `tx_dtoa_shortest`, the shortest form that
reads back, which every JSON printer needs because it is what JavaScript prints, took 6.7 s
for the 200,000 (30 to 34 microseconds each, exact arithmetic on numbers of 36 words). It is
Schubfach since cx-pkgs PR 432, with the same interface and the same digits, and printing a
document is no longer slower than reading it.

## F19. No Unicode properties in std

A JSON5 key may be any JavaScript identifier, so the reader has to know for every code point
whether it may start one and whether it may continue one. std has `text.utf8` for the
encoding and nothing for what a code point is: no letter or digit test above ASCII, no
identifier tables, no white space property, no case mapping. The port ships its own:
`tools/extract-id-tables.cx` reads upstream's two-stage tables out of the Rust source and
writes `bun/idtab.cx`, 658 and 766 ranges with a binary search (25 KB of source). The
transpiler, the CSS and Markdown parts and anything that lower-cases text will each need
more of the same. A `text.unicode` module generated from the Unicode data files, with the
version it was made from in its name, would be the place; the tables are data, so it can
grow one property at a time.

## F20. An unsigned 64-bit integer to double, win/arm64 only

```c
int main(int argc, char **argv) {
    unsigned long long b = strtoull(argc > 1 ? argv[1] : "8000000000000401", 0, 16);
    double d = (double)b;
    unsigned long long bits;
    memcpy(&bits, &d, 8);
    printf("%016llX\n", bits);
    return 0;
}
```

IEEE 754 asks for `43E0000000000001`: the integer lies just above the middle between two
doubles and rounds up. A cx build for win/arm64 with the default backend, run on a real
machine of that kind in CI, prints `43E0000000000000`, which is 2^63: the bits below the
top 53 are gone before the rounding, as if the value were halved, converted as a signed
integer and doubled without keeping the bit that was shifted out. `--via-tape` on the same
machine is right, and so are both backends on the five other targets. Integers below 2^63
are right everywhere.

It was first met by elimination. The JSON5 reader turned the first 64 bits of a hex number
into a double with `v = (double)leading;`, `leading` an `unsigned long long` that often has
its top bit set. The stored comparison with Bun (3,191 documents) passed on five targets
and failed on win/arm64 alone. Nothing else was changed but that line, to

```c
v = (double)(long)(leading >> 32) * 4294967296.0 + (double)(long)(leading & 0xFFFFFFFFULL);
```

and the same job passed. The TOML reader avoids the conversion the same way.

Since the nineteenth part the check carries the question itself:
`tests/fixtures/u64-double.cx` turns thirteen integers around 2^53, 2^63 and 2^64 - 1, read
from text at run time, into doubles (plain and in the loop of the JSON5 reader), shows the
bits against what IEEE 754 asks for, and turns four doubles back. `tests/check-cxbun.cx`
builds it on both backends on every target of CI and prints what it finds, unjudged, since
a judged case would keep that one job red until a release fixes it. Its line on win/arm64,
default backend: `to-double 8000000000000401 43E0000000000000 WRONG, want 43E0000000000001`.
The case is with the compiler's maintainers; when a release has the fix the probe becomes
a judged case and this entry goes.

## F21. std's map looks at every entry

```c
#pragma cx use mem.map
int main(int argc, char **argv) {
    long n = argc > 1 ? atol(argv[1]) : 20000; long i; int m = 0; char k[32]; void *v = 0; long found = 0;
    if (mm_map_new(&m) != 0) return 2;
    for (i = 0; i < n; i = i + 1) {
        long kn = snprintf(k, sizeof k, "key_%ld", i);
        if (mm_map_get(m, k, kn, &v) == 1) found = found + 1;
        if (mm_map_set(m, k, kn, (void *)k, 0) != 0) return 3;
    }
    printf("%ld %ld\n", (long)mm_map_len(m), found);
    return 0;
}
```

| keys | 10,000 | 20,000 | 40,000 |
| --- | --- | --- | --- |
| cx default | 0.28 s | 0.91 s | 3.6 s |

Four times the time for twice the keys. `mem.map` says so itself ("lookup is a
hash-filtered linear scan"): it keeps the hash of each key and compares it with every entry
in turn. It also hands out at most 64 maps at a time, as handles.

Upstream's TOML reader needs exactly this tool. A key may be defined once, so every key of
every table is looked up before it is put in; upstream scans a table while it has up to 64
keys and keeps a `HashMap` beside it from then on, so that a table of any size is read in
linear time (and a document may have any number of such tables). With `mem.map` a table of
400,000 keys would take minutes; with the index `bun/toml.cx` wrote for itself (open
addressing over the positions of the keys, 40 lines) the file is read in 0.6 s, and Bun
needs 0.37 s for it, start included. It is the fourth hash table written by hand in cxbun,
after the dotenv map, the set of directories the glob walk has been in, and the JSON5
printer's key order.

A map in std that grows a real table (same interface: the handle could stay, the limit of
64 and the scan could not) would have served all four.

**Closed.** `std/mem/map.cx` now keeps a hash table over its entries (open addressing, at
most half full) behind the same seven functions, and hands out any number of handles. The
program above, after the change:

| keys | 40,000 | 400,000 | 1,600,000 |
| --- | --- | --- | --- |
| cx default | 0.014 s | 0.15 s | 0.75 s |

`std/mem/tests/check-map.cx` compares it with a scanning twin on 60,000 random steps. The
four tables written by hand in cxbun stay as they are for now; the next part that needs a
map takes `mem.map`.

## F23. The first byte of a set

```c
/* apps/cxbun/bench/stops.cx */
static unsigned char cls[256];
static long next_stop(const unsigned char *s, long n, int mask) { long i;
    for (i = 0; i < n; i = i + 1) { if (cls[s[i]] & mask) return i; } return n; }
```

A reader of text spends its time looking for the next byte that matters: the `<` or `&`
that ends character data, the quote that ends a value. 4 million searches over 65 bytes
with the stop at the end, by the table loop above and by `strcspn(t, "&<")`:

| | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| table loop | 0.46 s | 0.51 s | 0.56 s | 0.10 s |
| `strcspn` of the libc | 1.38 s | 1.85 s | 0.034 s (glibc) | |

    cx build apps/cxbun/bench/stops.cx -o stops && time ./stops && time ./stops libc

Three things, in the order they could be fixed:

- `strcspn` in cx's libc is 40 times glibc's on the default backend and 54 times on Tape,
  and 3 times slower than the loop a program writes for itself. It belongs with F12: the
  small routines of the libc are the slow way to do what they are for. `strpbrk`,
  `strspn` and `memchr` were not measured.
- std has no routine for it. `text.text` finds a text in a text (`tx_find`); nothing finds
  the first byte of a set or of a class given as a table, which is what every reader in
  this app does in its inner loop (JSON strings, YAML plain scalars, TOML strings, XML
  character data), each with its own loop.
- The loop itself is as fast as `gcc -O0` and 4.7 times slower than `gcc -O2`, and there
  is no way to do better from cx source: no vector types, no way to compare 16 or 64 bytes
  at once. Upstream's XML reader does exactly that (`xml_index.rs`: SSE2, AVX2 or NEON,
  a bit for each stop position), and its JSON reader has the same kind of index. A std
  routine `first byte of this set in s[0..n)` written once with the vector instructions of
  each target would give all the readers what the originals have.

## F24. calloc clears slower than memset

```c
/* apps/cxbun/bench/bigmem.cx: 50,000 blocks of SIZE bytes, each got, touched in one place and freed */
p = how == 0 ? calloc(size, 1) : malloc(size);
if (how == 2) memset(p, 0, size);
```

| 50,000 blocks of | | cx default | cx `--via-tape` | glibc (`gcc -O0 -fno-builtin`) |
| --- | --- | --- | --- | --- |
| 4 KB | `calloc` | 0.032 s | 0.033 s | 0.006 s |
| | `malloc` + `memset` | 0.005 s | 0.005 s | 0.005 s |
| 64 KB | `calloc` | 0.44 s | 0.46 s | 0.07 s |
| | `malloc` + `memset` | 0.07 s | 0.07 s | 0.07 s |
| 256 KB | `calloc` | 1.62 to 1.76 s | 2.00 to 2.14 s | 0.26 s |
| | `malloc` + `memset` | 0.26 s | 0.26 s | 0.26 s |
| 1 MB | `calloc` | 7.8 s | 9.5 s | 1.06 s |
| | `malloc` + `memset` | 1.06 s | 1.05 s | 1.06 s |

    ./bigmem 262144 0     # calloc; 1 malloc alone; 2 malloc and memset

`malloc` and `free` of these blocks cost nothing to speak of (0.004 s for all 50,000 at any
size), and cx's `memset` is as fast as glibc's. `calloc` is neither: it clears at about 7 GB
a second where `memset` clears at 50, so it has a loop of its own. A program that asks for
cleared memory, which is the careful way to ask, pays 6.5 times what it pays for asking
carelessly and clearing by hand, and the more the larger the block. The diff search met it
with a table of 256 KB for each small diff (the fourteenth part); every hash table, bit set
and arena that starts from zeros meets it too. `calloc` belongs to the libc that cx ships
(base), so it goes to cc: calling `memset` from it would be enough, and for blocks that come
fresh from the system even that is not needed.

## F25. The add-overflow builtin is slow

```c
/* apps/cxbun/bench/carry.cx: hit + v over four 64-bit words with a carry in and a carry out, 20 million times */
s1 = hit[w] + v->w[w]; s2 = s1 + carry; carry = (s1 < hit[w]) | (s2 < s1);                                        /* 0 */
c1 = __builtin_add_overflow(hit[w], v->w[w], &s1); c2 = __builtin_add_overflow(s1, carry, &sum[w]); carry = c1 | c2;   /* 1 */
```

| 20 million steps | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| carries by comparing | 0.78 s | 0.80 s | 0.57 s | 0.23 s |
| `__builtin_add_overflow` | 3.21 s | 3.58 s | 0.50 s | 0.23 s |

    ./carry 20000000 0     # 1 for the builtin

A step is eight additions, so the builtin costs about 20 ns a call where an addition and a
comparison cost 5 for the pair: it is a routine, not `add` and `setc` (x86_64) or `adds` and
`cset` (arm64). Like the bit counts of F7 it is a builtin that exists so that a program can
name one instruction, and a program that uses it for that reason is punished for it. Rows of
bits (this search), big numbers, checked arithmetic and hashes built on a wide product (F4)
are where it matters; with the instruction, the comparison form and the builtin form would
both be what `gcc -O0` makes of them or better.

## F26. A small struct returned by value

```c
/* apps/cxbun/bench/structret.cx: 100,000,000 calls */
typedef struct { int tag; unsigned a; unsigned b; } sr_token;
static sr_token sr_peek(const sr_state *s, long k) { ...; return s->t[at]; }            /* value */
static const sr_token *sr_peek_at(const sr_state *s, long k) { ...; return &s->t[at]; }  /* pointer */
total = total + (unsigned long)sr_peek(&s, 1).tag;
```

| 100 million calls | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| the struct by value | 2.28 s (1.92 s at 0.5.152) | 0.43 s | 0.43 s | 0.05 s |
| a pointer to it | 0.66 s | 0.56 s | 0.42 s | 0.04 s |

    cx build apps/cxbun/bench/structret.cx -o b && time ./b value     # or pointer

Tape returns twelve bytes as unoptimized C does. The default backend takes 3.5 times its
own pointer return and 5 times C. The code it makes for `return s->t[at];` on x86_64 shows
why: it loads a counter from a fixed address in the data of the program, adds one, masks it
to 0..7, stores it back, and copies the struct with `rep movsb` into one of eight areas of
1 KB that follow the counter; the caller then reads the result from there. So a return of
twelve bytes costs a load and a store of a shared counter and a string copy with its start-up
cost, where two registers would do.

Two questions follow that are not about speed, both for cc. The counter and the eight areas
belong to the whole program, not to a thread: two threads that return structs at the same
time step the same counter without a lock, and could be handed the same area. And eight
areas are enough only while no more than eight returned structs are waiting to be read at
once. Neither went wrong in a test: a call with ten arguments that are each a returned
struct gets all ten right (each is copied out before the next call), and a struct of 3,000
bytes comes back whole, so larger ones go another way. No test with threads was made; this
is a reading of the code that came out, not an observed failure.

cc's answer (company-dev-hub issue 9): the first is a known issue, listed under "Returned
structures": a call that returns a struct from another thread or from a signal handler can
overwrite one just returned, and the threads design has to remove it. The second holds from
v0.5.150 on: nine or more later returns while one is pending gave gcc's results in an
argument list, a nested call, recursion and through a function pointer; releases before
v0.5.150 were wrong there. The speed and the Tape refusal went to the compiler team as
not urgent.

On the other side, `--via-tape` refuses a function that returns a large struct: 1,025 bytes
are taken, 2,048 are refused with "Tape parser stopped near" at the call. The default
backend takes that program and runs it rightly.

Where it matters: a parser that asks for "the next token" by value, an iterator that
returns its item, a function that returns a pair. Rust does all three everywhere, so every
port from Rust is full of them.

## F27. A struct with more than 64 members

```c
typedef struct {
    long f1; long f2; /* ... */ long f64; long f65;
} big;
int main(void) { big b; memset(&b, 0, sizeof b); b.f65 = 7; printf("%ld\n", b.f65); return 0; }
```

    cx run a.cx
    cx:1: CXM-aggregate-layout field-capacity
    cx: CXM-legacy-reject target=lnx/x86_64
    cx: lnx/x86_64 logic compiler rejected input

    cx run --via-tape a.cx
    7

With 64 members it builds; with 65 the default backend refuses it, on 0.5.150 and on
0.5.152. Tape takes 128 and gives the right size. A member that is itself a struct counts
as one, so two structs of 60 members inside a third are fine, and that is the way around:
the Markdown reader's state had 77 members and now keeps the 26 of its text pass in a
struct of their own.

The limit is the smaller half of this. The message is the larger: `cx:1:` points at the
first line of the file, where a comment begins, and names neither the struct nor the number
64. In a file of 3,900 lines that had never been compiled, finding it meant guessing what
"aggregate layout field capacity" could be about and counting members. A message with the
struct's name, its line and "more than 64 members" would have made it a minute. It is also
one more place where the two backends do not accept the same language (as F15 and F17).

## F28. A thin math library, and two backends that round differently

```c
int main(int argc, char **argv) {
    double x = argc > 5 ? 0.0 : 0.7;
    printf("%.17g\n", cos(x));        /* then tan, asin, pow(x, 2.5), cbrt, atan2, fmod, hypot, sinf ... */
    return 0;
}
```

One function at a time, cx 0.5.152, Linux x86_64 (glibc 2.39 beside them):

| | cx default | cx `--via-tape` | glibc |
| --- | --- | --- | --- |
| `cbrt`, `atan2`, `fmod`, `hypot` | refused: `CXM-implicit-function-declaration` | there | there |
| `sqrtf` | refused | there | there |
| `powf`, `cbrtf`, `sinf`, `cosf`, `atan2f`, `roundf`, `floorf`, `fmodf` | refused | refused | there |
| `cos(0.7)` | 0.7648421872844885 | 0.76484218728448838 | 0.7648421872844885 |
| `tan(0.7)` | 0.8422883804630793 | 0.84228838046307941 | 0.84228838046307941 |
| `asin(0.7)` | 0.77539749661075297 | 0.77539749661075308 | 0.77539749661075297 |
| `pow(0.7, 2.5)` | 0.40996341300169697 | 0.40996341300169692 | 0.40996341300169697 |
| `exp(0.7)`, `log(0.7)` | same as glibc | same as glibc | |

Three things in one table. A colour conversion needs a cube root and an angle from two
coordinates, and the default backend has neither (F17 was the first sign of this: `ldexp`
and `sqrtf`). No function takes a `float`, which is what a port of Rust code with `f32`
asks for on every line: `(float)cos((double)x)` is not `cosf(x)` in the last bit often
enough to matter (1 in 80 for the C library compared here), so the cast is no way around
when bytes must match. And where both backends have a function, the same source prints
different digits depending on the backend it was built with: each is within one unit in
the last place, neither is always the nearest double, and they miss in different places.

The colour part could not live with the third. Its check compares printed floats with
Bun's, and a result that moves with the backend, and perhaps with the target, cannot be
stored in a file. `bun/color.cx` therefore has its own logarithm, exponential, power, cube
root, sine, cosine and arc tangent, written with `+ - * /` and `sqrt` only, computed in
double and rounded once to float: about 300 lines, the same bits on both backends and both
compiler versions for 820,000 colours, and slow (the table in the part's section above). A
math library in base or std that is the same code on both backends, correctly rounded at
least for `float`, would remove those 300 lines and the next port's too; printing a
`float` with the fewest digits that read back (`tx_dtoa_shortest` does it for `double`
only) would remove 250 more.

What it showed about upstream belongs here as well, since it decides what "the same as
Bun" can mean: Bun takes `powf`, `sinf`, `cosf` and `atan2f` from the C library of the
machine it runs on (its Linux binary imports them from glibc) and brings its own cube
root. So `Bun.color("oklch(0.5 0.2 30)", "hsl")` may end in different digits on another
system, and Bun's own test says so beside one case: "It goes through cbrt, so the last f32
digit varies by platform; compare numerically." The port's answers do not depend on the
machine.


## F29. A float costs four times a double

```c
/* apps/cxbun/bench/floatops.cx: 100,000,000 steps */
float ft = 0.0f;  double dt = 0.0;
for (i = 0; i < n; i = i + 1) ft = ft * 0.5f + 1.0f;     /* F */
for (i = 0; i < n; i = i + 1) dt = dt * 0.5 + 1.0;       /* D */
```

| 100 million steps, cx 0.5.152, Linux x86_64 | cx default | cx `--via-tape` | `gcc -O0` | `gcc -O2` |
| --- | --- | --- | --- | --- |
| `float`, in the loop (F) | 1.99 s | 0.52 s | 0.43 s | 0.23 s |
| `double`, in the loop (D) | 0.49 s | 0.50 s | 0.43 s | 0.23 s |
| `float`, through a function `float f(float, float)` (f) | 2.49 s | 0.54 s | 0.51 s | 0.23 s |
| `double`, through a function (d) | 0.55 s | 0.55 s | 0.53 s | 0.24 s |
| `long`, through a function (l) | 0.30 s | 0.48 s | 0.23 s | 0.10 s |

    cx build apps/cxbun/bench/floatops.cx -o b && time ./b F     # or D, f, d, l

The code the default backend makes for `return a * 0.5f + 1.0f;` shows why. It keeps every
`float` as a double in a general register between operations. For the multiplication it
moves both operands to vector registers, converts each from double to float (`cvtsd2ss`),
multiplies as float (`mulss`), converts the product back to double (`cvtss2sd`) and moves it
to a general register; the addition does the same again; the return converts once more, and
the argument was converted on the way in. Two operations, nine conversions, and the two
constants are stored as doubles and converted each time they are used.

The values are right: a float goes to double and back without change, the operation itself
is done in float, and 240,000 colours through 4,800 lines of such code gave the bytes of
the gcc build. It is only slow, four times `double` on the same backend and four times Tape.
A port from Rust meets it wherever the source says `f32`, which in Bun is all of CSS.

cc's answer (company-dev-hub issue 9): received and passed on as a speed item with no
version named; cc advises against work on it in the default backend while the switch of
the default to Tape is ahead.
On F28 cc's direction is one implementation of `math.h` in the runtime, shared by both
backends; no version is named for that either.

## F30. 256 struct types in a program, and no more

cc's answer (12-24): not staying. The fixed table of struct types in the default x86_64
backend becomes a growing one in v0.5.155, and the refusal will name the limit. After the
thirty-fourth part cxbun had room for three more struct types on that backend, after the
thirty-fifth for one. The thirty-sixth moved six look-alike types onto two shared ones and
added two of its own: room for three. The thirty-seventh keeps its values in the struct
of the thirty-sixth and added one type: room for two. The forty-second added no struct
and declared the port's first function pointer: room for one. A function pointer type
needs a place in the same table, and the refusal has another name:

```c
typedef struct { int a; } t1;
/* ... 256 of them in all ... */
typedef struct { int a; } t256;
static int (*fp)(void *, char **);
int main(void) { return 0; }
```

    cx build t.cx -o t                  # cx:1: CXM-fnptr-decl signature capacity
    cx build --via-tape t.cx -o t       # builds
    cx build -b lnx/arm64 t.cx -o t     # builds

With 255 struct types the same file builds, and so does one with 255 and two function
pointers of different types (cx 0.5.150 and 0.5.152). cc's answer (12-24): fixed in
v0.5.155 together with the struct types, with messages that name the file, the type and
the limit.

```c
typedef struct { int a; } t0;
typedef struct { int a; } t1;
/* ... 257 of them in all ... */
typedef struct { int a; } t256;
int main(void) { return 0; }
```

    cx build t.cx -o t                  # cx:1: CXM-aggregate-layout type-capacity
                                        # cx: CXM-legacy-reject target=lnx/x86_64
    cx build --via-tape t.cx -o t       # builds
    cx build -b lnx/arm64 t.cx -o t     # builds

| cx 0.5.152 | default, x86_64 (Linux, macOS, Windows) | default, arm64 | `--via-tape` |
| --- | --- | --- | --- |
| 256 struct types | builds | builds | builds |
| 257 struct types | refused | builds | builds (3,000 too) |

The default backend for x86_64 refuses a program whose struct types pass 256. Whether a
type is used, how many members it has (20 each made no difference) and which module it
comes from do not matter; the types of every std module the program uses count as well.
The message names neither a file nor a type, and its line is always 1. Other typedefs
shift the number in a way I could not turn into a rule: 250 struct types with 7 `typedef
int` lines build and with 20 they do not, while 300 `typedef int` lines beside one struct
type build. That part is a guess at most: it looks like a table of fixed size, not a
count.

cxbun reached it with its thirty-third part. Thirty-two parts had 242 struct types of
their own, std's came on top, and the build for Windows, which uses a few more of std's
than the others, had room for three more; the part brought five. Linux and macOS on
x86_64 had room for a few beyond that, so the check passed there and only the cross-build
said no. What I did: three types that had the same members as another one became another
name for it (`#define cb_line bsv_str`; a `typedef` of the other type did not reliably
free the place). That left room for one. Ten modules each had their own growing byte
buffer with the same four members; they now share one type, `bun_bytes` in
`bun/bytes.cx`, a module with nothing from upstream in it that exists only for this
limit. An exported function may not name its type through a macro, so the modules use
the shared name itself. Room on Windows x86_64 now: ten struct types.

A C compiler's limits are allowed to exist (C99 5.2.4.1 asks for 1,023 members and 127
nesting levels, and says nothing of the number of types), but 256 is small for a program
of 50,000 lines, and a program meets it without warning on the day one more module is
added. Together with F27 (64 members in a struct) it is the second fixed table of the
x86_64 default backend that this port has filled. Tape has neither.

## F31. Modules may not use each other

cc's answer (12-24): it stays as it is for now, and a second concrete case would reopen
the question.

Bun's CSS code is one crate, and its files call each other freely: the condition of an
`@container` (`rules/container.rs`, read by `media_query.rs`) holds declarations, which
`properties/` reads, and the rules that hold those declarations hold conditions. C does
the same across files with a prototype. cx has neither way:

```c
/* a.cx */
#pragma cx module a
#pragma cx use b
int a_f(int n) { return n <= 0 ? 0 : b_f(n - 1) + 1; }

/* b.cx */
#pragma cx module b
#pragma cx use a
int b_f(int n) { return n <= 0 ? 0 : a_f(n - 1) + 2; }
```

    cx run main.cx                      # cx: module cycle: a -> b -> a

and with `int b_f(int n);` in `a.cx` in place of the `use`:

    cx run main.cx                      # cx: a.cx:2: module a declares b_f but does not define it
                                        #     (a module exports its own definitions)

Both backends, cx 0.5.150 and 0.5.152, and both messages say plainly what is wrong.
What is left is to put both sides into one module, or to hand the lower module a
function pointer at run time. cxbun's rule module is 3,700 lines and its media-query
module 1,000, so the port took the pointer: `cmq_ctx` carries
`int (*style_decl)(void *env, char **min, long *min_n, char **pretty, long *pretty_n)`,
set once when a sheet is opened. The cost is small and real: the sheet travels as
`void *`, the call cannot be inlined, and the declaration comes back as two texts
because the lower module cannot name the type of a declaration. A rule that modules
form a tree is a fair rule; a way to declare "this function is defined in a module
that uses me" would keep it and remove the pointer.

## F32. Tape takes about 8,192 data records and 65 terms in an `&&` chain

`apps/cxbun/tests/check-cxbun.cx` is one file of 10,500 lines and about a megabyte, most
of it string literals: the 2,300 cases with the text Bun wrote for each. The default
backend builds and runs it. Through Tape, with the cases of parts 54 and 55, it is
refused:

    $ cx build --via-tape apps/cxbun/tests/check-cxbun.cx -o check
    REFUSE x64-lower: line 450203: .str: invalid data record or data limit
    cx: CXM-tape-unsupported lowerer rejected tape for target=lnx/x86_64
    REFUSE a64-lower: line 449198: .str: invalid data record or data limit     (-b lnx/arm64)

Seen with cx 0.5.150, 0.5.152, 0.5.154 and 0.5.155. A generated program shows what the
limit counts: N different string literals of 8 bytes, 200 a function, each passed to
`strlen`.

| N | `--via-tape` (cx 0.5.155) | default backend |
| --- | --- | --- |
| 8,170 | builds and runs | builds |
| 8,171 | refused, the record that does not fit is a `.bss` of the runtime | builds |
| 8,175 to 60,000 | refused at a `.str` | builds |

- It is the number of data records and not their size: 2,500 literals of 400 bytes, a
  megabyte of string data, build. 8,170 of the program's own and what the runtime
  brings come to about 8,192, which looks like a fixed table. The check has 8,319
  different literals.
- Branches are not it: 40,000 `if (a && b)` build through Tape, in one function or 200.
- The message names a line of the Tape text, which the user never sees, and neither
  the limit nor the count. F30 was the same kind of wall on the other backend (256
  struct types): a fixed table, met by a large program, reported without a number.
- The check one part earlier, with 7,472 different literals, is refused for another
  reason, "REFUSE x64-lower: unresolved branch target L13889": a chain of `&&` that is
  too long. `if (a1 && a2 && ... && a66) ...` is refused through Tape with cx 0.5.155
  and 65 terms build; cc counts the edge one term later and finds `||` chains fine up
  to 600. The check writes its files in chains of `ccb_text_file(...) && ...`, some of
  them longer than that. Splitting a chain, or nesting it to the right as
  `a && (b && (c && ...))`, goes around it.
- cc confirmed both (company-dev-hub #9, comment 8086186901) and plans the fixes for
  v0.5.157. Until then the ways around are fewer different literals or the default
  backend.

It went unseen at least since part 53, because the pre-push script looked for lines with
"FAIL" and a refused build prints none. So this check runs on the default backend only
for now. cxbun itself built with `--via-tape` is still compared by hand each part: for
part 55 it passes the same 1,059 of Bun's CSS tests and writes the same bytes as the
default build on 30,000 random sheets.

## F33. 4,095 string pointers in arrays on arm64, and no more

`apps/cxbun/tools/gen-css-cases.cx` makes random style sheets from lists of pieces, each
list a `static const char *const names[] = { "a", "b", ... }` inside the function that
uses it. With the lists of parts 54 and 55 the default backend for arm64 refused the
file, at a list that part 53 had added and that had built until then:

    $ cx build -b lnx/arm64 apps/cxbun/tools/gen-css-cases.cx -o gen
    cx: arm64 reject at merged:3965 near '"::after", ":-webkit-foo", ":-moz-foo", "::-webk'
    cx: CXM-legacy-reject target=lnx/arm64

A generated program shows the limit: one function with one such array of N strings.

| N | default, lnx/arm64 and osx/arm64 | default, lnx/x86_64 | `--via-tape`, lnx/arm64 |
| --- | --- | --- | --- |
| 4,095 | builds | builds | builds |
| 4,096 | refused | builds | builds |
| 2 arrays of 2,048 | refused | builds | builds |

- The count is over the whole program, not one array: 200 arrays of 20 are refused
  where 100 of 20 build. 5,000 different string literals passed to a function build, so
  it is the pointers in initialised data that are counted, 4,096 of them, which looks
  like a fixed table. Seen with cx 0.5.152 and 0.5.155.
- The message points into the merged source at the place where the table ran over,
  which is some list that is not at fault, and names neither the limit nor the count.
  Removing that list would only move the message to the next one.
- It reached CI and not the desk: the pre-push script cross-built cxbun for the six
  targets but not its tools, and the generator is built by the check on each target.
  The script builds the tools for arm64 now.
- Way around it, taken here: the lists of the newest modes are one string each, the
  items parted by line ends, with two small functions to count the items and to add one
  (`gs_pkn`, `gs_pk`). The generator writes the same bytes as before for every mode and
  seed tried, so the stored case files stand. Lists of new modes should be written
  this way until the limit is gone.
- Part 58 met it a second time, and the count turned out wider than pointers: a
  `static const char z[] = "text";` is one item of the same table. A generated
  program with one array of 4,000 string pointers and 95 such char arrays builds for
  lnx/arm64, with 96 it is refused (cx 0.5.152 and 0.5.156). So a packed list costs
  one item where the array it replaces cost one for each string, and the generator
  stood 14 char arrays below the limit: the 14 lists of the new mode, all packed, were
  refused, and plain string literals passed to functions were not the cause (300 more
  of them build). The lists of one older mode (152 strings in 14 arrays) are packed
  now too, which gives room again; every mode writes the same bytes as before.
- With F30 (256 struct types, x86_64 default) and F32 (8,192 data records and 65 `&&`
  terms, Tape) this is the third fixed table a growing cxbun has run into, each on one
  backend only and each reported without its number. A program that fits one backend
  and not another is the cost; one shared set of limits, with messages that say
  "limit N, have M", would remove most of it.

## F34. The check file is refused for arm64, and the message does not say why

With the cases of part 56, `apps/cxbun/tests/check-cxbun.cx` (about 1 MB, 11,600
lines) stopped building for lnx/arm64 on the default backend:

    $ cx build -b lnx/arm64 apps/cxbun/tests/check-cxbun.cx -o check
    cx: arm64 rt reject i=0 name=strstr head='char *strstr(const char ' near='char *strstr(const char *h, const char *n) {   i' len=290788 nfuncs=724 slen=533244
    cx: CXM-legacy-reject target=lnx/arm64

- The copy on main with the cases up to part 55 builds; 540 lines of cases more and it
  does not. x86_64 builds both. The message names the first function of the runtime
  (`strstr`), so the program itself was taken and there was no room left for what is
  added after it.
- Which limit it is I could not find. It is not the bytes of string data (a generated
  program with 1,000 strings of 1,000 bytes builds) and not the number of string
  literals (12,000 short ones build; at 16,384 calls with a literal a different refusal
  appears, "arm64 reject at merged:16387"). `slen=533244` is a little over 512 KiB,
  which may be the number that counts.
- Cross-building for win/arm64 from Linux refuses even the copy on main ("arm64
  Windows runtime rejected near 'static long strtol(..."), while the win/arm64 job of
  CI, which builds on the machine itself, has built and run it.
- It reached CI and not the desk for the same reason as F33: the pre-push script did
  not build the check files for arm64. It does now.
- Tape refuses the same file (F32), so neither backend builds it for arm64. Way around
  it, taken here: the cases from part 56 on are in a second check file,
  `tests/check-cxbun-css2.cx`, with copies of four small helper functions, and new
  groups go there. The first file is left to stay under what it is today.
- Retested with the public cx 0.5.156: the file of 1,046,787 bytes (part 56's cases
  in it) is still refused for lnx/arm64 and win/arm64 and builds for osx/arm64; the
  file after the split, 1,000,192 bytes, builds for lnx/arm64. So on lnx/arm64 the
  limit lies between those two sizes of this source.
- For cc: a refusal that names the table and its limit (as planned for F30, F32 and
  F33) would have made this a two-minute matter. This is the fourth fixed limit of one
  backend that cxbun has met.

The same push changes how the CSS cases of the first file run: on win/arm64 the 1,830
cases, each a start of cxbun, took more than the 80 s the check gives them (1,617 had
passed at the deadline in the run on main). The check now runs
the groups before `@font-face` and the groups from it on as two processes at the same
time and reads both outputs; no case was dropped and no limit raised.

## Part 61: the tar reader

- All 119,136 answers upstream records for its 2,482 archives came out the same.
- F30 decided the shape of this part before its size did. cxbun.cx, as committed, has room
  for about 11 more struct types on lnx/x86_64 (cx 0.5.150) and for 1 on win/x86_64 (0.5.152
  and 0.5.156). The inflate package alone brings 3, the reader 6. So the reader is a program
  of its own, `cxtar.cx`. A port of this size cannot stay one program on Windows x86_64
  until the limit goes (planned for v0.5.158).
- A second limit of the same backend, members of one struct (F27), made the reader's state
  nest its pax, entry and size fields in structs of their own.
- Copying a struct member that is itself a struct into a local variable
  (`btr_buf raw = r->en.path;`) was refused on x86_64 with "x86_64 codegen error"; a pointer
  and a length in locals did it instead.
- `pkgs/archive/tar.cx` reads and writes plain ustar. It does not read pax, GNU long names
  or sparse files, which is most of what this reader is, so it was not used.
- Replaying the 45,744 stored answers: cx 2.29 s, `--via-tape` 2.34 s, gcc -O0 1.40 s, -O2
  0.59 s (1.6 and 3.9 times).
- F30 counted (asked by cc), on the source of part 60, by adding empty struct types until
  the build is refused. Room left, `typedef struct` / tag only: lnx/x86_64 10 / 21 (cx
  0.5.150), win/x86_64 1 / 3, lnx/arm64 265 / 267, win/arm64 263 / 263 (0.5.156). On arm64
  there are two tables of 512, typedef names (any typedef counts; about 247 used) and
  records (about 245 used). The typedef one says so (`CXM-typedef-capacity`); the record
  one answers "arm64 rt reject i=2 name=getenv", which names something else.
- What the parts added, counted as struct and union definitions in cxbun's own files (238 in
  all): a part that opened a new area added 6 to 27 (YAML 23, diff 24 and 27, XML 16); the
  CSS parts added 0 to 10, and parts 39 to 60 added none, because by then each was shaped
  to add none. At about 10 a new area, arm64 has room for some 25 more areas.

## Part 62: the tar writer

- The 425 writer cases that can be compared (of 656) came out byte for byte at the first
  build that compiled; 413 of them are stored.
- `strtoll` is not declared by the headers cx supplies ("CXM-implicit-function-declaration");
  the port reads 64-bit numbers with a loop of its own, because `long` is 32 bits on Windows.

## F36. `fgets` calls `fgetc` for every byte

The `fgets` of `stdio.h` is a loop of `fgetc`, and each `fgetc` looks the stream up and calls
`fread` for one byte (the reads themselves are buffered). Reading lines of a 53 MB file takes
0.555 s of CPU with cx.com 0.5.150 and 0.017 s with `gcc -O2`, about 33 times as long, and 147
instructions a byte with 0.5.150 and 0.5.156 alike. It was half of the time of `cxansi vectors`
until that program read its file whole.

```c
#include <stdio.h>
int main(int argc, char **argv) {
    static char line[262144];
    FILE *f = fopen(argv[1], "rb");
    long n = 0;
    while (fgets(line, sizeof line, f)) n = n + 1;
    printf("%ld\n", n);
    return 0;
}
```

A `fgets` that takes what is buffered up to the next newline in one step would remove it.

## Part 63: terminal strings

`bun/ansi.cx` (stripANSI, stringWidth, wrapAnsi, sliceAnsi). No new struct type, and nothing
refused by either backend or any target. Upstream takes runs of printable ASCII with vector
instructions; the port looks at them one unit at a time. Two things the comparison with Bun
caught while porting `wrapAnsi`: upstream has two tests of "starts an escape sequence", one with
the lone C1 string terminator (0x9c) and one without, and using the wrong one loops for ever.

## Part 64: the zip reader

`bun/zipread.cx` and `bun/zipend.cx`, 1,900 lines. No new finding that the floor compiler still
has. cx.com 0.5.150 refused a conditional whose value is a struct reached through a pointer
(`p->name.n ? p->name : other`) on x86_64; 0.5.152 and later take it.

`textx/inflate` did not tell how many input bytes a stream took, which the reader needs to see
data behind the end of a stream; `zl_inflate_used` was added. It also says only that a stream is
damaged, not how, so those messages differ from zlib's.

Replaying 32,080 lines (20 times the vectors, 35 MB): cx 1.49 s, `--via-tape` 1.19 s, gcc -O0
0.88 s, -O2 0.48 s (1.7 and 3.1 times).

The writer half (what `ZipBuffer.toBufferSync` gives for an archive that was read) went in with no
new compiler finding: 1,594 of the 1,604 stored zip files written as Bun 1.5.0 writes them, 11 not
ported, none different, and the first build was accepted by 0.5.150.

## Part 66: the path rules of Bun.Archive for zip files

No new finding. 0.5.150 refuses a struct reached through an element of an array that is itself a
struct member (`bytes b = a.places[i].name;` and `place whole = a.places[i];`, "x86_64 codegen
error"); 0.5.152 and 0.5.156 build both, so the port takes a pointer to the element first. All
939 recorded zip files and about 40,000 damaged ones give what Bun 1.5.0 gives, apart from what
is marked not ported.

## F38. An enumeration constant declared twice is accepted, and the last value wins

```c
#include <stdio.h>
enum { A, B };          /* B is 1 */
enum { C, B };          /* gcc: error: redeclaration of enumerator 'B' */
int main(void) { printf("%d\n", B); return 0; }
```

0.5.152 and 0.5.156 build this on the default backend, with `--via-tape` and under `run --check`,
and print `1`; no message. In the port a node kind and a printing level had both been named
`BJE_YIELD`: every `yield` node was made with the level's number and printed as another kind of
node. The first sign was wrong output, not a diagnostic. A redeclaration should be refused.

## F39. The default back end accepts a name before its `enum` declares it

```c
#include <stdio.h>
static int f(void) { return LATER; }
enum { ZERO, LATER };
int main(void) { printf("%d\n", f()); return 0; }
```

cx 0.5.152 and 0.5.156: the default back end builds it and prints 1; `--via-tape` and `--check` refuse it
(`CXM-tape-unknown-symbol: LATER`), as gcc does. The value is right, but a program written this way runs until
somebody builds it another way. Found while writing the transpiler; the code was wrong and was corrected.

## F40. The default back end lets a `void` call be used as a value

```c
#include <stdio.h>
static void g(void) {}
static long f(void) { return g(); }
int main(void) { printf("%ld\n", f()); return 0; }
```

cx 0.5.152 and 0.5.156: the default back end builds it and prints 0; `--via-tape` and `--check` refuse it, and
gcc says "void value not ignored as it ought to be". The refusal under `--via-tape` names no file or line, only
"Tape parser stopped near". Found in the transpiler, where the line was wrong and was corrected.


## F41. `strtod` on short integers is about 60 times slower than gcc's

```c
int main(void) {
    static const char *const in[] = { "1", "42", "122", "999", "0", "7", "10", "654" };
    double sum = 0;
    long i;
    for (i = 0; i < 1000000; i = i + 1) sum = sum + strtod(in[i & 7], 0);
    printf("%.0f\n", sum);
    return 0;
}
```

cx 0.5.157, x86_64 Linux: 1.10 s; gcc -O2: 0.018 s. In the transpiler, which calls it once for each number
literal, it is 6.7% of all instructions of the cx build.
