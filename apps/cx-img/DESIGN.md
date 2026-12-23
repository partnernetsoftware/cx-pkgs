# Running cx app images on Cloudflare Containers: robustness, rollout, warm pool

Design note, 2026-12-23. Nothing here is deployed; nothing was created on Cloudflare. Cloudflare facts come
from its developer docs read on 2026-12-23 (containers: architecture, rollouts, scaling and routing, limits,
pricing, stateless example); the container-side facts were tested with Docker 29.10 on a cloud Linux x86_64
container (not the TH host, which was not connected to this thread), against the sample `cx-hello` image.

## 1. What the platform does, and what is ours

| Need | Cloudflare gives | We must do |
|---|---|---|
| Start and stop | A container belongs to one Durable Object (DO); `ctx.container.start()` starts it, an inactivity timeout (up to 6 h) or `destroy()` stops it; sleeping costs nothing | decide timeouts per instance role |
| Readiness | `start()` returns before the app is ready and `running` is true early; docs say to poll your own health endpoint (their stateless example polls `/health`, 100 tries, 1 s timeout each, 200 ms apart) | the app answers `/healthz` only once it listens; the DO waits for it before forwarding |
| Graceful stop | On a rollout (and planned stops) SIGTERM, up to 15 minutes to exit, then SIGKILL | exit 0 promptly on SIGTERM, finish or abandon in-flight work |
| Rollout | Default policy: gradual `[10, 100]` percent steps when `max_instances` >= 2, per-instance SIGTERM then replace; `activeGracePeriod` (default 0) skips recently connected instances | keep rollouts safe: old and new versions run side by side, so no schema or protocol break between two adjacent versions |
| Crash recovery | `monitor()` resolves when the container exits and rejects on error; nothing restarts it by itself | the DO restarts it (alarm or next request), with a limit and backoff |
| State | Disk is ephemeral (reset on sleep, restart, rollout); snapshots (beta, 20 GB, 30 days) and FUSE to R2 exist | keep no state in the container (section 3) |
| Scale | Manual: one container per DO name, "add instances by addressing more names"; their example is a fixed pool of 3 picked at random; no autoscaling is documented | the pool controller (section 4) |
| Cold start | "Often 1 to 3 seconds", depends on image size and code | measure; keep the image tiny (ours is 82 kB compressed) |
| Cost | Billed per 10 ms active; memory and disk on the provisioned size, CPU on use; lite = 1/16 vCPU, 256 MiB, 2 GB | choose lite and few warm instances |
| Placement | Instances may start in different locations by capacity | no sticky local state |

## 2. The app contract (what every cx image must do)

1. `PORT` env (default 8080), listen on all interfaces, **before** answering anything.
2. `GET /healthz` returns 200 only when the service can serve (database reachable if it needs one); it is cheap, no side effects.
3. SIGTERM and SIGINT: stop accepting, finish short requests, exit 0 within a bound (the sample: 1 s drain through `hs_serve`). Handlers are short because inline mode serves one request at a time; long work goes elsewhere.
4. No state in the container: nothing written outside `/tmp`, root may be read-only, no assumption that the same instance sees the next request.
5. Requests are safe to retry or marked not retryable; the Worker retries only the safe ones on another instance.
6. Config and secrets come from the environment the DO passes to `start()` (16 kB per variable), never from the image.
7. Logs to stderr, one line per event (the sample logs "listening" and "stopped").

## 3. State outside the container

The container may be replaced at any time (sleep, rollout, crash, new location), so anything it needs to keep lives in a
DO with SQLite storage, D1, R2 or an external server, reached over HTTP from the container or from the Worker in front.
For acctbook see `ACCTBOOK.md`. A request that mutates state must carry an idempotency key so a retry after a lost
reply does not apply twice.

## 4. Pool: robustness and elasticity

Platform constraint: there is no autoscaler, so a **pool controller** is Worker and DO code of ours.

