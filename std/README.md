# `std/` -- Core Library Packages Upstream

`std/` is the upstream source of the core library packages (`sys`, `mem`, `text`, `core`, `stream`) that are compiled into `unisacc.com`. The corresponding `cx/` directory in `unisacc` is a byte-for-byte mirror of `std/`.

## `std/` vs `pkgs/`

- **`std/`**: Core runtime and compiler-closure packages (`sys`, `mem`, `text`, `core`, `stream`). They travel with the `unisacc.com` product closure and are mirrored byte-for-byte into `unisacc/cx/`.
- **`pkgs/`**: Peripheral packages consumed on demand via explicit pins (`build/ext-package-pins.tsv` in `unisacc`), outside the core product closure.

## Change Workflow

1. Make all edits in `cx-pkgs/std/` first.
2. Sync the updated files byte-for-byte into the `unisacc/cx/` mirror via the pin/sync flow.
3. Never edit the `unisacc/cx/` mirror directly; direct edits cause mirror drift and fail verification.

## Symlink Convention

`std/text/mem` and `std/core/mem` are tracked as git mode `120000` symlinks pointing to `../mem`, matching `cx/text/mem` and `cx/core/mem` in `unisacc`. Keep these symlinks intact when mirroring or verifying.

## Checks

No `check-*.cx` files are shipped under `std/` at this time. All existing verification batches for `sys`, `mem`, `text`, `core`, and `stream` remain in `unisacc` (`tools/check-*.cx` and `tests/`).
