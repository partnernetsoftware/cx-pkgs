#pragma cx module aes_x86_64
#pragma cx export cs_aes_ni_have
#pragma cx export cs_aes_ni_ecb
#pragma cx export cs_aes_ni_dec
#pragma cx export cs_aes_ni_ctr
/* crypto/aes_x86_64.c -- AES with the x86 AES instructions (AES-NI).
   Instruction unit: used by crypto/aes.cx only (docs/INSTRUCTION-UNITS.md).  Each cs_aes_ni_* does the work
   and returns 1 when cpu.feat's mask has CF_AESNI and CF_SSE41; otherwise, and on every other target, it
   returns 0 and crypto.aes runs its own byte-oriented code.  check-hw-twin.cx compares the two on random
   keys and lengths and at the edge of inaccessible memory.

   Every routine takes the caller's cs_aes_key (the byte key schedule, round count as an int at offset 240)
   and whole 16-byte blocks; the wrappers refuse a key whose round count is not 10 to 14, so a key that
   was never expanded goes to the portable code as before.  Each routine reads exactly 16 * nblocks bytes
   at IN, writes exactly that many at OUT, and reads 16 * (nr + 1) key bytes.  The code is position independent, calls nothing, holds no data and
   never moves rsp; no branch or address depends on key or data, so unlike the table code these run in
   constant time.  One entry serves both x86_64 conventions: the wrapper passes a frame (the arguments, a
   Windows flag and room to keep registers) as the first argument on Windows and as the fourth elsewhere,
   so it arrives in rcx.  The routines keep rbx, rdi, rsi and, where they use them on Windows, xmm6-xmm15
   in the frame and put them back.  The listing beside the bytes is the source. */
#if defined(__x86_64__)
/* cpu.feat feature bits (pkgs/cpu/feat.cx); repeated here so this unit compiles on its own */
enum { CF_SSE41 = 4, CF_AESNI = 32 };

/* 1 when FEAT (cpu.feat's mask) has what the routines below need */
int cs_aes_ni_have(long feat) {
    return (feat & (CF_AESNI | CF_SSE41)) == (CF_AESNI | CF_SSE41);
}

