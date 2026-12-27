# cxemu Windows guest images (cxq-winimg)

Minimal Windows 11 disks for cxemu guests: CI runner jobs on win/x86_64 and win/arm64, and the
agents' computer-use desktop driven through `cxqga-win` (UI Automation + input on COM2).

| File | What |
|---|---|
| `cxq-winimg.cx` | the builder (runs on a Windows host: DISM, diskpart, reg, bcdboot) |
| `cxq-winboot.cx` | host-side first-boot test over the VM's COM2 pipe |
| `trim.tsv` | Store apps kept, capabilities removed/kept, optional features disabled |
| `tweaks.tsv` | offline registry values (telemetry, Windows Update, first-run noise, Defender switch) |
| `../../../.github/workflows/win-guest-agent.yml` job `image` | build + Hyper-V first boot, x64 on `windows-2025`, arm64 on `windows-11-arm`; runs on `workflow_dispatch` with `images: true` or when called, never on pushes or PRs |

## Media

Microsoft Evaluation Center, Windows 11 IoT Enterprise LTSC 2024 evaluation, 26100.1742, en-US.
LTSC has no Store apps, no Copilot and no feature updates, so it is the smallest official base.
Both architectures have direct links; the workflow pins their SHA-256:

| arch | link | SHA-256 |
|---|---|---|
| x64 | `https://go.microsoft.com/fwlink/?linkid=2270353&clcid=0x409&culture=en-us&country=us` | `2cee70bd183df42b92a2e0da08cc2bb7a2a9ce3a3841955a012c0f77aeb3cb29` |
| arm64 | `https://go.microsoft.com/fwlink/?linkid=2269595&clcid=0x409&culture=en-us&country=us` | `3dcdba9c9c0aa0430d4332b60c9afcb3cd613d648a49cbba2d4ef7b5978f32e8` |

Licensing (cxemu plan, decision D1): evaluation media are for internal testing during
incubation. The evaluation period starts when a disk first boots, and every runner job boots a
fresh copy of the never-booted image, so the image itself does not age out. Real licences are
bought when cxemu runners graduate to release gates.

## What the image is

The image is applied offline (no VM boots while building), so a build takes about 6 to 10
minutes after the ISO download:

- GPT: EFI 260 MiB + MSR + NTFS Windows, 64 GiB dynamic VHDX; UEFI boot, Secure Boot capable.
- Trimmed: no Internet Explorer, Media Player, WordPad, speech/handwriting/OCR, Wi-Fi, Steps
  Recorder, Quick Assist, PowerShell 2.0, WinRE; component store reset (`/ResetBase`).
- Quiet: telemetry 0, Windows Update / Delivery Optimization / Medic services disabled, no
  consumer content, no first-logon animation, no lock screen, no hibernation, no sleep, no
  automatic maintenance, animations off, UAC prompts auto-approved for administrators.
- No OOBE: `Windows\Panther\unattend.xml` sets the computer name, UTC, en-US, a local
  administrator (default `cxq` / `cxq`) and auto logon.
- Agent: `C:\cxq\cxqga-win.exe` (PE subsystem GUI, so no console window on the desktop),
  started by a logon task with highest privileges on COM2 at 115200 baud. Boot messages (EMS)
  go to COM1.
