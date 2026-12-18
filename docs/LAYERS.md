# cx-pkgs layers and admission

cx-pkgs is the official package repository for the cx language. It follows the
"small core + layered standard library + registry" model (Rust std/crates,
Node built-ins/npm, Python stdlib/PyPI, QuickJS core/modules, Bun built-ins).

## Layers

| Tier | Where | Examples | Promise |
|------|-------|----------|---------|
| L0 core | this repo (`std/sys`, `std/mem`, `std/text`, `std/core`, ...) | `sys.*`, `mem.*`, `text.*`, `core.*` | Pinned by cx's `std.lock.tsv`; compiled from source into each program that uses them (`#pragma cx use`), not into `cx.com` (only the `std/libc` runtime is embedded in the compiler); six-target stability contract |
| L1 official | this repo, `pkgs/<domain>/` and published `ports/` (`port.*`) | `http.*`, `crypto.*`, `net.ws`, `sec.redact`, `fmt.numfmt`, `port.*` | Maintained here, tracks `min_core`, every package has a check |
| L2 experimental | `pkgs/<domain>/` marked `L2` in `index.tsv` | (none yet) | May change or be removed between minor versions |

Reserved namespace prefixes (L0, never published under `pkgs/`): `sys`, `mem`, `text`, `ext`. (`testx` is an L1 package prefix under `pkgs/testx/`.)

## Admission rules for a package

1. Generic and application-neutral: no private paths, accounts, hosts or product names.
2. Depends only on L0 or on other packages already listed in `index.tsv` (no cycles).
3. Ships `check-<name>.cx` beside the source, deterministic, no network unless the check says so.
4. `index.tsv` row complete: `pkg ver tier min_core sha256 path deps desc`.
5. `cx tools/verify-index.cx --` passes (presence, sha256, header).
6. ASCII English comments and docs (public repo rule); Chinese notes go in `*_zh.md`.

## Layout

```
pkgs/<domain>/<name>.cx          source
pkgs/<domain>/check-<name>.cx    check
index.tsv                        registry (single source of truth)
docs/                            evidence and design notes
tools/verify-index.cx            admission gate
```

## What stays out

Application glue (proxies, bots, dashboards, launch planners) stays in the
consuming repo. Small CLI programs with a `main` and no reusable API are not packages.

Keep original applications under `apps/` and `.cx` rewrites of established
tools under `ports/`. A port documents its upstream or reference specification,
provenance and supported behavior, and ships offline `tests/check-*.cx`.
Application entry points under `apps/` do not belong in `index.tsv`; published
CLI ports may be registered in `index.tsv` under the `port.*` namespace.

## Canonical packages and known exceptions

- **Regex**: `regex.regex` (`pkgs/regex/regex.cx`) is the canonical regex package; `textx.regex` is legacy and scheduled for convergence (no breaking removal without a migration plan).
- **JSON**: `json.json` (`pkgs/json/json.cx`) is the one JSON package. `textx.json` was retired in its favour (same `js_val` API; see `facts/retired-modules.tsv`, kept retired by `tools/check-retired-modules.cx`).
- **CSV**: `pkgs/glob/csv.cx` currently resides under `glob/` for historical reasons; a dedicated `csv` domain package is planned.
- **`apps/ujs/` purity exemption**: `apps/ujs/` carries a documented long-term exemption in `tools/check-purity.cx` for its own non-`.cx` corpus/frontend assets and build scripts; all other directories follow strict `.cx`-only code purity.
- **`sqlite.db` FFI dependency**: `pkgs/sqlite/db.cx` dynamically loads the host system `libsqlite` via `sys.ffi` (unlike pure-`.cx` packages).
- **`sysx.run` deferred registration**: `pkgs/sysx/run.cx` imports `sysx.poll` via a `cxroot.tsv` alias to `std/sys/poll.cx` (no `pkgs/sysx/poll.cx` file); registration in `index.tsv` is deferred until that alias is resolved.

## Consumers

Consumer repos resolve packages through their own `cxroot.tsv` row pointing at a
checkout of this repo, instead of keeping private copies. Private copies
that equal the package are duplicates and should be deleted in favor of the root row.
