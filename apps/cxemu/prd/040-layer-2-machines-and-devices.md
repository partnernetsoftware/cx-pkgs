### Layer 2: machines and devices

- **x86 PC, direct Linux boot** `vm.pc` + `vm.pcboot` + `vm.pcdev` (main): bzImage + initrd, 8259,
  8254, xAPIC, UART (`vm.uart`).
- **x86 PC, UEFI** `vm.pcfw` + `vm.pci` + `vm.acpi` + `vm.fwcfg` + `vm.nvme` ([#53]): stock OVMF,
  PCI host/ISA/PM bridges, ACPI tables via the fw_cfg loader, user-space I/O APIC, NVMe with
  MSI-X, display with EDID. Runs on KVM accel, WHP and soft (Linux through OVMF on all three);
  boots the minimal Windows 11 image to the desktop on KVM accel and on WHP ([#84]). On WHP the
  guest is told the APIC timer always runs (CPUID leaf 6), which the Windows HAL needs. `--smp N`
  (1..8, KVM accel, [#84]): a host thread per vCPU (a raw `clone` made by a few bytes of machine code; the device model under one lock); MADT, DSDT and
  fw_cfg carry the count; the soft CPU keeps one vCPU; snapshots refuse more than one. On WHP
  ([#98]) the same flag makes one WHP vCPU per CPU, each with its own user-space local APIC; the
  APs stay parked until the guest sends INIT and start-up IPIs; each vCPU runs on its own host thread
  and the device model runs under one lock (an IPI cancels the target's run).
- **arm64 virt** `vm.virt` + `vm.fdt` + `vm.pl011` (main): GICv3 layout, PL011 console and agent
  UART, PL031 RTC, PSCI, simple-framebuffer; SMP `--smp N` ([#57]).
- **arm64 virt, UEFI** `vm.virtfw` + `vm.acpiarm` over `vm.virt` ([#85]; `cxemu fw --arch arm64`,
  in the cxemu-fw program): stock AAVMF in flash bank 0, variable store in bank 1 (`--vars`),
  fw_cfg over MMIO, PCI host with ECAM (shares `vm.pci`, `vm.nvme` with the UEFI PC), ACPI for
  arm64 (PSCI, GICv3, PL011, PCI), ramfb display. The guest agent of Windows uses the second
  PL011 (Windows on Arm has no 16550 driver). Linux through AAVMF runs on soft in CI; Windows 11
  arm64 reaches the desktop on HVF. The soft arm64 CPU gained what Windows needs: LSE atomics,
  a PMU cycle counter, first-level tables smaller than a page.
- **Virtio over PCI** `vm.vpci`: the same device models as PCI functions, for guest images that carry
  only those drivers (stock Android images). On the arm64 UEFI machine: `cxemu fw --arch arm64 --vblk IMG`
  (disks), `--virtio-net` (the `--net user` network) and `--gpu WxH` (2D display, replaces ramfb);
  INTx, or MSI-X with `--msi`. No snapshots with them yet; no 3D, multi-touch or sound.
- **Devices**: virtio-mmio `vm.virtio`, `vm.vblk` (CoW overlay in [#55]), `vm.vnet`,
  `vm.vinput` (main); `vm.vgpu` virtio-gpu with hot-plug monitors ([#52]); `vm.i8042` PS/2 and
  `vm.xhci` USB tablet for firmware guests ([#58]).
