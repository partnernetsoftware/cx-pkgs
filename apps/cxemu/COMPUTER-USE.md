# cxemu computer use: the agent-facing contract

cxemu is a headless virtual machine that an AI agent drives as its own work computer. This file
is the contract between the agent (an MCP client) and cxemu: the tools, what their arguments
mean, what comes back, and what holds on every guest. The server is `apps/cxemu/cqmcp.cx`
(`cxemu mcp ...`, MCP over stdio, protocol 2025-06-18); the guest agents are
`apps/cxemu/guest/cxqga.cx` (Linux) and `apps/cxemu/guest/cxqga-win.cx` (Windows).

## 1. Ground rules

- **Coordinates are screen pixels** of the guest framebuffer, origin at the top left, on every
  tool: `screenshot`, `click`, `drag`, `a11y_*` bounds. A scaled or cropped screenshot says how to
  map back (`screen x = region x + image x / scale`).
- **Two input paths.** The host injects keys and pointer events through virtio devices (works
  from the first boot message, with no guest agent: login screens, installers, hung desktops).
  The guest agent commits Unicode text, reads the clipboard and the accessibility tree.
- **Prefer elements over pixels.** `a11y_find` + `a11y_act` hit the right control whatever the
  theme, scale or window position. Use pixels when the app has no accessibility (games, canvas,
  remote desktops) or to check what a person would see.
- **Do not poll with screenshots.** After an action call `screen_diff` (what changed, cheap) or
  `wait_for` `screen_stable` (the app finished drawing) or `screen` (anything changed).
- Every input tool returns once its events reached the guest's input queue, not before; a tool
  error is a result with `isError: true` and a sentence saying why.

## 2. Tools

| Tool | Arguments | Result |
|---|---|---|
| `screenshot` | `x y w h` region (all four), `display` (one monitor), `scale` 0.1..1 or `max_width`, `cursor` (default true) | PNG + a line with size, mapping and pointer position; sets the `screen_diff` baseline |
| `screen_diff` | `image` (PNG of the changed area), `keep` (leave the baseline), `tile` | `no change` or `changed: N of M tiles (p%) in K areas` + `[x,y wxh]` lines |
| `wait_for` | `condition` agent / screen / screen_stable / serial; `x y w h` region; `stable_ms` (600); `text` (serial); `timeout_ms` | `condition met` or a timeout error |
| `click` | `x y`, `button` left/right/middle, `count` 1..3, `modifiers`, `hold_ms` | `click at (x,y)` |
| `move` | `x y`, `duration_ms` (glide in steps) | `pointer at (x,y)` |
| `mouse_down` / `mouse_up` | `button`, optional `x y` | the button state |
| `drag` | `x y` start, `to_x to_y` or `path` [[x,y],...], `button`, `modifiers`, `duration_ms` (400), `steps`, `hold_ms` (120) | `dragged from ... to ...` |
| `scroll` | `clicks` (vertical, + is up), `dx` (horizontal, + is right), optional `x y`, `modifiers` | `scrolled ...` |
| `type` | `text` (any Unicode), `method` auto / keys / unicode / paste, `delay_ms` | `typed N characters (...)` |
| `key` | `combo` (`Return`, `ctrl+s`, `alt+F4`, `ctrl+shift+t`, `super`), `hold_ms`, `repeat`, `delay_ms` | `pressed ...` |
| `key_down` / `key_up` | `key` (one key name) | held / released |
| `release_all` | | every held key and button released |
| `cursor_position` | | pointer, buttons held, key codes held |
| `clipboard_get` / `clipboard_set` | `text` | the guest clipboard text / `clipboard set (N bytes)` |
| `set_clock` | `unix` (optional, default: the host's time) | `done`; sets the guest wall clock through the agent (Linux and Windows agents). Call it first in a fork of a snapshot: the guest clock stopped when the snapshot was taken |
| `a11y_tree` / `a11y_find` / `a11y_at` / `a11y_act` | see section 4 | element lines |
| `exec` / `spawn` / `read_file` / `write_file` | `argv`, `path`, `text` or `base64` | output, pid, data |

Files of 64 KiB or more: with `--net user` (the guest has the user-mode network) `write_file` and `read_file` move them
through the guest network instead of the serial line: the host offers the bytes under a one-time name at
`http://<gateway>:8765/<token>` and the agent runs the guest's `curl` (Windows: `curl.exe`; Linux: `curl`, or `wget` for
writes) to fetch or upload them, 2 to 3.6 MB/s against about 23 KB/s on the serial line to the Windows agent. Nothing else on the
host is reachable from the guest by this (no `hostloop`). Whatever fails (no network in the guest, no curl, a short
transfer) falls back to the serial line; the reply says "(through the guest network, N ms)" when the network was used.
A Windows guest refuses more than 1 MiB over the serial line, with the reason the network was not used. A fork has a
network card only when it was started with `--net user`, whatever the snapshot was taken with; the guest sees the card
plugged in or pulled out and needs a few seconds for DHCP.
| `record_start` / `record_stop` | `dir` (host), `fps` (5), `frames` (true) | where, and counts |
| `displays` | | the screen size, then `display N: WxH at X,Y; host offers WxH` per monitor |
| `set_display` | `display`, `width`, `height`, `enabled` (true) | the guest's new layout (xrandr lines) |
| `serial_log` / `status` | | console tail / machine state |

