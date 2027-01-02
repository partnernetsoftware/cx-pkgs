# Linux user-mode runner

`cx-linux.cx` contains the command, loader, CPU backend, page map and dispatch.
`syscall-names.cx` supplies the diagnostic table.
The command accepts an executable path followed by its arguments. The ELF
loader reads the 64-bit little-endian header, validates the program headers
and selects the execution backend by e_machine. The first backend is AArch64
on Linux x86_64. A later x86_64 backend uses the same command and ELF parser.
The initial target is a static ET_EXEC image. The loader maps PT_LOAD data,
zeros BSS, and builds the Linux entry stack with arguments, environment and
auxiliary vectors before entering at e_entry.

The AArch64 backend follows the vector and callback structure in vm.xnuemu.
It registers guest RAM with vm.a64 and attaches vm.a64bt. SVC reaches the
vector's HVC callback, which reads the Linux call number from x8 and the
arguments from x0 through x5. ERET resumes at the next guest instruction.
An address window keeps the ELF link addresses independent of the runner's
address space. Host calls receive translated pointers.

A page map records the guest permissions and presence of every 4 KiB page.
Loader mappings, mmap, brk and unmap update both the host protection and the
page map. Every syscall pointer is checked against the map in the
required direction before the runner reads or writes it or passes it to a host
call, so a bad pointer returns -EFAULT rather than crashing the runner. The
guest CPU runs at EL1 with the MMU off; its direct host accesses therefore use
the mirrored host protections, and a SIGSEGV handler reports a guest CPU fault
and ends the run with 126 instead of the runner dying by SIGSEGV.

The Linux syscall dispatcher keeps ARM64 numbers at the guest boundary.
Calls with matching layouts delegate to Linux host calls. Calls with
different layouts or constants convert explicitly: stat records between the
generic ARM64 and x86_64 forms, open, pipe2 and fcntl status flags for
O_DIRECTORY, O_NOFOLLOW, O_DIRECT, O_LARGEFILE and O_TMPFILE, and getcwd
returns the pathname length including the trailing NUL byte (matching the raw
Linux syscall ABI). The dispatcher returns raw negative Linux errno values in x0.
Process state owns the guest address window and file descriptors. A thread
owns CPU state, TLS and the clear-TID address. The scheduler switches at
instruction budgets and futex waits, with the primary CPU using the block
translator when available. Fork copies process state, and exec re-enters the
runner with a new image, retaining the host PID and the descriptors that
survive host exec.

The top-level runner creates a notification socket inherited by fork and exec,
and refuses guest descriptor operations targeting those internal descriptors.
A descendant reporting an unimplemented call writes one byte to it; the top
runner owns the read end with SIGIO and terminates with status 125. A forked
child also marks a shared page. Guest exit and exit_group wait for forked and
exec'd children and check the notification socket before ending the run, and
blocked host calls are interrupted by the notification signal. A guest's own
exit code 125 is not used as the missing marker, so only a reported
unimplemented call prints the diagnostic and uses the missing-call path.

A known unimplemented call prints its Linux name on stderr. An unknown
number prints the number. Either case terminates with status 125, including
when reported by a guest thread, a forked guest, or an exec'd guest. Load
failure and guest CPU faults return 126. The comparison tests check status
and output in both translator and interpreter modes; a missing call prints
its diagnostic and cannot count as a pass.
