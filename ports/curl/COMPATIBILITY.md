# curl 兼容矩阵

## 基线和统计口径

固定基线：[curl 8.23.0](https://github.com/curl/curl/releases/tag/curl-8_23_0)，提交 `3163ec065643ba20709f190111f42c3e1fe95273`。发布归档 `curl-8.23.0.tar.xz` 实际 SHA-256 与发布资产一致：`8dadd7d2536a314f982ad05a651b713f426bf7d02cc2c76cffb9796f2218e6c5`。

分母取该版本命令行工具在合法平台和构建配置下的可观察行为并集。不用某个裁剪版、测试跳过、单个后端或断言数替代分母。不同默认值和依赖条件单列；禁用某功能时的行为也有合同，不能代替启用时的行为。`libcurl` ABI 本身不属于 CLI 合同，但 `--libcurl` 的生成输出属于。

## 总账

| 合同组 | 上游事实源和范围 | cx 状态及证据 |
|---|---|---|
| P：协议 | `lib/protocol.c` 的 25 个 scheme：DICT、FILE、FTP、FTPS、GOPHER、GOPHERS、HTTP、HTTPS、IMAP、IMAPS、LDAP、LDAPS、MQTT、MQTTS、POP3、POP3S、RTSP、SCP、SFTP、SMTP、SMTPS、TELNET、TFTP、WS、WSS。`src/tool_libinfo.c` 另列 CLI 网关协议 IPFS、IPNS | HTTP/1.1 直连 GET 局部实现，见 H01、R01 至 R05。其余 26 个 CLI scheme、HTTP 0.9/1.0/2/3、上传和其他方法未实现 |
| O：选项及调度 | `src/tool_getparam.c` 的 `aliases[]` 有 287 条源码记录，含内部和条件项，不是用户选项数；与 `docs/cmdline-opts/` 核对别名、短选项组合、`--no-*`、`--expand-*`、重复与默认、`--next`、帮助和版本、协议推断、glob、顺序与并行多 URL | H01、R01 至 R05 中的选项局部实现。其他选项及调度未实现；`-q`、`--output`、`--include`、trace 阻挡原样验证 |
| T：传输及状态 | `src/tool_operate.c`、`docs/cmdline-opts/`：方法改写和跨协议重定向、重试限速、范围续传、DNS/DoH、连接复用、cookie/HSTS/Alt-Svc、压缩、TLS 客户端证书、HTTP/HTTPS/SOCKS 代理及隧道、源站与代理认证、邮件和 SSH 凭据 | 直连 HTTP GET 跳转局部实现。HTTPS、代理、认证及其余状态未实现；已有 TLS/WS 库不等于 CLI 已接通 |
| C：配置与副作用 | `config.md`、`disable.md`、`_FILES.md`、`tool_parsecfg.c`、`tool_findfile.c`：默认 `.curlrc` 顺序、首参数 `-q`、`-K`/stdin、引号转义与行长、netrc、缓存读写、目标文件名和权限 | 只有 `-o` 和部分文件保留行为，见 H01、R05；其他未实现 |
| E：环境 | `_ENVIRONMENT.md`：小写 `http_proxy`、各 scheme 的代理、`ALL_PROXY`、`NO_PROXY` 及大小写/CIDR；`CURL_HOME`、`XDG_CONFIG_HOME`、`HOME`、`USERPROFILE`、`APPDATA`、`NETRC`；`CURL_CA_BUNDLE`、`SSL_CERT_DIR`、`SSL_CERT_FILE`、`CURL_SSL_BACKEND`、`SSLKEYLOGFILE`、`QLOGDIR`、`COLUMNS`、VMS 的 `SHELL`；调试变量另按编译条件核对 | 未实现；文档与源码逐项比对未完 |
| X：输出与退出 | `_OUTPUT.md`、`_PROGRESS.md`、`_EXITCODES.md`、`src/tool_writeout.c`：字节、头、进度、TTY、诊断、trace、写出变量/JSON、文件副作用、各阶段及多 URL 的退出码 | H01、R01 至 R05 覆盖部分 body、stderr 与退出码；进度、头输出、trace、诊断精确字节和其他退出场景未验证或未实现 |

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

运行回环：从包仓根运行 `cx ports/curl/tests/check-curl.cx --`，结果 `CHECK_CURL failed=0 passed=46`；追加 `--oracle "$REFERENCE"` 对照上面构建的固定版，结果 `CHECK_CURL failed=0 passed=79`。`relative` 同时打印请求原始字节，标为 `WIRE`。测试不依赖系统 curl，无外网，记录夹具与临时目录清理。

原样复现：在固定版源码的 `tests/` 下运行 `/usr/bin/perl runtests.pl -c "$REFERENCE" 11 25 274`；参考原行 `TESTDONE: 3 tests out of 3 reported OK: 100%`。再用 `/usr/bin/perl runtests.pl -a -vc "$REFERENCE" -c "$ADAPTER" 11 25 274`。适配器仅将单独的 `--version` 交给固定版提供夹具所需元数据；其他参数用 `exec "$CX_BINARY" "$@"` 原样转交 cx，不借参考二进制执行测试传输。端口原行 `TESTDONE: 0 tests out of 3 reported OK: 0%`；三项均报 `protocol FAILED!` 和 `Returned: 2`。最小工具级复现是 `cx ports/curl/curl.cx -- -q http://127.0.0.1/`；runner 的完整命令还注入 `--output`、`--include`、`--trace-ascii` 和 `--trace-time`，这些 CLI 能力尚未实现，原样运行没有请求字节。不能将该结果归因为夹具，也不能给下节的头差异算原样失败原因。

## 线上请求差异和库接口缺口

本地回环 `relative` 是最小字节复现：一个带相对 Location 的响应、两个 GET、同一个监听端。以下为一次实际抓取，`\r\n` 表示原始分隔字节：

| 客户端 | 首个请求字节 |
|---|---|
| cx，78 字节 | `GET /stage/old?drop=yes HTTP/1.1\r\nHost: 127.0.0.1:46741\r\nConnection: close\r\n\r\n` |
| 固定版，97 字节 | `GET /stage/old?drop=yes HTTP/1.1\r\nHost: 127.0.0.1:46741\r\nUser-Agent: curl/8.23.0\r\nAccept: */*\r\n\r\n` |

`User-Agent`、`Accept` 的默认值归端口；`pkgs/http/httpc.cx` 的 `hc_build_request` 在调用方未提供 Connection 时自动写 `Connection: close`，无法借 `HcReq.hdrs` 表达省略字段。建议库增加请求级连接声明策略（默认保持既有行为，另允许省略或按请求指定），由库的回环断言验证实际字节。`hc_stream` 每次建立并关闭 socket；可复用方案是单独的有界 HTTP 会话 API，只有完整读完可复用的响应、相同源和策略、对端未要求关闭时才允许复用。收到回调取消、分帧异常、空闲超时或连接关闭时丢弃连接，不给新请求误用。连接复用为源码证据，未拿本地强制关闭夹具当作实测。原样 `--include` 还需要可选的完整响应头块接口（含状态行和结束行）；默认回调合同保持不变。以上不在端口复制协议栈。

待验证：完整 URI/重复 Location 差异，HTTPS 和其他协议、POST 方法变化、凭据转发、`--follow`、`--location-trusted`、`--proto-redir`，以及全量测试和其他平台。本阶段只增加 GET 重定向，不报告总体百分比。
