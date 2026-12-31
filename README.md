# cx-pkgs

English | [中文](README_zh.md)

`partnernetsoftware/cx-pkgs` is the registry and source home for **extension library packages** of the `.cx` ecosystem. It is decoupled from the compiler repository [`cx`](https://github.com/partnernetsoftware/cx) and versions on its own.

## Writing cx code (agents start here)

[`docs/AGENT-GUIDE.md`](docs/AGENT-GUIDE.md) is the language, toolchain and std guide for agents:
CLI, `.cx` vs `.c`, modules and `cxroot.tsv`, finding an API, pitfalls and the verification
recipe. The skill [`skills/write-cx/SKILL.md`](skills/write-cx/SKILL.md) is the short procedure;
its examples run in CI with `cx test skills/write-cx/examples`.

## Minimum compiler version

This tree needs **cx 0.5.161 or newer**. Older compilers cannot build current main (the last `#include` is gone from the packages). Check with `cx --version`.

## Layers

- **L0 core packages** (`std/` in this repo): the standard library of `cx.com` (`sys.*`, `text.*`, `mem.*`), pinned by cx's `std.lock.tsv`.
- **L1 official standard extensions** (this repo, `pkgs/`, domain-neutral building blocks):
  - `http.*`: `httperr` / `httpurl` / `httpsse` / `x509chain` / `tlsconn` (TLS 1.3 with ALPN, TLS 1.2 fallback) / `h2client` (RFC 9113 client connection, byte in/byte out; used by the `httpc` pool) / `httpc` / `https` / `pageclass`
  - `crypto.*`: `bn` / `ct` / `sha256` / `b64` / `der` / `aes` / `gcm` / `chacha20poly1305` / `hkdf` / `x25519` / `p256` / `rsa` / `x509` / `record` / `tls13` / `tls12` (the TLS 1.2 client fallback) (migrated from `unisacc` `ext/crypto`; `tls13` and `x509` are the ones `http.tlsconn` and `http.x509chain` stand on), plus `bech32` (BIP-173) and `scrypt` (RFC 7914 scrypt and PBKDF2-HMAC-SHA-256), used by `apps/cxvault`
  - `net.*`: `ws` (RFC 6455 WebSocket over an fd) / `wsframe` (the one WebSocket handshake and frame codec, shared with `proxy.ws`) / `hpack` (the one RFC 7541 HPACK codec) / `h2frame` (RFC 9113 frame header, SETTINGS checks, padding, flood counters), both shared with `proxy.h2` / `httpd`
  - `sec.*`: `redact` (redaction of logs, URLs and credentials)
  - `workspace.*`: `cxrootwalk` (finds the nearest `cxroot.tsv` upwards)
  - `fmt.*`: `numfmt` (number and compact-unit formatting)
  - `proc.*`: `psparse` / `sysprofile` (process and system-metrics parsers)
  - `log.*`: `errormon` (severity classifier, alert mapper, and JSONL error logger)
- **L2 community / industry extensions** (opening later): vertical-domain packages, all registered in `index.tsv`.

## API reference

The API reference for `std/` and `pkgs/` is published at openc99.com/docs. It is generated from
the sources: a function's doc is the comment block directly above its definition, its first
sentence the summary. `cx tools/gen-api-docs.cx -- --write` writes it locally into `docs/api/`
(one Markdown page per package plus `docs/api/index.tsv`, the search index). `docs/api/` is not
committed, so pull requests never conflict on it; CI runs the generator on every change.

## Fact table and verification

- Single package index: `index.tsv` (`pkg / ver / tier / min_core / sha256 / path / deps / desc`).
- Verification entries (one command for all checks):
  ```bash
  cx tools/run-checks.cx --
  ```
  Set `CX_DRIVER=/path/to/gcc_cx.com` (or `clang_cx.com`) to run every sub-check
  through that driver instead of the installed `cx`; the first output line is
  `CHECK_ALL driver=<value>`.
- On native Windows x64, `cx -run` (cx <= 0.5.132) runs the program inside the `cx.exe` process
  unless `CX_NO_INPROC=1` is set. Such a program then sees `cx.exe` as its own path
  (`sy_self_path`), inherits cx.exe's binary `_fmode` and its console control handler, and so
  behaves differently from the same program built with `-o` and started on its own. The apps
  and std gates set `CX_NO_INPROC=1` so every test runs as a real process. The compiler
  change is not in v0.5.132.

## Ports (`ports/`) and New Libraries (`pkgs/`)

`ports/` contains `.cx` rewrites of established tools, with documented compatibility
scope and offline checks. `apps/` is reserved for original applications; see the [apps map](apps/README.md).

| Entry | Description | Verification command (no pipes) |
|---|---|---|
| `ports/grep` | `grep`-like line matcher on `pkgs/regex` (`-F -r -n -i -l -c`, binary skip) | `cx ports/grep/tests/check-grep.cx --` |
| `ports/rg` | Recursive searcher on `pkgs/regex` + `pkgs/ignore` (`.gitignore`, `-g`, `--hidden`, `-u/-uu`) | `cx ports/rg/tests/check-rg.cx --` |
| `ports/fd` | File finder on `pkgs/ignore` + `pkgs/regex` + `pkgs/fsxplus` (`-g -i -t -e -d`) | `cx ports/fd/tests/check-fd.cx --` |
| `ports/jq-lite` | Small JSON query CLI on `pkgs/json` (`.`, `.a.b[0]`, `.[]`, `keys`, `length`, `-r -c`) | `cx ports/jq-lite/tests/check-jq-lite.cx --` |
| `ports/curl` | Direct HTTP/1.1 GET with optional redirects using `http.httpc` | `cx ports/curl/tests/check-curl.cx --` |
| `pkgs/regex` | Linear-time Pike VM regex engine (`O(M*N)`, captures, `RX_ICASE`, `RX_MULTILINE`; POSIX ERE with leftmost-longest spans for awk; BRE spans, groups and back-reference spans for sed; literal sets of alternations; a lazy DFA that tells whether a record or which line matches) | `cx pkgs/regex/check-regex.cx --`, `cx pkgs/regex/check-regex-ere.cx --`, `cx pkgs/regex/check-regex-spans.cx --`, `cx pkgs/regex/check-regex-dfa.cx --` |
| `pkgs/ignore` | Reusable `.gitignore` loader and matcher (root/nested, `!` negation, `dir/`) | `cx pkgs/ignore/check-ignore.cx --` |
| `pkgs/fsxplus` | Bounded `stat` wrapper (`size`/`mtime`/`mode`/`kind`) and `max_depth`-pruning walker | `cx pkgs/fsxplus/check-fsxplus.cx --` |
| `pkgs/json` | Bounded JSON parser and emitter (depth/node caps, byte-offset errors, big numbers, `\uXXXX`) | `cx pkgs/json/check-json.cx --` |
| `pkgs/kv` | Single-file copy-on-write B+ tree key-value store (`kv.kv`): read snapshots, cursors, overflow values, freelist reuse, crash-consistent commits, `kv_check`; format in `pkgs/kv/FORMAT.md` | `cx pkgs/kv/check-kv.cx --`, `cx pkgs/kv/check-kv-crash.cx --` |
| `pkgs/vt` | Terminal emulator core (`vt.parse`, `vt.screen`): DEC/ANSI parser with UTF-8, cell grid with scroll regions, alternate screen, scrollback, SGR colours, replies; checked against MiniCon's vt100 on generated families and a recorded corpus (`pkgs/vt/README.md`) | `cx pkgs/vt/check-vt.cx --` |
| `pkgs/png` | PNG decoder and encoder (`png.png`): every color type and bit depth, Adam7 interlace, tRNS, RGBA8/RGBA16 output, adaptive filters, over `textx.inflate`/`textx.deflate`; checked on 180 vectors from an independent reference (`pkgs/png/README.md`) | `cx pkgs/png/check-png.cx --` |
| `pkgs/rfb` | RFB/VNC server for a live screen (`rfb.rfb`): a frame source and an input sink plug in, dirty 16x16 tiles, Raw/RRE/Hextile, DesktopSize, VNC auth (`rfb.vncauth`, DES), a browser viewer over WebSocket (`rfb.web`), keysym to evdev (`rfb.keymap`); for cxemu screens (`pkgs/rfb/README.md`) | `cx pkgs/rfb/check-rfb.cx --`, `cx pkgs/rfb/check-vncauth.cx --` |
| `pkgs/gui` | Window toolkit core (`gui.gui`, `gui.x11`, `gui.ev`): backend-neutral window, events, 0xXXRRGGBB framebuffer blit and clipboard; X11 backend over the core wire protocol (no Xlib/xcb), checked live under Xvfb on Linux; Win32/AppKit backends to come | `cx pkgs/gui/check-gui.cx --` |
| `pkgs/font` | Font rasterizer for terminals (`font.sfnt`, `font.cff`, `font.raster`, `font.glyph`): TrueType/OpenType files and collections, glyf and CFF (CID) outlines, cmap, hmtx, kern, anti-aliased coverage, fallback chain and glyph cache; checked against ab_glyph (`pkgs/font/README.md`) | `cx pkgs/font/check-font.cx --` |
| `pkgs/textx` (`textx.width`) | Terminal cell width of a code point (Unicode 17.0, the per-code-point rules of unicode-width 0.2), generated by `tools/gen-textx-width.cx` from `facts/textx-width.tsv` | `cx pkgs/textx/check-textx-width.cx --` |
| `pkgs/testx` | Minimal assertion and test check helper (`testx.check`) | `cx tools/verify-index.cx --` |

### curl port

Run `cx ports/curl/curl.cx -- [-q] [-f] [-i] [-o FILE] [-L] [--max-redirs NUM] http://HOST[:PORT]/PATH`.
The response body is streamed byte-for-byte to stdout or to a file with
`-o FILE` or `--output FILE` (use `-` for stdout). `-i` or `--include` writes
the original response heads before the body, including interim responses.
Diagnostics go to stderr. `-f` makes HTTP status 400 or higher return 22
without the error body. Without `-i` that leaves an existing output file
untouched; with `-i` the heads have already replaced its contents.

`--trace-ascii FILE` records the observed cleartext HTTP bytes. Use `-` to
send the trace to stdout alongside any response output there. `--trace-time`
adds a local `HH:MM:SS.ffffff` timestamp. DNS, TLS, connection reuse and
other informational trace messages are not emitted.

This is a subset, not a drop-in replacement: the URL must explicitly use HTTP.
HTTPS, URL credentials, authentication, and proxies are not supported.
Pass `-q` or `--disable` first to skip the default config file. Only the
options listed in the compatibility matrix are supported in that file.
By default, a redirect response's body is written as-is. `-L` or `--location`
follows HTTP targets, writes only the final body, and with `-i` includes every
hop's response heads. `--no-location` turns following off again. The default
maximum is 50, and `--max-redirs -1` removes that limit.
See the [compatibility matrix](ports/curl/COMPATIBILITY.md) for tested contracts
and known differences from upstream.

Exit codes: `0` success; `1` unsupported protocol or other unmapped HTTP client
failure; `2` argument error; `3` malformed URL; `7` connection failure; `22`
HTTP error with `-f`; `23` output failure; `28` timeout; `47` redirect limit. Connection refusal and
response-header timeout are covered offline. Connect and header limits are 5 s
each; the body idle limit is 30 s, not a total transfer limit.

The offline check uses a loopback fixture. To compare the shared behaviors with
an installed curl, append `--oracle /path/to/curl` to the check command.

### cxserve app

`apps/cxserve` is a static-file HTTP/1.1 server (Linux):
`cxserve [DIR] [-l HOST:PORT] [--follow-symlinks] [--tls CERT KEY]`, default `.` on
`127.0.0.1:8080`. It serves `GET`/`HEAD` with `Content-Type`, `ETag`/`Last-Modified` and
`304`, single `Range` (`206`/`416`), `index.html` or an escaped HTML listing, keep-alive
with a request cap, optional TLS 1.3 on `proxy.tlsserver`, and one access-log line per
request. Files are opened component by component with `openat` and `O_NOFOLLOW`.
Traversal, encoded `/`, NUL, out-of-root symlinks, oversized request lines and headers,
slow senders and other methods are refused. See [apps/cxserve/README.md](apps/cxserve/README.md).
Verification: `cx apps/cxserve/tests/check-cxserve.cx --` (offline, loopback).

### cxvault app

`apps/cxvault` encrypts files in the age v1 format, implemented from the C2SP
[age v1 specification](https://age-encryption.org/v1) (the official age test suite is not
wired in yet), with X25519 recipients or a passphrase (scrypt):
`cxvault keygen [-o FILE]`, `cxvault -r age1... [-R FILE] [-a] [-o OUT] [IN]`,
`cxvault -p --passphrase-fd N [-a] [-o OUT] [IN]`,
`cxvault -d -i FILE|-p --passphrase-fd N [-o OUT] [IN]`. It streams 64 KiB chunks in
bounded memory, reads and writes the PEM-style armor, writes `-o` output through a temporary
sibling that is renamed only on success, reads passphrases only from `--passphrase-fd`
(terminal input is not supported yet), caps the scrypt work factor, and refuses header MAC
mismatches, low-order shares and recipients, malformed stanzas, an scrypt
stanza next to other stanzas, non-canonical base64 and tampered, reordered, truncated or
extended payloads. See [apps/cxvault/README.md](apps/cxvault/README.md).
Verification: `cx apps/cxvault/tests/check-cxvault.cx --` and
`cx apps/cxvault/tests/check-cxvault-pass.cx --` (offline).

### cxbuild app

`apps/cxbuild` is POSIX make (IEEE Std 1003.1-2024) written from the standard's text, plus a
GNU make compatibility layer written from the GNU make manual:
`cxbuild [-einpqrstkSw] [-C dir]... [-f makefile]... [-j maxjobs] [macro=value...] [target...]`.
Invoked as `make`, it behaves the same. It implements every macro form (`=`, `::=`, `:::=`, `?=`,
`+=`, `!=`), substitution and pattern references, the internal macros, target and inference
rules with the standard's default rules, the special targets, `include`/`-include`,
nanosecond timestamps, one `sh -c` per command line with `-`, `@` and `+` prefixes, and
removes a partly built target on signals. Unless the makefile starts with `.POSIX` it also
accepts `:=`, `override`, `export`/`unexport`, `ifeq`/`ifneq`/`ifdef`/`ifndef`, `%` pattern
and static pattern rules, the GNU text, file-name, conditional and control functions, `-C`
and recursive `$(MAKE)`, `define`/`endef`, `call`/`value`/`eval`, and parallel builds with
`-j N` (output grouped per target, `.WAIT` and `.NOTPARALLEL`). Where GNU make's defaults
differ from POSIX it keeps the POSIX behaviour (table in the app README). Archive members and
SCCS are not implemented. See [apps/cxbuild/README.md](apps/cxbuild/README.md).
Verification: `cx apps/cxbuild/tests/check-cxbuild.cx --` and
`cx apps/cxbuild/tests/check-cxbuild-gnu.cx --` (offline).

### cxawk app

`apps/cxawk` is POSIX awk (IEEE Std 1003.1-2024) written from the standard's text:
`cxawk [-F sepstring] [-v assignment]... program [argument...]` or with `-f progfile`.
It implements the whole grammar (including the ERE/division ambiguity and every getline form),
fields and records with the standard's `FS` rules and `RS=""` paragraph mode, numeric strings,
`CONVFMT`/`OFMT`, every built-in function, `printf` with all conversions, flags and `*`,
output to files and pipes, `getline` from files and commands, user functions, and errors with
source lines. EREs come from `pkgs/regex` (`rx_compile_ere`, leftmost-longest spans). Bytes are
characters (POSIX locale). See [apps/cxawk/README.md](apps/cxawk/README.md).
Verification: `cx apps/cxawk/tests/check-cxawk.cx --` (offline).

### cxsed app

`apps/cxsed` is POSIX sed (IEEE Std 1003.1-2024) written from the standard's text:
`cxsed [-En] script [file...]` or with `-e script` and `-f script_file`. It implements every
address form and the range rules (including a second address that is a line number not after
the first), every command (`{ } a b c d D g G h H i l n N p P q r s t w x y : = #`),
`s///` with `& \1..\9`, any delimiter and the flags `g p N i w`, BREs with back-references,
EREs with `-E`, the empty RE, the standard's timing for `a`/`r` output and for `N` at the end
of input, `l` folding, and script errors with line and column. REs come from `pkgs/regex`
(leftmost-longest spans and group spans). See [apps/cxsed/README.md](apps/cxsed/README.md).
Verification: `cx apps/cxsed/tests/check-cxsed.cx --` (offline).

### cxgrep app

`apps/cxgrep` is POSIX grep (IEEE Std 1003.1-2024) written from the standard's text:
`cxgrep [-E|-F] [-c|-l|-q] [-insvx] [-e pattern_list]... [-f pattern_file]... [pattern_list] [file...]`.
It implements BREs with back-references, EREs and fixed strings, pattern lists from `-e`, `-f`
and the operand (with null patterns), the options `-c -l -q -i -n -s -v -x`, file name prefixes,
standard input and `-`, and the standard's exit statuses. REs come from `pkgs/regex` (the
required-literal prefilter; patterns without a literal are searched a block at a time by the
lazy DFA; back-reference patterns are pre-tested with each `\N` widened to `.*`). Bytes are
characters (POSIX locale). `ports/grep` is a separate GNU-style port.
See [apps/cxgrep/README.md](apps/cxgrep/README.md).
Verification: `cx apps/cxgrep/tests/check-cxgrep.cx --` (offline).

