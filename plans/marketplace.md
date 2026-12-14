# `cx-pkgs` Marketplace Plan (`plans/marketplace.md`)

状态：r5（按董事长“开源、零运维”定位收窄，待 `2:ompcdx2` 增量核对后入仓）
基线：`partnernetsoftware/cx-pkgs` @ `9c0bb6f`（`index.tsv` 60 条目快照采自 `9398c61`），对齐 `partnernetsoftware/cx` `prd.md`（P2/P3/R/D9）与 `docs/CLI-AND-PKG-SPEC.md`。

**定位与原则**：`cx` 是 `openc99`（公司 PNS 的主力开源产品）的源码仓，`cx-pkgs` 是库包、移植工具及应用的源码仓；`cx.com` 内置包管理子命令（走 `bun` 式的单二进制一体化路线）。本项目坚持**开源、零运维**：不建独立注册表服务、不设账号系统、不承诺 SLA、不花精力运营外部大市场；`cx-pkgs` 的开发精力与优先级**首先服务公司自己的产品线**（`bbt-zgrid`、`moltbaby`、`company-dev-hub` 工具）。

---

## 1. 依赖管理（与 `cx` PRD P3 严格对齐）

- **唯一工具链**：全部由 `cx` 主仓 `cli/` 承担，不另起一套包管理器。现行 `cx pkg` 仅实现 `fetch` / `check` / `update`；下文 `cx pkg <init|add|remove|lock|verify|vendor>` 均为 P3 **规划中**命令，清单与锁文件格式沿用 `docs/CLI-AND-PKG-SPEC.md` 第 3 节：
  - `cx.toml`（人工维护）：`[package]`（`name`/`version`/`min_cx`）、`[dependencies]`（官方 L1 包沿用 `docs/CLI-AND-PKG-SPEC.md` 写 `pkg = "ver"`；外部第三方包的 Go modules 式直接引用 `git URL + 40 位 commit + sha256` 为本计划**新增规划语法**，非现行 `CLI-AND-PKG-SPEC.md` 已有语法）。
  - `cx.lock`（机器生成，严格排序 TSV，`CXLOCK1` 头）：`pkg\tver\tregistry\tcommit\tpath\tsha256\tdeps`。
  - 本地缓存：`~/.cache/cx/pkgs/<sha256>/`；单文件脚本支持头部 `// cx:dep pkg@ver`；气隙/金融生产模式支持 `cx pkg vendor` + `cx pkg verify --offline` 双哈希校验。
- **与 `cx` PRD 排期对齐**（`prd.md` 第 6.1–6.2 节，具体版本号以 `cx` `prd.md` 6.1 为准，由 `agy-pm` 统筹排期，本计划不替主仓定版本）：
  - **M0（`cx-pkgs` 侧先行，不依赖主仓）**：迁移 `tools/verify-index.cx` 及消费者、升级 `index.tsv`、建立 `yanked.tsv`、完成首批 L1 样板闭环与静态目录生成器 `tools/gen-catalog.cx`。
  - **M1（`P3-S1`：离线工作区与锁文件）**：`cx` 主仓落地 `cx.toml` 解析、`cx pkg lock` / `cx pkg verify --offline` / `cx pkg vendor`（离线与本地 `$CX_PKGS` 优先，不依赖网络栈 N2/N3）。
  - **M2（`P3-S2`：在线拉取与缓存）**：随 `cx` 主仓 N2 TLS + N3 HTTP 落地后，实现 `cx pkg add` / `cx pkg remove` 在线拉取、Go modules 式外部 git URL + commit + sha256 直接引用与 `~/.cache/cx/pkgs/<sha256>/` 自动缓存，并对接 D9 共享 AOT 缓存（`--thin`）。
  - **M3（`P3-S3`：静态目录查询）**：支持 `cx pkg search` / `cx pkg info` 查询 `cx-pkgs` 静态目录。

---

## 2. 注册表（`cx-pkgs` 仓本身与 `index.tsv`）

