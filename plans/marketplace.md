# `cx-pkgs` Marketplace Plan (`plans/marketplace.md`)

状态：草案（待 2:cc 评审定稿）
基线：`partnernetsoftware/cx-pkgs` @ `9398c61`，对齐 `partnernetsoftware/cx` `prd.md`（P2/P3/R/D9）与 `docs/CLI-AND-PKG-SPEC.md`。

`cx-pkgs` 演进为 `cx` 生态的统一“库包 + 移植工具 + 应用市场”代码基与官方注册表：对内继续作为 `std/`（编入 `cx.com`）与 `pkgs/`（L1 官方扩展库）的唯一源头（`cx` 仅通过 `std.lock.tsv` 钉死单一 commit），对外承载 `ports/`（净室 CLI 工具）与 `apps/`（单文件 APE 应用）的构建、签名、目录发布与安全治理。绝不另起一套包管理器，所有拉取、锁定、离线校验全部复用 `cx` 主仓 P3 设计。

---

## 1. 依赖管理（与 `cx` PRD P3 严格对齐）

- **唯一工具链**：全部由 `cx` 主仓 `cli/` 承担，不另起一套包管理器。现行 `cx pkg` 仅实现 `fetch` / `check` / `update`；下文 `cx pkg <init|add|remove|lock|verify|vendor>` 均为 P3 **规划中**命令，清单与锁文件格式沿用 `docs/CLI-AND-PKG-SPEC.md` 第 3 节：
  - `cx.toml`（人工维护）：`[package]`（`name`/`version`/`min_cx`）、`[registries]`（默认 `default = "https://github.com/partnernetsoftware/cx-pkgs"`，可选私有 L2 注册表）、`[dependencies]`（`pkg = "ver"`）。
  - `cx.lock`（机器生成，严格排序 TSV，`CXLOCK1` 头）：`pkg\tver\tregistry\tcommit\tpath\tsha256\tdeps`。
  - 本地缓存：`~/.cache/cx/pkgs/<sha256>/`；单文件脚本支持头部 `// cx:dep pkg@ver`；气隙/金融生产模式支持 `cx pkg vendor` + `cx pkg verify --offline` 双哈希校验。
- **与 `cx` PRD 排期对齐**（`prd.md` 第 6.1–6.2 节，具体版本号以 `cx` `prd.md` 6.1 为准，由 `agy-pm` 统筹排期，本计划不替主仓定版本）：
  - **M0（`cx-pkgs` 侧先行，不依赖主仓）**：完成注册表 Schema 升级（`index.tsv` v2 字段兼容）、安全撤回表（`yanked.tsv`）、首批 L1 样板闭环与目录生成器原型。
  - **M1（`P3-S1`：离线工作区与锁文件）**：`cx` 主仓落地 `cx.toml` 解析、`cx pkg lock` / `cx pkg verify --offline` / `cx pkg vendor`（离线与本地 `$CX_PKGS` 优先，不依赖网络栈 N2/N3）。
  - **M2（`P3-S2`：在线拉取与缓存）**：随 `cx` 主仓 N2 TLS + N3 HTTP 落地后，实现 `cx pkg add` / `cx pkg remove` 在线拉取与 `~/.cache/cx/pkgs/<sha256>/` 自动缓存，并对接 D9 共享 AOT 缓存（`--thin`）。
  - **M3（`P3-S3`：目录查询与扩展注册表）**：支持 `cx pkg search` / `cx pkg info` 查询已签名目录；私有或外部 L2 注册表入口视董事长决策开放。

---

## 2. 注册表演进（`index.tsv`）

当前 `cx-pkgs/index.tsv`（60 条目）为 8 列：`pkg\tver\ttier\tmin_core\tsha256\tpath\tdeps\tdesc`。

