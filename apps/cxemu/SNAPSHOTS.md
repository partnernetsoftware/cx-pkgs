# cxemu snapshots and forks

A snapshot freezes a running guest (CPU, devices, memory, screen, disk) into a directory. A fork
starts a new VM from it in milliseconds: no boot, the guest agent answers at once. One-job CI
runners fork a booted, warmed-up image per job; agents roll a work computer back to a known state.

## Taking and starting them

```
cxemu mcp --kernel ...            # then the MCP tool  snapshot {"path": "DIR"}
cxemu mcp --restore DIR                    # fork: disk = copy-on-write overlay in $TMPDIR (removed at exit)
cxemu mcp --restore DIR --overlay F.ovl    # fork: overlay kept at F.ovl (+ F.ovl.map), reopens later
cxemu mcp --restore DIR --disk F.img       # fork: disk = a private full copy at F.img
cxemu run --restore DIR ...                # the same without MCP

# the UEFI PC (Windows guests): saved when the guest agent says it is ready on COM2
cxemu fw --firmware OVMF.fd --nvme win.img ... --com2-expect '{"event":"ready"}' --snapshot DIR
cxemu fw --restore DIR --firmware OVMF.fd                  # fork: NVMe disks = temporary CoW overlays
cxemu fw --restore DIR --firmware OVMF.fd --overlay F      # overlays kept as F-0.ovl, F-1.ovl ...
```

The snapshot tool runs only between agent calls (nothing in flight). The parent keeps running
after a snapshot.

On the x86 UEFI PC, a cold boot can also attach a raw NVMe base with a persistent overlay:

```
cxemu fw --firmware OVMF.fd --nvme-cow win.raw job.ovl
```

The base is opened read-only. Use a fresh overlay path for a new guest, or reuse the
same base, overlay and `job.ovl.map` to keep the guest's previous writes.

## Directory format

| File | What |
|---|---|
| `DIR/state` | tagged records `{tag u32, len u32, bytes, pad to 8}` (vm.kvm `vmk_rec_*`) |
| `DIR/ram` | guest RAM, sparse (all-zero 4 KiB pages are holes) |
| `DIR/disk.img` | the disk at snapshot time, sparse; never written by forks |
| `DIR/nvme0.img` ... | `cxemu fw`: each NVMe disk at snapshot time, sparse; never written by forks |

Records of the x86_64 PC (vm.pc `vmp_snapshot`):

