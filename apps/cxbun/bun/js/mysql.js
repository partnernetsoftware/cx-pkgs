// The client of MySQL and MariaDB under Bun.SQL: MySQLConnection, MySQLQuery, and the line of queries between them.
// It follows Bun's src/sql/mysql (Session.rs, protocol) and src/sql_jsc/mysql.
const { Link, Out, Columns, MODES, settings, failure, call, described, text, arg, Buffer } = N.sqlNet ?? N.load("sqlnet")(N, G);
const O = Object, U = undefined, cls = N.cls, E = N.codeError, PIPE = 65535, LARGEST = 0xffffff, K = () => (N.secure ?? N.load("secure")(N, G), N.keys);
const SAID = {
  CONNECTION_CLOSED: "Connection closed", CONNECTION_FAILED: "Failed to connect", CONNECTION_REFUSED: "Connection refused", MISSING_AUTH_DATA: "Server did not send authentication data during the handshake",
  AUTHENTICATION_FAILED: "Authentication failed", FAILED_TO_ENCRYPT_PASSWORD: "Failed to encrypt password with the server's RSA public key", INVALID_PUBLIC_KEY: "Server sent an invalid RSA public key",
  PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED: "The server requested RSA public key retrieval to complete authentication, which is not allowed over an insecure connection. Enable TLS or set allowPublicKeyRetrieval: true",
  UNSUPPORTED_AUTH_PLUGIN: "Server requested an unsupported authentication plugin", UNSUPPORTED_PROTOCOL_VERSION: "Server is using an unsupported protocol version", OVERFLOW: "Packet exceeds the maximum payload length",
  QUERY_CANCELLED: "Query cancelled", WRONG_NUMBER_OF_PARAMETERS_PROVIDED: "Wrong number of parameters provided", UNSUPPORTED_COLUMN_TYPE: "Unsupported column type",
  INVALID_AUTH_SWITCH_REQUEST: "Invalid AuthSwitchRequest packet received from the server", INVALID_RESULT_ROW: "Invalid result row received from the server", INVALID_BINARY_VALUE: "Invalid binary value received from the server",
  INVALID_ENCODED_INTEGER: "Invalid length-encoded integer received from the server", INVALID_ENCODED_LENGTH: "Invalid length-encoded value received from the server", INVALID_PREPARE_OK_PACKET: "Invalid prepared statement OK packet received from the server",
  INVALID_OK_PACKET: "Invalid OK packet received from the server", INVALID_EOF_PACKET: "Invalid EOF packet received from the server", INVALID_ERROR_PACKET: "Invalid error packet received from the server",
  UNEXPECTED_PACKET: "Unexpected packet received from the server", MALFORMED_PACKET: "Malformed packet from the server",
};
const wrong = (code, message = SAID[code], more) => failure("MySQLError", message, { code: "ERR_MYSQL_" + code, ...more });
// what the server sent cannot be, or is its last word: the connection ends with this
class Bad { constructor(code) { this.code = code; } get error() { return wrong(this.code); } }
class Ended { constructor(error) { this.error = error; } }
const bad = code => { throw new Bad(code); };
const own = e => e instanceof Bad ? e.error : e;
let onResolve, onReject;

