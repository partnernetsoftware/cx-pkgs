#!/bin/busybox sh
# /init of the L1 initramfs (busybox). Prints L1-KVM=yes|no, runs /payload/run.sh if present
# and prints L1-PAYLOAD-RC=<n>, then powers off. Payload timeout: /payload/timeout (seconds).
/bin/busybox mkdir -p /proc /sys /dev /tmp /bin /sbin /usr/bin /usr/sbin
/bin/busybox mount -t proc proc /proc
/bin/busybox mount -t sysfs sysfs /sys
/bin/busybox mount -t devtmpfs devtmpfs /dev
/bin/busybox --install -s
export PATH=/bin:/sbin:/usr/bin:/usr/sbin
exec </dev/console >/dev/console 2>&1
echo "L1-INIT-START"
if [ -f /lib/l1-modules/order ]; then
  while read -r m; do insmod "/lib/l1-modules/$m" || echo "L1-INSMOD-FAIL $m"; done </lib/l1-modules/order
fi
if [ -c /dev/kvm ]; then echo "L1-KVM=yes"; else echo "L1-KVM=no"; fi
uname -a
echo "--- L1 dmesg (kvm/gic/hyp)"
dmesg | grep -i -E 'kvm|gic|hyp|el2|nested'
echo "--- L1 dmesg end"
if [ -f /payload/run.sh ]; then
  t=900
  [ -f /payload/timeout ] && t=$(cat /payload/timeout)
  cd /payload
  timeout "$t" sh /payload/run.sh
  rc=$?
  cd /
  echo "L1-PAYLOAD-RC=$rc"
fi
echo "L1-INIT-DONE"
sync
poweroff -f
