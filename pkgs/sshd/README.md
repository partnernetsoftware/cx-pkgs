# sshd: an SSH server for logins

`sshd.sshd` serves exec, shell and pty sessions over `proxy.ssh` in session mode
(`px_ssh_cfg_t.allow_session`, off by default, so px stays a tunnel-only server). The app that
wraps it is `cxsshd` (mgttt/moltbaby `products/cxsshd`).

- Login: Ed25519 public keys from an authorized_keys file, re-read for each connection. Optional
  password and keyboard-interactive (RFC 4256) login from configured CIDR ranges (`cfg.pass_from`,
  off by default), verified against a salted scrypt hash file (`cfg.passhash_path`, re-read per
  connection). One login name (`sshd_cfg_t.user`, empty = any); the server never changes identity,
  so it is a per-user server: run it as the account the logins should be.
- Sessions: `exec` and `shell` under the configured shell (`/bin/sh -c`, `cmd /c`, `cxsh -c`),
  with pipes (stdout and stderr stay apart, extended data type 1) or, after `pty-req`, in a
  pseudo terminal (POSIX pty, Windows ConPTY) with `window-change`; `signal`; exit status or
  exit signal at the end. A dropped connection kills its commands.
- Served: the `sftp` subsystem (SFTP v3, so `scp` and `sftp` work). Refused with a failure reply:
  `env`, `x11-req`, `auth-agent-req`, any other subsystem, tcpip-forward, and direct-tcpip unless `cfg.fwd_rules` lists the target (below).
- One thread: `sshd_step(d, ms)` polls the sockets and pumps every session once; children's pipes
  are polled on a 5 ms tick while a session runs.

Check: `pkgs/sshd/check-sshd.cx` (in-process client over loopback TCP). With the system's OpenSSH
client: 30 MB through `ssh host cat` round trip equal, `ssh -tt` gets a pty with the right size,
exit codes and stderr pass.

## Limits and what to know before installing

- **sftp has no jail.** A login has all the file rights of the account the server runs as. Run
  it under an account of its own, never as an administrator or root. (`scp` in OpenSSH 9 is sftp.)
- Commands get a short environment (PATH, HOME, USER, LOGNAME, SHELL, TERM, a few Windows
  names), not the server's. Descriptors of the server are not passed on (close-on-exec).
- `authorized_keys` that others can write, and a host key that others can read, are refused on
  POSIX. Windows rights are not checked: keep the directory private to the account. Only the
  first 64 keys are read (logged). Lines with options or other key types are skipped.
- Before login at most 6 connections are kept, and one address holds at most 4 of those places (its
  own oldest goes when it asks for another; when the room is full the oldest connection of the
  address with the most places goes). A client that reconnects in a loop churns its own places, and
  a login from another address still finds room (behind one NAT address, all share its 4). At most
  `max_conns` (8) logged-in connections. A client that starts many logins at once from one address needs
  more places (`max_pending`, `max_pending_addr`; 32 connections in all).
- Windows: pipes cannot be made non-blocking, so output is read only when poll says there is
  some. A command's stdin is a named pipe made for it: the server's end is overlapped (a write
  takes what fits and never blocks), the command's end a plain synchronous read-only handle
  (`sy_pipe_connect_sync`). A command that never reads cannot stall the server.
  A command containing a double quote is refused when the shell is `cmd /c` (the argument
  quoting of a process start cannot be read by cmd); use cxsh (`-c`) as the shell for those.
- Keys are re-exchanged (RFC 4253 sec. 9) when the client asks (OpenSSH does after 1 GiB, or its
  RekeyLimit) and by the server after 1 GiB or 2^30 packets (`rekey_bytes` in the config). Checked
  with OpenSSH at RekeyLimit 32K. The tunnel server proxy.ssh keeps refusing a rekey (opt-in).

Times set on an open sftp handle (`scp -p`) are set through the file's name, and are refused when that name no longer
means the opened file (renamed or replaced meanwhile).

## Long-running use

- `cfg.keepalive_ms` / `keepalive_count` (off / 3): a client that has sent nothing for that long is asked for an answer;
  after that many unanswered asks the connection and its commands are dropped (a lost route or a powered-off machine
  never closes a connection by itself).
- `cfg.max_sessions` (8, at most 64): commands, shells and sftp at once on one connection.
- A command still running when its connection ends is killed with its children; on Windows what it left in the
  background (`start /b`) ends with it too. For a build that must outlive the connection set `cfg.detach_word`, say
  `cxsshd-detach`: `ssh host "cxsshd-detach make > build.log 2>&1"` starts the command and returns at once.

