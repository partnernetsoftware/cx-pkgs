# curl 兼容矩阵

## 基线和统计口径

固定基线：[curl 8.23.0](https://github.com/curl/curl/releases/tag/curl-8_23_0)，提交 `3163ec065643ba20709f190111f42c3e1fe95273`。发布归档 `curl-8.23.0.tar.xz` 实际 SHA-256 与发布资产一致：`8dadd7d2536a314f982ad05a651b713f426bf7d02cc2c76cffb9796f2218e6c5`。

分母取该版本命令行工具在合法平台和构建配置下的可观察行为并集。不用某个裁剪版、测试跳过、单个后端或断言数替代分母。不同默认值和依赖条件单列；禁用某功能时的行为也有合同，不能代替启用时的行为。`libcurl` ABI 本身不属于 CLI 合同，但 `--libcurl` 的生成输出属于。

## 总账

| 合同组 | 上游事实源和范围 | cx 状态及证据 |
|---|---|---|
| P：协议 | `lib/protocol.c` 的 25 个 scheme：DICT、FILE、FTP、FTPS、GOPHER、GOPHERS、HTTP、HTTPS、IMAP、IMAPS、LDAP、LDAPS、MQTT、MQTTS、POP3、POP3S、RTSP、SCP、SFTP、SMTP、SMTPS、TELNET、TFTP、WS、WSS。`src/tool_libinfo.c` 另列 CLI 网关协议 IPFS、IPNS | HTTP/1.1 直连 GET 局部实现，见 H01、R01 至 R05。其余 26 个 CLI scheme、HTTP 0.9/1.0/2/3、上传和其他方法未实现 |
| O：选项及调度 | `src/tool_getparam.c` 的 `aliases[]` 有 287 条源码记录，含内部和条件项，不是用户选项数；与 `docs/cmdline-opts/` 核对别名、短选项组合、`--no-*`、`--expand-*`、重复与默认、`--next`、帮助和版本、协议推断、glob、顺序与并行多 URL | H01、R01 至 R05、C01、O01、X01、X02 的选项局部实现；其余选项与调度未实现 |
| T：传输及状态 | `src/tool_operate.c`、`docs/cmdline-opts/`：方法改写和跨协议重定向、重试限速、范围续传、DNS/DoH、连接复用、cookie/HSTS/Alt-Svc、压缩、TLS 客户端证书、HTTP/HTTPS/SOCKS 代理及隧道、源站与代理认证、邮件和 SSH 凭据 | 直连 HTTP GET 跳转局部实现。HTTPS、代理、认证及其余状态未实现；已有 TLS/WS 库不等于 CLI 已接通 |
| C：配置与副作用 | `config.md`、`disable.md`、`_FILES.md`、`tool_parsecfg.c`、`tool_findfile.c`：默认 `.curlrc` 顺序、首参数 `-q`、`-K`/stdin、引号转义与行长、netrc、缓存读写、目标文件名和权限 | C01 实现首参数 `-q`/`--disable` 和默认配置的一部分；支持 `location`、`no-location`、`max-redirs`、`fail`、`no-fail`、`output`、`url`。当前使用 `CURL_HOME`、`XDG_CONFIG_HOME`、`HOME`，不含账号数据库和 Windows 专有路径回退。显式 `-K`、`-q` 短选项组合、全套配置语法未实现 |
| E：环境 | `_ENVIRONMENT.md`：小写 `http_proxy`、各 scheme 的代理、`ALL_PROXY`、`NO_PROXY` 及大小写/CIDR；`CURL_HOME`、`XDG_CONFIG_HOME`、`HOME`、`USERPROFILE`、`APPDATA`、`NETRC`；`CURL_CA_BUNDLE`、`SSL_CERT_DIR`、`SSL_CERT_FILE`、`CURL_SSL_BACKEND`、`SSLKEYLOGFILE`、`QLOGDIR`、`COLUMNS`、VMS 的 `SHELL`；调试变量另按编译条件核对 | C01 只接通三个默认配置目录变量；其余未实现，文档与源码逐项比对未完 |
| X：输出与退出 | `_OUTPUT.md`、`_PROGRESS.md`、`_EXITCODES.md`、`src/tool_writeout.c`：字节、头、进度、TTY、诊断、trace、写出变量/JSON、文件副作用、各阶段及多 URL 的退出码 | H01、R01 至 R05、X01、X02 覆盖部分正文、响应头、明文 trace、stderr 与退出码；进度、trace 信息事件、诊断精确字节和其他退出场景未验证或未实现 |

| 构建与目标 | 必须保留的上游差异 | 证据和状态 |
|---|---|---|
| Linux x86_64 / arm64 | Autotools 与 CMake；TLS 后端、CA bundle/path/embed、系统/线程/c-ares、Unix/abstract socket、IPv4/6、大文件 | 仅 x86_64 的纯 HTTP 对照已建；arm64 未测。本机 OpenSSL 配置因探测不到依赖退出，不能据此删 TLS 行 |
| macOS x86_64 / arm64 | 可选 SecTrust、原生证书及文件回退、Darwin socket/TTY/fs；无 Linux abstract socket 等价行 | 两架构未测 |
| Windows x86_64 / arm64 | Schannel 或其他后端、SSPI 或 GSSAPI；环境变量大小写、`.curlrc`/`_curlrc` 及程序目录回退、UNC file URL、CRT/路径/终端；MSVC、MinGW/Cygwin 的有效组合单列 | 两架构未测；有效编译器和依赖组合待实证 |
| 其他平台 | 如 VMS DCL/Unix 分支、AmiSSL | 上游供给保留，目标支持与运行均未验证 |
| 跨平台构建依赖 | `configure --help`、`CMakeLists.txt`、`docs/INSTALL.md`、`docs/DEPENDENCIES.md`：无 TLS/单 TLS/MultiSSL（和 HTTP/3 互斥）、nghttp2、QUIC/TLS、LDAP/SSH、认证库、zlib/Brotli/zstd、PSL/IDN、DoH、编译禁用和实验开关 | 仅验证纯 HTTP 参考构建。其余上游依赖与 cx 库阻塞分开；未建、未跑、跳过均不算通过 |

## 直连 HTTP/1.1 阶段证据

固定版 Linux x86_64 参考构建：`./configure --without-ssl --without-libpsl`，再依次构建 `lib`、`src`、`tests/server`（`make -C DIR`）。`src/curl --version` 报告 `curl 8.23.0 (x86_64-pc-linux-gnu) libcurl/8.23.0`，协议行 `dict file ftp gopher http imap ipfs ipns mqtt pop3 rtsp smtp telnet tftp ws`，功能行 `alt-svc AsynchDNS IPv6 Largefile threadsafe UnixSockets`。这只作为以下明文 HTTP 合同的对照，不替代其他构建。

| 合同 | 本地证据 `tests/check-curl.cx` | 上游原样验证 |
|---|---|---|
| H01 | `binary-stdout`、`binary-file`、`404-body`、`404-fail`、`fail-preserves-file`、`bad-output`、`header-timeout`、`connection-refused` 等 | 此阶段未选对应上游用例 |
| R01 | `relative`、`query-only`、`absolute`：完整二进制最终体、请求次数和最终请求目标；相对路径的 dot 段与 query/fragment 边界 | 11：参考通过，cx 原样未通过 |
| R02 | `no-follow`、`disabled`、`no-location`：单请求和不跟随时的响应体 | 本地回环对拍 |
| R03 | `zero`、`one`、`five`、`default-fifty`、`unlimited`、`invalid-limit`：请求次数、最终 URL、上限退出 47、非法值退出 2 | 25、274：参考通过，cx 原样未通过 |
| R04 | `foreign`：`file:` Location 被拒，错误 1，只请求初始 HTTP 地址 | 未宣称支持所有跨协议和 `--proto-redir` 行为 |
| R05 | `final-404`、`redirect-fail-preserves-file`：两次请求、退出 22、无 stdout、旧文件逐字节不变 | 本地回环对拍 |
| C01 | `default-config`、`q-first`、`disable-first`、`q-later`、`cli-overrides-config`：有默认配置时的命令顺序、请求次数、响应体、诊断和退出码 | 回环对拍固定版 |
| O01 | `long-output-after-url`、`long-output-equals-stdout`、`long-output-missing-value`：字节、文件、stdout/stderr 和退出码 | 回环对拍固定版 |
| H02 | `relative`：两个请求均按顺序发 `User-Agent: curl/8.23.0`、`Accept: */*` | 回环对拍；`Connection` 字节仍不同 |
| X01 | `--include` / `-i`：`include-*`、`lf-body-without-include` 核对临时头、真实状态短语、空行、LF/CRLF、跳转顺序和中间正文、stdout 和文件；`-f` 保留已写头而省略错误正文，旧文件可被头替换；无 `-i` 仍按 R05 保留旧文件 | 回环对拍固定版 |
| X02 | `trace-*`：`--trace-ascii` 文件覆盖、`-`、`%`、打不开文件时转 stderr、`--trace-time` 本地时间、CRLF/LF、控制字节、64 字节换行及 `-f` 仍退出 22 | 回环对拍固定版；原样 11、25、274 已到协议断言，仍红 |

运行回环：从包仓根运行 `cx ports/curl/tests/check-curl.cx --`，原行 `CHECK_CURL failed=0 passed=93`；追加 `--oracle "$REFERENCE"` 对照上面构建的固定版，原行 `CHECK_CURL failed=0 passed=170`。`relative` 打印以 `WIRE` 为标记的请求原始字节。测试不依赖系统 curl，无外网，检查夹具与临时目录清理。

原样复现：在固定版源码的 `tests/` 下运行 `/usr/bin/perl runtests.pl -a -c "$REFERENCE" 11 25 274`，原行 `TESTDONE: 3 tests out of 3 reported OK: 100%`。用 `/usr/bin/perl runtests.pl -a -vc "$REFERENCE" -c "$ADAPTER" "$CASE"` 分别原样运行 `CASE=11/25/274` 以保留逐案日志。适配器只将单独的 `--version` 交给固定版提供夹具元数据；其他参数用 `exec "$CX_BINARY" "$@"` 原样转交 cx。上一阶段在 CLI 拒绝 `--trace-ascii`；本阶段三项均进入 `protocol FAILED:`，各原行 `TESTDONE: 0 tests out of 1 reported OK: 0%`。

三项首个协议差异相同：首请求的 `Host` 后多出 `Connection: close\r\n`（19 字节）。11 的实际 trace 首、次请求头为 105、131 字节，参考为 86、112；响应保留真实 301、200 状态短语并记录 52 字节正文。11 的输出文件为 345 字节，与此前保存的固定版输出 `cmp` 相同。原样 runner 在协议断言停止，不据此称其他断言已通过。

## 线上请求差异和库接口缺口

本地回环 `relative` 是最小字节复现：一个带相对 Location 的响应、两个 GET、同一个监听端。以下为一次实际抓取，`\r\n` 表示原始分隔字节：

| 客户端 | 首个请求字节 |
|---|---|
| cx，116 字节 | `GET /stage/old?drop=yes HTTP/1.1\r\nHost: 127.0.0.1:43497\r\nConnection: close\r\nUser-Agent: curl/8.23.0\r\nAccept: */*\r\n\r\n` |
| 固定版，97 字节 | `GET /stage/old?drop=yes HTTP/1.1\r\nHost: 127.0.0.1:43497\r\nUser-Agent: curl/8.23.0\r\nAccept: */*\r\n\r\n` |

`http.httpc` 的完整头块用于按实际 LF 划分接收头事件；发送事件按实际成功提交的片段、正文事件按解码前观察到的片段记录，不把 TCP 读片当 HTTP 行。数据事件的分片和固定版不保证一致；取消后不虚报后续正文。未观察到数据的连接错误不会生成伪造的信息事件；连接失败可留下空 trace 文件。跟踪目标打不开时转 stderr；跟踪写入失败不替换传输退出码。

`hc_build_request` 自动插入的 `Connection: close` 已由原样测试确认为首个网络差异。省略该字段的可选策略及连接复用另议，本次不改。

待验证：完整 URI/重复 Location 差异，HTTPS 和其他协议、POST 方法变化、凭据转发、`--follow`、`--location-trusted`、`--proto-redir`，以及全量测试和其他平台。原样用例仍红，不销账，不报告总体百分比。