/* cs_aes_ni_ecb(k, in, out, nblocks): encrypt NBLOCKS independent blocks, four at a time */
__attribute__((section(".text"))) static const unsigned char cs_aes_ni_ecb_code[] = {
    0x48,0x89,0x59,0x30,                             /* mov QWORD PTR [rcx+0x30],rbx */
    0x48,0x89,0xcb,                                  /* mov rbx,rcx */
    0x48,0x89,0x7b,0x38,                             /* mov QWORD PTR [rbx+0x38],rdi */
    0x48,0x89,0x73,0x40,                             /* mov QWORD PTR [rbx+0x40],rsi */
    0x48,0x8b,0x3b,                                  /* mov rdi,QWORD PTR [rbx] */
    0x48,0x8b,0x73,0x08,                             /* mov rsi,QWORD PTR [rbx+0x8] */
    0x48,0x8b,0x53,0x10,                             /* mov rdx,QWORD PTR [rbx+0x10] */
    0x48,0x8b,0x4b,0x18,                             /* mov rcx,QWORD PTR [rbx+0x18] */
    0x8b,0x87,0xf0,0x00,0x00,0x00,                   /* mov eax,DWORD PTR [rdi+0xf0] */
    0x48,0x83,0xf9,0x04,                             /* cmp rcx,0x4 */
    0x0f,0x8c,0x8e,0x00,0x00,0x00,                   /* jl 0xbc */
    0xf3,0x0f,0x6f,0x27,                             /* movdqu xmm4,XMMWORD PTR [rdi] */
    0xf3,0x0f,0x6f,0x06,                             /* movdqu xmm0,XMMWORD PTR [rsi] */
    0xf3,0x0f,0x6f,0x4e,0x10,                        /* movdqu xmm1,XMMWORD PTR [rsi+0x10] */
    0xf3,0x0f,0x6f,0x56,0x20,                        /* movdqu xmm2,XMMWORD PTR [rsi+0x20] */
    0xf3,0x0f,0x6f,0x5e,0x30,                        /* movdqu xmm3,XMMWORD PTR [rsi+0x30] */
    0x66,0x0f,0xef,0xc4,                             /* pxor xmm0,xmm4 */
    0x66,0x0f,0xef,0xcc,                             /* pxor xmm1,xmm4 */
    0x66,0x0f,0xef,0xd4,                             /* pxor xmm2,xmm4 */
    0x66,0x0f,0xef,0xdc,                             /* pxor xmm3,xmm4 */
    0x4c,0x8d,0x47,0x10,                             /* lea r8,[rdi+0x10] */
    0x44,0x8d,0x48,0xff,                             /* lea r9d,[rax-0x1] */
    0xf3,0x41,0x0f,0x6f,0x20,                        /* movdqu xmm4,XMMWORD PTR [r8] */
    0x66,0x0f,0x38,0xdc,0xc4,                        /* aesenc xmm0,xmm4 */
    0x66,0x0f,0x38,0xdc,0xcc,                        /* aesenc xmm1,xmm4 */
    0x66,0x0f,0x38,0xdc,0xd4,                        /* aesenc xmm2,xmm4 */
    0x66,0x0f,0x38,0xdc,0xdc,                        /* aesenc xmm3,xmm4 */
    0x49,0x83,0xc0,0x10,                             /* add r8,0x10 */
    0x41,0xff,0xc9,                                  /* dec r9d */
    0x75,0xde,                                       /* jne 0x5d */
    0xf3,0x41,0x0f,0x6f,0x20,                        /* movdqu xmm4,XMMWORD PTR [r8] */
    0x66,0x0f,0x38,0xdd,0xc4,                        /* aesenclast xmm0,xmm4 */
    0x66,0x0f,0x38,0xdd,0xcc,                        /* aesenclast xmm1,xmm4 */
    0x66,0x0f,0x38,0xdd,0xd4,                        /* aesenclast xmm2,xmm4 */
    0x66,0x0f,0x38,0xdd,0xdc,                        /* aesenclast xmm3,xmm4 */
    0xf3,0x0f,0x7f,0x02,                             /* movdqu XMMWORD PTR [rdx],xmm0 */
    0xf3,0x0f,0x7f,0x4a,0x10,                        /* movdqu XMMWORD PTR [rdx+0x10],xmm1 */
    0xf3,0x0f,0x7f,0x52,0x20,                        /* movdqu XMMWORD PTR [rdx+0x20],xmm2 */
    0xf3,0x0f,0x7f,0x5a,0x30,                        /* movdqu XMMWORD PTR [rdx+0x30],xmm3 */
    0x48,0x83,0xc6,0x40,                             /* add rsi,0x40 */
    0x48,0x83,0xc2,0x40,                             /* add rdx,0x40 */
    0x48,0x83,0xe9,0x04,                             /* sub rcx,0x4 */
    0xe9,0x68,0xff,0xff,0xff,                        /* jmp 0x24 */
    0x48,0x85,0xc9,                                  /* test rcx,rcx */
    0x7e,0x42,                                       /* jle 0x103 */
    0xf3,0x0f,0x6f,0x06,                             /* movdqu xmm0,XMMWORD PTR [rsi] */
    0xf3,0x0f,0x6f,0x27,                             /* movdqu xmm4,XMMWORD PTR [rdi] */
    0x66,0x0f,0xef,0xc4,                             /* pxor xmm0,xmm4 */
    0x4c,0x8d,0x47,0x10,                             /* lea r8,[rdi+0x10] */
    0x44,0x8d,0x48,0xff,                             /* lea r9d,[rax-0x1] */
    0xf3,0x41,0x0f,0x6f,0x20,                        /* movdqu xmm4,XMMWORD PTR [r8] */
    0x66,0x0f,0x38,0xdc,0xc4,                        /* aesenc xmm0,xmm4 */
    0x49,0x83,0xc0,0x10,                             /* add r8,0x10 */
    0x41,0xff,0xc9,                                  /* dec r9d */
    0x75,0xed,                                       /* jne 0xd5 */
    0xf3,0x41,0x0f,0x6f,0x20,                        /* movdqu xmm4,XMMWORD PTR [r8] */
    0x66,0x0f,0x38,0xdd,0xc4,                        /* aesenclast xmm0,xmm4 */
    0xf3,0x0f,0x7f,0x02,                             /* movdqu XMMWORD PTR [rdx],xmm0 */
    0x48,0x83,0xc6,0x10,                             /* add rsi,0x10 */
    0x48,0x83,0xc2,0x10,                             /* add rdx,0x10 */
    0x48,0xff,0xc9,                                  /* dec rcx */
    0xeb,0xb9,                                       /* jmp 0xbc */
    0x48,0x8b,0x7b,0x38,                             /* mov rdi,QWORD PTR [rbx+0x38] */
    0x48,0x8b,0x73,0x40,                             /* mov rsi,QWORD PTR [rbx+0x40] */
    0x48,0x89,0xd8,                                  /* mov rax,rbx */
    0x48,0x8b,0x58,0x30,                             /* mov rbx,QWORD PTR [rax+0x30] */
    0xc3,                                            /* ret */
};

