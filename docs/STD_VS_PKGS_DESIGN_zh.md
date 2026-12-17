# 设计权衡：`std/` 与 `pkgs/` 分层对比 Rust / Node.js / QuickJS / Python

英文原版：[STD_VS_PKGS_DESIGN.md](STD_VS_PKGS_DESIGN.md)。

> **说明（2026-12-17）**：`unisacc` 已下架封存，由 [cx](https://github.com/partnernetsoftware/cx) 取代。下文 `unisacc.com` 请读作 `cx.com`；`unisacc/cx/` 镜像已不存在（cx 以 `std.lock.tsv` 钉 `std/`）。本文保留为设计记录。

## 1. 架构概述

`cx-pkgs` 将库代码划分为两层：

- **`std/`**（`sys`、`mem`、`text`、`core`、`stream`）：`unisacc.com` 产品闭包库层的上游。产品闭包另含 `runtime`、`compiler`、`driver`（不在 `std/`），且 `std/sys` 中包含 C 源码（`lnx-x86_64.c`）。目标是与 `unisacc/cx/` 保持逐字节镜像（当前镜像于冻结提交 `2509d4acf`，两次同步之间两侧可能不同）。`std/` 的自动镜像校验（含 `120000` 符号链接 `text/mem -> ../mem`、`core/mem -> ../mem`）尚未随本仓提供；现有 pin 验证器仅认 `100644` 普通文件。
- **`pkgs/`**（`argx`、`crypto`、`fmt`、`http`、`log`、`mail`、`net`、`proc`、`sec`、`sqlite`、`tsvx`、`workspace`）：不内含于 `unisacc.com` 的外围应用库包。`unisacc` 中通过两套独立机制使用：`build/ext-package-pins.tsv` 按 commit OID 与逐文件 SHA-256 清单钉住消费的包（当前 3 行：`argx`、`sqlite`、`tsvx`）；`cxroot.tsv` 另行负责命名空间前缀到本地目录的映射。

## 2. 横向对比

| 维度 | `cx-pkgs` (`std/` + `pkgs/`) | Rust (`std` + Cargo/crates.io) | Node.js (`node:*` + npm) | QuickJS (`std`/`os` + 外部库) | Python (stdlib + PyPI) |
|---|---|---|---|---|---|
| 核心库层 | 5 包 `std/` 作为 `unisacc.com` 库层上游 | `core`/`alloc`/`std` 随 `rustc` sysroot | `node:*` 内置模块（V8 + libuv + OpenSSL） | 精简 ES2023 引擎 + `std`/`os` C 模块 | 随 CPython 分发的宽泛标准库 |
| 扩展包机制 | 显式 `build/ext-package-pins.tsv`（现 3 行）+ `cxroot.tsv` | `Cargo.toml` + `Cargo.lock` + crates.io | `package.json` + 锁文件（含 `integrity` 哈希）+ `node_modules` | 手工集成 C/JS | `pip`（`--require-hashes`）/ `uv` 锁文件 + PyPI |
| 跨目标模型 | 设计意图：`std/sys` 隔离 6 目标，上层禁裸 libc 与 `#if` | LLVM + target triple + `libc`/平台 crate | 按 OS/架构分发运行时 + 原生扩展（`node-gyp`） | 可移植 C99 引擎，宿主绑定各异 | CPython C-API + 平台 wheel |
| 离线校验与构建 | commit OID + 逐文件 SHA-256 清单；校验与构建期零网络；无安装脚本 | `Cargo.lock` 哈希 + `cargo vendor`；构建期可运行 `build.rs` | 锁文件 `integrity` 哈希 + 离线缓存；存在生命周期/安装脚本 | 手工 vendor；无统一 pin 格式 | `--require-hashes` / `uv` 锁文件 + 本地 wheelhouse；原生 wheel 随 OS/libc 变化 |
| 依赖求解 | 无（扁平 `cxroot.tsv` 前缀映射 + 显式 pin） | 回溯式 semver 求解 + feature 合并；允许多主版本共存 | semver 求解；经嵌套 `node_modules` 允许多版本共存 | 无 | 完整求解（`pip`/`uv`）；单环境单活跃版本 |

## 3. 权衡：优势

(1) **核心库面受控**：
将外围应用包（`http`、`mail`、`sqlite`、`net`、`crypto` 等）放在 `pkgs/`，使 `unisacc.com` 库层聚焦于 `std/`（`sys`、`mem`、`text`、`core`、`stream`），外围包演进不改动编译器闭包。

(2) **显式离线钉住且无安装脚本**：
经 `build/ext-package-pins.tsv` 钉住的包按精确 commit OID 与逐文件 SHA-256 清单校验，校验与构建期零网络访问，且无包安装期脚本。

(3) **单一 `std/` 上游兼顾自包含构建**：
在 `cx-pkgs` 维护 `std/` 并镜像至 `unisacc/cx/`，既保留单一上游仓，又允许 `unisacc` 直接从本仓源树自包含构建。

(4) **`std/sys` 边界隔离移植性（设计意图）**：
将平台 `#if` 分支与裸 libc/POSIX 调用限定在 `std/sys`，旨在让上层 `std/` 与 `pkgs/` 代码面向 Linux/macOS/Windows 的 x86_64/arm64 移植，而无需按平台维护原生扩展构建链。

## 4. 权衡：代价与局限

(1) **镜像同步与验证器维护成本**：
维护 `cx-pkgs/std/` 与 `unisacc/cx/` 同步需要严格纪律（先改 `std/`，禁止直改 `cx/` 镜像），验证器需补齐 `120000` 符号链接支持，且 `std/` 每次改动都需配合产品身份（SID，源码身份摘要）核验与重建周期。

(2) **无自动传递依赖求解与多版本共存**：
与 Cargo 或 npm 不同，`cxroot.tsv` 将每个命名空间前缀扁平映射到单一目录，无法自动让同一包的两个不兼容版本共存，传递依赖必须显式声明并钉住。

(3) **默认内置应用库面较小**：
常见应用能力（`http`、`mail`、`sqlite`、`crypto`、`fmt`）位于 `pkgs/`，需要显式 pin 与 `cxroot.tsv` 映射，不像 Python 或 Node.js 默认内置。

(4) **无 Cargo 式 feature 裁剪代数**：
`#pragma cx use` 直接按源码文件解析，不提供条件 feature 合并机制。

(5) **核心改动两段式节奏**：
涉及编译器或运行库内部的 `std/core`、`std/sys` 改动需走两步同步（`cx-pkgs/std/` -> `unisacc/cx/` 镜像 -> 重建与资格验收），节奏慢于单仓原地修改标准库。
