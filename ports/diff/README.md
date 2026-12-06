# diff 双文件比较

在包仓根运行 `cx ports/diff/diff.cx -- [--normal | -u | -U NUM | --unified[=NUM]] [-L LABEL] [--] OLD NEW`。默认输出 normal；`-u` 或 `--unified` 默认三行上下文。程序自己的 `--` 允许以 `-` 开头的文件名，`--help` 输出用法。目前只支持两个常规文本文件，不读取标准输入，不比较目录，不生成二进制补丁。最终目标是 GNU Diffutils 3.8 的 `diff` 功能兼容，见[缺口矩阵](COMPATIBILITY.md)和 [B01 验收记录](B01.md)。

相同内容不输出，退出 `0`；不同内容向标准输出写差异，退出 `1`；用法、输入、资源上限和检测到的输出错误向标准错误写诊断，退出 `2`。输入和工作预算在输出前验证；写出过程中发生的 I/O 错误可能留下部分输出。

统一格式参考 [GNU Diffutils 的详细统一格式](https://www.gnu.org/software/diffutils/manual/html_node/Detailed-Unified.html)。文件头使用路径和修改时间，若对应侧有 `-L/--label` 则写原样标签，不附该侧时间戳。路径按 GNU 补丁文件名规则转义。保留行字节，末尾没有 LF 时写出对应标记。选行算法尚未达到 GNU 全面等价，原生运行库也不能正确处理所有 `TZ` 取值。

资源上限：每个输入最多 1 MiB、8192 行，路径最多 4096 字节。LF 分行，文本拒绝除 LF、CR、TAB 外的 ASCII 控制字节及 DEL；高位字节不做编码验证。裁去相同前后缀后，若两侧都有待匹配行，LCS 矩阵至多 4194304 个单元，含边界行列；等长行比较按完整长度计费，最多计 32 MiB，比较即使早停也消耗该次额度。输入缓冲和矩阵分别先验尺寸与乘积再分配。这些限制比 GNU 更严格时仍算兼容缺口。

验收入口：`cx ports/diff/tests/check-diff.cx --`。逐字节比对金样与诊断，并用宿主 GNU patch 回放包含多个块及无末尾换行的实际输出，逐字节比较补丁结果。GNU diff 和 patch 均不参与产品实现。
