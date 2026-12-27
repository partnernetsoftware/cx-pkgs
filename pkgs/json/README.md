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

## `json.jq`: the jq filter language

`#pragma cx use json.jq` (with `json.json`) runs jq filters over `js_val` trees; the `jq` applet of
`apps/cxbox` is a thin command line over it.

- `jq_compile(src, len, err, errcap)` returns a program or 0 with a message ("syntax error ...", or
  `not supported: NAME` for a feature outside the subset, never a silent wrong answer);
  `jq_bind(prog, "name", value)` binds `$name` (a copy); `jq_run(prog, input, fn, ctx, err, errcap, &status)`
  calls `fn(ctx, output)` for each output (return nonzero to stop) and returns 0 or `JQ_E_RUNTIME` with jq's
  message in `err` (`"(not a string): JSON"` for a non-string error value); outputs are valid only during the call;
  `jq_free`, `jq_dump(buf, value, indent, sort_keys)` (jq's output format: numbers keep a parsed decimal literal,
  computed numbers print with 17 significant digits as jq does), `jq_scan_value` (splits a stream of JSON texts).
- Language: paths, slices, `..`, `?`, pipes, comma, `//`, `and or not`, comparisons and arithmetic with jq's
  typing rules, string interpolation and `@text @json @csv @tsv @html @uri @sh @base64 @base64d`, object and
  array construction, `if/elif/else`, `try/catch`, `as $x` bindings, `reduce`, `foreach`, path expressions and
  the assignment operators (`= |= += -= *= /= %= //=`), `del`, `path`, `paths`, `getpath/setpath/delpaths`, and
  about 120 builtins (`map select sort_by group_by unique_by min_by max_by with_entries to_entries from_entries
  walk limit first last nth range any all flatten join split test sub gsub ...`).
- Not supported, reported by name at compile time: `def`, `label/break`, `import/include`, destructuring
  patterns, `?//`, `input/inputs`, `$__loc__`, date functions, `match/capture/scan/splits`, `tostream` and the
  streaming family, `limit`-style loops `while/until/repeat`, SQL-style builtins.
- Differences from jq 1.7 that a script could notice: a number literal with an exponent prints as the number
  (`1e3` gives `1000`, jq keeps `1E+3`); regular expressions are POSIX EREs with `\d \w \s` and named groups
  accepted but not captured; `index`/`indices` count characters, not bytes; `from_entries` accepts `k`/`v`
  names too; `trim ltrim rtrim`, `abs`, `toarray` are available.
- Limits: a program nested more deeply than the parser allows is refused at compile time ("nested too deeply").
  A run that needs more stack than its budget ends with the error "too deep for the stack budget" instead of
  overflowing the stack; the default budget is 384 KB, and `jq_set_stack_budget(prog, bytes)` changes it (a
  command-line tool on a main thread can allow several MB, a fiber should give less).
- Values are shared and copied only when changed, so memory grows with what a program builds. Comparing,
  merging and path edits stop past 5000 levels ("value nested too deeply", "path too deep"); walking a value
  uses the stack budget. Values of one program and its input are used by one thread at a time.
- When memory runs out, compiling or running ends with the error "out of memory"; no partial result is returned.

Tests: `pkgs/json/check-jq.cx` (filters recorded from jq 1.7) and the `jq-cli-*` cases of `apps/cxbox/tests/check-cxbox.cx`.
