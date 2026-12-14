# px

`px` is a lightweight proxy and port-forwarding utility written in pure `cx` (reusable protocol engine in `pkgs/proxy/`, CLI application in `apps/px/`).

## Security & Scope Boundaries

- **Loopback by default**: omitting the bind host on `-L` (for example `-L :8080` or `-L socks5://:1080`) binds strictly to `127.0.0.1`, never `0.0.0.0`.
- **No evasion or obfuscation**: `px` implements standard, RFC-compliant proxy and tunnel protocols only. It contains no traffic obfuscation, TLS fingerprint spoofing, active-probe camouflage, or antivirus evasion mechanisms.
- **Credential redaction**: usernames and passwords from `-L`, `-F`, and TOML configuration are redacted from all logs and verified in constant time (`crypto.ct`).
- **Remote DNS through chains**: when forwarding through `-F` hops, hostnames are forwarded verbatim (`SOCKS5 ATYP=0x03 DOMAIN` or `HTTP CONNECT host:port`) so the final hop resolves DNS without leaking locally.

## Implemented Features (P1)

- **Listeners (`-L`)**:
  - `auto` (default when scheme omitted): protocol multiplexing on one TCP port (`0x05` -> SOCKS5, otherwise HTTP).
  - `socks5` / `socks`: RFC 1928 (`CONNECT`, `UDP ASSOCIATE`, IPv4 / DOMAIN / IPv6) + RFC 1929 username/password authentication.
  - `http`: RFC 9110 / RFC 9112 (`CONNECT` tunnel + plain HTTP forward with origin-form rewrite, hop-by-hop header stripping, smuggling guards, and `Proxy-Authorization: Basic`).
  - `tcp` / `forward`: local TCP port forwarding with round-robin multi-target support and optional upstream chain.
  - `udp`: local UDP port forwarding with bounded NAT session table and idle TTL eviction.
- **Forwarding chains (`-F`)**:
  - Repeatable `-F socks5://...` and `-F http://...` hops chained in order, supporting per-hop credentials and mixed protocol chains.
- **Runtime**:
  - Single-threaded non-blocking readiness reactor (`proxy.evloop` on L0 `sysx.net` + `sys.poll`).
  - Bounded 32 KiB per-direction stream buffers with explicit backpressure, TCP half-close propagation, handshake/idle timeouts, connection cap, and graceful `SIGINT`/`SIGTERM` shutdown.
  - Named-section TOML configuration (`-C`), structured `text` and `json` logging (`-D`, `--log-format`), and `--port-file`.

## Interoperability Notice

- `-F socks5://...` and `-F http://...` strictly follow RFC 1928/1929 and RFC 9110/9112 for wire compatibility with standard proxy servers including GOST.
- **Important**: all P1 automated tests run strictly offline on loopback against self-hosted mock servers; **`px` has not yet been live-tested against a real GOST peer**.

## Quick Usage

```sh
# Build standalone binary
cx -o px apps/px/px.cx

# Auto HTTP/SOCKS5 listener on 127.0.0.1:8080
./px -L :8080

# Authenticated SOCKS5 listener forwarding through a 2-hop chain
./px -L socks5://alice:secret@127.0.0.1:1080 \
     -F socks5://hop1user:hop1pass@127.0.0.1:2080 \
     -F http://127.0.0.1:3080

# Local TCP and UDP port forwarding
./px -L tcp://:9000/127.0.0.1:8001,127.0.0.1:8002
./px -L udp://:5353/127.0.0.1:53?ttl=30s

# TOML configuration file with JSON debug logging
./px -C px.toml -D --log-format json
```

### TOML Configuration Example

```toml
[px]
log_level = "info"
log_format = "text"
max_conns = 24
timeout_ms = 10000
idle_ms = 300000
services = ["local", "fwd"]

[auth.default]
user = "alice"
pass = "secret"

[hop.h1]
addr = "socks5://127.0.0.1:2080"
auth = "default"

[chain.c1]
hops = ["h1"]

[service.local]
handler = "auto"
addr = ":8080"
auth = "default"
chain = "c1"

[service.fwd]
handler = "tcp"
addr = ":9000"
targets = ["127.0.0.1:8001", "127.0.0.1:8002"]
```

## Running Tests

```sh
cx pkgs/proxy/check-pxurl.cx --
cx pkgs/proxy/check-socks5.cx --
cx pkgs/proxy/check-httpproxy.cx --
cx pkgs/proxy/check-udprelay.cx --
cx pkgs/proxy/check-evloop.cx --
cx pkgs/proxy/check-chain.cx --
cx pkgs/proxy/check-config.cx --
cx apps/px/tests/check-px-p1.cx --
```
