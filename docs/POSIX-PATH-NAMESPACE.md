# POSIX path namespace on Windows (design)

Status: ruled by cc (see below); step 0 is the std hook.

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

## Ruling (cc, company-dev-hub #9, 2026-12-22)

The namespace goes in **pkgs** (`pkgs/posixns`), not in std. std gets one small generic hook that it calls
on Windows, empty by default. Reasons: a default-on table would change every Windows program (`/tmp/x` means
`\tmp\x` on the current drive today; `getcwd` and `realpath` output would change), and mount tables, a
generated `/etc` and `/usr/bin` shims are policy that should not sit in std.

Conditions that bind this design:

1. **Hook.** Empty by default. With no hook installed, Windows behaviour and output bytes are unchanged, and a
   test proves it. Every call the namespace needs goes through the same hook, so a file cannot open under one
   name and stat under another.
2. **Opt-in at build time.** A program gets the namespace by using the package (cxsh, cxls, cxfind, cxtar).
   `CX_POSIXNS=off` is the user's way out. No environment variable switches it on in a program that does not
   include it.
3. **Mode bits are not protection.** The stored mode and owner are for compatibility only: `chmod 600` through
   a stream does not stop another account reading the file. The documentation says so and no security check may
   rely on them; the cx cache check keeps using the real Windows ACL.
4. **Lost streams.** Copying to FAT, some network shares or a zip file drops the mode; fall back to today's
   synthetic bits, with a test.
5. **Child programs** get Windows paths; see "Children" below.
6. **Evidence.** Native Windows x86_64 and arm64 for each step.

Timing: not in v0.5.149; the std hook can enter v0.5.150 if it lands in cx-pkgs early enough for a normal
lock update. The base is not touched.

## Shape

`pkgs/posixns` provides the mount table, the virtual `/etc`, the mode and owner store and the path
conversion; it installs itself through the std hook when a program uses it.

1. **Hook (std, step 0).** `sy_path_hook`: one function pointer, null by default, consulted on Windows by
   `sy_open`, `sy_stat`, `sy_lstat`, `sy_realpath`, `sy_readdir`, `sy_mkdir`, `sy_unlink`, `sy_rename`,
   `sy_chdir`, `sy_getcwd`, `sy_access`, `sy_chmod` and the spawn path. It maps a path to a path, in either
   direction, and may add a post-step (mode on create). Nothing else lives in std.
2. **Mounts.** A table maps POSIX roots to Windows paths, with built-in defaults and an override list in
   `CX_POSIXNS` (read only by programs that use the package):
   - `/c/...`, `/d/...` map to `C:\...`, `D:\...` (drive mounts);
   - `/tmp` maps to the temp directory;
   - `/dev/null`, `/dev/zero`, `/dev/stdin|stdout|stderr` map to `NUL` and the standard handles;
   - `/usr/bin`, `/bin` map to a directory the package owns (`%LOCALAPPDATA%\cx\posix\bin`) holding shims
     or links for `sh` and the standard utilities cx provides; `/etc` maps to a generated directory.
   A path that already exists as a Windows path (`C:\x`, `C:/x`, relative) is never rewritten.
3. **Virtual `/etc`.** `passwd`, `group`, `shells` generated from the Windows account (user name, SID-derived
   uid/gid, home directory); `root` is the local administrator.
4. **Mode and owner store.** (Done in std for the mode: `sy_chmod`, `sy_fchmod`, `sy_stat`, `sy_lstat`, `sy_fstat` and
   `sy_access` use the stream; umask at creation and the owner are WIN-MODE-UMASK in docs/port-gaps-2026-12.md. It is
   bookkeeping, not protection: Windows decides access by its ACLs.) The NTFS stream `cxmode` that the cxsh `chmod` builtin already used becomes the
   package's store: `sy_stat` reports mode bits from the stream (else the synthetic ones), `sy_chmod` writes
   it, file creation applies the process umask to the new file's stream. Owner and group come from the file's
   owner SID through the same account table as `/etc/passwd`. Without streams (FAT, network shares, archives)
   the synthetic bits stay.
5. **Path output.** `getcwd`, `realpath` and `command -v` print the POSIX form (`/c/work/x`) in programs that
   use the package.
6. **Children.** A native Windows program receives Windows paths: each argument that is an existing POSIX
   mount path or starts with a mount root is converted, and the working directory is the Windows path.
   Deliberately left alone: arguments that are not paths (options, URLs, `//host/share` and `\\?\` forms),
   anything after `--`, text in a here-document or pipe, and environment values (`PATH` is converted entry by
   entry only for children that are themselves cxsh-family programs). A child that is a cx program using the
   package gets the POSIX form untouched.

## What cxsh gets

`umask-applies`, `test-size-and-x`, `path-empty-is-cwd` and the `chmod` builtin stop being shell-specific;
`tilde-user` and `command -p -v sh` pass without cxsh code; `-O/-G` work. cxsh's own mode layer code moves
into std and the builtin becomes a thin caller.

## Risks

- Cost: with the hook installed every path call on Windows gains a prefix check; the table is a dozen entries.
  With no hook it is one null test.
- Streams double the file operations of `chmod` and `stat`; `stat` reads the stream only when the file's
  attributes show one exists.
- Step 3 (mode and owner) carries the most risk and comes last.

## Plan

0. std: the hook, default empty, with a test that proves unchanged behaviour and bytes (own small PR).
1. `pkgs/posixns` mounts, `/dev`, drive mapping; cxsh uses it; tests on Windows x64 and arm64.
2. Virtual `/etc` and the account table (`~root`).
3. Mode and owner store moves from cxsh into the package; `-O/-G`, umask on created files; the four known-breaks go.
4. Provisioning of `/usr/bin` for the standard utilities (`command -p -v sh`).
