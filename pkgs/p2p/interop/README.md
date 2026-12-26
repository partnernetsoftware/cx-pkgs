# libp2p interop (reference node: go-libp2p)

The reference peer below (save as `main.go`) is a throwaway reference peer written against the public go-libp2p API (TCP + noise + yamux, ping, identify).
It is not built or shipped by this registry. Seed byte `B` gives the key `B, B+1, ... B+31`.

```sh
mkdir /tmp/ref && cd /tmp/ref      # save the source below as main.go here
go mod init ref && go mod tidy && go build -o refnode .
cx build pkgs/p2p/interop/p2pping.cx -o /tmp/p2pping

# cx dials go-libp2p
./refnode server 1 /ip4/127.0.0.1/tcp/4101 &                                  # prints /ip4/127.0.0.1/tcp/4101 12D3KooWJ1Ts...
/tmp/p2pping dial 127.0.0.1 4101 1 12D3KooWJ1TsijH7H5F74hfAD5XishQz3sxrmAtVY37GtNd9CqYf

# go-libp2p dials cx
/tmp/p2pping serve 4102 7 40 &                             # prints LISTEN 4102 <peer id>
./refnode client 9 0 /ip4/127.0.0.1/tcp/4102/p2p/<peer id>
```

Verified 2026-12-21 (cx 0.5.147, go-libp2p latest): both directions negotiate multistream-select, /noise, /yamux/1.0.0,
and answer /ipfs/ping/1.0.0 and /ipfs/id/1.0.0.

## WebSocket

```sh
./refnode server 1 /ip4/127.0.0.1/tcp/4301/ws &     # the server argument is a listen multiaddr (tcp or ws)
/tmp/p2pping dial-ws 127.0.0.1 4301 1 <peer id>      # cx dials go over WebSocket: identify + 3 pings
/tmp/p2pping serve-ws 4302 7 40 &
./refnode client 9 0 /ip4/127.0.0.1/tcp/4302/ws/p2p/<peer id>   # go dials cx over WebSocket: 3 pings + agent
```

## AutoNAT

```sh
./refnode server 1 /ip4/127.0.0.1/tcp/4401 &    # refnode enables the AutoNAT service
/tmp/p2pping autonat 127.0.0.1 4401 5           # AUTONAT rc=0 status=101
```

go-libp2p parses the cx request and answers with a well-formed DIAL_RESPONSE; status 101 (E_DIAL_REFUSED) is its policy for loopback and
private addresses. The dial-back path itself is covered by `check-autonat` between two cx hosts.

## Kademlia (go-libp2p-kad-dht)

```sh
# cx dials a go DHT server (5 peers in its table): KAD PING rc=0, FIND_NODE peers=5
./refdht server 1 4201 &   &&   /tmp/p2pping kaddial 127.0.0.1 4201 3
# go DHT client (ping + GetClosestPeers) against a cx server
/tmp/p2pping kadserve 4202 7 &   &&   ./refdht client 9 0 /ip4/127.0.0.1/tcp/4202/p2p/<peer id>
```

In the second run the go client also calls `d.Provide` for a CID and `d.FindProvidersAsync` against the cx node, which stores and returns the provider record (`PROVIDERS stored=1`).

`refdht` is the same program shape as refnode below, using `dht.New(ctx, h, dht.Mode(dht.ModeServer), dht.DisableAutoRefresh())`,
`d.Ping` and `d.GetClosestPeers`. Verified 2026-12-21 with go-libp2p v0.55 and go-libp2p-kad-dht v0.43.1 (go only returns peers it can
reach, so the synthetic table entries of the cx server are filtered and it returns the cx node itself).

## refnode source

```go
package main

import (
	"context"
	"crypto/ed25519"
	"fmt"
	"os"
	"strconv"
	"time"

	"github.com/libp2p/go-libp2p"
	"github.com/libp2p/go-libp2p/core/crypto"
	"github.com/libp2p/go-libp2p/core/peer"
	"github.com/libp2p/go-libp2p/p2p/muxer/yamux"
	"github.com/libp2p/go-libp2p/p2p/protocol/ping"
	"github.com/libp2p/go-libp2p/p2p/security/noise"
	"github.com/libp2p/go-libp2p/p2p/transport/tcp"
	"github.com/libp2p/go-libp2p/p2p/transport/websocket"
	ma "github.com/multiformats/go-multiaddr"
)

func main() {
	seed := make([]byte, 32)
	b, _ := strconv.Atoi(os.Args[2])
	for i := range seed {
		seed[i] = byte(b + i)
	}
	priv, _ := crypto.UnmarshalEd25519PrivateKey(ed25519.NewKeyFromSeed(seed))
	h, err := libp2p.New(libp2p.Identity(priv), libp2p.ListenAddrStrings(os.Args[3]),
		libp2p.Security(noise.ID, noise.New), libp2p.Muxer(yamux.ID, yamux.DefaultTransport),
		libp2p.Transport(tcp.NewTCPTransport), libp2p.Transport(websocket.New), libp2p.EnableNATService(), libp2p.DisableRelay())
	if os.Args[1] == "client" {
		h, err = libp2p.New(libp2p.Identity(priv), libp2p.NoListenAddrs, libp2p.Security(noise.ID, noise.New),
			libp2p.Muxer(yamux.ID, yamux.DefaultTransport), libp2p.Transport(tcp.NewTCPTransport), libp2p.Transport(websocket.New), libp2p.DisableRelay())
	}
	if err != nil {
		panic(err)
	}
	if os.Args[1] == "server" {
		for _, a := range h.Addrs() {
			fmt.Println("ADDR", a, h.ID())
		}
		time.Sleep(60 * time.Second)
		return
	}
	// client: dial os.Args[4] (multiaddr incl /p2p/id), ping 3 times, identify
	addr, _ := ma.NewMultiaddr(os.Args[4])
	info, err := peer.AddrInfoFromP2pAddr(addr)
	if err != nil {
		panic(err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	if err := h.Connect(ctx, *info); err != nil {
		fmt.Println("CONNECT FAIL", err)
		os.Exit(1)
	}
	n := 0
	for r := range ping.Ping(ctx, h, info.ID) {
		if r.Error != nil {
			fmt.Println("PING FAIL", r.Error)
			os.Exit(1)
		}
		fmt.Println("PING OK", r.RTT)
		if n++; n == 3 {
			break
		}
	}
	agent, _ := h.Peerstore().Get(info.ID, "AgentVersion")
	fmt.Println("AGENT", agent)
}
```

## Private network (PSK v1, go-libp2p v0.55)
`p2pping dial` and `p2pping serve` run inside a private network when `P2PPING_PSK_HEX` holds the 64-hex-character key. `refpnet` below is `refnode` with
`libp2p.PrivateNetwork(psk)` (key from `PSK_HEX`), TCP only, no relay and no AutoNAT. Seed bytes as above.

```sh
K=0102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f20
PSK_HEX=$K ./refpnet server 1 /ip4/127.0.0.1/tcp/4811 &                  # prints ADDR /ip4/127.0.0.1/tcp/4811 <peer id>
P2PPING_PSK_HEX=$K p2pping dial 127.0.0.1 4811 9 <peer id>               # identify + 3 pings: rc=0
P2PPING_PSK_HEX=$K p2pping serve 4812 5 30 &                             # prints LISTEN 4812 <peer id>
PSK_HEX=$K ./refpnet client 9 0 /ip4/127.0.0.1/tcp/4812/p2p/<peer id>    # 3 PING OK, DONE
```
Both directions pass. A cx dial with another key, or with none, fails (`DIAL FAIL -74`, the Noise handshake sees garbage); a go client with another key
times out in "failed to negotiate security protocol".

