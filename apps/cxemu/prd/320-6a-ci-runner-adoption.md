## 6a. CI runner adoption

How cx and cx-pkgs CI cells move onto cxq-runner VMs: `apps/cxq-runner/ADOPTION.md` ([#78]). Order agreed with cc (mailbox #9):
1) cx-pkgs lnx/arm64 on the M4 Pro (VZ arm64 Linux guest); 2) cx Linux x86_64 lanes and cx-pkgs
lnx/x86_64 on an x86 KVM-accel host (Vultr); 3) osx/x86_64 + osx/arm64 via macOS guests on the
M4 Pro; 4) cx linux-arm64; 5) cx-pkgs Windows cells. Each move: shadow for 10 pushes, then flip a
per-cell repo variable; fallback = flip back. The runner row above changes in the PR that wires
each stage.
