# zword

`zword` is a read-only ELF64 (little-endian) structure viewer, a from-scratch cx
port of the inspection slice of [sai2fast/zword](https://github.com/sai2fast/zword)
(Apache-2.0).  It reads the analyzed file but never executes it and never writes it.
The code is independently written in cx; no upstream Rust source was copied.

## Usage

```sh
zword functions FILE        # ADDR SIZE NAME, ascending by address, lowercase hex
zword bytes FILE ADDR LEN   # raw bytes of a virtual address range as hex
zword calls FILE            # CALLER -> CALLEE for E8 rel32 direct calls
zword disasm FILE NAME|ADDR [LEN]
                            # ADDR  BYTES  MNEMONIC OPERANDS, one line each
zword cfg FILE NAME|ADDR [LEN]
                            # BLOCK start-end then "  -> target" edges
zword decompile FILE NAME|ADDR [LEN]
                            # straight-line pseudo-C skeleton
zword callgraph FILE        # CALLER -> CALLEE edges, sorted and deduplicated
zword sigs FILE             # uint64_t/void NAME(uint64_t a0, ...) per function
zword survey FILE           # decode coverage: funcs/insns/bytes/dotbyte/rate
```

`functions` lists `STT_FUNC` symbols, plus `STT_NOTYPE` symbols that live in an
executable section.  Duplicate `(address, name)` rows across `.symtab` and
`.dynsym` are collapsed.  Addresses are mapped to file offsets through the
`PT_LOAD` program headers, so `bytes` only accepts ranges covered by a
file-backed loadable segment.  `ADDR` and `LEN` accept a `0x` prefix, a bare
value containing `a`-`f`, or decimal digits.

`disasm` decodes a bounded x86-64 subset: REX/operand/address/segment prefixes,
`mov`/`movzx`/`movsx`/`movsxd`, `lea`, `push`/`pop`, `add`/`sub`/`and`/`or`/`xor`/
`cmp`/`test`, `inc`/`dec`, `shl`/`shr`/`sar`, `jmp`/`jcc` (rel8/rel32), `call`
rel32, `ret`, `leave`, `nop`, `int3`, `ud2`, `endbr64`, accumulator-immediate
`and/or/xor eax,imm32`, `setcc`, `cmovcc`, `bswap`, `xchg eax,reg`, `neg`/`not`,
`movsxd`, `cdqe`/`cwde`/`cqo`/`cdq`, `mov r/m,imm32|imm8` (C7/C6), and SSE
`movups`/`movupd`/`movss`/`movsd`/`movaps`/`movapd` (0F 10/11/28/29),
`movdqa`/`movdqu` (0F 6F/7F), `pxor`/`pand`/`pandn`/`por` (0F 57/54/55/56,
`xorps`/`andps`/`andnps`/`orps` without 66), and `movd`/`movq` (0F 6E/7E).  VEX prefixes C5 (2-byte) and C4 (3-byte, maps
0F/0F38/0F3A) decode `vmovups`/`vmovaps`/`vpxor`/`vpand`/`vpandn`/`vpor` and
`vmovdqa`/`vmovdqu` with xmm/ymm operands; other 0F38/0F3A forms are length-
decoded as `v0f38.NN`/`v0f3a.NN`.  Direct `call`/`jmp`
rel32 targets print as a symbol name when a function symbol starts there and as
`0x...` otherwise.  Any other opcode, or a truncated final instruction, prints
`.byte 0xNN` and advances one byte.  `NAME` selects a symbol and defaults `LEN`
to its size; a numeric `ADDR` requires `LEN` unless a symbol starts exactly
there.

`cfg` splits a function into basic blocks at direct branch targets, after
conditional branches, and after `ret`/direct/indirect jumps, then prints each
block as `BLOCK start-end` (inclusive addresses) followed by its outgoing
`  -> target` edges (a symbol name when a function starts there, else `0x...`).
A conditional branch yields two edges (taken and fallthrough); an indirect jump
terminates the block with no edge.

`decompile` recovers a C-like `void f(void) { ... }` skeleton.  It structures
diamond conditionals (`if`, `if/else`, both branches returning, nested), a
multi-block `while` (head test), and `do`/`while` loops (self-latch or head test
at the latch); multi-latch, irreducible, or indirect-flow shapes keep the
`/* control flow not recovered */` fallback.  Diamond paths are merged: a
register keeps a value only when both paths agree, otherwise it falls back to
the runtime register instead of borrowing one branch's write.  The condition
text comes from the preceding `cmp`/`test` and the conditional branch opcode.
Assignment RHS values are parenthesized by precedence, and 8/16/32-bit writes
are shown with `(uint8_t)`/`(uint16_t)`/`(uint32_t)` casts.  It tracks
symbolic expressions over registers, maps
`rdi`/`rsi`/`rdx`/`rcx`/`r8`/`r9` to `a0..a5` at entry, maps `[rbp-disp]` and
`[rsp+disp]` to locals `v_<abs disp>`, prints `call name(args)` with the written
argument registers, and `ret` as `return rax;`.  `mov`/`movzx`/`movsx`/`movsxd`,
`lea`, arithmetic, shifts, and `inc`/`dec` become assignments; `cmp`/`test`/
`push`/`pop` become comments; unknown bytes print `/* 0xADDR: bytes */` and
`endbr64`/`nop` are skipped.  If the function branches, only the entry block is
printed followed by `/* control flow not recovered */`.

`callgraph` scans every function body for direct `E8` calls and prints
`CALLER -> CALLEE` for targets that start at a function symbol, sorted by caller
then callee and deduplicated; indirect calls are skipped.  `decompile` also
tracks argument pointers: `lea reg, [arg+disp]` records `p_<arg>+disp`, and
`mov` loads/stores through an argument or tracked-pointer base print
`p_<arg>->f_<disp>`; other memory bases keep the raw fallback expression.
Indexed accesses `[base + index*scale]` (scale 1/2/4/8) print `a<arg>[i]` or
`p_a<arg>->arr[i]` with a trailing `/* uintN_t */` element-type comment; an
unresolvable base or index keeps the raw expression.  When a `struct s_aN` is
recovered, a `/* struct s_aN *p_aN; */` local comment is printed too.  `call`
to a known symbol prints the callee's inferred parameter count (its `sigs`
arity), filling an argument the caller did not set with `?`; unknown/indirect
targets keep the caller-side heuristic.  A `jmp [index*scale + table]` indirect
jump preceded by `cmp index,N; ja default` with a readable absolute jump table
(8- or 4-byte entries) is recovered as `switch (index) { case ...: }` with a
`default` arm; a shared case body groups its labels, and a case body that falls
into the next case (once block boundaries are known) prints `/* fallthrough */`.
An unreadable table or a shape that is not a clean switch keeps the
`control flow not recovered` fallback.

