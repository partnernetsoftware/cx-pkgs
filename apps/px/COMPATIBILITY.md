# px Compatibility Matrix

This document tracks CLI, protocol, and platform compatibility for `px` relative to standard RFCs and GOST v3 CLI conventions.

## Protocol & Feature Status

| Feature | Scheme / CLI | Status | Notes |
| --- | --- | --- | --- |
| Auto HTTP/SOCKS5 | `-L :port` / `-L auto://...` | P1 (implemented) | First-byte `0x05` routes to SOCKS5; otherwise HTTP |
| SOCKS5 (CONNECT, UDP ASSOCIATE, auth) | `-L/-F socks5://...` | P1 (implemented) | RFC 1928 / RFC 1929; FRAG!=0 refused; ATYP=DOMAIN forwarded to upstream |
| HTTP proxy (CONNECT + plain) | `-L/-F http://...` | P1 (implemented) | RFC 9110 / RFC 9112; hop-by-hop stripped; CL+TE/dup-CL/bare-LF refused |
| Local TCP port forward | `-L tcp://host:p/t1:p1[,t2:p2]` | P1 (implemented) | Round-robin multi-target; supports `-F` chain |
| Local UDP port forward | `-L udp://host:p/t1:p1` | P1 (implemented) | Bounded NAT session table + idle TTL eviction |
| Multi-hop chain | Repeated `-F` / `[chain.<name>]` | P1 (implemented) | Arbitrary mix of SOCKS5 and HTTP CONNECT hops |
| TLS server + `https` / `wss` / `ws` | `tls`, `https`, `ws`, `wss` | P2 (planned) | Server TLS 1.3 requires constant-time Ed25519/ECDSA + RFC 8032/6979/8448 vectors |
| `relay`, `rtcp`, `rudp` | `relay://`, `rtcp://`, `rudp://` | P2 (planned) | Deferred to P2 to verify exact wire interop with GOST peers (no private opcodes) |
| `socks4` / `socks4a`, `sni`, `unix` | `socks4://`, `sni://`, `unix://` | P2 (planned) | |
| Bypass / Admission / Limiter / Selector / Metrics | TOML / flags | P3 (planned) | |
| Obfuscation, uTLS/JA3 spoofing, active-probe camouflage, ICMP/FakeTCP | — | Not planned | Out of scope by security policy |

## CLI Differences from GOST

1. **Default bind address**: `-L :8080` binds `127.0.0.1:8080` instead of `:8080` (`0.0.0.0`). Pass `0.0.0.0:8080` explicitly if non-loopback exposure is intended.
2. **Configuration format**: `-C` accepts named-section TOML (`[px]`, `[auth.<name>]`, `[hop.<name>]`, `[chain.<name>]`, `[service.<name>]`) rather than YAML.
3. **Live GOST interop**: wire codecs strictly follow RFC 1928/1929 and RFC 9110/9112; P1 tests verify against local mock peers and have not yet been tested against a live GOST binary.

## Platform & L0 Dependencies

- **Linux x86_64**: primary P1 verification target.
- **macOS / Windows / arm64**: `pkgs/proxy` uses zero platform `#if` and builds exclusively on L0 `sysx.net` + `sys.poll` + `sys.io` + `sys.time`. Cross-platform readiness depends on tracked L0 std items (`sy_random` on Windows, portable non-blocking socket controls, and `sy_poll` capacity >= 1024 with Windows `WSAPoll`).
- **Known `sy_poll` cap**: current L0 `SY_POLL_MAX = 64` caps P1 default `--max-conns` to 24 concurrent TCP tunnels per process until `sy_poll` scales.
