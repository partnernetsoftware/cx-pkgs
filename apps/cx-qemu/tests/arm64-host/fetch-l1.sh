#!/usr/bin/env bash
# Fetch the L1 guest kernel (Ubuntu generic arm64) and busybox-static into <out>, on an arm64
# Ubuntu runner. Produces <out>/Image (raw arm64 Image, "ARM\x64" at 0x38), <out>/config,
# <out>/kver, <out>/busybox, and <out>/l1-modules/ (+ order) for any needed driver built =m;
# <out>/l2-modules/ (+ order): =m drivers of the cx-qemu arm64 machine (PL031 RTC, virtio-input).
#   fetch-l1.sh <out>        env L1_KVER=<ver> pins the kernel (e.g. 6.17.0-8), default: noble HWE
set -euo pipefail
out=$(mkdir -p "$1" && cd "$1" && pwd)
work=$(mktemp -d "${RUNNER_TEMP:-/tmp}/l1fetch.XXXXXX")
cd "$work"

sudo apt-get update -qq >/dev/null
kver=${L1_KVER:-}
if [ -z "$kver" ]; then
  for meta in linux-image-generic-hwe-24.04 linux-image-generic; do
    kver=$(apt-cache depends "$meta" 2>/dev/null | sed -n 's/.*Depends: linux-image-\([0-9][^ ]*\)-generic$/\1/p' | head -n 1)
    [ -n "$kver" ] && break
  done
fi
[ -n "$kver" ] || { echo "no generic kernel version found" >&2; exit 1; }
echo "L1 kernel version: $kver-generic"
echo "$kver-generic" > "$out/kver"

apt-get download "linux-modules-$kver-generic" busybox-static
apt-get download "linux-image-unsigned-$kver-generic" || apt-get download "linux-image-$kver-generic"
mkdir x
for d in *.deb; do dpkg-deb -x "$d" x; done

cfg=$(ls x/boot/config-* | head -n 1)
cp "$cfg" "$out/config"
vmlinuz=$(ls x/boot/vmlinuz-* | head -n 1)
file "$vmlinuz" || true

# vmlinuz -> raw Image: gzip, EFI zboot (MZ + "zimg" at 4), or already raw
magic_raw() { [ "$(dd if="$1" bs=1 skip=56 count=4 2>/dev/null)" = "$(printf 'ARM\x64')" ]; }
decomp() { # <type> <in> <out>
  case "$1" in
    gzip) gzip -dc "$2" > "$3" ;;
    zstd) zstd -dc "$2" > "$3" ;;
    xz|lzma) xz -dc "$2" > "$3" ;;
    lz4) lz4 -dc "$2" > "$3" ;;
    bzip2) bzip2 -dc "$2" > "$3" ;;
    *) echo "unknown compression $1" >&2; return 1 ;;
  esac
}
le32() { od -An -tu4 -j "$2" -N4 "$1" | tr -d ' '; }
if magic_raw "$vmlinuz"; then
  cp "$vmlinuz" "$out/Image"
elif [ "$(head -c 2 "$vmlinuz" | od -An -tx1 | tr -d ' ')" = "1f8b" ]; then
  gzip -dc "$vmlinuz" > "$out/Image"
elif [ "$(dd if="$vmlinuz" bs=1 skip=4 count=4 2>/dev/null)" = "zimg" ]; then
  off=$(le32 "$vmlinuz" 8); size=$(le32 "$vmlinuz" 12)
  ctype=$(dd if="$vmlinuz" bs=1 skip=24 count=32 2>/dev/null | tr -d '\0')
  echo "EFI zboot: payload offset=$off size=$size type=$ctype"
  tail -c +"$((off + 1))" "$vmlinuz" | head -c "$size" > payload.bin
  decomp "$ctype" payload.bin "$out/Image"
else
  echo "unrecognised vmlinuz format" >&2; exit 1
