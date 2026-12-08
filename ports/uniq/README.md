# uniq

`uniq [-cdui] [--] [FILE|-]` 过滤相邻重复行。无文件或使用 `-` 时读取标准输入，也可读单个普通文件。行以 LF 分隔，行内 CR 与 NUL 只是数据；末尾没有 LF 的最后一个输入行按完整行处理，输出一律补 LF。

选项：

- `-c` 每行前输出计数字段。计数右对齐到 7 列，后跟一个空格，再写该组的首行。
- `-d` 只输出出现两次及以上的组。
- `-u` 只输出只出现一次的组。
- `-i` 比较时只折叠 ASCII 字母大小写，输出保留组内首行原字节。

只比较相邻行；相同行不相邻时不合并，这是 `uniq` 与排序后去重的区别。`-d` 与 `-u` 可合用，此时没有可输出的组。没有任何组时输出为空。

资源上限：单行最多 65536 字节。超过上限、未知选项、多个操作数、输入不是普通文件、读写错误均写标准错误并退出 2。成功退出 0。

从仓根分别构建 `ports/uniq/uniq.cx` 和 `ports/uniq/tests/check-uniq.cx`，运行检查时传入端口二进制的绝对路径，例如：

```sh
cx -b lnx/x86_64 ports/uniq/uniq.cx -o /tmp/uniq
cx -b lnx/x86_64 ports/uniq/tests/check-uniq.cx -o /tmp/check-uniq
/tmp/check-uniq /tmp/uniq
```

检查实际运行命令，覆盖默认输出、计数、`-d`、`-u`、`-i`、空输入、无尾 LF、空行、文件操作数、超长行与参数拒绝。代码与夹具独立编写，未引入上游源码；许可及声明待核。本机验证范围仅为 Linux x86_64，其他目标以原生矩阵实跑为准。

原生矩阵：运行 [48058286290](https://github.com/partnernetsoftware/cx-pkgs/actions/runs/48058286290) 的 batch5 作业在 lnx/x86_64、lnx/arm64、osx/x86_64、osx/arm64、win/x86_64、win/arm64 六个目标全部通过（提交 185cc3b）。同一运行整体为红，原因是既有的 win/arm64 prior 批 hex-bytes 以 -1073741795 退出。
