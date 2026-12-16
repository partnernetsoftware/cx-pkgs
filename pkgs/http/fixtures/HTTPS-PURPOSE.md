# TLS 服务器证书用途回环验收

从 cx-pkgs 根执行 `timeout -k 2s 50s cx pkgs/http/fixtures/replay-https-purpose.cx --`。在 `--` 后加固定参考可执行文件的绝对路径，可复跑 TLS 对照。夹具需要有 `s_server -trace` 的 OpenSSL，验收使用 3.0.2；该入口不加入无外部命令依赖的包检查。只绑定 IPv4 回环，不查外部 DNS。每次在私有临时目录生成并清理新 P-256 密钥。输出包含运行时 Unix 秒、每张证书的 SHA-256 指纹和实际有效窗。根从生成时起有效七天，链叶从生成时起有效两天；其余正常叶固定为 2020-01-01 到 2049-01-01 UTC，过期负控固定为 2000-01-01 到 2001-01-01 UTC。离线 `check-x509chain.cx` 使用本目录 `x509-purpose.tsv` 与显式时钟 `1796601600`。

预期 `CHECK_HTTPS_PURPOSE` 的 `failed=0`。正控各有一个已解密的入站 HTTP 请求、两个头回调各一次、200 和精确的 20 字节正文。用途或扩展拒绝须在对端收到应用数据和本地触发任一头或正文回调前发生。独立检查明文降级可运行 `timeout -k 2s 50s strace -f -e trace=connect,sendto,sendmsg -s 48 sh -c 'cx pkgs/http/fixtures/replay-https-purpose.cx --'`，按 `TLS_CASE` 的端口找套接字调用，不把 TLS 记录外层类型 23 当成 HTTP 请求。

固定参考分开记录：curl 8.23.0/OpenSSL 3.0.22 的本地 TLS 对照在 `clientAuth` 叶、中间或根拒绝（退出 60），仅 `keyEncipherment` 的签名叶却接受。这是实测兼容差异，CX 保留 TLS 1.3 签名证书的数字签名位要求。该固定版的不存在 `--cacert` 路径实际退出 2；不据此推断所有坏 CA 文件的退出码。

## 关键扩展合同

| 扩展 | 此阶段执行范围 |
|---|---|
| basicConstraints | 执行 `cA` 和实际采用的签发者的 `pathLenConstraint`；缺省不限，关键和非关键编码均执行 |
| KeyUsage、ExtendedKeyUsage | 按 TLS 签名叶和签发者角色执行 |
| subjectAltName | 支持 DNS 名及 IPv4/IPv6 地址；实际采用的证书若在关键 SAN 中含未支持类型则拒绝 |
| nameConstraints | 按实际采用的签发路径执行 DNS/IP 子集，关键和非关键编码均执行 |
| 其他扩展 | 未知关键扩展拒绝，未知非关键扩展可跳过 |

