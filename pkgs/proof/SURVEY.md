# Size and overflow guards in std and pkgs: what fits the subset

`cx -run pkgs/proof/cfront-scan.cx -- FILE...` tries every function of each file against the subset of
`proof.cfront` and lists those it accepts. On 2026-12-24, over `std/`, `pkgs/` and `apps/` (about 3,500
functions, without tests and the SQLite amalgamation), 20 were accepted. Most are one-line predicates
(`byl_is_s_white`, `vl_domain_byte_ok`). The ones that are guards:

| function | file | state |
|---|---|---|
| `mg_fits` | std/mem/grow.cx | proved: safe and complete (`corpus/guard.pf`), 12 broken versions refused |
| `cm_range` | std/core/memory.cx | proved: safe and complete, 9 broken versions refused, among them `offset+count<=length` (wraps) |
| `mm_mul_fits` | std/mem/vec.cx | proved: safe and complete (guard of `mm_alloc_n`), 7 broken versions refused |
| `sya_ms_fits` | std/sys/aio.cx | proved: safe and complete (every timer deadline), 5 broken versions refused |
| `cs_scr_total` | pkgs/crypto/scrypt.cx | proved safe (no operation leaves the type once the guard passes), 5 broken versions refused |
| `cr_fits` | pkgs/workspace/cxrootwalk.cx | fits; `r >= 0` is about a negative `snprintf` result, which the model has no numbers for |
| `cr_cmp`, `cr_cmpu` | std/core/coregate.cx | fit; comparisons, nothing to prove about size |

## What does not fit, by what it needs

Guards that need `*` and `/` (so a product or quotient bound), the biggest group:
`mm_alloc_n` (std/mem/vec.cx, `count > MAX / size`), `cs_scrypt_mem` (pkgs/crypto/scrypt.cx, `n + p > (MAX - 2*blk) / blk`),
`sy_aio_timer` and the periodic re-arm (std/sys/aio.cx, `x > (MAX - when) / 1000`). Read by hand: each
is correct. Adding `*` and `/` to the model needs a division with a proof of its law; that is the next
extension that would bring most of these in.

Guards on struct fields and pointers (`m->tx_len + 12 + plen > PX_MUX_TX_CAP` in pkgs/proxy/mux.cx,
`ch->rx_len + dlen > PX_SSH_CHAN_BUF` in ssh.cx, `wlen - pos < clen + PX_SS_TAG_LEN` in ss.cx,
`off + len > n` of the DER reader in ssh.cx): they need the function to be a pure function of
integers first. Read by hand: the lengths are `long` and the wire values are bounded by 16 bits or a frame
limit before they are added, so none wraps. These would be proved by moving the comparison into a small
function of integers, as was done for `mg_fits`.

Fixed-width guards (`0xffffffff` against 64-bit values, UTF-8 lengths in std/text/utf8.cx, base64 and hex
lengths): need bit operations and shifts, not yet in the subset.

## Real findings

- `pk_new` in pkgs/proof/kernel.cx (this package) multiplied the node budget by the node size without a
  check: a budget of 2^59 nodes or more allocated a short block. Fixed, with a case in
  `check-proof-kernel.cx`. Found while listing allocation sizes, not by a proof.
- No bug found in the other guards read: `mm_alloc_n`, `cs_scrypt_mem`/`cs_scrypt`, the hash map and
  HPACK table growth, the aio timer arithmetic, the yamux window update, the SSH and Shadowsocks length checks.

## Numerals

Real 32- and 64-bit constants are not built into the kernel: unary numbers cannot hold 2^63, and a native
arithmetic on literals would put a number representation and its operations into the trusted part. The
contracts are instead stated for every width (MAX is a parameter, and the proofs hold for each width);
the translator turns the largest-value literal into MAX. Facts between two different widths (for
example 2^32-1 <= 2^63-1) would be stated as hypotheses and listed in the README; no guard so far needs one.
