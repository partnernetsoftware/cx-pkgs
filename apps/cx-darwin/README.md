# cx-darwin: macOS programs on Linux (x86_64 and arm64)

`cx-darwin PROGRAM [ARG]...` runs a program that `cx build -b osx/x86_64` produced on a Linux
x86_64 host, or one that `cx build -b osx/arm64` produced on a Linux arm64 host. The goal is cross-target testing: osx/x86_64 check suites and CLI tools run on
ordinary Linux CI machines, so macOS cells stop depending on Apple hardware. It is not a macOS:
there is no dyld, no frameworks and no GUI, and full macOS behaviour still has to be checked on
a real Mac (the M4 Pro).

It is a part of `cxsimu` (programs in user mode), like `cx-win32`, and not a whole machine like `cxemu`:
[section 0b of the cxemu PRD](../cxemu/prd/025-0b-whole-machine-or-program-only.md) says which tool is for what.

Clean room: written from public ABI facts only (xnu `syscalls.master` numbers, the `<sys/*.h>`
layouts, the Linux uapi). No Darling, xnulinux or Apple code, and no Apple binaries. Code:
`pkgs/vm/xnu.cx` (module `vm.xnu`); checks: `pkgs/vm/check-xnu.cx`.

Where cx-darwin sits in the macOS test flow, when a batch of tests may move to it and what stays
on a real Mac: [section 5c of the cxemu PRD](../cxemu/prd/305-5c-test-layers-and-macos-flow.md).

## Why it is small

cx-built Mach-O programs carry `LC_MAIN` and an `LC_LOAD_DYLIB` of libSystem only to satisfy
the macOS loader. Almost all of them bind nothing and reach the kernel by number (`syscall`
with class 2 in `%eax`). Across the 170 cx-pkgs checks built for osx/x86_64 (cx 0.5.136), the
only libSystem imports are `___error`, `clock_gettime`, `nanosleep`, `fork` and `time`, through
the GOT. So the runner:

1. maps the segments at their link addresses (above 4 GiB; the loader sits at 0x400000),
2. runs the bind opcodes and points those GOT slots at its own functions (the x86_64 Darwin
   calling convention is SysV, as on Linux),
3. turns on Linux **Syscall User Dispatch** (`prctl(PR_SET_SYSCALL_USER_DISPATCH)`, Linux 5.11+)
   for everything outside [0, 4 GiB), so each Darwin `syscall` raises SIGSYS,
4. calls the entry like dyld does: `main(argc, argv, envp, apple)`, with argv, envp and apple[]
   laid out back to back as the kernel does (cx finds `executable_path=` by walking past envp).

The SIGSYS handler translates the call (numbers, flags, errno, `stat64`, `getdirentries64`,
sockaddr `sa_len`, `msghdr`/`cmsghdr`, termios, pty ioctls, wait status and options, signal
numbers and masks, `sysctl`) and returns the Darwin way: result in `rax`/`rdx`, carry flag set
on error. The program runs natively; only system calls pay the signal round trip.

Signals: `__sigaction(handler, tramp)` is kept per Darwin signal. The Linux signal enters the
runner, which calls `tramp(handler, 1, sig, siginfo, uctx)` with Darwin-shaped siginfo and
ucontext. The program's `sigreturn` (184) traps back and the runner resumes the interrupted
context (registers, mask, FP state) from inside the SIGSYS frame.

Children: Linux does not carry Syscall User Dispatch across `fork`, so every fork child turns
it on again. `execve` of another x86_64 Mach-O re-enters the runner. With the binfmt_misc entry
from `cx-darwin --binfmt-rule RUNNER` registered, the kernel starts every x86_64 Mach-O through
the runner, and a `cx ... -o OUT` run by the program gets `-b osx/x86_64` added, so tools that
a check builds are macOS builds too, as on a Mac (`XNU_CX_NATIVE=1` turns that off).

Debugging: `XNU_TRACE=1` prints every call; `XNU_UNK=FILE` appends the number of each call with
no translation (it returns ENOSYS) and each unknown import.

## arm64 hosts