为承载第三方 L2 包、移植工具与完整应用，规划将 `index.tsv` 演进至 12 列（`INDEX2`，保留前 8 列含义与顺序，追加 4 列）。**迁移前提（不可直接追加）**：现行 `tools/verify-index.cx:30` 对 43 字节表头含末尾 NUL 做 `strncmp(..., 45)` 精确匹配（表头追加 `\t` 会直接拒绝），且当前仅按单文件计算哈希、不支持目录树摘要。因此 M0 必须先迁移 `tools/verify-index.cx` 及所有 `index.tsv` 消费者，使其同时支持 8 列与 12 列格式及目录树摘要，并补齐 8/12 列双格式测试后，再切换 `index.tsv` 表结构。

| 列序 | 列名 | 含义与约束 |
|---|---|---|
| 1–8 | `pkg` `ver` `tier` `min_core` `sha256` `path` `deps` `desc` | 保持现行含义：`pkg` 唯一名（库 `ns.mod`、工具 `port.<name>`、应用 `app.<name>`）；`ver` SemVer；`tier` 取 `L1`/`L2`；`min_core` 最低 `cx` 版本；`sha256` 源码或包清单内容摘要；`deps` 逗号分隔或 `-`。 |
| 9 | `kind` | `lib`（库包 `pkgs/`）、`port`（净室 CLI `ports/`）、`app`（应用 `apps/`）。 |
| 10 | `license` | SPDX 表达式（如 `MIT OR Apache-2.0`、`BSD-3-Clause`、`ISC`、`Zlib`），须在白名单内。 |
| 11 | `source` | 上游/托管来源：`cx-pkgs`（仓内 L1）或 `https://github.com/<org>/<repo>@<40-hex-commit>`（外部 L2，强制钉死完整 commit，禁止浮动分支）。 |
| 12 | `status` | `active` / `deprecated` / `yanked`（撤回原因记入 `yanked.tsv`）。 |

校验工具：`tools/check-index.cx`（纯 `.cx`）校验列数、SemVer 合法性、依赖 DAG 无环、`sha256` 与实际文件一致、SPDX 许可证白名单，纳入 `cx-pkgs` 必过门禁。

---

## 3. 分级与准入（L1 官方 / L2 社区）

> [!IMPORTANT]
> **L2 对外社区开放状态：待董事长决定是否对外开放。**
> M0–M2 阶段仅推进 L1 官方包；`index.tsv` 可预留 `tier=L2` 与 `source` 字段，但在董事长明确批准前不开放 L2 外部提交与准入入口。

| 维度 | L1（官方维护，M0–M2 生效） | L2（社区/第三方，待董事长决定后启用） |
|---|---|---|
| 存放位置 | `cx-pkgs` 仓内 `std/`、`pkgs/`、`ports/`、`apps/` | 外部仓库钉死 commit（或经 PR 合入 `community/` 索引项），注册于 `index.tsv` |
| 审核要求 | 2:cc 设计评审 + `2:ompcdx2` 独立预签 + 集成窗口合入 | 至少 1 名生态维护者代码审计 + 自动化门禁全绿 + 许可证/来源核验 |
| 代码硬规矩 | 仅 `#pragma cx use`，禁 `#include`（L0 `std/include-l0.tsv` 与 `pkgs/include-exempt.tsv` 例外）；禁裸 `__syscallN`；测试与脚本仅用 `.cx` | 同左（库包与工具不得引入外部解释器或 C 头文件泄漏） |
| 六目标原生矩阵 | 必须通过 `{lnx, osx, win} x {x86_64, arm64}` 六目标交叉编译；核心路径须原生 CI 实测（未测永不标 PASS） | 必须声明支持目标子集并至少通过 `lnx/x86_64` + `lnx/arm64` 交叉编译与离线自测；声明 `win/*`/`osx/*` 者须过对应原生矩阵 |
| 离线测试 | 每个包必须提供 `tests/check-*.cx`，在空 `HOME`、清代理、无外网沙箱内运行全绿；安全敏感包须含负控（如路径穿越、超限输入） | 同左；CI 强制离线沙箱执行 |
| `COMPATIBILITY.md` | `ports/` 与 `apps/` 必填：列出支持选项、安全保证、明确非目标与平台差异；`pkgs/` 复杂模块建议提供 | 必填，含与上游行为差异、已知限制与最低 `cx` 版本 |

