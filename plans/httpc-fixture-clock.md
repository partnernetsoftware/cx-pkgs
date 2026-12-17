# httpc fixture clock (R1): deterministic deadline suites

Status: accepted by 2:cc with four additions (wake channel, record format, shared virtual time,
caller scan; folded in below). Author 2:omp-cc2. Scheduled in R1 after lane/r1-alpn reaches main.

## Problem

The deadline suites in `pkgs/http/check-httpc.cx` (and the TLS deadline fixtures) assert
timeout reasons against the wall clock. Their peers pace events with `sy_sleep_ms`, and the
client measures budgets with `sy_now_ms` / `sy_mono_ns`. On hosted macOS runners they fail
now and then without any defect:

| run | cell | case | line |
|---|---|---|---|
| 49841986228 | osx/x86_64 | deadline-ipv6-chunked-complete | `rc=-7 ms=555 bytes=ABC` (idle 185 ms ran out between chunks the peer sends 100 ms apart) |
| 49874143537 | osx/arm64 | deadline-ipv6-truncated | `rc=-5 ms=552 heads=0 peer=1` (connect budget 550 ms ran out; the case is about truncation) |

The probe lane (run 49882239143, 200 rounds per family) measured loopback resolve, connect and
accept at 1-2 ms on both Macs, and a 100 ms sleep overshooting by at most 15 ms. The failures are
rare whole-process stalls of the hosted VM; no budget can be both tight enough to test and safe
against them. The ruling forbids widening any limit. The judgement has to stop depending on
real time.

## Design

### 1. One clock entry in the http package

A new internal unit `pkgs/http/hcclock.cx` owns time for `httpc.cx`, `tlsconn.cx` and the pool:

- `int64_t hck_now_ns(void)` and `long hck_now_ms(void)`: `sy_mono_ns()` unless a test clock is
  installed;
- `sy_deadline_t hck_deadline_in(long ms)`;
- `int hck_wait(int fd, int events, sy_deadline_t until)`: the only blocking wait. Real clock:
  `sy_poll_until` on FD as today. Test clock: poll on FD and the clock's wake descriptor with no
  timeout; after each wake read the virtual time; report a timeout only when virtual time has
  reached UNTIL. A hard real-time cap (10 s) ends the wait with `HC_EIO` and the message
  "fixture clock stalled", never with a timeout code, so a broken fixture fails loudly instead of
  passing as a timeout.

Every current time read and wait moves behind it: `httpc.cx` (connect at 309/326, head at
832/878, the h2 loop at 1541-1592, pool at 1400/1635/1656), `tlsconn.cx` (57-61, 79, 210,
506-519, 614, 623) and the `*_until` send/receive calls (nonblocking attempt plus `hck_wait`).
`h2c_tick` and `hcp_expire` already take `now` as a parameter and only change their caller.
Connect uses `sy_tcp_connect_start` plus `hck_wait`, so the budget is enforced by the same entry.

### 2. Test clock hook

`int hc_test_set_clock(int wake_fd)` (export marked test-only, the same pattern as
`px_tlss_set_test_identity`): installs a clock that starts at virtual 0 and advances only by
records read from WAKE_FD. `hc_test_set_clock(-1)` restores the real clock.

- Wake channel: a loopback TCP socket pair on all six targets (WSAPoll accepts sockets only, so
  no pipe), made with the package's existing loopback listen/connect helpers; no per-platform
  branch.
- Record format, strict: exactly `advance <ms>\n` with MS a non-negative decimal integer of at
  most 9 digits. A negative or non-numeric value, an over-long number or line, any other word, or
  a partial line at EOF ends the wait with `HC_EIO` "fixture clock bad record". Mutant: a fixture
  that writes a bad record must be red.
- Shared, monotonic virtual time: one process-wide virtual time that only grows. Records are read
  into it under the clock's own state, so a record consumed by one waiter is seen by every other:
  each waiter re-reads the virtual time after any wake, its own or not, before deciding. Step 2's
  unit test: two connections wait at once and one `advance` crosses both budgets; both report
  their timeout.
A product file that references it is refused (section 5).

