# `px` Compatibility Matrix

This document tracks CLI, protocol, and platform compatibility for `px` relative to standard RFCs and GOST v3 CLI conventions.

## Protocol & CLI Matrix

| Feature | Scheme / CLI | Status | Notes |
| --- | --- | --- | --- |
| Auto HTTP/SOCKS5 | `-L :port` / `-L auto://:port` | P1 | Sniffs first byte `0x05` -> SOCKS5, else HTTP/1.1 |
| SOCKS5 server | `-L socks5://[user:pass@][host]:port` | P1 | RFC 1928 `CONNECT` + `UDP ASSOCIATE`, RFC 1929 auth |
| HTTP/1.1 proxy server | `-L http://[user:pass@][host]:port` | P1 | RFC 9110 `CONNECT` + plain forward, Basic auth, smuggling guards |
| Local TCP forward | `-L tcp://[host]:port/t1:p1[,t2:p2]` | P1 | Round-robin target selection; supports `-F` chains |
| Local UDP forward | `-L udp://[host]:port/target:port` | P1 | Bounded NAT table (64 sessions, LRU + idle TTL) |
| Multi-hop forward chains | `-F socks5://... -F http://...` | P1 | Up to 8 hops; remote DNS preserved on final hop |
| TLS 1.3 client transports | `-F tls://`, `https://`, `socks5+tls://`, `http+tls://` | P2a | TLS 1.3 only; fail-closed by default; `sni`/`ca`/`pin`/`secure` |
| WebSocket client transports | `-F ws://`, `socks5+ws://`, `http+ws://` | P2a | RFC 6455; `sy_random` masking; `path`/`host`; PING->PONG |
| WSS client transports | `-F wss://`, `socks5+wss://`, `http+wss://` | P2a | RFC 6455 over TLS 1.3; supports multi-hop nesting |
| Relay / `rtcp` / `rudp` | `-L rtcp://`, `-L rudp://`, `-F relay://` | P2b | Planned for GOST peer interop |
| TLS server (`-L tls/https/wss`) | `-L socks5+tls://...` | P2c | Planned (constant-time signing + RFC 8032/6979/8448 vectors) |

## Behavioral Differences from GOST v3

1. **Loopback bind default**: GOST binds `0.0.0.0` when the host is omitted on `-L :port`. `px` deliberately binds `127.0.0.1` by default for safety; specify `0.0.0.0:port` explicitly to expose externally.
2. **TLS certificate verification default (important for self-signed GOST nodes)**:
   - GOST servers auto-generate a self-signed certificate when no cert is configured, and GOST clients default to skipping certificate verification (`secure=false`).
   - `px` defaults to **strict fail-closed verification (`secure=true`)**. Connecting directly to a self-signed GOST node will fail by default.
   - When verification fails, `px` prints the peer leaf certificate's SHA-256 fingerprint in the error/log message and suggests `?pin=<64-hex>`. Passing `?pin=<64-hex>` trusts that exact leaf certificate without a CA bundle and without emitting a warning.
   - To match GOST's insecure behavior explicitly, pass `?secure=false` (or TOML `secure = false`); `px` logs `WARN tls_insecure_skip_verify` on every handshake.
3. **TLS 1.3 only (no TLS 1.2 fallback)**:
   - `px` implements TLS 1.3 (RFC 8446) only and never downgrades to TLS 1.2.
   - Modern GOST builds (Go `crypto/tls`) support TLS 1.3 by default and interoperate normally. If a peer negotiates only TLS 1.2, `px` refuses the handshake with an explicit error (`peer only supports TLS 1.2 or older (px requires TLS 1.3)`).
4. **System CA bundles**:
   - On Linux, `px` reads `SSL_CERT_FILE` or standard system CA paths automatically.
   - On macOS and Windows, P2a does not integrate with OS trust stores yet; pass `?ca=<pem>` or `?pin=<64-hex>` explicitly.
5. **Config file format**: `px` uses named-section TOML (`-C px.toml`) rather than GOST's YAML/JSON format.

## Platform & L0 Constraints

- **Linux x86_64**: verified on `cx v0.5.124` (all unit tests + offline P1 & P2a loopback E2E) and floor `unisacc v0.2.16` (`ports-native` green).
- **Windows x86_64**: P2a client TLS/WS uses L0 `sy_random` and non-blocking `sysx.net`/`sy_poll`; Windows runtime support awaits L0 `std` additions (`BCryptGenRandom`, non-blocking Winsock, `WSAPoll` scaling) scheduled for `cx v0.5.126`–`v0.5.127`.
- **`sy_poll` capacity**: current L0 `SY_POLL_MAX = 64` caps `px` default `--max-conns` to 24 concurrent TCP tunnels until `sy_poll` scales.