---

## 4. 来源与安全

1. **内容寻址与双哈希**：每个条目在 `index.tsv` 与 `cx.lock` 中锁定 `sha256`（单文件为文件 SHA-256；多文件目录为确定性排序的树清单 SHA-256，复用 `fsx_tree_sha256` 语义）。`cx pkg verify` 校验本地缓存与锁文件双一致。
2. **注册表签名（待决策项）**：
   - **现状澄清**：当前 `cx` 签发工作流（`release/signing-policy.json`）只签 PE 可执行文件、未提供 `index.tsv` / `yanked.tsv` 等注册表数据文件签名；同时 `pkgs/crypto` 当前尚无 Ed25519 验签实现。
   - **候选方案**：
     - **方案 A（受保护 GitHub `environment` Ed25519 密钥）**：签名链路简洁、签名体极小；`cx` 端需在 `pkgs/crypto` 补齐 Ed25519 验签实现。
     - **方案 B（受保护 GitHub `environment` ECDSA P-256 / RSA-PSS 密钥）**：可复用 `pkgs/crypto` 与 `http.x509chain` 演进中的 RSA/ECDSA 验签原语，减少新增密码学代码面。
     - **方案 C（GitHub Artifact Attestations / Sigstore）**：无长期静态私钥（OIDC keyless），但 `cx` 端需实现 Sigstore bundle（Fulcio 证书链 + Rekor 包含证明）离线验签，复杂度较高。
   - **决策机制**：由 `2:cc` 提出技术选型建议，涉及新增密钥或签名基础设施须经董事长批准。
   - **过渡方案（明确为过渡，非终态）**：在数据签名落地前，先以 **HTTPS 传输 + 锁定 40 位 commit + `sha256` 校验** 作为过渡机制。
3. **防投毒与防抢注**：
   - 命名空间保留：`std.*`、`sys.*`、`cx.*`、`port.*`（核心 POSIX 工具名）由 L1 独占，禁止 L2 抢注。
   - L2 包名采用 `<scope>.<name>` 或经人工审核的唯一短名，先到先审 + 相似名（typosquatting）静态检查。
   - 禁止构建期自动执行任意安装脚本（零 `postinstall` 攻击面）。
4. **漏洞撤回机制（`yanked.tsv`）**：
   - 独立表 `yanked.tsv`：`pkg\tver\tdate\treason\tcvss_or_advisory\treplacement`。
   - 撤回版本在 `index.tsv` 标记 `status=yanked`：`cx pkg add` / 新建 `cx.lock` 强制拒绝；已有 `cx.lock` 在 `cx pkg verify` 时输出显著告警并提示升级至 `replacement`；高危安全漏洞支持 `--deny-yanked` 硬失败。

---

## 5. 应用分发（`apps/`）

1. **单文件 APE 打包**：`apps/<name>` 使用 `cx build` 编译 5 切片（`win/x86_64`、`lnx/x86_64`、`lnx/arm64`、`osx/x86_64`、`osx/arm64`），经 `cx` 同款 `tools/ape-pack.cx` 打包为单文件 `<app>.com`（零运行时依赖、字节可复现）。
2. **Windows 公司签名策略**：严格复用 `cx` 主仓 `release/signing-policy.json`（Azure Artifact Signing，发布者 `PARTNERNET SOFTWARE PTY LTD`，`minicon-public` 证书配置）：
   - 两阶段控制器：`mode=sign-only` -> Defender 扫描 + 六原生单元实测 + 信任校验 -> `mode=publish`（不重编，直接发布已签名字节）。
   - 仅允许从受保护的 `main` 分支触发，绝不在 tag ref 上运行签名链；Windows ARM64 通过 x64 仿真运行已签名外层 `.com`。
3. **更新机制（规划中）**：规划与 `cx self-update` 同构——每个应用发布 `SHA256SUMS.txt` + 签名清单，客户端下载至同目录临时文件，校验 SHA-256 与签名后原子替换，保留上一版本用于一键回滚。

---

## 6. 发现与展示（对接 `openc99.com` 与 `openc99` 仓）

