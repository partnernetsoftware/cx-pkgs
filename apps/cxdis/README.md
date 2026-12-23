# `cxdis`

Disassembler for x86_64 and arm64, written in cx. It reads what cx itself produces (ELF with no
section table, Mach-O, PE) and ordinary objects with sections and symbols.

```
cx apps/cxdis/cxdis.cx -o cxdis
./cxdis [-a x86_64|arm64] [--info] [-s SECTION] [--start ADDR] [--stop ADDR] [--no-bytes] FILE
./cxdis --raw -a x86_64|arm64 [--base ADDR] [--no-bytes] FILE
```

- Without section headers (every cx output) the code region is the executable load segment,
  started at the entry point; it ends where the segment ends, so constant data after the code is
  listed as instructions.
- `--info` prints format, architecture, entry, symbol count and the executable regions.
- x86_64 text is Intel syntax (as `objdump -M intel`), arm64 text is as `llvm-objdump`. Branch and
  literal targets are absolute; a `<symbol+0xN>` note follows when the file has symbols.
- Bytes the decoder does not know print as `(bad)` (x86_64) or `.inst 0x...` (arm64); nothing is
  guessed. EVEX, scalar AdvSIMD and SVE are the known gaps.
- Exit 0 ok, 1 unreadable or unsupported file, 2 usage.

The decoders are the package `asm` (`pkgs/asm`). The assembler is the next step (see
`pkgs/asm/README.md`).

Checked by `tests/check-cxdis.cx` (the program) and `pkgs/asm/check-asm.cx` (the decoders).
