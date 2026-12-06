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
cx ports/grep/grep.cx -- -G [-o] [-e PATTERN | -f FILE]... [PATH ...]
```

- `-F` / `--fixed-strings`: literal substring match (no regex)
- `-r` / `--recursive`: recursively walk directories (skips `.git`)
- `-n` / `--line-number`: prefix matching lines with 1-based line number
- `-i` / `--ignore-case`: ASCII case-insensitive matching
- `-l` / `--files-with-matches`: print only matching file paths
- `-c` / `--count`: print only matching line counts per file
- `-o` / `--only-matching`: print nonempty matching spans (explicit `-G` only)
- Binary files containing a NUL byte in the first 8192 bytes are skipped.
- Exit codes: `0` (matched), `1` (no match), `2` (usage, invalid regex, or I/O error).

已登记的短选项可组合，例如 `-in`、`-GlL`。按从左到右解释；首个取值选项消费剩余字节（如 `-Ge-l` 把 `-l` 作为模式），没有剩余字节才取下一参数，包括空字符串和 `--`。未被消费为值的 `--` 仍结束选项解析。组合写法不改变 `-G` 专属选项的限制、默认匹配器或其他选项的重复政策。

`-H/--with-filename` 强制在匹配行、`-o` 片段和 `-c` 计数前加输入名称，`-h/--no-filename` 去掉该前缀。两者可以重复，最后一个生效，包括短簇内的顺序（如 `-Hh` 不加前缀，`-hH` 加前缀）。不影响 `-l/-L` 的路径、`-q` 的静默、错误诊断或退出状态。未指定时沿用原单输入、多输入和递归默认值。

兼容性变更：`-h` 不再显示帮助。裸 `-h` 因缺少模式退出 2；带模式时会实际搜索，可能读取 stdin。脚本如需显示帮助，请用新旧版本均支持的 `--help`。仓外调用者未审计，请检查是否依赖旧的 `-h` 帮助行为。

`--label=LABEL` 或 `--label LABEL` 为数据 stdin 指定显示名，不强制前缀。可重复，末值生效；空值也是有效标签，未指定时才用 `(standard input)`。冒号、制表符、换行等原样输出。显式 `-G` 的数据 stdin 读错误也用该标签，即使抑制输出前缀；命名输入、`-f -` 的读取和带物理行号的诊断不受影响。默认匹配器与 `-F` 只改变已有的隐式 stdin 输出，不改读取诊断或操作数准入。缺值不被帮助覆盖；等号写法整个参数最多 4095 字节，分离写法不受该参数长度限制，所有已存值仍共用 256 槽。

## 显式 GNU BRE

`-G/--basic-regexp` 在 C/POSIX locale 使用公共 GNU BRE 子集。无 `-e` 或 `-f` 时只接受一个不含 LF 的位置模式。普通文本文件与 stdin 支持全行、`-n` 和 `-c`；`-l` 仅支持普通文件，与任一 stdin 操作数联用会在数据 I/O 前拒绝。无路径或操作数 `-` 时，从继承 FD 0 的当前偏移读取，不关闭、不回绕、不重放。保留 CR，未以 LF 终止的末行也参与匹配并输出 LF。空模式匹配每条现有记录，不给空输入合成记录。未指定 `-G` 时，默认 Pike 方言、`-F`、`-i` 和原二进制处理不变。

显式 `-G` 才接受重复的 `-e PATTERN` / `--regexp PATTERN` 和 `-f FILE` / `--file FILE`。两种来源按 argv 顺序交错，所有位置参数都是数据。`-e` 按 LF 拆分并保留首、中、末空项；`-f` 按物理行拆分，空文件贡献零条，末尾 LF 不追加空项。两者保留 CR，文件还保留模式内的 NUL；模式按字节去重并保留首次来源，语法诊断带文件路径和物理行号。捕获和反向引用在各模式内隔离。没有任何逻辑模式时不读数据、不输出，退出 1。

模式文件读取错误和参数结构错误按 argv 顺序优先；帮助不掩盖前述错误，但跳过已读取的模式语法和数据 I/O。模式逐项诊断，全部成功编译后才读数据。多项中的末项若以奇数个反斜杠结尾，拒绝 GNU 3.7 列表特例。`--regexp=PATTERN` 和 `--file=FILE` 要求整个参数不超过 4095 字节；较长的值可用短附值或分离写法。不支持 `POSIXLY_CORRECT` 的不置换顺序。

locale 以非空 `LC_ALL` 优先；否则分别检查 `LC_CTYPE` 与 `LC_COLLATE`，每一项未设置或为空时各自回退 `LANG`，再默认 C。两项均须为 C/POSIX。

`-G -i/--ignore-case` 在位置模式、`-e`、命名 `-f` 和 `-f -` 中使用相同的 C/POSIX ASCII 折叠。字符类成员先作大小写闭包再取反；命名类、单字节排序元素和等价类同样折叠，高位字节不折叠。只支持同一 ASCII 字母段或完全不含字母的范围。跨段范围（如 `[A-z]`、`[B-d]`）及反向引用折叠在数据读取前明确拒绝，即使 `-c/-l` 压制 `-o` 也不例外；`-f -` 仍先按原规则消费模式输入。不模拟 GNU 对混合范围在普通输出与 `-o` 间的差异。搜索、输出和 `-o` 的区间都基于未修改的原始记录字节，沿用相同的额度和输出优先级。

`-G` 不支持 `-F/-r` 联用或非 C/POSIX locale。命名模式文件只接受一次非阻塞打开后同一 FD 核实为普通文件的目标；拒绝短读或增长，不承诺并发改写下的快照。模式和数据 stdin 使用同一借用 FD 0 读取门，只接受继承的普通文件、受支持平台的管道/FIFO 和按设备身份核实的空设备。数据 stdin 收齐到 EOF 后才匹配；数据文件和数据 stdin 任一位置含 NUL 都拒绝，不输出该输入的结果。这不是 GNU 二进制行为。

`-f -` 在其 argv 位置从继承 FD 0 的当前偏移读到 EOF，不关闭或回绕。按模式文件规则保留 CR/NUL 和物理行号，错误来源显示为 `-`。之后每个 `-f -` 仍计一个来源，但不再读取；数据 stdin 不使用模式 EOF 状态，继续读同一 FD 的剩余数据。只有收齐才解析模式，即使有 `--help` 也先读，读失败不显示帮助。

模式、程序和每条被检索的记录各限 65536 字节，普通数据文件每个限 64 MiB，数据 stdin 累计限 16 MiB。每次活的管道 stdin 读取使用不随进度延长的 3 秒绝对期限，等待不修改 FD 标志；只在单次读取临时设置并恢复非阻塞标志，共享同一打开描述符的进程可能看到这段短暂变化。每条最多 4194304 工作单位、反向引用至多 512 个状态；一次命令（含数据 stdin 和文件）共享 8388608 工作单位，只扣实际执行的工作。

`-e/-f` 共用至多 16 个来源、16 个去重前逻辑模式和 65536 原字节（每次读取和每个值都计入，含 LF/CR/NUL）。模式 stdin 用完余额再读一字节以区分恰满与超限；超限只额外消费这一字节，不解析已消费前缀、不打开数据。编译程序累计最多 1 MiB，共用一个至多 5 MiB 的工作区。布尔搜索命中即停；若先耗尽，则退出 2，不会继续找便宜的命中。

限量、期限、终端及平台差异不是 GNU 兼容范围。空管道仍有写端时，本端口等待到绝对期限，而 GNU 3.7 可能无限等待或在继承非阻塞标志时立即报 `EAGAIN`。本端口在读取所有模式源前拒绝 `-G/-F` 冲突；GNU 若在 `-f -` 后才遇到冲突则已消费该模式源。

未反选的活动 `-G -o` 在单模式和 `-e/-f` 列表中只支持无反向引用模式；在数据 I/O 前拒绝反向引用。每轮比较全部模式，先选最早起点，同起点取最长，全部证明后才输出。片段不重叠，非空从终点继续；空匹配选中行但不打印，按字节前进，末尾停止。`-n` 对每个片段复用原记录号和输入标签。`-l` 优先于 `-c`，两者都压制 `-o/-n` 并保留布尔搜索及原 stdin 限制。

同一条记录的 4194304 工作额度由所有模式和所有后续起点共用，命令额度跨文件和 stdin。耗尽时不输出本轮尚未证明的片段，也不退已用额度或撤回此前确认的输出。

显式 `-G -v/--invert-match` 在读取并验证模式来源后，逐条反转模式并集的布尔结果。正向命中后可停止该记录的搜索；此前发生的资源耗尽或 I/O 错误仍退出 2。`-v -o` 不计算或打印区间，但仍按有无被选记录返回 0 或 1，合法的区分大小写反向引用使用原布尔路径。`-l` 优先于 `-c`，两者仍压制 `-o/-n`。实际 `-l` 数据搜索仍拒绝 stdin。

零模式加 `-v` 会读取数据并选择所有现有记录，不建立正则程序，仍检查记录大小、NUL 和读取额度。只有一个去重后的空模式时，模式来源读取和诊断完成后直接退出 1，不读数据、不输出 `-c` 的 `0`；空模式配另一条不同模式时仍读取数据。`-f -` 仍先消费模式输入。GNU 3.7 的二进制反选、更宽的资源上限及 `-l` 实际读取 stdin 不在本批兼容范围；不改默认方言或 `-F`。

显式 `-G -m NUM/--max-count=NUM` 对每个命名普通文件独立限制选中的记录数，不按 `-o` 片段计；达限记录的所有片段仍按原规则输出，后续文件仍会访问。数值按十进制解释；多个合法值以最后一个为准，任一读到的坏值仍报错。负值不限，正溢出饱和。零值在参数和模式文件处理后、模式编译及数据读取前退出 1，不打印计数；`-f -` 仍按参数顺序消费模式输入。

正值遇到隐式或显式的数据 stdin 时，在打开任何数据前拒绝整条命令。不会将 stdin 读至 EOF 来模拟提前终止，也不承诺 GNU 的普通 stdin 定位或管道读超前语义。命名文件仍全量有界读取并检查 NUL，只有记录搜索提前停止；GNU 即使能跳过后段读取而成功，本端口仍可能报文件超限、读取错误或 NUL。可用 `-m1`、`-m 1` 或 `--max-count=1`。

显式 `-G -q/--quiet/--silent` 只取布尔结果，压制 `-l/-c/-o/-n` 的输出并保留 `-v`。首条选中记录使整条命令退出 0，不再访问后续操作数；此前可继续的文件 I/O 错误默认仍写 stderr，无选中记录时有这类错误退出 2，否则退出 1。非法参数、模式来源或语法错误、超预算和不支持的输入不会被后续命中掩盖。

显式 `-G -s/--no-messages` 可重复，只抑制可确认的数据系统 I/O 诊断，例如命名数据缺失或无权读取、数据 stdin 的坏描述符或目录描述符。不改 stdout、退出码、遍历和输入准入；`-q` 仍按原规则短路。模式文件与 `-f -` 的诊断、非法参数与语法、本地类型/NUL/额度/期限拒绝、平台不支持非阻塞打开、内存不足、关闭与借用标志恢复失败，以及无法区分短读与系统错误的诊断仍报告。`-G -s` 不得与 `-F` 联用；默认匹配器和 GNU 二进制通知不在该选项的支持范围内。

静默需要读数据时只支持命名普通文件；混入隐式或显式的数据 stdin 会在打开任何数据前拒绝，`-f -` 仍按原规则消费模式输入。不改变 `-m 0` 和零模式、反选唯一空模式等不读数据的分流。对当前文件仍全量有界读取并检查 NUL，不支持 GNU 流式早停、二进制或读超前语义。

显式 `-G -L/--files-without-match` 按操作数顺序列出未选中任何记录的命名文件，压制 `-c/-n/-o`。退出码按选中的记录而非输出的路径计算：无选中且无错退出 1，有选中且无错退出 0，有错退出 2。发生错误的文件不列出；此前成功的结果保留，普通文件访问错误不阻止处理后续文件。

`-l/--files-with-matches` 与 `-L/--files-without-match` 混用时，最后一个有效旗标决定列表方向，含同簇内的顺序。两者可重复，可混用长短别名。`-q` 仍压制两种列表。生效的 `-l` 保留原数据 stdin 限制及原 `-m 0` 早退行为。

活动 `-L -m 0` 仍编译模式、验证输入，但不选中记录，只列验证通过的文件。零模式与反选唯一空模式也须验证输入后才能列名。读取数据时只接受命名普通文件，在打开任何数据前拒绝隐式或显式的数据 stdin；`-f -` 仍按原方式消费模式输入。每个文件仍全量有界读取并检查 NUL，搜索沿用既有记录和命令预算，不承诺 GNU 流式读法或二进制行为。

除前述早退，模式在读取数据前编译。普通匹配模式命中退出 0，正常未命中退出 1；非法或不支持的模式、用法、超预算和 I/O 错误退出 2。已输出的结果不撤回。固定 GNU grep 3.7 对拍入口：`cx ports/grep/tests/check-grep.cx -- /usr/bin/grep`。

## Library / Tooling Gaps Observed

1. **Worktree `cxroot.tsv` resolution**: Running `cx` inside `.claude/worktrees/<name>` fails with `cxroot.tsv: bad DIR` on entries pointing to `../unisacc/...` because worktrees sit two levels deeper than the repo root.
2. **No streaming line reader in `fsx.fs`**: `fsx_read` loads the whole file into memory (bounded at 64 MiB here); a streaming line reader in `std/stream` or `pkgs/fsx` would reduce peak memory on large files.
