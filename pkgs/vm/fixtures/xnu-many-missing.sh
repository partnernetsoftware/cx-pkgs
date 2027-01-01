#!/bin/sh
i=0
while [ "$i" -lt 140 ]; do
    printf '#pragma cx import "libSystem" miss_%03d\nint miss_%03d(void);\n' "$i" "$i"
    i=$((i + 1))
done
printf 'int main(int argc, char **argv) { switch(argc) {\n'
i=0
while [ "$i" -lt 140 ]; do
    printf 'case %d: return miss_%03d();\n' "$((i + 1))" "$i"
    i=$((i + 1))
done
printf '} return 1; }\n'
