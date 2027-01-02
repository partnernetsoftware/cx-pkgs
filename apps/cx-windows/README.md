# cx-windows: Windows simulation on Linux

For the transition release, the sibling `cx-win32` launcher executes `cx-windows`
in place. Both commands run as `cx-windows` and use that name in diagnostics.

`cx-windows` loads a Windows x86_64 console program (a PE image) on a Linux x86_64 host and runs
its code natively. Nothing boots: the program's calls into the system DLLs are answered by the
`vm.win32` module (`pkgs/vm/win32.cx`), which is written in cx from the public Windows
documentation. It is the Windows counterpart of `cx-darwin`.

It is a part of `cxsimu` (programs in user mode) and will be renamed `cx-windows`: "win32" is the Windows interface, the programs are
64-bit. Which tool is for what, and how this
differs from a whole machine in `cxemu`: [section 0b of the cxemu PRD](../cxemu/prd/025-0b-whole-machine-or-program-only.md).

It exists so that a Windows build of a cx program can be checked in seconds on the machine that
built it, before (not instead of) the run on real Windows.

```
cx build -b win/x86_64 hello.cx -o hello.exe
cx-windows hello.exe a b                      # C: is the host root
cx-windows --root ENV --mount 'C:\work=/srv/repo' 'C:\work\hello.exe'
cx-windows --imports hello.exe                # which imports are answered, which are not
```

Exit status: the program's (low 8 bits), 2 usage, 125 the program called something that is not
implemented, 126 the image could not be loaded. A caller that gates on this run treats 125 as
"needs the native Windows run", never as a pass or as the program's own failure.

## The rule: never pretend

A pass here is evidence, not proof. So the layer never answers a call it does not implement:

- an unimplemented function, flag, information class or option ends the run with
  `cx-windows: unimplemented DLL!Name` (or the argument value) and exit status 125;
- `W32_UNK=FILE` collects those names, one a line, over a whole test run;
- `W32_TRACE=1` prints every call with its arguments and result; `W32_TRACE=/path` writes them to
  `/path.<pid>`, one file per process and one whole line per call with a time and the thread, which is
  what a program of several processes needs;
- `W32_SURVEY=1` is for finding out what a new program needs: an unimplemented function is
  named, fails with error 120 and the run goes on to the next one. The result of such a run
  means nothing: it ends with status 125 however the program ended, unless it crashes first.

A system DLL is known by name only when at least one of its functions is written here.
`LoadLibrary` of any other fails with error 126, as on a Windows that lacks it (minicon looks
for `dwrite.dll` this way and goes on without it); a program that imports one does not start.
Functions imported by number are bound for `ws2_32` and `oleaut32`, whose numbers are fixed.

The yardstick is the list of checks that pass on the native Windows CI job for the same commit.
`wincheck` (below) runs exactly those and reports each one that does not pass here.

## Layers

| Layer | What | State |
|---|---|---|
| 1 loader and kernel services | PE32+ mapping, relocations, imports, TEB/PEB, the Windows x64 calling convention, faults as Windows exceptions (vectored handlers, the handlers of the frames on the stack, unhandled filter), stack unwinding over the program's unwind tables, processes, jobs, handles | working |
| 2 environment | the system DLL functions written in cx (289 so far: kernel32, UCRT, ws2_32, parts of ntdll and advapi32, random numbers); drive C: as an environment directory with mounts; case-insensitive names; built-in `cmd.exe`; placeholders for host tools | working for the console programs cx builds; grows by the unimplemented list |
| 3 desktop | windows, drawing and input: user32 and gdi32 written in cx, drawn into a desktop picture that a viewer or the computer-use tools read, with input from a pipe | first slice working (see Desktop): windows, child windows, message loop, timers, painting with solid pens and brushes, font files drawn by pkgs/font and one built-in face, the controls and dialogs listed under Desktop, message boxes, memory contexts with bitmaps |

## Environments

Without `--root`, drive C: is the host's root directory: quick, but the program sees Linux files
(`/bin/sh` exists).

Without it there are no program files under `System32`, so the built-in programs (`cmd`, `where`,
`ping`, `schtasks`, `taskkill`, `sc`, `sort`, `whoami`, `icacls`) start by their bare name only.

With `--root DIR`, C: is `DIR`, an environment that holds only what a Windows system would:
`C:\Windows\System32`, `C:\Users\cx` with its temp directory, `C:\cx\bin` for tools. Host
directories are attached with `--mount 'C:\path=/host/dir'`, once per mount (split at the first
`=/`, so either side may contain `;`); `Z:` is the whole host. `PATH`, `TEMP`, `USERPROFILE` are
the environment's own and host-only variables (`HOME`, `TMPDIR`, `SHELL` ...) are not passed in.
An environment is a plain directory: copy it to fork it.

In an environment the Windows path length limits hold, because the paths a program sees there
are Windows paths: a path whose full form reaches 260 characters fails unless it is written in
the `\\?\` form (`ERROR_PATH_NOT_FOUND`), `CreateDirectory` stops at 248 and `SetCurrentDirectory` at 259
(both `ERROR_FILENAME_EXCED_RANGE`); the values are those of a native run. Lengths are
counted in UTF-16 units. Without `--root` the paths are host paths under a made-up `C:` and no
limit is applied. `pkgs/win/check-path-limits.cx` measures the limits and runs on real Windows
and here.

File name rules hold there too: a name with a control character or one of `< > | " ? *` is
refused (`ERROR_INVALID_NAME`; a search pattern may hold them), dots and blanks at the end of
the last name are dropped unless the path is in the `\\?\` form, and letter case does not tell
names apart. `pkgs/win/check-name-rules.cx` checks these on real Windows and here.

Sharing modes hold with or without an environment. Every open of a file is checked against the
opens that exist, in this process or any other run: the access it asks for against what they
share, and what it shares against the access they have (`ERROR_SHARING_VIOLATION`). A file
that is open cannot be deleted or renamed unless every open shares deletion; then the name
goes at once and can be made anew while the old handle lives, as current Windows does it
(measured on Windows Server 2025; older systems kept the name until the last handle closed).
The state is kept as open-file-description locks on the file itself, far past any data, so it
follows duplicated and inherited handles and ends with the process.
The image of a running program cannot be deleted (`ERROR_ACCESS_DENIED`) or opened for
writing; a rename that replaces a file fails with `ERROR_ACCESS_DENIED` when that file is
open, running or read-only; a directory that holds an open file, at any depth, cannot be
renamed (the walk gives up past 20000 names). `pkgs/win/check-share-rules.cx` and
`pkgs/win/check-in-use.cx` check these on real Windows and here. Opens made through the C
runtime follow the same rules: `_open` (and `fopen`, which goes through it) shares reading
and writing but not deletion, so a file open that way cannot be deleted or renamed until it
is closed, and `_sopen` takes `_SH_DENYRW`, `_SH_DENYWR`, `_SH_DENYRD` or `_SH_DENYNO`. `NUL`
as the last name of a path is the null device in any directory; `nul.txt`, `CON`, `COM1`,
`AUX` and `LPT1.log` inside a directory are ordinary files, as on current Windows.
`pkgs/win/check-dev-crt.cx` holds both sets of values as measured on Windows Server 2025 and
on Windows 11 arm64. The image file of a loaded module is held like the
program's own until `FreeLibrary` unloads it: it can be read and renamed, an open for writing
gives `ERROR_SHARING_VIOLATION` and a delete `ERROR_ACCESS_DENIED`. A program image can be
loaded as a library; it is mapped and its entry point is not called. `fopen` shares like
`_open` in every mode (measured: `pkgs/win/check-held-files.cx`). `CopyFile` refuses a
read-only target and one that is open.

`--env clean` passes no host variable at all: the program starts with the variables every
Windows process has and the environment's own, plus each `--set NAME=VALUE`. Use it when the
host's variables must not leak into what runs inside (an agent's sandbox). `--env host` is the
default described above. A library user calls `w3_mount`, `w3_env_mode` and `w3_env_put`.

`cmd.exe` is built in (`/c`, or a prompt reading lines from the standard input, with `&`, `&&`, `||`, `set`, redirections, `echo`, `exit`, `type`, `copy`, `del`, `mkdir`, `dir /b`, `ver`, `cls`, `mklink`, `cd`,
`ping` as a delay, and starting programs).

`where.exe` and `ping.exe` of `System32` are built in too, as programs a script can start by name
(files that start with `#!cx-win32 builtin NAME`). `where` looks plain names up in the current
directory and then `PATH`, with `PATHEXT`. `ping` answers for the environment's own loopback
(`127.0.0.0/8`, `::1`, `localhost`) once a second, with `-n` and `-w`, and ends with
`STATUS_CONTROL_C_EXIT` on Ctrl+C; nothing here sends ICMP, so any other target ends the run by name.

`sort.exe` is built in too, for what a script pipes through it: lines from standard input come out in
order, letters without regard to case, each ended CRLF. Windows orders by the user's locale, so a line
with anything but letters, digits and blanks, two lines that differ only in case, a switch or a file
name is refused by name and never ordered by guess.

