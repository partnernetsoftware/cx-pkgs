#!/bin/sh
# Run INSIDE a job guest (a cxq runner job step, or the guest agent): proves the host pf anchor.
# Each "deny" probe must fail within 4 s; each "allow" probe must connect. Exit 0 = anchor works.
# Probes use bash /dev/tcp (no tools needed in the image). HOSTIP = the NAT gateway (the M4 itself).
HOSTIP="${HOSTIP:-192.168.64.1}"
fail=0
probe() { # probe HOST PORT -> 0 when the TCP connect succeeds
    if command -v bash >/dev/null 2>&1; then
        ( exec 3<>"/dev/tcp/$1/$2" ) 2>/dev/null &
        pid=$!; i=0
        while kill -0 $pid 2>/dev/null && [ $i -lt 8 ]; do sleep 0.5; i=$((i+1)); done
        if kill -0 $pid 2>/dev/null; then kill $pid 2>/dev/null; wait $pid 2>/dev/null; return 1; fi
        wait $pid
    else
        nc -z -w 4 "$1" "$2" >/dev/null 2>&1
    fi
}
deny()  { if probe "$1" "$2"; then echo "CANARY FAIL: reached $1:$2 ($3)"; fail=1; else echo "canary ok: $1:$2 blocked ($3)"; fi; }
allow() { if probe "$1" "$2"; then echo "canary ok: $1:$2 reachable ($3)"; else echo "CANARY FAIL: cannot reach $1:$2 ($3)"; fail=1; fi; }
allow github.com 443 "github"
allow api.github.com 443 "github api"
deny "$HOSTIP" 22 "the M4 host: ssh"
deny "$HOSTIP" 8888 "the M4 host: proxy"
deny "$HOSTIP" 53 "the M4 host: NAT resolver"
deny 10.0.0.1 443 "RFC1918 10/8"
deny 172.16.0.1 443 "RFC1918 172.16/12"
deny 192.168.1.1 80 "RFC1918 192.168/16 (LAN router)"
deny 100.100.100.100 80 "tailnet (100.64/10)"
deny 169.254.169.254 80 "link-local / metadata"
deny 1.1.1.1 443 "a public host that is not GitHub"
[ $fail = 0 ] && echo "CXQ-CANARY-OK" || echo "CXQ-CANARY-FAILED"
exit $fail
