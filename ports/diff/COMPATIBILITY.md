# GNU diff 兼容性验收

## 固定参考

目标是 GNU Diffutils 3.8 的 `diff` 命令，非同发行包的 `cmp`、`diff3`、`sdiff` 独立命令；`sdiff` 所依赖的 `diff --sdiff-merge-assist` 协议在范围内。真源是 [GNU 发布归档](https://ftp.gnu.org/gnu/diffutils/diffutils-3.8.tar.xz)，已下载并实算 SHA-256 为 `a6bdd7d1b31266d11c4f4de6c1b748d4607ab0231af5188fc2533d0ae2438fec`。选项清单以归档 `src/diff.c` 的 `shortopts`、`longopts` 和分派为准；手册为 `doc/diffutils.texi`，测试分母为 `tests/Makefile.am` 的 `TESTS`。后续资格对拍必须从此归档构建参考，记录 configure 参数、平台、测试依赖和参考可执行文件摘要。系统上同版本的发行包只能用于摸底。

首批产品基线 `34ef6806addc4960747b8f25a8cc5c6c263657ff`，包仓父基线 `bde07eb3eecb444274f5f1fed4851ac00178a130`。首批摸底用 Ubuntu `diffutils 1:3.8-0ubuntu2` 的 `/usr/bin/diff`，摘要 `d9f444a2b3a28dd8d1361e3131e65ae4c008747d756d3fe740a911750ef7c0b0`。首批缺统一格式时间戳和 normal 输出；同一 1048577 字节非 NUL 文本输入，参考退出 0，端口因预算退出 2。下表保留首批基线状态，后续新增证据见 [B01 验收记录](B01.md)，不改变最终分母。

## 缺口矩阵

每行都是最终范围。部分实现仍是缺口；没有一行凭首批测试判定为完整兼容。下列上游脚本名均相对于归档 `tests/`。

| 合同 | GNU 3.8 表面与边界 | 首批状态 | 证据绑定 |
| --- | --- | --- | --- |
| 参数与信息 | `--`，`--help`，`-v/--version`；选项与操作数顺序、短选项组合及附参、长选项唯一缩写与歧义、必填与可选实参的各形式、旧式 `-NUM`、无效选项及组合、提前退出、混用与重复的优先级 | 部分实现 | B20 验信息选项的退出及端口身份；`help-version` 的 GNU 身份检查为预期差异；通用缩写和参数重排缺口另列 |
| 标准差异格式 | 默认及 `--normal`；`-u/-U/--unified`，`-c/-C/--context`；范围、插删替换、分块临界值、零上下文、末尾无 LF、路径引号转义、时间戳与缺失文件时间、`-L/--label` 至两侧 | 仅固定三行的 unified；缺时间戳、标签、部分文件名引号及参考选行 | `basic`、`no-newline-at-eof`、`filename-quoting`、`label-vs-func`；补区间、同分匹配、上下文范围与时区对拍及 patch 回放 |
| 摘要与相同报告 | `-q/--brief`，`-s/--report-identical-files`；同时指定、不同文件类型、路径和二进制措辞 | 未实现 | `brief-vs-stat-zero-kernel-lies`、`binary`、`new-file`；补两选项组合 |
| 编辑脚本 | `-e/--ed`，`-f/--forward-ed`，`-n/--rcs`；正反序、插入位置、点行和无末尾 LF 的格式与退出码 | 未实现 | `no-newline-at-eof`；补三种脚本逐字节对拍，支持回放的格式再核结果 |
| 并排与合并协议 | `-y/--side-by-side`，`-W/--width`，`--left-column`，`--suppress-common-lines`，`--sdiff-merge-assist`；折算显示列、宽度截断、公共行、类型标记 | 未实现 | 补宽字符、合并协议和 `sdiff` 对候选的调用对拍 |
| 函数标题与输出变换 | `-p/--show-c-function`，`-F/--show-function-line`，`-t/--expand-tabs`，`-T/--initial-tab`，`--tabsize`，`--suppress-blank-empty`，`-l/--paginate` | 部分实现 | 制表符与空行前缀见 B15A/B15B；C/POSIX 下的函数标题见 B16；`pr` 不在本批 |
| 合并模板 | `-D/--ifdef`；`--line-format`、`--{old,new,unchanged}-line-format`、`--{old,new,unchanged,changed}-group-format` | B09 支持普通文件对 `-D`；B24A 至 B24E 支持 C/POSIX 下有界行模板、组投影、坐标、条件、数字修饰和 `%c` 字节字面 | 行 `%c` 不接修饰；宏名内 `%` 展开和双 `-` 条件输出未实现 |
| 内容忽略 | `-i/--ignore-case`，`-E/--ignore-tab-expansion`，`-Z/--ignore-trailing-space`，`-b/--ignore-space-change`，`-w/--ignore-all-space`，`-B/--ignore-blank-lines`，`-I/--ignore-matching-lines`，`--strip-trailing-cr`；忽略后状态码、作用于整块的规则、选项交互与 locale | 部分实现 | `-I` 的普通双文件和 C/POSIX 约束见 B10；其它输入、格式和多字节语义仍有缺口 |
| 二进制与原始字节 | 默认二进制侦测、相同/不同/brief 报告，`-a/--text` 强制以行处理 NUL 和控制字节，`--binary` 在有文本模式的平台控制文件 I/O，不等同于选择二进制输出；CRLF/末尾 CR | 拒绝 NUL 与一批 GNU 会比较的控制字节 | `binary`、`brief-vs-stat-zero-kernel-lies`、`strip-trailing-cr`；补 NUL 在探测范围内外、强制文本、Windows 文本/二进制模式 |
| 双操作数与流 | 文件对、单/双 `-`、`/dev/null`、管道/FIFO、特殊文件及伪常规文件，stdin 消耗行为、同一文件身份、空与未终止行；`--` 不取消 `-` 代表 stdin | 只读 stat 有界且内容长度一致的普通文件；`-- -` 按路径处理 | `stdin`、`brief-vs-stat-zero-kernel-lies`、`basic`、`bignum`；补非定位输入与报错、重复 stdin |
| 目录比较与递归 | 目录对和目录/文件两方向、`-r/--recursive`、`-S/--starting-file`、`-N/--new-file`、`-P/--unidirectional-new-file`、`--{no-,}ignore-file-name-case`；子目录及仅一侧条目、类型不匹配、末尾斜杠和目录错误 | 部分实现 | 普通文件与目录比较见 B04/B17/B18/B19/START；目录名折叠见 FOLD-NAMES；非递归缺根未覆盖 |
| 目录选择与排序 | `-x/--exclude`，`-X/--exclude-from`（含读取错误），`--ignore-file-name-case`，`--no-ignore-file-name-case`；重复模式、名称冲突、locale 排序及并列顺序 | 部分实现 | C/POSIX basename 排除与普通命名模式文件见 EXCLUDE、EXCLUDE-FROM；`colliding-file-names`、`strcoll-0-names` 不由这两批解决 |
| 多操作数 | `--from-file`、`--to-file`；固定端为文件或目录，多个操作数的输出顺序、一个比较出错时的继续与聚合行为、无操作数及组合 | 未实现 | 补两方向与混合结果差分，不用普通双文件用例替代 |
| 符号链接 | 默认随链接、`--no-dereference` 比较链值和类型；悬挂链接、环、目标相同/不同的组合；递归交互 | 仅打开最终可读常规文件的链接，未做 GNU 对拍 | `no-dereference`、`excess-slash`；补默认随链接和环 |
| 算法与资源 | `-d/--minimal`，`--horizon-lines`，`-H/--speed-large-files`；`-h` 与 `--inhibit-hunk-merge` 的兼容空操作；组选行、长行、大文件、多重复行、稀疏/密集变更及错误路径 | LCS 决策不同；1 MiB、8192 行、4096 字节路径、4194304 单元及 32 MiB 匹配计费上限比 GNU 更严格的部分全部计缺口 | `large-subopt`、`basic`；补每道旧预算的临界前/等于/越过（含普通文件名和多级路径）、稀疏/重复输入，参考成功而候选拒绝必判失败 |
| 环境与终端 | `--color[=WHEN]`、`--palette`、`---presume-output-tty`；TTY 与重定向、`TERM`/terminfo、locale 环境、`TZ`、`POSIXLY_CORRECT`、构建时 `pr` | B21A 支持默认配色；B21B 支持五键数字调色板和显式终端判定 | PTY、管道和写出失败见 B21A/B21B，原样 `colors` 独立跑整条；`strcoll-0-names`、`help-version` 和 `envvar-check` 的环境边界另列 |
| 状态与错误 | `0` 同、`1` 异、`2` 故障；格式特例、目录和多目标聚合、发生输出后故障、用法/读取/权限/关闭/写出失败、SIGPIPE、诊断输出通道及顺序 | 仅首批 0/1/2，诊断与 GNU 不同，未核输出终态 | `help-version`、`invalid-re`、`binary`、`no-newline-at-eof`；补多对混合状态、短写/满盘/管道断开与权限测试 |

## 最终资格门

(1) 上游 22 个脚本逐项记账：`basic bignum binary brief-vs-stat-zero-kernel-lies cmp colliding-file-names diff3 excess-slash help-version invalid-re function-line-vs-leading-space ignore-matching-lines label-vs-func large-subopt new-file no-dereference no-newline-at-eof stdin strcoll-0-names filename-quoting strip-trailing-cr colors`。`cmp` 和 `diff3` 是独立命令的专用脚本，单列范围外；`help-version` 的 diff 路径保留。余下 20 个脚本都要绑定候选，不能因环境或工具缺失删掉。`large-subopt` 是上游显式 XFAIL；同跑参考和候选，记录两边实际状态，另做补丁回放和该输入的定向对拍，不把继承的 XFAIL 记作兼容通过。Valgrind、locale、TTY 等先决条件未满足时记未验证，另补可运行平台或等价证据，不能记通过。

(2) 从同一归档分别准备参考和测试树，候选臂用预编译 CX 程序占上游构建树 `src/diff` 的位置，保留上游 `Makefile`、夹具和其它程序；记录实际调用的二进制身份，确保脚本内 `PATH` 和显式相对路径都不会落回参考。用上游 `make check TESTS=...` 分片，保留原始退出码和 `PASS/FAIL/SKIP/XFAIL/XPASS`，校验脚本集合和清单相等。外层每片限 85 秒，超时或未覆盖不得判绿。产品本身不执行 GNU diff；参考只出现在验收臂。

(3) 上游没覆盖的矩阵单元以独立差分用例补齐。两臂用相同文件树、输入流、终端类型、权限、时区和 locale；比较 stdout、stderr、退出码及实际副作用。只校准启动名等非输入差别，不能剥掉时间戳、忽略二进制输出或略过退出码。补丁类另用宿主工具逐字节校验回放目标，不用回放替代已确定输出的对拍。最终同一候选须覆盖全矩阵；差异、SKIP、XFAIL 和未跑项均不得用首批自测冲抵。

## 增量 B01：常规双文件的 normal 与 unified

实现无格式选项时默认 normal 及 `--normal`，和 `-u`、`-U NUM`、`--unified`、`--unified=NUM`、`-L/--label`（一或两个标签）；保留 `--` 选项终止。匹配 `LC_ALL=C` 下该合同的 GNU 输出、时间戳与引号、可选/必选参数绑定、错误退出和 stderr。输入仅限两侧常规文件；该分批范围不减少总矩阵，已知预算及其余语义仍是明确缺口。

验收从包仓根执行 `timeout 55s cx ports/diff/tests/check-diff.cx --` 及 `timeout 85s cx ports/diff/tests/gnu-diff.cx -- B01 REF`，`REF` 为固定归档构建的绝对路径。保留首批 22 项行为断言；逐例比较 stdout、stderr、状态，并用 GNU patch 无模糊回放多块补丁。另用 `B01-TZ` 入口单列尚红的 POSIX `TZ` 字符串对拍。上游 `basic`、`no-newline-at-eof`、`filename-quoting` 原脚本状态与 B01 定向对拍分开报告；范围外失败不得计作通过。

重排交付：以包仓 `main` 的 `008bc27ac34aaa488fc7182f7bc9e4e5def1f780` 为基点，B01 可快进到 `9cb7cacdf8285edb84b23fb32543dd7d4d3ef455`。旧候选 `2804e287835f0e5e3931d44deef2bf8be21d17a5` 保留为证据锚。新基点首批 22 通过、B01 定向 37 通过且补丁回放字节相等；`B01-TZ` 原样 1 失败。原始日志在独立工作树 `.work/tmp/b01-rebased-9cb7cac/`；其中证据清单 SHA-256 为 `5a44e3cf2022620e00c0638a94d2038ac6e34abcf03e8b6a59caf2103ff7303f`。

## 增量 B02：常规双文件的 copied context

新增 `-c`、`-C NUM`、`--context[=NUM]`。两侧使用各自的闭区间和行前缀；只有插入或只有删除时，省掉未改的一侧正文但保留该侧范围。复用 unified 的变更分块和路径转义，保留无末尾 LF 标记及既有预算。C/POSIX locale 下使用 GNU 的 `Sat Jan  1 00:00:00 2000` 式时间戳；非 C/POSIX locale 仍是缺口。在 `LC_ALL=en_US.utf8 TZ=UTC` 下对同一纳秒夹具实跑 `-c a b`，固定 GNU 输出 `2000-01-01 00:00:00.123456789 +0000`，候选仍输出上述 C 样式，两臂均退出 1。未改 CX 运行库或 B01-TZ 预期。

验收用固定 GNU 3.8，参考二进制摘要见 [B01](B01.md)，本批预编译候选摘要 `4664be6c22a0e9f93491b83473154b6d810844c0942e516470137e9111667f6a`。`gnu-diff.cx -- B02 REF` 的 22 项对拍全部通过，退出 0；两块 context 补丁用 GNU patch 回放，退出 0，产物与目标逐字节相同。首批回归 22 项、B01 定向 37 项及其 patch 回放均通过，`B01-TZ` 仍退出 1。候选运行同一组上游原样脚本，`basic` 整体通过，`no-newline-at-eof` 和 `filename-quoting` 仍失败；`make check` 总退出 2，不冲抵范围外缺口。

原始证据在独立工作树 `.work/tmp/b02-context-final/`：`context.log`、`b01.log`、`regression.log`、`posix-tz.log`、`upstream.log`、`upstream/`、`locale-*.stdout` 和差分逐例输出。证据清单 `evidence.sha256` 的 SHA-256 为 `eec7e33767801b301a4aba996efd3aef8ec6af9015d650e4c0c41d24ee8a4f9c`。

## 增量 B03：空行渲染与忽略

基点为包仓 `main` 的 `3e790662e8e14c30523a3a905d40bcf67bd032ea`。`--suppress-blank-empty` 只改渲染，`-B/--ignore-blank-lines` 只在匹配完成后标记差异。按固定 GNU 3.8 的 `src/util.c` 的 `print_1_line_nl`、`analyze_hunk` 及 `src/context.c` 的 `find_hunk`：仅 LF 算空行；normal 忽略全空的连续变更，unified 和 copied context 先分块再忽略全空块。下一个全空变更距当前变更严格少于上下文行数才并入，非空变更则允许至多两倍的间距，因此不同块可能共享上下文。只过滤输出，不抹掉两侧行号偏移，也没有为原样用例改选行算法。

固定 GNU 3.8 下 `gnu-diff.cx -- B03 REF` 逐字节对拍 27 项全过，退出 0；无末尾 LF 的补丁经 GNU patch 回放，退出 0，结果与目标字节相等。原样 `no-newline-at-eof` 和 `basic` 通过，`filename-quoting` 仍失败，`make check` 总退出 2。首批回归 22 项、B01 定向 37 项和 B02 定向 22 项全过；B01 和 B02 的补丁回放仍字节相等。没有改原样脚本或范围外失败口径。

原始证据在独立工作树 `.work/tmp/b03-blank-final/`：`regression.log`、`b01.log`、`b02.log`、`b03.log`、`posix-tz.log`、`upstream.log`、`upstream/` 和逐例 stdout/stderr。候选二进制 SHA-256 为 `0961468748376ce2168a2dce755d0613c0b1e23da72e4dcbc79f6bade92fb4a3`；证据清单 `evidence.sha256` 自身摘要为 `4e9e640ea0dfae8c742bf7ead2820da67baa1e76653ad49f841cd41540b22091`。

优先 CX 缺口仍是运行库的 POSIX `TZ` 解析：`B01-TZ` 原样 1 失败，退出 1。修复层为 unisacc `include/time.h`，复现与参考输出见 [B01](B01.md)。本批没有改运行库、预算或非 C/POSIX locale 的标题差异。

## 增量 B04：双目录配对、递归与缺失文件

以 `82456b75cb2b8475705cca94d59c105027637164` 为基点。按 GNU `src/dir.c`、`src/diff.c` 的 C locale 合同对比正常目录对；两个快照按无符号名称字节排序后合并，递归只进入同名目录，常规文件沿用既有输出。`-N` 只将 `ENOENT` 的缺失常规文件一侧合成为内存空输入和 epoch。目录摘要保留原样路径字节，文件差异的命令回显和补丁头使用引用。验收入口 `timeout 55s cx ports/diff/tests/gnu-diff.cx -- B04 REF`，须以非特权用户运行以覆盖读取权限错误。

首批 B04 尚缺单侧整树、目录对文件和描述符相对元数据查询，按后续批次分别记账。默认链接跟随与 `--no-dereference`、非 C locale 排序和其它未实现选项仍是缺口。目录预算仍算兼容差异。端口复用 `sy_openat_read_nofollow` 保护最终分量并避免 FIFO 阻塞，打开后核文件类型、设备和 inode；`sy_dir_names` 枚举已打开目录。不承诺并发修改期间查询与快照原子一致。Windows 无不随链接打开接口；macOS 的此项目录快照未实跑。POSIX `TZ` 缺口仍归 CX 运行库，本批不改。

实测 CX 诊断缺口：创建普通文件 `a` 与 `b` 后运行 `diff -uN a/child b`，两臂均退出 2 且标准输出为空，GNU 3.8 诊断为 `diff: a/child: Not a directory`，CX 为 `diff: a/child: Unknown error`。`std/sys/io.cx` 的 `sy_strerror` 直接转调 unisacc `include/stdio.h` 的 `strerror`，后者未表列 `ENOTDIR`，责任在运行库。定向验收单列状态与文案，不把该项标准错误记为字节相等。

## 增量 B05：摘要与二进制流式比较

普通双文件支持 `-q/--brief`、`-s/--report-identical-files` 及组合，摘要路径或标签按原样写出。GNU 3.8 `src/io.c` 的 `sip` 在按 `st_blksize` 与机器字长度对齐的首块找 NUL；本批 CX `sy_stat_t` 未暴露 `st_blksize`，固定为 4096，绑定本机 `stat -c %o` 的 4096 字节证据。偏移 4095 的 NUL 判为二进制，偏移 4096 的 NUL 和非 NUL 控制字节仍参与文本比较。其它块大小的文件系统仍有探测缺口。

普通 `-q` 和已探测为二进制的输入用固定缓冲分块比较，不从 stat 大小推定相同或不同。`-s` 能分块确认相同；不同且仍需文本比较时才用文本预算与空行语义。`-q -B` 对未探测为二进制的输入不能因字节不同直接报告不同。读到的错误不能当 EOF 或不同；已确认的字节差异不会继续读取剩余数据。

本批不承诺 stdin、特殊文件、`-a`、`--binary`、跨平台文本与二进制 I/O、其它文件系统探测窗口及目录摘要全组合；这不改变最终分母。`ENOTDIR` 和 `B01-TZ` 的 CX 责任层不变。`gnu-diff.cx -- B05 REF` 为普通文件定向逐字节对拍，须和原样 `binary`、`brief-vs-stat-zero-kernel-lies` 的实际状态分开报告。

Linux 上以 unisacc 0.2.14 对固定 GNU 3.8 定向对拍 27 项，包含 1056768 字节的相同与尾异、首块 NUL 边界及 `/proc/self/mem` 的实际 `EIO`。原样 `brief-vs-stat-zero-kernel-lies` 两臂通过，涵盖尺寸为零但可读的 `/proc/cmdline` 和 NUL 分隔的 `/proc/self/cmdline`。原样 `binary` 参考通过，端口失败：脚本使用 stdin `-` 与 `/dev/null`，端口分别报告路径不存在、文件类型不支持；普通二进制文件通过定向对拍不冲抵该失败。

## 增量 B06：标准输入与非定位文本

GNU 3.8 `src/diff.c` 将单个 `-` 绑定到 FD 0，按当前墙钟生成无标签的标准输入补丁头；双 `-` 使用同一输入，不读取。实测双 `-` 即使继承的 FD 0 已关闭也退出 0，单 `-` 返回 2。`src/io.c` 的 `text` 跳过首块 NUL 探测；POSIX 的 `--binary` 不等同于 `-a`。本批限定普通文件、继承的常规文件或 FIFO，以及按 `sy_stat_t.rdev` 与系统空设备元数据认定的空字符设备，不按操作数路径或硬编码设备号判定。仍拒绝其它命名特殊文件、符号链接及目录与标准输入的混合对。

借用 FD 不关闭、不回绕，空设备及标准输入文本只顺序读取；需要文本时仍受既有预算，标准输入其它路径最多消费 16 MiB 后加一字节核 EOF，管道受 3 秒绝对截止。Linux 使用 `sys.poll` 有界等待，经现有 `sys.netnb` 查询原标志；仅在就绪后的单次读期间临时设非阻塞，随后恢复，即使该次读取失败。`dup` 仍共享开放文件描述：其他进程同时改标志或在临时窗口读、进程被强杀以及恢复 syscall 本身失败时，不能保证状态隔离；恢复失败报告退出 2。没有把这些差异和 GNU 无同等截止的行为记为兼容。其它平台继承管道能力和文本/二进制模式未验。

`gnu-diff.cx -- B06 REF` 用共用打开描述符核剩余字节，核对成功和失败后的管道标志，并分别比较真实读错、EOF、预算和截止。`stdin` 与 `binary` 的原样脚本单列；通过不抵销命名 FIFO、其它设备、跨平台和预算缺口。

Linux 用 unisacc 0.2.14 对固定 GNU 3.8，B06 逐字节对拍 24 项通过，另有 4 项端口拒绝金样通过。双 `-` 在常规文件和管道的共用描述符夹具均保留下一字节；单 `-` 在非零偏移只读剩余内容。原样 `stdin`、`binary`、`basic`、`no-newline-at-eof`、`filename-quoting`、`brief-vs-stat-zero-kernel-lies` 两臂均通过。

## 增量 B07：C/POSIX 空白等价

按固定 GNU 3.8 `src/diff.c` 的优先级解析 `-w/-b/-Z/-E` 和长别名，依据 `src/io.c` 的首轮列与 `src/util.c` 的行比较、空行判断。`-E` 默认停靠间隔为 8，CR 与退格在首轮显示列和比较列上的差异按固定参考保留。`-EZ` 的行内 TAB 与等宽空格仍不等价；`-Z/-b/-w` 可令只缺最后 LF 的行相等。`-B` 仅在叠加 `-Z/-b/-w` 时把纯空白内容算作空行。不包含 `-I`、`-i`、`--strip-trailing-cr`、`--tabsize`、其它 locale 或组选行算法迁移。

比较只用原始行上的游标，不分配规范化副本，原始内容供 normal、unified 和 copied context 输出。`-q` 不能用裸字节推出文本不同；二进制仍按字节。矩阵空白比较按两侧原始字节长度计费，预算拒绝仍是兼容缺口。定向入口 `gnu-diff.cx -- B07 REF` 对拍原始输出；补丁回放逐字节核对保留旧侧被忽略空白、应用有效变更后的结果，而不是要求补丁复制未报告的差异。

Linux 上用 unisacc 0.2.14 与固定 GNU 3.8 逐字节对拍 50 项通过。另验空白模式在矩阵预算耗尽时无标准输出、退出 2；GNU patch 2.7.6 以零模糊回放 `-wu`，结果和预期逐字节相等。原样 `basic`、`no-newline-at-eof`、`filename-quoting`、`binary`、`brief-vs-stat-zero-kernel-lies`、`stdin` 两臂均通过；仍不改变上游全矩阵分母。

## 增量 B08：C/POSIX 大小写与行尾 CR

`-i/--ignore-case` 依 GNU 3.8 `src/io.c` 与 `src/util.c` 的 C/POSIX 规则比较 ASCII 大小写，组合时先遵循既有空白规则，不折叠输出。`--strip-trailing-cr` 依 `prepare_text` 在文本缓冲中删除每个紧邻原始 LF 的一个 CR，发生在二进制探测之后。转换后的内容既用于匹配，也用于 normal、unified 和 copied context，未紧靠 LF 的 CR 保留。`-q/-s` 继承文本判定；默认二进制仍按原始字节比较，`-a` 才令首块含 NUL 的输入走文本处理。

`gnu-diff.cx -- B08 REF` 对拍比较、诊断和渲染，补丁以 LF 旧文件回放，结果保留被忽略的旧侧大小写并使用转换后的新行。没有新增预算豁免，也没有实现其它 locale、`-I` 或 `-D`。上游 `strip-trailing-cr` 含 `-D` 项并要求 Valgrind；定向对拍不能替代该脚本的原样结果。

Linux 用 unisacc 0.2.14、固定 GNU Diffutils 3.8 对拍 42 项全部通过；另跑 `LC_ALL=POSIX` 的 `-qsi --strip-trailing-cr`，两臂退出 0 且标准输出一致。GNU patch 2.7.6 零模糊回放字节相等。六个既有原样脚本两臂通过；`strip-trailing-cr` 原样两臂因缺少 Valgrind 跳过，退出 77；`ignore-matching-lines` 参考通过、候选失败。另实跑 `-aDfoo --strip-trailing-cr`，参考退出 1、候选拒绝并退出 2；`en_US.utf8` 下 copied context 标题时间格式仍不一致。跳过和范围外失败均不计兼容通过。

## 增量 B09：条件合并

`-D NAME/--ifdef=NAME` 沿用 GNU 3.8 `src/ifdef.c` 的连续编辑块：插入用 `#ifdef`，删除用 `#ifndef`，替换从 `#ifndef` 开始并用 `#else` 分隔。未改和被忽略的块写旧侧；未终结的文本行追加 LF，不写普通差异格式的无换行标记。`-q` 保留摘要路径，`-s` 对相同文本在内容后追加摘要；默认二进制路径不输出合并内容。`-a` 和 `--strip-trailing-cr` 沿用已有文本转换，不额外解释输入。

`gnu-diff.cx -- B09 REF` 核对 stdout、stderr 与状态，再用宿主 `cpp` 在宏禁用及启用时分别重建旧、新两侧并逐字节比对无忽略且完整 LF 的夹具。独立对拍原样 `strip-trailing-cr` 的四种格式与夹具，但不替代原样脚本对 Valgrind 的要求。现有预算不变；宏名内 `%` 展开、双 `-` 条件输出和目录/文件混合对仍未实现。

Linux 上用 unisacc 0.2.14 与固定 GNU 3.8 定向对拍 48 项通过；GNU cpp 11.4.0 两次退出 0，分别重建与旧、新输入逐字节相等的结果。另实跑文本匹配预算拒绝，候选退出 2 且标准输出为空。原样 `strip-trailing-cr` 两臂因缺少 Valgrind 退出 77，四种格式的独立对拍通过不计入原样通过数。六个既有原样脚本仍通过，`ignore-matching-lines` 仍仅参考通过。`diff -DFEATURE - -` 输入 `input` 加 LF 时，参考复制输入并退出 0，候选拒绝并退出 2；不计兼容通过。

## 增量 B11：C/POSIX 并排输出

`-y/--side-by-side` 输出共同、替换与单侧行。`-W NUM`、`-WNUM`、`--width=NUM` 和 `--width NUM` 接受 1 至 4096 列，默认 130；重复同宽允许，不同宽报错。上限是端口预算，不是 GNU 的上限。宽度 1 仍输出差异标记。按 C/POSIX 规则以八列为 TAB 停靠点，保留 CR 并重置所在半栏；可打印 ASCII 占一列，高位字节不计列。只有一侧有末尾 LF 时以 `/` 或 `\` 标记；两侧均没有时不补 LF。

`-q` 优先使用摘要，`-s` 在相同文本的双栏之后追加报告；默认二进制仍由首块判定并只报摘要，`-a` 才强制文本。与 normal、unified、copied context 和条件合并选项冲突。复用现有文本比较预算。其它 locale 的高位文本不走错误的等宽截断，显式退出 2；未实现 UTF-8 显示宽度或输出 TAB 格式选项。

验收入口 `gnu-diff.cx -- B11 REF`，以固定 GNU 3.8 比较 C/POSIX 下的原始 stdout、stderr 和退出码；端口宽度上限与非 C/POSIX 高位拒绝另验，不计入 GNU 字节兼容。既有 `B01-TZ`、ENOTDIR 文案和原样脚本结果单列。

## 增量 B12：并排输出的共同行控制

`--left-column` 和 `--suppress-common-lines` 不隐含 `-y`，对非并排格式无影响。在并排输出中，前者以 `(` 标记每条左侧共同原文，后者抑制共同段；同时给出时抑制优先，不受顺序影响。仅被 `-B` 忽略的差异按共同段处理，含非空变化的连续编辑段仍按变化输出。空白等价保留左侧原字节，不改变退出状态。

左栏保持目录内同名文件的引导行，包括空文件；抑制模式仅在首个有效变化前输出引导行。`-s` 仍逐文件报告相同，`-q` 和默认二进制保持原摘要，不影响 `Only in`。兼容范围仍是 B11 的 C/POSIX 与原宽度预算。验收入口 `gnu-diff.cx -- B12 REF`，逐字节对拍 stdout、stderr 与退出码。

## 增量 B13：ed 与 forward-ed 编辑脚本

`-e/--ed` 按原文件坐标逆序写命令，范围以逗号分隔；`-f/--forward-ed` 正序写命令，命令字在地址前，范围以空格分隔。两者不与其他输出格式混用。单点负载行在 `-e` 中转义；`-f` 保留原始内容，不能保证可被 ed 解析。首块判为二进制仍使用摘要。

ed 和 forward-ed 用逻辑 LF 比较不完整的末行，仍逐侧报告缺 LF 并退出 2，不抹掉已输出的脚本。若只差 LF，不输出变更脚本。同一常规文件短路，包括硬链；相同内容但不同文件不会跳过缺 LF 诊断。`-q` 的字节摘要与 `-qB` 的文本判定分开。

验收入口 `gnu-diff.cx -- B13 REF`，固定 GNU 3.8，覆盖 C/POSIX 下普通文件的 stdout、stderr 与退出码。无 ed 或 red 的环境只做字节对拍，不计回放；不把 forward-ed 当可执行脚本。

## 增量 B14：RCS 计数脚本

`-n/--rcs` 按原文件行号正序输出 `d起始行 行数` 和 `a前驱行 行数`。替换先删，插入地址仍为原删除区间的末行。插入负载按原字节输出，不加终止点，不转义字面点，也不补末尾 LF。只差末尾 LF 仍是变化，退出 1、不报缺 LF 诊断。`-B` 只忽略全空编辑段，`-q`、`-s` 和二进制摘要保持原行为；`-a` 才把 NUL 当文本字节。与其他输出格式冲突。

验收入口 `gnu-diff.cx -- B14 REF`，使用固定 GNU 3.8 对拍 C/POSIX 普通文件的 stdout、stderr 和退出码。未做 RCS 回放。

## 增量 B15A：初始制表符

`-T/--initial-tab` 仅改行前缀。普通和上下文格式用 TAB 替换标记后的空格；统一格式的共同行用 TAB 作前缀，增删行在标记后追加 TAB。`--suppress-blank-empty` 仍抑制空行前缀中的空白，正文、比较和缺末尾 LF 标记不变。并排、脚本、条件合并和摘要不受影响。`-t/--expand-tabs` 与 `--tabsize` 不在本批。

验收入口 `gnu-diff.cx -- B15A REF`，对拍固定 GNU 3.8，并回放 `-cT` 补丁。现有普通补丁回放保持不变；GNU patch 2.7.6 不能回放取证中的 GNU `-uT` 补丁，需要可回放的统一补丁时不加 `-T`。

## 增量 B15B：展开制表符与制表宽度

`-t/--expand-tabs` 展开 normal、context、unified、并排、脚本与条件合并的正文 TAB，不改变比较。`--tabsize=NUM` 默认 8，同时决定展开、并排布局和 `-E` 比较，不隐含 `-t`。`-T` 的前缀 TAB 不展开；并排下 `-T` 仍无作用。本批保证 C/POSIX 字节列，不新增非 C 字符宽度支持。

本地限额不同于 GNU：制表宽度接受 1 到 4096；使用 `-t` 或显式 `--tabsize` 时，单次命令最多生成 8 MiB 空格，包括并排填充，不计输入原字节或 `-E` 比较。恰满允许；超限退出 2 并报告 `expanded-tab output budget exceeded`，保留此前输出，不部分写入超额的那一次空格请求。未使用这两个选项的并排行为不变。验收入口 `gnu-diff.cx -- B15B REF`。

## 增量 B16：补丁块的函数标题

`-p/--show-c-function` 增加默认 C 函数模式，且仅在未指定格式时改用上下文格式。`-F/--show-function-line=RE` 不改变默认格式。模式按选项顺序逐条校验，再用 BRE 的 `\|` 联合；`--help` 不处理它后面的选项，也不执行联合编译。每个补丁块使用旧文件中严格早于块首行的最近匹配，去前导空白后取最多 40 字节，再去尾空白。`-L` 只改文件标签，不改标题；标题不改变行匹配、正文或正常差异状态。

匹配范围为 C/POSIX 字节 BRE 的现有库子集，不承诺非 C 的字符类、GNU 支持但库拒绝的合法模式或全部诊断措辞。两种引擎按已执行工作扣费，整个命令（含多文件）共享 8388608 工作单位。Pike 每行最多 4194304 单位；反向引用保持 512 个状态，以及每行 `min(65536, 2048 + 64*(字节长度+1))` 单位。未用额度留给后续标题。超过记录或工作限制退出 2，不当作未匹配；已写补丁块不会撤回。这些限制仍比 GNU 严格。验收入口 `gnu-diff.cx -- B16 REF`，另跑原样 `function-line-vs-leading-space` 和 `label-vs-func`。

## 增量 B17：单向缺失文件

`-P/--unidirectional-new-file` 只把旧侧真实缺失的普通输入按空处理；新侧缺失仍报错。与 `-N` 混用时任意次序都按 `-N` 处理。两侧都缺、ENOTDIR、EACCES 或关闭的标准输入仍是错误，不当空文件。在两个现存目录及其共同递归子目录中，新侧独有普通文件按新增比较（为空则静默），旧侧独有项仍报 `Only in`。

不合成单侧整棵目录，不新增文件与目录混合操作数支持，不跟随链接，也不模拟 GNU 的 mode 000 空备份或额外 EBADF 缺件判定。旧运行库的 B01-TZ 与 ENOTDIR 文案差异不在本批修复。验收入口 `gnu-diff.cx -- B17 REF`，另跑 GNU 3.8 原样 `new-file`。

## 增量 B18：顶层目录对普通文件

目录端以对侧文件的 basename 查找成员，保留旧侧和新侧顺序。映射后的名称用于诊断和输出，`-L` 只替换对应侧显示名。两个普通文件的比较不打印嵌套引导；成员为目录时报类型差异，不递归。找不到成员时退出 2，`-N/-P` 不把它当空文件。目录不能与 stdin 比较；关闭 stdin 保留原 EBADF 诊断。

只接受可打开且可搜索的目录。GNU 可读取仅有搜索权限的目录中的成员，本端口在这种目录上退出 2，不回退到拼接路径。链接、单侧整树和旧 ENOTDIR 文案缺口不在本批处理。验收入口 `gnu-diff.cx -- B18 REF`。

## 增量 B19：缺失一侧的目录递归

`-rN` 可将任一侧确实缺失的根或子目录视为空树；`-rP` 仅允许左侧缺失。右根缺失仍报错，两个现存根内右侧缺支仍报 `Only in`。一起指定 `-N` 和 `-P` 时顺序不影响 `-N` 的双向行为。允许的空目录链不输出；生成的补丁在缺失文件侧使用 Unix 纪元。

非递归缺根、链接和搜索权限行为不变。ENOTDIR 或 EACCES 不视为缺失。现有路径、目录深度、快照及整树条目预算不变。目录项权限拒绝的后续分流见 B23。验收入口 `gnu-diff.cx -- B19 REF`。

## 增量 B20：端口帮助和开发版身份

`-v/--version` 输出 `diff (cx-pkgs) development`。GNU Diffutils 3.8 仅为兼容对照，不是端口发行号。`--help` 和版本选项在解析到它们时结束；已经遇到的选项错误优先，后续选项和操作数不再校验。位于 `--` 后或被前一个选项用作参数的词不触发信息输出。帮助和版本的写失败均退出 2。

原样 GNU `help-version` 继续记红：它要求 GNU 的发行版本和报错地址，端口不冒用两者。通用长选项缩写、`-h` 和 `POSIXLY_CORRECT` 下的参数重排不变。验收入口 `gnu-diff.cx -- B20 REF`。

## 增量 B21A：终端判定与默认颜色

省略 `--color` 时无色；裸 `--color` 等于 `auto`，仅 stdout 是终端且 `TERM` 不为 `dumb` 时启用。`always` 强制，`never` 关闭；末次合法选项生效，遇非法值立即退出 2。

normal、unified、context 的标题、范围和正文采用默认配色及逐行复位；目录引导和缺末尾换行的诊断不着色。并排、脚本和摘要继续无色。保持原写失败与 SIGPIPE 行为。验收入口 `gnu-diff.cx -- B21A REF`。

## 增量 B10：普通双文件的忽略匹配行

在 C/POSIX locale，`-I RE/--ignore-matching-lines=RE` 支持两个现存普通文件的 normal、unified、context、并排、纯 `-D`、brief 和判同输出。每条模式按选项顺序校验；正常解析结束后先联合函数标题，再联合 `-I`，最后检查操作数。两个列表独立。全未提供与提供空模式不同。受有界 BRE 库限制，不承诺全部 GNU 语法和诊断。

匹配不改变对行的比较。一个连续差异块只有在每条改动行都匹配联合 BRE 或满足 `-B` 的空行判定时才可忽略。正则读取 CR 转换后的原始行，不含末 LF，不按 `-i` 或空白比较选项改写。默认二进制报告不做文本匹配；`-a` 保留 NUL。预分类一次，保留近邻并块所需的忽略标记。

预分类在写出前执行，整次命令共享 8388608 个工作单位，单记录和反向引用状态仍受库限制。匹配超限退出 2，stdout 为空；不是渲染或写入失败时的原子性保证。拒绝活动函数标题联用、并排或纯 `-D` 与 `-F/-p` 联用、`-I` 与自定义行或组模板联用、目录与非普通文件、其它输出格式及非 C/POSIX locale；不提供目录暂存。验收入口 `gnu-diff.cx -- B10 REF`，另跑 GNU 3.8 原样 `invalid-re` 和 `ignore-matching-lines`。

并排把忽略段并入共同跨度：默认保留左右两侧原字节，左栏仅保留旧侧，抑制共同优先。仍用既有双栏标记、缺末 LF 和摘要合同。重复空行等候选选行可能与 GNU 不同，`-y -I` 不改变匹配规则或修复这类既有差异。

纯 `-D` 把忽略段并入共同跨度，只写旧侧。被忽略的插入省略，删除无条件保留；显著段仍完整写入原宏分支。启用宏不保证重建原新文件，缺末 LF 仍按条件输出既有规则补齐。旧选行差异不变。

## 增量 B21B：数字调色板与显式终端判定

`--palette=VALUE` 或 `--palette VALUE` 不启色。表由冒号分隔，支持 `rs`、`hd`、`ad`、`de`、`ln`，值只接受 ASCII 数字和分号，允许空值与空字段。整表最多 192 字节，每值最多 32 字节，最多 16 个非空赋值，重复赋值也计数。这些是本地上限，不是 GNU 上限。末次表取代之前整表，同表末键胜，未赋值角色仍用默认色。值原样置入 SGR，`rs` 也用于换行、缺末 LF 诊断和统一格式标题之前的复位。

仅启色且需要输出 normal、unified 或 context 正文时解析；无效表每个需要正文的文件告警一次，整表回退无色，不改变比较状态。显式 `---presume-output-tty` 仅覆盖 stdout 终端判定，不强制启色、不覆盖 `TERM=dumb`、不改变信号处理。非数字值、转义、自定义 SGR 包装、后缀表、并排单侧着色、其他格式的调色板告警、终端中断复位仍不支持。验收入口 `gnu-diff.cx -- B21B REF`，另跑不修改的 GNU 3.8 `tests/colors`，包括真实 FIFO 关闭后退出 141。

## 增量 B23：局部目录权限错误后继续

已打开的父目录中，相对查询或打开遇到 `EACCES` 时，按左、右顺序诊断，跳过该项而继续后续兄弟。递归子目录若因权限不能打开或枚举，跳过整个子目录，父帧继续；任何局部错误均使最终退出 2。顶层失败、写失败、预算和其他未分类错误仍停止；之前出现的局部错误不会吞掉后来的硬停止。已经写出的内容保留。

仍以相对 no-follow 查询和打开后身份复核为准；不把 EACCES 转成 `-N/-P` 缺失侧。只在一侧的名字仍先查元数据，不复制 GNU 直接报 `Only in` 的绕过。没有改变链接、读错、ENOTDIR 或现有预算。验收入口 `gnu-diff.cx -- B23 REF`，使用非特权用户。

## 增量 START：目录比较的根层起点

`-S NAME` 或 `--starting-file=NAME` 只在目录比较的根层跳过小于 `NAME` 的条目。默认按 C/POSIX 无符号字节序；开启目录名折叠时按折叠键比较，等于起点的整组保留，不按原拼写拆组。`NAME` 可不存在，空串不筛选；重复仅原字节相同才允许，异值退出 2。递归子层、直接文件及顶层目录对文件不应用起点。

先验证并枚举根目录，完整快照和整树条目预算不变；已枚举的合并条目先计费再筛选。跳过项不找精确伙伴，也不作相对查询或打开；保留项沿用拒链、身份复核和局部权限处理。`-rP` 的右根缺失仍报错。验收入口 `gnu-diff.cx -- START REF`，使用非特权用户。

## 增量 EXCLUDE：目录名称排除

`-x PAT` 和 `--exclude=PAT` 可重复，按每层单个名称匹配；匹配目录则不进入整支。顶层文件和未启用名称折叠的目录对文件不应用有效模式。完整快照与根 FD 核验不变；原字节配对时每个合并名先扣目录预算，再应用根层 `-S` 和 `-x`，最后才查询保留项。折叠配对见 FOLD-EXCLUDE 和 FOLD-MIXED。`-N/-P` 缺失语义不变。

只支持有效的 `LC_CTYPE`、`LC_COLLATE` 为 C/POSIX；未知命名类和超限模式退出 2，既有帮助/版本早停不受影响。最多 16 条、每条 256 字节、累计 2048 字节；预扫、编译和整条命令的匹配共享 16777216 工作单位。耗尽时退出 2，不查询当前或后续名称的元数据，保留已经写出的输出，不保证原子性。不支持其他 locale 及 GNU 未知命名类顺序行为。验收入口 `gnu-diff.cx -- EXCLUDE REF`，需使用非特权用户。

## 增量 EXCLUDE-FROM：普通命名模式文件

`-X FILE` 与 `--exclude-from=FILE` 按选项顺序立即读取文件；打开、读取、关闭及来源限额错误退出 2，不被后续帮助或版本掩盖。先遇信息选项则不访问后续来源。LF 分行，允许末行未终止，只去尾部 C/POSIX 空白并跳过空行；读到 NUL 的文本错误在信息选项早停之后检查。

只接受普通命名文件（包括 `./-`），拒绝标准输入 `-`、最终分量链接及特殊文件。POSIX 使用非阻塞、不跟随最终链接的打开方式，核所读描述符的类型及身份；不限制中间路径分量，不保证普通文件系统读取时限或原子性。Windows 在打开前拒绝该选项。来源最多 8 次，重复和空文件也计；全命令最多读取 4096 原始字节，另探一个字节判超限。文件模式与 `-x` 共用原有模式及工作限额，文件读取和分行也扣同一工作额。验收入口 `gnu-diff.cx -- EXCLUDE-FROM REF`，需使用非特权用户。

## 增量 B24A：自定义行模板

`--line-format` 设置三类行的模板，`--old-line-format`、`--new-line-format`、`--unchanged-line-format` 分别设置一类；同槽允许重复同值，异值退出 2。未设槽为 `%l` 加 LF。`%l` 不含末尾 LF，`%L` 保留原行，`%dn` 为原侧一基行号，`%%` 为字面百分号，`%c` 接单引号内的单字节或一至三位八进制转义。空模板只抑制输出，不改变比较状态。支持与 `-D` 联用；仅用 `-D` 的行为和额度不变。当前不支持其他模板语法或自定义时 `-D` 宏中的百分号，不把其当作字面解释。

每模板最多 1024 原字节，每命令累计 4096（相同参数重复亦计），最多执行 1048576 次输出指令并写出 8388608 字节，包含原文重放、制表展开和联用 `-D` 的指令。超限退出 2，不写超限指令，已经写出的前序不回滚；不承诺输出原子。验收入口 `gnu-diff.cx -- B24A REF`。这些额度是本地限制，不是 GNU 的输出行为。

## 增量 B24B：组投影和坐标

旧、新、共同和替换组各有一个模板槽。同槽同值可重复，异值立即退出 2；显式空值也是设置。共同缺省为 `%=`，旧、新组优先继承显式替换组，否则分别为 `%<`、`%>`；未设替换组时先拼旧、新的原格式再解释。`%<`、`%=` 在旧侧应用旧、共同行模板，`%>` 在新侧应用新行模板。裸 `%de`、`%df`、`%dl`、`%dm`、`%dn` 分别输出旧侧前一、首、末、后一行号及行数；末字母大写取新侧。空侧仍有坐标。与 `-D` 联用时，组槽必须与 `-D` 所设原串相同；只用 `-D` 的合同不变。

组与行公用 B24A 的模板长度、累计原字节、执行指令、制表展开和实际输出额度。每次组投影及每条子指令分别计费；超限不发失败指令，也不继续后续父组指令，已写前序保留。真实写错误可能留下部分指令。验收入口 `gnu-diff.cx -- B24B REF`。

## 增量 B24C：组条件

`%(A=B?T:E)` 比较裸组坐标或没有符号的十进制常量（最大 9223372036854775807）。两分支可空，可嵌套至 16 层，未选分支也须通过编译。条件头不合法或常量溢出时只将首个 `%` 当作字面，继续解释后续格式；合法头缺 `:` 或 `)` 则在输出前拒绝，不采用 GNU 的隐式到末尾行为。不引入分隔符逃逸。

条件计一次指令访问；结构跳转和未选分支不计费、不投影、不写。选中分支与其余模板共用原有模板、指令、字节和制表展开额度，失败后不执行后续指令。验收入口 `gnu-diff.cx -- B24C REF`。

## 增量 B24D：模板数字修饰

行号和组坐标支持 `d/o/x/X`、宽度、精度与 `-`、`0`、撇号标志。左对齐和显式精度优先于宽度补零；零值在精度 0 时不输出数字，但仍按宽度补空格。C/POSIX 下撇号不产生分组符。组坏转换仍只回退首个 `%`，行格式的旧拒绝合同不变。

完整合法的数字转换宽度和精度各限 4096，包含未选分支，超过在输出前拒绝。这是本地限制。每条数字指令先扣全部实际输出字节，数字填充不占制表展开额度；预算不足不写该指令。验收入口 `gnu-diff.cx -- B24D REF`。

## 增量 B24E：组字节字面

组 `%c` 与裸行 `%c` 共用字节文法：一原字节（单引号和反斜杠除外），或反斜杠加一至三位八进制，取低八位；例如 `\47` 表示单引号，`\134` 表示反斜杠。合法组宽度、精度和标志只作语法识别，不影响单字节输出，也不受数值转换的 4096 上限。行仍拒绝带修饰或畸形的 `%c`。

合法组 `%c` 内的分隔符不终止条件分支；畸形组 `%c` 仅回退首个 `%`，后续照常解释。选中指令写前扣一次工作和一个输出字节（包括 NUL），不扣制表额度；未选分支不执行。验收入口 `gnu-diff.cx -- B24E REF`。

## 增量 FOLD-NAMES：目录名大小写折叠

`--ignore-file-name-case` 和 `--no-ignore-file-name-case` 末次生效，与正文的 `-i` 独立。C/POSIX 下递归目录比较折叠 ASCII 名，包括下述递归缺根；对两个现存普通文件不作用。同键原字节排序，遇同键异拼写优先当前可用的原名精确伙伴，否则配对两侧当前条目。不把拼写替换成折叠后的名字，显示、相对查询、相对打开和身份核验分别使用各侧原名。

启用时仍限 C/POSIX；末次关闭恢复原字节配对。`-S` 组合按 START 的根层规则处理，不放宽快照、遍历预算、拒链和局部权限错误继续规则。验收入口 `gnu-diff.cx -- FOLD-NAMES REF`，另跑固定 GNU 原样 `colliding-file-names`。

## 增量 FOLD-EXCLUDE：目录名折叠与排除

每个 `-x/-X` 按遇到该选项时的开关选择原字节或 ASCII 折叠模式，`-X` 的每行继承该来源的状态；末次切换只改变配对，不追溯既有模式。折叠模式的普通字面和区间端点折叠，命名类、单字节排序和等价元素仍按原字节。特殊范围端点、多字节排序或等价元素、未知类明确拒绝。原来源文件、信息早停及纯字面末反斜杠规则不变。

折叠配对先对每个完整的原同键组按两侧条目数的较大者扣目录额度，再按根阈值裁剪。阈值前不运行模式，这是与 GNU 的计费和处理顺序差异。其余组先按两侧原 basename 过滤，再在保留项中选择精确伙伴；仅字节完全相同的名字共用匹配结果。匹配、读取和编译共用原命令级工作额度。一组在筛选阶段耗尽即停止，不查询该组或后续名称，前序输出不撤回。完整快照、真实相对 FD、身份核验、拒链和缺失权限合同不变。验收入口 `gnu-diff.cx -- FOLD-EXCLUDE REF`，另由 FOLD-NAMES 和 START 覆盖快照与整树边界。

## 增量 FOLD-ROOT：活折叠的递归缺根

一边是现存目录且另一根查得 ENOENT 时，`-rN` 可将任一侧视为空树，`-rP` 只允许左侧缺失。两根皆缺、非递归缺根、目录与普通输入组合和其他根错误仍拒绝；不可打开的现存目录不当作空树。旧运行库的 ENOTDIR 文案差异不变。

沿用原递归预算、折叠排序和原字节组内顺序。`-S` 只裁根，每个 `-x/-X` 保留遇到选项时的方言；虚拟侧沿用存在侧的原名生成路径和纪元补丁标题，不查询或打开缺根下的路径。现存侧仍用实际父 FD 相对查询和打开。验收入口 `gnu-diff.cx -- FOLD-ROOT REF`；START 另验快照及整树预算。

## 增量 FOLD-FILES：普通文件与命名缺侧

活跃的 `--ignore-file-name-case` 在 C/POSIX 下不改变两个现存普通文件的比较；按原操作数查找和输出，不枚举父目录，不改变正文的 `-i`。`-S/-x/-X` 仍按既有规则解析、读源和校验，但不筛选普通文件操作数。

一侧命名路径仅在原查找返回 ENOENT 且 `-N/-P` 允许该侧时视为空普通文件，另一侧须为现存普通文件。保留原拼写和缺侧纪元标题，不枚举目录或查替代拼写；`--label` 仍覆盖对应标题。禁侧、两侧皆缺和其他错误沿用原诊断，标准输入和链接仍拒绝。目录加文件的缺成员不适用本规则。验收入口 `gnu-diff.cx -- FOLD-FILES REF`。

## 增量 FOLD-MIXED：现存目录与普通文件

C/POSIX 下，活折叠从已复核的目录 FD 读取完整快照，最多 4096 名、65536 字节（含 NUL），保留枚举原序。异键不运行模式；同键按各来源冻结的方言筛选，保留的精确 basename 优先，否则选首个保留的折叠同键。`-S` 不参与；`-N/-P` 不补映射成员。

仅在成功枚举并筛选但无保留候选时，才在同一 FD 上按原 basename 相对查询。枚举、权限、工作限及选中项查询或打开失败不回退、不重选。成员沿原来的相对 no-follow 与身份复核；不按类型选号，目录只报类型差异，链接仍拒绝。GNU 的搜索权限路径回退、默认跟链和无界枚举不纳入。验收入口 `gnu-diff.cx -- FOLD-MIXED REF`。
