# Network fence for the cxq VZ guests (owner-root step, batched)

The anchor (`cxq-runner pf-anchor`) lets a job guest reach GitHub (443) and a public resolver and nothing else (not the
M4 host, RFC1918, the tailnet, link-local). It is a draft for review (see the header) and needs
**one** root step on the M4, which is why it is collected for the owner instead of applied by an agent.

1. Load the anchor (anchors under `com.apple/*` are evaluated by macOS's default `pf.conf`):
   `cxq-runner pf-anchor > ~/cxq/pf/cxq-vz.pf`, then `sudo pfctl -a com.apple/250.cxq-vz -f /Users/wjc/cxq/pf/cxq-vz.pf`
   `sudo pfctl -E` (enable pf if it is off; it stays as the system had it otherwise)
2. Fill the GitHub table, then once a day: as the normal user `cxq-runner github-ranges --token-file ~/cxq/token --out ~/cxq/pf/github.table` (a launchd user job), and as root only the table load `sudo pfctl -a com.apple/250.cxq-vz -t cxq_github -T replace -f /Users/wjc/cxq/pf/github.table` (a root launchd job).
3. Prove it: run `cx -run apps/cxq-runner/pf/cxq-canary.cx` inside a guest (a throwaway cxq job); it prints CXQ-CANARY-OK.
   If the host probes are reachable, the anchor does not see the VZ NAT traffic on this macOS
   (the interface name is not `bridge100`, or vmnet forwards before pf): check with
   `ifconfig | grep -A3 bridge` while a guest runs, fix `vzif`, load again. Until the canary is
   green, do not route untrusted refs to the guests.
4. Undo: `sudo pfctl -a com.apple/250.cxq-vz -F all`

Not covered by pf: a guest reaching the host through a shared directory or the VZ console; the
guests mount nothing from the host.
