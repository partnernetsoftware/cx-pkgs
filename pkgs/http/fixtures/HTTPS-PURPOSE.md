# TLS 服务器证书用途回环验收

从 cx-pkgs 根执行 `timeout -k 2s 50s cx pkgs/http/fixtures/replay-https-purpose.cx --`。需要有 `s_server -trace` 的 OpenSSL，验收参考为 3.0.2。该检查显式运行，不进入无外部命令依赖的包检查。夹具只绑定 IPv4 回环，不查外部 DNS；在私有临时目录创建新 P-256 密钥，结束后清理。先打印运行时 Unix 秒，再打印七张证书的 SHA-256 指纹和实际 `notBefore` / `notAfter`；密钥每次重建，指纹是当次证据，不是固定金值。两个根从夹具生成时起有效七天，正常叶固定为 2020-01-01 到 2049-01-01 UTC，过期负控固定为 2000-01-01 到 2001-01-01 UTC。离线 `check-x509chain.cx` 使用同目录的固定公钥夹具 `x509-purpose.tsv`，以显式时钟 `1796601600` 验证，不取系统时间。

预期原行 `CHECK_HTTPS_PURPOSE` 的 `failed=0`。两个正控各有一个已解密的入站 HTTP 请求、两个头回调各一次、200 和精确的 20 字节正文。`client-only` 和 `encipherment-only` 必须在对端收到应用数据且在本地触发任意头或正文回调之前失败；未知 CA、过期、错名和未配信任同样无应用回调。独立检查明文降级可运行 `timeout -k 2s 50s strace -f -e trace=connect,sendto,sendmsg -s 48 sh -c 'cx pkgs/http/fixtures/replay-https-purpose.cx --'`，按 `TLS_CASE` 的端口找套接字调用，不把 TLS 记录外层类型 23 当成 HTTP 请求。

固定参考分开记录：curl 8.23.0/OpenSSL 3.0.22 的本地 TLS 对照在 `clientAuth` 叶、中间或根拒绝（退出 60），仅 `keyEncipherment` 的签名叶却接受。这是实测兼容差异，CX 保留 TLS 1.3 签名证书的数字签名位要求。该固定版的不存在 `--cacert` 路径实际退出 2；不据此推断所有坏 CA 文件的退出码。

## HTTPS 端口启用前独立风险

(1) `pkgs/crypto/x509.cx` 跳过未识别扩展，包括未知关键扩展；需要单独做失败关闭及合法扩展回归门。

(2) `basicConstraints` 的 `pathLenConstraint` 未执行，未实现名称约束和证书策略；当前按提供链顺序及本地锚检查，不等同于通用路径构建器。需要单独验收信任路径约束及交叉签发差异。

(3) 未实现吊销检查（CRL/OCSP），支持的证书签名算法有限；DNS 名验证不等于 IP SAN 验证，系统信任及平台配置也未验证。这些问题不由 KU/EKU 检查结案，不接入 curl `--cacert` 作为绕过。
