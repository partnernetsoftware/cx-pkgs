## 1. The rule: one PR, one matrix (and architecture) update

This document is coupled to the code, and generated from the fragment files in `apps/cx-qemu/prd/`
(`cx tools/gen-prd.cx -- --write`; one file per section, one per matrix cell; never edit
`PRD.md`, it is not committed). **Any PR that changes the state of a cell below updates that
cell's file in the same PR**, with a link to the PR, workflow or check that proves it. A PR that
lands a feature, adds a target, opens a new lane, or breaks a cell that was green edits the
fragments too.
Reviewers and the merging thread check this before merging. When a PR merges, the next PR that
touches cx-qemu (or the merging thread) turns its 🟡 into ✅ if the main-branch check is green.

Never mark a cell ✅ from a local run alone: ✅ needs the code on `main` and a check that runs it
(CI job, or a named manual run on a real host with its date when CI cannot reach the hardware).

CI rules for cx-qemu PRs (cx-pkgs `docs/CI.md`, PR #49): add no new workflows (extend the
existing ones); cx-qemu workflows carry `paths` filters; heavy end-to-end runs go on
`workflow_dispatch` or nightly, not on every push; no push-to-test loops (run checks locally,
push once). A matrix cell may cite a dispatch or nightly run as its check.

Terms, including the two meanings of "KVM": see **Terms** above.