- Process state and timing. The hook is process-wide. A suite installs it once before its first
  request and removes it after its last one, with no connection, pool slot or budget alive across
  either change: a deadline computed on one clock is never compared on the other. Every install or
  removal moves `hck_epoch()`; a pooled connection records the epoch at checkin and one saved under
  another epoch is expired at the next checkout instead of compared (step 2: this replaces the
  `HC_EINVAL` refusal first planned, which would have needed a process-wide count of pooled
  connections; pools are owned by their callers). Suites take their deadlines with
  `hck_deadline_in`, on the clock in use. A case proves the removal: after `hc_test_set_clock(-1)`
  a wait times out on real time again. A request in flight (2:cc): the clock can only change under
  it inside a caller's callback, so httpc takes `hck_epoch()` before every callback and, if it
  changed, ends the request with `HC_EIO` ("fixture clock changed", `hck_test_error()`) instead of
  comparing deadlines of the old clock with the new one; check-hcclock switches the clock from
  on_head, to the real clock and to another fixture clock, and requires that error at once.
- The 10 s cap inside the 90 s command window. After the first "fixture clock stalled" in a
  process, every later wait fails at once with the same error (no second 10 s wait), the suite
  prints its remaining cases as FAIL and ends, so a broken fixture costs at most one cap.
- Symbol and callers. `hc_test_set_clock` is in the product's symbol table like
  `px_tlss_set_test_identity`, with the same naming (`*_test_*`) and the same rule: on the
  production path it is never called, the real clock branch is one load of a null pointer per
  clock read, and nothing else changes. Who may call it is checked statically (section 5), not by
  visibility tricks.

