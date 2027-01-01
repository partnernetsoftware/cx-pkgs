## 0b. `cxemu` and `cxsimu`: a whole machine, or only the program

Three kinds of tools run something that was made for another system or another processor. Keep them
apart: they differ in **who answers the program when it calls the system**.

| Kind | Tool | Who answers a system call | What must be installed |
|---|---|---|---|
| **Whole machine** | `cxemu` | the guest's own kernel; cxemu plays the hardware below it | a full system image (Linux, Windows, macOS) |
| **Container** | `cx-ctr` | the kernel of the Linux host; only the files and the view are separate | the files of an OCI image, no kernel |
| **Program only** (user mode) | `cxsimu`: `cx-darwin`, `cx-win32`, `cx-linux` (planned) | our own code, which carries the call over to the host | nothing |

**Two names that belong together (owner, 2027-01-01).** At the first mention in a text, write the kind beside the name.

- **`cxemu` (whole machine)** starts a complete machine with its own system inside.
  It is for our own development and research, as a parallel replacement for GitHub-hosted CI runners. It is not a mature
  product, and we advise others not to use it in products or commercially.
- **`cxsimu` (program in user mode)** runs a program of another system or another processor, and no other system is installed or started.

`cxsimu` is the name of the kind today and a command later: `cxsimu PROGRAM [ARG]...` will read from the
file which system and which processor the program is for, and hand it to `cx-darwin`, `cx-win32` or
`cx-linux`. The command comes when `cx-linux` works. The three keep their names, so no test and no script changes.

`cxsimu` is the idea of Wine: no other system is started, there is no guest and no virtual
machine. Say "runs under cx-darwin", never "in a macOS virtual machine".

**The processor is a second question.** It is the same for all kinds but the container:

- Program and host have the same processor: the code runs natively (a whole machine: with KVM accel, WHP, HVF or VZ).
- They differ: a software CPU (`vm.x86`, `vm.a64`) runs the code. It gives the same results and is many times slower.

The software CPU is shared by both kinds. So "arm64 on x86_64" says nothing about which kind is meant.

**Names of the parts.** One part of `cxsimu` for each system, not for each processor: `cx-darwin`, `cx-win32`,
`cx-linux`. The tool reads the processor from the file. "Win32" is the name of the Windows
interface; `cx-win32` runs 64-bit programs. There is no `cx-win64`, `cx-lnx64` or `cx-lnx32`.

**What `cxsimu` runs (2027-01-01).**

| Program | Host | State |
|---|---|---|
| osx/x86_64 | Linux x86_64 | `cx-darwin`, native |
| osx/arm64 | Linux arm64 | `cx-darwin`, native |
| osx/arm64 | Linux x86_64 | `cx-darwin`, software CPU, slow |
| osx/x86_64 | Linux arm64 | not yet |
| win/x86_64 | Linux x86_64 | `cx-win32`, native |
| win/arm64 | Linux x86_64 | target about cx v0.5.167, after `cx-linux` |
| lnx/arm64 | Linux x86_64 | `cx-linux`, target about cx v0.5.166, static `cx` programs first |
| any of them | Windows or macOS | not yet |
| 32-bit programs | any | not planned: `cx` makes none. If old Windows programs are needed, they go into `cx-win32` |

**Which one to take.**

| The question | Take |
|---|---|
| Does this program give the right result on the other system? | `cxsimu` |
| Does it work with the real kernel, a driver, a service, an installer, a desktop of that system? | `cxemu` |
| Does it work in another Linux distribution, on the same kind of processor? | `cx-ctr` |
| How fast is it? Threads, signals, signing, loading, limits? | the real system. Neither a software CPU nor `cxsimu` answers this |

A call that `cxsimu` does not have ends the run with status 125 and its name. That is
never a pass. No result of any of the three is a receipt for a release; that comes from the real system.

**Two places where the kinds meet.** `cxemu win32 PROGRAM.exe` shows a Windows program on a desktop
and is still `cxsimu`: it starts `cx-win32`, no Windows. And a Windows or macOS guest can run
programs of another processor with its own translator (Rosetta, the x64 emulation of Windows); that is
a feature of the guest, not a tool of ours.

The order in which tests use these is section 5c.
