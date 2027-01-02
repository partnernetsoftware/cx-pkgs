// The client of PostgreSQL under Bun.SQL: PostgresSQLConnection, PostgresSQLQuery, and the line of queries between them.
// It follows Bun's src/sql/postgres (pipeline.rs, handshake.rs, frontend.rs, protocol) and src/sql_jsc/postgres.
const { Link, Out, Columns, MODES, settings, failure, call, described, text, arg, Buffer } = N.sqlNet ?? N.load("sqlnet")(N, G);
const O = Object, U = undefined, TE = TypeError, cls = N.cls, E = N.codeError, PIPE = 65535, K = () => (N.secure ?? N.load("secure")(N, G), N.keys);
const wrong = (message, code, more) => failure("PostgresError", message, { code: "ERR_POSTGRES_" + code, ...more });
// what the server sent cannot be: the connection ends with this
class Bad { constructor(code) { this.code = code; } }
const bad = code => { throw new Bad(code); };
let onResolve, onReject, arrayLiteral;

// ---- the types: their numbers, and what their text or their bytes say
const ELEMENT = new Map(), T = { bool: 16, bytea: 17, char: 18, name: 19, int8: 20, int2: 21, int4: 23, text: 25, oid: 26, xid: 28, cid: 29, json: 114, float4: 700, float8: 701, bpchar: 1042, varchar: 1043, date: 1082, time: 1083, timestamp: 1114, timestamptz: 1184, timetz: 1266, numeric: 1700, jsonb: 3802 }, BOXES = 1020;
for (const p of "16:1000 17:1001 18:1002 19:1003 20:1016 21:1005 22:1006 23:1007 24:1008 25:1009 26:1028 27:1010 28:1011 29:1012 30:1013 114:199 142:143 600:1017 601:1018 602:1019 603:1020 604:1027 628:629 650:651 700:1021 701:1022 718:719 774:775 790:791 829:1040 869:1041 1033:1034 1042:1014 1043:1015 1082:1182 1083:1183 1114:1115 1184:1185 1186:1187 1248:12052 1248:10052 1266:1270 1560:1561 1562:1563 1700:1231 1790:2201 2202:2207 2203:2208 2204:2209 2205:2210 2206:2211 2275:1263 2950:2951 2970:2949 3220:3221 3614:3643 3615:3645 3642:3644 3734:3735 3769:3770 3802:3807 3904:3905 3906:3907 3908:3909 3910:3911 3912:3913 3926:3927 4072:4073 4089:4090 4096:4097 4191:4192 4451:6150 4532:6151 4533:6152 4534:6153 4535:6155 4536:6157 5038:5039 5069:271".split(" ")) { const [e, a] = p.split(":"); ELEMENT.set(+a, +e); }
const isJSON = t => t === T.json || t === T.jsonb;
const TEXT = 0, DECODED = 1, RAW = 2;    // how the columns are asked for
const BINARY = new Map([[T.bool, 3], [T.int4, 3], [T.float4, 3], [T.float8, 3], [T.timestamp, 3], [T.timestamptz, 3], [T.bytea, 3], [1007, 3], [1021, 3], [1005, 1], [1022, 1], [T.numeric, 2], [T.time, 2]]);
const binary = (t, how) => how !== TEXT && (BINARY.get(t) & how) !== 0;
const EPOCH = 946684800000;
const whole = (s, lo, hi) => { if (!/^[+-]?\d+$/.test(s)) bad("INVALID_CHARACTER"); const v = +s; if (v < lo || v > hi) bad("INVALID_CHARACTER"); return v + 0 || 0; };
const real = s => { if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s)) return +s; const m = /^([+-]?)(?:(inf|infinity)|nan)$/i.exec(s); if (!m) bad("INVALID_CHARACTER"); return m[2] ? m[1] === "-" ? -Infinity : Infinity : NaN; };
const endless = s => /^infinity$/i.test(s) ? Infinity : /^-infinity$/i.test(s) ? -Infinity : U;
const utc = (y, mo, d, h = 0, mi = 0, s = 0, ms = 0) => { const t = new Date(0); t.setUTCFullYear(y, mo - 1, d); return t.setUTCHours(h, mi, s, ms); };
const moment = s => {
  const m = /^(\d{4,7})-(\d\d)-(\d\d)(?: (\d\d):(\d\d):(\d\d)(?:\.(\d{1,6}))?)?(?:([+-])(\d\d)(?::([0-5]\d)(?::([0-5]\d))?)?)?( BC)?$/.exec(s);
  if (!m) return NaN;
  const t = utc(m[12] ? 1 - m[1] : +m[1], +m[2], +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0), m[7] ? Math.floor(+m[7].padEnd(6, "0") / 1000) : 0);
  return m[8] ? t - (m[8] === "-" ? -1 : 1) * (+m[9] * 3600 + +(m[10] ?? 0) * 60 + +(m[11] ?? 0)) * 1000 : t;
};
const day = s => { if (s === "") return null; const far = endless(s); return far ?? new Date(moment(s)); };
const hexBytes = s => { if (!s.startsWith("\\x")) bad("UNSUPPORTED_BYTEA_FORMAT"); const n = s.length - 2 >> 1, b = Buffer.from(s.slice(2, 2 + 2 * n), "hex"); if (b.length < n) bad("INVALID_BYTE_SEQUENCE"); return b; };
const parsed = s => s === "" ? null : JSON.parse(s);
const plainText = s => s;
function fromText(t, bigint) {
  switch (t) {
    case T.int2: case T.int4: return s => whole(s, -2147483648, 2147483647);
    case T.cid: case T.xid: case T.oid: return s => whole(s, 0, 4294967295);
    case T.int8: if (!bigint) return plainText; return s => { if (!/^[+-]?\d+$/.test(s)) bad("INVALID_CHARACTER"); const v = BigInt(s[0] === "+" ? s.slice(1) : s); if (BigInt.asIntN(64, v) !== v) bad("INVALID_CHARACTER"); return v; };
    case T.float4: case T.float8: return real;
    case T.json: case T.jsonb: return parsed;
    case T.bool: return s => s[0] === "t";
    case T.date: case T.timestamp: case T.timestamptz: return day;
    case T.bytea: return hexBytes;
  }
  const e = ELEMENT.get(t);
  return e === U ? plainText : s => list(s, fromText(e, bigint), t === BOXES ? ";" : ",");
}
// "{1,NULL,{2}}", with what the bounds are before it when they are not the usual ones
function list(s, one, comma) {
  const no = () => bad("UNSUPPORTED_ARRAY_FORMAT"), next = () => i < s.length ? s[i++] : no();
  let i = 0;
  if (s[0] === "[") { i = s.indexOf("=") + 1; if (!i) no(); }
  const level = depth => {
    if (depth > 6 || next() !== "{") no();
    const r = [];
    if (s[i] === "}") { i++; return r; }
    for (;;) {
      const c = s[i];
      if (c === "{") r.push(level(depth + 1));
      else if (c === '"') {
        let o = "", from = ++i;
        for (;;) { const d = s[i]; if (d === U) no(); if (d === '"') { o += s.slice(from, i++); break; } if (d === "\\") { if (i + 1 >= s.length) no(); o += s.slice(from, i); from = i + 1; i += 2; } else i++; }
        r.push(one(o));
      } else {
        const from = i;
        while (i < s.length && s[i] !== comma && s[i] !== "}") i++;
        if (i === from || i >= s.length) no();
        const w = s.slice(from, i);
        r.push(w === "NULL" ? null : one(w));
      }
      const d = next();
      if (d === "}") return r;
      if (d !== comma) no();
    }
  };
  const r = level(1);
  if (i !== s.length) no();
  return r;
}
const sized = (k, code, f) => (b, s, e) => { if (e - s !== k) bad(code); return f(b, s); };
const micros = (b, s) => { const v = b.readBigInt64BE(s); if (v === 9223372036854775807n) return Infinity; if (v === -9223372036854775808n) return -Infinity; return new Date(Number(v >= 0n ? v / 1000n : -((999n - v) / 1000n)) + EPOCH); };
const ITEMS = new Map([[T.int2, [2, (b, s) => b.readInt16BE(s)]], [T.int4, [4, (b, s) => b.readInt32BE(s)]], [T.float4, [4, (b, s) => b.readFloatBE(s)]], [T.float8, [8, (b, s) => b.readDoubleBE(s)]]]);
const listBytes = t => (b, s, e) => {
  const no = () => bad("INVALID_BINARY_DATA"), need = k => { if (e - s < k) no(); s += k; return s - k; }, n = b.readUInt32BE(need(4));
  need(4);
  if (b.readUInt32BE(need(4)) !== t || n > 6) no();
  const dims = [], [size, one] = ITEMS.get(t);
  for (let i = 0; i < n; i++) { const k = b.readInt32BE(need(4)); if (k <= 0) no(); dims.push(k); need(4); }
  if (n <= 1 && (t === T.int4 || t === T.float4) && e - s === 8 * (dims[0] ?? 0)) {
    let plain = true;
    for (let i = s; i < e; i += 8) if (b.readInt32BE(i) !== 4) { plain = false; break; }
    if (plain) { const r = new (t === T.int4 ? Int32Array : Float32Array)((e - s) / 8); for (let i = 0; i < r.length; i++) r[i] = one(b, s + i * 8 + 4); return r; }
  }
  const level = d => {
    if (d >= dims.length) return [];
    const k = dims[d], r = [];
    if (k > (e - s) / 4) no();
    for (let i = 0; i < k; i++) if (d + 1 < dims.length) r.push(level(d + 1)); else { const z = b.readInt32BE(need(4)); if (z === size) r.push(one(b, need(size))); else if (z === -1) r.push(null); else no(); }
    return r;
  };
  const r = level(0);
  if (s !== e) no();
  return r;
};
const copied = (b, s, e) => Buffer.from(b.subarray(s, e));
function fromBytes(t) {
  switch (t) {
    case T.bool: return (b, s, e) => e > s && b[s] === 1;
    case T.int4: return sized(4, "UNSUPPORTED_INTEGER_SIZE", (b, s) => b.readInt32BE(s));
    case T.float4: return sized(4, "INVALID_BINARY_DATA", (b, s) => b.readFloatBE(s));
    case T.float8: return sized(8, "INVALID_BINARY_DATA", (b, s) => b.readDoubleBE(s));
    case T.timestamp: case T.timestamptz: return sized(8, "INVALID_BINARY_DATA", micros);
    case T.bytea: return copied;
    case T.text: case T.varchar: case T.bpchar: case T.name: case T.char: return (b, s, e) => text(b, s, e);
    case T.json: return (b, s, e) => parsed(text(b, s, e));
    case 1005: return listBytes(T.int2); case 1007: return listBytes(T.int4); case 1021: return listBytes(T.float4); case 1022: return listBytes(T.float8);
  }
  return () => bad("UNKNOWN_FORMAT_CODE");
}
const reader = (f, how, bigint) => { const t = f.type > 65535 ? T.text : f.type; if (f.binary || binary(t, how)) return fromBytes(t); const g = fromText(t, bigint); return g === plainText ? text : (b, s, e) => g(text(b, s, e)); };