int cs_aes_ni_ecb(long feat, const void *key, int nr, const unsigned char *in, unsigned char *out, long nblocks) {
    struct { const void *k; const unsigned char *in; unsigned char *out; long nblocks; long a4; long win, rbx, rdi, rsi, pad; unsigned char xmm[160]; } f;
    if (!cs_aes_ni_have(feat)) return 0;
    if (nr < 10 || nr > 14) return 0;            /* not an expanded key: the routine would trust it */
    f.k = key; f.in = in; f.out = out; f.nblocks = nblocks; f.a4 = 0;
#if defined(_WIN32)
    f.win = 1;
    ((void (*)(void *))(void *)cs_aes_ni_ecb_code)(&f);
#else
    f.win = 0;
    ((void (*)(long, long, long, void *))(void *)cs_aes_ni_ecb_code)(0, 0, 0, &f);
#endif
    return 1;
}

/* cs_aes_ni_dec(k, in, out, nblocks): decrypt NBLOCKS independent blocks with the encryption schedule */
__attribute__((section(".text"))) static const unsigned char cs_aes_ni_dec_code[] = {
    0x48,0x89,0x59,0x30,                             /* mov QWORD PTR [rcx+0x30],rbx */
    0x48,0x89,0xcb,                                  /* mov rbx,rcx */
    0x48,0x89,0x7b,0x38,                             /* mov QWORD PTR [rbx+0x38],rdi */
    0x48,0x89,0x73,0x40,                             /* mov QWORD PTR [rbx+0x40],rsi */
    0x48,0x8b,0x3b,                                  /* mov rdi,QWORD PTR [rbx] */
    0x48,0x8b,0x73,0x08,                             /* mov rsi,QWORD PTR [rbx+0x8] */
    0x48,0x8b,0x53,0x10,                             /* mov rdx,QWORD PTR [rbx+0x10] */
    0x48,0x8b,0x4b,0x18,                             /* mov rcx,QWORD PTR [rbx+0x18] */
    0x8b,0x87,0xf0,0x00,0x00,0x00,                   /* mov eax,DWORD PTR [rdi+0xf0] */
    0x48,0x85,0xc9,                                  /* test rcx,rcx */
    0x7e,0x4d,                                       /* jle 0x76 */
    0x41,0x89,0xc0,                                  /* mov r8d,eax */
    0x49,0xc1,0xe0,0x04,                             /* shl r8,0x4 */
    0x49,0x01,0xf8,                                  /* add r8,rdi */
    0xf3,0x0f,0x6f,0x06,                             /* movdqu xmm0,XMMWORD PTR [rsi] */
    0xf3,0x41,0x0f,0x6f,0x08,                        /* movdqu xmm1,XMMWORD PTR [r8] */
    0x66,0x0f,0xef,0xc1,                             /* pxor xmm0,xmm1 */
    0x44,0x8d,0x48,0xff,                             /* lea r9d,[rax-0x1] */
    0x49,0x83,0xe8,0x10,                             /* sub r8,0x10 */
    0xf3,0x41,0x0f,0x6f,0x08,                        /* movdqu xmm1,XMMWORD PTR [r8] */
    0x66,0x0f,0x38,0xdb,0xc9,                        /* aesimc xmm1,xmm1 */
    0x66,0x0f,0x38,0xde,0xc1,                        /* aesdec xmm0,xmm1 */
    0x41,0xff,0xc9,                                  /* dec r9d */
    0x75,0xe8,                                       /* jne 0x44 */
    0xf3,0x0f,0x6f,0x0f,                             /* movdqu xmm1,XMMWORD PTR [rdi] */
    0x66,0x0f,0x38,0xdf,0xc1,                        /* aesdeclast xmm0,xmm1 */
    0xf3,0x0f,0x7f,0x02,                             /* movdqu XMMWORD PTR [rdx],xmm0 */
    0x48,0x83,0xc6,0x10,                             /* add rsi,0x10 */
    0x48,0x83,0xc2,0x10,                             /* add rdx,0x10 */
    0x48,0xff,0xc9,                                  /* dec rcx */
    0xeb,0xae,                                       /* jmp 0x24 */
    0x48,0x8b,0x7b,0x38,                             /* mov rdi,QWORD PTR [rbx+0x38] */
    0x48,0x8b,0x73,0x40,                             /* mov rsi,QWORD PTR [rbx+0x40] */
    0x48,0x89,0xd8,                                  /* mov rax,rbx */
    0x48,0x8b,0x58,0x30,                             /* mov rbx,QWORD PTR [rax+0x30] */
    0xc3,                                            /* ret */
};