`sc.exe` is built in too, with a small service control manager behind it. A service is a file under
`C:\Windows\System32\config\cx-services` that holds its command line: `create NAME binPath= "command"`
(`start=`, `type=` and `DisplayName=` are read and dropped), `delete`, `start`, `stop`, `query` and
`control NAME paramchange` or `interrogate`. `start` runs the command in its own process group with no
console; that process calls `StartServiceCtrlDispatcherW`, which runs its `ServiceMain` on a new thread
and hands the controls `sc` sends to the handler it registered (`RegisterServiceCtrlHandlerW` or
`...ExW`) until `SetServiceStatus` reports `SERVICE_STOPPED`. `sc query` prints the state the service
last reported, and the Win32 error is the exit code as on Windows (1060 no such service, 1056 already
running, 1062 not started, 1073 exists, 1053 no answer in 30 seconds). A process that `sc start` did not
start gets `ERROR_FAILED_SERVICE_CONTROLLER_CONNECT` (1063) from the dispatcher. An environment has no
shutdown, so `sc control NAME shutdown` is this runner's own word for sending `SERVICE_CONTROL_SHUTDOWN`.
Only one service per process, no dependencies, no automatic start, no `OpenSCManager` family (named when
called).

`schtasks.exe` and `taskkill.exe` are built in as well. `schtasks` keeps a task as a file under
`C:\Windows\System32\Tasks` that holds its command line: `/Create /SC ONLOGON /TN name /TR command /F`,
`/Run`, `/End`, `/Delete /F` and `/Query /TN name`. An environment has no logon, so a task runs when
`/Run` asks: in its own process group, with no console and its standard handles on the null device;
`/End` ends that group. Other schedules and switches end the run by name. `taskkill /F` with `/IM name`
or `/PID n` ends processes that another process of the same environment started; the program given to
`cx-windows` itself is not in its reach. These four arguments are split as `CommandLineToArgvW` splits them.
A built-in program can also be the program `cx-windows` is given, by its path in `System32`.

`whoami.exe` and `icacls.exe` of `System32` are built in too. `whoami` prints `<domain>\<user>` in
lower case from `USERDOMAIN`/`COMPUTERNAME` (default `CX`) and `USERNAME` (default `cx`); `whoami /user`
prints the user name and the host-derived user SID (`S-1-5-21-3353-2026-1222-(1000+uid)`) in table,
`/fo list` or `/fo csv` form (with `/nh`). As on a standalone machine, `/upn` and `/fqdn` fail with
exit 1; options that need token groups, privileges or logon sessions (`/groups`, `/priv`, `/all`,
`/logonid`, `/claims`, `/si`) end the run by name with status 125. `icacls FILE` prints the file's
DACL; `/grant`, `/grant:r`, `/deny`, `/remove`, `/remove:g`, `/remove:d` and `/inheritance:e|d|r`
(with `/t`, `/c`, `/q`) store the Windows DACL in the host extended attribute `user.cx.acl` and mirror
effective allow/deny access into the file's POSIX mode bits so opens enforce it; `/reset` removes
`user.cx.acl` and restores default mode bits (`0644` for files, `0755` for directories).
`GetFileSecurity`, `GetSecurityInfo` and `GetNamedSecurityInfoW` read `user.cx.acl` when present.
Operations not modelled here (`/save`, `/restore`, `/setowner`, `/findsid`, `/verify`, `/substitute`,
`/setintegritylevel`, `/l`, wildcards, or a host file system without extended attributes) end the run
by name with status 125.

Alternate data streams (`file:name`, `file:name:$DATA`) are kept in the host file's extended
attribute `user.cx.ads.<name>`: a stream follows its file through a rename, goes with it, is
dropped when the file is overwritten (`CREATE_ALWAYS`, `TRUNCATE_EXISTING`, `_open` with
`_O_TRUNC`), and no directory listing shows it. `CreateFile`, `_open`, `DeleteFile`, `_unlink`,
`GetFileAttributes` and `GetFileAttributesEx` take such names; a stream holds up to 64 KiB and is
stored when its handle closes or the process ends. A host file system without user extended
attributes ends the run by name, and so does `_stat64` on a stream. `FindFirstStream` is not here.

A file that starts with `#!cx-win32 host /path/tool` is a placeholder: starting it runs that
host tool, with Windows absolute paths in its arguments translated. `wincheck --mkroot` puts
such placeholders for `sh`, `cat`, `sleep`, `tar` and the like in `C:\cx\hostbin`, where a
Windows CI runner has the Git for Windows tools. They stand in for those tools; they are not
Windows programs, and a test of a tool itself must use a real Windows build in `C:\cx\bin`.

## Registry

An environment has a registry: keys and values in one text file inside it,
`Windows\System32\config\cx-registry.tsv`, read when first needed, read again when another
process changed it and written back whole after each change, so a program finds on its next run
what it stored. Without an environment the registry starts empty and ends with the process.
Only the five root keys exist at first: nothing of a real Windows installation is pretended,
and a program that needs a key it did not create gets "not found". The usual calls are there
in both forms (open, create, close, query, set, delete value, delete key and tree, enumerate
keys and values, key information, `RegGetValue`); names compare without case. Not there, each
ending the run by name when used: access rights and security on keys, expansion of `REG_EXPAND_SZ` in `RegGetValue`, change notices, hive files,
transactions. Byte-string calls take and give UTF-8. The 32-bit view (`KEY_WOW64_32KEY`)
reads and writes `HKEY_LOCAL_MACHINE\SOFTWARE\WOW6432Node` in place of
`HKEY_LOCAL_MACHINE\SOFTWARE`; the keys that Windows shares between the two views are not told
apart.

## Desktop

A program that opens windows needs nothing extra: the desktop is a picture in memory, 1024x768
unless `--desktop` says otherwise. Two options connect it to the outside:

- `--desktop FILE[:WIDTHxHEIGHT]` keeps the picture in FILE, which a viewer maps. Little-endian
  header of 32 bytes: the 8 bytes `CXW3DSK1`, `u32` width, height, stride in bytes, 4 unused
  bytes, then a `u64` frame counter that goes up after each new picture is complete; XRGB8888
  pixels follow. The file stays after the program ends, showing the last picture.
- `--input FD` reads input from an inherited descriptor: records of 12 bytes, `u32` type, `u32`
  code, `i32` value, with the type and code numbers of Linux input events. `EV_ABS` 0 and 1 are
  the pointer, scaled 0..32767 over the desktop; `EV_KEY` 0x110-0x112 the mouse buttons, other
  `EV_KEY` codes keys (`KEY_*`, US layout); `EV_REL` 8 the wheel; `EV_SYN` ends a group. When
  the writer closes its end there is no more input. FD may be 0: the program then reads an empty
  standard input.

Several processes can share one desktop file. A child process of a program started with
`--desktop FILE` is attached to it by itself, and `--desktop-join FILE` attaches a program
started separately (the file must exist; its size is taken from the header). Each process draws
its own windows on the one screen and a screen read (`GetDC(0)`, `BitBlt` from the screen) in
any of them sees all of it, which is what a screen-sharing program and the program it shows
need. Known differences: windows of different processes do not know each other (no common
stacking order, `FindWindow` and `EnumWindows` see only the caller's own, a later draw wins
where two overlap), and input goes only to the process that was given `--input`. Without a
desktop file every process has a private screen. An empty desktop shows the desktop colour.

Top-level windows have a one-pixel
frame, a caption with the title and a close box, and can be moved by the caption. The window classes are the
program's own and these system ones:

- `BUTTON`: push buttons, check boxes with two or three states, radio buttons in `WS_GROUP`
  groups, group boxes.
- `STATIC`: text.
- `EDIT`: one line or, with `ES_MULTILINE`, several (kept as CR LF, not wrapped); a caret and a
  selection, the line and selection messages, a text limit, password and digits-only fields.
  `WM_COPY`, `WM_CUT`, `WM_PASTE` and Ctrl+C, X, V, A work on the clipboard. There is no undo: that
  message ends the run by name.
- `LISTBOX`: one column of text, one selection, sorted or not, item data, find and select by
  text, mouse, arrow keys and wheel. No scroll bar is drawn. Multiple selection, owner drawing
  and columns end the run by name.
- `COMBOBOX`: the drop-down list kind (`CBS_DROPDOWNLIST`). Its list is a top-level window of
  its own shown under the field, never the active window; a press outside closes it. The kinds
  with an edit field end the run by name.

A window that handles dialog keys itself gets them from `IsDialogMessage`: Tab and Shift+Tab
over the `WS_TABSTOP` controls, Enter to the default button, Esc to the cancel button, arrow
keys within a group. `EnableWindow` greys a control and keeps the mouse and Tab off it.

Dialogs come from templates too: `DialogBoxParam`, `CreateDialogParam` and their `Indirect`
forms read both template layouts, from memory or from the `RT_DIALOG` resources of the
program or of a loaded DLL file. A modal dialog disables its owner and runs its own message
loop; `EndDialog` ends it. One dialog unit is 2 pixels each way whatever font the template
names, because controls are drawn in the built-in face. A template with a menu, a window class of its own, a child
dialog (`DS_CONTROL`), an icon or bitmap control, or creation data ends the run by name.

Resources of the program and of DLL files are read with `FindResource`, `LoadResource`,
`SizeofResource` and `LoadString`. `LoadAccelerators`, `CreateAcceleratorTable` and
`TranslateAccelerator` turn keys into `WM_COMMAND`. The clipboard holds text
(`CF_UNICODETEXT`, `CF_TEXT`, `CF_OEMTEXT`) for this desktop only, not the host's; any other
format ends the run by name. `GlobalAlloc` handles are plain addresses.

