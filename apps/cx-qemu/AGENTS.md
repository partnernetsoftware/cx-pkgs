# apps/cx-qemu: rules for agents

- Status of every target lives in [PRD.md](PRD.md) (completion matrix). **A PR that changes the
  state of a matrix cell updates that cell in the same PR**, linking the PR or check that proves
  it. ✅ only for code on `main` with a check that runs it.
- The plan (architecture, phases, decisions) is company-dev-hub
  `docs/products/cx-qemu-agent-workstation-and-ci-plan.md`; keep PRD.md consistent with it.
- Clean room: no QEMU code; write from specifications and vendor docs.
- How to write cx: [docs/AGENT-GUIDE.md](../../docs/AGENT-GUIDE.md).
