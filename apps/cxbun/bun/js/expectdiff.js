// bun:test: the diff a failed matcher prints, after src/runtime/test_runner/diff_format.rs and diff/printDiff.rs of Bun.
// Loaded by js/expect.js when a matcher fails with one. Gives {values(received, expected, not), print(not, received
// text, expected text), format(value)}. The lines are compared as Bun does (a line with its newline is one token); the
// choice between two diffs of the same length, and the characters that are highlighted inside a changed line when
// colours are on, come from a simpler search than the one of Bun's text_diff.
const T = N.T;
const RED = "\x1b[31m", GREEN = "\x1b[32m", YELLOW = "\x1b[33m", DIM = "\x1b[2m", RESET = "\x1b[0m", INVERT = "\x1b[7m", BRIGHT_WHITE = "\x1b[97m";
const INSERTED = { prefix: "+ ", prefixColor: RED, textColor: RED }, REMOVED = { prefix: "- ", prefixColor: GREEN, textColor: GREEN };
const INSERTED_SPACE = { ...INSERTED, textColor: RED + INVERT }, REMOVED_SPACE = { ...REMOVED, textColor: GREEN + INVERT };
const EQUAL = { prefix: "  ", prefixColor: "", textColor: DIM };
const ONE_INSERTED = { ...INSERTED, prefix: "Received: ", prefixColor: "" }, ONE_REMOVED = { ...REMOVED, prefix: "Expected: ", prefixColor: "" };
const ascii = s => !/[^\x00-\x7f]/.test(s);
// lengths are counted in the bytes of UTF-8, as upstream has them
const bytes = s => ascii(s) ? s.length : G.Buffer.byteLength(s);
const maxLine = s => { let m = 0; for (const l of s.split("\n")) { const n = bytes(l); if (n > m) m = n; } return m; };

