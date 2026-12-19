# cx-qemu control fast path: below the guest OS

The control layer (layer 4 of the architecture in [PRD.md](PRD.md): screen, input, accessibility,
guest agent, MCP) began by asking the guest OS for everything through its own wrapped interfaces,
on a 20 ms beat. This note records what that costs, measured, what the hypervisor already knows
without asking, and the order in which the control layer moves onto it. It is a living design
note: a PR that lands a step updates its row here and the "Control fast path" row of PRD.md.

Principle: **the VM monitor sees every write the guest makes to its screen, every byte on every
device, and it owns the guest's clock. Ask the guest OS only for what only it knows (what a
pixel means: the accessibility tree), and have it push that, not answer polls.**

## 1. Where the time went (baseline, 2026-12-18)

Host-side costs, 1024x768, cx 0.5.134, measured outside a VM (`check-cqfpng.cx` prints the
encoder line on every CI run):

| Step | Before | Why |
|---|---|---|
| PNG encode of a screenshot | 190 ms (500 ms at 1920x1080) | general encoder: 5 filters tried per row, 128-deep LZ chains |
| Read the framebuffer (BGRX to RGBA) | 3.2 ms | every pixel, every call |
| `screen_diff` compare | 2.0 ms + the read | every tile, every call |
| `wait_for screen_stable` sample | 7.7 ms hash + the read, every 60 ms | hashing pixels to learn nothing changed |
| Any tool call, any agent reply | waits up to 20 ms | stdin and the agent channel were looked at between 20 ms vCPU turns |

All of it ran on the thread that runs the vCPU, so each millisecond above is also a millisecond
the guest stood still: a screenshot froze the guest for about 0.2 s, and recording at 5 frames a
second took most of the vCPU.

In-VM numbers (KVM accel, GTK desktop guest) come from `tests/bench-control.cx`, which the
`kvm desktop` job of `vm-kvm.yml` runs against the pull request's cx-qemu and against its base;
the job summary shows both. The table in section 3 is filled from those runs.

## 2. Techniques, from the hypervisor up

| # | Technique | What it replaces | State |
|---|---|---|---|
| F1 | **Fast screenshot encoder** (`cqfpng.cx`): one filter, single-probe LZ, dynamic Huffman, RGB | general PNG encoder on the vCPU thread | 🟡 this PR: 17 ms instead of 190 ms (11x), files about 1.3x larger on a desktop |
| F2 | **Dirty-page log as the source of truth** (`cqdirty.cx`, `vmp_fb_dirty_bits`): KVM accel's log of the framebuffer slot, per page, with a generation stamp so every reader sees every write | reading and comparing pixels to find out what changed | 🟡 this PR, Linux x64 on KVM accel: an idle `screen_diff`, `screen_stable` sample or recorder tick reads no pixel; a screenshot reads only written rows |
| F3 | **Event-driven turns** (`vmp_kick`, SIGIO + `kvm_run.immediate_exit`): a request on stdin, a stream client's message or connect, or a complete agent reply ends the vCPU's turn at once; 2 ms turns only while a screen wait or timed input is pending | the fixed 20 ms beat | 🟡 this PR, KVM accel |
| F4 | **Bulk guest-agent channel** (`vm.vcon`): a virtio console with one multiport port that is not a console, so the guest sees the plain character device `/dev/vport<N>p0` (no tty layer); requests and replies move whole buffers per exit. `cxqga` opens it when the machine has one, the host sends on it while the guest holds it open, and COM2 stays as the fallback (older agents, kernels without the driver). Later: a shared-memory ring | COM2, a 16550 that moves 16 bytes per exit (61 kB/s) | 🟡 x86_64 PC, Linux guest, KVM accel and soft CPU; `vm.virt` (arm64) and the Windows agent still use their serial port |
| F5 | **Damage from the display device**: with virtio-gpu the guest already sends exact rectangles (`TRANSFER_TO_HOST_2D` / `RESOURCE_FLUSH`); feed them to the same tracker and to the agent stream | tile compares of the whole scanout | ⬜ with the stream's owner |
| F6 | **Accessibility pushed, not polled**: the agent subscribes to AT-SPI / UIA / AX events, keeps the tree, and sends changes; `a11y_tree` answers from a host-side mirror | walking the tree over D-Bus / COM on every call | ⬜ |
| F7 | **Input to pixel in one turn**: inject, run the guest until the framebuffer page under the caret is written, answer (dirty-log wake instead of a timer) | separate input call, then polling the screen | ⬜ needs F2 + write-protect faults (`KVM_EXIT` on first write) |
| F8 | **Introspection without an agent**: read guest kernel and compositor structures from guest memory (window list, focus, cursor), paravirtual clipboard | an agent process, a logged-in session | ⬜ research; Linux first (BTF gives the layouts) |
| F9 | The same on **HVF, WHP and the soft CPU**: HVF/WHP write-protect the framebuffer pages and take the fault; the soft CPU already marks pages | a fast path only on KVM accel | ⬜ soft CPU bits exist (`pc->fb_bits`) but are used as a hint only until proven exact |

