# `px` Compatibility Matrix

This document tracks CLI, protocol, and platform compatibility for `px` relative to standard RFCs and GOST v3 CLI conventions.

## Protocol & CLI Matrix

| Feature | Scheme / CLI | Status | Notes |
| --- | --- | --- | --- |
| Auto HTTP/SOCKS5/SOCKS4 | `-L :port` / `-L auto://:port` | P1 / P2b-1 | Sniffs first byte `0x05` -> SOCKS5, `0x04` -> SOCKS4/4a, else HTTP/1.1 |
| SOCKS5 server | `-L socks5://[user:pass@][host]:port[?bind=true]` | P1 / P2b-1 | RFC 1928 `CONNECT` + `UDP ASSOCIATE` + opt-in `BIND`, RFC 1929 auth |
| SOCKS4 / SOCKS4a server & client | `-L/-F socks4://`, `socks4a://` | P2b-1 | Ying-Da Lee SOCKS4 + Tor SOCKS4a (`0.0.0.x` remote DNS) |
| HTTP/1.1 proxy server | `-L http://[user:pass@][host]:port` | P1 | RFC 9110 `CONNECT` + plain forward, Basic auth, smuggling guards |
| SNI passthrough proxy | `-L/-F sni://[host]:port[?port=443]` | P2b-1 | RFC 6066 / 8446 ClientHello SNI extraction; zero-MITM verbatim forwarding |
| Local TCP forward | `-L tcp://[host]:port/t1:p1[,t2:p2]` | P1 | Round-robin target selection; supports `-F` chains |
| Local UDP forward | `-L udp://[host]:port/target:port` | P1 | Bounded NAT table (64 sessions, LRU + idle TTL) |
| Remote TCP forward (`rtcp`) | `-L rtcp://[host]:port/target:port [-F socks5://...]` | P2b-1 | Local fallback without `-F`; remote port bind via standard RFC 1928 SOCKS5 `BIND` with automatic re-bind & backoff (**Not live-tested with gost**; gost peer may use extensions or relay — pending owner live interop test) |
| Unix domain socket listener | `-L unix:///path.sock/t:p`, `socks5+unix:///path.sock[?mode=0600]` | P2b-1 | Local Unix stream forwarding & proxy listener; default mode `0600`; refuses non-socket paths (`rc=2`, never unlinks); verifies `(dev, ino)` before unlink on shutdown |
| Multi-hop forward chains | `-F socks5://... -F socks4a://... -F http://... -F sni://...` | P1 / P2b-1 | Up to 8 hops; remote DNS preserved on final hop |
| TLS 1.3 client transports | `-F tls://`, `https://`, `socks5+tls://`, `http+tls://` | P2a | TLS 1.3 only; fail-closed by default; `sni`/`ca`/`pin`/`secure` |
| WebSocket client & server transports | `-L/-F ws://`, `socks5+ws://`, `http+ws://` | P2a / P2b-1 | RFC 6455 client & server; client masks with `sy_random`, server refuses unmasked client frames; `path`/`host`; PING->PONG |
| WSS client & server transports | `-L/-F wss://`, `socks5+wss://`, `http+wss://` | P2a / P2c | RFC 6455 over TLS 1.3; supports multi-hop client & server nesting |
| TLS 1.3 server (`-L tls/https/wss`) | `-L tls://`, `https://`, `socks5+tls://`, `http+tls://`, `*+wss://` | P2c | RFC 8446 TLS 1.3 only; constant-time Ed25519 (RFC 8032) & P-256 ECDSA (RFC 6979); unencrypted PKCS#8/SEC1 PEM (`cert=`/`key=` required; no auto self-signed); optional `fallback=host:port` probe fallback |
| Relay / `rudp` | `-L/-F relay://`, `-L rudp://` | P2b-2 | Paused pending public wire-format specification confirmation (strict clean-room; no source reverse-engineering) |
| Control plane (Admission / Bypass / Hosts / Resolver / Selector / Limiter / PROXY protocol) | TOML `[admission.*]`, `[bypass.*]`, `[hosts.*]`, `[resolver.*]`, `[selector.*]`, `[limiter.*]`, `proxy_protocol`/`pp_trusted`/`send_pp`; query `?strategy=&max_fails=&fail_timeout=&in_bps=&out_bps=&conn_rate=&send_pp=` | P3a | Non-blocking single-fd UDP DNS mux + TC=1 TCP fallback + 128-entry TTL/negative cache; Bypass enforces post-DNS IP re-check (anti-DNS-rebinding); inbound PROXY protocol requires explicit non-empty `pp_trusted` (`rc=2` if omitted) |
| Stream multiplexing (`mtcp`, `mtls`, `mws`, `mwss`) | `-L/-F *+mtcp://`, `*+mtls://`, `*+mws://`, `*+mwss://[?mux=yamux|smux1|smux2&max_streams=128]` | P3b-1 | Clean-room Yamux v0 & Smux v1/v2 multi-stream carrier (default 128 streams, hard cap 1024, 8 MiB per-conn RX buffer cap with read-pause backpressure), flow-control windows, PING/PONG, window overflow guards, and half-open stream timeout (**Not live-tested with gost**) |
| HTTP/2 CONNECT (`h2`, `h2c`, `http2`) | `-L/-F h2://[u:p@]host:port[?max_streams=100]`, `h2c://host:port`, `http2://...` | P3b-1 | RFC 9113 HTTP/2 (default 100 streams, hard cap 1024, 8 MiB per-conn RX buffer cap with read-pause backpressure) + RFC 7541 HPACK (full static+dynamic+Huffman decode; static/no-index encode) + RFC 7301 TLS 1.3 ALPN `"h2"` + constant-time Basic auth + DoS guards (CVE-2023-44487 Rapid Reset, CONTINUATION flood, PING/SETTINGS flood, window overflow, HPACK caps) |
| gRPC bidirectional stream (`grpc`, `grpcc`) | `-L/-F *+grpc://host:port/Svc/Method`, `*+grpcc://...` | P3b-1 | 5-byte gRPC Length-Prefixed-Message + protobuf field-1 `bytes` (`0x0a + varint + payload`) over HTTP/2 `POST` (`content-type: application/grpc`) + TLS 1.3 ALPN `"h2"` (**Not live-tested with gost**) |
| WebAPI control plane | `--api [user:pass@]127.0.0.1:port[?token=...]` or TOML `[api]` | P3b-2 | Defaults to `127.0.0.1`; **mandatory constant-time Bearer or Basic auth** (`rc=2` if unconfigured); DNS-rebinding `Host:` allowlist (`421`), strict `Origin:` check (`403`), and `POST` CSRF guard (`X-PX-API: 1` or `Content-Type: application/json`, else `403`); endpoints `/api/health`, `/api/services`, `/api/stats`, `/api/config` (redacted), `POST /api/services/<name>/pause\|resume`, `POST /api/reload`, `POST /api/cache/dns/flush`, `POST /api/selector/<name>/reset` |
| Prometheus Metrics | `--metrics [user:pass@]127.0.0.1:port/metrics[?token=...&public=true]` or TOML `[metrics]` | P3b-2 | Prometheus Text Exposition Format 0.0.4; **mandatory auth by default**; `public=true` / `metrics_public = true` allowed ONLY on loopback (`rc=2` on non-loopback without auth); enforces same `Host:` (`421`) and `Origin:` (`403`) browser guards |
| Ingress routing | TOML `[ingress.<name>]` (`rules = ["app.local=h1:p1,h2:p2","*.wild.local=..."]`) + `ingress = "<name>"` | P3b-2 | Exact > longest-wildcard > `*` catch-all precedence over HTTP `Host:` / SNI / SOCKS hostnames with per-rule multi-endpoint Selector HA failover |
| Reverse Tunnel HA | TOML `[service.<name>]` `chains = ["ch1","ch2"]`, `rtcp_pool = 2` | P3b-2 | Up to 4 concurrent SOCKS5 `BIND` reverse control tunnels across independent upstream chains with per-slot exponential backoff and zero-downtime survival when an upstream node dies (**Not live-tested with gost**) |
| Shadowsocks AEAD & 2022 TCP (`ss`) | `-L/-F ss://method:key@host:port`, `ss+wss://...`, `ss+mtls://...`, `ss+grpc://...` | P4a | Clean-room SIP004/007 (`aes-128-gcm`, `aes-256-gcm`, `chacha20-ietf-poly1305`) and SIP022 (`2022-blake3-aes-128-gcm`, `2022-blake3-aes-256-gcm`, `2022-blake3-chacha20-poly1305`); refuses all weak/stream ciphers (`rc4-md5`, `aes-*-cfb/ctr`, `none`) at parse/startup (`rc=2`); 4096-slot post-auth salt replay filter (salts inserted only after AEAD authentication); zero-reply silent drop on probe/replay; explicit `WARN` log on SIP022 clock skew (>30s) (**Not live-tested with gost / shadowsocks-rust**) |
| Shadowsocks AEAD & 2022 UDP (`ssu`) | `-L/-F ssu://method:key@host:port` | P4a | Clean-room SIP004/007 UDP + SIP022 UDP (AES-ECB header + AES-GCM / XChaCha20-Poly1305 + 64-bit sliding replay window + 30s clock-skew check with explicit `WARN` log); strict anti-amplification: unauthenticated/replayed/malformed UDP packets are silently dropped with zero reply bytes (**Not live-tested with gost / shadowsocks-rust**) |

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
5. **SOCKS5 `BIND` default**: `px` refuses `CMD=BIND` (`0x02` Not Allowed) by default and requires explicit `?bind=true` (or TOML `bind = true`) to prevent unintended port-binding exposure.
6. **Config file format**: `px` uses named-section TOML (`-C px.toml`) rather than GOST's YAML/JSON format.

## Platform & L0 Constraints

- **Linux x86_64**: verified on `cx v0.5.124` (all unit tests + offline P1, P2a, P2b-1, P2c, P3a, P3b-1, P3b-2, P4a loopback E2E) and floor `cx v0.5.123` (`ports-native` green).
- **Windows x86_64**: P2a client TLS/WS uses L0 `sy_random` and non-blocking `sysx.net`/`sy_poll`; Windows runtime support awaits L0 `std` additions (`BCryptGenRandom`, non-blocking Winsock, `WSAPoll` scaling) scheduled for `cx v0.5.126`–`v0.5.127`.
- **`sy_poll` capacity**: current L0 `SY_POLL_MAX = 64` caps `px` default `--max-conns` to 24 concurrent TCP tunnels until `sy_poll` scales.
- **Shadowsocks replay table capacity vs. SIP022 clock window**: each Shadowsocks service keeps a 4096-slot post-auth salt ring buffer (`PX_SS_REPLAY_CAP = 4096`). Unauthenticated packets cannot evict entries, but under SIP022's ±30 s (60 s total) timestamp window, sustained authenticated connection rates above ~68 conn/s per service may wrap the 4096-slot ring before the 60 s window expires (known fixed-memory trade-off).