// ---- which lines changed: [{a0, a1, b0, b1}] over the lines of a and b
// The longest common subsequence of two lists of numbers: marks what is not part of it.
const TABLE = 250000;
const search = (a, b, ca, cb) => {
  // The shortest script of removals and insertions (Myers), when it has no more than `limit` of them: false otherwise.
  const myers = (alo, ahi, blo, bhi, limit) => {
    const n = ahi - alo, m = bhi - blo, max = Math.min(limit, n + m), off = max + 1, v = new Int32Array(2 * max + 3), trace = [];
    for (let d = 0; d <= max; d++) {
      trace.push(v.slice(off - d - 1, off + d + 2));
      for (let k = -d; k <= d; k += 2) {
        let x = k === -d || k !== d && v[off + k - 1] < v[off + k + 1] ? v[off + k + 1] : v[off + k - 1] + 1, y = x - k;
        while (x < n && y < m && a[alo + x] === b[blo + y]) { x++; y++; }
        v[off + k] = x;
        if (x >= n && y >= m) {
          // back along the path
          for (let e = d; e > 0; e--) {
            const was = trace[e], at = i => was[i + e + 1], q = x - y;    // was: v from -e-1 to e+1 before round e
            const pk = q === -e || q !== e && at(q - 1) < at(q + 1) ? q + 1 : q - 1, px = at(pk), py = px - pk;
            while (x > px && y > py) { x--; y--; }
            if (x === px) cb[blo + --y] = true; else ca[alo + --x] = true;
          }
          return true;
        }
      }
    }
    return false;
  };
  // the part of a from alo to ahi against the part of b from blo to bhi
  const solve = (alo, ahi, blo, bhi) => {
    while (alo < ahi && blo < bhi && a[alo] === b[blo]) { alo++; blo++; }
    while (alo < ahi && blo < bhi && a[ahi - 1] === b[bhi - 1]) { ahi--; bhi--; }
    const n = ahi - alo, m = bhi - blo;
    if (n === 0 || m === 0) { for (let i = alo; i < ahi; i++) ca[i] = true; for (let j = blo; j < bhi; j++) cb[j] = true; return; }
    if (n * m > TABLE && myers(alo, ahi, blo, bhi, 256)) return;
    if (n * m <= TABLE) {
      // the table of lengths, from the end
      const w = m + 1, t = new Uint16Array((n + 1) * w);
      for (let i = n - 1; i >= 0; i--) {
        const x = a[alo + i], row = i * w, next = row + w;
        for (let j = m - 1; j >= 0; j--) { if (x === b[blo + j]) t[row + j] = t[next + j + 1] + 1; else { const p = t[next + j], q = t[row + j + 1]; t[row + j] = p >= q ? p : q; } }
      }
      let i = 0, j = 0;
      while (i < n && j < m) {
        if (a[alo + i] === b[blo + j]) { i++; j++; }
        else if (t[(i + 1) * w + j] >= t[i * w + j + 1]) ca[alo + i++] = true;
        else cb[blo + j++] = true;
      }
      while (i < n) ca[alo + i++] = true;
      while (j < m) cb[blo + j++] = true;
      return;
    }
    // too large for the table: the lines that each side has once are matched first, in the longest row that keeps
    // their order, and what lies between two of them is searched on its own
    const seen = new Map();
    for (let i = alo; i < ahi; i++) { const e = seen.get(a[i]); if (e) e[0]++; else seen.set(a[i], [1, i, 0, 0]); }
    for (let j = blo; j < bhi; j++) { const e = seen.get(b[j]); if (e) { e[2]++; e[3] = j; } }
    const pairs = [];
    for (let i = alo; i < ahi; i++) { const e = seen.get(a[i]); if (e[0] === 1 && e[2] === 1) pairs.push(e); }
    const tops = [], back = new Array(pairs.length);
    for (let k = 0; k < pairs.length; k++) {
      const at = pairs[k][3];
      let lo = 0, hi = tops.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (pairs[tops[mid]][3] < at) lo = mid + 1; else hi = mid; }
      back[k] = lo > 0 ? tops[lo - 1] : -1;
      tops[lo] = k;
    }
    const anchors = [];
    for (let k = tops.length ? tops[tops.length - 1] : -1; k >= 0; k = back[k]) anchors.push(pairs[k]);
    if (anchors.length) {
      let pa = alo, pb = blo;
      for (let k = anchors.length - 1; k >= 0; k--) { const e = anchors[k]; solve(pa, e[1], pb, e[3]); pa = e[1] + 1; pb = e[3] + 1; }
      solve(pa, ahi, pb, bhi);
      return;
    }
    if (myers(alo, ahi, blo, bhi, 4000)) return;
    // nothing to hold on to: each line of a takes the next line of b that is the same and not far
    let j = blo;
    const where = new Map();
    for (let k = bhi - 1; k >= blo; k--) { let l = where.get(b[k]); if (!l) where.set(b[k], l = []); l.push(k); }
    const taken = new Uint8Array(m);
    for (let i = alo; i < ahi; i++) {
      const l = where.get(a[i]);
      while (l && l.length && l[l.length - 1] < j) l.pop();
      if (l && l.length && l[l.length - 1] - j < 64) { j = l.pop(); taken[j++ - blo] = 1; } else ca[i] = true;
    }
    for (let k = 0; k < m; k++) if (!taken[k]) cb[blo + k] = true;
  };
  solve(0, a.length, 0, b.length);
};
// An insertion or a removal that repeats the whole equal run before it or after it moves over that run, and joins the
// change on the other side of it (slide_edits of Bun's text_diff).
const slide = (hunks, a, b, chars) => {
  const same = (seq, x, y, n) => { for (let k = 0; k < n; k++) if (seq[x + k] !== seq[y + k]) return false; return true; };
  const slideAll = () => {
    let moved = false;
    for (let at = 0; at < hunks.length; at++) {
      const h = hunks[at];
      if ((h.a1 === h.a0) === (h.b1 === h.b0)) continue;
      const before = h.a0 - (at > 0 ? hunks[at - 1].a1 : 0), after = (at + 1 < hunks.length ? hunks[at + 1].a0 : a.length) - h.a1;
      if (before === 0 || after === 0) continue;
      const removed = h.a1 > h.a0, seq = removed ? a : b, lo = removed ? h.a0 : h.b0, hi = removed ? h.a1 : h.b1, n = hi - lo;
      let by;
      if (n >= before && same(seq, hi - before, lo - before, before)) by = -before;
      else if (n >= after && same(seq, lo, hi, after)) by = after;
      else continue;
      h.a0 += by; h.a1 += by; h.b0 += by; h.b1 += by;
      moved = true;
    }
    return moved;
  };
  const join = () => {
    let w = 0;
    for (const h of hunks) {
      // between characters, what a change starts and ends with on both sides is not part of it
      if (chars && h.a1 > h.a0 && h.b1 > h.b0) {
        while (h.a0 < h.a1 && h.b0 < h.b1 && a[h.a0] === b[h.b0]) { h.a0++; h.b0++; }
        while (h.a0 < h.a1 && h.b0 < h.b1 && a[h.a1 - 1] === b[h.b1 - 1]) { h.a1--; h.b1--; }
      }
      if (h.a1 === h.a0 && h.b1 === h.b0) continue;
      if (w > 0 && hunks[w - 1].a1 === h.a0 && hunks[w - 1].b1 === h.b0) { hunks[w - 1].a1 = h.a1; hunks[w - 1].b1 = h.b1; } else hunks[w++] = h;
    }
    hunks.length = w;
  };
  if (chars) join();
  for (let pass = 0; pass < 64 && slideAll(); pass++) join();
  return hunks;
};
const hunksOf = (a, b, chars) => {
  const n = a.length, m = b.length;
  let head = 0;
  while (head < n && head < m && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < n - head && tail < m - head && a[n - 1 - tail] === b[m - 1 - tail]) tail++;
  const na = n - tail - head, nb = m - tail - head;
  let ca, cb;    // which lines between the head and the tail changed
  if (na + nb > 20000) { ca = []; cb = []; if (na && nb) search(a.slice(head, n - tail), b.slice(head, m - tail), ca, cb); else { for (let i = 0; i < na; i++) ca[i] = true; for (let j = 0; j < nb; j++) cb[j] = true; } }
  else {
    // the lines as numbers
    const ids = new Map(), id = s => { let i = ids.get(s); if (i === undefined) ids.set(s, i = ids.size); return i; };
    const ta = [], tb = [];
    for (let i = head; i < n - tail; i++) ta.push(id(a[i]));
    for (let i = head; i < m - tail; i++) tb.push(id(b[i]));
    // a line the other side does not have has changed, and is not searched
    const inA = new Uint8Array(ids.size), inB = new Uint8Array(ids.size);
    for (const t of ta) inA[t] = 1;
    for (const t of tb) inB[t] = 1;
    ca = ta.map(t => !inB[t]); cb = tb.map(t => !inA[t]);
    const ra = [], rb = [], ia = [], ib = [];
    ta.forEach((t, i) => { if (!ca[i]) { ra.push(t); ia.push(i); } });
    tb.forEach((t, i) => { if (!cb[i]) { rb.push(t); ib.push(i); } });
    if (ra.length) { const xa = [], xb = []; search(ra, rb, xa, xb); ia.forEach((i, k) => { if (xa[k]) ca[i] = true; }); ib.forEach((i, k) => { if (xb[k]) cb[i] = true; }); }
  }
  const hunks = [];
  let i = 0, j = 0;
  while (i < na || j < nb) {
    if (i < na && j < nb && !ca[i] && !cb[j]) { i++; j++; continue; }
    const a0 = i, b0 = j;
    while (i < na && ca[i]) i++;
    while (j < nb && cb[j]) j++;
    hunks.push({ a0: head + a0, a1: head + i, b0: head + b0, b1: head + j });
  }
  return chars ? hunks : slide(hunks, a, b);
};
// The lines of a text. A last line without a newline is not the same line as one with it: it gets a mark at its end,
// and the list says so with `open`.
const OPEN = "\0";
const linesOf = s => { const out = s.split("\n"), n = out.length - 1; if (out[n] === "") { out.pop(); out.open = false; } else { out[n] += OPEN; out.open = true; } return out; };

