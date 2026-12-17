# Windows system trust roots (sys.roots, crypt32)

| module | state |
|---|---|
| `sys.roots` on Windows | implemented |

Asked by 2:cc (cx-pkgs network items after the 0.5.136 static fix). Author 2:omp-cc2.

## Contract

`sy_sys_roots(fn, ud)` on Windows opens the current user's `ROOT` system store with
`CertOpenSystemStoreW(0, L"ROOT")` (the user store also shows the local machine's roots), walks it
with `CertEnumCertificatesInStore` and hands each X.509 certificate (`dwCertEncodingType` with
`X509_ASN_ENCODING`) to `fn` as DER, in enumeration order. It returns the number handed over, or:

- `-EINVAL` without a callback;
- `-ECANCELED` when `fn` returns non-zero (enumeration stops there; the context is freed);
- `-ENOSYS` when crypt32 or one of the four functions is missing;
- the store open error mapped from `GetLastError` (5 `-EACCES`, 8 and 14 `-ENOMEM`, 2 and 3
  `-ENOENT`, else `-EIO`).

`sy_sys_roots_bundle` stays 0 on Windows, so `hc_trust_load_system` takes the store path: every
root goes through `hcx_append_root`, the same trust-anchor form as a root from the Linux and macOS
PEM bundles (DER copy plus the parsed `cs_x509`). A root crypto.x509 cannot read stops the load
and leaves the trust store as it was (`HC_ETRUST_SYSTEM`), as a bad block does in a bundle.

The functions are found with `LoadLibraryA("crypt32.dll")` and `GetProcAddress` through
`sys.winbridge` (`sy_win_addr0`, `sy_win_addr1`, `sy_win_call4`), once per process.

## Known limits

- Windows installs third-party roots from its AuthRoot list only when a CryptoAPI chain build first
  needs them, so a root missing from `ROOT` is not seen even though Windows itself would trust it.
- The `Disallowed` store is not consulted; a root that is both in `ROOT` and `Disallowed` is
  loaded.

## Tests

- `std/sys/tests/check-sys-roots.cx` (both Windows cells): more than zero roots, each a DER
  SEQUENCE with a long-form length, the same count on a second read, `-ECANCELED` after exactly one
  call when the callback stops; other targets unchanged.
- `pkgs/http/check-trust-system.cx` (both Windows cells): `hc_trust_load_system` adds as many
  roots as the store has (every one parses), and a second load appends as many again. It replaces
  `windows-refused-store-unchanged` (facts/test-replacements.tsv).

Red first: the T commit carries the tests and fails on the Windows cells; F carries the reader.