```
client -> Worker (route) -> Pool DO (one, named "pool") -> instance DO "i-0".."i-N" -> container
```

- **Slots.** Each slot is a DO named `i-<k>` owning one container. The pool DO keeps a small table: slot, state
  (cold, warming, ready, draining), in-flight count, last health time, restart count.
- **Routing.** Pick the ready slot with the fewest in-flight requests (two random choices, take the lesser); no ready
  slot means warm one and wait, up to a bound, then answer 503 with Retry-After. A failed or timed-out safe request is
  retried once on a different slot; the failing slot is marked suspect.
- **Warm pool.** Target ready slots = clamp(ceil(in-flight / per-slot capacity) + spare, min, max). `min` and `spare`
  are the warm floor (start with min 1, spare 1); `max` is a hard cost cap. Scale up immediately when ready slots fall
  below target; scale down only after the lower target held for 5 minutes (hysteresis), by marking a slot draining,
  letting its in-flight finish, then SIGTERM through `signal()` and letting the inactivity timeout (short) end it.
  The pool DO re-evaluates on requests and on an alarm every 30 s, so it needs no running container to decide.
- **Health.** The slot DO waits for `/healthz` after `start()` (as in Cloudflare's example), and the alarm probes ready
  slots every 30 s; two failed probes mark the slot dead: destroy and warm a replacement. `monitor()` rejection or exit
  marks it dead at once. Restarts per slot are limited (for example 5 in 10 minutes) and spaced with backoff; past the
  limit the slot stays dead and the pool reports degraded instead of restart-looping.
- **Rollouts.** Use the default gradual policy; the pool treats a SIGTERMed slot as draining and warms a replacement
  before the old one is gone (`activeGracePeriod` above 0 protects fresh connections). Version skew: a request only
  needs to work against either of two adjacent versions.
- **Cost of the floor.** One always-on lite instance is about 0.25 GiB x $0.0000025 + 2 GB x $0.00000007 per second, near
  $0.066 a day or $2 a month before the included allowance (25 GiB-hours is about 100 lite-hours); CPU counts only
  while it works. Our process starts in about 9 ms, so the 1 to 3 s cold start is mostly the platform's; whether a warm
  floor is needed at all is a measurement for the first real deployment, not an assumption.

## 5. Tested here (Docker, `cx-hello` image, limits 256 MiB and 1/16 vCPU)

| Behavior | Result |
|---|---|
| health only after listening | the first 200 came 0.5 to 0.7 s after `docker run -d`, with polling every few ms; no 200 before the listener |
| SIGTERM as PID 1, idle server | exit 0, `docker stop` 272 ms |
| SIGTERM with two stuck clients (one idle connection, one half-sent request) | exit 0 in 287 ms; stuck clients do not hold up the stop |
| crash (SIGKILL from outside) with `--restart on-failure` | healthy again in 1.2 s, restart count 1 |
| 8 instances started in parallel | all healthy after 813 ms; 0.5 to 0.6 MiB each |
| stop of those 8 together | 757 ms, all exit 0 |
| hardening | non-root, read-only root, all capabilities dropped, no-new-privileges: works |
| repeatable image | two builds give byte-identical archives, so a rollout can be audited by digest |

## 6. Only a real deployment settles

Whether Cloudflare accepts the scratch image; the user and capabilities the entrypoint gets; whether SIGTERM reaches PID 1
and how it is reported; real cold start with their pull and unpack; whether a DO alarm can reliably drive health probes
and scale-down at the cost estimated here; the actual limits on instances per account for a pool; how `monitor()` behaves
when the process exits 0 versus crashes; and what a rollout does to the pool's in-flight requests.

## 7. Build order

1. Sample plus pool in a throwaway account, one slot: scratch image accepted, SIGTERM, cold start numbers.
2. Pool DO with warm floor and health, a load test, a forced rollout.
3. Move a real stateless cx service; acctbook only after its data path is decided (`ACCTBOOK.md`).
Each step needs the owner's go before anything is created or paid for.