// ---- the characters that changed inside a pair of texts: [{a0, a1, b0, b1}] over their characters
// a and b are texts as bytes of UTF-8, one character of the string a byte (CharDiff::diff of Bun's text_diff: the
// search, then the cleanups of diff-match-patch).
const cont = (s, i) => i < s.length && (s.charCodeAt(i) & 0xc0) === 0x80;
// no edge of a change inside a character: it grows over the bytes both sides share
const align = (hunks, a) => {
  let w = 0, r = 0;
  while (r < hunks.length) {
    const h = hunks[r++], floor = w === 0 ? 0 : hunks[w - 1].a1;
    while (h.a0 > floor && cont(a, h.a0)) { h.a0--; h.b0--; }
    for (;;) {
      const ceil = r < hunks.length ? hunks[r].a0 : a.length;
      while (h.a1 < ceil && cont(a, h.a1)) { h.a1++; h.b1++; }
      if (r < hunks.length && h.a1 === hunks[r].a0) { h.a1 = hunks[r].a1; h.b1 = hunks[r].b1; r++; continue; }
      break;
    }
    hunks[w++] = h;
  }
  hunks.length = w;
};
// how good a place between two texts is for the edge of a change: 6 (best) to 0
const alnum = c => c >= 48 && c <= 57 || c >= 65 && c <= 90 || c >= 97 && c <= 122;
const space = c => c === 32 || c >= 9 && c <= 13 && c !== 11;
const score = (one, two) => {
  if (one === "" || two === "") return 6;
  const c1 = one.charCodeAt(one.length - 1), c2 = two.charCodeAt(0);
  const n1 = !alnum(c1), n2 = !alnum(c2), w1 = n1 && space(c1), w2 = n2 && space(c2), l1 = w1 && c1 < 32, l2 = w2 && c2 < 32;
  if (l1 && (one.endsWith("\n\n") || one.endsWith("\n\r\n")) || l2 && (two.startsWith("\n\n") || two.startsWith("\r\n\n") || two.startsWith("\n\r\n") || two.startsWith("\r\n\r\n"))) return 5;
  if (l1 || l2) return 4;
  if (n1 && !w1 && w2) return 3;
  if (w1 || w2) return 2;
  return n1 || n2 ? 1 : 0;
};
// the length of the longest end of x that y starts with
const overlap = (x, y) => {
  const n = Math.min(x.length, y.length, 65536);
  if (n === 0) return 0;
  x = x.slice(x.length - n); y = y.slice(0, n);
  if (x === y) return n;
  let best = 0, len = 1;
  for (;;) {
    const found = y.indexOf(x.slice(n - len));
    if (found === -1) return best;
    len += found;
    if (found === 0 || x.slice(n - len) === y.slice(0, len)) { best = len; len++; }
  }
};
const semantic = (hunks, a, b) => {
  // 1. an equal run no longer than the changes on both sides of it becomes part of one larger change
  let changed = false, w = 0;
  const size = h => Math.max(h.a1 - h.a0, h.b1 - h.b0);
  for (let r = 0; r < hunks.length; r++) {
    let cur = hunks[r];
    while (w > 0) {
      const l = hunks[w - 1], gap = cur.a0 - l.a1;
      if (gap <= size(l) && gap <= size(cur)) { cur = { a0: l.a0, a1: cur.a1, b0: l.b0, b1: cur.b1 }; w--; changed = true; } else break;
    }
    hunks[w++] = cur;
  }
  hunks.length = w;
  if (changed) slide(hunks, a, b, true);
  // 2. an insertion or a removal moves sideways to the place that reads best
  w = 0;
  for (let r = 0; r < hunks.length; r++) {
    let h = hunks[r];
    const prevA = w === 0 ? 0 : hunks[w - 1].a1, nextA = r + 1 === hunks.length ? a.length : hunks[r + 1].a0;
    const before = h.a0 - prevA, after = nextA - h.a1;
    if (before === 0 || after === 0 || h.a1 > h.a0 && h.b1 > h.b0) { hunks[w++] = h; continue; }
    const removed = h.a1 > h.a0, seq = removed ? a : b;
    let lo = removed ? h.a0 : h.b0, hi = removed ? h.a1 : h.b1;
    const from = lo, start = lo - before, end = hi + after;
    let shift = 0;
    while (shift < before && shift < hi - lo && seq[lo - 1 - shift] === seq[hi - 1 - shift]) shift++;
    while (shift > 0 && cont(seq, lo - shift)) shift--;
    lo -= shift; hi -= shift;
    const value = () => score(seq.slice(start, lo), seq.slice(lo, hi)) + score(seq.slice(lo, hi), seq.slice(hi, end));
    let best = lo, most = value();
    while (hi < end && seq[lo] === seq[hi]) {
      lo++; hi++;
      if (cont(seq, lo)) continue;
      const v = value();
      if (v >= most) { best = lo; most = v; }
    }
    const by = best - from;
    h = { a0: h.a0 + by, a1: h.a1 + by, b0: h.b0 + by, b1: h.b1 + by };
    if (r + 1 < hunks.length && h.a1 === hunks[r + 1].a0 && h.b1 === hunks[r + 1].b0) { hunks[r + 1].a0 = h.a0; hunks[r + 1].b0 = h.b0; }
    else if (w > 0 && hunks[w - 1].a1 === h.a0 && hunks[w - 1].b1 === h.b0) { hunks[w - 1].a1 = h.a1; hunks[w - 1].b1 = h.b1; }
    else hunks[w++] = h;
  }
  hunks.length = w;
  // 3. a removal that ends with what the insertion starts with (or the other way round), for half of either
  const out = [], push = h => { if (h.a0 < h.a1 || h.b0 < h.b1) out.push(h); };
  for (const h of hunks) {
    const del = a.slice(h.a0, h.a1), ins = b.slice(h.b0, h.b1);
    if (del === "" || ins === "") { out.push(h); continue; }
    const fwd = overlap(del, ins), rev = overlap(ins, del);
    if (fwd >= rev) {
      if (fwd > 0 && (fwd * 2 >= del.length || fwd * 2 >= ins.length)) { push({ a0: h.a0, a1: h.a1 - fwd, b0: h.b0, b1: h.b0 }); push({ a0: h.a1, a1: h.a1, b0: h.b0 + fwd, b1: h.b1 }); continue; }
    } else if (rev * 2 >= del.length || rev * 2 >= ins.length) { push({ a0: h.a0, a1: h.a0, b0: h.b0, b1: h.b1 - rev }); push({ a0: h.a0 + rev, a1: h.a1, b0: h.b1, b1: h.b1 }); continue; }
    out.push(h);
  }
  return out;
};
const charHunks = (a, b) => {
  const n = a.length, m = b.length;
  // what both start and end with is left out of the search; found by halving, so that long texts are compared by
  // the engine
  let p = 0, top = Math.min(n, m);
  while (p < top) { const mid = (p + top + 1) >> 1; if (a.slice(p, mid) === b.slice(p, mid)) p = mid; else top = mid - 1; }
  if (p === n && p === m) return [];
  let s = 0;
  top = Math.min(n, m) - p;
  while (s < top) { const mid = (s + top + 1) >> 1; if (a.slice(n - mid, n - s) === b.slice(m - mid, m - s)) s = mid; else top = mid - 1; }
  const ma = a.slice(p, n - s), mb = b.slice(p, m - s), la = ma.length, lb = mb.length;
  let hunks;
  const at = la >= lb ? ma.indexOf(mb) : mb.indexOf(ma);
  if (la === 0 || lb === 0) hunks = [{ a0: 0, a1: la, b0: 0, b1: lb }];
  else if (at >= 0) {
    // the shorter side is inside the longer one
    const ga = la >= lb ? at : 0, gb = la >= lb ? 0 : at, common = Math.min(la, lb);
    hunks = [{ a0: 0, a1: ga, b0: 0, b1: gb }, { a0: ga + common, a1: la, b0: gb + common, b1: lb }].filter(h => h.a0 < h.a1 || h.b0 < h.b1);
  }
  else if (la === 1 || lb === 1 || la * lb > 16000000) hunks = [{ a0: 0, a1: la, b0: 0, b1: lb }];
  else hunks = hunksOf(ma, mb, true);
  for (const h of hunks) { h.a0 += p; h.a1 += p; h.b0 += p; h.b1 += p; }
  slide(hunks, a, b, true);
  align(hunks, a);
  hunks = semantic(hunks, a, b);
  align(hunks, a);
  return hunks;
};

