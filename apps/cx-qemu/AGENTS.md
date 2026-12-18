# apps/cx-qemu: rules for agents

- Status of every target lives in [PRD.md](PRD.md) (completion matrix). **A PR that changes the
  state of a matrix cell updates that cell in the same PR**, linking the PR or check that proves
  it. ✅ only for code on `main` with a check that runs it.
- [PRD.md](PRD.md) section 0 is the **living architecture**: a PR that adds a module, changes an
  interface (accel, machine, agent protocol, MCP tools) or reverses a design choice upserts that
  section in the same PR. Rewrite it to describe the system as it now is; no changelog entries.
- New technical term or acronym in PRD.md or COMPUTER-USE.md: add a one-line entry to PRD.md
  **Terms** in the same PR. Never write a bare "KVM": say *KVM accel* or *KVM control*.
- The plan (architecture, phases, decisions) is company-dev-hub
  `docs/products/cx-qemu-agent-workstation-and-ci-plan.md`; keep PRD.md consistent with it.
- Clean room: no QEMU code; write from specifications and vendor docs.
- How to write cx: [docs/AGENT-GUIDE.md](../../docs/AGENT-GUIDE.md).