`survey` scans every function body with the decoder and prints
`funcs=N insns=N bytes=M dotbyte=K rate=P%` plus the ten most common first bytes
it could not decode, attributed per prefix map: `0F`, `0F38`, `0F3A`, `VEX`,
`prefix-only`, `padding`, `other`.  An undecoded unit swallows a leading
REX/operand prefix together with the opcode.  `decompile` folds `xor r,r` to `r = 0` and `test r,r` into
an `== 0`/`!= 0` condition.

`sigs` infers each function's minimal SysV signature plus a small type lattice:
the argument count is the highest argument register read before it is written;
an argument used as a memory base becomes `struct s_aN *`, a sub-register write
makes it `uint8/16/32_t`, otherwise `uint64_t`, and conflicting evidence falls
back to `uint64_t`.  Struct-pointer argument types propagate across direct call
edges for a few iterations, and call-site argument classes refine callee
parameters: an immediate argument forces `uint64_t`, a `lea`/pointer argument
forces `struct s_aN *`, and a sub-register argument contributes its width.
Register classes reset to `uint64_t` across a branch and after a call (caller-
saved registers are cleared), so typing does not leak across control flow.  The return type is `void` when `rax` is never
written, else the width of the `rax` write (`uint32_t` for an `eax` write).  `decompile` also aggregates
`p_aN->f_off` accesses from the function and its direct callees; when one
argument pointer has at least two consistent field offsets it prints a
recovered layout as a comment before the body, e.g.
`/* struct s_a0 { uint64_t f_8; uint32_t f_16; }; */` (fields sorted by offset;
conflicting widths or a single offset suppress it).