- **单一真相源**：`cx-pkgs/index.tsv` + 各包 `COMPATIBILITY.md` / `README.md` 为唯一数据源，绝不手工维护两份目录。
- **自动生成目录**：编写纯 `.cx` 工具 `tools/gen-catalog.cx`，从 `index.tsv`、`yanked.tsv` 与各包文档生成确定性静态清单 `catalog.json` / `catalog.tsv` 与分类页面（按 `kind`: `lib` / `port` / `app`、`tier`: `L1` / `L2`、支持目标、许可证、最新版本、测试状态徽章）。
- **发布对接**：`cx-pkgs` `main` 每次合入通过 CI 后，自动将生成的静态目录制品推送/PR 至新仓 `openc99`，由 `openc99.com` 静态站直接渲染搜索、依赖图与安装命令（`cx pkg add <pkg>` / `<app>.com` 下载链接与 SHA-256）。

---

## 7. 许可证政策

1. **默认许可**：`cx-pkgs` 仓内全部 L1 代码（`std/`、`pkgs/`、`ports/`、`apps/`）统一采用 **`MIT OR Apache-2.0`** 双许可（与 `THIRD_PARTY.md` 一致）。
2. **`ports/` 净室重写规范**：
   - 严禁复制、翻译或参照任何 GPL / LGPL / AGPL 源码（如 GNU tar、GNU grep、GNU coreutils）。
   - 仅依据公开标准规范（POSIX.1、RFC、公开文件格式规范）与黑盒行为测试净室重写，并在 `THIRD_PARTY.md` 显式声明。
3. **L2 第三方包允许的许可证白名单**（SPDX 强制校验）：
   - **允许（宽松许可）**：`MIT`、`Apache-2.0`、`BSD-2-Clause`、`BSD-3-Clause`、`ISC`、`Zlib`、`0BSD`、`BSL-1.0`、`Unlicense`、`CC0-1.0`。
   - **拒绝（传染性/专有/不明确）**：`GPL-*`、`AGPL-*`、`LGPL-*`、`SSPL-*`、`BUSL-*`、无 SPDX 标识或自定义专有条款。

---

## 8. 首批样板（3–5 个端到端闭环）

选取 4 个覆盖“库包 + 移植工具 + 完整应用”的代表样板，打通 `编写 -> 离线测试 -> index.tsv 登记 -> catalog 生成 -> 打包/发布` 完整链路：

| 类型 | 样板 | 现有基础 | 闭环目标 |
|---|---|---|---|
| 库包 (`lib`, L1) | `archive.tar` + `http.httpurl` | `http.httpurl` 已登记于 `index.tsv`；`archive.tar` 已有 `pkgs/archive/tar.cx`（当前仅在 `deps` 中被引用，`index.tsv` 首列尚未登记） | M0 先将 `archive.tar` 补登至 `index.tsv`，验证 `cx.toml` + `cx.lock` 声明依赖、传递依赖解析与 `cx pkg verify --offline` |
| 移植工具 (`port`, L1) | `port.tar` (`ports/tar/tar.cx`) | r2 (`bc7267bf`) 已过 Linux 复签（`-c`/`-x`/`-t`、权限延迟逆序恢复、路径穿越/符号链接负控） | 补齐跨目标 `std/sys/fs` 兼容后过六目标矩阵，作为具备 `COMPATIBILITY.md` 与安全负控的净室 POSIX 工具样板（延续 `curl`/`diff`/`jq-lite` 兼容文档体例） |
| 移植工具 (`port`, L1) | `port.jq`（基于 `ports/jq-lite` 扩充） | 公司脚本里高频使用的 JSON 工具 | 净室扩充常用过滤器/对象构造/管道，服务 `moltbaby` 与 `company-dev-hub` 脚本去外部依赖 |
| 完整应用 (`app`, L1) | `app.ujs` (`apps/ujs`) | 已在 `cx-pkgs/apps/ujs` | 走通 `cx build` 5 切片 APE 打包、`release/signing-policy.json` Windows 签名链路与 `openc99.com` 目录展示 |
