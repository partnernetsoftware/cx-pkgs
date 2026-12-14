# `cxvault`

`cxvault` encrypts and decrypts files in the age v1 format
(<https://age-encryption.org/v1>, C2SP age specification), written in pure `cx` on
`pkgs/crypto`. Milestone 1 supports X25519 recipients and identities only.

```
cx apps/cxvault/cxvault.cx -o cxvault
./cxvault keygen [-o FILE]
./cxvault [-e] -r RECIPIENT [-r ...] [-R FILE ...] [-a] [-o OUT] [IN]
./cxvault -d -i IDENTITY [-i ...] [-o OUT] [IN]
```

`IN` and `OUT` default to stdin and stdout; `-` names them explicitly.

## Commands

| Command | Behavior |
| --- | --- |
| `keygen` | Prints `# created: <UTC time>`, `# public key: age1...` and `AGE-SECRET-KEY-1...`. With `-o FILE` the file is created with mode `0600` and never overwritten (exit 2 if it exists); the public key is also printed on stderr |
| encrypt (`-e`, default) | One `X25519` stanza per recipient. `-r` takes an `age1...` recipient; `-R FILE` reads one recipient per line. `-a` writes the armored form |
| decrypt (`-d`) | `-i FILE` reads identities, one `AGE-SECRET-KEY-1...` per line; every identity is tried against every `X25519` stanza. Armored input is detected |

Recipient and identity files skip empty lines and lines starting with `#`.

## Format

| Part | Behavior |
| --- | --- |
| Header | `age-encryption.org/v1`, stanzas `-> TYPE ARGS...` with unpadded base64 bodies in 64-column lines, `--- MAC`; the MAC is HMAC-SHA-256 under HKDF-SHA-256(file key, info `header`) over the header up to `---` |
| X25519 stanza | `-> X25519 <ephemeral share>`; wrap key HKDF-SHA-256(shared secret, salt share and recipient, info `age-encryption.org/v1/X25519`); body ChaCha20-Poly1305 of the 16-byte file key |
| Payload | 16-byte nonce, payload key HKDF-SHA-256(file key, salt nonce, info `payload`), STREAM of 64 KiB ChaCha20-Poly1305 chunks with an 11-byte counter and a final flag |
| Armor | `-----BEGIN AGE ENCRYPTED FILE-----`, padded base64 in 64-column lines, `-----END AGE ENCRYPTED FILE-----`; on input, surrounding whitespace and CRLF line ends are accepted |

## Security behavior

- The file key, the ephemeral keys and the payload nonce come from the system random
  source (`getrandom`); where it is not available `cxvault` exits 2 instead of
  encrypting.
- Decryption refuses: no matching identity, a header MAC mismatch, a malformed header
  (CR in a header line, empty or non-printable stanza arguments, body lines over 64
  columns, padding or non-canonical base64), an `X25519` stanza without exactly one
  argument or with a share or body of the wrong size, a low-order share (all-zero shared
  secret), a payload chunk that fails authentication (tampering, reordering, truncation,
  appended bytes, a wrong final flag), an empty final chunk after other chunks, and
  malformed armor (a short line before the last one, bad characters, text after the END
  line, a missing END line).
- Unknown stanza types are skipped when well-formed.
- Encryption refuses a low-order recipient.
- MACs and tags are compared in constant time; keys are wiped after use.
- With `-o`, output goes to `.cxvault-<random>.tmp` next to `OUT` (mode `0600`) and is
  renamed over `OUT` only on success; on a failure or `SIGINT`/`SIGTERM` the temporary file
  is removed and an existing `OUT` is left untouched. Output to stdout cannot be taken back:
  a decryption that fails late has already written the chunks before the failing one.
- Binary output is not written to a terminal; use `-a` or `-o`.
- Memory is bounded (two 64 KiB chunks and a header of at most 1 MiB) whatever the file
  size.

## Exit codes

| Code | Meaning |
| --- | --- |
| 0 | Success |
| 1 | Encryption or decryption failed (the reason is printed on stderr) |
| 2 | Usage error or refusal: bad arguments, invalid recipient or identity, `keygen` target exists, no secure random source |

## Limits

- Only `X25519` recipients; no passphrase (`scrypt`), SSH or plugin recipients.
- Headers over 1 MiB and more than 4096 recipients or identities are refused.

## Verification

```
cx apps/cxvault/tests/check-cxvault.cx --
```

The check builds `cxvault` with `$CX_DRIVER` (default `cx`) and compares it against an
independent age v1 encoder and decoder written in the test on `pkgs/crypto`: files from
`cxvault` decrypt there and files from there decrypt in `cxvault`. It also covers keygen,
round trips at 0, 1, 64 KiB minus one, 64 KiB, 64 KiB plus one, 128 KiB, 1 MiB and 1 MiB plus
one bytes, armor, several recipients, stdin and stdout, and every refusal listed above.
