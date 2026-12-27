# http

HTTP/1.1, HTTP/2 and TLS client modules (`http.httpc`, `http.tlsconn`, `http.h2client`, ...).

TLS is 1.3 first, with a TLS 1.2 fallback (http.tlsconn 0.3.0, crypto.tls12): one ClientHello offers
1.3 and, after it, ECDHE-ECDSA and ECDHE-RSA with AES-128/256-GCM, extended master secret and SNI. A
server that speaks 1.3 always negotiates 1.3; only a server that answers with a TLS 1.2 ServerHello
gets 1.2, with the same certificate chain verification. A 1.2 ServerHello carrying the RFC 8446
downgrade sentinel is refused, so a 1.3 server cannot be talked down. There is no switch that forces
1.2. `hc_tls_version` reports what was negotiated.
The API reference is published at openc99.com/docs (`cx tools/gen-api-docs.cx -- --write` writes
it locally to `docs/api/pkgs/http.md`).

## Known issues, fixed

**A response head at the limit was refused or accepted by chance.** Fixed in http.httpc 0.11.3.
A head whose empty line starts at `max_hdr`, or up to two bytes before it, was `HC_ETOO_LARGE` when the
network cut it inside that empty line and accepted when it arrived whole. It is now accepted either
way; a head whose empty line starts after `max_hdr` is still refused either way.

**A response body was delimited by the wrong rule.** Fixed in http.httpc 0.11.2 and http.h2client
0.1.1; earlier versions are affected.

- Any `Transfer-Encoding` that contained the word `chunked` was decoded as chunked, also
  `chunked, gzip` and `xchunked`. Now the last coding must be `chunked`; anything else is `HC_EPROTO`.
- `Content-Length : 5` and `Transfer-Encoding : chunked` (space before the colon) were ignored, so the
  body ran to the end of the connection. The space no longer hides the field.
- An HTTP/2 response shorter than its `content-length` and ended by trailers was reported complete. It
  is now `HC_EH2PROTO`, as it already was when a DATA frame ended the stream.

**A transfer that crossed a deadline dropped the bytes it had moved.** Fixed in http.httpc 0.11.1
and http.tlsconn 0.2.2. Affected: http.httpc 0.6.0 to 0.11.0 (the budgeted entries such as
`hc_stream_until`) and http.tlsconn 0.1.3 to 0.2.1 (`hc_tls_read_until`, `hc_tls_write_until`).
When a send or receive moved bytes and a deadline (total, header or idle) passed while it ran,
the call returned the timeout code instead of the byte count:

- Request body bytes already on the wire were never reported to `on_wire`, so a caller resuming
  from the reported count would send them again.
- Response body bytes already received were dropped before `on_wire` and `on_data`.
- Over TLS, a record's plaintext already read was dropped, and a write whose last record had gone
  out returned the timeout.

Now the bytes are returned and reported first, and the next transfer reports the timeout. A
deadline that a caller's callback itself runs past still ends the request at once.

**A TLS record whose last bytes arrived as the deadline passed was dropped.** Fixed in
http.tlsconn 0.2.3. Affected: http.tlsconn 0.1.3 to 0.2.2 (`hc_tls_read_until`; the 0.2.2 fix
above left this path). The receive that completed a record was followed by a deadline check
that returned the timeout, so the whole record, read off the wire, was lost. Now a completed
record is opened and returned, and the next read reports the timeout; a record still incomplete
at the deadline ends the read as before.