```go
package main

import (
	"context"
	"crypto/ed25519"
	"encoding/hex"
	"fmt"
	"os"
	"strconv"
	"time"

	"github.com/libp2p/go-libp2p"
	"github.com/libp2p/go-libp2p/core/crypto"
	"github.com/libp2p/go-libp2p/core/peer"
	"github.com/libp2p/go-libp2p/p2p/muxer/yamux"
	"github.com/libp2p/go-libp2p/p2p/protocol/ping"
	"github.com/libp2p/go-libp2p/p2p/security/noise"
	"github.com/libp2p/go-libp2p/p2p/transport/tcp"
	ma "github.com/multiformats/go-multiaddr"
)

// refpnet server SEEDBYTE LISTEN | refpnet client SEEDBYTE 0 ADDR ; PSK_HEX in the environment
func main() {
	seed := make([]byte, 32)
	b, _ := strconv.Atoi(os.Args[2])
	for i := range seed {
		seed[i] = byte(b + i)
	}
	priv, _ := crypto.UnmarshalEd25519PrivateKey(ed25519.NewKeyFromSeed(seed))
	psk, err := hex.DecodeString(os.Getenv("PSK_HEX"))
	if err != nil || len(psk) != 32 {
		panic("PSK_HEX")
	}
	opts := []libp2p.Option{libp2p.Identity(priv), libp2p.Security(noise.ID, noise.New), libp2p.Muxer(yamux.ID, yamux.DefaultTransport),
		libp2p.Transport(tcp.NewTCPTransport), libp2p.DisableRelay(), libp2p.PrivateNetwork(psk)}
	if os.Args[1] == "server" {
		opts = append(opts, libp2p.ListenAddrStrings(os.Args[3]))
	} else {
		opts = append(opts, libp2p.NoListenAddrs)
	}
	h, err := libp2p.New(opts...)
	if err != nil {
		panic(err)
	}
	if os.Args[1] == "server" {
		for _, a := range h.Addrs() {
			fmt.Println("ADDR", a, h.ID())
		}
		time.Sleep(40 * time.Second)
		return
	}
	addr, _ := ma.NewMultiaddr(os.Args[4])
	info, err := peer.AddrInfoFromP2pAddr(addr)
	if err != nil {
		panic(err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 12*time.Second)
	defer cancel()
	if err := h.Connect(ctx, *info); err != nil {
		fmt.Println("CONNECT FAIL", err)
		os.Exit(1)
	}
	n := 0
	for r := range ping.Ping(ctx, h, info.ID) {
		if r.Error != nil {
			fmt.Println("PING FAIL", r.Error)
			os.Exit(1)
		}
		fmt.Println("PING OK", r.RTT)
		if n++; n == 3 {
			break
		}
	}
	fmt.Println("DONE")
}
```

## Circuit relay v2
`p2pping relayserve PORT SEED [SECS]` is a cx relay, `p2pping relayb IP PORT SEED` reserves on a relay and accepts one circuit,
`p2pping relaya IP PORT SEED TARGET_PEERID` connects to B through the relay and runs identify + 3 pings end to end.

Both directions were run against go-libp2p v0.55.0 (reference node below, `refrelay relay SEED LISTEN` / `refrelay dial SEED CIRCUITADDR`):
- go relay service + cx B + cx A: RESERVE returns the go limits (128 KiB, 120 s), circuit connects, pings pass.
- cx relay + cx B + go client dialing `/ip4/127.0.0.1/tcp/PORT/p2p/RELAYID/p2p-circuit/p2p/BID`: three pings pass.

Reference source (go build, module go-libp2p v0.55.0, Go 1.24):

```go
package main

import (
	"context"
	"crypto/ed25519"
	"fmt"
	"os"
	"strconv"
	"time"

	"github.com/libp2p/go-libp2p"
	"github.com/libp2p/go-libp2p/core/crypto"
	net "github.com/libp2p/go-libp2p/core/network"
	"github.com/libp2p/go-libp2p/core/peer"
	"github.com/libp2p/go-libp2p/p2p/muxer/yamux"
	"github.com/libp2p/go-libp2p/p2p/protocol/ping"
	"github.com/libp2p/go-libp2p/p2p/security/noise"
	"github.com/libp2p/go-libp2p/p2p/transport/tcp"
	ma "github.com/multiformats/go-multiaddr"
)

func key(b int) crypto.PrivKey {
	seed := make([]byte, 32)
	for i := range seed { seed[i] = byte(b + i) }
	k, _ := crypto.UnmarshalEd25519PrivateKey(ed25519.NewKeyFromSeed(seed))
	return k
}

func main() {
	b, _ := strconv.Atoi(os.Args[2])
	opts := []libp2p.Option{libp2p.Identity(key(b)), libp2p.Security(noise.ID, noise.New),
		libp2p.Muxer(yamux.ID, yamux.DefaultTransport), libp2p.Transport(tcp.NewTCPTransport)}
	if os.Args[1] == "relay" {
		h, err := libp2p.New(append(opts, libp2p.ListenAddrStrings(os.Args[3]), libp2p.EnableRelayService(), libp2p.ForceReachabilityPublic())...)
		if err != nil { panic(err) }
		for _, a := range h.Addrs() { fmt.Println("ADDR", a, h.ID()) }
		time.Sleep(90 * time.Second)
		return
	}
	h, err := libp2p.New(append(opts, libp2p.NoListenAddrs, libp2p.EnableRelay())...)
	if err != nil { panic(err) }
	addr, _ := ma.NewMultiaddr(os.Args[3])
	info, _ := peer.AddrInfoFromP2pAddr(addr)
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	ctx = net.WithAllowLimitedConn(ctx, "ping")
	if err := h.Connect(ctx, *info); err != nil { fmt.Println("CONNECT FAIL", err); os.Exit(1) }
	n := 0
	for r := range ping.Ping(ctx, h, info.ID) {
		if r.Error != nil { fmt.Println("PING FAIL", r.Error); os.Exit(1) }
		fmt.Println("PING OK", r.RTT)
		if n++; n == 3 { break }
	}
}
```

## Bitswap 1.2.0

One wantlist for a whole file (`p2pping bsmany IP PORT SEED ROOTCID` against `bsgo serve`): boxo answers all the wants at once, each block on its own stream, so a host must take dozens of concurrent inbound streams (`LPH_MAXS` = 128) and close its side of each one; `check-streams` holds that.
`p2pping bsserve PORT SEED SIZE CHUNK VER` holds the test file (byte i = (i*7+3) % 251) as a UnixFS DAG and serves it; `p2pping bsfetch IP PORT SEED ROOTCID SIZE`
fetches it by CID over Bitswap, re-hashing every block, and compares. The go side is `bsgo serve|fetch` below (boxo v0.43.0, which needs Go 1.26; run
`go mod tidy` after `go get github.com/ipfs/boxo`). Run in both directions with 1 000 000 bytes in 262144-byte chunks (CIDv0, 5 blocks, each larger than
the yamux window) and 700 000 bytes in 100000-byte chunks (CIDv1, 8 blocks): the file arrives intact each way and the root CID equals the one boxo computes.

