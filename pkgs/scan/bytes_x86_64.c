#pragma cx module bytes_x86_64
#pragma cx export scn_x86_on
#pragma cx export scn_x86_byte
#pragma cx export scn_x86_count
#pragma cx export scn_x86_pair
/* scan/bytes_x86_64.c -- AVX2 routines for scan.bytes.
   Instruction unit: used by scan/bytes.cx only (docs/INSTRUCTION-UNITS.md), which calls these only
   when scn_x86_on says that cpu.feat's mask has CF_AVX2, and has a portable twin of each.  On other
   targets scn_x86_on is 0 and scan.bytes runs its own code.  One entry for both x86_64 conventions: the wrapper passes a frame
   (arguments at 0, 8, 16; room for rbx, rdi, rsi at 48..64), which arrives in rcx as argument 1 on
   Windows and argument 4 elsewhere; the result comes back in the frame at 0.  The bytes are position
   independent, call nothing, never move the stack pointer, read only s[0..n), write only the frame, use
   rax, rcx, rdx, rsi, rdi, r8-r10 and ymm0-ymm5, and end with vzeroupper.  The listing beside the
   bytes is the source. */
#if defined(__x86_64__)
/* cpu.feat feature bits (pkgs/cpu/feat.cx); repeated here so this unit compiles on its own */
enum { CF_AVX2 = 128 };

/* byte(s, n, c): offset of the first byte c, or -1.  128 bytes a step while none of them is c, then
   32, then single bytes. */
