#!/bin/sh
# /payload/run.sh in the L1 (which has /dev/kvm): boot an L2 arm64 guest with cx-qemu and check it.
# Payload: cx-qemu (lnx/arm64), Image (the L1 kernel, reused for the L2), l2-init.sh.
set -u
./cx-qemu probe || exit 10
mods=""
if [ -f l2-modules/order ]; then
  for m in $(cat l2-modules/order); do mods="$mods --add l2-modules/$m:/lib/l2/$m"; done
  cp l2-modules/order /tmp/l2-order
  mods="$mods --add /tmp/l2-order:/lib/l2/order"
fi
# shellcheck disable=SC2086
./cx-qemu mkinitrd /tmp/l2.cpio --init ./l2-init.sh --add /bin/busybox:/bin/busybox $mods || exit 11
printf 'CXQEMU-DISK-MARK' > /tmp/disk.img
dd if=/dev/zero of=/tmp/disk.img bs=1M count=0 seek=8 2>/dev/null
rc=0
./cx-qemu run --kernel ./Image --initrd /tmp/l2.cpio --mem 512 --timeout 180 --disk /tmp/disk.img \
  --append "console=ttyAMA0 panic=-1" \
  > /tmp/l2-serial.log 2> /tmp/l2-err.log || rc=$?
echo "--- cx-qemu stderr (head)"
grep -v "^mmio [rw] 0xa00" /tmp/l2-err.log | head -n 100
echo "--- L2 console (devices)"
grep -i -E 'ttyAMA|pl0|rtc|virtio|vda|gic|arch_timer|psci|error|fail' /tmp/l2-serial.log | head -n 60
echo "--- L2 markers"
grep CXQEMU-A64 /tmp/l2-serial.log
echo "--- L2 console (tail)"
tail -n 25 /tmp/l2-serial.log
echo "L2-RUN-RC=$rc"
grep -q '^CXQEMU-A64-GUEST-OK arch=aarch64' /tmp/l2-serial.log || { echo "L2-FAIL no guest marker"; exit 1; }
grep -q 'CXQEMU-A64-DISK CXQEMU-DISK-MARK' /tmp/l2-serial.log || { echo "L2-FAIL no disk marker"; exit 2; }
grep -q 'CXQEMU-A64-RTC 20[2-9][0-9]' /tmp/l2-serial.log || { echo "L2-FAIL rtc"; exit 3; }
test "$rc" = 0 || exit 4
echo "L2-OK"
