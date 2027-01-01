# CI workflows in cx-pkgs: what runs, and the rules for adding more

cx-pkgs keeps few workflows. `ci.yml` is the one push and pull-request workflow for std and
pkgs, on six targets, and its `ci-ok` job is the only required check. Every other workflow is
narrow: it runs only when its own files change, at night, or by hand.

Why this matters: every failed run mails the account that triggered it. Agents push with the
owner's account, so a red run on any branch, however temporary, lands in the owner's inbox.

## Inventory (main, 2026-12-18)

| Workflow | Runs on | Purpose |
|---|---|---|
| `ci.yml` | push to `main` and `lane/**`, every pull request, manual | std + apps on six targets, static gates (with the backend split matrix), `ci-ok` |
| `ci-rerun.yml` | after a failed CI run, when a main run ends, and every 30 minutes | one rerun when every failure is infra; a cell the M4's priority rule held back ("runner-priority: probe job held back" in its "Set up runner" step) is repeated on its own: at once only the first time, then by the sweep (end of a main run, and every 30 minutes), up to four reruns in all, while all failures of the attempt are such cells and the Mac would admit one (one slot is always open to one pull request: a cell is held while a cx job waits, or while a main job waits and the other slot runs a pull request cell; the priority daemon on the M4 and `mac_busy` in the workflow carry the same rule); the sweep looks at pull request runs of the last 24 hours. A run is repeated only while its head is the present head of its open pull request (or branch); if the head moves during the request, the repeat is cancelled and the newer head's run, if it was cancelled, is repeated |
| `tls-interop.yml` | push to `main` and `lane/**`, manual | TLS against pinned peers |
| `ports-native.yml`, `px-windows.yml` | nightly; PR and `main` only when `compat.tsv`, `ports/**` or `apps/px/**` change | native port and px checks |
| `bench-shell.yml` | tags, manual | shell benchmarks |
| `vm-kvm.yml`, `vm-kvm-arm64.yml`, `win-guest-agent.yml` | only when `pkgs/vm/**`, `apps/cxemu/**` (or the guest agent) change; manual | cxemu (incubating here; moves to its own repo when it splits) |

A run of a pull request from a fork is never repeated by `ci-rerun.yml` (untrusted code; that workflow can write to Actions).

## Rules

1. No new workflow for std or pkgs: add a step or shard to `ci.yml`.
2. cxemu work adds jobs to the existing VM workflows rather than new files, and every
   cxemu workflow has a `paths:` filter on `pkgs/vm/**` / `apps/cxemu/**` (plus its own
   file). Heavy end-to-end jobs (image builds, desktop runs) run on `workflow_dispatch` or a
   nightly schedule, and on pull requests only when their paths change. When cxemu splits
   into its own repository, these workflows go with it.
3. No push trigger naming a work branch (`claude/project-thread-*` and the like). Push triggers
   are `main` and `lane/**` only; a branch with a pull request gets its runs from the pull
   request.
4. A branch that has a pull request should be named `claude/**`, not `lane/**`: a `lane/**`
   branch with a pull request runs `ci.yml` twice per push (push and pull request), so one red
   change mails twice. `lane/**` is for probe branches without a pull request.