```go
package main

import (
	"bytes"
	"context"
	"crypto/ed25519"
	"fmt"
	"io"
	"os"
	"strconv"
	"time"

	"github.com/ipfs/boxo/bitswap"
	bsnet "github.com/ipfs/boxo/bitswap/network/bsnet"
	"github.com/ipfs/boxo/blockservice"
	"github.com/ipfs/boxo/blockstore"
	chunker "github.com/ipfs/boxo/chunker"
	"github.com/ipfs/boxo/ipld/merkledag"
	"github.com/ipfs/boxo/ipld/unixfs/importer/balanced"
	h "github.com/ipfs/boxo/ipld/unixfs/importer/helpers"
	uio "github.com/ipfs/boxo/ipld/unixfs/io"
	"github.com/ipfs/go-cid"
	ds "github.com/ipfs/go-datastore"
	dssync "github.com/ipfs/go-datastore/sync"
	"github.com/libp2p/go-libp2p"
	"github.com/libp2p/go-libp2p/core/crypto"
	"github.com/libp2p/go-libp2p/core/peer"
	"github.com/libp2p/go-libp2p/p2p/muxer/yamux"
	"github.com/libp2p/go-libp2p/p2p/security/noise"
	"github.com/libp2p/go-libp2p/p2p/transport/tcp"
	ma "github.com/multiformats/go-multiaddr"
	mh "github.com/multiformats/go-multihash"
)

func key(b int) crypto.PrivKey {
	seed := make([]byte, 32)
	for i := range seed {
		seed[i] = byte(b + i)
	}
	k, _ := crypto.UnmarshalEd25519PrivateKey(ed25519.NewKeyFromSeed(seed))
	return k
}

type nodisc struct{}

func (nodisc) FindProvidersAsync(ctx context.Context, c cid.Cid, n int) <-chan peer.AddrInfo {
	ch := make(chan peer.AddrInfo)
	close(ch)
	return ch
}
func (nodisc) Provide(ctx context.Context, c cid.Cid, b bool) error { return nil }

// serve SEED LISTEN SIZE CHUNK VER      : bitswap server holding the test file (byte i = (i*7+3)%251)
// fetch SEED CXADDR ROOTCID SIZE        : bitswap client, reads the file through merkledag and compares
func main() {
	b, _ := strconv.Atoi(os.Args[2])
	opts := []libp2p.Option{libp2p.Identity(key(b)), libp2p.Security(noise.ID, noise.New), libp2p.Muxer(yamux.ID, yamux.DefaultTransport), libp2p.Transport(tcp.NewTCPTransport)}
	ctx := context.Background()
	bs := blockstore.NewBlockstore(dssync.MutexWrap(ds.NewMapDatastore()))
	if os.Args[1] == "serve" {
		h0, err := libp2p.New(append(opts, libp2p.ListenAddrStrings(os.Args[3]))...)
		if err != nil {
			panic(err)
		}
		size, _ := strconv.Atoi(os.Args[4])
		cs, _ := strconv.Atoi(os.Args[5])
		ver, _ := strconv.Atoi(os.Args[6])
		buf := make([]byte, size)
		for i := range buf {
			buf[i] = byte((i*7 + 3) % 251)
		}
		dsrv := merkledag.NewDAGService(blockservice.New(bs, nil))
		prefix := cid.Prefix{Version: uint64(ver), Codec: cid.DagProtobuf, MhType: mh.SHA2_256, MhLength: -1}
		db := h.DagBuilderParams{Dagserv: dsrv, Maxlinks: h.DefaultLinksPerBlock, CidBuilder: prefix}
		dbh, _ := db.New(chunker.NewSizeSplitter(bytes.NewReader(buf), int64(cs)))
		nd, err := balanced.Layout(dbh)
		if err != nil {
			panic(err)
		}
		bsw := bitswap.New(ctx, bsnet.NewFromIpfsHost(h0), nodisc{}, bs)
		_ = bsw
		for _, a := range h0.Addrs() {
			fmt.Println("ADDR", a, h0.ID())
		}
		fmt.Println("ROOT", nd.Cid())
		time.Sleep(60 * time.Second)
		return
	}
	h0, err := libp2p.New(append(opts, libp2p.NoListenAddrs)...)
	if err != nil {
		panic(err)
	}
	addr, _ := ma.NewMultiaddr(os.Args[3])
	info, _ := peer.AddrInfoFromP2pAddr(addr)
	cctx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	if err := h0.Connect(cctx, *info); err != nil {
		fmt.Println("CONNECT FAIL", err)
		os.Exit(1)
	}
	bsw := bitswap.New(ctx, bsnet.NewFromIpfsHost(h0), nodisc{}, bs)
	dsrv := merkledag.NewDAGService(blockservice.New(bs, bsw))
	c, _ := cid.Decode(os.Args[4])
	size, _ := strconv.Atoi(os.Args[5])
	nd, err := dsrv.Get(cctx, c)
	if err != nil {
		fmt.Println("GET FAIL", err)
		os.Exit(1)
	}
	r, err := uio.NewDagReader(cctx, nd, dsrv)
	if err != nil {
		fmt.Println("READER FAIL", err)
		os.Exit(1)
	}
	got, err := io.ReadAll(r)
	if err != nil {
		fmt.Println("READ FAIL", err)
		os.Exit(1)
	}
	ok := len(got) == size
	for i := range got {
		if got[i] != byte((i*7+3)%251) {
			ok = false
		}
	}
	fmt.Println("FETCHED", len(got), "match", ok)
}
```

## Simultaneous connect (2026-12-22)

`p2pping punch LPORT RPORT SEEDBYTE [SECONDS]` dials 127.0.0.1:RPORT from LPORT with `lph_punch(..., initiator=2)`, so the two ends settle
the Noise roles with `/libp2p/simultaneous-connect`. Against go-libp2p v0.55.0 (reference program below, `sc SEED LISTENPORT REMOTEPORT PEERID`):

```
./p2pping punch 4411 4412 9 25 &          # prints PEER <id>
./sc 5 4412 4411 <cx peer id>             # go dials with network.WithSimultaneousConnect, retrying every 10 ms
```

go listens on 4412, so cx's own dial from 4411 reaches go's listener as an ordinary connection: go answers `na` to the simultaneous-connect
proposal, cx stays the Noise initiator, and three pings succeed ("conn Inbound" on the go side). The nonce-selection branch (`select:N`,
`initiator`/`responder`) is exercised only between two cx peers (`check-punch`): on loopback a listener always wins the race against a
crossing SYN, so go's own simultaneous-open dial is not reproduced here.

Reference program (throwaway, written against the public go-libp2p API; `go mod init sc && go mod tidy && go build -o sc .`):

```go
package main

import (
	"context"
	"fmt"
	"os"
	"strconv"
	"time"

	"github.com/libp2p/go-libp2p"
	"github.com/libp2p/go-libp2p/core/network"
	"github.com/libp2p/go-libp2p/core/peer"
	"github.com/libp2p/go-libp2p/p2p/protocol/ping"
	ma "github.com/multiformats/go-multiaddr"
)

// sc SEED LOCALPORT REMOTEPORT REMOTEPEERID: simultaneous-open dial towards 127.0.0.1:REMOTEPORT from the listening port LOCALPORT
func main() {
	seed, _ := strconv.Atoi(os.Args[1])
	b := make([]byte, 32)
	for i := range b { b[i] = byte(seed + i) }
	sk, _ := ed25519Key(b)
	h, err := libp2p.New(libp2p.Identity(sk), libp2p.ListenAddrStrings("/ip4/127.0.0.1/tcp/"+os.Args[2]), libp2p.DisableRelay())
	if err != nil { fmt.Println("ERR new", err); os.Exit(1) }
	fmt.Println("go peer", h.ID())
	pid, err := peer.Decode(os.Args[4])
	if err != nil { fmt.Println("ERR peer", err); os.Exit(1) }
	addr, _ := ma.NewMultiaddr("/ip4/127.0.0.1/tcp/" + os.Args[3])
	h.Peerstore().AddAddr(pid, addr, time.Hour)
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	ctx = network.WithSimultaneousConnect(ctx, true, "cx-interop")
	for n := 0; len(h.Network().ConnsToPeer(pid)) == 0; n++ {
		if ctx.Err() != nil { fmt.Println("ERR connect timeout after", n); os.Exit(2) }
		dctx, dc := context.WithTimeout(ctx, 400*time.Millisecond)
		h.Network().ClosePeer(pid)
		h.Connect(dctx, peer.AddrInfo{ID: pid, Addrs: []ma.Multiaddr{addr}})
		dc()
		time.Sleep(10 * time.Millisecond)
	}
	for _, c := range h.Network().ConnsToPeer(pid) { fmt.Println("conn", c.Stat().Direction, c.RemoteMultiaddr()) }
	ps := ping.Ping(ctx, h, pid)
	for i := 0; i < 3; i++ { r := <-ps; fmt.Println("ping", r.RTT, r.Error) }
	fmt.Println("SC_GO_OK")
}
```

```go
package main

import (
	"crypto/ed25519"

	"github.com/libp2p/go-libp2p/core/crypto"
)

func ed25519Key(seed []byte) (crypto.PrivKey, error) {
	k := ed25519.NewKeyFromSeed(seed)
	return crypto.UnmarshalEd25519PrivateKey(k)
}
```

## Identify push (2026-12-22)

`check-idpush` covers cx to cx in both directions. Against go-libp2p (v0.55.0): a go node (`idgo`, source below) waits for a peer, then registers a stream handler, which makes go push its new protocol list; cx pushes its own list and a listen address.

```
./idgo-bin 7 /ip4/127.0.0.1/tcp/4611 4 &               # prints READY <peer id>; after the run prints what its peerstore holds for the cx peer
p2pping idpush 127.0.0.1 4611 9 6                      # PUSH rc=0, then PUSHED n=1 with go's protocols (/go/extra/1.0.0 ...)
```

