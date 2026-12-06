# GNU diff 兼容性验收

## 固定参考

目标是 GNU Diffutils 3.8 的 `diff` 命令，非同发行包的 `cmp`、`diff3`、`sdiff` 独立命令；`sdiff` 所依赖的 `diff --sdiff-merge-assist` 协议在范围内。真源是 [GNU 发布归档](https://ftp.gnu.org/gnu/diffutils/diffutils-3.8.tar.xz)，已下载并实算 SHA-256 为 `a6bdd7d1b31266d11c4f4de6c1b748d4607ab0231af5188fc2533d0ae2438fec`。选项清单以归档 `src/diff.c` 的 `shortopts`、`longopts` 和分派为准；手册为 `doc/diffutils.texi`，测试分母为 `tests/Makefile.am` 的 `TESTS`。后续资格对拍必须从此归档构建参考，记录 configure 参数、平台、测试依赖和参考可执行文件摘要。系统上同版本的发行包只能用于摸底。

首批产品基线 `34ef6806addc4960747b8f25a8cc5c6c263657ff`，包仓父基线 `bde07eb3eecb444274f5f1fed4851ac00178a130`。已用 Ubuntu `diffutils 1:3.8-0ubuntu2` 的 `/usr/bin/diff` 摸底，其 SHA-256 为 `d9f444a2b3a28dd8d1361e3131e65ae4c008747d756d3fe740a911750ef7c0b0`：`LC_ALL=C TZ=UTC0` 下单行替换的 `-u` 两边都退出 1，但端口缺时间戳；省略 `-u` 时参考退出 1 并输出 normal 差异，端口退出 2；同一 1048577 字节非 NUL 文本输入，参考退出 0，端口退出 2。首批自测的 22 项通过和 GNU patch 回放只证明增量合同，不是 GNU 兼容通过数。未执行固定归档源码构建、上游套件或最终资格对拍。

## 缺口矩阵

每行都是最终范围。部分实现仍是缺口；没有一行凭首批测试判定为完整兼容。下列上游脚本名均相对于归档 `tests/`。

| 合同 | GNU 3.8 表面与边界 | 首批状态 | 证据绑定 |
| --- | --- | --- | --- |
| 参数与信息 | `--`，`--help`，`-v/--version`；选项与操作数顺序、短选项组合及附参、长选项唯一缩写与歧义、必填与可选实参的各形式、旧式 `-NUM`、无效选项及组合、提前退出、混用与重复的优先级 | 仅独立 `--help` 和 `-u` 后 `--`，用法不同 | `help-version`、`bignum`、`invalid-re`；补有效/歧义缩写、`-NUM`、选项排列、重复参数、缺参和超大数字对拍 |
| 标准差异格式 | 默认及 `--normal`；`-u/-U/--unified`，`-c/-C/--context`；范围、插删替换、分块临界值、零上下文、末尾无 LF、路径引号转义、时间戳与缺失文件时间、`-L/--label` 至两侧 | 仅固定三行的 unified；缺时间戳、标签、部分文件名引号及参考选行 | `basic`、`no-newline-at-eof`、`filename-quoting`、`label-vs-func`；补区间、同分匹配、上下文范围与时区对拍及 patch 回放 |
| 摘要与相同报告 | `-q/--brief`，`-s/--report-identical-files`；同时指定、不同文件类型、路径和二进制措辞 | 未实现 | `brief-vs-stat-zero-kernel-lies`、`binary`、`new-file`；补两选项组合 |
| 编辑脚本 | `-e/--ed`，`-f/--forward-ed`，`-n/--rcs`；正反序、插入位置、点行和无末尾 LF 的格式与退出码 | 未实现 | `no-newline-at-eof`；补三种脚本逐字节对拍，支持回放的格式再核结果 |
| 并排与合并协议 | `-y/--side-by-side`，`-W/--width`，`--left-column`，`--suppress-common-lines`，`--sdiff-merge-assist`；折算显示列、宽度截断、公共行、类型标记 | 未实现 | 补宽字符、合并协议和 `sdiff` 对候选的调用对拍 |
| 函数标题与输出变换 | `-p/--show-c-function`，`-F/--show-function-line`，`-t/--expand-tabs`，`-T/--initial-tab`，`--tabsize`，`--suppress-blank-empty`，`-l/--paginate`；正则、空行前缀、`pr` 设置及子进程失败 | 未实现 | `function-line-vs-leading-space`、`label-vs-func`、`invalid-re`、`bignum`；补显示列、分页正常和失败路径 |
| 合并模板 | `-D/--ifdef`；`--line-format`、`--{old,new,unchanged}-line-format`、`--{old,new,unchanged,changed}-group-format`；`%<`、`%>`、`%=`、`%L`、`%l`、数值字段及进制/宽度/精度、条件和引号/八进制字节转义；格式选项冲突 | 未实现 | `strip-trailing-cr` 含 `-D`；补模板语法、空组、无末尾 LF 与错误组合对拍 |
| 内容忽略 | `-i/--ignore-case`，`-E/--ignore-tab-expansion`，`-Z/--ignore-trailing-space`，`-b/--ignore-space-change`，`-w/--ignore-all-space`，`-B/--ignore-blank-lines`，`-I/--ignore-matching-lines`，`--strip-trailing-cr`；忽略后状态码、作用于整块的规则、选项交互与 locale | 未实现 | `ignore-matching-lines`、`invalid-re`、`strip-trailing-cr`；补多规则组合和多字节字符 |
| 二进制与原始字节 | 默认二进制侦测、相同/不同/brief 报告，`-a/--text` 强制以行处理 NUL 和控制字节，`--binary` 在有文本模式的平台控制文件 I/O，不等同于选择二进制输出；CRLF/末尾 CR | 拒绝 NUL 与一批 GNU 会比较的控制字节 | `binary`、`brief-vs-stat-zero-kernel-lies`、`strip-trailing-cr`；补 NUL 在探测范围内外、强制文本、Windows 文本/二进制模式 |
| 双操作数与流 | 文件对、单/双 `-`、`/dev/null`、管道/FIFO、特殊文件及伪常规文件，stdin 消耗行为、同一文件身份、空与未终止行；`--` 不取消 `-` 代表 stdin | 只读 stat 有界且内容长度一致的普通文件；`-- -` 按路径处理 | `stdin`、`brief-vs-stat-zero-kernel-lies`、`basic`、`bignum`；补非定位输入与报错、重复 stdin |
| 目录比较与递归 | 目录对和目录/文件两方向、`-r/--recursive`、`-S/--starting-file`、`-N/--new-file`、`-P/--unidirectional-new-file`；子目录及仅一侧条目、类型不匹配、末尾斜杠和目录错误 | 未实现 | `new-file`、`excess-slash`、`colliding-file-names`、`no-dereference`；补递归聚合及两个方向 |
| 目录选择与排序 | `-x/--exclude`，`-X/--exclude-from`（含读取错误），`--ignore-file-name-case`，`--no-ignore-file-name-case`；重复模式、名称冲突、locale 排序及并列顺序 | 未实现 | `colliding-file-names`、`strcoll-0-names`；补排除模式、多字节名称和排序 |
| 多操作数 | `--from-file`、`--to-file`；固定端为文件或目录，多个操作数的输出顺序、一个比较出错时的继续与聚合行为、无操作数及组合 | 未实现 | 补两方向与混合结果差分，不用普通双文件用例替代 |
| 符号链接 | 默认随链接、`--no-dereference` 比较链值和类型；悬挂链接、环、目标相同/不同的组合；递归交互 | 仅打开最终可读常规文件的链接，未做 GNU 对拍 | `no-dereference`、`excess-slash`；补默认随链接和环 |
| 算法与资源 | `-d/--minimal`，`--horizon-lines`，`-H/--speed-large-files`；`-h` 与 `--inhibit-hunk-merge` 的兼容空操作；组选行、长行、大文件、多重复行、稀疏/密集变更及错误路径 | LCS 决策不同；1 MiB、8192 行、4096 字节路径、4194304 单元及 32 MiB 匹配计费上限比 GNU 更严格的部分全部计缺口 | `large-subopt`、`basic`；补每道旧预算的临界前/等于/越过（含普通文件名和多级路径）、稀疏/重复输入，参考成功而候选拒绝必判失败 |
| 环境与终端 | `--color[=WHEN]`、`--palette`、上游测试入口 `---presume-output-tty`；TTY 与重定向、`TERM`/terminfo、locale 环境（`LANG`、`LANGUAGE`、`LC_ALL`、分类环境）、`TZ`、`POSIXLY_CORRECT`、构建时 `pr`；不同 locale 下排序、大小写、显示宽度、诊断与时间表示 | 未实现这些语义 | `colors`、`strcoll-0-names`、`help-version`；补 PTY/管道、时间与选项顺序的环境对拍；`envvar-check` 的共享清理列表不等于 diff 的环境 API |
| 状态与错误 | `0` 同、`1` 异、`2` 故障；格式特例、目录和多目标聚合、发生输出后故障、用法/读取/权限/关闭/写出失败、SIGPIPE、诊断输出通道及顺序 | 仅首批 0/1/2，诊断与 GNU 不同，未核输出终态 | `help-version`、`invalid-re`、`binary`、`no-newline-at-eof`；补多对混合状态、短写/满盘/管道断开与权限测试 |

## 最终资格门

(1) 上游 22 个脚本逐项记账：`basic bignum binary brief-vs-stat-zero-kernel-lies cmp colliding-file-names diff3 excess-slash help-version invalid-re function-line-vs-leading-space ignore-matching-lines label-vs-func large-subopt new-file no-dereference no-newline-at-eof stdin strcoll-0-names filename-quoting strip-trailing-cr colors`。`cmp` 和 `diff3` 是独立命令的专用脚本，单列范围外；`help-version` 的 diff 路径保留。余下 20 个脚本都要绑定候选，不能因环境或工具缺失删掉。`large-subopt` 是上游显式 XFAIL；同跑参考和候选，记录两边实际状态，另做补丁回放和该输入的定向对拍，不把继承的 XFAIL 记作兼容通过。Valgrind、locale、TTY 等先决条件未满足时记未验证，另补可运行平台或等价证据，不能记通过。

(2) 从同一归档分别准备参考和测试树，候选臂用预编译 CX 程序占上游构建树 `src/diff` 的位置，保留上游 `Makefile`、夹具和其它程序；记录实际调用的二进制身份，确保脚本内 `PATH` 和显式相对路径都不会落回参考。用上游 `make check TESTS=...` 分片，保留原始退出码和 `PASS/FAIL/SKIP/XFAIL/XPASS`，校验脚本集合和清单相等。外层每片限 85 秒，超时或未覆盖不得判绿。产品本身不执行 GNU diff；参考只出现在验收臂。

(3) 上游没覆盖的矩阵单元以独立差分用例补齐。两臂用相同文件树、输入流、终端类型、权限、时区和 locale；比较 stdout、stderr、退出码及实际副作用。只校准启动名等非输入差别，不能剥掉时间戳、忽略二进制输出或略过退出码。补丁类另用宿主工具逐字节校验回放目标，不用回放替代已确定输出的对拍。最终同一候选须覆盖全矩阵；差异、SKIP、XFAIL 和未跑项均不得用首批自测冲抵。

## 下一增量 B01：常规双文件的 normal 与 unified

实现无格式选项时默认 normal 及 `--normal`，和 `-u`、`-U NUM`、`--unified`、`--unified=NUM`、`-L/--label`（一或两个标签）；保留 `--` 选项终止。匹配 `LC_ALL=C` 下该合同的 GNU 输出、时间戳与引号、可选/必选参数绑定、错误退出和 stderr。输入仅限两侧常规文件；该分批范围不减少总矩阵，已知预算及其余语义仍是明确缺口。

验收从包仓根执行 `timeout 55s cx ports/diff/tests/check-diff.cx --`，原 22 项验收的行为断言全部保留，因选项语义扩充而变化的金样改由固定参考核定；另新增 `timeout 85s cx ports/diff/tests/gnu-diff.cx -- B01 REF`（拟新增，`REF` 为固定归档构建的绝对路径）。后者分别捕获两臂 stdout、stderr、状态：覆盖默认与显式 normal、0/1/3/超过文件行数的 unified 上下文、两个分块的偏移、单行与空范围、插删替换、重复行、两侧分别及共同缺 LF、单/双标签、固定纳秒和两个时区、带空格/引号/反斜杠和连字符开头的文件名、`--`、数字/参数拒绝和错误路径；多块补丁用 GNU patch 无模糊回放。每个子进程给独立截止，任何一侧超时即失败。上游 `basic`、`no-newline-at-eof`、`filename-quoting` 三个脚本在候选臂原样跑并报告整脚本状态；若包含未实现的 context、ed 或其它行，保留其失败，并用逐条 B01 对拍证明本批覆盖，不能把整个脚本计作已通过。
