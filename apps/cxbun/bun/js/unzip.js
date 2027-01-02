// Bun.Archive: zip archives, over bun/zipread.cx and bun/zipdec.cx. What is chosen and refused follows Bun's src/archive/zip;
// what js/archive.js has for tarballs, the disk and the patterns, comes in H.
const H = N.disk, U = undefined, U8 = Uint8Array, F = N.zipFile, fs = N.builtin("fs"), path = N.builtin("path"), Y = N.sys;
const TO = 0, KIND = 1, PERM = 2, METHOD = 3, CRC = 4, CIPHER = 5, CHECK = 6, SIZE = 7, PACKED = 8, AT = 9, TIME = 10, LOCAL = 11, INDEX = 12;
const A_FILE = 0, A_FOLDER = 1, A_LINK = 2, MIB = 2 ** 20;
const KINDS = { A: ["ERR_ZIP_INVALID_ARCHIVE", "invalid ZIP archive"], U: ["ERR_ZIP_UNSUPPORTED_FEATURE", "unsupported ZIP feature"], M: ["ERR_ZIP_MISSING_PASSWORD", "missing ZIP password"], W: ["ERR_ZIP_INVALID_PASSWORD", "invalid ZIP password"], C: ["ERR_ZIP_ENTRY_CORRUPT", "ZIP entry is corrupt"], T: ["ERR_ZIP_ENTRY_TOO_LARGE", "ZIP entry exceeds the allowed size"] };
const problem = (kind, text) => N.coded(kind === "T" ? RangeError : Error, KINDS[kind][0], KINDS[kind][1] + ": " + text);
const ofEntry = (e, kind, text) => problem(kind, `entry ${F.label(e[INDEX])} ${text}`);
const told = line => { const [, code, text] = line.split("\t"); return N.coded(code.endsWith("TOO_LARGE") ? RangeError : code.startsWith("ERR_ENC") ? TypeError : Error, code, JSON.parse(text)); };

