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
	ma "github.com/multiformats/go-multiaddr"
)

func main() {
	seed := make([]byte, 32)
	b, _ := strconv.Atoi(os.Args[2])
	for i := range seed {
		seed[i] = byte(b + i)
	}
	priv, _ := crypto.UnmarshalEd25519PrivateKey(ed25519.NewKeyFromSeed(seed))
	h, err := libp2p.New(libp2p.Identity(priv), libp2p.ListenAddrStrings("/ip4/127.0.0.1/tcp/"+os.Args[3]),
		libp2p.Security(noise.ID, noise.New), libp2p.Muxer(yamux.ID, yamux.DefaultTransport),
		libp2p.Transport(tcp.NewTCPTransport), libp2p.DisableRelay())
	if os.Args[1] == "client" {
		h, err = libp2p.New(libp2p.Identity(priv), libp2p.NoListenAddrs, libp2p.Security(noise.ID, noise.New),
			libp2p.Muxer(yamux.ID, yamux.DefaultTransport), libp2p.Transport(tcp.NewTCPTransport), libp2p.DisableRelay())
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
