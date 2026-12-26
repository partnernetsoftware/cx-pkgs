# mail.smtp — status and the two core gaps it exposed

`pkgs/mail/smtp.cx` is an SMTP submission client (RFC 5321, AUTH LOGIN) sitting on
`http.tlsconn` for TLS 1.3, `http.x509chain` for a fail-closed trust check, and `sysx.net` for
TCP. It is transport-only: message construction, credentials and rate limits stay in the
consuming repo.

    cx pkgs/mail/check-smtp.cx --         # 29 assertions, network-free
    cx tools/verify-index.cx --           # index row + sha256

Offline check covers reply parsing (single/multiline/partial/malformed), CRLF normalisation and
dot-stuffing, AUTH LOGIN base64 tokens, argument rejection, and the refusal of addresses that would
write another command or add command parameters. Delivery itself needs a server and credentials, so
it is verified by the consumer, not by the gate.

## Verified end to end

Delivery works through pure cx: `moltbaby` `email.cx` (default transport `cx`) builds the message,
`tools/smtp-send-cx.cx` drives `mail.smtp`, and the handshake is TLS 1.3 with a verified chain.

    cx skills/email/email.cx -- <key> <to> "subject" "body"          # transport defaults to cx
    sent to <to> via smtp.qq.com:587 (cx smtp, starttls)

Getting there needed two fixes in `crypto.*` (both now in this repo, see `docs/CRYPTO.md`): the
HelloRetryRequest path learned `secp256r1`, and `x509`/`rsa` learned SHA-384 signatures on
RSA-4096 intermediates. A hand-built message without proper headers is still refused by the server
with `550`; that is the server's content policy, not a transport failure.

## Remaining limit

Hosts whose chain uses ECDSA P-384 (Cloudflare, SSL.com) still fail chain verification with
`HC_ETLS_UNSUPPORTED`, so `--transport curl` stays available as a fallback for those.
