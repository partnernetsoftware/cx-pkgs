# shape-trade

A consumer-shaped program: the module set of a small market-data client in one executable (TCP
client, WebSocket client, TLS client, JSON, timers, a child process, a log file). It is the shape
of the bbt-zgrid strategy jobs.

It is a gate, not a tool: see `apps/shape-acct/README.md`. The program plays both sides over
loopback: the parent is a test exchange and starts itself again as the client.

    cx build apps/shape-trade/shape-trade.cx -o shape-trade      # or with --via-tape
    ./shape-trade DIR       # DIR: an existing scratch directory

The last line is `SHAPE_TRADE PASS pass=15 fail=0`. `tests/check-shape-trade.cx` builds and runs
it on the default backend, `tests/check-shape-trade-tape.cx` on Tape.
