# cxrb: own remote browser (work in progress)

Design: [ARCHITECTURE.md](ARCHITECTURE.md). Status: M1 part 1, the session worker.

`worker.cx` runs one session: Xvfb, a headed Chrome with a persistent profile and DevTools on
127.0.0.1 only, and `rfb.rfb` serving the screen (RFB + browser viewer page over WebSocket on a
loopback port). Keys, pointer, Unicode characters and clipboard from the viewer are injected into the
X display. The worker leads its own process group; `kill -TERM -<pid>` stops Xvfb, Chrome and the worker.

```
cx apps/cxrb/worker.cx -o cxrb-worker
./cxrb-worker --display 101 --web-port 5801 --cdp-port 9401 --profile ~/.cxrb/s1/profile \
              --size 1280x800 --ready /tmp/s1.ready --url about:blank
# viewer: http://127.0.0.1:5801/   CDP: http://127.0.0.1:9401 (Playwright connectOverCDP)
```

Check: `cx apps/cxrb/tests/check-worker.cx --` (Linux with Xvfb; no Chrome needed, uses `--no-browser`).
Hand-tested here with Google Chrome 158 under Xvfb: viewer page connected, typing through the viewer
reached a page input, Playwright `connectOverCDP` attached to the same browser.

Next (M1 part 2): the hub `cxrb serve` (session table, HTTP API, auth, audit, handoff tokens,
authenticated relay to each worker, idle reaper, memory gate), systemd install, cookie export.
