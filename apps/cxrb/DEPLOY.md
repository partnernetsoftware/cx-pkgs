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
The tunnel entry must have credentials and TLS: an open BIND port lets anyone take a port on the gateway. Verified end to end
here with the TLS entry pinned by the leaf certificate's SHA-256: gateway `px -L 'socks5+tls://u:p@:9443?cert=c.pem&key=k.pem&bind=true'`,
hub side `-F 'socks5+tls://u:p@GATEWAY:9443?sni=NAME&pin=<64-hex sha256 of the leaf DER>'`.

## Certificates (built-in ACME client)

`cxrb-acme` (apps/cxrb/acme.cx, pure cx) gets and renews a certificate over ACME (RFC 8555, http-01) and writes what px reads:
```
cx apps/cxrb/acme.cx -o cxrb-acme       # or build it like the hub
cxrb-acme --domain browser.example.com --dir /etc/cxrb/tls --email you@example.com
# -> /etc/cxrb/tls/fullchain.pem  privkey.pem (P-256, PKCS#8, mode 600)  account.key.pem  issued
```
It answers the http-01 challenge itself on port 80 for the few seconds validation takes, so run it on the machine the domain
points at (the gateway), as root or with `CAP_NET_BIND_SERVICE`, with nothing else on port 80. `--directory URL` picks another CA
(use Let's Encrypt staging, `https://acme-staging-v02.api.letsencrypt.org/directory`, while trying it out); `--force` orders again;
without it nothing happens until 60 days after the last issue (`--renew-days`, default 30 days before the 90-day expiry).
Renewal: run it daily from cron or a systemd timer and restart px afterwards, for example `cxrb-acme ... && systemctl restart px-gateway`.

Tested against a local mock CA (JWS signatures, nonces, the http-01 fetch, the CSR and its signature are all verified there);
the sandbox this was written in cannot reach a real CA, so the first real run is yours: try staging first.
px reads PEM chains with an unencrypted PKCS#8 or SEC1 key of type P-256 or Ed25519 (no RSA), which is what `cxrb-acme` writes.

## Access control

Every API call needs a bearer token (`cxrb token NAME ROLE`); handoff and view links carry their own 128-bit one-time token in
the path. Nothing secret goes into a URL query. Keep the gateway's SOCKS credentials and the hub tokens out of git.