`modifiers` is a list (`["ctrl","shift"]`) or a combo string (`"ctrl+shift"`). Key names:
`ctrl shift alt super altgr return escape tab backspace delete insert home end page_up page_down
up down left right space capslock menu print f1..f12`, or one unshifted US-layout character.

## 3. Text, input methods and keyboard layouts

- `type` with `method` `auto`: ASCII goes as US-layout key presses from the host (the guest's
  keyboard layout must be US for these); anything else goes to the guest agent as committed
  characters. The agent's way is per guest: Linux binds a free keycode to the character's
  Unicode keysym and presses it through XTEST (`apps/cxemu/guest/qinput.cx`); Windows sends
  `KEYEVENTF_UNICODE` input (`pkgs/win/input.cx`).
- Committed characters bypass the input method: 中文, 日本語, emoji and accents arrive as typed,
  with no candidate window. To drive an input method itself (pinyin composition), send its keys
  with `key` / `type` method `keys` and read the candidates from the screen or the a11y tree.
- `method` `paste` puts the text on the guest clipboard and presses ctrl+v: for apps that ignore
  synthetic Unicode keys. It leaves the text on the clipboard.
- Text typed through the agent needs it up (`wait_for` `agent`); before that only ASCII works.

## 4. The accessibility schema (every guest)

One schema for all guests, kept in `apps/cxemu/a11y-schema.tsv` and enforced on the agents'
sources by `apps/cxemu/check-a11y-schema.cx`.

- **Element**: `{"id":"e12","parent":"e3","depth":2,"role":"button","name":"Save","value":"...",
  "bounds":[x,y,w,h],"pid":123,"states":[...],"actions":[...]}` plus the platform's raw facts
  (`atspi_role` on Linux; `aid` AutomationId and `cls` class name on Windows; `ax_role` on
  macOS). Ids are stable for the element's life within one agent run; a gone element answers
  `unknown element` / `element is gone`.
- **Roles**: the lower-case UI Automation control type names (`button edit window pane checkbox
  radiobutton combobox list listitem menu menubar menuitem tab tabitem tree treeitem table
  dataitem headeritem text image hyperlink scrollbar slider spinner progressbar toolbar
  statusbar tooltip document group separator ...`), plus `application` and `unknown`. The TSV
  lists for each role the UIA control type id, the AT-SPI roles mapped onto it and the macOS AX
  roles the macOS agent (`guest/qax.cx`) maps onto it.
- **States**: `enabled focusable focused offscreen password checked mixed expanded collapsed
  selected readonly`.
