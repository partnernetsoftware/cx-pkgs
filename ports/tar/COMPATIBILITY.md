# port.tar Compatibility

Clean-room POSIX ustar `tar` implementation licensed under MIT OR Apache-2.0.
Written strictly from the POSIX.1-1988 ustar header specification and `archive.tar`.

## Supported Options

- `-c`: Create a POSIX ustar archive from one or more files or directories (recursive, deterministic sorted order).
- `-x`: Extract a POSIX ustar archive (directories, regular files, permission bits `0777`).
- `-t`: List members of a POSIX ustar archive (one path per line).
- `-f FILE`: Archive path (or `-` for stdin/stdout).
- `-C DIR`: Change to `DIR` before creating or extracting.
- `-v`: Verbose (print member names to stderr on `-c` / `-x`).

## Security & Safety Guarantees

- Strict USTAR magic (`ustar\000`) and header checksum verification.
- Double 512-byte zero-block end-of-archive validation.
- Path traversal protection via `tar_path_safe()`: rejects absolute paths, `..` segments, backslashes, and Windows drive prefixes on both `-t`, `-x`, and `-c`.
- Symlinks (`TAR_TYPE_SYM`) and hardlinks (`TAR_TYPE_LINK`) are rejected to prevent link-based extraction escapes.
- Bounded 4 MiB archive buffer.

## Not Supported (By Design)

- Compression flags (`-z`, `-j`, `-J`): compose with dedicated compression tools or pipes.
- GNU/PAX extended headers, sparse files, device nodes, and symlinks.
