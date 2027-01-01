## 5c. Test layers and the macOS test flow (owner, 2027-01-01)

**Three layers, lightest first.** A test uses the first layer that can answer it.

| Layer | What runs | State on 2027-01-01 |
|---|---|---|
| a. Programs, no system installed | cx-darwin for macOS programs (`apps/cx-darwin`), cx-win32 for Windows programs (`apps/cx-win32`) | both work, with listed gaps |
| b. Whole machines | our own slim Linux and Windows development images in cxemu, services we do not need removed, one fork from a snapshot per test | slim development images are planned |
| c. Real systems | real Macs and Windows, on our own machines or GitHub CI | in use |

No macOS virtual machines on non-Apple computers.

**macOS flow.**

1. Every change: cx-darwin runs the macOS programs on our own Linux machines, without macOS.
2. In batches: the real M4 Mac. A change that only a real Mac can test goes there at once.
3. At releases: GitHub CI. GitHub CI is also the fallback when our own Linux machine is offline.

What already works: the `darwin-fast` job runs the listed osx checks under cx-darwin on
GitHub-hosted Linux runners, and `docs/CI.md` says when the native macOS cells still run. Not done
yet: step 1 on our own Linux machines, batching on the M4, and any further move away from the
native runs.

**When a batch of tests may move to cx-darwin** (stops running on a real Mac for each change).
Both conditions must hold:

1. On ten different compiler commits in a row, every case of the batch has the same exit code and
   output as on a real Mac. "Did not start" and "function not provided" count as different results.
2. At least three faults that a real Mac once found are put back, and the batch goes red on
   cx-darwin for each of them.

One difference from the real Mac sends the batch back, and the count restarts.

**Stays on a real Mac:** checks of time, threads, signals, arm64 memory order, loading, signing and
system limits. cx-darwin is not a macOS and is never called a virtual machine.

Order: cx-pkgs moves first. The cx repository moves nothing before v0.5.165 and has set no version;
it keeps its own text of these rules.

Last dated numbers (2026-12-19): on x86_64 Linux, 225/234 checks of the dispatched cross run passed
as osx/x86_64 and 175/187 (pkgs and std only) as osx/arm64 on the soft CPU.
