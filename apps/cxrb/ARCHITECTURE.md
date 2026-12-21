# cxrb: own remote browser service (later: remote desktop)

Status: design + gap list (2026-12-21). Spec: owner's "remote-browser-for-cx" brief. Goal: replace
Xvfb + x11vnc + websockify + noVNC + cloudflared with cx-written parts; real headed Chrome stays.

## 1. Can cx do it today?

Yes for most of v1; two real gaps (section 7). Reused as is:

| Need | Existing piece | State |
|---|---|---|
| X11 client (no Xlib) | `gui.x11`: `x11_get_image`, `x11_fake_input` (XTEST), clipboard CLIPBOARD/PRIMARY, keysym map | works; no MIT-SHM, no DAMAGE ext, no INCR |
| Frame -> browser | `rfb.rfb` server (Raw/RRE/Hextile, tile diff, back-pressure), `rfb.web` viewer page, `rfb.keymap` | works; frame callback + key/pointer ops fit an X11 source directly |
| WebSocket | `net.wsframe`, `net.ws`, rfb's own HTTP/WS front | works |
| HTTP server / TLS | `net.httpd`, `crypto.tls13`/`proxy.tlsserver` (cxserve `--tls`) | TLS 1.3 server; no ACME yet |
| HTTP/WS/CDP client | `http.httpc`, `net.ws` | CDP is JSON over WS, enough for `/json/version`, `Target.*` |
| Process control | `sy_spawn`, `sy_fork_session`, `sy_spawn_mem_limit_kind`, `sy_kill` (std/sys/proc); cgroup code in `pkgs/ctr/ctrun.cx` | works on Linux |
| PNG / fast PNG | `pkgs/png`, `cxemu/cqfpng.cx` (17 ms/frame), dirty-page idea in `cqdirty.cx` | reusable as fallback codec |
| JSON, redaction, log | `json.json`, `sec.redact`, `log.log` | works |
| Tokens | `crypto` HMAC-SHA256, Ed25519, `sy_random` | works |

## 2. Components

```
 phone/PC browser ──https/wss──▶ cxrb (one cx process, the "hub")
                                  │  httpd + TLS13 + auth + audit + session registry
                                  │  /api/*  /s/<id>/view  /s/<id>/ws  /h/<token>
        ┌─────────────────────────┼───────────────────────────┐
        ▼                         ▼                           ▼
   cxrb-disp (per session,   cxrb-ctl (cgroup/scope,     notifier (cx mail.smtp /
   forked by hub)            idle reaper, memory gate)    webhook/Telegram via httpc)
   Xvfb ─ Chrome(--remote-debugging-port=P, 127.0.0.1)
        ▲        ▲
        │        └── CDP: Playwright/Puppeteer connectOverCDP (loopback or cx net only)
        └── x11 conn: GetImage (frames) + XTEST (input) + clipboard
```

- **Hub** (`cxrb serve`): single cx process, HTTP API, static viewer page, WebSocket upgrade, auth,
  audit, handoff tokens, session table (`~/.cxrb/state/sessions.tsv`, atomic rewrite).
- **Display source** (`cxrb-disp`, one child per running session): owns X display + browser. The
  session type is an interface `ds_ops { start, stop, frame, key, pointer, clip_get, clip_set,
  resize }`. v1 = `xvfb+chrome`. Later types (xfce desktop, real X11 display, Wayland/PipeWire,
  Windows Desktop Duplication) implement the same ops; transport and auth do not change.
- **Transport**: `rfb.rfb` plugged to the display source, reached over WebSocket by a new viewer
  page (`cxrb/web.cx`, derived from `rfb.web`) with phone input (section 5). Fallback and phase 2:
  own frame protocol (`cxv1`: per-tile JPEG/PNG deltas) when a JPEG encoder exists (gap G1).
- **Xvfb**: the one non-cx binary we spawn (X server; written elsewhere, not shipped in cx). Listed as
  an external runtime dependency with licence (MIT/X11). Replacing it with a cx X server is out of scope.

## 3. Session lifecycle

