# cxq-runner

Host orchestrator for ephemeral GitHub Actions runners in cxemu VMs: one fresh VM per job, a
one-job JIT runner config per VM, and a fork guard inside every guest. The host credential never
enters a VM. Plan: company-dev-hub `docs/products/cxemu-agent-workstation-and-ci-plan.md`
section 8; fork guard: `docs/infra/self-hosted-runner-fork-guard.md`. The guest side (PID 1,
fork-guard hook, policy rules) is `apps/cxemu/guest/` (`cxrinit.cx`, `cxq-fork-guard.cx`,
`cxqpol.cx`).

Hosts: Linux (KVM, taps, the v1 single-target flags) and macOS (the M4 Pro CI host: one pool for
all six targets on arm64 guests: `lnx-arm64` and `win-arm64` through HVF, `lnx-x64` in the same
arm64 Linux VM running x86_64 binaries through Rosetta for Linux, `win-x64` in the Windows arm64 VM
through Windows' own x64 emulation, `osx-arm64`/`osx-x64` as macOS guests through
Virtualization.framework (`osx-x64` through Rosetta in the guest); `lnx-x64-soft` on cxemu's
software x86_64 CPU is only for kernel/firmware-level x86 jobs, about 100x slower),
described by target profiles (`--targets FILE`, example [`targets.tsv`](targets.tsv)).

Which cx and cx-pkgs CI jobs move onto these runners, in what order, the bar for each move and
the way back to hosted runners: [`ADOPTION.md`](ADOPTION.md).

```sh
cx build apps/cxq-runner/cxq-runner.cx -o cxq-runner
```

## Commands

| Command | What it does |
|---|---|
| `jit --repo OWNER/NAME --token-file F --name N --label L... [--out FILE]` | `POST /repos/OWNER/NAME/actions/runners/generate-jitconfig`; writes `encoded_jit_config` to FILE (mode 0600) or keeps it in memory; prints the runner id |
| `remove --repo OWNER/NAME --token-file F --id ID` | `DELETE /repos/OWNER/NAME/actions/runners/ID` (a runner whose VM died before taking a job) |
| `once ...` | one job lifecycle (below) |
| `pool --slots N ...` or `pool --targets FILE --slots-per-target T=N,...` | runs `once` per slot as child processes, refills a slot when its job ends; SIGTERM/SIGINT: no refills, wait for the running jobs, exit 0; a second signal stops the running jobs. `--jobs M` stops after M jobs (0 = forever). `--health FILE`: one status line rewritten every 5 s (`state=running|draining|stopped time=... slots=... running=... started=... ended=... failed=... last_end=...`) for monitoring and drain scripts. Details: "Pool across targets" |
| `targets --targets FILE` | parses and checks every profile of FILE and prints it with its cxemu argv for slot 1 (no VM, no files) |
| `initrd --initrd BASE --jitconfig-file F --repo R [--policy F] --out FILE` | only build a per-job initramfs (debugging) |

