# cx-pkgs layers and admission

cx-pkgs is the official package repository for the cx language. It follows the
"small core + layered standard library + registry" model (Rust std/crates,
Node built-ins/npm, Python stdlib/PyPI, QuickJS core/modules, Bun built-ins).

## Layers

| Tier | Where | Examples | Promise |
|------|-------|----------|---------|
| L0 core | unisacc repo (`cx/sys`, `cx/mem`, `cx/text`, `ext/*`) | `sys.*`, `mem.*`, `text.*` | Ships with the compiler; stability policy in unisacc `docs/cx/stability.md` |
| L1 official | this repo, `pkgs/<domain>/` | `http.*`, `crypto.*`, `net.ws`, `sec.redact`, `fmt.numfmt` | Maintained here, tracks `min_core`, every package has a check |
| L2 experimental | `pkgs/<domain>/` marked `L2` in `index.tsv` | (none yet) | May change or be removed between minor versions |

Reserved namespace prefixes (L0, never published here): `sys`, `mem`, `text`, `ext`, `testx`.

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
Neither application entry points nor ports belong in the library index.

## Consumers

Consumer repos resolve packages through their own `cxroot.tsv` row pointing at a
checkout of this repo, instead of keeping private copies. Private copies
that equal the package are duplicates and should be deleted in favor of the root row.