go's peerstore afterwards: protocols include `/cx/extra/1.0.0`, `/ipfs/id/push/1.0.0`, address `/ip4/203.0.113.7/tcp/8080`, agent `cx-p2p/0.1`. go's push also carries a signed peer record (field 8) that cx ignores.

idgo source (main.go, same go.mod as refnode):

```go
package main

import (
	"crypto/ed25519"
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/libp2p/go-libp2p"
	"github.com/libp2p/go-libp2p/core/crypto"
	"github.com/libp2p/go-libp2p/core/network"
	"github.com/libp2p/go-libp2p/core/protocol"
	"github.com/libp2p/go-libp2p/p2p/muxer/yamux"
	"github.com/libp2p/go-libp2p/p2p/security/noise"
	"github.com/libp2p/go-libp2p/p2p/transport/tcp"
)

// idgo SEED LISTEN SECONDS : waits for a peer, adds a stream handler (go pushes its new protocol list), then prints what the peerstore holds for the peer
func main() {
	b, _ := strconv.Atoi(os.Args[1])
	secs, _ := strconv.Atoi(os.Args[3])
	seed := make([]byte, 32)
	for i := range seed {
		seed[i] = byte(b + i)
	}
	k, _ := crypto.UnmarshalEd25519PrivateKey(ed25519.NewKeyFromSeed(seed))
	h, err := libp2p.New(libp2p.Identity(k), libp2p.Security(noise.ID, noise.New), libp2p.Muxer(yamux.ID, yamux.DefaultTransport), libp2p.Transport(tcp.NewTCPTransport), libp2p.ListenAddrStrings(os.Args[2]))
	if err != nil {
		panic(err)
	}
	fmt.Println("READY", h.ID())
	done := make(chan struct{}, 1)
	h.Network().Notify(&network.NotifyBundle{ConnectedF: func(n network.Network, c network.Conn) {
		select {
		case done <- struct{}{}:
		default:
		}
	}})
	<-done
	time.Sleep(1500 * time.Millisecond)
	h.SetStreamHandler(protocol.ID("/go/extra/1.0.0"), func(s network.Stream) { s.Close() })
	time.Sleep(time.Duration(secs) * time.Second)
	for _, p := range h.Network().Peers() {
		ps, _ := h.Peerstore().GetProtocols(p)
		var l []string
		for _, x := range ps {
			l = append(l, string(x))
		}
		fmt.Println("PEER-PROTOCOLS", strings.Join(l, ","))
		fmt.Println("PEER-ADDRS", h.Peerstore().Addrs(p))
		av, _ := h.Peerstore().Get(p, "AgentVersion")
		fmt.Println("PEER-AGENT", av)
	}
}
```

## AutoNAT v2 (2026-12-22)

`check-autonat2` covers cx to cx. Against go-libp2p v0.55 (`an2go`, source below; go side uses `autonatv2.AllowPrivateAddrs` because everything is loopback), both directions:

```
# go client asks the cx server to dial go's listen address: RESULT .../tcp/4624 0 Public
./an2go-bin id 9 x                                      # peer id of the cx server (seed 9)
p2pping an2serve 4623 9 25 &
./an2go-bin client 3 /ip4/127.0.0.1/tcp/4624 /ip4/127.0.0.1/tcp/4623/p2p/<id of seed 9>
# cx client asks the go server: AUTONAT2 rc=0 status=200 idx=0 dial_status=200, and the dial-back listener reports nonce-matched=1
./an2go-bin server 3 /ip4/127.0.0.1/tcp/4625 15 &
p2pping an2check 127.0.0.1 4625 5 4626
```

an2go source (main.go, same go.mod as refnode):

```go
package main

import (
	"context"
	"crypto/ed25519"
	"fmt"
	"os"
	"strconv"
	"time"

	"github.com/libp2p/go-libp2p"
	"github.com/libp2p/go-libp2p/core/crypto"
	"github.com/libp2p/go-libp2p/core/host"
	"github.com/libp2p/go-libp2p/core/peer"
	"github.com/libp2p/go-libp2p/p2p/muxer/yamux"
	"github.com/libp2p/go-libp2p/p2p/protocol/autonatv2"
	"github.com/libp2p/go-libp2p/p2p/security/noise"
	"github.com/libp2p/go-libp2p/p2p/transport/tcp"
	ma "github.com/multiformats/go-multiaddr"
)

func newHost(b int, listen string) host.Host {
	seed := make([]byte, 32)
	for i := range seed {
		seed[i] = byte(b + i)
	}
	k, _ := crypto.UnmarshalEd25519PrivateKey(ed25519.NewKeyFromSeed(seed))
	opts := []libp2p.Option{libp2p.Identity(k), libp2p.Security(noise.ID, noise.New), libp2p.Muxer(yamux.ID, yamux.DefaultTransport), libp2p.Transport(tcp.NewTCPTransport)}
	if listen != "" {
		opts = append(opts, libp2p.ListenAddrStrings(listen))
	} else {
		opts = append(opts, libp2p.NoListenAddrs)
	}
	h, err := libp2p.New(opts...)
	if err != nil {
		panic(err)
	}
	return h
}

// an2go server SEED LISTEN SECONDS          : AutoNAT v2 server (private addresses allowed) that dials back with its own dialer host
// an2go client SEED LISTEN CXADDR           : AutoNAT v2 client; asks the cx server at CXADDR (multiaddr with /p2p/) to dial its LISTEN address
func main() {
	b, _ := strconv.Atoi(os.Args[2])
	if os.Args[1] == "id" {
		fmt.Println(newHost(b, "").ID())
		return
	}
	h := newHost(b, os.Args[3])
	dialer := newHost(b+100, "")
	an, err := autonatv2.New(dialer, autonatv2.AllowPrivateAddrs)
	if err != nil {
		panic(err)
	}
	if err := an.Start(h); err != nil {
		panic(err)
	}
	fmt.Println("READY", h.ID(), h.Addrs())
	if os.Args[1] == "server" {
		secs, _ := strconv.Atoi(os.Args[4])
		time.Sleep(time.Duration(secs) * time.Second)
		return
	}
	m, _ := ma.NewMultiaddr(os.Args[4])
	ai, err := peer.AddrInfoFromP2pAddr(m)
	if err != nil {
		panic(err)
	}
	if err := h.Connect(context.Background(), *ai); err != nil {
		panic(err)
	}
	time.Sleep(2 * time.Second)
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	res, err := an.GetReachability(ctx, []autonatv2.Request{{Addr: h.Addrs()[0], SendDialData: true}})
	fmt.Println("RESULT", res.Addr, res.Idx, res.Reachability, err)
}
```


## IPNS records (boxo v0.43)

`p2pping ipnsmake SEEDBYTE SEQ EOL_UNIX` prints the record (hex) for the fixed value /ipfs/bafkreigh2akiscaildcqabsyg3dfr6chu3fgpregiymsck7e7aqa4s52zy; `p2pping ipnscheck SEEDBYTE HEX NOW_UNIX`
validates one the way a DHT server would. The go side is `ipnsgo make SEEDBYTE SEQ EOL V1COMPAT` / `ipnsgo check SEEDBYTE HEX 0` (seed[i] = SEEDBYTE + i; Ed25519 key, `ipns.NewRecord(sk, path, seq, eol, 5*time.Minute, ipns.WithV1Compatibility(v1))`,
`ipns.MarshalRecord`, `ipns.UnmarshalRecord` + `ipns.ValidateWithName(rec, ipns.NameFromPeer(pid))`). Results: both boxo record shapes (v2 only and with the legacy v1 fields) validate here,
a record made here validates in boxo, and a flipped signature byte is refused by both. The two boxo records are the vectors in `check-ipns`.

## rust-libp2p (v0.56)

A second implementation to check against. The reference peer is a throwaway program written against the public rust-libp2p API (TCP + noise + yamux, ping, identify, Kademlia in server mode); it is not built or shipped by this registry. `Cargo.toml`:

