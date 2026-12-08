# strings-ascii

`strings-ascii` 是参考 POSIX `strings` 行为独立实现的子集。它扫描原始字节，不解析可执行文件的对象段，不输出地址，不解码字符编码，也不读取 locale。

```sh
cx ports/strings-ascii/strings-ascii.cx -- < input.bin
cx ports/strings-ascii/strings-ascii.cx -- -n 8 input.bin
cx ports/strings-ascii/strings-ascii.cx -- -- -filename
```

用法：`strings-ascii [-n N] [--] [FILE|-]`。省略文件或传入 `-` 时读取标准输入，否则只读取一个普通文件。`--` 结束选项解析，可用于以 `-` 开头的文件名。

可打印字节为 `0x20` 至 `0x7e`，包括空格。连续段至少含 `N` 个字节才输出，按输入顺序原样写出，每段恰好追加一个 LF，包括在输入末尾结束的段。`N` 只接受 ASCII 十进制数字，取值为 `1..4096`，默认 `4`。程序仅暂存尚未达到阈值的前缀；达到阈值后分块写出，不截断长段。

成功退出码为 `0`，参数或读写错误的退出码为 `2`。后期失败时标准输出上可能已有部分结果，请先检查退出码。

## 本地检查

在仓根运行，使用私有临时目录：

```sh
work=$(mktemp -d)
cx ports/strings-ascii/strings-ascii.cx -o "$work/strings-ascii"
cx ports/strings-ascii/tests/check-strings-ascii.cx -- "$work/strings-ascii"
```

检查执行实际构建的命令，并逐字节比较标准输出。许可归属待核；未引入上游源码。

原生矩阵：[运行 48010971351](https://github.com/partnernetsoftware/cx-pkgs/actions/runs/48010971351) 使用 `unisacc 0.2.16`，六目标各通过 27 项，无未验格。独立 `cx.com` 未验。
