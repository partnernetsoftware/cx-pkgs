# pkgs/ipc: messages between processes

`ipc.chan` cuts one stream descriptor (socketpair, Unix socket, Windows named pipe, TCP) into
frames and adds back-pressure, request/reply matching and one close event. It works blocking
(`chan_send`, `chan_recv`) or on a `sys.aio` loop (`chan_attach`, `chan_post`, `chan_call`).
The wire format and every call are described at the top of `chan.cx`; `check-chan.cx` runs on
both loop back ends.

Part of the multi-process base: the worker supervisor (`proc.super`) uses it for its control
channel, and `sy_fd_send` / `sy_shm_*` in std come next. Plan and discussion: company-dev-hub
PR 9, "Multi-process base: proposed interface".