const print = (not, received, expected) => {
  const colors = !!T.colors, agent = !!T.opt.agent;
  if (not) return colors ? "Expected: not " + RED + expected + RESET : "Expected: not " + expected;
  const config = { chunk: agent ? 0 : 2048, context: agent ? 1 : 5, threshold: agent ? 1024 : 2048, truncate: agent ? 50 : 100 };
  const limit = Math.max(config.threshold, config.truncate * 2);
  let out = "";
  const color = c => { if (colors) out += c; };
  const prefix = style => { color(style.prefixColor); out += style.prefix; color(RESET); };
  // a line that is too long, with its middle left out
  const truncated = (line, style) => {
    const buf = G.Buffer.from(line), cont = i => i < buf.length && (buf[i] & 0xc0) === 0x80;
    let head = config.truncate, tail = buf.length - config.truncate;
    while (head > 0 && cont(head)) head--;
    while (cont(tail)) tail++;
    out += buf.toString("utf8", 0, head);
    color(RESET); color(BRIGHT_WHITE);
    out += "... (" + (tail - head) + " bytes truncated) ...";
    color(RESET); color(style.textColor);
    out += buf.toString("utf8", tail);
  };
  // text that goes on in the row; a newline in it starts a row with the prefix of the style
  const segment = (text, style) => {
    color(style.textColor);
    const lines = text.split("\n");
    lines.forEach((line, i) => {
      if (i > 0) { color(RESET); out += "\n"; prefix(style); color(style.textColor); }
      if (line.length * 3 <= limit || bytes(line) <= limit) out += line; else truncated(line, style);
    });
    color(RESET);
  };
  const rows = (text, style) => { prefix(style); segment(text, style); out += "\n"; };
  const plain = (removed, inserted, rs, is, single) => { prefix(rs); segment(removed, REMOVED); out += "\n"; prefix(is); segment(inserted, INSERTED); if (!single) out += "\n"; };
  const highlighted = (text, style, space) => { if (text === "") return; segment(text, /^[\x00-\x20\x7f]*$/.test(text) ? space : style); };
  const modified = (removed, inserted, single) => {
    const rs = single ? ONE_REMOVED : REMOVED, is = single ? ONE_INSERTED : INSERTED;
    const nr = bytes(removed), ni = bytes(inserted), larger = Math.max(nr, ni), smaller = Math.min(nr, ni);
    if (larger > 30 && smaller * 3 < larger) return plain(removed, inserted, rs, is, single);
    if (!colors && maxLine(removed) <= limit && maxLine(inserted) <= limit) return plain(removed, inserted, rs, is, single);
    // the characters are compared as bytes of UTF-8
    const plainText = ascii(removed) && ascii(inserted);
    const enc = s => plainText ? s : G.Buffer.from(s).toString("latin1"), dec = s => plainText ? s : G.Buffer.from(s, "latin1").toString();
    const rb = enc(removed), ib = enc(inserted);
    const hunks = charHunks(rb, ib);
    let del = 0, ins = 0;
    for (const h of hunks) { del += h.a1 - h.a0; ins += h.b1 - h.b0; }
    if (del > 10 && del > Math.floor(nr / 3) * 2 || ins > 10 && ins > Math.floor(ni / 3) * 2 || !removed.includes("\n") && !inserted.includes("\n") && hunks.length > 32 && hunks.length * 16 > smaller) return plain(removed, inserted, rs, is, single);
    prefix(rs);
    let prev = 0;
    for (const h of hunks) { if (h.a0 > prev) segment(dec(rb.slice(prev, h.a0)), REMOVED); highlighted(dec(rb.slice(h.a0, h.a1)), REMOVED, REMOVED_SPACE); prev = h.a1; }
    if (prev < rb.length) segment(dec(rb.slice(prev)), REMOVED);
    out += "\n";
    prefix(is);
    prev = 0;
    for (const h of hunks) { if (h.b0 > prev) segment(dec(ib.slice(prev, h.b0)), INSERTED); highlighted(dec(ib.slice(h.b0, h.b1)), INSERTED, INSERTED_SPACE); prev = h.b1; }
    if (prev < ib.length) segment(dec(ib.slice(prev)), INSERTED);
    if (!single) out += "\n";
  };
  if (!received.includes("\n") && !expected.includes("\n")) { modified(expected, received, true); return out; }

  // the runs of lines: equal, removed, inserted, or removed and inserted in one place
  const la = linesOf(expected), lb = linesOf(received);
  const hunks = received === expected ? [] : hunksOf(la, lb);
  // The text of a run of lines and the number of its rows. Every run but the last ends in a newline that belongs to
  // the rows, not to the text; the last one has a row more when its text ends with a newline.
  const shown = (lines, from, to, last) => {
    if (from === to) return ["", 1];
    const parts = lines.slice(from, to), open = to === lines.length && lines.open, more = last && !open;
    if (open) parts[parts.length - 1] = parts[parts.length - 1].slice(0, -1);
    return [parts.join("\n") + (more ? "\n" : ""), to - from + (more ? 1 : 0)];
  };
  // an equal run is kept as the lines it spans: a long one is mostly left out
  const equal = (from, to, last) => ({ kind: "equal", from, to, last, lines: to - from + (last && !la.open ? 1 : 0), get text() { return shown(la, this.from, this.to, this.last)[0]; } });
  let segments = [], prevA = 0;
  hunks.forEach((h, i) => {
    if (h.a0 > prevA) segments.push(equal(prevA, h.a0, false));
    const last = i + 1 === hunks.length && h.a1 === la.length;
    const [removed, removedLines] = shown(la, h.a0, h.a1, last), [inserted, insertedLines] = shown(lb, h.b0, h.b1, last);
    if (h.a1 > h.a0 && h.b1 > h.b0) segments.push({ kind: "modified", removed, inserted, removedLines, insertedLines });
    else if (h.a1 > h.a0) segments.push({ kind: "removed", text: removed, lines: removedLines });
    else segments.push({ kind: "inserted", text: inserted, lines: insertedLines });
    prevA = h.a1;
  });
  if (prevA < la.length) segments.push(equal(prevA, la.length, true));
  if (bytes(expected) > config.chunk || bytes(received) > config.chunk) {
    // only some lines of an equal run stay next to a change
    const ctx = config.context, kept = [], n = segments.length;
    segments.forEach((s, i) => {
      if (s.kind !== "equal") { kept.push(s); return; }
      const head = i > 0 ? ctx : 0, tail = i + 1 < n ? ctx : 0;
      if (s.lines <= head + tail) { kept.push(s); return; }
      // only the last run ends in a row without a line, and it keeps no tail
      if (head > 0) kept.push(equal(s.from, s.from + head, false));
      kept.push({ kind: "skipped", lines: s.lines - head - tail });
      if (tail > 0) kept.push(equal(s.to - tail, s.to, false));
    });
    segments = kept;
  }
  let removedAt = 1, insertedAt = 1, removedCount = 0, insertedCount = 0;
  let wasSkipped = segments.some(s => s.kind === "skipped");
  segments.forEach((s, i) => {
    if (wasSkipped && s.kind !== "skipped") {
      wasSkipped = false;
      let original = 0, changed = 0;
      for (let k = i; k < segments.length; k++) {
        const q = segments[k];
        if (q.kind === "skipped") break;
        if (q.kind === "equal") { original += q.lines; changed += q.lines; }
        else if (q.kind === "removed") original += q.lines;
        else if (q.kind === "inserted") changed += q.lines;
        else { original += q.removedLines; changed += q.insertedLines; }
      }
      color(YELLOW); out += "@@ -" + removedAt + "," + original + " +" + insertedAt + "," + changed + " @@"; color(RESET); out += "\n";
    }
    if (s.kind === "equal") { rows(s.text, EQUAL); removedAt += s.lines; insertedAt += s.lines; }
    else if (s.kind === "removed") { rows(s.text, REMOVED); removedAt += s.lines; removedCount += s.lines; }
    else if (s.kind === "inserted") { rows(s.text, INSERTED); insertedAt += s.lines; insertedCount += s.lines; }
    else if (s.kind === "modified") { modified(s.removed, s.inserted, false); removedAt += s.removedLines; insertedAt += s.insertedLines; removedCount += s.removedLines; insertedCount += s.insertedLines; }
    else { wasSkipped = true; removedAt += s.lines; insertedAt += s.lines; }
  });
  out += "\n";
  color(REMOVED.prefixColor); out += "- Expected  - " + removedCount; color(RESET); out += "\n";
  color(INSERTED.prefixColor); out += "+ Received  + " + insertedCount; color(RESET);
  return out;
};
const format = value => { let s = T.part("snapshot").format(value); if (s.endsWith("\n")) s = s.slice(0, -1); if (s.startsWith("\n")) s = s.slice(1); return s; };
const values = (received, expected, not) => { const r = format(received), e = format(expected); return print(not, r, e); };
return { values, print, format };
