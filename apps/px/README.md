# `px`

`px` is a lightweight proxy and port-forwarding tool written in pure `cx` (reusable protocol engine in `pkgs/proxy/`, CLI application in `apps/px/`).

## Security & Scope Boundaries

- **Loopback by default**: omitting the bind host on `-L` (for example `-L :8080` or `-L socks5://:1080`) always binds `127.0.0.1`. Exposing a listener on a non-loopback address requires an explicit host such as `0.0.0.0:1080`.
- **Standard protocols & clean-room specs**: implements RFC 1928/1929 SOCKS5 (CONNECT, UDP ASSOCIATE, opt-in BIND), SOCKS4/4a, RFC 9110/9112 HTTP/1.1 proxy, RFC 6066/8446 SNI passthrough, RFC 8446 TLS 1.3 (client & constant-time server), RFC 6455 WebSocket (client & server), Unix domain socket listeners, and TCP/UDP/remote-TCP (`rtcp`) port forwarding. Permanent red line: zero anti-AV binary evasion (plain, readable, auditable source).
- **Strict TLS 1.3 verification (fail-closed by default)**:
  - `px` supports **TLS 1.3 only** (no TLS 1.2 downgrade; peers supporting only TLS 1.2 fail with an explicit version error).
  - By default (`secure=true`), certificate chain, hostname/IP SAN, and validity period are strictly verified.
  - On verification failure, `px` refuses the connection and logs the peer leaf certificate SHA-256 fingerprint along with a `?pin=<64-hex>` hint. Passing `?pin=<64-hex>` trusts that exact leaf certificate in constant time (validating expiry and `CertificateVerify`) with no CA bundle required and no warning.
  - Skipping verification requires explicit `?secure=false` (or TOML `secure = false`) and logs a mandatory `WARN tls_insecure_skip_verify` event on every handshake.
- **System CA bundles by platform**:
  - **Linux**: automatically reads `SSL_CERT_FILE` (when set) or standard system CA bundle paths (`/etc/ssl/certs/ca-certificates.crt`, `/etc/pki/tls/certs/ca-bundle.crt`, `/etc/ssl/ca-bundle.pem`, `/etc/ssl/cert.pem`, `/etc/pki/ca-trust/extracted/pem/tls-ca-bundle.pem`).
  - **macOS / Windows**: P2a does not read OS keychains / Windows certificate stores yet; specify `?ca=<pem-path>` or `?pin=<64-hex>` explicitly.
- **Remote DNS preservation**: when forwarding through `-F` chains, target hostnames are passed verbatim to the last hop (`ATYP=DOMAIN` for SOCKS5, `host:port` for HTTP `CONNECT`), avoiding local DNS leaks.
- **Credential redaction**: listener/forwarder URLs logged at startup or error time redact embedded `user:pass@` via `px_url_redact`.

## Implemented Features (P1 + P2a + P2b-1 + P2c + P3a + P3b-1 + P3b-2 + P4a)