// ---- the encodings of names: those of TextDecoder in which ASCII is itself, and the code pages of MS-DOS
const PAGES = {
  437: "\xc7\xfc\xe9\xe2\xe4\xe0\xe5\xe7\xea\xeb\xe8\xef\xee\xec\xc4\xc5\xc9\xe6\xc6\xf4\xf6\xf2\xfb\xf9\xff\xd6\xdc\xa2\xa3\xa5\u20a7\u0192\xe1\xed\xf3\xfa\xf1\xd1\xaa\xba\xbf\u2310\xac\xbd\xbc\xa1\xab\xbb\u2591\u2592\u2593\u2502\u2524\u2561\u2562\u2556\u2555\u2563\u2551\u2557\u255d\u255c\u255b\u2510\u2514\u2534\u252c\u251c\u2500\u253c\u255e\u255f\u255a\u2554\u2569\u2566\u2560\u2550\u256c\u2567\u2568\u2564\u2565\u2559\u2558\u2552\u2553\u256b\u256a\u2518\u250c\u2588\u2584\u258c\u2590\u2580\u03b1\xdf\u0393\u03c0\u03a3\u03c3\xb5\u03c4\u03a6\u0398\u03a9\u03b4\u221e\u03c6\u03b5\u2229\u2261\xb1\u2265\u2264\u2320\u2321\xf7\u2248\xb0\u2219\xb7\u221a\u207f\xb2\u25a0\xa0",
  720: "\ufffd\ufffd\xe9\xe2\ufffd\xe0\ufffd\xe7\xea\xeb\xe8\xef\xee\ufffd\ufffd\ufffd\ufffd\u0651\u0652\xf4\xa4\u0640\xfb\xf9\u0621\u0622\u0623\u0624\xa3\u0625\u0626\u0627\u0628\u0629\u062a\u062b\u062c\u062d\u062e\u062f\u0630\u0631\u0632\u0633\u0634\u0635\xab\xbb\u2591\u2592\u2593\u2502\u2524\u2561\u2562\u2556\u2555\u2563\u2551\u2557\u255d\u255c\u255b\u2510\u2514\u2534\u252c\u251c\u2500\u253c\u255e\u255f\u255a\u2554\u2569\u2566\u2560\u2550\u256c\u2567\u2568\u2564\u2565\u2559\u2558\u2552\u2553\u256b\u256a\u2518\u250c\u2588\u2584\u258c\u2590\u2580\u0636\u0637\u0638\u0639\u063a\u0641\xb5\u0642\u0643\u0644\u0645\u0646\u0647\u0648\u0649\u064a\u2261\u064b\u064c\u064d\u064e\u064f\u0650\u2248\xb0\u2219\xb7\u221a\u207f\xb2\u25a0\xa0",
  737: "\u0391\u0392\u0393\u0394\u0395\u0396\u0397\u0398\u0399\u039a\u039b\u039c\u039d\u039e\u039f\u03a0\u03a1\u03a3\u03a4\u03a5\u03a6\u03a7\u03a8\u03a9\u03b1\u03b2\u03b3\u03b4\u03b5\u03b6\u03b7\u03b8\u03b9\u03ba\u03bb\u03bc\u03bd\u03be\u03bf\u03c0\u03c1\u03c3\u03c2\u03c4\u03c5\u03c6\u03c7\u03c8\u2591\u2592\u2593\u2502\u2524\u2561\u2562\u2556\u2555\u2563\u2551\u2557\u255d\u255c\u255b\u2510\u2514\u2534\u252c\u251c\u2500\u253c\u255e\u255f\u255a\u2554\u2569\u2566\u2560\u2550\u256c\u2567\u2568\u2564\u2565\u2559\u2558\u2552\u2553\u256b\u256a\u2518\u250c\u2588\u2584\u258c\u2590\u2580\u03c9\u03ac\u03ad\u03ae\u03ca\u03af\u03cc\u03cd\u03cb\u03ce\u0386\u0388\u0389\u038a\u038c\u038e\u038f\xb1\u2265\u2264\u03aa\u03ab\xf7\u2248\xb0\u2219\xb7\u221a\u207f\xb2\u25a0\xa0",
  775: "\u0106\xfc\xe9\u0101\xe4\u0123\xe5\u0107\u0142\u0113\u0156\u0157\u012b\u0179\xc4\xc5\xc9\xe6\xc6\u014d\xf6\u0122\xa2\u015a\u015b\xd6\xdc\xf8\xa3\xd8\xd7\xa4\u0100\u012a\xf3\u017b\u017c\u017a\u201d\xa6\xa9\xae\xac\xbd\xbc\u0141\xab\xbb\u2591\u2592\u2593\u2502\u2524\u0104\u010c\u0118\u0116\u2563\u2551\u2557\u255d\u012e\u0160\u2510\u2514\u2534\u252c\u251c\u2500\u253c\u0172\u016a\u255a\u2554\u2569\u2566\u2560\u2550\u256c\u017d\u0105\u010d\u0119\u0117\u012f\u0161\u0173\u016b\u017e\u2518\u250c\u2588\u2584\u258c\u2590\u2580\xd3\xdf\u014c\u0143\xf5\xd5\xb5\u0144\u0136\u0137\u013b\u013c\u0146\u0112\u0145\u2019\xad\xb1\u201c\xbe\xb6\xa7\xf7\u201e\xb0\u2219\xb7\xb9\xb3\xb2\u25a0\xa0",
  850: "\xc7\xfc\xe9\xe2\xe4\xe0\xe5\xe7\xea\xeb\xe8\xef\xee\xec\xc4\xc5\xc9\xe6\xc6\xf4\xf6\xf2\xfb\xf9\xff\xd6\xdc\xf8\xa3\xd8\xd7\u0192\xe1\xed\xf3\xfa\xf1\xd1\xaa\xba\xbf\xae\xac\xbd\xbc\xa1\xab\xbb\u2591\u2592\u2593\u2502\u2524\xc1\xc2\xc0\xa9\u2563\u2551\u2557\u255d\xa2\xa5\u2510\u2514\u2534\u252c\u251c\u2500\u253c\xe3\xc3\u255a\u2554\u2569\u2566\u2560\u2550\u256c\xa4\xf0\xd0\xca\xcb\xc8\u0131\xcd\xce\xcf\u2518\u250c\u2588\u2584\xa6\xcc\u2580\xd3\xdf\xd4\xd2\xf5\xd5\xb5\xfe\xde\xda\xdb\xd9\xfd\xdd\xaf\xb4\xad\xb1\u2017\xbe\xb6\xa7\xf7\xb8\xb0\xa8\xb7\xb9\xb3\xb2\u25a0\xa0",
  852: "\xc7\xfc\xe9\xe2\xe4\u016f\u0107\xe7\u0142\xeb\u0150\u0151\xee\u0179\xc4\u0106\xc9\u0139\u013a\xf4\xf6\u013d\u013e\u015a\u015b\xd6\xdc\u0164\u0165\u0141\xd7\u010d\xe1\xed\xf3\xfa\u0104\u0105\u017d\u017e\u0118\u0119\xac\u017a\u010c\u015f\xab\xbb\u2591\u2592\u2593\u2502\u2524\xc1\xc2\u011a\u015e\u2563\u2551\u2557\u255d\u017b\u017c\u2510\u2514\u2534\u252c\u251c\u2500\u253c\u0102\u0103\u255a\u2554\u2569\u2566\u2560\u2550\u256c\xa4\u0111\u0110\u010e\xcb\u010f\u0147\xcd\xce\u011b\u2518\u250c\u2588\u2584\u0162\u016e\u2580\xd3\xdf\xd4\u0143\u0144\u0148\u0160\u0161\u0154\xda\u0155\u0170\xfd\xdd\u0163\xb4\xad\u02dd\u02db\u02c7\u02d8\xa7\xf7\xb8\xb0\xa8\u02d9\u0171\u0158\u0159\u25a0\xa0",
  855: "\u0452\u0402\u0453\u0403\u0451\u0401\u0454\u0404\u0455\u0405\u0456\u0406\u0457\u0407\u0458\u0408\u0459\u0409\u045a\u040a\u045b\u040b\u045c\u040c\u045e\u040e\u045f\u040f\u044e\u042e\u044a\u042a\u0430\u0410\u0431\u0411\u0446\u0426\u0434\u0414\u0435\u0415\u0444\u0424\u0433\u0413\xab\xbb\u2591\u2592\u2593\u2502\u2524\u0445\u0425\u0438\u0418\u2563\u2551\u2557\u255d\u0439\u0419\u2510\u2514\u2534\u252c\u251c\u2500\u253c\u043a\u041a\u255a\u2554\u2569\u2566\u2560\u2550\u256c\xa4\u043b\u041b\u043c\u041c\u043d\u041d\u043e\u041e\u043f\u2518\u250c\u2588\u2584\u041f\u044f\u2580\u042f\u0440\u0420\u0441\u0421\u0442\u0422\u0443\u0423\u0436\u0416\u0432\u0412\u044c\u042c\u2116\xad\u044b\u042b\u0437\u0417\u0448\u0428\u044d\u042d\u0449\u0429\u0447\u0427\xa7\u25a0\xa0",
  857: "\xc7\xfc\xe9\xe2\xe4\xe0\xe5\xe7\xea\xeb\xe8\xef\xee\u0131\xc4\xc5\xc9\xe6\xc6\xf4\xf6\xf2\xfb\xf9\u0130\xd6\xdc\xf8\xa3\xd8\u015e\u015f\xe1\xed\xf3\xfa\xf1\xd1\u011e\u011f\xbf\xae\xac\xbd\xbc\xa1\xab\xbb\u2591\u2592\u2593\u2502\u2524\xc1\xc2\xc0\xa9\u2563\u2551\u2557\u255d\xa2\xa5\u2510\u2514\u2534\u252c\u251c\u2500\u253c\xe3\xc3\u255a\u2554\u2569\u2566\u2560\u2550\u256c\xa4\xba\xaa\xca\xcb\xc8\ufffd\xcd\xce\xcf\u2518\u250c\u2588\u2584\xa6\xcc\u2580\xd3\xdf\xd4\xd2\xf5\xd5\xb5\ufffd\xd7\xda\xdb\xd9\xec\xff\xaf\xb4\xad\xb1\ufffd\xbe\xb6\xa7\xf7\xb8\xb0\xa8\xb7\xb9\xb3\xb2\u25a0\xa0",
  862: "\u05d0\u05d1\u05d2\u05d3\u05d4\u05d5\u05d6\u05d7\u05d8\u05d9\u05da\u05db\u05dc\u05dd\u05de\u05df\u05e0\u05e1\u05e2\u05e3\u05e4\u05e5\u05e6\u05e7\u05e8\u05e9\u05ea\xa2\xa3\xa5\u20a7\u0192\xe1\xed\xf3\xfa\xf1\xd1\xaa\xba\xbf\u2310\xac\xbd\xbc\xa1\xab\xbb\u2591\u2592\u2593\u2502\u2524\u2561\u2562\u2556\u2555\u2563\u2551\u2557\u255d\u255c\u255b\u2510\u2514\u2534\u252c\u251c\u2500\u253c\u255e\u255f\u255a\u2554\u2569\u2566\u2560\u2550\u256c\u2567\u2568\u2564\u2565\u2559\u2558\u2552\u2553\u256b\u256a\u2518\u250c\u2588\u2584\u258c\u2590\u2580\u03b1\xdf\u0393\u03c0\u03a3\u03c3\xb5\u03c4\u03a6\u0398\u03a9\u03b4\u221e\u03c6\u03b5\u2229\u2261\xb1\u2265\u2264\u2320\u2321\xf7\u2248\xb0\u2219\xb7\u221a\u207f\xb2\u25a0\xa0",
};
const WINDOWS = { 874: "windows-874", 932: "shift_jis", 936: "gbk", 949: "euc-kr", 950: "big5" };
const encodingOf = given => {
  const label = given.replace(/^[\t\n\f\r ]+|[\t\n\f\r ]+$/g, ""), m = /^(cp|ibm)(\d{3})$/i.exec(label);
  const page = m && PAGES[+m[2]];
  if (page) return b => { let s = ""; for (const c of new U8(b)) { const u = c < 128 ? String.fromCharCode(c) : page[c - 128]; if (u === "\ufffd") return; s += u; } return N.encode(s, 0); };
  let d;
  try { d = new TextDecoder(m && m[1].toLowerCase() === "cp" && WINDOWS[+m[2]] || label, { fatal: true, ignoreBOM: true }); } catch { return; }
  if (/^(utf-16|iso-2022-jp|replacement)/.test(d.encoding)) return;
  return b => { try { return N.encode(d.decode(b), 0); } catch { } };
};

