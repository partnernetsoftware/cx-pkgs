## 4. Cross support: host × guest

Rows are the machine cxemu runs on, columns the guest it boots. Each cell names the path and
its state. Paths: **KVM accel** (Linux), **WHP** (Windows Hypervisor Platform), **HVF**
(Hypervisor.framework), **VZ** (Virtualization.framework), **VZ+Rosetta** (arm64 Linux guest
running x86_64 programs through Rosetta for Linux: user mode only), **in-guest x64** (Windows on
arm64's own x64 emulation, or Rosetta inside a macOS guest: user mode only), **soft** (pure-cx
software CPU: `vm.x86`, `vm.a64`), **xlate** (plan V5, guest user mode to tape), **cx-darwin** (a part of `cxsimu`, section 0b: macOS programs on a Linux kernel by
syscall translation, no VM), **✖** impossible.
Owner rule: use the accelerator when present, always keep the soft path.
