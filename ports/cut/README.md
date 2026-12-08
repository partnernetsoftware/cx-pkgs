# cut

`cut (-b LIST | -c LIST | -f LIST [-d CHAR] [-s]) [--output-delimiter=STR] [--] [FILE|-]` 按字节位置或字段位置选择内容。无文件或使用 `-` 时读取标准输入，也可读单个普通文件。行以 LF 分隔，行内 CR 与 NUL 只是数据；末尾没有 LF 的最后一个输入行按完整行处理，输出一律补 LF。

列表 `LIST` 是逗号分隔的区间，每项为 `N`、`N-`、`-M` 或 `N-M`，位置从 1 开始，最大 1000000，最多 64 项。空项、0、起点大于终点、超过上限均拒绝。区间先按起点排序并合并重叠或相邻部分，输出始终按原始位置升序，列表中的书写顺序不影响结果。

- `-b LIST` 与 `-c LIST` 在本实现中相同，均按单字节位置选择；C locale 下没有多字节字符，也不做编码转换。
- `-f LIST` 按字段选择。`-d CHAR` 指定单字节分隔符，缺省为 TAB；没有分隔符的行原样输出，除非给出 `-s` 则跳过该行。
- `--output-delimiter=STR` 指定字段之间的输出分隔符，缺省等于输入分隔符；只用于 `-f`。空串表示直接拼接。
- 选中位置超出该行长度时忽略。`-f` 下没有选中任何字段但该行含分隔符时输出空行。

`-d`、`-s`、`--output-delimiter` 与 `-c`/`-b` 合用、缺少列表、同时给出多个列表、非法区间、未知选项、输入不是普通文件、读写错误均写标准错误并退出 2。成功退出 0。

资源上限：单行最多 1048576 字节。输入流本身不设总上限。

从仓根分别构建 `ports/cut/cut.cx` 和 `ports/cut/tests/check-cut.cx`，运行检查时传入端口二进制的绝对路径，例如：

```sh
cx -b lnx/x86_64 ports/cut/cut.cx -o /tmp/cut
cx -b lnx/x86_64 ports/cut/tests/check-cut.cx -o /tmp/check-cut
/tmp/check-cut /tmp/cut
```

检查实际运行命令，覆盖字段选择、列表排序与合并、开放区间、`-b` 别名、缺分隔符的两种处理、自定义输出分隔符、默认 TAB、空行、无尾 LF、文件操作数与各类参数拒绝。代码与夹具独立编写，未引入上游源码；许可及声明待核。本机验证范围仅为 Linux x86_64，其他目标以原生矩阵实跑为准。

原生矩阵：运行 [48058286290](https://github.com/partnernetsoftware/cx-pkgs/actions/runs/48058286290) 的 batch5 作业在 lnx/x86_64、lnx/arm64、osx/x86_64、osx/arm64、win/x86_64、win/arm64 六个目标全部通过（提交 185cc3b）。同一运行整体为红，原因是既有的 win/arm64 prior 批 hex-bytes 以 -1073741795 退出。
