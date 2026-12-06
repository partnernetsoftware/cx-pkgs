# curl 兼容矩阵

## 基线和统计口径

固定基线：[curl 8.23.0](https://github.com/curl/curl/releases/tag/curl-8_23_0)，提交 `3163ec065643ba20709f190111f42c3e1fe95273`。发布归档 `curl-8.23.0.tar.xz` 实际 SHA-256 与发布资产一致：`8dadd7d2536a314f982ad05a651b713f426bf7d02cc2c76cffb9796f2218e6c5`。

分母取该版本命令行工具在合法平台和构建配置下的可观察行为并集。不用某个裁剪版、测试跳过、单个后端或断言数替代分母。不同默认值和依赖条件单列；禁用某功能时的行为也有合同，不能代替启用时的行为。`libcurl` ABI 本身不属于 CLI 合同，但 `--libcurl` 的生成输出属于。

## 总账

| 合同组 | 上游事实源和范围 | cx 状态及证据 |
|---|---|---|
| P：协议 | `lib/protocol.c` 的 25 个 scheme：DICT、FILE、FTP、FTPS、GOPHER、GOPHERS、HTTP、HTTPS、IMAP、IMAPS、LDAP、LDAPS、MQTT、MQTTS、POP3、POP3S、RTSP、SCP、SFTP、SMB、SMBS、SMTP、SMTPS、TELNET、TFTP、WS、WSS。`src/tool_libinfo.c` 另列 CLI 网关协议 IPFS、IPNS | HTTP/1.1 直连 GET 局部实现，见 H01、R01 至 R05；HTTPS 仅支持显式 CA 的 TLS 1.3 直连 GET，见 S01。其他协议、HTTP 0.9/1.0/2/3、上传和其他方法未实现 |
| O：选项及调度 | `src/tool_getparam.c` 的 `aliases[]` 有 287 条源码记录，含内部和条件项，不是用户选项数；与 `docs/cmdline-opts/` 核对别名、短选项组合、`--no-*`、`--expand-*`、重复与默认、`--next`、帮助和版本、协议推断、glob、顺序与并行多 URL | H01、R01 至 R05、C01、O01、X01、X02、S01 的选项局部实现；其余选项与调度未实现 |
| T：传输及状态 | `src/tool_operate.c`、`docs/cmdline-opts/`：方法改写和跨协议重定向、重试限速、范围续传、DNS/DoH、连接复用、cookie/HSTS/Alt-Svc、压缩、TLS 客户端证书、HTTP/HTTPS/SOCKS 代理及隧道、源站与代理认证、邮件和 SSH 凭据 | 直连 HTTP 和显式 CA 的 HTTPS GET 跳转局部实现；代理、认证、TLS 客户端证书及其余状态未实现 |
| C：配置与副作用 | `config.md`、`disable.md`、`_FILES.md`、`tool_parsecfg.c`、`tool_findfile.c`：默认 `.curlrc` 顺序、首参数 `-q`、`-K`/stdin、引号转义与行长、netrc、缓存读写、目标文件名和权限 | C01 实现首参数 `-q`/`--disable` 和默认配置的一部分；支持 `location`、`no-location`、`max-redirs`、`fail`、`no-fail`、`output`、`url`。当前使用 `CURL_HOME`、`XDG_CONFIG_HOME`、`HOME`，不含账号数据库和 Windows 专有路径回退。显式 `-K`、`-q` 短选项组合、全套配置语法未实现 |
| E：环境 | `_ENVIRONMENT.md`：小写 `http_proxy`、各 scheme 的代理、`ALL_PROXY`、`NO_PROXY` 及大小写/CIDR；`CURL_HOME`、`XDG_CONFIG_HOME`、`HOME`、`USERPROFILE`、`APPDATA`、`NETRC`；`CURL_CA_BUNDLE`、`SSL_CERT_DIR`、`SSL_CERT_FILE`、`CURL_SSL_BACKEND`、`SSLKEYLOGFILE`、`QLOGDIR`、`COLUMNS`、VMS 的 `SHELL`；调试变量另按编译条件核对 | C01 只接通三个默认配置目录变量；其余未实现，文档与源码逐项比对未完 |
| X：输出与退出 | `_OUTPUT.md`、`_PROGRESS.md`、`_EXITCODES.md`、`src/tool_writeout.c`：字节、头、进度、TTY、诊断、trace、写出变量/JSON、文件副作用、各阶段及多 URL 的退出码 | H01、R01 至 R05、X01、X02 覆盖部分正文、响应头、明文 trace、stderr 与退出码；进度、trace 信息事件、诊断精确字节和其他退出场景未验证或未实现 |

| 构建与目标 | 必须保留的上游差异 | 证据和状态 |
|---|---|---|
| Linux x86_64 / arm64 | Autotools 与 CMake；TLS 后端、CA bundle/path/embed、系统/线程/c-ares、Unix/abstract socket、IPv4/6、大文件 | x86_64 已建固定纯 HTTP 与 OpenSSL TLS 参考，arm64 未测 |
| macOS x86_64 / arm64 | 可选 SecTrust、原生证书及文件回退、Darwin socket/TTY/fs；无 Linux abstract socket 等价行 | 两架构未测 |
| Windows x86_64 / arm64 | Schannel 或其他后端、SSPI 或 GSSAPI；环境变量大小写、`.curlrc`/`_curlrc` 及程序目录回退、UNC file URL、CRT/路径/终端；MSVC、MinGW/Cygwin 的有效组合单列 | 两架构未测；有效编译器和依赖组合待实证 |
| 其他平台 | 如 VMS DCL/Unix 分支、AmiSSL | 上游供给保留，目标支持与运行均未验证 |
| 跨平台构建依赖 | `configure --help`、`CMakeLists.txt`、`docs/INSTALL.md`、`docs/DEPENDENCIES.md`：无 TLS/单 TLS/MultiSSL（和 HTTP/3 互斥）、nghttp2、QUIC/TLS、LDAP/SSH、认证库、zlib/Brotli/zstd、PSL/IDN、DoH、编译禁用和实验开关 | 验证了固定纯 HTTP 和单 OpenSSL TLS 参考构建；其他上游依赖与 cx 库限制分开，未建、未跑、跳过均不算通过 |

## 直连 HTTP/1.1 阶段证据

固定版 Linux x86_64 参考构建：`./configure --without-ssl --without-libpsl`，再依次构建 `lib`、`src`、`tests/server`（`make -C DIR`）。`src/curl --version` 报告 `curl 8.23.0 (x86_64-pc-linux-gnu) libcurl/8.23.0`，协议行 `dict file ftp gopher http imap ipfs ipns mqtt pop3 rtsp smtp telnet tftp ws`，功能行 `alt-svc AsynchDNS IPv6 Largefile threadsafe UnixSockets`。这只作为以下明文 HTTP 合同的对照，不替代其他构建。

| 合同 | 本地证据 `tests/check-curl.cx` | 上游原样验证 |
|---|---|---|
| H01 | `binary-stdout`、`binary-file`、`404-body`、`404-fail`、`fail-preserves-file`、`bad-output`、`header-timeout`、`connection-refused` 等 | 此阶段未选对应上游用例 |
| R01 | `relative`、`query-only`、`absolute`：完整二进制最终体、请求次数和最终请求目标；相对路径的 dot 段与 query/fragment 边界 | 11：参考与 CX 原样均通过 |
| R02 | `no-follow`、`disabled`、`no-location`：单请求和不跟随时的响应体 | 本地回环对拍 |
| R03 | `zero`、`one`、`five`、`default-fifty`、`unlimited`、`invalid-limit`：请求次数、最终 URL、上限退出 47、非法值退出 2 | 25、274：参考与 CX 原样均通过 |
| R04 | `foreign`：`file:` Location 被拒，错误 1，只请求初始 HTTP 地址 | 未宣称支持所有跨协议和 `--proto-redir` 行为 |
| R05 | `final-404`、`redirect-fail-preserves-file`：两次请求、退出 22、无 stdout、旧文件逐字节不变 | 本地回环对拍 |
| R06 | 请求内跨头块记住首个非空 `Location`，裁剪首尾空格和制表符后逐字节比较，不按逗号分割。100、102、103 的值只参与比较；`-L` 仅在首值出现在可跟随的最终块且无冲突时转跳。冲突先于 `--max-redirs` 返回 8，不写正文、不拨目标；常规 `-o` 保留旧文件，`-i` 只保留冲突行之前的真实头前缀。每一跳独立比较 | 明文回环覆盖空值、等值、临时块冲突不等最终头、跨跳重置；HTTPS 回环覆盖 103 后等值不转跳与冲突拒绝。原样 54、772、773 保留 |
| C01 | `default-config`、`q-first`、`disable-first`、`q-later`、`cli-overrides-config`：有默认配置时的命令顺序、请求次数、响应体、诊断和退出码 | 回环对拍固定版 |
| O01 | `long-output-after-url`、`long-output-equals-stdout`、`long-output-missing-value`：字节、文件、stdout/stderr 和退出码 | 回环对拍固定版 |
| H02 | `relative`：两次请求按顺序发 `User-Agent: curl/8.23.0`、`Accept: */*`，实际请求均不带自动 `Connection` | 回环对拍及上游 11、25、274 的原样协议断言 |
| X01 | `--include` / `-i`：`include-*`、`lf-body-without-include` 核对临时头、真实状态短语、空行、LF/CRLF、跳转顺序和中间正文、stdout 和文件；`-f` 保留已写头而省略错误正文，旧文件可被头替换；无 `-i` 仍按 R05 保留旧文件 | 回环对拍固定版 |
| X02 | `trace-*`：`--trace-ascii` 文件覆盖、`-`、`%`、打不开文件时转 stderr、`--trace-time` 本地时间、CRLF/LF、控制字节、64 字节换行及 `-f` 仍退出 22 | 回环对拍固定版；原样 11、25、274 通过，但原样用例不比较 trace 文件 |

运行回环：从包仓根运行 `cx ports/curl/tests/check-curl.cx --`，原行 `CHECK_CURL failed=0 passed=93`；追加 `--oracle "$REFERENCE"` 对照上面构建的固定版，原行 `CHECK_CURL failed=0 passed=170`。`relative` 打印以 `WIRE` 为标记的请求原始字节。测试不依赖系统 curl，无外网，检查夹具与临时目录清理。

原样复现：在固定版源码的 `tests/` 下运行 `/usr/bin/perl runtests.pl -j3 -a -c "$REFERENCE" 11 25 274`，再运行 `/usr/bin/perl runtests.pl -j3 -a -vc "$REFERENCE" -c "$ADAPTER" 11 25 274`。适配器只将单独的 `--version` 交给固定版提供夹具元数据；其他参数用 `exec "$CX_BINARY" "$@"` 原样转交 CX。双方原行均为 `TESTDONE: 3 tests out of 3 reported OK: 100%`，没有剩余红断言。

| 原样用例 | HTTP 状态 | curl 退出码 | 响应文件 |
|---|---|---|---|
| 11 | 301、200 | 0 | `curl11.out` 345 字节 |
| 25 | 6 次 301 | 47 | `curl25.out` 780 字节 |
| 274 | 301 | 47 | `curl274.out` 138 字节 |

三案 stdout 均为空，三个响应文件各自与固定版 `cmp` 相同。原样断言之外，三案 trace 最先不同的是固定版在首个请求头事件之前写 `*   Trying ...` 信息行；CX 不生成该行。去掉时间前缀后，25、274 的 HTTP 事件行一致；11 的 52 字节正文在一次 CX 运行中为单事件，重排后同输入实跑分成 18、34 字节两个事件，参考为单个 52 字节事件。分片差异与 stderr 进度表、诊断措辞均不属于原样断言。

## 请求头策略及剩余差异

上阶段三个原样用例的首个协议差异是 `Host` 后多出的 `Connection: close\r\n`（19 字节）。本阶段端口选择只省略自动字段；`relative` 对拍首请求双方均为 97 字节。库零值仍发送 `Connection: close`，调用者显式字段原样保留，连接仍按原有策略关闭。

`http.httpc` 的完整头块用于按实际 LF 划分接收头事件；发送事件按实际成功提交的片段、正文事件按解码前观察到的片段记录，不把 TCP 读片当 HTTP 行。数据事件的分片和固定版不保证一致；取消后不虚报后续正文。未观察到数据的连接错误不会生成伪造的信息事件；连接失败可留下空 trace 文件。跟踪目标打不开时转 stderr；跟踪写入失败不替换传输退出码。

待验证：完整 URI 差异，其他协议、POST 方法变化、凭据转发、`--follow`、`--location-trusted`、`--proto-redir`、连接复用，以及全量测试和其他平台。不报告总体覆盖率。R06 不改变 101；冲突与写失败并存的优先级未对齐。冲突时明文 trace 仍记录库已收到的完整头块，不宣称与参考在坏头处停止的字节完全一致；`-i` 的输出前缀单独验收。

## S01：显式 CA 的 HTTPS GET

直连 HTTP/1.1，TLS 1.3。只从命令行 `--cacert FILE` 或 `--cacert=FILE` 取信任配置。缺参数、空参数或不存在路径立即返回 2；多个存在路径最终以末值为准，不解析前值。路径检查不授权信任，拨号前由严格库按最终值单次打开并移交快照。文件或 PEM 错误返回 77，达到 CA 摄取限额时返回 1 并明确报告限额；信任链、有效期或名称失败返回 60。

同一命令的跳转使用同一快照，并针对各跳 URL 重新验证身份。`-L` 允许 HTTPS 转 HTTPS，或有显式快照时 HTTP 转 HTTPS；拒绝 HTTPS 转 HTTP，目标不拨号。无显式 CA 或启用 `--trace-ascii` 时拒绝 HTTPS，不生成 TLS trace。未接默认根、环境信任、`-k`、pin 或代理。

从包仓根运行 `cx ports/curl/tests/check-curl-https.cx --`，可追加固定 TLS 参考的绝对路径。参考为 curl 8.23.0/OpenSSL 3.0.22 的 Linux x86_64 构建，SHA-256 为 `7772135ac842f9364212281ba71293c47dd314a7d1c49d902e9dcd305d6ead07`。本地回环实证：重复参数次序、零连接拒绝、CA 文件被替换后跳转、禁止降级及坏第二跳零 HTTP。坏 CA 文件在 CX 拨号前拒绝，固定参考可先连 TCP；固定参考默认允许 HTTPS 降到 HTTP，CX 不允许。文件系统总时限、其他平台、默认信任和 TLS trace 未验收。
