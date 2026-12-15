# px — Product Requirements Document (PRD)

Single source of truth for `px` (`pkgs/proxy` + `apps/px` in `partnernetsoftware/cx-pkgs`).
This document defines positioning, hard security red lines, row-by-row parity targets against GOST v3 (`gost.run`), the full mainstream proxy/tunnel protocol catalog, architecture and L0/crypto gaps, verification strategy, phased delivery roadmap, and explicit non-goals.

---

## 1. Positioning, Target Users & Hard Red Lines

### 1.1 What `px` is

- **`pkgs/proxy`**: a reusable, clean-room, pure-`cx` protocol and proxy engine library (L1 package in `cx-pkgs`) covering listeners, handlers, dialers, connectors, transport layering, stream multiplexing, chaining, routing, and control-plane primitives.
- **`apps/px`**: a single-binary CLI/daemon proxy, tunnel, and port-forwarding tool built directly on `pkgs/proxy`, compiled by `cx` with zero libc dependency, zero `#include` outside L0 `std/`, and zero platform `#if`, targeting all six `cx` native targets (`linux`/`macos`/`windows` x `x86_64`/`arm64`).

### 1.2 Target Users & Priority Order

1. **Primary (immediate)**: the owner's daily proxy and tunnel workflows — specifically starting with a signed native **Windows x86_64 client** (`px.exe`, directly solving `gost` false-positive AV flagging on Windows) interoperating cleanly with existing Linux `gost` servers/chains, then reaching full drop-in parity for both client and server roles across modern proxy protocols.
2. **Secondary (general)**: developers, operators, and `cx` ecosystem consumers who need a fast, portable, self-contained, auditable GOST-class proxy engine and embeddable protocol library.

### 1.3 Immutable Red Lines & Security Defaults

1. **Zero anti-AV binary evasion (permanent red line)**: never apply string encryption/encoding, code/data packing, process hiding, process injection, or persistence/self-installation to the `px` binary. Source code must remain plain, readable, and auditable. Windows release binaries are signed under the company Authenticode policy (`PARTNERNET SOFTWARE PTY LTD`).
2. **Loopback-by-default listeners**: omitting the bind host on `-L` (for example `-L :8080` or `-L socks5://:1080`) always binds `127.0.0.1`, never `0.0.0.0`. Non-loopback exposure requires an explicit bind address.
3. **Fail-closed TLS verification**: TLS clients enforce peer certificate verification by default (CA bundle or explicit SHA-256 leaf `pin=`). Skipping verification (`secure=false`) requires an explicit opt-in and emits a `WARN` log event on every connection.
4. **Clean-room specification-driven implementation**: every protocol is implemented solely from published RFCs, official protocol specifications, or public wire-format documentation. Never copy source code from `gost`, `Potatso`, `Xray`, `Mihomo`, `sing-box`, or any other implementation. Reference project licenses and interoperability notes are tracked in `apps/px/COMPATIBILITY.md` (and `apps/px/THIRD_PARTY.md` when external test vectors/specs are cited).
5. **Protocol features vs. binary evasion**: standard public wire-level protocol features (such as `obfs`, configurable TLS ClientHello parameters, active-probe fallback responses, REALITY, and ShadowTLS) are normal protocol capabilities and are in scope by phase; they must remain transparent, documented, and strictly separated from binary-level evasion. Protocols that borrow a third-party TLS handshake (REALITY, ShadowTLS) connect only to a user-configured destination and must never ship any pre-populated real third-party host in default configs.
6. **Operational & live-test boundaries**:
   - Never touch, inspect, modify, or restart the owner's running proxy processes or their configurations.
   - Tier 4 live interoperability tests are executed or explicitly authorized by the owner; agents never download or run third-party reference binaries and never connect to external nodes.
   - `apps/px/COMPATIBILITY.md`, logs, and all repository documents must never contain IP addresses, domain names, or credentials/keys of real deployments or live-test nodes (public RFC/specification documentation URLs cited in Sections 2 and 3 remain permitted).
7. **cx-pkgs engineering rules**: zero `#include` outside L0 `std/`, zero platform `#if` in `pkgs/proxy` or `apps/px`, zero external interpreters (`python`/`perl`/`node`/`bun`/`ruby`) in product/tools/CI, single gate command ceiling <= 90 s, and strict compliance with `tools/check-purity.cx` and `tools/check-std-floor.cx`.

---

## 2. GOST v3 Core Parity Matrix

The mainline goal of `px` is complete parity with the GOST v3 (`gost.run`) protocol and mechanism layer. Every GOST v3 component is listed below with its current status and target phase.

Status legend: `Done` (merged on `cx-pkgs/main`), `Partial` (counted as `0.5` in weighted progress), `Planned` (scheduled by phase).

### 2.0 Parity Summary (updated at the close of each phase; P4c)

| Category | Total | Strict Done (1.0) | Partial (0.5) | Planned (0.0) | Strict % | Weighted % |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Handlers | 21 | 11 | 1 | 9 | 52.4% | 54.8% |
| Listeners | 27 | 12 | 1 | 14 | 44.4% | 46.3% |
| Dialers | 21 | 12 | 0 | 9 | 57.1% | 57.1% |
| Connectors | 11 | 8 | 1 | 2 | 72.7% | 77.3% |
| Core Mechanisms | 19 | 13 | 5 | 1 | 68.4% | 81.6% |
| **Total** | **99** | **56** | **8** | **35** | **56.6%** | **60.6%** |

### 2.1 Handlers (21 / 21 GOST v3 Handlers)

