## 5a. Lightweight sandbox track (after the VMs are stable)

Owner idea (2026-12-18): once lightweight virtualization is stable, add lightweight sandboxes so
even lighter needs are met, and let both evolve together, sharing what they have.

- **Goal:** one isolation spectrum, picked per job by the lightest tier that is safe enough:
  S0 process sandbox → S1 container (cx-ctr) → S2 micro-VM (cx-qemu direct boot, seconds) → S3
  full VM (firmware boot, Windows / macOS guests).
- **S0 per host:** Linux seccomp + Landlock + namespaces; macOS sandbox profiles; Windows
  AppContainer + job objects. Pure cx, no helper binaries.
- **Shared parts:** syscall interception and translation (the SUD path of cx-darwin), snapshot
  and CoW (forks of a sandbox as of a VM), the same MCP control and one policy model (files,
  network, time, resources), one CLI that chooses the tier (`--isolate auto|process|ctr|vm`).
- **Entry criteria:** Linux x64 and the M4 Pro runner cells ✅ for a week; cx-ctr C1 merged; a
  written policy model reviewed. Then S0 on Linux first.
