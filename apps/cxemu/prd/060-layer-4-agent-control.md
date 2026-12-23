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
- **MCP**: `cqmcp.cx` (x86 and arm64 machines, main; the UEFI PC through `cxemu fw --mcp`, with
  guest resets restarting the machine inside one session, [#58]) and `cqmac.cx` (VZ, main) expose the same tool
  names; contract in [COMPUTER-USE.md](COMPUTER-USE.md) (computer-use v2).
- **App lab** (`cxemu-lab.cx`, check `tests/check-cxemu-lab.cx`; [COMPUTER-USE.md](COMPUTER-USE.md) section 8):
  how an app thread tests its own app in a clean guest. It wraps `cxemu mcp` with a sparse
  throwaway copy of a base disk (or a copy-on-write fork of a snapshot with `--restore`), copies
  the app in, then either runs one command (`--run`) or hands the MCP session over, and keeps the
  last screen and the console. `--host-net` lets the guest reach the host's loopback servers
  (a test web server, a SOCKS5 hop) at 10.0.2.2. First guest: the Linux desktop image
  (`lab/mk-desktop-image.cx`, the same recipe as the CI desktop job).
