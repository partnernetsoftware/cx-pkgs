# cxemu: whole machines

English | [中文](README_zh.md)

> **For internal development and research only.** `cxemu` is made for our own use, as a parallel replacement for
> GitHub-hosted CI runners. It is not a mature product: it has known gaps, and its interfaces, file formats and
> snapshots can change without notice. We advise others not to build a product or a commercial service on it.

`cxemu` starts a complete machine, with its own system inside, on Linux, macOS or Windows hosts, and lets an agent
or a CI job drive it. It is written in cx from public specifications, with no QEMU code.

It is not the tool for running a single program of another system: that is `cxsimu`
([cx-darwin](../cx-darwin/README.md), [cx-windows](../cx-windows/README.md), until now `cx-win32`).
[Section 0b](prd/025-0b-whole-machine-or-program-only.md) says which tool is for what.

- Plan, architecture and what works where: [prd/](prd/), one file per section.
  `cx -run tools/gen-prd.cx -- --write` joins them to `PRD.md`.
- Computer use by agents: [COMPUTER-USE.md](COMPUTER-USE.md). Snapshots: [SNAPSHOTS.md](SNAPSHOTS.md).
