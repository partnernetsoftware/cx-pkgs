# cxrb: own remote browser (first version)

A real headed Chrome on a virtual display with a persistent profile, driven by a person from any
browser (phone included) and by automation over CDP, with handoff links, tokens and an audit log. All
cx code (this repo's `rfb`, `gui.x11`, `net.httpd`, `http.httpc`); the only external programs are Xvfb
and Google Chrome. Design, security model and gap list: [ARCHITECTURE.md](ARCHITECTURE.md).

## Install (Ubuntu 22.04, root, systemd)

```
cx apps/cxrb/hub.cx    -o cxrb
cx apps/cxrb/worker.cx -o cxrb-worker
sudo ./cxrb install --worker ./cxrb-worker       # user cxrb, /usr/local/bin, /var/lib/cxrb, systemd unit; prints the admin token once
```
Needs `Xvfb` and `google-chrome` (apt `xvfb`, Chrome's own .deb). The hub listens on 127.0.0.1:8480;
put the company gateway or a reverse tunnel in front for the public address and start the hub with
`--public-url https://rb.example.com` so handoff links carry it, and `--notify-url URL` (a webhook that
gets `{"text","reason","url"}`) to push links to people. `cxrb install --dry-run` prints the unit.

## Use

```
cxrb token alice operator                       # more tokens; roles: admin | operator | viewer
curl -H "Authorization: Bearer $T" -X POST -d '{"name":"shop","url":"https://example.com"}' :8480/api/sessions
curl -H "Authorization: Bearer $T" -X POST :8480/api/sessions/ID/start       # -> state running, cdp http://127.0.0.1:93xx
```
API list and link routes: header of [hub.cx](hub.cx). Sessions are `stopped` (profile on disk only), `running`,
`idle` (nobody connected) or `waiting-human`; the hub stops a session after `--idle-min` minutes (default 30) with
no viewer and no CDP client, and refuses to start one when MemAvailable is under `--mem-reserve-mb` (default 2048).

Automation: Playwright/Puppeteer `connectOverCDP(session.cdp)`; [examples/handoff-demo.md](examples/handoff-demo.md) (Bun + Playwright) hits a
login page, asks for a handoff, waits for the person, then scrapes.

Handoff and view links open read-only; the phone page has a **Take over** button (audited) and **Done**. The page
(source `fixtures/viewer.page.txt`, embedded as generated `page.cx`; `check-page.cx -- --write` regenerates) fits the
screen, taps/drags/long-presses, pinch zooms, two-finger scrolls, takes phone-keyboard and Chinese IME text, and has
Paste / Copy tools.

Cookies and memory (admin/operator, audited, never keystrokes):
```
umask 077; curl -H "Authorization: Bearer $T" :8480/api/sessions/ID/cookies > state.json     # Playwright storageState (cookies only)
curl -H "Authorization: Bearer $T" -X POST --data-binary @state.json :8480/api/sessions/ID/cookies
curl -H "Authorization: Bearer $T" -X POST ':8480/api/sessions/ID/trim-tabs?keep=3'            # close least recently used tabs
```
Clipboard: RFB's own clipboard message is Latin-1, so Chinese and other text use a UTF-8 side channel (`GET|POST /h/TOKEN/clip`, handoff links after Take over only, content never logged). Paste sends the phone's text (long non-Latin text via the clipboard then Ctrl+V); Copy brings Chrome's clipboard back, within about a second.
Limits: `cxrb serve --mem-max-mb 3072 --pids-max 4096` puts every session in its own cgroup v2 group (memory.max, memory.high at 90%, no swap, pids.max) under the hub's group; the unit sets `Delegate=yes`. Without cgroup v2 the sessions run unlimited and the audit log says `cgroup-unavailable`.
Keep state files out of git. Under memory pressure the idle reaper closes one least-recently-used tab per pass (never the last).

First time on a real phone: [TRY-ON-PHONE.md](TRY-ON-PHONE.md) (`cxrb demo` prints one test link). TLS, your own domain, a reverse tunnel and the built-in ACME client `cxrb-acme` (no third-party service): [DEPLOY.md](DEPLOY.md).

## Checks

`cx apps/cxrb/tests/check-worker.cx --` (14 cases, real Xvfb) and `check-hub.cx` (40 cases: tokens, roles, sessions,
view link and relayed viewer, handoff rules, long poll, done, 410, cancel, audit, stop). `check-page.cx` keeps page.cx in sync with its source; `check-acme.cx` runs `cxrb-acme` against a local mock CA; `check-cdp.cx` drives a real headless Chrome (cookies round trip, tab eviction order). Linux with Xvfb/Chrome; SKIP elsewhere.

## Not yet (see ARCHITECTURE.md section 7-8)

Real iOS/Android device screenshots, JPEG tiles, WebRTC, desktop session type.
