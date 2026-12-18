# Moving cx and cx-pkgs CI onto cx-qemu runners

Goal (owner, 12-18): self-hosted one-job cx-qemu runners carry the CI of cx and cx-pkgs; GitHub's
hosted runners stay as the fallback. This file is the order of the moves, the bar each move must
clear, and how to go back. Status per cell lives in `apps/cx-qemu/PRD.md`.

## Rules that hold for every stage

- Only `push` (main, `lane/**`) and `workflow_dispatch` jobs ever go to a `cxq-*` label. Every
  `pull_request` job stays hosted: a PR can edit the workflow file, so the choice of runner is not
  trusted. Three layers enforce it: the `runs-on` expression, the in-VM job-started hook
  `cxq-fork-guard` (refuses `pull_request*` events before any step runs, checked by
  `vm-kvm.yml` job `vm-runner`, e2e mode), and the repository setting "Require approval for all outside
  collaborators" on fork PR workflows.
- One job per VM: each runner is a JIT runner (`generate-jitconfig`, ephemeral) in a fresh copy of
  the golden image, deleted after the job. No workspace or credential survives a job.
- The admin token (repository Administration: write) stays on the host: the pool reads it from
  `~/.config/cxq-runner/token` per job; the VM only ever sees its one-job JIT config.
- Each move is a repository variable, like the existing `CX_PKGS_MAC_ARM_RUNNER`:
  `CX_PKGS_<CELL>_RUNNER=cxq` sends the cell to its `cxq-*` label, anything else (or unset) keeps
  it hosted. A manual run can override it with the matching `workflow_dispatch` input.

## Stages

Order agreed with cc (cx mailbox #9, comment 7833671238) for cx, plus the cx-pkgs cells.

| # | Job(s) | Host and guest | Labels | Needs first |
|---|--------|----------------|--------|-------------|
| 1 | cx-pkgs `ci.yml` cell `lnx/arm64` (push/dispatch) | M4 Pro, arm64 Linux guest on VZ | `cxq-lnx-arm64` | vm.vz on main (PR #34), arm64 runner image, pool on the M4 Pro, cx-pkgs admin token |
| 2 | cx Linux x86_64 lane jobs: Behavioural `linux-x86_64` prepush shards, Lane-Ir (`Compile instruction budget`), `Tape fixed point and performance`, `build-ape`; cx-pkgs cell `lnx/x86_64` | x86_64 host with KVM accel (Vultr bare metal), x86_64 Linux guest | `self-hosted, cxq, linux-x64, ephemeral` | the x86 host (thread "Add Vultr x86 hosts"), ubuntu-24.04 parity image, cx admin token |
| 3 | cx osx/x86_64 jobs; cx-pkgs cells `osx/x86_64`, `osx/arm64` (today on the bare `m4pro-pkgs` runner) | M4 Pro, macOS guest on VZ (APFS clone per job), Rosetta 2 in the guest | `cxq, macos-x64-rosetta`; `cxq-osx-arm64` | macOS golden image with the runner, cx v0.5.137 (x86_64 Mach-O fix) |
| 4 | cx `linux-arm64` jobs | as stage 1 | `cxq, linux-arm64, ephemeral` | stage 1 green |
| 5 | cx-pkgs cells `win/arm64`, `win/x86_64` | M4 Pro, Win11 arm64 guest (x64 by Windows emulation) | `cxq-win-arm64`, `cxq-win-x64` | Windows image (cxq-winimg), HVF backend (PR #24) |

Not moving (cc): the cx release chain (`windows-signing`, `release-sign-publish`, sign-only,
publish) and cx's native Windows cells.

Why stage 2 needs a real x86 host and not Rosetta on the M4 Pro: Lane-Ir counts instructions with
valgrind, and cx's gate time limits are calibrated on hosted x86 runners.

Stage 1 comes first only because it needs no new hardware: the M4 Pro already runs cx-pkgs jobs,
and the guest path (one job per VM, JIT runner, fork hook) is the one proved on hosted KVM
(run 50206341633: 8.4 s from VM start to runner, fork probe refused).

## Requirements from cx (cc), for every image

- Ubuntu 24.04 parity for what the jobs call: git, gh, curl, gcc, clang, valgrind, make. The image
  build prints a pinned digest (sha256 of the golden disk) that every job logs (`CXQ-RUNNER-IMAGE`).
- Read-only host cache shared into the guest (virtio-fs or a read-only disk): the
  `build/bootstrap-pin.tsv` seeds by sha256 and the cx-pkgs tarball at the std.lock commit. Nothing
  writable is shared between jobs.
- At least 4 vCPU and 8 GiB per job; one day side by side with hosted before any gate switches.
- No repository secrets in moved jobs. Guest egress limited to GitHub and the seed host (the
  user-mode NAT `vm.unet` enforces an allowlist on the host side).
- Health: `cxq-runner pool --health FILE` rewrites one line every 5 s
  (`state=running|draining|stopped time=UNIX slots=N running=N started=N ended=N failed=N
  last_end=UNIX`); a file older than about 15 s that is not `stopped` means the pool is gone.
  Drain = SIGTERM to the pool (state `draining`: no refills, running jobs finish).

## Bar for each move (shadow, then flip)

1. Shadow: with the variable unset, a dispatch workflow runs the cell on the `cxq-*` label next to
   the hosted run of the same commit. Ten pushes in a row must give the same per-block verdicts
   (`CI_STD`/`CI_APPS` lines) as hosted, with no runner-side failure (VM boot, registration,
   network, disk).
2. Speed: job start to job end at most 2x the hosted run, and queue time lower than hosted's
   median over the same ten pushes (the point of the move is not waiting on GitHub's queue).
3. Teardown: after each job the host has no leftover VM process, disk copy or runner registration
   (`cxq-runner` prints `CXQ-RUNNER-DONE ... removed=1`; the pool log is checked).
4. Then set `CX_PKGS_<CELL>_RUNNER=cxq`. The cell's matrix entry in `PRD.md` becomes ✅ in the
   same PR that wires it.

## Going back

- Instant: set the variable to `hosted` (or delete it). The next push uses GitHub's runners; no code
  change.
- A stuck job: GitHub queues a `cxq-*` job for up to 24 h when no runner takes it. The pool keeps
  one idle runner per label; if the pool is down, flip the variable and re-run.
- No automatic fallback yet: `GITHUB_TOKEN` can neither list runners nor set variables, so a
  workflow cannot see that the pool is down. The pool's health file is what cc-health reads; when
  it goes stale, flip the variable.

## Credentials the owner provides

- cx-pkgs (stages 1-3, 5): a fine-grained token, resource owner `partnernetsoftware`, only
  repository `cx-pkgs`, permission Administration: Read and write, 90 days; saved on the M4 Pro at
  `~cxq/.config/cxq-runner/token` (mode 600), never as an Actions secret of a public repo.
- cx (stages 2-4): the same for `cx`.
- Long term: a GitHub App with "Administration: write" (repository) or "Self-hosted runners:
  write" (organization) instead of tokens; the pool then needs RS256 to sign the app JWT.
