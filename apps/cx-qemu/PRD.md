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

CI rules for cx-qemu PRs (cx-pkgs `docs/CI.md`, PR #48): add no new workflows (extend the
existing ones); cx-qemu workflows carry `paths` filters; heavy end-to-end runs go on
`workflow_dispatch` or nightly, not on every push; no push-to-test loops (run checks locally,
push once). A matrix cell may cite a dispatch or nightly run as its check.

## 2. Legend

| Mark | Meaning |
|---|---|
| ✅ | on `main` and tested (link = the check) |
| 🟡 | open PR, or on `main` but only partly tested (link = the PR) |
| ⬜ | not started |
| — | does not apply to this target |

## 3. Completion by guest target

Columns are the **guest** the job or the agent runs in. Which host runs which guest, and how, is section 4.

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
| One-job GitHub runner | ✅ selftest on main ([cxq-runner][cxqr]) + e2e in a private test repo ([#45]) | 🟡 target profile ([#45]); needs a board on HVF | ⬜ profile only ([#45]) | ⬜ profile only ([#45]) | ⬜ profile only ([#45]) | ⬜ waits on the cx v0.5.137 Mach-O fix |

Biggest gaps now: booting Windows (x64 then arm64) inside cx-qemu, the arm64 MCP/VNC path, and
wiring runners for all six targets on the M4 Pro.

## 4. Cross support: host × guest

Rows are the machine cx-qemu runs on, columns the guest it boots. Each cell names the path and
its state. Paths: **KVM** (Linux), **WHP** (Windows Hypervisor Platform), **HVF**
(Hypervisor.framework), **VZ** (Virtualization.framework), **VZ+Rosetta** (arm64 Linux guest
running x86_64 programs through Rosetta for Linux: user mode only), **in-guest x64** (Windows on
arm64's own x64 emulation, or Rosetta inside a macOS guest: user mode only), **soft** (pure-cx
software CPU: `vm.x86`, `vm.a64`), **xlate** (plan V5, guest user mode to tape), **✖** impossible.
Owner rule: use the accelerator when present, always keep the soft path.

| Host \ Guest | Linux x64 | Linux arm64 | Win x64 | Win arm64 | macOS arm64 | macOS x64 |
|---|---|---|---|---|---|---|
| **Linux x64** | ✅ KVM ([vm-kvm][vmkvm]) · ✅ soft ([vm-kvm][vmkvm]) | 🟡 soft, CPU only ([#39]) | ⬜ KVM (V2) · ⬜ soft | ⬜ soft | ✖ Apple hardware only | ✖ Apple hardware only |
| **Linux arm64** | 🟡 soft (unit checks on ubuntu-24.04-arm; no boot run on this host) · ⬜ xlate | 🟡 KVM ([#26] merged, nested on M4; main check after [#43]) | ⬜ in-guest x64 (in a Win arm64 guest) · ⬜ soft | ⬜ KVM | ✖ | ✖ |
| **Win x64** | 🟡 WHP, accelerator only ([#29]) · ✅ soft, boots Linux on windows-2022 ([vm-kvm][vmkvm]) | 🟡 soft, CPU only ([#39]) | ⬜ WHP (needs user-space PIC/PIT/IOAPIC) · ⬜ soft | ⬜ soft | ✖ | ✖ |
| **Win arm64** | 🟡 soft (unit checks on windows-11-arm) · ⬜ xlate | ⬜ WHP arm64 · 🟡 soft, CPU only ([#39]) | ⬜ in-guest x64 · ⬜ soft | ⬜ WHP arm64 · ⬜ soft | ✖ | ✖ |
| **macOS arm64** (M4 Pro) | 🟡 VZ+Rosetta ([#34]) · ✅ soft, boots Linux on macos-15 ([vm-kvm][vmkvm]) | 🟡 VZ ([#34]) · 🟡 HVF, no board yet ([#24]) | ⬜ in-guest x64 (in a Win arm64 guest) · ⬜ soft | ⬜ HVF (V4: arm64 UEFI, GICv3) | 🟡 VZ ([#34]); max 2 per Mac | 🟡 in-guest x64: Rosetta in the macOS arm64 guest (pinned at macOS 27) |
| **macOS x64** (Intel Mac, none in fleet) | ⬜ HVF x86 · ⬜ soft | ⬜ soft | ⬜ HVF x86 · ⬜ soft | ⬜ soft | ✖ VZ macOS guests need Apple silicon | ⬜ not planned |

Reading it: every non-✖ cell should end with at least one ✅ path; the fleet needs the fastest
path per guest (M4 Pro: VZ / HVF; x86 Linux: KVM), and soft keeps the rest reachable.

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
| One-job runners | [#45] (merged) | runner row |

[vmkvm]: https://github.com/partnernetsoftware/cx-pkgs/actions/workflows/vm-kvm.yml?query=branch%3Amain
[cxqr]: https://github.com/partnernetsoftware/cx-pkgs/actions/workflows/cxq-runner.yml?query=branch%3Amain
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
[#45]: https://github.com/partnernetsoftware/cx-pkgs/pull/45

_Last verified against `main` and the open PRs: 2026-12-18._