### cxdiff app

`apps/cxdiff` is POSIX diff (IEEE Std 1003.1-2024) written from the standard's text and Myers'
O(ND) paper: `cxdiff [-c|-e|-f|-u|-C n|-U n] [-br] file1 file2`. It implements the default, `-e`,
`-f`, copied-context and unified-context formats, `-b`, directory comparison with `-r` (links
followed, loops reported), binary files, standard input and the standard's exit statuses. Changes
come from Myers' linear-space algorithm (O((N+M)*D) time, O(N+M) memory) and are minimal unless a
search passes its documented limit. `ports/diff` is a separate GNU-style port.
See [apps/cxdiff/README.md](apps/cxdiff/README.md).
Verification: `cx apps/cxdiff/tests/check-cxdiff.cx --` (offline), with `check-cxdiff-random.cx` and `check-cxdiff-random2.cx` beside it for the random pairs.

### cxsort app

`apps/cxsort` is POSIX sort (IEEE Std 1003.1-2024) written from the standard's text:
`cxsort [-m] [-o output] [-bdfinrsu] [-t char] [-k keydef]... [file...]` and `cxsort -c|-C`.
It implements multiple `-k` keys with character offsets and per-key `b d f i n r` modifiers,
`-t` and the default blank fields, exact `-n` at any length, the byte-wise last resort (with
`-r`), `-u`, `-c`/`-C`, `-m`, and `-o` onto an input. The sort is stable (`-s` drops the last
resort). Large inputs are sorted in runs of `-S` bytes in `$TMPDIR` and merged 16 at a time;
the runs are removed on exit and on signals. Bytes are characters (C locale).
See [apps/cxsort/README.md](apps/cxsort/README.md).
Verification: `cx apps/cxsort/tests/check-cxsort.cx --` (offline).