Menus: a window's menu is one row under its caption (never wrapped) and takes that row from the
client area; popups are windows of the class `#32768` that are never the active window. A menu
comes from `CreateMenu` and `AppendMenu`, `InsertMenuItem` and the rest of that family, from
the `RT_MENU` resources (`LoadMenu`, both template layouts) or from the menu a window class
names. It is used with the mouse, with Alt and an underlined letter, F10, the arrow keys,
Enter and Esc; `TrackPopupMenu` shows one anywhere. While a menu is open the thread is in
the menu's own message loop, as on Windows, with `WM_INITMENUPOPUP`, `WM_MENUSELECT`,
`WM_ENTERMENULOOP` and `WM_EXITMENULOOP` sent and `WM_COMMAND` posted at the end. Keys with
Alt held arrive as `WM_SYSKEYDOWN` and `WM_SYSCHAR`; Alt+F4 closes. Lines are text: a bitmap,
an owner-drawn line or a column break ends the run by name. The system menu can be changed
(`GetSystemMenu`; greying its Close line turns the close box off) but is never shown.

Alt and a letter underlined in a dialog label does nothing. The other system classes,
minimising, message range filters and sending a message to a window of another thread end
the run by name. Memory device contexts hold 32-bit bitmaps
(`CreateCompatibleBitmap`, `CreateDIBSection` top-down or bottom-up); `BitBlt` copies between
any two pictures, the screen included, so a program can capture the desktop it runs on. Other
drawing on a bottom-up bitmap, other bitmap formats and other raster operations end the run by name.

A program can drive and inspect the desktop it runs on, the way a test tool does on Windows:

- `SendInput` and `SetCursorPos` feed the same queue as `--input` (mouse moves, absolute or
  relative, the three buttons, the wheel; keys by virtual key or scan code; characters with
  `KEYEVENTF_UNICODE`). An extended key given by scan code ends the run by name.
- UI Automation: `CoCreateInstance(CUIAutomation)` gives an `IUIAutomation` over this process's
  windows. The root element is the desktop, under it the visible top-level windows front to
  back, under each its visible child windows in creation order. Elements answer the common
  properties (control type, name, class, automation id = the control identifier, bounds, focus,
  process, window handle, runtime id, pattern availability, value); push buttons have the Invoke
  and LegacyIAccessible patterns, check boxes Toggle, radio buttons SelectionItem, edit fields
  Value, combo boxes ExpandCollapse and a read-only value, top-level windows Window (`Close`); a list box
is one List element without item elements. Elements
  of a destroyed window answer `UIA_E_ELEMENTNOTAVAILABLE`. The method tables have the size
  Windows gives them; a method not listed here ends the run by its name, such as
  `uiautomationcore!IUIAutomationElement::FindAll`. `ole32` has `CoInitialize(Ex)`,
  `CoUninitialize`, `CoCreateInstance` and the task allocator, `oleaut32` the BSTR, VARIANT and
  one-dimension SAFEARRAY calls these need.

What differs from Windows on purpose or for now:

- The automation tree has only windows: Windows also shows a title bar element with the system
  menu and the caption buttons under each top-level window, and gives the control, content and
  raw views different trees. Conditions, cache requests, `FindAll` and event handlers are not
  here. Only the program itself can look at its desktop: a second process gets its own.
- `GetKeyState` and the Shift, Ctrl and Caps Lock state behind `WM_CHAR` follow the key messages
  as they are read, as on Windows; `GetAsyncKeyState` follows the input.
- Fonts are the font files of the environment's `C:\Windows\Fonts` (TrueType and OpenType,
  collections too), read and drawn by pkgs/font. `CreateFont` takes the face of the family asked
  for, nearest in weight and with the asked slant; for a family that is not there it takes a
  fixed-pitch face when one was asked for and there is one, else any face, and `GetTextFace`
  names what was taken (Windows substitutes too, by a scoring of its own). A negative height is
  the em height in pixels, a positive one the cell height. Nothing is hinted and advances are
  the scaled table values, so a width can be a pixel off what Windows gives a hinted face; bold,
  italic and underline are not made up for a face that lacks them. `GetGlyphOutline` gives
  metrics, a 1-bit bitmap or coverage in 5, 17 or 65 levels with the identity matrix; the
  outline formats end the run by name. `GetFontData` reads a table or the whole file.
- Buttons, check boxes, radio buttons, group boxes and static text draw their labels in the font
  the program gave them with `WM_SETFONT`, or else in a proportional face of the environment
  ("Segoe UI", "Tahoma", "MS Shell Dlg", "MS Sans Serif", "DejaVu Sans", "Liberation Sans",
  "Arial", or the first proportional one found) at 12 pixels. An `&` marks the mnemonic letter,
  which is underlined (`&&` is one `&`; `SS_NOPREFIX` text is drawn as it is). Pressing Alt with
  that letter in a dialog does nothing yet.
- With no font file, and for a font asked for without a family or a fixed pitch, and in edit
  fields, list boxes, combo boxes, menus and captions, text is drawn in one built-in 5x7 face
  ("System") at whole multiples; a character outside ASCII is drawn as a box. That face has no outlines, as a
  Windows raster font has none. A host directory of fonts can be mounted:
  `--mount 'C:\Windows\Fonts=/usr/share/fonts/truetype/dejavu'`.
- `StretchDIBits` and `SetDIBitsToDevice` copy 32-bit pixels one to one; stretching, a band of
  scan lines and other depths end the run by name.
- An invalid area is always the whole client area, and `WM_PAINT` clips to it.
- `WM_SIZE` and `WM_MOVE` of a top-level window arrive when it is first shown; there are no
  `WM_NCCALCSIZE`, `WM_GETMINMAXINFO`, `WM_WINDOWPOSCHANGED`, `WM_NCHITTEST` or `WM_SETCURSOR`
  messages. The pointer and icons are not drawn (a viewer draws the pointer).
- `msctls_progress32` (after `InitCommonControls`) is a horizontal bar with a position, a range
  and a step; the vertical and marquee styles and its other messages end the run by name.
- The other common controls that are here are the ones a file manager is made of, written from
  their documentation: `ToolbarWindow32` (buttons with pictures from an image list or from the
  program's bitmap, texts, separators, drop-down buttons; a click sends the button's command),
  `msctls_statusbar32` (parts, texts, the simple mode; it lies along the bottom of its parent),
  `ReBarWindow32` (bands one under another, each as wide as the bar; no gripper, no dragging),
  `SysListView32` in details view only (columns with a header row, a small image list, texts
  kept or asked of the parent with `LVN_GETDISPINFO`, selection by pointer and keys, sorting
  through the program's compare function; no horizontal scrolling, no editing of labels, the
  header's buttons do not resize columns) and `ComboBoxEx32` (an edit field or a fixed field
  over a drop-down list; the list shows the texts, not the pictures). Image lists
  (`ImageList_Create`, `Add`, `AddMasked`, `Draw` ...) hold 32-bit pictures; `LoadBitmap` reads
  an uncompressed bitmap resource of 1, 4, 8, 24 or 32 bits. A message of these controls that
  is not written ends the run with the control's class and the message number; the tree view,
  the tab control, the header as a control of its own, tooltips and `PropertySheet` are not
  written. `pkgs/win/check-common-controls.cx` asks a toolbar, a status bar and a list view the
  same questions on Windows and here.
- Icons are not drawn: `LoadIcon` gives one handle for all of them, a static control with
  `SS_ICON` stays empty, and where Windows shows a file's own icon (`SHGetFileInfo` with the
  system image list) there are three pictures of ours: a page, a folder and a drive. The
  standard toolbar pictures of comctl32 (`HINST_COMMCTRL`) are plain marks of ours too.
- A combo box is the drop-down list kind or the drop-down kind with an edit field; the kind
  whose list is always open and owner drawing end the run by name. A popup menu breaks into
  columns at `MF_MENUBREAK` and `MF_MENUBARBREAK`. A second press within 500 ms on the same
  spot is a double click (`WM_LBUTTONDBLCLK`) for a class with `CS_DBLCLKS` and for the common
  controls.
- `SHBrowseForFolder` shows the same kind of small window as the file name dialogs: a field
  for the folder's path, OK and Cancel, no tree to browse; the path must name a folder that
  exists. Its callback gets `BFFM_INITIALIZED` and may send `BFFM_SETSELECTION` and
  `BFFM_ENABLEOK`; `BFFM_SELCHANGED` is never sent. The item list it returns is one of ours,
  which `SHGetPathFromIDList` reads. `SHGetSpecialFolderLocation` fails: there is no shell
  namespace (no Desktop, Documents or Network folders).
- There is one monitor, the desktop, whose work area is all of it. There is no taskbar: the
  `TaskbarList` object can be created, and the progress a program puts on its taskbar button
  (`SetProgressValue`, `SetProgressState`) is dropped; its other methods end the run by name.
- `FindFirstChangeNotification` watches one directory through inotify; watching a whole tree
  ends the run by name. `ReadDirectoryChangesW` works on a directory opened with
  `FILE_FLAG_OVERLAPPED` (or without, and then waits): one directory or a whole tree (a watch per
  directory, 512 at most, new ones added as they appear), the changes kept between two calls
  as Windows keeps them, the answer through the OVERLAPPED's event or through a completion
  routine as an APC; `CancelIo` ends a pending request with `ERROR_OPERATION_ABORTED`, and
  closing the handle answers it with success and no bytes. A directory tied to a completion port gets a packet instead.
  `FILE_FLAG_OVERLAPPED` on a file ends the run by name. `CopyFileEx` calls the progress routine twice (the stream begins; all
  of it is done, the file being one chunk) and gives it no file handles.
- `SendMessage` to a window of another thread waits until that thread next looks for messages
  (`GetMessage`, `PeekMessage`, or its own wait inside a `SendMessage`), which then calls the
  window procedure. `SendMessageA` with text for a window of another thread, `SendMessageTimeout`
  and `SendNotifyMessage` end the run by name.