| Feature | CLI Example | Status |
| --- | --- | --- |
| Auto SOCKS5/SOCKS4/HTTP listener | `px -L :8080` | P1 / P2b-1 |
| SOCKS5 server (CONNECT + UDP ASSOCIATE + opt-in BIND + user/pass auth) | `px -L socks5://user:pass@:1080?bind=true` | P1 / P2b-1 |
| SOCKS4 / SOCKS4a server & client | `px -L socks4a://:1081` / `-F socks4a://127.0.0.1:1081` | P2b-1 |
| HTTP/1.1 proxy (CONNECT + plain forward + Basic auth) | `px -L http://user:pass@:8080` | P1 |
| SNI passthrough proxy (zero-MITM ClientHello forwarding) | `px -L sni://:8443?port=443` / `-F sni://node:8443` | P2b-1 |
| Local TCP port forward (round-robin multi-target) | `px -L tcp://:9000/127.0.0.1:8081,127.0.0.1:8082` | P1 |
| Local UDP port forward (bounded NAT table + idle TTL) | `px -L udp://:5353/127.0.0.1:53?ttl=30s` | P1 |
| Remote TCP port forward (`rtcp` via SOCKS5 BIND + auto-rebind) | `px -L rtcp://:2222/127.0.0.1:22 -F socks5://node:1080` | P2b-1 |
| Unix domain socket listener & forwarding | `px -L unix:///tmp/px.sock/127.0.0.1:80`, `-L socks5+unix:///tmp/s5.sock` | P2b-1 |
| Multi-hop upstream chain (SOCKS5 / SOCKS4a / HTTP / SNI) | `px -L :1080 -F socks5://h1:1080 -F http://h2:8080` | P1 / P2b-1 |
| TLS 1.3 client transports (`tls`, `https`, `socks5+tls`, `http+tls`) | `px -L :1080 -F socks5+tls://node:8443?sni=node.example&pin=<sha256>` | P2a |
| WebSocket client & server transports (`ws`, `socks5+ws`, `http+ws`, `tcp+ws`) | `px -L socks5+ws://:8080/ws` / `-F socks5+ws://node:8080/ws` | P2a / P2b-1 |
| TLS 1.3 server listeners (`tls`, `https`, `socks5+tls`, `http+tls`) | `px -L socks5+tls://:8443?cert=fullchain.pem&key=priv.pem&fallback=127.0.0.1:80` | P2c |
| WSS client & server transports (`wss`, `socks5+wss`, `http+wss`) | `px -L socks5+wss://:8443/ws?cert=c.pem&key=k.pem` / `-F socks5+wss://node:8443/ws?ca=ca.pem` | P2a / P2c |
| Constant-time signing (`crypto.ed25519sign`, `crypto.p256ct`) | Ed25519 (RFC 8032) & P-256 ECDSA (RFC 6979) with zero `crypto.bn`/`crypto.p256` imports | P2c |
| Admission & Bypass (CIDR/domain/port + post-DNS rebinding guard) | TOML `[admission.*]` / `[bypass.*]` (`action = "block"|"direct"`, `reverse`) | P3a |
| Hosts & Async Resolver (single-fd UDP + TC=1 TCP + TTL/neg cache) | TOML `[hosts.*]` / `[resolver.*]` | P3a |
| Selector (`round`/`fifo`/`rand`/`hash` + circuit breaker + active probe) | TOML `[selector.*]` or `?strategy=fifo&max_fails=2&fail_timeout=5s` | P3a |
| Non-blocking Limiter (service/client bps + conn rate) | TOML `[limiter.*]` or `?in_bps=65536&out_bps=65536&conn_rate=20` | P3a |
| HAProxy PROXY protocol v1/v2 (inbound + outbound) | TOML `proxy_protocol = "auto"`, mandatory `pp_trusted = ["127.0.0.1/32"]`, `send_pp = "v2"` | P3a |
| Stream multiplexing (`mtcp`, `mtls`, `mws`, `mwss` via Yamux / Smux v1/v2) | `px -L socks5+mtls://:8443?cert=c.pem&key=k.pem&mux=yamux` | P3b-1 |
| HTTP/2 CONNECT proxy (`h2`, `h2c`, `http2`, TLS 1.3 ALPN `h2`, HPACK + DoS guards) | `px -L h2://user:pass@:8443?cert=c.pem&key=k.pem` | P3b-1 |
| gRPC bidirectional stream tunnel (`grpc`, `grpcc`, TLS 1.3 ALPN `h2`) | `px -L socks5+grpc://:8443/px.Tunnel/Stream?cert=c.pem&key=k.pem` | P3b-1 |
| WebAPI control plane (localhost-default, mandatory auth, atomic reload) | `px -C px.toml --api '127.0.0.1:18080?token=...'` | P3b-2 |
| Prometheus `/metrics` (Text 0.0.4, mandatory auth by default) | `px -C px.toml --metrics '127.0.0.1:9090/metrics?token=...'` | P3b-2 |
| Ingress hostname/SNI router with multi-endpoint HA failover | TOML `[ingress.<name>]` + `ingress = "<name>"` | P3b-2 |
| Reverse Tunnel HA (multi-tunnel pool across independent chains) | TOML `chains = ["ch1","ch2"]`, `rtcp_pool = 2` | P3b-2 |
| Shadowsocks AEAD & 2022 TCP (`ss://`, `ss+wss://`, `ss+mtls://`, `ss+grpc://`) | `px -L ss://2022-blake3-aes-256-gcm:<b64>@:8388` / `-F ss://aes-256-gcm:pw@host:8388` | P4a |
| Shadowsocks AEAD & 2022 UDP (`ssu://`, anti-amplification silent drop) | `px -L ssu://2022-blake3-chacha20-poly1305:<b64>@:8388` | P4a |
| KCP reliable-UDP transport (`*+kcp://`, optional AEAD, anti-amplification) | `px -L socks5+kcp://:8388?crypt=aes-256-gcm&psk=secret` | P4b |
| Hardened SSHv2 tunnel-only server/client (`sshd://`, `ssh://`, `direct-tcpip`, opt-in `tcpip-forward`) | `px -L sshd://u:p@:2222?key=host.pem` / `-F ssh://u:p@host:2222?hostkey=<64-hex>` | P4b |
| Trojan server/client over TLS, WSS, gRPC (TCP + UDP, multi-user, probe fallback, private-target guard) | `px -L 'trojan://pass@:443?cert=c.pem&key=k.pem&fallback=127.0.0.1:80'` / `-F 'trojan://pass@host:443?ca=ca.pem'` | P4c |
| VLESS standard v0 server/client over TLS, WSS, gRPC (TCP + UDP, multi-UUID) | `px -L 'vless://<uuid>@:443?cert=c.pem&key=k.pem'` / `-F 'vless+wss://<uuid>@host:443/ws?ca=ca.pem'` | P4c |
| Router: first-match rules to direct / reject / named chain, post-DNS CIDR recheck | TOML `[router.<name>]` + `router = "<name>"` | P4c |
| Named-section TOML configuration | `px -C px.toml` | P1 + P2a + P2b-1 + P2c + P3a + P3b-1 + P3b-2 + P4a + P4b + P4c |

