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

## Gap 1: TLS handshake against smtp.qq.com fails inside crypto.tls13

    # consumer, STARTTLS on 587
    cx tools/smtp-send-cx.cx -- <key> <to> <msg.eml>
    smtp open failed rc=-16: TLS ServerHello rejected          # HC_ETLS

    # same host, same port, forced to the suite this client advertises
    openssl s_client -connect smtp.qq.com:465 -ciphersuites TLS_AES_128_GCM_SHA256
    New, TLSv1.3, Cipher is TLS_AES_128_GCM_SHA256             # server is fine

Implicit TLS (465) fails the same way, and the failure is before any certificate evaluation:
`hc_tls_handshake` reads a record of type 22 and `cs_tls13_client_recv` returns non-zero. The
client offers only 0x1301 and 0x1303 (`crypto/tls13.cx:259`), and `cs_tls13_keylen` returns
-ENOSYS for 0x1302 (SHA-384 schedule not implemented, `crypto/tls13.cx:175`). The ServerHello of
this server is therefore rejected rather than negotiated. Needs: a real ServerHello trace to
confirm which parameter is refused (suite, HRR path, or session_id echo).

## Gap 2: x509chain rejects every real chain tried

    # consumer, http.httpc (same tlsconn + x509chain stack)
    https://example.com/        rc=-21  TLS certificate chain verification failed
    https://api.github.com/     rc=-21  TLS certificate chain verification failed
    https://www.cloudflare.com/ rc=-21  TLS certificate chain verification failed

The bundle itself loads: `hc_trust_load_file("/etc/ssl/certs/ca-certificates.crt")` returns 146
roots. So the failure is in chain building or signature verification, not in PEM parsing. Until
this is fixed no cx TLS client can talk to a public host, which also means the `http.httpc`
consumers in application repos (github, bybit, brave-search) cannot be relying on verification
today.

## Consequence

Consumers keep a working transport while these gaps are open (`moltbaby/tools/smtp-send-curl.cx`)
and switch to `mail.smtp` when a handshake completes. The package stays in the index because its
protocol half is checked and correct; the TLS half is blocked upstream in core, not here.
