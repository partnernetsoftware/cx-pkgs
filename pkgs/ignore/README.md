# `pkgs/ignore`

Reusable `.gitignore` rule loader and matcher for `.cx` (`#pragma cx use ignore.ignore`).

## API

- `int ig_init(IgSet *set, int cap)` / `void ig_free(IgSet *set)` / `void ig_clear(IgSet *set)`
- `int ig_add_line(IgSet *set, const char *base_rel, const char *line, long len)`
- `int ig_load_buf(IgSet *set, const char *base_rel, const char *buf, long n)`
- `int ig_load_file(IgSet *set, const char *gi_path, const char *base_rel)`
- `int ig_load_tree(IgSet *set, const char *root)` — loads root and nested `.gitignore` files in sorted order
- `int ig_is_ignored(const IgSet *set, const char *rel)` — evaluates rules in order (last match wins, supporting `!` negation, `dir/` directory-only rules, and `/` path-anchored patterns)

## Library / Tooling Gaps Observed

1. **No `std/path` or `fsx` dirname helper**: Splitting nested `.gitignore` paths into `(base_rel, basename)` is still done inline.
2. **Global `.gitignore` / `.git/info/exclude` not yet modeled**: v1 covers repository-tree `.gitignore` files only.
