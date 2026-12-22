## 5b. Windows user mode track (cx-win32)

Owner idea (2026-12-22): most Windows programs we test are user-mode programs. A VM image boots
a whole operating system before the program starts; here the program is loaded directly and the
kernel services, the system DLLs and the environment are ours. Same kind of thing as a VM image,
a different way of loading it. Aims: the fast check for micro versions (below a release, on our
own machines), fewer Windows CI runners, and a small Windows computer an agent can operate.

- **Three layers, each usable alone.** K: loader and kernel services (PE images, relocations,
  imports, TEB/PEB, memory, files, processes, handles, exceptions). E: the environment and the
  system DLLs, written in cx from the public documentation (kernel32, UCRT, ws2_32, then
  advapi32 and the registry); this layer decides how many programs run. D: windows, drawing and
  input (user32, gdi32) drawn into a framebuffer that cxemu's KVM control and MCP tools already
  drive, so `screenshot`, `key`, `pointer` and the a11y verbs work as they do on a VM.
- **Honesty rule.** No function, flag or information class returns a made-up answer: what is not
  implemented ends the run with `cx-win32: unimplemented DLL!Name` and status 125. A pass here
  is a pre-check; the native Windows job stays the proof until the difference list is empty.
- **Yardstick.** `apps/cx-win32/fixtures/native-pass.txt` lists the checks that pass on the native Windows
  CI job; `wincheck` runs them here, and each known difference carries its reason in that list.
  A marked check that starts to pass fails the run until its mark is removed.
- **Environment as an image.** An environment is a directory (files, later the registry hive
  and settings) plus mounts. It is made once (`wincheck --mkroot`), copied or forked per run like
  a VM snapshot, and holds no host paths. The same commands and MCP tools are meant to address
  a light environment and a full Windows VM, so a test can move between them (`--isolate` of 5a).
- **No Wine code.** Public documentation and principles only, as for QEMU (plan 7.5).
- **Next.** K: threads, named pipes with overlapped I/O, console events, pseudo consoles on a
  host pty. E: process tokens, registry, more of advapi32. D: first window on the framebuffer.
  Then win/arm64 images on arm64 Linux hosts, and x86_64 images on arm64 through the soft CPU,
  as cx-darwin does.
