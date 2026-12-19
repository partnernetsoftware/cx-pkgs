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