// ---- contents
const wrong = (e, text) => ofEntry(e, "C", e[CIPHER] ? "is damaged, or has another password" : text);
const room = new Float64Array(2);
const inflate = (d, most) => {
  const Z = N.zip, h = Z.open(0, 0, 15, 0, 0, 0), out = new U8(most);
  let at = 0, made = 0, rc = 0;
  try {
    while (made < most) {
      rc = Z.step(h, 4, d, at, d.length - at, out, made, most - made, room);
      const used = d.length - room[1] - at, got = most - made - room[0];
      at += used; made += got;
      if (rc !== 0 && rc !== -5 || !used && !got) break;
    }
    return { out, at, made, done: rc === 1, why: rc === 1 || rc === 0 || rc === -5 ? U : Z.msg(h) ?? "Zlib returned an error" };
  } finally { Z.free(h); }
};
// all of an entry; `pieces`: an extraction says it in other words when the size is wrong
const read = (bytes, e, password, pieces) => {
  const size = e[SIZE], packed = e[PACKED];
  let method = e[METHOD], d = bytes.subarray(e[AT], e[AT] + packed), out;
  const size_ = made => wrong(e, !pieces ? `produced ${made} bytes, expected ${size}` : made < size ? `is truncated: got ${made} of ${size} bytes` : `inflates beyond its declared size of ${size} bytes`);
  if (method === 0 && size === 0 && packed <= 5) method = 8;
  if (packed === 0) method = 0;
  if (method === 0 && packed !== size) throw size_(packed);
  if (e[CIPHER]) {
    if (password === U) throw ofEntry(e, "M", "is encrypted");
    const r = F.unlock(bytes, e[AT], packed, e[CIPHER], e[CHECK], password);
    if (r === 1) throw ofEntry(e, "W", "has another password");
    if (r === 2) throw wrong(e);
    d = new U8(r);
  }
  if (method === 0) out = d;
  else {
    const zstd = method === 93 || method === 20, most = Math.min(size + 1, zstd ? Infinity : d.length * 1032 + 70000);
    let r;
    if (method === 8) r = inflate(d, most);
    else if (method === 9) { const x = F.inflate64(d, most); r = typeof x === "string" ? { why: x || U, made: 0 } : { out: new U8(x[0]), made: x[0].byteLength, at: x[1], done: x[0].byteLength < most || size === 0 }; }
    else r = N.zipPart().unzstd(d, most);
    if (r.why) throw wrong(e, `failed to ${zstd ? "decompress" : "inflate"}: ${r.why}`);
    if (r.made > size) throw wrong(e, `${zstd ? "decompresses" : "inflates"} beyond its declared size of ${size} bytes`);
    if (!r.done) throw wrong(e, "failed to decompress: unexpected end of file");
    if (d.length - r.at >= 30) throw wrong(e, "has data behind the end of its compressed stream");
    if (r.made !== size) throw size_(r.made);
    out = r.out.subarray(0, size);
  }
  if (e[CRC] >= 0 && N.hash.crc32(out, 0) !== e[CRC]) throw wrong(e, "failed CRC-32 verification");
  return out;
};
const timeOf = e => {
  if (!e[LOCAL]) return e[TIME];
  const d = new Date(e[TIME]);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()).getTime();
};
const choose = (bytes, extracts, want, r) => {
  let thrown;
  const safe = f => f && (v => { if (!thrown) try { return f(v); } catch (e) { thrown = [e]; } });
  const l = F.pick(bytes, extracts, safe(want && (s => H.selects(want, s))), safe(r.encoding));
  if (thrown) throw thrown[0];
  if (typeof l === "string") throw told(l);
  // a slip of the finger comes up as that, and before anything is written
  let tries = 0;
  for (const e of l[0]) {
    if (!e[CIPHER]) continue;
    if (r.password === U) throw ofEntry(e, "M", "is encrypted");
    if (F.unlock(bytes, e[AT], e[PACKED], e[CIPHER], e[CHECK], r.password, true)) throw ofEntry(e, "W", "has another password");
    if (e[CIPHER] > 1 || ++tries === 3) break;
  }
  return l;
};
const readFiles = (bytes, want, r) => {
  const all = new Map();
  for (const e of choose(bytes, false, want, r)[0]) {
    if (e[KIND] !== A_FILE) continue;
    const d = read(bytes, e, r.password);
    all.set(e[TO], new G.File([d], e[TO], { lastModified: timeOf(e) }));
  }
  return all;
};

