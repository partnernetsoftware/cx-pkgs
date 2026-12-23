# cxbun

Parts of [Bun](https://github.com/oven-sh/bun) rewritten in cx, one at a time, each tied to the
upstream files and tests it follows.

The aim is not a better Bun. Bun is a large, well tested project that keeps moving, so a rewrite
that follows it keeps giving cx real work: every part ported shows where cx is slow, awkward or
missing something. Those findings are the result of this app and are kept in
[FINDINGS.md](FINDINGS.md), each with a small example that can be run.

## What is here

| Part | Upstream | State |
| --- | --- | --- |
| semver (`bun/semver.cx`) | `src/semver`, `Bun.semver.order` and `Bun.semver.satisfies` | 864 of 864 cases taken from Bun's tests pass on both backends; the 1,601-entry prerelease list sorts into the order of Bun's snapshot. Range intersection is not ported yet |
| glob (`bun/glob.cx`) | `src/glob/matcher.rs`, `Bun.Glob.match` | 1,492 of 1,492 cases taken from Bun's tests pass on both backends, and 2.5 million random patterns and paths get the same answer as Bun's own matcher. Both of upstream's ways to decide a match are there (the loop and the walk over a node program); its shortcuts (prepared patterns, the step cache) and the directory walker are not ported yet |

```sh
cx build apps/cxbun/cxbun.cx -o cxbun
./cxbun semver satisfies 1.2.3 '^1.0.0'      # true
./cxbun semver order 1.2.3 1.2.3-beta        # 1
./cxbun semver coerce 'x 16.3 y'             # 16.3.0
./cxbun glob match 'src/**/*.{ts,tsx}' src/a/b.tsx    # true
./cxbun glob match '*' .env hide             # false: wildcards do not take dot files
cx run apps/cxbun/tests/check-cxbun.cx       # from the repository root: CHECK_CXBUN failed=0
```

## What is in reach and what is not

Bun 1.5.0 (December 2026) is written in Rust and is MIT licensed. Its JavaScript engine is
JavaScriptCore, a C++ library from WebKit that Bun links and does not contain. cx has no JavaScript
engine: `apps/ujs` is a separate language that compiles to WebAssembly, not JavaScript. So
everything that runs JavaScript (`src/runtime`, `src/jsc`, the test runner, the Node.js
modules) is out of reach until an engine exists, and is listed as `out-of-reach` in
[upstream.tsv](upstream.tsv) only so that its churn stays visible.

The parts that never run JavaScript are in reach, and they are a large share of Bun. The planned
order goes from small to large, and each step is chosen for what it makes cx do:

1. `glob` (the matcher is done; its directory walker next), then `node_path`, `which`, `dotenv`, `ini`: text and paths, POSIX and Windows rules side by side.
2. `parsers` (JSON, JSON5, TOML, YAML, XML): number reading and printing, Unicode.
3. `text_diff`, `shell_parser`, `sourcemap`, `md`, `css`: larger parsers with their own test suites.
4. `archive` (zip, tar) on top of the compression packages already in `pkgs/`.
5. `transpiler` (TypeScript and JSX to JavaScript): the largest part that needs no engine; arenas,
   very large functions and deep recursion, which is where the per-function limits on arm64 will show.
6. `resolver`, `bundler`, and last `install`, which needs the HTTP client and, to be fast, the
   async core and threads that cx is still getting.

## Following upstream

`upstream.tsv` pins one upstream commit and maps each part to the upstream paths it follows, with
the git object id each path had at the pin. Two tools, both in cx, do the rest.

`tools/track.cx` reports what moved since the pin. Only tree objects are read, so a blobless clone
is enough:

```sh
git clone --filter=blob:none --no-checkout https://github.com/oven-sh/bun /tmp/bun
cx run apps/cxbun/tools/track.cx report apps/cxbun/upstream.tsv --repo /tmp/bun origin/main
# CHANGED  semver  src  src/semver/Version.rs  <old id>  <new id>
# PART     semver  same=4  changed=6  gone=0
# CXBUN_TRACK  pin=9749a87...  rows=39  same=5  changed=32  gone=2      (exit 3: something moved)
```

`tools/extract-semver-vectors.cx` and `tools/extract-glob-vectors.cx` make the test vectors from
Bun's own test files, so cxbun is checked against what upstream checks. Only cases written as literals are taken; anything built from
variables is counted as skipped (semver: 106 calls and 22 rows at this pin; glob: 114 assertions)
and never guessed.

When a ported part has changed upstream:

1. `git -C /tmp/bun diff PIN NEW -- <the part's paths>` and carry the change into the cx module.
   The modules keep upstream's control flow and names so the two can be read side by side.
2. Check out the part's files at the new commit and regenerate the vectors:
   `cx run apps/cxbun/tools/extract-semver-vectors.cx /tmp/bun apps/cxbun/tests/vectors`
   (`extract-glob-vectors.cx` for glob).
   A marker that no longer finds its table is an error: upstream restructured the test, and the
   marker list in the tool needs a look.
3. `cx run apps/cxbun/tests/check-cxbun.cx` on both backends. A vector that fails is either a change
   not carried over yet or a cx problem; a cx problem goes into FINDINGS.md with a small example.
4. Write the new pin: `cx run apps/cxbun/tools/track.cx pin apps/cxbun/upstream.tsv --repo /tmp/bun NEW TAG DATE > new.tsv`
   and regenerate `tests/fixtures/lstree-pin.txt` (`git ls-tree NEW -- <paths>`).

Parts that are only planned are in `upstream.tsv` too, so the report also shows which of them
change most, which is worth knowing before choosing the next one.

## Comparing with upstream

Bun's tests do not reach every corner of a matcher with this many paths through it, so the glob
port is also compared with upstream's own code. `src/glob/matcher.rs` builds on its own with
`cargo` once its four imports are stubbed (`SmallVec` from the crate of that name, `Once` as
`std::sync::OnceLock`, and six small functions of `bun_core::strings`). A debug build keeps
upstream's own assertion that its loop and its walk agree. That binary and `cxbun glob lines FILE`
read the same lines, `MODE HEXPATTERN HEXPATH` with MODE `p` or `w` (POSIX, Windows) and `0`, `1`
or `2` (dots: match, skip traversal, hide), and print `MATCHES NEGATED` for each.

At this pin: 2.5 million lines, from random bytes of pattern syntax, from patterns built out of
tokens and nested groups with paths sampled from the pattern and then damaged, and from patterns
up to 1,500 bytes with paths up to 1,200 bytes. No line differed, on either backend.
`tests/vectors/glob-compare.txt` keeps 4,390 of those lines and `glob-compare.want.txt` upstream's
answers; the check replays them. The Rust build is a development aid only: nothing in this
directory needs it, and the generator of the random lines is not in the repository yet (it is a
throwaway script; a cx one belongs in `tools/`).

Redo the comparison when `matcher.rs` changes upstream, and replace the two files.

## Adding a part

Put the module in `bun/<part>.cx` with the prefix `b<xx>_`, add its `part` and `file` rows to
`upstream.tsv`, add a subcommand to `cxbun.cx` with a `vectors` mode, write an extractor for
upstream's tests of that part, and add the cases to `tests/check-cxbun.cx`. Upstream test suites
that need a network or minutes of run time do not go into the pull-request check; they belong in a
nightly run.

## Licence

cxbun is MIT OR Apache-2.0 like the rest of this repository. It is derived from Bun (MIT) and its
vectors from Bun's tests, parts of which come from node-semver (ISC) and from micromatch,
glob-match and globlin (MIT): see [NOTICE.md](NOTICE.md).
