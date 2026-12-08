# hex-bytes

`hex-bytes` 在标准输入和标准输出之间转换原始字节与十六进制文本。程序不访问网络，也不启动子进程。

```sh
cx ports/hex-bytes/hex-bytes.cx -- < input.bin > output.hex
cx ports/hex-bytes/hex-bytes.cx -- --decode < output.hex > restored.bin
```

默认模式把每个字节转成两个小写十六进制字符，不加分隔符，末尾写一个 LF。空输入也写一个 LF。

`--decode` 接受偶数个十六进制字符，大小写均可，末尾可有一个 LF。空输入和单个 LF 均解为零字节。奇数个字符、其他非法字节、空格、CR、行中 LF 和多个 LF 均拒绝。解码输出是原始字节，不另加换行。

成功退出码为 `0`，参数、格式或读写错误的退出码为 `2`。程序分块处理，报错前可能已向标准输出写出有效前缀。请检查退出码；失败时不要使用输出。

## 本地检查

在仓根运行：

```sh
cx ports/hex-bytes/hex-bytes.cx -o /tmp/hex-bytes
cx ports/hex-bytes/tests/check-hex-bytes.cx -- /tmp/hex-bytes
```

检查程序执行实际构建的命令，逐字节比较重定向结果。许可归属待核；实现未引入上游工具源码。

原生矩阵：[运行 48010971351](https://github.com/partnernetsoftware/cx-pkgs/actions/runs/48010971351) 使用 `unisacc 0.2.16`，五目标各通过 20 项。Windows arm64 为 `UNVERIFIED`：检查进程退出 `0xC000001D`，已转 unisacc B 车道 B5；没有缩减夹具。独立 `cx.com` 未验。
