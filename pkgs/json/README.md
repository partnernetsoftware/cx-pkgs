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

`textx.json` was retired into this package (same API): replace `#pragma cx use textx.json`
with `#pragma cx use json.json`.

Tests: `pkgs/json/check-json.cx`.
