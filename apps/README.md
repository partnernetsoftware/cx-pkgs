# apps

Map of the applications in this directory. Each one is written in cx; the folder README (or the
file named below when there is none) has usage and checks. Reusable libraries live in `pkgs/`,
not here.

## POSIX command line tools

Written from the text of IEEE Std 1003.1-2024. Each can be installed under the standard name.

| App | What it is |
| --- | --- |
| [cxsh](cxsh/README.md) | POSIX shell; runs on Linux, macOS and Windows |
| [cxbox](cxbox/README.md) | `basename` `dirname` `seq` `wc` `head` `tail` `tee` `tr` `cut` `uniq` `cp` `mv` `env` `sleep` `echo` `xargs` `date` `od` `diff` `cmp` `stat` `which` `mktemp` `tac` `rev` `uname` `true` `false` `yes` `nl` `paste` `comm` `fold` `sha256sum` `base64` `expr` `timeout` `id` `whoami` `realpath` `sha1sum` `sha512sum` `printenv` `sync` `nice` `nohup` `dd` `install` `split` `gzip` `gunzip` `zcat` `join` `jq` `expand` `unexpand` `cksum` `truncate` `du` `shuf` `factor` `strings` `xxd` `cat` `mkdir` `rmdir` `rm` `touch` `ln` `chmod` `pwd` `printf` `test` `[` `nproc` `hostname` `more` `less`, and more as they are added (multi-call) |
| [cxbuild](cxbuild/README.md) | `make`, with a GNU make compatibility layer |
| [cxawk](cxawk/README.md) | `awk` |
| [cxsed](cxsed/README.md) | `sed` |
| [cxgrep](cxgrep/README.md) | `grep` |
| [cxfind](cxfind/README.md) | `find` |
| [cxsort](cxsort/README.md) | `sort` |
| [cxdiff](cxdiff/README.md) | `diff` |
| [cxpax](cxpax/README.md) | `pax`, with a tar front end |

## Network

| App | What it is |
| --- | --- |
| [cxserve](cxserve/README.md) | Static-file HTTP/1.1 server with optional TLS 1.3 (Linux x86_64) |
| [px](px/README.md) | Proxy and port-forwarding tool |

## Data and encryption

| App | What it is |
| --- | --- |
| [cxkv](cxkv/README.md) | Command line for the `pkgs/kv` key-value store |
| [cxvault](cxvault/README.md) | File encryption in the age v1 format |

## Developer tools

| App | What it is |
| --- | --- |
| [cxdis](cxdis/README.md) | Disassembler for x86_64 and arm64 (ELF, Mach-O, PE, raw) |
| [cxas](cxas/README.md) | Assembler for x86_64 and arm64: text lines in, listing or raw bytes out |

## Virtual machines and containers

| App | What it is |
| --- | --- |
| [cxemu](cxemu/README.md) | Whole machines: CPU emulation, devices, agent control. **Internal development and research only, not a mature product; not advised for products or commercial use.** Plan and status matrix: `cxemu/prd/` |
| [cx-ctr](cx-ctr/README.md) | Pulls OCI images and runs them as Linux containers |
| [cx-img](cx-img/README.md) | Writes a minimal OCI image from a static program (no Docker, no base image) |

## Running other systems' programs on Linux

| App | What it is |
| --- | --- |
| [cx-windows](cx-windows/README.md) | Part of `cxsimu` (programs in user mode, no guest system): runs Windows x86_64 console programs without a Windows guest |
| [cx-darwin](cx-darwin/README.md) | Part of `cxsimu` (programs in user mode, no guest system): runs programs built for macOS (osx/x86_64, osx/arm64) |
| [cx-linux](cx-linux/README.md) | Part of `cxsimu` (programs in user mode, no guest system): runs static Linux arm64 programs on Linux x86_64 |

## CI

| App | What it is |
| --- | --- |
| [cxq-runner](cxq-runner/README.md) | Host orchestrator for one-job GitHub Actions runners in cxemu VMs |
| [cxq-check](cxq-check/cxq-check.cx) | Runs a command of your working tree in a Windows guest before pushing (usage in the file header) |

## Testing cx itself

| App | What it is |
| --- | --- |
| [progfuzz](progfuzz/README.md) | Differential fuzzer for whole programs against a reference compiler |
| [toolfuzz](toolfuzz/README.md) | Fuzzer for cxawk, cxsed and cxbuild |
| [shape-acct](shape-acct/README.md) | Program with the module set of a small bookkeeping web app |
| [shape-trade](shape-trade/README.md) | Program with the module set of a small market-data client |

## Language tools

| App | What it is |
| --- | --- |
| [wasm2cx](wasm2cx/README.md) | Translates a WebAssembly binary into a `.cx` module |
| [ujs](ujs/README.md) | Standalone research project: a language that compiles to WebAssembly (docs in Chinese) |
| [cxbun](cxbun/README.md) | Parts of Bun rewritten in cx and kept in step with upstream; parts so far: semver, glob matching, glob directory scan, node:path, which, dotenv, JSON, ini, JSON5, TOML, YAML, XML, patches, text diff, shell brace expansion, the shell's lexer and parser, source maps (reading), Markdown to HTML, CSS colours, CSS selectors, CSS style rules with custom and unknown properties, CSS lengths and sizes with calc(), CSS @media rules and media queries, CSS @supports rules, CSS @layer, CSS @container, CSS @page, CSS margin, padding and inset, CSS font properties, CSS transforms, CSS transitions and color-scheme, CSS backgrounds with gradients and positions, CSS borders, CSS flex properties with vendor prefixes, CSS alignment and gap properties, vendor prefixes for transition and transform, CSS border-radius, CSS opacity, aspect-ratio, box-sizing and border-spacing, CSS box-shadow and text-shadow, style() queries of @container, @font-palette-values, @property, url(), @font-face, CSS border-image, @import and @charset, @namespace, @keyframes, CSS animation, vendor forms of selectors, namespaces in attributes, ::picker() and view transitions, rgb() and hsl() with an unresolved alpha, style rules inside style rules, @custom-media and at-rules Bun does not know, @counter-style, image-set(), the mask properties, display, overflow, outline and the rest of Bun's property table, the tar reader, the zip reader, terminal string width, wrapping and slicing. What it shows about cx is in `cxbun/FINDINGS.md`; a first part of the transpiler (`cxjs`: JavaScript and TypeScript to JavaScript) |

## Moved out of apps/

Apps that leave this directory for their own public repository get a line here with the link.
None yet; `cxemu` is planned to become its own repository once its release gates hold.
