# Example: handoff to a person, then scrape (Bun + Playwright, client side only)

The repository allows only cx sources, so the example is a document. Save the block as `handoff-demo.ts` outside the tree; it was run against the hub end to end (handoff, person logs in through the viewer, task scrapes `members-only data: 42`).

```ts
// handoff-demo.ts -- an automation task that hands a login to a person, then scrapes.
//
//   bun add playwright            (client side only; the hub and the worker are cx)
//   CXRB_URL=http://127.0.0.1:8480 CXRB_TOKEN=<operator token> bun apps/cxrb/examples/handoff-demo.ts
//
// What it does: starts a tiny local "site" (a login form and a members page), creates and starts a
// cxrb session, attaches Playwright to the session's browser over CDP, opens the site, and when it
// sees the login page it asks the hub for a handoff. The hub returns a one-time link (valid 30
// minutes, dead after "Done"); the task prints it (a real task sends it through the notify webhook
// the hub was started with), long-polls until the person finishes, then reads the members page with
// the login the person created in the same browser profile. The task never types the password.
import { chromium } from "playwright";

const HUB = process.env.CXRB_URL ?? "http://127.0.0.1:8480";
const TOKEN = process.env.CXRB_TOKEN ?? "";
const H = { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" };

async function api(method: string, path: string, body?: unknown) {
  const r = await fetch(HUB + path, { method, headers: H, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text();
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${t}`);
  return t ? JSON.parse(t) : {};
}

// --- the demo site: /login (form) -> cookie -> /members
const site = Bun.serve({
  port: 0,
  fetch(req) {
    const u = new URL(req.url);
    const authed = (req.headers.get("cookie") ?? "").includes("member=1");
    if (u.pathname === "/members")
      return authed
        ? new Response("<h1 id=data>members-only data: 42</h1>", { headers: { "content-type": "text/html" } })
        : Response.redirect(`${u.origin}/login`, 302);
    if (u.pathname === "/login" && req.method === "POST")
      return new Response(null, { status: 302, headers: { Location: "/members", "Set-Cookie": "member=1; Path=/" } });
    return new Response(
      `<form method=post><h1>Sign in</h1><input name=user placeholder=user><input name=pw type=password placeholder=password><button>Sign in</button></form>`,
      { headers: { "content-type": "text/html" } });
  },
});
const SITE = `http://127.0.0.1:${site.port}`;

const s = await api("POST", "/api/sessions", { name: "demo", url: "about:blank" });
await api("POST", `/api/sessions/${s.id}/start`);
const st = await api("GET", `/api/sessions/${s.id}`);

const browser = await chromium.connectOverCDP(st.cdp);       // loopback only; shares the profile with the person
const ctx = browser.contexts()[0];
const page = ctx.pages()[0] ?? (await ctx.newPage());
await page.goto(`${SITE}/members`);

if (await page.locator("input[type=password]").count()) {
  const h = await api("POST", `/api/sessions/${s.id}/handoff`, { reason: "Sign in to the demo site", ttl_s: 1800 });
  console.log(`Needs a person. Open on a phone or PC: ${h.url}`);
  for (;;) {                                                  // long poll; the task is paused, not polling hot
    const w = await api("GET", `/api/handoffs/${h.id}?wait=30`);
    if (w.status === "done") break;
    if (w.status !== "pending") throw new Error(`handoff ${w.status}`);
  }
  await page.goto(`${SITE}/members`);
}
console.log("scraped:", await page.locator("#data").innerText());
await browser.close();
await api("POST", `/api/sessions/${s.id}/stop`);
site.stop();
```