// ---- what comes in: one packet
class Reader {
  constructor(b, s, e, seq, next) { this.b = b; this.start = this.at = s; this.end = e; this.seq = seq; this.next = next; }
  get left() { return this.end - this.at; }
  get kind() { return this.end > this.start ? this.b[this.start] : -1; }
  get ends() { return this.kind === 254 && this.end - this.start < LARGEST; }
  take(n) { if (!(n <= this.end - this.at)) bad("MALFORMED_PACKET"); const s = this.at; this.at = s + Number(n); return s; }
  skip(n) { this.at = Math.min(this.at + n, this.end); }
  u8() { return this.b[this.take(1)]; }
  u16() { return this.b.readUInt16LE(this.take(2)); }
  u32() { return this.b.readUInt32LE(this.take(4)); }
  // a number with its length before it, a BigInt when it is not exact otherwise; undefined when it is not whole
  #length() {
    const b = this.b, s = this.at, k = b[s], n = this.left;
    if (n <= 0) return U;
    if (k === 252) { if (n < 3) return U; this.at = s + 3; return b.readUInt16LE(s + 1); }
    if (k === 253) { if (n < 4) return U; this.at = s + 4; return b.readUIntLE(s + 1, 3); }
    if (k === 254) { if (n < 9) return U; this.at = s + 9; const v = b.readBigUInt64LE(s + 1); return v <= 9007199254740991n ? Number(v) : v; }
    this.at = s + 1;
    return k;
  }
  int() { return this.#length() ?? bad("INVALID_ENCODED_INTEGER"); }
  // where a text with its length before it begins; it ends at .at
  span(code = "INVALID_ENCODED_LENGTH") { return this.take(this.#length() ?? bad(code)); }
  word() { const s = this.span(); return text(this.b, s, this.at); }
  copy(n) { const s = this.take(n); return Buffer.from(this.b.subarray(s, this.at)); }
  zero() { const z = this.b.indexOf(0, this.at); if (z < 0 || z >= this.end) bad("MALFORMED_PACKET"); const s = this.at; this.at = z + 1; return text(this.b, s, z); }
  rest() { const s = this.at; this.at = this.end; return text(this.b, s, this.end); }
}
const okay = r => { const k = r.u8(); if (k !== 0 && k !== 254) bad("INVALID_OK_PACKET"); const rows = r.int(), id = r.int(), status = r.u16(); r.u16(); return { rows, id, status }; };
const eof = r => { if (r.u8() !== 254) bad("INVALID_EOF_PACKET"); r.u16(); return r.u16(); };
function serverError(r) {
  if (r.u8() !== 255) bad("INVALID_ERROR_PACKET");
  const errno = r.u16();
  let sqlState;
  if (r.u8() === 35) { const s = r.take(5); sqlState = text(r.b, s, r.at); } else r.at--;
  return wrong(errno === 1064 ? "SYNTAX_ERROR" : "SERVER_ERROR", r.rest() || "MySQL error occurred", { errno, sqlState });
}
const unasked = r => r.kind === 255 ? new Ended(serverError(r)) : new Bad("UNEXPECTED_PACKET");

// ---- what goes out: packets, split where they are too long
function packet(out, seq, write) {
  const from = out.size;
  out.le(0, 4);
  write(out);
  const size = out.size - from - 4, more = Math.floor(size / LARGEST);
  for (let i = 0; i < more; i++) out.le(0, 4);
  const at = out.at + from, b = out.b;
  for (let i = more; i >= 0; i--) {
    const s = i * LARGEST, e = Math.min(size, s + LARGEST), to = at + i * (LARGEST + 4);
    if (i) b.copyWithin(to + 4, at + 4 + s, at + 4 + e);
    b.writeUIntLE(e - s, to, 3); b[to + 3] = seq + i;
  }
}
const length = (o, n) => { if (n < 251) o.u8(n); else if (n < 65535) { o.u8(252); o.le(n, 2); } else if (n < LARGEST) { o.u8(253); o.le(n, 3); } else { o.u8(254); o.le(n, 8); } };
const word = (o, s) => { length(o, N.utf8Length(s)); o.text(s); };
const ended = (o, s) => { o.text(s); if (!s.endsWith("\0")) o.zero(); };
const command = (out, k, write) => packet(out, 0, o => { o.u8(k); write?.(o); });
const QUIT = 1, QUERY = 3, PREPARE = 22, EXECUTE = 23, CLOSE = 25;
const closing = (out, id) => command(out, CLOSE, o => o.le(id, 4));

// ---- the types
const T = { DECIMAL: 0, TINY: 1, SHORT: 2, LONG: 3, FLOAT: 4, DOUBLE: 5, NULL: 6, TIMESTAMP: 7, LONGLONG: 8, INT24: 9, DATE: 10, TIME: 11, DATETIME: 12, YEAR: 13, VARCHAR: 15, BIT: 16, JSON: 245, NEWDECIMAL: 246, ENUM: 247, SET: 248, TINY_BLOB: 249, MEDIUM_BLOB: 250, LONG_BLOB: 251, BLOB: 252, VAR_STRING: 253, STRING: 254, GEOMETRY: 255 };
const UNSIGNED = 32, BINARY = 128, WORDS = new Set([T.VARCHAR, T.TINY_BLOB, T.MEDIUM_BLOB, T.LONG_BLOB, T.BLOB, T.VAR_STRING, T.STRING]);
const days = (y, m) => m === 2 ? y % 4 === 0 && y % 100 !== 0 || y % 400 === 0 ? 29 : 28 : m === 4 || m === 6 || m === 9 || m === 11 ? 30 : 31;
function date(y, mo, d, h, mi, s, us) {
  if (mo < 1 || mo > 12 || d < 1 || d > days(y, mo) || h > 23 || mi > 59 || s > 59) return new Date(NaN);
  const t = new Date(0);
  t.setUTCFullYear(y, mo - 1, d); t.setUTCHours(h, mi, s, Math.floor(us / 1000));
  return t;
}
const dateOf = s => { const m = /^(\d{4,7})-(\d\d)-(\d\d)(?:[ T](\d\d):(\d\d):(\d\d)(?:\.(\d{1,6}))?)?$/.exec(s); return m && +m[1] < 65536 ? date(+m[1], +m[2], +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0), m[7] ? +m[7].padEnd(6, "0") : 0) : new Date(NaN); };
const whole = (s, lo, hi, other) => { if (!/^[+-]?\d+$/.test(s)) return other; const v = +s; return v < lo || v > hi || lo === 0 && s[0] === "-" ? other : v + 0 || 0; };
const real = s => { const v = /^[\s]*$/.test(s) ? NaN : +s; if (v === v) return v; const m = /^([+-]?)inf(?:inity)?$/i.exec(s); return m ? m[1] === "-" ? -Infinity : Infinity : NaN; };
const big = (v, bigint) => v >= -2147483648n && v <= 4294967295n ? Number(v) : bigint ? v : String(v);
const parsed = s => s === "" ? null : JSON.parse(s);
const isBytes = c => (c.flags & BINARY) !== 0 && c.charset === 63;
// a value of a row of the text protocol, from S to E
function ofText(c, b, s, e, bigint) {
  const t = c.type, un = (c.flags & UNSIGNED) !== 0;
  switch (t) {
    case T.FLOAT: case T.DOUBLE: return real(text(b, s, e));
    case T.TINY: case T.SHORT: case T.YEAR: return un ? whole(text(b, s, e), 0, 65535, 0) : whole(text(b, s, e), -32768, 32767, 0);
    case T.LONG: return un ? whole(text(b, s, e), 0, 4294967295, 0) : whole(text(b, s, e), -2147483648, 2147483647, -2147483648);
    case T.INT24: return un ? whole(text(b, s, e), 0, 4294967295, 0) : whole(text(b, s, e), -2147483648, 2147483647, -8388608);
    case T.LONGLONG: {
      const w = text(b, s, e);
      let v = /^[+-]?\d+$/.test(w) ? BigInt(w.replace("+", "")) : 0n;
      if (un ? w[0] === "-" || v > 18446744073709551615n : v < -9223372036854775808n || v > 9223372036854775807n) v = 0n;
      return v >= (un ? 0n : -2147483648n) && v <= (un ? 4294967295n : 2147483647n) ? Number(v) : bigint ? v : w;
    }
    case T.JSON: return parsed(text(b, s, e));
    case T.DATE: case T.DATETIME: case T.TIMESTAMP: return dateOf(text(b, s, e));
    case T.TIME: case T.NEWDECIMAL: return text(b, s, e);
    case T.BIT: return c.length === 1 ? b[s] === 1 && e > s : Buffer.from(b.subarray(s, e));
  }
  return isBytes(c) ? Buffer.from(b.subarray(s, e)) : text(b, s, e);
}
const two = v => String(v).padStart(2, "0");
// a value of a row of the binary protocol; RAW as its bytes
function ofBytes(c, r, raw, bigint) {
  const t = c.type, b = r.b, un = (c.flags & UNSIGNED) !== 0;
  switch (t) {
    case T.TINY: return raw ? r.copy(1) : un ? r.u8() : b.readInt8(r.take(1));
    case T.SHORT: return raw ? r.copy(2) : un ? r.u16() : b.readInt16LE(r.take(2));
    case T.YEAR: return raw ? r.copy(2) : r.u16();
    case T.INT24: { const s = r.take(4); return raw ? Buffer.from(b.subarray(s, s + 3)) : un ? b.readUIntLE(s, 3) : b.readIntLE(s, 3); }
    case T.LONG: return raw ? r.copy(4) : un ? r.u32() : b.readInt32LE(r.take(4));
    case T.LONGLONG: {
      if (raw) return r.copy(8);
      if (un) return big(b.readBigUInt64LE(r.take(8)), bigint);
      const v = b.readBigInt64LE(r.take(8));
      return v >= -2147483648n && v <= 2147483647n ? Number(v) : bigint ? v : String(v);
    }
    case T.FLOAT: return raw ? r.copy(4) : b.readFloatLE(r.take(4));
    case T.DOUBLE: return raw ? r.copy(8) : b.readDoubleLE(r.take(8));
    case T.TIME: {
      const n = r.u8();
      if (n !== 0 && n !== 8 && n !== 12) bad("INVALID_BINARY_VALUE");
      const s = r.take(n), us = n === 12 ? b.readUInt32LE(s + 8) : 0, k = Math.min(c.decimals, 6);
      if (raw) return Buffer.from(b.subarray(s, s + n));
      if (us >= 1000000) bad("INVALID_BINARY_VALUE");
      return (n && b[s] ? "-" : "") + two(n ? b.readUInt32LE(s + 1) * 24 + b[s + 5] : 0) + ":" + two(n ? b[s + 6] : 0) + ":" + two(n ? b[s + 7] : 0) + (k ? "." + String(us).padStart(6, "0").slice(0, k) : "");
    }
    case T.DATE: case T.TIMESTAMP: case T.DATETIME: {
      const n = r.u8();
      if (n !== 0 && n !== 4 && n !== 7 && n !== 11) bad("INVALID_BINARY_VALUE");
      const s = r.take(n);
      if (raw) return Buffer.from(b.subarray(s, s + n));
      return n ? date(b.readUInt16LE(s), b[s + 2], b[s + 3], n > 4 ? b[s + 4] : 0, n > 4 ? b[s + 5] : 0, n > 4 ? b[s + 6] : 0, n > 7 ? b.readUInt32LE(s + 7) : 0) : new Date(NaN);
    }
    case T.NEWDECIMAL: case T.ENUM: case T.SET: case T.GEOMETRY: case T.STRING: case T.VARCHAR: case T.VAR_STRING: case T.TINY_BLOB: case T.MEDIUM_BLOB: case T.LONG_BLOB: case T.BLOB: {
      const s = r.span();
      return raw || t !== T.NEWDECIMAL && isBytes(c) ? Buffer.from(b.subarray(s, r.at)) : text(b, s, r.at);
    }
    case T.JSON: { const s = r.span(); return raw ? Buffer.from(b.subarray(s, r.at)) : parsed(text(b, s, r.at)); }
    case T.BIT: { const s = r.span(); return c.length === 1 && !raw ? r.at > s && b[s] === 1 : Buffer.from(b.subarray(s, r.at)); }
  }
  return r.copy(c.length);
}

// ---- the parameters: [the type with 256 for one without a sign, the value]
const NONE = [T.NULL, null], isView = v => ArrayBuffer.isView(v) || v instanceof ArrayBuffer || v instanceof SharedArrayBuffer;
function parameter(v) {
  switch (typeof v) {
    case "undefined": return NONE;
    case "boolean": return [T.TINY, v];
    case "string": return [T.STRING, v];
    case "number": return !Number.isSafeInteger(v) || O.is(v, -0) ? [T.DOUBLE, v] : v === (v | 0) ? [T.LONG, v] : v > 0 && v <= 4294967295 ? [T.LONG | 256, v] : [T.LONGLONG, BigInt(v)];
    case "bigint":
      if (BigInt.asIntN(64, v) === v) return [T.LONGLONG, v];
      if (BigInt.asUintN(64, v) === v) return [T.LONGLONG | 256, v];
      throw N.coded(RangeError, "ERR_OUT_OF_RANGE", "The value is out of range. It must be >= -9223372036854775808 and <= 18446744073709551615.");
    case "function": throw arg("Cannot bind a function to query parameter");
    case "symbol": throw arg("Cannot bind this type to query parameter");
  }
  if (v === null) return NONE;
  const k = cls(v);
  if (k === 6) return [T.STRING, String(v)];
  if (k === 8) {
    const t = Date.prototype.getTime.call(v);
    if (t !== t) throw N.coded(TypeError, "ERR_INVALID_ARG_VALUE", "Cannot bind an Invalid Date to query parameter");
    const y = new Date(t).getUTCFullYear();
    if (y < 0 || y > 9999) throw N.coded(RangeError, "ERR_OUT_OF_RANGE", "MySQL DATETIME value must be between 0000-01-01 and 9999-12-31");
    return [T.DATETIME, new Date(t)];
  }
  if (isView(v)) return [T.BLOB, v];
  if (k === 5) throw arg("Cannot bind NumberObject to query parameter. Use a primitive number instead.");
  if (k === 4) throw arg("Cannot bind BooleanObject to query parameter. Use a primitive boolean instead.");
  if (k !== 0 && k !== 1 && k !== 3 || v instanceof URL) throw arg("Cannot bind this type to query parameter");
  const s = JSON.stringify(v);
  if (s === U) throw arg("Cannot bind an object whose JSON is undefined to query parameter");
  return [T.STRING, s];
}
const bytesOf = v => { try { return N.bytesOf(v); } catch { return new Uint8Array(0); } };
function execute(out, id, params) {
  command(out, EXECUTE, o => {
    o.le(id, 4); o.u8(0); o.le(1, 4);
    const n = params.length;
    if (!n) return;
    for (let i = 0; i < n; i += 8) { let m = 0; for (let j = 0; j < 8 && i + j < n; j++) if (params[i + j][0] === T.NULL) m |= 1 << j; o.u8(m); }
    o.u8(1);
    for (const [t] of params) { o.u8(t & 255); o.u8(t & 256 ? 128 : 0); }
    for (const [t, v] of params) switch (t & 255) {
      case T.TINY: o.u8(+v); break;
      case T.LONG: o.room(4); o.b.writeInt32LE(v | 0, o.n); o.n += 4; break;
      case T.LONGLONG: o.room(8); o.b.writeBigInt64LE(BigInt.asIntN(64, v), o.n); o.n += 8; break;
      case T.DOUBLE: o.room(8); o.b.writeDoubleLE(v, o.n); o.n += 8; break;
      case T.STRING: word(o, v); break;
      case T.BLOB: { const b = bytesOf(v); length(o, b.length); o.bytes(b); break; }
      case T.DATETIME: { const ms = v.getUTCMilliseconds(); o.u8(ms ? 11 : 7); o.le(v.getUTCFullYear(), 2); o.u8(v.getUTCMonth() + 1); o.u8(v.getUTCDate()); o.u8(v.getUTCHours()); o.u8(v.getUTCMinutes()); o.u8(v.getUTCSeconds()); if (ms) o.le(ms * 1000, 4); break; }
    }
  });
}

// ---- a statement as the server knows it
class Column {
  constructor() { this.raw = null; this.name = ""; this.table = ""; this.charset = 0; this.length = 0; this.type = T.NULL; this.flags = 0; this.decimals = 0; }
  // 0 when it is as before, 1 when it is described differently, 2 when it has another name
  read(r, extended) {
    r.span(); r.span();
    const table = r.word();
    r.span();
    const name = r.word();
    r.span();
    let json = false, other = this.table !== table;
    this.table = table;
    if (extended) for (const s = r.span(), x = new Reader(r.b, s, r.at); x.left;) { const k = x.u8(), v = x.int(); if (!(v <= x.left)) bad("INVALID_ENCODED_LENGTH"); const f = x.take(v); if (k === 1 && text(x.b, f, x.at) === "json") json = true; }
    r.int();
    this.charset = r.u16();
    const size = r.u32();
    let t = r.u8();
    if (t > 19 && t < 245) bad("UNSUPPORTED_COLUMN_TYPE");
    if (json && WORDS.has(t)) t = T.JSON;
    const flags = r.u16();
    other ||= size !== this.length || t !== this.type || flags !== this.flags;
    this.length = size; this.type = t; this.flags = flags; this.decimals = r.u8();
    r.skip(2);
    if (this.raw === name) return +other;
    this.raw = this.name = name;
    return 2;
  }
}
const describe = (query, params, columns) => described(query, params, ["name", "type", "table", "length", "flags"], columns.map(c => [c.name, c.type, c.table, c.length, c.flags]));
class Statement {
  constructor(types) { this.declared = types; this.id = 0; this.params = []; this.columns = []; this.shape = null; this.said = null; this.text = ""; this.used = 0; }
  get fits() { return this.params.length === this.declared.length; }
  accepts(params) { const d = this.declared; return params.length === d.length && params.every(([t], i) => t === T.NULL || d[i] === null || d[i] === t); }
  settle(params) { const d = this.declared; params.forEach(([t], i) => { if (d[i] === null && t !== T.NULL) d[i] = t; }); }
  rows() { return this.shape ??= new Columns(this.columns.map(c => c.name)); }
  description(query, has) { return !has && this.columns.length ? describe(query, this.params, []) : this.said ??= describe(query, this.params, this.columns); }
}
class Cache {
  constructor() { this.map = new Map(); this.size = 0; this.clock = 0; }
  find(query, params) { const s = this.map.get(query)?.find(s => s.accepts(params)); if (s) { s.used = ++this.clock; s.settle(params); } return s; }
  add(query, params) { const s = new Statement(params.map(([t]) => t === T.NULL ? null : t)), l = this.map.get(query); s.text = query; s.used = ++this.clock; this.size++; if (l) l.push(s); else this.map.set(query, [s]); return s; }
  remove(s) { const l = this.map.get(s.text), i = l ? l.indexOf(s) : -1; if (i < 0) return; l.splice(i, 1); if (!l.length) this.map.delete(s.text); this.size--; }
  evict() { if (this.size <= 256) return null; let old = null; for (const l of this.map.values()) for (const s of l) if (!old || s.used < old.used) old = s; this.remove(old); return old; }
}

// ---- the login
const PLUGINS = ["mysql_native_password", "caching_sha2_password", "sha256_password"], [NATIVE, CACHING, SHA256] = PLUGINS;
const bytes = s => new Uint8Array(Buffer.from(s)), xor = (a, b) => a.map((x, i) => x ^ b[i % b.length]);
// SHA1(nonce, SHA1(SHA1(password))) xor SHA1(password). @deprecated, as Bun has it: for accounts that still have this plugin
const nativeScramble = (password, nonce) => { const d = (...l) => new Uint8Array(K().digest(3, ...l)), one = d(bytes(password)); return xor(one, d(nonce, d(one))); };
const cachingScramble = (password, nonce) => { const d = (...l) => new Uint8Array(K().digest(5, ...l)), one = d(bytes(password)); return xor(one, d(d(one), nonce)); };
// the password for who has the key of the server
function sealed(password, key, nonce) {
  const C = N.builtin("crypto");
  let k;
  try { if (!/-----BEGIN PUBLIC KEY-----/.test(key)) bad("INVALID_PUBLIC_KEY"); k = C.createPublicKey(key); } catch { bad("INVALID_PUBLIC_KEY"); }
  if (k.asymmetricKeyType !== "rsa") bad("INVALID_PUBLIC_KEY");
  try { return C.publicEncrypt({ key: k, padding: 4 }, xor(bytes(password + "\0"), nonce)); } catch { return bad("FAILED_TO_ENCRYPT_PASSWORD"); }
}
const CAN = { rows: 1, db: 3, p41: 9, ssl: 11, secure: 15, many: 16, results: 17, plugin: 19, attributes: 20, noEof: 24 }, can = (c, k) => (c >>> CAN[k] & 1) !== 0, EXTENDED = 8;

class MySQLConnection extends Link {
  constructor(set, who, hooks) {
    super(set);
    this.who = who; this.hooks = hooks; this.phase = "dial"; this.plain = true; this.seq = 0; this.auth = null; this.status = 0; this.reply = { at: "first" }; this.rest = null; this.fresh = false;
    this.can = 0; for (const k of ["p41", "plugin", "secure", "many", "results", "noEof"]) this.can |= 1 << CAN[k];
    if (who.database) this.can |= 1 << CAN.db; if (who.foundRows) this.can |= 1 << CAN.rows; if (set.mode !== MODES.DISABLE) this.can |= 1 << CAN.ssl;
    this.extended = true;
    this.queue = []; this.written = 0; this.statements = new Cache(); this.many = !/^(?:1|true)$/.test(G.process.env.BUN_FEATURE_FLAG_DISABLE_SQL_AUTO_PIPELINING ?? "");
  }
  // ---- what bun:sql calls
  close() { this.fail("CONNECTION_CLOSED"); }
  flush() { this.later(); }
  hold() { this.taken = true; this.again(); }
  unhold() { this.taken = false; this.#changed(); }
  get inTransaction() { return (this.status & 1) !== 0; }

  // ---- what the connection calls
  stage() { const p = this.phase; return p === "ready" ? 1 : p === "failed" ? 0 : p === "dial" ? "" : p === "setup" ? " (during session setup)" : " (during authentication)"; }
  get busy() { return this.queue.length > 0 || this.out.size > 0; }
  opened() { this.phase = "greeting"; this.again(); this.#refs(); }
  timedOut(kind, m) { this.fail(["IDLE", "CONNECTION", "LIFETIME"][kind] + "_TIMEOUT", m); }
  retiring() { const f = this.hooks.retire; this.hooks.retire = null; if (f) call(f); }
  lost(connected) { if (!connected) this.fail("CONNECTION_REFUSED", "Failed to connect"); else if (this.phase === "ready") this.fail("CONNECTION_CLOSED"); else this.fail("CONNECTION_FAILED", "Connection closed before the connection was established"); }
  #flushable() { return !this.full && this.phase === "ready" && (this.out.size > 0 || this.#waits()); }
  flushes() { if (!this.full) this.#drain(); if (this.#flushable()) this.later(); }
  drained() { this.#drain(); }
  secured() {
    if (this.phase !== "tls") return;
    this.seq = this.seq + 1 & 255; this.plain = false;
    try { this.#respond(); } catch (e) { if (!(e instanceof Bad)) throw e; this.fail(e.code, "Failed to send handshake response"); return; }
    this.push();
  }
  #drain() { this.#flushQueue(); this.retire(); this.#changed(); }
  #flushQueue() {
    this.push();
    if (this.phase === "tls") { if (!this.full) try { this.startTLS(); } catch { this.fail("AUTHENTICATION_FAILED"); } return; }
    this.advance();
    this.push();
  }
  #changed() { if (this.retire()) return; if (this.phase === "ready") this.again(); this.#refs(); if (this.#flushable()) this.later(); }
  #refs() { this.refer(this.phase !== "failed" && !(this.phase === "ready" && !this.busy)); }
  fail(code, message) { this.failWith(wrong(code, message)); }
  failWith(error) {
    if (this.phase === "failed") return;
    this.stopTimers();
    if (this.#open && !this.out.size && !(this.queue.length && this.queue[0].flies)) { command(this.out, QUIT); this.push(); }
    this.phase = "failed";
    this.shut();
    this.out.clear();
    const f = this.hooks.close;
    this.hooks.close = null;
    if (f) call(f, error);
    const q = this.queue;
    this.queue = []; this.written = 0;
    for (const x of q) x.fail(error);
    this.#refs();
  }

  // ---- queries
  get #open() { return this.phase === "ready" && !this.full && this.out.size < PIPE; }
  #waits() { const q = this.queue[this.written]; return q !== U && (q.state === QUEUED || q.state === PREPARED) && (this.written === 0 || this.many); }
  enqueue(q) { this.queue.push(q); this.advance(); this.#changed(); }
  advance() {
    for (const l = this.queue; l === this.queue;) {
      if (this.written && l[0].state === DONE) { l.shift(); this.written--; continue; }
      const q = l[this.written];
      if (!q) return;
      if (q.state === DONE) { l.splice(this.written, 1); continue; }
      if (q.state === RUNNING && !q.several) { this.written++; continue; }
      if (!this.#waits() || !this.#open) return;
      try { q.go(this); } catch (e) { q.fail(own(e)); }
    }
  }
  prepare(query, params) { const s = this.statements.add(query, params), old = this.statements.evict(); if (old) closing(this.out, old.id); command(this.out, PREPARE, o => o.text(query)); return s; }

  // ---- what comes in
  came(b) {
    this.reading = true;
    try { this.#read(b); } finally { this.reading = false; }
    if (this.fresh && this.phase === "ready") { this.fresh = false; this.startLife(); const f = this.hooks.open; this.hooks.open = null; if (f) call(f, null, this); }
    this.retire();
    this.#changed();
  }
  #read(b) {
    if (this.rest) { b = Buffer.concat([this.rest, b]); this.rest = null; }
    let at = 0;
    try {
      while (this.phase !== "failed") {
        if (this.phase === "tls" && at < b.length) bad("UNEXPECTED_PACKET");
        if (b.length - at < 4) break;
        const k = b.readUIntLE(at, 3);
        let r;
        if (b.length - at - 4 < k) break;
        if (k === LARGEST) { const j = this.#join(b, at); if (!j) break; [r, at] = j; } else { r = new Reader(b, at + 4, at + 4 + k, b[at + 3], b[at + 3] + 1 & 255); at += 4 + k; }
        this.#packet(r);
      }
    } catch (e) { if (!(e instanceof Bad || e instanceof Ended)) throw e; this.failWith(e.error); return; }
    if (at < b.length && this.phase !== "failed") this.rest = Buffer.from(b.subarray(at));
  }
  // one that is longer than a packet can be
  #join(b, at) {
    if (this.phase !== "ready") bad("UNEXPECTED_PACKET");
    const first = b[at + 3], parts = [];
    for (let seq = first; ; seq = seq + 1 & 255) {
      if (b.length - at < 4) return null;
      const k = b.readUIntLE(at, 3);
      if (b[at + 3] !== seq) bad("UNEXPECTED_PACKET");
      if (b.length - at - 4 < k) return null;
      parts.push(b.subarray(at + 4, at + 4 + k)); at += 4 + k;
      if (k < LARGEST) { const all = Buffer.concat(parts); return [new Reader(all, 0, all.length, first, seq + 1 & 255), at]; }
    }
  }
  #packet(r) {
    const q = this.queue[0];
    if (q && (q.state === PREPARING || q.state === RUNNING)) { this.#answer(r, q); return; }
    this.seq = r.next;
    const p = this.phase, k = r.kind;
    if (p === "ready" || k === 255) throw unasked(r);
    if (k < 0) bad("MALFORMED_PACKET");
    if (p === "greeting") this.#greeted(r);
    else if (p === "verdict" || p === "key") {
      if (k === 0) { this.status = okay(r).status; this.phase = "setup"; command(this.out, QUERY, o => o.text("SET time_zone = '+00:00'")); }
      else if (k === 1 && p === "verdict") { if (!this.#more(r)) return; }
      else if (k === 1) { this.phase = "verdict"; r.skip(1); const key = r.rest(), seal = sealed(this.who.password, key, this.auth.nonce); packet(this.out, this.seq, o => o.bytes(seal)); }
      else if (k === 254) this.#switched(r);
      else bad("UNEXPECTED_PACKET");
    } else if (p === "setup" && k === 0) { this.status = okay(r).status; this.phase = "ready"; this.fresh = true; this.advance(); return; }
    else bad("UNEXPECTED_PACKET");
    this.#flushQueue();
  }
  #greeted(r) {
    if (r.u8() !== 10) bad("UNSUPPORTED_PROTOCOL_VERSION");
    r.zero(); r.u32();
    const one = r.copy(8);
    r.u8();
    const low = r.u16();
    r.u8(); this.status = r.u16();
    const caps = (low | r.u16() << 16) >>> 0, n = Math.max(r.u8(), 21) - 8;
    r.skip(6);
    const maria = r.u32();
    const two = r.copy(n), name = can(caps, "plugin") ? r.zero() : "";
    this.can = this.can & caps | 1 << CAN.attributes;
    this.extended = (caps & 1) === 0 && (maria & EXTENDED) !== 0;
    if (name && !PLUGINS.includes(name)) this.#unknown(name);
    this.auth = { plugin: name, full: false, nonce: new Uint8Array(Buffer.concat([one, two.subarray(0, 12)])), switches: 0 };
    if (can(this.can, "ssl")) { packet(this.out, 1, o => this.#hello(o)); this.phase = "tls"; return; }
    if (this.set.mode >= MODES.REQUIRE) bad("AUTHENTICATION_FAILED");
    this.#respond();
  }
  #unknown(name) { throw new Ended(wrong("UNSUPPORTED_AUTH_PLUGIN", SAID.UNSUPPORTED_AUTH_PLUGIN + ": " + name)); }
  #hello(o) { o.le(this.can >>> 0, 4); o.le(0, 4); o.u8(45); o.bytes(new Uint8Array(19)); o.le(this.extended ? EXTENDED : 0, 4); }
  // what is said for a plugin: the bytes, or a number when it asks for the key of the server
  #full(plugin) { const clear = plugin === CACHING ? this.who.path || !this.plain : plugin === SHA256 && !this.plain; return !this.who.password || clear ? bytes(this.who.password + "\0") : plugin === SHA256 ? 1 : 2; }
  #first(plugin) { const p = this.who.password; return plugin === SHA256 ? this.#full(plugin) : !p ? new Uint8Array(0) : (plugin === NATIVE ? nativeScramble : cachingScramble)(p, this.auth.nonce); }
  #next(answer) { if (typeof answer !== "number") { this.phase = "verdict"; return answer; } if (!this.who.keys) bad("PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED"); this.phase = "key"; return new Uint8Array([answer]); }
  #respond() {
    const w = this.who, answer = this.#next(this.auth.plugin ? this.#first(this.auth.plugin) : new Uint8Array(0));
    if (answer.length > 255) bad("OVERFLOW");
    packet(this.out, this.seq, o => {
      this.#hello(o);
      ended(o, w.user);
      if (can(this.can, "secure")) { o.u8(answer.length); o.bytes(answer); } else { o.bytes(answer); o.zero(); }
      if (can(this.can, "db")) ended(o, w.database);
      if (can(this.can, "plugin")) ended(o, this.auth.plugin);
      const list = ["_client_version", N.version + "+" + N.revision.slice(0, 9), "_client_name", "Bun"];
      length(o, list.reduce((n, s) => n + 1 + s.length, 0));
      for (const s of list) word(o, s);
    });
  }
  #more(r) {
    const a = this.auth;
    if (a.plugin !== SHA256 && a.plugin !== CACHING) bad("UNEXPECTED_PACKET");
    r.skip(1);
    const k = r.u8();
    if (k === 3) return false;
    if (k !== 4) bad("AUTHENTICATION_FAILED");
    if (a.full) bad("UNEXPECTED_PACKET");
    a.full = true;
    const answer = this.#next(this.#full(a.plugin));
    packet(this.out, this.seq, o => o.bytes(answer));
    return true;
  }
  #switched(r) {
    const a = this.auth;
    r.u8();
    const z = r.b.indexOf(0, r.at);
    if (z < 0 || z >= r.end) bad("INVALID_AUTH_SWITCH_REQUEST");
    const name = r.zero();
    if (!PLUGINS.includes(name)) this.#unknown(name);
    if (a.switches >= 2 || a.switches > 0 && a.plugin === name) bad("UNEXPECTED_PACKET");
    a.switches++; a.plugin = name;
    if (r.left < 20) bad("MISSING_AUTH_DATA");
    a.nonce = new Uint8Array(r.copy(20));
    const answer = this.#next(this.#first(name));
    packet(this.out, this.seq, o => o.bytes(answer));
  }
  #answer(r, q) {
    const expected = this.seq, a = this.reply, s = q.statement, prepares = q.state === PREPARING, k = r.kind;
    this.seq = r.next;
    if (a.at !== "first" && r.seq !== expected) throw unasked(r);
    if (k < 0) bad("MALFORMED_PACKET");
    if (k === 255 && a.at !== "definitions") {
      this.reply = { at: "first" };
      const e = serverError(r);
      if (prepares) this.statements.remove(s);
      q.fail(e);
      if (e.errno === 1153) bad("CONNECTION_CLOSED");
      this.#flushQueue();
      return;
    }
    const eofs = !can(this.can, "noEof");
    let ok, rows = -1;
    if (a.at === "rows") {
      if (!r.ends) { a.count++; this.#row(r, q, s); return; }
      if (a.due) { eof(r); a.due = false; return; }
      rows = a.count;
      ok = eofs ? { rows: 0, id: 0, status: eof(r) } : okay(r);
    } else if (a.at === "columns") {
      const i = a.got, c = s.columns[i] ?? bad("UNEXPECTED_PACKET"), changed = c.read(r, this.extended);
      if (++a.got === s.columns.length) this.reply = { at: "rows", count: 0, due: eofs };
      if (changed) s.said = null;
      if (changed === 2) { s.shape = null; this.#named(q, c); }
      return;
    } else if (a.at === "definitions") {
      const last = eofs && r.ends;
      if (last) eof(r);
      else if (a.params > 0) { const c = new Column(); c.read(r, this.extended); s.params.push(c.type); a.params--; }
      else if (a.columns > 0) { new Column().read(r, this.extended); a.columns--; }
      if (a.params > 0 || a.columns > 0 || eofs && !last) return;
      this.#prepared(q, s);
      return;
    } else if (a.at === "first" && prepares) {
      if (k !== 0) bad("UNEXPECTED_PACKET");
      r.u8();
      const id = r.u32();
      if (!id) bad("INVALID_PREPARE_OK_PACKET");
      const columns = r.u16(), params = r.u16();
      r.u8(); if (r.left >= 2) r.u16();
      s.id = id; s.params = []; s.columns = Array.from({ length: columns }, () => new Column());
      if (params || columns) this.reply = { at: "definitions", params, columns }; else this.#prepared(q, s);
      return;
    } else if (k === 0) ok = okay(r);
    else {
      if (k === 251) bad("UNEXPECTED_PACKET");
      const n = r.int();
      if (!(n >= 1 && n <= 4096)) bad("UNEXPECTED_PACKET");
      this.reply = { at: "columns", got: 0 };
      if (s.columns.length !== n) { s.columns = Array.from({ length: n }, () => new Column()); s.shape = s.said = null; }
      return;
    }
    this.status = ok.status;
    const last = (ok.status & 8) === 0;
    this.reply = { at: last ? "first" : "next" };
    q.result(rows, last, ok);
    this.#flushQueue();
  }
  #prepared(q, s) {
    this.reply = { at: "first" };
    if (!s.fits) { this.statements.remove(s); closing(this.out, s.id); }
    q.state = q.rejected ? DONE : PREPARED;
    this.advance();
  }
  #named(q, c) {
    const f = this.hooks.names;
    if (!f) return;
    if (q.rejected) { c.raw = null; return; }
    try { c.name = String(f(c.name)); } catch (e) { c.raw = null; q.discard(e); }
  }
  #row(r, q, s) {
    if (q.rejected || q.state !== RUNNING) return;
    const columns = s.columns, n = columns.length, raw = q.mode === 2, cells = [];
    let row;
    try {
      if (q.simple) for (let i = 0; i < n; i++) {
        if (r.left > 0 && r.b[r.at] === 251) { r.at++; cells.push(null); continue; }
        const f = r.span("INVALID_RESULT_ROW");
        cells.push(raw ? Buffer.from(r.b.subarray(f, r.at)) : ofText(columns[i], r.b, f, r.at, q.bigint));
      } else {
        r.u8();
        const nil = r.take(n + 9 >> 3);
        for (let i = 0; i < n; i++) cells.push(r.b[nil + (i + 2 >> 3)] >> (i + 2 & 7) & 1 ? null : ofBytes(columns[i], r, raw, q.bigint));
      }
      row = q.mode === 0 ? s.rows().row(cells) : cells;
      if (q.pending) Array.prototype.push.call(q.pending, row);
    } catch (e) { q.discard(own(e)); return; }
    q.pending ??= [row];
  }
}

// ---- a query
const NEW = 0, QUEUED = 1, BINDING = 2, PREPARING = 3, PREPARED = 4, RUNNING = 5, DONE = 6;
class MySQLQuery {
  constructor(query, values, pending, bigint, simple) {
    this.query = query; this.values = values; this.pending = pending; this.bigint = bigint; this.simple = simple;
    this.state = NEW; this.rejected = false; this.several = false; this.statement = null; this.packet = null; this.mode = 0; this.target = U; this.undescribed = [];
  }
  get flies() { return this.state === BINDING || this.state === PREPARING || this.state === RUNNING; }
  #reject(error) { const t = this.target; if (t !== U) call(onReject, t, error); }
  // it is over with this error, or it waits for what the server still sends of it
  fail(error) { const was = this.state !== DONE && !this.rejected; this.state = DONE; if (was) this.#reject(error); this.target = U; }
  discard(error) { if (this.state === PREPARING || this.state === RUNNING) { const was = this.rejected; this.rejected = true; if (!was) this.#reject(error); } else this.fail(error); }
  result(rows, last, ok) {
    const { statement, pending, target } = this, has = rows >= 0;
    if (last) this.state = DONE;
    if (this.rejected) return;
    const said = this.simple ? this.undescribed.push(has ? statement.columns : []) - 1 : statement.description(this.query, has);
    if (this.simple && has) { statement.columns = []; statement.shape = null; }
    this.pending = U;
    if (last) this.target = U;
    if (target !== U) call(onResolve, target, pending ?? U, has ? rows : 0, last, typeof ok.id === "bigint" && !this.bigint ? String(ok.id) : ok.id, Number(ok.rows), said);
  }
  describeResult(i) { const c = this.undescribed[i | 0]; if (!c) return null; this.undescribed[i | 0] = null; return describe(this.query, [], c); }
  setPendingValue(v) { this.pending = v; }
  setMode(m) { if (typeof m !== "number") throw E("ERR_INVALID_ARG_TYPE", "mode", "Number", m); const k = m | 0; if (k < 0 || k > 2) throw E("ERR_INVALID_ARG_TYPE", "mode", "Number", m); this.mode = k; }
  run(c, query) {
    if (!(c instanceof MySQLConnection)) throw arg("connection must be an instance of MySQLConnection");
    if (query === null || typeof query !== "object" && typeof query !== "function") throw arg("Expected query to be a Query for 'run'.");
    if (c.phase === "failed") throw wrong("CONNECTION_CLOSED");
    if (this.state !== NEW) return;
    this.state = QUEUED; this.target = query;
    c.enqueue(this);
  }
  // what the server runs already is not stopped
  cancel() { if (this.state !== RUNNING && this.state !== DONE) this.discard(wrong("QUERY_CANCELLED")); }
  // the next step of it goes out
  go(c) {
    const was = this.state;
    this.state = BINDING;
    if (was === PREPARED) {
      const s = this.statement, b = this.packet;
      this.packet = null;
      if (!s.fits || !b) bad("WRONG_NUMBER_OF_PARAMETERS_PROVIDED");
      b.writeUInt32LE(s.id, 5);
      c.out.bytes(b); this.state = RUNNING;
      return;
    }
    if (this.simple) { command(c.out, QUERY, o => o.text(this.query)); this.statement = new Statement([]); this.several = this.query.includes(";"); this.state = RUNNING; return; }
    const v = this.values, params = [];
    for (let i = 0; i < v.length; i++) params.push(parameter(v[i]));
    this.values = U;
    if (this.state !== BINDING) return;
    const s = c.statements.find(this.query, params);
    if (s) { execute(c.out, s.id, params); this.statement = s; this.state = RUNNING; return; }
    if (params.length <= 65535) { const o = new Out(); execute(o, 0, params); this.packet = o.b.subarray(0, o.n); }
    this.statement = c.prepare(this.query, params);
    this.state = PREPARING;
  }
}

return {
  init(resolve, reject) { onResolve = resolve; onReject = reject; },
  createQuery(query, values, pending, bigint, simple) {
    if (!Array.isArray(values)) throw arg("values must be an array");
    if (simple && values.length) throw arg("simple query cannot have parameters");
    return new MySQLQuery(String(query), values, pending, !!bigint, !!simple);
  },
  createConnection(host, port, user, password, database, mode, tls, _query, path, onConnected, onDisconnected, idle, connection, life, _unnamed, keys, onRetire, foundRows, _binding, names) {
    const s = v => v === U || v === null ? "" : String(v), set = settings(s(host), mode, tls, idle, connection, life), who = { user: s(user), password: s(password), database: s(database), path: s(path), keys: !!keys, foundRows: !!foundRows };
    for (const [k, v] of [["username", who.user], ["password", who.password], ["database", who.database], ["path", who.path]]) if (v.includes("\0")) throw arg(k + " must not contain null bytes");
    const c = new MySQLConnection(set, who, { open: onConnected, close: onDisconnected, retire: onRetire, names });
    c.again();
    try { c.dial(s(host), port, who.path); } catch { throw wrong("CONNECTION_REFUSED", "Failed to connect"); }
    return c;
  },
};
