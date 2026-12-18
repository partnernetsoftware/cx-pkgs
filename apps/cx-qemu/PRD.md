# cx-qemu PRD and completion matrix

cx-qemu is a UTM-class virtual machine written in cx: the agents' headless "work computer"
(computer-use over MCP) and the six-target CI runner host. It incubates here (`pkgs/vm`,
`pkgs/rfb`, `pkgs/win`, `pkgs/os/objc`, `apps/cx-qemu`, `apps/cxq-runner`) and later moves to its
own repository `cx-qemu`.

- Plan (why, architecture, phases V0-V6, constraints, decisions):
  [company-dev-hub `docs/products/cx-qemu-agent-workstation-and-ci-plan.md`](https://github.com/partnernetsoftware/company-dev-hub/blob/main/docs/products/cx-qemu-agent-workstation-and-ci-plan.md).
  This file does not repeat the plan; it tracks **where each target stands now**.
- Agent contract for computer use: [COMPUTER-USE.md](COMPUTER-USE.md).

## 1. The rule: one PR, one matrix update

This file is coupled to the code. **Any PR that changes the state of a cell below updates that
cell in the same PR**, with a link to the PR, workflow or check that proves it. A PR that lands
a feature, adds a target, opens a new lane, or breaks a cell that was green edits this file too.
Reviewers and the merging thread check this before merging. When a PR merges, the next PR that
touches cx-qemu (or the merging thread) turns its 🟡 into ✅ if the main-branch check is green.

Never mark a cell ✅ from a local run alone: ✅ needs the code on `main` and a check that runs it
(CI job, or a named manual run on a real host with its date when CI cannot reach the hardware).

CI rules for cx-qemu PRs (cx-pkgs `docs/CI.md`, PR #49): add no new workflows (extend the
existing ones); cx-qemu workflows carry `paths` filters; heavy end-to-end runs go on
`workflow_dispatch` or nightly, not on every push; no push-to-test loops (run checks locally,
push once). A matrix cell may cite a dispatch or nightly run as its check.

**Glossary: two different "KVM".** *KVM accel* = Linux's hypervisor (`/dev/kvm`), one of the
CPU accelerators next to WHP, HVF and VZ. *KVM control* = keyboard/video/mouse: the host-side
screen capture and key/pointer injection that computer-use drives, together with the guest's
accessibility tree (a11y). KVM control works the same over every accelerator and the soft CPU.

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
| Hardware-accelerated boot | ✅ KVM accel ([vm-kvm][vmkvm]) · 🟡 WHP on windows-2022 (backend from [#29], machine rebuilt on the UEFI PC in [#53]; job `whp` in [vm-kvm][vmkvm]) · 🟡 VZ+Rosetta on M4 ([#34]) | ✅ KVM accel nested on M4 ([#26], [#43]; [vm-kvm-arm64][vka] nightly, first green run by dispatch) · 🟡 HVF boots Ubuntu on M4 in 0.12 s ([#24]) · 🟡 VZ ([#34]) | 🟡 minimal Windows 11 image boots to the desktop on KVM accel via the cx UEFI PC (OVMF, ACPI, NVMe), guest agent ready on COM2 after 352 s; Linux through the same UEFI PC runs on every PR ([#53]; Windows jobs by dispatch in [vm-kvm][vmkvm]) | ⬜ V4: arm64 UEFI | 🟡 VZ boots macOS 26 headless on the M4 Pro, manual run 2026-12-18 ([#34]) | 🟡 Rosetta installed in the macOS arm64 guest ([#34]); no x86_64 job run yet |
| Software CPU fallback | ✅ boots Linux on 3 host OSes ([vm-kvm][vmkvm], [#31]) | 🟡 vm.a64 + GICv3 boot Ubuntu arm64 on an x86_64 host, no KVM accel ([#39]) | ⬜ | ⬜ | ✖ Apple hardware only | ✖ |
| Cross-target user mode (programs, no VM) | — native | ⬜ xlate (V5) | ⬜ | ⬜ | ⬜ cx-darwin arm64 | 🟡 cx-darwin: cx-built osx/x86_64 programs on Linux x86_64, 186/193 checks ([branch][cxdarwin]) |
| KVM control (keyboard/video/mouse) | ✅ framebuffer, virtio input ([#15], [#19]) | ✅ MCP on arm64, smoke 22/22 nested ([#43], [vm-kvm-arm64][vka]) | 🟡 UEFI PC: PS/2 keyboard + mouse, USB xHCI absolute tablet, `cx-qemu fw --mcp`; Linux-through-OVMF input e2e 18/18 + PS/2-only 17/17 (soft CPU, job kvm-fw-input); Windows run by dispatch job win-input ([#58]) | ⬜ | 🟡 VZ screen + keyboard/pointer via Apple VNC, cmd shortcuts ([#34]) | 🟡 same VM as macOS arm64 |
| Accessibility tree | ✅ AT-SPI ([#15], [#19]) | 🟡 cxqga builds for arm64 ([#43]); a11y untested there | 🟡 UIA agent 24/24 on the hosted runner ([#17], [win-guest-agent][wga]); in a VM only under Hyper-V ([#40]) | 🟡 UIA agent 24/24 on hosted windows-11-arm ([#17]); not in a VM | 🟡 AX agent in the VM: tree, find, invoke, set_value/get_value on TextEdit; Accessibility granted with no owner input; schema check covers qax ([#34], manual run 2026-12-18) | 🟡 same VM as macOS arm64 |
| Computer-use v2 (Unicode, clipboard, drag, recording) | 🟡 [#30] merged; its KVM-accel desktop e2e passed on the PR, main run pending ([vm-kvm][vmkvm]) | 🟡 v1 tools green on arm64; v2 tools not exercised there yet ([#30], [#43]) | 🟡 agent clipboard/Unicode/paste green on main ([win-guest-agent][wga]); MCP tools on the UEFI PC (`cx-qemu fw --mcp`, [#58]), Windows VM run pending | 🟡 agent green on main on windows-11-arm ([win-guest-agent][wga]); no VM yet | 🟡 all v2 tools in the VM: Chinese/emoji typing and paste (CGEvent Unicode), clipboard round trip, drag, holds, key_down/up, screen_diff, screen_stable, recording ([#34], manual run 2026-12-18) | 🟡 same VM as macOS arm64 |
| VNC / web viewer | ✅ `--vnc` / `--web` ([#18], [#20]) | ✅ `--vnc` / `--web` on arm64, smoke 10/10 nested ([#43], [vm-kvm-arm64][vka]) | 🟡 `cx-qemu fw --vnc` / `--web` ([#58]) | ⬜ | 🟡 Apple VNC + Screen Sharing ([#34]) | 🟡 same VM as macOS arm64 |
| Snapshot / fast fork | ✅ snapshot 259 ms, fork 129 ms on KVM accel ([#28]) | ⬜ | ⬜ | ⬜ | 🟡 VZ save/restore, APFS clone ([#34]); fork timing not measured yet | 🟡 same VM as macOS arm64 |
| Reusable image | ✅ cached noble rootfs ([#19]) | 🟡 CI-built kernel + initramfs ([#26]) | ✅ [#40] merged; Hyper-V first boot 16/16 (dispatch job, release `winimg-x64-20261218-50251831946` in [cxq-images][cxqimg]) | 🟡 builds ([#40]); boot unverified | 🟡 APFS clone of a UTM bundle; `reset_password` makes a per-clone admin (password only in the host-side guest.secret), root agent for exec; image archived on the owner's disk ([#34]) | 🟡 same image as macOS arm64 |
| One-job GitHub runner | ✅ selftest on main ([cxq-runner][cxqr]) + e2e in a private test repo ([#45]) | 🟡 target profile ([#45]); board on HVF in [#24] | ⬜ profile only ([#45]) | ⬜ profile only ([#45]) | ⬜ profile only ([#45]) | ⬜ waits on the cx v0.5.137 Mach-O fix; cx-darwin covers checks meanwhile |

Biggest gaps now: booting Windows (x64 then arm64) inside cx-qemu, and landing the open
PRs (section 6) so that 🟡 cells can turn ✅.

## 4. Cross support: host × guest

Rows are the machine cx-qemu runs on, columns the guest it boots. Each cell names the path and
its state. Paths: **KVM accel** (Linux), **WHP** (Windows Hypervisor Platform), **HVF**
(Hypervisor.framework), **VZ** (Virtualization.framework), **VZ+Rosetta** (arm64 Linux guest
running x86_64 programs through Rosetta for Linux: user mode only), **in-guest x64** (Windows on
arm64's own x64 emulation, or Rosetta inside a macOS guest: user mode only), **soft** (pure-cx
software CPU: `vm.x86`, `vm.a64`), **xlate** (plan V5, guest user mode to tape), **cx-darwin** (macOS programs on a Linux kernel by
syscall translation, no VM), **✖** impossible.
Owner rule: use the accelerator when present, always keep the soft path.

| Host \ Guest | Linux x64 | Linux arm64 | Win x64 | Win arm64 | macOS arm64 | macOS x64 |
|---|---|---|---|---|---|---|
| **Linux x64** | ✅ KVM accel ([vm-kvm][vmkvm]) · ✅ soft ([vm-kvm][vmkvm]) | 🟡 soft, boots Ubuntu arm64 ([#39]) | 🟡 KVM accel, UEFI PC boots the Windows image to the desktop ([#53]; dispatch jobs in [vm-kvm][vmkvm]) · ⬜ soft (UEFI PC boots Linux on soft; Windows not tried) | ⬜ soft | ✖ Apple hardware only | ✖ full OS · 🟡 cx-darwin user mode, 186/193 ([branch][cxdarwin]) |
| **Linux arm64** | 🟡 soft (unit checks on ubuntu-24.04-arm; no boot run here) · ⬜ xlate | ✅ KVM accel nested on M4 ([#26], [#43]; [vm-kvm-arm64][vka]) · 🟡 soft ([#39]) | ⬜ in-guest x64 (in a Win arm64 guest) · ⬜ soft | ⬜ KVM accel · ⬜ soft | ✖ | ✖ full OS · ⬜ cx-darwin needs vm.a64 user mode |
| **Win x64** | 🟡 WHP + user-space PIC/PIT/APIC/I-O APIC (backend from [#29], machine in [#53]; job `whp`) · ✅ soft, boots Linux on windows-2022 ([vm-kvm][vmkvm]) | 🟡 soft ([#39]; not run on this host) | ⬜ WHP · ⬜ soft | ⬜ soft | ✖ | ✖ |
| **Win arm64** | 🟡 soft (unit checks on windows-11-arm) · ⬜ xlate | ⬜ WHP arm64 · 🟡 soft ([#39]; unit checks only here) | ⬜ in-guest x64 · ⬜ soft | ⬜ WHP arm64 · ⬜ soft | ✖ | ✖ |
| **macOS arm64** (M4 Pro) | 🟡 VZ+Rosetta ([#34]) · ✅ soft, boots Linux on macos-15 ([vm-kvm][vmkvm]) | 🟡 HVF boots Ubuntu ([#24]) · 🟡 VZ ([#34]) | ⬜ in-guest x64 (in a Win arm64 guest) · ⬜ soft | ⬜ HVF (V4: arm64 UEFI) | 🟡 VZ ([#34]); max 2 per Mac | 🟡 in-guest x64: Rosetta in the macOS arm64 guest (pinned at macOS 27) |
| **macOS x64** (Intel Mac, none in fleet) | ⬜ HVF x86 · ⬜ soft | ⬜ soft | ⬜ HVF x86 · ⬜ soft | ⬜ soft | ✖ VZ macOS guests need Apple silicon | ⬜ not planned |

Reading it: every non-✖ cell should end with at least one ✅ path; the fleet needs the fastest
path per guest (M4 Pro: VZ / HVF; x86 Linux: KVM accel), and soft keeps the rest reachable.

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

## 6. Priorities (reviewed 2026-12-18)

1. **Land the open PRs before new features.** Several cx-qemu PRs are open and several touch the
   same files (`pc.cx`, `cqvirt.cx`, `cqmcp.cx`). Merge order ([#30], [#43], [#40] done): [#39] soft CPUs → [#24] HVF board → [#29] WHP machine → [#34] VZ/macOS → [#53]
   UEFI PC. Each merge turns its 🟡 cells ✅ in the same PR (section 1).
2. **Windows x64 boot is the critical path.** [#53] boots the [#40] image to the desktop on KVM accel
   (UEFI firmware image, ACPI tables, NVMe); next input devices ([#58]), then the same boot on WHP, which
   [#29] already gives a PC machine. Then UIA computer-use in that VM.
3. **Windows arm64 (V4) can start before HVF work is free:** develop arm64 UEFI boot on the soft
   arm64 CPU ([#39]) in hosted CI, then move it to HVF on the M4 Pro.
4. **Cross-target user mode is cheaper than V5.** cx-darwin already runs 96% of osx/x86_64 checks
   on Linux. Extend it to osx/arm64 (Linux arm64 kernel, and vm.a64 user mode on x86_64) before
   the full tape-based xlate; it covers the macOS cells while Mac capacity is 2 VMs.
5. **Runners next:** Linux arm64 (HVF board from [#24]) and macOS guests ([#34]) are the
   cheapest runner cells to turn green after Linux x64.
6. **Snapshot beyond KVM accel:** VZ save/restore and soft-CPU snapshot, so forks work on the M4 Pro.
7. **Containers:** start C0 (OCI pull, pure cx) only after V2 boots, as a small lane.

## 6a. CI runner adoption

How cx and cx-pkgs CI cells move onto cxq-runner VMs: `apps/cxq-runner/ADOPTION.md` (branch
`claude/cxq-runner-ci-fold`, PR after the cx v0.5.137 window). Order agreed with cc (mailbox #9):
1) cx-pkgs lnx/arm64 on the M4 Pro (VZ arm64 Linux guest); 2) cx Linux x86_64 lanes and cx-pkgs
lnx/x86_64 on an x86 KVM-accel host (Vultr); 3) osx/x86_64 + osx/arm64 via macOS guests on the
M4 Pro; 4) cx linux-arm64; 5) cx-pkgs Windows cells. Each move: shadow for 10 pushes, then flip a
per-cell repo variable; fallback = flip back. The runner row above changes in the PR that wires
each stage.

## 7. Lanes

| Lane | PR | Covers |
|---|---|---|
| V1 Linux KVM accel + agent + MCP | [#15] [#19] | Linux x64 rows |
| Live screen | [#18] [#20] | VNC / web viewer |
| Windows UIA agent | [#17] | Windows accessibility |
| Snapshot / fork | [#28] | snapshot row |
| Software x86_64 CPU | [#31] | soft CPU, x86 |
| HVF accelerator + arm64 virt on HVF | [#24] | macOS host, Linux arm64 |
| arm64 virt machine | [#26] (merged) | Linux arm64 |
| arm64 MCP + VNC, nightly nested e2e | [#43] (merged) | Linux arm64 screen rows |
| cx-darwin (macOS programs on Linux) | [branch][cxdarwin] | cross-target user mode |
| WHP accelerator + x86 PC and UEFI PC on WHP | [#53] (takes over [#29]) | Windows host |
| Computer-use v2 | [#30] (merged) | computer-use row |
| VZ / macOS guests | [#34] | macOS columns, Linux + Rosetta |
| Software CPUs: x86 decode cache, vm.a64, GICv3, arm64 on any host | [#39] | soft CPU rows |
| Windows images | [#40] (merged) | Windows image row |
| UEFI PC (OVMF, PCI, ACPI, NVMe, display) | [#53] | Win x64 boot |
| UEFI PC input + MCP (PS/2, USB xHCI tablet, `fw --mcp/--vnc`) | [#58] | Win x64 KVM control, VNC, computer-use |
| One-job runners | [#45] (merged) | runner row |

[vmkvm]: https://github.com/partnernetsoftware/cx-pkgs/actions/workflows/vm-kvm.yml?query=branch%3Amain
[cxqr]: https://github.com/partnernetsoftware/cx-pkgs/actions/workflows/cxq-runner.yml?query=branch%3Amain
[cxdarwin]: https://github.com/partnernetsoftware/cx-pkgs/tree/claude/project-thread-57oa6k/apps/cx-darwin
[#53]: https://github.com/partnernetsoftware/cx-pkgs/pull/53
[#58]: https://github.com/partnernetsoftware/cx-pkgs/pull/58
[cxqimg]: https://github.com/partnernetsoftware/cxq-images/releases
[vka]: https://github.com/partnernetsoftware/cx-pkgs/actions/workflows/vm-kvm-arm64.yml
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
