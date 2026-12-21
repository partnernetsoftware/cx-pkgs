# POSIX path namespace on Windows (design)

Status: proposal, for a ruling before any std change.

## Why

cxsh.com is meant to behave the same on all six platforms. Four Windows cases of its suite are still
known-breaks, and they share one root cause: Windows has no POSIX path namespace and no mode bits that
every program sees.

| case | needs |
|---|---|
| `command-pv-default-path` | `/usr/bin`, `/bin` exist and hold the standard utilities |
| `tilde-user` | `/etc/passwd` (a user database view) |
| `umask-applies` | files created by any program get mode bits, and `ls -l` shows them |
| `test-owner-extension` | owner and group ids behind `-O`, `-G`, `stat` |

Patching each one inside cxsh would leave every other cx program (cxls, cxfind, cxtar...) with its own
variant. One layer in std serves all of them.

## Shape

A small std module, `sys.posixns`, used by `sy_open`, `sy_stat`, `sy_realpath`, `sy_readdir`, `sy_mkdir`,
`sy_unlink` and the spawn path on Windows only. On POSIX hosts it compiles to nothing.

1. **Mounts.** A table maps POSIX roots to Windows paths, read once from the environment (`CX_POSIXNS`,
   a list `/usr/bin=...;/etc=...`) with built-in defaults:
   - `/c/...`, `/d/...` map to `C:\...`, `D:\...` (drive mounts);
   - `/tmp` maps to the temp directory;
   - `/dev/null`, `/dev/zero`, `/dev/stdin|stdout|stderr` map to `NUL` and the standard handles;
   - `/usr/bin`, `/bin` map to a directory the layer owns (`%LOCALAPPDATA%\cx\posix\bin`) holding shims or
     links for `sh` and for each standard utility cx provides; `/etc` maps to a generated directory.
   A path that already exists as a Windows path (`C:\x`, `C:/x`, relative) is never rewritten.
2. **Virtual `/etc`.** `passwd`, `group`, `shells` generated from the Windows account (user name, SID-derived
   uid/gid, home directory); `root` is the local administrator. cxsh `~user` and `getpwnam` style calls read
   it through the normal file API, no special case in the shell.
3. **Mode and owner store.** The NTFS stream `cxmode` that cxsh `chmod` already uses becomes the std
   mechanism: `sy_stat` reports mode bits from the stream (else the current synthetic ones), `sy_chmod`
   writes it, and file creation applies the process umask to the new file's stream. Owner and group ids
   come from the file's owner SID through the same account table as `/etc/passwd`. Filesystems without
   streams (FAT, network shares) fall back to synthetic bits.
4. **Path output.** `getcwd`, `realpath` and `command -v` print the POSIX form (`/c/work/x`) when the
   process runs with the namespace on, so what a script prints can be fed back in.
5. **Opt-out.** `CX_POSIXNS=off` restores today's behaviour for programs that pass Windows paths verbatim.

## What cxsh gets

`umask-applies`, `test-size-and-x`, `path-empty-is-cwd` and the `chmod` builtin stop being shell-specific;
`tilde-user` and `command -p -v sh` pass without cxsh code; `-O/-G` work. cxsh's own mode layer code moves
into std and the builtin becomes a thin caller.

## Risks and open questions

- Cost: every path call on Windows gains a prefix check; the table is at most a dozen entries.
- Streams double the file operations of `chmod` and `stat`; `stat` reads the stream only when the file's
  attributes show one exists (a cached flag in the directory enumeration avoids the extra open).
- The std boundary: this adds one std module. Ruling needed from cc on whether it belongs in std or in a pkgs
  module that std calls through a hook (`sy_path_hook`).
- Interaction with the base seal: no base change is needed; everything is std-level calls on kernel32.

## Plan

1. `sys.posixns` with mounts, `/dev`, drive mapping, tests on Windows CI (x64 and arm64).
2. Virtual `/etc` and the account table.
3. Mode and owner store in std; cxsh switches to it; remove the four known-breaks.
4. Provisioning of `/usr/bin` for the standard utilities.
