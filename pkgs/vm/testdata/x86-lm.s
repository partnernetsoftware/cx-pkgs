# long-mode system test for vm.x86 (pkgs/vm/check-x86.cx embeds the assembled bytes as cx_lm[]).
# Assemble: as -o lm.o x86-lm.s && ld -Ttext=0x100000 --oformat binary -o lm.bin lm.o
# Loaded at 0x100000, runs with paging on (identity 0-4MiB, user alias at 0x400000), IDT at 0x5000,
# GDT from the image, TSS at 0x7000. Results at 0x8000.
.intel_syntax noprefix
.code64
.set RES, 0x8000
start:
    lgdt [rip + gdtr]
    lidt [rip + idtr]
    mov ax, 0x28
    ltr ax
    # IDT entries: #PF (14) -> pf_handler, int 0x80 -> soft_handler (DPL 3), #UD (6) -> ud_handler, #DE (0) -> de_handler
    lea rdi, [rip + pf_handler]
    mov esi, 14
    mov edx, 0
    call set_gate
    lea rdi, [rip + soft_handler]
    mov esi, 0x80
    mov edx, 3
    call set_gate
    lea rdi, [rip + ud_handler]
    mov esi, 6
    mov edx, 0
    call set_gate
    lea rdi, [rip + de_handler]
    mov esi, 0
    mov edx, 0
    call set_gate
    # 1: page fault on 0x300000 (not mapped); handler maps it and returns; the store completes
    mov qword ptr [RES + 0], 0
    mov rax, 0x1122334455667788
    mov [0x300010], rax
    mov rbx, [0x300010]
    mov [RES + 8], rbx              # expect 0x1122334455667788
    # 2: int 0x80 from ring 0 adds 1 to rax
    mov rax, 41
    int 0x80
    mov [RES + 16], rax             # expect 42
    # 3: ud2 -> #UD handler skips 2 bytes and sets r15 = 0x55
    xor r15, r15
    ud2
    mov [RES + 24], r15             # expect 0x55
    # 4: divide by zero -> #DE handler sets rcx = 1 and returns to after the div (3 bytes)
    xor ecx, ecx
    mov eax, 5
    xor edx, edx
    div ecx
    mov [RES + 32], rcx             # expect 0 + handler marker in r14
    mov [RES + 40], r14             # expect 0xde
    # 5: syscall setup: STAR, LSTAR, SFMASK, EFER.SCE; then iretq to ring 3 at user_code
    mov ecx, 0xc0000080
    rdmsr
    or eax, 1
    wrmsr
    mov ecx, 0xc0000081
    xor eax, eax
    mov edx, 0x00100008             # SYSRET base 0x10 (user CS 0x23, SS 0x1b), SYSCALL CS 0x08
    wrmsr
    mov ecx, 0xc0000082
    lea rax, [rip + syscall_entry]
    mov rdx, rax
    shr rdx, 32
    wrmsr
    mov ecx, 0xc0000084
    mov eax, 0x200                  # clear IF on syscall
    xor edx, edx
    wrmsr
    mov [RES + 48], rsp             # kernel stack for syscall
    # iretq frame: SS, RSP, RFLAGS, CS, RIP
    push 0x1b                       # user data (0x18 | 3)
    push 0x4f0000                   # user stack top (physical 0xf0000)
    push 0x202
    push 0x23                       # user code64 (0x20 | 3)
    lea rax, [rip + user_code]
    add rax, 0x400000               # the low 2 MiB are mapped user-accessible again at 0x400000
    push rax
    iretq
after_user:
    mov [RES + 56], rax             # expect 0x777 (set in user code, passed through syscall)
    mov rax, cr2
    mov [RES + 64], rax             # expect 0x300010
    # 6: rep movsb / stosq
    lea rdi, [RES + 0x100]
    mov rax, 0x0101010101010101
    mov ecx, 4
    rep stosq
    lea rsi, [RES + 0x100]
    lea rdi, [RES + 0x200]
    mov ecx, 32
    rep movsb
    mov rax, [RES + 0x218]
    mov [RES + 72], rax             # expect 0x0101010101010101
    # 7: cpuid leaf 0 vendor
    xor eax, eax
    cpuid
    mov [RES + 80], ebx             # expect "Genu"
    # 8: xchg/cmpxchg/xadd on memory, bsf, bswap
    mov qword ptr [RES + 88], 5
    mov rax, 5
    mov rbx, 9
    lock cmpxchg [RES + 88], rbx    # memory becomes 9
    mov rcx, 3
    lock xadd [RES + 88], rcx       # memory 12, rcx 9
    mov [RES + 96], rcx             # expect 9
    mov qword ptr [RES + 0], 0x600d
    hlt

set_gate:                           # rdi = handler, esi = vector, edx = dpl
    mov rax, rsi
    shl rax, 4
    add rax, 0x5000
    mov word ptr [rax], di
    mov word ptr [rax + 2], 0x08
    mov ecx, edx
    shl ecx, 13
    or ecx, 0x8e00
    mov word ptr [rax + 4], cx
    mov rcx, rdi
    shr rcx, 16
    mov word ptr [rax + 6], cx
    mov rcx, rdi
    shr rcx, 32
    mov dword ptr [rax + 8], ecx
    mov dword ptr [rax + 12], 0
    ret

pf_handler:
    # map the faulting 2 MiB region: PD[1] = 0x200000 | 0x83 covers 0x200000-0x3fffff
    push rax
    mov rax, 0x200083
    mov [0x3000 + 8], rax
    mov rax, cr3
    mov cr3, rax
    pop rax
    add rsp, 8                      # error code
    iretq

soft_handler:
    inc rax
    iretq

ud_handler:
    mov r15, 0x55
    add qword ptr [rsp], 2
    iretq

de_handler:
    mov r14, 0xde
    add qword ptr [rsp], 2          # div ecx is 2 bytes
    iretq

user_code:
    mov rax, 0x776
    int 0x80                        # ring 3 -> ring 0 through the DPL 3 gate, stack from TSS.RSP0
    syscall
    jmp user_code

syscall_entry:
    # back in ring 0 with user RSP: switch to the kernel stack saved above, drop the iret frame
    mov rsp, [RES + 48]
    lea rbx, [rip + after_user]
    jmp rbx

.align 8
gdt:
    .quad 0
    .quad 0x00af9b000000ffff        # 0x08 kernel code64
    .quad 0x00cf93000000ffff        # 0x10 kernel data
    .quad 0x00cff3000000ffff        # 0x18 user data
    .quad 0x00affb000000ffff        # 0x20 user code64
tss_desc:
    .quad 0x0000890070000067        # 0x28 TSS at 0x7000, available
    .quad 0
gdtr:
    .word 0x37
    .quad gdt
idtr:
    .word 0x0fff
    .quad 0x5000
