# `pkgs/json`

The JSON package for `.cx` (`#pragma cx use json.json`); the only JSON parser in cx-pkgs.

- Strict RFC 8259 parser to a `js_val` tree: rejects leading zeros, `1.`, `.5`, `+1`, control
  characters in strings, lone surrogates and trailing garbage. Errors are `"offset N: reason"`.
- `js_parse` folds repeated keys like `JSON.parse`; `js_parse_keepdup` keeps them in order.
- `js_parse_ex(text, len, flags, max_depth, max_nodes, err, errcap)`: `JS_KEEPDUP`, `JS_NUMTEXT`
  (each number keeps its source text, read with `js_num_text`, so big integers survive exactly),
  a depth cap (default and maximum `JS_MAXDEPTH` = 128) and a node cap.
- `\uXXXX` (with surrogate pairs) decoded to UTF-8; emitter (`js_emit`, `js_emit_pretty`),
  builders, `js_obj_put` / `js_obj_del`, `js_clone`, `js_assert_tree`.

`js_mk_numtext(text, len)` constructs an owned numeric node from exactly one RFC 8259
number token, without leading or trailing whitespace. It copies `len` bytes (`len < 0`
means NUL-terminated input) and returns `NULL` on invalid input or allocation failure.
`js_num` gives the approximate `double`; `js_num_text`, `js_emit` and `js_emit_pretty`
preserve the original token for both constructed numbers and numbers parsed with `JS_NUMTEXT`.

`js_obj_key_at(obj, index, &len)` and `js_obj_item_at(obj, index)` borrow an object's key
and value at a zero-based insertion-order index. Duplicates kept by `JS_KEEPDUP` or
`js_obj_set` occupy separate positions. The optional key length includes any embedded NUL,
but not the terminator. Both return `NULL` on a miss or non-object; neither indexes arrays.
`js_key` and `js_at` remain available.

`textx.json` was retired into this package (same API): replace `#pragma cx use textx.json`
with `#pragma cx use json.json`.

Tests: `pkgs/json/check-json.cx`.
