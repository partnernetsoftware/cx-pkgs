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

## A web program on proc.super

`exweb.cx` (module `proc.exweb`) is the smallest complete web program on this base and `example-web.cx` runs it:
`cx -run pkgs/proc/example-web.cx -- 8080 4`. `check-example-web.cx` runs it with three workers on every target and
is what each statement below rests on. The shape a web base for a program such as acctbook starts from:

1. **One binary, two roles.** The supervisor starts the program again; a worker finds out with
   `getenv("CX_WORKER")` (or `wrk_init(&w) == 0`). The supervisor creates the listening socket
   (`sy_tcp_listen`), passes it in `cfg.listen_fd[0]`, and every worker serves it with `hs_listen_on` in
   `HS_SERVE_INLINE` mode, stepped by `hs_step` from a 2 ms timer of the worker's own `sys.aio` loop.
   (`check-example-web`: three workers answer, answers come from the workers' pids.)
2. **Shared state is shared memory or messages, not variables.** A worker is a process. For a counter or a
   small table: `sy_shm_create` in the supervisor (before `sup_new`, name passed in an environment variable the
   workers inherit), `sy_shm_open` + `sy_map_shared` in each worker. There are no atomics yet, so guard writes
   with `sy_flock(fd, 2)` / `sy_flock(fd, 8)` on the object's descriptor. (`/hit`: forty hits give each value
   from 1 to 40 once, whichever worker answered; the counter goes on after a reload.)
3. **Messages between processes: `wrk_send` / `sup_send` / `sup_broadcast`.** A worker sends to the
   supervisor (`cfg.on_msg`), which may forward to one slot or to every worker; a worker receives with the
   `on_msg` it gave `wrk_attach`. One message is at most 65531 bytes. (`/say/TEXT`: afterwards every worker's `/last` returns it.)
4. **Reload without dropping a connection.** `sup_reload(s)` (SIGHUP on Unix when `cfg.signals` is set; the
   program calls it itself on Windows) starts a new generation, waits for `wrk_ready`, then tells the old one to
   drain. The listener belongs to the supervisor, so connections wait in the kernel queue meanwhile. A worker
   drains with `hs_drain` and exits when `hs_open_conns` is 0; never `hs_close`, which drops the connections it has
   accepted. A reload needs `nworkers` free entries in the process table (`sy_proc_own_cap()`, draining workers
   count) and is refused with `-EAGAIN` before it starts anything. (`check-super-traffic`: a stream of
   requests over a reload is answered exactly once; `check-example-web`: new pids answer, old ones are gone.)
5. **Crashes.** A worker that dies is restarted with back-off; requests in flight at that worker may fail, nothing
   else does (`check-super-traffic`, kill under load).
6. **Stop.** `sup_stop(s)` (SIGTERM or SIGINT) drains every worker, kills after `drain_ms`, then calls `on_done`;
   after that `sup_free(s)`.

Differences to know on Windows: no SIGHUP or SIGTERM from outside for the supervisor loop of a test (a program
may use `sy_signal` to its own pid, which works), so a program wires reload and stop to its own control (a
control port, as `check-super-traffic` does); sockets reach workers by `WSADuplicateSocket` through a loopback
handshake, so a worker starts a little later; messages sent to a worker whose handshake is still open are
kept (64 messages, 64 KB), see the header of `super.cx`. Only the sockets named in `cfg.listen_fd` reach a
worker: other sockets of the supervisor are not inherited by children (`sys.net` closes them on exec).