- `GetOpenFileName` and `GetSaveFileName` (comdlg32) show a small window with a name field, OK
  and Cancel: there is no list of folders and files to browse, and the filter list is not shown.
  Whoever drives the desktop types a path, relative to the current directory or to
  `lpstrInitialDir`. `OFN_FILEMUSTEXIST` and `OFN_PATHMUSTEXIST` ask again after a message box,
  `OFN_OVERWRITEPROMPT` asks before an existing file is taken, and a name without an extension
  gets all of `lpstrDefExt` (a leading dot in it is dropped). A hook, a template or multiple
  selection, and the colour, font and print dialogs, end the run by name.
- `MessageBox` with no `--input` writes its caption and text to stderr and ends the run with
  exit 125: nobody could press its button. A message loop that nothing can feed (no input, no
  timer, no second thread) ends the same way instead of waiting for ever.

## Strict mode

`--strict` (first option) or `W32_STRICT=1`: every return from a system function fills what the
Windows x64 calling convention lets the function change with `0x5a` bytes: `rcx`, `rdx`,
`r8`-`r11`, `xmm0`-`xmm5`, the 32 bytes of home space, and 4 KiB of stack below the caller. The
program also starts on a junk-filled stack. The functions here otherwise leave most of these as
they were, so a program that reads a stale value after a call passes here and fails on Windows;
in strict mode it fails here too. Child processes inherit the mode. Not covered: the upper half
of `rax` after a 32-bit result, and flags.

## Known differences from Windows

These are the places where a pass here can still fail on Windows, or the reverse.

- An image that allows it (`DYNAMICBASE` with relocations) is loaded at a random address in the
  range Windows uses, never at its preferred one; `W32_NOASLR=1` turns that off.
- The shared data page at `0x7ffe0000` is there for programs that read the clock from it (the
  Go runtime does): the interrupt time, the system time, the tick count, the version numbers,
  the system root and the processor feature bytes. It is filled when it is read: each read
  costs a fault and one single-stepped instruction, so a loop that polls it is slow, and the
  other fields read as zero.
- An image without relocations must sit at its own address. The runner itself occupies
  0x400000 to about 0x4600000, so a fixed image there (what tcc links by default, and old 32-bit
  style link settings) does not load: the run ends with "the image has no relocations and its
  fixed address is in use here". Linking with another base (`-Wl,-image-base=0x140000000` for
  tcc) or with relocations avoids it. Windows loads such an image.
- DLL files load (`LoadLibrary`, or imported by the program or by another DLL): looked up
  beside the program, in the current directory, then on `PATH`; relocated, imports bound, the
  entry point called for process attach and for each thread's start and end. Static thread-local storage works for the program and for DLLs, also
  ones loaded while threads run; its callbacks run at load and at each thread's start and end,
  not as the process ends. Not done: loading as a data file, delay loading, SxS
  manifests, `SetDllDirectory`, and the system directories in the search order. The DLLs of
  the system itself are never files: their functions are the ones written here.
- Only x86_64 images.
- Threads are host threads, each with its own TEB, stack and TLS slots. The functions written
  here run one at a time (one lock for all of them, given up while a call waits), so two threads
  never run inside the Windows API at the same moment, and a race between two API calls cannot
  show here. A wait is a nap-and-look-again loop: a thread wakes up to 2 ms after the thing it
  waits for, and waking one sleeper of a condition variable wakes all of them. Locks are not
  fair. With one thread, a wait that nothing can end stops the run with a message instead of
  hanging. `SuspendThread` stops another thread at its next instruction in program code, or
  when it comes back from the call it is in (a thread inside a call is taken as stopped at once,
  with the context of its caller); `GetThreadContext` and `SetThreadContext` read and change a
  thread that is stopped that way, and only such a thread. Timer queues
  (`CreateTimerQueueTimer`) run each timer on a thread of its own. Wait completion packets
  (`NtCreateWaitCompletionPacket`, `NtAssociateWaitCompletionPacket`,
  `NtCancelWaitCompletionPacket`) are looked at when a thread asks the completion port for a
  packet. Affinity masks are kept and given back but not passed to the host.
  A pipe or socket handle that was not opened overlapped is one synchronous file object: while a thread
  waits in `ReadFile` on it, `PeekNamedPipe` and `GetFileInformationByHandle` on that handle or on a
  duplicate of it wait as well; `GetFileType` answers at once, and the other end of a pipe is another
  object and is not held (measured, `pkgs/win/check-file-object-serial.cx`).
  A process that inherited the handle or got a duplicate shares the file object, so its waiting read holds
  the callers in other processes as well (a byte-range lock in a file of the environment says so;
  measured, `pkgs/win/check-file-object-serial-proc.cx`).
  A process started suspended on a pseudo console holds that console before `CreateProcess` returns, so a
  Ctrl+C typed right after the start reaches it.
  Not done: `TerminateThread`, thread priorities, thread pools
  (but see registered waits below), fibers (`FlsAlloc` slots exist, their callbacks run at thread
  end), named mutexes and semaphores. Waitable timers exist (no completion routine). APCs:
  `QueueUserAPC` and the completion routines of `ReadDirectoryChangesW`, `ReadFileEx` and
  `WriteFileEx` (pipes, and files opened with `FILE_FLAG_OVERLAPPED`) queue a call for one
  thread, which makes it in `SleepEx`, `WaitForSingleObjectEx` or `WaitForMultipleObjectsEx`
  with the alertable flag; the wait then returns `WAIT_IO_COMPLETION`. The other alertable
  waits (`MsgWaitForMultipleObjectsEx`, `WSAWaitForMultipleEvents`) do not look at the queue.
