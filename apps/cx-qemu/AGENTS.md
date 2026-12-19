# apps/cx-qemu: rules for agents

- **PRD.md is generated, never committed and never edited.** Its source is the fragment files in
  [prd/](prd/): one file per section (`prd/NNN-name.md`) and one file per matrix cell
  (`prd/NNN-name-table/RRR-row/<column>.md`, columns 0 = first column), one file per row for the
  small tables (`*.row`). Edit only the fragments you change, then `cx tools/gen-prd.cx -- --write`
  to preview `PRD.md` (CI fails on a malformed fragment). A new section or row takes a free
  number between its neighbours (steps of 10). Layout details: header of `tools/gen-prd.cx`.
- Status of every target lives in the PRD completion matrix. **A PR that changes the
  state of a matrix cell updates that cell's file in the same PR**, linking the PR or check that
  proves it. ✅ only for code on `main` with a check that runs it.
- PRD section 0 (`prd/020-*` and the layer files) is the **living architecture**: a PR that adds a module, changes an
  interface (accel, machine, agent protocol, MCP tools) or reverses a design choice upserts that
  section in the same PR. Rewrite it to describe the system as it now is; no changelog entries.
- New technical term or acronym in the PRD or COMPUTER-USE.md: add a one-line entry as a new
  `.row` file in the matching `prd/*-terms-table/` in the same PR. Never write a bare "KVM": say *KVM accel* or *KVM control*.
- The plan (architecture, phases, decisions) is company-dev-hub
  `docs/products/cx-qemu-agent-workstation-and-ci-plan.md`; keep the PRD consistent with it.
- Clean room: no QEMU code; write from specifications and vendor docs.
- How to write cx: [docs/AGENT-GUIDE.md](../../docs/AGENT-GUIDE.md).