| GOST Handler | Description | Status | Phase |
| --- | --- | --- | --- |
| `auto` | Protocol multiplexer (first-byte dispatch: HTTP / SOCKS5 / SOCKS4 / Relay) | Partial (HTTP+SOCKS5+SOCKS4 Done; Relay P2b-2) | P1 / P2b |
| `socks5` | RFC 1928 / RFC 1929 CONNECT + UDP ASSOCIATE + opt-in BIND | Done | P1 / P2b-1 |
| `http` | RFC 9110 / RFC 9112 CONNECT + plain HTTP forward proxy | Done | P1 |
| `tcp` | Local TCP port forwarding (multi-target + chain) | Done | P1 |
| `udp` | Local UDP port forwarding (bounded NAT table + TTL) | Done | P1 |
| `relay` | GOST Relay v1 server (TCP forward/proxy, UDP-over-Stream, `bind=true`; Spec TBD) | Planned | P2b-2 |
| `rtcp` | Remote TCP port forwarding (local or via SOCKS5 BIND chain) | Done | P2b-1 |
| `rudp` | Remote UDP port forwarding (via Relay/BIND chain) | Planned | P2b-2 |
| `runix` | Remote Unix domain socket forwarding (local `unix://` Done in P2b-1) | Planned | P2b-2 |
| `socks4` | SOCKS4 / SOCKS4a TCP proxy (CONNECT) | Done | P2b-1 |
| `sni` | TLS ClientHello SNI passthrough proxy (no MITM decryption) | Done | P2b-1 |
| `http2` | HTTP/2 CONNECT proxy (RFC 9113 + RFC 7541 HPACK + TLS 1.3 ALPN `h2` + DoS guards) | Done | P3b-1 |
| `dns` | DNS proxy/forwarder (UDP/TCP/DoT/DoH upstream + cache) | Planned | P3 |
| `ss` | Shadowsocks TCP server (AEAD + 2022 SIP022; replay filter, zero weak ciphers, clock-skew WARN) | Done | P4a |
| `ssu` | Shadowsocks UDP relay server (AEAD + 2022 SIP022; anti-amplification silent drop, 64-bit replay window) | Done | P4a |
| `sshd` | SSH tunnel-only server (`direct-tcpip`, opt-in `tcpip-forward`; refuses session/exec/shell/subsystem; Ed25519 0600 hostkey; constant-time auth with 3-fail cap) | Done | P4b |
| `red` | Transparent TCP redirect handler (`SO_ORIGINAL_DST` / `TPROXY`) | Planned | P4 |
| `redu` | Transparent UDP redirect handler (`TPROXY` / `IP_RECVORIGDSTADDR`) | Planned | P4 |
| `masque` | HTTP/3 CONNECT-UDP / CONNECT-IP proxy (RFC 9298 / RFC 9484) | Planned | P5 |
| `tun` | Layer-3 TUN IP packet handler | Planned | P6 |
| `tap` | Layer-2 TAP Ethernet frame handler | Planned | P6 |

### 2.2 Listeners (27 / 27 GOST v3 Listeners)

| GOST Listener | Description | Status | Phase |
| --- | --- | --- | --- |
| `tcp` | Standard TCP listener | Done | P1 |
| `udp` | Standard UDP listener | Done | P1 |
| `rtcp` | Remote TCP listener (via upstream SOCKS5 BIND) | Done | P2b-1 |
| `rudp` | Remote UDP listener (via upstream BIND) | Planned | P2b-2 |
| `runix` | Remote Unix socket listener (local `unix://` Done in P2b-1) | Planned | P2b-2 |
| `ws` | WebSocket (RFC 6455) server listener | Done | P2b-1 |
| `tls` | TLS 1.3 server listener (constant-time Ed25519 / P-256 ECDSA; + `wss` layering) | Done | P2c |
| `mtls` | Multiplexed TLS listener (yamux/smux over TLS; + `mtcp`) | Done | P3b-1 |
| `mws` | Multiplexed WebSocket listener (yamux/smux over WS/WSS; + `mwss`) | Done | P3b-1 |
| `http2` | HTTP/2 over TLS listener (RFC 7301 ALPN `h2`) | Done | P3b-1 |
| `h2` / `h2c` | HTTP/2 cleartext / TLS stream listener | Done | P3b-1 |
| `grpc` | gRPC-over-HTTP/2 bidirectional stream listener (+ `grpcc`) | Done | P3b-1 |
| `dns` | DNS listener (UDP/TCP) | Planned | P3 |
| `ohttp` | Obfs-HTTP listener | Planned | P3 |
| `otls` | Obfs-TLS listener | Planned | P3 |
| `pht` | Plain HTTP Tunnel listener (long-poll HTTP/1.1 tunnel) | Planned | P4 |
| `kcp` | KCP reliable-UDP listener (ARQ + optional AEAD + anti-amplification zero-reply probe) | Done | P4b |
| `ssh` | SSH reverse-tunnel listener (`tcpip-forward` / `forwarded-tcpip` server+client core Done; standalone CLI `-L ssh://` sugar deferred) | Partial | P4b |
| `sshd` | SSH server listener (`sshd://`, `sshd+kcp://`, composable over TLS/WS) | Done | P4b |
| `red` | Transparent TCP listener | Planned | P4 |
| `redu` | Transparent UDP listener | Planned | P4 |
| `quic` | QUIC v1 (RFC 9000) listener | Planned | P5 |
| `http3` | HTTP/3 over QUIC (RFC 9114) listener | Planned | P5 |
| `tun` | TUN virtual interface listener | Planned | P6 |
| `tap` | TAP virtual interface listener | Planned | P6 |
| `icmp` | ICMP tunnel listener (requires raw socket privilege) | Planned | P6 |
| `ftcp` | FakeTCP listener (requires raw socket privilege) | Planned | P6 |

### 2.3 Dialers (21 / 21 GOST v3 Dialers)