`once` options: `(--repo R --token-file F | --repo R --jitconfig-file F)`, `--slot K` (0..254), and
the VM either from a profile, `--targets FILE --target T`, or from the v1 flags `--kernel BZIMAGE
--initrd BASE.cpio --rootfs GOLDEN.img` (the implicit profile: a Linux guest of the host's
architecture, id `lnx-x64` or `lnx-arm64`, labels `cxq-runner`, `cxq-linux-<x64|arm64>` and
`cxq-lnx-<x64|arm64>`). Network: `--tap NAME` or `--net user|tap` (see "Networking"). Values that
override the profile: `--label L` (repeat), `--mem MB` (implicit: 2048), `--cpus N`,
`--accel kvm|hvf|vz|soft|auto` (passed to cxemu as `--accel`), `--timeout SEC` (job timeout,
60..86400, implicit: 3600), `--kernel/--initrd/--rootfs` (replace the profile's images). Others:
`--policy FILE`, `--facts FILE`, `--keep-logs DIR`, `--cxemu PATH` (default `cxemu` on PATH),
`--name N`, `--dns IP`, `--resolv-conf FILE`, `--ca-file PEM`, `--no-clone`, `--dry-run`.
Offline testing: `--jit-response FILE` takes FILE as the 201 body instead of calling the API.

`--dry-run` (once, pool, jit, remove) prints the plan: API request (token shown only as
`<token from FILE>`), files it would create, the policy, the kernel command line and the full
`cxemu` argv; pool: the slots, their targets and the memory plan. No network, no VM, no files.
The `exec:` line displays the child argv using POSIX-style quoting on all hosts. The runner
passes that argv directly to the process launcher. Dry-run paths can refer to files that
would only be created during a real run.

Exit status: 0 done (once: the guest reported `rc=0`); 1 the guest reported a failure or no exit
marker; 2 usage or host error; 3 GitHub API error; 124 the guest or the VM timed out; 130 `once`
was interrupted (VM killed, job files deleted).

## Target profiles (`--targets FILE`)

One row per target, tab-separated, 12 columns (the 12th may be left off); `-` means the default;
`#` lines, blank lines and a header row starting with `target` are skipped. Example for the Mac:
[`targets.tsv`](targets.tsv) (image paths are examples; the `macos-vz` argv template is a
placeholder, see below; the `windows` rows run `cxemu fw`).

| # | Column | Values |
|---|---|---|
| 1 | `target` | id, `[A-Za-z0-9._-]`, < 32 chars: `lnx-x64`, `lnx-arm64`, `win-x64`, `win-arm64`, `osx-arm64`, `osx-x64` |
| 2 | `labels` | comma list of runner labels; `-` = `cxq-runner,cxq-<target>` |
| 3 | `kind` | `linux-direct-boot` (kernel + initrd + disk + cmdline), `macos-vz`, `windows` |
| 4 | `accel` | `kvm`, `hvf`, `vz`, `soft`, `auto` (cxemu `--accel`); `-` = not passed |
| 5 | `mem` | MB of guest memory (64..1048576) |
| 6 | `cpus` | 1..256 (cxemu `--cpus`); `-` = not passed |
| 7 | `timeout` | job timeout `SEC` or `SEC+MARGIN`; cxemu `--timeout` = SEC+MARGIN, the host kills the VM at SEC+2*MARGIN; default margin 120 s. Slow boots (soft CPU, Windows) need a bigger margin, because the guest's own timer starts after boot |
| 8 | `net` | `user`, `tap` (pool: `--tap-prefix` + slot; once: `--tap`), `tap:PREFIX` (PREFIX + slot); `-` = host default |
| 9 | `images` | comma list `KEY=PATH`, key `[a-z0-9-]`. `disk` (golden image) is required; `kernel` for `linux-direct-boot`; `initrd` (base cpio) for `deliver initrd`. `disk` and every `rw-*` key get a per-job copy next to the image (`.cxq-job-<slot>-<pid>[-KEY].img`); other keys are used in place (read-only inputs) |
| 10 | `deliver` | how the JIT config reaches the guest: `initrd` (appended to the base initramfs; default for `linux-direct-boot`), `jobdisk` (a 1 MiB raw disk holding a newc archive: `job/` 0700, `job/jitconfig` 0600, `job/policy` 0644, `job/cmdline` 0644, then zeros; default for the others), `dir` (a 0700 directory with `jitconfig` 0600, `policy` 0644, `cmdline` 0644, for a shared folder) |
| 11 | `argv` | cxemu argv template, words split at spaces; `-` = built in (only `linux-direct-boot`): `{cxqemu} run [--accel {accel}] [--cpus {cpus}] --kernel {kernel} --initrd {initrd} --disk {disk} --net {net} --mem {mem} --timeout {timeout} --append {cmdline}` |
| 12 | `append` | kernel command line before the `cxq.*` words; `-` = `console=ttyS0 reboot=k panic=-1` for Linux (arm64 guests: `console=ttyAMA0 ...`), empty for the others |

Placeholders: `{cxqemu}` (`--cxemu`), `{kernel}`, `{initrd}` (the per-job initramfs with `deliver
initrd`, else the base image), `{disk}` (per-job copy), `{golden}`, `{img:KEY}` (per-job copy for
`rw-*`, else the path), `{jobdisk}` (only `deliver jobdisk`), `{jobdir}` (only `deliver dir`),
`{mem}`, `{cpus}`, `{accel}`, `{timeout}` (VM limit), `{job_timeout}`, `{net}` (the whole `--net`
value), `{mac}`, `{slot}`, `{name}` (runner name), `{cmdline}`, `{dns}`, `{target}`. A value may hold
spaces and stays one argv word. An unknown placeholder, or one without a value for that target
(`{accel}` with accel `-`, `{jobdir}` without `deliver dir`, ...), is refused when the file is
loaded; `targets` shows every row's argv. Paths with spaces cannot be written in a template word.

The guest gets the network and timeout as `cxq.ip=... cxq.gw=... cxq.dns=... cxq.timeout=SEC`: on
the kernel command line for Linux, and as `job/cmdline` in the job disk or job directory for the
others, where the guest agent has to read it.

**For the macOS and Windows threads (requirements, not implemented here):** the `macos-vz` and
`macos-vz` rows of `targets.tsv` use guessed flags (`cxemu macos run --disk --aux --hw-model
--job-disk --rosetta ...`). The `windows` rows are real: `cxemu fw --arch arm64 --firmware ... --nvme DISK --nvme-ro JOBDISK`,
with the job disk a 16 MiB FAT16 volume labelled CXQJOB (`vm.fatimg`: jitconfig, policy, timeout, net) that `cxq-wrinit` reads. Replace them when those command
lines are final (the `macos-vz` rows now use the tested `cxemu macos run` line); nothing in cxq-runner depends on the flag names. The `lnx-x64` row runs `cxemu run --accel vz ... --rosetta` (Linux on
Virtualization.framework, console `hvc0`, uncompressed arm64 `Image`); `cxrinit` (built for
lnx/arm64) mounts the virtio-fs tag `rosetta` and registers it with binfmt_misc when the command
line has `cxq.rosetta=1`, so the initrd needs `virtiofs` and `binfmt_misc` modules. Their guest images must contain
the equivalent of `apps/cxemu/guest/`: an agent that reads `job/jitconfig`, `job/policy` and
`job/cmdline` (from the job disk, a raw newc archive up to `TRAILER!!!`, or the shared folder),
configures the network, prints `CXQ-RUNNER-START` / `CXQ-RUNNER-EXIT rc=N` /
`CXQ-RUNNER-TIMEOUT` / `CXQ-RUNNER-ERROR ...` on the console cxemu streams to its stdout, starts
the runner with the JIT config, and installs the fork-guard hook (`ACTIONS_RUNNER_HOOK_JOB_STARTED`
pointing at a `.sh` (macOS) or `.ps1` (Windows) wrapper of the `cxqpol.cx` rules) before the runner
starts. A `dir` share should be mounted read-only; its `jitconfig` is 0600 and owned by the host
user, so the agent reads it as root (or the share maps ownership).

## Networking

- `tap` (Linux hosts): `cxemu --net tap:NAME,mac=52:54:00:77:00:<slot hex>`, guest
  `cxq.ip=10.77.<slot>.2/24 cxq.gw=10.77.<slot>.1 cxq.dns=<DNS>`. DNS: `--dns`, else the first
  non-loopback `nameserver` of `--resolv-conf` (default `/run/systemd/resolve/resolv.conf`), else
  `1.1.1.1`. Host setup below.
- `user` (user-mode NAT inside cxemu, no host setup, no root): `--net user,mac=52:54:00:77:00:<slot
  hex>`, guest `cxq.ip=10.0.2.15/24 cxq.gw=10.0.2.2 cxq.dns=10.0.2.3` (`--dns` overrides the DNS).
  Every VM has its own NAT, so all guests use the same address.
- Choice: `once`: `--tap NAME`, else `--net`, else the profile's `net`, else user on macOS hosts
  (Linux hosts: `--tap` is required, as in v1). `pool`: `--net`, else the profile's `net`, else tap
  (`--tap-prefix` + slot) when `--tap-prefix` is given, else user on macOS and tap elsewhere.
  `--tap` with `--net user` is refused.

## GitHub names of macOS guests, and guests that never connect

A `macos-vz` guest gets the NAT host as its resolver by DHCP; the pf anchor blocks that (and allows DNS only to a
public resolver), and the host's default route may be a VPN whose fake-IP resolver answers addresses outside the
GitHub ranges. So the host resolves the names itself: `cxq-runner once` takes every GitHub host name found in the
JIT config (the per-repository pipelines host, the broker, the token service) plus a fixed list (github.com,
api, codeload, objects, raw, results-receiver ...), resolves them with the host's resolver and checks each address
against `--github-table FILE` (the file `github-ranges` writes; the pf table). A name of the JIT config that does not
resolve, or resolves outside the table, refuses the lease (exit 2, the JIT runner is removed) and says which name and
address. Other names that fail or leave the table are left out. The pairs travel as `cxq.hosts=NAME:IP,...` in
`job/cmdline`; the macOS guest agent (`cxqjob-mac.cx`) appends them to `/etc/hosts` and proves one TCP connection to
the first address on port 443 within 30 s (else `CXQ-RUNNER-ERROR step=net what=tcp 443 ...` and the guest halts).
A name that is not in the list is resolved by the guest through the fence and fails visibly. The addresses are pinned
for the job (at most the job timeout). `cxq-runner hosts (--jitconfig-file F | --fixed-only) [--github-table T] [--dry-run]` is the
read-only probe of the same logic; it prints names and addresses only, never the config (`--fixed-only` needs no config at all: a JIT config holds runner credentials; `--check-ip A.B.C.D` tells whether an address is in the table).

Fail fast: the console must show `CXQ-RUNNER-START` within `--start-timeout` seconds (default 900) and, once it did,
the runner must be `online` at GitHub within `--connect-timeout` seconds (default 240; polled every 10 s). Otherwise
the guest is stopped, the JIT runner removed and `once` exits 2 with the reason (instead of idling for the job
timeout). 0 turns a check off; an API answer that is not understood never stops a guest.

There is no option that lets a guest open TCP to a host address (`--guest-proxy` and its firewall rule 3b were removed: the
host's own services would be one connection away). A proxy for the guest goes through virtio-vsock only:

Over virtio-vsock, with no network path and no firewall rule: `--guest-proxy-vsock A.B.C.D:PORT` (for the owner's proxies
on the M4 that listen on 127.0.0.1 only, e.g. `127.0.0.1:8888`). The guest agent starts a relay (`guest/cxqvrelay.cx`):
it listens on the guest's 127.0.0.1:3128 (`cxq.proxy=http://127.0.0.1:3128` is what the runner and the job's tools
use) and on a vsock port (`cxq.relay=7710`). Virtualization.framework only lets the host open vsock connections, so
`cxemu macos run ... --vsock-proxy A.B.C.D:PORT --vsock-allow NAMES [--vsock-proxy-port 7710]` keeps four idle connections
open to that port; a program in the guest connecting to 3128 takes one and the agent writes `G` on it.

The host side is a filter, deny by default, and the guest cannot change it: cxemu reads the first request (at most 8 KiB,
5 s) and accepts only `CONNECT name:443 HTTP/1.0|1.1` for a name of the allow-list (exact names, or `*.suffix`;
the runner passes `github.com,*.github.com,*.githubusercontent.com` and the exact storage accounts of the job log and artifact
services that 267 finished jobs of our repositories used (`productionresultssa` 0, 3, 4, 5, 6, 8, 10, 11, 12, 13, 14, 15, 19, 30, 31
and 32 under `.blob.core.windows.net`, so the accounts are not a run 0..19; GitHub's published list has only the wildcard,
which is refused, and a pattern would let a job reach an account nobody has registered yet, so every other account stays refused
and cxemu logs it by name), plus `--guest-proxy-allow NAMES`, e.g. the
download hosts the workflows use; a wildcard under a shared-hosting name such as `*.blob.core.windows.net`, `*.windows.net` or
`*.amazonaws.com` is refused, because it would reach anybody's storage). Everything else gets 403 (400 malformed or too long, 405 for a plain HTTP request; a head that
takes more than 5 s is dropped) and a log line: IP addresses, `localhost`, `.local`, other ports, names off the list. For an
accepted request cxemu opens one TCP connection to the target and sends a head it wrote itself (`CONNECT name:443` and `Host`),
so the guest's own headers never reach the proxy. It then reads the proxy's answer (at most 2 KiB, 5 s) and only on a 2xx sends
the answer on to the guest and pipes both ways; for any other answer, or none, the guest gets 502 and both connections are
closed, so a proxy that refuses but keeps the connection open can not be handed a second, unfiltered request. `--vsock-proxy` without a safe `--vsock-allow` list
refuses to start. Since the target (the owner's proxy on the M4) can reach the host's own services, this filter is the
fence. Before the runner starts, the guest proves `curl -x ...` to api.github.com gives 200 and that the proxy refuses
`127.0.0.1:22`, `192.168.1.1`, the NAT gateway, a tailnet address, `example.com`, a storage-account name off the list and a plain HTTP request, and that a second request on a refused tunnel gets no 200 (`CXQ-RUNNER-NET proxy=ok refusals=ok`), else it halts with
`CXQ-RUNNER-ERROR step=net what=proxy`. `check-cxq-vrelay.cx` tests the filter and the refused-tunnel case (53 cases) and the relay over loopback
TCP on Unix hosts; the macOS parts (AF_VSOCK in the guest, `vz_vsock` on the host) were proven on the M4.

## Per-job disks

`disk` and `rw-*` images are copied next to the golden image (same filesystem, so a clone works),
mode 0600, and unlinked after the job:

1. macOS: `clonefile(2)` (APFS copy-on-write). cxq-runner calls the BSD syscall directly through
   `sy_syscall6` (std has no clonefile wrapper): number 462 = `clonefileat(src_dirfd, src,
   dst_dirfd, dst, flags)` in xnu's `syscalls.master` (neighbours: 461 getattrlistbulk, 463 openat,
   which `std/sys/sysnums.cx` also has as 463), `AT_FDCWD` = -2 on Darwin, flags 0;
   `sy_syscall6` adds the BSD class bits itself. The clone takes the golden image's mode, so it is
   chmod'ed to 0600 right after.
2. Linux: `FICLONE` (btrfs, XFS with reflink).
3. Fallback (other filesystems, another volume, `--no-clone`): a copy that leaves all-zero 64 KiB
   blocks as holes.

`once` prints which one it used (`disk: PATH (clonefile|reflink|sparse-copy)`).

## Pool across targets

```sh
cxq-runner pool --repo OWNER/NAME --token-file ~/.config/cxq-runner/token \
  --targets ~/cxq/targets.tsv \
  --slots-per-target lnx-arm64=2,lnx-x64=1,win-x64=1,win-arm64=1,osx-arm64=1,osx-x64=1 \
  --max-mem 18432 --facts ~/cxq/facts.tsv --keep-logs ~/cxq/logs
```

- Slots: `--slots-per-target T=N,...` and/or repeated `--target T[:N]` (N default 1), 64 in all.
  They are numbered round-robin over the targets (slot 1 = first target, slot 2 = second target,
  ..., then the second slot of each target), so a memory budget starts one VM per target before a
  second of any. Each slot registers its own one-job JIT runner with its target's labels, so a job
  for any of the labels is picked up; the slot refills after each job. `--slots N` (no
  `--targets`) is the v1 pool of the implicit profile.
- `--max-mem MB` (default 0 = no limit): a slot starts only when the memory of the running VMs
  plus its own (profile `mem` + `--mem-overhead`, default 256 MB per VM for cxemu itself) fits.
  Idle slots start longest-idle first, and when the first one does not fit, the ones behind it
  wait too, so a large VM is not starved by small ones. A target whose VM alone exceeds the budget
  is refused at start. On the 24 GiB M4 Pro: `--max-mem 18432` leaves about 6 GiB for macOS.
- Host first (the pool shares the Mac with the host runners, which come first):
  `--yield-to PATTERN [--yield-max N]` starts no new slot while `pgrep -f PATTERN` finds another
  process (e.g. `Runner.Worker` of a host runner) and N (default 1) cxq slots are already running;
  `--min-free-mb MB` holds new slots while the image volume or `$HOME` has less free space;
  `--pause-file F` holds new slots while F exists (an operator or a host-runner hook can create it).
  The pool prints `pool: holding new jobs: REASON` / `pool: resuming new jobs` when this changes.
- A slot whose job fails within 60 s (API, host or VM start error, e.g. the Mac's 2-VM limit) waits
  1, 2, 4, 8, then 16 minutes before it registers another runner; a longer job resets the wait.
- A runner interrupted by SIGTERM/SIGINT after it started is removed from GitHub (404 = already gone).
- A guest that hits its timeout is followed by a GET of its runner: not busy = it never took a job, an idle recycle (exit 0, not counted as failed in --health); busy or unknown = exit 124. Either way the runner is removed from GitHub, so no offline leftovers build up.
- At most 2 `macos-vz` slots in all: Virtualization.framework runs at most two macOS guests at once
  (the macOS licence allows two extra instances per Mac); more is refused at start.
- The image SHA-256 for the facts is computed once per golden image at pool start (a macOS image
  of 50+ GB takes a while) and passed to the children.
- `--dry-run` prints each target, each slot with its target, network, VM memory and child argv,
  and which slots the budget starts first.

## Labels per target

| Target | Runner labels | Workflow `runs-on` |
|---|---|---|
| lnx-x64 | `cxq-runner`, `cxq-lnx-x64` (implicit profile also `cxq-linux-x64`) | `[self-hosted, cxq-runner, cxq-lnx-x64]` |
| lnx-arm64 | `cxq-runner`, `cxq-lnx-arm64` (implicit profile also `cxq-linux-arm64`) | `[self-hosted, cxq-runner, cxq-lnx-arm64]` |
| win-x64 | `cxq-runner`, `cxq-win-x64` | `[self-hosted, cxq-runner, cxq-win-x64]` |
| win-arm64 | `cxq-runner`, `cxq-win-arm64` | `[self-hosted, cxq-runner, cxq-win-arm64]` |
| osx-arm64 | `cxq-runner`, `cxq-osx-arm64` | `[self-hosted, cxq-runner, cxq-osx-arm64]` |
| osx-x64 | `cxq-runner`, `cxq-osx-x64` | `[self-hosted, cxq-runner, cxq-osx-x64]` |

Never use `cxq-runner` alone in `runs-on`: any target could take the job. Only `push`,
`workflow_dispatch` and `schedule` workflows may use these labels (see "Fork safety").

## macOS host service

Run cxq-runner as a dedicated non-admin user (here `cxq`) with a LaunchDaemon (starts at boot,
without a login session; Virtualization.framework guests need the `com.apple.security.virtualization`
entitlement on cxemu, which is the macOS thread's concern):

- token: `~cxq/.config/cxq-runner/token`, one line, `chmod 600`, directory `chmod 700`, owned by
  `cxq`; replace it in place when it rotates (the pool reads it per job);
- profiles: `~cxq/cxq/targets.tsv`; images on the APFS data volume (same volume as the job copies,
  so clonefile works), owned by `cxq`, golden images read-only (`chmod 444`);
- logs: launchd stdout/stderr to `~cxq/cxq/log/pool.log` (rotate with newsyslog), job consoles with
  `--keep-logs ~cxq/cxq/logs`;
- facts: `--facts ~cxq/cxq/facts.tsv`.

`/Library/LaunchDaemons/com.partnernet.cxq-runner.plist` (example; `launchctl bootstrap system
<plist>`, stop with `launchctl bootout system/com.partnernet.cxq-runner`, which sends SIGTERM: the
pool stops refilling and waits for the running jobs, so give it `ExitTimeOut`):

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.partnernet.cxq-runner</string>
  <key>UserName</key><string>cxq</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/local/bin/cxq-runner</string><string>pool</string>
    <string>--repo</string><string>OWNER/NAME</string>
    <string>--token-file</string><string>/Users/cxq/.config/cxq-runner/token</string>
    <string>--targets</string><string>/Users/cxq/cxq/targets.tsv</string>
    <string>--slots-per-target</string><string>lnx-arm64=2,lnx-x64=1,win-x64=1,win-arm64=1,osx-arm64=1,osx-x64=1</string>
    <string>--max-mem</string><string>18432</string>
    <string>--yield-to</string><string>Runner.Worker</string>
    <string>--min-free-mb</string><string>61440</string>
    <string>--cxemu</string><string>/usr/local/bin/cxemu</string>
    <string>--facts</string><string>/Users/cxq/cxq/facts.tsv</string>
    <string>--keep-logs</string><string>/Users/cxq/cxq/logs</string>
  </array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>
  <key>ExitTimeOut</key><integer>21600</integer>
  <key>StandardOutPath</key><string>/Users/cxq/cxq/log/pool.log</string>
  <key>StandardErrorPath</key><string>/Users/cxq/cxq/log/pool.log</string>
</dict>
</plist>
```

macOS has no `/etc/ssl/certs/ca-certificates.crt`; `/etc/ssl/cert.pem` exists on current releases
(sys.roots finds it), otherwise pass `--ca-file`.

## One job (`once`)

Whoever starts a guest with `once` (a hand-started canary guest included) is responsible for making sure it is shut down when the work is done. The macOS guests (`osx-arm64`, `osx-x64`) are given 4096 MB each.

1. JIT config: `POST generate-jitconfig` with
   `{"name":N,"runner_group_id":1,"labels":[...],"work_folder":"_work"}` and headers
   `Authorization: Bearer <token>`, `Accept: application/vnd.github+json`,
   `X-GitHub-Api-Version: 2022-11-28`, `User-Agent: cxq-runner`; expects 201 with
   `encoded_jit_config` and `runner.id`. Or read `--jitconfig-file`. Runner name:
   `cxq-<slot>-<time>-<pid>` (implicit profile) or `cxq-<target>-<slot>-<time>-<pid>`.
2. Job disks: see "Per-job disks".
3. Delivery (`deliver initrd`; `jobdisk` and `dir` are in "Target profiles"): the job initramfs
   (0600, in a private 0700 temp dir): the bytes of `BASE.cpio`, zero padding to a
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
4. VM (implicit profile, tap): `cxemu run --kernel BZIMAGE --initrd JOB.cpio --disk JOB.img
   --net tap:NAME,mac=52:54:00:77:00:<slot as 2 hex digits> --mem MB --timeout SEC+120
   --append "console=ttyS0 reboot=k panic=-1 cxq.ip=10.77.<slot>.2/24 cxq.gw=10.77.<slot>.1
   cxq.dns=<DNS> cxq.timeout=SEC"`; other profiles: their argv. The VM limit is the job timeout
   plus the margin (120 s by default) so that the guest's own `CXQ-RUNNER-TIMEOUT` report and halt
   come first; the host kills the VM at job timeout + 2 x margin in any case.
5. The console (stdout+stderr of cxemu) streams into a 0600 log; the host watches for
   `CXQ-RUNNER-START` (boot-to-start time), `CXQ-RUNNER-EXIT rc=N` (last one wins),
   `CXQ-RUNNER-TIMEOUT` and `CXQ-RUNNER-ERROR` (printed).
6. The job disks, the job initramfs / job disk / job directory and the temp dir are deleted; the
   console log is moved to `--keep-logs DIR/<time>-<runner>.log` or deleted. When the runner was
   registered here and the guest never printed `CXQ-RUNNER-START`, the runner is deleted through
   the API.
7. `--facts FILE` gets one TSV row (header written when the file is new):
   `time repo slot runner boot_to_start_s total_s guest_rc cxqemu_rc image_sha256 target`
   (`guest_rc` is a number, `timeout`, or empty; `boot_to_start_s` empty when no start marker).
   The image SHA-256 is computed once per golden image per `pool` run (passed to each child) or
   once per `once`. v1 files have 9 columns; new rows add `target` and cxq-runner warns when it
   appends to a file with the v1 header (start a new file, or add `\ttarget` to its header).

## Host setup for tap networking (Linux, per slot K)

```sh
ip tuntap add dev cxqK mode tap user <runner-host-user>
ip addr add 10.77.K.1/24 dev cxqK && ip link set cxqK up
sysctl -w net.ipv4.ip_forward=1
iptables -t nat -A POSTROUTING -s 10.77.0.0/16 ! -d 10.77.0.0/16 -j MASQUERADE
# guests reach the internet only: not the host, not each other
iptables -A INPUT -i cxq+ -j DROP
iptables -A FORWARD -i cxq+ -o cxq+ -j DROP
```

The user running cxq-runner needs `/dev/kvm` and the taps; it does not need root. With `--net
user` no host network setup is needed (a guest then reaches the host through 10.0.2.2 as far as
cxemu's user-mode NAT allows; check that NAT's rules before relying on "internet only").

## Fork safety

- Labels: `cxq-runner` + `cxq-<target>` ("Labels per target"). Only `push`, `workflow_dispatch` and `schedule`
  workflows may use them; pull-request workflows stay on GitHub-hosted runners. Workflow `if:`
  guards alone are not enough (a fork PR runs its own workflow files), so:
- every guest image installs `/usr/local/bin/cxq-fork-guard` as the runner's job-started hook
  (macOS and Windows images: the equivalent hook is a requirement on those threads, see "Target
  profiles"; until their images have it, do not give those targets slots)
  (`ACTIONS_RUNNER_HOOK_JOB_STARTED`, through the wrapper `cxq-fork-guard.sh`, because the runner
  only runs hooks ending in .sh/.ps1/.js); it reads the policy the host put in `job/policy` and fails
  the job before checkout unless the repository is a `repo` line and the event an allowed
  `event` (`pull_request`, `pull_request_target`, `issue_comment`, `workflow_run` are refused
  even when listed; `apps/cxemu/guest/cxqpol.cx`);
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
`tools-a`) builds cxq-runner and `tests/fake-cxemu.cx`, a stand-in VM (`run`, `macos run`,
`windows run`) that prints the guest markers and records its argv, the job files and their modes,
and covers the request body, a recorded 201 response (`tests/fixtures/`, fake values),
the initramfs layout parsed back (both archives, padding, modes, contents), the dry-run plan,
`once` with the fake VM in four modes (facts rows, disk clone, cleanup, kept log) and a two-slot
pool; then the profiles: `targets.tsv` parses (6 targets, their argv), 23 malformed rows refused
with their messages, dry-run argv per kind (built-in Linux argv with accel/cpus, a `macos-vz`
template with a `rw-*` copy and job disk, a `windows` template with a job directory and
`tap:PREFIX`), network choice and guest cmdline (tap, user, `--dns`, host default), flag overrides;
real runs through the fake: the job disk parsed back (4 entries, 1 MiB, zero tail), the job
directory files and modes (dir 0700, jitconfig 0600), per-job copies 0600 and byte-equal with
`--no-clone` (sparse copy) and with the host's clone (macOS: must be `clonefile`), facts `target`
column; the six-target pool plan of `targets.tsv` with `--max-mem 18432` (round-robin slots, child
argv, first wave), budget refusals, the two-macOS-guest limit, and a real two-target pool whose
budget fits one VM (never two running, both targets served) or two. No network, no KVM.

Not covered by the check: a real VM (needs `/dev/kvm` or HVF, a kernel, base initramfs and golden
image), the real API with a real credential, `FICLONE` on a reflink filesystem (the sparse-copy
fallback is covered), clonefile on a real Mac until the check runs on the macOS CI legs (written
and run on lnx/x86_64 only), cxemu's `--net user`, `--accel`, `--cpus` and the `macos`/`windows`
subcommands (other threads; the argv is checked, not the VM).

## Lane-only jobs and the network fence (cc's milestone 3, phase 1)

- `--runner-group-id N` (default 1) sets `runner_group_id` of generate-jitconfig; an organisation's
  lane runners usually live in their own group.
- `--repo-id N` and `--allow-ref PATTERN` (up to 4, `refs/...`, one trailing `*`) add `repo_id` and
  `ref` lines to the fork-guard policy the guest hook enforces (`cxq-fork-guard`, rules in
  `apps/cxemu/guest/cxqpol.cx`, `cxqp_decide_ex`): the job's `GITHUB_REPOSITORY_ID` must be one of the
  ids and `GITHUB_REF` must match one pattern, e.g. `--repo-id 1479043670 --allow-ref 'refs/heads/lane/*'`
  only takes pushes to `lane/*` of that repository. A policy with these lines refuses a job whose id
  or ref is unset (fail closed) and `pull_request*` events stay refused whatever the ref. The
  guest image must carry the new `cxq-fork-guard` (an older guard refuses a policy with these lines).
- `pf/` holds a draft pf anchor that fences the VZ NAT subnet (GitHub 443 and DNS only; not the
  host, RFC1918 or the tailnet), `cxq-runner github-ranges` (writes GitHub's IPv4 ranges for the pf table), a guest-side canary (`pf/cxq-canary.cx`) and the one-time
  root step (`pf/INSTALL.md`). It is not applied yet; the canary decides when it is.

The host relay's tunnels are gated: after the upstream proxy's 2xx the guest may send exactly one TLS ClientHello and nothing more until the far side answers. The hello is collected until its record is complete (5 s, so it may arrive in several reads), must be well formed with nothing after the record, and must carry exactly one server_name equal to the CONNECT host. The far side's first bytes must be a ServerHello record: a TLS alert or anything else closes the tunnel. A proxy that answers 200 without dialing and then reads requests again sees no second CONNECT from the guest before the far side's ServerHello, and a hello naming another host is never sent. Limit: nothing is checked after the ServerHello. With a proxy that goes back to reading requests once the far side closes, a guest can send junk through a real tunnel, the far side closes, and a second CONNECT is then read and answered. Before a pool switch the host must probe the real proxy for this at relay start (follow-up PR), or the tunnel needs TLS record framing, or the guests need our own proxy.

Proxy probe: cxemu with `--vsock-proxy` probes the real proxy before it creates the guest and does not start when the probe fails (rc 2). The probe opens a real tunnel to the first name of the allow list, waits for the far side's ServerHello, sends junk and at once a second `CONNECT NAME:443` on the same connection, and requires that the proxy ends the connection within 1.5 s with no HTTP reply anywhere after the first head; the second request is repeated every 100 ms until then, because the first one is taken as tunnel data while the far side is still open. An idle timeout of the proxy under about 100 ms is not covered. A proxy that answers, answers late, closes late or stays silent fails. Every relay start repeats it, so a proxy upgrade is covered; a proxy that is restarted while a relay is running is not.
