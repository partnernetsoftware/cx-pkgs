# TLS test fixtures

Certificates and keys that the TLS suites serve through the in-tree peer. Suites no longer
create them with `openssl` at test time (R1).

- Each directory is one set. `MANIFEST.tsv` lists every file in it as
  `file sha256 purpose not_before not_after`. The validity columns hold the certificate's DER
  time text; for a key they are `-`.
- Every certificate is valid from 2026-01-01 to 2126-01-01 (UTC).
- Keys are named `*-TEST-ONLY.key` and start with a TEST-ONLY header line. They are public.
  Never use them to protect anything.
- Rebuild a set with `cx -run tools/gen-tls-fixtures.cx -- --write <set>` (identity, explicit-ca). This is a
  development-time tool that needs `openssl`; CI never runs it. Commit the whole set,
  `MANIFEST.tsv` included.
- `tools/check-tls-fixtures.cx` (a static gate) refuses each of the following:
  - a file that differs from its row, or a file that is not listed;
  - a certificate with less than one year of validity left;
  - a key without the TEST-ONLY name or header;
  - any reference to `fixtures/tls/` from code that is not a test;
  - a `pkgs/http` product file that uses a `proxy.*` module.

Sets:

| Set | For |
|---|---|
| `identity` | `pkgs/http/fixtures/replay-https-identity.cx`, `pkgs/http/check-tlsconn-alpn.cx` (cn-ip.pem), `pkgs/http/check-https.cx` (dns.pem, wrong-dns.pem) |
| `explicit-ca` | `pkgs/http/fixtures/replay-https-explicit-ca.cx` (ca.pem, leaf.pem, other.pem, the RSA size-boundary certificates) |