- Named events are shared by every process of one environment (`--root`), or of one host user
  without one: the state is a word of a small file mapped by each process
  (`Windows\System32\config\cx-objects` in the environment), and a name lasts as long as some
  process has a handle to it, as on Windows. Names compare with case (measured: the
  upper-case spelling of a name is not found) and `Local\` is the namespace they are in anyway; a name in
  `Global\`, one with a backslash in it or one longer than 80 bytes ends the run by name. A handle to a named event is not inherited by a child.
  `RegisterWaitForSingleObject` gives each registered wait a thread of its own, which calls back
  each time the object is signalled (once with `WT_EXECUTEONLYONCE`) until `UnregisterWait`; other
  flags end the run. This is what lets std send a Windows child a SIGTERM it can catch.
- No frame-based exception unwinding (`__try`/C++ exceptions); function tables are stored only.
- File names: case is ignored for ASCII letters only. Share modes are not enforced. A file that
  is open can be deleted or renamed.
- Byte-range locks are advisory (Windows refuses reads and writes of a locked range).
- Security is the host's, shown in Windows terms. The user's SID is made from the host user id,
  root's access shows as SYSTEM, and a file's owner and access list are made from its owner,
  group and mode bits (`GetSecurityInfo`, `GetFileSecurity`); the root of drive C: belongs to
  SYSTEM. A descriptor given to `CreateDirectory` becomes mode
  bits; one that mode bits cannot express (a deny entry, an unknown account) ends the run.
  Descriptors given to other create calls are ignored. A token answers only its user and
  elevation; there are no privileges, and `CreateSymbolicLink` never needs one.
- `NtOpenFile`, `NtCreateFile` and `NtSetInformationFile` (rename, delete) work relative to a
  directory handle, by name: between the lookup and the open the host path can be swapped, which
  the handle-relative calls on Windows rule out.
- A foreign process opened by id reports exit code 0 once it is gone.
- A junction or symbolic link is a host symbolic link. An absolute target is stored as the host
  path of the same place and read back (`FSCTL_GET_REPARSE_POINT`) as its Windows path.
- The exit code seen by a Linux parent is 8 bits; a Windows parent running here gets all 32.
- Console: no console screen buffer; code page 65001.
- Console control events: the host's SIGINT is Ctrl+C, SIGQUIT (Ctrl+\ on a terminal) is Ctrl+Break,
  SIGTERM and SIGHUP are the close event. Handlers set with `SetConsoleCtrlHandler` run newest first;
  with none the process ends with 0xC000013A. Windows runs them on a new thread, here they interrupt
  the program where it is, and while a Windows function is running without waiting they are held until
  it returns. `GenerateConsoleCtrlEvent` with group 0 reaches the host process group, so every program
  started from the same shell job, not every program of the console. A process group made with
  `CREATE_NEW_PROCESS_GROUP` is a host process group and starts with Ctrl+C ignored.
  Line input, echo and processed input of `SetConsoleMode` are the host terminal's settings.
- A process that ends without closing a connected TCP socket resets the connection, as Windows does
  (measured, `pkgs/win/check-socket-exit-close.cx`): at its own end, and when another process terminates
  it (through `pidfd_getfd`, which the host allows for a descendant; elsewhere the connection ends the
  host's way, cleanly when nothing was unread). A process that crashes on a host signal is not covered.
  A reset connection stays reset: every later `recv` fails with `WSAECONNRESET`, and what had arrived
  but was not read is thrown away (`recv` and `recvfrom`; not `WSARecv`).
- Sockets: `SO_REUSEADDR` needs the option on both sockets to share a port; a job's process
  memory limit is an address-space limit (stricter than a commit limit).
- `GetComputerNameEx` answers from the host's node name: the part before the first dot is the DNS host
  name, the rest the domain; the NetBIOS name is the host name in upper case, 15 characters at most.
- Handing a socket to another process (`WSADuplicateSocketW`) needs `pidfd_open` and `pidfd_getfd`.
  Where the host refuses them (systemd-nspawn's default seccomp filter), the program ends with a message
  that names the syscall; `systemd-nspawn --system-call-filter=pidfd_getfd` allows it.
- A junction (`FSCTL_SET_REPARSE_POINT`, drive paths only) is a host symbolic link: reading it back
  answers as for a symbolic link. A directory link opened as itself passes for a directory, a file link too.
- A job that holds the calling process limits that process only (`RLIMIT_AS`, `RLIMIT_CPU`, soft limits).
- An overlapped write to a full named pipe stays pending; a second one while it is pending is refused by name.
- A child gets the descriptors of `STARTUPINFO`'s `lpReserved2` table under their numbers.
- A fault in the guard page under a thread's stack is `0xC00000FD` to the handlers, which run on their
  own stack whatever `SetThreadStackGuarantee` asked for.
- A job's processes (its id list and `IsProcessInJob`) are the assigned ones and what they started that
  stayed in their process group.
- Process ids are the host's: Linux reuses them much sooner than Windows does, so a program
  that keys files by process id can meet a stale one. `wincheck` gives every check its own
  temp directory for this reason.
- `cmd.exe` is a small subset; pipes and `&&` end the run as unimplemented. `%NAME%` is
  replaced before a line is split, as cmd.exe does on a command line: inside quotes too, with
  `%errorlevel%` the level the line started with and `%cd%` the current directory; a name
  that is not set, a single `%` and `%%` stay (measured: `pkgs/win/check-cmd-vars.cx`).
  `%random%`, `%date%`, `%time%` and substitutions such as `%NAME:~0,3%` end the run by
  name. There are no batch files, so no `%1` and no delayed `!NAME!`.
- Overlapped I/O is completed inside the waits (`WaitFor*`,
  `GetOverlappedResult`), not in the background: a program that starts a read and then only
  spins without waiting never sees it finish. Overlapped I/O works on pipes; on a file it ends
  the run.
- Named pipes are byte pipes over host sockets, one name space per environment. A client
  connects as soon as the pipe exists (never `ERROR_PIPE_BUSY`), the direction of a one-way pipe
  is not enforced, and message mode ends the run.
- A pseudo console is a host pty: its output pipe carries the program's bytes after the
  terminal line discipline, not the escape sequences Windows renders them into, and ^Z at the
  start of a line ends the input at once. It never asks its terminal for win32-input-mode
  (`PSEUDOCONSOLE_WIN32_INPUT_MODE` is accepted and the terminal goes on sending ordinary
  terminal input); `PSEUDOCONSOLE_INHERIT_CURSOR` ends the run by name.
- The console driver (`\Device\ConDrv`) is a bridge, not a console: a program that is its own
  console host opens `\Device\ConDrv\Server` and `\Reference`, starts a child with the
  reference in `PROC_THREAD_ATTRIBUTE_PSEUDOCONSOLE`, and then gets the requests a real client
  would cause: one connection, the mode and code page calls, a screen buffer size query four
  times a second (its answer becomes the terminal's size), a raw write for each run of bytes
  the child prints and one raw read that is always open (its answer is typed into the child's
  terminal). The child still talks to a host terminal, as under a pseudo console, so the host
  sees no console API calls other than those, no key records, and one connection for the whole
  process tree. `ConsoleControl` end task delivers Ctrl+C or Ctrl+Break to a child of the
  caller; other commands, other names under the server and control codes other than set server
  information, read request, read input, write output and complete end the run by name.
- The built-in `cmd` stays at its prompt after Ctrl+C and drops the line being typed.
- COM is in-process only and has one class, `CUIAutomation` (see Desktop); any other class ends
  the run by name.
- `WSAEventSelect` reports by edges as Windows does (a kind is reported again only after the call
  that re-enables it), and a wait sleeps on exactly the sockets that can still report. `FD_CLOSE`
  is reported when the peer has closed and nothing is left to read, not while unread bytes
  remain. `AI_CANONNAME` returns the name as it was asked for; aliases are not followed.
  `SIOCATMARK` and `FD_OOB` follow the host's urgent-data state.
- `CryptProtectMemory` enciphers in place with a stream cipher (ChaCha20) under a key of this
  process, or, for the cross-process and same-logon kinds, under the environment's session key
  (`Windows\System32\config\cx-session.key`, made on first use, readable by its owner only).
  Without an environment those two kinds end the run by name. Equal blocks under one key give
  equal results, as on Windows; the bytes themselves differ from what Windows would produce.
- The environment has no security packages: `AcquireCredentialsHandle` answers
  `SEC_E_SECPKG_NOT_FOUND` for any package, where Windows always has Kerberos, NTLM and
  Negotiate. `GetUserNameEx` knows only the SAM form (`MACHINE\user`), as on a machine outside a
  domain.
- `FindWindow` sees the calling process's own top-level windows only, so a program that looks
  for another program's window (PuTTY looking for Pageant) is told there is none.
- `GetThreadPriority` reads back what `SetThreadPriority` stored; the host's scheduling does not
  change. `GetThreadTimes` answers for the calling thread only; another thread ends the run by
  name. Memory figures (`GlobalMemoryStatus(Ex)`) are the host's.
- `QueueUserWorkItem` runs its function on a new thread at once; there is no pool.
  `GetQueuedCompletionStatusEx` waits for the first packet and takes what else is queued; its
  alertable flag is not used. `NtQueryInformationFile` knows the mode, access, alignment,
  position and standard classes; another class ends the run by name.
- `SetErrorMode` remembers its value; no dialog is ever shown. Power notifications register and
  never arrive. `getsockopt(SO_PROTOCOL_INFO)` describes one base provider per socket kind,
  with handles a program may use as files. `CoCreateInstance` answers "class not registered"
  for Visual Studio's setup class; any other class it does not have ends the run by name.
- An I/O completion port gets a packet for each overlapped `ReadFile`, `WriteFile` and
  `ConnectNamedPipe` on a handle tied to it, whether it finished at once or later, and for
  `PostQueuedCompletionStatus`. Overlapped socket calls (`WSARecv`, `AcceptEx` and the
  like) are not there; a port holds 256 packets.
- Socket readiness comes the way readiness loops on Windows get it: `NtCreateFile` on
  `\Device\Afd\...` gives a handle that can be tied to a port, and
  `NtDeviceIoControlFile(IOCTL_AFD_POLL)` on it waits for events on one socket (receive,
  send, disconnect, abort, local close, accept, connect failure). The request ends at once
  or later, and the port gets a packet whose pointer is the caller's context;
  `NtCancelIoFileEx` ends a waiting request with `STATUS_CANCELLED`.
  `SetFileCompletionNotificationModes` works on that handle only, and
  `WSAIoctl(SIO_BASE_HANDLE)` answers with the socket itself. A request for more than one
  socket, or with a timeout other than none and for ever, ends the run by name.
  Up to 4096 requests can wait at once and a port holds up to 8192 packets. The runner
  raises its own limit on open descriptors to the 4096 its handle table holds where the
  host's hard limit allows, since Windows has no such small limit.
  As measured on Windows, a request answered at once still gives its packet, and its
  `IO_STATUS_BLOCK` and output are written when that packet is taken, unless the handle
  skips the port on success; nothing ready with timeout 0 is a success that names no
  socket. `pkgs/win/check-afd-poll.cx` holds every answer as measured on Windows Server 2025
  and on Windows 11 arm64.
- `GetQueuedCompletionStatusEx` reports each packet's status in the entry's `Internal`
  field and never reads through the entry's pointer, which is the caller's own value.
- A job object can report to a completion port
  (`SetInformationJobObject(JobObjectAssociateCompletionPortInformation)`): a packet when a
  process joins, one when a member ends, and one when the job runs empty, with the process
  id in the place of the `OVERLAPPED` pointer. Members are the processes this one started
  and assigned; what they start in turn gives no packets of its own and only delays the
  "empty" packet through its process group. A job keeps the first port it was given.
  `pkgs/win/check-job-port.cx` holds the packets as measured on Windows Server 2025 and on
  Windows 11 arm64.
- A heap block knows the size that was asked for (`HeapSize`). `HeapFree`, `HeapReAlloc` and
  `HeapSize` on memory that `HeapAlloc` did not give end the run by name; `HeapValidate`
  answers 1 without looking.
- `VerifyVersionInfo` compares with Windows 10 22H2 (10.0.19045), no service pack, a
  workstation; a suite mask ends the run by name. `GetProcAddress` answers NULL for
  `FlsGetValue2`, which came with Windows 11 24H2.
- `CompareStringW` and `CompareStringEx` compare without case first and, when only case differs
  and case counts, put the lower-case letter first, as the word sort does for plain letters.
  Accents, punctuation weights and the rules of a language are not there; other flags end the
  run by name. One locale exists: English (United States).
- `SetStdHandle` changes what `GetStdHandle` gives in this process; a child started without
  `STARTF_USESTDHANDLES` still gets the handles this process started with.
- `GetFileInformationByHandleEx` with `FileNameInfo` gives a file's path without its drive and a
  pipe's name; for a terminal or a socket it fails with error 87, which has not been compared
  with a Windows machine.
- The PEB's process parameters hold the standard handles, the image path and the command line;
  their other fields are zero. `GetSystemTimes` gives the host's processor times.
- The built-in `cmd`: `copy` takes one file to a name or into a directory, `del` one file per
  name, `dir` only with `/b`; wildcards in `copy` and `del`, and the full `dir` listing, end the
  run by name. `ver` prints `Microsoft Windows [Version 10.0.19045.0]`.

## Exceptions and unwinding

An exception goes to the vectored handlers, then to the language handler of each frame on the
stack from the place it was raised outwards, then to the unhandled filter. Frames are found
and undone with the program's own tables (the exception directory of each image, tables added
with `RtlAddFunctionTable`), read as the x64 exception-handling documentation describes them:
unwind codes, a frame register, chained information, an address inside a prologue or an
epilogue. `RtlLookupFunctionEntry`, `RtlVirtualUnwind`, `RtlCaptureContext`, `RtlUnwindEx`,
`RtlUnwind`, `RtlRestoreContext`, `RaiseException` and `__C_specific_handler` are there, so
`__try` / `__except` / `__finally` work, and so do the C++ exceptions of programs that carry
their own runtime: GCC's (mingw-w64, through `RaiseException` and `RtlUnwindEx`) and Visual
C++'s when linked statically (its catch blocks run from the consolidation callback of the
context restore). A fault in the program's code (access violation, division by zero, illegal
instruction, breakpoint) is dispatched the same way, on the faulting thread's own stack.

The stack is treated as Windows has it with the system's frames left out: where a handler
raises or unwinds in its turn, the walk goes on under the call that ran the handler (a nested
exception, an unwind that collides with one in progress, a throw from a catch block).

- An exception cannot cross a callback out of a function here (a window procedure, a thread's
  first function, a `qsort` comparison): the search ends there as unhandled, and an unwind that
  would have to cross it ends the run by name.
- A fault inside a function of cx-windows itself (a bad pointer passed to a system call) goes to
  the vectored handlers and the unhandled filter only; Windows would show it to the frames of
  the caller.
- A stack that runs out is not turned into an exception for the frames.
- `longjmp` does not unwind (see The C runtime). `RtlInstallFunctionTableCallback` and
  `RtlAddGrowableFunctionTable` are not there.
- The context a handler gets for `RaiseException` is the caller's: the registers a function
  keeps and the stack pointer are exact, the others are zero.
- `__CxxFrameHandler` / `__CxxFrameHandler3`, the frame handler of Visual C++'s runtime DLLs
  (`msvcrt.dll`, `vcruntime140.dll`), is written from the published layout of the compiler's
  tables: catch by type, by base class, by pointer, by reference and `catch (...)`, destructors
  of the frames passed, rethrow, a throw from a catch block, nested try blocks, a catch block
  that throws past itself, the exception object destroyed when its last catch block is left.
  `check-win32` runs a small program built by clang for the MSVC target through all of these.
  Not written: `__CxxFrameHandler4` (the compressed tables of `vcruntime140_1.dll`),
  exception specifications, `std::exception_ptr`, catching a structured exception in
  `catch (...)`, and the C++ library `msvcp140.dll` itself. A bare `throw;` with nothing being
  handled, and an exception that leaves a destructor during unwinding, end the run with a
  message, as `terminate()` does.
- `DebugBreak` raises a breakpoint exception; nothing here is a debugger.

## Programs not built by cx

What was tried, and what each still needs (December 2026):

| Program | Runs | Still missing |
|---|---|---|
| minicon 0.2.26 (Rust, release build) | `--version`, `--help`, `--status`; a working terminal with its default backend (its own console host over the console driver) and with `--feature conpty`: its window and text are drawn from a font file of the environment (DejaVu Sans Mono in the trial), keys typed through `--input` reach the built-in `cmd` and its output comes back | the console-agent backend needs `FreeConsole`, `NtWriteFile` and a console screen buffer to read back |
| cxsh.exe, typed at on a terminal | commands, pipes, background jobs, exit status, `cmd /c` | Ctrl+C on a foreground program: cxsh leaves processed input on while it passes keys through, so the console gives the event to cxsh and the byte never reaches the pseudo console (with that bit cleared in cxsh the program ends, here) |
| Lua 5.4.6 built with mingw-w64 | scripts, files, `pcall` (through `setjmp` / `longjmp`), `io.popen`, `os.date`, exit status | Ctrl+C in the interactive prompt was not tried |
| bzip2 1.0.8 built with mingw-w64 | compresses and decompresses files and pipes; the output is read by the host's bzip2 | |
| sqlite3 3.45.1 shell built with mingw-w64 | creates and queries a database file, from a script on standard input and from the command line | `HeapSize` (only with `SQLITE_WIN32_MALLOC`), the interactive line editor was not tried |
| xxd (vim 9.1), minigzip (zlib 1.3), lz4 1.9.4, zstd 1.5.5 built with mingw-w64 | dump and reverse, compress and decompress files (zstd also `-19 --long`, `-l`, `-b`), file times carried over; outputs round-trip byte for byte | zstd was built single-threaded |
| figlet 2.2.5, the cJSON 1.7.17 test program built with mingw-w64 | output identical to a native Linux build of the same source | |
| nasm 2.16.01 and ndisasm built with mingw-w64 | of the 219 files in its `test` directory as flat binaries, 179 give output identical to a native Linux build and 40 are refused by both | |
| the same programs built against the UCRT (`-lucrt`, as Visual C++ programs import it): lua, bzip2, xxd, lz4, zstd, minigzip, figlet, the cJSON test, tcc | the same results as the msvcrt builds | wide formatted output (`__stdio_common_vfwprintf`), `_crt_at_quick_exit` |
| tcc 0.9.27 built with mingw-w64 | compiles its own runtime library, compiles and links programs, `-run` compiles and runs in memory; programs it links run here | its default image base (see the first known difference above) |
| PuTTY 0.81 command-line tools built with mingw-w64 (`plink`, `pscp`, `psftp`) against an OpenSSH server on the loopback | `plink` runs commands with their output, standard error and exit code, echoes 3 MB through `cat` unchanged and downloads 20 MB; `pscp` uploads and downloads in both its SCP and SFTP forms and lists directories; `psftp` runs a batch file (`cd`, `ls`, `get`, `put`, `mkdir`, `rename`). Where they could be compared, the results are those of the native Linux build of the same release | serial lines (`SetCommState` and its relatives), GSSAPI (the environment has no security package), Pageant by window message (see `FindWindow` below). `puttygen` is a window program that needs `comdlg32.dll`, which is not here |
| jq 1.7.1 built with mingw-w64 (no oniguruma) | its own test files give the native Linux build's counts: `jq.test` 472 of 472, `man.test` 222 of 224, `base64.test` 7 of 7, `manonig.test` 1 of 23; `optional.test` 2 of 3, the third uses `%e`, which msvcrt's `strftime` does not have (the test file says so) | the Bessel functions (`_j0`, `_j1`, `_jn`, `_y0`, `_y1`, `_yn`) |
| PuTTY 0.81 `puttygen.exe` (the graphical key generator) driven through `--desktop` and `--input` | the window and its controls draw; Generate makes a 2048-bit RSA key from pointer movement; Save private key and Save public key write files that the native `puttygen` reads with the same fingerprint; Load reads the key back. Its menus and the other key types were not exercised |
| ninja 1.11.1 (`ninja.exe` from the PyPI wheel for win_amd64: Visual C++, static C runtime) | builds through its I/O completion port: a project of 30 C files compiled by the Windows `tcc.exe` with `deps = gcc`, 4 jobs; an unchanged tree is "no work to do"; a changed header rebuilds exactly its 10 dependents; `-t clean`, `-t deps`, `-t targets`, `-n`; a failing command gives exit 1 with its output. The job server and the smart terminal status line were not exercised |
| ruff 0.8.4 (`ruff.exe` from the PyPI wheel for win_amd64: Rust for the MSVC target, 27 MB) | `check --select ALL` over 495 Python files prints 62,332 findings in about 0.5 s; the native Linux ruff of the same version prints the same lines plus two of a rule that looks at the executable bit, which this Windows build does not report. `format --diff` works |
| C++ and SEH test programs: mingw-w64 g++ (static libstdc++), clang for the MSVC target with `__try` | throw and catch through several frames with destructors, rethrow, a throw inside a catch block, `std::out_of_range` from the library, 20,000 throws in a loop; an uncaught exception ends with libstdc++'s "terminate called" text; `__except` filters with all three answers, `__finally`, `__leave`, an access violation and a division by zero caught where they happen | checked against what the sources say they print, not against a Windows machine |
| cmake 3.31.2 (`cmake.exe` from the PyPI wheel: Visual C++, static runtime, libuv) | `--version`, `--help`, `-P` scripts (`string(JSON)` with its errors, which are C++ exceptions inside cmake; `math`, `list`, regular expressions, hashes, `file(WRITE/READ/GLOB)`), `-E echo`, `-E md5sum` equal to the host's | `execute_process` does not start a child yet (libuv asks for job object limits that are not there); `-E tar` needs `GetUserDefaultLocaleName` |
| 7-Zip 21.07 console program (`7za.exe` from the npm package `7zip-bin`: Visual C++ against `msvcrt.dll`) | `i`, `a` to 7z, zip, gzip and tar (also encrypted with hidden names, and with 4 threads), `l`, `t`, `x` with the files coming back byte for byte, `h`, `rn`, `d`, `u`, `b` with 1 and 2 threads; a missing archive, a wrong password and a file that is no archive end with its exit code 2. Of its 139 imports 34 were missing; 4 still are and none was called | `SetFileSecurityW`, `OpenFileMappingW`, `GetLogicalDriveStringsW`, `__dllonexit`; large pages were not tried |
| shfmt 3.15.0 (`shfmt.exe` from its release page: Go) | `--version`, formatting a file and standard input, `-d`, `-l`, `-w` over 200 files, the message for a syntax error; 40 runs in a row gave the same output. Of its 47 imports 9 were missing: the Go runtime reads the clock from the shared data page at `0x7ffe0000`, stops its own threads to switch goroutines and waits through wait completion packets | `RaiseFailFastException` (not called) |
| ShellCheck 0.12.0 (`shellcheck.exe` from its release page: Haskell, GHC with the UCRT) | `--version`, the default, `gcc`, `json` and `diff` output formats, a script on standard input, exit code 2 for a missing file; 30 runs in a row gave the same output. Of its 369 imports 103 were missing; 80 still are and none was called | the 80 uncalled imports (dbghelp, console input records, directory change notices among them) |
| Ruff 0.17.8 (`ruff.exe` from its Windows wheel: Rust) | `--version`, `check`, `check --fix`, `format`, `format --diff`, `rule`, the JSON output, `--select ALL --statistics`, `check` and `format --check` over a directory of 56 files on several threads, with and without its cache, and `check --watch`, which checks again when a file changes (`ReadDirectoryChangesW` with a completion routine, `cmd /c cls`, `GetDynamicTimeZoneInformation`). Of its 168 imports 18 were missing; five were added (`IsThreadAFiber`, `GetPhysicallyInstalledSystemMemory`, `LookupPrivilegeValueA`, `GetUserProfileDirectoryW`, `SHGetKnownFolderPath`) and `SetFileInformationByHandle` learned `FileAllocationInfo`. | The fiber calls, `ReadFileEx`/`WriteFileEx`, `NtCreateNamedPipeFile`, `GetBinaryTypeW`, `QueryDosDeviceW` and two console calls are still named and missing; none is reached by the commands above. |
| uv 0.5.11 (`uv.exe` from the PyPI wheel `uv-0.5.11-py3-none-win_amd64.whl`: Rust, async through tokio) | `--version`, `help`, `cache dir`, `python dir`, `tool dir`, `python list --only-installed`; its async dial of a loopback port nobody listens on reports the refusal, and `python install --mirror` against a loopback HTTP server sends the request and reports the server's 404. One call was missing: a new socket through `WSASocketW` | everything that needs a Python for Windows on the machine (`init`, `venv`, `pip`): none is installed in these runs |
| 7-Zip 24.09 File Manager (`7zFM.exe` from the 7-Zip installer `7z2409-x64.exe`, unpacked by `7za.exe` under cx-win32: Visual C++ against `msvcrt.dll`), driven through `--desktop` and `--input` | the window with its menu bar, toolbar, path box, file list and status bar; a double click opens Computer, the drive and folders, with sizes and times in the columns; the File, View, Tools and Help menus open; a path typed in the path box and Enter goes there; F7 opens Create Folder, and the typed name becomes a directory that the list then shows; Help > About; F5 opens Copy, its `...` button opens the folder dialog, and OK copies the file. All of that without `W32_SURVEY`. Of its 291 imports 61 were missing at first and 25 are now, none of them called on these paths | Tools > Options (`PropertySheetW`), dragging files (`DoDragDrop`), opening a file with its program (`ShellExecuteExW`), deleting to the recycle bin (`SHFileOperationW`), the tree and icon views of the list, icons |
| Git for Windows 2.47.1 (`git.exe` from the MinGit zip of its release page: MinGW-w64 against `msvcrt.dll`, with `zlib1.dll`, `libiconv-2.dll`, `libpcre2-8-0.dll` and others beside it) | `init`, `config`, `add`, `commit`, `status`, `log` (also `--grep`), `diff`, `show`, `branch`, `checkout`, `merge`, `rebase`, `stash` and `stash pop`, `tag`, `grep -E`, `blame`, `describe`, `reflog`, `format-patch`, `archive`, `gc`, `fsck`, `bundle create` and `clone` from the bundle; the host's own git reads the repository and its `fsck` accepts it. Of its 413 imports 23 calls were missing or too narrow, among them `NtQueryObject` (git asks every standard handle for its name to find an MSYS terminal), `select`, pipes in no-wait mode, `MapViewOfFileEx`, `GetNamedSecurityInfoW` and the `_wpgmptr` data export. Remotes over `http` and `https` work as well, against a local server (a plain file server and the host's `git http-backend`, with TLS in front of it): `ls-remote`, `clone`, `fetch`, `pull` and `push`. For that libcurl got the SSPI function table, bcrypt algorithm provider handles (libssh2 opens eighteen at start; using one for anything but random bytes ends the run by name), WSA events, `inet_pton`, and streams that honour `setvbuf(_IONBF)` (git reads a helper's pipe through a stream and then through its descriptor). `https` works with git's OpenSSL backend (`-c http.sslBackend=openssl`) and with Schannel, its default on Windows (see Schannel below; git asks Schannel for a revocation check, which is not made here, so `-c http.sslBackend=schannel -c http.schannelCheckRevoke=false`). What does not run: everything that goes through the MSYS `sh.exe` (no hooks, no `clone` of a local directory through `git-upload-pack`, no shell-script commands). Its runtime `msys-2.0.dll` now gets past its start (it keeps a block just under the thread's `StackBase`, so the first thread runs on a stack of its own with true ends in the thread block) and then stops at the first of 121 `ntdll` calls this runner lacks: sections (`NtCreateSection`, `NtMapViewOfSection`), the object directory (`NtOpenDirectoryObject`, named events, mutants and semaphores through object attributes), tokens and security descriptors (`NtOpenProcessToken`, `NtQueryInformationToken`, the `Rtl*Sid`, `Rtl*Acl` and `Rtl*SecurityDescriptor` families), registry keys, `NtQueryInformationProcess`, `NtQuerySystemInformation`, `NtQueryVirtualMemory`, and the `Rtl*UnicodeString` helpers; 83 calls in `kernel32` are missing too (console input records, volume names, `ReadProcessMemory`, `CreateRemoteThread`), and its `fork` copies its memory into a child that was created suspended. That work is parked. |
| clang-format 19.1.5 (PyPI wheel: Visual C++ with the runtime DLLs) | does not start: it needs `msvcp140.dll`, `vcruntime140.dll` and `vcruntime140_1.dll` (the C++ library and C++ exceptions), which are not written here |


## Network adapters

`iphlpapi!GetAdaptersAddresses` lists the host's interfaces with their Linux names: index, state, type,
hardware address, unicast addresses, gateways and the host's IPv4 resolvers. Prefixes and anycast and
multicast lists are not filled; asking for prefixes is refused by name. `IP_UNICAST_IF` and
`IPV6_UNICAST_IF` work. `pkgs/win/check-adapters.cx` asks real Windows about the loopback adapter.

## WinHTTP

`winhttp.dll` answers one request at a time, without callbacks: `WinHttpOpen`, `WinHttpSetTimeouts`,
`WinHttpConnect`, `WinHttpOpenRequest`, `WinHttpAddRequestHeaders`, `WinHttpSendRequest`,
`WinHttpReceiveResponse`, `WinHttpQueryHeaders`, `WinHttpQueryDataAvailable`, `WinHttpReadData`,
`WinHttpCloseHandle`, `WinHttpCrackUrl` (http and https; the escaping flags are refused). The request is HTTP/1.1 over the runner's Winsock calls; an answer with a length, a
chunked answer and one that ends at the close are read. With `WINHTTP_FLAG_SECURE` the bytes go through the
Schannel calls of the next section, with the same trust rules; a certificate that does not verify ends
`WinHttpSendRequest` with `ERROR_WINHTTP_SECURE_FAILURE`. Named and refused for now: the asynchronous mode, a
named proxy, a body sent later through `WinHttpWriteData`, request header queries, the options.
`pkgs/win/check-winhttp.cx` asks the plain http questions of real Windows.

## Schannel

The security package `Microsoft Unified Security Protocol Provider` (also asked for as `Schannel`) is there for
outbound connections: `AcquireCredentialsHandle`, `InitializeSecurityContext`, `EncryptMessage`,
`DecryptMessage`, `QueryContextAttributes` (stream sizes, the ALPN protocol), `ApplyControlToken` for the
shutdown, `DeleteSecurityContext`, `FreeCredentialsHandle`, `FreeContextBuffer`, and the function table of
`InitSecurityInterface`. Behind it is this repository's own TLS client (`pkgs/http/tlsconn.cx`): TLS 1.3, and
TLS 1.2 when the server chooses it.

- The server's certificate and name are always checked, against the host's system roots and, when the file is
  there, the PEM roots in `Windows\System32\config\cx-roots.pem` under the environment (`--root`). A target
  that is an address is checked against the certificate's addresses.
- Revocation is not checked. Credentials that ask for a revocation check and do not allow it to be unavailable
  end the handshake with `CRYPT_E_NO_REVOCATION_CHECK`.
- Ended by name: manual certificate validation (`SCH_CRED_MANUAL_CRED_VALIDATION`: the TLS client cannot skip
  its own), client certificates, server-side contexts, renegotiation, key updates, the remote certificate
  context and other context attributes.
- The handshake runs in a helper thread on one end of a socket pair, and the caller's tokens go through the
  other end; after it, a record is sealed or opened in place with the connection's keys.

Checked with git for Windows over its Schannel backend against a local TLS server: `ls-remote`, `clone`,
`fetch`, `push`; an unknown root gives `SEC_E_UNTRUSTED_ROOT`. `pkgs/win/check-schannel.cx` asserts the entry
behaviour that needs no server (the first token is a ClientHello naming the target, a record cut short is
`SEC_E_INCOMPLETE_MESSAGE`) on Windows and here.

## The C runtime

`msvcrt.dll` (mingw-w64) and `ucrtbase.dll` / `api-ms-win-crt-*` (Visual C++) are one set of
functions here, written for this purpose: FILE streams, formatted output, strings and character
classes, number parsing, maths, time, `qsort` / `bsearch`, `signal`, `system`, `_popen`,
`_findfirst64`, and the start-up calls of both runtimes. cx's own programs carry their libc and
use only the descriptor layer underneath.

Formatted input (`sscanf`, `fscanf`, `scanf`, their `v` forms, `_snscanf` and the UCRT's
`__stdio_common_vsscanf` / `vfscanf`) is one engine: integers of every size (`long` is 32 bits),
floats, `%s`, `%c`, `%[set]`, `%n`, `%p`, widths and `*`. Wide destinations (`%ls`, `%S`) and the
bounded `_s` forms end the run by name. `mbrtowc`, `mbrlen` and `wcrtomb` convert between UTF-8 and
single UTF-16 units; a character outside the 16-bit range ends the run by name. `_lock_file` and
`_unlock_file` do nothing: each stream call is whole by itself here, a group of calls is not.

`_controlfp` and its relatives grant only the state every program starts with (exceptions masked,
round to nearest); a request for another rounding mode or an unmasked exception ends the run by
name. `SetPriorityClass` keeps the class for `GetPriorityClass` and changes no scheduling.

- Floating arguments and results pass through the call stubs (xmm0-xmm3 in, xmm0 out).
- `_setjmp` and `longjmp` are machine code the program calls directly; the buffer has the layout
  of `_JUMP_BUFFER`. `longjmp` does not unwind: the frame argument is stored and not used, so a
  jump out of a function called back from a function of this file (a `qsort` comparison, a
  window procedure) leaves that function's state behind.
- A program that imports `msvcrt.dll` gets its output forms: three exponent digits
  (`1.5e+010`), `1.#INF`, `1.#QNAN`, `-1.#IND`, pointers as sixteen upper-case digits. Others get
  the UCRT's (`1.5e+10`, `inf`, `nan`).
