# zstd

`zstd [-d] [-c|--stdout] [-1..-9] [--no-check] [--] [FILE|-]`

Without `-d` the port compresses FILE (or standard input when FILE is `-` or
omitted) into a single Zstandard frame on standard output. Each chunk is split
into 128, 64 or 32 KiB blocks, whichever estimated size is smallest, and each
block is encoded as an LZ77 compressed block (depth-32 hash-chain match finder over a
256 KiB chain window with one-step lazy matching, minimum match 3,
repeat-offset preference, and
predefined/RLE/FSE LL/OF/ML sequence tables) and
falls back to a raw or RLE block when that is not smaller. The match finder
spans the whole frame within the chain window, so matches may reference
earlier blocks; offsets are relative to the current output position and
the repeat-offset history continues across blocks. Literals are stored as a
raw, RLE, Huffman (1 or 4 streams, max 11 bits, weights in direct 4-bit or
FSE-compressed form) or
treeless section, whichever is smallest; a treeless section reuses the previous
block's tree when it is not worse. Each sequence table (LL/OF/ML) is encoded in
predefined, RLE or FSE mode, whichever is cheapest for the block. The
frame carries
the content size and, unless `--no-check` is given, the XXH64 (low 32 bits)
content checksum. `-1`..`-9`, `-c` and `--stdout` are accepted as no-ops.
Output decodes byte-identically with the system zstd and with this port.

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

## Native matrix

Run 48275453566 at commit a8cbd08 passed on all six targets
(lnx/x86_64, lnx/arm64, osx/x86_64, osx/arm64, win/x86_64, win/arm64):

    PORT_NATIVE target=<target> port=zstd commit=a8cbd08 result=PASS
