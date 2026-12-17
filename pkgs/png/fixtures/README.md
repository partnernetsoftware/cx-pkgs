# pkgs/png/fixtures

Test vectors for `check-png.cx`, in the PngSuite naming style (`bas`ic, `s`izes, `f`ilters,
`t`ransparency, `z`lib levels, `w`indow bits, `o`dd IDAT splits, `c`hunks, `x` = broken). They come
from an independent reference, never from `png.png`: `pngref` below, a small PNG writer over
Python's zlib (CPython 3 standard library), which computes the expected RGBA8 and RGBA16 pixels
from the source samples, not by decoding. The reference is a test tool only: it is kept here as
text, it does not enter cx-pkgs code, and CI never runs it (CI reads the files it wrote).

`expected.tsv`: `name OK w h crc8 crc16` (CRC-32 of the RGBA8 bytes and of the RGBA16 samples as
big-endian bytes, rows top to bottom) or `name ERROR` (`EINVAL`, `EIO`, `E2BIG`).

To regenerate: save the program as `pngref.py` outside the repository, run
`python3 -I pngref.py OUTDIR`, copy `OUTDIR/*` here. Output is deterministic (fixed LCG seed;
zlib 1.3 level 6 unless a fixture names another).

```python
#!/usr/bin/env python3
# pngref: writes the pkgs/png fixtures and their expected pixels. Independent of pkgs/png: its own
# PNG writer over Python's zlib, expected RGBA computed from the source samples (never by decoding).
# Usage: python3 -I pngref.py OUTDIR
import os, struct, sys, zlib

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
CH = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}
A7 = [(0, 0, 8, 8), (4, 0, 8, 8), (0, 4, 4, 8), (2, 0, 4, 4), (0, 2, 2, 4), (1, 0, 2, 2), (0, 1, 1, 2)]
expected = []   # name w h crc8 crc16 | name ERR code
seed = [12345]


def rnd():
    seed[0] = (seed[0] * 1103515245 + 12345) & 0x7fffffff
    return seed[0] >> 8


def chunk(ty, data):
    c = zlib.crc32(ty + data) & 0xffffffff
    return struct.pack('>I', len(data)) + ty + data + struct.pack('>I', c)


def pack_row(samples, depth):
    if depth == 8:
        return bytes(samples)
    if depth == 16:
        return b''.join(struct.pack('>H', v) for v in samples)
    out, acc, nb = bytearray(), 0, 0
    for v in samples:
        acc = (acc << depth) | v
        nb += depth
        if nb == 8:
            out.append(acc); acc = 0; nb = 0
    if nb:
        out.append(acc << (8 - nb))
    return bytes(out)


def paeth(a, b, c):
    p = a + b - c
    pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
    if pa <= pb and pa <= pc:
        return a
    return b if pb <= pc else c


def filt(ft, row, prev, bpp):
    out = bytearray(len(row))
    for i in range(len(row)):
        a = row[i - bpp] if i >= bpp else 0
        b = prev[i] if prev is not None else 0
        c = prev[i - bpp] if prev is not None and i >= bpp else 0
        p = [0, a, b, (a + b) >> 1, paeth(a, b, c)][ft]
        out[i] = (row[i] - p) & 255
    return bytes(out)


def raw_stream(px, w, h, ct, d, ilace, ftsel):
    """px[y][x] = tuple of samples. ftsel(rowindex) -> filter type."""
    bpp = max(1, CH[ct] * d // 8)
    passes = A7 if ilace else [(0, 0, 1, 1)]
    out, k = bytearray(), 0
    for (x0, y0, dx, dy) in passes:
        xs = list(range(x0, w, dx)); ys = list(range(y0, h, dy))
        if not xs or not ys:
            continue
        prev = None
        for y in ys:
            row = pack_row([s for x in xs for s in px[y][x]], d)
            ft = ftsel(k); k += 1
            out.append(ft); out += filt(ft, row, prev, bpp)
            prev = row
    return bytes(out)


def w16(v, d):
    return v * (65535 // ((1 << d) - 1)) if d < 16 else v


def expect_rgba(px, w, h, ct, d, pal, trns):
    """returns (rgba8 bytes, rgba16 big-endian bytes)"""
    o8, o16 = bytearray(), bytearray()
    for y in range(h):
        for x in range(w):
            s = px[y][x]
            if ct == 3:
                r, g, b = pal[s[0]]
                a = trns[s[0]] if trns is not None and s[0] < len(trns) else 255
                q = (r * 257, g * 257, b * 257, a * 257)
            else:
                if ct == 0:
                    v = w16(s[0], d); q = [v, v, v, 65535]
                    if trns is not None and s[0] == trns[0]: q[3] = 0
                elif ct == 2:
                    q = [w16(s[0], d), w16(s[1], d), w16(s[2], d), 65535]
                    if trns is not None and tuple(s) == tuple(trns): q[3] = 0
                elif ct == 4:
                    v = w16(s[0], d); q = [v, v, v, w16(s[1], d)]
                else:
                    q = [w16(c, d) for c in s]
            for v in q:
                o8.append(v >> 8); o16 += struct.pack('>H', v)
    return bytes(o8), bytes(o16)


def image(w, h, ct, d, npal=None):
    mx = (1 << d) - 1
    if ct == 3:
        mx = (npal or (1 << d)) - 1
    px = []
    for y in range(h):
        row = []
        for x in range(w):
            t = []
            for c in range(CH[ct]):
                # smooth gradient (filters help) plus some noise
                g = ((x * (c + 1) * 7 + y * (3 - c % 3) * 5) * (mx + 1)) // (max(w, h) * 9 + 1)
                v = (g + (rnd() % 3 if mx > 3 else 0)) % (mx + 1)
                t.append(min(v, mx))
            row.append(tuple(t))
        px.append(row)
    return px


def palette(n):
    return [((i * 53) & 255, (i * 101 + 17) & 255, (255 - i * 29) & 255) for i in range(n)]


def build(w, h, ct, d, ilace=0, px=None, pal=None, trns=None, ftsel=lambda k: (k * 3) % 5,
          level=6, wbits=15, idat_split=None, extra=(), zero_idat=False, suggested_pal=False):
    if px is None:
        px = image(w, h, ct, d, len(pal) if pal else None)
    raw = raw_stream(px, w, h, ct, d, ilace, ftsel)
    co = zlib.compressobj(level, zlib.DEFLATED, wbits)
    z = co.compress(raw) + co.flush()
    out = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, d, ct, 0, 0, ilace))
    for ty, data in extra:
        if ty != b'@after':
            out += chunk(ty, data)
    if pal is not None:
        out += chunk(b'PLTE', b''.join(bytes(p) for p in pal))
    if trns is not None:
        if ct == 3:
            out += chunk(b'tRNS', bytes(trns))
        else:
            out += chunk(b'tRNS', b''.join(struct.pack('>H', v) for v in trns))
    parts = [z] if not idat_split else [z[i:i + idat_split] for i in range(0, len(z), idat_split)]
    for i, p in enumerate(parts):
        out += chunk(b'IDAT', p)
        if zero_idat and i == 0:
            out += chunk(b'IDAT', b'')
    for ty, data in extra:
        if ty == b'@after':
            out += chunk(data[:4], data[4:])
    out += chunk(b'IEND', b'')
    e8, e16 = expect_rgba(px, w, h, ct, d, pal, trns)
    return out, e8, e16


def save(name, built):
    data, e8, e16 = built
    with open(os.path.join(OUT, name + '.png'), 'wb') as f:
        f.write(data)
    w, h = struct.unpack('>II', data[16:24])
    expected.append('%s\tOK\t%d\t%d\t%08x\t%08x' % (name, w, h, zlib.crc32(e8), zlib.crc32(e16)))


def bad(name, data, code):
    with open(os.path.join(OUT, name + '.png'), 'wb') as f:
        f.write(data)
    expected.append('%s\t%s' % (name, code))


DEPTHS = {0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16]}
KIND = {0: 'g', 2: 'c', 3: 'p', 4: 'g', 6: 'c'}

# basic formats, non-interlaced and Adam7, 32x32
for il in (0, 1):
    for ct, ds in DEPTHS.items():
        for d in ds:
            pal = palette(1 << d) if ct == 3 else None
            save('bas%s%d%s%02d' % ('ni'[il], ct, KIND[ct], d), build(32, 32, ct, d, il, pal=pal))

# odd sizes 1..10, 15, 31, 33, 40, both interlace modes (sub-byte gray and 4-bit palette, RGBA16)
for il in (0, 1):
    for s in list(range(1, 11)) + [15, 31, 33, 40]:
        save('s%02d%sg01' % (s, 'ni'[il]), build(s, s, 0, 1, il))
        save('s%02d%sp04' % (s, 'ni'[il]), build(s, s, 3, 4, il, pal=palette(13)))
    save('w1h37%sc16' % 'ni'[il], build(1, 37, 6, 16, il))
    save('w37h1%sc16' % 'ni'[il], build(37, 1, 6, 16, il))

# fixed filters and a cycle, several formats
for ft in range(5):
    for ct, d in ((0, 8), (2, 8), (6, 16), (0, 2), (4, 8)):
        save('f%02dn%d%02d' % (ft, ct, d), build(33, 17, ct, d, 0, ftsel=lambda k, ft=ft: ft))
save('f99i6c16', build(29, 31, 6, 16, 1, ftsel=lambda k: (k * 7 + 1) % 5))

# transparency
save('tbbn0g04', build(32, 32, 0, 4, trns=[5]))
save('tbbn0g16', build(32, 32, 0, 16, px=[[((x * 2111 + y * 977) % 4 * 1000,) for x in range(32)] for y in range(32)], trns=[1000]))
save('tbrn2c08', build(32, 32, 2, 8, px=[[((x * 8) % 256, (y * 8) % 256, 64 if (x + y) % 3 else 128) for x in range(32)] for y in range(32)], trns=[0, 8, 64]))
save('tbrn2c16', build(16, 16, 2, 16, px=[[(x * 4096, y * 4096, 777) for x in range(16)] for y in range(16)], trns=[4096, 4096, 777]))
save('tbbn3p08', build(32, 32, 3, 8, pal=palette(200), trns=[(i * 37) & 255 for i in range(120)]))
save('tm3n3p02', build(32, 32, 3, 2, pal=palette(4), trns=[0, 85, 170, 255]))
save('tp1n3p08', build(32, 32, 3, 8, pal=palette(256), trns=[0]))
save('tbin3p04', build(19, 23, 3, 4, 1, pal=palette(16), trns=[0, 128]))

# compression levels, window sizes, IDAT splits, ancillary and unknown chunks, suggested palette
for lv in (0, 1, 9):
    save('z%02dn2c08' % lv, build(32, 32, 2, 8, level=lv))
for wb in (9, 12):
    save('w%02dn6c08' % wb, build(40, 40, 6, 8, wbits=wb))
for sp in (1, 2, 7):
    save('oi%dn6c16' % sp, build(12 * sp, 12, 6, 16, idat_split=sp))
save('oi1i0g01', build(31, 29, 0, 1, 1, idat_split=1))
save('oz0n0g08', build(16, 16, 0, 8, idat_split=50, zero_idat=True))
save('ccwn2c08', build(32, 32, 2, 8, extra=[(b'gAMA', struct.pack('>I', 45455)), (b'tEXt', b'Title\x00png fixture'),
                                            (b'prVt', b'private ancillary'), (b'@after', b'tIMEabcdefg')]))
save('cs8n2c08', build(32, 32, 2, 8, pal=palette(16)))   # suggested palette on truecolor: ignored
save('cs8n6c08', build(32, 32, 6, 8, pal=palette(256)))
save('big256c08', build(256, 200, 6, 8, 0))
save('big255i0g16', build(255, 130, 0, 16, 1))

# corrupt files: every error the decoder names
good, _, _ = build(16, 16, 2, 8)
def rebuild(chunks):
    return b'\x89PNG\r\n\x1a\n' + b''.join(chunk(t, d) for t, d in chunks)
def ihdr(w, h, d, ct, cm=0, fm=0, il=0):
    return (b'IHDR', struct.pack('>IIBBBBB', w, h, d, ct, cm, fm, il))
def zdata(raw, **kw):
    return zlib.compress(raw, 6)
raw16 = raw_stream(image(16, 16, 2, 8), 16, 16, 2, 8, 0, lambda k: 0)
Z = zlib.compress(raw16)

bad('xs1n0g01', b'\x89PNG\r\n\x1b\n' + good[8:], 'EINVAL')                          # signature
bad('xs2n0g01', good[:7], 'EIO')                                                     # short signature
bad('xcrn0g04', good[:29] + bytes([good[29] ^ 1]) + good[30:], 'EINVAL')             # IHDR CRC
bad('xhdn0g08', rebuild([(b'IDAT', Z), (b'IEND', b'')]), 'EINVAL')                   # no IHDR first
bad('xc1n0g08', rebuild([ihdr(16, 16, 8, 1), (b'IDAT', Z), (b'IEND', b'')]), 'EINVAL')   # color type 1
bad('xc9n2c08', rebuild([ihdr(16, 16, 8, 9), (b'IDAT', Z), (b'IEND', b'')]), 'EINVAL')
bad('xd0n2c08', rebuild([ihdr(16, 16, 4, 2), (b'IDAT', Z), (b'IEND', b'')]), 'EINVAL')   # depth 4 RGB
bad('xd3n2c08', rebuild([ihdr(16, 16, 3, 0), (b'IDAT', Z), (b'IEND', b'')]), 'EINVAL')
bad('xd9n2c08', rebuild([ihdr(16, 16, 16, 3), (b'IDAT', Z), (b'IEND', b'')]), 'EINVAL')
bad('xcmn2c08', rebuild([ihdr(16, 16, 8, 2, cm=1), (b'IDAT', Z), (b'IEND', b'')]), 'EINVAL')
bad('xfmn2c08', rebuild([ihdr(16, 16, 8, 2, fm=1), (b'IDAT', Z), (b'IEND', b'')]), 'EINVAL')
bad('xiln2c08', rebuild([ihdr(16, 16, 8, 2, il=2), (b'IDAT', Z), (b'IEND', b'')]), 'EINVAL')
bad('xw0n2c08', rebuild([ihdr(0, 16, 8, 2), (b'IDAT', Z), (b'IEND', b'')]), 'EINVAL')
bad('xh0n2c08', rebuild([ihdr(16, 0, 8, 2), (b'IDAT', Z), (b'IEND', b'')]), 'EINVAL')
bad('xwbn2c08', rebuild([ihdr(0x80000000, 1, 8, 2), (b'IDAT', Z), (b'IEND', b'')]), 'EINVAL')
bad('xbign2c08', rebuild([ihdr(0x7fffffff, 0x7fffffff, 8, 2), (b'IDAT', Z), (b'IEND', b'')]), 'E2BIG')
bad('xftn2c08', rebuild([ihdr(16, 16, 8, 2), (b'IDAT', zlib.compress(b'\x05' + raw16[1:])), (b'IEND', b'')]), 'EINVAL')
bad('xtrn2c08', good[:-30], 'EIO')                                                   # truncated in IDAT
bad('xenn2c08', good[:-12], 'EIO')                                                   # no IEND
bad('xlsn2c08', rebuild([ihdr(16, 16, 8, 2), (b'IDAT', zlib.compress(raw16[:-49])), (b'IEND', b'')]), 'EIO')   # too little data
bad('xlbn2c08', rebuild([ihdr(16, 16, 8, 2), (b'IDAT', zlib.compress(raw16 + b'\x00' * 49)), (b'IEND', b'')]), 'EINVAL')  # too much
bad('xadn2c08', rebuild([ihdr(16, 16, 8, 2), (b'IDAT', Z[:-1] + bytes([Z[-1] ^ 0x40])), (b'IEND', b'')]), 'EINVAL')   # Adler-32
bad('xzhn2c08', rebuild([ihdr(16, 16, 8, 2), (b'IDAT', bytes([0x79]) + Z[1:]), (b'IEND', b'')]), 'EINVAL')   # zlib CM/FCHECK
bad('xzdn2c08', rebuild([ihdr(16, 16, 8, 2), (b'IDAT', b'\x78\xbb' + b'\x00\x00\x00\x01' + Z[2:]), (b'IEND', b'')]), 'EINVAL')  # FDICT
bad('xdfn2c08', rebuild([ihdr(16, 16, 8, 2), (b'IDAT', b'\x78\x9c\xff\xff\xff\xff'), (b'IEND', b'')]), 'EINVAL')   # bad deflate block
bad('xnpn3p08', rebuild([ihdr(16, 16, 8, 3), (b'IDAT', Z), (b'IEND', b'')]), 'EINVAL')   # no PLTE
rawp = raw_stream([[(min(x + y, 20),) for x in range(16)] for y in range(16)], 16, 16, 3, 8, 0, lambda k: 0)
bad('xpin3p08', rebuild([ihdr(16, 16, 8, 3), (b'PLTE', bytes(range(30))), (b'IDAT', zlib.compress(rawp)), (b'IEND', b'')]), 'EINVAL')   # index past palette
bad('xp3n3p08', rebuild([ihdr(16, 16, 8, 3), (b'PLTE', bytes(31)), (b'IDAT', zlib.compress(rawp)), (b'IEND', b'')]), 'EINVAL')   # PLTE % 3
bad('xp0n0g08', rebuild([ihdr(16, 16, 8, 0), (b'PLTE', bytes(30)), (b'IDAT', Z), (b'IEND', b'')]), 'EINVAL')   # PLTE on gray
bad('xp9n3p01', rebuild([ihdr(16, 16, 1, 3), (b'PLTE', bytes(9)), (b'IDAT', Z), (b'IEND', b'')]), 'EINVAL')   # 3 entries at depth 1
bad('xpan3p08', rebuild([ihdr(16, 16, 8, 3), (b'IDAT', zlib.compress(rawp)), (b'PLTE', bytes(range(255))), (b'IEND', b'')]), 'EINVAL')   # PLTE after IDAT
bad('xtln3p08', rebuild([ihdr(16, 16, 8, 3), (b'PLTE', bytes(range(63))), (b'tRNS', bytes(22)), (b'IDAT', zlib.compress(rawp)), (b'IEND', b'')]), 'EINVAL')   # tRNS longer than PLTE
bad('xt3n0g08', rebuild([ihdr(16, 16, 8, 0), (b'tRNS', bytes(3)), (b'IDAT', Z), (b'IEND', b'')]), 'EINVAL')   # gray tRNS size
bad('xckn2c08', rebuild([ihdr(16, 16, 8, 2), (b'CRIT', b'x'), (b'IDAT', Z), (b'IEND', b'')]), 'EINVAL')   # unknown critical chunk
half = len(Z) // 2
bad('xidn2c08', rebuild([ihdr(16, 16, 8, 2), (b'IDAT', Z[:half]), (b'tEXt', b'a\x00b'), (b'IDAT', Z[half:]), (b'IEND', b'')]), 'EINVAL')   # IDAT not consecutive
bad('xnin2c08', rebuild([ihdr(16, 16, 8, 2), (b'IEND', b'')]), 'EINVAL')   # no IDAT
bad('xlgn2c08', good[:33] + struct.pack('>I', 0x80000000) + good[37:], 'EINVAL')   # chunk length over 2^31-1
bad('xtyn2c08', rebuild([ihdr(16, 16, 8, 2), (b'ID1T', b''), (b'IDAT', Z), (b'IEND', b'')]), 'EINVAL')   # chunk type not letters
bad('xihn2c08', rebuild([ihdr(16, 16, 8, 2), ihdr(16, 16, 8, 2), (b'IDAT', Z), (b'IEND', b'')]), 'EINVAL')   # second IHDR
bad('xi1n2c08', rebuild([(b'IHDR', struct.pack('>IIBBBB', 16, 16, 8, 2, 0, 0)), (b'IDAT', Z), (b'IEND', b'')]), 'EINVAL')   # IHDR 12 bytes
bad('xemn2c08', b'', 'EIO')

with open(os.path.join(OUT, 'expected.tsv'), 'w') as f:
    f.write('# name\tOK w h crc32(RGBA8) crc32(RGBA16 big-endian) | name\terror\n')
    f.write('\n'.join(expected) + '\n')
print(len(expected), 'fixtures')
```
