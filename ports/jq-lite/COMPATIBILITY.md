# `ports/jq-lite` Compatibility

`ports/jq-lite` is a clean-room MIT/Apache-2.0 implementation of a practical `jq` subset written in `.cx`. It is not a drop-in replacement for full `jq`.

## Supported

| Feature | Behavior |
|---|---|
| `.` | Identity |
| `.a.b`, `.[i]`, `.[-i]`, `.["k"]` | Object field and array index lookup (missing key/index on object/array/null -> `null`, exit `1`; indexing wrong type e.g. `.a` on `42` -> type error, exit `2`) |
| `.[]`, `.a[].b` | Stream iteration over array elements or object values |
| `f1 \| f2` | Pipeline composition across streams |
| `select(expr)` | Stream filtering with truthiness, `==`, `!=`, `<`, `<=`, `>`, `>=`, `and`, `or`, `not` |
| `map(f)` | Map filter over array/object elements and collect into a JSON array |
| `keys` | Lexicographically sorted object keys, or `[0..n-1]` for arrays |
| `length` | Element/key/byte count for array/object/string, `0` for `null` |
| `-r` / `--raw-output` | Emit JSON strings without surrounding quotes |
| `-c` / `--compact-output` | Emit compact single-line JSON |
| Diagnostics | Explicit `jq-lite: ...` stderr message and exit code `2` on parse/syntax/type/I/O errors |

## Not Supported (Refused with Exit Code 2)

- Arithmetic (`+`, `-`, `*`, `/`), string interpolation, regex (`test`/`match`)
- Object/array construction literals (`{a: .b}`, `[.a, .b]`)
- Variables (`as $x`), `def`, `reduce`, `foreach`, `try`/`catch`, `@base64`/`@uri`
- Multi-document NDJSON streams (single JSON value per invocation)