| GOST Dialer | Description | Status | Phase |
| --- | --- | --- | --- |
| `tcp` | Non-blocking TCP dialer | Done | P1 |
| `udp` | UDP socket dialer | Done | P1 |
| `tls` | TLS 1.3 client dialer (SNI, CA, SHA-256 pin, fail-closed) | Done | P2a |
| `ws` | WebSocket (RFC 6455) client dialer (+ `wss` via TLS+WS) | Done | P2a |
| `mtls` | Multiplexed TLS client dialer (yamux/smux over TLS; + `mtcp`) | Done | P3b-1 |
| `mws` | Multiplexed WebSocket client dialer (+ `mwss`) | Done | P3b-1 |
| `http2` | HTTP/2 over TLS client dialer (RFC 7301 ALPN `h2`) | Done | P3b-1 |
| `h2` / `h2c` | HTTP/2 stream client dialer | Done | P3b-1 |
| `grpc` | gRPC-over-HTTP/2 client dialer (+ `grpcc`) | Done | P3b-1 |
| `utls` | Configurable TLS ClientHello profile dialer (ALPN, extensions, groups) | Planned | P3 |
| `ohttp` | Obfs-HTTP client dialer | Planned | P3 |
| `otls` | Obfs-TLS client dialer | Planned | P3 |
| `pht` | Plain HTTP Tunnel client dialer | Planned | P4 |
| `kcp` | KCP client dialer (reliable UDP ARQ + optional AEAD) | Done | P4b |
| `ssh` | SSH client dialer (`curve25519-sha256`, Ed25519 fail-closed hostkey pin, ChaCha20/AES-GCM, password & Ed25519 pubkey) | Done | P4b |
| `sshd` | SSHD tunnel dialer (`ssh://`, `ssh+kcp://`, multi-hop composable) | Done | P4b |
| `quic` | QUIC v1 client dialer | Planned | P5 |
| `http3` | HTTP/3 client dialer | Planned | P5 |
| `h3-masque` | HTTP/3 MASQUE (CONNECT-UDP/IP) dialer | Planned | P5 |
| `icmp` | ICMP tunnel dialer (privileged raw socket) | Planned | P6 |
| `ftcp` | FakeTCP client dialer (privileged raw socket) | Planned | P6 |

### 2.4 Connectors (11 / 11 GOST v3 Connectors)

| GOST Connector | Description | Status | Phase |
| --- | --- | --- | --- |
| `socks5` | SOCKS5 client connector (CONNECT + auth + BIND Done; UDP ASSOCIATE client in P2b-2) | Partial (CONNECT+auth+BIND Done; UDP P2b-2) | P1 / P2b |
| `http` | HTTP/1.1 CONNECT client connector (+ Basic auth) | Done | P1 |
| `forward` | Direct TCP/UDP forwarding connector | Done | P1 |
| `relay` | GOST Relay v1 client connector (`CmdConnect`, `CmdBind`, `CmdAssociate`, `nodelay`; Spec TBD) | Planned | P2b-2 |
| `socks4` | SOCKS4 / SOCKS4a client connector | Done | P2b-1 |
| `sni` | SNI client connector | Done | P2b-1 |
| `http2` | HTTP/2 CONNECT client connector | Done | P3b-1 |
| `ss` | Shadowsocks TCP client connector (AEAD + 2022; composable over TLS/WS/WSS/mux/H2/gRPC) | Done | P4a |
| `ssu` | Shadowsocks UDP client connector (AEAD + 2022; SIP004 & SIP022 AES-ECB/GCM + XChaCha20) | Done | P4a |
| `sshd` | SSH `direct-tcpip` client connector | Done | P4b |
| `masque` | MASQUE CONNECT-UDP / CONNECT-IP connector | Planned | P5 |

### 2.5 Core Mechanisms & Control Plane (GOST v3 Architecture Concepts)

| Mechanism | Scope | Status | Phase |
| --- | --- | --- | --- |
| Service / Multi-listener | Multiple `-L` / `[service.<name>]` in one process | Done | P1 |
| Forwarding Chain & Hop | Multi-hop `-F` chains, per-hop transport + protocol layering | Done (P1+P2a) | P1 / P2a |
| Forwarder & Port Range | Multi-target forwarding + `-L tcp://:8000-8003/...` ranges | Partial (multi-target Done; ranges P3) | P1 / P3 |
| Auth (`auther`) | Constant-time Basic / SOCKS5 / Relay / protocol auth + file reload | Partial (inline Done; reload P3) | P1 / P3 |
| Selector & Health Probe | `round` / `rand` / `fifo` / `hash` + `maxFails` / `failTimeout` / active probe | Done | P1 / P3a |
| Matcher | Rule matching by host, CIDR, port, network for hop/route selection (`[!][tcp:\|udp:]<cidr\|domain\|*.suffix\|*>[:port]`) | Done | P4c |
| Bypass | Allow/deny/direct destination rules (CIDR, exact/wildcard domain, reverse match, post-DNS rebinding guard) | Done | P3a |
| Admission | Client source IP allowlist / denylist (socket peer & verified PROXY src) | Done | P3a |
| Limiter | Connection cap (`--max-conns`) + non-blocking per-service/per-client bandwidth & conn rate token buckets | Done | P1 / P3a |
| Resolver | Custom DNS client: single-fd non-blocking UDP mux + TC=1 TCP fallback + TTL/negative cache Done; DoT/DoH in P3b/P4 | Partial (UDP/TCP + cache Done; DoT/DoH P3b) | P3a / P3b |
| Hosts | Static host-to-IP mapping table (inline + hosts file, multi-IP round-robin) | Done | P3a |
| Router | Destination CIDR/domain routing table (multi-chain / direct / reject, post-DNS CIDR recheck, atomic reload) | Done | P4c |
| Ingress | Reverse proxy / tunnel hostname-to-endpoint mapping (exact/wildcard/catch-all + HA selector failover) | Done | P3b-2 |
| Reverse Proxy Tunnel + HA | Multi-tunnel SOCKS5 BIND HA pool + multi-chain failover Done; Relay TunnelID pending P2b-2 | Partial (multi-tunnel HA Done; Relay TunnelID P2b-2) | P3b-2 / P2b-2 |
| Probe Resistance | Active-probe fallback (`fallback=host:port` on non-TLS / TLS 1.2 Done; auth-failure static response P3) | Partial (`fallback` Done; auth-failure P3) | P2c / P3 |
| PROXY Protocol | HAProxy PROXY protocol v1 & v2 (receive with mandatory `pp_trusted` + emit `send_pp`) | Done | P3a |
| WebAPI | Localhost-default mandatory-auth HTTP JSON control API (health/services/stats/config/pause/resume/reload/dns-flush/selector-reset) | Done | P3b-2 |
| Metrics / Recorder / Observer | Prometheus `/metrics` (Text 0.0.4, mandatory auth by default), structured JSON access logs, connection/traffic/DNS/node-health counters | Done | P1 / P3b-2 |
| Service Discovery / External Plugin | HTTP/file-based node discovery and external HTTP/JSON hook plugins | Planned | P4 |