## Query & TOML Parameters

- `sni=<hostname>` / `serverName=<hostname>` (TOML: `sni`): overrides TLS SNI and certificate hostname verification target.
- `ca=<path>` (TOML: `ca`): PEM CA bundle file path.
- `pin=<64-hex>` (TOML: `pin`): leaf certificate DER SHA-256 pin (trusted directly without CA or warning).
- `secure=true|false` (TOML: `secure`): defaults to `true`; `false` skips CA/hostname checks with mandatory `WARN tls_insecure_skip_verify`.
- `path=<ws-path>` (TOML: `ws_path`) / URL path: WebSocket Upgrade request path (default `/ws`).
- `host=<http-host>` (TOML: `ws_host`): WebSocket Upgrade HTTP `Host:` header override.
- `ws_half_close=<duration>` (default `30s`): a WebSocket tunnel treats a peer's Close as the end of one direction and answers it when its own direction ends; if that has not happened after this long, px answers the Close (echoing its code), closes the connection and logs `ws_half_close_timeout`.
- `bind=true|false` (TOML: `bind`): opt-in SOCKS5 `CMD=BIND` support on `-L socks5://` listeners (default `false`).
- `port=<1..65535>` (TOML: `sni_port`): target port override for `-L sni://` passthrough listeners (default `443`).
- `mode=<octal>` (e.g. `0660`): permission bits for `-L *+unix://` socket files (default `0600`, owner-only). Startup refuses existing regular files, symlinks, and directories (`rc=2`) without unlinking them; shutdown unlinks only the `(dev, ino)` socket created by this process.
- `cert=<pem-path>` & `key=<pem-path>` (TOML: `cert`, `key`): required for TLS/WSS server listeners (`-L *+tls://`, `-L *+wss://`). Supports PEM certificate chains (`CERTIFICATE`), unencrypted PKCS#8 (`PRIVATE KEY`) for Ed25519 / P-256, and unencrypted SEC1 (`EC PRIVATE KEY`) for P-256. Encrypted private keys, unsupported key types, and cert/key mismatches are refused at startup (`rc=2`).
- `fallback=<host:port>` (TOML: `fallback`): optional probe-resistance fallback target for TLS/WSS listeners. Non-TLS probes and TLS 1.2-only ClientHellos are forwarded transparently (with unconsumed initial bytes preserved) to the fallback backend.

### KCP

Use KCP with encryption (`?crypt=aes-256-gcm&psk=...`).  Plain KCP has no check of its own: only
the UDP checksum protects the data, so a damaged datagram can arrive as a wrong byte or stall the
stream.  px warns when a listener or a first hop runs KCP without it.

### Listener limits and target rules

- `public_targets_only = true` (TOML or `?public_targets_only=true`): a listener whose clients pick
  the target refuses every destination that is not a public address, for TCP and for UDP.  When the
  option is not given it is **on for a listener that is not on loopback** (a Unix socket counts as
  local) and off otherwise, or when `allow_private = true` is set.  The start log then says that
  private targets are refused on the listener, and the first refusal says it again; both name the
  option.  Targets the operator wrote (ingress rules, the hosts table) pass it; bypass and router
  rules apply to them as before.  A client that must reach a private network by address or by DNS
  name needs `public_targets_only = false`, also through a middle hop.  With a hop chain the last
  hop resolves and connects, so this px does not judge those targets.