### cxpax app

`apps/cxpax` is POSIX pax (IEEE Std 1003.1-2024) written from the standard's text, with a tar
front end (`cxpax tar cf/xf/tf`, or run as `tar`). It lists, reads, writes and copies ustar and
pax archives (extended headers for long names, links, sizes over 8 GiB, large IDs, names and
fractional times), reads GNU long names and base-256 numbers, and reads and writes gzip
(`-z`). Extraction is safe on untrusted archives: absolute names and `..` are refused by
default, no symbolic link is ever followed (every directory is opened with `O_NOFOLLOW`),
existing entries are replaced rather than written into, hard links must name files extracted
in the same run, devices are never created, and set-ID bits need a restored owner.
See [apps/cxpax/README.md](apps/cxpax/README.md).
Verification: `cx apps/cxpax/tests/check-cxpax.cx --` (offline).

### cxfind app

`apps/cxfind` is POSIX find (IEEE Std 1003.1-2024) written from the standard's text:
`cxfind [-H|-L] path... [expression]` with every primary of the standard except `-atime`
(`-name -iname -path -type -perm` with symbolic modes, `-size -links -user -group -nouser
-nogroup -mtime -ctime -newer -prune -depth -xdev -mount -exec ... ;`, `-exec ... {} +`, `-ok`,
`-print -print0`) and the operators `( ) ! -a -o`. Directories are opened from their parent's
descriptor without following links and checked against what was examined, so a directory
swapped during the search is not entered; the depth is limited by neither descriptors nor
`PATH_MAX`. `-exec` runs utilities without a shell. See [apps/cxfind/README.md](apps/cxfind/README.md).
Verification: `cx apps/cxfind/tests/check-cxfind.cx --` (offline).