- Order across the two connections (step 3, 2:cc). TCP keeps no order between two connections:
  under load a peer's bytes on the data connection reach the client after a record it wrote
  later on the wake channel (TCP small queues and autocorking defer one socket's segments and not
  the other's; seen on lnx/x86_64 with client, peer and four busy loops on one core). So every
  record is `advance <ms> <bytes>\n`, both fields required (each 1 to 9 decimal digits, one space
  apart; a missing field is "fixture clock bad record"). BYTES is the fixture's running total of
  bytes written on all its data connections since the clock was installed, not the bytes since
  the last record. The client counts the bytes it receives through `hck_recv_until` since the
  install and holds a record, time unchanged and nothing more read from the wake channel, until
  that count reaches BYTES. Every data read of a suite on the fixture clock must therefore go
  through `hck_recv_until`; a read by any other path is never counted, and the held record ends
  the next wait after the 10 s cap with "fixture clock stalled".
- Lockstep. Each record taken in is acknowledged with one byte `.` on the wake channel; the
  fixture waits for it (real time, 10 s cap) before its next event, so at most one record is in
  flight. A client callback that runs N ms is `hc_test_advance(N)` (test code only, the same
  guard as `hc_test_set_clock`).

### 3. Fixture-driven suites

The peer owns the timeline. Each event is "do X, then advance the client clock by N ms",
written to the wake pipe after the bytes are on the wire. Examples:

- complete, chunked: send chunk, advance 100, send chunk, ... Idle 185 can never expire,
  whatever the real scheduling.
- idle: send head and `A`, advance 186: the client must report `HC_ETIMEOUT_IDLE` with `A`.
- truncated: send head and `A`, close; the clock never advances, so no budget can expire and
  the only possible outcomes are the truncation codes.
- total, late-head, late-interim, late-callback, late-wire, total-stall: the same events as
  today with the sleeps replaced by advances.

The assertions keep their exact codes and byte sets. Budgets keep their values.

Step 3 as landed: the deadline cases of check-httpc are `deadline-fixture-ipv{4,6}-*`, with the
same events, budgets, codes and byte sets as the real-clock cases they replace; the elapsed time
the complete case checks is virtual.

### 4. Mutants (T5)

For every timeout code one pair: the event that crosses a budget advanced 1 ms less must not
time out, and 1 ms more must time out (equality belongs to the total, as `hct_budget_select`
documents). Plus one mutant that is red under normal timing: the fixture's clock stuck at 0 in
the idle case must end with "fixture clock stalled", never with a pass.

### 5. Guards

- `tools/check-httpc-clock.cx` (gate table row): in the http package's product files no call to
  `sy_now_ms`, `sy_mono_ns`, `sy_deadline_in`, `sy_readable`, `sy_writable`, `sy_poll*`,
  `sy_tcp_connect_to`, `sy_tcp_*_until` outside `hcclock.cx`; `hc_test_set_clock` referenced
  only from `check-*.cx` and `fixtures/` (any other caller, in pkgs, apps or std, is refused).
  Self-test with a planted call of each kind.
- The same check scans every non-test file under `apps/` and `pkgs/` (not a `check-*.cx`, not
  under `fixtures/`) and refuses any reference to `hc_test_set_clock`.
- Step 3 edges (`deadline-fixture-ipv{4,6}-*`): idle 184/186 against 185, header 154/156 against
  155, total 259/261 against 260, and a clock that never advances (IPv4 only, one 10 s cap) ends
  with "fixture clock stalled". check-hcclock adds `bytes-over-sent-stalls`: a record naming more
  bytes than were sent is never taken in and ends with "fixture clock stalled" within the cap.
  The connect budget has no edge pair: a loopback connect completes in the kernel backlog, so no
  fixture can hold it open.
- Smoke set as landed: `deadline-smoke-ipv{4,6}-real-clock-paced-completes` (30 ms gaps, idle
  2000 ms) and `-stalled-idles` (idle 400 ms, the peer holds the connection).
- Real-clock smoke set (2:omp-cc1): a few cases on the real clock with second-scale budgets,
  asserting only that a stalled peer ends in the expected timeout code and a paced peer completes.
  It checks the wiring of the real clock (which the fixture clock would hide), not its precision:
  no assertion on how close to a budget a timeout lands.

### 5a. Step 4 as landed, and the cases kept on the real clock (2:cc)

On the fixture clock (`replay-https-record-deadline.cx`, IPv4 and IPv6): the fixed-key read
cases `fixture-{control,progress,cache,forged,expired-cache,total,total-first,half,clean}`. The
peer seals every record itself, so it knows its bytes; its pauses are lockstep `advance <ms>
<bytes>` records, the client's own pauses `hc_test_advance`. A case that ends in a timeout gets
a last advance past its budget (on the real clock time went on while the peer waited). New:
`fixture-lag-read` (`hc_test_receive_lag`: the receive that completes the record takes 600 ms past
the idle 500; the read returns the record's plaintext and the next read the timeout) and
`fixture-lag-write` (`hc_test_transfer_lag` on the one send of a record; the write returns
`HC_OK`). `hc_test_receive_lag(total, ms)` lags the receive that brings the bytes received since
the install to TOTAL, the last of the reads a TLS record needs; the same static guard as the
other hooks.

Kept on the real clock, each with its reason:

| Suite | Cases | Why |
|---|---|---|
| check-httpc | `deadline-ipv{4,6}-write-total-keeps-prefix`, `deadline-ipv{4,6}-write-resumes-suffix-then-idles`, `wire-partial-send-prefix-on-error` | a send blocked on full kernel buffers; under the fixture clock a POLLOUT wait does not advance, the peer cannot tell when the client blocks, and records count only the peer's bytes |
| check-httpc | `deadline-rejections-predial` | refused before any wait: no clock read |
| check-httpc | `budget-late-wake-*` | the budget arithmetic against the real monotonic clock (a sleep past the gate) |
| check-httpc | `deadline-smoke-*` | the real-clock smoke set, by design |
| record-deadline | `write-*`, `stall-*` (and `late`, not run) | a send blocked on full kernel buffers, as above |
| record-deadline | `peer-*` | the live tls-peer process: its encrypted bytes are not counted by the driver |
| handshake-deadline | all | the live tls-peer process or forked raw peers; no timeout flake seen in CI |
| stream-deadline | all | the live tls-peer behind a relay; moved only if CI shows a timeout flake (2:cc) |

### 6. Rejected options

- A std-wide hook on `sy_mono_ns`: every std wait and every product would change behaviour.
- Classifying a late timeout as a pass when a stall is measured: the assertion could no longer
  fail in the cases it exists for.
- Retrying failed cases: hides real regressions and widens the time a run takes.

## Steps

1. hcclock.cx with the real clock only; every call site moved; check-httpc-clock with its
   self-test. Behaviour unchanged: all suites green on six cells.
2. Test clock hook and the wake-fd wait; unit tests of the hook itself.
3. check-httpc deadline suite on the fixture clock (IPv4 and IPv6), mutants, smoke set.
4. The TLS deadline fixtures (handshake, record, stream) on the same clock.

Each step is red-first where it adds a test, and lands through the normal pre-sign and lane.
