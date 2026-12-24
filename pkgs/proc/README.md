# pkgs/proc

`proc.psparse` and `proc.sysprofile` read process tables. `proc.super` is the worker supervisor
of the multi-process base (company-dev-hub PR 9, "Multi-process base: proposed interface").

## proc.super

The supervisor owns the listening sockets and starts N copies of a program with those sockets and
a control channel (`ipc.chan`) inherited. All workers accept from one queue on every OS, so a
reload loses no connection: the new set starts and says ready, the old set is told to drain, and
what waits in the kernel queue is accepted by whoever is accepting.

- crash: restart with back-off (min doubling to max, reset after `stable_ms` alive), one log line
  per event
- `sup_reload`: new generation, switch when it is ready, abort (old set stays) when it is not
  ready within `ready_ms`
- `sup_stop`: drain, kill after `drain_ms`, then `on_done`
- worker side: `wrk_init`, `wrk_attach`, `wrk_ready`, `on_drain`

Checks: `check-super.cx` runs real worker processes (the check program started again) under
client load: kill -9, crash loop, reload under a steady stream with every request answered once,
aborted reload, stop with a worker that ignores drain. `check-super-httpd.cx` does the same with
net.httpd as the worker: each worker serves the supervisor's listener with `hs_listen_on`, steps the
server from a timer on its control loop, and on drain calls `hs_drain` (no new connections, the open
ones are answered and closed) and exits when `hs_open_conns` is 0. Do not call `hs_close` as the
drain: it closes the connections it has accepted, and a reload then loses requests.

Windows: no descriptor table to map sockets into, so the supervisor starts the program again with
`CX_WORKER_BOOT=<port>:<token>`. `wrk_init` connects to that loopback listener, proves itself with the
token, and receives the listeners with `sy_fd_recv` (`WSADuplicateSocket`); the same connection is the
control channel. The handshake runs on the supervisor's loop (it never waits for a slow worker); a
worker that does not connect within 10 s is ended and restarted with back-off, a listener that is gone
fails the start at once. Kill and wait for a worker use `sy_signal(pid, 9)` and `sy_wait_status` on a child of
`sy_proc_spawn`. There is no SIGHUP on Windows: reload there is `sup_reload` from the program.

Child exit and the signals of `cfg.signals` are heard through `sy_aio_child` and `sy_aio_signal`: an idle
supervisor wakes for nothing (`sup_info_t.polling` is 0). Only a worker or signal the loop cannot watch
is polled every 20 ms (`polling` is 1).
