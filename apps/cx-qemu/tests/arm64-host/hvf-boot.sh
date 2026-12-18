#!/bin/sh
# Boot the arm64 test guest under cx-qemu on macOS (Apple silicon, Hypervisor.framework, vm.virthvf).
#   hvf-boot.sh <Image> <busybox>     from the repository root, with cx (0.5.136+) on PATH
# Image: raw arm64 Linux Image (e.g. the l1-arm64 artifact of vm-kvm-arm64.yml); busybox: static
# arm64 busybox (bin/busybox of that artifact's l1-initrd.gz). Checks the L2 markers, a framebuffer
# screenshot and a sleeping guest (virtual timer + WFI), then prints HVF-BOOT-OK.
set -eu
img=$1 bb=$2
out=$(mktemp -d "${TMPDIR:-/tmp}/hvfboot.XXXXXX")
d=apps/cx-qemu/tests/arm64-host
cx build apps/cx-qemu/cx-qemu.cx -o "$out/cx-qemu"
cat > "$out/ent.plist" <<'PL'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>com.apple.security.hypervisor</key><true/></dict></plist>
PL
codesign -s - -f --entitlements "$out/ent.plist" "$out/cx-qemu"
q=$out/cx-qemu
"$q" mkinitrd "$out/l2.cpio" --init "$d/l2-init.sh" --add "$bb:/bin/busybox"
printf 'CXQEMU-DISK-MARK' > "$out/disk.img"
dd if=/dev/zero of="$out/disk.img" bs=1m count=0 seek=8 2>/dev/null
"$q" run --kernel "$img" --initrd "$out/l2.cpio" --mem 512 --timeout 60 --disk "$out/disk.img" \
  --fb 800x600 --screenshot "$out/shot.png" --append "console=ttyAMA0 console=tty0 panic=-1" \
  > "$out/serial.log" 2> "$out/err.log"
cat "$out/err.log"
grep -q '^CXQEMU-A64-GUEST-OK arch=aarch64' "$out/serial.log" || { echo "HVF-FAIL guest marker"; exit 1; }
grep -q 'CXQEMU-A64-DISK CXQEMU-DISK-MARK' "$out/serial.log" || { echo "HVF-FAIL disk"; exit 2; }
grep -q 'screenshot .* lit=[1-9]' "$out/err.log" || { echo "HVF-FAIL screenshot"; exit 3; }
printf '%s\n' '#!/bin/busybox sh' '/bin/busybox mount -t proc proc /proc' '/bin/busybox sleep 2' \
  'echo SLEPT-OK' '/bin/busybox poweroff -f' > "$out/sleep-init.sh"
"$q" mkinitrd "$out/s.cpio" --init "$out/sleep-init.sh" --add "$bb:/bin/busybox"
"$q" run --kernel "$img" --initrd "$out/s.cpio" --mem 256 --timeout 30 --append "console=ttyAMA0 quiet panic=-1" \
  > "$out/sleep.log" 2>&1
grep -q '^SLEPT-OK' "$out/sleep.log" || { echo "HVF-FAIL timer"; exit 4; }
echo "HVF-BOOT-OK ($out)"
