// bun:sqlite and the sqlite adapter of Bun.SQL
import { Database, SQLiteError, constants } from "bun:sqlite";
const bad = f => { try { f(); console.log("no error"); } catch (e) { console.log(e.name, "|", e.message, "|", e.code, e.errno, e instanceof SQLiteError); } };
const db = new Database(":memory:");
console.log(db.run("CREATE TABLE t (id INTEGER PRIMARY KEY, name TEXT UNIQUE, n REAL, b BLOB)"));
const add = db.prepare("INSERT INTO t (name, n, b) VALUES ($name, $n, $b)");
console.log(add.run({ $name: "one", $n: 1.5, $b: new Uint8Array([1, 2]) }), add.paramsCount, String(add));
add.run({ $name: "zw\u00f6lf \u{1f600}", $n: null, $b: null });
const q = db.query("SELECT * FROM t ORDER BY id");
console.log(q.all(), q.values(), q.get(), q.columnNames, q.columnTypes, q.declaredTypes);
console.log(q === db.query("SELECT * FROM t ORDER BY id"), [...q.iterate()].length);
bad(() => add.run({ $name: "one", $n: 1, $b: null }));
bad(() => db.query("SELEC 1"));
bad(() => db.query("SELECT * FROM missing"));
bad(() => new Database("/nowhere/at/all.sqlite"));
class Row { get up() { return this.name.toUpperCase(); } }
console.log(db.query("SELECT name FROM t").as(Row).get().up);
const many = db.transaction((names, stop) => { for (const n of names) add.run({ $name: n, $n: 0, $b: null }); if (stop) throw new Error("back"); return names.length; });
console.log(many(["a", "b"], false), many.immediate(["c"], false));
try { many(["d", "e"], true); } catch (e) { console.log(e.message, db.inTransaction); }
console.log(db.query("SELECT count(*) c FROM t").get());
const big = new Database(":memory:", { safeIntegers: true, strict: true });
console.log(big.query("SELECT 9007199254740993 x, $a y").get({ a: 5n }));
bad(() => big.query("SELECT $a").get({ b: 1 }));
bad(() => big.query("SELECT ?").get(2n ** 64n));
const copy = Database.deserialize(db.serialize());
console.log(copy.query("SELECT group_concat(name) g FROM t").get(), constants.SQLITE_OPEN_READONLY);
copy.close(); bad(() => copy.query("SELECT 1"));
{ using d = new Database(); using s = d.query("SELECT 1 one"); console.log(s.get()); }

const sql = new Bun.SQL("sqlite://:memory:");
await sql`CREATE TABLE u (id INTEGER PRIMARY KEY, name TEXT)`;
const r = await sql`INSERT INTO u ${sql([{ id: 1, name: "x" }, { id: 2, name: "y" }])}`;
console.log(r.count, r.command, await sql`SELECT * FROM u WHERE id IN ${sql([1, 2])}`);
await sql.begin(async tx => { await tx`UPDATE u SET name = ${"z"} WHERE id = 1`; throw new Error("undo"); }).catch(e => console.log(e.message));
console.log(await sql`SELECT name FROM u`.values());
await sql`SELEC`.catch(e => console.log(e.name, e.message, e.code));
await sql.close();
