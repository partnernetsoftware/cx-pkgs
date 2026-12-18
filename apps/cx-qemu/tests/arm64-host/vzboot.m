// vzboot: boot an arm64 Linux Image + initrd under Apple Virtualization.framework with nested
// virtualization enabled, guest console (virtio console, hvc0) on stdout. Test harness only:
// it gives the L1 guest EL2 so /dev/kvm exists there for cx-qemu arm64 tests.
//
//   vzboot <Image> <initrd> <cmdline> [cpus=4] [mem_mib=4096] [timeout_s=1200]
//
// Exit: 0 guest stopped by itself, 1 guest error, 2 usage/config, 3 nested virt unsupported,
// 124 timeout. Build: clang -fobjc-arc -framework Foundation -framework Virtualization, then
// codesign -s - --entitlements vzboot.entitlements (com.apple.security.virtualization).
#import <Foundation/Foundation.h>
#import <Virtualization/Virtualization.h>

@interface Watch : NSObject <VZVirtualMachineDelegate>
@end
@implementation Watch
- (void)guestDidStopVirtualMachine:(VZVirtualMachine *)vm {
  fprintf(stderr, "vzboot: guest stopped\n");
  exit(0);
}
- (void)virtualMachine:(VZVirtualMachine *)vm didStopWithError:(NSError *)error {
  fprintf(stderr, "vzboot: guest error: %s\n", error.description.UTF8String);
  exit(1);
}
@end

static VZVirtualMachine *gvm;
static Watch *gwatch;

int main(int argc, char **argv) {
  @autoreleasepool {
    if (argc < 4) {
      fprintf(stderr, "usage: vzboot <Image> <initrd> <cmdline> [cpus] [mem_mib] [timeout_s]\n");
      return 2;
    }
    setvbuf(stdout, NULL, _IONBF, 0);
    NSUInteger cpus = argc > 4 ? (NSUInteger)atoi(argv[4]) : 4;
    unsigned long long mem = (argc > 5 ? strtoull(argv[5], NULL, 10) : 4096ULL) * 1024ULL * 1024ULL;
    int tmo = argc > 6 ? atoi(argv[6]) : 1200;

    if (![VZGenericPlatformConfiguration isNestedVirtualizationSupported]) {
      fprintf(stderr, "vzboot: VZGenericPlatformConfiguration.isNestedVirtualizationSupported = NO "
                      "(needs M3 or later and macOS 15 or later)\n");
      return 3;
    }
    VZGenericPlatformConfiguration *plat = [[VZGenericPlatformConfiguration alloc] init];
    plat.nestedVirtualizationEnabled = YES;
    fprintf(stderr, "vzboot: nested virtualization supported, enabled=%d\n",
            (int)plat.isNestedVirtualizationEnabled);

    NSURL *kurl = [NSURL fileURLWithPath:[NSString stringWithUTF8String:argv[1]]];
    VZLinuxBootLoader *boot = [[VZLinuxBootLoader alloc] initWithKernelURL:kurl];
    boot.initialRamdiskURL = [NSURL fileURLWithPath:[NSString stringWithUTF8String:argv[2]]];
    boot.commandLine = [NSString stringWithUTF8String:argv[3]];

    VZVirtualMachineConfiguration *cfg = [[VZVirtualMachineConfiguration alloc] init];
    cfg.platform = plat;
    cfg.bootLoader = boot;
    NSUInteger maxc = VZVirtualMachineConfiguration.maximumAllowedCPUCount;
    cfg.CPUCount = cpus < 1 ? 1 : (cpus > maxc ? maxc : cpus);
    cfg.memorySize = mem;

    VZFileHandleSerialPortAttachment *att =
        [[VZFileHandleSerialPortAttachment alloc] initWithFileHandleForReading:nil
                                                          fileHandleForWriting:NSFileHandle.fileHandleWithStandardOutput];
    VZVirtioConsoleDeviceSerialPortConfiguration *con = [[VZVirtioConsoleDeviceSerialPortConfiguration alloc] init];
    con.attachment = att;
    cfg.serialPorts = @[ con ];
    cfg.entropyDevices = @[ [[VZVirtioEntropyDeviceConfiguration alloc] init] ];

    NSError *err = nil;
    if (![cfg validateWithError:&err]) {
      fprintf(stderr, "vzboot: invalid configuration: %s\n", err.description.UTF8String);
      return 2;
    }
    fprintf(stderr, "vzboot: cpus=%lu mem=%llu MiB timeout=%ds cmdline=%s\n", (unsigned long)cfg.CPUCount,
            mem >> 20, tmo, argv[3]);

    gvm = [[VZVirtualMachine alloc] initWithConfiguration:cfg queue:dispatch_get_main_queue()];
    gwatch = [[Watch alloc] init];
    gvm.delegate = gwatch;
    [gvm startWithCompletionHandler:^(NSError *e) {
      if (e) {
        fprintf(stderr, "vzboot: start failed: %s\n", e.description.UTF8String);
        exit(1);
      }
      fprintf(stderr, "vzboot: guest started\n");
    }];
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)tmo * NSEC_PER_SEC), dispatch_get_main_queue(), ^{
      fprintf(stderr, "vzboot: timeout after %ds, stopping guest\n", tmo);
      exit(124);
    });
    dispatch_main();
  }
}
