#pragma cx module feat_x86_64
#pragma cx export cf_x86_cpuid
/* cpu/feat_x86_64.c -- the one machine-code routine cpu.feat needs: CPUID and XGETBV, which C cannot spell.
   Instruction unit: used by cpu/feat.cx only (see docs/INSTRUCTION-UNITS.md).  The bytes are position
   independent, call nothing, never move rsp and touch no memory but the frame and OUT.  One entry serves
   both x86_64 conventions: the wrapper passes a frame { leaf, sub, out } as the first argument on Windows
   and as the fourth elsewhere, so it arrives in rcx.  CPUID overwrites rbx; the routine keeps it in r11
   and puts it back.  The listing beside the bytes is the source. */
#if defined(__x86_64__)
__attribute__((section(".text"))) static const unsigned char cf_cpuid_code[] = {
    0x49,0x89,0xca,                                  /* mov r10,rcx */
    0x49,0x89,0xdb,                                  /* mov r11,rbx */
    0x4d,0x8b,0x42,0x10,                             /* mov r8,QWORD PTR [r10+0x10] */
    0x41,0x8b,0x02,                                  /* mov eax,DWORD PTR [r10] */
    0x41,0x8b,0x4a,0x08,                             /* mov ecx,DWORD PTR [r10+0x8] */
    0x0f,0xa2,                                       /* cpuid */
    0x41,0x89,0x00,                                  /* mov DWORD PTR [r8],eax */
    0x41,0x89,0x58,0x04,                             /* mov DWORD PTR [r8+0x4],ebx */
    0x41,0x89,0x48,0x08,                             /* mov DWORD PTR [r8+0x8],ecx */
    0x41,0x89,0x50,0x0c,                             /* mov DWORD PTR [r8+0xc],edx */
    0x41,0xc7,0x40,0x10,0x00,0x00,0x00,0x00,         /* mov DWORD PTR [r8+0x10],0x0 */
    0xb8,0x01,0x00,0x00,0x00,                        /* mov eax,0x1 */
    0x31,0xc9,                                       /* xor ecx,ecx */
    0x0f,0xa2,                                       /* cpuid */
    0x0f,0xba,0xe1,0x1b,                             /* bt ecx,0x1b */
    0x73,0x09,                                       /* jae 0x42 */
    0x31,0xc9,                                       /* xor ecx,ecx */
    0x0f,0x01,0xd0,                                  /* xgetbv */
    0x41,0x89,0x40,0x10,                             /* mov DWORD PTR [r8+0x10],eax */
    0x4c,0x89,0xdb,                                  /* mov rbx,r11 */
    0xc3,                                            /* ret */
};

/* out[0..3] = eax ebx ecx edx of LEAF/SUB; out[4] = low word of XCR0, or 0 when the OS has not enabled XSAVE.
   Returns 1; 0 (and OUT all zero) where this unit is not built. */
int cf_x86_cpuid(unsigned leaf, unsigned sub, unsigned out[5]) {
    struct { long leaf, sub; unsigned *out; } f;
    f.leaf = leaf; f.sub = sub; f.out = out;
#if defined(_WIN32)
    ((void (*)(void *))(void *)cf_cpuid_code)(&f);
#else
    ((void (*)(long, long, long, void *))(void *)cf_cpuid_code)(0, 0, 0, &f);
#endif
    return 1;
}
#else
int cf_x86_cpuid(unsigned leaf, unsigned sub, unsigned out[5]) {
    (void)leaf; (void)sub;
    out[0] = out[1] = out[2] = out[3] = out[4] = 0;
    return 0;
}
#endif