| Tag | Content |
|---|---|
| `CONF` | machine set-up a restore must match: memory, framebuffer size, virtio device ids, `soft` (taken on the software CPU) |
| `REGS` `SREG` `XSAV` `XCRS` `LAPC` `MSRS` `MPST` `EVNT` `DBGR` | vCPU state (KVM accel) |
| `IRQ0` `IRQ1` `IRQ2` `PIT2` `CLOK` | in-kernel PIC / I/O APIC / PIT / clock (KVM accel) |
| `SOFT` | software CPU: guest time at the snapshot (ns); the restored clock goes on from it |
| `XCPU` | software CPU: architectural state (vm.x86 `xc_save`: GPRs, RIP, RFLAGS, segments, descriptor tables, control/debug registers, MSRs, SSE/x87, interrupt shadow, halted) |
| `PDCH` | software CPU: 8259 pair, 8254, local APIC (vm.pcdev `pd_chips`) |
| `UAR1` `UAR2` `UIRQ` `C2IN` `CMOS` | COM1, COM2 (agent channel) and its unsent input, CMOS/RTC index, PCI address latch |
| `VIO0`..`VIO7` | virtio-mmio devices (`vio_snap`: transport, queues, device extras such as pending input events) |
| `FBUF` | framebuffer contents |
| `APPX` | the app's own set-up (cxemu: disk present, read-only; `cxemu fw`: memory, screen, NVMe disks) |
| `PCFW` | UEFI PC platform (vm.pcfw, through the machine's `ext_save`/`ext_load`): RTC registers, periodic-interrupt and PM-timer phase (host times kept relative), ACPI PM block, display mode registers, fw_cfg cursor, firmware image checksum |
| `PS2K` | the i8042 keyboard controller with its PS/2 keyboard and mouse (vm.i8042 `i8_dev`) |
| `PCIB` | the PCI bus (vm.pci `pci_bus_snap`): CONFIG_ADDRESS, each function's 256 configuration bytes and its device model's own state (`pci_dev.snap`; NVMe: controller registers, queue pointers, MSI-X table and pending bits; xHCI: registers, ring cursors, slots and endpoints, tablet state, report queue, MFINDEX age. A function with a register model but no `snap` makes the snapshot fail rather than lose state) |

The arm64 virt machine (vm.virt `vma_snapshot`, PR #54) uses the same directory layout and
records `CONF ACCL UAR0 UAR1 RTC1 AGIN VIOn FBUF APPX`; `ACCL` is an opaque blob from the
accelerator (`vma_accel.save/load`): KVM accel fills it with every vCPU register (`KVM_GET_REG_LIST`),
MP state and the vGICv3 distributor / redistributor / CPU interface.

A snapshot restores on the CPU kind it was taken on: KVM accel state into KVM accel, software CPU state into
the software CPU (`--accel auto` picks it; a mismatch is refused with a message saying which).

## Memory and disk sharing

- **RAM:** a restore maps `DIR/ram` `MAP_PRIVATE` (copy-on-write), so N forks share every page
  none of them wrote. KVM accel: mapped over the slot memory. Software CPU: `sy_map_file` where the host
  can map files (Linux, macOS); on Windows hosts the file is read into the fork's own RAM.
- **NVMe (UEFI PC):** `nv_open_cow` puts the same vm.vblk image layer (`vbk_io`, `vbk_flush`,
  `vbk_open_cow`) under the NVMe controller, so Windows forks share the snapshot's disk too.
  A guest reset in a fork restarts the firmware around the fork's own overlays.
- **Clock (UEFI PC):** the RTC follows host wall time, while the guest kernel's clock goes on from
  the snapshot moment; guests resync (Windows time service, NTP) after a restore.
- **Disk:** `vm.vblk vbk_open_cow` opens a fork disk as a copy-on-write overlay over the read-only
  `DIR/disk.img`: reads come from the base until the guest writes a 4 KiB cluster, which is then
  copied up into the overlay (a sparse file the size of the base) and served from it. Which clusters
  the overlay holds is kept in memory and in `OVERLAY.map` (1 bit per cluster, written on FLUSH and
  close). Starting a fork costs nothing whatever the disk size; `--disk` keeps the full-copy path.
  Taking a snapshot of a fork reads through its overlay (`vbk_save`).

## Status per guest and accelerator

| Guest / accelerator | Snapshot + restore | Fast fork | Check |
|---|---|---|---|
| x86_64 PC, KVM accel | ✅ | ✅ RAM CoW; disk copy or CoW overlay | `vm-kvm` run-snapshot-fork, run-snapshot-cow |
| x86_64 PC, software CPU (`--accel soft`) | ✅ this PR | ✅ RAM CoW (Linux/macOS hosts), disk CoW overlay | `check-vm` 8, `vm-kvm` soft-cpu-linux run-snapshot-cow |
| arm64 virt, KVM accel | ✅ PR #54 | ✅ PR #54 | `vm-kvm-arm64` nested |
| arm64 virt, software CPU (vm.virtsoft) | ✅ this PR: `vma_accel.save/load` blob = vm.a64 architectural state + vm.gic3 + guest clock | ✅ RAM CoW (Linux hosts; read copy elsewhere), disk CoW overlay | `vm-kvm` soft-cpu-linux run-snapshot-cow arm64 |
| arm64 virt, HVF (macOS) | planned: `hv_vcpu_get_reg/sys_reg` + `hv_gic_state` (macOS 15) into `ACCL` | same | M4 job |
| UEFI PC (Windows guests, OVMF, NVMe), KVM accel | ✅ #86: `PCFW` + `PCIB` records; I/O APIC and PIT in the KVM accel records | ✅ RAM CoW, NVMe disks as CoW overlays (`nv_open_cow` over vm.vblk) | `check-fw` snap, `vm-kvm` kvm-uefi run-fw-snapshot |
| UEFI PC, software CPU | ✅ #86 (I/O APIC inside `PDCH`); Linux through OVMF: snapshot 275 ms, fork restored in 38 ms, to power-off in 2 s vs 155 s boot | ✅ same | `vm-kvm` kvm-uefi run-fw-snapshot soft |
| x86_64 PC, WHP (Windows hosts) | planned: `WHvGetVirtualProcessorRegisters` + `WHvGetVirtualProcessorState` (LAPIC, XSAVE) | same | after #29 merges |
| macOS / Linux guests, VZ (M4) | vm.vz `vz_save` / `vz_restore` (macOS 14+, PR #34) | planned: APFS `clonefile` of disk + state file per fork | see below |

**Not with virtio over PCI:** `cxemu fw --arch arm64` with `--vblk`, `--virtio-net` or `--gpu` refuses `--snapshot`,
`--restore` and the MCP snapshot tool with a message; no directory is written. NVMe disks and the USB devices are
saved. Check: `run-fw-virtio` (the two options).

## macOS: Virtualization.framework save/restore (plan)

VZ cannot hand out guest memory, so a VZ snapshot is VZ's own state file, not the records above:

1. `vz_pause`, then `vz_save(v, DIR/vz.state)` (`saveMachineStateToURL:`, macOS 14+); the disk and
   aux images are cloned into DIR with `clonefile(2)` (APFS, instant, copy-on-write) while paused;
   `vz_resume`. `DIR/state` holds only `CONF` (bundle config: CPUs, memory, screen, MAC, machine
   identifier) and `APPX`, so `--restore` knows the VM is a VZ one.
2. A fork: `clonefile` DIR's disk/aux images into the fork's own directory, build the same
   configuration (VZ requires an identical one), `vz_restore(v, DIR/vz.state)` into the stopped VM,
   `vz_resume`. Costs: the state file is read in full (VZ maps no shared pages), so a fork of an
   8 GiB guest takes about as long as reading the state file; disk costs nothing.
3. Limits: at most 2 macOS guests per Mac (Apple licence, the framework enforces it), so macOS
   forks are a rollback tool more than a fan-out tool; Linux guests on VZ have no such limit.
   A random MAC per fork, or forks on the same NAT see each other's address.
4. Check: an M4 job (`self-hosted,m4pro-pkgs`, dispatch/nightly only, docs/CI.md) boots a Linux
   guest on VZ, saves, forks twice, and runs the same RAM/disk isolation steps as run-snapshot-cow.
