# pkgs/lang/wasm: WebAssembly as an input language (prototype)

`lang.wasm.tocx` translates a WebAssembly 1.0 binary into one `.cx` module. A program then uses
that module like any other: `#pragma cx use NAME`. cx.com is not changed and knows nothing about
WebAssembly; the translator is an ordinary cx module and `apps/wasm2cx` is its command line.

This is the first step (level M0, phase L1) of the multi-language front-end design in
company-dev-hub `docs/products/cx-multi-language-front-ends.md`: a front end that emits `.cx`
source. Emitting Tape directly comes later and needs compiler work that has not started.

## Use

```text
cx run apps/wasm2cx/wasm2cx.cx calc.wasm -o calc.cx
```

```c
#pragma cx use calc

int main(void) {
    printf("%d\n", calc_add(1, 2));   /* the wasm export "add" */
    return 0;
}
```

| In the wasm module | In the generated module `M` |
|---|---|
| exported function `NAME` | `M_NAME`, parameters and result `int32_t`, `int64_t`, `float`, `double` |
| exported memory | `unsigned char *M_memory(void)`, `long M_memory_bytes(void)` |
| exported global `NAME` | getter `M_global_NAME(void)` |
| imported function `env.NAME` | a call to the C function `NAME` |
| imported function `X.NAME` | a call to `X_NAME` |
| everything else | `static`, named `M_w_*` |

Characters outside `[A-Za-z0-9_]` in a name become `_`. Imports are provided by cx modules named
with `--use MOD[,MOD...]`; the generated module then starts with `#pragma cx use MOD` lines. The
instance (memory, globals, data segments, start function) is created on the first call of any
export. There is one instance per module and it is not thread safe.

## What is covered

The whole MVP instruction set, the sign-extension operators, saturating float-to-int conversions,
`memory.copy`, `memory.fill`, typed `select`, blocks with parameters, active data and element
segments, function imports, function, memory and global exports, the start function.

Refused with `CXL-wasm-unsupported`: multi-value results, imported memories, tables and globals,
exported tables, passive segments, `table.*` instructions, reference types, SIMD, threads,
exceptions, tail calls, 64-bit memories. No WASI yet: a module that imports
`wasi_snapshot_preview1.*` translates, but nothing provides those functions.

The caps and the full list of refusal codes are in the header of `tocx.cx`.

## Safety of the generated code

- Every load and store is checked against the current memory size.
- Indirect calls go through a switch per signature; the output holds no function pointers.
- Integer division, float-to-int conversion and `unreachable` trap as the specification says.
- Call depth is capped (4096 by default, `--depth N`).
- A trap prints `wasm trap: REASON` on stderr and exits with status 70.

The code of the wasm module can therefore read and write only its own linear memory and call only
its declared imports. The translator does a type check sufficient to translate; code after an
unconditional branch is skipped rather than checked, so it is not a complete validator.

## Tests

`check-wasm.cx` (79 cases, `fixtures/README.md`): five modules are translated, built and run, and
their results compared with those an independent WebAssembly engine gave for the same calls; trap
cases must exit 70 with the right message; malformed and unsupported inputs must be refused with
their code; every truncation and bit flip of one module and 4000 seeded corruptions of another
must return cleanly.

Measured on Linux x86_64 with cx v0.5.139: all cases pass on the default backend; the fixture
programs also give the reference results under `--via-tape` (the check program itself cannot run
there, because `testx.check` does not compile on Tape yet).

## Known gaps

- Speed: one C statement per wasm instruction and cx does not optimise, so translated code is
  slow compared with a wasm JIT. Not measured yet.
- The official WebAssembly specification test suite has not been run against it.
- NaN payloads are not canonicalised and may differ from an engine's in the sign or payload bits.
- A wasm export named like one of the module's imports after prefixing (export `scale` in module
  `host` and import `host_scale`) is reported by cx as a duplicate export; rename the module.