// ---- the parameters
const isText = v => typeof v === "string" || typeof v === "object" && v !== null && cls(v) === 6, none = v => v === U || v === null;
const isBuffer = v => ArrayBuffer.isView(v) || v instanceof ArrayBuffer || v instanceof SharedArrayBuffer, isBytes = v => isBuffer(v) && !(v instanceof Int32Array);
const isList = v => Array.isArray(v) || v instanceof Int32Array, isDate = v => typeof v === "object" && v !== null && cls(v) === 8;
const ambiguous = k => { throw arg(k + " object is ambiguous and cannot be used as a PostgreSQL type"); };
// the type that goes with a value, 0 when the server is to say it
function typeOf(v) {
  switch (typeof v) {
    case "number": return !Number.isSafeInteger(v) || O.is(v, -0) ? T.float8 : v >= -2147483648 && v <= 2147483647 ? T.int4 : T.int8;
    case "boolean": return T.bool;
    case "bigint": return BigInt.asIntN(64, v) === v ? T.int8 : T.numeric;
    case "object": break;
    default: return 0;
  }
  if (isText(v) || isDate(v)) return 0;
  if (isBytes(v)) return T.bytea;
  const k = cls(v);
  if (k === 5) ambiguous("Number");
  if (k === 4) ambiguous("Boolean");
  if (k !== 0 && k !== 1 && k !== 2 && k !== 3 && k !== 20 && !(v instanceof URL)) throw arg("Unknown object is not a valid PostgreSQL type");
  return 0;
}
// a toString of its own, not the one that all objects have
const speaks = v => { for (let p = v; p !== null && p !== Object.prototype; p = O.getPrototypeOf(p)) if (O.hasOwn(p, "toString")) return typeof v.toString === "function"; return false; };
const asked = values => { for (let i = 0; i < values.length; i++) { const v = values[i]; if (v === null || typeof v !== "object" && typeof v !== "function" || isText(v) || isDate(v) || isBytes(v)) continue; if (isList(v) || speaks(v)) return true; } return false; };
const jsonText = v => String(JSON.stringify(v));
// what goes out as text in place of a value, or undefined
function spelled(v, t, i, prepared) {
  if (none(v)) return U;
  if (isText(v)) return prepared && isJSON(t) ? jsonText(v) : typeof v === "string" ? U : String(v);
  if (t === T.bytea) { if (isBuffer(v)) return U; throw arg("Query parameter $" + (i + 1) + " of type bytea must be a Buffer, TypedArray, ArrayBuffer or string. Received " + N.received(v)); }
  if (typeof v !== "object" && typeof v !== "function" || isDate(v)) return U;
  if (!isJSON(t)) {
    const e = ELEMENT.get(t);
    if (isList(v) && e !== U) return arrayLiteral(v, isJSON(e) ? 1 : t === BOXES ? 2 : 0);
    if (isList(v) || speaks(v)) return String(v);
  }
  return jsonText(v);
}

