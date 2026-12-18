# cxq-runner

Host orchestrator for ephemeral GitHub Actions runners in cx-qemu VMs: one fresh VM per job, a
one-job JIT runner config per VM, and a fork guard inside every guest. The host credential never
enters a VM. Plan: company-dev-hub `docs/products/cx-qemu-agent-workstation-and-ci-plan.md`
section 8; fork guard: `docs/infra/self-hosted-runner-fork-guard.md`. The guest side (PID 1,
fork-guard hook, policy rules) is `apps/cx-qemu/guest/` (`cxrinit.cx`, `cxq-fork-guard.cx`,
`cxqpol.cx`).

```sh
cx build apps/cxq-runner/cxq-runner.cx -o cxq-runner
```

## Commands

| Command | What it does |
|---|---|
| `jit --repo OWNER/NAME --token-file F --name N --label L... [--out FILE]` | `POST /repos/OWNER/NAME/actions/runners/generate-jitconfig`; writes `encoded_jit_config` to FILE (mode 0600) or keeps it in memory; prints the runner id |
| `remove --repo OWNER/NAME --token-file F --id ID` | `DELETE /repos/OWNER/NAME/actions/runners/ID` (a runner whose VM died before taking a job) |
| `once ...` | one job lifecycle (below) |
| `pool --slots N [--tap-prefix P] [--jobs M] ...` | runs `once` for slots 1..N as child processes, refills a slot when its job ends; SIGTERM/SIGINT: no refills, wait for the running jobs, exit 0; a second signal stops the running jobs. `--jobs M` stops after M jobs (0 = forever). Tap of slot K: `cxqK` (or `PK`) |
| `initrd --initrd BASE --jitconfig-file F --repo R [--policy F] --out FILE` | only build a per-job initramfs (debugging) |

`once` options: `(--repo R --token-file F | --repo R --jitconfig-file F)`, `--label L` (repeat;
default `cxq-runner` + `cxq-linux-<x64|arm64>` of the host), `--kernel BZIMAGE`,
`--initrd BASE.cpio`, `--rootfs GOLDEN.img`, `--tap NAME`, `--slot K` (0..254), `--mem MB` (2048),
`--timeout SEC` (job timeout, 60..86400, default 3600), `--policy FILE`, `--facts FILE`,
`--keep-logs DIR`, `--cx-qemu PATH` (default `cx-qemu` on PATH), `--name N`, `--dns IP`,
`--resolv-conf FILE`, `--ca-file PEM`, `--dry-run`.
Offline testing: `--jit-response FILE` takes FILE as the 201 body instead of calling the API.

`--dry-run` (once, pool, jit, remove) prints the plan: API request (token shown only as
`<token from FILE>`), files it would create, the policy, the kernel command line and the full
`cx-qemu` argv. No network, no VM, no files.

Exit status: 0 done (once: the guest reported `rc=0`); 1 the guest reported a failure or no exit
marker; 2 usage or host error; 3 GitHub API error; 124 the guest or the VM timed out; 130 `once`
was interrupted (VM killed, job files deleted).

## One job (`once`)

1. JIT config: `POST generate-jitconfig` with
   `{"name":N,"runner_group_id":1,"labels":[...],"work_folder":"_work"}` and headers
   `Authorization: Bearer <token>`, `Accept: application/vnd.github+json`,
   `X-GitHub-Api-Version: 2022-11-28`, `User-Agent: cxq-runner`; expects 201 with
   `encoded_jit_config` and `runner.id`. Or read `--jitconfig-file`.
2. Job disk: `GOLDEN.img` -> `<golden dir>/.cxq-job-<slot>-<pid>.img` (0600): `FICLONE` reflink
   first (btrfs, XFS with reflink), else a copy that leaves all-zero 64 KiB blocks as holes.
3. Job initramfs (0600, in a private 0700 temp dir): the bytes of `BASE.cpio`, zero padding to a
   4-byte boundary, then a second newc archive (`pkgs/vm/cpio.cx`) with `job/` (0700),
   `job/jitconfig` (0600) and `job/policy` (0644). The kernel unpacks concatenated archives and
   skips zero padding between them (the next header must start 4-aligned); a gzip base works the
   same way. The default policy is
   ```
   repo OWNER/NAME
   event push
   event workflow_dispatch
   event schedule
   ```
4. VM: `cx-qemu run --kernel BZIMAGE --initrd JOB.cpio --disk JOB.img
   --net tap:NAME,mac=52:54:00:77:00:<slot as 2 hex digits> --mem MB --timeout SEC+120
   --append "console=ttyS0 reboot=k panic=-1 cxq.ip=10.77.<slot>.2/24 cxq.gw=10.77.<slot>.1
   cxq.dns=<DNS> cxq.timeout=SEC"`. DNS: `--dns`, else the first non-loopback `nameserver` of
   `/run/systemd/resolve/resolv.conf` (the upstream list of systemd-resolved), else `1.1.1.1`.
   The VM limit is the job timeout plus 120 s so that the guest's own `CXQ-RUNNER-TIMEOUT` report
   and halt come first; the host kills the VM at job timeout + 240 s in any case.