int cs_aes_ni_dec(long feat, const void *key, int nr, const unsigned char *in, unsigned char *out, long nblocks) {
    struct { const void *k; const unsigned char *in; unsigned char *out; long nblocks; long a4; long win, rbx, rdi, rsi, pad; unsigned char xmm[160]; } f;
    if (!cs_aes_ni_have(feat)) return 0;
    if (nr < 10 || nr > 14) return 0;            /* not an expanded key: the routine would trust it */
    f.k = key; f.in = in; f.out = out; f.nblocks = nblocks; f.a4 = 0;
#if defined(_WIN32)
    f.win = 1;
    ((void (*)(void *))(void *)cs_aes_ni_dec_code)(&f);
#else
    f.win = 0;
    ((void (*)(long, long, long, void *))(void *)cs_aes_ni_dec_code)(0, 0, 0, &f);
#endif
    return 1;
}

/* cs_aes_ni_ctr(k, ctr, in, out, nblocks): GCM counter mode; CTR[12..15] counts up big-endian before each
   block and is left at the last value used; IN and OUT may be the same buffer */
__attribute__((section(".text"))) static const unsigned char cs_aes_ni_ctr_code[] = {
    0x48,0x89,0x59,0x30,                             /* mov QWORD PTR [rcx+0x30],rbx */
    0x48,0x89,0xcb,                                  /* mov rbx,rcx */
    0x48,0x89,0x7b,0x38,                             /* mov QWORD PTR [rbx+0x38],rdi */
    0x48,0x89,0x73,0x40,                             /* mov QWORD PTR [rbx+0x40],rsi */
    0x48,0x83,0x7b,0x28,0x00,                        /* cmp QWORD PTR [rbx+0x28],0x0 */
    0x74,0x45,                                       /* je 0x5b */
    0x0f,0x11,0x73,0x50,                             /* movups XMMWORD PTR [rbx+0x50],xmm6 */
    0x0f,0x11,0x7b,0x60,                             /* movups XMMWORD PTR [rbx+0x60],xmm7 */
    0x44,0x0f,0x11,0x43,0x70,                        /* movups XMMWORD PTR [rbx+0x70],xmm8 */
    0x44,0x0f,0x11,0x8b,0x80,0x00,0x00,0x00,         /* movups XMMWORD PTR [rbx+0x80],xmm9 */
    0x44,0x0f,0x11,0x93,0x90,0x00,0x00,0x00,         /* movups XMMWORD PTR [rbx+0x90],xmm10 */
    0x44,0x0f,0x11,0x9b,0xa0,0x00,0x00,0x00,         /* movups XMMWORD PTR [rbx+0xa0],xmm11 */
    0x44,0x0f,0x11,0xa3,0xb0,0x00,0x00,0x00,         /* movups XMMWORD PTR [rbx+0xb0],xmm12 */
    0x44,0x0f,0x11,0xab,0xc0,0x00,0x00,0x00,         /* movups XMMWORD PTR [rbx+0xc0],xmm13 */
    0x44,0x0f,0x11,0xb3,0xd0,0x00,0x00,0x00,         /* movups XMMWORD PTR [rbx+0xd0],xmm14 */
    0x44,0x0f,0x11,0xbb,0xe0,0x00,0x00,0x00,         /* movups XMMWORD PTR [rbx+0xe0],xmm15 */
    0x48,0x8b,0x3b,                                  /* mov rdi,QWORD PTR [rbx] */
    0x48,0x8b,0x73,0x08,                             /* mov rsi,QWORD PTR [rbx+0x8] */
    0x48,0x8b,0x53,0x10,                             /* mov rdx,QWORD PTR [rbx+0x10] */
    0x48,0x8b,0x4b,0x18,                             /* mov rcx,QWORD PTR [rbx+0x18] */
    0x4c,0x8b,0x43,0x20,                             /* mov r8,QWORD PTR [rbx+0x20] */
    0x8b,0x87,0xf0,0x00,0x00,0x00,                   /* mov eax,DWORD PTR [rdi+0xf0] */
    0xf3,0x0f,0x6f,0x2e,                             /* movdqu xmm5,XMMWORD PTR [rsi] */
    0x44,0x8b,0x56,0x0c,                             /* mov r10d,DWORD PTR [rsi+0xc] */
    0x41,0x0f,0xca,                                  /* bswap r10d */
    0x49,0x83,0xf8,0x04,                             /* cmp r8,0x4 */
    0x0f,0x8c,0xed,0x00,0x00,0x00,                   /* jl 0x176 */
    0xf3,0x0f,0x6f,0x27,                             /* movdqu xmm4,XMMWORD PTR [rdi] */
    0x66,0x0f,0x6f,0xc5,                             /* movdqa xmm0,xmm5 */
    0x66,0x0f,0x6f,0xcd,                             /* movdqa xmm1,xmm5 */
    0x66,0x0f,0x6f,0xd5,                             /* movdqa xmm2,xmm5 */
    0x66,0x0f,0x6f,0xdd,                             /* movdqa xmm3,xmm5 */
    0x45,0x8d,0x5a,0x01,                             /* lea r11d,[r10+0x1] */
    0x41,0x0f,0xcb,                                  /* bswap r11d */
    0x66,0x41,0x0f,0x3a,0x22,0xc3,0x03,              /* pinsrd xmm0,r11d,0x3 */
    0x45,0x8d,0x5a,0x02,                             /* lea r11d,[r10+0x2] */
    0x41,0x0f,0xcb,                                  /* bswap r11d */
    0x66,0x41,0x0f,0x3a,0x22,0xcb,0x03,              /* pinsrd xmm1,r11d,0x3 */
    0x45,0x8d,0x5a,0x03,                             /* lea r11d,[r10+0x3] */
    0x41,0x0f,0xcb,                                  /* bswap r11d */
    0x66,0x41,0x0f,0x3a,0x22,0xd3,0x03,              /* pinsrd xmm2,r11d,0x3 */
    0x41,0x83,0xc2,0x04,                             /* add r10d,0x4 */
    0x45,0x89,0xd3,                                  /* mov r11d,r10d */
    0x41,0x0f,0xcb,                                  /* bswap r11d */
    0x66,0x41,0x0f,0x3a,0x22,0xdb,0x03,              /* pinsrd xmm3,r11d,0x3 */
    0x66,0x0f,0xef,0xc4,                             /* pxor xmm0,xmm4 */
    0x66,0x0f,0xef,0xcc,                             /* pxor xmm1,xmm4 */
    0x66,0x0f,0xef,0xd4,                             /* pxor xmm2,xmm4 */
    0x66,0x0f,0xef,0xdc,                             /* pxor xmm3,xmm4 */
    0x4c,0x8d,0x4f,0x10,                             /* lea r9,[rdi+0x10] */
    0x44,0x8d,0x58,0xff,                             /* lea r11d,[rax-0x1] */
    0xf3,0x41,0x0f,0x6f,0x21,                        /* movdqu xmm4,XMMWORD PTR [r9] */
    0x66,0x0f,0x38,0xdc,0xc4,                        /* aesenc xmm0,xmm4 */
    0x66,0x0f,0x38,0xdc,0xcc,                        /* aesenc xmm1,xmm4 */
    0x66,0x0f,0x38,0xdc,0xd4,                        /* aesenc xmm2,xmm4 */
    0x66,0x0f,0x38,0xdc,0xdc,                        /* aesenc xmm3,xmm4 */
    0x49,0x83,0xc1,0x10,                             /* add r9,0x10 */
    0x41,0xff,0xcb,                                  /* dec r11d */
    0x75,0xde,                                       /* jne 0xf0 */
    0xf3,0x41,0x0f,0x6f,0x21,                        /* movdqu xmm4,XMMWORD PTR [r9] */
    0x66,0x0f,0x38,0xdd,0xc4,                        /* aesenclast xmm0,xmm4 */
    0x66,0x0f,0x38,0xdd,0xcc,                        /* aesenclast xmm1,xmm4 */
    0x66,0x0f,0x38,0xdd,0xd4,                        /* aesenclast xmm2,xmm4 */
    0x66,0x0f,0x38,0xdd,0xdc,                        /* aesenclast xmm3,xmm4 */
    0xf3,0x0f,0x6f,0x32,                             /* movdqu xmm6,XMMWORD PTR [rdx] */
    0xf3,0x0f,0x6f,0x7a,0x10,                        /* movdqu xmm7,XMMWORD PTR [rdx+0x10] */
    0xf3,0x44,0x0f,0x6f,0x42,0x20,                   /* movdqu xmm8,XMMWORD PTR [rdx+0x20] */
    0xf3,0x44,0x0f,0x6f,0x4a,0x30,                   /* movdqu xmm9,XMMWORD PTR [rdx+0x30] */
    0x66,0x0f,0xef,0xc6,                             /* pxor xmm0,xmm6 */
    0x66,0x0f,0xef,0xcf,                             /* pxor xmm1,xmm7 */
    0x66,0x41,0x0f,0xef,0xd0,                        /* pxor xmm2,xmm8 */
    0x66,0x41,0x0f,0xef,0xd9,                        /* pxor xmm3,xmm9 */
    0xf3,0x0f,0x7f,0x01,                             /* movdqu XMMWORD PTR [rcx],xmm0 */
    0xf3,0x0f,0x7f,0x49,0x10,                        /* movdqu XMMWORD PTR [rcx+0x10],xmm1 */
    0xf3,0x0f,0x7f,0x51,0x20,                        /* movdqu XMMWORD PTR [rcx+0x20],xmm2 */
    0xf3,0x0f,0x7f,0x59,0x30,                        /* movdqu XMMWORD PTR [rcx+0x30],xmm3 */
    0x48,0x83,0xc2,0x40,                             /* add rdx,0x40 */
    0x48,0x83,0xc1,0x40,                             /* add rcx,0x40 */
    0x49,0x83,0xe8,0x04,                             /* sub r8,0x4 */
    0xe9,0x09,0xff,0xff,0xff,                        /* jmp 0x7f */
    0x4d,0x85,0xc0,                                  /* test r8,r8 */
    0x7e,0x5a,                                       /* jle 0x1d5 */
    0x41,0xff,0xc2,                                  /* inc r10d */
    0x45,0x89,0xd3,                                  /* mov r11d,r10d */
    0x41,0x0f,0xcb,                                  /* bswap r11d */
    0x66,0x0f,0x6f,0xc5,                             /* movdqa xmm0,xmm5 */
    0x66,0x41,0x0f,0x3a,0x22,0xc3,0x03,              /* pinsrd xmm0,r11d,0x3 */
    0xf3,0x0f,0x6f,0x27,                             /* movdqu xmm4,XMMWORD PTR [rdi] */
    0x66,0x0f,0xef,0xc4,                             /* pxor xmm0,xmm4 */
    0x4c,0x8d,0x4f,0x10,                             /* lea r9,[rdi+0x10] */
    0x44,0x8d,0x58,0xff,                             /* lea r11d,[rax-0x1] */
    0xf3,0x41,0x0f,0x6f,0x21,                        /* movdqu xmm4,XMMWORD PTR [r9] */
    0x66,0x0f,0x38,0xdc,0xc4,                        /* aesenc xmm0,xmm4 */
    0x49,0x83,0xc1,0x10,                             /* add r9,0x10 */
    0x41,0xff,0xcb,                                  /* dec r11d */
    0x75,0xed,                                       /* jne 0x19f */
    0xf3,0x41,0x0f,0x6f,0x21,                        /* movdqu xmm4,XMMWORD PTR [r9] */
    0x66,0x0f,0x38,0xdd,0xc4,                        /* aesenclast xmm0,xmm4 */
    0xf3,0x0f,0x6f,0x32,                             /* movdqu xmm6,XMMWORD PTR [rdx] */
    0x66,0x0f,0xef,0xc6,                             /* pxor xmm0,xmm6 */
    0xf3,0x0f,0x7f,0x01,                             /* movdqu XMMWORD PTR [rcx],xmm0 */
    0x48,0x83,0xc2,0x10,                             /* add rdx,0x10 */
    0x48,0x83,0xc1,0x10,                             /* add rcx,0x10 */
    0x49,0xff,0xc8,                                  /* dec r8 */
    0xeb,0xa1,                                       /* jmp 0x176 */
    0x41,0x0f,0xca,                                  /* bswap r10d */
    0x44,0x89,0x56,0x0c,                             /* mov DWORD PTR [rsi+0xc],r10d */
    0x48,0x83,0x7b,0x28,0x00,                        /* cmp QWORD PTR [rbx+0x28],0x0 */
    0x74,0x45,                                       /* je 0x228 */
    0x0f,0x10,0x73,0x50,                             /* movups xmm6,XMMWORD PTR [rbx+0x50] */
    0x0f,0x10,0x7b,0x60,                             /* movups xmm7,XMMWORD PTR [rbx+0x60] */
    0x44,0x0f,0x10,0x43,0x70,                        /* movups xmm8,XMMWORD PTR [rbx+0x70] */
    0x44,0x0f,0x10,0x8b,0x80,0x00,0x00,0x00,         /* movups xmm9,XMMWORD PTR [rbx+0x80] */
    0x44,0x0f,0x10,0x93,0x90,0x00,0x00,0x00,         /* movups xmm10,XMMWORD PTR [rbx+0x90] */
    0x44,0x0f,0x10,0x9b,0xa0,0x00,0x00,0x00,         /* movups xmm11,XMMWORD PTR [rbx+0xa0] */
    0x44,0x0f,0x10,0xa3,0xb0,0x00,0x00,0x00,         /* movups xmm12,XMMWORD PTR [rbx+0xb0] */
    0x44,0x0f,0x10,0xab,0xc0,0x00,0x00,0x00,         /* movups xmm13,XMMWORD PTR [rbx+0xc0] */
    0x44,0x0f,0x10,0xb3,0xd0,0x00,0x00,0x00,         /* movups xmm14,XMMWORD PTR [rbx+0xd0] */
    0x44,0x0f,0x10,0xbb,0xe0,0x00,0x00,0x00,         /* movups xmm15,XMMWORD PTR [rbx+0xe0] */
    0x48,0x8b,0x7b,0x38,                             /* mov rdi,QWORD PTR [rbx+0x38] */
    0x48,0x8b,0x73,0x40,                             /* mov rsi,QWORD PTR [rbx+0x40] */
    0x48,0x89,0xd8,                                  /* mov rax,rbx */
    0x48,0x8b,0x58,0x30,                             /* mov rbx,QWORD PTR [rax+0x30] */
    0xc3,                                            /* ret */
};