```toml
[package]
name = "rustref"
version = "0.1.0"
edition = "2021"

[dependencies]
libp2p = { version = "0.56", features = ["tokio", "tcp", "noise", "yamux", "ping", "identify", "kad", "macros", "ed25519"] }
tokio = { version = "1", features = ["full"] }
futures = "0.3"
```

`src/main.rs` (`rustref server SEED PORT [SECS]` listens; `rustref client SEED /ip4/../tcp/../p2p/ID [SECS]` dials, waits for 3 pings, identify and a `get_closest_peers` query; seed byte `B` gives the key `B, B+1, ... B+31`):

```rust
use futures::StreamExt;
use libp2p::{identify, identity, kad, noise, ping, swarm::{NetworkBehaviour, SwarmEvent}, tcp, yamux, Multiaddr, SwarmBuilder};
use std::time::Duration;

#[derive(NetworkBehaviour)]
struct B { ping: ping::Behaviour, identify: identify::Behaviour, kad: kad::Behaviour<kad::store::MemoryStore> }

fn key(seed: u8) -> identity::Keypair {
    let mut b = [0u8; 32];
    for i in 0..32 { b[i] = seed.wrapping_add(i as u8); }
    identity::Keypair::ed25519_from_bytes(b).unwrap()
}

#[tokio::main]
async fn main() {
    let a: Vec<String> = std::env::args().collect();
    let mode = a[1].clone();
    let seed: u8 = a[2].parse().unwrap();
    let kp = key(seed);
    let mut swarm = SwarmBuilder::with_existing_identity(kp.clone())
        .with_tokio()
        .with_tcp(tcp::Config::default(), noise::Config::new, yamux::Config::default).unwrap()
        .with_behaviour(|k| {
            let id = k.public().to_peer_id();
            let mut kc = kad::Config::new(kad::PROTOCOL_NAME);
            kc.set_query_timeout(Duration::from_secs(10));
            let mut kd = kad::Behaviour::with_config(id, kad::store::MemoryStore::new(id), kc);
            kd.set_mode(Some(kad::Mode::Server));
            B { ping: ping::Behaviour::new(ping::Config::new().with_interval(Duration::from_millis(300))),
                identify: identify::Behaviour::new(identify::Config::new("/rustref/1.0.0".into(), k.public()).with_agent_version("rustref/0.1".into())),
                kad: kd }
        }).unwrap()
        .with_swarm_config(|c| c.with_idle_connection_timeout(Duration::from_secs(60)))
        .build();
    let me = swarm.local_peer_id().to_string();
    let mut pings = 0; let mut ids = 0; let mut kad_ok = false;
    if mode == "server" {
        swarm.listen_on(format!("/ip4/127.0.0.1/tcp/{}", a[3]).parse().unwrap()).unwrap();
        println!("LISTEN {} {}", a[3], me);
    } else {
        let addr: Multiaddr = a[3].parse().unwrap();
        println!("DIAL {} from {}", addr, me);
        swarm.dial(addr).unwrap();
    }
    let deadline = tokio::time::sleep(Duration::from_secs(a.get(4).map(|s| s.parse().unwrap()).unwrap_or(20)));
    tokio::pin!(deadline);
    loop {
        tokio::select! {
            _ = &mut deadline => break,
            ev = swarm.select_next_some() => match ev {
                SwarmEvent::Behaviour(BEvent::Ping(e)) => { if e.result.is_ok() { pings += 1; println!("PING ok {} from {}", pings, e.peer); } else { println!("PING err {:?}", e.result); } }
                SwarmEvent::Behaviour(BEvent::Identify(identify::Event::Received { info, peer_id, .. })) => {
                    ids += 1; println!("IDENTIFY {} agent={} protos={} listen={:?}", peer_id, info.agent_version, info.protocols.len(), info.listen_addrs);
                    if mode == "client" { for p in &info.protocols { println!("  proto {}", p); } swarm.behaviour_mut().kad.add_address(&peer_id, a[3].parse().unwrap()); let t = identity::PeerId::random(); swarm.behaviour_mut().kad.get_closest_peers(t); }
                }
                SwarmEvent::Behaviour(BEvent::Kad(kad::Event::OutboundQueryProgressed { result: kad::QueryResult::GetClosestPeers(r), .. })) => { println!("KAD get_closest_peers {:?}", r.as_ref().map(|o| o.peers.len())); kad_ok = r.is_ok(); }
                SwarmEvent::ConnectionEstablished { peer_id, .. } => println!("CONNECTED {}", peer_id),
                SwarmEvent::OutgoingConnectionError { error, .. } => { println!("DIAL ERROR {:?}", error); }
                SwarmEvent::IncomingConnectionError { error, .. } => { println!("INCOMING ERROR {:?}", error); }
                SwarmEvent::NewListenAddr { address, .. } => println!("LISTENING {}", address),
                SwarmEvent::ConnectionClosed { cause, .. } => println!("CLOSED {:?}", cause),
                _ => {}
            }
        }
        if mode == "client" && pings >= 3 && ids >= 1 && kad_ok { break; }
    }
    println!("RESULT pings={} identify={} kad={}", pings, ids, kad_ok);
}
```

```sh
cargo build --release          # about 1 minute
# cx dials rust-libp2p (seed 9 for cx: the same seed on both sides is refused as a self-connection)
./target/release/rustref server 1 4602 25 &                       # prints LISTEN 4602 12D3KooWJ1Ts...
/tmp/p2pping dial 127.0.0.1 4602 9 12D3KooWJ1TsijH7H5F74hfAD5XishQz3sxrmAtVY37GtNd9CqYf
# rust-libp2p dials cx: identify, 3 pings, Kademlia get_closest_peers
/tmp/p2pping kadserve 4603 7 &                                    # prints LISTEN 4603 <peer id>
./target/release/rustref client 9 /ip4/127.0.0.1/tcp/4603/p2p/<peer id> 15    # RESULT pings=3 identify=1 kad=true
```

Verified 2026-12-23 (cx 0.5.147, rust-libp2p 0.56, rustc 1.97): both directions negotiate multistream-select, /noise and /yamux/1.0.0; cx reads rust's identify (agent, four protocols) and rust reads cx's; /ipfs/ping/1.0.0 answers both ways (3 pings); rust's `get_closest_peers` over /ipfs/kad/1.0.0 gets cx's answer. Not run against rust-libp2p: relay, DCUtR, AutoNAT, Bitswap (rust has no Bitswap in the main crates).

## DAG-CBOR and CAR (go-ipld-prime v0.24, go-car v2)

Two throwaway Go programs produced the reference bytes in `check-cbor` and `check-car` (they are not part of the registry; the purity gate keeps .go files out). Both only use the public APIs of
go-ipld-prime and go-car v2 (`go get github.com/ipld/go-car/v2` in a scratch module next to the boxo one).

`cborref` encodes a map of every kind of value with go-ipld-prime's dag-cbor encoder and prints the bytes, plus which of 13 crafted inputs go's default decoder accepts (it is lenient: it takes
float32, undefined, unsorted maps, bad UTF-8 and foreign tags, which the dag-cbor spec forbids and `p2p.cbor` refuses):