`created` (profile dir only, nothing running) -> `starting` (Xvfb, Chrome, CDP up) -> `running`
-> `waiting-human` (handoff open, automation lock held) -> `running` -> `idle` (no viewer, no CDP
client for N min; keep process) -> `stopped` (processes gone, profile kept) -> `deleted`.
`stopped` is the resting state; `start` is cheap (profile on disk). Idle reaper in the hub every 10 s.
Per session: `~/.cxrb/sessions/<id>/{profile,run,state.json}`, display number and CDP port from a
registry range (default :100+, 9400+), each CDP port bound 127.0.0.1 only.

HTTP API (JSON, bearer token): `POST /api/sessions`, `POST /api/sessions/<id>/start|stop`,
`GET /api/sessions`, `GET /api/sessions/<id>` (state, cdp url, viewers, lock owner),
`POST /api/sessions/<id>/handoff`, `GET .../cookies` and `PUT .../cookies` (Playwright storageState).

## 4. Handoff sequence

```
automation          hub                        notifier        human
   │ POST handoff {reason,ttl}│                   │              │
   │─────────────────────────▶│ lock=human; make token (HMAC, 30 min, single-use, session-bound)
   │◀── {url, id} ────────────│── push url ──────▶│── message ──▶│
   │ GET handoff/<id>/wait (long poll or webhook callback)       │ open url (token -> short cookie)
   │                          │◀──────── view/ws, keyboard/mouse ─│
   │                          │◀──────── POST done ───────────────│
   │◀── {status:done} ────────│ lock released; token burned
```
Timeout or revoke -> `{status:expired}`; link dies on use-and-done, expiry or revoke. While
`waiting-human` the hub answers `409 locked` to `lock/acquire` calls and tells automation to pause
(CDP stays connected; the lock is advisory but SDK helper `cxrb-wait` blocks on it). The system never
types credentials and has no code path that sends input on behalf of a handoff.

## 4a. Read-only by default, take over (owner 12-21)

A link opens read-only. The worker runs two rfb servers on the same screen: the main one drops every
key, pointer and clipboard message; a second one (`--rw-web-port`) takes input. The hub relays a link to the
second one only after `POST /h/<token>/takeover` (handoff links only; view links get 403), which writes a
`takeover` audit line (actor = link id, session, reason) and `takeover-open/close` with seconds when the
connection starts and ends. The page's "Take over" button is only a convenience: the rule is enforced in the
worker, not in the page. Tab eviction under memory pressure and idle hibernation: section 8, M2.

## 4b. Status (12-21)

Done: worker, hub, read-only/take over, phone page (`fixtures/viewer.page.txt` -> `page.cx`), cookie export/import and LRU tab eviction over CDP (`cdp.cx`; Chrome lists tabs most recently used first, checked). Emulated iPhone 13 / Pixel 7: first frame about 200 ms, Chinese text typed through the phone keyboard path reached Chrome. Also done: remote-to-phone clipboard poll in the worker, per-session cgroup v2 limits (verified here only as written files; the sandbox has cgroup v1, so the kernel enforcement is untested). TLS and the reverse tunnel are px recipes (DEPLOY.md), verified end to end locally. ACME: `cxrb-acme` (acme.cx, http-01, tested against a mock CA only). Not done: real devices, a first run against a real CA, JPEG, WebRTC.

## 5. Mobile viewer requirements (page)

Touch -> pointer (tap = click, long-press = right, one-finger drag = move/drag, two-finger drag = scroll,
pinch = zoom of the view only); hidden `<textarea>` focus for the OS keyboard, IME composition events
(`compositionend` text sent as clipboard-paste or XTEST unicode keysym, so Chinese works); landscape
via `fit`; clipboard both ways (`navigator.clipboard` on user gesture + X11 selections); on-screen
Esc/Tab/Ctrl keys row. Tested on iOS Safari and Android Chrome (deliverable 4, needs real devices).

## 6. Security model

- No secret in URLs except handoff tokens: 128-bit random, hashed at rest, single use, TTL, bound to
  one session and one purpose (view+input); exchanged for an HttpOnly Secure SameSite=Strict cookie,
  then removed from the address bar by redirect.
