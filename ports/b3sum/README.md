# b3sum

`b3sum [-c] [--quiet] [--status] [--strict] [--no-names] [-l BYTES] [--] [FILE|-]...` 计算或核对 BLAKE3 校验值。行格式与 GNU 校验工具、b3sum
相同（`<十六进制>  <文件名>`），清单可以在本工具与它们之间互相使用。

- 不带 `-c`：逐个文件输出一行；没有文件或写 `-` 时读标准输入。文件名含反斜杠、LF 或 CR 时按 GNU 规则转义，并在行首加一个反斜杠
  （Windows 路径因此带转义）。
- `-c`、`--check`：操作数是清单（缺省为标准输入）。接受 `<hex>  <名>`、`<hex> *<名>`、`BLAKE3 (<名>) = <hex>` 三种写法，
  大小写十六进制、CRLF 行尾、`#` 注释行和空行。逐个输出 `<名>: OK`、`<名>: FAILED` 或 `<名>: FAILED open or read`，
  汇总警告写标准错误。
- `--quiet` 不输出 OK 行；`--status` 不输出任何内容，只看退出码；`--strict` 把格式不对的行也算失败。
- `--no-names` 只输出校验值；`-l BYTES`、`--length BYTES` 输出 1 到 64 字节的摘要（缺省 32）。核对时摘要长度取自清单行，
  这两个选项不能与 `-c` 同用。

退出码：0 全部成功；1 有文件读不了、校验不符、清单打不开或没有一行有效；2 用法错误或读写错误。

流式读取，不限输入大小。BLAKE3 目前只有可移植实现：Linux x86_64 实测约 28 MB/s，参考实现的 b3sum 在同类机器上是每秒数 GB。
差距来自 cx 现在的代码生成加上没有向量指令单元，已记入 cx 指令单元设计文档的后续项。

从仓根分别构建 `ports/b3sum/b3sum.cx` 和 `ports/b3sum/tests/check-b3sum.cx`，运行检查时传入端口二进制的绝对路径：

```sh
cx -b lnx/x86_64 ports/b3sum/b3sum.cx -o /tmp/b3sum
cx -b lnx/x86_64 ports/b3sum/tests/check-b3sum.cx -o /tmp/check-b3sum
/tmp/check-b3sum /tmp/b3sum
```

检查实际运行命令：标准输入与文件操作数、多个文件、30 万字节的多块输入、清单往返、三种行写法、校验不符、文件缺失、
无有效行、`--strict`、参数拒绝、`--no-names`、摘要长度 8 与 64、清单里的短摘要。期望值由独立实现算出（参考实现的 Python 绑定）。代码与夹具独立编写，未引入上游源码；
许可及声明待核。本机验证：Linux x86_64 原生；Windows x86_64 与 macOS x86_64 的构建分别经 cx-win32、cx-darwin 运行检查通过
（cx v0.5.150 与底线版本 v0.5.147）；Linux arm64 在模拟器下核对了输出。其他目标以原生矩阵实跑为准。

原生矩阵登记与批次见 `tools/ports.tsv` 和 `.github/workflows/ports-native.yml`。
