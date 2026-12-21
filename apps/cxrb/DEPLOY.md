# cxrb behind your own gateway and domain

No third-party tunnel or SaaS: the hub keeps listening on loopback (`127.0.0.1:8480`, plain HTTP) and
[`px`](../px/README.md) (pure cx) provides TLS 1.3 and the reverse tunnel. Verified on one machine with
self-signed P-256 certs: `curl --cacert` to `/healthz` over the tunnel answered, and the phone page loaded and
showed the first frame over `https` (iPhone 13 / Pixel 7 emulation, 300-500 ms).

## One host (hub and TLS on the same machine)

```
cxrb serve --public-url https://browser.example.com --mem-max-mb 3072
px -L 'tcp+tls://0.0.0.0:443/127.0.0.1:8480?cert=fullchain.pem&key=privkey.pem'
```
`--public-url` is the origin put into handoff and view links. WebSocket (the screen) goes through the same TLS listener.

## Hub behind NAT, gateway on a public host (reverse tunnel)

On the gateway (public IP, owns the domain and certificate):
```
px -L 'socks5+tls://0.0.0.0:9443?cert=fullchain.pem&key=privkey.pem&bind=true'   # tunnel entry; put USER:PASS@ before the host (see the px README)
px -L 'tcp+tls://0.0.0.0:443/127.0.0.1:8481?cert=fullchain.pem&key=privkey.pem'      # what people reach
```
On the hub machine (dials out, so no inbound port is needed):
```
px -L 'rtcp://127.0.0.1:8481/127.0.0.1:8480' -F 'socks5+tls://USER:PASS@gateway.example.com:9443?pin=<64-hex leaf sha256>'
```
The tunnel entry must have credentials and TLS: an open BIND port lets anyone take a port on the gateway. Only the plain
variant was run here: `px -L 'socks5://u:p@127.0.0.1:9100?bind=true'` on the gateway side with `-F 'socks5://u:p@127.0.0.1:9100'`
on the hub side. The `socks5+tls` entry follows the px README syntax but was not run end to end.

## Certificates

px reads PEM chains with an unencrypted PKCS#8 or SEC1 key of type **P-256 or Ed25519** (no RSA keys). Any ACME client
that can issue ECDSA certificates works, for example `certbot --key-type ecdsa`; point `cert`/`key` at the files and restart px
after renewal. A built-in ACME client (`cxrb acme`) is not written yet.

## Access control

Every API call needs a bearer token (`cxrb token NAME ROLE`); handoff and view links carry their own 128-bit one-time token in
the path. Nothing secret goes into a URL query. Keep the gateway's SOCKS credentials and the hub tokens out of git.