int cs_aes_ni_ctr(long feat, const void *key, int nr, unsigned char *ctr, const unsigned char *in, unsigned char *out, long nblocks) {
    struct { const void *k; unsigned char *ctr; const unsigned char *in; unsigned char *out; long nblocks; long win, rbx, rdi, rsi, pad; unsigned char xmm[160]; } f;
    if (!cs_aes_ni_have(feat)) return 0;
    if (nr < 10 || nr > 14) return 0;            /* not an expanded key: the routine would trust it */
    f.k = key; f.ctr = ctr; f.in = in; f.out = out; f.nblocks = nblocks;
#if defined(_WIN32)
    f.win = 1;
    ((void (*)(void *))(void *)cs_aes_ni_ctr_code)(&f);
#else
    f.win = 0;
    ((void (*)(long, long, long, void *))(void *)cs_aes_ni_ctr_code)(0, 0, 0, &f);
#endif
    return 1;
}
#else
int cs_aes_ni_have(long feat) {
    (void)feat;
    return 0;
}
int cs_aes_ni_ecb(long feat, const void *key, int nr, const unsigned char *in, unsigned char *out, long nblocks) {
    (void)feat; (void)key; (void)nr; (void)in; (void)out; (void)nblocks;
    return 0;
}
int cs_aes_ni_dec(long feat, const void *key, int nr, const unsigned char *in, unsigned char *out, long nblocks) {
    (void)feat; (void)key; (void)nr; (void)in; (void)out; (void)nblocks;
    return 0;
}
int cs_aes_ni_ctr(long feat, const void *key, int nr, unsigned char *ctr, const unsigned char *in, unsigned char *out, long nblocks) {
    (void)feat; (void)key; (void)nr; (void)ctr; (void)in; (void)out; (void)nblocks;
    return 0;
}
#endif
