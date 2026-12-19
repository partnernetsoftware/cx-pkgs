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
  IPIs go by destination, and INIT / start-up IPIs park and start the APs (`vmp_whp_switch`); one host
  thread per vCPU, the device model under one lock, `whp_cancel` of a vCPU that has an interrupt to take.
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
