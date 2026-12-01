# cx-pkgs

English | [中文](README_zh.md)

`partnernetsoftware/cx-pkgs` is the registry and source home for **extension library packages** of the `.cx` ecosystem. It is decoupled from the compiler repository `unisacc` and versions on its own.

## Layers

- **L0 core packages** (not in this repo): built into `unisacc.com` (`sys.*`, `text.*`, `mem.*`).
- **L1 official standard extensions** (this repo, `pkgs/`, domain-neutral building blocks):
  - `http.*`: `httperr` / `httpurl` / `httpsse` / `x509chain` / `tlsconn` / `httpc` / `https` / `pageclass`
  - `crypto.*`: `bn` / `ct` / `sha256` / `b64` / `der` / `aes` / `gcm` / `chacha20poly1305` / `hkdf` / `x25519` / `p256` / `rsa` / `x509` / `record` / `tls13` (migrated from `unisacc` `ext/crypto`; `tls13` and `x509` are the ones `http.tlsconn` and `http.x509chain` stand on)
  - `net.*`: `ws` (RFC 6455 WebSocket)
  - `sec.*`: `redact` (redaction of logs, URLs and credentials)
  - `workspace.*`: `cxrootwalk` (finds the nearest `cxroot.tsv` upwards)
  - `fmt.*`: `numfmt` (number and compact-unit formatting)
  - `proc.*`: `psparse` / `sysprofile` (process and system-metrics parsers)
  - `log.*`: `errormon` (severity classifier, alert mapper, and JSONL error logger)
- **L2 community / industry extensions** (opening later): vertical-domain packages, all registered in `index.tsv`.

## Fact table and verification

- Single package index: `index.tsv` (`pkg / ver / tier / min_core / sha256 / path / deps / desc`).
- Verification entries:
  ```bash
  cx tools/verify-index.cx --
  cx pkgs/http/check-httpurl.cx --
  cx pkgs/http/check-httpsse.cx --
  cx pkgs/http/check-httpc.cx --
  cx pkgs/http/check-pageclass.cx --
  cx pkgs/net/check-ws.cx --
  cx pkgs/sec/check-redact.cx --
  cx pkgs/proc/check-psparse.cx --
  cx pkgs/proc/check-sysprofile.cx --
  cx pkgs/log/check-errormon.cx --
  cx pkgs/crypto/check-crypto-sha256.cx --   # and the other twelve check-crypto-*.cx
  ```

## Using the packages in a project (no compiler changes)

Add the namespace mappings to your project's `cxroot.tsv`, then import directly, e.g. `#pragma cx use http.httpc`:

```tsv
R	http	../cx-pkgs/pkgs/http
R	crypto	../cx-pkgs/pkgs/crypto
R	net	../cx-pkgs/pkgs/net
R	sec	../cx-pkgs/pkgs/sec
R	workspace	../cx-pkgs/pkgs/workspace
R	fmt	../cx-pkgs/pkgs/fmt
R	proc	../cx-pkgs/pkgs/proc
R	log	../cx-pkgs/pkgs/log
```

All packages in this repo use `#pragma cx` (`min_core = 0.1.12`).

## Three admission gates

1. Every public package ships an offline `check-<pkg>.cx` that passes with zero failures (`testx.check`).
2. No direct calls to raw libc/POSIX: go through `sys.*` / `text.*` / `mem.*` and declared dependencies so the package builds on every target.
3. Keep a header comment stating the purpose and the interface, and register the exact SHA256 in `index.tsv`.

See [docs/LAYERS.md](docs/LAYERS.md) for tiers and admission rules.

## Migrated extension packages (`unisacc` pins planned for v0.1.17 / MIG-CD)

The following extension packages are mirrored from `unisacc/ext/` and are **planned to be pinned** in `unisacc` for `v0.1.17` (MIG-CD, not yet landed; currently `unisacc` pins only `argx`, `sqlite`, and `tsvx`) via `build/ext-package-pins.tsv`, `build/ext-package-files/<pkg>.tsv`, and `tools/ext-package-pin.cx`:

- **`pkgs/os`** (`osx.cx`, `utc.cx`): OS helpers and UTC time utilities. Planned `unisacc` pin (`v0.1.17` MIG-CD): `scope=chain` to `ext/os` via `build/ext-package-pins.tsv` and `build/ext-package-files/os.tsv`.
- **`pkgs/path`** (`path.cx`): Portable path manipulation helpers. Planned `unisacc` pin (`v0.1.17` MIG-CD): `scope=chain` to `ext/path` via `build/ext-package-pins.tsv` and `build/ext-package-files/path.tsv`.
- **`pkgs/net`** (`addr.cx`, `sock.cx`, `tcp.cx`, `udp.cx`, `unix.cx`, `resolve.cx`, `httpd.cx`, plus `ws.cx` and `check-ws.cx`): Core networking primitives, HTTP server, and WebSocket support. Planned `unisacc` pin (`v0.1.17` MIG-CD): `scope=chain` to `ext/net` via `build/ext-package-pins.tsv` and `build/ext-package-files/net.tsv`.
- **`pkgs/fsx`** (`fs.cx`, plus `120000` symlink `path -> ../path`): Extended filesystem helpers. Planned `unisacc` pin (`v0.1.17` MIG-CD): `scope=chain` to `ext/fsx` via `build/ext-package-pins.tsv` and `build/ext-package-files/fsx.tsv`.
- **`pkgs/textx`** (`build.cx`, `chunked.cx`, `inflate.cx`, `isotime.cx`, `json.cx`, `num.cx`, `regex.cx`): Text, JSON, HTTP chunked, inflate, ISO-8601 time, numeric, and regex utilities; `deflate` stays in `unisacc` core and is not part of `pkgs/textx`. Planned `unisacc` pin (`v0.1.17` MIG-CD): `scope=chain` to `ext/textx` via `build/ext-package-pins.tsv` and `build/ext-package-files/textx.tsv`.
- **`pkgs/sysx`** (`childdepth.cx`, `exec.cx`, `linuxns.cx`, `processcore.cx`, `process.cx`, `process_group.cx`, `process_group_osx.cx`, `reaper.cx`, `run.cx`, `trace.cx`, `README.md`): Process, namespace, and execution helpers (11 regular files). Planned `unisacc` pin (`v0.1.17` MIG-CD): `scope=kernel` to `ext/sysx` via `build/ext-package-pins.tsv` and `build/ext-package-files/sysx.tsv`; the 6 local alias symlinks stay local in `unisacc/ext/sysx` and are excluded from this repository and the pin manifest.
