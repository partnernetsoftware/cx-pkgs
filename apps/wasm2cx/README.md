# wasm2cx

Command line of `lang.wasm.tocx`: translate a WebAssembly binary into a `.cx` module.

```text
cx run apps/wasm2cx/wasm2cx.cx IN.wasm -o OUT.cx [--module NAME] [--use MOD[,MOD...]] [--depth N]
```

Exit 0 on success, 1 with a `CXL-wasm-...` line when the input is refused, 2 on a usage error.
What is translated, the naming of exports and imports and the tests: `pkgs/lang/wasm/README.md`.