- `max_conns_per_ip`: connections one source may hold on a listener; IPv6 sources count by /64.
  Off by default; for a public listener 64 is a reasonable start.  Users behind one NAT or a
  PROXY-protocol balancer share a source address.  KCP sessions are not counted.
- SOCKS5 UDP also obeys the bypass block list and the router's reject rules for addresses, with
  `public_targets_only` off too. Before, such datagrams went out.

## Build & Run

Requires `cx` >= `0.5.124` (earlier `0.5.116` had a `sizeof *ptr` bug on carried-header structs).

```sh
cx -o px apps/px/px.cx
./px -L socks5://:1080 -F socks5+tls://127.0.0.1:8443?pin=<64-hex-sha256>
cx build -b win/x86_64 apps/px/px.cx -o px.exe   # native Windows x86_64 client (P2w)
```

The whole suite table (`apps/px/tests/suites.tsv`) runs with one command; `OS` decides which rows are skipped (`windows` skips the rows marked `skip`, each with its reason):

```sh
cx apps/px/tests/run-suites.cx -- linux /abs/path/cx.com   # an APE is retried as /bin/sh cx.com
cx.exe -run apps/px/tests/run-suites.cx -- windows C:\abs\path\cx.exe
```

## Testing

All automated tests are pure `.cx`, completely offline, require zero external tools (`openssl` is never called by automated gates), and bind only to `127.0.0.1`:

```sh
cx pkgs/proxy/check-pxurl.cx
cx pkgs/proxy/check-socks5.cx
cx pkgs/proxy/check-socks4.cx
cx pkgs/proxy/check-sni.cx
cx pkgs/proxy/check-httpproxy.cx
cx pkgs/proxy/check-udprelay.cx
cx pkgs/proxy/check-evloop.cx
cx pkgs/proxy/check-chain.cx
cx pkgs/proxy/check-config.cx
cx pkgs/proxy/check-ws.cx
cx pkgs/crypto/check-ed25519sign.cx
cx pkgs/crypto/check-p256ct.cx
cx pkgs/proxy/check-pemkey.cx
cx pkgs/proxy/check-tlsclient.cx
cx pkgs/proxy/check-tlsserver.cx
cx apps/px/tests/check-px-p1.cx
cx apps/px/tests/check-px-p2a.cx
cx apps/px/tests/check-px-p2b.cx
cx pkgs/proxy/check-rules.cx
cx pkgs/proxy/check-hosts.cx
cx pkgs/proxy/check-proxyproto.cx
cx pkgs/proxy/check-selector.cx
cx pkgs/proxy/check-limiter.cx
cx pkgs/proxy/check-dns.cx
cx pkgs/proxy/check-mux.cx
cx pkgs/proxy/check-h2.cx
cx pkgs/proxy/check-metrics.cx
cx pkgs/proxy/check-webapi.cx
cx pkgs/proxy/check-ingress.cx
cx pkgs/crypto/check-md5.cx
cx pkgs/crypto/check-sha1.cx
cx pkgs/crypto/check-blake3.cx
cx pkgs/crypto/check-xchacha20poly1305.cx
cx pkgs/proxy/check-ss.cx
cx apps/px/tests/check-px-p2c.cx
cx apps/px/tests/check-px-p3a.cx
cx apps/px/tests/check-px-p3b1.cx
cx apps/px/tests/check-px-p3b2.cx
cx pkgs/proxy/check-kcp.cx
cx pkgs/proxy/check-ssh.cx
cx apps/px/tests/check-px-p4a.cx
cx apps/px/tests/check-px-drain.cx
cx apps/px/tests/check-px-p4b.cx
cx pkgs/crypto/check-sha224.cx
cx pkgs/proxy/check-trojan.cx
cx pkgs/proxy/check-vless.cx
cx pkgs/proxy/check-router.cx
cx apps/px/tests/check-px-p4c.cx
```

### Manual OpenSSL Interop Check (Optional, Not Part of CI Gates)

To manually verify TLS 1.3 interoperability against OpenSSL on a local machine:

```sh
openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 \
  -keyout /tmp/px-key.pem -out /tmp/px-cert.pem -days 1 -nodes -subj "/CN=localhost"
PIN=$(openssl x509 -in /tmp/px-cert.pem -outform DER | sha256sum | awk '{print $1}')
# Start a local TLS 1.3 echo/proxy peer with openssl s_server -tls1_3 ...
# Then connect with px -L :1080 -F "http+tls://127.0.0.1:8443?sni=localhost&pin=$PIN"
```