### cxsh app

`apps/cxsh` is a POSIX shell (IEEE Std 1003.1-2024, XCU 2 and the built-in utility pages)
written from the standard's text: `cxsh [-efnuvx] [-o option]... [-c string | -s | file] [arg...]`
with the full grammar, here-documents, every expansion (tilde, parameters, `$( )`, backquotes,
`$(( ))`, field splitting, pathname expansion), all redirections, the special built-ins and
`alias cd command echo getopts printf pwd read test type umask unalias wait`. Utilities are
started with fork and execve, never through another shell. Runs on Linux, macOS and Windows (job control is
the shell's own job table on Windows). `cxbuild` recipes run under it. See [apps/cxsh/README.md](apps/cxsh/README.md).
Verification: `cx apps/cxsh/tests/check-cxsh.cx --` (offline).

### toolfuzz app

`apps/toolfuzz` is a reproducible fuzzer for cxawk, cxsed and cxbuild: case K of seed S is
always the same program, script or makefile, half generated from a small grammar of the tool's
language and half byte-level mutations of the seeds in the tool's test table. Each case runs
under CPU, address-space and output-size limits with a wall-clock deadline; crashes, hangs,
output past the cap and silent non-zero exits are findings, and `/usr/bin/awk`, `sed` or `make`
can confirm that a loop is the script's own (`--diff` records output differences only).
See [apps/toolfuzz/README.md](apps/toolfuzz/README.md).
Verification: `cx apps/toolfuzz/tests/check-toolfuzz.cx --` (offline, fixed seed, about 30 s).

### progfuzz app

`apps/progfuzz` is a differential fuzzer for whole programs built by cx: a reference binary built
by gcc or clang and the same program built by cx read one generated case (random SQL for the
SQLite amalgamation) and must print the same digest. `reduce` shrinks a finding to a minimal red
case. See [apps/progfuzz/README.md](apps/progfuzz/README.md) and [docs/DIFF-TESTING.md](docs/DIFF-TESTING.md).
Verification: `cx apps/progfuzz/tests/check-progfuzz.cx --` (offline, a few seconds).

### cxkv app

`apps/cxkv` is the command line of `pkgs/kv`: `cxkv FILE get KEY`, `put KEY [VALUE]` (VALUE
from standard input when left out), `del KEY`, `scan [PREFIX]` (escaped `key<TAB>value`
lines), `stat`, and `check` (walks the tree and every page). The store is one file of 4096-byte
pages with two checksummed meta pages; a commit copies changed pages, syncs, then switches
the meta page, so a crash leaves the old or the new state. See
[apps/cxkv/README.md](apps/cxkv/README.md) and [pkgs/kv/FORMAT.md](pkgs/kv/FORMAT.md).
Verification: `cx apps/cxkv/tests/check-cxkv.cx --` (offline).

### WebSocket and HTTPS packages: one implementation each

`net.wsframe` holds the only RFC 6455 handshake, frame-header and masking code; `net.ws` (blocking
fd API) and `proxy.ws` (streaming codec) both call it. `http.https` makes its request through
`http.httpc`, the only TLS 1.3 HTTP client. Public symbols and signatures are unchanged.

`net.hpack` and `net.h2frame` hold the only HPACK and HTTP/2 frame-layer code; `proxy.h2` calls them
(`proxy.h2` 0.4.0). Behaviour changes in `proxy.h2` 0.4.0:
- the HPACK dynamic table keeps every entry its size allows (up to 124 at 4096 bytes); a peer
  that filled it with small entries was answered with COMPRESSION_ERROR;
- header values longer than 1024 bytes are sent whole (they were cut at 1024);
- after the peer lowers SETTINGS_HEADER_TABLE_SIZE the next header block starts with a dynamic
  table size update (RFC 7541 sec.4.2);
- a PADDED or PRIORITY frame too short for those fields is a FRAME_SIZE_ERROR (it was a
  PROTOCOL_ERROR).

Behaviour changes in `net.ws` 0.2.0 (RFC 6455 requirements, a security fix):

- The client key and every masking key come from `sy_random()`. 0.1.x derived them from the pid
  and the clock, so an observer could predict them (sec.5.3, sec.10.3).
- `ws_client_handshake` accepts only an `HTTP/1.1 101` status line with `Upgrade: websocket`,
  `Connection: Upgrade` and the matching `Sec-WebSocket-Accept` (sec.4.2.2). 0.1.x accepted any
  response containing ` 101 ` and checked only the accept value.
- Frames with RSV bits set (no extension is negotiated), a 64-bit length with the top bit set, or a
  fragmented or over-125-byte control frame are refused (sec.5.2, sec.5.5).
- `ws_recv_frame` does not check the masking direction, because it has no role. The new
  `ws_recv_frame_role(fd, is_server, ...)` does: a server refuses unmasked frames, and a client
  refuses masked frames (sec.5.1).

System trust roots, `http.x509chain` 0.1.4 over the L0 unit `sys.roots`:

- `hc_trust_load_system(&store)` adds the operating system's trusted roots and returns how many;
  `HC_ETRUST_SYSTEM` when the store cannot be read, is empty, or holds a block or root that does
  not parse (the store is then left as it was): the trust set is never silently smaller.
  `hc_trust_load_pem_strict` is that strict parse for any PEM text; `hc_trust_load_pem` and
  `hc_trust_load_file` still skip what they cannot parse.
- Linux: the first CA bundle that exists of `/etc/ssl/certs/ca-certificates.crt`,
  `/etc/pki/tls/certs/ca-bundle.crt`, `/etc/ssl/ca-bundle.pem`,
  `/etc/pki/ca-trust/extracted/pem/tls-ca-bundle.pem`.
- macOS: `/etc/ssl/cert.pem`, the root set Apple ships with the system. Admin and user trust
  settings are not seen: a root distrusted there is still loaded, a root added there is not.
  Load such roots yourself with `hc_trust_load_file`. Once cx can load Security.framework at run
  time (not in v0.5.132, which still declares no dlopen on Darwin), macOS will read the trust
  settings instead.
- Windows: `HC_ETRUST_SYSTEM` until the crypt32 ROOT reader lands.

Behaviour changes in `http.https` 0.2.0:

- A chunked body is returned decoded, and every `Transfer-Encoding` field is removed from the
  returned head. The head therefore describes the body that follows it, and `hx_split` reports
  `chunked=0`. Nothing is re-chunked and no `Content-Length` is added. Callers that dechunk only
  when `hx_split` says so work unchanged.
- Interim 1xx heads are not returned; the head is that of the final response.
- Trust is unchanged or stricter. The host must be in the pin table, or the caller passes the pin
  with the new `hx_get_pin`. Host name, validity, chain and pin are checked by `http.x509chain`.
  A close-delimited body must end with TLS `close_notify`.
- Behaviour change in `http.httpc` 0.9.0: an HTTPS body delimited by the end of the connection
  (no `Content-Length`, not chunked) must end with TLS `close_notify`; a bare end of connection is
  `HC_ETLS`, because it cannot be told apart from a truncation (RFC 8446 sec.6.1). Bodies with a
  length or chunked framing are not affected. The error text is `connection ended without TLS
  close_notify; set allow_unnotified_close=1 for this upstream to accept it`: setting
  `HcStreamOptions.allow_unnotified_close = 1` for that upstream restores the old behaviour.

Connection pool in `http.httpc` 0.10.0 (keep-alive, opt-in):

- `hc_pool_new` / `hc_pool_free` / `hc_pool_stream` / `hc_pool_stream_trusted` / `hc_pool_do` /
  `hc_pool_stats`. The existing entries are unchanged: they still send `Connection: close` and
  never reuse a connection.
- Single-threaded: one pool belongs to one thread of the process that created it. Use from a
  forked child is `HC_EINVAL`; freeing it there closes the descriptors without writing.
- A connection is reused only for the same scheme, host, port, `resolved_ip` and trust
  configuration (pins, CA file content or snapshot roots). It goes back to the pool only when the
  response ended exactly at its framing (`Content-Length`, chunked, or no body by rule) with
  nothing unread, over HTTP/1.1, without `Connection: close` on either side. Close-delimited
  bodies, errors, timeouts, `max_body` overflow and a callback that stops the stream all close it.
- Limits (`HcPoolOpts`, 0 = default, above the maximum = `HC_EINVAL`): idle connections per
  origin 4 (max 64), in all 16 (max 256), idle time 30 s (max 300 s), requests per connection
  100 (max 10000). `Keep-Alive: timeout=N` lowers the idle time of that connection to N seconds;
  `timeout=0` disables reuse.
- An idle connection that has become readable (closed by the server) is dropped before use. If a
  reused connection ends before any response byte, a GET, HEAD, OPTIONS, TRACE, PUT or DELETE
  request is resent once on a new connection; other methods return `HC_ESTALE` and are not
  resent (RFC 9110 sec.9.2.2).

HTTP/2 in the pool, `http.httpc` 0.11.0 over `http.h2client` (RFC 9113):

- A new HTTPS pool connection offers ALPN `h2, http/1.1`. When the server picks `h2`, requests to
  that origin share the one connection as HTTP/2 streams; otherwise nothing changes.
  `HcPoolOpts.http1_only = 1` stops the offer. Plain `http://` origins speak HTTP/2 only with
  `HcPoolOpts.h2_prior_knowledge = 1` (sec.3.3).
- Callbacks see the same shapes as over HTTP/1.1: `on_hdr` gets the status and the field lines
  (lowercase names), `on_data` the body. `Connection`, `Keep-Alive`, `Proxy-Connection` and
  `Upgrade` request fields are dropped (sec.8.2.2); `Host` becomes `:authority`.
- Retry: a request the server says it did not process (GOAWAY below its stream, or
  `REFUSED_STREAM`, `HC_EH2REFUSED`) is sent once more on a new connection only when its method is
  idempotent; otherwise `HC_EH2REFUSED` is returned. A connection that closes without GOAWAY while
  a request is in flight is `HC_EIO` and is never retried: the server may have processed it.
- Protocol errors from the server are `HC_EH2PROTO`, flow-control errors `HC_EH2FLOW`.

`net.httpd` serves in one of three modes (`hs_config_t.serve_mode`): `HS_SERVE_AUTO` (default:
a forked worker per connection where the platform has fork, inline where it has not, so Windows
serves with the same handler), `HS_SERVE_FORK`, and `HS_SERVE_INLINE`, a single-threaded
`sy_poll` loop over the listen socket and every open connection: request heads are read without
blocking, keep-alive connections wait in the loop, and the handler runs in the calling process.

Checks (shard `net` of the apps gate): `pkgs/net/check-ws.cx`, `check-ws-rfc.cx`,
`check-ws-role.cx`, `check-httpd.cx`, `check-httpd-inline.cx` (inline mode on all six targets,
server and clients in one process), `pkgs/http/check-httpc-pool.cx`, `pkgs/http/check-h2client.cx`,
`pkgs/http/check-httpc-h2.cx`, and `pkgs/http/check-https.cx`. The last one runs a local
`openssl s_server` and proves that existing callers see the same status and body for each response
form.

## Mirror & Scope Rules

- **`std/`** is the upstream of the core library packages (`sys`, `mem`, `text`, `core`, `stream`), the standard library of `cx.com`; cx pins one commit of this repository in `std.lock.tsv`.
- **`pkgs/fsx`** (and migrated `pkgs/{os,path,net,textx,sysx}`) keep the shape they had when they came from the retired `unisacc`; add new capabilities in separate packages (e.g. `pkgs/fsxplus`).
- All `cxroot.tsv` entries resolve strictly inside this repository (`std/` and `pkgs/`, no `..`).

## Using the packages in a project (no compiler changes)

Add the namespace mappings to your project's `cxroot.tsv`, then import directly, e.g. `#pragma cx use http.httpc`:

```tsv
R	http	../cx-pkgs/pkgs/http
R	crypto	../cx-pkgs/pkgs/crypto
R	net	../cx-pkgs/pkgs/net
R	sec	../cx-pkgs/pkgs/sec
R	workspace	../cx-pkgs/pkgs/workspace
R	fmt	../cx-pkgs/pkgs/fmt
R	proc	../cx-pkgs/pkgs/proc
R	log	../cx-pkgs/pkgs/log
```

All packages in this repo use `#pragma cx` (`min_core = 0.1.12`).

## Three admission gates

1. Every public package ships an offline `check-<pkg>.cx` that passes with zero failures (`testx.check`).
2. No direct calls to raw libc/POSIX: go through `sys.*` / `text.*` / `mem.*` and declared dependencies so the package builds on every target.
3. Keep a header comment stating the purpose and the interface, and add a row in `index.tsv` (its `sha256` column holds `-`; `cx pkg` hashes the module files itself).

cx-pkgs `main` accepts linear history only: a push whose range contains a merge commit is refused by
`tools/check-no-test-shrink.cx`, which attributes every deleted test line to the single commit that
deleted it. A deletion is registered in `facts/test-replacements.tsv` by a row bound to that commit's
full SHA; the row may land in a later commit of the same push.

See [docs/LAYERS.md](docs/LAYERS.md) for tiers and admission rules.

## Packages migrated from `unisacc`

`pkgs/{os,path,net,fsx,textx,sysx}` and `pkgs/crypto` came from `unisacc/ext/`. `unisacc` is retired
and archived (replaced by [cx](https://github.com/partnernetsoftware/cx)); the `v0.1.17` MIG-CD pin
plan for these packages ended with it. They are ordinary cx-pkgs packages now.

## Known issues in earlier versions

- `crypto.bn` 0.1.1 and earlier and `crypto.rsa` 0.1.1 and earlier (since initial import):
  bignum limb-capacity checks did not reject all oversized inputs at the fixed-width boundary
  before arithmetic operations. Fixed in `crypto.bn` 0.1.2 and `crypto.rsa` 0.1.2.
- `http.tlsconn` 0.3.0 and earlier (since initial TLS 1.3 client support) and `proxy.tlsclient`
  0.3.2 and earlier (since initial TLS 1.3 transport support): during a TLS 1.3 handshake,
  post-ServerHello handshake messages were not restricted to encrypted records only. Fixed in
  `http.tlsconn` 0.3.1 and `proxy.tlsclient` 0.3.3, which reject unencrypted handshake records
  after ServerHello.
- `crypto.x509` 0.1.1 (from cx-pkgs ba159dc, "Enforce TLS server certificate key usage") refused a
  certificate whose keyUsage named bits end with one extra all-zero octet (`03 03 07 06 00`). Two
  roots in the Mozilla set are encoded that way: Trustwave Global ECC P256 and P384 Certification
  Authority. A server chaining to either failed verification, and `hc_trust_load_file` on a system
  bundle skipped both roots without an error. This was a refusal, never a wrong value. Fixed in
  `crypto.x509` 0.1.2, which accepts exactly that form when it decodes to the same bits.
- `http.x509chain` 0.1.3 and earlier: `hc_trust_load_pem` and `hc_trust_load_file`, loading into
  a store that already held a root, counted a skipped block in the returned number. Only the
  returned count was too high; the roots loaded, and so the trust result, were right. Fixed in
  `http.x509chain` 0.1.4.
- macOS x86_64 networking before this release: cx v0.5.129 gives osx/x86_64 programs the Linux values
  of SOL_SOCKET, SO_ERROR, SO_REUSEADDR and other socket constants, so every nonblocking connect
  (`sy_tcp_connect_to` with a time limit, `sy_tcp_connect_until`, and the `httpc`, `https`, `ws` and px
  clients over them) failed with `-EINVAL`, and `SO_REUSEADDR` was silently not set. `std/sys/net.cx`
  carried the Darwin values itself until cx v0.5.131 became the floor. Separately, `net.httpd` and
  `proxy.evloop` refused on macOS with `-ENOSYS` (they called the Linux-only raw socket layer); both
  now use `sys.net` (`net.httpd` 0.1.1, `proxy.evloop` 0.3.1).
- Deadline handshakes and streams on arm64, cx v0.5.129 and v0.5.130: on lnx/arm64 and osx/arm64, a
  call with 9 or more arguments passes a one-word struct argument in 4th position wrongly; the callee
  sees the 5th argument's value. Shown for 9- and 12-argument calls. In cx-pkgs, three functions take
  `sy_deadline_t` (a one-word struct) as the 4th of more than 8 parameters:
  - `hc_tls_handshake_until_alpn` (12 parameters) sees `timeout_rc` (negative) as the deadline and
    fails at once with `HC_EINVAL` ("invalid argument"); lnx/arm64 CI observed this for this function;
  - `hc_tls_handshake_until` (10 parameters) has the same shape and is inferred to fail the same way;
  - `hc_stream_trusted_until` sees the numeric value of the `on_hdr` callback pointer as the deadline.
    With a null `on_hdr` it fails at once with `HC_EINVAL`. With a non-null `on_hdr`, depending on
    where the program is loaded, the stream may fail at once with `HC_ETIMEOUT_TOTAL`, or the total
    deadline may not take effect at all. This case has not been run end to end.
  win/arm64 was not measured. The cx-pkgs API is unchanged. Fixed in cx v0.5.131: the 9- and
  12-argument reproduction gives the expected values on lnx/arm64 and osx/arm64. cx v0.5.131 is the
  cx-pkgs floor from this release on; programs built with cx v0.5.130 or earlier stay affected.
