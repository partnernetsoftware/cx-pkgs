# cx-pkgs

[English](README.md) | 中文

`partnernetsoftware/cx-pkgs` 是面向 `.cx` 生态的**扩展应用库包注册表与源码托管仓**（与编译器主仓 [`cx`](https://github.com/partnernetsoftware/cx) 解耦，独立版本演进）。

## 编写 cx 代码（agent 从这里开始）

[`docs/AGENT-GUIDE.md`](docs/AGENT-GUIDE.md) 是给 agent 的语言、工具链与 std 指南（英文）；[`skills/write-cx/SKILL.md`](skills/write-cx/SKILL.md) 是简短流程，示例由 CI 以 `cx test skills/write-cx/examples` 运行。

## 最低编译器版本

本仓库需要 **cx 0.5.161 或更新**。更旧的编译器无法构建当前 main（各包里最后一个 `#include` 已移除）。用 `cx --version` 检查。

## 分层定位

- **L0 核心库包**（本仓 `std/`）：作为 `cx.com` 的标准库（`sys.*`、`text.*`、`mem.*`），由 cx 的 `std.lock.tsv` 钉版本。
- **L1 官方标准扩展包**（本仓 `pkgs/`，领域无关通用件）：
  - `http.*`：`httperr` / `httpurl` / `httpsse` / `x509chain` / `tlsconn` / `httpc` / `https` / `pageclass`
  - `net.*`：`ws`（RFC 6455 WebSocket）
  - `sec.*`：`redact`（日志/URL/凭据脱敏）
  - `workspace.*`：`cxrootwalk`（向上探测 `cxroot.tsv`）
  - `fmt.*`：`numfmt`（数值/紧凑单位格式化）
  - `proc.*`：`psparse` / `sysprofile`（进程与系统负载/内存输出解析）
  - `log.*`：`errormon`（严重度分类、告警映射与 JSONL 错误日志）
- **L2 社区 / 行业扩展包**（后续开放）：垂直领域扩展，统一登记于 `index.tsv`。

## API 参考

`std/` 与 `pkgs/` 的 API 参考发布在 openc99.com/docs，全部由源码生成：函数定义正上方的注释块就是它的文档，首句为摘要。
本地运行 `cx tools/gen-api-docs.cx -- --write` 写入 `docs/api/`（每个包一页 Markdown，另有搜索索引 `docs/api/index.tsv`）。
`docs/api/` 不入库，PR 不会在它上面冲突；CI 每次都会跑一遍生成器。

## 事实表与校验

- 唯一包索引：`index.tsv`（`pkg / ver / tier / min_core / sha256 / path / deps / desc`）。
- 一键全量校验入口：
  ```bash
  cx tools/run-checks.cx --
  ```

## 工具移植（`ports/`）与新增库包（`pkgs/`）

`ports/` 收录成熟工具的 `.cx` 重写，逐项说明兼容范围并提供离线检查。
`apps/` 留给原创应用。

| 条目 | 说明 | 无管道验证命令 |
|---|---|---|
| `ports/grep` | 基于 `pkgs/regex` 的行匹配工具（`-F -r -n -i -l -c`，跳过二进制） | `cx ports/grep/tests/check-grep.cx --` |
| `ports/rg` | 基于 `pkgs/regex` + `pkgs/ignore` 的递归搜索工具（`.gitignore`、`-g`、`--hidden`、`-u/-uu`） | `cx ports/rg/tests/check-rg.cx --` |
| `ports/fd` | 基于 `pkgs/ignore` + `pkgs/regex` + `pkgs/fsxplus` 的文件查找工具（`-g -i -t -e -d`） | `cx ports/fd/tests/check-fd.cx --` |
| `ports/jq-lite` | 基于 `pkgs/json` 的轻量 JSON 查询工具（`.`、`.a.b[0]`、`.[]`、`keys`、`length`、`-r -c`） | `cx ports/jq-lite/tests/check-jq-lite.cx --` |
| `ports/curl` | 基于 `http.httpc` 的直连 HTTP/1.1 GET，可选择跟随重定向 | `cx ports/curl/tests/check-curl.cx --` |
| `pkgs/regex` | 线性时间 Pike VM 正则引擎（`O(M*N)`、捕获组、`RX_ICASE`、`RX_MULTILINE`；供 awk 使用的 POSIX ERE 与最左最长匹配；供 sed 使用的 BRE 区间、子匹配与反向引用区间；分支字面量集合；判定记录是否匹配、哪一行匹配的惰性 DFA） | `cx pkgs/regex/check-regex.cx --`、`cx pkgs/regex/check-regex-ere.cx --`、`cx pkgs/regex/check-regex-spans.cx --`、`cx pkgs/regex/check-regex-dfa.cx --` |
| `pkgs/ignore` | 可复用 `.gitignore` 规则加载与匹配库（根/嵌套、`!` 取反、`dir/`） | `cx pkgs/ignore/check-ignore.cx --` |
| `pkgs/fsxplus` | 有界 `stat` 包装（`size`/`mtime`/`mode`/`kind`）与 `max_depth` 剪枝遍历 | `cx pkgs/fsxplus/check-fsxplus.cx --` |
| `pkgs/json` | 有界 JSON 解析与序列化库（深度/节点上限、偏移报错、大数、`\uXXXX`） | `cx pkgs/json/check-json.cx --` |
| `pkgs/kv` | 单文件写时复制 B+ 树键值库（`kv.kv`）：读快照、游标、溢出页大值、空闲页复用、崩溃一致提交、`kv_check`；格式见 `pkgs/kv/FORMAT.md` | `cx pkgs/kv/check-kv.cx --`、`cx pkgs/kv/check-kv-crash.cx --` |
| `pkgs/vt` | 终端模拟核心（`vt.parse`、`vt.screen`）：带 UTF-8 的 DEC/ANSI 解析器，格子屏幕含滚动区、备用屏、滚回、SGR 颜色、应答；用生成的用例族和录制语料对照 MiniCon 的 vt100 检查（见 `pkgs/vt/README.md`） | `cx pkgs/vt/check-vt.cx --` |
| `pkgs/png` | PNG 解码与编码（`png.png`）：全部色彩类型与位深、Adam7 隔行、tRNS、输出 RGBA8/RGBA16、自适应滤波，基于 `textx.inflate`/`textx.deflate`；用独立参考实现生成的 180 个向量检查（见 `pkgs/png/README.md`） | `cx pkgs/png/check-png.cx --` |
| `pkgs/rfb` | 实时画面的 RFB/VNC 服务器（`rfb.rfb`）：接入帧来源与输入接收端，16x16 脏块、Raw/RRE/Hextile、DesktopSize、VNC 密码认证（`rfb.vncauth`，DES）、经 WebSocket 的浏览器查看器（`rfb.web`）、keysym 转 evdev（`rfb.keymap`）；用于 cxemu 画面（见 `pkgs/rfb/README.md`） | `cx pkgs/rfb/check-rfb.cx --`, `cx pkgs/rfb/check-vncauth.cx --` |
| `pkgs/gui` | 窗口核心（`gui.gui`、`gui.x11`、`gui.ev`）：后端无关的窗口、事件、0xXXRRGGBB 帧缓冲贴图与剪贴板；X11 后端直接走核心线协议（不用 Xlib/xcb），Linux 上在 Xvfb 下实测；Win32/AppKit 后端待接 | `cx pkgs/gui/check-gui.cx --` |
| `pkgs/font` | 终端字体光栅化（`font.sfnt`、`font.cff`、`font.raster`、`font.glyph`）：TrueType/OpenType 字体及字体集合，glyf 与 CFF（含 CID）轮廓，cmap、hmtx、kern，抗锯齿覆盖率，回退链与字形缓存；对照 ab_glyph 检查（见 `pkgs/font/README.md`） | `cx pkgs/font/check-font.cx --` |
| `pkgs/textx`（`textx.width`） | 码位的终端格宽（Unicode 17.0，按 unicode-width 0.2 的逐码位规则），由 `tools/gen-textx-width.cx` 从 `facts/textx-width.tsv` 生成 | `cx pkgs/textx/check-textx-width.cx --` |
| `pkgs/testx` | 轻量断言与测试检查助手（`testx.check`） | `cx tools/verify-index.cx --` |

### curl 移植版

用法：`cx ports/curl/curl.cx -- [-q] [-f] [-i] [-o FILE] [-L] [--max-redirs NUM] http://HOST[:PORT]/PATH`。
响应体逐字节流式写入 stdout 或 `-o FILE`、`--output FILE` 指定的文件（`-` 选择 stdout）。
`-i` 或 `--include` 把原始响应头块写到正文前，包括临时响应。诊断写 stderr。
`-f` 遇状态码 400 或以上返回 22，不写错误正文；不加 `-i` 时旧文件不变，
加 `-i` 时已经写出的响应头会替换旧内容。

`--trace-ascii FILE` 记录明文 HTTP 的实际收发字节；`-` 让跟踪与写到 stdout 的响应共用 stdout。
`--trace-time` 为事件添加本地时间 `HH:MM:SS.ffffff`。不输出 DNS、TLS、连接复用等信息事件。

本工具仅实现子集，不能替代完整 curl。URL 必须显式使用 HTTP。不支持 HTTPS、
URL 中的凭据、认证和代理。不加 `-L` 时照常输出重定向响应体；`-L` 或
`--location` 跟随 HTTP 目标，只写最终响应体；同时使用 `-i` 时写每一跳的响应头。
`--no-location` 可再次关闭，默认最多跟随 50 次，`--max-redirs -1` 不限制跳数。
首参数用 `-q` 或 `--disable` 可跳过默认配置文件。配置文件只支持兼容矩阵列出的选项。
已验证的行为和已知上游差异见[兼容矩阵](ports/curl/COMPATIBILITY.md)。

退出码：`0` 成功；`1` 不支持的协议或未单独映射的 HTTP 客户端错误；
`2` 参数错误；`3` 畸形 URL；`7` 连接失败；`22` 使用 `-f` 时收到 HTTP
错误；`23` 输出失败；`28` 超时；`47` 达到跳数上限。离线检查覆盖连接拒绝和响应头超时。
连接和响应头时限各为 5 秒；响应体空闲时限为 30 秒，不是传输总时限。

离线检查使用回环夹具。要与已安装的 curl 对拍，可在检查命令末尾加
`--oracle /path/to/curl`。

### cxserve 应用

`apps/cxserve` 是静态文件 HTTP/1.1 服务器（仅 Linux）：
`cxserve [DIR] [-l HOST:PORT] [--follow-symlinks] [--tls CERT KEY]`，默认目录 `.`，默认监听 `127.0.0.1:8080`。
支持 `GET`/`HEAD`、`Content-Type`、`ETag`/`Last-Modified` 与 `304`、单段 `Range`（`206`/`416`）、
`index.html` 或转义后的 HTML 目录列表、带单连接请求上限的 keep-alive、基于 `proxy.tlsserver` 的可选 TLS 1.3，
每个请求一行访问日志。文件用 `openat` 加 `O_NOFOLLOW` 逐级打开。
路径穿越、编码 `/`、NUL、指向根外的符号链接、超长请求行与头部、慢速发送方和其它方法均被拒绝。
详见 [apps/cxserve/README.md](apps/cxserve/README.md)。
验证：`cx apps/cxserve/tests/check-cxserve.cx --`（离线，回环）。

### cxvault 应用

`apps/cxvault` 按 C2SP [age v1 规范](https://age-encryption.org/v1)实现 age v1 文件加密（官方测试集待接入），
支持 X25519 接收方与口令（scrypt）：
`cxvault keygen [-o FILE]`、`cxvault -r age1... [-R FILE] [-a] [-o OUT] [IN]`、
`cxvault -p --passphrase-fd N [-a] [-o OUT] [IN]`、`cxvault -d -i FILE|-p --passphrase-fd N [-o OUT] [IN]`。
按 64 KiB 分块流式处理，内存有界；支持读写 PEM 风格 armor；`-o` 输出先写入同目录临时文件，仅在成功后改名。
口令只从 `--passphrase-fd` 读取（终端输入待支持），scrypt 工作因子有上限。
头部 MAC 不符、低阶点公钥与共享值、畸形 stanza、scrypt stanza 与其它 stanza 并存、非规范 base64，
以及被篡改、重排、截断或追加的载荷均被拒绝。
详见 [apps/cxvault/README.md](apps/cxvault/README.md)。
验证：`cx apps/cxvault/tests/check-cxvault.cx --` 与 `cx apps/cxvault/tests/check-cxvault-pass.cx --`（离线）。

### cxbuild 应用

`apps/cxbuild` 是按 IEEE Std 1003.1-2024 规范原文实现的 POSIX make，另有按 GNU make 手册实现的兼容层：
`cxbuild [-einpqrstkSw] [-C dir]... [-f makefile]... [-j maxjobs] [macro=value...] [target...]`，以 `make` 为名调用时行为相同。
支持全部宏定义形式（`=`、`::=`、`:::=`、`?=`、`+=`、`!=`）、后缀与模式替换、内部宏、目标规则与推导规则（含规范默认规则）、
特殊目标、`include`/`-include`、纳秒时间戳、每条命令行一个 `sh -c` 及 `-`、`@`、`+` 前缀，收到信号时删除未建完的目标。
makefile 不以 `.POSIX` 开头时还支持 `:=`、`override`、`export`/`unexport`、`ifeq`/`ifneq`/`ifdef`/`ifndef`、`%` 模式规则与静态模式规则、
GNU 文本/文件名/条件/控制函数、`-C` 与递归 `$(MAKE)`、`define`/`endef`、`call`/`value`/`eval`，以及 `-j N` 并行构建（按目标分组输出，支持 `.WAIT` 与 `.NOTPARALLEL`）；GNU make 默认行为与 POSIX 不同之处保留 POSIX 行为（对照表见应用 README）。
不支持归档成员与 SCCS。详见 [apps/cxbuild/README.md](apps/cxbuild/README.md)。
验证：`cx apps/cxbuild/tests/check-cxbuild.cx --` 与 `cx apps/cxbuild/tests/check-cxbuild-gnu.cx --`（离线）。

### cxawk 应用

`apps/cxawk` 是按 IEEE Std 1003.1-2024 规范原文实现的 POSIX awk：`cxawk [-F sepstring] [-v assignment]... program [argument...]`，或用 `-f progfile`。
实现完整语法（含 ERE 与除号的歧义处理和全部 getline 形式）、按规范 `FS` 规则拆分字段、`RS=""` 段落模式、数值字符串、`CONVFMT`/`OFMT`、
全部内建函数、支持全部转换符/标志/`*` 的 `printf`、输出到文件与管道、从文件与命令 `getline`、用户函数，错误信息带源码行号。
ERE 由 `pkgs/regex` 提供（`rx_compile_ere`，最左最长匹配）。按字节计字符（POSIX locale）。详见 [apps/cxawk/README.md](apps/cxawk/README.md)。
验证：`cx apps/cxawk/tests/check-cxawk.cx --`（离线）。

### cxsed 应用

`apps/cxsed` 是按 IEEE Std 1003.1-2024 规范原文实现的 POSIX sed：`cxsed [-En] script [file...]`，或用 `-e script` 与 `-f script_file`。
实现全部地址形式与范围规则（含第二地址为不大于起始行的行号时只选一行）、全部命令（`{ } a b c d D g G h H i l n N p P q r s t w x y : = #`）、
支持 `& \1..\9`、任意分隔符及 `g p N i w` 标志的 `s///`、含反向引用的 BRE、`-E` 的 ERE、空正则复用、规范规定的 `a`/`r` 输出时机与输入末尾的 `N`、
`l` 折行，脚本错误带行列号。正则由 `pkgs/regex` 提供（最左最长区间与子匹配区间）。详见 [apps/cxsed/README.md](apps/cxsed/README.md)。
验证：`cx apps/cxsed/tests/check-cxsed.cx --`（离线）。

### cxgrep 应用

`apps/cxgrep` 是按 IEEE Std 1003.1-2024 规范原文实现的 POSIX grep：`cxgrep [-E|-F] [-c|-l|-q] [-insvx] [-e pattern_list]... [-f pattern_file]... [pattern_list] [file...]`。
实现含反向引用的 BRE、ERE 与固定字符串，`-e`、`-f` 与操作数给出的模式列表（含空模式），`-c -l -q -i -n -s -v -x`，多文件名前缀，标准输入与 `-`，以及规范规定的退出状态。
正则由 `pkgs/regex` 提供（必需字面量预筛；没有字面量的模式用惰性 DFA 整块查找；含反向引用的模式先用把每个 `\N` 放宽为 `.*` 的模式预检）。按字节计字符（POSIX locale）。`ports/grep` 是另一个 GNU 风格的移植。
详见 [apps/cxgrep/README.md](apps/cxgrep/README.md)。
验证：`cx apps/cxgrep/tests/check-cxgrep.cx --`（离线）。

### cxdiff 应用

`apps/cxdiff` 是按 IEEE Std 1003.1-2024 规范原文与 Myers O(ND) 论文实现的 POSIX diff：`cxdiff [-c|-e|-f|-u|-C n|-U n] [-br] file1 file2`。
实现默认格式、`-e`、`-f`、复制上下文与统一上下文格式、`-b`、带 `-r` 的目录比较（跟随符号链接、报告目录环）、二进制文件、标准输入与规范规定的退出状态。
差异由 Myers 线性空间算法求得（时间 O((N+M)·D)，内存 O(N+M)），除非搜索超过文档中的上限，结果都是最小的。`ports/diff` 是另一个 GNU 风格的移植。
详见 [apps/cxdiff/README.md](apps/cxdiff/README.md)。
验证：`cx apps/cxdiff/tests/check-cxdiff.cx --`（离线），随机用例在同目录的 `check-cxdiff-random.cx` 和 `check-cxdiff-random2.cx` 中运行。

### cxsort 应用

`apps/cxsort` 是按 IEEE Std 1003.1-2024 规范原文实现的 POSIX sort：`cxsort [-m] [-o output] [-bdfinrsu] [-t char] [-k keydef]... [file...]` 与 `cxsort -c|-C`。
实现多个带字符偏移与逐键 `b d f i n r` 修饰的 `-k` 键、`-t` 与默认空白字段、任意长度的精确 `-n`、按字节的最终比较（随 `-r` 反转）、`-u`、`-c`/`-C`、`-m`，`-o` 可指向输入文件。
排序稳定（`-s` 去掉最终比较）。大输入按 `-S` 字节分段排序写入 `$TMPDIR`，每次归并 16 路；退出及收到信号时删除临时段。按字节计字符（C locale）。详见 [apps/cxsort/README.md](apps/cxsort/README.md)。
验证：`cx apps/cxsort/tests/check-cxsort.cx --`（离线）。

### cxpax 应用

`apps/cxpax` 是按 IEEE Std 1003.1-2024 规范原文实现的 POSIX pax，附 tar 入口（`cxpax tar cf/xf/tf`，或以 `tar` 名运行）。
支持 ustar 与 pax 归档的列出、解包、打包与复制（扩展头用于长文件名、长链接、超过 8 GiB 的大小、大 ID、用户/组名与带小数的时间），可读 GNU 长名与 base-256 数值，`-z` 读写 gzip。
解包对不可信归档是安全的：默认拒绝绝对路径与 `..`，从不跟随符号链接（每级目录都以 `O_NOFOLLOW` 打开），已有条目先删除再新建而不是写入，硬链接只能指向本次已解出的文件，从不创建设备文件，setuid/setgid 位需先还原属主。详见 [apps/cxpax/README.md](apps/cxpax/README.md)。
验证：`cx apps/cxpax/tests/check-cxpax.cx --`（离线）。

### cxfind 应用

`apps/cxfind` 是按 IEEE Std 1003.1-2024 规范原文实现的 POSIX find：`cxfind [-H|-L] path... [expression]`，实现除 `-atime` 外的全部规范 primary（`-name -iname -path -type`、支持符号模式的 `-perm`、`-size -links -user -group -nouser -nogroup -mtime -ctime -newer -prune -depth -xdev -mount`、`-exec ... ;`、`-exec ... {} +`、`-ok`、`-print -print0`）及运算符 `( ) ! -a -o`。
目录从父目录句柄以不跟随链接方式打开并核对设备号与 inode，搜索中被替换的目录不会进入；深度不受文件句柄数与 `PATH_MAX` 限制。`-exec` 不经 shell 直接运行。详见 [apps/cxfind/README.md](apps/cxfind/README.md)。
验证：`cx apps/cxfind/tests/check-cxfind.cx --`（离线）。

### cxsh 应用

`apps/cxsh` 是按 IEEE Std 1003.1-2024（XCU 2 及内建工具各页）规范原文实现的 POSIX shell：`cxsh [-efnuvx] [-o option]... [-c string | -s | file] [arg...]`，实现完整语法、here-document、全部展开（波浪号、参数、`$( )`、反引号、`$(( ))`、字段分割、路径名展开）、全部重定向、特殊内建及 `alias cd command echo getopts printf pwd read test type umask unalias wait`。
外部工具以 fork 与 execve 启动，从不经由其它 shell。仅非交互（无作业控制），仅支持 POSIX 系统。`cxbuild` 的配方可在其下运行。详见 [apps/cxsh/README.md](apps/cxsh/README.md)。
验证：`cx apps/cxsh/tests/check-cxsh.cx --`（离线）。

### toolfuzz 应用

`apps/toolfuzz` 是 cxawk、cxsed、cxbuild 的可复现模糊测试器：同一种子 S 的第 K 个用例总是同一份程序、脚本或 makefile，
一半按该工具语言的小文法生成，一半对其测试表中的种子做字节级变异。每个用例在 CPU、地址空间、输出大小限制及墙钟时限下运行；
崩溃、挂起、输出超限与无提示的非零退出记为发现，可用 `/usr/bin/awk`、`sed`、`make` 确认循环属于脚本本身（`--diff` 只记录输出差异）。
详见 [apps/toolfuzz/README.md](apps/toolfuzz/README.md)。
验证：`cx apps/toolfuzz/tests/check-toolfuzz.cx --`（离线，固定种子，约 30 秒）。

### cxkv 应用

`apps/cxkv` 是 `pkgs/kv` 的命令行：`cxkv FILE get KEY`、`put KEY [VALUE]`（省略 VALUE 时读标准输入）、`del KEY`、
`scan [PREFIX]`（转义后的 `key<TAB>value` 行）、`stat`，以及 `check`（遍历整棵树与每一页）。
存储为单个文件，页大小 4096 字节，含两个带校验和的元数据页；提交时先写复制出的新页并同步，再切换元数据页，崩溃后只会得到旧状态或新状态。
详见 [apps/cxkv/README.md](apps/cxkv/README.md) 与 [pkgs/kv/FORMAT.md](pkgs/kv/FORMAT.md)。
验证：`cx apps/cxkv/tests/check-cxkv.cx --`（离线）。

## 镜像与范围规则

- **`std/`** 是 `cx.com` 标准库的核心库包（`sys`、`mem`、`text`、`core`、`stream`）上游；cx 用 `std.lock.tsv` 钉本仓一个提交。
- **`pkgs/fsx`**（及迁移包 `pkgs/{os,path,net,textx,sysx}`）保持从已下架的 `unisacc` 迁来时的形态；新增能力一律放进独立新包（如 `pkgs/fsxplus`）。
- `cxroot.tsv` 全部路径严格落在仓内（`std/` 与 `pkgs/`，不含 `..`）。

## 项目接入方式（零侵入编译器）

在业务仓的 `cxroot.tsv` 中添加对应命名空间映射即可直接 `#pragma cx use http.httpc`：

```tsv
R	http	../cx-pkgs/pkgs/http
R	net	../cx-pkgs/pkgs/net
R	sec	../cx-pkgs/pkgs/sec
R	workspace	../cx-pkgs/pkgs/workspace
R	fmt	../cx-pkgs/pkgs/fmt
R	proc	../cx-pkgs/pkgs/proc
R	log	../cx-pkgs/pkgs/log
```

## 准入三硬门

1. 每个公开包必须自带离线可跑的 `check-<pkg>.cx`（`testx.check` 零失败）。
2. 不直调裸 libc/POSIX（通过 `sys.*`/`text.*`/`mem.*` 与声明依赖保证跨目标）。
3. 顶部保留标准用途与接口说明注释，并在 `index.tsv` 登记精确 SHA256。

分层与准入细则见 [docs/LAYERS.md](docs/LAYERS.md)。

## `std/` 核心库包上游

`std/` 存放 `cx.com` 标准库的核心库包（`sys`、`mem`、`text`、`core`、`stream`）上游源码，cx 由 `std.lock.tsv` 钉版本。详细英文说明见 [std/README.md](std/README.md)。

- **与 `pkgs/` 的区别**：`pkgs/` 为按需 pin 的外围扩展包；`std/` 是 `cx.com` 的标准库，由 cx 钉版本。
- **改动流程**：改动在 `std/` 完成，cx 更新 `std.lock.tsv` 后随下个版本发布。（旧的 `unisacc/cx/` 镜像已随 unisacc 下架封存。）
- **符号链接约定**：`std/text/mem` 与 `std/core/mem` 保留 git 模式 `120000` 符号链接，指向 `../mem`。
- **检查位置**：见 [std/README.md](std/README.md) 的 Checks 一节。

## 迁移自 `unisacc` 的扩展包

`pkgs/{os,path,net,fsx,textx,sysx}` 与 `pkgs/crypto` 来自 `unisacc/ext/`。`unisacc` 已下架封存（由
[cx](https://github.com/partnernetsoftware/cx) 取代），这些包的 `v0.1.17` MIG-CD pin 计划随之终止，现为普通 cx-pkgs 包。
