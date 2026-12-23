#!/usr/bin/env bash
# apps/cxemu/lab/mk-desktop-image.sh -- build the desktop guest of the app lab (Linux x86_64).
#
#   apps/cxemu/lab/mk-desktop-image.sh OUTDIR [EXTRA-DEB,EXTRA-DEB...]
#
# Writes OUTDIR/vmlinuz and OUTDIR/rootfs.img (ext4, 3 GiB sparse): Ubuntu noble with Xorg, D-Bus,
# AT-SPI, mousepad (a known GTK app), xdotool and the guest agent as init. EXTRA-DEB adds packages,
# for example libwebkit2gtk-4.1-0 for an app that needs WebKitGTK. Same recipe as the
# "kvm desktop A1" job of .github/workflows/vm-kvm.yml. Needs sudo, mmdebstrap, e2fsprogs, a built
# cxemu agent (OUTDIR/cxqga, built here when CX points at a cx compiler), and /boot/vmlinuz-$(uname -r)
# with the virtio modules (the host kernel is the guest kernel).
set -euo pipefail
out=${1:?usage: mk-desktop-image.sh OUTDIR [EXTRA-DEB,...]}
extra=${2:-}
here=$(cd "$(dirname "$0")/../../.." && pwd)
pkgs=xserver-xorg-core,xserver-xorg-input-evdev,mousepad,at-spi2-core,libatk-adaptor,dbus-daemon,fonts-dejavu-core,locales,xdotool,xinput,x11-xserver-utils
[ -n "$extra" ] && pkgs="$pkgs,$extra"
mkdir -p "$out"
if [ ! -x "$out/cxqga" ]; then
  : "${CX:?set CX to a cx compiler (sh cx.com) to build the agent, or put a built cxqga in OUTDIR}"
  (cd "$here" && $CX build apps/cxemu/guest/cxqga.cx -o "$out/cxqga" -b lnx/x86_64)
fi
work=$(mktemp -d)
trap 'sudo rm -rf "$work"' EXIT
sudo mmdebstrap --variant=apt --components=main,universe --include="$pkgs" \
  --aptopt='APT::Install-Recommends "false"' noble "$work/rootfs.tar.zst" http://archive.ubuntu.com/ubuntu
sudo cp "/boot/vmlinuz-$(uname -r)" "$out/vmlinuz"
sudo chmod 0644 "$out/vmlinuz"
sudo chown "$(id -u):$(id -g)" "$work"
mkdir -p "$work/rootfs"
sudo tar --zstd -xf "$work/rootfs.tar.zst" -C "$work/rootfs"
sudo install -D -m 0755 "$out/cxqga" "$work/rootfs/usr/local/bin/cxqga"
sudo mkdir -p "$work/rootfs/lib/cxq-modules"
kcfg="/boot/config-$(uname -r)"
for m in virtio_mmio virtio_input virtio_blk virtio_console ext4; do
  if grep -q "^CONFIG_$(echo "$m" | tr a-z A-Z)=m" "$kcfg"; then
    f=$(find "/lib/modules/$(uname -r)" -name "$m.ko*" | head -n 1)
    sudo cp "$f" "$work/rootfs/lib/cxq-modules/"
  fi
done
sudo rm -f "$out/rootfs.img"
sudo mkfs.ext4 -q -F -L cxq-root -d "$work/rootfs" "$out/rootfs.img" 3G
sudo chown "$(id -u):$(id -g)" "$out/rootfs.img"
ls -l "$out"
