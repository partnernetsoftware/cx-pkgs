# cxemu PRD and completion matrix

> **For internal development and research only.** `cxemu` is made for our own use, as a parallel replacement for
> GitHub-hosted CI runners. It is not a mature product: it has known gaps, and its interfaces, file formats and
> snapshots can change without notice. We advise others not to build a product or a commercial service on it.

cxemu is a UTM-class virtual machine written in cx: the agents' headless "work computer"
(computer-use over MCP) and the six-target CI runner host. It incubates here (`pkgs/vm`,
`pkgs/rfb`, `pkgs/win`, `pkgs/os/objc`, `apps/cxemu`, `apps/cxq-runner`) and later moves to its
own repository `cxemu`.

**Guiding principle (owner, 2026-12-18).** cxemu adapts to whatever acceleration the host
has (KVM accel, WHP, HVF, VZ) and, when none works, falls back to the pure-cx software CPU, with
no change for the user. The aim is the lightest possible virtualization, purpose-built for our
own development scenarios: one-job CI runners on six targets, agents' work computers, and
cross-target testing. Features earn their place by serving those scenarios.
（主人原话：自动适应各种加速，不行就退回 CPU，最大化实现轻量虚拟化，专服务于我们的开发场景。）

- Plan (why, architecture, phases V0-V6, constraints, decisions):
  [company-dev-hub `docs/products/cxemu-agent-workstation-and-ci-plan.md`](https://github.com/partnernetsoftware/company-dev-hub/blob/main/docs/products/cxemu-agent-workstation-and-ci-plan.md).
  This file does not repeat the plan; it holds **how the system is built now** (section 0) and
  **where each target stands now** (sections 3-4).
- Agent contract for computer use: [COMPUTER-USE.md](COMPUTER-USE.md).
- Control fast path (measured costs, techniques F1-F9, targets): [FASTPATH.md](FASTPATH.md).