// ---- extraction
const dirOf = p => { const i = p.lastIndexOf("/"); return i < 0 ? "" : p.slice(0, i); };
const extract = (bytes, root, want, times, r) => {
  let [chosen, over] = choose(bytes, true, want, r);
  const strip = e => { if (e[KIND] === A_FOLDER) e[TO] = e[TO].slice(0, -1); if (H.WIN) e[TO] = e[TO].split("/").map(H.legal).join("/"); };
  chosen.forEach(strip); over.forEach(strip);
  for (const e of chosen) if (e[TO].length > 1365 && Y.nameBytes(e[TO]).byteLength >= 4096 || e[TO].split("/").length > 256) throw H.failed("ENAMETOOLONG", e[TO], "open");
  const disk = new H.Disk(root), stamp = e => times ? Math.floor(timeOf(e)) / 1000 : U;
  let followed = false;
  if (!H.WIN && !disk.empty && (want || chosen.some(e => e[KIND] === A_LINK))) {
    const seen = new Map(), out = new Set();
    for (const e of chosen) {
      const folder = e[KIND] === A_FOLDER ? e[TO] : dirOf(e[TO]);
      if (folder === "") continue;
      let real = seen.get(folder);
      if (real === U) {
        real = null;
        try { const p = disk.real(folder, U, true); if (p !== folder) real = [p]; } catch (x) { const c = typeof x === "string" ? x : x.code; if (c === U) throw x; if (c !== "ENOENT") real = [U, x]; }
        seen.set(folder, real);
      }
      if (!real) continue;
      followed = true;
      if (!want) break;
      const kind = [0o100000, 0o40000, 0o120000][e[KIND]];
      if (real[1] === U) { if (H.excludes(want, path.posix.join(real[0], e[TO].slice(folder.length)), kind)) out.add(e); }
      else if (e[KIND] === A_LINK) out.add(e);
      else throw H.failed(real[1], e[TO], "open");
    }
    if (out.size) { over = over.concat(chosen.filter(e => out.has(e) && e[KIND] === A_FOLDER)); chosen = chosen.filter(e => !out.has(e)); }
  }
  const files = chosen.filter(e => e[KIND] === A_FILE), folders = chosen.filter(e => e[KIND] === A_FOLDER), byLength = (a, b) => Y.nameBytes(a[TO]).byteLength - Y.nameBytes(b[TO]).byteLength || a[INDEX] - b[INDEX];
  const links = [];
  for (const e of chosen) {
    if (e[KIND] !== A_LINK || e[SIZE] >= 4096) continue;
    const to = F.target(e[INDEX], read(bytes, e, r.password), H.WIN);
    if (to === null) throw ofEntry(e, "A", "has more than one type");
    if (!H.WIN && Y.nameBytes(to).byteLength < 4096 && to.split("/").length <= 256 && H.safeLink(e[TO], to) && !to.includes("\0") && H.mayLead(want, e[TO], to)) links.push([e[TO], to, stamp(e)]);
  }
  // the directories that are not selected get their permissions when something is put in them
  if (!H.WIN && over.length) {
    const used = new Set();
    for (const p of [...files.map(e => e[TO]), ...folders.map(e => e[TO]), ...links.map(l => l[0])]) for (let d = dirOf(p); d !== "" && !used.has(d); d = dirOf(d)) used.add(d);
    over = over.some(e => e[PERM] >= 0) ? over.filter(e => used.has(e[TO])).sort(byLength) : [];
  }
  folders.sort(byLength);
  const perm = e => e[PERM] < 0 ? 0o777 : e[PERM];
  let next = 0;
  const upTo = n => { while (next < over.length && Y.nameBytes(over[next][TO]).byteLength < n) { const e = over[next++]; H.code(() => disk.folder(e[TO], perm(e))); } };
  for (const e of folders) { upTo(Y.nameBytes(e[TO]).byteLength); disk.folder(e[TO], perm(e)); }
  upTo(Infinity);
  const made = new Set(), ids = new Set();
  for (const e of files) {
    const rel = e[TO], d = read(bytes, e, r.password, true), [fd, p] = disk.file(rel, e[PERM] < 0 ? 0o666 : e[PERM]);
    try { for (let at = 0; at < d.length;) at += fs.writeSync(fd, d, at, d.length - at, at); if (links.length && !disk.empty) ids.add(H.idOf(fs.fstatSync(fd))); } catch (x) { fs.closeSync(fd); H.code(() => fs.unlinkSync(p)); throw x?.code ? H.failed(x, rel, "write") : x; }
    fs.closeSync(fd);
    disk.time(p, stamp(e));
  }
  const count = files.length + folders.length + H.makeLinks(disk, links, s => s.isSymbolicLink() ? followed : disk.empty || ids.has(H.idOf(s)), want);
  if (times) for (const e of folders) try { disk.time(disk.at(disk.real(e[TO])), stamp(e)); } catch { }
  return count;
};

