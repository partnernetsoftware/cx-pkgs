# `cxvault`

`cxvault` encrypts and decrypts files in the age v1 format, implemented from the C2SP age v1
specification (<https://age-encryption.org/v1>) in pure `cx` on `pkgs/crypto`. It supports
X25519 recipients and identities and passphrases (scrypt). Against the official age test
vectors (C2SP CCTV, 147 vectors), 128 pass and 19 are skipped because they need hybrid
ML-KEM-768 + X25519 recipients, which `cxvault` does not implement (see Verification).

```
cx apps/cxvault/cxvault.cx -o cxvault
./cxvault keygen [-o FILE]
./cxvault [-e] -r RECIPIENT [-r ...] [-R FILE ...] [-a] [-o OUT] [IN]
./cxvault [-e] -p --passphrase-fd N [--work-factor W] [-a] [-o OUT] [IN]
./cxvault -d -i IDENTITY [-i ...] [-o OUT] [IN]
./cxvault -d -p --passphrase-fd N [--max-work-factor W] [-o OUT] [IN]
```

`IN` and `OUT` default to stdin and stdout; `-` names them explicitly.

## Commands

| Command | Behavior |
| --- | --- |
| `keygen` | Prints `# created: <UTC time>`, `# public key: age1...` and `AGE-SECRET-KEY-1...`. With `-o FILE` the file is created with mode `0600` and never overwritten (exit 2 if it exists); the public key is also printed on stderr |
| encrypt (`-e`, default) | One `X25519` stanza per recipient. `-r` takes an `age1...` recipient; `-R FILE` reads one recipient per line. `-a` writes the armored form |
| encrypt with `-p` | One `scrypt` stanza and nothing else; `-p` cannot be combined with `-r` or `-R`. `--work-factor W` sets log2 N (1..22, default 18) |
| decrypt (`-d -i`) | `-i FILE` reads identities, one `AGE-SECRET-KEY-1...` per line; every identity is tried against every `X25519` stanza. Armored input is detected |
| decrypt (`-d -p`) | For a passphrase-encrypted file. The work factor in the file must not exceed `--max-work-factor W` (1..22, default 18) |

Recipient and identity files skip empty lines and lines starting with `#`.

## Passphrases

- Without `--passphrase-fd`, `-p` uses `/dev/tty` on Unix and requires console stdin on Windows. It disables terminal echo,
  prompts for the passphrase (and confirms it when encrypting), and restores echo before
  continuing. If no terminal is available, `cxvault` exits 2 and suggests `--passphrase-fd N`.
- With `--passphrase-fd N`, the passphrase is read as one line from descriptor `N` (up to the
  first LF; a CR before it is dropped), for example `cxvault -p --passphrase-fd 3 ... 3<FILE`.
  No environment variable is read.
- Empty passphrases and passphrases over 4096 bytes are refused (exit 2).
- `--passphrase-fd 0` is refused when the input also comes from stdin.
- The work factor of a file is checked before scrypt runs, so a hostile file cannot make
  `cxvault` allocate more than `--max-work-factor` allows (256 MiB at the default 18,
  4 GiB at 22).

## Format

| Part | Behavior |
| --- | --- |
| Header | `age-encryption.org/v1`, stanzas `-> TYPE ARGS...` with unpadded base64 bodies in 64-column lines, `--- MAC`; the MAC is HMAC-SHA-256 under HKDF-SHA-256(file key, info `header`) over the header up to `---` |
| X25519 stanza | `-> X25519 <ephemeral share>`; wrap key HKDF-SHA-256(shared secret, salt share and recipient, info `age-encryption.org/v1/X25519`); body ChaCha20-Poly1305 of the 16-byte file key |
| scrypt stanza | `-> scrypt <16-byte salt> <work factor>`; wrap key scrypt(passphrase, `age-encryption.org/v1/scrypt` and salt, N = 2^work factor, r 8, p 1); body ChaCha20-Poly1305 of the file key. It must be the only stanza in the header |
| Payload | 16-byte nonce, payload key HKDF-SHA-256(file key, salt nonce, info `payload`), STREAM of 64 KiB ChaCha20-Poly1305 chunks with an 11-byte counter and a final flag |
| Armor | `-----BEGIN AGE ENCRYPTED FILE-----`, padded base64 in 64-column lines, `-----END AGE ENCRYPTED FILE-----`; on input, surrounding whitespace, CRLF line ends and an END line without a final line end are accepted. Input that starts with five dashes (after whitespace) is read as armor, and a file that is not binary age but holds a BEGIN line further on is refused as malformed armor (text before the armor) |

## Security behavior

- The file key, the ephemeral keys, the scrypt salt and the payload nonce come from the
  system random source (`getrandom`); where it is not available `cxvault` exits 2 instead
  of encrypting.
- Decryption refuses: no matching identity, an incorrect passphrase, a header MAC mismatch,
  a malformed header (CR in a header line, empty or non-printable stanza arguments, body
  lines over 64 columns, padding or non-canonical base64), an `X25519` stanza without exactly
  one argument or with a share or body of the wrong size, a low-order share (all-zero shared
  secret), an `scrypt` stanza without exactly a 16-byte salt and a decimal work factor without
  leading zeros, an `scrypt` stanza next to any other stanza, a work factor over the limit,
  a payload chunk that fails authentication (tampering, reordering, truncation, appended
  bytes, a wrong final flag), an empty final chunk after other chunks, and malformed armor
  (a short line before the last one, bad characters, text after the END line, a missing END
  line).
- Unknown stanza types are skipped when well-formed.
- Encryption refuses a low-order recipient.
- MACs and tags are compared in constant time; keys and passphrases are wiped after use.
- With `-o`, output goes to `.cxvault-<random>.tmp` next to `OUT` (mode `0600`) and is
  renamed over `OUT` only on success; on a failure or `SIGINT`/`SIGTERM` the temporary file
  is removed and an existing `OUT` is left untouched.
- Output to stdout cannot be taken back: a decryption that fails late has already written
  the chunks before the failing one. Every chunk that authenticates is written before the
  next one is read, as in the age reference implementation. So a stream cut after a full
  chunk, a final chunk followed by more data, and a second final chunk all release their
  authentic prefix and then fail.
- Binary output is not written to a terminal; use `-a` or `-o`.
- Memory is bounded (two 64 KiB chunks and a header of at most 1 MiB, plus the scrypt work
  memory) whatever the file size.

## Exit codes

| Code | Meaning |
| --- | --- |
| 0 | Success |
| 1 | Encryption or decryption failed (the reason is printed on stderr) |
| 2 | Usage error or refusal: bad arguments, invalid recipient or identity, `keygen` target exists, no secure random source, `-p` without `--passphrase-fd`, an empty or over-long passphrase, `-i` for a passphrase-encrypted file or `-p` for any other |

## Limits

- No SSH or plugin recipients.
- Headers over 1 MiB and more than 4096 recipients or identities are refused.
- Passphrases cannot be typed at the terminal yet: that needs a std call that turns terminal
  echo off and links on every target (`sys.tty` does not link on lnx/x86_64 with cx 0.5.127).
  Until then use `--passphrase-fd`.
- scrypt is pure `cx`: work factor 18 (the encryption default) takes about 10 s on an x86_64
  desktop, where Go age takes about 1 s.

## Verification

```
cx apps/cxvault/tests/check-cxvault.cx --
cx apps/cxvault/tests/check-cxvault-pass.cx --
cx apps/cxvault/tests/check-cxvault-cctv.cx --
cx pkgs/crypto/check-scrypt.cx --
```

### Official test vectors

```
cx apps/cxvault/tests/check-cxvault-cctv.cx --
```

The age test vectors of C2SP CCTV are kept in `tests/cctv/`: 147 vectors from upstream commit
b88c4b20. Each is stored in base64 and checked against the upstream size and SHA-256 in
`tests/cctv/manifest.tsv`; the source and license are in `tests/cctv/SOURCE.md`. Only the
decryption direction is tested.

- **Expected outcomes:**
  - A `success` vector must decrypt with exit 0, and the SHA-256 of its plaintext must equal
    the vector's `payload`.
  - Every other vector must fail with exit 1 and a message of the expected class: header,
    armor, no match, header MAC or payload failure.
  - For payload failures, the plaintext released before the failure must also match
    `payload`.
- **How keys are given:**
  - Identities are passed with `-i`.
  - Each passphrase is given on descriptor 3 (`-p --passphrase-fd 3 --max-work-factor 22`),
    so no terminal is needed.
- **Armored vectors that succeed:** they are also decoded and re-encoded by an armor codec in
  the check. The canonical re-encoding must decode to the same bytes, and `cxvault` must
  decrypt both the de-armored and the re-encoded file to the same payload.

| Result | Vectors |
| --- | --- |
| Pass | 128 |
| Skipped: hybrid ML-KEM-768 + X25519 recipients (`AGE-SECRET-KEY-PQ-1...`) are not implemented | 19 (`hybrid*`, `armor_hybrid`) |
| Fail | 0 |

- **The skip list:** skipped vectors are listed one by one in `tests/cctv/skip.tsv`, and no
  other vector can be skipped.
  - A listed vector must still be refused because of its identity type, so an entry fails as
    stale once the feature exists.
  - The directory must hold exactly 147 vectors.
- **Aliases between cxvault's errors and the test suite's classes** (allowed by the
  test-suite README where an API cannot tell cases apart):
  - A scrypt work factor over `--max-work-factor` is refused while the header is read; it
    counts as a header failure.
  - `-p` on a file without an scrypt stanza is a usage refusal (exit 2); the passphrase
    unwraps no stanza, so it counts as no match.

### Specification-level checks

The checks build `cxvault` with `$CX_DRIVER` (default `cx`) and compare it with a
spec-level age v1 encoder and decoder written in the tests. Both sides use `pkgs/crypto`,
so this shows consistency with the specification text. They cover
keygen; round trips at 0, 1, 64 KiB minus one, 64 KiB, 64 KiB plus one, 128 KiB, 1 MiB and
1 MiB plus one bytes; armor; several recipients; stdin and stdout; passphrases on a
descriptor; and every refusal listed above. `check-scrypt` runs the RFC 7914 vectors (the
N = 2^20 vector with `-- --full`).