5. Every workflow has a `concurrency` group with `cancel-in-progress: true` for branch and
   pull-request runs, so a new push cancels the superseded run (cancelled runs send no mail).
   `ci.yml` and `vm-kvm.yml` on `main` are the exceptions: pushes to main share one group without cancelling, so a
   run that has started finishes and, of the runs waiting behind it, only the newest is kept
   (the other merges' commits are covered by the newest run, which tests the state they led to).
   A pull request that changes only documentation (markdown outside tests, fixtures, facts and
   skills, and `docs/`) runs the static gates and the lnx/x86_64 cell; the other cells are left
   out of the run (`tools` job, `cells` step), and `ci-ok` still reports. Main and manual runs
   always run every cell.
   `vm-kvm.yml` starts with a `plan` job (`tools/check-ci-vm-plan.cx`, rows in `facts/ci-vm-groups.tsv`):
   a pull request or push runs only the groups (vm, runner, containers, darwin, win32) whose paths
   changed; markdown and comment-only edits change nothing, and the workflow, the planner, the table,
   an unknown base or a non-push event run every group. The run's summary prints `LEFT TO MAIN/NIGHT`
   for the groups left out; main runs the groups its diff reaches and a nightly run (02:41 UTC) runs
   all of them. The jobs run in three chains (`needs`, `max-parallel: 1` on the matrices), so one run
   holds at most three hosted places at a time instead of 13 to 26. `ports-native.yml` runs its std
   shards two at a time, the latest-release shards after the floor shards, and never cancels a started
   run on main.
   The two osx cells of a pull request run only when its change can reach macOS
   (`tools/check-ci-mac-plan.cx`, rules in `facts/ci-darwin-paths.tsv`): a changed path
   `ci.yml`, the planner or the floor pin (other workflows are judged by their own diff: an edit near a
   macos or osx name asks for macOS, any other does not), a path with darwin, osx, macos, apple, xnu or hvf
   in it, or a diff (12 lines of context for code and ci.yml, the whole job around the edit for every other workflow (a neighbouring macOS job is no change); the changed lines only for every registry and table: the test manifests, index.tsv, cxroot.tsv, compat.tsv, generated docs, so an unchanged osx row or a refreshed hash beside a macOS name does not count) with `__APPLE__`, `darwin`, `osx`, `macOS`, `mach_` or
   `codesign` in it. Every other change is judged by its own diff, so a module edit does not
   run macOS because the module has an Apple branch somewhere. Otherwise `ci-ok` prints
   `LEFT TO MAIN`: the cells did not run and did not pass; the `darwin-fast` job still runs the
   macOS checks as macOS programs on Linux, and main runs the native cells after the merge. While
   the newest finished `osx/arm64` cell on main (cancelled, never started and infra failures are
   not a verdict) is red on a test, a pull request that left macOS to main is red in `ci-ok`
   until main is fixed or reverted; a pull request whose commit message has the line
   `CI: native-macos` runs its own macOS cells, which is how the fix or the revert goes through.
   A plain row that adds a check for osx (apps manifest, status run, no reason) is not a macOS
   reason by itself: when the cells are left to main, darwin-fast runs the checks the pull request
   adds as macOS programs, and a check that fails there turns it red until a commit carries the
   `CI: native-macos` line.
   A red `osx/arm64` cell on main prints the commits since the last green one. Releases always run
   native, and main runs `osx/arm64` natively on every merge. If an escape is found (portable code that
   fails only on macOS), add its path or token to `facts/ci-darwin-paths.tsv` in the fix.

   **osx/x86_64 on main (since 12-26; cc, company-dev-hub #9 comment 8090150579).** The native
   `osx/x86_64` cell is the longest of a main run (about 22 minutes on the M4 under Rosetta, 28 with a runner
   wait). A push to main now runs it at merge time only when the push can reach macOS: the same rules as for a
   pull request (`tools/check-ci-mac-plan.cx --plan-main BEFORE`, change set BEFORE..HEAD of the push, HEAD~1 when
   BEFORE is unusable; the paths and tokens of `facts/ci-darwin-paths.tsv`: the emulator and Darwin code (`xnu`,
   `darwin`, `osx`, `hvf`, `cqmac`), `dyld` and frameworks, `codesign` and notarization, terminal code, the
   floor pin `compat.tsv`, the CI files (`ci.yml`, the planner, its rules, `.github/actions/ci-cell/`), and a
   commit line `CI: native-macos`; anything unknown runs it). Otherwise `ci-ok` prints
   `LEFT TO THE NIGHTLY` and the `darwin-fast` job runs the osx/x86_64 checks as macOS programs on Linux
   (the same job, binary and target as on a pull request; its osx/arm64 leg does nothing on main).
   The nightly (`schedule`, 18:23 UTC, in `ci.yml`) runs the whole native `osx/x86_64` cell, exactly as main
   ran it before (no skip list, the M4 runner when `CX_PKGS_MAC_X64_RUNNER=m4pro`). It is a gate: while the
   newest finished native `osx/x86_64` cell of a nightly or of a manual run on main is red, a pull request that
   left macOS to main or the nightly is red in `ci-ok`, and `ci-ok` prints the merges since the last green
   one; with no finished cell, or none newer than 48 hours (a nightly that never ran or was cancelled is not
   green), it is red too. Ways through: a pull request with the line `CI: native-macos` runs its own native macOS
   cells (the fix or the revert), and a manual run of CI on main with `targets=osx/x86_64` (and
   `mac_x64_runner=m4pro`) gives a fresh verdict. Releases still need all six native cells green on the exact
   freeze commit.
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

## Backend split matrix

The static gates compile every module the root table resolves on the six targets with the floor
compiler's default backend (Tape since cx v0.5.159), and compare the result with `facts/backend-split.tsv`. The tool is
cx's own `tools/check-backend-split.cx`, fetched at the floor tag and checked against a sha256 in
`ci.yml`; nothing of it is copied here.

- A module that does not build must have a row with a `tape_rc` other than 0. Its note starts with `class=by-design fail=compile-refusal` or
  `class=gap owner=NAME expires=vX.Y.Z fail=compile-refusal`; an expired gap row fails.
- A row whose module now builds fails as stale: delete it.
- A module added, removed or moved must match `facts/backend-split-modules.tsv`. Regenerate it with
  `cx -run <copy of the tool inside this tree> -- --list-modules > facts/backend-split-modules.tsv`.
- When the floor moves, update `BACKEND_SPLIT_TOOL_SHA256` in `ci.yml` to the tool's sha256 at the
  new tag.

## Generated files and merge conflicts

Pull requests used to conflict with each other in the same few files and had to be merged one
at a time and rebuilt after each merge. The two generated ones are no longer committed:

| File | Made by | Where it lives now |
|---|---|---|
| `docs/api/**` | `tools/gen-api-docs.cx -- --write` | not committed (`.gitignore`). CI runs `--write` on every change to prove the generator works; openc99 `docs-sync.yml` generates the published copy from cx-pkgs main |
| `facts/ci-test-ledger.tsv` | `tools/check-ci-ledger.cx -- --write` | not committed. CI writes it for the PR tree and for the base tree, then runs `--base` on the two, so a lost test still fails |
| `apps/cxemu/PRD.md` | `tools/gen-prd.cx -- --write` from `apps/cxemu/prd/` (one file per section, one file per matrix cell) | not committed (`.gitignore`). CI runs `--write` on every change, so a malformed fragment fails; edit the fragments, never PRD.md |
| `index.tsv`, `std/manifest.tsv` | by hand / `tools/gen-manifest.cx -- --write`; the sha256 column holds `-` (`tools/gen-index.cx -- --write` puts it there) | committed. No content hash, so two changes conflict only when they edit the same row's other columns. `verify-index` refuses a row without its file and any hash in the column; `cx pkg` hashes the files itself |
| `facts/test-replacements.d/*.tsv` | by hand, one new file per pull request or change | committed; two pull requests never touch the same file |
| `facts/test-replacements.tsv` (no new rows), `facts/apps-case-known-break.tsv`, `facts/ci-ledger-moves.tsv` | by hand, appended | still committed; append-only, re-add your rows last on rebase |

New rows go in a new file `facts/test-replacements.d/<pr-or-change>.tsv` (the same four tab-separated columns,
no header line). The gate reads the old table and every such file; the old table stays valid and takes no new
rows. The size limit below is for all of them together.

A row in `facts/test-replacements.tsv` that replaces a deleted test case names the deleting commit in its 4th
column. Squash-merging a PR replaces every commit of it, so a row with the sha of a PR commit passes in the PR
and refuses on main (every branch that contains the squash fails the static gates). Bind such a row to the
deleted text instead: put `h:<16 hex>` in the 4th column. The value is the FNV-1a hash of the lines the commit
deleted from the file; `tools/check-no-test-shrink.cx` prints it as `HINT ... h:<hash>` when it refuses a
deletion, so run it once, copy the value into the row and run it again. A row of this kind covers every commit
whose deleted lines in that file hash the same, and all other rules of the gate (the case is in the deleted
lines, the replacement exists, a verifier is named, exactly four columns) apply to it unchanged; a deletion
without such a row is refused as before. A row with a commit sha still works for a PR that is merged with a merge
commit.

On a pull request the gate also checks the squash: with `CX_SHRINK_SQUASH` set (CI sets it for pull requests) it
hashes the lines deleted per file over the whole diff from the merge base to the head, as one commit, and only
a hash row can cover that; a row with a commit sha cannot, because the squash commit does not exist yet. If two
commits of a PR delete lines from the same file, the squash has a third hash: the gate prints it as the `HINT`
of the squash step, and the row for it goes beside the per-commit rows. A hash row also covers a later deletion
of the same text from the same file. The table `facts/test-replacements.tsv` may be up to 262,144 bytes.

A changed line that belongs to no case (no double quote in it, such as a buffer declaration in a
`check-*.cx`) cannot be named by a case. Its row is `FILE:line:<hash of the old line>`,
`FILE:line:<hash of the new line>`, `REVIEWER: reason` (not the author), then the commit or `h:` hash as
for any row. A refusal prints the old line's item. Such rows cover a commit alone only when they name
every line it deleted from the file. The replacing line may be any line the file has, so this rule rests on the
reviewer reading the old line.

Rules:

1. Never commit `docs/api/` or `facts/ci-test-ledger.tsv`. If your branch still has them from
   before this change, rebase on main and keep main's deletion (`git rm -r --cached docs/api
   facts/ci-test-ledger.tsv` if they come back); the generators still run locally.
2. A changed or removed CI step or run line is a ledger key change: add a row to
   `facts/ci-ledger-moves.tsv`, then check locally with the base ledger generated from
   `git archive $(git merge-base origin/main HEAD)` (the CI step shows the exact commands).
3. `apps/cxemu/PRD.md` is generated from `apps/cxemu/prd/`: each PR edits only the fragment
   files of its own sections and matrix cells (`prd/NNN-table/RRR-row/<column>.md`), so two PRs
   conflict only on the very same cell. Preview with `cx tools/gen-prd.cx -- --write`; the layout
   is in the header of `tools/gen-prd.cx`.
4. Keep workflow step bodies short: put the logic in a `.cx` tool or script under the app, so two
   PRs to one workflow file touch different files.

## Short Linux jobs on the TH host pool

The hosted limit (about 20 jobs at once, shared with cx) is what pull requests wait for. Repository
variable `CX_PKGS_FAST_RUNNER=cxq` sends the `static gates` and `Windows user mode` jobs of same-repository
events to `[self-hosted, cxq-runner, cxq-fast]` and the `ci-ok` job (seconds long) to `[self-hosted, cxq-runner, cxq-ci-ok]`, a slot of its own so it never waits behind jobs of minutes; fork pull requests stay hosted. Unset or any other
value keeps the hosted runners, so setting the variable back is the whole way out if the pool is down. The
pool has five slots: slot 5 carries `cxq-ci-ok` only; slots 1 and 2 carry both labels `cxq-fast` and `cxq-lnx-x64`, slots 3 and 4 carry `cxq-fast`
only, so two long `lnx/x86_64` cells can never hold the slot that the short jobs use. The pool shares a CPU limit
of 960 % of the host (about 9.6 of 16 cores).
If the pool on the TH host is stopped, clear `CX_PKGS_FAST_RUNNER` first (delete the variable or set it to anything but `cxq`): `ci-ok` and the short jobs wait for these runners, and with no runner online every pull request would hang.

## lnx/x86_64 on the cxq runners (TH host containers)

What the label `[self-hosted, cxq-runner, cxq-lnx-x64]` means today: one-job runners in systemd-nspawn
containers on the TH host (`cxq-sbx-1` to `3`, pool `cxq-runner@cx-pkgs`). They share the host's kernel; they
are not VMs and have no KVM of their own. Every job starts from a fresh copy of the image root: files written
into home, `/usr`, `/etc`, `/tmp` or the runner directory by one job are not there in the next (tested with a job
that writes into each and a second job that looks). The pool has three slots, at most three jobs at a time. By the
host's firewall rules a job reaches the public internet but not the host's services, private networks or other
jobs (read from the rules, not yet tested from inside a job). Never a pull request from a fork: the `runs-on`
expressions, the job-started hook and the fork-approval setting all refuse it.

Repository variable `CX_PKGS_LNX_X64_RUNNER=cxq` (or the `lnx_x64_runner` dispatch input `cxq`) sends the
`lnx/x86_64` cell of `push` and `workflow_dispatch` runs there; `CX_PKGS_LNX_X64_PR_RUNNER=cxq` sends it
for same-repository pull requests too (it is not set at present: pull requests run their `lnx/x86_64` cell on hosted runners). Unset or `hosted` keeps GitHub's runners; setting the
variable back is the way to fall back if the pool is down (no automatic fallback: a workflow cannot see the
pool's state). An older pool of the same label ran fresh KVM machines and is not registered now; if it ever
returns it needs a label of its own, because a job cannot tell the two apart by `cxq-lnx-x64`.

## Where a macOS test runs

The flow is: every change under cx-darwin on Linux, batches on the real M4 Mac (at once for what
only a real Mac can test), GitHub CI at releases and as the fallback. The flow, the two conditions
a batch of tests must meet before it stops running on a real Mac for each change, and the list of
what stays on a real Mac are in `apps/cxemu/prd/305-5c-test-layers-and-macos-flow.md`. The rules
above and below describe what CI does today; they change only together with `ci.yml`.

## Changed checks run on the Macs

A pull request whose plan skips the macOS cells still runs every check it adds or changes
(`check-*.cx` outside `tools/`) natively on osx/arm64 and osx/x86_64, three times each. A changed
helper or fixture under `tests/` or `fixtures/` runs the checks that name it. A change under
`std/sys/`, or more than 20 checks, runs the whole osx/arm64 cell once instead. Only a check with a
`run` row in a manifest for that target runs (the others are logged "not run here", which is not a
pass), with the 90 s limit of a full cell. A failure or a time-out fails the cell; a Mac that cannot
be had is an infrastructure problem, never a pass.
Known limit: a helper that a check reaches only through a module is not found by name.

## When main turns red

A red check on main is first run again on the same commit. If it passes it was a flake: nothing is
reverted, and the check or the product gets an owner who fixes it within a day. If it fails again,
run that one check over each merge since the last green run to find the cause; 30 minutes after
that merge is known and no fix is green, revert only that merge, by a pull request whose commit
message has the line `CI: native-macos`. Its author repairs it in a new pull request.

## The cell plan of a pull request

`tools/check-ci-cell-plan.cx` picks, for a pull request, which tests the cells other than lnx/x86_64 run:
the packages and applications the change touches and everything that depends on them. lnx/x86_64, the
win32 and darwin user mode jobs and every run on main are unchanged. A change under std/, tools/,
.github/, pkgs/testx/, a facts table, a deleted or renamed file, or anything the planner cannot place
runs everything; so does the label `full-ci` (then re-run the jobs or push). Every run that is not a pull
request (a push to main or to a lane/ branch, the nightly run, a manual run) runs everything.
Two tests are never left out: `std/sys/tests/check-rlimit-limits.cx` and `pkgs/sshd/check-sshd.cx`.

The job log of `tools` lists the chosen directories with the reason, and every test left out is printed
as `SKIP ... not run (cell plan)`.

ci-ok of a pull request fails unless every cell has a green verdict on main that is at most 20 merges
old (a test failure or a job that ran out of time is red; `CI_MAIN` lines name
each cell). For osx/x86_64 that is the native cell of a push or, when the push left it out, the darwin
user mode job. The native osx/x86_64 cell (nightly or any run of main) must also be green and at most 36
hours old. A red native run holds until a newer native run of main (by hand counts) is green; a run
still going neither replaces the last finished one nor extends its 36 hours. The repair or
revert carries the line `CI: fixes-main` in its newest commit message; it runs every test and ci-ok lets
it through. For an old or missing verdict, run ci.yml on main. ci-ok only sees main as it was when it ran,
so whoever merges looks at main at that moment and waits if a cell is red.

A release or a change of the compiler floor needs a full green run of main at that commit.

## Downstream viewer tests for `pkgs/rfb`

`pkgs/rfb` serves the browser viewer page that a downstream product shows inside its own page (in a
frame). A change to what the web port sends or accepts (frame and origin headers, Host rules, the
page, the WebSocket upgrade) can break that product while every check in this repository stays green.
Before such a pull request merges, run the downstream browser viewer tests against the pull request's
commit: the product pins this repository by commit, so point its pin at the pull request head and run
its end-to-end browser tests (the viewer connects, input reaches the page). This is done by hand on
request and adds no workflow and no wait to other pull requests. A change to the web port's behaviour that an existing embedder could notice keeps the old
behaviour by default and adds an option that is off by default, so that the embedder keeps working until
it opts in; this alone does not replace the downstream run.