- **零运维注册表**：注册表就是 `partnernetsoftware/cx-pkgs` 仓库本身（`index.tsv` + 固定 commit），**不建独立服务端、不设账号、不承诺 SLA**。
- **只列 L1 官方包**：`index.tsv` 仅收录公司维护的 L1 包（`pkgs/`、`ports/`、`apps/`）；外部第三方包不收录进 `index.tsv`，由用户在 `cx.toml` 中按 Go modules 方式直接引用。
- **表结构演进与迁移前提**：当前 `cx-pkgs/index.tsv`（60 条目）为 8 列：`pkg\tver\ttier\tmin_core\tsha256\tpath\tdeps\tdesc`。规划演进至 11 列（保留前 8 列含义与顺序，追加 `kind`、`license`、`status` 三列；无需外部 `source` 列）：
  - **迁移前提（不可直接追加）**：现行 `tools/verify-index.cx:30` 对 43 字节表头含末尾 NUL 做 `strncmp(..., 45)` 精确匹配（表头追加 `\t` 会直接拒绝），且当前仅按单文件计算哈希、不支持目录树摘要。因此 M0 必须先迁移 `tools/verify-index.cx` 及所有 `index.tsv` 消费者，使其同时支持 8 列与新列格式及目录树摘要，并补齐双格式测试后再切表。

| 列序 | 列名 | 含义与约束 |
|---|---|---|
| 1–8 | `pkg` `ver` `tier` `min_core` `sha256` `path` `deps` `desc` | 保持现行含义：`pkg` 唯一名（库 `ns.mod`、工具 `port.<name>`、应用 `app.<name>`）；`ver` SemVer；`tier` 恒为 `L1`；`min_core` 最低 `cx` 版本；`sha256` 文件或确定性目录树摘要；`deps` 逗号分隔或 `-`。 |
| 9 | `kind` | `lib`（库包 `pkgs/`）、`port`（净室 CLI `ports/`）、`app`（应用 `apps/`）。 |
| 10 | `license` | SPDX 表达式（L1 统一为 `MIT OR Apache-2.0`）。 |
| 11 | `status` | `active` / `deprecated` / `yanked`（撤回原因记入 `yanked.tsv`）。 |

---

## 3. L1 官方标准与外部包直接引用（无 L2 社区准入）

- **L1（公司维护，唯一收录于 `index.tsv`）**：
  - 存放于 `cx-pkgs` 仓内 `std/`、`pkgs/`、`ports/`、`apps/`。
  - 流程：2:cc 设计评审 + `2:ompcdx2` 独立预签 + 集成窗口合入。
  - 硬规矩：仅 `#pragma cx use`，禁 `#include`（L0 `std/include-l0.tsv` 与 `pkgs/include-exempt.tsv` 例外）；禁裸 `__syscallN`；测试与脚本仅用 `.cx`。
  - 矩阵与测试：通过 `{lnx, osx, win} x {x86_64, arm64}` 六目标交叉编译，核心路径须原生 CI 实测（未测永不标 PASS）；每个包自带 `tests/check-*.cx` 在空 `HOME`、清代理、无外网沙箱内全绿；`ports/` 与 `apps/` 必填 `COMPATIBILITY.md`。
- **外部包（取消 L2 社区准入，改用 Go modules 式直接引用）**：
  - 任何人均可将包托管在自己的 git 仓库中，用户在 `cx.toml` 中通过 `git URL + 40 位 commit + sha256` 直接引用。
  - **不审核、不收录、不背书**：公司不对外部包做审核、不收录进 `index.tsv`、不提供背书。
  - **命名空间保留**：`std.*`、`sys.*`、`cx.*`、`port.*` 为官方保留命名空间，禁止外部包同名覆盖。

---

## 4. 来源与安全（零运维签名）

1. **内容寻址与双哈希**：每个 L1 条目在 `index.tsv` 与 `cx.lock` 中锁定 `sha256`（单文件为文件 SHA-256；多文件目录为确定性排序的树清单 SHA-256，复用 `fsx_tree_sha256` 语义）；外部包在 `cx.toml` / `cx.lock` 中强制锁定 40 位 commit + `sha256`。
2. **零运维自动签名**：
   - 当前 `cx` 签发工作流（`release/signing-policy.json`）只签 PE 可执行文件、未提供 `index.tsv` / `yanked.tsv` 等数据文件签名。
   - 数据文件签名**只采用零运维方案**：在 CI 中自动生成（例如 GitHub Artifact Attestations），**不引入任何需要人工保管或轮换的静态密钥**。
   - **过渡方案（明确为过渡）**：在 `cx` 端 attestation 验签落地之前，依靠 **HTTPS + 锁定 40 位 commit + `sha256`** 保证完整性。
3. **防投毒与零安装脚本**：保留官方命名空间禁止覆盖；禁止构建期自动执行任意安装脚本（零 `postinstall` 攻击面）。
4. **漏洞撤回（`yanked.tsv`）**：独立表 `yanked.tsv`（`pkg\tver\tdate\treason\tadvisory\treplacement`）记录已撤回的 L1 版本；`index.tsv` 对应行标 `status=yanked`，新建 `cx.lock` 拒绝，已有锁文件在 `cx pkg verify` 时告警并提示升级。