Why F2 is safe: the mirror is skipped only where the log is exact (the dirty log KVM accel keeps for the
framebuffer memory slot). `CXQ_CHECK_MIRROR=1` makes the server compare every partial grab with
a full read; CI runs the computer-use end-to-end test that way and fails on one mismatch. A change counter (virtio-gpu
flushes, machines without the hook) only wakes waits; pixels are still read in full there.

## 3. Measured, in a VM (KVM accel, GTK desktop, 1024x768)

From the MCP client: time from writing a request to reading the whole reply, median.

| Tool | Base | With F1-F3 | Gain | Target after F4-F7 |
|---|---|---|---|---|
| `status` (server turnaround) | 20.15 ms | 0.05 ms | 400x | under 0.2 ms |
| `screenshot` full screen | 284.7 ms | 20.5 ms | 13.9x | under 10 ms |
| `screenshot` scaled to 512 wide | 103.3 ms | 16.5 ms | 6.3x | under 8 ms |
| `screen_diff`, idle screen | 28.03 ms | 0.07 ms | 400x | under 0.2 ms |
| `click` (reply to the caller) | 60.29 ms | 0.16 ms | 375x | under 0.2 ms |
| key press to first changed pixel | 49.41 ms | 2.33 ms | 21x | guest render time only |
| `wait_for` screen stable 300 ms | 397.9 ms | 312.2 ms | 86 ms less overhead | 300 ms + one turn |
| `exec true` (agent round trip) | 60.28 ms | 40.23 ms | 1.5x | under 1 ms |
| `read_file` 256 KiB | 4186 ms (61 kB/s) | 4206 ms (61 kB/s) | none (F4) | over 100 MB/s |
| `a11y_tree` (desktop + one app) | 160.95 ms | 141.05 ms | 1.1x (F6) | under 5 ms from the mirror |
| `a11y_find` one edit field | 100.36 ms | 100.41 ms | none (F6) | under 2 ms from the mirror |

Source: the "Control latency bench" step of the kvm desktop job, which runs
`tests/bench-control.cx` against this tree and against its base on fresh copies of one root disk
(hosted ubuntu-24.04 x86_64 runner, 2026-12-18, base = main 7369211). The full-screen PNG is
29.5 kB with the fast encoder against 16.7 kB with the general one. The same job ran the
computer-use e2e with `CXQ_CHECK_MIRROR=1`: 958 partial grabs, 0 mismatches.

With F4 (the guest agent on the virtio console port), same job, a later run on another runner
(base = F1-F3 on the serial port, measured in the run before it on the same runner type):

| Tool | F1-F3, agent on COM2 | With F4 | Gain |
|---|---|---|---|
| `exec true` (agent round trip) | 40.25 ms | 6.61 ms | 6.1x |
| `read_file` 256 KiB | 7062 ms (36 kB/s) | 10.7 ms (25.9 MB/s) | 660x |
| `a11y_tree` (desktop + one app) | 140.8 ms | 21.3 ms | 6.6x |
| `a11y_find` one edit field | 60.6 ms | 21.1 ms | 2.9x |

The screen and input rows do not change with F4. What is left on the agent side is the guest's
own work: starting a process for `exec`, and walking the accessibility tree over D-Bus on every
call (F6). CI fails when the agent falls back to the serial port.

## 4. Rules for this lane

- Every fast path keeps the slow one as fallback and says when it is exact.
- A new technique lands with a line in `bench-control.cx` and a check that can fail.
- Readers of the screen go through `cqdirty` generations; nobody else calls the hypervisor's
  clear-on-read log.
- Pure cx, written from the Linux KVM API document, the virtio specification and vendor documents; no
  QEMU code.
