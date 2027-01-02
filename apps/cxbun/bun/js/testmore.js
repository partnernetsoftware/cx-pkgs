// bun:test: what few runs need. The random numbers of --randomize (xoshiro256++ seeded by splitmix64, as Bun's DefaultPrng).
const T = N.T;
const M = (1n << 64n) - 1n;
const rotl = (x, k) => ((x << k) | (x >> (64n - k))) & M;
const prng = seed => {
  let z = BigInt(seed) & M;
  const mix = () => { z = (z + 0x9e3779b97f4a7c15n) & M; let r = z; r = ((r ^ (r >> 30n)) * 0xbf58476d1ce4e5b9n) & M; r = ((r ^ (r >> 27n)) * 0x94d049bb133111ebn) & M; return r ^ (r >> 31n); };
  const s = [mix(), mix(), mix(), mix()];
  const next = () => {
    const r = (rotl((s[0] + s[3]) & M, 23n) + s[0]) & M, t = (s[1] << 17n) & M;
    s[2] ^= s[0]; s[3] ^= s[1]; s[1] ^= s[2]; s[0] ^= s[3]; s[2] ^= t; s[3] = rotl(s[3], 45n);
    return r;
  };
  // a number below n, without bias (Lemire)
  const below = n => {
    const b = BigInt(n);
    let m = next() * b, l = m & M;
    if (l < b) { const t = ((M + 1n) - b) % b; while (l < t) { m = next() * b; l = m & M; } }
    return Number(m >> 64n);
  };
  return { next, below };
};
return { prng };
