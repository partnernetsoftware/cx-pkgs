# `px`

`px` is a lightweight proxy and port-forwarding tool written in pure `cx` (reusable protocol engine in `pkgs/proxy/`, CLI application in `apps/px/`).

## Security & Scope Boundaries

- **Loopback by default**: omitting the bind host on `-L` (for example `-L :8080` or `-L socks5://:1080`) always binds `127.0.0.1`. Exposing a listener on a non-loopback address requires an explicit host such as `0.0.0.0:1080`.
- **Standard protocols only**: implements RFC 1928/1929 SOCKS5, RFC 9110/9112 HTTP/1.1 proxy, RFC 8446 TLS 1.3 (client), RFC 6455 WebSocket (client), and standard TCP/UDP port forwarding. No obfuscation, traffic masquerading, fingerprint spoofing, or anti-detection techniques.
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

## Implemented Features (P1 + P2a)

| Feature | CLI Example | Status |
| --- | --- | --- |
| Auto SOCKS5/HTTP listener | `px -L :8080` | P1 |
| SOCKS5 server (CONNECT + UDP ASSOCIATE + user/pass auth) | `px -L socks5://user:pass@:1080` | P1 |
| HTTP/1.1 proxy (CONNECT + plain forward + Basic auth) | `px -L http://user:pass@:8080` | P1 |
| Local TCP port forward (round-robin multi-target) | `px -L tcp://:9000/127.0.0.1:8081,127.0.0.1:8082` | P1 |
| Local UDP port forward (bounded NAT table + idle TTL) | `px -L udp://:5353/127.0.0.1:53?ttl=30s` | P1 |
| Multi-hop upstream chain (SOCKS5 / HTTP) | `px -L :1080 -F socks5://h1:1080 -F http://h2:8080` | P1 |
| TLS 1.3 client transports (`tls`, `https`, `socks5+tls`, `http+tls`) | `px -L :1080 -F socks5+tls://node:8443?sni=node.example&pin=<sha256>` | P2a |
| WebSocket / WSS client transports (`ws`, `wss`, `socks5+ws`, `http+ws`, `socks5+wss`, `http+wss`) | `px -L :1080 -F socks5+wss://node:8443/ws?host=node.example&ca=/path/ca.pem` | P2a |
| Named-section TOML configuration | `px -C px.toml` | P1 + P2a |

## Query & TOML Parameters for P2a Transports

- `sni=<hostname>` / `serverName=<hostname>` (TOML: `sni`): overrides TLS SNI and certificate hostname verification target.
- `ca=<path>` (TOML: `ca`): PEM CA bundle file path.
- `pin=<64-hex>` (TOML: `pin`): leaf certificate DER SHA-256 pin (trusted directly without CA or warning).
- `secure=true|false` (TOML: `secure`): defaults to `true`; `false` skips CA/hostname checks with mandatory `WARN tls_insecure_skip_verify`.
- `path=<ws-path>` (TOML: `ws_path`) / URL path: WebSocket Upgrade request path (default `/ws`).
- `host=<http-host>` (TOML: `ws_host`): WebSocket Upgrade HTTP `Host:` header override.

## Build & Run

Requires `cx` >= `0.5.124` (earlier `0.5.116` had a `sizeof *ptr` bug on carried-header structs).

```sh
cx -o px apps/px/px.cx
./px -L socks5://:1080 -F socks5+tls://127.0.0.1:8443?pin=<64-hex-sha256>
```

## Testing

All automated tests are pure `.cx`, completely offline, require zero external tools (`openssl` is never called by automated gates), and bind only to `127.0.0.1`:

```sh
cx pkgs/proxy/check-pxurl.cx
cx pkgs/proxy/check-socks5.cx
cx pkgs/proxy/check-httpproxy.cx
cx pkgs/proxy/check-udprelay.cx
cx pkgs/proxy/check-evloop.cx
cx pkgs/proxy/check-chain.cx
cx pkgs/proxy/check-config.cx
cx pkgs/proxy/check-ws.cx
cx pkgs/proxy/check-tlsclient.cx
cx apps/px/tests/check-px-p1.cx
cx apps/px/tests/check-px-p2a.cx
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
  - `win/x86_64`: blocked at runtime on L0 `std` gaps (Windows `sy_random`, non-blocking `sysx.net`, `WSAPoll` scaling) scheduled in `cx` `v0.5.126`–`v0.5.127`; tracked under `compat-known-breaks.tsv` for floor `v0.2.16` (`__hostcall12`).
  - `osx/*` and `lnx/arm64`: untested natively yet; macOS/Windows CA store integration is deferred beyond P2a (use `?ca=` or `?pin=`).