- Known differences: a value that lies exactly between two results is rounded to even, where
  msvcrt.dll rounds it away from zero (`%.0f` of 2.5 is `2` here, `3` there). Output is never
  buffered, so a stream written to a pipe or a file appears at once and in the order of the
  calls, where the C runtime would hold it until the buffer fills or the program ends. Text
  mode is a property of the descriptor, and the two DLL names share one `_fmode`. One locale,
  "C"; `setlocale` refuses any other. Local time is UTC and `%Z` is "Coordinated Universal
  Time". `strftime` knows the C89 conversions for a program that imports `msvcrt.dll`, as that
  DLL does, and the C99 ones as well for the UCRT (`%e`, `%F`, `%T`, `%R`, `%D`, `%h`, `%C`,
  `%r`, `%u`, `%n`, `%t`); the ISO week conversions (`%G`, `%g`, `%V`) end the run by name.
  Wide character classes (`iswctype` and its relatives) cover U+0000 to U+00FF; a character
  above that ends the run by name. `_setmode` with `_O_U8TEXT` is accepted for a program that
  imports `msvcrt.dll` and makes the descriptor a text one for the narrow output functions (LF
  becomes CR LF, bytes are not converted), which is how jq writes UTF-8 to a pipe or a file;
  this was taken from that program's documented behaviour and has not been compared with a
  Windows machine here. `_O_WTEXT`, `_O_U16TEXT`, and any of the three under the UCRT, end the
  run by name. The Bessel functions, `HeapSize` and `__C_specific_handler` are not here and end
  the run by name.
