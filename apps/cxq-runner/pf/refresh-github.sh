#!/bin/sh
# Fill <cxq_github> of the pf anchor from GitHub's published ranges (IPv4 only), then replace the
# table atomically. Run as root (pfctl), e.g. from a daily launchd job. Needs curl and python3 or jq.
set -eu
ANCHOR="${CXQ_PF_ANCHOR:-com.apple/250.cxq-vz}"
OUT="${TMPDIR:-/tmp}/cxq-github.table"
curl -fsS --max-time 30 https://api.github.com/meta -o "$OUT.json"
if command -v jq >/dev/null 2>&1; then
    jq -r '[.web,.api,.git,.actions,.packages,.pages,.importer,.copilot]|add|.[]' "$OUT.json" | grep -v ':' | sort -u > "$OUT"
else
    python3 -I -c 'import json,sys; d=json.load(open(sys.argv[1])); print("\n".join(sorted({r for k in ("web","api","git","actions","packages","pages","importer","copilot") for r in d.get(k,[]) if ":" not in r})))' "$OUT.json" > "$OUT"
fi
test "$(wc -l < "$OUT")" -ge 10   # refuse an empty or truncated answer: keep the old table
pfctl -a "$ANCHOR" -t cxq_github -T replace -f "$OUT"
echo "cxq_github: $(wc -l < "$OUT") ranges"