---

## 3. Mainstream Protocol Catalog (Spec Sources, Licenses & Dependencies)

Every protocol below is implemented clean-room from its public specification. Reference implementations are listed strictly for interoperability testing and license awareness; no reference source code is copied into `cx-pkgs`. Within every phase, GOST v3 parity items take priority over non-GOST additions. Protocols whose wire format lacks an independent public specification are marked **`Spec TBD`** and are not coded until a public specification is confirmed.

| Protocol | Primary Specification / RFC | Reference License (Interop Only) | Key Crypto / Transport Dependencies | Phase |
| --- | --- | --- | --- | --- |
| SOCKS4 / 4a | Ying-Da Lee SOCKS4 spec; Tor SOCKS4a spec | Public domain / spec | TCP | P2b-1 (Done) |
| SOCKS5 | RFC 1928, RFC 1929 | IETF RFC | TCP, UDP, `ct_eq` | P1 / P2b-1 (Done: CONNECT+UDP+BIND) |
| HTTP/1.1 Proxy | RFC 9110, RFC 9112 | IETF RFC | TCP, Base64, `ct_eq` | P1 (Done) |
| WebSocket | RFC 6455 | IETF RFC | SHA-1, Base64, `sy_random` | P2a (Client) / P2b-1 (Server Done) |
| TLS 1.3 | RFC 8446, RFC 8448, RFC 8032, RFC 6979 | IETF RFC | X25519, AES-GCM, ChaCha20-Poly1305, SHA-256/384, HKDF, X.509; Server adds CT Ed25519 + P-256 ECDSA sign | P2a (Client) / P2c (Server Done) |
| GOST Relay v1 | `go-gost/relay` public protocol README (**Spec TBD** for byte-level feature/status wire layout) | MIT (reference) | TCP/TLS/WS, `ct_eq`, UDP-over-Stream | P2b-2 |
| HTTP/2 & gRPC | RFC 9113, RFC 7541 (HPACK), gRPC-over-HTTP2 spec | IETF RFC / Apache-2.0 spec | TLS 1.3 (ALPN `h2`), HPACK, stream flow control | P3b-1 (Done) |
| Obfs (`ohttp`/`otls`) | Public simple-obfs / GOST obfs wire framing docs | GPL-3.0 / MIT (reference; clean-room spec) | HTTP/1.1 or TLS record framing | P3 |
| Configurable TLS Profile | RFC 8446 extension/group/ALPN negotiation | IETF RFC | Parameterized TLS 1.3 ClientHello builder | P3 |
| Shadowsocks AEAD | SIP004 / SIP007 (`shadowsocks.org` specs) | CC0-1.0 spec / MIT-Apache ref | HKDF-SHA1, AES-128/256-GCM, ChaCha20-Poly1305, MD5 (legacy EVP_BytesToKey quarantined to `proxy.ss`) | P4a (Done) |
| Shadowsocks 2022 | SIP022 (`shadowsocks.org/doc/sip022.html`, `Shadowsocks-NET/shadowsocks-specs`) | CC0-1.0 spec | BLAKE3 (KDF + keyed hash), AES-128/256-GCM, AES-ECB (UDP header), ChaCha20-Poly1305, XChaCha20-Poly1305 | P4a (Done) |
| Trojan | Trojan Protocol public spec (`trojan-gfw` protocol doc) | GPL-3.0 ref (clean-room spec) | TLS 1.3, SHA-224 hex, HTTP/TCP fallback | P4c (Done: client + server, TCP + UDP, TLS / WSS / gRPC) |
| VLESS (+ Vision / REALITY) | Project X VLESS / XTLS Vision / REALITY public protocol docs (`xtls.github.io`; REALITY connects to user-configured site, no default host) | MPL-2.0 ref (clean-room spec) | TLS 1.3, UUID, X25519 + HKDF + AES-GCM (REALITY ServerHello/SessionID auth) | P4c (standard v0 Done) / Vision, REALITY: Blocked (no public wire specification; P4d ruling D1: deferred until one exists or an owner-authorised clean-room spec is written) |
| VMess AEAD | V2Fly / Project X VMess AEAD public protocol docs | MIT ref (clean-room spec) | SHA-256, SHAKE128, KDF, AES-128-GCM, ChaCha20-Poly1305, CRC32, FNV1a | P4d (Done: client + server, TCP, TLS / WSS / gRPC; UDP not offered) |
| AnyTLS | AnyTLS public protocol specification (`anytls/anytls-go` protocol doc; **Spec TBD** for full wire details) | MIT ref (clean-room spec) | TLS 1.3, SHA-256, session multiplexing & padding framing | P4 |
| XHTTP (SplitHTTP) & HTTPUpgrade | Project X XHTTP / HTTPUpgrade public transport docs (`xtls.github.io`; **Spec TBD** for SplitHTTP edge cases) | MPL-2.0 ref (clean-room spec) | HTTP/1.1, HTTP/2, HTTP/3 stream framing (zero new crypto) | P3 / P4 |
| ShadowTLS v3 | `ihciah/shadow-tls` v3 public protocol doc (connects to user-configured site, no default host; **Spec TBD** for exact v3 record framing) | MIT ref (clean-room spec) | TLS 1.3 record parser + HMAC-SHA256 | P3 / P4 |
| NaiveProxy Padding | `klzgrad/naiveproxy` public padding extension doc (**Spec TBD** for exact header negotiation) | BSD-3-Clause ref (clean-room spec) | HTTP/2 & HTTP/3 CONNECT + padding frames | P3 / P5 |
| UoT v2 & `sing-mux` | `sing-box` public UoT / mux protocol docs (**Spec TBD** for exact wire frames) | GPL-3.0 ref (clean-room spec) | Stream mux + UDP-over-TCP framing | P3 |
| KCP + smux/yamux | `skywind3000/kcp` spec; HashiCorp `yamux` / `xtaci/smux` wire specs | MIT / MPL-2.0 ref | UDP, ARQ state machine, optional AEAD | P3b-1 (smux/yamux Done) / P4 (KCP) |
| SSH Tunnel (`ssh`/`sshd`) | RFC 4251, RFC 4252, RFC 4253, RFC 4254, RFC 8332, RFC 8709 | IETF RFC | Curve25519, Ed25519, ChaCha20-Poly1305 / AES-GCM, SSH channel mux | P4 |
| QUIC v1 | RFC 9000, RFC 9001, RFC 9002 | IETF RFC | TLS 1.3 CRYPTO frames, AES-ECB/ChaCha20 header protection, loss recovery & congestion control | P5 |
| HTTP/3 & MASQUE | RFC 9114, RFC 9204 (QPACK), RFC 9297 (Datagrams), RFC 9298 (CONNECT-UDP), RFC 9484 (CONNECT-IP) | IETF RFC | QUIC v1, QPACK, QUIC DATAGRAM extension | P5 |
| DoQ & DoH3 | RFC 9250 (DNS over Dedicated QUIC), RFC 9114 (HTTP/3) | IETF RFC | QUIC v1, HTTP/3, DNS wire format (RFC 1035) | P5 |
| Hysteria2 | Hysteria 2 Protocol Specification (`v2.hysteria.network/docs/developers/Protocol`) | MIT ref | QUIC v1 + HTTP/3 auth, Salamander BLAKE2b obfs (optional), Brutal congestion control, QUIC datagrams | P5 |
| TUIC v5 | TUIC v5 Specification (`tuic-protocol/tuic` `SPEC.md`) | GPL-3.0 ref (clean-room spec) | QUIC v1, UUID + token auth, native/quic UDP relay modes | P5 |
| WireGuard | WireGuard Whitepaper (Donenfeld, NDSS 2017) & Noise Protocol Framework (`Noise_IKpsk2_25519_ChaChaPoly_BLAKE2s`) | GPL-2.0 / MIT ref (clean-room spec) | X25519, ChaCha20-Poly1305, BLAKE2s, SipHash-2-4, Tai64N, TUN/userspace IP | P6 |
| STUN / UDP Hole Punching & DERP Relay | RFC 8489 (STUN); Tailscale DERP public protocol doc (**Spec TBD** for DERP wire framing) | IETF RFC / BSD-3-Clause ref | UDP, TLS 1.3, HTTP Upgrade, Noise/X25519 | P6 |
| TUN / TAP + Userspace IP | OS TUN/TAP interfaces; RFC 791 (IPv4), RFC 8200 (IPv6), RFC 793 (TCP), RFC 768 (UDP), RFC 792 (ICMP) | IETF RFC / OS ABI | L0 TUN/TAP driver + minimal userspace TCP/IP stack (netstack) | P6 |