- Wide formatted output (`wprintf`, `fwprintf`, `swprintf`, `_snwprintf`, their `v` forms, and
  the UCRT's `__stdio_common_vfwprintf` / `__stdio_common_vswprintf`) uses the same engine: in a
  wide function `%s` and `%c` take wide arguments and `%S` and `%C` bytes; the UCRT does that
  only when its option bit 4 is passed (the default of its headers) and otherwise reads `%s` as
  bytes. `msvcrt.dll`'s `swprintf` takes no count. A wide function writes UTF-8 to its stream,
  where Windows would write the ANSI code page, and `%n` counts bytes. `fputws`, `fputwc`,
  `putwchar` and `_putws` are here; the wide input functions and the `_s` forms are not.
- `strftime` checks a field of the date only when a conversion reads it, so a date whose
  `tm_yday` was left at -1 formats unless `%j`, `%U` or `%W` is asked for.

## A product's own test scripts with its Windows build

Most of our products' test scripts take the path of cx.com, build the product with it and drive the result. Give
such a script a stand-in for cx.com that builds for Windows and leaves a launcher under the name the script asked
for, and the script tests the Windows build unchanged:

```
#!/bin/sh
# wcx SRC.cx -o OUT: OUT.exe is the win/x86_64 program, OUT runs it under cx-windows
src=; out=
while [ $# -gt 0 ]; do case "$1" in -o) out=$2; shift 2;; *.cx) src=$1; shift;; *) shift;; esac; done
sh cx.com build -b win/x86_64 "$src" -o "$out.exe" || exit 1
printf '#!/bin/sh\nexec cx-windows "%s.exe" "$@"\n' "$out" > "$out"; chmod +x "$out"
```

Measured this way on 2026-12-23 (cx 0.5.152, the products' main branches), every program the script starts being the
Windows build: cxlink's `e2e`, `direct`, `bench`, `p2p`, `share-connect` and `wsfront` scripts and its `servetest.py`
and `smoke.py` pass, and `robust.py` passes 33 of its 34 cases (the one left is the second relay on a busy port, see
`pkgs/win/check-listen-reuse.cx`); cxsb's `check`, `e2e` and `stalltest.py` pass; no call was missing. The host's
variables reach the program (`HOME` before `USERPROFILE` in our products), so a script that gives each process its
own home works as on Linux. What this does not cover is whatever needs the real system: a real screen to capture and
real programs to type into, the logon task and service as Windows installs them, the firewall's prompt, WebView2.

## The cx release probe

The cx repository checks a release candidate on a Windows runner with `tools/ci-ape-matrix-win.cx`
(digest, smoke program, self-host fixed point through tape). Built for win/x86_64, the same
program runs here against the same `cx.com`:

```
cp cx.com cx.exe
cx-windows --root ENV --mount "C:\w=$PWD" 'C:\w\ci-ape-matrix-win.exe' win/x86_64 windows-x86_64 receipt.tsv
```

With cx 0.5.148 this passes in about 6 seconds, as do `--win-tape-stdio` and `--win-tape-socket`.
`--win-tape-win32-args` does not: it builds a DLL with a C compiler for Windows, which an
environment does not hold (loading the DLL itself works).

## Checking against native Windows

```
cx build apps/cx-windows/cx-windows.cx -o cx-windows
cx build apps/cx-windows/wincheck.cx -o wincheck
wincheck --mkroot ENV /path/to/cx.com         # environment: C:\cx\bin\cx.exe, host tool placeholders
CX_DRIVER=/path/to/cx.com wincheck apps/cx-windows/fixtures/native-pass.txt ENV WORK ./cx-windows
```

`apps/cx-windows/fixtures/native-pass.txt` lists the checks that pass on the win/x86_64 job of the CI run
named in its first line. `wincheck` builds each one for win/x86_64, runs it in the environment
(the tree at `C:\w`, four at a time, 60 s by default, with per-check limits in `wc_limit_ms`), and prints
`CHECK path rc=N` per check, then `WIN32_CHECK total=T pass=P known=K not_for_lane=N`, the log tails of the ones that did not pass and the
unimplemented calls they hit. With cx 0.5.149 the 203 checks take under a minute and a half, builds
included (202 pass on a host with an IPv6 loopback; the marked one refuses to run outside a GitHub
Windows runner). The list is the first run's 188 plus the 15 that the native cell of a later pull request
(cx-pkgs run 51111400684) still ran, so a pull request's native win/x86_64 cell is left with the marked line.

A line `#host-needs ipv6-loopback<TAB>PATH` goes with the plain line of a check that can only pass on a
host with an IPv6 loopback. `wincheck` tries to listen on `::1` first; on a host without one, such a
check's failure is printed as `WIN32_CHECK HOST ...` and not judged.

A line of the list may carry a mark after a tab:

- `known: REASON`: passes on Windows, known not to pass here yet. The run fails when such a
  check starts to pass, until the mark is removed, so the list cannot go stale.
- `host: REASON`: the result depends on the Linux host (for example IPv6 loopback). Reported,
  not judged. For `check-time-win-offset`, exit 13 with its refusal diagnostic is reported
  as `not for this lane` with this reason. Other outcomes are judged like an unmarked check.

Any other check that does not pass fails the run. `pkgs/vm/check-win32.cx` is the small
self-test of the layer (fixture built for win/x86_64, both drive layouts, the unimplemented rule).
Both run in the `win32-user` job of `.github/workflows/vm-kvm.yml`.

## Console input

`PeekConsoleInput`, `GetNumberOfConsoleInputEvents` and a wait on the console handle see key presses and releases,
focus reports and size changes of the terminal. Limits: in line input mode keys show once the line is complete, and
starting a process while looked-at input is still unread stops the run by name.

Input that was looked at and not read belongs to the console, so a child started on the same console sees it. A
child that a job holds still gets the terminal's Ctrl+C. `mode con` reports the terminal's size; every other use of
`mode` is named as unimplemented.

The built-in `cmd` runs simple batch files: commands one after another, hidden by `@` or `echo off`,
with `%0` to `%9`, `%~N`, `%*` and `exit /b`. `goto`, `call`, `if`, `for`, `setlocal`, a batch file started by
another one and commands that would have to be shown are named as unimplemented.
