# Ports gap report, 2026-12

> Historical snapshot (2026-12): the batch7 ports (`zstd`, `xz`, `sqlite3`, `zword`) were
> originally written against the retired `unisacc 0.2.16` floor. The current `cx-pkgs` floor is
> signed `cx v0.5.123` (see `ports-floor.tsv`), and `DEVSVC-FRM-ROOT` below is historical
> (`unisacc` has been archived and superseded by `cx`).

This report records the library and tooling gaps they exposed. Each row names the owner layer and
the temporary workaround that lives in the port today.

| id | need | workaround in the ports | owner |
| --- | --- | --- | --- |
| INLINE-ASM-SIMD | Hot loops cannot use `__asm__` or SIMD builtins; basic `__asm__` is a named refusal and `as -b osx/win` is not implemented, so six-target ports stay portable | 64-bit bit containers, table-driven CRC, unrolled loops | cx |
| BITREADER | No forward/backward bit-container reader in std | private readers in `ports/zstd` and `ports/xz` | ext |
| XXH64-FSE-HUFFMAN | No xxh64 in `pkgs/crypto`; no FSE/Huffman table builder in `pkgs/textx` | zstd implements XXH64, FSE and Huffman; xz reuses `crypto.sha256` | ext |
| ENDIAN-HEX-PARSE | No bounded u16/u32/u64 little/big-endian readers, u64 lowercase hex output or parse_u64 | sqlite3 and zword hand-write be/rd helpers, `put_hex`, `parse_u64` | cx |
| TEXT-CASE-ORDER | `text.text` has no case-insensitive compare and no lexical ordering compare | sqlite3 hand-writes `ci_same` and `name_lt` | cx |
| SORT-GENERIC | No generic stable sort over a comparison function | zword hand-writes a merge sort | ext |
| CXROOT-CLI-ROOT | No `--root` or `CXROOT` for scripts run outside the checkout root; module resolution follows the script directory | sqlite3 fixture builder used a temporary symlink tree with relative DIR rows | cx |
| DOUBLE-BE-FMT | No double big-endian bit conversion and no integral-REAL formatting helper | sqlite3 reverses bytes by hand and appends `.0` to `%g` | cx |
| DEVSVC-FRM-ROOT | `devsvc f rm` roots at the unisacc checkout, so it cannot remove files in a sibling cx-pkgs checkout | zword used a temporary in-repo cx script to remove its scratch file | devsvc |
| STACK-GATE-AGGREGATE | `check-port-stack` rejects a single local array over 32768 bytes but not an aggregate frame | the hex-bytes check held 8K+16K+16K+12K locals; its win/arm64 run faulted with -1073741795 until the buffers became static | tooling |
| HARNESS-STDIN-LARGE | `ph_run` fills the stdin pipe before the child runs, so a fixture larger than the pipe capacity deadlocks | zstd moved its 1.5 MiB stdin cases to file inputs | tooling |
| HOST-TOOL-IN-CHECK | checks cannot depend on host tools such as `xz -t` or `zstd`; native runners do not have them | xz removed the host `xz -t` assertion and keeps system interop as local evidence only | tooling |
| WIN-FIFO | A Windows FIFO is a marker file opened through a named pipe: stat reports kind p, mkfifo and open work for one reader and one writer; O_RDWR (-EINVAL), O_NONBLOCK, several readers at once and poll on the pipe end are not done | needs a pipe server that keeps instances open for a second reader, nonblocking connect on the writer side, and the poll adapter to accept a pipe fd; the marker format stays | std |
| WIN-PIPE-NONBLOCK | `sy_pipe2(..., SY_PIPE_NONBLOCK)` is -ENOTSUP on Windows (plain `sy_pipe2` and SY_PIPE_CLOEXEC work) | needs PIPE_NOWAIT through SetNamedPipeHandleState on both ends and the prelude read/write mapping ERROR_NO_DATA to EAGAIN | std |
| WIN-SPLIT-WRITES | The Windows process adapter cannot schedule split writes to a child's stdin, so gzip-check's "live short reads" case reports UNVERIFIED | needs `sy_proc_run` to expose a write-then-delay stdin schedule on Windows (a writer thread or overlapped WriteFile with a sleep between chunks); the POSIX adapter does it today | std |
| WIN-CWD-LONG-CHILD | a child started while `sy_chdir` holds a working directory of 260 bytes or more (std's logical working directory) starts in the real working directory, not the logical one; relative names it is given resolve elsewhere. `sy_chdir` itself, `sy_cwd` and every relative std path call follow the logical directory (check-long-path) | CreateProcess and SetCurrentDirectory both stop at MAX_PATH, so the child needs either the longPathAware manifest plus LongPathsEnabled, or std converting relative arguments before the spawn; neither is in std yet | std |
| WIN-CXFIND-ATTR | with `sy_link`, FIFOs and symlinks available the shared cxfind fixture now builds on Windows and 14 cases fail there: `-links 1` and `-links 2` (the run times out at 30 s: cxfind opened the fixture's FIFO to count its links, and a Windows FIFO opened for reading waits for a writer, WIN-FIFO; cxfind now counts a Windows FIFO as 1 without opening it, so these two come off the skip list with the others, in one change, because a test line cannot be deleted without registered replacement rows), `-perm` in all its forms, `-nouser`, `-nogroup`, and `-L -type l` for a dangling link; they stay skipped with a SKIP line | trace each on a windows-11-arm runner: the `-links` timeout first (a hard-linked file read through `sy_lstat`), then read the mode layer (pkgs/posixns, the chmod builtin) in cxfind for `-perm`, uid and gid 0 for `-nouser` and `-nogroup`, and the reparse target for a dangling link; each fixed case leaves the list in apps/cxfind/tests/check-cxfind.cx | apps, std |
| WIN-FORK | `sy_fork` is -ENOSYS on Windows; 17 files call it, almost all test servers started as a forked child (px, http, net, rfb checks), plus cx-ctr, cxemu guest helpers and two uses in cxsh | the callers need a re-exec form: start this program again with a role argument through `sy_proc_spawn`, passing the listening socket or pipe as an inherited descriptor (the fdmap in `sy_spawn_t`); the plan is a `sy_fork_exec(role)` helper in std/sys/proc.cx that every test server uses, so the same source runs on every target | std, apps |
| WIN-RLIMIT | `sy_getrlimit` and `sy_setrlimit` are -ENOSYS on Windows; no program outside std calls them, cxsh `ulimit` is a known break | the closest objects are a job object (process count, committed memory, CPU time) and the stack size in the PE header; the plan is to map `ulimit -u`, `-v` and `-t` to job-object limits on the current process tree and report the rest as unlimited | std, cxsh |
| WIN-PGROUP | `sy_setpgid`, `sy_getpgid`, `sy_tcsetpgrp` and wait on a group are -ENOSYS; Windows has no process groups and no controlling terminal | `sy_setsid` returns the process id and `sy_chown` accepts the single owner (uid and gid 0); for groups the plan is a job object per group: setpgid assigns the process to the group's job, kill of a negative pid terminates the job | std, cxsh |
| WIN-SIGNAL-GENERIC | `sy_signal(pid, sig)` on Windows reaches only a process that handles SIGTERM (named event, check-sigterm-child); every other signal is -ENOSYS | cxsh's `sh_signal` already implements the rest (probe for 0, STOP/CONT/TSTP/TTIN/TTOU through NtSuspendProcess and NtResumeProcess, other signals end the process with status 128+SIG) together with job-table bookkeeping; the plan is to move the std part into `sy_signal` and have cxsh call it and keep only the bookkeeping | std, cxsh |

The inline-assembly gap is the load-bearing one for the owner's "asm
optimization" direction.  Until cx gains inline asm or the assembler covers
Mach-O and COFF, a six-target port can only approximate assembly-level work in
portable cx.  The zstd and xz ports already use the strongest portable
techniques available today.