```go
package main

import (
	"bytes"
	"fmt"

	"github.com/ipfs/go-cid"
	"github.com/ipld/go-ipld-prime"
	"github.com/ipld/go-ipld-prime/codec/dagcbor"
	"github.com/ipld/go-ipld-prime/datamodel"
	cidlink "github.com/ipld/go-ipld-prime/linking/cid"
	"github.com/ipld/go-ipld-prime/node/basicnode"
	"github.com/multiformats/go-multihash"
)

func main() {
	mh, _ := multihash.Sum([]byte("hello"), multihash.SHA2_256, -1)
	c := cid.NewCidV1(cid.Raw, mh)
	c0 := cid.NewCidV0(mh)
	nb := basicnode.Prototype.Any.NewBuilder()
	ma, _ := nb.BeginMap(7)
	add := func(k string, f func(datamodel.NodeAssembler)) {
		va, _ := ma.AssembleEntry(k)
		f(va)
	}
	add("zeta", func(a datamodel.NodeAssembler) { a.AssignInt(-1000) })
	add("a", func(a datamodel.NodeAssembler) { a.AssignInt(18446744073709) })
	add("link", func(a datamodel.NodeAssembler) { a.AssignLink(cidlink.Link{Cid: c}) })
	add("link0", func(a datamodel.NodeAssembler) { a.AssignLink(cidlink.Link{Cid: c0}) })
	add("list", func(a datamodel.NodeAssembler) {
		la, _ := a.BeginList(5)
		la.AssembleValue().AssignBool(true)
		la.AssembleValue().AssignNull()
		la.AssembleValue().AssignFloat(1.5)
		la.AssembleValue().AssignBytes([]byte{1, 2, 3})
		la.AssembleValue().AssignString("héllo")
		la.Finish()
	})
	add("bb", func(a datamodel.NodeAssembler) { a.AssignInt(24) })
	add("longer-key", func(a datamodel.NodeAssembler) { a.AssignInt(65536) })
	ma.Finish()
	n := nb.Build()
	var buf bytes.Buffer
	if err := dagcbor.Encode(n, &buf); err != nil {
		panic(err)
	}
	fmt.Printf("ENC %x\n", buf.Bytes())
	fmt.Printf("CID1 %x\nCID0 %x\n", c.Bytes(), c0.Bytes())
	// strictness: does go accept these?
	cases := map[string]string{
		"nonminimal-int":   "1800",
		"nonminimal-int2":  "190001",
		"indefinite-array": "9fff",
		"unsorted-map":     "a2616201616101",
		"dup-key":          "a2616101616102",
		"int-key":          "a10101",
		"float32":          "fa3fc00000",
		"nan":              "fb7ff8000000000000",
		"undefined":        "f7",
		"tag-1":            "c101",
		"bad-utf8":         "62c328",
		"ok-map":           "a2616101616202",
		"float64-1.5":      "fb3ff8000000000000",
	}
	for name, h := range cases {
		var b []byte
		fmt.Sscanf(h, "%x", &b)
		nb := basicnode.Prototype.Any.NewBuilder()
		err := dagcbor.Decode(nb, bytes.NewReader(b))
		fmt.Printf("CASE %s %v\n", name, err == nil)
	}
	_ = ipld.Link(nil)
}
```

`carref` builds a small DAG in an in-memory link system (raw blocks, a dag-pb node, a CIDv0 dag-pb node, a dag-cbor root linking them with shared blocks) and writes it with
`car.TraverseV1(ctx, &ls, root, selectorparse.CommonSelector_ExploreAllRecursively, w)`; its output is `REF_CAR` in `check-car`:

```go
package main

import (
	"bytes"
	"context"
	"fmt"

	"github.com/ipfs/go-cid"
	"github.com/ipld/go-car/v2"
	"github.com/ipld/go-codec-dagpb"
	"github.com/ipld/go-ipld-prime"
	_ "github.com/ipld/go-ipld-prime/codec/dagcbor"
	_ "github.com/ipld/go-ipld-prime/codec/raw"
	cidlink "github.com/ipld/go-ipld-prime/linking/cid"
	"github.com/ipld/go-ipld-prime/node/basicnode"
	"github.com/ipld/go-ipld-prime/fluent/qp"
	"github.com/ipld/go-ipld-prime/storage/memstore"
	selectorparse "github.com/ipld/go-ipld-prime/traversal/selector/parse"
)

func main() {
	ls := cidlink.DefaultLinkSystem()
	store := &memstore.Store{}
	ls.SetReadStorage(store)
	ls.SetWriteStorage(store)
	lpRaw := cidlink.LinkPrototype{Prefix: cid.Prefix{Version: 1, Codec: 0x55, MhType: 0x12, MhLength: 32}}
	lpPB := cidlink.LinkPrototype{Prefix: cid.Prefix{Version: 1, Codec: 0x70, MhType: 0x12, MhLength: 32}}
	lpCBOR := cidlink.LinkPrototype{Prefix: cid.Prefix{Version: 1, Codec: 0x71, MhType: 0x12, MhLength: 32}}
	lpPB0 := cidlink.LinkPrototype{Prefix: cid.Prefix{Version: 0, Codec: 0x70, MhType: 0x12, MhLength: 32}}
	ctx := context.Background()
	must := func(l ipld.Link, err error) ipld.Link {
		if err != nil {
			panic(err)
		}
		return l
	}
	r1 := must(ls.Store(ipld.LinkContext{}, lpRaw, basicnode.NewBytes([]byte("alpha"))))
	r2 := must(ls.Store(ipld.LinkContext{}, lpRaw, basicnode.NewBytes([]byte("beta beta"))))
	mkpb := func(links ...ipld.Link) ipld.Node {
		n, err := qp.BuildMap(dagpb.Type.PBNode, 2, func(ma ipld.MapAssembler) {
			qp.MapEntry(ma, "Links", qp.List(int64(len(links)), func(la ipld.ListAssembler) {
				for i, l := range links {
					i, l := i, l
					qp.ListEntry(la, qp.Map(3, func(ma ipld.MapAssembler) {
						qp.MapEntry(ma, "Hash", qp.Link(l))
						qp.MapEntry(ma, "Name", qp.String(fmt.Sprintf("f%d", i)))
						qp.MapEntry(ma, "Tsize", qp.Int(int64(10+i)))
					}))
				}
			}))
			qp.MapEntry(ma, "Data", qp.Bytes([]byte{8, 1}))
		})
		if err != nil {
			panic(err)
		}
		return n
	}
	p1 := must(ls.Store(ipld.LinkContext{}, lpPB, mkpb(r1, r2)))
	p0 := must(ls.Store(ipld.LinkContext{}, lpPB0, mkpb(r2)))
	cb, err := qp.BuildMap(basicnode.Prototype.Any, 4, func(ma ipld.MapAssembler) {
		qp.MapEntry(ma, "a", qp.Link(p1))
		qp.MapEntry(ma, "b", qp.Link(r1))
		qp.MapEntry(ma, "n", qp.Int(1))
		qp.MapEntry(ma, "z", qp.List(3, func(la ipld.ListAssembler) {
			qp.ListEntry(la, qp.Link(r1))
			qp.ListEntry(la, qp.Link(p0))
			qp.ListEntry(la, qp.Link(r2))
		}))
	})
	if err != nil {
		panic(err)
	}
	root := must(ls.Store(ipld.LinkContext{}, lpCBOR, cb))
	var buf bytes.Buffer
	if _, err := car.TraverseV1(ctx, &ls, root.(cidlink.Link).Cid, selectorparse.CommonSelector_ExploreAllRecursively, &buf); err != nil {
		panic(err)
	}
	fmt.Printf("CAR %x\n", buf.Bytes())
	fmt.Printf("ROOT %x\nR1 %x\nR2 %x\nP1 %x\nP0 %x\n", root.(cidlink.Link).Cid.Bytes(), r1.(cidlink.Link).Cid.Bytes(), r2.(cidlink.Link).Cid.Bytes(), p1.(cidlink.Link).Cid.Bytes(), p0.(cidlink.Link).Cid.Bytes())
}
```

Results: `p2p.cbor` writes the same bytes as go-ipld-prime's encoder for the cborref map; `p2p.car` reads go-car's archive with every block verified, and exporting the imported blocks gives
the same bytes back (header and depth-first order included).

## Gossipsub (go-libp2p-pubsub v0.20)

Two throwaway programs. `gsgo` is a go-libp2p host (TCP + noise + yamux, no relay) running `pubsub.NewGossipSub`, joined to topic `cx-test`; after a peer has subscribed it publishes
`go-msg-0..4` and prints everything it receives (`GOT <from> <data>`). Build it in a scratch module that requires go-libp2p and `github.com/libp2p/go-libp2p-pubsub`:

