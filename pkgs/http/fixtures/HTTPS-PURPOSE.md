# TLS 服务器证书用途回环验收

从 cx-pkgs 根执行 `timeout -k 2s 50s cx pkgs/http/fixtures/replay-https-purpose.cx --`。在 `--` 后加固定参考可执行文件的绝对路径，可复跑 TLS 对照。夹具需要有 `s_server -trace` 的 OpenSSL，验收使用 3.0.2；该入口不加入无外部命令依赖的包检查。只绑定 IPv4 回环，不查外部 DNS。每次在私有临时目录生成并清理新 P-256 密钥。输出包含运行时 Unix 秒、每张证书的 SHA-256 指纹和实际有效窗。根从生成时起有效七天，链叶从生成时起有效两天；其余正常叶固定为 2020-01-01 到 2049-01-01 UTC，过期负控固定为 2000-01-01 到 2001-01-01 UTC。离线 `check-x509chain.cx` 使用本目录 `x509-purpose.tsv` 与显式时钟 `1796601600`。

预期 `CHECK_HTTPS_PURPOSE` 的 `failed=0`。正控各有一个已解密的入站 HTTP 请求、两个头回调各一次、200 和精确的 20 字节正文。用途或扩展拒绝须在对端收到应用数据和本地触发任一头或正文回调前发生。独立检查明文降级可运行 `timeout -k 2s 50s strace -f -e trace=connect,sendto,sendmsg -s 48 sh -c 'cx pkgs/http/fixtures/replay-https-purpose.cx --'`，按 `TLS_CASE` 的端口找套接字调用，不把 TLS 记录外层类型 23 当成 HTTP 请求。

固定参考分开记录：curl 8.23.0/OpenSSL 3.0.22 的本地 TLS 对照在 `clientAuth` 叶、中间或根拒绝（退出 60），仅 `keyEncipherment` 的签名叶却接受。这是实测兼容差异，CX 保留 TLS 1.3 签名证书的数字签名位要求。该固定版的不存在 `--cacert` 路径实际退出 2；不据此推断所有坏 CA 文件的退出码。

## 关键扩展合同

| 扩展 | 此阶段执行范围 |
|---|---|
| basicConstraints | 使用 `cA`；对实际采用且含 `pathLenConstraint` 的证书保守拒绝，不论是否关键 |
| KeyUsage、ExtendedKeyUsage | 按 TLS 签名叶和签发者角色执行 |
| subjectAltName | 支持 DNS 名；实际采用的证书若在关键 SAN 中含其他名称形式则拒绝 |
| 其他扩展 | 未知关键扩展拒绝，未知非关键扩展可跳过 |

[RFC 5280 第 4.2 节](https://www.rfc-editor.org/rfc/rfc5280.html#section-4.2) 要求失败关闭无法处理的关键扩展。此实现对所用显式锚也采取该保守规则，不把仅 pin 时附带证书当作信任路径，不对到锚后的链尾执行扩展语义。固定参考还可处理测试中的混合 DNS/IP SAN 和满足的零路径长度；这些能力不归入 CX 已实现范围。

仅 pin 时，整叶 DER 的 SHA-256 确立叶身份；附带证书仍按现有合同解析并逐链验签，但其扩展不参与成立的信任路径。对同一对签名正确的叶和带未知关键扩展的签发者，`pin-only-leaf` 通过，`pin-and-critical-ca` 拒绝；`pin-only-bad-attached-signature` 证明附带验签未移除。

锚候选验签成功后先检查有效期，再检查扩展。仅有过期且含未知关键扩展的锚时返回 `HC_ETLS_EXPIRED`，并继续寻找可能合格的其他锚。如果还有未过期且签名正确的锚只因扩展无法使用，则报告 `HC_ETLS_UNSUPPORTED`；都不视为可采用锚。

## HTTPS 端口启用前独立风险

(1) 尚未实现 `pathLenConstraint` 求值、名称约束和证书策略；不宣称完成 RFC 路径验证。当前按提供链顺序及本地锚检查，交叉签发差异仍待验。

(2) 未实现吊销检查（CRL/OCSP），支持的证书签名算法有限；DNS 名验证不等于 IP SAN 验证，系统信任及平台配置也未验证。端口 `--cacert` 仍暂停。
