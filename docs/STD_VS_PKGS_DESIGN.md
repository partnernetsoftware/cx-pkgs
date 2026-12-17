# Design Trade-offs: `std/` vs `pkgs/` Compared with Rust, Node.js, QuickJS, and Python

Chinese version: [STD_VS_PKGS_DESIGN_zh.md](STD_VS_PKGS_DESIGN_zh.md).

> **Note (2026-12-17):** `unisacc` is retired and archived; [cx](https://github.com/partnernetsoftware/cx) replaced it. Read `unisacc.com` below as `cx.com`; the `unisacc/cx/` mirror no longer exists (cx pins `std/` via `std.lock.tsv`). Kept as the design record.

## 1. Architecture Overview

`cx-pkgs` separates library code into two tiers:

- **`std/`** (`sys`, `mem`, `text`, `core`, `stream`): Upstream for the library layer of the `unisacc.com` product closure. The closure also includes `runtime`, `compiler`, and `driver` (outside `std/`), and `std/sys` includes C source (`lnx-x86_64.c`). The goal is a byte-for-byte mirror with `unisacc/cx/` (mirrored at frozen commit `2509d4acf`; the two trees may differ between syncs). Automated mirror verification for `std/` (including git mode `120000` symlinks `text/mem -> ../mem` and `core/mem -> ../mem`) is not yet shipped in this repository; the current pin verifier accepts `100644` regular files only.
- **`pkgs/`** (`argx`, `crypto`, `fmt`, `http`, `log`, `mail`, `net`, `proc`, `sec`, `sqlite`, `tsvx`, `workspace`): Peripheral application packages not embedded in `unisacc.com`. Two separate mechanisms are used in `unisacc`: `build/ext-package-pins.tsv` pins consumed packages by commit OID and per-file SHA-256 manifest (currently 3 rows: `argx`, `sqlite`, `tsvx`), while `cxroot.tsv` maps namespace prefixes to local directories.

## 2. Comparison Matrix

| Dimension | `cx-pkgs` (`std/` + `pkgs/`) | Rust (`std` + Cargo/crates.io) | Node.js (`node:*` + npm) | QuickJS (`std`/`os` + external) | Python (stdlib + PyPI) |
|---|---|---|---|---|---|
| Core library layer | 5-package `std/` upstream for `unisacc.com` library layer | `core`/`alloc`/`std` shipped with `rustc` sysroot | `node:*` builtins (V8 + libuv + OpenSSL) | Small ES2023 engine + `std`/`os` C modules | Broad standard library bundled with CPython |
| External packages | Explicit `build/ext-package-pins.tsv` (3 rows currently) + `cxroot.tsv` | `Cargo.toml` + `Cargo.lock` + crates.io | `package.json` + lockfile (`integrity` hashes) + `node_modules` | Manual C/JS integration | `pip` (`--require-hashes`) / `uv` lockfile + PyPI |
| Cross-target model | Design intent: `std/sys` isolates 6 targets; upper layers forbid raw libc/`#if` | LLVM + target triples + `libc`/platform crates | Per-OS/arch JS runtime + native addons (`node-gyp`) | Portable C99 engine; host bindings vary | CPython C-API + platform wheels |
| Offline verification & build | Commit OID + per-file SHA-256 manifest; zero network at verify/build time; no install scripts | `Cargo.lock` hashes + `cargo vendor`; `build.rs` may run at build time | Lockfile `integrity` hashes + offline cache; lifecycle/install scripts exist | Vendored sources; no single standard pin format | `--require-hashes` / `uv` lockfile + local wheelhouse; native wheels vary by OS/libc |
| Dependency resolution | None (flat `cxroot.tsv` prefix map + explicit pins) | Backtracking semver resolver + feature unification; allows multiple major versions | Semver resolver; allows multiple versions via nested `node_modules` | None | Full resolver (`pip`/`uv`); single active version per environment |

## 3. Trade-offs: Strengths

(1) **Bounded core library surface**:
Keeping peripheral packages (`http`, `mail`, `sqlite`, `net`, `crypto`, etc.) in `pkgs/` keeps the `unisacc.com` library layer focused on `std/` (`sys`, `mem`, `text`, `core`, `stream`) and lets peripheral packages evolve without changing the compiler closure.

(2) **Explicit offline pins without install scripts**:
Packages pinned in `build/ext-package-pins.tsv` are verified by exact commit OID and per-file SHA-256 manifest with zero network access during verification and build, and without package install-time scripts.

(3) **Single upstream for `std/` with self-contained compiler builds**:
Maintaining `std/` in `cx-pkgs` and mirroring it into `unisacc/cx/` keeps one upstream repository while allowing `unisacc` to build self-contained from its own tree.

(4) **Portability boundary at `std/sys` (design intent)**:
Restricting platform `#if` branches and raw libc/POSIX calls to `std/sys` is designed to let upper `std/` and `pkgs/` code target Linux, macOS, and Windows across x86_64 and arm64 without per-platform native build chains.

## 4. Trade-offs: Costs and Limitations

(1) **Mirror synchronization and verifier complexity**:
Keeping `cx-pkgs/std/` and `unisacc/cx/` in sync requires strict discipline (edit `std/` first, never edit the `cx/` mirror directly), verifier support for `120000` symlinks, and coordinated product identity (SID, source identity digest) and rebuild cycles when `std/` changes.

(2) **No automatic transitive dependency resolver or multi-version coexistence**:
Unlike Cargo or npm, `cxroot.tsv` maps each namespace prefix to a single flat directory. Two incompatible versions of the same package cannot coexist automatically, and transitive dependencies must be declared and pinned explicitly.

(3) **Smaller built-in library surface**:
Common application capabilities (`http`, `mail`, `sqlite`, `crypto`, `fmt`) live in `pkgs/` and require explicit pinning and `cxroot.tsv` mapping rather than being bundled by default as in Python or Node.js.

(4) **No Cargo-style feature-flag algebra**:
`#pragma cx use` resolves source files directly without conditional feature-flag unification.

(5) **Two-step cadence for core changes**:
Changes to `std/core` or `std/sys` that interact with compiler or runtime internals require a two-step sync (`cx-pkgs/std/` -> `unisacc/cx/` mirror -> rebuild and qualification), which is slower than editing a single-repo standard library in place.
