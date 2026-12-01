# 设计说明：`std/` 与 `pkgs/` 分层对比 Rust / Node.js / QuickJS / Python

英文原版：[STD_VS_PKGS_DESIGN.md](STD_VS_PKGS_DESIGN.md)。

## 1. 架构定位

`cx-pkgs` 将全部库代码硬切分为两层：

- **`std/`**（`sys`、`mem`、`text`、`core`、`stream`）：编译进单文件 APE 产品 `unisacc.com` 闭包的核心库包。`unisacc/cx/` 为其逐字节镜像，按 SHA-256 与 git 模式（`100644` 及 `120000` 符号链接 `text/mem -> ../mem`、`core/mem -> ../mem`）校验。
- **`pkgs/`**（`sqlite`、`argx`、`tsvx`、`net`、`http`、`crypto`、`textx` 等）：**不**内含于 `unisacc.com` 的外围应用库包。消费方按需通过内容寻址 pin 表（`build/ext-package-pins.tsv` + `cxroot.tsv`）显式引入。

## 2. 横向对比

| 维度 | `cx-pkgs` (`std/` + `pkgs/`) | Rust (`std` + Cargo/crates.io) | Node.js (`node:*` + npm) | QuickJS (`std`/`os` + 外部库) | Python (stdlib + PyPI) |
|---|---|---|---|---|---|
| 核心闭包 | 极简 5 包 `std/` 编入 `unisacc.com` | `core`/`alloc`/`std` 随 `rustc` sysroot | 庞大 `node:*` 运行时（V8 + libuv + OpenSSL） | 极小 ES2023 引擎 + `std`/`os` C 模块 | 庞大“自带电池”标准库 |
| 扩展包机制 | 显式 commit + 逐文件 SHA-256 pin（`pkgs/`），离线优先 | `Cargo.toml` + `Cargo.lock` + crates.io | `package.json` + 锁文件 + `node_modules` | 手工集成 C/JS 或宿主绑定 | `pip`/`uv` + `venv` + PyPI |
| 跨目标模型 | `std/sys` 隔离 6 目标，上层禁裸 libc | LLVM + target triple + `libc`/平台 crate | 按宿主 OS/架构分发运行时 | 可移植 C99 引擎，宿主扩展不统一 | CPython C-API + 平台 wheel |
| 离线可复现性 | 内容寻址 SHA-256，零网络依赖 | `Cargo.lock` + vendor 后高 | 中（传递树深、含安装脚本） | 手工 vendor 后高，但缺统一 pin 规范 | 中（C 扩展/glibc 差异大） |
| 依赖求解 | 无（扁平显式 `cxroot.tsv` + pin 表） | 完整 SAT/semver 求解 + feature 合并 | semver 求解（允许多版本共存） | 无 | 完整求解（`pip`/`uv`） |

## 3. 优点

(1) **极小核心闭包与零外部依赖（优于 Node.js / Python）**：
`unisacc.com` 只内含 5 个极简 `std/` 包，避免 Node.js 数十 MB 运行时与 Python 标准库膨胀；HTTP、SQLite、TLS 等应用协议留在 `pkgs/` 独立演进，不拖累编译器体积与自举闭环。

(2) **强离线可复现、无依赖树爆炸（优于 Node.js / Python，看齐 vendor 后的 Rust）**：
`pkgs/` 全部按精确 commit OID 与逐文件 SHA-256 钉住，无安装期脚本、无 `node_modules` 式深层传递爆炸，适合受控/离线构建环境。

(3) **逐字节镜像消除编译器与标准库漂移（优于 QuickJS / 嵌入式分支）**：
`std/` 在 `cx-pkgs` 维护并逐字节镜像至 `unisacc/cx/`，既保持 `unisacc` 单仓自包含构造能力，又避免各宿主各自魔改 `std`/`os` 导致的隐性分叉。

(4) **`std/sys` 单点隔离 6 目标移植性**：
上层与 `pkgs/` 禁止直调 libc/POSIX 及平台 `#if`，通过 `std/` 约束即可跨 Linux/macOS/Windows x86_64/arm64，无需 Python 的平台 wheel 或 Node.js 的 `node-gyp` 原生编译链。

## 4. 缺点与权衡

(1) **镜像同步与验证器维护成本（高于 Rust / Python / Node.js）**：
`cx-pkgs/std/` 与 `unisacc/cx/` 之间需严格遵守“先改上游、再同步镜像、禁直改镜像”，验证器还需处理 `120000` 符号链接，且每次 `std/` 变更都伴随同步与 SID 核验开销。

(2) **缺少自动传递依赖求解与多版本共存（弱于 Cargo / npm / pip）**：
`cxroot.tsv` 将命名空间前缀扁平映射到单一目录，无法自动处理菱形依赖或同一包多版本共存，传递依赖必须显式声明并钉住。

(3) **开箱即用能力较弱（弱于 Python / Node.js）**：
与 QuickJS 和精简版 Rust `std` 类似，HTTP/JSON/正则/SQLite 等常见应用能力需额外 pin `pkgs/`，不如 Python/Node.js 开箱即用。

(4) **源码级 `#pragma cx use` 缺少编译期借用检查与 feature 代数（弱于 Rust）**：
当前依赖运行期句柄校验而非 Rust 编译期所有权检查，也没有 Cargo 式的条件 feature 裁剪机制。

(5) **核心 ABI/编译器协同改动周期更长**：
涉及 `std/core` 或 `std/sys` 与编译器内部耦合的改动需走两段同步（`cx-pkgs/std/` -> `unisacc/cx/` 镜像 -> 重建与资格验收），节奏慢于单仓直接修改。
