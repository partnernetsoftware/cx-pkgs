# A private network on the libp2p layer (design, 2026-12-24)

Goal (owner, 12-24): our own network in the Tailscale class, built on the decentralized layer: nodes find each other and connect
without a central server, and a group of nodes forms a private "intranet". This page lists what exists, what was decided and what is
still open. Code: `pkgs/p2p`; module map and evidence in `docs/P2P.md`.

## Layers and where each stands

| Need | Piece | State |
|---|---|---|
| Identity | Ed25519 peer id, Noise XX (`p2p.peerid`, `p2p.lpnoise`), pinning a peer id on dial and accept | done |
| Keeping strangers out of the transport | `p2p.pnet`: pre-shared key (libp2p pnet spec), XSalsa20 under Noise | done (TCP) |
| Who may join, who is out | `p2p.member`: admin-signed certificates and revocation lists, admission protocol `/cx/member/1.0.0` | done, own scheme (no libp2p spec exists) |
| Finding peers without a server | Kademlia, bootstrap lists, `p2p.disco` (advertise and look up a name through DHT providers) | done |
| Reaching peers behind NATs | circuit relay v2, DCUtR, `lph_punch`, AutoNAT v1/v2 | done; namespace lab only, real consumer NAT untested |
| Data path for IP packets | see "Decisions" | not started |
| Virtual network interface | `net.tun` (Linux: open, address, MTU, packet read and write; checked in a network namespace), see "TUN" | Linux done; macOS, Windows, BSD not started |
| Names, subnet routers, exit nodes | | later |

## Decisions

1. **Data plane.** Reuse cxlink's UDP path (hole punching, KCP, AEAD) and let libp2p supply identity, discovery and signalling. TCP
   under pnet stays for control traffic (admission, DHT, signalling), not for IP packets: carrying TCP inside a reliable stream has
   the same meltdown problem as VPN over TCP.
2. **Datagram mode** (`p2p.dgram`). Next to KCP streams, an unreliable AEAD datagram mode on the same punched socket, WireGuard style:
   a type byte, a 64-bit counter, ChaCha20-Poly1305 with the counter as nonce, fresh keys per exchange (an X25519 exchange over an
   authenticated libp2p stream, bound to both peer ids), a sliding replay window (2048 packets), a keepalive when idle, and the
   peer's endpoint updated whenever an authenticated packet arrives from a new address (roaming; the caller's part). No
   retransmission and no ordering: a lost packet is the inner protocol's business. Limits in the code: `dg_needs_rekey` advises a
   new exchange after 120 s or 2^32 packets; a session refuses to seal or open after 180 s (`DG_MAXAGE_MS`, -ESTALE), so a session
   cannot outlive the next membership check; sealing stops for good at 2^60 packets. The payload is at most 1400 bytes; the tunnel
   keeps its inner packets at 1280 so the outer packet fits a 1400 path. The key exchange handler refuses everyone unless it has a
   gate (`dg_resp_gate`, e.g. `mem_gate_fn`), and a rekey is the same exchange, so membership is asked again at every rekey.
