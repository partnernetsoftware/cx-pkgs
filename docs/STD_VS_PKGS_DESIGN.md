# Design Rationale: `std/` vs `pkgs/` Compared with Rust, Node.js, QuickJS, and Python

Chinese version: [STD_VS_PKGS_DESIGN_zh.md](STD_VS_PKGS_DESIGN_zh.md).

## 1. Architecture Overview

`cx-pkgs` splits all library code into two tiers with a hard boundary:

- **`std/`** (`sys`, `mem`, `text`, `core`, `stream`): Core library packages compiled into the `unisacc.com` single-file APE product closure. `unisacc/cx/` holds a byte-for-byte mirror of `std/` verified by SHA-256 and git mode (`100644` and `120000` symlinks `text/mem -> ../mem`, `core/mem -> ../mem`).
- **`pkgs/`** (`sqlite`, `argx`, `tsvx`, `net`, `http`, `crypto`, `textx`, etc.): Peripheral application packages that are NOT embedded in `unisacc.com`. Consumers pull them on demand via explicit content-addressed pins (`build/ext-package-pins.tsv` + `cxroot.tsv`).

## 2. Comparison Matrix

| Dimension | `cx-pkgs` (`std/` + `pkgs/`) | Rust (`std` + Cargo/crates.io) | Node.js (`node:*` + npm) | QuickJS (`std`/`os` + external) | Python (stdlib + PyPI) |
|---|---|---|---|---|---|
| Core closure | Minimal 5-package `std/` compiled into `unisacc.com` | `core`/`alloc`/`std` shipped with `rustc` sysroot | Large `node:*` runtime (V8 + libuv + OpenSSL) | Tiny ES2023 engine + `std`/`os` C modules | Large "batteries-included" stdlib |
| External packages | Explicit commit + SHA-256 pin (`pkgs/`), offline-first | `Cargo.toml` + `Cargo.lock` + crates.io registry | `package.json` + lockfile + `node_modules` tree | Manual C/JS bundling or third-party host | `pip`/`uv` + `venv` + PyPI |
| Cross-target model | `std/sys` isolates 6 targets; upper layers forbid raw libc | LLVM + target triples + `libc`/platform crates | Single JS runtime per host OS/arch | Portable C99 engine; host bindings vary | CPython C-API + binary wheels |
| Offline reproducibility | Content-addressed file/commit SHA-256, zero network needed | High with `Cargo.lock` + vendoring | Medium (deep transitive tree, postinstall scripts) | High when vendored; no standard pin format | Medium (wheels/C extensions vary by glibc/OS) |
| Dependency solver | None (flat explicit `cxroot.tsv` + pin table) | Full SAT/semver solver + feature unification | Semver solver (allows duplicate versions) | None | Full solver (`pip`/`uv`) |

## 3. Advantages of `std/` + `pkgs/`

1. **Zero-dependency core & tiny product closure (beats Node.js / Python)**:
   `unisacc.com` embeds only the 5 minimal `std/` packages, avoiding Node.js's multi-tens-of-MB runtime and Python's sprawling stdlib ("where modules go to die"). Peripheral protocols (`http`, `sqlite`, `tls`) evolve independently in `pkgs/` without bloating the compiler binary.
2. **Strict offline reproducibility without registry sprawl (beats Node.js / Python, rivals vendored Rust)**:
   Every `pkgs/` dependency is pinned by exact commit OID and per-file SHA-256 manifest, with zero install-time scripts and zero `node_modules`-style transitive explosion.
3. **Byte-identical `std/` <-> `cx/` mirror eliminates compiler/stdlib skew**:
   Unlike QuickJS (where host embeddings often fork `std`/`os` silently) or Python (where stdlib is tightly coupled to CPython internals), `std/` is developed in `cx-pkgs` and mirrored byte-for-byte into `unisacc/cx/`, keeping one auditable source of truth while preserving self-contained compiler builds.
4. **Six-target portability enforced at the `std/sys` boundary**:
   Because `pkgs/` and upper `std/` layers forbid raw libc/POSIX calls and `#ifdef` platform branches, any package that passes `std/` boundary rules ports across Linux/macOS/Windows x86_64/arm64 without per-OS native wheels (Python) or `node-gyp` native addons (Node.js).

## 4. Disadvantages and Trade-offs

1. **Mirror synchronization & verifier overhead (extra cost vs Rust / Python / Node.js)**:
   Maintaining a byte-for-byte mirror between `cx-pkgs/std/` and `unisacc/cx/` requires strict discipline (never edit `cx/` directly), pin-verifier support for git symlinks (`120000`), and coordinated SID/rebuild cycles whenever `std/` changes.
2. **No automatic transitive dependency solver or multi-version coexistence (weaker than Cargo / npm / pip)**:
   `cxroot.tsv` maps each namespace prefix to one flat directory. Diamond dependencies requiring two incompatible versions of the same package cannot coexist automatically, and transitive dependencies must be declared and pinned explicitly.
3. **Smaller out-of-the-box ergonomics (weaker than Python / Node.js)**:
   Like QuickJS and Rust's lean `std`, common application tasks (HTTP, JSON, regex, SQLite) require pinning `pkgs/` rather than working out of the box as in Python or Node.js.
4. **Source-level inclusion without compile-time borrow checking or feature flags (weaker than Rust)**:
   `#pragma cx use` resolves source modules directly; unlike Rust's Cargo, there is no compile-time ownership/borrow checker (runtime handle checks only) and no built-in conditional feature-flag algebra.
5. **Coupled upgrade cadence for core ABI/compiler changes**:
   Changes to `std/core` or `std/sys` that touch compiler/runtime internals require a two-step sync (`cx-pkgs/std/` -> `unisacc/cx/` mirror -> compiler rebuild + qualification), which is slower than editing a monorepo stdlib in place.
