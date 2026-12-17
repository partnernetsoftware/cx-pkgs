# http

HTTP/1.1, HTTP/2 and TLS 1.3 client modules (`http.httpc`, `http.tlsconn`, `http.h2client`, ...).
The API reference is generated in `docs/api/pkgs/http.md`.

## Known issues, fixed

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