[RFC 5280 第 4.2 节](https://www.rfc-editor.org/rfc/rfc5280.html#section-4.2) 要求失败关闭无法处理的关键扩展。此实现对所用显式锚也采取该保守规则，不把仅 pin 时附带证书当作信任路径，不对到锚后的链尾执行扩展语义。

仅 pin 时，整叶 DER 的 SHA-256 确立叶身份；附带证书仍按现有合同解析并逐链验签，但其扩展不参与成立的信任路径。对同一对签名正确的叶和带未知关键扩展的签发者，`pin-only-leaf` 通过，`pin-and-critical-ca` 拒绝；`pin-only-bad-attached-signature` 证明附带验签未移除。

锚候选验签成功后先检查有效期，再检查扩展。仅有过期且含未知关键扩展的锚时返回 `HC_ETLS_EXPIRED`，并继续寻找可能合格的其他锚。如果还有未过期且签名正确的锚只因扩展无法使用，则报告 `HC_ETLS_UNSUPPORTED`；都不视为可采用锚。

## 路径长度合同

按 [RFC 5280 第 4.2.1.9、6.1 和 6.1.4 节](https://www.rfc-editor.org/rfc/rfc5280.html#section-4.2.1.9)，每个实际采用的签发者仅限制其下方非自签发的中间 CA；不计目标叶和锚自身。当前按现有 DN 的 DER 字节相等规则识别自签发；同 DN 的换钥证书仍须验签、仍执行自己的上限，不做 DN 归一化。显式 PEM 信任锚是本地输入；采用其签发路径时执行其 `pathLen` 是本地信任政策。每个可验证锚独立检查上限，超限返回 `HC_ETLS_CHAIN`，不掩盖后续合格锚。

固定参考对照的 17 条路径中，两项有明确预期差异：显式信任的同 DER 叶附带超限的未采用链，CX 仍按叶早停，固定参考退出 60；同名同公钥的两个锚按 `0,1` 排列时，CX 继续选合格锚，固定参考退出 60，反序双方均接受。固定参考的超限拒绝还核对 OpenSSL 错误 25。CX 的每条拒绝检查对端无 HTTP 应用数据、本地无两类头回调及正文。

## DNS 与 IP 身份合同

从包仓根运行 `timeout -k 2s 75s cx pkgs/http/fixtures/replay-https-identity.cx --`，可追加固定 TLS 参考绝对路径。夹具在 IPv4 和 IPv6 回环用 `pkgs/http/fixtures/tls/identity/` 中已提交的证书和树内对端 `pkgs/http/fixtures/tls-peer.cx`（不依赖运行机的 openssl）核对解密后的 HTTP Host、每个 ClientHello 的 SNI 和验证结果；对端只开 P-256 时触发 HRR，并核对两次 ClientHello。成功核对响应正文，拒绝核对对端无 HTTP 字节且头及正文回调均未触发。

URL 决定验证身份，拨号覆盖和 HTTP Host 不参与。IP 仅匹配证书同族的二进制 `iPAddress` SAN，不接受 CN 或数字 `dNSName`，初始和重试的 ClientHello 都省略整个 SNI 扩展。固定 curl 8.23.0/OpenSSL 3.0.22 仍接受仅数字 CN 的证书，CX 故意拒绝。DNS 的 SNI、大小写、尾点及既有 CN 规则不变。

关键和非关键 SAN 均可包含合法的 DNS、IPv4、IPv6 及其混合，顺序不影响结果。完整解析 SAN 后才按 URL 身份选择匹配类型。空序列、重复扩展、坏标签、坏长度或匹配项之后的畸形 DNS/IP 均走解析错误，HTTP TLS 返回 `HC_ETLS_CHAIN`。固定参考实测会放过六种匹配项后的畸形编码，CX 仍拒绝。

`otherName` 只检查 OID 和 `[0] EXPLICIT` 中单个 DER 对象的包络，不解释 OID 或内部值类型。坏包络不论关键位都返回 `HC_ETLS_CHAIN`；结构合法但未支持的关键名字返回 `HC_ETLS_UNSUPPORTED`。未知关键扩展继续失败关闭。

## 名称约束合同

从包仓根运行 `timeout -k 2s 75s cx pkgs/http/fixtures/replay-https-name-constraints.cx --`，可追加固定 TLS 参考绝对路径。只在实际采用的签发路径执行 DNS/IP permitted/excluded，不以关键位决定。对每个适用 SAN 求值，同签发者允许项取并、不同签发者取交，排除优先。DNS 采用 ASCII 和标签边界，前导点只含真子域；IP 使用同族连续 CIDR 掩码。在存在 IP 允许子树时，另一族地址也必须命中对应允许项。任何受 DNS 约束的通配 SAN、非普通标签形式和会作为最终身份的仅 CN 回退均拒绝；无约束路径的身份规则不变。

夹具仅绑定 IPv4/IPv6 回环。临时签发的根和下级证书分别从生成时起有效七天和三天；日志打印运行时 Unix 秒、证书有效窗和 SHA-256 指纹。回环负控同时检查对端未读到 HTTP 字节和本地未触发头或正文回调；无法载入任何明确信任锚时无需建立连接。

显式 PEM 签发锚按本地政策逐候选求值，失败不影响其他锚；直接受信叶和未用尾部不带入语义。仅按既有 DER DN 字节相等识别自签发中间并豁免其自身名称检查，仍须验签并约束下级；最终叶不豁免。仅 pin 仍不采用附带 CA 路径，pin 加 CA 必须满足约束。

非连续掩码、其他 GeneralName 约束或非默认距离返回 `HC_ETLS_UNSUPPORTED`，实际违反返回 `HC_ETLS_CHAIN`。坏 DER 在解析时拒绝：对端链返回 `HC_ETLS_CHAIN`，无法解析的 PEM 锚沿用加载规则不入信任库。固定参考接受部分非连续掩码、合法其他类型、约束内的仅 CN，并允许通配证书授权被排除的主机；CX 不复刻这些行为。固定参考在用例中还可能因 PEM 顺序或附带链尾而拒，CX 保留独立锚选择和匹配 DER 叶早停。

## 验链工作预算

`hc_verify_chain_identity` 的单次调用共享三个余额：4096 次信任锚访问（同 DER 和候选签发两轮均计）、12 个加权签发链验签单位、1048576 个名称单位。验签覆盖本地锚、对端中间和仅 pin 时的附带签名。P-256 计 1，RSA 按 32 位模数 limb 数 `n` 与指数位长 `b` 的 `ceil(n*n*(256+2*b)/(128*128*290))` 折算；4096 位 RSA 和 65537 指数计 1，高指数可能单次超限。未知签名算法继续报告不支持。

在遍历约束前扣除 SAN DER 字节数，加上适用 SAN 数乘以两组子树条目数与编码字节数之和。每层和每候选的余额不重置；任一余额不足立即返回 `HC_ETLS_LIMIT`，即使下一个锚可能通过也不再访问。普通约束不合格仍可改选锚。超大锚集合、签名密集的替代锚集合、高指数 RSA 或密集名称约束可能令原本合法的配置被保守拒绝。预算只覆盖这三类工作，不覆盖证书公钥解析、PEM 摄入或后续 TLS `CertificateVerify`，不限制总耗时，也不修改默认信任。

从包仓根运行 `timeout -k 2s 35s cx pkgs/http/fixtures/replay-https-validation-budget.cx --`；预期 `CHECK_HTTPS_VALIDATION_BUDGET failed=0`。夹具每轮临时签发证书，根和下级分别有效七天、三天，记录验收时钟；只访问 IPv4 回环，不依赖系统信任。定额参考为本机只读公开 CA 包，解析入库 144 个锚，八层完整双扫至多 2304 次；该包不参与必跑夹具或默认信任，其他平台上未标定。

高指数用例由 OpenSSL 实际签发，直接用 CX 不带预算的签名原语核验证书签发签名，再要求 `hc_verify_chain_identity` 预扣拒绝。证据仅针对签发链验签，不代表 TLS `CertificateVerify` 路径。固定主机 OpenSSL 验签路径对这种指数返回 `bad e value`，不作为该样本的通过依据。

## TLS CertificateVerify 工作上限

握手用叶公钥验证 `CertificateVerify` 时单独限制 RSA 为 2 个单位，复用签发链的权重公式，但不动用其余额。普通 RSA 和 P-256 行为不变。两个既有 RSA 方案均在检查签名的基础编码和数值范围后、模幂前限额；RSA-4096 的 162 位指数恰好可用，163 位指数超限。超限令 TLS 客户端进入失败态，HTTP 层返回 `HC_ETLS_LIMIT`，不会发送客户端 `Finished` 或 HTTP。格式错误、可预算内的坏签名和未知算法保持原有错误行为。此上限不限制公钥解析、PEM 摄入或总耗时，不改变信任策略。

从包仓根运行 `timeout -k 2s 48s cx pkgs/http/fixtures/replay-https-certificate-verify-budget.cx --`。回放采用既有固定 ServerHello 与 EncryptedExtensions，使用临时合法签发的 RSA 叶及真实转录签名；正负回环按同 DER 叶、仅 pin 与显式 CA 验证。预期 `CHECK_CV_BOUNDARY failed=0`。夹具仅监听 IPv4 回环，日志包含证书有效窗、指纹和运行时间，耗时不作为通过阈值。

## HTTPS 端口启用前独立风险

(1) 名称约束只实现 DNS/IP 子集；证书策略、DN 归一化和通用路径构建未实现。按对端提供的顺序和本地锚检查，不宣称完成 RFC 路径验证。

(2) 未实现吊销检查（CRL/OCSP），支持的证书签名算法有限；系统信任及平台配置未验证。端口 `--cacert` 仍暂停。