3. **Membership.** A node is configured with the admin public key and its own certificate; admission needs no server. A peer is
   served application protocols only while `mem_gate` says its key holds a valid certificate and no list revokes it. Revocation lists
   travel with the handshake and can be pushed over live connections; they can also ride a gossipsub topic (not wired yet). PSK
   (`p2p.pnet`) and membership are independent: use the PSK to hide the network from scans, certificates to remove a member.
   The PSK cannot revoke one member; changing it removes everyone. A peer is admitted only after the whole exchange succeeded (one
   that claims a newer list admits itself by sending it). The caller must keep the newest list across restarts (`mem_crl_save`,
   `mem_crl_load`; a missing or damaged file is an error). Limit: revocation reaches a node only through a peer that has the list, and a
   peer can withhold it; short certificate lifetimes are the real bound. The library enforces that bound: `mem_issue_short` makes a
   24-hour certificate (`MEM_LIFE_DEFAULT`), `mem_cert_due` says when to renew (past half of the lifetime), and a node refuses any
   certificate that lasts longer than 7 days (`MEM_LIFE_MAX`, `MEM_E_LIFE`) unless the product calls `mem_set_max_life` on purpose.
   A key admitted over a connection is given back when the last connection that admitted it closes (the host runs the hook in
   `lph_close`, which every end of a connection goes through), so the 64-key set cannot fill up with peers that have left, and a
   product has nothing to call.
   What the lifetime means: it is how long a revoked key may still get in at a node where the revocation list has not arrived. A
   product that raises it with `mem_set_max_life` must push the list itself and keep connections short. `MEM_SKEW` (300 s, both ends)
   assumes clocks that are roughly right (NTP); with worse clocks raise `MEM_SKEW`, never the lifetime. What a product must do: save the
   revocation list across restarts and push it to peers (`mem_crl_save`/`mem_crl_load`, `mem_push_crl`); keep 24 hours unless it accepts
   the longer exposure; raise `MEM_ADM` if one node admits more than 64 keys at a time.
4. **Addresses.** Each node derives its private-network address from its public key (fixed prefix, hash of the key), so no address
   allocation service is needed. Names (MagicDNS-like) come later from signed records in the DHT.
5. **No-admin mode.** Without a virtual interface a node can still forward chosen TCP ports through the network (what cxlink does
   today). It needs no rights and works everywhere; the interface is for whole-host routing.

## TUN: calls per system, and what needs rights

These are the OS interfaces the interface layer must call. The Linux row is `net.tun` and has run (in a network namespace, as root);
the other rows are listed from the systems' documentation and have not been run from cx.

| System | Calls | Rights |
|---|---|---|
| Linux | open `/dev/net/tun`; `ioctl TUNSETIFF` with `IFF_TUN \| IFF_NO_PI`; `SIOCSIFMTU`; address and routes through netlink (`RTM_NEWADDR`, `RTM_NEWROUTE`) | `CAP_NET_ADMIN`: root, a file capability, or a device that an administrator created once (`ip tuntap add ... user NAME`). In containers `/dev/net/tun` must be passed in |
| macOS | `socket(PF_SYSTEM, SOCK_DGRAM, SYSPROTO_CONTROL)`; `ioctl CTLIOCGINFO` for `com.apple.net.utun_control`; `connect` with a `sockaddr_ctl`; each packet carries a 4-byte address-family header; address and routes through `SIOCAIFADDR` and the routing socket | root. Without root only a Network Extension packet tunnel provider works, which needs an Apple entitlement and a signed app |
| Windows | a layer-3 virtual adapter driver and its user-space API (Wintun: create adapter, start session, receive and send packets); address and routes through the IP Helper API (`CreateUnicastIpAddressEntry`, `CreateIpForwardEntry2`) | administrator to create the adapter and set addresses. The driver must be kernel-signed: Wintun ships signed by its authors (a third-party binary: a decision for the owner, given the rule against third-party toolchain); our own driver would need an extended-validation certificate and Microsoft attestation signing |
| FreeBSD | `/dev/tun` clone device, `TUNSIFHEAD` | root |
| Android, iOS | `VpnService` (user consent dialog); packet tunnel provider with an entitlement | no root, but app packaging and store rules apply |

The std side (opening the device, the ioctls, netlink) is ours; only gaps in the base go to cc. The routing layer (which peer owns which
address, forwarding through the datagram mode) is `p2p` work.

## Open items, in order

1. Measure direct-path success on real consumer networks (needs the owner's networks; not asked for yet).
2. Datagram mode on the punched socket (decision 2), with a replay-window check and a fuzz run on the decoder.
3. Interface layer on Linux first (no driver issue), then macOS, then Windows once the driver question is decided.
4. Address derivation, routing table from the admitted peers, name records.
5. pnet under WebSocket, revocation lists over gossipsub, certificate renewal, delegated issuers.
