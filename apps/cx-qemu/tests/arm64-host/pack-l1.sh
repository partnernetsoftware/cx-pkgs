#!/usr/bin/env bash
# Pack the L1 initramfs (newc cpio, gzip): busybox, init (l1-init.sh), l1-modules, and the
# whole payload dir as /payload.   pack-l1.sh <fetch-out> <payload-dir> <initrd-out>
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
src=$(cd "$1" && pwd); payload=$(cd "$2" && pwd); dst=$3
root=$(mktemp -d "${RUNNER_TEMP:-/tmp}/l1root.XXXXXX")
mkdir -p "$root"/{bin,sbin,usr/bin,usr/sbin,proc,sys,dev,tmp,lib/l1-modules,payload}
install -m 755 "$src/busybox" "$root/bin/busybox"
install -m 755 "$here/l1-init.sh" "$root/init"
cp "$src"/l1-modules/* "$root/lib/l1-modules/" 2>/dev/null || true
cp -a "$payload"/. "$root/payload/"
[ -f "$root/payload/run.sh" ] && chmod 755 "$root/payload/run.sh"
(cd "$root" && find . | LC_ALL=C sort | cpio -o -H newc --owner 0:0 --quiet) | gzip -6 > "$dst"
ls -l "$dst"
echo "payload:"; (cd "$root/payload" && ls -lR)
rm -rf "$root"
