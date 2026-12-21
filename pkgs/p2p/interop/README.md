# libp2p interop (reference node: go-libp2p)

`refnode/main.go.txt` (rename to main.go to build) is a throwaway reference peer written against the public go-libp2p API (TCP + noise + yamux, ping, identify).
It is not built or shipped by this registry. Seed byte `B` gives the key `B, B+1, ... B+31`.

```sh
mkdir /tmp/ref && cp pkgs/p2p/interop/refnode/main.go.txt /tmp/ref/main.go && cd /tmp/ref
go mod init ref && go mod tidy && go build -o refnode .
cx build pkgs/p2p/interop/p2pping.cx -o /tmp/p2pping

# cx dials go-libp2p
./refnode server 1 4101 &                                  # prints /ip4/127.0.0.1/tcp/4101 12D3KooWJ1Ts...
/tmp/p2pping dial 127.0.0.1 4101 1 12D3KooWJ1TsijH7H5F74hfAD5XishQz3sxrmAtVY37GtNd9CqYf

# go-libp2p dials cx
/tmp/p2pping serve 4102 7 40 &                             # prints LISTEN 4102 <peer id>
./refnode client 9 0 /ip4/127.0.0.1/tcp/4102/p2p/<peer id>
```

Verified 2026-12-21 (cx 0.5.147, go-libp2p latest): both directions negotiate multistream-select, /noise, /yamux/1.0.0,
and answer /ipfs/ping/1.0.0 and /ipfs/id/1.0.0.
