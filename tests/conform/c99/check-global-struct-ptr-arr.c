struct vt { const char *name; int id; };
static const struct vt *bbt_reg[16];
int reg_vt(const struct vt *vt) {
    for (int i = 0; i < 16; i++) {
        if (!bbt_reg[i]) {
            bbt_reg[i] = vt;
            return i;
        }
    }
    return -1;
}
int main(void) {
    struct vt v; v.name = "a"; v.id = 7;
    if (reg_vt(&v) != 0) return 1;
    if (bbt_reg[0]->id != 7) return 2;
    return 0;
}