// ---- a statement as the server knows it
const UNPARSED = 0, PARSING = 1, PREPARED = 2, FAILED = 3;
class Statement {
  constructor(id, declared) { this.name = id === U ? "" : "P" + id; this.declared = declared; this.told = []; this.state = UNPARSED; this.stored = false; this.error = null; this.uses = 0; this.text = ""; this.used = 0; this.set([]); }
  set(fields) { this.fields = fields; this.columns = new Columns(fields.map(f => f.name)); this.readers = null; this.said = null; }
  accepts(types) { return types.length === this.declared.length && types.every((t, i) => t === null || t === this.declared[i] || this.declared[i] === 0 && this.told[i] === t); }
  get types() { return this.told.length ? this.told : this.declared; }
  fail(error) { this.state = FAILED; this.error = error; }
  // the readers of its columns, which are the same for all rows of a query
  how(formats, bigint) { const r = this.readers; if (r && r.formats === formats && r.bigint === bigint) return r.list; const list = this.fields.map(f => reader(f, formats, bigint)); this.readers = { formats, bigint, list }; return list; }
}
const describe = (query, types, fields) => described(query, types, ["name", "type", "table", "number"], fields.map(f => [f.name, f.type, f.table, f.number]));
class Cache {
  constructor() { this.map = new Map(); this.size = 0; this.clock = 0; this.gone = []; this.next = 0; }
  find(query, fits) { const s = this.map.get(query)?.find(fits); if (s) s.used = ++this.clock; return s; }
  take(query, types) { return this.find(query, s => s.accepts(types)) ?? this.add(query, types.map(t => t ?? 0)); }
  add(query, declared) { const s = new Statement(this.next++, declared), l = this.map.get(query); s.text = query; s.used = ++this.clock; this.size++; if (l) l.push(s); else this.map.set(query, [s]); return s; }
  remove(s) { const l = this.map.get(s.text), i = l ? l.indexOf(s) : -1; if (i < 0) return false; l.splice(i, 1); if (!l.length) this.map.delete(s.text); this.size--; return true; }
  discard(s) { if (this.remove(s)) this.gone.push(s); }
  replace(query, old) { this.discard(old); const s = this.find(query, x => x.declared.length === old.declared.length && x.declared.every((t, i) => t === old.declared[i])); if (s) { if (s.state === UNPARSED) return s; this.discard(s); } return this.add(query, old.declared.slice()); }
  // one that the server need not keep
  evict() {
    const i = this.gone.findIndex(s => !s.uses);
    if (i >= 0) return this.gone.splice(i, 1)[0];
    if (this.size <= 1024) return null;
    let old = null;
    for (const l of this.map.values()) for (const s of l) if (!s.uses && (!old || s.used < old.used)) old = s;
    if (old) this.remove(old);
    return old;
  }
}

