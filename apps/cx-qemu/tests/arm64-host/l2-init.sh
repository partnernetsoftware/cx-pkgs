#!/bin/busybox sh
# /init of the L2 guest that cx-qemu boots inside the L1 (arm64 virt machine, vm.virt).
# Prints the marker line, the clock year and the first bytes of the virtio disk on the console
# (and the kernel log), then powers off (PSCI SYSTEM_OFF).
/bin/busybox mount -t proc proc /proc
/bin/busybox mount -t sysfs sysfs /sys
/bin/busybox mount -t devtmpfs devtmpfs /dev 2>/dev/null
say() {
  echo "$*"
  echo "$*" > /dev/kmsg
}
say "CXQEMU-A64-GUEST-OK arch=$(/bin/busybox uname -m) kernel=$(/bin/busybox uname -r) uptime=$(/bin/busybox cut -d' ' -f1 /proc/uptime)"
say "CXQEMU-A64-RTC $(/bin/busybox date -u +%Y)"
if [ -b /dev/vda ]; then
  say "CXQEMU-A64-DISK $(/bin/busybox dd if=/dev/vda bs=16 count=1 2>/dev/null)"
fi
say "CXQEMU-A64-AMBA $(/bin/busybox ls /sys/bus/amba/devices 2>&1 | /bin/busybox tr '\n' ' ')"
say "CXQEMU-A64-TTY $(/bin/busybox ls /dev | /bin/busybox grep -E 'tty(AMA|S)[0-9]' | /bin/busybox tr '\n' ' ')"
/bin/busybox mount -t debugfs debugfs /sys/kernel/debug 2>/dev/null
say "CXQEMU-A64-DEFERRED $(/bin/busybox cat /sys/kernel/debug/devices_deferred 2>&1 | /bin/busybox tr '\n' ' ')"
/bin/busybox poweroff -f
