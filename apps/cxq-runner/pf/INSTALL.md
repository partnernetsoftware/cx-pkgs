# Network fence for the cxq VZ guests (owner-root step, batched)

The anchor (`cxq-runner pf-anchor`) lets a job guest reach GitHub (443), a public resolver and DHCP from the
gateway, and nothing else (not the M4 host, RFC1918, the tailnet, link-local). Reviewed by cc (company-dev-hub #9
7877398489); not applied yet. It needs root on the M4, so the steps are collected for the owner instead of run by an agent.

**pf is off by default on macOS and `pfctl -E` does not survive a reboot.** The control plane requires
`pfctl -s info` to show `Status: Enabled` before it leases a guest, and the canary must be run again after every reboot.

## Final commands (root, once)

1. As the normal user, write the files:
   `mkdir -p ~/cxq/pf && ~/cxq/bin/cxq-runner pf-anchor > ~/cxq/pf/cxq-vz.pf`
   `~/cxq/bin/cxq-runner github-ranges --token-file ~/cxq/token --out ~/cxq/pf/github.table`
2. As root, load the anchor and the table, enable pf:
   `sudo pfctl -a com.apple/250.cxq-vz -f /Users/wjc/cxq/pf/cxq-vz.pf`
   `sudo pfctl -a com.apple/250.cxq-vz -t cxq_github -T replace -f /Users/wjc/cxq/pf/github.table`
   `sudo pfctl -E`
3. Survive reboots and tell the control plane: a root LaunchDaemon `/Library/LaunchDaemons/com.partnernet.cxq-pf.plist`
   (root, 0644, `RunAtLoad` true, `StartInterval` 60) running
   `/bin/sh -c 'pfctl -E >/dev/null 2>&1; pfctl -a com.apple/250.cxq-vz -f /Users/wjc/cxq/pf/cxq-vz.pf; E=$(pfctl -s info 2>/dev/null | grep -c "Status: Enabled"); R=$(pfctl -a com.apple/250.cxq-vz -s rules 2>/dev/null | grep -c .); echo "enabled=$E rules=$R time=$(date +%s)" > /Users/wjc/cxq/pf/status.tmp && mv /Users/wjc/cxq/pf/status.tmp /Users/wjc/cxq/pf/status'`
   (the daily `-t cxq_github -T replace -f github.table` line is a second, once-a-day daemon or the same one guarded by `[ $(date +%H%M) = 0300 ]`);
   `sudo launchctl bootstrap system /Library/LaunchDaemons/com.partnernet.cxq-pf.plist`.
   The pool then runs with `--pf-status /Users/wjc/cxq/pf/status`: **every lease checks the status line (enabled=1, rules>0,
   time within 3 minutes) and is refused otherwise** (`once` exits 2 "lease refused: ..."; the pool holds new jobs with
   "pf fence not confirmed"). The user-side job that refreshes github.table daily is a LaunchAgent running step 1's `github-ranges` line.
4. Prove it, now and after the next reboot: `pfctl -s info | grep Status` shows `Status: Enabled`, then run
   `cx -run apps/cxq-runner/pf/cxq-canary.cx` inside a guest (a throwaway cxq job); it prints CXQ-CANARY-OK.
   If the host probes connect, the anchor does not see the VZ NAT traffic on this macOS (the interface is not
   `bridge100`, or vmnet forwards before pf): check with `ifconfig | grep -A3 bridge` while a guest runs, fix `vzif`
   in the anchor source, load again. Until the canary is green, do not route untrusted refs to the guests.
5. Undo: `sudo pfctl -a com.apple/250.cxq-vz -F all`; `sudo launchctl bootout system /Library/LaunchDaemons/com.partnernet.cxq-pf.plist`.

## Phase-1 jobs: no artifacts, no cache

The guests cannot reach artifact or cache storage, so a workflow job routed to a cxq runner (its `runs-on` names `cxq-`
or a `CX_RUNNER_` variable) must not use `actions/upload-artifact`, `download-artifact` or `cache`. The check:
`cxq-runner lint-no-artifacts .github/workflows/*.yml` prints `CXQ_NO_ARTIFACTS PASS routed_jobs=N` or the offending
lines (exit 1). Run it in the repository that routes the lane jobs (cx).

Not covered by pf: a guest reaching the host through a shared directory or the VZ console; the guests mount nothing from the host.
