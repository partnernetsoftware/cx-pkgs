# `pkgs/json`

Bounded JSON parser and emitter for `.cx` (`#pragma cx use json.json`).

- Explicit depth cap (`JS_MAX_DEPTH = 64`) and node cap (`js_doc_init(&doc, max_nodes)`).
- Compile/parse errors include byte offset (`"offset N: reason"`).
- Raw number text preserved (no precision loss on big integers); `\uXXXX` decoded to UTF-8; duplicate object keys preserved (last key wins in `js_obj_get`).