---

## 4. Architecture, Crypto Inventory & cx L0 Dependencies

### 4.1 Layered Architecture

```
+-----------------------------------------------------------------------+
| apps/px/                                                              |
|   px.cx (CLI, TOML config, signals, daemon lifecycle, WebAPI/metrics) |
|   tests/check-px-*.cx (offline loopback E2E suites)                   |
+-----------------------------------------------------------------------+
                                   |
                                   v
+-----------------------------------------------------------------------+
| pkgs/proxy/  (L1 reusable library; zero libc, zero #if, zero #include)|
|  [Control & Routing] config, router, bypass, admission, limiter,      |
|                      selector, resolver, hosts, ingress, api, metrics |
|  [Server / Engine]   server (non-blocking reactor, backpressure,      |
|                      session tables, reverse-tunnel manager)          |
|  [Protocols]         socks5, socks4, httpproxy, relay, sni, udprelay, |
|                      ss, ss2022, trojan, vless, vmess, anytls, ssh,   |
|                      hysteria2, tuic, masque, wireguard, netstack     |
|  [Mux & Framing]     chain (stacked px_stream_t), smux/yamux, h2, h3  |
|  [Transports]        evloop, tlsclient, tlsserver, ws, obfs, kcp,     |
|                      quic, tun                                        |
+-----------------------------------------------------------------------+
                                   |
                                   v
+-----------------------------------------------------------------------+
| L1 Foundation (cx-pkgs/pkgs/)                                         |
|   pkgs/crypto/*  pkgs/http/x509chain  pkgs/toml  pkgs/url  pkgs/log   |
+-----------------------------------------------------------------------+
                                   |
                                   v
+-----------------------------------------------------------------------+
| L0 Standard Library (cx-pkgs/std/ — pinned by cx mainline)            |
|   sysx.net, sys.poll, sys.io, sys.fs, sys.time, sys.sig, sys.syscall  |
+-----------------------------------------------------------------------+
```