- **Actions**: `invoke focus set_value toggle expand collapse select scroll_into_view
  default_action get_value close`, and through host pixels at the element's centre `click
  double_click right_click`, and `type` (focus, then the text: Unicode included).
- **Tree text** (MCP side): one element a line, `eN role "name" ="value" [x,y wxh] {states}
  actions=...`, indented by depth; `a11y_find` lists matches flat.

## 5. Recording

`record_start` `dir` writes on the host: `frame-NNNNNN.png` whenever the screen changed (at most
`fps` a second) and `events.jsonl`, one JSON object a line:

```
{"t":0,"start":"cxemu recording","fps":5,"frames":true}
{"t":120,"frame":"frame-000001.png","w":1024,"h":768}
{"t":980,"input":"click","args":{"x":10,"y":20}}
{"t":5021,"stop":true}
```

`t` is milliseconds since the start. Input lines carry the tool's arguments as given, typed text
included: do not record sessions that type secrets.

## 6. Guest agent wire ops (host to agent, one JSON object a line)

Shared by `cxqga` and `cxqga-win`: `ping`, `status`, `exec`, `spawn`, `read`, `write`,
`a11y_tree`, `a11y_find`, `a11y_at`, `a11y_act`, `clipboard_get` (-> `text`), `clipboard_set`
(`text` -> `done`), `type_text` (`text`, `method` unicode / paste -> `done`), `display_sync`
(Linux: connected outputs at their preferred mode, left to right, others off -> `text`). Windows also has
`input` (the agent's own SendInput, for guests without virtio input).

## 7. Limits now, and what comes next

- Monitors: with `cxemu --gpu N` (and `--fb WxH`) the guest gets a virtio-gpu with N outputs,
  the first at the `--fb` size, the others unplugged. All monitors form one screen (X puts them on
  one root window, left to right): every `x,y` stays a screen pixel, `displays` tells where each
  monitor sits, `screenshot display=N` crops one, and `set_display` plugs, unplugs or resizes one
  (the agent then runs xrandr; the screen size changes, so take a new screenshot). Without
  `--gpu` there is one fixed-size display (the linear framebuffer). The VNC / browser viewer still
  shows the linear framebuffer only. Windows guests need a virtio-gpu driver (not yet). `snapshot`
  also saves the virtio-gpu (monitors, scanouts, cursor, every resource with its pixels);
  restore it with the same `--gpu N` and `--fb WxH` (a different device list is refused).
- The live picture for people is VNC / the browser viewer (`--vnc`, `--web`). Programs that
  want every change as it happens use the agent stream (section 8). A viewer started without
  `--vnc-password` gives full keyboard and pointer control to any local program that can reach
  the port (a web page cannot: browsers name their Origin, and another site's is refused).
- Host key presses assume a US layout in the guest; other layouts: use `type` (Unicode).
- The arm64 firmware machine (`cxemu fw --arch arm64 --firmware AAVMF_CODE.fd --nvme DISK --mcp
  [--serial-log FILE]`, for Windows 11 arm64 and Linux arm64 on HVF, KVM or the soft CPU) serves
  the same tools. It has a USB xHCI controller (the first PCI slot after the disks whose interrupt line no disk uses: 00:03.0 with two disks) with one HID device: an absolute
  pointer (report id 1) and a keyboard (report id 2), driven by the guest's inbox drivers, so
  `click`, `move`, `drag`, `scroll`, `type` and `key` work once the guest has loaded its USB stack;
  `screenshot` shows what the guest drew through UEFI GOP (none before the firmware sets it up);
  `serial_log` is UART0. Not there yet: `exec`, `spawn`, `read_file`, `write_file` (they need the
  guest agent on UART1) and `snapshot`. Until then copy files in on a second NVMe disk (a FAT or
  tar image, `--nvme-ro`) and start programs by typing into the guest. `--no-usb` leaves the
  controller out. Unverified on Windows arm64 at the time of writing: whether Windows takes the
  controller on INTx here (the machine has no MSI controller).
  With `--gpu WxH` the screen is a virtio-gpu output instead (also what `screenshot` shows); `--vblk IMG` and
  `--virtio-net` give guests without NVMe or USB network drivers virtio disks and a virtio network adapter.
  `--touch` turns the pointer into a one-finger touch screen for Android guests: `click` is a tap and a
  drag is a swipe; the wheel and the other buttons are not sent.
  `--dt` gives the guest a device tree instead of ACPI tables: arm64 Linux and Android kernels without the EFI
  clock driver then find the machine's clock and start with the right date. Not for Windows.
  `--web PORT` shows the live screen in a browser with keyboard and pointer (`--vnc PORT` for a VNC viewer).
- macOS guests (`cxemu macos mcp`, AX accessibility in `guest/qax.cx`) follow the same schema;
  their MCP server (`cqmac.cx`) has the same v2 tools. Differences: shortcuts use `cmd`
  (`cmd+v`, `cmd+space`); `type` method unicode posts CGEvent Unicode key events from the agent
  (`guest/qmin.cx`, needs the Accessibility grant), paste uses the general pasteboard then cmd+v;
  there is no `serial_log`, `wait_for` has no `serial`, and `snapshot` is `save_state` (VZ).

## 8. The agent stream (`cxemu mcp ... --stream unix:PATH|tcp:PORT`)

A binary push protocol next to the MCP tools, for harnesses that watch the screen continuously
or drive input at a high rate. The server pushes the rectangles that changed (16x16 tiles merged)
at up to `fps` a second, each frame ended by a FRAME message with the pointer; input sent on the
socket goes into the same timed input queue as the tools, so held keys and the pointer stay one
state. A client that does not read is skipped, never waited for. Up to 4 clients.

Every message, both ways: `u32 LEN` (little-endian), then `u8 TYPE` and LEN-1 payload bytes.

| Type | Direction | Payload |
|---|---|---|
| 1 HELLO | server | `u32 0x53515843` ("CXQS"), `u16 version` (1), `u16 0` |
| 2 SIZE | server | `u32 w, h`: the screen size; a full frame follows |
| 3 RECT | server | `u32 seq, u16 x, y, w, h, u8 enc, 3 x u8`, then RGBA rows (enc 0) or their raw deflate (enc 1) |
| 4 FRAME | server | `u32 seq, u64 t_us, u16 rects, u16 0, i32 px, py` (pointer) |
| 5 PONG | server | `u32 token, u64 t_us` |
| 0x81 KEY | client | `u16 evdev code, u8 down, u8 0` |
| 0x82 MOVE | client | `i32 x, y` (screen pixels) |
| 0x83 BUTTON | client | `u16 BTN_LEFT 0x110 / RIGHT 0x111 / MIDDLE 0x112, u8 down, u8 0` |
| 0x84 WHEEL | client | `i16 dy (+ up), i16 dx (+ right)` |
| 0x85 CONFIG | client | `u16 fps (1..60, default 30), u8 enc (0 raw, 1 deflate), u8 full (1: resend everything)` |
| 0x86 PING | client | `u32 token` (answered with PONG as soon as it is read: the socket round trip) |

Unknown types are ignored, so later versions can add messages. The reference client is
`apps/cxemu/check-cqstream.cx`; the KVM run in `tests/run-desktop-gpu.cx` prints the measured
input-to-frame and PING latencies.

## Faults: run a program on a bad machine

- `cxemu fw --arch arm64 ... --disk-fault cut=N[,torn=BYTES][,volatile][,seed=S]`: the power fails inside the Nth write that
  reaches a writable NVMe disk; its first BYTES (whole sectors) land, the guest gets no completion for it or anything later, and
  cxemu exits 0 with the image as a real disk would be left. `volatile` keeps writes in a drive cache until the guest flushes, so
  unflushed ones are lost at the cut; with `seed` each of them survives with even odds, the same ones for the same seed.
- `--net user,loss=PCT,delay=MS,seed=N`: PCT percent of frames are dropped each way; frames to the guest arrive MS late.

## 8. The app lab: test your app in a clean guest

`cxemu-lab` (apps/cxemu/cxemu-lab.cx) is how an app's own thread or agent tries the app the way a
person would, in a guest that starts clean every time and is thrown away afterwards.

```
cx build apps/cxemu/cxemu-lab.cx -o cxemu-lab
cxemu-lab --cxemu ./cxemu --kernel vmlinuz --disk rootfs.img \
          --app ./myapp:/opt/app/myapp --host-net --out lab-out          # interactive