__attribute__((section(".text"))) static const unsigned char scn_x86_byte_code[] = {
    0x48,0x89,0x59,0x30,                             /* mov QWORD PTR [rcx+0x30],rbx */
    0x48,0x89,0xcb,                                  /* mov rbx,rcx */
    0x48,0x89,0x7b,0x38,                             /* mov QWORD PTR [rbx+0x38],rdi */
    0x48,0x89,0x73,0x40,                             /* mov QWORD PTR [rbx+0x40],rsi */
    0x48,0x8b,0x3b,                                  /* mov rdi,QWORD PTR [rbx] */
    0x48,0x8b,0x73,0x08,                             /* mov rsi,QWORD PTR [rbx+0x8] */
    0x48,0x8b,0x53,0x10,                             /* mov rdx,QWORD PTR [rbx+0x10] */
    0x48,0x8b,0x4b,0x18,                             /* mov rcx,QWORD PTR [rbx+0x18] */
    0xc5,0xf9,0x6e,0xc2,                             /* vmovd xmm0,edx */
    0xc4,0xe2,0x7d,0x78,0xc0,                        /* vpbroadcastb ymm0,xmm0 */
    0x31,0xc0,                                       /* xor eax,eax */
    0x4c,0x8d,0x46,0x80,                             /* lea r8,[rsi-0x80] */
    0x4c,0x39,0xc0,                                  /* cmp rax,r8 */
    0x7f,0x33,                                       /* jg 0x65 */
    0xc5,0xfd,0x74,0x0c,0x07,                        /* vpcmpeqb ymm1,ymm0,YMMWORD PTR [rdi+rax*1] */
    0xc5,0xfd,0x74,0x54,0x07,0x20,                   /* vpcmpeqb ymm2,ymm0,YMMWORD PTR [rdi+rax*1+0x20] */
    0xc5,0xfd,0x74,0x5c,0x07,0x40,                   /* vpcmpeqb ymm3,ymm0,YMMWORD PTR [rdi+rax*1+0x40] */
    0xc5,0xfd,0x74,0x64,0x07,0x60,                   /* vpcmpeqb ymm4,ymm0,YMMWORD PTR [rdi+rax*1+0x60] */
    0xc5,0xf5,0xeb,0xca,                             /* vpor ymm1,ymm1,ymm2 */
    0xc5,0xe5,0xeb,0xdc,                             /* vpor ymm3,ymm3,ymm4 */
    0xc5,0xf5,0xeb,0xcb,                             /* vpor ymm1,ymm1,ymm3 */
    0xc5,0xfd,0xd7,0xc9,                             /* vpmovmskb ecx,ymm1 */
    0x85,0xc9,                                       /* test ecx,ecx */
    0x75,0x08,                                       /* jne 0x65 */
    0x48,0x05,0x80,0x00,0x00,0x00,                   /* add rax,0x80 */
    0xeb,0xc8,                                       /* jmp 0x2d */
    0x4c,0x8d,0x46,0xe0,                             /* lea r8,[rsi-0x20] */
    0x4c,0x39,0xc0,                                  /* cmp rax,r8 */
    0x7f,0x1c,                                       /* jg 0x8a */
    0xc5,0xfd,0x74,0x0c,0x07,                        /* vpcmpeqb ymm1,ymm0,YMMWORD PTR [rdi+rax*1] */
    0xc5,0xfd,0xd7,0xc9,                             /* vpmovmskb ecx,ymm1 */
    0x85,0xc9,                                       /* test ecx,ecx */
    0x75,0x06,                                       /* jne 0x81 */
    0x48,0x83,0xc0,0x20,                             /* add rax,0x20 */
    0xeb,0xe8,                                       /* jmp 0x69 */
    0xf3,0x0f,0xbc,0xc9,                             /* tzcnt ecx,ecx */
    0x48,0x01,0xc8,                                  /* add rax,rcx */
    0xeb,0x16,                                       /* jmp 0xa0 */
    0x48,0x39,0xf0,                                  /* cmp rax,rsi */
    0x7d,0x0a,                                       /* jge 0x99 */
    0x38,0x14,0x07,                                  /* cmp BYTE PTR [rdi+rax*1],dl */
    0x74,0x0c,                                       /* je 0xa0 */
    0x48,0xff,0xc0,                                  /* inc rax */
    0xeb,0xf1,                                       /* jmp 0x8a */
    0x48,0xc7,0xc0,0xff,0xff,0xff,0xff,              /* mov rax,0xffffffffffffffff */
    0xc5,0xf8,0x77,                                  /* vzeroupper */
    0x48,0x89,0x03,                                  /* mov QWORD PTR [rbx],rax */
    0x48,0x8b,0x7b,0x38,                             /* mov rdi,QWORD PTR [rbx+0x38] */
    0x48,0x8b,0x73,0x40,                             /* mov rsi,QWORD PTR [rbx+0x40] */
    0x48,0x89,0xd8,                                  /* mov rax,rbx */
    0x48,0x8b,0x58,0x30,                             /* mov rbx,QWORD PTR [rax+0x30] */
    0xc3,                                            /* ret */
};

/* count(s, n, c): number of bytes equal to c.  64 bytes a step: each match is a 1 in its byte, summed
   into four 64-bit lanes. */
