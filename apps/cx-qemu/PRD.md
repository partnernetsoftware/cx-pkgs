# cx-qemu PRD and completion matrix

cx-qemu is a UTM-class virtual machine written in cx: the agents' headless "work computer"
(computer-use over MCP) and the six-target CI runner host. It incubates here (`pkgs/vm`,
`pkgs/rfb`, `pkgs/win`, `pkgs/os/objc`, `apps/cx-qemu`, `apps/cxq-runner`) and later moves to its
own repository `cx-qemu`.

**Guiding principle (owner, 2026-12-18).** cx-qemu adapts to whatever acceleration the host
has (KVM accel, WHP, HVF, VZ) and, when none works, falls back to the pure-cx software CPU, with
no change for the user. The aim is the lightest possible virtualization, purpose-built for our
own development scenarios: one-job CI runners on six targets, agents' work computers, and
cross-target testing. Features earn their place by serving those scenarios.
（主人原话：自动适应各种加速，不行就退回 CPU，最大化实现轻量虚拟化，专服务于我们的开发场景。）

- Plan (why, architecture, phases V0-V6, constraints, decisions):
  [company-dev-hub `docs/products/cx-qemu-agent-workstation-and-ci-plan.md`](https://github.com/partnernetsoftware/company-dev-hub/blob/main/docs/products/cx-qemu-agent-workstation-and-ci-plan.md).
  This file does not repeat the plan; it holds **how the system is built now** (section 0) and
  **where each target stands now** (sections 3-4).
- Agent contract for computer use: [COMPUTER-USE.md](COMPUTER-USE.md).
- Control fast path (measured costs, techniques F1-F9, targets): [FASTPATH.md](FASTPATH.md).

## 0. Architecture (living: upsert in the PR that changes it)

Five layers, all pure cx, written from public specifications and vendor documentation, no QEMU
code. Each item says where it lives: **main**, an open **PR**, or a **branch**. When a PR changes
a layer (new module, new interface, a design choice reversed), it edits this section in the same
PR, so this stays a description of the system as it is, not a history.

```
 5 apps        cx-qemu (CLI + MCP)   cxq-runner   cx-ctr   winimg   cx-darwin
 4 control     KVM control (screen, keys, pointer, displays, VNC/web, stream) + guest agents (a11y) -> MCP
 3 host svc    network (TAP / user NAT)   snapshot / CoW fork   cross-OS user mode
 2 machines    x86 PC (direct boot | UEFI)   arm64 virt (DT | UEFI)   devices (virtio, NVMe, PS/2, xHCI)
 1 CPU         accel interface: KVM accel | WHP | HVF | VZ | soft (interpreter + block translator)
```

### Layer 1: CPU execution (swappable accelerators)

- **One accel interface per architecture.** The machine model never calls a hypervisor directly:
  x86 `vm.pc` picks KVM accel / soft on main, + WHP in [#53] (`vmp_create_accel`, `--accel auto|kvm|whp|soft`,
  auto = fastest that opens); arm64 `vm.virt` talks to `vma_accel` (map / dirty / spi / set_reg /
  run / close), filled by `vm.virtkvm` (KVM accel), `vm.virthvf` (HVF) or `vm.virtsoft` (soft).
  Owner rule: use hardware acceleration when present, always keep the soft path.
- **KVM accel** `pkgs/vm/kvm.cx` (main): x86 and arm64 hosts, in-kernel irqchip / vGICv3.
- **WHP** `pkgs/vm/whp.cx` ([#53], backend first written in [#29]): WinHvPlatform.dll loaded at run
  time. WHP is used without its irqchip, so on WHP the machine is the soft machine with another
  CPU: the PIC/PIT/I/O APIC/LAPIC of `vm.pcdev` run in user space, the loop injects their vectors
  and mirrors CR8 into the LAPIC priority, MMIO exits in long mode are decoded (x86 MOV decoder),
  and everything else (string port I/O, 16/32-bit code) is finished by one `vm.x86` step on the
  vCPU's registers. A kicker thread cancels the vCPU every millisecond for timers and host I/O.
  With `--smp N` ([#98]) there is one local APIC per vCPU in `vm.pcdev`; I/O APIC entries, MSIs and
  IPIs go by destination, and INIT / start-up IPIs park and start the APs (`vmp_whp_switch`).
- **HVF** `pkgs/vm/hvf.cx` + `virthvf.cx` ([#24]): Hypervisor.framework via `sys.dl` from the dyld
  cache (no linking), in-kernel GICv3 (macOS 15+), needs the `com.apple.security.hypervisor`
  entitlement (ad-hoc sign).
- **VZ** `pkgs/vm/vz.cx` + `pkgs/os/objc.cx` (main, #34): Virtualization.framework through the ObjC
  runtime from cx. The only route to macOS guests (Apple silicon, max 2 per Mac), and Linux arm64
  guests with **Rosetta for Linux**, which is how the M4 Pro runs x86_64 Linux user code fast.
- **Soft CPUs**: `vm.x86` (main: interpreter, MMU + soft TLB, long mode; decode cache + iTLB in
  [#39]); `vm.x86bt` block translator, guest blocks re-encoded as host x86_64 code with inline
  soft-TLB lookups, block chaining, interpreter as fallback per instruction and as oracle; runs on
  x86_64 hosts (SysV and Win64 ABI probed at run time), other hosts interpret ([#73]: Ubuntu kernel
  boot 145 s -> 5.5 s); `vm.a64` arm64 CPU (EL0/EL1, VMSAv8-64) + `vm.gic3` ([#39]);
  both guests on arm64 Linux and Windows hosts ([#61]); `vm.a64bt` is the same kind of translator
  for arm64 guests on x86_64 hosts, one block cache per mode (EL0, EL1 with SP_EL0 or SP_EL1,
  with and without PAN) ([#94]: Ubuntu arm64 boot 40 s -> 7 s, guest uptime 18.6 s -> 1.7 s).

### Layer 2: machines and devices

- **x86 PC, direct Linux boot** `vm.pc` + `vm.pcboot` + `vm.pcdev` (main): bzImage + initrd, 8259,
  8254, xAPIC, UART (`vm.uart`).
- **x86 PC, UEFI** `vm.pcfw` + `vm.pci` + `vm.acpi` + `vm.fwcfg` + `vm.nvme` ([#53]): stock OVMF,
  PCI host/ISA/PM bridges, ACPI tables via the fw_cfg loader, user-space I/O APIC, NVMe with
  MSI-X, display with EDID. Runs on KVM accel, WHP and soft (Linux through OVMF on all three);
  boots the minimal Windows 11 image to the desktop on KVM accel and on WHP ([#84]). On WHP the
  guest is told the APIC timer always runs (CPUID leaf 6), which the Windows HAL needs. `--smp N`
  (1..8, KVM accel, [#84]): vCPUs take turns on one host thread, one 1 ms tick each; MADT, DSDT and
  fw_cfg carry the count; the soft CPU keeps one vCPU; snapshots refuse more than one. On WHP
  ([#98]) the same flag makes one WHP vCPU per CPU, each with its own user-space local APIC; the
  APs stay parked until the guest sends INIT and start-up IPIs; vCPUs take turns on one thread.
- **arm64 virt** `vm.virt` + `vm.fdt` + `vm.pl011` (main): GICv3 layout, PL011 console and agent
  UART, PL031 RTC, PSCI, simple-framebuffer; SMP `--smp N` ([#57]).
- **arm64 virt, UEFI** `vm.virtfw` + `vm.acpiarm` over `vm.virt` ([#85]; `cx-qemu fw --arch arm64`,
  in the cx-qemu-fw program): stock AAVMF in flash bank 0, variable store in bank 1 (`--vars`),
  fw_cfg over MMIO, PCI host with ECAM (shares `vm.pci`, `vm.nvme` with the UEFI PC), ACPI for
  arm64 (PSCI, GICv3, PL011, PCI), ramfb display. The guest agent of Windows uses the second
  PL011 (Windows on Arm has no 16550 driver). Linux through AAVMF runs on soft in CI; Windows 11
  arm64 reaches the desktop on HVF. The soft arm64 CPU gained what Windows needs: LSE atomics,
  a PMU cycle counter, first-level tables smaller than a page.
- **Devices**: virtio-mmio `vm.virtio`, `vm.vblk` (CoW overlay in [#55]), `vm.vnet`,
  `vm.vinput` (main); `vm.vgpu` virtio-gpu with hot-plug monitors ([#52]); `vm.i8042` PS/2 and
  `vm.xhci` USB tablet for firmware guests ([#58]).

### Layer 3: host services

- **Network** `vm.tap` and `vm.unet` (main): user-mode NAT (ARP, DHCP, DNS, UDP NAT, TCP
  termination) needs no root and works on macOS hosts.
- **Snapshot / fork** (main #28, arm64 #54): state records + sparse RAM; forks map RAM
  `MAP_PRIVATE` copy-on-write, so N forks share one image (fork answers in ~0.13 s on KVM accel).
  Soft-CPU snapshots (x86_64 PC and arm64 virt via `vmas` save/load) and CoW fork disks in [#55]
  (x86 fork 0.37 s vs 143 s boot; arm64 0.28 s vs 29 s). The UEFI PC ([#86]) saves its platform
  through the machine's `ext_save`/`ext_load` hooks (records `PCFW`, `PCIB`: PCI configuration
  plus each device's `pci_dev.snap`), and NVMe disks fork as CoW overlays over the vm.vblk image layer.
- **Cross-OS user mode** `vm.xnu` / `vm.xnuemu` / `apps/cx-darwin` ([#64]): runs cx-built macOS
  programs on Linux with no VM: Mach-O loader + Darwin syscall/signal translation. osx/x86_64 on
  x86_64 hosts traps syscalls with SUD (190/193 checks); osx/arm64 on arm64 hosts patches
  `svc #0x80` to `brk`; osx/arm64 on x86_64 hosts runs on the `vm.a64` soft CPU in user mode
  (flat guest = host addresses, svc to a VBAR stub, 151/191 checks, the rest mostly timeouts at
  ~30 MIPS interpreted; the `vm.a64bt` translator ([#94]) can run it, wiring is the cx-darwin lane's). Cheaper than plan V5 (tape-based xlate).

### Layer 4: agent control (computer use)

- **KVM control** (keyboard/video/mouse, host side, works over every accelerator and the soft
  CPU): framebuffer capture, virtio/PS/2/xHCI input injection, timed input scripts `cqcu.cx`
  (main); live screen `pkgs/rfb` VNC server + browser viewer, `cqscreen.cx` (main); RFB client for
  Apple's VZ VNC `rfb.client` (main); multi-monitor + low-latency binary stream `cqstream.cx` ([#52]).
- **Control fast path** ([FASTPATH.md](FASTPATH.md)): the control layer takes from the hypervisor
  what it already knows instead of asking the guest OS. `cqdirty.cx` turns the dirty-page log of
  the framebuffer into generations that every screen reader shares (screenshot mirror,
  `screen_diff`, `wait_for`, recorder: an idle screen costs no pixel read); `cqfpng.cx` is the
  screenshot encoder (the general PNG encoder stalled the vCPU 0.2 s a shot); `vmp_kick` ends the
  vCPU's turn the moment a request, a stream client's message or an agent reply arrives. The Linux guest agent talks over a
  virtio console port (`vm.vcon`, `/dev/vport<N>p0`: whole buffers per exit) and falls back to
  COM2. Exact and on by default on KVM
  accel; other accelerators and the soft CPU use the same code with full reads until their
  write logs are proven exact. `tests/bench-control.cx` measures every tool from the agent side.
- **Guest agents** (same JSON-lines protocol): `cxqga` Linux (AT-SPI over `pkgs/dbus`, XTEST
  Unicode typing `qinput.cx`), `cxqga-win` (UIA over raw COM, `pkgs/win`), `cxqga-mac` (AX,
  `qax.cx`, `qmin.cx`) (main). **One accessibility schema** for all three:
  `a11y-schema.tsv` (UIA control types canonical), enforced by `check-a11y-schema.cx`.
- **MCP**: `cqmcp.cx` (x86 and arm64 machines, main; the UEFI PC through `cx-qemu fw --mcp`, with
  guest resets restarting the machine inside one session, [#58]) and `cqmac.cx` (VZ, main) expose the same tool
  names; contract in [COMPUTER-USE.md](COMPUTER-USE.md) (computer-use v2).

### Layer 5: applications

- `cx-qemu` (`apps/cx-qemu/cx-qemu.cx`, `cqvirt.cx`, `cqmac.cx`): run / mcp / selftest / macos
  run|mcp|clone. `fw` and `fw-disk` (the UEFI PC, `cqfw.cx`) are the program `cx-qemu-fw`, which
  `cx-qemu` runs from its own directory ([#53]): one program with everything is over the arm64
  compiler's limit of 2048 functions.
- `cxq-runner` (`apps/cxq-runner`, main): a fresh VM per GitHub job, JIT runner config, in-VM fork
  guard (`guest/cxrinit.cx`, `cxq-fork-guard.cx`, `cxqpol.cx`); M4 Pro VZ pool mode in [#78];
  adoption order in section 6a.
- `cx-ctr` (`apps/cx-ctr` + `pkgs/ctr`, [#56]): OCI pull, layer store, Linux namespaces and cgroups
  runtime (container track C0/C1): rootless by default (user namespace), overlay root, pivot_root,
  cgroup v2 limits. On macOS and Windows hosts the same CLI will drive cx-ctr inside a small cx-qemu
  Linux guest over the guest-agent channel (C2 design in `apps/cx-ctr/README.md`).
- `winimg` (`apps/cx-qemu/winimg`, main): offline-built minimal Windows images from evaluation ISOs;
  disks published privately in `cxq-images`.
- `cx-darwin` (layer 3, [#64]).

## Terms (living: a PR that introduces a term adds it here)

One line each, for every acronym and project term used in this file. Plain words win: when a term
here is ambiguous, write the qualified form (for example never a bare "KVM").

**Two different "KVM"**
| Term | Meaning |
|---|---|
| KVM accel | Linux Kernel-based Virtual Machine (`/dev/kvm`): the Linux hypervisor, one of the CPU accelerators next to WHP, HVF and VZ |
| KVM control | keyboard / video / mouse: host-side screen capture and key/pointer injection that computer use drives, with the guest's accessibility tree; works the same over every accelerator and the soft CPU |

**CPU execution**
| Term | Meaning |
|---|---|
| accel | the swappable CPU executor under a machine: KVM accel, WHP, HVF, VZ or soft (`--accel`) |
| WHP | Windows Hypervisor Platform: Windows' user-mode hypervisor API (WinHvPlatform.dll) |
| HVF | Hypervisor.framework: Apple's low-level hypervisor API on macOS (we drive arm64 vCPUs with it) |
| VZ | Virtualization.framework: Apple's high-level VM API; the only route to macOS guests |
| Rosetta / VZ+Rosetta | Apple's x86_64-to-arm64 translator; inside a macOS guest, or shared into an arm64 Linux guest by VZ (user mode only) |
| in-guest x64 | x86_64 programs run by the guest OS's own emulation (Windows on arm64, Rosetta in macOS) |
| soft | pure-cx software CPU (`vm.x86`, `vm.a64`): runs when no accelerator is available |
| BT / block translator | the soft CPU turns a guest basic block into host machine code once, then reruns it (`vm.x86bt`, `vm.a64bt`); a kind of JIT |
| JIT | just-in-time compilation; also GitHub's "JIT runner config", a one-job runner registration token |
| xlate | plan phase V5: guest user-mode code translated to cx tape |
| TLB / iTLB | translation lookaside buffer: cache of guest virtual-to-physical page lookups (i = instruction fetch) |
| MMU | memory management unit: page tables and permissions |
| MIPS | million guest instructions per second (soft CPU speed) |
| EL0 / EL1 | arm64 exception levels: user / kernel |
| SMP | several vCPUs in one guest (`--smp N`) |
| AP / BSP | application processor / bootstrap processor: CPU 0 runs first, the others (APs) wait parked until the guest sends them INIT and a start-up IPI |
| IPI | inter-processor interrupt: a CPU writes the local APIC's interrupt command register to send an interrupt (or INIT, or a start-up message) to other CPUs |
| vCPU | a guest CPU as the accelerator runs it |
| irqchip | the interrupt controllers of a machine as the hypervisor emulates them itself; without one, cx-qemu runs them in user space (`vm.pcdev`) |
| CR8 | x86_64 control register holding the task priority: interrupts at or below it wait; the same value as the LAPIC's priority register |
| kicker | host thread that stops a WHP vCPU every millisecond so the run loop can serve timers and host I/O |

**Control fast path**
| Term | Meaning |
|---|---|
| dirty-page log | the hypervisor's record of which guest memory pages were written since it was last read (KVM accel: `KVM_GET_DIRTY_LOG`); read-and-clear |
| generation (cqdirty) | a counter stamped on each framebuffer page when it is written, so several readers can each ask "what changed since I last looked" |
| mirror | the server's RGBA copy of the screen, kept current by re-reading only written rows |
| kick | ending the vCPU's turn early so the host can act (`vmp_kick`; SIGIO + `kvm_run.immediate_exit` on KVM accel) |
| turn | one stretch of guest execution between two looks at host work (requests, input, waits) |
| agent port | the virtio console port (`vm.vcon`, multiport, not a console) that carries the guest agent protocol; `/dev/vport<N>p0` in a Linux guest |
| VMI | virtual machine introspection: reading guest OS structures from guest memory, without an agent |

**Machines, firmware, devices**
| Term | Meaning |
|---|---|
| PC | the x86 machine model (`vm.pc`): chips and buses of a standard PC |
| virt | the arm64 machine model (`vm.virt`), shaped after the common arm64 "virt" board |
| UEFI | Unified Extensible Firmware Interface: the firmware standard Windows and modern OSes boot from |
| OVMF / AAVMF | open-source UEFI firmware builds (EDK2) for x86_64 / arm64 VMs; we ship them in images, not in cx.com |
| ACPI | Advanced Configuration and Power Interface: tables describing hardware, plus power-off (S5) |
| fw_cfg | firmware configuration device: how the VMM hands files and ACPI tables to OVMF |
| ramfb | the simplest firmware display: the guest tells the VMM through fw_cfg where its framebuffer is in RAM |
| PMU | performance monitoring unit of the CPU; Windows on Arm needs its cycle counter to boot |
| LSE | Large System Extensions: the atomic instructions of Armv8.1 that Windows 11 requires |
| PCI | the device bus (config space, BARs); MSI / MSI-X = interrupts sent as memory writes |
| NVMe | NVM Express: the PCI disk controller standard Windows boots from |
| AHCI | SATA disk controller standard (alternative to NVMe) |
| virtio | standard paravirtual devices (blk disk, net, input, gpu), here over MMIO |
| MMIO | memory-mapped I/O: device registers at guest physical addresses |
| PIC / PIT / APIC / LAPIC / I/O APIC | x86 interrupt controller (8259), timer (8254), advanced interrupt controllers (local per CPU, I/O for devices) |
| GIC / GICv3 | Arm Generic Interrupt Controller, version 3 |
| PSCI | Arm Power State Coordination Interface: CPU on/off, power off |
| DT / FDT | devicetree (flattened): arm64 hardware description passed to the kernel |
| PL011 / PL031 | Arm PrimeCell UART / real-time clock |
| UART / RTC | serial port / real-time clock |
| PS/2 / i8042 | legacy keyboard and mouse controller |
| xHCI | USB 3 host controller; we attach a USB tablet (absolute pointer) to it |
| HID tablet | USB Human Interface Device reporting absolute positions 0..32767: exact pointer pixels with inbox drivers |
| input sink | `vm.vinput` mode that hands host key/pointer events to a non-virtio device (PS/2, USB tablet) |
| EDID | display identification data (monitor resolutions) |
| CoW | copy-on-write: forks share RAM / disk until they write |
| CoW fork disk (overlay) | a fork's disk as an overlay file over the snapshot's read-only `disk.img`: 4 KiB clusters copied up on first write, map in `OVERLAY.map` (`vm.vblk` `vbk_open_cow`) |
| APFS clone | macOS file-system copy-on-write clone (instant VM copies) |

**Host services, control, apps**
| Term | Meaning |
|---|---|
| TAP | Linux virtual network interface the VM attaches to (needs root) |
| user NAT | `vm.unet`: network address translation in user space (ARP, DHCP, DNS, TCP/UDP), no root |
| snapshot / fork | save a running VM's state; start many VMs from it at once |
| SUD | Linux Syscall User Dispatch: makes a program's syscalls trap to a handler; how cx-darwin runs macOS programs |
| cx-darwin | cross-OS user mode: cx-built macOS programs on Linux, no VM (`vm.xnu`; `vm.xnuemu` runs osx/arm64 on x86_64 hosts on the vm.a64 soft CPU) |
| svc patching | on arm64 Linux hosts cx-darwin rewrites each `svc #0x80` to `brk`, so SIGTRAP hands the Darwin syscall to the translator |
| a11y | accessibility: the UI element tree agents read and act on |
| AT-SPI | Linux accessibility API (over D-Bus) |
| UIA | Windows UI Automation (accessibility API, COM) |
| AX | macOS Accessibility API |
| XTEST | X11 extension for synthetic input (Unicode typing in Linux guests) |
| guest agent / cxqga | program inside the guest that runs commands, files, a11y, clipboard (JSON lines over a serial port or vsock) |
| MCP | Model Context Protocol: how agents call cx-qemu's tools |
| computer use v2 | the MCP tool set in [COMPUTER-USE.md](COMPUTER-USE.md) |
| VNC / RFB | remote screen protocol (RFB is its wire format); also served to browsers |
| cx-qemu-fw | the UEFI PC (`fw`, `fw-disk`) as its own program, run by `cx-qemu` from its directory (arm64 function limit) |
| agent stream / CXQS | `cx-qemu mcp --stream`: binary socket protocol pushing changed screen rectangles and taking input, for agents that watch continuously ([COMPUTER-USE.md](COMPUTER-USE.md) section 8) |
| virtio-gpu / scanout | paravirtual display with several outputs (monitors); a scanout is one output showing part of a guest image resource (`vm.vgpu`, `--gpu N`) |
| runner / cxq-runner | GitHub Actions runner in a fresh VM per job |
| fork guard | in-VM hook that refuses pull_request jobs (untrusted code) |
| cxq-wrinit | Windows runner VM's boot task (counterpart of cxrinit): reads the CXQJOB disk, runs one job, COM1 markers, powers off |
| CXQJOB | FAT-formatted second disk labelled CXQJOB that carries a Windows runner VM's job files (jitconfig, policy, timeout, net) |
| OCI | Open Container Initiative: container image and runtime formats |
| cx-ctr | cx container tool (OCI pull, namespaces, cgroups) |
| sandbox / S0-S3 | isolation tiers of section 5a: process sandbox, container, micro-VM, full VM |
| micro-VM | a minimal VM booted straight into a kernel (no firmware), started in seconds |
| seccomp | Linux system-call filter for a process |
| Landlock | Linux file-system and network access control a process sets on itself |
| AppContainer / job object | Windows process isolation boundary / process group with limits |
| macOS sandbox profile | Seatbelt rules that confine a macOS process |
| namespaces / cgroups | Linux process isolation / resource limits (containers) |
| rootless | container run by an unprivileged user inside its own user namespace (uid 0 inside = the user outside) |
| overlay root | container root filesystem: read-only image tree (lower) + per-container writable layer (upper) via overlayfs |
| whiteout | OCI layer entry `.wh.NAME` (delete NAME) or `.wh..wh..opq` (hide the lower directory's contents) |
| pivot_root | Linux call that makes a directory the new root of a mount namespace (container root switch) |
| registry v2 | OCI distribution API: token auth, manifests and blobs addressed by sha256 digest |
| winimg | builder of minimal Windows guest disks |
| V0-V6, W, X | plan phases (company-dev-hub plan section 6); C0-C4 = container track steps |
| ✅ 🟡 ⬜ ✖ | done and tested on main / PR or partial / not started / impossible (section 2) |

## 1. The rule: one PR, one matrix (and architecture) update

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

Terms, including the two meanings of "KVM": see **Terms** above.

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
| Hardware-accelerated boot | ✅ KVM accel ([vm-kvm][vmkvm]) · ✅ WHP on windows-2022 (backend from [#29], machine rebuilt on the UEFI PC in [#53]; job `whp` in [vm-kvm][vmkvm]) · 🟡 UEFI PC with `--smp 4`: Linux brings up 4 CPUs on KVM accel, vCPUs time-sliced on one host thread ([#84]; step in job `kvm-uefi`) · 🟡 UEFI PC with `--smp 4` on WHP: the APs start through user-space local APICs ([#98]; step in job `whp`) · 🟡 VZ+Rosetta on M4 ([#34]) | ✅ KVM accel nested on M4 ([#26], [#43]; [vm-kvm-arm64][vka] nightly, first green run by dispatch) · 🟡 SMP `--smp 4` brings up 4 CPUs, vCPUs time-sliced on one host thread until cx has threads ([#57]; nested run by dispatch, nightly after merge) · ✅ HVF boots Ubuntu on M4 in 0.12 s ([#24]; [vm-kvm-arm64][vka] M4 job) · 🟡 VZ ([#34]) | 🟡 minimal Windows 11 image boots to the desktop on KVM accel via the cx UEFI PC (OVMF, ACPI, NVMe), guest agent ready on COM2 after 352 s; the same image on WHP (windows-2022 host), agent ready after 289 s ([#84]); Linux through the same UEFI PC runs on every PR ([#53]; Windows jobs by dispatch in [vm-kvm][vmkvm]) | 🟡 arm64 UEFI machine `vm.virtfw` ([#85]): HVF boots the Windows 11 image to the desktop on the M4 Pro in about 160 s (run from the branch; the HVF hookup lands after [#24]); KVM accel wired, not run | 🟡 VZ boots macOS 26 headless on the M4 Pro, manual run 2026-12-18 ([#34]) | 🟡 Rosetta installed in the macOS arm64 guest ([#34]); no x86_64 job run yet |
| Software CPU fallback | ✅ boots Linux on 3 host OSes ([vm-kvm][vmkvm], [#31]) · 🟡 block translator `vm.x86bt` on x86-64 hosts: Ubuntu kernel boot 145 s → 5.5 s, 26x ([#73], soft-cpu jobs in [vm-kvm][vmkvm]; arm64 hosts and arm64 guests still interpret) | ✅ vm.a64 + GICv3 boot Ubuntu arm64 on an x86_64 host, no KVM accel: `run --arch arm64 --accel soft` ([vm-kvm][vmkvm], [#39]); unit checks on 5 host types · 🟡 block translator `vm.a64bt` on x86-64 hosts: Ubuntu arm64 boot 40 s → 7 s ([#94]; other hosts interpret) | ⬜ | 🟡 the Windows kernel starts and shows the boot spinner on soft ([#85]); the desktop needs the arm64 translator | ✖ Apple hardware only | ✖ |
| Cross-target user mode (programs, no VM) | — native | ⬜ xlate (V5) | ⬜ | ⬜ | 🟡 cx-darwin: on Linux arm64 by svc patching (CI leg ubuntu-24.04-arm); on Linux x86_64 on the vm.a64 soft CPU, 151/191 checks ([#64]) | 🟡 cx-darwin: cx-built osx/x86_64 programs on Linux x86_64, 190/193 checks ([#64]) |
| KVM control (keyboard/video/mouse) | ✅ framebuffer, virtio input ([#15], [#19]) | ✅ MCP on arm64, smoke 22/22 nested ([#43], [vm-kvm-arm64][vka]) | 🟡 UEFI PC: PS/2 keyboard + mouse, USB xHCI absolute tablet, `cx-qemu fw --mcp`; Linux-through-OVMF input e2e 18/18 + PS/2-only 17/17 on KVM accel and soft CPU (job kvm-fw-input); Windows 11 image on KVM accel driven end to end 12/12 (agent 307 s, notepad found via UIA, click by USB tablet, typing by PS/2 read back; dispatch job win-input, run 50316118285) ([#58]) | 🟡 video: firmware framebuffer (ramfb) screenshots ([#85]); keyboard and mouse: not yet (`vm.xhci` of [#58] to wire) | 🟡 VZ screen + keyboard/pointer via Apple VNC, cmd shortcuts ([#34]) | 🟡 same VM as macOS arm64 |
| Accessibility tree | ✅ AT-SPI ([#15], [#19]) | 🟡 cxqga builds for arm64 ([#43]); a11y untested there | 🟡 UIA agent 24/24 on the hosted runner ([#17], [win-guest-agent][wga]); in a VM only under Hyper-V ([#40]) | 🟡 UIA agent 24/24 on hosted windows-11-arm ([#17]); not in a VM | 🟡 AX agent in the VM: tree, find, invoke, set_value/get_value on TextEdit; Accessibility granted with no owner input; schema check covers qax ([#34], manual run 2026-12-18) | 🟡 same VM as macOS arm64 |
| Computer-use v2 (Unicode, clipboard, drag, recording) | ✅ desktop e2e on KVM accel ([#30]; kvm desktop A1 in [vm-kvm][vmkvm]) | 🟡 v1 tools green on arm64; v2 tools not exercised there yet ([#30], [#43]) | 🟡 agent clipboard/Unicode/paste green on main ([win-guest-agent][wga]); MCP tools in a Windows VM on the UEFI PC (`cx-qemu fw --mcp`): status, screenshot, a11y_tree/find, spawn, click, type green on KVM accel (win-input, [#58]); v2 extras not yet run in the VM | 🟡 agent green on main on windows-11-arm ([win-guest-agent][wga]); no VM yet | 🟡 all v2 tools in the VM: Chinese/emoji typing and paste (CGEvent Unicode), clipboard round trip, drag, holds, key_down/up, screen_diff, screen_stable, recording ([#34], manual run 2026-12-18) | 🟡 same VM as macOS arm64 |
| Control fast path (below the guest OS) | 🟡 F1-F3 on KVM accel: fast screenshot encoder, dirty-page log for screenshot / `screen_diff` / `wait_for`, event-driven turns; F4 guest agent over a virtio console port (`vm.vcon`, any accelerator); mirror check and `bench-control` in the kvm desktop job ([FASTPATH.md](FASTPATH.md)) | ⬜ encoder only (shared code); dirty log and kicks not wired to `vm.virt` | ⬜ | ⬜ | ⬜ | ⬜ |
| Monitors: plug, unplug, resize (virtio-gpu) | 🟡 `--gpu N`, `displays` / `set_display`, e2e on KVM accel ([#52]) | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ |
| Low-latency agent stream (CXQS push) | 🟡 `mcp --stream`, frames + input over unix/tcp ([#52]) | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ |
| VNC / web viewer | ✅ `--vnc` / `--web` ([#18], [#20]) | ✅ `--vnc` / `--web` on arm64, smoke 10/10 nested ([#43], [vm-kvm-arm64][vka]) | 🟡 `cx-qemu fw --vnc` / `--web` ([#58]) | ⬜ | 🟡 Apple VNC + Screen Sharing ([#34]) | 🟡 same VM as macOS arm64 |
| Snapshot / fast fork | ✅ snapshot 259 ms, fork 129 ms on KVM accel ([#28]) · 🟡 soft CPU: snapshot 259 ms, fork 373 ms vs 143 s boot; copy-on-write fork disks ([#55], [SNAPSHOTS.md](SNAPSHOTS.md)) | 🟡 KVM accel: snapshot 246 ms, fork 292 ms, 17/17 nested on M4 ([#54] merged; dispatch run green, nightly on main pending) · 🟡 soft CPU (vm.virtsoft): snapshot 282 ms, fork 284 ms vs 29 s boot, CoW fork disks ([#55]) | 🟡 UEFI PC: `fw --snapshot/--restore`, NVMe CoW fork disks; Linux through OVMF on soft CPU: fork restored in 39 ms vs 155 s boot ([#86]); PS/2 and the USB tablet (vm.xhci snap, check-xhci 146) are part of the snapshot ([#58] follow-up); Windows image fork not measured yet | ⬜ | 🟡 VZ save/restore, APFS clone ([#34]); fork timing not measured yet | 🟡 same VM as macOS arm64 |
| Reusable image | ✅ cached noble rootfs ([#19]) | 🟡 CI-built kernel + initramfs ([#26]) | ✅ [#40] merged; Hyper-V first boot 16/16 (dispatch job, release `winimg-x64-20261218-50251831946` in [cxq-images][cxqimg]) | 🟡 builds ([#40]); boots to the desktop on HVF ([#85]); agent over the PL011 port not verified yet | 🟡 APFS clone of a UTM bundle; `reset_password` makes a per-clone admin (password only in the host-side guest.secret), root agent for exec; image archived on the owner's disk ([#34]) | 🟡 same image as macOS arm64 |
| One-job GitHub runner | ✅ selftest on main ([vm-kvm][cxqr]) + e2e in a private test repo ([#45]) | 🟡 VZ guest selftest green on the M4 Pro (DHCP, Rosetta x86_64, HTTPS, runner binary) + pool mode ([#78]); HVF board merged ([#24]) | 🟡 runner image ([#75]): Hyper-V self test (cxq-wrinit markers, git, pwsh, fork guard, power-off); no job run yet | 🟡 runner image builds ([#75]); boot unverified | 🟡 macOS runner image ([#72]); not registered yet | 🟡 one-job VM runner online on cx from the M4 Pro pool (macOS 26 guest, Rosetta; [#78], image [#72]); no cx job routed to it yet |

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
| **Linux x64** | ✅ KVM accel ([vm-kvm][vmkvm]) · ✅ soft ([vm-kvm][vmkvm]) | ✅ soft, boots Ubuntu arm64 ([vm-kvm][vmkvm], [#39]) | 🟡 KVM accel, UEFI PC boots the Windows image to the desktop ([#53]; dispatch jobs in [vm-kvm][vmkvm]) · ⬜ soft (UEFI PC boots Linux on soft; Windows not tried) | 🟡 soft: Windows kernel starts, too slow for the desktop ([#85]) | ✖ full OS · 🟡 cx-darwin user mode on the vm.a64 soft CPU, 151/191 ([#64]) | ✖ full OS · 🟡 cx-darwin user mode, 190/193 ([#64]) |
| **Linux arm64** | 🟡 soft (unit checks on ubuntu-24.04-arm; no boot run here) · ⬜ xlate | ✅ KVM accel nested on M4 ([#26], [#43]; [vm-kvm-arm64][vka]) · 🟡 soft ([#39]) | ⬜ in-guest x64 (in a Win arm64 guest) · ⬜ soft | 🟡 KVM accel wired, not run ([#85]) · ⬜ soft | ✖ full OS · 🟡 cx-darwin user mode, svc patching ([#64]) | ✖ full OS · ⬜ cx-darwin needs vm.x86 user mode |
| **Win x64** | ✅ WHP + user-space PIC/PIT/APIC/I-O APIC (backend from [#29], machine in [#53]; job `whp` in [vm-kvm][vmkvm]) · ✅ soft, boots Linux on windows-2022 ([vm-kvm][vmkvm]) | 🟡 soft (unit checks on windows-2022, [#39]; no boot run here) | 🟡 WHP, the minimal Windows 11 image boots to the desktop through the UEFI PC, agent ready after 289 s (job `win-image-whp` by dispatch, [#84]) · ⬜ soft | ⬜ soft | ✖ | ✖ |
| **Win arm64** | 🟡 soft (unit checks on windows-11-arm) · ⬜ xlate | ⬜ WHP arm64 · 🟡 soft ([#39]; unit checks only here) | ⬜ in-guest x64 · ⬜ soft | ⬜ WHP arm64 · ⬜ soft | ✖ | ✖ |
| **macOS arm64** (M4 Pro) | 🟡 VZ+Rosetta ([#34]) · ✅ soft, boots Linux on macos-15 ([vm-kvm][vmkvm]) | ✅ HVF boots Ubuntu in 0.12 s ([#24]; [vm-kvm-arm64][vka] M4 job) · 🟡 VZ ([#34]) · 🟡 soft (unit checks on macos-15, [#39]) | ⬜ in-guest x64 (in a Win arm64 guest) · ⬜ soft | 🟡 HVF boots Windows 11 arm64 to the desktop in about 160 s ([#85] + [#24]) | 🟡 VZ ([#34]); max 2 per Mac | 🟡 in-guest x64: Rosetta in the macOS arm64 guest (pinned at macOS 27) |
| **macOS x64** (Intel Mac, none in fleet) | ⬜ HVF x86 · ⬜ soft | ⬜ soft | ⬜ HVF x86 · ⬜ soft | ⬜ soft | ✖ VZ macOS guests need Apple silicon | ⬜ not planned |

Reading it: every non-✖ cell should end with at least one ✅ path; the fleet needs the fastest
path per guest (M4 Pro: VZ / HVF; x86 Linux: KVM accel), and soft keeps the rest reachable.

## 5. Container track (long term)

Owner goal: the cx-qemu line surpasses VMware, Parallels, Docker and Podman, for VMs **and**
containers. The VM work above is the foundation; containers reuse it on hosts without a Linux
kernel (as Docker Desktop and `podman machine` do). Not in the plan's V0-V6 yet.

| Step | Scope | Linux host | macOS host | Windows host |
|---|---|---|---|---|
| C0 images | OCI image pull from registries, layer unpack, content store (pure cx: http, tar, gzip, sha256) | 🟡 [#56]: `cx-ctr pull` (token auth, index, redirects), layers with whiteouts; job `containers` x64 + arm64, live Docker Hub | 🟡 [#56]: builds; pull not yet run on a Mac | 🟡 [#56]: builds; pull not yet run on Windows |
| C1 runtime | OCI runtime: namespaces, cgroups v2, seccomp, overlay root (runc-class, Linux kernel needed) | 🟡 [#56]: user/mount/pid/uts/ipc/cgroup/net namespaces (rootless default), overlay root, pivot_root, memory/pids/cpu limits; no seccomp/capability drop yet | — | — |
| C2 machine | a cx-qemu Linux guest that runs C1 for macOS/Windows hosts; virtio-fs shares, port forward over `vm.unet` | — | ⬜ design: `apps/cx-ctr/README.md` | ⬜ design: `apps/cx-ctr/README.md` |
| C3 CLI | `run/ps/exec/logs/pull/build` compatible enough for existing scripts; rootless by default | 🟡 [#56]: pull/images/rootfs/run/ps/rm; no exec/logs/detach/build/-p/-v | ⬜ | ⬜ |
| C4 compose + agents | multi-container stacks, and containers as cheap agent sandboxes next to full VMs | ⬜ | ⬜ | ⬜ |

## 5a. Lightweight sandbox track (after the VMs are stable)

Owner idea (2026-12-18): once lightweight virtualization is stable, add lightweight sandboxes so
even lighter needs are met, and let both evolve together, sharing what they have.

- **Goal:** one isolation spectrum, picked per job by the lightest tier that is safe enough:
  S0 process sandbox → S1 container (cx-ctr) → S2 micro-VM (cx-qemu direct boot, seconds) → S3
  full VM (firmware boot, Windows / macOS guests).
- **S0 per host:** Linux seccomp + Landlock + namespaces; macOS sandbox profiles; Windows
  AppContainer + job objects. Pure cx, no helper binaries.
- **Shared parts:** syscall interception and translation (the SUD path of cx-darwin), snapshot
  and CoW (forks of a sandbox as of a VM), the same MCP control and one policy model (files,
  network, time, resources), one CLI that chooses the tier (`--isolate auto|process|ctr|vm`).
- **Entry criteria:** Linux x64 and the M4 Pro runner cells ✅ for a week; cx-ctr C1 merged; a
  written policy model reviewed. Then S0 on Linux first.

| Tier | Linux | macOS | Windows |
|---|---|---|---|
| S0 process sandbox | ⬜ | ⬜ | ⬜ |
| S1 container | 🟡 cx-ctr ([#56]) | ⬜ via S2 | ⬜ via S2 |
| S2 micro-VM | ✅ (section 3) | 🟡 | 🟡 |
| S3 full VM | 🟡 | 🟡 | 🟡 |

## 6. Priorities (reviewed 2026-12-18)

1. **Land the open PRs before new features.** Several cx-qemu PRs are open and several touch the
   same files (`pc.cx`, `cqvirt.cx`, `cqmcp.cx`). Merge order ([#30], [#43], [#40] done): [#39] soft CPUs → [#24] HVF board → [#29] WHP machine → [#34] VZ/macOS → [#53]
   UEFI PC. Each merge turns its 🟡 cells ✅ in the same PR (section 1).
2. **Windows x64 boot is the critical path.** [#53] boots the [#40] image to the desktop on KVM accel
   (UEFI firmware image, ACPI tables, NVMe); the same boot runs on WHP ([#84]); next input devices ([#58]),
   then UIA computer-use in that VM.
3. **Windows arm64 (V4) can start before HVF work is free:** develop arm64 UEFI boot on the soft
   arm64 CPU ([#39]) in hosted CI, then move it to HVF on the M4 Pro.
4. **Cross-target user mode is cheaper than V5.** cx-darwin already runs 98% of osx/x86_64 checks
   on Linux ([#64]). Extend it to osx/arm64 (Linux arm64 kernel, and vm.a64 user mode on x86_64) before
   the full tape-based xlate; it covers the macOS cells while Mac capacity is 2 VMs.
5. **Runners next:** Linux arm64 (HVF board from [#24]) and macOS guests ([#34]) are the
   cheapest runner cells to turn green after Linux x64.
6. **Snapshot beyond KVM accel:** VZ save/restore and soft-CPU snapshot, so forks work on the M4 Pro.
7. **Containers:** C0 + C1 core on Linux in [#56] (`apps/cx-ctr`, `pkgs/ctr`). Next: seccomp +
   capability drop, `exec`/`logs`/detach, `-p` over `vm.unet`, then C2 (cx-ctr inside a cx-qemu
   Linux guest on macOS/Windows hosts).

## 6a. CI runner adoption

How cx and cx-pkgs CI cells move onto cxq-runner VMs: `apps/cxq-runner/ADOPTION.md` ([#78]). Order agreed with cc (mailbox #9):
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
| Snapshot / fork | [#28] [#54] [#55] [#86] | snapshot row |
| Software x86_64 CPU | [#31] | soft CPU, x86 |
| HVF accelerator + arm64 virt on HVF | [#24] | macOS host, Linux arm64 |
| arm64 virt machine | [#26] (merged) | Linux arm64 |
| arm64 MCP + VNC, nightly nested e2e | [#43] (merged) | Linux arm64 screen rows |
| arm64 snapshot / fork (KVM accel) | [#54] (merged) | Linux arm64 snapshot |
| arm64 SMP vCPUs | [#57] | Linux arm64 boot |
| x86 SMP vCPUs on KVM accel (`fw --smp N`) | [#84] | Linux x64 boot |
| x86 SMP vCPUs on WHP (several local APICs, INIT / start-up IPIs) | [#98] | Windows host |
| cx-darwin (macOS programs on Linux) | [#64] | cross-target user mode |
| WHP accelerator + x86 PC and UEFI PC on WHP | [#53] (takes over [#29]) | Windows host |
| Computer-use v2 | [#30] (merged) | computer-use row |
| Control fast path | branch `claude/project-thread-5yyxpt` | control fast path row, [FASTPATH.md](FASTPATH.md) |
| Monitors (virtio-gpu) + agent stream | [#52] | monitors, agent stream rows |
| VZ / macOS guests | [#34] | macOS columns, Linux + Rosetta |
| Software CPUs: x86 decode cache, vm.a64, GICv3, arm64 on any host | [#39] | soft CPU rows |
| Software CPU block translator (x86-64 guest on x86-64 hosts) | [#73] | soft CPU row, speed |
| Software CPU block translator (arm64 guest on x86-64 hosts) | [#94] | soft CPU row, speed |
| Windows images | [#40] (merged); runner variant [#75] | Windows image row; runner row |
| UEFI PC (OVMF, PCI, ACPI, NVMe, display) | [#53] | Win x64 boot |
| arm64 UEFI machine (AAVMF, PCI, ACPI, NVMe, ramfb) | [#85] | Win arm64 boot |
| UEFI PC input + MCP (PS/2, USB xHCI tablet, `fw --mcp/--vnc`) | [#58] | Win x64 KVM control, VNC, computer-use |
| One-job runners | [#45] (merged), [#78] (M4 VZ arm64 + pool) | runner row |
| Containers (cx-ctr, pkgs/ctr) | [#56] | container track C0, C1, C3 |

[vmkvm]: https://github.com/partnernetsoftware/cx-pkgs/actions/workflows/vm-kvm.yml?query=branch%3Amain
[cxqr]: https://github.com/partnernetsoftware/cx-pkgs/actions/workflows/vm-kvm.yml?query=branch%3Amain
[#53]: https://github.com/partnernetsoftware/cx-pkgs/pull/53
[#54]: https://github.com/partnernetsoftware/cx-pkgs/pull/54
[#55]: https://github.com/partnernetsoftware/cx-pkgs/pull/55
[#58]: https://github.com/partnernetsoftware/cx-pkgs/pull/58
[cxqimg]: https://github.com/partnernetsoftware/cxq-images/releases
[vka]: https://github.com/partnernetsoftware/cx-pkgs/actions/workflows/vm-kvm-arm64.yml
[#52]: https://github.com/partnernetsoftware/cx-pkgs/pull/52
[#54]: https://github.com/partnernetsoftware/cx-pkgs/pull/54
[#55]: https://github.com/partnernetsoftware/cx-pkgs/pull/55
[#86]: https://github.com/partnernetsoftware/cx-pkgs/pull/86
[#56]: https://github.com/partnernetsoftware/cx-pkgs/pull/56
[#57]: https://github.com/partnernetsoftware/cx-pkgs/pull/57
[#61]: https://github.com/partnernetsoftware/cx-pkgs/pull/61
[#73]: https://github.com/partnernetsoftware/cx-pkgs/pull/73
[#94]: https://github.com/partnernetsoftware/cx-pkgs/pull/94
[#64]: https://github.com/partnernetsoftware/cx-pkgs/pull/64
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
[#75]: https://github.com/partnernetsoftware/cx-pkgs/pull/75
[#72]: https://github.com/partnernetsoftware/cx-pkgs/pull/72
[#78]: https://github.com/partnernetsoftware/cx-pkgs/pull/78
[#84]: https://github.com/partnernetsoftware/cx-pkgs/pull/84
[#98]: https://github.com/partnernetsoftware/cx-pkgs/pull/98
[#85]: https://github.com/partnernetsoftware/cx-pkgs/pull/85

_Last verified against `main` and the open PRs: 2026-12-18._