cxemu-lab ... --run '/opt/app/myapp --selftest'                          # one command
cxemu-lab --cxemu ./cxemu --restore SNAPSHOT-DIR --app ./myapp ...       # fork of a snapshot
```

- Interactive (no `--run`): standard input and output are the guest's MCP server (the tools of
  section 2). Start it as an MCP stdio server of the agent; close standard input to end the session.
  `lab: ...` progress lines go to standard error only.
- `--app SRC[:DEST]` copies a host file into the guest (mode 0755, default `/opt/app/<name>`);
  files above 384 KiB are sent in parts and joined. Use `exec` to unpack a release package there.
  Read results with `read_file`, terminal output with `exec` / `serial_log`.
- `--host-net` is `--net user,hostloop`: the guest reaches the host's 127.0.0.1 at 10.0.2.2, so a
  test web server or SOCKS5 hop listening on the host loopback works, and the host can stop and
  start it while the guest runs. The guest does not need a GitHub login or the internet.
  With a user network cxemu adds `cxqga.net=ADDR/PREFIX,GATEWAY,DNS` to the kernel command line and the
  agent (as init) sets eth0 to 10.0.2.15/24, the default route via 10.0.2.2 and `nameserver 10.0.2.3`
  in /etc/resolv.conf; the image needs no `ip` tool. The loopback interface is up as well.
- Snapshots: take one with the `snapshot` tool once the guest is set up (desktop up, runtime
  installed). `--restore DIR` then starts a fork in seconds with a copy-on-write disk, so each
  scenario begins from the same state. Without `--restore` the base disk is copied sparse and never
  written.
- At the end `OUT/final.png` (the last screen) and `OUT/serial.log` are saved and the throwaway
  disk is deleted (`--keep` leaves it).
- Guests: Linux x86_64 desktop works today (Xorg, AT-SPI, mousepad as the reference app); build the
  image with `cx run apps/cxemu/lab/mk-desktop-image.cx -- OUTDIR [EXTRA-DEB,...]` (add
  `libwebkit2gtk-4.1-0` for WebKitGTK apps).
- Windows x64: `cxemu-lab --fw OVMF.fd --restore SNAPSHOT-DIR --app SRC... [--run CMD]`. The snapshot
  is the one `cxq-check prepare ... --job-slot MB` writes (a Windows image booted to its agent, plus
  an empty read-only second disk). The apps travel as a tar on that disk (COM2 is too slow for
  packages), are copied to `C:\cxq-job.tar` and unpacked into `C:\work`; `--run` executes there with
  `cmd.exe`. Without `--run` the MCP session is handed over as on Linux. A restored guest can take
  minutes before its agent runs a process; the lab waits up to 12 minutes. Not yet: a network card
  (the UEFI PC has none, so `--host-net` does nothing there) and the WebView2 runtime in the image.
  The macOS guests on the M4 are not part of the lab.
