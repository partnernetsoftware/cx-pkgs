# Fixtures of pkgs/lang/wasm

Each fixture NAME is a WebAssembly module plus the reference results of a list of calls:

| File | Content |
|---|---|
| `NAME.bin` | the WebAssembly binary |
| `NAME.driver.txt` | a cx program that makes the calls on the translated module and prints one line per call |
| `NAME.expect.txt` | the lines the reference engine printed for the same calls |
| `NAME.traps.txt` | a cx program that makes call number `argv[1]`, each of which must trap |
| `NAME.trapexp.txt` | per trap case: index, export name, the expected `wasm trap:` line |

Floating-point results are compared as bit patterns (`f` + hex for f32, `d` + hex for f64).

| Fixture | Source | Exercises |
|---|---|---|
| `arith` | C, clang 18 `-O1` | integer and float arithmetic, conversions, bit counting, switch tables, indirect calls, data segments, `memory.fill/copy/grow`, out-of-bounds traps |
| `algo` | C, clang 18 `-O2` | SHA-256, quicksort through function pointers, a bytecode loop, recursion, n-body (f64), Mandelbrot (f32), 64-bit division traps, a heap that grows the memory |
| `algo0` | the same C at `-O0` | the same through unoptimised code: hundreds of locals per function (the array form of locals), heavy use of the linear-memory stack |
| `hand` | assembled by hand | start function, mutable global, trapping `i32.trunc_f64_s`, `unreachable`, a block and a loop with parameters, typed `select` |
| `hm` | C, clang 18 `-O1` | function imports from `env` and from another import module, provided by `hostfx.txt` |

The binaries were built once, outside this repository, with

```text
clang --target=wasm32 -nostdlib -mbulk-memory -mnontrapping-fptoint -msign-ext \
      -Wl,--no-entry -Wl,--export-dynamic -fvisibility=default -O<n> -o NAME.wasm NAME.c
```

and the reference results came from running the same calls in V8 (Node.js 22). Neither tool is
needed to run the check: the repository holds only their outputs, and `check-wasm.cx` compares
the translated modules against them.
