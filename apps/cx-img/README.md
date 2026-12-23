# cx-img: minimal container images from a cx program

`cx-img build` turns a static program into a `linux/amd64` (or `arm64`) OCI image in one archive,
written by cx alone: no Docker, no base image, no shell. The image holds exactly the files you name
(the program, and with flags CA certificates, time zone data, an empty `/tmp`). The sample is a
stateless HTTP service on `net.httpd`; the aim is images that can later run on Cloudflare Containers
(see "Open until a real deployment").

Clean-room: written from the OCI image specification (layout, manifest, config, index).

## Use

```sh
cx build apps/cx-img/cx-img.cx -o cx-img
cx build apps/cx-img/sample/hello-svc.cx -o hello-svc          # static ELF, no libc, no loader
./cx-img build --out hello.tar --tag cx-hello:latest \
    --entrypoint /hello-svc --file ./hello-svc:/hello-svc \
    --env PORT=8080 --expose 8080 --user 65534:65534
docker load -i hello.tar && docker run --rm -p 8080:8080 cx-hello:latest     # or: podman load -i hello.tar
```

Options (`cx-img build` with no arguments prints them): `--file SRC:DEST[:MODE]`, `--entrypoint`,
`--arg`, `--env`, `--expose`, `--workdir`, `--user`, `--tmp`, `--ca-bundle FILE`, `--arch amd64|arm64`,
`--tag`, `--no-gzip`, `--out`.

- Programs that call out over TLS: `--ca-bundle /etc/ssl/certs/ca-certificates.crt` (cx's `sys.roots`
  looks for that path first). Time zone data, if the program formats local time:
  `--file /usr/share/zoneinfo/Europe/Paris:/usr/share/zoneinfo/Europe/Paris` (or set `TZ=UTC` and
  skip it; UTC needs no files).
- The archive is an OCI layout (`oci-layout`, `index.json`, `blobs/sha256/...`) and carries
  `manifest.json` too, so Docker (both image stores), Podman and `skopeo copy oci-archive:` read it.
- Repeatable: all times are 0, order is fixed, so the same inputs give the same image digest
  (checked: two builds are byte-identical).
- Guard rails: the entrypoint must be an ELF whose machine matches `--arch` (Cloudflare runs
  `linux/amd64` only) and must have no `PT_INTERP` (a dynamic program needs a loader the image
  lacks); values with quotes, backslashes or control characters are refused.
- Pushing to a registry is not here yet (`cx-ctr` has pull only). Until then push the loaded image
  with `docker push` or `skopeo copy oci-archive:hello.tar docker://...`.

## The sample: `sample/hello-svc.cx`

`PORT` (default 8080) on all interfaces; `GET /healthz` answers `ok`; `GET /` names the pid;
`GET /echo?x=` echoes the query. SIGTERM or SIGINT stops accepting, drains for 1 s and exits 0.
It runs in `HS_SERVE_INLINE` mode: one process, no fork, so as PID 1 there is nothing to reap, and
it reads and writes no file, so the image needs no `/tmp` and runs with a read-only root.

## Measured (2026-12-23, Linux x86_64, cx 0.5.151, Docker 29.10 with the containerd store)

| | |
|---|---|
| program (static ELF, tape-free default backend) | 350,408 bytes |
| layer, gzip | 82,016 bytes (1 layer, no base) |
| archive (`hello.tar`) | 90,112 bytes |
| image size as Docker reports it | 439 kB on disk, 82.7 kB content |
| resident memory | 404 KiB native; 660 to 908 KiB under Docker stats (limit 256 MiB) |
| start to first `/healthz` 200, native | about 9 ms, measured with a polling `curl` loop, so an upper bound |
| `docker run -d` to first 200 | 530 to 670 ms, almost all engine and container setup |
| SIGTERM as PID 1 | exits 0, `docker stop` took 272 ms (the accept loop polls every 200 ms), logs "stopped" |
| load at 1/16 vCPU, 256 MiB | about 1,900 keep-alive `GET /healthz` per second |
| hardening that works | `--user 65534:65534 --read-only --cap-drop ALL --security-opt no-new-privileges -m 256m --cpus 0.0625` |

A Dockerfile `FROM scratch` build of the same program is within 3 kB (85.1 kB content), so the
cx-written image costs nothing against the usual tool; the point is no engine, no network and no
base image needed to make it, and a repeatable digest.

## Tests

`apps/cx-img/tests/run-img-e2e.cx -- CX-IMG PROGRAM`: archive structure, every blob named by its
sha256, index to manifest to config to layer agreement, diff_id of the gunzipped layer, layer
contents and modes, byte-identical rebuilds, and the refusals. CI: step in the `containers` job of
`vm-kvm.yml`, which then loads the image into Docker, starts it under the Cloudflare limits, checks
`/healthz` and that `docker stop` exits 0 (no new workflow file; docs/CI.md rule 2).

Robustness, rollout and warm-pool design for Cloudflare: [DESIGN.md](DESIGN.md).

## Open until a real deployment (Cloudflare Containers)

What the docs (looked up 2026-12-23) fix: `linux/amd64` only; disk is reset on sleep or restart;
traffic comes through a Worker over HTTP or WebSocket; SIGTERM then SIGKILL on rollout; smallest
instance 256 MiB and 1/16 vCPU. What they do not say, and only a deployment settles:

1. Whether a `FROM scratch` image with no shell and no `/etc` is accepted and started
   (the image is pushed through Cloudflare's registry and run by their runtime; Docker accepts it).
2. Which user and capabilities the runtime starts the entrypoint with, and whether a read-only root
   is imposed (the sample works under all of them locally).
3. Whether SIGTERM reaches the entrypoint as PID 1 and how long the grace period is (the sample
   needs under 1.2 s).
4. How the Worker finds the port (the sample listens on `PORT`, default 8080, all interfaces) and
   how long a cold start takes with the platform's own pull and unpack (our process needs 9 ms).
5. Whether the platform wants anything in the image for its own health or exec features.
6. Outbound access from the container and DNS: a program that calls out needs `--ca-bundle`;
   `resolv.conf` and `hosts` are normally supplied by the runtime, not the image.