## Port forwarding (`ssh -L`)
Off by default. `cfg.fwd_rules` is a list of `ADDR:PORT` or `ADDR:LOW-HIGH` entries separated by commas or spaces; ADDR is an
address literal (IPv6 bare or in brackets), `localhost` (= 127.0.0.1) or `*`. Rules and the client's target are compared as
binary addresses, never as text: the host the client sends must parse as an address literal (no names, no `127.1`, no
`2130706433`, no zone id), `::ffff:a.b.c.d` is the IPv4 address a.b.c.d, and it must equal an entry. `*` matches every address
except the special ones: this host `0.0.0.0/8`, loopback, link-local (`169.254.0.0/16`, which holds the cloud metadata
address, and `fe80::/10`), multicast and reserved `224.0.0.0+`, `::`, `::1`, `ff00::/8`, and the host services of clouds (`100.100.100.200`,
`192.0.0.192`, `168.63.129.16`, `fd00:ec2::254`, `fd00:ec2::23`, `fd20:ce::254`); those are allowed only by an entry that
names them. The list is `net.addrclass`'s `px_addr_is_host_local`, which also judges the IPv4 address inside a NAT64 or
6to4 address. Note that `*` does include this host's own non-loopback addresses: a service bound to `0.0.0.0` can be reached
through them. A target that is not allowed is refused when the channel opens ("administratively
prohibited") and never dialled. Names are not looked up: give IP addresses in the rules and in `-L`. At most 8 forwarded
connections per login; one that is not connected within `cfg.fwd_connect_ms` (10 s) is closed. A client that writes and closes at once (Go's x/crypto does) still gets everything it sent written to the target (up to 10 s
for a slow one). - Remote forwarding (`-R`,
  `tcpip-forward`) stays refused. In px, `cfg.fwd_check` carries the decision; without it session mode refuses direct-tcpip
  and tunnel mode (no session) is unchanged.

## Password and keyboard-interactive login (opt-in)
Off by default. Set `cfg.pass_from` to a comma-separated list of IPv4/IPv6 CIDRs (for example
`100.64.0.0/10,fd7a:115c:a1e0::/48`) and `cfg.passhash_path` to a salted scrypt hash file written
by `cxsshd passwd` (`sshd.pass`).
- Sources outside `cfg.pass_from` are offered `publickey` only; public-key login is unchanged.
- Matching sources are offered both `password` and `keyboard-interactive` (one hidden prompt) in
  addition to `publickey` (or alone if no keys exist).
- Guessing defence:
  - Per-connection post-failure delay (`pass_fail_delay_ms`, default 1000 ms). **"Non-blocking"
    refers only to this delay after a failure, not to the password check itself.**
  - **Synchronous scrypt stall**: the server is single-threaded, so every password check runs
    scrypt (`ln=15, r=8, p=1`, 32 MiB by default) inline on the service loop and stops all sessions
    for roughly a second while it runs. Measured on Linux 6.8.0-62-generic x86_64 KVM (Intel Xeon
    Skylake, IBRS, built with `cx 0.5.160 --via-tape`) at default `ln=15`: one `sshd_pass_verify`
    call takes **812-849 ms** (median **828 ms** across 5 runs); a logged-in session's key-echo
    round-trip (`cat` over publickey) rises from **0-1 ms** baseline to **831 ms** during 1
    incoming guess and **1600-1660 ms** when 2+ guesses queue across concurrent connections (and
    several seconds on slower CPUs or under continuous multi-address guessing). Do not lower `ln`
    for speed.
  - **Trusted networks only (`pass_from`)**: the failure rate limit is keyed per canonical 16-byte
    source address (IPv4 `/32` and IPv6 `/128`; `pass_rate_max` = 10 failures per 5 min locks
    password auth for 5 min while leaving public-key login working). Someone holding many allowed
    addresses (easy with IPv6) can trigger scrypt checks repeatedly from fresh addresses and keep
    all logged-in sessions stalled. List only trusted networks in `pass_from` (such as a private
    VPN subnet or specific trusted hosts), **never** `0.0.0.0/0` or `::/0`.
  - Per-connection attempt limits (`pass_max_tries` vs `max_auth_tries`): each connection enforces
    two limits. `max_auth_tries` caps total failed authentication attempts across all methods
    (publickey, password, keyboard-interactive) and defaults to **6**. `pass_max_tries` caps failed
    password/keyboard-interactive attempts and defaults to **3**. When password login is off (or
    the peer is outside `pass_from`), `max_auth_tries` always stays **6** even if `pass_max_tries`
    is set higher. When password login is active on a connection and `pass_max_tries > 6`,
    `max_auth_tries` is raised to `pass_max_tries` so the configured password try cap takes full
    effect.
  - Authoritative one-scrypt-per-step budget across all connections (deferring excess verifier
    packets in `rx_wire` without dropping input), constant-time username and hash comparison,
    scrypt always executed regardless of username or length validity, and no password in logs or
    errors.
- Rate-table saturation: the 64-entry rate table evicts unused slots first, then unblocked
  expired-window slots, then unblocked LRU slots. If all 64 slots hold active live blocks, live
  blocks are never evicted; instead an aggregate password-auth lockout is applied until the earliest
  active block expires (public-key login remains unaffected).