fi
magic_raw "$out/Image" || { echo "Image lacks ARM\\x64 magic at 0x38" >&2; exit 1; }
ls -l "$out/Image"

grep -E '^CONFIG_(KVM|VIRTIO|VIRTIO_PCI|VIRTIO_CONSOLE|VIRTIO_BLK|VIRTIO_MMIO|VIRTIO_INPUT|SERIAL_AMBA_PL011|ARM_GIC_V3|HW_RANDOM_VIRTIO|ARM64_VHE|PCI_HOST_GENERIC)=' "$out/config" || true
grep -q '^CONFIG_KVM=y' "$out/config" || { echo "L1 kernel has no built-in KVM" >&2; exit 1; }

# drivers the L1 boot needs under VZ; any built as a module goes into the initramfs with its deps
moddir=$(ls -d x/lib/modules/*/ 2>/dev/null | head -n 1 || true)
[ -n "$moddir" ] || moddir=$(ls -d x/usr/lib/modules/*/ | head -n 1)
mkdir -p "$out/l1-modules"; : > "$out/l1-modules/order"
need=()
for c in VIRTIO VIRTIO_RING VIRTIO_PCI VIRTIO_CONSOLE VIRTIO_BLK; do
  if grep -q "^CONFIG_$c=m" "$out/config"; then need+=("$(echo "$c" | tr A-Z a-z)"); fi
done
add_mod() { # <relative .ko path in modules.dep>
  local rel=$1 base
  base=$(basename "$rel"); base=${base%.zst}; base=${base%.xz}
  grep -qx "$base" "$out/l1-modules/order" && return 0
  local deps; deps=$(grep "^$rel:" "$moddir/modules.dep" | cut -d: -f2)
  for d in $deps; do add_mod "$d"; done
  case "$rel" in
    *.zst) zstd -dc "$moddir/$rel" > "$out/l1-modules/$base" ;;
    *.xz) xz -dc "$moddir/$rel" > "$out/l1-modules/$base" ;;
    *) cp "$moddir/$rel" "$out/l1-modules/$base" ;;
  esac
  echo "$base" >> "$out/l1-modules/order"
}
for m in "${need[@]}"; do
  rel=$(grep -E "(^|/)$m\.ko(\.zst|\.xz)?:" "$moddir/modules.dep" | head -n 1 | cut -d: -f1)
  [ -n "$rel" ] || { echo "module $m not found" >&2; exit 1; }
  add_mod "$rel"
done
echo "L1 modules to insmod: $(tr '\n' ' ' < "$out/l1-modules/order")"

# drivers the L2 guest (cx-qemu arm64 virt machine) needs and this kernel builds =m: <out>/l2-modules
mkdir -p "$out/l2-modules"; : > "$out/l2-modules/order"
for pair in RTC_DRV_PL031:rtc-pl031 VIRTIO_INPUT:virtio_input; do
  c=${pair%%:*}; m=${pair#*:}
  grep -q "^CONFIG_$c=m" "$out/config" || continue
  rel=$(grep -E "(^|/)$m\.ko(\.zst|\.xz)?:" "$moddir/modules.dep" | head -n 1 | cut -d: -f1)
  [ -n "$rel" ] || { echo "L2 module $m not found" >&2; exit 1; }
  case "$rel" in
    *.zst) zstd -dc "$moddir/$rel" > "$out/l2-modules/$m.ko" ;;
    *.xz) xz -dc "$moddir/$rel" > "$out/l2-modules/$m.ko" ;;
    *) cp "$moddir/$rel" "$out/l2-modules/$m.ko" ;;
  esac
  echo "$m.ko" >> "$out/l2-modules/order"
done
echo "L2 modules: $(tr '\n' ' ' < "$out/l2-modules/order")"

cp "$(find x -path "*bin/busybox" -type f | head -n 1)" "$out/busybox"
file "$out/busybox" || true
rm -rf "$work"
