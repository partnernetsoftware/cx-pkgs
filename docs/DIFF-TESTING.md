# Differential testing of cx against real programs

Status: written 2026-12-20 (thread "Find root causes of cx miscompiles"). Current-state document:
edit in place.

## What happened

The acctbook app crashed in SQLite built by `cx build --via-tape` (cx 0.5.141, then 0.5.143)
while gcc and Bun's SQLite were fine. It looked like one more miscompile. It was not: the Tape
bounds check trapped, through a silent null dereference, on the C89 trailing-array idiom
(`T a[1]` that the program over-allocates). The code was correct C of the kind real programs use.

## Root causes (why single-case fixes do not end this)

| Id | Cause | Evidence |
|---|---|---|
| D1 | The checks that decide "this access is out of bounds" were validated by hand-written cases, not against an oracle over the idioms real C uses (trailing and flexible arrays, `container_of`, unions, pointer-to-struct tails). A safety check that is wrong is a miscompile that fires only on correct programs. | progfuzz found it from random SQL, 3181 seeds in; unit tests of cx never did |
| D2 | A trap ends in a bare SIGSEGV (`xor eax,eax; mov rax,[rax]`) with no message, no function, no reason, and the frame has no symbol. Every report starts with a gdb session. | gdb showed an unsymbolized frame and a null load; the cause took a disassembly of the call site |
| D3 | No test runs a big real program on generated inputs, so states such as a depth-3 b-tree (about 250000 rows) are never reached by any test. The existing generator `tools/gen-cprog.cx` makes small UB-free programs; it cannot reach library-sized code paths. | the crash needs more than 251000 inserted rows |
| D4 | Failures name a commit range, not a layer: Tape front end, lowerer, runtime, or check. Here the same binary on arm64 failed at the same row count, and `--no-bounds-check` made both pass, which names the check in one step. | the layer was found by two builds, not by reading code |
| D5 | Refusals and traps share a bare `CXM-tape-unsupported` or a signal: `strcat` in a program with a static buffer is rejected by the lowerer with no reason. | `char b[10]; strcat(s, b)` under `--via-tape` |
| D6 | Layout-dependent bugs are rare by size or count, so a fixed test set passes by luck: the 0.5.144 Windows Tape PE emitters laid sections out before the entry jump added one unwind entry, and `.data` moved by 4 KiB for about 1 function count in 341. Only a sweep over many consecutive sizes finds it. | cc #9 7891991773; `progfuzz --gen layout` + `check-layout-sweep.cx` sweep 800 function counts natively |

## What is built

`apps/progfuzz` (cx, in this repository): case generator (random SQL: joins, views, UNION,
GROUP BY, indexes), a differential runner against a reference binary, and `reduce` (ddmin over
statements) that turns a finding into a minimal red case. Recipe and numbers in
`apps/progfuzz/README.md`. The reference compiler is only a CI-time oracle; nothing of it ships.

Rules this adds:

1. Every `trap` the compiler or runtime can raise prints a named reason (check, function,
   address range) before it dies. A bare signal from a check is a defect (asked of cc).
2. A safety check lands only with a family of oracle cases over the idioms above, run against
   gcc (T2 of AGENTS.md in cx), and with the check's false-positive rate measured on SQLite and
   the moltbaby corpus.
3. A real-program fuzz run (progfuzz against SQLite) is part of the nightly set; a finding
   becomes a red test on the cc mailbox with the reduced case.

## Measured with the C idiom generator (cx 0.5.144)

Tape: 134 of 151 accepted cases crash, all by the bounds check, none once it is off. Default
backend: 0 wrong values, 3 named refusals of valid C (pointer-to-array cast, `[0]` tail, `(&a[0])[i]`
as an lvalue). `progfuzz locate` names the layer per case. A nightly job runs this (see
`apps/progfuzz/README.md`).

## Open

- More program/generator pairs: further real C corpora (needs a decision on fetching third-party
  sources; Lua, cJSON and miniz were not used), then Csmith or YARPGen as external oracles in CI.
  `tools/gen-cprog.cx` (cx repo) swept 12000 seeds on both backends with no difference.
- Function-level bisection (compile selected functions with the reference compiler, the rest
  with cx) needs object output from one side; cx refuses `-c`. Until then, localisation is by
  build flags (`--no-bounds-check`, backend, target).
- Tape is 7x slower than gcc -O1 on a heavy SQLite query (one seed: 49 s against 7 s).
