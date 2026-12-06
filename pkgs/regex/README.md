# `pkgs/regex`

Linear-time Pike VM regular expression engine for `.cx` (`#pragma cx use regex.regex`).

## Design & Guarantees

- **Algorithm**: Thompson NFA / Pike VM (`O(M * N)` worst-case time, no exponential backtracking; pathological patterns such as `(a*)*b` on long inputs finish in linear time).
- **Bounded memory**: No unbounded recursion (`RX_MAX_DEPTH = 32`, `RX_MAX_REP = 256`, `RX_MAX_GROUPS = 16`). Caller provides `prog` and `work` buffers; `rx_work_size(prog)` reports the exact scratch size required.
- **Zero libc / zero global state**: Depends only on `mem.bytes`.

## API

- `long rx_compile(const char *pat, long patlen, int flags, void *prog, long progcap, char *err, long errcap)`
  Compiles `pat` into `prog`. Returns bytes used (`> 0`) or a negative error code (`RX_E_SYNTAX`, `RX_E_UNSUP`, `RX_E_NOMEM`, `RX_E_DEPTH`, `RX_E_BADARG`) with `"offset N: reason"` written to `err`.
- `int rx_ngroups(const void *prog)` — number of capturing groups (excluding group 0).
- `long rx_work_size(const void *prog)` — required `work` buffer size in bytes.
- `int rx_match(const void *prog, const char *buf, long len, long *caps, int ncaps, void *work, long workcap)` — full-buffer match (`[0, len)`).
- `int rx_search(const void *prog, const char *buf, long len, long start, long *caps, int ncaps, void *work, long workcap)` — first leftmost match at or after `start`.
- `int rx_find_all(const void *prog, const char *buf, long len, RxSpan *out, int max_out, void *work, long workcap)` — all non-overlapping matches.

## Syntax v1

- Literals and escapes (`\n`, `\r`, `\t`, `\f`, `\v`, `\0`, punctuation escapes)
- `.` (any byte except `\n`)
- Character classes `[abc]`, ranges `[a-z]`, negation `[^...]`, shorthands `\d`, `\D`, `\w`, `\W`, `\s`, `\S`
- Anchors `^` and `$` (with `RX_MULTILINE` matching around `\n`)
- Capturing groups `(...)` and alternation `|`
- Quantifiers `*`, `+`, `?`, `{m}`, `{m,}`, `{m,n}` and lazy variants `*?`, `+?`, `??`, `{m,n}?`
- Flags: `RX_ICASE` (ASCII case folding), `RX_MULTILINE`
- **Not supported in v1**: Backreferences (`\1`..`\9`) are rejected at compile time with `RX_E_UNSUP`.

## 可选 GNU BRE 字节搜索

`rx_compile_bre(pat, patlen, prog, progcap, err, errcap)` 编译单个模式，后续用 `rx_work_size` 和 `rx_search(prog, bytes, len, 0, 0, 0, work, workcap)` 判定是否匹配。原 `rx_compile` 仍使用旧 Pike 方言。模式和待搜索记录以长度定界，允许 NUL 和高位字节；按 C locale 处理，不传记录分隔 LF。模式内未转义的 LF 是分支。接口不承诺 GNU 捕获区间或最长匹配顺序。

支持 `\(...\)`、`\|`、`*`、`\+`、`\?`、`\{m,n\}`（包括单侧省略）、C locale 命名类、范围、反类及有上下文的 `^`、`$`。未转义的 `()+?|{}` 是普通字节。

`\b` 在左右词属性不同处成立，`\B` 在相同处成立；`\<`、`\>` 分别要求从非词到词、从词到非词。词字节只有 ASCII 字母、数字和下划线；记录外侧、NUL 和高位字节均为非词。因此空记录只满足 `\B`。断言不消费字节；`\w`、`\W`、`\s`、`\S` 是消费一个字节的类。方括号内不启用这些转义。搜索起点只限制从哪个位置开始查找，断言仍读取完整记录中紧邻该位置的字节。

非法模式用 `RX_E_SYNTAX`。反向引用、反引号及单引号的缓冲区边界转义、排序元素和等价类、叠加量词仍用 `RX_E_UNSUP`。直接在词断言后写量词也拒绝：固定 GNU diff 3.8 与 GNU grep 3.7 对 `^x\>*$` 匹配 `x*` 的结果不同；给断言加组再量化则仍受现有分组规则约束。预算超限用 `RX_E_LIMIT`：模式最多 65536 字节、显式重复计数最多 256、最多 15 个捕获组；编译或执行缓冲不足用 `RX_E_NOMEM`。执行仍使用有界 Pike VM，不做回溯。

不支持多模式联合编译及诊断、完整反向引用验证、非 C locale；不作为切换 `diff -I` 或 `grep` 默认方言的依据。`cx pkgs/regex/check-regex.cx --` 跑离线检查；附绝对证据目录、固定 GNU diff 与 GNU grep 路径，可核两臂的匹配与拒绝，并保留原始输出。非零搜索起点用库的实际 `start` 参数验证；两个参考命令以固定前缀把断言约束到同一绝对位置。

## Library / Tooling Gaps Observed

1. **Worktree `cxroot.tsv` resolution**: Running `cx` inside `.claude/worktrees/<name>` fails with `cxroot.tsv: bad DIR` because `cxroot.tsv` entries pointing to `../unisacc/...` assume checkout root depth and `cxroot.tsv` rejects absolute paths.
2. **Legacy `#pragma unisa` warnings in `std/`**: Importing `mem.bytes`, `mem.heap`, and `text.text` still emits `#pragma unisa is deprecated` warnings until the v0.1.17 pragma respell lands.
3. **No `std` integer-to-decimal buffer helper without `text.fmt`**: Formatting `"offset N: reason"` inside a zero-dep `mem.bytes`-only module required a small local decimal formatter.
