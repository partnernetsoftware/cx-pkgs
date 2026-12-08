# port-cx: 在 cx-pkgs 新增或修改移植

适用: 往 `ports/` 加经典工具端口,改现有端口的语义或检查,登记原生矩阵。

## 流程

1. 选型并查重: 先看 `tools/ports.tsv` 和 `ports/` 是否已有同名或同功能端口。
2. 生成骨架: `cx tools/new-port.cx -- --write <name> --batch <batch>`。它会建端口、红着的检查、README,并追加登记行。
3. 实现端口: 字节语义、C locale、显式上限;大缓冲放静态区。
4. 写用例: `ports/<name>/tests/check-<name>.cx` 只用 `tools/port-harness.tmpl` 的 `ph_begin/ph_run/ph_end`;参数写进 `char *NAME[]` 数组。
5. 本机三驱动: 用 `cx`、`gcc_cx.com`、`clang_cx.com` 分别构建端口和检查,运行检查并传端口绝对路径。
6. 过本地门: `cx tools/check-port-args.cx --`、`cx tools/check-port-stack.cx --`、`cx tools/check-port-harness.cx --`、`cx tools/check-port-registry.cx --`、`cx tools/check-skill.cx --`。
7. 登记批次: 改 `tools/ports.tsv`;运行 `cx tools/gen-ports-workflow.cx -- --write` 重算批次数组;矩阵三行仍手加,`check-port-registry` 判错。
8. 矩阵: 手动 dispatch `Ports native`;记录 `PORT_NATIVE ... result=PASS` 与运行号。

## 检查模板要点

- 输出 `CHECK_<NAME> passed=N failed=0`,退出码非零即红。
- 失败必须回显端口 stderr;夹具模板已做。
- 夹具块来自 `tools/port-harness.tmpl`;模板变更后运行 `cx tools/check-port-harness.cx -- --write`,不要手改副本。
- 文件输入和 stdin 两种入口都要有用例;边界值单独造。
- 空检查不算通过: 未实现的端口检查应保持红。

## 已知坑

- Windows 适配器经 pwsh 转发: `|` 与 `-d:` 这类参数会被重写;用安全字符或分离参数,门会拦。
- Windows arm64 对约 57 KB 以上栈帧敏感;本地数组达到 32768 字节就改静态,门会拦。
- GNU 细节要对拍: `sort -k` 的前导空白、`-u` 关闭整行兜底、`+` 不作数值正号。
- 整体矩阵红时先看具体端口和批次,不要把既有故障算到本批。

## 证据

- 本机: 三驱动各自的 `CHECK_<NAME> passed=N failed=0`。
- 真机: 对应提交上的 `PORT_NATIVE target=... port=... result=PASS`。
