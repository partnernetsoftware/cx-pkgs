## 0. Architecture (living: upsert in the PR that changes it)

Five layers, all pure cx, written from public specifications and vendor documentation, no QEMU
code. Each item says where it lives: **main**, an open **PR**, or a **branch**. When a PR changes
a layer (new module, new interface, a design choice reversed), it edits this section in the same
PR, so this stays a description of the system as it is, not a history.

```
 5 apps        cxemu (CLI + MCP)   cxq-runner   cx-ctr   winimg   cx-darwin   cx-windows
 4 control     KVM control (screen, keys, pointer, displays, VNC/web, stream) + guest agents (a11y) -> MCP
 3 host svc    network (TAP / user NAT)   snapshot / CoW fork   cross-OS user mode
 2 machines    x86 PC (direct boot | UEFI)   arm64 virt (DT | UEFI)   devices (virtio, NVMe, PS/2, xHCI)
 1 CPU         accel interface: KVM accel | WHP | HVF | VZ | soft (interpreter + block translator)
```
