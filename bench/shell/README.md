# bench/shell: the cx POSIX tools against reference implementations

This directory compares the cx tool apps with pinned official reference binaries, one tool and one dimension at a time:

| Tool | cx app |
| --- | --- |
| awk | `apps/cxawk` |
| sed | `apps/cxsed` |
| grep | `apps/cxgrep` |
| sort | `apps/cxsort` |
| find | `apps/cxfind` |
| diff | `apps/cxdiff` |
| make | `apps/cxbuild` |
| sh | `apps/cxsh` |

Each tool is compared with GNU and with busybox. The first table is for Linux x64 (`lnx/x86_64`).

## Rules

- **No total score.** Every result is a row for one tool, one dimension and one reference. A lag (for example a ratio over 2) is listed and blocks nothing.
- **Official, pinned binaries only.**
  - GNU: the Ubuntu 24.04 (noble) archive `.deb` at a pinned package version, unpacked with `dpkg-deb -x` into a private temporary directory. It is never installed.
  - busybox: the official static x86_64 binary from busybox.net at a pinned version.
  - The system's own tools (`/usr/bin/...`) are never used as references.
- **SHA-256.** Every artifact is pinned by URL and SHA-256 in `refs.tsv`. The driver hashes each one itself (`pkgs/crypto/sha256`) before anything runs, and refuses a missing file or another digest with exit 3. Nothing is measured after a refusal.
- **Non-blocking job only.** The references are used only by `.github/workflows/bench-shell.yml`:
  - It runs on `workflow_dispatch` and on tags, with `continue-on-error`.
  - No gate lists it in `needs`.
  - The references are never on PATH and are never uploaded; the only artifact is `results.tsv`.
  - Nothing links or embeds them.
- **Clean room.** The source code of the references is never read. They are run as black boxes.
- **Recorded numbers come from CI only.** A committed `results-vX.Y.Z.tsv` is the `results.tsv` artifact of a `bench-shell.yml` run. Numbers from a local machine are never committed.

## Dimensions

| Dimension | Unit | Measured as |
| --- | --- | --- |
| `cold_start` | us | Wall time of the tool's trivial invocation (`cold_args`). Each slot runs it `--cold-runs` times (default 10) and keeps the median. |
| `throughput` | cpu_ms | User + system CPU of the workload (`work_args`) on the fixed generated input, from the child's `wait4` rusage (`sy_wait_rusage`). |
| `peak_rss` | KiB | `ru_maxrss` of the same workload run. |
| `binary_size` | bytes | Size of the cx app and of the reference binary. `raw_cx` and `raw_ref` hold `link=static`, `link=dynamic`, `link=ape` or `link=unknown`. |
| `agreement` | cases | `n/m`: the number of cases, out of `m`, where cx and the reference agree. |

**Agreement.** The cases are the tool's rows in `cases.tsv` plus the workload itself. A case agrees when the exit codes are equal and the standard outputs are equal after the tool's normalisation. `raw_cx` lists the cases that differ.

**Rounds.** There are at least 3 rounds (`--rounds`, default 3). The implementations interleave: cx, gnu, busybox, cx, gnu, busybox, and so on. A row's value is the median of its rounds (the mean of the two middle values for an even count). `raw_cx` and `raw_ref` keep the round values. `ratio` is cx / reference, with three decimals.