Accepted input: ELF64, two's-complement little-endian.  Anything else (bad
magic, ELF32, big-endian, truncated header, non-regular file) exits 2 with a
message on stderr.  Limits: file 16 MiB, 65536 symbols, 16 MiB output.

## Verification

Build from the repository root and run the shared check with the binary's
absolute path:

```sh
cx -b lnx/x86_64 ports/zword/zword.cx -o /tmp/zword
cx -b lnx/x86_64 ports/zword/tests/check-zword.cx -o /tmp/check-zword
/tmp/check-zword /tmp/zword
```

The check embeds a byte-level minimal ELF64 fixture (one `PT_LOAD`, `.text` with
two function symbols, `.symtab`, `.strtab`, `.shstrtab`) and covers functions
ordering and format, byte ranges, direct calls, missing symbol table, bad magic,
truncation, ELF32 refusal, big-endian refusal, the 16 MiB limit, and a directory
operand.  Disassembly cases cover a prologue sequence, an unknown byte, a
truncated tail, an explicit address range, default `LEN` from the symbol size,
call-target resolution, a bad symbol name, and an oversize request.  Control-flow
cases cover an `fs:[0x28]` segment/SIB-absolute instruction, a plain SIB-absolute
load, a leading `endbr64`, a backward `jcc` loop, a call/ret block, and an
indirect jump.  The alternate drivers `gcc_cx.com` and `clang_cx.com` (with
`CX_ROOT` pointing at a cx checkout) build the same files and reach
`CHECK_ZWORD passed=106 failed=0`.  Decode coverage: on the local
`libc.so.6` (x86-64) `survey` reports `funcs=2550 insns=164908 bytes=622188
dotbyte=13212 rate=8%`, attributed per map as `0F=1695 (12%)`, `VEX=172 (1%)`,
`padding=1280 (9%)`, `other=10065 (76%)`.  The dominant remaining bucket is
`other` (plain opcodes/formats not yet decoded or misaligned data inside
function ranges); VEX is only ~1%.  Array cases cover a byte load, a scaled
4-byte store, and a non-resolvable-index fallback; typed calls cover a
two-argument callee and an indirect target; struct recovery also checks the
typed local comment and the no-shared-layout path.  Signature cases cover a leaf, a three-argument
function, and `void` vs `uint64_t`; struct recovery covers a layout aggregated
from two callees and a no-shared-layout function.  Decompile cases cover a leaf arithmetic
function, a stack local, a two-argument call with return, an unknown-byte
comment, a leading `endbr64` skip, `if` without else, `if/else` with a join,
both branches returning, a nested `if`, a `do`/`while` loop, a multi-block
`while`, the diamond path-merge, a precedence fixture, a width-truncation
fixture, a multi-latch bailout, and the irreducible fallback comment.  Switch cases cover a 4-case table with default, a
shared-target table, 4-byte entries, a remapped table, an unreadable-table
fallback, and a merged-fallthrough table.  The call
graph is checked on a three-node fixture (dedup, self-recursion, skipped
indirect call) and a simple fixture; struct hints cover an `lea`+field load, a
field store, a direct field load, and an untracked-base fallback.

Native matrix registration lives in `tools/ports.tsv` and
`.github/workflows/ports-native.yml`.

## Native matrix

Run 48275453566 at commit a8cbd08 passed on all six targets
(lnx/x86_64, lnx/arm64, osx/x86_64, osx/arm64, win/x86_64, win/arm64):

    PORT_NATIVE target=<target> port=zword commit=a8cbd08 result=PASS
