# `cxpax`

`cxpax` is POSIX pax written in pure `cx` from the text of IEEE Std 1003.1-2024 (the `pax`
utility page), with a small tar front end. Extraction is built to be safe on untrusted
archives (see Safety).

```
cx apps/cxpax/cxpax.cx -o cxpax
./cxpax [-cdnv] [-f archive] [-o options] [-s replstr]... [pattern...]               list
./cxpax -r [-cdknuv] [-f archive] [-o options] [-p string] [-s replstr]... [pattern...]
./cxpax -w [-dvXz] [-H|-L] [-b blocksize] [[-a] [-f archive]] [-o options] [-s replstr]... [-x format] [file...]
./cxpax -rw [-dklnuvX] [-H|-L] [-p string] [-s replstr]... [file...] directory      copy
./cxpax tar {c|x|t}[vzfpk] [archive] [-C dir] [file...]
```

## Formats

| Format | Read | Write |
| --- | --- | --- |
| ustar (POSIX) | yes, including the 155-byte prefix | `-x ustar` |
| pax (ustar with typeflag `x`/`g` extended headers) | yes | `-x pax`, the default |
| GNU long names and links (typeflag `L`/`K`), old GNU magic, base-256 numbers | yes | no |
| v7 headers (no magic; a name ending in `/` is a directory) | yes | no |
| cpio | no (`-x cpio` is refused) | no |
| gzip (`-z`) | yes, detected without `-z` too; several gzip members are fine | yes, one gzip member per MiB of archive |

- **Extended header records.** Read and written: `path`, `linkpath`, `size`, `mtime`, `uid`,
  `gid`, `uname`, `gname`. Also read: `atime`. `hdrcharset` (`BINARY` is written for names
  that are not UTF-8), `charset`, `comment`, `ctime` and unknown keywords are accepted and
  ignored. A zero-length value removes a value.
- **Precedence.** Values are applied in the standard's order: `-o delete=`, `-o keyword:=value`,
  typeflag `x`, `-o keyword=value`, typeflag `g`, the ustar field.
- **When records are written (pax format).** An extended header is written only when a value
  does not fit the ustar header:
  - a name that cannot be split into prefix and name, or holds bytes outside the portable set;
  - a link name over 100 bytes;
  - a size over 8 GiB - 1;
  - an ID over 2097151;
  - a user or group name that is not letters and digits only;
  - an mtime out of range or with a fraction.
- **ustar refusals.** With `-x ustar`, a file whose name or link name does not fit, or that is
  larger than 8 GiB - 1, is reported and not archived.
- **Checksums.** Both the unsigned and the signed header checksum are accepted.
- **Unknown types.** An unknown typeflag is extracted as a regular file, with an error.
- **End of archive.** The archive ends at two zero blocks. A missing end is reported.
- **Blocking.** Output is padded to a multiple of the block size: `-b`, else 10240 bytes for
  ustar and 5120 for pax. `-b` must be a multiple of 512, up to 1 MiB.
- **Seeking.** Member data that is not needed (list mode, members not selected) is skipped
  with a seek when the archive is a regular file, so a 9 GiB member costs nothing to list.

## Options

| Option | Meaning |
| --- | --- |
| `-r`, `-w` | Read, write; both: copy; neither: list |
| `-f archive` | The archive (default standard input or output) |
| `-v` | List mode: an `ls -l` style table; other modes: names on standard error |
| `-z` | gzip |
| `-c` | Select every member except those matching the patterns |
| `-d` | A directory matches only itself, not its hierarchy |
| `-n` | Each pattern selects only the first member it matches |
| `-k` | Do not overwrite existing files |
| `-u` | Read: replace only older files. Copy: likewise. Write with `-a`: skip files not newer than the archived member |
| `-a` | Append to the archive named by `-f` (not compressed); the format must match `-x` |
| `-b blocksize` | Output block size |
| `-x pax`, `-x ustar` | Output format |
| `-H`, `-L` | Follow symbolic links on the command line / everywhere (loops are detected and stop the run) |
| `-X` | Do not descend into directories on another device |
| `-l` | Copy mode: hard links to the sources where possible |
| `-p string` | `a` (no access time), `m` (no modification time), `o` (owner), `p` (mode bits), `e` (everything) |
| `-t` | Write and copy modes: give each file and directory read its access time back afterwards (where std can set times: not on Windows; macOS keeps microseconds) |
| `-s /old/new/[gpsS]` | Rename names with a BRE (`&`, `\1`..`\9`); the first expression that matches wins; `p` writes `old >> new` to stderr; `S` also renames symbolic link contents. A name renamed to "" is skipped |
| `-o options` | `delete=pattern`, `exthdr.name=` (`%d %f %p %%`), `globexthdr.name=` (`%n %p %%`), `linkdata`, `times` (pax format: `atime` and `mtime` records for every member; ustar has no place for them), `invalid=` (accepted; names with NUL bytes are always bypassed), `keyword=value` (global headers in write mode), `keyword:=value` (per file) |
| `--allow-absolute`, `--allow-dotdot` | Extension: extract absolute names and names with `..` |