## Interop & Platform Notes

- **Real GOST interop**: `px` implements standard RFC 1928/1929/9110/8446/6455 and GOST v3 CLI flag/URL syntax (`-L`, `-F`, `socks5+tls`, `http+wss`, etc.), but automated tests run only against local loopback mocks and have **not yet been verified live against a real GOST peer**. See `COMPATIBILITY.md` for default differences with GOST (notably TLS verification).
- **Platform support**:
  - `lnx/x86_64`: full unit + loopback E2E verified on `v0.5.124` and floor `unisacc v0.2.16` compile-green (`ports-native`).
  - `win/x86_64` (P2w): `px.exe` client built with signed `cx v0.5.127`; unit suites, P1/P2a loopback E2E and a Defender scan run natively in the `px Windows` workflow. Server-side features are not supported on Windows yet; see `COMPATIBILITY.md`. `px.exe` is unsigned until the Authenticode step lands.
  - `osx/*` and `lnx/arm64`: untested natively yet; macOS/Windows CA store integration is deferred beyond P2a (use `?ca=` or `?pin=`).

## What can still hold the server

`px` serves all connections of a process from one loop. Connecting to a target or to the first hop of a
chain, and the whole dial through hops that are plain `socks5://`, `socks4://` or `http://`, is waited for
without holding anyone else, each step with `timeout_ms` of its own (default 10 s). These steps still run to
their end before any other connection is served; each is bounded by the `timeout_ms` of the service:

| Step | Longest stall |
|---|---|
| Handshake of a hop that adds a layer (TLS, WS, mux, HTTP/2, gRPC, SS, VMess, VLESS, Trojan, SSH), when the hop accepts the connection and then says nothing | `timeout_ms` for the chain |
| A chain whose first hop is KCP | `timeout_ms` |
| A forwarder with several targets, or an ingress rule: every target is tried in turn before the next is picked | `timeout_ms` per target that does not answer |
| The `fallback=` target of a TLS listener, and the local target of a reverse forward (`rtcp`) | `timeout_ms` per dial |
| A health probe of a forwarder with several targets | 250 ms |
| The name of a hop, and of a target (TCP or UDP) when the service has no `resolver` | as long as the system resolver takes |

Give a hop that might hang a short `timeout_ms`, and a service that names its targets a `[resolver.*]`.
With one, a datagram that names its target is kept while the name is looked up (at most 4 for one
client and 16 in all; more are dropped) and everything else goes on.

## HTTP/2 and gRPC windows

Over a long path a stream moves at most one window per round trip, so `px` grants a stream a
1 MiB receive window (HTTP/2's own is 64 KiB). The window is fixed when the stream opens: it is
what is left, up to 1 MiB, while the windows of the open streams stay within half of the
connection's 8 MiB buffer limit and every further stream could still get 64 KiB; less than
128 KiB left means 64 KiB. With the default of 100 streams per connection that is 1 MiB for the
first stream (a `px` client opens one) and 896 KiB for a second; a lower `max_streams` leaves room
for up to four of 1 MiB. With more than 127 streams allowed per connection, no stream gets more
than 64 KiB.

Memory: a stream whose reader is slow holds up to its window, so up to 1 MiB for the large one and
64 KiB for each other one, and never more than 8 MiB per connection.

## Changes

- **0.5.0** (`px`, `proxy.server`, `proxy.config`): `public_targets_only` is on by default for a
  listener that is not on loopback.  Set it to `false` where clients must reach a private network.

## Mux and KCP behaviour to know

- A stream that nobody reads holds up its whole mux session once 64 KB wait in it.
- KCP without a cipher: if the server's first answers are all lost and the client has nothing more
  to send, both sides wait; in px the mux keepalive ends such a session.

## Known issues in earlier versions

- **HTTP/2 header values over 1024 bytes were cut (fixed in `proxy.h2` 0.4.0).** From cx-pkgs
  commit 73cdf39 (P3b-1) until `proxy.h2` 0.4.0, the HTTP/2 headers `px` sends on an outbound
  HTTP/2 CONNECT or gRPC hop were cut to their first 1024 bytes without an error. Only values
  longer than 1024 bytes were affected; in practice that is a long `proxy-authorization`
  (`user:pass` in the hop URL over about 760 bytes) or a very long `:authority`/`:path`. The peer
  received a wrong value, so the hop's authentication failed or reached the wrong target. Header
  values up to 1024 bytes, HTTP/1.1, WebSocket and the other transports were not affected.
