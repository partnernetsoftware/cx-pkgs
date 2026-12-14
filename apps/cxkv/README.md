# cxkv

Command line for the `pkgs/kv` store ([FORMAT.md](../../pkgs/kv/FORMAT.md)).

```
cxkv FILE get KEY             print the value (bytes as stored)
cxkv FILE put KEY [VALUE]     store VALUE, or standard input when VALUE is left out; creates FILE
cxkv FILE del KEY
cxkv FILE scan [PREFIX]       "key<TAB>value" lines in key order, for every key with PREFIX
cxkv FILE stat                txid, page size, pages, free pages, keys, depth, file size
cxkv FILE check               walk the tree and every page: "ok", or "corrupt: ..."
```

`scan` escapes keys and values: `\\`, `\t`, `\n`, and `\xHH` for bytes outside printable
ASCII. Each `put` and `del` is one commit. `get`, `scan`, `stat` and `check` open the file
read-only (a shared lock); `put` and `del` take the exclusive lock, so a second process gets
"file is locked by another process".

Exit status: 0 success, 1 key not found (`get`, `del`) or `check` found damage, 2 usage error
or failure (missing file, a file that is not a store, a locked file, I/O error).

Keys are 1 to 1024 bytes, values up to 64 MiB.

## Verification

`cx apps/cxkv/tests/check-cxkv.cx --` builds cxkv and runs every command: groups of steps on
one store, followed each time by `cxkv FILE check`; a 300 KiB binary value through standard
input and back; scan escaping of every byte value; a store locked by another process; a
damaged page found by `check`; and a file that is not a store.
