# TLS test fixtures

Certificates and keys that the TLS suites serve through the in-tree peer. Suites no longer
create them with `openssl` at test time (R1).

- Each directory is one set. `MANIFEST.tsv` lists every file in it as
  `file sha256 purpose not_before not_after`. The validity columns hold the certificate's DER
  time text; for a key they are `-`.
- Every certificate is valid from 2026-01-01 to 2126-01-01 (UTC), except a certificate that a
  suite needs expired: its purpose starts with `EXPIRED ` and it was valid 2000-01-01 to
  2001-01-01.
- Keys are named `*-TEST-ONLY.key` and start with a TEST-ONLY header line. They are public.
  Never use them to protect anything.
- Rebuild a set with `cx -run tools/gen-tls-fixtures.cx -- --write <set>` (identity, explicit-ca, purpose, nc). This is a
  development-time tool that needs `openssl`; CI never runs it. Commit the whole set,
  `MANIFEST.tsv` included.
- `tools/check-tls-fixtures.cx` (a static gate) refuses each of the following:
  - a file that differs from its row, or a file that is not listed;
  - a certificate with less than one year of validity left, unless its purpose starts with
    `EXPIRED ` and it has already expired (a marked certificate that is still valid is refused);
  - an `EXPIRED ` certificate that no negative case uses: some test file must name its set
    (`fixtures/tls/<set>`) and have a line with the quoted file name and `HC_ETLS_EXPIRED`;
  - a key without the TEST-ONLY name or header;
  - any reference to `fixtures/tls/` from code that is not a test;
  - a `pkgs/http` product file that uses a `proxy.*` module.

Sets:

| Set | For |
|---|---|
| `identity` | `pkgs/http/fixtures/replay-https-identity.cx`, `pkgs/http/check-tlsconn-alpn.cx` (cn-ip.pem), `pkgs/http/check-https.cx` (dns.pem, wrong-dns.pem) |
| `explicit-ca` | `pkgs/http/fixtures/replay-https-explicit-ca.cx` (ca.pem, leaf.pem, other.pem, the RSA size-boundary certificates) |
| `purpose` | `pkgs/http/fixtures/replay-https-purpose.cx` (key usage, extended key usage, unknown extensions, expired leaf and anchor, path lengths) |
| `nc` | `pkgs/http/fixtures/replay-https-name-constraints.cx` (nameConstraints policies of the root, malformed policies, constrained intermediates, the leaves they apply to) |
