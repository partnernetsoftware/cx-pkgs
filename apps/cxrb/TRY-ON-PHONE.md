# Try cxrb on your phone (10 minutes)

You need a Linux box with Chrome and Xvfb (Ubuntu 22.04: `apt install xvfb`, plus Google Chrome or Chromium), a
domain pointing at it with a certificate (see [DEPLOY.md](DEPLOY.md): `cxrb-acme` plus `px`), and your phone.

```
cx apps/cxrb/hub.cx -o cxrb && cx apps/cxrb/worker.cx -o cxrb-worker && cx apps/cxrb/acme.cx -o cxrb-acme
./cxrb init                                  # prints an admin token once: keep it
./cxrb serve --public-url https://browser.example.com --worker ./cxrb-worker &
# TLS in front (DEPLOY.md), then:
CXRB_TOKEN=<the admin token> ./cxrb demo     # prints ONE link
```

Open the link on the phone (valid 30 minutes, one use). You should see the browser within about a second, read-only.

| # | Do this on the phone | Expect |
|---|----------------------|--------|
| 1 | Open the link | Chrome appears, bar says "read only"; tapping does nothing |
| 2 | Tap **Take over** | bar says "you control it" |
| 3 | Tap the "Tap me" button | the counter goes 1, 2, 3 |
| 4 | Tap the first field, open the keyboard (**Keyboard** button), type Chinese with your input method | the text appears under the field, count of characters matches |
| 5 | Copy a long Chinese paragraph in another app, tap the textarea, tap **Paste** | the whole paragraph arrives |
| 6 | Pinch to zoom, two-finger drag to scroll, long-press for a right click | zooms, scrolls, context menu |
| 7 | Select text in the page's text, tap **Copy**, paste in a note app | your phone has it (Chinese included) |
| 8 | Tap **Done** | the link stops working (HTTP 410), the audit log has takeover and handoff-done |

The real test is a login. Create a session for your account, open Google and Stripe sign-in from the same link flow, and
do the password and two-step code yourself on the phone (the service never types secrets for you):

```
curl -H "Authorization: Bearer $T" -X POST -d '{"name":"main","url":"https://accounts.google.com"}' https://browser.example.com/api/sessions
curl -H "Authorization: Bearer $T" -X POST https://browser.example.com/api/sessions/ID/start
curl -H "Authorization: Bearer $T" -X POST -d '{"reason":"sign in"}' https://browser.example.com/api/sessions/ID/handoff    # the link
```
Then attach automation to the same browser (`connectOverCDP`, see examples/handoff-demo.md) and confirm it sees the signed-in
state. Google may show extra checks to automated or unfamiliar browsers: we do not change the browser's fingerprint, so tell us
what it says and we handle it the honest way (e.g. sign in once by hand, keep the profile).

Send back: a screenshot of steps 4 and 5 on your phone, and which of 1 to 8 failed, if any. `GET /api/audit` shows what the
service logged (never keystrokes).