- Accounts: static admin tokens in `~/.cxrb/auth.tsv` (hashed; argon-free: HMAC-SHA256 with a
  per-install key) in v1; cx account system hook (`auth_ops`) later. Roles: admin, operator, viewer.
- Origin check on every WebSocket; CSRF-safe API (bearer only, no cookies on /api).
- Audit log (`audit.tsv`, append-only): ts, actor, session, action (view-open, view-close, handoff-*,
  start, stop, cookies-export), duration. Input events are counted, **never recorded**; `sec.redact`
  guards every log line.
- CDP and X sockets loopback / unix only; Chrome never gets `--remote-debugging-address`. CDP is
  exposed to cx-net peers only through the hub's authenticated WS relay (phase 2).
- Cookie export: file mode 600, refuses paths inside a git work tree.
- Resource control: cgroup v2 scope per session when writable (`memory.max`, `cpu.max`), else
  `RLIMIT_AS` via `sy_spawn_mem_limit_kind`; hub refuses `start` when `MemAvailable` < reserve (default
  2 GiB) with `503`, restarts and alerts when a session crosses its cap.
- Not doing: fingerprint changes, anti-detection, captcha solving.

## 7. Gap list

| # | Gap | Where | Plan |
|---|---|---|---|
| G1 | No JPEG encoder (baseline DCT + Huffman); cqfpng and Hextile are heavy for photos/video on slow links | new `pkgs/jpeg` | write baseline encoder, then use it in `cxv1` tiles; v1 ships on Hextile/PNG |
| G2 | WebRTC (ICE, DTLS-SRTP, SCTP, H.264 encoder) absent; software H.264 for 1080p on 16 threads is large work | phase 3 | WS first; evaluate after `cxv1` measurements; no third-party lib allowed |
| G3 | `x11_get_image` full-frame only, no DAMAGE/SHM | `gui.x11` | tile hash diff in `rfb` already exists; add `XDAMAGE` + `MIT-SHM` later (SHM needs shmget/shmat in std: base/std request) |
| G4 | Unicode text input into X (IME) | `gui.x11` | done in M1 worker: free keycode rebound to the Unicode keysym (`x11_set_keysym`), tested (`key-unicode`); paste via CLIPBOARD as fallback in M2 |
| G5 | ACME TLS cert issuing/renewal | `pkgs/http` | v1: cert files + reload; `cxrb acme` (HTTP-01/TLS-ALPN-01) as a follow-up; reverse tunnel first via existing `px` |
| G6 | Reverse tunnel hub<->edge | `apps/px` | reuse px client/server (outbound connect, no inbound port) |
| G7 | cgroup helper is container-specific | `pkgs/ctr/ctrun.cx` | extract `scope_open(memory,cpu)` into `pkgs/sysx` |
| G8 | Chrome/Xvfb process supervision: restart, SIGCHLD reap, process groups | std/sys/proc | covered by `sy_spawn` + group kill; test on Ubuntu 22.04 |
| G9 | `cx` has no Playwright; the example needs Bun + Playwright | `apps/cxrb/examples` | example in TS as requested (client side only), plus a pure-cx CDP client check |
| G10 | Real-device mobile tests | owner devices | needs iOS/Android; screenshots via emulation as stand-in, real run when devices available |

## 8. Milestones

- **M0** (this PR): architecture + gap list.
- **M1**: `cxrb serve`: session table, spawn Xvfb+Chrome, CDP, `rfb` over X11 source, stock viewer
  page, bearer auth, audit, idle reaper, handoff tokens + notifier webhook, storageState export. systemd
  installer `cxrb install`. README. Checks with a fake display source (no Chrome in CI).
- **M2**: mobile viewer page, clipboard/IME (G4), cgroup scopes (G7), cookie import, TS example.
- **M3**: TLS/ACME (G5), tunnel (G6), JPEG tiles (G1).
- **M4**: second source type (xfce desktop), view-only sharing, recording (opt-in), audio.
- **M5**: WebRTC (G2).

## 9. Licences

Only runtime externals: Google Chrome (proprietary, user-installed), Xvfb/X.Org (MIT/X11).
Dev example only: Bun (MIT), Playwright (Apache-2.0). Everything else is cx code in this repo.
