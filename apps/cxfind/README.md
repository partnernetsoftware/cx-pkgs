# `cxfind`

`cxfind` is POSIX find written in pure `cx` from the text of IEEE Std 1003.1-2024 (the `find`
utility page, and the `chmod` page for symbolic modes). It can be installed under the name
`find`.

```
cx apps/cxfind/cxfind.cx -o cxfind
./cxfind [-H|-L] path... [expression]
```

## Operands and options

- **Operands.** Path operands run up to the first argument that starts with `-` or is `!` or
  `(`; the rest is the expression. With no path operand, `.` is used (an extension).
- **Pathnames.** A pathname is the operand as given (trailing slashes kept), a `/` unless the
  operand ends in one, and the names below it.
- **Symbolic links.**
  - `-H` follows symbolic links given as operands.
  - `-L` follows them everywhere.
  - A link whose target does not exist is examined as the link itself.
  - Without `-H` or `-L` no link is followed. The last of `-H`/`-L` wins.
- **Without an action.** When the expression has no `-exec`, `-ok`, `-print` or `-print0`, it
  becomes `( expression ) -print`; no expression means `-print`. `-print0` counts as an action
  (the standard's list predates it; printing twice would not be intended).

## Primaries

| Primary | True when |
| --- | --- |
| `-name pattern`, `-iname pattern` | The basename (trailing slashes ignored) matches; `-iname` ignores ASCII case. `*`, `?` and brackets (`!`, ranges, `[:class:]`) match any byte, a leading `.` included; `\` quotes |
| `-path pattern` | The whole pathname matches (`*` matches `/` too) |
| `-type c` | Type `b c d l p f s` |
| `-perm [-]mode` | Permission bits equal the mode (or, with `-`, include all its bits). The mode is octal or a `chmod` symbolic mode applied to an all-clear template: `who` `u g o a`, `op` `+ - =`, `perm` `r w x X s t` or a copy `u g o`; with no `who` the umask bits are left out, and `o` with `s` sets no set-ID bit |
| `-size n[c]` | Size in 512-byte blocks rounded up (or bytes with `c`) is `n` |
| `-links n` | The link count is `n` |
| `-user name`, `-group name` | Owner or group; a name from `/etc/passwd` or `/etc/group`, else a decimal ID. An unknown name is an error |
| `-nouser`, `-nogroup` | The owner or group ID is in neither database |
| `-mtime n`, `-ctime n` | (start time - file time) / 86400, remainder discarded, is `n` |
| `-newer file` | The modification time (nanoseconds) is later than `file`'s (taken once, through a symbolic link when it resolves) |
| `-exec utility [arg...] ;` | The utility exits 0. Every `{}` in an argument becomes the pathname |
| `-exec utility [arg...] {} +` | Always true. Pathnames are collected and run in sets of at most 128 KiB of arguments; a set that exits non-zero makes the exit status 1 |
| `-ok utility [arg...] ;` | As `-exec ... ;` after the prompt `< utility args... >? ` on stderr is answered with a line starting with `y` or `Y` on standard input |
| `-print`, `-print0` | Always true; the pathname and a newline, or a NUL byte |
| `-prune` | Always true; the directory is not entered (no effect with `-depth`) |
| `-depth` | Always true; directories are acted on after their entries |
| `-xdev` | Always true; directories on another device are acted on but not entered |
| `-mount` | Always true; files on another device are not acted on, and not entered |

- **Numbers.** `n` is a decimal number, `+n` more than `n`, `-n` less than `n`.
- **Operators.** By decreasing precedence: `( expression )`, `! expression`, `expression
  [-a] expression`, `expression -o expression`. `-a` and `-o` do not evaluate their right side
  when the left side decides.
- **Utilities.** `-exec` and `-ok` run the utility directly, never through a shell. It is
  looked up on `PATH` unless it contains `/`. It runs in the directory find started in, with
  find's standard streams. Output that find has buffered is written before each utility runs.

## Traversal

- **Descriptors, not paths.** Every directory below an operand is opened from its parent's
  descriptor with `openat(O_NOFOLLOW)`; with `-L` the open follows links. The opened directory
  must have the device and inode that were examined, so a directory swapped (for a link or
  another directory) while the search runs is reported and not entered. Entries are read from
  the descriptor and examined with `fstatat` on it.
- **Depth.** At most 128 directory descriptors stay open. A deeper directory is reopened from
  its nearest open ancestor, and checked again, when it is needed after its subtree. The
  depth is limited by neither descriptors nor `PATH_MAX`.
- **Order.** Entries are visited in byte order of their names (the standard leaves the order
  open).
- **Loops.** A directory that is one of its own ancestors (with `-L`) is reported and not
  entered; the exit status becomes 1.
- **Errors.** A file or directory that cannot be examined or read is reported, and the search
  goes on.
- **`-links`.** The file-system layer gives no link count from a name. With `-links`, a
  regular file, directory or FIFO is opened read-only and non-blocking to count its links.
  Symbolic links, devices and sockets are not opened (opening a device can act on it); they
  count as 1.

## Exit status

| Code | Meaning |
| --- | --- |
| 0 | Every operand was searched, all output was written, and every `-exec ... {} +` set exited 0 |
| 1 | A file could not be examined, a utility could not be run, an `-exec ... {} +` set exited non-zero, a loop was found, an output write failed (the search stops), or a usage error |

A closed output pipe ends the search through `SIGPIPE`.

## Not implemented

- `-atime` is refused: the file-system layer gives no access times.
- Locales: bytes are characters, and `-ok` accepts `y`/`Y` only.

## Verification

`cx apps/cxfind/tests/check-cxfind.cx --` builds `cxfind` and runs:

- **About 110 table cases.** Expected outputs come from the standard's text. They cover every
  primary and operator above, operands, `-H`/`-L`, `-prune` and `-depth`, `-exec` with both
  terminators, and `-ok` with its answers and errors.
- **Generated cases:**
  - a 2100-level tree (pathnames over 4200 bytes; a sibling at level 50 whose directory must be
    reopened after the descent);
  - `-exec ... {} +` over 3000 long names (several sets, each name once);
  - `-print0`;
  - a symbolic-link loop under `-L`;
  - an unreadable directory;
  - a directory swapped for a link to `/etc`, or for another directory, while the search runs;
  - `-xdev` and `-mount` at `/dev/pts` when it is a separate file system (otherwise these are
    printed as SKIP).
- **Comparison with `/usr/bin/find`.** When it exists, the table is also run with it, compared
  as sorted lines, and printed as `RECORD` lines only. With GNU find 4.8 the differences are:
  - GNU's `-size` unit suffixes;
  - its `-perm` ignoring the umask for symbolic modes without `who`;
  - its day count for `-mtime -1`;
  - `-atime`;
  - its directory order inside one `-exec ... {} +` line and for `-ok` prompts;
  - message wording.