__attribute__((section(".text"))) static const unsigned char scn_x86_count_code[] = {
    0x48,0x89,0x59,0x30,                             /* mov QWORD PTR [rcx+0x30],rbx */
    0x48,0x89,0xcb,                                  /* mov rbx,rcx */
    0x48,0x89,0x7b,0x38,                             /* mov QWORD PTR [rbx+0x38],rdi */
    0x48,0x89,0x73,0x40,                             /* mov QWORD PTR [rbx+0x40],rsi */
    0x48,0x8b,0x3b,                                  /* mov rdi,QWORD PTR [rbx] */
    0x48,0x8b,0x73,0x08,                             /* mov rsi,QWORD PTR [rbx+0x8] */
    0x48,0x8b,0x53,0x10,                             /* mov rdx,QWORD PTR [rbx+0x10] */
    0x48,0x8b,0x4b,0x18,                             /* mov rcx,QWORD PTR [rbx+0x18] */
    0xc5,0xf9,0x6e,0xc2,                             /* vmovd xmm0,edx */
    0xc4,0xe2,0x7d,0x78,0xc0,                        /* vpbroadcastb ymm0,xmm0 */
    0xc5,0xd1,0xef,0xed,                             /* vpxor xmm5,xmm5,xmm5 */
    0xc5,0xd9,0xef,0xe4,                             /* vpxor xmm4,xmm4,xmm4 */
    0x45,0x31,0xc9,                                  /* xor r9d,r9d */
    0x4c,0x8d,0x46,0xc0,                             /* lea r8,[rsi-0x40] */
    0x4d,0x39,0xc1,                                  /* cmp r9,r8 */
    0x7f,0x2b,                                       /* jg 0x66 */
    0xc4,0xa1,0x7d,0x74,0x0c,0x0f,                   /* vpcmpeqb ymm1,ymm0,YMMWORD PTR [rdi+r9*1] */
    0xc4,0xa1,0x7d,0x74,0x54,0x0f,0x20,              /* vpcmpeqb ymm2,ymm0,YMMWORD PTR [rdi+r9*1+0x20] */
    0xc5,0xd5,0xf8,0xc9,                             /* vpsubb ymm1,ymm5,ymm1 */
    0xc5,0xd5,0xf8,0xd2,                             /* vpsubb ymm2,ymm5,ymm2 */
    0xc5,0xf5,0xf6,0xcd,                             /* vpsadbw ymm1,ymm1,ymm5 */
    0xc5,0xed,0xf6,0xd5,                             /* vpsadbw ymm2,ymm2,ymm5 */
    0xc5,0xdd,0xd4,0xe1,                             /* vpaddq ymm4,ymm4,ymm1 */
    0xc5,0xdd,0xd4,0xe2,                             /* vpaddq ymm4,ymm4,ymm2 */
    0x49,0x83,0xc1,0x40,                             /* add r9,0x40 */
    0xeb,0xd0,                                       /* jmp 0x36 */
    0xc4,0xe3,0x7d,0x39,0xe1,0x01,                   /* vextracti128 xmm1,ymm4,0x1 */
    0xc5,0xd9,0xd4,0xe1,                             /* vpaddq xmm4,xmm4,xmm1 */
    0xc5,0xf1,0x73,0xdc,0x08,                        /* vpsrldq xmm1,xmm4,0x8 */
    0xc5,0xd9,0xd4,0xe1,                             /* vpaddq xmm4,xmm4,xmm1 */
    0xc4,0xe1,0xf9,0x7e,0xe0,                        /* vmovq rax,xmm4 */
    0x49,0x39,0xf1,                                  /* cmp r9,rsi */
    0x7d,0x0e,                                       /* jge 0x91 */
    0x42,0x38,0x14,0x0f,                             /* cmp BYTE PTR [rdi+r9*1],dl */
    0x75,0x03,                                       /* jne 0x8c */
    0x48,0xff,0xc0,                                  /* inc rax */
    0x49,0xff,0xc1,                                  /* inc r9 */
    0xeb,0xed,                                       /* jmp 0x7e */
    0xc5,0xf8,0x77,                                  /* vzeroupper */
    0x48,0x89,0x03,                                  /* mov QWORD PTR [rbx],rax */
    0x48,0x8b,0x7b,0x38,                             /* mov rdi,QWORD PTR [rbx+0x38] */
    0x48,0x8b,0x73,0x40,                             /* mov rsi,QWORD PTR [rbx+0x40] */
    0x48,0x89,0xd8,                                  /* mov rax,rbx */
    0x48,0x8b,0x58,0x30,                             /* mov rbx,QWORD PTR [rax+0x30] */
    0xc3,                                            /* ret */
};

/* pair(s, n, k): the first i in [0, n - d) with (s[i] | m1) == c1 and (s[i + d] | m2) == c2, or -1,
   where k = c1 | c2 << 8 | m1 << 16 | m2 << 24 | d << 32.  Two bytes of a needle d apart, each
   optionally with a bit forced on (0x20: either case of a letter); 32 positions a step. */
