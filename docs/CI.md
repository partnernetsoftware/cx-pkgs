# CI workflows in cx-pkgs: what runs, and the rules for adding more

cx-pkgs keeps few workflows. `ci.yml` is the one push and pull-request workflow for std and
pkgs, on six targets, and its `ci-ok` job is the only required check. Every other workflow is
narrow: it runs only when its own files change, at night, or by hand.

Why this matters: every failed run mails the account that triggered it. Agents push with the
owner's account, so a red run on any branch, however temporary, lands in the owner's inbox.

## Inventory (main, 2026-12-18)

| Workflow | Runs on | Purpose |
|---|---|---|
| `ci.yml` | push to `main` and `lane/**`, every pull request, manual | std + apps on six targets, static gates, `ci-ok` |
| `ci-rerun.yml` | after a failed CI run | one rerun when every failure is infra |
| `tls-interop.yml` | push to `main` and `lane/**`, manual | TLS against pinned peers |
| `ports-native.yml`, `px-windows.yml` | nightly; PR and `main` only when `compat.tsv`, `ports/**` or `apps/px/**` change | native port and px checks |
| `bench-shell.yml` | tags, manual | shell benchmarks |
| `vm-kvm.yml`, `vm-kvm-arm64.yml`, `win-guest-agent.yml` | only when `pkgs/vm/**`, `apps/cx-qemu/**` (or the guest agent) change; manual | cx-qemu (incubating here; moves to its own repo when it splits) |

## Rules

1. No new workflow for std or pkgs: add a step or shard to `ci.yml`.
2. cx-qemu work adds jobs to the existing VM workflows rather than new files, and every
   cx-qemu workflow has a `paths:` filter on `pkgs/vm/**` / `apps/cx-qemu/**` (plus its own
   file). Heavy end-to-end jobs (image builds, desktop runs) run on `workflow_dispatch` or a
   nightly schedule, and on pull requests only when their paths change. When cx-qemu splits
   into its own repository, these workflows go with it.
3. No push trigger naming a work branch (`claude/project-thread-*` and the like). Push triggers
   are `main` and `lane/**` only; a branch with a pull request gets its runs from the pull
   request.
4. A branch that has a pull request should be named `claude/**`, not `lane/**`: a `lane/**`
   branch with a pull request runs `ci.yml` twice per push (push and pull request), so one red
   change mails twice. `lane/**` is for probe branches without a pull request.
5. Every workflow has a `concurrency` group with `cancel-in-progress: true` for branch and
   pull-request runs, so a new push cancels the superseded run (cancelled runs send no mail).
6. A test that fails now and then is fixed, or registered for at most 7 days as a `flaky` row
   in `facts/apps-case-known-break.tsv` with its exact fail form and CI run ids. Timing checks
   use deadlines that only a hang can meet, except where the deadline itself is what is
   tested; macOS cells share the self-hosted M4 Pro with VM jobs and run slower under load.
7. Never cancel, rerun or delete a run you did not start. Superseded runs of your own pull
   request are cancelled by its `concurrency` group; nothing else cancels runs by hand or by
   script. A cancelled `ci-ok` is red on that pull request, so sweeping other runs to free
   runners stalls every other thread (12-18: open pull requests' CI and VM runs were
   cancelled in sweeps at 10:30, 10:37 and 10:44Z, while main's run was left alone). If
   runners are short, ask in the project chat instead.

## Generated files and merge conflicts

Most open pull requests conflict with each other in the same few files, so they have to be
merged one at a time and rebuilt after each merge:

| File | Made by | Why it conflicts |
|---|---|---|
| `docs/api/**` | `tools/gen-api-docs.cx -- --write` | every API change rewrites the shared `docs/api/index.tsv` |
| `facts/ci-test-ledger.tsv` | `tools/check-ci-ledger.cx -- --write` | every new test adds a row next to others |
| `index.tsv` | by hand (sha256 and version per file) | neighbouring rows change together |
| `facts/test-replacements.tsv`, `facts/apps-case-known-break.tsv` | by hand, appended | every PR appends at the same end |

Today: when a branch conflicts with main, rebuild it on main (cherry-pick your own commits),
take main's copy of each generated file and run its `--write` again; re-add appended rows
last, with the new commit SHA where a row names one.

Proposed structural fix (needs one setting from the repository owner): pull requests stop
committing the derived files (`docs/api/**`, `facts/ci-test-ledger.tsv`, the sha256 column
of `index.tsv`); their CI still runs the generators in `--check` mode against a fresh copy
and fails only on a real error, not on drift. A `regen` job on push to main runs the
generators with `--write` and commits the result as `github-actions[bot]`. The `main-protect`
ruleset requires `ci-ok` on every push to main and has no bypass actors, so the owner adds
GitHub Actions (or a dedicated GitHub App) as a bypass actor for that one job. Hand-kept
tables that only grow get one file per row under a directory (for example
`facts/test-replacements.d/<sha>-<name>.tsv`), read by the tools in name order, so two pull
requests never touch the same file.
