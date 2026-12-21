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