### 4.2 Concurrency, Memory & Backpressure Invariants

- **P1–P5 default model**: single-threaded non-blocking event loop (`evloop.cx`) with fixed-cap connection tables, bounded per-direction relay buffers (32 KiB per stream), explicit backpressure (`PX_EV_READ` suspended while peer outbound buffer is full), half-close propagation (`sy_shutdown(fd, SY_SHUT_WR)`), and monotonic-clock (`sy_now_ms`) deadlines for handshakes and idle eviction.
- **Layered stream abstraction (`px_stream_t`)**: arbitrary transport/protocol stacking (for example `TCP -> TLS -> WS -> Relay -> SOCKS5`) without recursive OS socket assumptions or per-packet heap churn.
- **P6 multi-core scaling**: once `std/sys` provides portable OS threads or `SO_REUSEPORT` multi-worker sharding, `server.cx` scales horizontally across worker loops with zero shared mutable connection state.

### 4.3 `pkgs/crypto` Inventory & Gaps

Existing verified primitives in `cx-pkgs/pkgs/crypto/`:
- **Symmetric / AEAD**: `aes` (AES-128/256 block), `gcm` (AES-GCM), `chacha20poly1305` (IETF ChaCha20-Poly1305).
- **Hash / KDF**: `sha256`, `sha512`, `hkdf` (HKDF-SHA256), plus `SHA-1` in `pkgs/proxy/ws.cx` (to be promoted into `pkgs/crypto/sha1.cx` when reused by Shadowsocks AEAD).
- **Asymmetric / PKI**: `x25519`, `p256` (verify only, non-CT scalar), `rsa` (verify only), `bn`, `der`, `x509`, `x509chain`, `ct` (`ct_eq`/`ct_wipe`), `b64`.
- **TLS**: `record` + `tls13` (client handshake only; SHA-256 suites only).

Crypto gaps required by `px` phases (all new crypto lives in `pkgs/crypto/` with standalone RFC/spec test vectors):

| Gap | Required By | Security / Vector Requirement | Target Phase |
| --- | --- | --- | --- |
| Constant-time Ed25519 (sign + verify) | TLS 1.3 server, SSH | Strict constant-time scalar mult; RFC 8032 vectors | P2c |
| Constant-time P-256 ECDSA signing | TLS 1.3 server | Strict constant-time ladder + deterministic nonce; RFC 6979 vectors | P2c |
| PKCS#8 / SEC1 PEM private-key parser + TLS 1.3 server handshake | `tls` / `https` / `wss` / `trojan` / `vless` / `quic` servers | Zero key leakage (`ct_wipe`); RFC 8448 handshake transcript vectors | P2c |
| SHA-384 + TLS 1.3 `AES-256-GCM-SHA384` suite | Broader TLS 1.3 server/peer interop | FIPS 180-4 / RFC 8448 vectors | P2c |
| SHA-224 + SHA-1 (in `pkgs/crypto`) | Trojan (SHA-224), WS + SS AEAD (SHA-1) | FIPS 180-4 vectors | P3 / P4 |
| BLAKE3 (hash, keyed hash, KDF) + XChaCha20-Poly1305 + AES-ECB helper | Shadowsocks 2022 (SIP022) | Official BLAKE3 + SIP022 test vectors | P4 |
| MD5 + SHAKE128 + CRC32 + FNV1a | Legacy Shadowsocks AEAD KDF, VMess AEAD | RFC 1321 / FIPS 202 / VMess AEAD vectors | P4 |
| BLAKE2s + BLAKE2b + SipHash-2-4 + Noise_IKpsk2 | Hysteria2 (Salamander BLAKE2b), WireGuard | RFC 7693 + WireGuard Noise vectors | P5 / P6 |
| QUIC Header Protection & RFC 9001 key schedule | QUIC, HTTP/3, MASQUE, Hysteria2, TUIC v5 | RFC 9001 Appendix A sample packet vectors | P5 |

### 4.4 `cx` Mainline L0 `std/` Dependencies

Platform-specific syscalls and OS primitives never enter `pkgs/proxy` or `apps/px`; they are requested and tracked in `cx` mainline `std/`:

