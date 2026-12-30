# cxas

Assembler for x86_64 and arm64, built on `pkgs/asm` (`asm.x86asm`, `asm.a64asm`). It reads the
same text `cxdis` prints, so what you disassemble you can edit and assemble again.

```
cxas -a x86_64|arm64 [--base ADDR] [-o OUT] FILE
```

- One instruction per line; blank lines and lines starting with `;` or `//` are skipped.
- x86_64 is Intel syntax; arm64 is the llvm-objdump spelling. Branch targets are absolute
  addresses, resolved against `--base`.
- Without `-o` it prints `ADDR:<tab>BYTES<tab>TEXT`; with `-o` it writes the raw bytes.
- Exit 0 ok, 1 for a line it cannot assemble (named by number on stderr) or an unreadable
  file, 2 usage.
- Nothing is guessed: a mnemonic or operand shape that is not covered is an error. Coverage is
  listed in `pkgs/asm/README.md`.
- Arm64 `name:` labels on their own line are accepted as `adr`/`adrp` address operands. Other
  directives and sections are not supported: this is the instruction encoder as a program.

Test: `cx apps/cxas/tests/check-cxas.cx --`.
