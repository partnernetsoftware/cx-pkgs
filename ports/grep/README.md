# `ports/grep`

A `grep`-like line matcher written in `.cx`, built on `pkgs/regex` (linear-time Pike VM), `pkgs/argx`, `pkgs/fsx`, and `std/`.

## Port Layout

Ported CLI tools live under `ports/<name>/`:
- `ports/<name>/<name>.cx` — main CLI entry point
- `ports/<name>/README.md` — usage, scope, and observed library gaps
- `ports/<name>/tests/check-<name>.cx` — offline test runner
- `ports/<name>/tests/fixtures/` — input fixtures and `expected/*.out` golden outputs

## Usage

```sh
cx ports/grep/grep.cx -- [-G | -F] [-r] [-n] [-i] [-l] [-c] PATTERN [PATH ...]
```

- `-F` / `--fixed-strings`: literal substring match (no regex)
- `-r` / `--recursive`: recursively walk directories (skips `.git`)
- `-n` / `--line-number`: prefix matching lines with 1-based line number
- `-i` / `--ignore-case`: ASCII case-insensitive matching
- `-l` / `--files-with-matches`: print only matching file paths
- `-c` / `--count`: print only matching line counts per file
- Binary files containing a NUL byte in the first 8192 bytes are skipped.
- Exit codes: `0` (matched), `1` (no match), `2` (usage, invalid regex, or I/O error).

## 显式 GNU BRE

`-G/--basic-regexp` 在 C/POSIX locale 对普通文本文件使用公共 GNU BRE 子集。只接受一个不含 LF 的位置模式和至少一个普通文件路径；支持全行、`-n`、`-c` 和 `-l`。保留 CR，未以 LF 终止的末行也参与匹配并输出 LF；空模式匹配每条现有记录，不给空文件合成记录。只要文件内任一位置含 NUL，就在该文件输出前退出报错。未指定 `-G` 时，默认 Pike 方言、`-F`、`-i` 和原二进制处理不变。

locale 以非空 `LC_ALL` 优先；否则分别检查 `LC_CTYPE` 与 `LC_COLLATE`，每一项未设置或为空时各自回退 `LANG`，再默认 C。两项均须为 C/POSIX。

`-G` 不支持 `-F/-i/-r` 联用、stdin、`-e/-f`、`-o`、非 C/POSIX locale 或非普通输入。仅接受可用非阻塞方式打开并核为普通文件的输入；不承诺平台和 GNU 的完整兼容。模式、程序和每条被检索的记录各限 65536 字节，文件限 64 MiB。每条最多 4194304 工作单位，反向引用至多 512 个状态；一次命令（含多个文件）共享 8388608 工作单位，只扣实际执行的工作。

模式在读取输入前编译。命中退出 0，正常未命中退出 1；非法或不支持的模式、用法、超预算和 I/O 错误退出 2，不能当作未匹配。结果逐行输出，不撤回前面已输出的行或文件。固定 GNU grep 3.7 对拍入口：`cx ports/grep/tests/check-grep.cx -- /usr/bin/grep`。

## Library / Tooling Gaps Observed

1. **Worktree `cxroot.tsv` resolution**: Running `cx` inside `.claude/worktrees/<name>` fails with `cxroot.tsv: bad DIR` on entries pointing to `../unisacc/...` because worktrees sit two levels deeper than the repo root.
2. **Short-flag bundling in `argx.args`**: Combined short flags such as `-rn` are not split by `argx.args`; callers must pass separate flags (`-r -n`).
3. **No streaming line reader in `fsx.fs`**: `fsx_read` loads the whole file into memory (bounded at 64 MiB here); a streaming line reader in `std/stream` or `pkgs/fsx` would reduce peak memory on large files.