| # | L0 Capability | Needed For | Current State & Target |
| --- | --- | --- | --- |
| L0-1 | Windows `sy_random` (`BCryptGenRandom`) | TLS / WS / Shadowsocks / QUIC on Windows | Scheduled `cx v0.5.126–v0.5.127` |
| L0-2 | Portable 6-target non-blocking socket & async `connect` (`EINPROGRESS` / `WSAEWOULDBLOCK`) | Non-blocking multi-hop dial on macOS/Windows | Scheduled `cx v0.5.126–v0.5.127` |
| L0-3 | `sy_poll` capacity >= 1024 + Windows `WSAPoll` batching + `epoll`/`kqueue` backend | Lifting current `SY_POLL_MAX = 64` cap (`--max-conns` default 24) | Scheduled `cx v0.5.126–v0.5.127` |
| L0-4 | `SO_REUSEPORT`, `IP_TOS`/`IPV6_TCLASS`, `SO_RCVBUF`/`SO_SNDBUF` tuning | High-concurrency listeners, ECN for QUIC | Requested for P3 / P5 |
| L0-5 | UDP batching & offload (`recvmmsg`/`sendmmsg`, `UDP_SEGMENT` GSO, `UDP_GRO`) | High-throughput QUIC, Hysteria2, TUIC, WireGuard | Requested for P5 |
| L0-6 | Transparent proxy socket APIs (`SO_ORIGINAL_DST`, `IP_TRANSPARENT`, `IP_RECVORIGDSTADDR`) | `red` / `redu` transparent listeners | Requested for P4 |
| L0-7 | Raw socket APIs (`SOCK_RAW`) | `icmp` / `ftcp` listeners & dialers (privileged) | Requested for P6 |
| L0-8 | Portable TUN/TAP device APIs (Linux `/dev/net/tun`, macOS `utun`, Windows Wintun) | `tun` / `tap` / `wireguard` | Requested for P6 |
| L0-9 | OS threads (`sys.thread` + mutex/condvar) or multi-worker IPC | Multi-core scaling for QUIC / WireGuard / TUN | Requested for P6 |
| L0-10 | OS certificate store read (Windows CryptoAPI / macOS Security.framework) | Zero-config TLS CA trust on Windows & macOS | Requested for P6 (Linux `SSL_CERT_FILE` + `/etc/ssl/certs` already Done in P2a) |

---

## 5. Testing, Verification & Interoperability Strategy

Every phase must pass four verification tiers before merge or release sign-off:

1. **Tier 1 — Deterministic Protocol & Crypto Unit Tests (`pkgs/proxy/check-*.cx`, `pkgs/crypto/check-*.cx`)**:
   - Golden RFC / spec test vectors (RFC 6455, RFC 8032, RFC 6979, RFC 8448, SIP022, RFC 9001 Appendix A, WireGuard Noise IKpsk2).
   - Malformed / adversarial inputs (truncated frames, oversized headers, smuggling, invalid padding, bad MAC, wrong TLS version, expired cert, wrong pin).
   - Zero external binaries (`openssl`, `python`, `curl`, etc.), fixed injected clocks for cert validity fixtures so tests never expire.
2. **Tier 2 — Offline Loopback E2E Suites (`apps/px/tests/check-px-*.cx`)**:
   - Credential-free, network-isolated loopback peers spawned via `sys.proc` (`sy_fork_session`).
   - Covers end-to-end forwarding, multi-hop chains, bidirectional 128 KiB+ SHA-256 backpressure verification, graceful shutdown, Slowloris/idle timeouts, connection caps, and redaction of credentials in logs.
   - Single test command ceiling <= 90 s.
3. **Tier 3 — Repository & Floor Compiler Gates**:
   - Five static gates (`tools/verify-index.cx`, `tools/check-purity.cx`, `tools/check-no-include.cx`, `tools/check-no-interpreter.cx`, `tools/check-no-symlinks.cx`).
   - Floor compiler gates (`tools/gen-ports-floor.cx --check` and `tools/check-std-floor.cx` across Linux and Windows shards using the exact pinned floor compiler in `compat.tsv`).
4. **Tier 4 — Live Reference Interoperability Record (`apps/px/COMPATIBILITY.md`)**:
   - Executed or explicitly authorized by the owner only; agents never download or run third-party reference binaries and never connect to external nodes.
   - Each verified pair records exact peer version, sanitized CLI pattern (never real IP addresses, domain names, or keys/credentials), date, and observed outcome. Untested combinations are explicitly marked `Not live-tested` and never claimed as PASS.

---

## 6. Phased Delivery Roadmap

