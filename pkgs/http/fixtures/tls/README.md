# TLS test fixtures

Certificates and keys that the TLS suites serve through the in-tree peer. Suites no longer
create them with `openssl` at test time (R1).

- Each directory is one set. `MANIFEST.tsv` lists every file in it as
  `file sha256 purpose not_before not_after`. The validity columns hold the certificate's DER
  time text; for a key or a stored signature (`*.sig`) they are `-`.
- Every certificate is valid from 2026-01-01 to 2126-01-01 (UTC), except a certificate that a
  suite needs expired: its purpose starts with `EXPIRED ` and it was valid 2000-01-01 to
  2001-01-01; and the three certificates of `budget` signed with the key of the 1789-bit exponent
  (high.pem, high-leaf.pem, pss-leaf.pem) and every certificate of `cv` (made by openssl x509 -req
  and req -x509 like the suite did): valid 100 years from the day they were made.
- Keys are named `*-TEST-ONLY.key` and start with a TEST-ONLY header line. They are public.
  Never use them to protect anything.
- Rebuild a set with `cx -run tools/gen-tls-fixtures.cx -- --write <set>` (identity, explicit-ca, purpose, nc, budget, deadline, cv, tls12). This is a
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
| `budget` | `pkgs/http/fixtures/replay-https-validation-budget.cx` (verification work: anchor scans, signatures, name constraints against 620 SANs, RSA exponent width), `pkgs/proxy/check-pemkey.cx` (leaf.pem over 4096 DER bytes) |
| `cv` | `pkgs/http/fixtures/replay-https-certificate-verify-budget.cx` (RSA 4096 leaves at and over the CertificateVerify work limit with stored RSA-PSS and PKCS#1 signatures of the fixed CertificateVerify input; a P-256 leaf for the live peer) |
| `tls12` | `pkgs/http/check-https-tls12.cx` and its peer `pkgs/http/fixtures/tls12-peer.cx` (a P-256 root; a P-256 and an RSA 2048 leaf for localhost and 127.0.0.1 under it, with their keys) |
| `deadline` | `pkgs/http/fixtures/replay-https-handshake-deadline.cx`, `pkgs/http/fixtures/replay-https-stream-deadline.cx`, `pkgs/http/check-httpc-h2.cx`, `pkgs/http/check-httpc-pool.cx`, `pkgs/http/fixtures/replay-https-record-deadline.cx` (a self-signed leaf for 127.0.0.1, ::1 and fixture.invalid, trusted directly; an unrelated root) |
