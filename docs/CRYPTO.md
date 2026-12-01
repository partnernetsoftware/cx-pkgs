# crypto.* -- provenance and why it lives here

These fifteen packages are the TLS/X.509 stack that `http.tlsconn` and `http.x509chain` stand on:
`bn`, `ct`, `sha256`, `b64`, `der`, `aes`, `gcm`, `chacha20poly1305`, `hkdf`, `x25519`, `p256`,
`rsa`, `x509`, `record`, `tls13`.

They were moved here from `unisacc` `ext/crypto`, byte-identical except for two mechanical edits:
the pragma spelling (`#pragma unisa` -> `#pragma cx`) and `sec.` for the section sign in comments.
The reason is the tier rule in `unisacc` `docs/cx/ext-package-tiers.md`: `core` means "compiled
into `unisacc.com`", and these were not. Measured before the move:

    git grep -l '#pragma (cx|unisa) use crypto\.' -- seed src include cx kernel exec   -> 0 files
    nm -a unisacc.com | grep -c ' cs_tls13_client_recv$'                                 -> 0
    strings -a unisacc.com | grep -c 'TLS ServerHello rejected|certificate chain verification failed' -> 0

Only `tools/*` and `ujs/*` used them. `unisacc` keeps a tracked mirror at `ext/crypto` plus a row
in `build/ext-package-pins.tsv`, the same arrangement `argx`, `sqlite` and `tsvx` already use.

## Checks

Thirteen gates came with the code and run network-free from the repo root:

    cx pkgs/crypto/check-crypto-sha256.cx --     # and bn, b64, ct, der, aesgcm, gcm-side,
                                                 # chacha20poly1305, hkdf, x25519, p256, rsa,
                                                 # x509, tls13

`x509` and `tls13` read committed DER/record fixtures from `fixtures/x509/` and `fixtures/tls/`
(4.5 KB and 96 KB, formerly `unisacc` `tests/fixtures/`). A negative control was run: flipping one
SHA-256 IV constant makes `check-crypto-sha256` fail, restoring it makes the gate green again.

## Known gaps after the move

Two gaps are now *ours*, not core's, because the code they live in moved:

- `x509.cx` verifies only `sha256WithRSAEncryption` and P-256 `ecdsa-with-SHA256`; P-384, P-521,
  SHA-1 and RSA-PSS all return `-ENOSYS` even though `rsa.cx` already ships
  `cs_rsa_verify_pss_sha256` with no caller. Real chains (Cloudflare/SSL.com, GitHub) hit the
  P-384 case immediately, which is why `http.x509chain` returns `HC_ETLS_UNSUPPORTED` today.
- `tls13.cx` answers a HelloRetryRequest with x25519 only (`:633`), so a server that asks for
  secp256r1 in the HRR ends the handshake at `-ENOSYS`. That is what blocks `mail.smtp` against
  smtp.qq.com.

Both are scheduled here; `http.x509chain`'s `check-x509chain.cx` pins the current mapping and will
fail on purpose when P-384 lands, forcing a deliberate update.