- **Patterns.** Patterns use the filename-expansion rules: `*`, `?` and brackets (with `!`,
  ranges and `[:class:]`) never match `/` or a leading `.` of a component, and `\` quotes. A
  pattern that matches a directory selects its whole hierarchy. A pattern that matches
  nothing is reported, and the exit status is 1.
- **Write and copy modes.** Without file operands, these modes read one name per line from
  standard input. Directories are written in byte order of names. Directories in the archive
  get a trailing `/`. A second name of a file already archived (same device and inode) is
  written as a hard link.
- **Extracted files.** Their modification time is restored, and so is the access time when the
  archive has one; `-p m` and `-p a` turn these off. The mode is the archived mode less the
  umask, or the full mode with `-p p`.
- **Owners.** With `-p o` or `-p e`, owners are looked up by name in `/etc/passwd` and
  `/etc/group`, then by number.

The tar front end runs when `cxpax` is called as `tar` or with `tar` as its first operand:
`c` (write, pax format), `x` (read), `t` (list), with `v`, `z`, `f archive`, `p` (mode bits),
`k`, and `-C dir`. The archive name stays relative to the starting directory.

## Safety

Reading an archive never writes outside the destination, whatever the archive holds:

- **Names.** Names starting with `/` are refused (`--allow-absolute` to permit). Names with a
  `..` component are refused (`--allow-dotdot`). `.` and empty components are dropped. A name
  with a NUL byte is skipped. The checks apply after `-s`.
- **Symbolic links are never followed.** Every directory on the way to a member is opened
  from the destination root with `O_NOFOLLOW`, and missing ones are made. A symbolic link on
  the way, one planted by an earlier member or one already in the destination, makes the
  member an error.
- **Existing entries are replaced, not written into.** An existing entry at the member's place
  is removed (an empty directory too), and the file is created with
  `O_CREAT|O_EXCL|O_NOFOLLOW`. So a "link first, then write a file of the same name" archive
  replaces the link and leaves its target alone. Symbolic links themselves are created as
  stored, dangling or pointing outside, since they are never followed later.
- **Hard links.** A hard link must name a regular file (or hard link) extracted earlier in
  the same run. It is made with `linkat` without following. A link to a file that is outside,
  was already in the destination, or is a symbolic link member is refused.
- **Devices.** Character and block devices are never created; this is an error. FIFOs are
  created.
- **Set-ID bits.** `S_ISUID` and `S_ISGID` are set only with `-p p` or `-p e` and only when
  the owner was restored (`-p e`/`-p o`). By default the mode is the archived permission bits
  less the umask.
- **Directories.** Directories are made writable (0700) while they are filled; their modes
  and times are set at the end. Each directory is reopened with `O_NOFOLLOW` first, so a
  directory that a later member replaced with a link is skipped.

The destination is assumed not to be changed by someone else during the run: the checks
protect against what the archive does, not against a concurrent attacker.

## Exit status

| Code | Meaning |
| --- | --- |
| 0 | Every file or member was processed |
| 1 | Something could not be processed: a refused or failed member, a file not found, an unmatched pattern, a damaged archive, a write error; processing goes on where the standard says so |
| 2 | Usage error |

## Not implemented

- **Refused options:**
  - `-i` (interactive renaming);
  - `-o listopt=`;
  - the cpio format.
- **Not restored:** times and owners of symbolic links (no `lutimes`/`lchown` in the
  file-system layer).
- **Not converted:** names are bytes; no locale or charset conversion.
- **Not tested:** `-X` (it needs a second file system).

## Verification

`cx apps/cxpax/tests/check-cxpax.cx --` builds `cxpax` and runs:

- **About 115 table cases.** Each case uses archives made by an independent builder in the
  test (ustar, pax `x`/`g`, GNU `L`/`K`, base-256, v7, any typeflag, bad checksums, missing
  trailers). They cover:
  - every format feature above;
  - list output;
  - patterns, `-s`, `-c`, `-d`, `-n`, `-k`, `-u`, `-p`;
  - errors;
  - a negative control for every rule in Safety, each next to a case showing the allowed
    form works.
- **Round trips.** These go through pax, ustar, gzip, standard input and output, the tar front
  end, copy mode, a file list on standard input, `-b` and `-a`. The tree has sizes around 512,
  names of 99/100/101 bytes, prefix splits, paths over 256 bytes, UTF-8 names, long symbolic
  link targets, hard links, empty directories and modes. Contents, kinds, link targets, modes
  and mtimes must match. Writing the extracted tree again gives the same archive, byte for
  byte.
- **Large files.** A 9 GiB sparse file is written as a `size` record, and ustar refuses it. A
  sparse archive with a 9 GiB member is listed, and a member after it extracted, by seeking.
- **Interoperability with `/usr/bin/tar`.** GNU tar's ustar, pax, gnu and gzip archives are
  read, and cxpax's are read by GNU tar. This is printed as `RECORD` lines only.