// ---- writing
const nameOf = (key, no) => {
  let n = H.resolved(H.WIN ? key.slice(path.win32.parse(key).root.length) : key).replace(/^([a-zA-Z]):/, "$1_");
  if (n !== "" && /[\\/]$/.test(key)) n += "/";
  if (key.includes("\0")) throw no("has a null byte in it");
  if (n.length > 21845 && N.encode(n, 0).byteLength > 65535) throw problem("T", "the entry name must not exceed 65535 bytes when encoded as UTF-8");
  return n;
};
const clash = names => {
  // what a directory has in it comes right behind a file of that name
  const l = names.map(n => n.toWellFormed()).sort((a, b) => { a = a.replaceAll("/", "\0"); b = b.replaceAll("/", "\0"); return a < b ? -1 : a > b ? 1 : 0; });
  for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i]; if (a === b || b.startsWith(a) && b[a.length] === "/" && !a.endsWith("/")) return a; }
};
const packed = (d, how) => {
  if (how.name === "store" || !d.length) return [0, d];
  const z = how.name === "zstd" ? N.bytesOf(G.Bun.zstdCompressSync(d, { level: how.level ?? 3 })) : G.Bun.deflateSync(d, { level: Math.min(how.level ?? 6, 9) });
  return z.length < d.length ? [how.name === "zstd" ? 93 : 8, z] : [0, d];
};
const pack = (files, how) => {
  const l = [];
  files.forEach((f, i) => {
    const { data, mode, ms } = H.taken(f), plain = i === 0 && f.name === "mimetype", [method, z] = packed(data, plain ? { name: "store" } : how);
    const local = Math.floor(ms / 1000) - new Date(Math.min(Math.max(ms, 283996800000), 4386441600000)).getTimezoneOffset() * 60;
    l.push(f.name, f.name.endsWith("/"), mode, Math.trunc(ms), plain, local, method, N.hash.crc32(data, 0), data.length, z);
  });
  const r = F.write(l);
  if (typeof r === "number") throw r < 0 ? problem("A", "ambiguous end of central directory records") : problem("T", "the entry name must not exceed 65535 bytes when encoded as UTF-8");
  return new U8(r);
};
return { encodingOf, readFiles, extract, nameOf, clash, pack, probe: b => { const r = F.probe(b); return typeof r === "string" ? told(r) : r; }, noEnd: () => problem("A", "no end of central directory record found") };
