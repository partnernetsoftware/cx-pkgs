# real-mode interrupt test for vm.x86 + vm.pcdev (check-x86.cx embeds the bytes as cx_rm[]).
# Assemble: as -o rm.o x86-rm.s && ld -Ttext=0x7c00 --oformat binary -o rm.bin rm.o
# Programs the 8259 pair and PIT channel 0 (mode 2, 1 ms), takes 3 timer interrupts through
# the IVT while halted, then writes 0x600d at 0x602 and stops with HLT and IF clear.
.code16
start:
    cli
    xor %ax, %ax
    mov %ax, %ds
    mov %ax, %ss
    mov $0x7000, %sp
    movw $handler, 0x20         # IVT[8] (IRQ 0 at vector 8)
    movw $0, 0x22
    movw $0, 0x600
    movb $0x11, %al
    outb %al, $0x20
    movb $0x08, %al
    outb %al, $0x21
    movb $0x04, %al
    outb %al, $0x21
    movb $0x01, %al
    outb %al, $0x21
    movb $0xfe, %al               # only IRQ 0
    outb %al, $0x21
    movb $0x34, %al               # channel 0, lsb+msb, mode 2
    outb %al, $0x43
    movb $0xa9, %al               # 1193 = 0x04a9: 1 ms
    outb %al, $0x40
    movb $0x04, %al
    outb %al, $0x40
    sti
wait:
    hlt
    cmpw $3, 0x600
    jb wait
    cli
    movw $0x600d, 0x602
    hlt
handler:
    incw 0x600
    push %ax
    movb $0x20, %al
    outb %al, $0x20
    pop %ax
    iret
