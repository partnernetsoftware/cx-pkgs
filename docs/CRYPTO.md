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

## What the move immediately fixed

Both gaps that had been blocking work were in these packages, so closing them stopped being a core
change:

- **HelloRetryRequest**: `tls13.cx` used to answer an HRR with x25519 only. It now carries the
  group the server names, and `secp256r1` (0x0017) is implemented end to end: ephemeral key
  generation, SEC1 encoding of the key share, and ECDH for the handshake secret. `p256.cx` gained
  `cs_p256_point_xy` because a key share needs Y as well as X.
- **Certificate signatures**: `x509.cx` verifies `sha384WithRSAEncryption` and
  `sha512WithRSAEncryption` in addition to SHA-256, on top of a new `sha512.cx` (SHA-512 and
  SHA-384, FIPS 180-4 vectors in `check-crypto-sha512.cx`). `rsa.cx` grew the SHA-384/SHA-512
  DigestInfo prefixes. `bn.cx` moved from 72 to 132 limbs: real chains carry RSA-4096
  intermediates (DigiCert's G5 CAs), a 4096-bit modulus is 128 limbs and CIOS needs n + 2.

Measured result: an SMTP submission to smtp.qq.com:587 completes the TLS 1.3 handshake, verifies
the 3-certificate chain against the system bundle (146 roots) and delivers the message. The same
message through the old path failed at `-16` (HRR) and then `-22` (signature algorithm).

## TLS 1.2 fallback (`tls12`, written here)

`tls12.cx` is not from `unisacc`: it is the TLS 1.2 client that `http.tlsconn` falls back to when a
server answers our TLS 1.3 ClientHello with a 1.2 ServerHello (banks and older sites). The hello is
`tls13.cx`'s (`cs_tls13_client_start_fallback`): TLS 1.3 first in `supported_versions` and in the
suites, then ECDHE-ECDSA/ECDHE-RSA with AES-128/256-GCM, extended master secret, an empty
renegotiation_info, and only the groups (x25519, secp256r1) and signature algorithms both versions
can complete. The ServerKeyExchange key exchange uses the constant-time `p256ct` for secp256r1.
A 1.2 ServerHello carrying the RFC 8446 downgrade sentinel, or one after a HelloRetryRequest, is
refused. The 1.2 path is narrow on purpose:
- no resumption: the session id is empty, no ticket is offered, and an unsolicited session_ticket is refused;
- no renegotiation: any handshake message after Finished is `CS_TLS12_ERR_RENEGOTIATION`, `HC_ETLS_RENEG` in httpc;
- EMS is offered and preferred, but not required;
- ServerKeyExchange signatures must use SHA-256 or better (no SHA-1, MD5 or SHA-224);
- the server's share must be a P-256 point on the curve, and an x25519 share whose secret is all zero is refused;
- only the four ECDHE AES-GCM suites are accepted (no CBC, static RSA, 3DES, RC4 or ChaCha20).

Tests: `check-crypto-tls12.cx` (PRF vectors, GCM records, the hello, the ServerHello rules and the
rules above) and `pkgs/http/check-https-tls12.cx` (live, against the in-tree 1.2-only peer).
`pkgs/http/interop/check-tls-interop-openssl.cx` checks interop against openssl `s_server -tls1_2`.

## Still open

- **ECDSA P-384 / P-521**: there is no P-384 field implementation, so chains whose intermediates
  are P-384 (Cloudflare, SSL.com) still return `HC_ETLS_UNSUPPORTED`. `http.x509chain`'s
  `check-x509chain.cx` pins exactly that mapping and will fail on purpose when P-384 lands.
- **RSA-PSS dispatch**: `rsa.cx` has `cs_rsa_verify_pss_sha256`, but `x509.cx` still does not
  dispatch `id-RSASSA-PSS` (its parameters need parsing). Chains signed with PSS report
  `HC_ETLS_UNSUPPORTED`.
- **ECDH is not constant time**: `crypto.p256`'s ladder exists for signature verification, where
  the scalar is public. The new secp256r1 key exchange reuses it, so the ephemeral scalar leaks
  through timing in a shared-host threat model. A constant-time ladder (or an X25519-only policy
  with P-256 accepted only as a fallback) is the follow-up. X25519 remains the constant-time path.

## CPU instructions and timing

`sha256`, `aes`, `gcm` and `crc32` use CPU instructions where the running CPU has them (x86_64 today:
SHA, AES and carry-less multiply), through the instruction units described in
`docs/INSTRUCTION-UNITS.md`. The portable code stays the definition and runs everywhere else.

- `cs_aes_hw()` and `cs_gcm_hw()` return 1 when the instructions carry the work. Those paths take the
  same time for every key and message.
- The portable AES is table-based and the portable GHASH branches on data: neither is constant time.
  Code that handles long-lived keys on machines it does not control should check the indicator.
- `CX_CPU_FEAT=0` in the environment switches every instruction path off for a whole program (a
  hexadecimal mask of `cpu.feat` bits keeps only the bits named). `pkgs/crypto/check-hw-env.cx` runs
  with and without it and compares the outputs byte for byte.
