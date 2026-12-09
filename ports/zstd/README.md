# zstd

`zstd [-d] [-c|--stdout] [-1..-9] [--no-check] [--] [FILE|-]`

Without `-d` the port compresses FILE (or standard input when FILE is `-` or
omitted) into a single Zstandard frame on standard output. Compression uses raw
blocks and RLE blocks only, with the frame content size and, unless
`--no-check` is given, the XXH64 (low 32 bits) content checksum. `-1`..`-9`,
`-c` and `--stdout` are accepted as no-ops. This output decodes with the
system zstd and with this port.

With `-d` the port decompresses a Zstandard stream (RFC 8878 subset) to
standard output. Input is read from FILE or, when FILE is `-` or omitted, from
standard input.

Decoding supports the standard frame magic `0xFD2FB528`, skippable frames
(`0x184D2A50`-`0x184D2A5F`), and any number of concatenated frames. Frame
headers with window descriptors, 1/2/4/8-byte frame content sizes, content
checksums and raw, RLE and compressed blocks. Compressed blocks support raw,
RLE, Huffman and treeless literals (1 and 4 streams, direct and FSE-coded
weights) and predefined, RLE, FSE and repeat sequence tables with repeat
offsets. Dictionary frames are rejected.

Limits: at most 16777216 compressed input bytes and 16777216 decompressed
output bytes. Empty decode input, truncated or corrupt frames, checksum
mismatches and over-limit windows exit with status 2 and an error on standard
error.

从仓根分别构建 `ports/zstd/zstd.cx` 和 `ports/zstd/tests/check-zstd.cx`，运行检查时传入端口二进制的绝对路径：

```sh
cx -b lnx/x86_64 ports/zstd/zstd.cx -o /tmp/zstd
cx -b lnx/x86_64 ports/zstd/tests/check-zstd.cx -o /tmp/check-zstd
/tmp/check-zstd /tmp/zstd
```

原生矩阵登记与批次见 `tools/ports.tsv` 和 `.github/workflows/ports-native.yml`。
代码与夹具独立编写，未引入上游源码；许可及声明待核。
