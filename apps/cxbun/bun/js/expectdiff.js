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
const search = (a, b, ca, cb) => {
  const n = a.length, m = b.length;
  if (n * m <= 4000000) {
    // the table of lengths, from the end
    const w = m + 1, t = new Uint32Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i * w + j] = a[i] === b[j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (a[i] === b[j]) { i++; j++; }
      else if (t[(i + 1) * w + j] >= t[i * w + j + 1]) ca[i++] = true;
      else cb[j++] = true;
    }
    while (i < n) ca[i++] = true;
    while (j < m) cb[j++] = true;
    return;
  }
  // too large for the table: each line of a takes the next line of b that is the same
  let j = 0;
  const where = new Map();
  for (let k = m - 1; k >= 0; k--) { let l = where.get(b[k]); if (!l) where.set(b[k], l = []); l.push(k); }
  const taken = new Uint8Array(m);
  for (let i = 0; i < n; i++) {
    const l = where.get(a[i]);
    while (l && l.length && l[l.length - 1] < j) l.pop();
    if (l && l.length && l[l.length - 1] - j < 64) { j = l.pop(); taken[j++] = 1; } else ca[i] = true;
  }
  for (let k = 0; k < m; k++) if (!taken[k]) cb[k] = true;
};
const hunksOf = (a, b) => {
  const n = a.length, m = b.length;
  let head = 0;
  while (head < n && head < m && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < n - head && tail < m - head && a[n - 1 - tail] === b[m - 1 - tail]) tail++;
  const ids = new Map(), id = s => { let i = ids.get(s); if (i === undefined) ids.set(s, i = ids.size); return i; };
  const ta = [], tb = [];
  for (let i = head; i < n - tail; i++) ta.push(id(a[i]));
  for (let i = head; i < m - tail; i++) tb.push(id(b[i]));
  // a line the other side does not have has changed, and is not searched
  const inA = new Uint8Array(ids.size), inB = new Uint8Array(ids.size);
  for (const t of ta) inA[t] = 1;
  for (const t of tb) inB[t] = 1;
  const ca = ta.map(t => !inB[t]), cb = tb.map(t => !inA[t]);
  const ra = [], rb = [], ia = [], ib = [];
  ta.forEach((t, i) => { if (!ca[i]) { ra.push(t); ia.push(i); } });
  tb.forEach((t, i) => { if (!cb[i]) { rb.push(t); ib.push(i); } });
  if (ra.length) { const xa = [], xb = []; search(ra, rb, xa, xb); ia.forEach((i, k) => { if (xa[k]) ca[i] = true; }); ib.forEach((i, k) => { if (xb[k]) cb[i] = true; }); }
  const hunks = [];
  let i = 0, j = 0;
  while (i < ta.length || j < tb.length) {
    if (i < ta.length && j < tb.length && !ca[i] && !cb[j]) { i++; j++; continue; }
    const a0 = i, b0 = j;
    while (i < ta.length && ca[i]) i++;
    while (j < tb.length && cb[j]) j++;
    hunks.push({ a0: head + a0, a1: head + i, b0: head + b0, b1: head + j });
  }
  return hunks;
};
// the lines of a text, each with its newline
const linesOf = s => { const out = []; let at = 0; for (;;) { const i = s.indexOf("\n", at); if (i < 0) { if (at < s.length) out.push(s.slice(at)); return out; } out.push(s.slice(at, i + 1)); at = i + 1; } };

// ---- the characters that changed inside a pair of texts: [{a0, a1, b0, b1}] over their characters
const charHunks = (a, b) => {
  const x = Array.from(a), y = Array.from(b), h = hunksOf(x, y);
  const at = (list, i) => { let n = 0; for (let k = 0; k < i; k++) n += list[k].length; return n; };
  return h.map(q => ({ a0: at(x, q.a0), a1: at(x, q.a1), b0: at(y, q.b0), b1: at(y, q.b1) }));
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
    if (removed.length * inserted.length > 16000000) return plain(removed, inserted, rs, is, single);
    const hunks = charHunks(removed, inserted);
    let del = 0, ins = 0;
    for (const h of hunks) { del += bytes(removed.slice(h.a0, h.a1)); ins += bytes(inserted.slice(h.b0, h.b1)); }
    if (del > 10 && del > Math.floor(nr / 3) * 2 || ins > 10 && ins > Math.floor(ni / 3) * 2 || !removed.includes("\n") && !inserted.includes("\n") && hunks.length > 32 && hunks.length * 16 > smaller) return plain(removed, inserted, rs, is, single);
    prefix(rs);
    let prev = 0;
    for (const h of hunks) { if (h.a0 > prev) segment(removed.slice(prev, h.a0), REMOVED); highlighted(removed.slice(h.a0, h.a1), REMOVED, REMOVED_SPACE); prev = h.a1; }
    if (prev < removed.length) segment(removed.slice(prev), REMOVED);
    out += "\n";
    prefix(is);
    prev = 0;
    for (const h of hunks) { if (h.b0 > prev) segment(inserted.slice(prev, h.b0), INSERTED); highlighted(inserted.slice(h.b0, h.b1), INSERTED, INSERTED_SPACE); prev = h.b1; }
    if (prev < inserted.length) segment(inserted.slice(prev), INSERTED);
    if (!single) out += "\n";
  };
  if (!received.includes("\n") && !expected.includes("\n")) { modified(expected, received, true); return out; }

  // the runs of lines: equal, removed, inserted, or removed and inserted in one place
  const la = linesOf(expected), lb = linesOf(received), hunks = received === expected ? [] : hunksOf(la, lb);
  const shown = (lines, from, to, last) => { let text = lines.slice(from, to).join(""); if (!last && text.endsWith("\n")) text = text.slice(0, -1); return [text, text.split("\n").length]; };
  let segments = [], prevA = 0;
  hunks.forEach((h, i) => {
    if (h.a0 > prevA) { const [text, lines] = shown(la, prevA, h.a0, false); segments.push({ kind: "equal", text, lines }); }
    const last = i + 1 === hunks.length && h.a1 === la.length;
    const [removed, removedLines] = shown(la, h.a0, h.a1, last), [inserted, insertedLines] = shown(lb, h.b0, h.b1, last);
    if (h.a1 > h.a0 && h.b1 > h.b0) segments.push({ kind: "modified", removed, inserted, removedLines, insertedLines });
    else if (h.a1 > h.a0) segments.push({ kind: "removed", text: removed, lines: removedLines });
    else segments.push({ kind: "inserted", text: inserted, lines: insertedLines });
    prevA = h.a1;
  });
  if (prevA < la.length) { const [text, lines] = shown(la, prevA, la.length, true); segments.push({ kind: "equal", text, lines }); }
  if (bytes(expected) > config.chunk || bytes(received) > config.chunk) {
    // only some lines of an equal run stay next to a change
    const ctx = config.context, kept = [], n = segments.length;
    segments.forEach((s, i) => {
      if (s.kind !== "equal") { kept.push(s); return; }
      const head = i > 0 ? ctx : 0, tail = i + 1 < n ? ctx : 0;
      if (s.lines <= head + tail) { kept.push(s); return; }
      const lines = s.text.split("\n");
      if (head > 0) kept.push({ kind: "equal", text: lines.slice(0, head).join("\n"), lines: head });
      kept.push({ kind: "skipped", lines: s.lines - head - tail });
      if (tail > 0) kept.push({ kind: "equal", text: lines.slice(lines.length - tail).join("\n"), lines: tail });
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