---

## 5. 应用分发（`apps/`）

1. **单文件 APE 打包**：`apps/<name>` 使用 `cx build` 编译 5 切片（`win/x86_64`、`lnx/x86_64`、`lnx/arm64`、`osx/x86_64`、`osx/arm64`），经 `tools/ape-pack.cx` 打包为单文件 `<app>.com`（零运行时依赖、字节可复现）。
2. **Windows 公司签名策略**：严格复用 `cx` 主仓 `release/signing-policy.json`（Azure Artifact Signing，发布者 `PARTNERNET SOFTWARE PTY LTD`，`minicon-public`，两阶段 `sign-only` -> `publish`，仅从 `main` 触发，绝不在 tag ref 上运行）。
3. **更新机制（规划中）**：规划与 `cx self-update` 同构——每个应用随发布附带 `SHA256SUMS.txt` 与 CI attestation，下载校验后原子替换并保留上一版本用于回滚。

---

## 6. 发现与展示（`openc99.com` 纯静态目录）

- **单一真相源**：`cx-pkgs/index.tsv` + 各包 `COMPATIBILITY.md` / `README.md`。
- **自动生成纯静态目录**：纯 `.cx` 工具 `tools/gen-catalog.cx` 从 `index.tsv` 与 `yanked.tsv` 自动生成静态目录，发布至 `openc99` 仓并由 `openc99.com` 静态展示。
- **零交互运维**：`openc99.com` **仅放静态目录，不设评论、不设账号、不设任何外部提交入口**。

---

## 7. 许可证政策与支持政策

1. **L1 许可证**：`cx-pkgs` 仓内全部代码（`std/`、`pkgs/`、`ports/`、`apps/`）统一采用 **`MIT OR Apache-2.0`** 双许可（与 `THIRD_PARTY.md` 一致）。
2. **`ports/` 净室重写规范**：严禁复制、翻译或参照任何 GPL / LGPL / AGPL 源码；仅依据公开标准规范（POSIX.1、RFC 等）与黑盒行为测试净室重写，并在 `THIRD_PARTY.md` 显式声明。
3. **支持政策**：本项目完全开源，**按现状（as-is）提供**；GitHub Issue 与 PR 视公司产品线精力与需求酌情处理，**不承诺任何响应时间或维护 SLA**。

---

## 8. 优先级与首批样板（服务公司产品线优先）

`cx-pkgs` 的开发排序与样板选择**首先服务公司自己的产品线**（`bbt-zgrid`、`moltbaby`、`company-dev-hub` 工具）：

| 优先级 | 类型 | 样板 | 现有基础 | 闭环目标 |
|---|---|---|---|---|
| 1 | 库包 (`lib`, L1) | `archive.tar` + `http.httpurl` | `http.httpurl` 已登记于 `index.tsv`；`archive.tar` 已有 `pkgs/archive/tar.cx`（当前仅在 `deps` 中被引用，`index.tsv` 首列尚未登记） | **M0** 仅将 `archive.tar` 补登至 `index.tsv`（不依赖主仓）；**M1** 主仓落地 P3-S1 后验收 `cx.toml` + `cx.lock` 依赖声明与 `cx pkg verify --offline` |
| 2 | 移植工具 (`port`, L1) | `port.jq`（基于 `ports/jq-lite` 扩充） | 公司脚本里高频使用的 JSON 工具（服务 `moltbaby` 与 `company-dev-hub` 脚本去外部依赖） | 净室扩充常用过滤器/对象构造/管道，补齐离线测试与 `COMPATIBILITY.md` |
| 3 | 移植工具 (`port`, L1) | `port.tar` (`ports/tar/tar.cx`) | r2 (`bc7267bf`) 已过 Linux 复签（`-c`/`-x`/`-t`、权限延迟逆序恢复、路径穿越/符号链接负控） | 补齐跨目标 `std/sys/fs` 兼容后过六目标矩阵，作为具备 `COMPATIBILITY.md` 与安全负控的净室 POSIX 工具样板（延续 `curl`/`diff`/`jq-lite` 兼容文档体例） |
| 4 | 完整应用 (`app`, L1) | `app.ujs` (`apps/ujs`) | 已在 `cx-pkgs/apps/ujs` | 走通 `cx build` 5 切片 APE 打包、`release/signing-policy.json` Windows 签名链路与 `openc99.com` 静态目录展示 |