__attribute__((section(".text"))) static const unsigned char scn_x86_pair_code[] = {
    0x48,0x89,0x59,0x30,                             /* mov QWORD PTR [rcx+0x30],rbx */
    0x48,0x89,0xcb,                                  /* mov rbx,rcx */
    0x48,0x89,0x7b,0x38,                             /* mov QWORD PTR [rbx+0x38],rdi */
    0x48,0x89,0x73,0x40,                             /* mov QWORD PTR [rbx+0x40],rsi */
    0x48,0x8b,0x3b,                                  /* mov rdi,QWORD PTR [rbx] */
    0x48,0x8b,0x73,0x08,                             /* mov rsi,QWORD PTR [rbx+0x8] */
    0x48,0x8b,0x53,0x10,                             /* mov rdx,QWORD PTR [rbx+0x10] */
    0x48,0x8b,0x4b,0x18,                             /* mov rcx,QWORD PTR [rbx+0x18] */
    0x41,0x89,0xd2,                                  /* mov r10d,edx */
    0xc5,0xf9,0x6e,0xc2,                             /* vmovd xmm0,edx */
    0xc4,0xe2,0x7d,0x78,0xc0,                        /* vpbroadcastb ymm0,xmm0 */
    0x48,0x89,0xd1,                                  /* mov rcx,rdx */
    0x48,0xc1,0xe9,0x08,                             /* shr rcx,0x8 */
    0xc5,0xf9,0x6e,0xc9,                             /* vmovd xmm1,ecx */
    0xc4,0xe2,0x7d,0x78,0xc9,                        /* vpbroadcastb ymm1,xmm1 */
    0x48,0xc1,0xe9,0x08,                             /* shr rcx,0x8 */
    0xc5,0xf9,0x6e,0xd1,                             /* vmovd xmm2,ecx */
    0xc4,0xe2,0x7d,0x78,0xd2,                        /* vpbroadcastb ymm2,xmm2 */
    0x48,0xc1,0xe9,0x08,                             /* shr rcx,0x8 */
    0xc5,0xf9,0x6e,0xd9,                             /* vmovd xmm3,ecx */
    0xc4,0xe2,0x7d,0x78,0xdb,                        /* vpbroadcastb ymm3,xmm3 */
    0x48,0xc1,0xea,0x20,                             /* shr rdx,0x20 */
    0x48,0x29,0xd6,                                  /* sub rsi,rdx */
    0x4c,0x8d,0x0c,0x17,                             /* lea r9,[rdi+rdx*1] */
    0x31,0xc0,                                       /* xor eax,eax */
    0x4c,0x8d,0x46,0xe0,                             /* lea r8,[rsi-0x20] */
    0x4c,0x39,0xc0,                                  /* cmp rax,r8 */
    0x7f,0x2e,                                       /* jg 0x98 */
    0xc5,0xed,0xeb,0x24,0x07,                        /* vpor ymm4,ymm2,YMMWORD PTR [rdi+rax*1] */
    0xc4,0xc1,0x65,0xeb,0x2c,0x01,                   /* vpor ymm5,ymm3,YMMWORD PTR [r9+rax*1] */
    0xc5,0xdd,0x74,0xe0,                             /* vpcmpeqb ymm4,ymm4,ymm0 */
    0xc5,0xd5,0x74,0xe9,                             /* vpcmpeqb ymm5,ymm5,ymm1 */
    0xc5,0xdd,0xdb,0xe5,                             /* vpand ymm4,ymm4,ymm5 */
    0xc5,0xfd,0xd7,0xcc,                             /* vpmovmskb ecx,ymm4 */
    0x85,0xc9,                                       /* test ecx,ecx */
    0x75,0x06,                                       /* jne 0x8f */
    0x48,0x83,0xc0,0x20,                             /* add rax,0x20 */
    0xeb,0xd6,                                       /* jmp 0x65 */
    0xf3,0x0f,0xbc,0xc9,                             /* tzcnt ecx,ecx */
    0x48,0x01,0xc8,                                  /* add rax,rcx */
    0xeb,0x36,                                       /* jmp 0xce */
    0x48,0x39,0xf0,                                  /* cmp rax,rsi */
    0x7d,0x2a,                                       /* jge 0xc7 */
    0x0f,0xb6,0x0c,0x07,                             /* movzx ecx,BYTE PTR [rdi+rax*1] */
    0x44,0x89,0xd2,                                  /* mov edx,r10d */
    0xc1,0xea,0x10,                                  /* shr edx,0x10 */
    0x08,0xd1,                                       /* or cl,dl */
    0x44,0x38,0xd1,                                  /* cmp cl,r10b */
    0x75,0x14,                                       /* jne 0xc2 */
    0x41,0x0f,0xb6,0x0c,0x01,                        /* movzx ecx,BYTE PTR [r9+rax*1] */
    0xc1,0xea,0x08,                                  /* shr edx,0x8 */
    0x08,0xd1,                                       /* or cl,dl */
    0x44,0x89,0xd2,                                  /* mov edx,r10d */
    0xc1,0xea,0x08,                                  /* shr edx,0x8 */
    0x38,0xd1,                                       /* cmp cl,dl */
    0x74,0x0c,                                       /* je 0xce */
    0x48,0xff,0xc0,                                  /* inc rax */
    0xeb,0xd1,                                       /* jmp 0x98 */
    0x48,0xc7,0xc0,0xff,0xff,0xff,0xff,              /* mov rax,0xffffffffffffffff */
    0xc5,0xf8,0x77,                                  /* vzeroupper */
    0x48,0x89,0x03,                                  /* mov QWORD PTR [rbx],rax */
    0x48,0x8b,0x7b,0x38,                             /* mov rdi,QWORD PTR [rbx+0x38] */
    0x48,0x8b,0x73,0x40,                             /* mov rsi,QWORD PTR [rbx+0x40] */
    0x48,0x89,0xd8,                                  /* mov rax,rbx */
    0x48,0x8b,0x58,0x30,                             /* mov rbx,QWORD PTR [rax+0x30] */
    0xc3,                                            /* ret */
};

