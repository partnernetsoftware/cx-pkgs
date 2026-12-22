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
