# Windows ConPTY behind sy_pty_* (MiniCon M2 G1)

Contract on Windows, and where it differs from POSIX ptys:

- `sy_pty_open` creates a ConPTY pseudo console of 24x80. `name` is `conpty:N`, not a path,
  and there is no slave: `SY_SPAWN_PTY` takes the master as `pty_fd` and needs inherited stdio
  and `pgroup == 0` (else -EINVAL); a non-master `pty_fd` is -ENOTTY. At most 16 at once,
  then -EMFILE.
- The master fd is a CRT descriptor over our overlapped end of the output pipe. `sy_read`,
  `sy_read_once`, `sy_read_full`, `sy_write`, `sy_write_all`, `sy_close` and `sy_fd_nonblock`
  look the fd up in the slot table; with no pseudo console open the lookup is one compare.
  POSIX targets compile none of it (Linux callgrind Ir equal to the previous commit).
- `sy_pty_resize` calls ResizePseudoConsole; rows and cols are 1..32767 (COORD is SHORT;
  POSIX: 1..65535). `sy_pty_size` returns the size last set (ConPTY has no query).
- Child exit is known from `sy_proc_wait`, not from the master. After the child exits a read
  drains the remaining output; the next read answers 0 (ERROR_BROKEN_PIPE) or, non-blocking,
  -EAGAIN while conhost keeps the pipe open; it never blocks for good.
- `sy_close(master)` closes our input-write end, then our output-read end, then calls
  ClosePseudoConsole, so conhost cannot block on unread output; a child still on the console
  is terminated.
- Pipes are two one-way named pipes (`\\.\pipe\cx-conpty-<pid>-<seq>-{i,o}`) created with
  FILE_FLAG_FIRST_PIPE_INSTANCE and an owner-only DACL. Each slot has its own OVERLAPPED and
  event per direction.

Tests: `std/sys/tests/check-conpty.cx` (native win_x64 and win_arm64 cells).
