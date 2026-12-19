# cx-ctr: containers in cx

`cx-ctr` pulls OCI images from registries and runs them as Linux containers. It is the start of
the cx-qemu container track (C0 images, C1 runtime; see `apps/cx-qemu/PRD.md` section 5): the
cx-qemu line aims past Docker and Podman as well as VMware and Parallels, and the VM work is
what will carry these containers to macOS and Windows hosts.

Clean-room: written from the OCI image, distribution and runtime specifications and the Linux
man pages (namespaces(7), user_namespaces(7), cgroups(7), pivot_root(2), mount(2)). No code or
data from runc, containerd, Podman, Docker or their libraries.

## Use

```sh
cx build apps/cx-ctr/cx-ctr.cx -o cx-ctr
./cx-ctr pull alpine:3.20
./cx-ctr run --rm alpine:3.20 /bin/sh -c 'cat /etc/os-release'
./cx-ctr run --rm --net none -e A=1 -w /tmp alpine:3.20 env
sudo ./cx-ctr run --rm --memory 64m --pids 32 --cpus 0.5 alpine:3.20 cat /sys/fs/cgroup/memory.max
./cx-ctr images
./cx-ctr rootfs alpine:3.20        # prepare and print the image's root tree
./cx-ctr ps; ./cx-ctr rm NAME
```

Store: `--root DIR`, else `$CX_CTR_ROOT`, else `/var/lib/cx-ctr` (root) or
`~/.local/share/cx-ctr`. Private registries: `CX_CTR_REGISTRY_AUTH=user:secret`.

## What it does

| Area | State |
|---|---|
| References | `[host[:port]/]repo[:tag][@sha256:...]`; Docker Hub defaults (`library/`, `registry-1.docker.io`); loopback registries over plain HTTP |
| Registry pull | distribution API v2: Bearer token challenge (anonymous or Basic), OCI index / Docker manifest list to the host platform (`--platform os/arch[/variant]`), manifest, config, layers; blob redirects followed and the token never sent to another origin; every blob checked against its digest (manifests by tag too, and `Docker-Content-Digest`); layers streamed to disk while hashed; blobs already in the store are not fetched again |
| Layers | gzip and plain tar; ustar, pax (`path`, `linkpath`, `size`, ids, `mtime`), GNU long names, base-256 sizes; whiteouts and opaque directories (applied before the layer's own entries); hard links, symlinks; devices and FIFOs as root; owners as root; uncompressed `diff_id` checked; zstd layers refused by name |
| Path safety | every archive path and link is resolved inside the image root (`..` and absolute symlinks cannot leave it) |
| Runtime | user (rootless: container uid 0 = the caller), mount, pid, uts, ipc, cgroup namespaces; network namespace with `--net none` (loopback up); overlay root (image tree never written, writes go to `containers/<id>/upper`); `/proc`, `/dev` (tmpfs + host null/zero/full/random/urandom/tty, devpts, shm), `/sys` (sysfs or read-only bind), cgroup2 at `/sys/fs/cgroup` (own cgroup as root); `/etc/hostname`, `/etc/hosts`, `/etc/resolv.conf`; `pivot_root`; entrypoint/cmd/env/workdir from the image config with overrides; exit status passed through (128+N for signal N) |
| Hardening | just before exec: capability bounding set cut to the container default (CHOWN, DAC_OVERRIDE, FOWNER, FSETID, KILL, SETGID, SETUID, SETPCAP, NET_BIND_SERVICE, NET_RAW, SYS_CHROOT, MKNOD, AUDIT_WRITE, SETFCAP), `no_new_privs`, and a seccomp denylist (`ctr.ctsec`; x86_64 and arm64): module loading, kexec, reboot, swap, mount family, setns/unshare, clone with namespace flags (clone3 answers ENOSYS), bpf, perf_event_open, userfaultfd, keyctl, clock setting, ptrace-adjacent `process_vm_*`, and more answer EPERM; `--privileged` turns all of it off |
| cgroups v2 | `--memory`, `--pids`, `--cpus` in `cx-ctr/<id>` under the unified hierarchy; refused (not ignored) when the hierarchy is not writable or a controller is missing |
| Hosts | builds for all six targets; pull and the store are portable; `run` needs a Linux kernel and says so elsewhere |

Not yet (next C1/C3 steps): `--user`;
subordinate uid ranges for rootless (`/etc/subuid`); `-p` port publishing and a bridge/user-mode
network (cx-qemu's `vm.unet` is the candidate); `-v` bind mounts; `exec`, `logs`, detached runs;
`build`; image push; zstd.

## Tests

- `pkgs/ctr/check-ctr.cx`: offline (references, documents, store, path resolution, layer
  application through a stored two-layer image).
- `apps/cx-ctr/tests/run-ctr-e2e.cx -- CX-CTR PROBE`: a local registry with token auth, an index,
  and blob redirects to another origin that refuses a leaked token; pulls and runs a fixture image
  whose program is `tests/ctr-probe.cx`; rootless and as root (cgroup limits, fork limit, OOM kill).
- CI: job `containers` in `.github/workflows/vm-kvm.yml` on `ubuntu-24.04` and
  `ubuntu-24.04-arm`: the two above, then real images from Docker Hub (alpine with `apk add`,
  ubuntu, `--net none`, limits as root).

## Containers on macOS and Windows hosts (C2 sketch)

As Docker Desktop and `podman machine` do, containers on hosts without a Linux kernel run in a
small Linux VM, here a cx-qemu guest, so the whole stack stays cx:

1. **Machine image.** A Linux kernel plus an initramfs whose `/init` is a cx program (as cx-qemu's
   guest `init` and `cxqga` already are), carrying `cx-ctr` for the guest architecture: lnx/arm64
   on Apple silicon, lnx/x86_64 on x64 Windows. The store lives on a virtio-blk disk (a cx-written
   ext2 formatter on first start, so no mkfs from outside).
2. **Accelerators.** HVF or Virtualization.framework on macOS (cx-pkgs #24, #34), WHP on Windows
   (#29), KVM accel on Linux hosts that want VM isolation; the soft CPU (#39) when none is usable.
3. **One CLI.** The same `cx-ctr` binary on the host: on macOS and Windows, `run`, `ps`, `rm`,
   `images` go to the `cx-ctr` inside the guest over the guest-agent channel (COM2/virtio-serial,
   the JSON-lines protocol cxqga speaks), with stdin/stdout/stderr and the exit status streamed
   back; a pty in the guest for `-t`. `cx-ctr machine start|stop|status` manages the VM.
4. **Fast start.** cx-qemu snapshots restore in about 130 ms (#28); the machine resumes from a
   snapshot taken after boot, so the first `run` does not wait for a kernel boot.
5. **Network and files.** The guest reaches registries through `vm.unet` (user-mode NAT), so pulls
   happen in the guest; `-p` maps a host listener to the guest through `vm.unet` port forwarding;
   `-v` needs a virtio-fs device served by host cx code (the larger C2 item).
6. **amd64 images on Apple silicon.** Rosetta for Linux through Virtualization.framework (#34),
   later cx's own translation (cx-qemu V5).
