# `apps/ujs/` — `unisacc.com` / `cx` Gaps & Excluded `.wasm` Regeneration

Imported from `unisacc` commit `f764afc4de3d583e5e7470e4aba8d2d6dc99c01f` (`ujs/`).

## 1. Excluded Prebuilt `.wasm` Artifacts (38 files)
All prebuilt `*.wasm` binaries were excluded from git history during migration to keep `cx-pkgs` source-only.
- **Source**: `.ujs` / `.js` / `.wat` / `ujs2wasm` sources remain intact in `apps/ujs/` (`core/`, `product/`, `practice/`, `tests/`, `web/`, `uxe/`, `ujs2wasm.com`, `compile.mjs`).
- **Regeneration command**:
  - From `apps/ujs/`: `node compile.mjs <input.js> -o <output.wasm>` or `./ujs2wasm.com <input.js> -o <output.wasm>` (see `apps/ujs/package.json` and `apps/ujs/scripts/` for suite-specific build targets).
- **Affected suites**: `tests/`, `practice/web/`, `web/`, and `uxe/` demos that load prebuilt `.wasm` fixtures require regenerating `.wasm` outputs before running browser/wasmtime checks.

## 2. Honest `cx v0.5.101` Smoke Check Results
Tested with public `v0.5.101` `cx` (`/home/devali/.local/share/cx-lgc/v0.5.101/cx.com`, zero compiler edits):
- **Passed (`1/2`)**:
  - `apps/ujs/tests/check-helper-geometry.cx`: **PASS** (`CHECK_HELPER_GEOMETRY clean=2 changed=2`, rc=0; emits `#pragma unisa` deprecation warning).
- **Refused / Needs `unisacc` context (`1/2`)**:
  - `apps/ujs/tools-ux/check-three-inventory.cx`: **REFUSE** (`CHECK_THREE_INVENTORY asserts=0 failed=1`; expects `unisacc`-relative inventory paths and `#pragma unisa` module layout).

## 3. Known `unisacc.com` vs `cx` CLI Gaps
- Legacy `#pragma unisa` spelling in `.cx` files (deprecated warning under `cx v0.5.101`; migrate to `#pragma cx`).
- `apps/ujs/scripts/` and `apps/ujs/tests/` scripts that invoke `unisacc.com` or assume `~/repos/unisacc` parent layout are not yet ported to standalone `cx` CLI.
