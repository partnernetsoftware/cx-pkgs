# Instruction units: where machine code lives in cx-pkgs

Some work is far faster with CPU instructions that C cannot spell: AES rounds, SHA rounds, carry-less
multiply, wide compares. cx has no inline assembly and no assembler input. This page is the one way
such instructions enter the registry, and the rules that keep them from costing portability or safety.

## The shape

A module that wants CPU instructions keeps three things:

| File | What it is |
|---|---|
| `pkgs/<pkg>/<module>.cx` | The module. Its portable code is the definition of every function, on all six targets. |
| `pkgs/<pkg>/<module>_x86_64.c`, `<module>_arm64.c` | Instruction units: one C file for each CPU, holding the machine code and a static C wrapper for each routine. |
| `pkgs/<pkg>/check-*.cx` | A check that runs the unit and the portable code on the same input and compares. |

The module reads its units with one `#include "<module>_<arch>.c"` line each, asks `cpu.feat` what the
running CPU has, and offers the work to the unit:

```c
#pragma cx module sha256
#pragma cx use cpu.feat
#include "sha256_x86_64.c"

static void cs_blocks(unsigned hv[8], const unsigned char *b, long nb) {
    if (cs_sha256_x86(cf_mask(), hv, b, nb, cs_k)) return;   /* done with CPU instructions */
    for (; nb > 0; nb--) { cs_block(hv, b); b += 64; }        /* the definition */
}
```

`.cx` files hold no machine code and no `#if` for it. The unit answers on every target: on its own CPU
its wrapper tests the feature bits and runs the code, and its `#else` branch is a stub that returns 0.

## Rules for a unit

1. **Listed.** One row in `facts/instruction-units.tsv`: unit, owner module (its portable code is the
   twin), arch, the `cpu.feat` bits the unit needs, check. A unit in the registry without a row fails the gate.
2. **One reader.** Only the owner includes it, and the owner includes nothing else.
3. **No symbols.** Everything at file scope is `static`: text-section arrays, wrappers, enums, typedefs.
   No `#include`, no `#define`.
4. **Run-time choice.** The wrapper takes `cf_mask()` and returns 0 when a needed bit is missing.
   Nothing may depend on the machine that builds the program.
   **The wrapper checks what the routine trusts.** Bounds checks and `--check` do not see inside the
   routine, so any value it uses as a count or an offset (a round count, a length) is validated in C
   first; on a bad value the wrapper returns 0 and the portable code decides, as it did before.
5. **The routine is a leaf that never moves the stack pointer.** Position independent, no call, no
   system call, no push or pop, no indirect jump, no data inside the code (pass tables by pointer), every
   branch inside its own array. The return address stays at the top of the stack for the whole routine,
   so a stack walk at any instruction is right without unwind data (Windows has none for these bytes).
   It touches only the bytes its comment promises: exact extents, no reading past the end of a buffer to
   fill a vector, no writing outside the output.
6. **One entry for both x86_64 conventions, registers kept in a frame.** The wrapper fills a local struct
   (the frame): the routine's arguments at offsets 0 to 32, a Windows flag at 40, then room for `rbx`,
   `rdi`, `rsi` (48 to 64) and `xmm6`-`xmm15` (80 to 239). It passes the frame as the first argument on
   Windows and as the fourth elsewhere, so it arrives in `rcx` on both. The routine keeps `rbx`, `rdi`,
   `rsi` and, when the flag is set and it uses them, `xmm6`-`xmm15` in the frame and puts them back
   before `ret`. It never uses `rbp` or `r12`-`r15`. Between entry and return those registers hold the
   routine's values, so a fault inside a routine ends the program; it cannot be caught and resumed.
   The routines are leaves for stack walking only: they change those registers without unwind data, so
   no caller may wrap a unit call in a handler that resumes after a fault (structured exception handling
   on Windows, a jump out of a signal handler).
   `pkgs/crypto/check-hw-fault.cx` provokes such a fault and checks that the program ends at once.