Linux has no Syscall User Dispatch on arm64, so the loader patches every `svc #0x80` word in the
program's executable segments to `brk #0xd4` (same size) before it first runs, and again in code
the program makes executable later (its signal thunk page, at `mprotect`). SIGTRAP then does what
SIGSYS does on x86_64: x16 is the call number, x0..x5 the arguments, the result goes to x0/x1
with PSTATE.C set on error. The translation layer is shared; it uses only system calls both
Linux architectures have (`openat`, `newfstatat`, `pipe2`, `clone`, `dup3`, `ppoll`, `pselect6`,
`prlimit64`, ...), with numbers, `O_DIRECTORY`/`O_NOFOLLOW` and the `struct stat` layout picked
for the host. Segments are mapped in whole host pages (the ubuntu-24.04-arm kernel's pages are
larger than Darwin's 16 KiB alignment). check-xnu passes on the CI job's ubuntu-24.04-arm leg.

## osx/arm64 on x86_64 hosts (soft CPU)

`pkgs/vm/xnuemu.cx` (vm.xnuemu) runs osx/arm64 programs on the `vm.a64` software CPU in user
mode. The loader maps the program as usual; one RAM window makes guest addresses host addresses,
so system calls take guest pointers unchanged. The CPU runs at EL1h with the MMU off: `svc` takes
the exception to a vector page holding `hvc #0; eret`, the HVC callback translates the call
through vm.xnu (carry set in SPSR on error) and ERET resumes the program. libSystem imports bind
to stubs `movz x16, #k; hvc #0; ret`. Caught signals are marked pending by the host handler and
delivered between instruction batches (right after a system call returns) with a Darwin arm64
signal frame on the program stack; sigreturn restores registers, FP/SIMD state and mask.
`XNU_A64RING=1` prints the last 256 PCs and the registers when the program faults.

Local run (x86_64, cx 0.5.136): of 191 checks that pass natively on Linux, 151 pass built as
osx/arm64 on the soft CPU. Most of the rest time out (the interpreter runs ~30 MIPS; the a64
block translator is the planned speed-up); sigaltstack is not emulated yet. The first run found a
real arm64 bug: cxawk's `char s[1]` struct hack trips arm64 bounds checks (fixed on main).

## Status (12-18, cx 0.5.136, x86_64 Linux 6.18 container)

Every `check-*.cx` under pkgs/, apps/ and tests/ plus the std tests that
`facts/std-tests-manifest.tsv` runs on osx_x64 (212 files), each built for lnx/x86_64 and for
osx/x86_64, both run (the osx one under cx-darwin, registered with binfmt_misc), `cx` on PATH:

| | std | pkgs | apps | tests | all |
|---|---|---|---|---|---|
| pass natively on Linux | 38 | 118 | 34 | 3 | 193 |
| of those, also pass as osx/x86_64 | 35 | 118 | 34 | 3 | 190 (98%) |

The 3 left cannot pass on a Linux host by design: `check-darwin-fs-dl` and `check-tty-noecho`
call into Apple's dyld shared cache through sys.dl (Apple code, not on Linux), and
`check-sig-number` compares with the host's `kill -l`, which prints Linux numbers.

Signals that arrive while the runner executes a blocking call (wait4, read) interrupt it as on
macOS; the program's handler runs nested and its sigreturn resumes the translation.

Without the binfmt_misc entry the runner still works, but tools that a check builds stay Linux
builds (host tools could not start macOS ones), so those checks test less.

## Known stdio limits

Output a guest program prints through its own static libc is written when the program flushes, like on a pipe.
If a program prints through its own libc and closes stdout or stderr through the imported fclose, output still held in the guest buffer can be lost.

## Next

- Speed for osx/arm64 on x86_64: switch to the a64 block translator when it lands.
- osx/x86_64 on arm64 hosts: the same user-mode scheme on `vm.x86`.
- sigaltstack in the soft-CPU path.
- Windows hosts: no Syscall User Dispatch; route through the soft CPU or a binary rewriter.
- Threads (`bsdthread_create`), kqueue, `proc_info` when cx's macOS runtime starts using them
  (it does not today); a synthetic libSystem cache for programs that use `sys.dl`.