```go
package main

import (
	"context"
	"crypto/ed25519"
	"fmt"
	"os"
	"strconv"
	"time"

	"github.com/libp2p/go-libp2p"
	pubsub "github.com/libp2p/go-libp2p-pubsub"
	"github.com/libp2p/go-libp2p/core/crypto"
	"github.com/libp2p/go-libp2p/core/peer"
	"github.com/multiformats/go-multiaddr"
)

// usage: gsgo listen SEEDBYTE PORT SECONDS      | go node publishes "go-N" and prints what it receives
//        gsgo dial   SEEDBYTE ADDR SECONDS      | dials a cx node (full multiaddr with /p2p/ID)
func main() {
	mode := os.Args[1]
	sb, _ := strconv.Atoi(os.Args[2])
	seed := make([]byte, 32)
	for i := range seed {
		seed[i] = byte(sb + i)
	}
	k := ed25519.NewKeyFromSeed(seed)
	priv, _ := crypto.UnmarshalEd25519PrivateKey(k)
	opts := []libp2p.Option{libp2p.Identity(priv), libp2p.NoTransports, libp2p.Transport(tcpTransport()), libp2p.DisableRelay()}
	if mode == "listen" {
		opts = append(opts, libp2p.ListenAddrStrings("/ip4/127.0.0.1/tcp/"+os.Args[3]))
	} else {
		opts = append(opts, libp2p.NoListenAddrs)
	}
	h, err := libp2p.New(opts...)
	if err != nil {
		panic(err)
	}
	ctx := context.Background()
	ps, err := pubsub.NewGossipSub(ctx, h)
	if err != nil {
		panic(err)
	}
	topic, _ := ps.Join("cx-test")
	sub, _ := topic.Subscribe()
	fmt.Println("ID", h.ID().String())
	secs, _ := strconv.Atoi(os.Args[4])
	if mode == "dial" {
		ma, _ := multiaddr.NewMultiaddr(os.Args[3])
		ai, _ := peer.AddrInfoFromP2pAddr(ma)
		if err := h.Connect(ctx, *ai); err != nil {
			fmt.Println("CONNECT-ERR", err)
			os.Exit(2)
		}
	}
	go func() {
		for {
			m, err := sub.Next(ctx)
			if err != nil {
				return
			}
			fmt.Printf("GOT %s %s\n", m.ReceivedFrom.String(), string(m.Data))
		}
	}()
	// publish once a peer has subscribed
	go func() {
		for i := 0; i < 20; i++ {
			time.Sleep(500 * time.Millisecond)
			if len(topic.ListPeers()) > 0 {
				break
			}
		}
		fmt.Println("PEERS", len(topic.ListPeers()))
		for i := 0; i < 5; i++ {
			topic.Publish(ctx, []byte(fmt.Sprintf("go-msg-%d", i)))
			time.Sleep(300 * time.Millisecond)
		}
	}()
	time.Sleep(time.Duration(secs) * time.Second)
}
```

`tcp.go` next to it (the transport option under the version of go-libp2p used here):

```go
package main

import (
	"github.com/libp2p/go-libp2p/p2p/transport/tcp"
)

func tcpTransport() interface{} { return tcp.NewTCPTransport }
```

The cx side is a small driver built against `p2p.gsub` (not in the registry):

```cx
#pragma cx use sys.io
#pragma cx use sys.fs
#pragma cx use sys.net
#pragma cx use sys.time
#pragma cx use sys.poll
#pragma cx use mem.bytes
#pragma cx use crypto.ed25519sign
#pragma cx use p2p.mf
#pragma cx use p2p.peerid
#pragma cx use p2p.host
#pragma cx use p2p.gsub

static void seedof(unsigned char s[32], int b) { int i; for (i = 0; i < 32; i++) s[i] = (unsigned char)(b + i); }

int main(int argc, char **argv) {
    unsigned char seed[32], pub[32]; gs_t *g; lph_conn_t *c = 0; long t0; int published = 0, secs, i, got = 0; char idt[100];
    if (argc < 5) return 9;
    seedof(seed, atoi(argv[2]));
    cs_ed25519_pubkey(seed, pub); pid_text(pub, idt, sizeof idt);
    g = gs_new(seed);
    secs = atoi(argv[4]);
    if (strcmp(argv[1], "serve") == 0) {
        int lfd = lph_listen(atoi(argv[3]));
        printf("LISTEN %d %s\n", sy_tcp_port(lfd), idt); fflush(stdout);
        for (i = 0; i < 200 && !c; i++) { sy_pollfd_t pf; pf.fd = lfd; pf.events = SY_POLLIN; pf.revents = 0; if (sy_poll(&pf, 1, 100) > 0) c = lph_accept(lfd, seed, 8000); }
    } else {
        c = lph_dial(argv[5], atoi(argv[3]), seed, 8000);
    }
    if (!c) { printf("NOCONN\n"); return 2; }
    { int rc = gs_add_peer(g, c); printf("ADD %d\n", rc); fflush(stdout); if (rc < 0) return 3; }
    gs_subscribe(g, "cx-test");
    t0 = sy_now_ms();
    while (sy_now_ms() - t0 < secs * 1000L) {
        char tp[64]; unsigned char from[38], d[256]; long dn = 0;
        gs_poll(g, 100);
        while (gs_next(g, tp, sizeof tp, from, d, sizeof d, &dn) == 1) { printf("GOT %s %.*s\n", tp, (int)dn, d); got++; }
        if (!published && gs_topic_peers(g, "cx-test") > 0 && sy_now_ms() - t0 > 2500) {
            for (i = 0; i < 5; i++) { char m[32]; int n = (int)strlen("cx-msg-0"); memcpy(m, "cx-msg-0", (size_t)n); m[7] = (char)('0' + i); gs_publish(g, "cx-test", (const unsigned char *)m, n); gs_poll(g, 150); }
            published = 1; printf("PUBLISHED mesh=%d peers=%d\n", gs_mesh_size(g, "cx-test"), gs_topic_peers(g, "cx-test")); fflush(stdout);
        }
    }
    printf("DONE got=%d mesh=%d in=%ld dup=%ld bad=%ld fwd=%ld\n", got, gs_mesh_size(g, "cx-test"), gs_stat(g, 0), gs_stat(g, 1), gs_stat(g, 2), gs_stat(g, 3));
    return 0;
}
```

```
/tmp/gsgo-bin listen 1 4702 14 &                       # go listens (seed byte 1), runs 14 s
/tmp/gsrun dial 9 4702 12 127.0.0.1                    # cx dials, subscribes, publishes cx-msg-0..4 after it sees the go peer
/tmp/gsrun serve 3 4705 14 &                           # the other way: cx listens, prints LISTEN <port> <peer id>
/tmp/gsgo-bin dial 1 /ip4/127.0.0.1/tcp/4705/p2p/<peer id> 12
```

