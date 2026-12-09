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
rel32, `ret`, `leave`, `nop`, `int3`, `ud2`, and `endbr64`.  Direct `call`/`jmp`
rel32 targets print as a symbol name when a function symbol starts there and as
`0x...` otherwise.  Any other opcode, or a truncated final instruction, prints
`.byte 0xNN` and advances one byte.  `NAME` selects a symbol and defaults `LEN`
to its size; a numeric `ADDR` requires `LEN` unless a symbol starts exactly
there.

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
call-target resolution, a bad symbol name, and an oversize request.  The
alternate drivers `gcc_cx.com` and `clang_cx.com` (with `CX_ROOT` pointing at a
cx checkout) build the same files and reach
`CHECK_ZWORD passed=20 failed=0`.

Native matrix registration lives in `tools/ports.tsv` and
`.github/workflows/ports-native.yml`.
