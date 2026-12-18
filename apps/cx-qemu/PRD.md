# cx-qemu PRD and completion matrix

cx-qemu is a UTM-class virtual machine written in cx: the agents' headless "work computer"
(computer-use over MCP) and the six-target CI runner host. It incubates here (`pkgs/vm`,
`pkgs/rfb`, `pkgs/win`, `pkgs/os/objc`, `apps/cx-qemu`, `apps/cxq-runner`) and later moves to its
own repository `cx-qemu`.

- Plan (why, architecture, phases V0-V6, constraints, decisions):
  [company-dev-hub `docs/products/cx-qemu-agent-workstation-and-ci-plan.md`](https://github.com/partnernetsoftware/company-dev-hub/blob/main/docs/products/cx-qemu-agent-workstation-and-ci-plan.md).
  This file does not repeat the plan; it tracks **where each target stands now**.
- Agent contract for computer use: `apps/cx-qemu/COMPUTER-USE.md` (lands with PR #30).

## 1. The rule: one PR, one matrix update

This file is coupled to the code. **Any PR that changes the state of a cell below updates that
cell in the same PR**, with a link to the PR, workflow or check that proves it. A PR that lands
a feature, adds a target, opens a new lane, or breaks a cell that was green edits this file too.
Reviewers and the merging thread check this before merging. When a PR merges, the next PR that
touches cx-qemu (or the merging thread) turns its 🟡 into ✅ if the main-branch check is green.

Never mark a cell ✅ from a local run alone: ✅ needs the code on `main` and a check that runs it
(CI job, or a named manual run on a real host with its date when CI cannot reach the hardware).

## 2. Legend

| Mark | Meaning |
|---|---|
| ✅ | on `main` and tested (link = the check) |
| 🟡 | open PR, or on `main` but only partly tested (link = the PR) |
| ⬜ | not started |
| — | does not apply to this target |

## 3. Completion by guest target

Columns are the **guest** the job or the agent runs in. Host accelerators are in section 4.

| Feature | Linux x64 | Linux arm64 | Win x64 | Win arm64 | macOS arm64 | macOS x64 |
|---|---|---|---|---|---|---|
| Hardware-accelerated boot | ✅ KVM ([vm-kvm][vmkvm]) · 🟡 VZ + Rosetta on M4 ([#34]) | 🟡 KVM nested on M4 ([#26] merged; main check after [#43]); HVF accelerator only, no board on it yet ([#24]) | ⬜ no Windows boot in cx-qemu yet (WHP accelerator [#29]; image [#40]) | ⬜ (V4: arm64 UEFI + GICv3) | 🟡 VZ boots ([#34]) | 🟡 Rosetta inside the macOS arm64 guest; no x86_64 job run yet |
| Software CPU fallback | ✅ boots Linux ([vm-kvm][vmkvm] soft jobs, [#31]) | 🟡 CPU only, 28/28 unit checks; GICv3 + virt wiring and Linux boot not yet ([#39]) | ⬜ | ⬜ | — (macOS needs Apple hardware) | — |
| KVM: screen + keyboard/mouse | ✅ framebuffer, virtio input ([#15], [#19]) | 🟡 `--fb` framebuffer + virtio keyboard/tablet; no MCP on arm64 yet ([#26]) | ⬜ | ⬜ | 🟡 VZ screen + input via Apple VNC ([#34]) | 🟡 same VM as macOS arm64 |
| Accessibility tree | ✅ AT-SPI ([#15], [#19]) | 🟡 same agent, untested on arm64 | 🟡 UIA agent 24/24 on the hosted runner ([#17], [win-guest-agent][wga]); inside a VM only under Hyper-V ([#40]) | 🟡 UIA agent 24/24 on hosted windows-11-arm ([#17]); not in a VM | 🟡 AX agent ([#34]); in-guest tree waits on Accessibility approval | 🟡 same VM as macOS arm64 |
| Computer-use v2 (Unicode, clipboard, drag, recording) | 🟡 KVM e2e in CI ([#30]) | ⬜ needs the arm64 MCP server | 🟡 agent: clipboard, Unicode type, paste ([#30]) | 🟡 agent, same as Win x64 ([#30]) | ⬜ v1 tools only ([#34]) | ⬜ same VM as macOS arm64 |
| VNC / web viewer | ✅ `--vnc` / `--web` ([#18], [#20]) | ⬜ not wired into the arm64 `run` | ⬜ | ⬜ | 🟡 Apple VNC + Screen Sharing ([#34]) | 🟡 same VM as macOS arm64 |
| Snapshot / fast fork | ✅ snapshot 259 ms, fork 129 ms ([#28]) | ⬜ | ⬜ | ⬜ | 🟡 VZ save/restore, APFS clone ([#34]) | 🟡 same VM as macOS arm64 |
| Reusable image | ✅ cached noble rootfs ([#19]) | 🟡 CI-built kernel + initramfs ([#26]) | 🟡 builds in CI, first boot under Hyper-V 12/12 ([#40]) | 🟡 builds, cannot boot yet ([#40]) | 🟡 APFS clone of the UTM bundle ([#34]) | 🟡 same image as macOS arm64 |
| One-job GitHub runner | 🟡 e2e green in a private test repo ([#41]) | 🟡 target profile ([#41]); needs a board on HVF | ⬜ profile only ([#41]) | ⬜ profile only ([#41]) | ⬜ profile only ([#41]) | ⬜ waits on the cx v0.5.137 Mach-O fix |

Biggest gaps now: booting Windows (x64 then arm64) inside cx-qemu, the arm64 MCP/VNC path, and
wiring runners for all six targets on the M4 Pro.

## 4. Host accelerators

The same guest runs on whichever host has an accelerator; without one it falls back to the
software CPU (owner rule: use KVM/WHP/HVF when present, always keep a pure-cx fallback).

| Host | Accelerator | Software CPU (x86_64 guest) | Software CPU (arm64 guest) |
|---|---|---|---|
| Linux x86_64 | ✅ KVM ([vm-kvm][vmkvm]) | ✅ boots Linux ([vm-kvm][vmkvm]) | 🟡 [#39] |
| Linux arm64 | 🟡 KVM ([#26] merged, nested on M4; main check after [#43]; hosted arm64 runners have no `/dev/kvm`) | ✅ unit checks ([vm-kvm][vmkvm]) | 🟡 [#39] |
| macOS arm64 | 🟡 HVF ([#24]), 🟡 VZ ([#34]) | ✅ boots Linux on macos-15 ([vm-kvm][vmkvm]) | 🟡 [#39] |
| Windows x64 | 🟡 WHP ([#29], accelerator only; needs user-space PIC/PIT/IOAPIC) | ✅ boots Linux on windows-2022 ([vm-kvm][vmkvm]) | 🟡 [#39] |
| Windows arm64 | ⬜ WHP arm64 | ✅ unit checks on windows-11-arm ([vm-kvm][vmkvm]) | 🟡 [#39] |
| Vultr x86_64 (extra lanes) | ⬜ KVM on rented hosts | — | — |

## 5. Container track (long term)

Owner goal: the cx-qemu line surpasses VMware, Parallels, Docker and Podman, for VMs **and**
containers. The VM work above is the foundation; containers reuse it on hosts without a Linux
kernel (as Docker Desktop and `podman machine` do). Not in the plan's V0-V6 yet.

| Step | Scope | Linux host | macOS host | Windows host |
|---|---|---|---|---|
| C0 images | OCI image pull from registries, layer unpack, content store (pure cx: http, tar, gzip, sha256) | ⬜ | ⬜ | ⬜ |
| C1 runtime | OCI runtime: namespaces, cgroups v2, seccomp, overlay root (runc-class, Linux kernel needed) | ⬜ | — | — |
| C2 machine | a cx-qemu Linux guest that runs C1 for macOS/Windows hosts; virtio-fs shares, port forward over `vm.unet` | — | ⬜ | ⬜ |
| C3 CLI | `run/ps/exec/logs/pull/build` compatible enough for existing scripts; rootless by default | ⬜ | ⬜ | ⬜ |
| C4 compose + agents | multi-container stacks, and containers as cheap agent sandboxes next to full VMs | ⬜ | ⬜ | ⬜ |

## 6. Lanes

| Lane | PR | Covers |
|---|---|---|
| V1 Linux KVM + agent + MCP | [#15] [#19] | Linux x64 rows |
| Live screen | [#18] [#20] | VNC / web viewer |
| Windows UIA agent | [#17] | Windows accessibility |
| Snapshot / fork | [#28] | snapshot row |
| Software x86_64 CPU | [#31] | soft CPU, x86 |
| HVF accelerator | [#24] | macOS host |
| arm64 virt machine | [#26] (merged), [#43] nested job on main | Linux arm64 |
| WHP accelerator | [#29] | Windows host |
| Computer-use v2 | [#30] | computer-use row |
| VZ / macOS guests | [#34] | macOS columns, Linux + Rosetta |
| Software arm64 CPU + x86 decode cache | [#39] | soft CPU, arm64 |
| Windows images | [#40] | Windows image row |
| One-job runners | [#41] | runner row |

[vmkvm]: https://github.com/partnernetsoftware/cx-pkgs/actions/workflows/vm-kvm.yml?query=branch%3Amain
[wga]: https://github.com/partnernetsoftware/cx-pkgs/actions/workflows/win-guest-agent.yml?query=branch%3Amain
[#15]: https://github.com/partnernetsoftware/cx-pkgs/pull/15
[#17]: https://github.com/partnernetsoftware/cx-pkgs/pull/17
[#18]: https://github.com/partnernetsoftware/cx-pkgs/pull/18
[#19]: https://github.com/partnernetsoftware/cx-pkgs/pull/19
[#20]: https://github.com/partnernetsoftware/cx-pkgs/pull/20
[#24]: https://github.com/partnernetsoftware/cx-pkgs/pull/24
[#26]: https://github.com/partnernetsoftware/cx-pkgs/pull/26
[#43]: https://github.com/partnernetsoftware/cx-pkgs/pull/43
[#28]: https://github.com/partnernetsoftware/cx-pkgs/pull/28
[#29]: https://github.com/partnernetsoftware/cx-pkgs/pull/29
[#30]: https://github.com/partnernetsoftware/cx-pkgs/pull/30
[#31]: https://github.com/partnernetsoftware/cx-pkgs/pull/31
[#34]: https://github.com/partnernetsoftware/cx-pkgs/pull/34
[#39]: https://github.com/partnernetsoftware/cx-pkgs/pull/39
[#40]: https://github.com/partnernetsoftware/cx-pkgs/pull/40
[#41]: https://github.com/partnernetsoftware/cx-pkgs/pull/41

_Last verified against `main` and the open PRs: 2026-12-18._
