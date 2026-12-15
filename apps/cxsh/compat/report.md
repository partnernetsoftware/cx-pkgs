# cxsh compatibility report (M3a)

cxsh used as `/bin/sh` over real scripts on one Linux x86_64 host, compared with that host's
`/bin/sh` (dash 0.5.11) by `apps/cxsh/compat/cxsh-compat.cx`.

## Corpus

3959 local files selected as sh scripts: 565 under `/etc` and `/usr`, and 3394 in read-only
working copies of local repositories. Nothing was downloaded.

- Parse mode (`-n`): all 3959.
- Run mode (no operands, standard input `/dev/null`, 5 s limit): 3393. The 566 scripts of
  moltbaby and bbt-zgrid are parse-only by rule and are not executed.

## Sandbox

Every run is inside `unshare -rnmp --fork --mount-proc`: a fresh user, network (only `lo`) and
PID namespace; `/home /etc /usr /var /run /opt /srv /mnt /media /dev/shm` bound read-only; a
private tmpfs on `/tmp`; an empty `HOME`; each sample is a copy in its own scratch directory.
The tool checks all of this and refuses otherwise (`check-cxsh-compat.cx` tests each refusal).
A sample that tries to write to the real home directory or the shared `/tmp` gets `EROFS` or
writes into the private tmpfs, which disappears with the namespace.

## Results (final cxsh of this change)

| Mode  | Total | Ran  | Same | Differ | Unprepared |
|-------|-------|------|------|--------|------------|
| parse | 3959  | 3959 | 3959 | 0      | 0          |
| run   | 3393  | 3393 | 3315 | 78     | 0          |

The 78 run-mode differences, classified against XCU (IEEE Std 1003.1-2024):

| Class | Count | Ruling |
|-------|-------|--------|
| Standard output differs only in mktemp names, clock times or the diagnostic prefix (`line N:` vs `N:`) | 48 | not a defect: names, time and diagnostic format are unspecified |
| Exit status 1 (cxsh) vs 2 (dash) after a redirection error or `cd` failure that ends the script | 30 | not a defect: XCU 2.8.2 requires a non-zero status, the value is unspecified |

## Defects found and fixed

Before the fixes (cxsh M2 plus `local`) the run had 189 differences out of 3959 run samples,
7 of them crashes; the moltbaby and bbt-zgrid samples were excluded from run mode afterwards.

| Defect | Scripts that showed it | Standard | Test family (check-cxsh.cx) |
|--------|------------------------|----------|-----------------------------|
| `shift 0` with no positional parameters crashed (status 139) | savelog, which, ssh-copy-id, fsck.btrfs, xfs_bmap, xfs_freeze, xfs_mkfile | XCU shift | `shift-zero-*`, `shift-none-message-once` |
| Diagnostics after a function call, command substitution, here-document or compound command named a wrong line | unisacc check scripts | XCU 2.8.2 (diagnostic names the line) | `lineno-*` |
| `PPID` not set | init scripts through `/lib/lsb/init-functions.d/40-systemd` (`[ $PPID -ne 1 ]`) | XCU 2.5.3 | `ppid-*` |
| `exit` without operand ending a trap action used the action's last status | xzmore, bzmore | XCU exit | `exit-in-*` |
| `-e` ignored inside trap actions | unisacc check scripts | XCU set -e, trap | `errexit-*trap*`, `no-errexit-trap-continues` |
| `-e` firing on `return n` left the return pending, so the `EXIT` action stopped at its first compound command | unisacc check scripts | XCU trap (EXIT action runs) | `exit-trap-*` |

Each family is red on the previous cxsh and green here; each defect reproduces on the cxsh of
99c6855, dfff407 and f7d1fcc.

## Not changed

- `trap action KILL` (vimtutor): cxsh reports "cannot trap" and returns 1; dash accepts it
  silently. XCU: setting a trap for SIGKILL or SIGSTOP gives undefined results.
- `trap '(false; exit); echo $?' EXIT`: cxsh prints 1, dash prints 0. The `exit` ends the
  subshell, not the trap action, so XCU exit says to use the current `$?`.
- Diagnostics end in "err" instead of the system's message: std `sy_strerror` (reported for
  v0.5.130).
