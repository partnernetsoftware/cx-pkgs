# `asm`: instruction decoders and executable scanner

Pure cx, no third-party code. Used by `apps/cxdis`; reusable by anything that wants to look at
machine code (crash dumps, emulator traces, tests that assert on generated code).

| Module | Prefix | What it does |
|---|---|---|
| `asm.x86dis` | `dx_` | `dx_decode(bytes, n, addr, out, cap)`: one x86_64 instruction to Intel-syntax text (objdump `-M intel` spelling), length or 0 |
| `asm.x86asm` | `ax_` | `ax_assemble(line, addr, out, cap)`: one Intel-syntax x86_64 line to bytes (the spelling `x86dis` prints), length or 0 |
| `asm.a64asm` | `aa_` | `aa_assemble(line, pc, &word)`: one A64 line to its word (crypto extensions, common NEON, integer basics), 1 or 0 |
| `asm.a64dis` | `da_` | `da_decode(word, pc, out, cap)`: one A64 word to llvm-objdump spelling, 1 or 0 |
| `asm.objscan` | `dob_` | `dob_open(img, bytes, n, arch, &err)`: ELF64 / Mach-O (thin, fat) / PE32+ code regions, entry, symbols; bounds checked |

## Coverage

- x86_64: the integer set, x87, SSE/SSE2 scalar and packed, the SSSE3/SSE4/AES/PCLMUL/SHA
  subset, bit-manipulation (`popcnt`, `tzcnt`, `lzcnt`, `crc32`, `movbe`), atomics. VEX (AVX, AVX2, FMA,
  BMI, VAES, VPCLMULQDQ) is decoded; EVEX (AVX-512) is not yet: it returns 0, never a guess.
- arm64: the base integer set with the Arm ARM preferred aliases, LSE atomics, exclusives, pair
  and literal loads and stores, system hints, barriers, `dc`/`ic`/`tlbi`, scalar floating point.
  AdvSIMD (vector, structure loads and stores, crypto: AES, SHA1/2/512, SHA3, PMULL) is decoded in
  `a64simd.cx`; scalar AdvSIMD, some dot-product/complex forms and SVE are not yet (return 0).

## How it is checked

`check-asm.cx` holds 420 x86_64 and 480 arm64 cases, one per distinct operand shape, with the
expected text taken from GNU objdump and llvm-objdump on real programs, plus synthetic ELF, Mach-O
and PE images and every truncation of them. Beyond the table, the decoders were compared against
those tools over millions of instructions: x86_64 on `ls`, `bash`, `python3`, `openssl`, `perl`
and cx's own output for the three x86_64 targets (about 1.3 million instructions, 0 differences
apart from redundant REX prefixes cx emits that objdump prints as `rex.XB`); arm64 on cx output for
three targets and 480k random words from every encoding class (the remaining differences are
`rprfm`, `bfc` against `bfi` on `xzr`, and unnamed system registers).