static long scn_x86_call(const unsigned char *code, const unsigned char *s, long n, long c) {
    long f[30];
    f[0] = (long)s; f[1] = n; f[2] = c; f[3] = 0; f[4] = 0;
#if defined(_WIN32)
    f[5] = 1;
    ((void (*)(void *))(void *)code)(f);
#else
    f[5] = 0;
    ((void (*)(long, long, long, void *))(void *)code)(0, 0, 0, f);
#endif
    return f[0];
}

long scn_x86_byte(const unsigned char *s, long n, long c) { return scn_x86_call(scn_x86_byte_code, s, n, c); }
long scn_x86_count(const unsigned char *s, long n, long c) { return scn_x86_call(scn_x86_count_code, s, n, c); }
long scn_x86_pair(const unsigned char *s, long n, long k) { return scn_x86_call(scn_x86_pair_code, s, n, k); }

/* 1 when FEAT, cpu.feat's mask, has what the routines need */
int scn_x86_on(long feat) { return (feat & CF_AVX2) != 0; }
#else
/* other targets: scan.bytes runs its portable code */
int scn_x86_on(long feat) { (void)feat; return 0; }
long scn_x86_byte(const unsigned char *s, long n, long c) { (void)s; (void)n; (void)c; return -1; }
long scn_x86_count(const unsigned char *s, long n, long c) { (void)s; (void)n; (void)c; return 0; }
long scn_x86_pair(const unsigned char *s, long n, long k) { (void)s; (void)n; (void)k; return -1; }
#endif