Verified 2026-12-23 (cx 0.5.147, go-libp2p 0.55, go-libp2p-pubsub 0.20): in both directions go printed `GOT ... cx-msg-0..4` (every cx message passed go's StrictSign check and id handling) and
cx delivered `go-msg-0..4`. go sends a message only to peers in its mesh for the topic, so a message go publishes right after it sees our subscription is lost unless our GRAFT has reached it; cx used to graft a newly seen peer at its next heartbeat (1 s), and with go publishing at once only the last three of five arrived (cx dialing: 15 of 16 parallel runs; go dialing: about half). Since `p2p.gsub` 0.4.1 cx grafts when the peer's subscription arrives: 5 of 5 in 16 of 16 parallel runs in each direction with the go program above publishing at once (go to go with the same driver: 16 of 16). GRAFT from go is accepted
and the mesh holds one peer on each side.

## rust-libp2p gossipsub (v0.56)

The same throwaway-program approach as the rust peer above, with the `gossipsub` feature (StrictSign, strict validation, 1 s heartbeat) and topic `cx-test`. `Cargo.toml`:

```toml
[package]
name = "rustgs"
version = "0.1.0"
edition = "2021"

[dependencies]
libp2p = { version = "0.56", features = ["tokio", "tcp", "noise", "yamux", "ping", "identify", "gossipsub", "macros", "ed25519"] }
tokio = { version = "1", features = ["full"] }
futures = "0.3"
```

`src/main.rs` (`rustgs server SEED PORT [SECS]` listens; `rustgs client SEED /ip4/../tcp/../p2p/ID [SECS]` dials; after the peer's subscription arrives it publishes `rust-msg-0..4` and prints `GOT <from> <data>` for what it receives):

```rust
use futures::StreamExt;
use libp2p::{gossipsub, identify, identity, noise, ping, swarm::{NetworkBehaviour, SwarmEvent}, tcp, yamux, Multiaddr, SwarmBuilder};
use std::time::Duration;

#[derive(NetworkBehaviour)]
struct B { ping: ping::Behaviour, identify: identify::Behaviour, gs: gossipsub::Behaviour }

fn key(seed: u8) -> identity::Keypair {
    let mut b = [0u8; 32];
    for i in 0..32 { b[i] = seed.wrapping_add(i as u8); }
    identity::Keypair::ed25519_from_bytes(b).unwrap()
}

#[tokio::main]
async fn main() {
    let a: Vec<String> = std::env::args().collect();
    let mode = a[1].clone();
    let seed: u8 = a[2].parse().unwrap();
    let kp = key(seed);
    let mut swarm = SwarmBuilder::with_existing_identity(kp.clone())
        .with_tokio()
        .with_tcp(tcp::Config::default(), noise::Config::new, yamux::Config::default).unwrap()
        .with_behaviour(|k| {
            let cfg = gossipsub::ConfigBuilder::default().heartbeat_interval(Duration::from_secs(1)).validation_mode(gossipsub::ValidationMode::Strict).build().unwrap();
            let gs = gossipsub::Behaviour::new(gossipsub::MessageAuthenticity::Signed(k.clone()), cfg).unwrap();
            B { ping: ping::Behaviour::new(ping::Config::new()),
                identify: identify::Behaviour::new(identify::Config::new("/rustgs/1.0.0".into(), k.public())),
                gs }
        }).unwrap()
        .with_swarm_config(|c| c.with_idle_connection_timeout(Duration::from_secs(60)))
        .build();
    let topic = gossipsub::IdentTopic::new("cx-test");
    swarm.behaviour_mut().gs.subscribe(&topic).unwrap();
    let me = swarm.local_peer_id().to_string();
    if mode == "server" {
        swarm.listen_on(format!("/ip4/127.0.0.1/tcp/{}", a[3]).parse().unwrap()).unwrap();
        println!("LISTEN {} {}", a[3], me);
    } else {
        let addr: Multiaddr = a[3].parse().unwrap();
        println!("DIAL {} from {}", addr, me);
        swarm.dial(addr).unwrap();
    }
    let deadline = tokio::time::sleep(Duration::from_secs(a.get(4).map(|s| s.parse().unwrap()).unwrap_or(20)));
    tokio::pin!(deadline);
    let mut subscribed = false; let mut published = false; let mut got = 0;
    let mut tick = tokio::time::interval(Duration::from_millis(500));
    loop {
        tokio::select! {
            _ = &mut deadline => break,
            _ = tick.tick() => {
                if subscribed && !published {
                    for i in 0..5 { let r = swarm.behaviour_mut().gs.publish(topic.clone(), format!("rust-msg-{}", i).into_bytes()); println!("PUBLISH {} {:?}", i, r.is_ok()); }
                    published = true;
                }
            }
            ev = swarm.select_next_some() => match ev {
                SwarmEvent::Behaviour(BEvent::Gs(gossipsub::Event::Subscribed { peer_id, topic })) => { println!("SUBSCRIBED {} {}", peer_id, topic); subscribed = true; }
                SwarmEvent::Behaviour(BEvent::Gs(gossipsub::Event::Message { propagation_source, message, .. })) => { got += 1; println!("GOT {} {}", propagation_source, String::from_utf8_lossy(&message.data)); }
                SwarmEvent::Behaviour(BEvent::Gs(e)) => println!("GS {:?}", e),
                SwarmEvent::ConnectionEstablished { peer_id, .. } => println!("CONNECTED {}", peer_id),
                SwarmEvent::OutgoingConnectionError { error, .. } => { println!("DIAL ERROR {:?}", error); }
                SwarmEvent::IncomingConnectionError { error, .. } => { println!("INCOMING ERROR {:?}", error); }
                _ => {}
            }
        }
    }
    println!("RESULT got={} published={}", got, published);
}
```

Run it against the cx driver from the go-libp2p-pubsub section above:

```
./target/release/rustgs server 1 4811 16 &                 # rust listens
/tmp/gsrun dial 9 4811 12 127.0.0.1                        # cx dials: GOT rust-msg-0..4, rust prints GOT cx-msg-0..4
/tmp/gsrun serve 3 4812 16 &                               # cx listens, prints LISTEN <port> <peer id>
./target/release/rustgs client 1 /ip4/127.0.0.1/tcp/4812/p2p/<peer id> 12
```

Verified 2026-12-23 (cx 0.5.147, rust-libp2p 0.56, rustc 1.97): in both directions rust printed `GOT ... cx-msg-0..4` (cx signatures, message ids, subscriptions and graft accepted under StrictSign) and cx delivered `rust-msg-0..4`; the mesh held one peer on each side.

## go-libp2p behind a NAT, cx viewer behind another (NAT lab)

moltbaby `products/cxlink/app/tests/p2p-natgo.sh CX GONAT NAT_GO NAT_CX` puts a go-libp2p host (v0.55, relay client with the cx relay as static relay, hole punching on, `ForceReachabilityPrivate`) behind one NAT and `p2plink view --probe` behind another, in Linux network namespaces. The lab uses 12.x and 13.x addresses because go-libp2p drops documentation and private ranges when it picks addresses to punch with. `GONAT` is this program (`go build` in a module that requires go-libp2p v0.55.0; the mapped address is passed in because go's own address observation needs several observers):

```go
package main

import (
	"context"
	"crypto/ed25519"
	"fmt"
	"os"
	"strconv"
	"time"

	"github.com/libp2p/go-libp2p"
	"github.com/libp2p/go-libp2p/core/crypto"
	"github.com/libp2p/go-libp2p/core/network"
	"github.com/libp2p/go-libp2p/core/peer"
	ma "github.com/multiformats/go-multiaddr"
)

// gonat SEED LISTENPORT RELAY_MULTIADDR [MAPPED_MULTIADDR] SECS
func main() {
	seed := make([]byte, 32)
	n, _ := strconv.Atoi(os.Args[1])
	for i := range seed {
		seed[i] = byte(i + n)
	}
	k := ed25519.NewKeyFromSeed(seed)
	priv, _ := crypto.UnmarshalEd25519PrivateKey(k)
	port := os.Args[2]
	rma, _ := ma.NewMultiaddr(os.Args[3])
	ri, err := peer.AddrInfoFromP2pAddr(rma)
	if err != nil {
		panic(err)
	}
	var mapped ma.Multiaddr
	secs := 60
	if len(os.Args) > 5 {
		mapped, _ = ma.NewMultiaddr(os.Args[4])
		secs, _ = strconv.Atoi(os.Args[5])
	} else {
		secs, _ = strconv.Atoi(os.Args[4])
	}
	opts := []libp2p.Option{
		libp2p.Identity(priv),
		libp2p.ListenAddrStrings("/ip4/0.0.0.0/tcp/" + port),
		libp2p.EnableRelay(),
		libp2p.ForceReachabilityPrivate(),
		libp2p.EnableAutoRelayWithStaticRelays([]peer.AddrInfo{*ri}),
		libp2p.EnableHolePunching(),
	}
	if mapped != nil {
		opts = append(opts, libp2p.AddrsFactory(func(as []ma.Multiaddr) []ma.Multiaddr { return append(as, mapped) }))
	}
	h, err := libp2p.New(opts...)
	if err != nil {
		panic(err)
	}
	fmt.Println("ID", h.ID())
	h.Network().Notify(&network.NotifyBundle{ConnectedF: func(_ network.Network, c network.Conn) {
		fmt.Println("CONN", c.RemotePeer(), c.RemoteMultiaddr(), "relayed:", c.Stat().Limited)
	}})
	go func() {
		for {
			time.Sleep(2 * time.Second)
			fmt.Println("ADDRS", h.Addrs())
		}
	}()
	_ = context.Background()
	time.Sleep(time.Duration(secs) * time.Second)
}
```

Run as `gonat SEED LISTENPORT /ip4/RELAY/tcp/4001/p2p/RELAYID /ip4/NATIP/tcp/LISTENPORT SECS`. The test pings go over the circuit, and after go's DCUtR (go initiates, cx answers) pings it over the punched connection. The punch uses `/libp2p/simultaneous-connect` to settle the TCP roles (`lph_punch` with `initiator=2`).
