# mail.smtp — status and the two core gaps it exposed

`pkgs/mail/smtp.cx` is an SMTP submission client (RFC 5321, AUTH LOGIN) sitting on
`http.tlsconn` for TLS 1.3, `http.x509chain` for a fail-closed trust check, and `sysx.net` for
TCP. It is transport-only: message construction, credentials and rate limits stay in the
consuming repo.

    cx pkgs/mail/check-smtp.cx --         # 20 assertions, network-free
    cx tools/verify-index.cx --           # index row + sha256

Offline check covers reply parsing (single/multiline/partial/malformed), CRLF normalisation and
dot-stuffing, AUTH LOGIN base64 tokens, and argument rejection. Delivery itself needs a server
and credentials, so it is verified by the consumer, not by the gate.

## Verified end to end

The package compiles and links from a consumer (`moltbaby`, row `R mail p/pkgs/mail`), opens
TCP, reads the greeting, sends EHLO, and parses the multiline reply of smtp.qq.com:587.

## Gap 1: HelloRetryRequest selects P-256, the client only retries x25519

`HC_TLS_DEBUG=1` now dumps the first handshake record and the core return code:

    [hc_tls] handshake record rlen=61 msg_type=2 bytes=020000340303cf21ad74e59a6111be1d8c02...339c00130300000c002b00020304003300020017
    [hc_tls] cs_tls13_client_recv returned -38 (framed=56)
    smtp open failed rc=-16: TLS ServerHello rejected

Decoding those bytes: the 32-byte random starts with `cf21ad74e59a6111be1d8c02...`, the RFC 8446
HelloRetryRequest magic value, so this is **not** a ServerHello at all -- it is an HRR. It selects
cipher 0x1303 (ChaCha20-Poly1305, offered) and `supported_versions` 0x0304, and its `key_share`
extension carries `selected_group = 0x0017`, i.e. **secp256r1**.

`ext/crypto/tls13.cx:633` answers an HRR with `if (sh.ks_group != 0x001d) return -ENOSYS`
(0x001d = x25519), so the retry only knows x25519 and the handshake dies with -ENOSYS. Same on
465, because the server applies the same group preference. openssl succeeds because it will
retry with whatever group the server names.

Two ways out, both core: (a) send key shares for x25519 **and** secp256r1 in the first
ClientHello (no HRR needed), or (b) implement the P-256 ECDH retry path.

## Gap 2: x509 verifies only two signature algorithms

`crypto/x509.cx` implements `sha256WithRSAEncryption` and `ecdsa-with-SHA256` on P-256 only; every
other algorithm returns -ENOSYS (`x509.cx:274` key_unsupported, `:291` blanket refusal). Real
chains hit that immediately. Measured on the example.com chain (leaf -> Cloudflare TLS Issuing
ECC CA 3 -> SSL.com TLS Transit ECC CA R2 -> SSL.com TLS ECC Root CA 2022):

    c1 parse rc=0  c2 parse rc=0  c3 parse rc=0  c4 parse rc=0
    dns(leaf) = 1            issuer/subject leaf->c2 = 1
    sig leaf<-c2  rc=0        (ecdsa-with-SHA256, P-256)
    sig c2<-c3    rc=-38      (ecdsa-with-SHA384, P-384)
    sig c3<-c4    rc=-38      (ecdsa-with-SHA384, P-384)

So `https://example.com`, `https://api.github.com` and `https://www.cloudflare.com` all fail
chain verification while the bundle loads 146 roots. `crypto/rsa.cx` already ships
`cs_rsa_verify_pss_sha256`, but `x509.cx` never dispatches RSA-PSS to it, so PSS chains fail the
same way. This is a capability gap, not a bad chain -- which is why `hc_verify_chain` now returns
`HC_ETLS_UNSUPPORTED` (-22) instead of `HC_ETLS_CHAIN` when a link is unverifiable.

## Consequence

Both gaps live in core (`unisacc` `ext/crypto`), not in this repo. What this repo changed: a
named `HC_ETLS_UNSUPPORTED` refusal so operators can tell a capability gap from a forgery, an
offline `check-x509chain.cx` that pins the mapping against a real captured chain, and an
`HC_TLS_DEBUG` dump in `tlsconn` that prints the first handshake record plus the core return code.

Consumers keep a working transport while these gaps are open (`moltbaby/tools/smtp-send-curl.cx`)
and switch to `mail.smtp` when a handshake completes. The package stays in the index because its
protocol half is checked and correct; the TLS half is blocked upstream in core, not here.
