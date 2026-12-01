# cx-pkgs

[English](README.md) | 中文

`partnernetsoftware/cx-pkgs` 是面向 `.cx` 生态的**扩展应用库包注册表与源码托管仓**（与编译器主仓 `unisacc` 解耦，独立版本演进）。

## 分层定位

- **L0 核心库包**（不在本仓）：内置于 `unisacc.com`（`sys.*`、`text.*`、`mem.*`）。
- **L1 官方标准扩展包**（本仓 `pkgs/`，领域无关通用件）：
  - `http.*`：`httperr` / `httpurl` / `httpsse` / `x509chain` / `tlsconn` / `httpc` / `https` / `pageclass`
  - `net.*`：`ws`（RFC 6455 WebSocket）
  - `sec.*`：`redact`（日志/URL/凭据脱敏）
  - `workspace.*`：`cxrootwalk`（向上探测 `cxroot.tsv`）
  - `fmt.*`：`numfmt`（数值/紧凑单位格式化）
  - `proc.*`：`psparse` / `sysprofile`（进程与系统负载/内存输出解析）
  - `log.*`：`errormon`（严重度分类、告警映射与 JSONL 错误日志）
- **L2 社区 / 行业扩展包**（后续开放）：垂直领域扩展，统一登记于 `index.tsv`。

## 事实表与校验

- 唯一包索引：`index.tsv`（`pkg / ver / tier / min_core / sha256 / path / deps / desc`）。
- 校验入口：
  ```bash
  cx tools/verify-index.cx --
  cx pkgs/http/check-httpurl.cx --
  cx pkgs/http/check-httpsse.cx --
  cx pkgs/http/check-httpc.cx --
  cx pkgs/http/check-pageclass.cx --
  cx pkgs/net/check-ws.cx --
  cx pkgs/sec/check-redact.cx --
  cx pkgs/proc/check-psparse.cx --
  cx pkgs/proc/check-sysprofile.cx --
  cx pkgs/log/check-errormon.cx --
  ```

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

`std/` 存放编译进 `unisacc.com` 产品闭包的核心库包（`sys`、`mem`、`text`、`core`、`stream`）上游源码，`unisacc` 仓的 `cx/` 目录为其逐字节镜像。详细英文说明见 [std/README.md](std/README.md)。

- **与 `pkgs/` 的区别**：`pkgs/` 为按需 pin 的外围扩展包；`std/` 随 `unisacc.com` 产品闭包发布并逐字节镜像至 `unisacc/cx/`。
- **改动流程**：所有改动必须先在 `std/` 完成，再同步至 `unisacc/cx/` 镜像；不得直接修改镜像。
- **符号链接约定**：`std/text/mem` 与 `std/core/mem` 保留 git 模式 `120000` 符号链接，指向 `../mem`（与 `unisacc/cx/` 一致）。
- **检查位置**：当前不随 `std/` 发布 `check-*.cx`，现有测试批仍保留在 `unisacc` 仓的 `tools/check-*.cx` 与 `tests/`。

## 迁移自 `unisacc` 的扩展包与 pin 计划（`v0.1.17` / MIG-CD）

以下扩展包镜像自 `unisacc/ext/`，**计划于 `v0.1.17`（MIG-CD）落库 pin**（尚未落库；当前 `unisacc` 仅 pin 了 `argx`、`sqlite`、`tsvx`），届时由 `build/ext-package-pins.tsv`、`build/ext-package-files/<pkg>.tsv` 及 `tools/ext-package-pin.cx` 离线校验：

- **`pkgs/os`**（`osx.cx`、`utc.cx`）：OS 辅助与 UTC 时间工具。计划于 `v0.1.17`（MIG-CD）以 `scope=chain` pin 至 `ext/os`（`build/ext-package-pins.tsv` 与 `build/ext-package-files/os.tsv`）。
- **`pkgs/path`**（`path.cx`）：跨平台路径处理工具。计划于 `v0.1.17`（MIG-CD）以 `scope=chain` pin 至 `ext/path`（`build/ext-package-pins.tsv` 与 `build/ext-package-files/path.tsv`）。
- **`pkgs/net`**（`addr.cx`、`sock.cx`、`tcp.cx`、`udp.cx`、`unix.cx`、`resolve.cx`、`httpd.cx`，以及 `ws.cx`、`check-ws.cx`）：基础网络原语、HTTP 服务端与 WebSocket 支持。计划于 `v0.1.17`（MIG-CD）以 `scope=chain` pin 至 `ext/net`（`build/ext-package-pins.tsv` 与 `build/ext-package-files/net.tsv`）。
- **`pkgs/fsx`**（`fs.cx`，含 `120000` 符号链接 `path -> ../path`）：扩展文件系统工具。计划于 `v0.1.17`（MIG-CD）以 `scope=chain` pin 至 `ext/fsx`（`build/ext-package-pins.tsv` 与 `build/ext-package-files/fsx.tsv`）。
- **`pkgs/textx`**（`build.cx`、`chunked.cx`、`inflate.cx`、`isotime.cx`、`json.cx`、`num.cx`、`regex.cx`）：文本、JSON、HTTP 分块、inflate、ISO-8601 时间、数值与正则工具；`deflate` 留在 `unisacc` core，不在 `pkgs/textx` 中。计划于 `v0.1.17`（MIG-CD）以 `scope=chain` pin 至 `ext/textx`（`build/ext-package-pins.tsv` 与 `build/ext-package-files/textx.tsv`）。
- **`pkgs/sysx`**（`childdepth.cx`、`exec.cx`、`linuxns.cx`、`processcore.cx`、`process.cx`、`process_group.cx`、`process_group_osx.cx`、`reaper.cx`、`run.cx`、`trace.cx`、`README.md`）：进程、命名空间与执行辅助（11 个常规文件）。计划于 `v0.1.17`（MIG-CD）以 `scope=kernel` pin 至 `ext/sysx`（`build/ext-package-pins.tsv` 与 `build/ext-package-files/sysx.tsv`）；6 个本地 alias 符号链接保留在 `unisacc/ext/sysx` 本地，不入本仓也不入 pin 清单。