Fixed priority rules:
- **P2b precedes P2c**: client-side `relay` and port forwarding serve the Windows client use case immediately while Linux VPS servers can continue running `gost` without AV false positives (adjustable only if owner's live trial requests otherwise).
- **P2w (Native Windows x86_64 Client) precedes P3**: triggered immediately once `cx` mainline lands Windows `std/sys` network primitives (`sy_random`, portable non-blocking socket, `WSAPoll`, scheduled `cx v0.5.126–v0.5.127`).
- **GOST parity first inside every phase**: non-GOST additions in Sections 3 follow GOST v3 items within the same phase and never displace GOST parity progress.

| Phase | Milestone Name | Core Deliverables | Exit Criteria |
| --- | --- | --- | --- |
| **P1** | Local Proxy & Chains *(Done — `3b36ea2`, `f32313f`)* | `evloop`, `pxurl`, `socks5`, `httpproxy`, `udprelay`, `chain`, `config`, `server`, `apps/px`; `auto`/`socks5`/`http`/`tcp`/`udp`; multi-hop chains | 7 unit suites + 34/34 loopback E2E + 5 static gates + `Purity Gate` & `Ports native` green |
| **P2a** | Client TLS 1.3 & WS/WSS *(Done — `aedf5a6`)* | `ws` + `tlsclient` (TLS 1.3 fail-closed, `sni`, `ca`, `pin`, `secure=false` WARN, explicit TLS 1.2 error); `tls`/`https`/`ws`/`wss` + composite chains | 9 unit suites + 34/34 P1 + 17/17 P2a zero-openssl E2E + floor `v0.5.123` green; owner live trial against `gost` node |
| **P2b** | GOST Relay v1 & Remote Forwarding *(Next)* | `relay` client + server (`CmdConnect`, `CmdBind`, `CmdAssociate`, `nodelay`, UDP-over-Stream); `rtcp`, `rudp`, `runix`, `unix`; `ws` listener; `socks4`/`4a`; `sni`; SOCKS5 `BIND` | Wire-format vectors + offline loopback E2E suite `check-px-p2b.cx`; owner-authorized live `gost v3` interop |
| **P2c** | TLS 1.3 Server & Security Primitives | CT Ed25519 (RFC 8032), CT P-256 ECDSA (RFC 6979), PKCS#8/PEM loader, `tlsserver` (RFC 8448 vectors), `tls`/`https`/`wss` listeners, `mtls` client/server cert auth, Probe Resistance fallback | All RFC 8032 / 6979 / 8448 vectors PASS; `px` client <-> `px` TLS/WSS server loopback E2E green |
| **P2w** | Native Windows x86_64 Client *(In progress — unsigned `px.exe` + native CI on `cx v0.5.127`; Authenticode signing pending)* | Native Windows x86_64 `px.exe` covering full P1 + P2a (and P2b if landed) client capabilities (`socks5`, `http`, `auto`, `tcp`/`udp`, `tls`, `ws`, `wss`, multi-hop chains, `pin=`/`ca=`), Authenticode-signed under company policy (`PARTNERNET SOFTWARE PTY LTD`) | Native Windows CI unit + loopback E2E green; Defender clean; signed `px.exe` verified on Windows x64 |
| **P3** | Routing, Control Plane, Mux & HTTP/2 | **GOST parity first**: `Selector` (round/rand/fifo/hash + health checks), `Bypass`, `Admission`, `Limiter`, `Hosts`, `Resolver` (UDP/TCP/DoT/DoH), `Router`, `Ingress`, Reverse Proxy Tunnel + HA, `PROXY Protocol` v1/v2, WebAPI, Prometheus metrics, `smux`/`yamux` (`mtls`/`mws`), `HTTP/2` (`http2`/`h2`/`h2c`/`grpc`), `Obfs` (`ohttp`/`otls`), configurable TLS ClientHello profiles; **non-GOST after**: `UoT v2`/`sing-mux`, `XHTTP`/`HTTPUpgrade`, `ShadowTLS v3`, `NaiveProxy` H2 padding (each subject to confirmed public spec) | Full control-plane & H2/mux E2E suite `check-px-p3.cx`; owner-authorized `gost v3` interop |
| **P4** | Mainstream TCP/UDP Proxy Protocols | **GOST parity first**: `Shadowsocks` AEAD (`ss`/`ssu`), `SSH`/`SSHD` tunneling, `KCP`, `PHT`, transparent `red`/`redu` (Linux first); **non-GOST after**: `Shadowsocks 2022` (`SIP022`), `Trojan`, `VLESS` (+ Vision / REALITY), `VMess` AEAD, `AnyTLS` | Per-protocol RFC/spec vectors + `check-px-p4.cx`; owner-authorized reference interop |
| **P5** | QUIC, HTTP/3, MASQUE, Hysteria2 & TUIC | **GOST parity first**: clean-room `QUIC v1` (RFC 9000/9001/9002), `HTTP/3` (RFC 9114/9204), `MASQUE` (`CONNECT-UDP`/`CONNECT-IP`); **non-GOST after**: `Hysteria2`, `TUIC v5`, `DoQ` (RFC 9250) / `DoH3`, `NaiveProxy` H3 padding; leverages L0 UDP batching/GSO when available | RFC 9001 packet vectors + loopback QUIC/H3/Hy2/TUIC suite `check-px-p5.cx`; owner-authorized interop |
| **P6** | WireGuard, TUN/TAP & Remaining Targets | `WireGuard` (`Noise_IKpsk2`), `TUN`/`TAP` + minimal userspace TCP/IP stack, `ICMP`/`FakeTCP` (privileged), `STUN`/UDP hole punching & DERP relay fallback, multi-core worker pool, Windows/macOS OS cert stores, remaining native 6-target completion (`macos`/`arm64`) | WireGuard Noise vectors + sandboxed TUN tests + native 6-cell CI green |

---

## 7. Potatso End-User Features (Reference Only — Not in Mainline)

Potatso (and similar end-user client apps such as Clash/Mihomo/Surge/Shadowrocket) focuses on consumer-facing workflow layers above the proxy engine: subscription URL management and auto-update, Clash/Surge/Shadowrocket/share-link config import with local override merging, visual rule-set / GeoIP / GeoSite editors, Fake-IP client UX, GUI connection statistics and latency dashboards, and OS widgets/system-proxy toggles.

These end-user features are recorded here strictly as architectural reference and are **not part of the `px` mainline**. `px` prioritizes completing the full GOST v3 protocol and mechanism engine first; if an end-user client layer is wanted later, it can be built cleanly on top of `pkgs/proxy` without modifying the core engine.

---

## 8. Explicit Non-Goals

1. **Binary anti-AV / stealth techniques**: permanently prohibited (see Section 1.3).
2. **TLS MITM decryption and HTTP content/script rewriting** (such as Surge `[MITM]`, `[Script]`, `[Body Rewrite]`, `[Map Local]`): out of scope.
3. **Private, non-interoperable wire opcodes**: never invent private extensions (for example non-standard SOCKS5 command codes) that break compatibility with standard RFC or `gost` peers.
4. **GUI or mobile application inside `apps/px`**: `apps/px` remains a lean CLI/daemon; `pkgs/proxy` is the embeddable library boundary.
5. **Copying third-party source code**: zero code ported verbatim from external repositories; all implementations follow public specifications.
6. **Excluded legacy / closed-spec protocols**:
   - **Snell (v4/v5)**: closed-source proprietary protocol without an open public wire specification; incompatible with clean-room spec policy.
   - **ShadowsocksR (SSR)**: deprecated protocol with weak legacy cryptography and unmaintained ecosystem.
   - **Juicity**: QUIC proxy heavily overlapping Hysteria2 and TUIC v5 with minimal independent ecosystem need.
   - **OpenVPN / IPsec (IKEv2)**: heavyweight legacy TLS 1.2 / kernel XFRM state machines superseded by WireGuard for modern L3 VPN workloads.
