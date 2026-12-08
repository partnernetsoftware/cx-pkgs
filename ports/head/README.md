# head

`head [-n N | -c N] [--] [FILE|-]` 输出一个流的前 N 行或前 N 字节。无文件或使用 `-` 时读取标准输入，也可读单个普通文件。

选项：

- `-n N` 或 `--lines=N` 输出前 N 行。行以 LF 计数，LF 本身属于该行；末尾没有 LF 的最后一个输入行仍算一行。N 为 0 时输出为空。
- `-c N` 或 `--bytes=N` 输出前 N 字节，可含 NUL、CR 与任意字节。N 为 0 时输出为空。
- 两个选项同时出现时后者生效。N 只接受十进制数字，最大 1000000000；负数、非数字和溢出拒绝。
- `--` 之后的 `-` 开头名字按文件处理。

流式读取，不设总输入上限；命中的前 N 行或字节写完后不再读取。命中的最后一个字节之后、同一读取块内的数据不会输出。

成功退出 0；未知选项、非法计数、多个操作数、输入不是普通文件、读写错误均写标准错误并退出 2。

从仓根分别构建 `ports/head/head.cx` 和 `ports/head/tests/check-head.cx`，运行检查时传入端口二进制的绝对路径：

```sh
cx -b lnx/x86_64 ports/head/head.cx -o /tmp/head
cx -b lnx/x86_64 ports/head/tests/check-head.cx -o /tmp/check-head
/tmp/check-head /tmp/head
```

检查实际运行命令，覆盖默认 10 行、行与字节两种计数、0 与超量、无尾 LF、CRLF、NUL 字节、文件操作数、`--` 后的 `-` 文件名与参数拒绝。代码与夹具独立编写，未引入上游源码；许可及声明待核。本机验证范围仅为 Linux x86_64，其他目标以原生矩阵实跑为准。

原生矩阵：运行 [48065891530](https://github.com/partnernetsoftware/cx-pkgs/actions/runs/48065891530) 的 batch6 作业在 lnx/x86_64、lnx/arm64、osx/x86_64、osx/arm64、win/x86_64、win/arm64 六个目标全部通过（提交 9957846）。同一运行整体为红，原因是既有的 win/arm64 prior 批 hex-bytes 以 -1073741795 退出。