7. **Source beside the bytes, spelled one way.** Each line of the array carries its instruction as a
   comment; that listing is the source of the routine, and review reads it. The array is declared with
   exactly `__attribute__((section(".text"))) static const unsigned char` (or `unsigned int` on arm64):
   cx v0.5.150 picks the convention of a pointer call from that text, and another spelling gets wrong
   arguments without any message.
8. **Constant time where secrets pass.** No branch and no memory address may depend on key or data.
9. **Twin check.** The listed check runs each routine and the portable code on the same inputs
   (`cf_limit(0)` forces the portable code): every short length, several alignments, buffers that
   begin and end at the edge of inaccessible pages (reads and writes, low edge and high edge), and
   outputs with marked bytes on both sides that must come back untouched. It runs on the six targets and
   prints the feature mask, so a log shows whether the unit ran or the machine lacked the instructions.
   `pkgs/crypto/check-hw-env.cx` does the comparison the way a user can: it runs one program twice, as
   the machine is and with `CX_CPU_FEAT=0` in the environment, and the two outputs must be equal byte
   for byte. `CX_CPU_FEAT` (a hexadecimal mask, read by `cpu.feat`) switches instruction paths off for
   a whole program without rebuilding it.
10. **The module says which code ran, where it matters.** Where the portable code is not constant time
   and the unit is, the module exports an indicator (`cs_aes_hw()`, `cs_gcm_hw()`), so a caller can
   refuse to handle secrets on the portable path. The module's header states whether its portable code
   is constant time; `crypto.aes` (table-based) and `crypto.gcm` are not.

`tools/check-instruction-units.cx` holds rules 1 to 3, the listing side of rules 5 to 7 (forbidden
instructions and registers, branch targets, the one spelling) and the presence of the check.
`tools/check-unit-listings.cx` holds that the listing is the bytes: it decodes every array line with the
tree's own decoders (`pkgs/asm`) at the line's offset and fails unless the line is exactly one
instruction (one word on arm64) and the decoded text equals the comment. An encoding the decoder does
not know fails. So write one instruction to a line, in GNU objdump `-M intel` spelling for x86_64 and
llvm-objdump spelling for arm64, with branch targets as offsets into the array; `cxdis --raw` prints
that spelling.
A unit reaches a program through `#include`, so the build and run caches follow its bytes: changing
one byte of a unit changes the next `cx run` (checked on both backends).
`tools/check-purity.cx` allows only these file names; `tools/check-no-include.cx` allows an owner exactly
as many `#include` lines as it has listed units.

## Where units run today (cx v0.5.150)

| Target | Default backend | `--via-tape` |
|---|---|---|
| lnx/x86_64 | runs | left out: Tape refuses a program that has both text-section data and a signal handler |
| osx/x86_64, win/x86_64 | runs | runs |
| lnx/arm64, win/arm64 | not possible: the array is placed in a data section | lnx: same refusal as above |
| osx/arm64 | not verified | not verified |

Where a unit is left out, its stub answers 0 and the portable code runs; `cpu.feat` reports 0 on Linux
x86_64 under Tape for the same reason. The arm64 units for SHA-256 and CRC-32 are written and pass under
emulation; they come in when cx places text-section data in the text section on arm64.

## Units in the registry

| Module | Unit | Instructions |
|---|---|---|
| `cpu.feat` | `feat_x86_64.c` | CPUID, XGETBV |
| `crypto.sha256` | `sha256_x86_64.c` | SHA-NI |
| `crypto.aes` | `aes_x86_64.c` | AES-NI (blocks, inverse, GCM counter mode) |
| `crypto.gcm` | `gcm_x86_64.c` | PCLMULQDQ (GHASH) |
| `crypto.crc32` | `crc32_x86_64.c` | PCLMULQDQ (folding) |