// ---- the line of queries of one connection
const QUEUED = 0, PREPARING = 1, BINDING = 2, RUNNING = 3, ANSWERED = 4;
const DELIVER = 0, CANCELLING = 1, OWES = 2, FAILS = 3, SKIP = 4;
const QUERY = 1, PARSE = 2, BIND = 3, CANCELED = 1, STALE = 2;
class Entry {
  constructor(query, statement, simple, first) { this.query = query; this.statement = statement; statement.uses++; this.simple = simple; this.first = first; this.stage = QUEUED; this.describing = false; this.reply = DELIVER; this.owed = false; this.retried = false; this.on = true; }
  get rejected() { const r = this.reply; return r === FAILS || r === SKIP || r === OWES && this.owed; }
}
class Pipeline {
  constructor(many) { this.queue = []; this.written = 0; this.many = many; this.parsing = false; this.cancels = false; this.status = 73; }
  push(e) { if (e.simple) { e.statement.state = PARSING; e.statement.stored = false; } this.queue.push(e); return e; }
  #left(e) { e.on = false; e.statement.uses--; return e; }
  pop() { const e = this.queue.shift(); if (this.written) this.written--; return e && this.#left(e); }
  head() { return this.queue[0] ?? bad("EXPECTED_REQUEST"); }
  get busy() { return this.queue.length > 0 || this.cancels; }
  get inTransaction() { return this.status !== 73 || this.queue.length > 0 && this.queue[0].rejected; }
  live(e) { return e.on && !e.rejected; }
  running(e) { return this.queue[0] === e && e.stage !== QUEUED; }
  #unwritten() { if (this.cancels || this.written && this.queue[this.written - 1]?.reply === OWES) return null; const e = this.queue[this.written]; return e && e.stage === QUEUED ? e : null; }
  // what can be written next: [the entry, the step, or 0 when it only has to go]
  next(waiting) {
    const e = this.#unwritten(), s = e?.statement, idle = this.written === 0;
    if (!e) return null;
    if (e.rejected || s.state === FAILED) return [e, 0];
    if (e.simple) return idle ? [e, QUERY] : null;
    if (s.state === PARSING) return null;
    if (s.state === PREPARED) return idle || this.many && !this.parsing && waiting < PIPE && !this.queue[0].simple ? [e, BIND] : null;
    return idle ? [e, PARSE] : null;
  }
  wrote(e, step) {
    if (this.#unwritten() !== e) return false;
    if (step === PARSE) { e.statement.state = PARSING; this.parsing = true; }
    e.describing = step === PARSE;
    e.stage = step === QUERY ? RUNNING : step === PARSE && e.first ? PREPARING : BINDING;
    if (e.stage !== PREPARING) this.written++;
    return true;
  }
  unqueue(e) { const i = this.queue.indexOf(e, this.written); if (i < 0) return null; this.queue.splice(i, 1); return this.#left(e); }
  reject(e) { if (!e.on || e.rejected) return false; if (e.reply === OWES) e.owed = true; else e.reply = SKIP; return true; }
  executed() { const h = this.head(); if (!this.written) bad("UNEXPECTED_MESSAGE"); return h.rejected ? null : h; }
  parsed() { const s = this.head().statement; if (s.state === PARSING) { if (s.declared.length) s.stored = true; else { s.state = PREPARED; this.parsing = false; } } }
  parameters(types) { const s = this.head().statement; s.told = types; if (s.state === PARSING) { s.state = PREPARED; this.parsing = false; } }
  rows() { const h = this.head(); if (h.stage === PREPARING || h.stage === BINDING) h.describing = false; }
  bound() { const h = this.head(); if (h.stage === PREPARING) h.describing = false; else if (h.stage === BINDING) h.stage = RUNNING; }
  ready(status) { this.status = status; this.parsing = false; const h = this.queue[0]; if (!h) return null; if (h.rejected || h.stage === ANSWERED) return this.pop(); if (h.stage === PREPARING) h.stage = QUEUED; return null; }
  // the head failed: { retry, cancelled } or { keep: whether the error is its own, cached: what becomes of the statement }
  failed(kind, error, replace) {
    const h = this.queue[0];
    if (!h) return null;
    const s = h.statement;
    let cached = "";
    const lost = stored => { if (kind === CANCELED) { s.state = UNPARSED; s.stored = stored; return; } s.fail(error); if (s.name) cached = stored ? "close" : "forget"; };
    if (s.state === PARSING) lost(s.stored);
    else if (s.state === PREPARED && h.stage === BINDING && kind === STALE && s.name) {
      if (this.written === 1 && this.status === 73 && !h.retried) { const n = replace(h); s.uses--; n.uses++; h.statement = n; h.stage = PREPARING; h.describing = false; h.retried = true; this.written = 0; return { h, retry: true, cancelled: h.reply === CANCELLING }; }
      cached = "close";
    } else if (s.state === PREPARED && h.describing && (h.stage === PREPARING || h.stage === BINDING)) lost(true);
    const keep = !h.rejected;
    if (keep) h.reply = FAILS;
    return { h, keep, cached };
  }
  // null, "out" when it was not sent yet, or "sent" or "asked": whether the server may run it
  cancel(e) {
    if (!e.on || e.reply === FAILS) return null;
    const i = this.queue.indexOf(e), owed = e.reply === OWES ? e.owed : e.reply === SKIP;
    if (e.stage === QUEUED) { this.queue.splice(i, 1); this.#left(e); return "out"; }
    e.reply = OWES; e.owed = owed;
    return i < this.written ? "sent" : "asked";
  }
  toStop() { const h = this.queue[0]; if (!h || h.reply !== OWES || this.cancels) return null; for (let i = 0; i < this.written && i < this.queue.length; i++) if (this.queue[i].reply !== OWES) return null; return h; }
  dialed() { this.cancels = true; const h = this.queue[0]; if (h) h.reply = h.rejected ? SKIP : CANCELLING; }
}

// ---- messages to the server
const message = (out, tag, write) => { out.u8(tag); out.u32(0); const from = out.n - 4; const at = from - out.at; write(out); const start = out.at + at; out.b.writeInt32BE(out.n - start, start); };
const word = (out, s) => { out.text(s); out.zero(); };
const closing = (out, name) => message(out, 67, o => { o.u8(83); word(o, name); });
const SYNC = new Uint8Array([83, 0, 0, 0, 4]), RUN = new Uint8Array([69, 0, 0, 0, 9, 0, 0, 0, 0, 0, 83, 0, 0, 0, 4]);

// ---- the login
const PENDING = 0, SENT = 1, FIRST = 2, FINAL = 3, VERIFIED = 4, OK = 5;
const DIGESTS = { "2.16.840.1.101.3.4.2.4": 4, "2.16.840.1.101.3.4.2.1": 5, "2.16.840.1.101.3.4.2.2": 6, "2.16.840.1.101.3.4.2.3": 7 };
// the hash of the server's certificate by which it is known to be the one of this connection (RFC 5929)
function endPoint(c) {
  const keys = K();
  let a = keys.SIGS[c.sigOid]?.[0];
  if (a === 0) { const h = c.sigArg && keys.kids(c.raw, c.sigArg).find(x => x[0] === 0xa0); a = h ? DIGESTS[keys.oid(c.raw, keys.kids(c.raw, keys.kids(c.raw, h)[0])[0])] ?? 5 : 5; }
  return a === U || a === null ? null : keys.digest(a === 3 || a < 0 ? 5 : a, c.raw);
}
const mark = "\0", b64 = b => Buffer.from(b).toString("base64");
class Refused { constructor(code, message) { this.code = code; this.message = message; } }
const refuse = (code, m) => { throw new Refused(code, m); };

class PostgresSQLConnection extends Link {
  constructor(set, who, hooks, unnamed) {
    super(set);
    this.who = who; this.hooks = hooks; this.unnamed = unnamed; this.phase = "dial"; this.auth = PENDING; this.scram = null; this.wasSasl = false; this.told = false;
    this.pipeline = new Pipeline(!unnamed && !/^(?:1|true)$/.test(G.process.env.BUN_FEATURE_FLAG_DISABLE_SQL_AUTO_PIPELINING ?? ""));
    this.statements = new Cache(); this.key = null; this.rest = null; this.writing = false; this.notify = null; this.copied = []; this.stopped = false; this.cancels = null; this.tlsOn = false;
  }
  // ---- what bun:sql calls
  close() {
    if (this.phase === "ready") this.shut(); else if (this.phase !== "closed") this.fail("Connection closed", "CONNECTION_CLOSED");
    N.flushes.delete(this); this.queued = false;
    this.out.clear();
  }
  flush() { this.later(); }
  hold() { this.taking(true); }
  unhold() { this.taking(false); }
  ref() { this.keep = true; this.refer(true); }
  get inTransaction() { return this.pipeline.inTransaction; }
  get sasl() { return this.#sasl(); }
  set onnotification(f) { this.notify = f; }

  // ---- what the connection calls
  #sasl() { return this.phase === "start" ? this.auth >= FIRST && this.auth <= VERIFIED : this.phase === "closed" && this.wasSasl; }
  stage() { const p = this.phase; return p === "ready" ? 1 : p === "closed" ? 0 : p === "start" || p === "cancel" ? " (sent startup message, but never received response)" : ""; }
  get busy() { return this.pipeline.busy; }
  opened() {
    this.refer(true);
    if (this.set.mode === MODES.DISABLE) this.#start();
    else { this.phase = "ssl"; this.out.bytes(new Uint8Array([0, 0, 0, 8, 4, 210, 22, 47])); this.push(); }
  }
  secured() { if (this.phase === "tls") this.#start(); }
  timedOut(kind, m) { this.failWith(wrong(m, ["IDLE", "CONNECTION", "LIFETIME"][kind] + "_TIMEOUT")); }
  retiring() { if (this.hooks.retire) call(this.hooks.retire); }
  lost(connected) { if (!connected) this.fail("Failed to connect", "CONNECTION_REFUSED"); else if (this.phase === "ready" || this.phase === "closed") this.fail("Connection closed", "CONNECTION_CLOSED"); else this.fail("Connection closed before the connection was established", "CONNECTION_FAILED"); }
  flushes() { if (this.phase !== "ready" || this.full) return; this.#drain(); if (this.phase === "ready" && !this.full && this.out.size) this.later(); }
  drained() {
    if (this.phase === "ssl") { this.push(); return; }
    if (this.phase === "tls") return;
    this.#drain();
    if (this.full) return;
    const q = this.#copying("writeOpen");
    if (q) call(q.copyTo);
  }
  #start() {
    this.startLife();
    if (this.cancels) {
      const packet = this.cancels.session.packetFor(this.cancels.entry);
      if (!packet) { this.fail("Connection closed", "CONNECTION_CLOSED"); return; }
      this.phase = "cancel"; this.out.bytes(packet);
    } else {
      this.again();
      this.phase = "start";
      const o = this.out, from = o.n - o.at, w = this.who;
      o.u32(0); o.u32(196608);
      word(o, "user"); word(o, w.user); word(o, "database"); word(o, w.database || w.user); o.text("client_encoding\0UTF8\0DateStyle\0ISO, MDY\0" + w.options); o.zero();
      o.b.writeInt32BE(o.n - o.at - from, o.at + from);
    }
    this.#drain();
  }
  #drain() {
    const had = this.busy;
    this.push();
    if (!this.full) { this.advance(); this.push(); }
    if (!this.busy) { if (had) this.again(); this.#refs(); }
  }
  #refs() { if (this.phase !== "ready") return; this.refer(this.keep || !(this.stopped || !this.busy && !this.out.size)); }
  fail(m, code) { this.failWith(wrong(m, code)); }
  failWith(error) {
    this.stopTimers();
    if (this.phase === "closed") return;
    const asked = this.phase === "cancel" && !this.out.size;
    this.wasSasl = this.#sasl(); this.phase = "closed";
    const f = this.hooks.close;
    this.hooks.close = null;
    this.shut();
    if (f) call(f, error);
    for (let e; (e = this.pipeline.pop());) this.#end(e, error);
    const c = this.cancels;
    if (c) { this.cancels = null; c.session.cancelEnded(c.entry, asked); }
  }

  // ---- queries
  enqueue(q, types, simple, first) {
    const s = !simple && !this.unnamed ? this.statements.take(q.query, types) : new Statement(U, types.map(t => t ?? 0));
    return { session: this, entry: this.pipeline.push(new Entry(q, s, simple, first)) };
  }
  begun() { this.refer(true); this.advance(); this.again(); this.later(); this.#refs(); }
  #end(e, error) { const q = e.query, kept = e.reply === FAILS ? q.pending : U; q.place = null; error = kept ?? error; if (error !== U) q.reject(error); }
  reject(e, error) { if (this.pipeline.reject(e)) e.query.reject(error); }
  #drop(e, error) { if (this.pipeline.unqueue(e)) this.#end(e, error); }
  advance() {
    if (this.writing) return;
    this.writing = true;
    try { while (this.phase === "ready" && !this.full && this.#writeNext()); } finally { this.writing = false; }
  }
  #writeNext() {
    const n = this.pipeline.next(this.out.size);
    if (!n) return false;
    const [e, step] = n, q = e.query, s = e.statement;
    if (!step) { this.#drop(e, s.error ? s.error() : U); return true; }
    const binds = step === BIND || step === PARSE && !e.first;
    if (binds && !q.staged) {
      q.staged = true;
      this.later();
      try { const v = q.values; for (let i = 0; i < v.length; i++) { const w = spelled(v[i], s.types[i] ?? T.text, i, s.name !== ""); if (w !== U) v[i] = w; } } catch (x) { this.#drop(e, x); return true; }
      return true;
    }
    const o = this.out;
    if (step === PARSE) for (let x; (x = this.statements.evict());) closing(o, x.name);
    const from = o.size;
    try {
      if (step === QUERY) message(o, 81, o => word(o, q.query));
      else {
        let how = TEXT;
        if (step === PARSE && s.stored) closing(o, s.name);
        if (step === PARSE || !s.name) message(o, 80, o => { word(o, s.name); word(o, q.query); o.u16(s.declared.length); for (const t of s.declared) o.u32(t); });
        if (step === PARSE) message(o, 68, o => { o.u8(83); word(o, s.name); });
        if (step === PARSE && e.first) o.bytes(SYNC);
        else {
          if (step === BIND && s.name && s.fields.length) how = q.mode === 2 ? RAW : DECODED;
          q.formats = how;
          this.#bind(s, q.values, how);
        }
      }
    } catch (x) { if (!(x instanceof Bad)) throw x; this.fail("Failed to write query", x.code); return false; }
    if (!this.pipeline.wrote(e, step)) o.n = o.at + from;
    return true;
  }
  #bind(s, values, how) {
    const types = s.types, n = types.length;
    message(this.out, 66, o => {
      o.zero(); word(o, s.name);
      if (n > 65535) bad("TOO_MANY_PARAMETERS");
      o.u16(n);
      const codes = o.size;
      for (let i = 0; i < n; i++) o.u16(0);
      o.u16(n);
      for (let i = 0; i < values.length; i++) {
        const v = values[i], t = i < n ? types[i] > 65535 ? T.text : types[i] : T.text;
        if (none(v)) { o.u32(-1); continue; }
        let b = true;
        if (t === T.bool && typeof v === "boolean") { o.u32(1); o.u8(+v); }
        else if (t === T.int4 && typeof v === "number" && (v | 0) === v && !O.is(v, -0)) { o.u32(4); o.u32(v); }
        else if (t === T.float8 && typeof v === "number") { o.u32(8); o.room(8); o.b.writeDoubleBE(v, o.n); o.n += 8; }
        else if (t === T.bytea && isBuffer(v)) { const x = N.bytesOf(v); o.u32(x.length); o.bytes(x); }
        else if ((t === T.timestamp || t === T.timestamptz) && isDate(v) && !isNaN(v)) { o.u32(8); o.room(8); o.b.writeBigInt64BE(BigInt(Date.prototype.getTime.call(v) - EPOCH) * 1000n, o.n); o.n += 8; }
        else { b = false; const at = o.size; o.u32(0); const k = o.text(isDate(v) ? dateText(v, t) : String(v)); o.b.writeInt32BE(k, o.at + at); }
        if (b) o.b[o.at + codes + i * 2 + 1] = 1;
      }
      const f = s.fields;
      if (f.some(x => binary(x.type, how))) { o.u16(f.length); for (const x of f) o.u16(+binary(x.type, how)); } else o.u16(0);
    });
    this.out.bytes(RUN);
  }

  // ---- cancelling
  cancelled(sent) { return wrong("Query cancelled", "QUERY_CANCELLED", sent ? { hint: "The server has received the query and may still run it. Its result is discarded." } : U); }
  cancel(e) {
    const p = this.pipeline;
    if (!p.live(e)) return;
    e.query.cancelCopy();
    const r = p.cancel(e);
    if (r === "out") { this.#end(e, this.cancelled()); this.advance(); this.again(); this.later(); this.#refs(); this.retire(); } else if (r) {
      this.#stopHead();
      if (r === "sent" && p.running(e) && e.reply === CANCELLING) return;
      this.reject(e, this.cancelled(r === "sent"));
    }
  }
  #stopHead() { const h = this.pipeline.toStop(); if (h && this.#dialCancel(h)) this.pipeline.dialed(); }
  #dialCancel(entry) {
    const s = this.sock;
    if (!this.key || !s || s.readyState === -1) return false;
    const host = this.path ? "" : s.remoteAddress, port = this.path ? 0 : s.remotePort;
    if (!this.path && (!host || !port)) return false;
    const mode = !this.tlsOn ? MODES.DISABLE : this.set.mode === MODES.PREFER ? MODES.REQUIRE : this.set.mode;
    const c = new PostgresSQLConnection({ ...this.set, mode, idle: 0, life: 0, connection: this.set.connection ? Math.min(this.set.connection, 5000) : 5000 }, { user: "", password: "", scram: "", database: "", options: "", binding: this.who.binding }, {}, false);
    c.cancels = { session: this, entry };
    c.again();
    c.dial(host, port, this.path);
    return true;
  }
  packetFor(e) { if (this.phase === "ready" && !this.pipeline.running(e) || !this.key) return null; const b = Buffer.alloc(16); b.writeInt32BE(16, 0); b.writeInt32BE(80877102, 4); b.set(this.key, 8); return b; }
  cancelEnded(e, asked) {
    this.pipeline.cancels = false;
    if (this.phase !== "ready") return;
    if (!asked && this.pipeline.running(e)) this.reject(e, this.cancelled(true));
    this.#stopHead(); this.#drain(); this.again(); this.#refs(); this.retire();
  }

  // ---- what comes in
  came(b) {
    if (this.phase === "cancel") { this.fail("Connection closed", "CONNECTION_CLOSED"); return; }
    this.reading = true;
    try { this.#read(b); } catch (e) {
      if (e instanceof Bad) this.fail("Failed to read data", e.code); else if (e instanceof Refused) this.fail(e.message, e.code); else { this.reading = false; throw e; }
    }
    this.#stopHead();
    if (!this.#copyOut()) this.#flow(false);
    if (this.phase === "ready" && !this.told) { this.told = true; const f = this.hooks.open; this.hooks.open = null; if (f) call(f, null, this); }
    this.#refs();
    this.reading = false;
    if (this.phase === "ready") this.again();
  }
  #read(b) {
    if (this.phase === "ssl") {
      if (b[0] === 83) { this.phase = "tls"; this.tlsOn = true; try { this.startTLS(); } catch { this.fail("Failed to upgrade to TLS", "TLS_UPGRADE_FAILED"); } }
      else if (b[0] !== 78) bad("UNEXPECTED_MESSAGE");
      else if (this.set.mode === MODES.PREFER) this.#start();
      else refuse("TLS_NOT_AVAILABLE", "Server does not support SSL");
      return;
    }
    if (this.rest) { b = Buffer.concat([this.rest, b]); this.rest = null; }
    let at = 0;
    while (this.phase !== "closed") {
      if (b.length - at < 5) break;
      const k = b.readUInt32BE(at + 1);
      if (k < 4 || k > 2147483647) bad("INVALID_MESSAGE_LENGTH");
      if (b.length - at - 1 < k) break;
      const end = at + 1 + k;
      if (this.#message(b[at], b, at + 5, end) !== end && this.phase !== "closed") bad("INVALID_MESSAGE");
      at = end;
    }
    if (at < b.length) this.rest = at || b.length < b.buffer.byteLength ? Buffer.from(b.subarray(at)) : b;
  }
  // one message, from S to E: where its reading ended
  #message(tag, b, s, e) {
    const p = this.pipeline, only = () => { if (e !== s) bad("INVALID_MESSAGE"); };
    switch (tag) {
      case 68: return this.#row(b, s, e);
      case 100: if (this.#copying("readOpen")) this.copied.push(Buffer.from(b.subarray(s, e))); return e;
      case 83: return string(b, string(b, s, e)[1], e)[1];
      case 90:
        if (e === s) bad("INVALID_MESSAGE");
        this.#ready(b[s]);
        return s + 1;
      case 67: { if (!p.executed()) return e; const [t, n] = string(b, s, e); this.#result(t); return n; }
      case 73: only(); if (p.executed()) this.#result(""); return e;
      case 49: only(); p.parsed(); return e;
      case 50: case 110: only(); p.bound(); return e;
      case 51: only(); return e;
      case 116: {
        if (e - s < 2) bad("INVALID_MESSAGE");
        const n = b.readUInt16BE(s), l = [];
        if (n * 4 > e - s - 2) bad("INVALID_MESSAGE");
        for (let i = 0; i < n; i++) l.push(b.readUInt32BE(s + 2 + i * 4));
        p.parameters(l);
        return s + 2 + n * 4;
      }
      case 84: return this.#fields(b, s, e);
      case 82: this.#login(b, s, e); return e;
      case 75: if (e - s !== 8) bad("INVALID_BACKEND_KEY_DATA"); this.key = Buffer.from(b.subarray(s, e)); return e;
      case 69: this.#error(notes(b, s, e)); return e;
      case 78: notes(b, s, e); return e;
      case 71: case 72: this.#copy(tag === 71); return e;
      case 99: { this.#copyOut(); const q = this.#copying("readOpen"); if (q) q.copy = "read"; return e; }
      case 87: this.fail("Streaming replication is not supported", "COPY_NOT_SUPPORTED"); return e;
      case 65: {
        if (e - s < 4) bad("INVALID_MESSAGE");
        const [channel, n] = string(b, s + 4, e), [load, m] = string(b, n, e);
        if (m === e && typeof this.notify === "function") call(this.notify, channel, load);
        return m;
      }
    }
    return e;
  }
  #row(b, s, e) {
    const h = this.pipeline.executed();
    if (!h) return e;
    if (e - s < 2) bad("INVALID_MESSAGE");
    const q = h.query, st = h.statement, fields = st.fields.length, n = b.readUInt16BE(s), cells = [], raw = q.mode === 2, how = raw ? null : st.how(q.formats, q.bigint);
    s += 2;
    let wrongCell = U, failed = false;
    for (let i = 0; i < n; i++) {
      if (e - s < 4) bad("INVALID_MESSAGE");
      const k = b.readUInt32BE(s);
      s += 4;
      const nil = k === 4294967295;
      if (!nil && k > e - s) bad("INVALID_MESSAGE");
      const to = nil ? s : s + k;
      if (i >= fields) { s = to; break; }
      try { cells.push(nil ? null : raw ? copied(b, s, to) : how[i](b, s, to)); } catch (x) { wrongCell = x; failed = true; s = e; break; }
      s = to;
    }
    if (failed) { this.reject(h, wrongCell instanceof Bad ? wrong("Failed to read data", wrongCell.code, { hint: "The query may have run on the server. The client could not decode a value in its result. Cast that column to text, or use .raw()." }) : wrongCell); return e; }
    while (cells.length < fields) cells.push(null);
    const row = q.mode === 0 ? st.columns.row(cells) : cells;
    if (q.pending) Array.prototype.push.call(q.pending, row); else q.pending = [row];
    return s;
  }
  #result(tag) { const h = this.pipeline.head(); h.stage = ANSWERED; h.query.result(tag, h.statement); }
  #ready(status) {
    if (this.phase !== "ready") { if (this.phase !== "start" || this.auth !== OK) bad("UNEXPECTED_MESSAGE"); this.phase = "ready"; this.refer(false); }
    const e = this.pipeline.ready(status);
    if (e) { if (e.rejected) this.#end(e, U); else { e.query.place = null; e.query.result("", null); } }
    this.advance(); this.retire(); this.later();
  }
  #fields(b, s, e) {
    if (e - s < 2) bad("INVALID_MESSAGE");
    const fields = [], n = b.readUInt16BE(s), h = (s += 2, this.pipeline.head());
    for (let i = 0; i < n; i++) {
      const [name, at] = string(b, s, e);
      if (e - at < 18) bad("INVALID_MESSAGE");
      const f = b.readUInt16BE(at + 16);
      if (f > 1) bad("UNKNOWN_FORMAT_CODE");
      fields.push({ name, table: b.readUInt32BE(at), number: b.readInt16BE(at + 4), type: b.readUInt32BE(at + 6), binary: f === 1 });
      s = at + 18;
    }
    this.pipeline.rows();
    const st = h.statement, rename = this.hooks.names;
    if (st.state === FAILED) return s;
    if (rename) for (const f of fields) {
      try { f.name = String(rename(f.name)); } catch (x) { st.fail(() => x); this.statements.discard(st); this.reject(h, x); return s; }
      if (this.phase !== "ready") return s;
    }
    st.set(fields);
    return s;
  }
  #error(f) {
    const make = () => serverError(f), error = make();
    if (this.phase !== "ready" || f.fatal) { this.failWith(error); return; }
    const kind = f.C === "57014" ? CANCELED : f.C === "26000" || f.C === "0A000" && f.R === "RevalidateCachedQuery" ? STALE : 0;
    const r = this.pipeline.failed(kind, make, h => this.statements.replace(h.query.query, h.statement));
    if (!r) { this.failWith(error); return; }
    if (r.retry) { if (r.cancelled) this.reject(r.h, this.cancelled()); return; }
    if (r.cached === "forget") this.statements.remove(r.h.statement); else if (r.cached === "close") this.statements.discard(r.h.statement);
    if (r.keep) r.h.query.pending = error;
  }
  #login(b, s, e) {
    const auth = this.phase === "start" ? this.auth : this.phase === "ready" ? OK : bad("UNEXPECTED_MESSAGE");
    if (e - s < 4) bad("INVALID_MESSAGE_LENGTH");
    const how = b.readUInt32BE(s), data = b.subarray(s + 4, e), must = this.who.binding === 2, w = this.who, o = this.out;
    const lone = "channel binding required", next = a => { if (this.phase === "start") this.auth = a; };
    if ([0, 2, 3, 7, 9].includes(how) && data.length || [8, 10, 11, 12].includes(how) && !data.length || how === 5 && data.length !== 4) bad("INVALID_MESSAGE_LENGTH");
    if (how === 0) {
      if (auth === FIRST || auth === FINAL) bad("UNEXPECTED_MESSAGE");
      if (must && !(auth === VERIFIED && this.scram.bound)) refuse("CHANNEL_BINDING_REQUIRED", lone + ", but server authenticated client without channel binding");
      next(OK);
    } else if (how === 3 || how === 5) {
      if (auth !== PENDING) bad("UNEXPECTED_MESSAGE");
      if (must) refuse("CHANNEL_BINDING_REQUIRED", lone + " but not supported by server's authentication request");
      // the password as it is, or under MD5, which is no secret to who listens. @deprecated, as Bun has it: servers ask for SCRAM
      const md5 = (...l) => Buffer.from(K().digest(1, ...l.map(x => typeof x === "string" ? new Uint8Array(Buffer.from(x)) : x))).toString("hex");
      message(o, 112, o => word(o, how === 3 ? w.password : "md5" + md5(md5(w.password, w.user), new Uint8Array(data))));
      next(SENT); this.push();
    } else if (how === 10) {
      if (auth !== PENDING) bad("UNEXPECTED_MESSAGE");
      this.#first(text(data).split(mark)); next(FIRST); this.push();
    } else if (how === 11) { const m = serverFirst(text(data)); if (auth !== FIRST) bad("UNEXPECTED_MESSAGE"); this.#prove(m); next(FINAL); this.push(); }
    else if (how === 12) {
      if (auth !== FINAL) bad("UNEXPECTED_MESSAGE");
      if (text(data).slice(2) !== b64(this.scram.signature)) refuse("SASL_SIGNATURE_MISMATCH", "The server did not return the correct signature");
      next(VERIFIED);
    } else if (how === 2 || how === 7 || how === 8 || how === 9) refuse("UNSUPPORTED_AUTHENTICATION_METHOD", (how === 2 ? "Kerberos V5" : how === 9 ? "SSPI" : "GSSAPI") + " authentication is not supported");
    else refuse("UNKNOWN_AUTHENTICATION_METHOD", "Unknown authentication method");
  }
  #first(offers) {
    const binding = this.who.binding, must = binding === 2, plus = offers.includes("SCRAM-SHA-256-PLUS") && binding !== 0, cert = this.tlsOn ? this.peer : U;
    let name = "SCRAM-SHA-256", head = "n,,", hash = null;
    if (!this.tlsOn && must) refuse("CHANNEL_BINDING_REQUIRED", "channel binding required, but SSL not in use");
    if (!this.tlsOn && plus && this.set.mode !== MODES.DISABLE) refuse("CHANNEL_BINDING_FAILED", "server offered SCRAM-SHA-256-PLUS authentication over a non-SSL connection. channelBinding: \"disable\" connects without channel binding");
    if (this.tlsOn && plus) {
      hash = cert && endPoint(cert);
      if (!hash) refuse("CHANNEL_BINDING_FAILED", "could not get the hash of the server's certificate for channel binding: its signature algorithm doesn't specify a digest. Pass channelBinding: \"disable\" to connect without channel binding");
      name += "-PLUS"; head = "p=tls-server-end-point,,";
    } else {
      if (this.tlsOn && must) refuse("CHANNEL_BINDING_REQUIRED", "channel binding is required, but server did not offer an authentication method that supports channel binding");
      if (!offers.includes("SCRAM-SHA-256")) refuse("SASL_NO_KNOWN_MECHANISM", "none of the server's SASL authentication mechanisms are supported");
      if (this.tlsOn && binding === 1) head = "y,,";
    }
    const nonce = b64(K().random(18)), data = head + "n=*,r=" + nonce;
    this.scram = { nonce, head, hash, bound: !!hash, signature: null };
    message(this.out, 112, o => { word(o, name); o.u32(data.length); o.text(data); });
  }
  #prove(m) {
    const a = this.scram, keys = K();
    if (!m.r.startsWith(a.nonce)) bad("INVALID_MESSAGE");
    if (!/^[+-]?\d+$/.test(m.i) || +m.i > 4294967295 || +m.i < 0) bad("INVALID_CHARACTER");
    const n = +m.i;
    if (n < 4096 || n > 10000000) refuse("SASL_ITERATION_COUNT_OUT_OF_RANGE", "SCRAM-SHA-256 iteration count " + n + " is out of range: it must be between 4096 and 10000000");
    if (m.s.length > 2048) bad("INVALID_MESSAGE");
    if (!/^[A-Za-z0-9+/\-_\s]*={0,2}$/.test(m.s)) bad("SASL_SIGNATURE_INVALID_BASE64");
    const salt = new Uint8Array(Buffer.from(m.s, "base64")), bytes = s => new Uint8Array(Buffer.from(s));
    if (salt.length < 1 || salt.length > 1024) bad("INVALID_MESSAGE");
    const salted = new Uint8Array(N.hash.pbkdf2(5, bytes(this.who.scram), salt, n, 32)), c = b64(Buffer.concat([Buffer.from(a.head), a.hash ?? new Uint8Array(0)]));
    const all = bytes("n=*,r=" + a.nonce + ",r=" + m.r + ",s=" + m.s + ",i=" + m.i + ",c=" + c + ",r=" + m.r), mac = (k, x) => keys.hmac(5, k, x);
    a.signature = mac(mac(salted, bytes("Server Key")), all);
    const proof = mac(salted, bytes("Client Key")), sign = mac(keys.digest(5, proof), all);
    for (let i = 0; i < proof.length; i++) proof[i] ^= sign[i];
    message(this.out, 112, o => o.text("c=" + c + ",r=" + m.r + ",p=" + b64(proof)));
  }

  // ---- COPY
  #copying(how) { const h = this.pipeline.queue[0]; return h && h.query.copy === how && !h.rejected ? h.query : null; }
  #copy(writes) {
    const h = this.pipeline.head(), q = h.simple ? this.#copying(writes ? "write" : "read") : null;
    if (q) { q.copy += "Open"; call(q.copyTo); return; }
    if (writes) { message(this.out, 102, o => word(o, "no source stream")); if (!h.simple) this.out.bytes(SYNC); this.push(); }
    this.reject(h, wrong("COPY ... FROM STDIN needs query.writable() and COPY ... TO STDOUT needs query.readable()", "COPY_NOT_SUPPORTED"));
  }
  #copyOut() {
    if (!this.copied.length) return true;
    const b = this.copied.length === 1 ? this.copied[0] : Buffer.concat(this.copied), q = this.#copying("readOpen");
    this.copied = [];
    return !q || call(q.copyTo, new Uint8Array(b)) !== false;
  }
  #flow(on) { if (this.stopped !== on) return; this.stopped = !on; if (on) this.sock?.resume(); else this.sock?.pause(); this.#refs(); }
  flow(on) { this.#flow(on); }
  copyIn(b) {
    for (let i = 0; i < b.length; i += 0x3ffffffa) message(this.out, 100, o => o.bytes(b.subarray(i, i + 0x3ffffffa)));
    if (this.out.size < PIPE) this.later(); else this.push();
    return !this.full;
  }
  copyEnd(why) { message(this.out, why === U ? 99 : 102, o => { if (why !== U) { o.bytes(why); o.zero(); } }); this.push(); }
}
const dateText = (v, t) => { if (isNaN(v)) return "Invalid Date"; const s = Date.prototype.toISOString.call(v); return isJSON(t) ? '"' + s + '"' : t === T.time || t === T.timetz ? s.replace("T", " ") : s; };
const string = (b, s, e) => { const z = b.indexOf(0, s); if (z < 0 || z >= e) bad("INVALID_MESSAGE"); return [text(b, s, z), z + 1]; };
const serverFirst = m => { const r = {}; for (const x of m.split(",")) { if (x.startsWith("m=")) bad("INVALID_MESSAGE"); if (x.length > 2 && "rsi".includes(x[0])) r[x[0]] = x.slice(2); } if (r.r === U || r.s === U || r.i === U) bad("INVALID_MESSAGE"); return r; };
// the fields of an error or of a notice
const notes = (b, s, e) => { const r = { __proto__: null, fatal: false }; while (s < e) { const k = b[s++]; if (!k) break; const [v, n] = string(b, s, e); s = n; const c = String.fromCharCode(k); if (c === "S" || c === "V") { r.S = v; if (v === "FATAL" || v === "PANIC") r.fatal = true; } else r[c] = v; } return r; };
const serverError = f => wrong(f.M || (f.D ? " " + f.D + (f.H ? "\n" + f.H : "") : f.H ? " " + f.H : ""), f.C === "42601" ? "SYNTAX_ERROR" : "SERVER_ERROR", { errno: f.C || U, detail: f.D || U, hint: f.H || U, severity: f.S || U, position: f.P || U, internalPosition: f.p || U, internalQuery: f.q || U, where: f.W || U, schema: f.s || U, table: f.t || U, column: f.c || U, dataType: f.d || U, constraint: f.n || U, file: f.F || U, line: f.L || U, routine: f.R || U });

// ---- a query
const COMMANDS = ["", "INSERT", "DELETE", "UPDATE", "MERGE", "SELECT", "MOVE", "FETCH", "COPY"];
const command = s => { const m = /^([A-Z]+) (?:\S* )?(\d+)$/.exec(s), k = m ? COMMANDS.indexOf(m[1]) : -1; return k > 0 && (k === 1) === (s.split(" ").length === 3) ? [k, +m[2]] : [s, 0]; };
const copies = s => {
  let i = 0;
  for (;;) {
    if (/[\t-\r ;]/.test(s[i] ?? "")) i++;
    else if (s.startsWith("--", i)) { while (i < s.length && s[i] !== "\n" && s[i] !== "\r") i++; }
    else if (s.startsWith("/*", i)) { let d = 0; do { if (i >= s.length) return false; if (s.startsWith("/*", i)) { d++; i += 2; } else if (s.startsWith("*/", i)) { d--; i += 2; } else i++; } while (d); } else break;
  }
  return /^copy(?![\w$\x80-\uffff])/i.test(s.slice(i, i + 5));
};
class PostgresSQLQuery {
  constructor(query, values, pending, bigint, simple) {
    this.query = query; this.values = values; this.pending = pending; this.bigint = bigint; this.simple = simple; this.place = U; this.staged = false; this.formats = TEXT; this.copy = ""; this.copyTo = null;
    this.mode = 0; this.target = U; this.undescribed = [];
  }
  reject(error) { const t = this.target; this.target = U; if (t !== U) call(onReject, t, error); }
  result(tag, statement) {
    const [k, n] = command(tag), last = statement === null, target = this.target, pending = this.pending ?? U;
    let said = null;
    if (!last) { if (statement.name) said = statement.said ??= describe(this.query, statement.told, statement.fields); else { said = this.undescribed.push([statement.told, statement.fields]) - 1; statement.told = []; statement.set([]); } }
    if (last) this.values = this.target = U;
    this.pending = U;
    if (target !== U) call(onResolve, target, pending, k, n, last, said);
  }
  describeResult(i) { const r = this.undescribed[i | 0]; if (!r) return null; this.undescribed[i | 0] = null; return describe(this.query, r[0], r[1]); }
  setPendingValue(v) { this.pending = v; }
  setMode(m) { if (typeof m !== "number") throw E("ERR_INVALID_ARG_TYPE", "mode", "Number", m); m |= 0; if (m < 0 || m > 2) throw E("ERR_INVALID_ARG_TYPE", "mode", "Number", m); this.mode = m; }
  run(c, query) {
    if (!(c instanceof PostgresSQLConnection)) throw arg("connection must be an instance of PostgresSQLConnection");
    if (query === null || typeof query !== "object" && typeof query !== "function") throw arg("Expected query to be a Query for 'run'.");
    let types = [], simple = true, first = false;
    if (!this.simple) {
      for (let i = 0; i < this.values.length; i++) { const v = this.values[i]; types.push(none(v) ? null : typeOf(v)); }
      first = !c.unnamed || asked(this.values);
      if (copies(this.query)) types = []; else { simple = false; first = first && types.length > 0; }
    }
    if (types.length > 65535) throw wrong("query has too many parameters - the PostgreSQL wire protocol supports a maximum of 65535 parameters per query. Try reducing your batch size.", "TOO_MANY_PARAMETERS", { hint: "Reduce the number of rows in your batch insert so that total_rows * columns_per_row does not exceed 65535." });
    if (this.place !== U) throw c.cancelled();
    if (c.phase === "closed") throw wrong("Connection closed", "CONNECTION_CLOSED");
    this.place = c.enqueue(this, types, simple, first);
    this.target = query;
    c.begun();
  }
  cancel() { if (this.place) this.place.session.cancel(this.place.entry); else this.place = null; }
  #seat(how) { const p = this.place; return p && this.copy === how && p.session.pipeline.running(p.entry) && !p.entry.rejected ? p : null; }
  setCopy(f, writes) { this.copyTo = typeof f === "function" ? f : null; this.copy = !this.copyTo ? "" : writes ? "write" : "read"; }
  copyWrite(v) {
    if (typeof v !== "string" && !isBuffer(v)) throw E("ERR_INVALID_ARG_TYPE", "chunk", ["string", "TypedArray", "DataView", "ArrayBuffer"], v);
    const p = this.#seat("writeOpen");
    return !p || p.session.copyIn(typeof v === "string" ? Buffer.from(v) : N.bytesOf(v));
  }
  #endCopy(why) { const p = this.#seat("writeOpen"); if (p) { this.copy = ""; p.session.copyEnd(why); } }
  copyDone() { this.#endCopy(U); }
  copyFail(m) { let b = Buffer.from(String(m)), n = Math.min(b.length, 9995); while (n && n < b.length && (b[n] & 192) === 128) n--; this.#endCopy(b.subarray(0, n)); }
  copyResume() { const p = this.#seat("readOpen"); if (p) p.session.flow(true); }
  cancelCopy() { const p = this.#seat("readOpen"); if (p) { p.session.flow(true); p.session.reject(p.entry, p.session.cancelled()); } }
}

return {
  init(resolve, reject, literal) { onResolve = resolve; onReject = reject; arrayLiteral = literal; },
  createQuery(query, values, pending, bigint, simple) {
    if (!Array.isArray(values)) throw arg("values must be an array");
    if (simple && values.length) throw arg("simple query cannot have parameters");
    return new PostgresSQLQuery(String(query), values, pending, !!bigint, !!simple);
  },
  createConnection(host, port, user, password, database, mode, tls, options, path, onConnected, onDisconnected, idle, connection, life, unnamed, _key, onRetire, _rows, binding, names, scram) {
    const s = v => v === U || v === null ? "" : String(v), set = settings(s(host), mode, tls, idle, connection, life), who = { user: s(user), password: s(password), scram: s(scram), database: s(database), options: s(options), binding };
    for (const [k, v] of [["username", who.user], ["password", who.password], ["database", who.database], ["path", s(path)]]) if (v.includes("\0")) throw arg(k + " must not contain null bytes");
    const c = new PostgresSQLConnection(set, who, { open: onConnected, close: onDisconnected, retire: onRetire, names }, !!unnamed);
    c.again();
    try { c.dial(s(host), port, s(path)); } catch { throw wrong("Failed to connect", "CONNECTION_REFUSED"); }
    return c;
  },
};