**Before the rounds, two runs per implementation:**
- **Probe:** the cold invocation must exit with one of `ok_codes` and write nothing to standard error. An implementation that fails (for example a GNU binary whose glibc is newer than the host's) is reported `unavailable` with the reason. Its rows stay in the table.
- **Validation:** one run of the workload checks its exit code and keeps its output for the agreement. It also warms the caches.

**Peak RSS floor.** Children are forked, and Linux keeps the forked image's high-water mark in `ru_maxrss`. So `peak_rss` has a floor of the driver's resident size at the fork, about 1 MiB. Values near that floor do not tell the tools apart.

**Special values:**
- `error`: the tool failed or its workload exited with a code outside `ok_codes`.
- `timeout`: a child passed its deadline.
- `budget`: the invocation's time budget ran out.
- `unavailable`: see the probe above.
- `-`: no value.

## Inputs (fixed seed)

The driver generates every input itself, with fixed seeds:

| Input | Used by | Content |
| --- | --- | --- |
| `corpus` | awk, sed, grep, sort | Text lines of words and numbers, `--corpus-mb` MiB (default 20). |
| `tree` | find | 30 x 30 directories with 20 files each. |
| `pair` | diff | `old.txt` (60000 lines) and `new.txt`, the same with about 2% of the lines deleted, changed or inserted. |
| `makefile` | make | 20000 targets in a binary tree, run with `-r -n`. |
| `script` | sh | A loop over builtins only (arithmetic, a function, `case`, parameter expansion). |

Every child runs with `LC_ALL=C` and in the inputs directory.

## Tables

All tables are TSV with LF line ends and a header line. Every field must be non-empty: `-` means none.

`refs.tsv`: one row per reference artifact.

| Column | Meaning |
| --- | --- |
| `name` | `gnu-<package>` or `busybox`; unique per target. |
| `target` | For example `lnx/x86_64`. |
| `kind` | `deb` (unpacked with `dpkg-deb -x`) or `bin` (a plain binary). |
| `version` | The exact package or release version. |
| `url` | `https://` URL. The downloaded file keeps its last path component. |
| `sha256` | 64 lowercase hex digits. |
| `member` | The binary's path inside the unpacked package, or `-` for `bin`. |

`tools.tsv`: one row per tool.

| Column | Meaning |
| --- | --- |
| `tool` | The tool's name. |
| `src` | The cx app's source. |
| `gnu_ref` | The `refs.tsv` name of the GNU reference. |
| `gnu_argv0` | The name the GNU binary runs as. A link is made when it differs from the member's file name; bash runs as `sh`, in its POSIX mode. |
| `busybox_applet` | The busybox applet, or `-` (busybox has no make). |
| `norm` | The tool's normalisation, fixed per tool: `lf` (CR LF becomes LF), `sort` (`lf`, then the lines sorted by bytes; for order-free output such as find), or `bytes` (exact). |
| `ok_codes` | The exit codes that mean success, for example `0,1` for grep and diff. |
| `inputs` | The generated inputs the tool needs, `\|`-separated, or `-`. |
| `cold_args` | The arguments of the trivial invocation. |
| `work_args` | The arguments of the workload. |

`cases.tsv`: the agreement cases.

| Column | Meaning |
| --- | --- |
| `tool` | The tool. |
| `case` | The case name. |
| `args` | The arguments. |
| `stdin` | The standard input text, or `-` for none. |
| `files` | `path=content` entries (files) and `path/` entries (directories), created in a fresh directory that is the case's working directory. |

**Argument lists** (`cold_args`, `work_args`, `args`, `files`):
- Arguments are separated by `|`.
- A lone `-` means no arguments.
- The escapes are `\n`, `\t`, `\\`, `\|` and `\-` (a literal `-`).
- `@IN@` is replaced by the directory of the generated inputs.

`results.tsv` has the header `tool target dimension unit cx reference ref_version ref_value ratio rounds raw_cx raw_ref host`, tab-separated:
- `reference` is the `refs.tsv` name.
- `host` is the runner image (`$ImageOS-$ImageVersion` on GitHub runners, `--host`, or `local`).
- `--out` appends to an existing file that starts with this header, so one file collects the per-tool runs.

## Usage

Run every command from the repository root.

Download and verify the pinned artifacts into a private directory. The driver runs `curl` itself and checks every SHA-256:

```
cx bench/shell/bench.cx -- --fetch --refs DIR
```

Benchmark one tool, or all tools when `--tool` is left out:

```
cx bench/shell/bench.cx -- --refs DIR --out results.tsv [--tool NAME]... [--rounds 3] \
    [--target lnx/x86_64] [--version vX.Y.Z] [--cold-runs 10] [--corpus-mb 20] [--budget-s 75] [--keep]
```

`CX_DRIVER` (default `cx`) builds the apps. A driver ending in `.com` is run as `sh DRIVER`.

Every child has a deadline, and the whole invocation keeps to `--budget-s`. So one invocation with `--tool` fits a CI step's `timeout 88s`; work that no longer fits is recorded as `budget`.

Exit codes:
- 0: done.
- 2: a usage or table error.
- 3: an artifact was refused.
- 4: setup failed.

Self-test (offline, no reference binaries):

```
cx bench/shell/check-bench-shell.cx --
```

It builds the driver and checks its pure logic through `bench --op NAME ...` and its refusals through the real command line:
- the median and the interleaving order;
- the normalisations and agreement;
- the table parsing and format errors;
- the escapes;
- the SHA-256 refusal, with a fixture and a wrong digest;
- the ratio, the results header and the row format;
- static or dynamic linkage.

It prints `CHECK_BENCH_SHELL<TAB>failed=N<TAB>passed=M` and exits 0 only when N is 0.
