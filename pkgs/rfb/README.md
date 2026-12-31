# pkgs/rfb: live screen over RFB (VNC) and the browser

A machine that has pixels (cxemu's framebuffer, a test pattern, any cx program) gets a live
screen that people and agents can watch and drive: from any VNC viewer on the RFB port, or from a
browser on the web port (`http://127.0.0.1:PORT/`, the viewer page is built in). Written in cx from
RFC 6143 (RFB 3.8) and RFC 6455 (WebSocket); no third-party code.

| Module | What |
|---|---|
| `rfb.rfb` | the server: `rfb_open`, `rfb_step`, `rfb_damage`, `rfb_bell`, `rfb_cut_text`, `rfb_close` |
| `rfb.vncauth` | DES (FIPS 46-3) and the VNC Authentication challenge/response |
| `rfb.web` | the browser viewer page: an RFB client in the page, over WebSocket |
| `rfb.keymap` | X11 keysyms to Linux evdev key codes (US layout), for virtio-input keyboards |

## Plugging in a machine

```c
#pragma cx use rfb.rfb
#pragma cx use rfb.keymap

static int my_frame(void *ctx, rfb_frame *f) {      /* the current screen, copied during the call */
    f->px = fb; f->w = w; f->h = h; f->stride = w * 4;
    f->rshift = 16; f->gshift = 8; f->bshift = 0;   /* BGRX bytes, as a VESA/EFI framebuffer */
    return 0;
}
static void my_key(void *ctx, unsigned keysym, int down) {
    int code = rfbk_evdev(keysym, 0);               /* e.g. vin_key(kbd, code, down) */
}
static void my_pointer(void *ctx, int x, int y, int buttons) {
    /* absolute pixel; buttons: bit 0 left, 1 middle, 2 right, 3/4 wheel up/down */
}

rfb_ops ops = {ctx, my_frame, my_key, my_pointer, 0};
rfb_opts o = {0};
o.port = 5900; o.web_port = 5800; o.name = "cxemu";   /* o.password = "..." for VNC auth */
rfb_server *s;
rfb_open(&s, &o, &ops);
for (;;) { run_the_machine_a_little(); rfb_step(s, 0); }  /* or rfb_step(s, 10) when idle */
```

The server finds changes itself (16x16 tiles against a shadow copy, at most every
`min_interval_ms` while a viewer waits); `rfb_damage` hints a region. A viewer gets the next update
only after the previous one has left the socket, so a slow link gets fewer, larger updates and the
machine never waits. Bind defaults to 127.0.0.1. VNC Authentication is DES with an 8-byte password:
for loopback or a trusted LAN; use a tunnel beyond that.

The web port refuses a WebSocket from a page whose Origin differs from its Host, so a proxy in front
must pass Host through unchanged. Against DNS rebinding a browser's Host is checked too: with the
default loopback bind it must be a loopback address or `localhost`, also with a password; with another
bind it must be an IP address or `localhost`, or any name when there is a password. After five wrong
passwords in a row the server looks at one attempt every five seconds until the right one comes. The
page cannot be put in a frame; `rfb_opts.frame_same_origin = 1` makes the answers carry `X-Frame-Options: SAMEORIGIN` and `Content-Security-Policy: frame-ancestors 'self'`, for a viewer shown inside the host's own page. Browsers that enforce `frame-ancestors` use that policy and ignore the older header; its `'self'` can also match the same host over https with the same port, so treat the option as 'the host's own page', not as a stricter promise. A client that stops reading gets no further updates, and is dropped
when its other replies (acknowledgements, pongs, clipboard) pile up past 4 MiB.

## Checks

- `cx pkgs/rfb/check-rfb.cx --`: the server against a synthetic screen and a test client with its
  own Raw/RRE/Hextile decoders: every update must reproduce the screen pixel for pixel, across 32
  bpp (both byte orders), 16 bpp and 8 bpp formats, RGBA and BGRX sources, random changes, resize,
  held requests, input, clipboard, bell, VNC auth (3.3/3.7/3.8), and the HTTP/WebSocket front.
- `cx pkgs/rfb/check-vncauth.cx --`: DES known answers (NBS tables), round trips, VNC auth vectors.

## Progressive pictures (slow or distant links)

A client that lists the private pseudo-encoding `0x43590000 | KB` (KB = how much one update may carry, 1..4095) gets a
large change at once as one small JPEG stretched over the whole area, then sharp blocks, those nearest the pointer first,
within the budget per update. A change that fits the budget is sent sharp straight away. New changes always go before
sharpening. The viewer page asks for it by default and adapts the budget to the link; `?prog=0` turns it off.

When the connection never came up, the page asks `GET why` next to the page and shows that text, if the server has one.