- Defender stays on (realistic Windows for cx's own binaries); `--defender off` turns it off.
- Drivers: inbox only. Hyper-V synthetic devices and cxemu's planned Windows devices
  (NVMe, e1000e, xHCI keyboard/tablet, 16550 serial, UEFI GOP) need nothing extra;
  `--drivers DIR` injects more (for example virtio-win) when a device model needs it.

Build facts go to `C:\cxq\image.tsv` in the image and `OUT.vhdx.facts.tsv` beside it.

## Quiet guest before a snapshot

A restored guest runs whatever was about to run when the snapshot was taken. On one processor, Edge's updater can
hold it for minutes, and Windows lets lower-priority processes wait seconds behind it. Setup therefore disables the
Edge update services and tasks (Defender stays on), the agent raises itself to normal priority (Task Scheduler
starts tasks below normal), and a snapshot should be taken only after the processor has been idle for a while.

## Runner variant (`--runner DIR`)

The GitHub Actions runner image for cxq-runner (one job per VM, then power-off). The workflow
input `runner` builds it as `cxq-win11-ltsc-runner-<arch>` (release tag
`winimg-runner-<arch>-<date>-<run>`). On top of the plain image it has:

- the latest actions runner for the arch in `C:\actions-runner` (`.env` sets `CXQ_POLICY` and
  `ACTIONS_RUNNER_HOOK_JOB_STARTED`; the generated hook `cxq-hook-job-started.ps1` runs
  `cxq-fork-guard.exe`, which refuses `pull_request*` and anything the policy does not allow);
- MinGit in `C:\Program Files\MinGit` (not `...\Git`: MinGit's system gitconfig includes
  `C:/Program Files/Git/etc/gitconfig`, which would then include itself) and PowerShell 7 in `C:\Program Files\PowerShell\7`, both on
  the machine PATH; Windows' own `curl` and `tar`;
- the account `runner` (administrator, like `runneradmin` on hosted runners) instead of `cxq`;
- `C:\cxq\cxq-wrinit.exe` (apps/cxemu/guest/cxq-wrinit.cx), started at boot by the scheduled
  task `cxq-wrinit`. It reads the FAT volume labelled `CXQJOB` (`jitconfig`, `policy`, optional
  `timeout`, optional `selftest`, optional `net` = `ip=A.B.C.D/N gw=A.B.C.D dns=A.B.C.D`
  for a static address where there is no DHCP), runs `run.cmd --jitconfig ...` (the config is never printed),
  prints `CXQ-RUNNER-START`, `CXQ-RUNNER-EXIT rc=N` (or `CXQ-SELFTEST-EXIT`, `CXQ-RUNNER-TIMEOUT`,
  `CXQ-RUNNER-ERROR`) and `CXQ-RUNNER-HALT` on COM1, then shuts the VM down;
- no EMS: COM1 is the runner console; cxqga-win stays on COM2.

The image job boots the x64 runner image once under Hyper-V with a `selftest` job disk and
requires the markers, git, PowerShell 7, the fork guard and the VM powering itself off. The guest gets
a static address behind a Hyper-V NAT switch, but names do not resolve there on hosted runners, so
reaching github.com is only a warning in that job.

## Where built disks live

Never in this public repository: here the workflow builds and boots the disk, then the runner
throws it away. The private repository `partnernetsoftware/cxq-images` calls the workflow with
`upload: true` and keeps each disk as release assets: the VHDX and a raw image (for cxemu,
which has no VHDX reader yet), each zstd-compressed and split into 1.9 GiB parts, plus the facts
file with both SHA-256s. To use one:

```
gh release download <tag> --repo partnernetsoftware/cxq-images
cat cxq-win11-ltsc-x64.vhdx.zst.part* > cxq-win11-ltsc-x64.vhdx.zst   # copy /b on Windows
zstd -d cxq-win11-ltsc-x64.vhdx.zst
# the same for cxq-win11-ltsc-x64.raw.zst.part* -> cxq-win11-ltsc-x64.raw (64 GiB, sparse-friendly)
```

## Local build

On a Windows host with an elevated shell, from the repository root:

```
cx build -b win/x86_64 apps/cxemu/guest/cxqga-win.cx -o cxqga-win.exe
cx build -b win/x86_64 apps/cxemu/winimg/cxq-winimg.cx -o cxq-winimg.exe
cxq-winimg build --media Win11_IoT_LTSC_EVAL_x64.iso --arch x64 --agent cxqga-win.exe --out cxq-win-x64.vhdx
```

`cxq-winimg unattend --arch x64` prints the answer file without building.
