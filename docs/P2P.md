# libp2p + IPFS stack in cx (design and phases)

Goal: a decentralised networking base written from the public specs only (libp2p/specs, ipfs/specs, multiformats),
no third-party code. Reusable libraries live in `pkgs/p2p/`; apps (cxlink and others) live outside this repo and
depend on them. Interop target: a stock go-libp2p or rust-libp2p node, run in the check as the reference peer.

## Module map (pkgs/p2p, prefix `p2p.`)

| Module | Spec | Notes |
|---|---|---|
| `mf` | multiformats: unsigned-varint, multibase (base16/32/58btc/64url), multihash (identity, sha2-256), CID v0/v1 | pure codec, no I/O |
| `maddr` | multiaddr: ip4 ip6 dns tcp udp quic-v1 ws wss p2p | text <-> binary |
| `pb` | protobuf wire subset (varint, length-delimited) | used by keys, noise payload, identify |
| `peerid` | peer-ids, keys (Ed25519 first), signed envelopes later | identity multihash for Ed25519 keys |
| `mss` | multistream-select 1.0 | negotiates over any byte stream |
| `lpnoise` | libp2p-noise: Noise_XX_25519_ChaChaPoly_SHA256 with signed static key payload | reuses crypto x25519, chacha20poly1305, sha256 |
| `yamux` | yamux muxer | streams, windows, ping, go-away |
| `maddr` | multiaddr text/binary | ip4 ip6 tcp udp dns p2p ws wss quic-v1 |
| `ipns` | IPNS records: create, validate (signatureV2 over DAG-CBOR data, expiry, key match) and select (sequence, then validity) | plugs into `kad_t.validate` / `.select` for /ipns/ keys; validated against boxo v0.43 both ways |
| `kad` | kad-dht: routing table, FIND_NODE, PING, ADD/GET_PROVIDERS, PUT/GET_VALUE, iterative lookup (`kad_lookup`, and `kad_lookup_par` with alpha requests in flight) over /ipfs/kad/1.0.0 | XOR on sha256(peer id), k=20 |
| `relay` | Circuit relay v2: hop service, reserve/connect clients, stop handler; host tunnels carry the end-to-end noise+yamux | relay enforces the advertised data and time limits; peers authenticate each other end to end, the relay only sees ciphertext |
| `connmgr` | connection manager: per-peer and total connection limits (least recently used closed first), idle close, protected peers, per-peer dial back-off (1 s doubling to 5 min) | bookkeeping over opaque handles plus an lph helper; real-connection close checked with a forked server |
| `disco` | peer discovery glue: bootstrap list (peer id in the address is checked against the authenticated peer), advertise and look up a name through DHT providers, dial a peer from the table | `/ip4/A/tcp/P/p2p/ID` addresses only; names are rendezvous points, not identities |
| `wss` | `/tls/ws`: TLS 1.3 under the WebSocket transport (client pins the leaf certificate's SHA-256 or verifies the chain against the system CAs; server takes a `proxy.pemkey` credential) | server certificate must be P-256 (the TLS client does not offer Ed25519 signatures); no AutoTLS certificate provisioning; TLS 1.2 peers are refused |
| `dcutr` | DCUtR signalling: CONNECT/SYNC over a relayed connection, address exchange, rtt hand-off | wire bytes checked against go-libp2p's protobuf; the punching dial and NAT behaviour are the caller's |
| `unixfs` | UnixFS files and directories as DAG-PB: chunker, balanced DAG builder (174 links), raw leaves, flat and HAMT-sharded directories (murmur3, fanout 256, switch at 256 KiB of links), ls and path resolve (hash walk in a shard), reader that re-hashes every block, `ufs_read_range` streams a byte range fetching only the overlapping blocks | CIDs byte-identical to boxo's for 10 file vectors, 3 flat directory layouts and 4 HAMT layouts (v0, v1, one and two shard levels, the threshold edge) |
| `gateway` | read-only HTTP path gateway (`/ipfs/<cid>/path`) as a net.httpd handler: files (big ones stream chunked, block by block), single ranges read by their blocks, HEAD, listings, index.html, redirects | immutable by CID; every block is hash-checked by the reader; method, size and path limits |
| `blockstore` | persistent block store on pkgs/kv: batched puts, ring-buffered gets | callbacks have the ufs/bitswap signatures, so the store plugs into import, serve and fetch |
| `cbor` | DAG-CBOR (codec 0x71) from RFC 8949 and the IPLD spec: strict decoder/validator (shortest ints, sorted unique text keys, 64-bit finite floats only, tag 42 links, UTF-8, depth 128), link walker, map lookup, writer | bytes match go-ipld-prime's encoder; stricter than go's default decoder on purpose; no generic Go-like data model: callers walk items |
| `car` | CAR v1: reader with verification (sha2-256, identity), writer, `car_export` of a DAG (dag-pb, dag-cbor, raw) depth first in link order, `car_import` into any put callback | byte-identical to go-car v2's TraverseV1 for the reference DAG; CAR v2 (index, padding) not implemented; other hash functions need verify off |
| `gsub` | gossipsub v1.1 over `/meshsub/1.2.0`, `/1.1.0`, `/1.0.0`: subscriptions, GRAFT/PRUNE with backoff, mesh upkeep (D 6, Dlo 5, Dhi 12), IHAVE/IWANT gossip with message cache, StrictSign signatures, flood publishing or fanout, validator hook, peer scoring, IDONTWANT honoured | checked against go-libp2p-pubsub v0.20 and rust-libp2p 0.56 gossipsub both ways; a reduced peer score (first deliveries, invalid messages, GRAFT inside a backoff; thresholds for gossip, publish and graylist; pruned from the mesh below 0) a persistent fanout set and peer exchange in PRUNE (peer ids only: sent for an overfull mesh or unsubscribe, accepted from peers at or above a score threshold, handed out by `gs_px_next`); an IWANT unanswered for 3 s counts against the peer; per-topic score parameters (topic weight, first-delivery weight and cap, invalid-message weight, decay); no mesh-delivery penalties, signed peer records or non-Ed25519 authors; messages up to 64 KiB |
| `bitswap` | Bitswap 1.2.0: serve wants (block, have, don't-have) in priority order, keep unanswered wants until `bs_flush`, honor cancels and the full flag, fetch (one block or `bs_fetch_many` with falling priorities) with hash verification and a cancel on timeout, `bs_get` adapter for the DAG reader | interoperates with boxo both ways; unsolicited blocks are dropped, every block is re-hashed |
| `autonat` | AutoNAT v1: client check and dial-back server | server dials only the request's source IP and authenticated peer id |
| `autonat2` | AutoNAT v2: client (`autonat2_check`, several candidate addresses, sends the dial data) and server (`autonat2_serve`, dial-back on a fresh connection with the nonce, 30000 bytes first for another IP, private addresses only when allowed); `autonat2_dialback` answers on the dialed-back connection | go-libp2p v0.55 both ways on loopback: go client got Public from the cx server, cx client got OK from the go server |
| `host` | dial/listen over TCP and WebSocket (/ws, and /tls/ws through a wrapped transport: `lph_dial_x`, `lph_accept_x`, `lph_set_xport`), upgrade (mss -> noise -> mss -> yamux), protocol handlers; `lph_punch` simultaneous-open dial from a fixed local port (std `sy_tcp_connect_from`), `lph_dial_from` + `lph_observed_addr` (identify observedAddr: the address a peer's NAT mapped for the port you dialled from); identify push both ways (`lph_identify_push`, `lph_set_listen`, `lph_pushed`) | /ipfs/ping/1.0.0, /ipfs/id/1.0.0; punch checked on loopback here and through two Linux conntrack NATs (network namespaces) by moltbaby's p2p-nat test; roles fixed by the caller (DCUtR initiator = noise initiator) or, with `initiator=2`, settled by the two ends with `/libp2p/simultaneous-connect` (nonce selection; an ordinary responder's `na` leaves us the initiator; checked cx-to-cx on loopback and against go-libp2p's ordinary-responder branch) |

`pkgs/noise` (IK, BLAKE2s) is the WireGuard-style pinned-peer handshake used by cxlink direct links; libp2p needs XX
with SHA-256, so `lpnoise` is a separate module sharing the same primitives.

## Phases

1. P1 (this branch): mf, maddr, pb, peerid, mss, lpnoise, yamux, host over TCP, identify + ping; interop check against go-libp2p.
2. P2: multiaddr and Kademlia (FIND_NODE, PING, providers, values, iterative lookup) done and interoperating with go-libp2p-kad-dht and rust-libp2p (ping, identify, get_closest_peers); WebSocket transport (/ip4/../tcp/../ws) done and interoperating with go-libp2p; AutoNAT v1 done (wire-checked against go-libp2p's service); record lifetimes (providers 48 h, values 36 h, `kad_expire`) and the `validate`/`select` value hooks done; signed-record validators (IPNS), parallel lookups, identify push and AutoNAT v2 are done since; wss (TLS 1.3 under the WebSocket) is `p2p.wss`.
3. P3: circuit relay v2 done (hop service, reserve, connect, stop; interoperates with go-libp2p both ways); DCUtR signalling done (known-answer wire vectors from go-libp2p; go's responder only registers once it has a public address, so loopback interop is not possible); simultaneous-open dial helper done (`lph_punch`), with `/libp2p/simultaneous-connect` role negotiation (`initiator=2`; the nonce-selection branch is tested between two cx peers only, go-libp2p's own side of it needs a real simultaneous open, which loopback does not give); connection manager done (`connmgr`); still to do: QUIC transport once cx has a UDP/TLS-QUIC base.
4. P4: IPFS: CIDs, DAG-PB and UnixFS files done (match boxo); Bitswap 1.2.0 done and interoperating with boxo in both directions; directories, raw leaves and a persistent block store done; simple HTTP gateway done; still to do: HAMT-sharded directories, streaming (not whole-file) gateway reads, subdomain/ipns gateways, wantlist cancel/priorities and peer scoring, simple gateway.

Rules: a spec ambiguity is settled by a known-answer vector produced by the reference implementation, checked into the
check file as hex; every module has a `check-*.cx`, wired in `facts/apps-tests-manifest.tsv` (6 targets).
Gaps in base/ go to cc (company-dev-hub draft PR #9); std/pkgs gaps are fixed here.

## Fuzzing

Two checks feed mutated valid inputs (fixed seed, so a run repeats) to everything that reads bytes from a stranger.
- `check-fuzz`: in process, about 790k inputs, ~10 s. Multiformats (varint, multihash, base58/32, CID), multiaddr text and binary, protobuf walk, IPNS records, Noise XX handshake messages and transport frames, UnixFS nodes (file, flat directory, HAMT shard) through stat / ls / resolve / read. Checks: returns, guard bytes behind output buffers intact, results inside the input and the caller's capacity, round trips (varint, base58, multiaddr text and binary), altered signed or authenticated messages never accepted. On Linux the input ends at an unmapped page, so a read past its end faults.
- `check-fuzz-net` (POSIX): a server process with the protocol handlers (Kademlia, Bitswap, AutoNAT v1 and v2, DCUtR, relay hop and stop, identify push) is attacked by raw garbage in place of the opening, by mutated messages for each protocol, and by mutated yamux frames inside a hand-made Noise session. Pass: the server is still running at the end and a fresh client gets a ping reply after every batch.

Found so far: `ma_fmt` printed names holding `/` or NUL that `ma_parse` refuses (fixed, maddr 0.1.1); a connection took only four protocol handlers (now 16, host 0.8.2). Not covered: decoders that need a live counterpart's state (TLS, WebSocket framing), QUIC (absent), and timing attacks.

## NAT traversal evidence

- Tested: the punch through two Linux conntrack NATs in network namespaces (endpoint-independent mapping: direct path up, echo survives losing the relay; a randomised, symmetric mapping is detected and stays on the relay), and a public-internet run between two hosts that are not behind a NAT (relayed path, then a direct connection from fixed ports).
- Not tested: traversal through a real consumer or carrier NAT, IPv6, and any NAT whose mapping depends on the destination address only. Treat real-NAT traversal as untested until a run from such a network exists.
