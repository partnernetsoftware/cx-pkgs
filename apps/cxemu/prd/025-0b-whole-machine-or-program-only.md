## 0b. `cxemu` and `cxsimu`: a whole machine, or only the program

**In short (owner, 2027-01-01).** The targets are osx, win and lnx, 64-bit, each on arm64 and x86_64: six.
What is tested decides the tool. Whether the processors are the same decides the speed.

| | `cxsimu`: only the program | `cxemu`: the whole machine |
|---|---|---|
| **Same processor** | runs natively, nothing to start: in general the fastest | with the acceleration of the host close to native; it has to start a system first and needs more memory |
| **Other processor** | the software CPU runs the program: slow | the software CPU runs the kernel and the whole system too: the slowest |

Use the hardware wherever it can be used, and software only where it cannot. The order of speed follows from the
design; it is not measured yet. What works today is in the table "What `cxsimu` runs" below.

Three kinds of tools run something that was made for another system or another processor. Keep them
apart: they differ in **who answers the program when it calls the system**.

| Kind | Tool | Who answers a system call | What must be installed |
|---|---|---|---|
| **Whole machine** | `cxemu` | the guest's own kernel; cxemu plays the hardware below it | a full system image (Linux, Windows, macOS) |
| **Container** | `cx-ctr` | the kernel of the Linux host; only the files and the view are separate | the files of an OCI image, no kernel |
| **Program only** (user mode) | `cxsimu`: `cx-darwin`, `cx-windows`, `cx-linux` (planned) | our own code, which carries the call over to the host | nothing |

**Two names that belong together (owner, 2027-01-01).** At the first mention in a text, write the kind beside the name.

- **`cxemu` (whole machine)** starts a complete machine with its own system inside.
  It is for our own development and research, as a parallel replacement for GitHub-hosted CI runners. It is not a mature
  product, and we advise others not to use it in products or commercially.
- **`cxsimu` (program in user mode)** runs a program of another system or another processor, and no other system is installed or started.

`cxsimu` is the name of the kind today and a command later: `cxsimu PROGRAM [ARG]...` will read from the
file which system and which processor the program is for, and hand it to `cx-darwin`, `cx-windows` or
`cx-linux`. The command comes when `cx-linux` works. The three keep their names, so no test and no script changes.

`cxsimu` is the idea of Wine: no other system is started, there is no guest and no virtual
machine. Say "runs under cx-darwin", never "in a macOS virtual machine".

**The processor is a second question.** It is the same for all kinds but the container:

- Program and host have the same processor: the code runs natively (a whole machine: with KVM accel, WHP, HVF or VZ).
- They differ: a software CPU (`vm.x86`, `vm.a64`) runs the code. It gives the same results and is many times slower.

The software CPU is shared by both kinds. So "arm64 on x86_64" says nothing about which kind is meant.

**Names of the parts.** One part of `cxsimu` for each system, not for each processor: `cx-darwin`, `cx-windows`,
`cx-linux`. The tool reads the processor from the file. `cx-windows` is the new name of `cx-win32` (owner, 2027-01-01):
many read "win32" as 32 bits, and it runs 64-bit programs. Until the rename is done, the folder and the program are
still called `cx-win32`. There is no `cx-win64`, `cx-lnx64` or `cx-lnx32`.

**What `cxsimu` runs (2027-01-01).**

| Program | Host | State |
|---|---|---|
| osx/x86_64 | Linux x86_64 | `cx-darwin`, native |
| osx/arm64 | Linux arm64 | `cx-darwin`, native |
| osx/arm64 | Linux x86_64 | `cx-darwin`, software CPU, slow |
| osx/x86_64 | Linux arm64 | not yet |
| win/x86_64 | Linux x86_64 | `cx-windows`, native |
| win/arm64 | Linux x86_64 | target about cx v0.5.167, after `cx-linux` |
| lnx/arm64 | Linux x86_64 | `cx-linux`, target about cx v0.5.166: static `cx` programs first (hello, files, processes, threads); all package checks about v0.5.167 |
| any of them | Windows or macOS | not yet |
| 32-bit programs | any | not planned: `cx` makes none. If old Windows programs are needed, they go into `cx-windows` |

The state column is not a pass rate. It says that programs of this kind run at all. Counted on `cx-pkgs` main `0307563a`:
osx/x86_64 on x86_64 Linux passes 305 of 526 checks, osx/arm64 on the software CPU 255 of 526; most of the rest is not
wired up yet. There are no counts yet for `cx-windows` and `cx-linux`.

**Speed (owner, 2027-01-01).** Both tools exist mainly to cut the time we wait in the queue of GitHub's runners.

1. Use the acceleration of the host wherever there is one. Without it, use the software CPU.
2. First make a program or system run correctly. Being slow is no reason to leave a combination out.
3. Then make it faster step by step, down to the level of the machine code that the software CPU runs.
4. A constant factor is acceptable, for example less than 2 times the real system. A combination above that stays in
   use, and its measured factor is written down as work to do.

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
and is still `cxsimu`: it starts `cx-windows`, no Windows. And a Windows or macOS guest can run
programs of another processor with its own translator (Rosetta, the x64 emulation of Windows); that is
a feature of the guest, not a tool of ours.

The order in which tests use these is section 5c.
