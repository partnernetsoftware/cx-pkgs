#!/bin/busybox sh
# /init of the L2 guest that cx-qemu boots inside the L1 (arm64 virt machine, vm.virt).
# Prints the marker line, the first bytes of the virtio disk, then powers off (PSCI SYSTEM_OFF).
/bin/busybox mount -t proc proc /proc
/bin/busybox mount -t devtmpfs devtmpfs /dev 2>/dev/null
echo "CXQEMU-A64-GUEST-OK arch=$(/bin/busybox uname -m) kernel=$(/bin/busybox uname -r) uptime=$(/bin/busybox cut -d' ' -f1 /proc/uptime)"
echo "CXQEMU-A64-RTC $(/bin/busybox date -u +%Y)"
if [ -b /dev/vda ]; then
  echo "CXQEMU-A64-DISK $(/bin/busybox dd if=/dev/vda bs=16 count=1 2>/dev/null)"
fi
/bin/busybox poweroff -f