5. The console (stdout+stderr of cx-qemu) streams into a 0600 log; the host watches for
   `CXQ-RUNNER-START` (boot-to-start time), `CXQ-RUNNER-EXIT rc=N` (last one wins),
   `CXQ-RUNNER-TIMEOUT` and `CXQ-RUNNER-ERROR` (printed).
6. The job disk, the job initramfs and the temp dir are unlinked; the console log is moved to
   `--keep-logs DIR/<time>-<runner>.log` or deleted. When the runner was registered here and the
   guest never printed `CXQ-RUNNER-START`, the runner is deleted through the API.
7. `--facts FILE` gets one TSV row (header written when the file is new):
   `time repo slot runner boot_to_start_s total_s guest_rc cxqemu_rc image_sha256`
   (`guest_rc` is a number, `timeout`, or empty; `boot_to_start_s` empty when no start marker).
   The image SHA-256 is computed once per `pool` run (passed to each child) or once per `once`.

## Host setup (per slot K)

```sh
ip tuntap add dev cxqK mode tap user <runner-host-user>
ip addr add 10.77.K.1/24 dev cxqK && ip link set cxqK up
sysctl -w net.ipv4.ip_forward=1
iptables -t nat -A POSTROUTING -s 10.77.0.0/16 ! -d 10.77.0.0/16 -j MASQUERADE
# guests reach the internet only: not the host, not each other
iptables -A INPUT -i cxq+ -j DROP
iptables -A FORWARD -i cxq+ -o cxq+ -j DROP
```

The user running cxq-runner needs `/dev/kvm` and the taps; it does not need root.

## Fork safety

- Labels: `cxq-runner` + `cxq-<os>-<arch>`. Only `push`, `workflow_dispatch` and `schedule`
  workflows may use them; pull-request workflows stay on GitHub-hosted runners. Workflow `if:`
  guards alone are not enough (a fork PR runs its own workflow files), so:
- every guest image installs `/usr/local/bin/cxq-fork-guard` as the runner's job-started hook
  (`ACTIONS_RUNNER_HOOK_JOB_STARTED`, through the wrapper `cxq-fork-guard.sh`, because the runner
  only runs hooks ending in .sh/.ps1/.js); it reads the policy the host put in `job/policy` and fails
  the job before checkout unless the repository is a `repo` line and the event an allowed
  `event` (`pull_request`, `pull_request_target`, `issue_comment`, `workflow_run` are refused
  even when listed; `apps/cx-qemu/guest/cxqpol.cx`);
- the host credential stays on the host; the guest only gets the one-job JIT config, which
  registers one ephemeral runner that GitHub deletes after its job;
- repo settings as in the fork-guard document: approval for fork PR workflows from all external
  contributors, read-only default token.

The guest's exit marker is informational (job code running as root in the guest could print one);
it is never used for a security decision.

## Credential

v1 reads a token from `--token-file` (one line; never printed, wiped from memory after use):
a fine-grained personal access token or a GitHub App installation token with repository
**Administration: write** (repository-level runners). Organization-level runners would need the
organization permission **Self-hosted runners: write** and the org endpoint (not implemented).

Follow-up: let cxq-runner mint GitHub App installation tokens itself. That needs a JWT signed with
RS256, and `pkgs/crypto/rsa.cx` has RSA verification only, no RSA private-key signer yet; until it
has one, an installation token is minted outside and written to the token file (it expires after
one hour).

## HTTP and TLS

`pkgs/http/httpc.cx` (`hc_do`) does the POST and DELETE over HTTP/1.1 and TLS 1.3, verifying the
chain against the system trust store: `HcReq.ca_pem_path` = `sy_sys_roots_bundle()` (`sys.roots`:
`/etc/ssl/certs/ca-certificates.crt` and the other usual bundle paths), or `--ca-file`. No leaf
pin, so certificate rotation at api.github.com is fine. Limits:

- no `HTTPS_PROXY` support in httpc (no CONNECT tunnel): the host needs direct egress to
  api.github.com:443;
- systems without a PEM bundle file (Windows; a macOS without `/etc/ssl/cert.pem`) need
  `--ca-file`: httpc's public API takes a PEM path or an `HcTrustSnapshot` loaded from a file, and
  has no entry that takes the in-memory store `hc_trust_load_system` fills;
- httpc speaks TLS 1.3 only (api.github.com offers it).

## Tests

`apps/cxq-runner/tests/check-cxq-runner.cx` (wired in `facts/apps-tests-manifest.tsv`, shard
`tools-a`) builds cxq-runner and `tests/fake-cx-qemu.cx`, a stand-in VM that prints the guest
markers, and covers the request body, a recorded 201 response (`tests/fixtures/`, fake values),
the initramfs layout parsed back (both archives, padding, modes, contents), the dry-run plan,
`once` with the fake VM in four modes (facts rows, disk clone, cleanup, kept log) and a two-slot
pool. No network, no KVM.

Not covered by the check: a real VM (needs `/dev/kvm`, a kernel, base initramfs and golden image),
the real API with a real credential, `FICLONE` on a reflink filesystem (the sparse-copy fallback is
covered), and `--net` (cx-qemu's tap support is being added at the same time).
