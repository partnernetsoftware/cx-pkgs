#!/bin/sh
# Run from the package root with an absolute cx.com and cx-darwin path.
set -eu
cx=$1
runner=$2
d=$(mktemp -d "${TMPDIR:-/tmp}/xnu-stdio-order.XXXXXXXX")
trap 'rm -rf "$d"' EXIT
cp pkgs/vm/fixtures/xnu-stdio-order.c.txt "$d/guest.c"
printf 'A1B2C3D4E5F6\n' > "$d/mixed.want"
printf 'before-closeafter-close\n' > "$d/close.want"
failed=0
for arch in x86_64 arm64; do
    if [ "$(uname -m)" = aarch64 ] && [ "$arch" = x86_64 ]; then continue; fi
    sh "$cx" build -b "osx/$arch" "$d/guest.c" -o "$d/guest"
    for scenario in mixed close; do
        status=0
        "$runner" "$d/guest" "$scenario" > "$d/got" 2>&1 || status=$?
        if cmp -s "$d/$scenario.want" "$d/got" && [ "$status" = 0 ]; then
            printf 'PASS %s %s\n' "$arch" "$scenario"
        else
            printf 'FAIL %s %s: exit=%s, expected and actual bytes follow\n' "$arch" "$scenario" "$status"
            od -An -tx1 "$d/$scenario.want"
            od -An -tx1 "$d/got"
            failed=1
        fi
    done
done
exit "$failed"
