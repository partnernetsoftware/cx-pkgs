### Layer 3: host services

- **Network** `vm.tap` and `vm.unet` (main): user-mode NAT (ARP, DHCP, DNS, UDP NAT, TCP
  termination) needs no root and works on macOS hosts.
- **Snapshot / fork** (main #28, arm64 #54): state records + sparse RAM; forks map RAM
  `MAP_PRIVATE` copy-on-write, so N forks share one image (fork answers in ~0.13 s on KVM accel).
  Soft-CPU snapshots (x86_64 PC and arm64 virt via `vmas` save/load) and CoW fork disks in [#55]
  (x86 fork 0.37 s vs 143 s boot; arm64 0.28 s vs 29 s). The UEFI PC ([#86]) saves its platform
  through the machine's `ext_save`/`ext_load` hooks (records `PCFW`, `PCIB`: PCI configuration
  plus each device's `pci_dev.snap`), and NVMe disks fork as CoW overlays over the vm.vblk image layer. VZ
  (macOS guests, [#72]): `save_state stop=true` + APFS clone `--same-mac` + `--restore`, about 6 s
  in all; a VZ state restores only into a guest with the MAC it was saved with.
- **Cross-OS user mode** `vm.xnu` / `vm.xnuemu` / `apps/cx-darwin` ([#64]): runs cx-built macOS
  programs on Linux with no VM: Mach-O loader + Darwin syscall/signal translation. osx/x86_64 on
  x86_64 hosts traps syscalls with SUD (190/193 checks); osx/arm64 on arm64 hosts patches
  `svc #0x80` to `brk`; osx/arm64 on x86_64 hosts runs on the `vm.a64` soft CPU in user mode
  (flat guest = host addresses, svc to a VBAR stub, 151/191 checks, the rest mostly timeouts at
  ~30 MIPS interpreted; the `vm.a64bt` translator ([#94]) can run it, wiring is the cx-darwin lane's). Cheaper than plan V5 (tape-based xlate).
