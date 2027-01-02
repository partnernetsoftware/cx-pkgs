### Layer 5: applications

- `cxemu` (`apps/cxemu/cxemu.cx`, `cqvirt.cx`, `cqmac.cx`): run / mcp / selftest / macos
  run|mcp|clone. `fw` and `fw-disk` (the UEFI PC, `cqfw.cx`) are the program `cxemu-fw`, which
  `cxemu` runs from its own directory ([#53]): one program with everything is over the arm64
  compiler's limit of 2048 functions.
- `cxq-runner` (`apps/cxq-runner`, main): a fresh VM per GitHub job, JIT runner config, in-VM fork
  guard (`guest/cxrinit.cx`, `cxq-fork-guard.cx`, `cxqpol.cx`); M4 Pro VZ pool mode in [#78]; the
  macOS runner image runs `guest/cxqjob-mac.cx` (job agent: job disk in, CXQ-RUNNER-* markers out,
  `cxq.x64=1` = the x64 runner under Rosetta) ([#72]); a macOS guest behind the pf fence reaches GitHub
  through pinned host-resolved names (`cxq.hosts`) or one host address over virtio-vsock
  (`guest/cxqvrelay.cx`: the host keeps idle vsock connections to the agent's relay port, the guest's
  127.0.0.1:3128 is the other end; the host side only passes `CONNECT name:443` for an allow-list of names and writes the
  request it forwards itself);
  adoption order in section 6a.
- `cx-ctr` (`apps/cx-ctr` + `pkgs/ctr`, [#56]): OCI pull, layer store, Linux namespaces and cgroups
  runtime (container track C0/C1): rootless by default (user namespace), overlay root, pivot_root,
  cgroup v2 limits. On macOS and Windows hosts the same CLI will drive cx-ctr inside a small cxemu
  Linux guest over the guest-agent channel (C2 design in `apps/cx-ctr/README.md`).
- `winimg` (`apps/cxemu/winimg`, main): offline-built minimal Windows images from evaluation ISOs;
  disks published privately in `cxq-images`.
- `cx-darwin` (layer 3, [#64]).
- `cx-windows` and its list runner `wincheck` (layer 3, [#257]).
