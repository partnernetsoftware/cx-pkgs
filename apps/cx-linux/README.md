# cx-linux

Run static Linux AArch64 executables built by cx on Linux x86_64. The runner
selects the CPU from the ELF header. Use it with programs you trust and run
it with the file descriptors, working directory, and environment you want
the guest to inherit.

From the repository root, using the released compiler:

```sh
sh /path/to/cx.com build -b lnx/x86_64 -o cx-linux \
    apps/cx-linux/cx-linux.cx apps/cx-linux/syscall-names.cx
sh /path/to/cx.com build -b lnx/arm64 -o hello apps/cx-linux/tests/hello.cx
./cx-linux ./hello
sh /path/to/cx.com -run apps/cx-linux/tests/compare.cx -- /path/to/cx.com /path/to/results
```

The comparison script builds each test for lnx/arm64 and lnx/x86_64 and runs
the guest in both the default block-translator mode and the interpreter mode
(`CX_LINUX_INTERPRET=1`), comparing status, stdout and stderr. Small hand
checked comparison programs cover exit status 7 and -5, a missing file, an
argument with a space, 40 KB of output and hello.

The command returns the program's exit status. An unimplemented Linux call
prints its name, or its number if unknown, on stderr and ends the whole guest
run with status 125. Load failures return 126. A guest CPU fault (unmapped or
read-only page, or another CPU exception) prints a diagnostic and returns 126.
Incorrect usage returns 2.

The first backend accepts static, little-endian ELF64 ET_EXEC images.
The interpreter runs additional guest threads in the same host process.
Thread scheduling is cooperative across syscall boundaries and instruction
budgets. A blocking host file operation can block every guest thread. Futex
WAIT and WAKE target the threads of one guest process. Signal probes and
default process signal actions are available through tgkill. Linux guest
signal handlers, dynamic linking and running x86_64 guest images are outside
the current implementation. Set `CX_LINUX_INTERPRET=1` on the runner to
reproduce CPU failures with the interpreter.

## Syscall pointers and layouts

The runner keeps a page map of the guest arena and checks every pointer passed
by a guest syscall before touching it or giving it to a host call: the access
direction must be allowed by the current mapping, and a bad or unmapped
pointer returns `-EFAULT` (or `-EINVAL` where Linux rejects the argument)
without killing the runner. The host page protections mirror the guest map,
so a guest CPU access to an unmapped or read-only page traps and is reported
as a guest CPU fault instead of killing the runner with SIGSEGV.

ARM64 and x86_64 differ in the values of `O_DIRECTORY`, `O_NOFOLLOW`,
`O_DIRECT`, `O_LARGEFILE` and `O_TMPFILE`. `openat` and `pipe2` translate
those bits (and `symlinkat`, `linkat`, `renameat`, `renameat2`, `mkdirat`,
`unlinkat`, `readlinkat`, `newfstatat` and `openat` take checked guest paths).
`fcntl` `F_GETFL` and `F_SETFL` translate the same status flag bits. `stat`
and `fstat` convert the record fields between the ARM64 generic layout and the
x86_64 layout. `getcwd` returns the pathname length including the trailing NUL
byte on success (matching the raw Linux syscall ABI; the C library wrapper
returns the buffer pointer).
`ioctl` accepts the terminal requests TCGETS, TIOCGWINSZ and FIONREAD with
checked buffers and returns `ENOTTY` for other requests. Partial handlers
still call the unimplemented-call path (status 125) for unsupported
operations such as other `fcntl` commands, other futex operations, unsupported
clone flag combinations, or unsupported mmap cases; the caller sees the
missing-call name. Fixed-address mmap, MAP_FIXED_NOREPLACE, partial munmap
and heap break shrinking are implemented over the page map.

## Missing calls across fork and exec

An unimplemented call prints its diagnostic before terminating the run. Forked
and exec'd guest processes are host processes with a shared notification socket
created by the top-level runner. A missing call in any descendant writes a
notification byte before exiting; the top-level runner owns the read end with
SIGIO and also drains it before exiting, so it exits with status 125 even when
its guest is blocked in a host call such as `read`, even when the parent exits
via `exit` or `exit_group` without waiting, and when the guest is all-blocked
in a futex wait. Guest `exit` (on the last thread) and `exit_group` wait for
forked and exec'd children before the top-level run ends, so a child cannot
report a missing call after the top-level status was already returned. A guest
that exits normally with status 125 does not write a notification and is not
mistaken for a missing call; status 125 is therefore also a valid guest exit
status, but a missing call always prints its diagnostic.

## Host environment limits

The runner reserves a 64 GiB guest address window (`ARENA = 1 << 36`) and
passes host process calls through for file descriptors, environment, working
directory, credentials, process limits and signals. `RLIMIT_AS` and other
limits therefore apply to the runner process and include that address window;
a guest that lowers `RLIMIT_AS` below the reservation can still fail
allocations the runner itself makes. `/proc/self` generally names the runner
process, with `/proc/self/exe` translated to the guest executable path. Guest
process ids are the host pids of the runner processes. The runner keeps
internal notification socket descriptors at numbers 200 and above, rejects
guest descriptor calls targeting them with `-EBADF`, and uses SIGIO internally
for missing-call notification; guests should not rely on SIGIO delivery
through tgkill. If all
guest threads block in futex waits with no timeout and no pending wake, the run
ends with diagnostic `cx-linux: all guest threads are blocked` and status 126
after any forked or exec'd children have finished; while a child process is
alive the runner waits for it so a child's missing call still ends the run
with status 125.
