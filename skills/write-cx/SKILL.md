# write-cx: write, build and test cx programs and packages

Use for any task that writes or changes `.cx` code: a script, a tool, an app, a std function or a
package in this repository, or a project that uses cx. Full reference: `docs/AGENT-GUIDE.md`
(read sections 3-6 once per session). Worked, CI-run examples: `skills/write-cx/examples/`.

## Procedure

1. Place the code by layer. Program with `main` -> your repo, `apps/` or `ports/`. Reusable API ->
   a module; generic and app-neutral -> `pkgs/<domain>/` with an `index.tsv` row
   (`docs/LAYERS.md`). Library change needed by cx -> here first, then cx moves its pin.
2. Find the API before writing it: `grep -P '\t<name>\t' std/api.tsv`, `index.tsv`, the module's
   header comment, openc99.com/docs (or `docs/api/` after `cx tools/gen-api-docs.cx -- --write`).
   Copy the exact signature; note the error model column.
3. Set up resolution. Inside this repo the root `cxroot.tsv` already maps std and pkgs. Elsewhere
   add a `cxroot.tsv` (`CXROOT1`, then `P<TAB>sys<TAB>std/sys` per prefix you use) and point
   `CX_PKGS` at a cx-pkgs checkout.
4. Write `.cx`: no `#include` (the prelude has libc), `#pragma cx use` per module, every
   top-level name prefixed (statics and macros too), helpers `static`, explicit caps, every return
   checked, big buffers static.
5. Write the test next to it: a program that exits 0 and prints `FAIL <what>` otherwise.
   `*_test.cx` for `cx test`; `check-<name>.cx` for packages here (wired into CI, see
   `tools/check-apps-tests-wired.cx`).
6. Verify, in this order, and paste the real output:
   `cx check FILE` -> `cx run FILE` -> `cx run --via-tape FILE` -> `cx test DIR` ->
   `cx build FILE -o /tmp/x -b T` for all six `T` (`lnx|osx|win` x `x86_64|arm64`).
7. Report with denominators (`pass=4 total=4`, `6/6 targets built`). A cross build is not a run.

## Pitfalls that cost the most time

- Same `static` name or macro in two imported modules -> silently wrong value on the default
  backend. Prefix everything.
- `.c` files cannot `#pragma cx use`; `cx run a.cx b.c` ignores `b.c` (use `cx build`).
- Missing from the prelude: `INT64_MAX`, `UINT64_MAX`, `SIZE_MAX`, `PATH_MAX`, `DBL_MAX`,
  `M_PI`, `bool`. Use literals and `_Bool`.
- std text calls take lengths or caps: `tx_len(s, cap)`, not `tx_len(s)` (`CXM-arity`).
- `sys.*` returns `-errno`; do not read global `errno` after them.
- Raw `__syscallN` is not available in `.cx`; use `sys.*`.
- Exit 132 (SIGILL) from `cx run` = bounds check fired, not a compiler crash.
- arm64 has lower per-unit caps and checks `s[1]` struct hacks; build arm64 early.
- `-b` spellings are exactly `lnx/x86_64` ... `win/arm64`.
