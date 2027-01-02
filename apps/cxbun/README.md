# cxbun

Parts of [Bun](https://github.com/oven-sh/bun) rewritten in cx, one at a time, each tied to the
upstream files and tests it follows.

The aim is not a better Bun. Bun is a large, well tested project that keeps moving, so a rewrite
that follows it keeps giving cx real work: every part ported shows where cx is slow, awkward or
missing something. Those findings are the result of this app and are kept in
[FINDINGS.md](FINDINGS.md), each with a small example that can be run.

## Version

`cxbun --version` prints four numbers, as `1.5.0.7`: the Bun release whose behaviour and tests cxbun
follows, then the number of our own release on it. The first three change only when the answers have
been compared with that Bun release. Where semver is asked for, write `1.5.0+cx.2`.

## What is here

| Part | Upstream | State |
| --- | --- | --- |
| semver (`bun/semver.cx`) | `src/semver`, `Bun.semver.order` and `Bun.semver.satisfies` | 864 of 864 cases taken from Bun's tests pass on both backends; the 1,601-entry prerelease list sorts into the order of Bun's snapshot. Range intersection is not ported yet |
| glob (`bun/glob.cx`) | `src/glob/matcher.rs`, `Bun.Glob.match` | 1,492 of 1,492 cases taken from Bun's tests pass on both backends, and 2.5 million random patterns and paths get the same answer as Bun's own matcher. Both of upstream's ways to decide a match are there (the loop and the walk over a node program); its shortcuts (prepared patterns, the step cache) are not ported yet |
| glob scan (`bun/globwalk.cx`) | `src/glob/GlobWalker.rs`, `Bun.Glob.scan` | 133 of 133 cases from Bun's scan snapshot pass, and 17,000 random scans of a tree with links, link cycles, hidden and odd names give the same paths and the same errors as Bun 1.5.0 itself, on both backends (one scan of a directory that changed meanwhile aside). Options: `dot`, `absolute`, `followSymlinks`, `onlyFiles`, `throwErrorOnBrokenSymlink`. The files are asked about by path, not through directory handles (FINDINGS.md, F10); the link cases are not confirmed on Windows yet |
| node:path (`bun/nodepath.cx`) | `src/node_path/lib.rs`, `path.posix` and `path.win32` | 754 of 754 cases taken from Bun's path tests pass, and 220,000 random calls give the same answer as Bun 1.5.0 itself, on both backends. All of `basename`, `dirname`, `extname`, `isAbsolute`, `normalize`, `join`, `resolve`, `relative`, `toNamespacedPath`, `parse` and `format`, with both sets of rules on every system. Upstream works on bytes and on UTF-16 units; the port has the byte half. Not there: `matchesGlob` (it is the glob part), and the per-drive working directories that Windows keeps |
| which (`bun/which.cx`) | `src/which/lib.rs`, `Bun.which` | Both sets of rules on every system. POSIX rules: 11,000 random lookups in a tree with execute bits, links, directories named like commands and relative `$PATH` entries give the same answer as Bun 1.5.0 itself, on both backends. Windows rules (`.exe`, `.cmd`, `.bat` before `.com`, paths as spelled, the working directory first when starting a program): the tree and the answers of Bun's own Windows test pass, run on every system; they have not run on a Windows machine yet |
| dotenv (`bun/dotenv.cx`) | `src/dotenv/env_loader.rs`, the `.env` files and `util.parseEnv` | 75 of 75 cases taken from Bun's env tests pass on both backends (the files a test writes, the variables it starts Bun with, and what its program prints), and 60,000 random env files and 9,300 random directories of env files give the same variables as Bun 1.5.0 itself. The parser, the expansion of `$NAME`, `${NAME}` and `${NAME:-default}`, the default files of the three modes, `--env-file`, and the rule that FOO and foo are one variable on Windows (as an option on every system). Not ported: what Bun then does with the variables (proxy and colour settings), and which file a value came from. |
| JSON (`bun/json.cx`) | `src/parsers/json.rs`, `json_index.rs`, `json_stage2.rs`: the reader behind `Bun.JSONC.parse`, `.json` files, `package.json`, `tsconfig.json` and quoted values in `.npmrc` | 330 of 330 cases taken from Bun's JSONC tests (with the JSONTestSuite corpus) pass on both backends. 220,000 random documents give the same value or the same error message as `Bun.JSONC.parse` of Bun 1.5.0, and 7,500 more, read as plain JSON, the same warnings and errors at the same line and column as `bun build`. Both of upstream's passes are there, every JavaScript spelling it accepts, and the options for comments, trailing commas and duplicate-key warnings. Nesting stops at 500 levels where upstream asks the stack (FINDINGS.md, F16). Not ported: TOML, YAML, XML, the indentation guess and the value-location helpers |
| JSON5 (`bun/json5.cx`, `bun/idtab.cx`) | `src/parsers/json5.rs`, the reader behind `Bun.JSON5.parse` and `.json5` files, with the identifier tables of `src/bun_core/string/identifier.rs` | 446 of 446 cases taken from Bun's JSON5 tests (with the json5-tests suite) pass on both backends. 320,000 random documents give the same value or the same error message as `Bun.JSON5.parse` of Bun 1.5.0, and every code point from U+0080 up is accepted or refused as the first and as a later character of a key exactly as Bun does. Keys without quotes in any script and with `\uXXXX` escapes, both quotes, line continuations, lone halves of surrogate pairs, signs, hex of any length, `Infinity`, `NaN`, the Unicode white space. Nesting stops at 500 levels where upstream asks the stack (FINDINGS.md, F16). Not ported: the token stream for editing a document, and `Bun.JSON5.stringify` |
| TOML (`bun/toml.cx`) | `src/parsers/toml.rs`, the reader behind `Bun.TOML.parse`, `.toml` files and `bunfig.toml` (TOML 1.1) | 754 of 754 cases taken from Bun's TOML tests (with the toml-test conformance suite: all 217 valid and 491 invalid documents) pass on both backends. 520,000 random documents give the same value or the same error message as `Bun.TOML.parse` of Bun 1.5.0, dates and times as Temporal prints them. Tables, arrays of tables, dotted keys and inline tables with every rule about defining a thing twice; the four kinds of string; integers in four bases with the limits JavaScript sets; the four kinds of date and time. Nesting of values stops at 500 levels, and a table may lie at most 1,000 below the root, however dotted keys and headers made it (Bun asks its stack). The token stream and `Bun.TOML.stringify` are not ported |
| YAML (`bun/yaml.cx`) | `src/parsers/yaml.rs`, the reader behind `Bun.YAML.parse` and `.yaml` files (YAML 1.2), and from `src/runtime/api/YAMLObject.rs` what JavaScript gets | 2,028 of 2,028 cases taken from Bun's YAML tests (all 402 of the YAML Test Suite, the 1,084 rows of the block scalar matrix, and 542 from the hand-written file) pass on both backends. 1.8 million random streams give the same value or the same error message as `Bun.YAML.parse` of Bun 1.5.0. Block and flow sequences and mappings, compact forms, explicit keys, plain, quoted, literal and folded scalars, the core schema's null, bools and numbers, anchors and aliases as shared (and cyclic) values, merge keys, tags, directives, several documents; keys named as JavaScript names them. Nesting stops at 500 nodes inside one another (Bun asks its stack), and sooner, with the same error, once a parse has taken its stack budget: by default 400 KB, enough for some 180 levels on the default back end, raised by a caller with a large stack as cxbun does. The token list for editing and `Bun.YAML.stringify` are not ported |
| XML (`bun/xml.cx`) | `src/parsers/xml.rs`, the reader behind `Bun.XML.parse` and `.xml` files (XML 1.0, Fifth Edition, not validating), with the byte classes of `xml_index.rs` | 2,086 of 2,086 cases taken from Bun's XML tests pass on both backends: 1,936 from the W3C XML Conformance Test Suite as Bun holds it (the documents that must be refused, each with its message, and the ones that must be read, 310 of them down to the canonical form of the result) and 150 from the hand-written file. 750,000 random documents give the same value or the same error message as `Bun.XML.parse` of Bun 1.5.0, as the compact object and as the tree of nodes, from bytes and from a text. The declaration and the encodings it may name (UTF-8, UTF-16 with either byte order, Latin-1), the DOCTYPE with its internal subset, general and parameter entities with the limits on what they may grow to, attribute defaults and normalization, CDATA, comments, processing instructions. Nesting stops at 100,000 elements as upstream's does. Upstream finds where to stop with SIMD; the port scans bytes with the same classes. The forms of the reader for UTF-16 and Latin-1 code units and `Bun.XML.stringify` are not ported |
| patch (`bun/patch.cx`) | `src/text_diff/patch.rs`, `Bun.diff.parsePatch` and `Bun.diff.applyPatch` | 187 of 187 cases taken from Bun's tests of `Bun.diff` pass on both backends. 353,000 random patches and sources give the same value or the same error, message included, as Bun 1.5.0. Reads the patches of `diff -u`, git (renames, copies, modes, new and deleted files, binary files), Mercurial and svn, with the text an email or a commit puts around them; applies the hunks of one file where they say or at the nearest place where they fit, with upstream's limit on that search, to sources with LF or CRLF. A text is UTF-16 code units, as a JavaScript string is. |
| diff (`bun/diff.cx`) | `src/text_diff/tokens.rs`, `lines.rs`, `bit_rows.rs`, `bits.rs` and the searches of `lib.rs`: `Bun.diff.lines`, `words`, `chars`, `hunks` and `createPatch` | 89 of the 96 cases taken from Bun's tests of these functions pass on both backends and none fails; the other 7 ignore the case of letters beyond Latin-1 and are refused as not ported. 120,000 random pairs of texts, from a few tokens to 150,000 lines, give the same changes, hunks and patch as Bun 1.5.0, token for token, and so does every UTF-16 unit as a word and as white space. The result is the one edit script the package `diff` 9 picks among the shortest; lines followed as text, the rows of bits for short and for far-apart sequences, the search by diagonals with its limits on work, `maxEditLength`, `ignoreCase` (Latin-1), `ignoreWhitespace`, `stripTrailingCr`, context and the names and headers of a patch. Texts too long and too far apart for those go to upstream's last resort, the search with bounded work of `lib.rs` on the strips of bits of `bits.rs`: cut at unique tokens, then at the points of furthest progress, until its work is spent; 30 such pairs of 80,000 to 300,000 tokens give Bun's answer byte for byte. Not ported: `Bun.diff.arrays`, lowercasing beyond Latin-1 (such a diff is refused, exit 3), the Latin-1 forms |
| braces (`bun/braces.cx`) | `src/shell_parser/braces.rs`, `Bun.$.braces` | 34 of 34 cases taken from Bun's tests of `Bun.$.braces` pass on both backends. 520,000 random texts give the same words, the same tokens, the same tree or the same error as Bun 1.5.0. A group needs a comma of its own, a group that is never closed is text, a backslash takes the next character; at most 65,536 words and 256 groups. Not ported: the shell's own lexer and parser (`parse.rs`), which the released Bun does not let a program call |
| shell (`bun/shell.cx`) | `src/shell_parser/parse.rs`, `json_fmt.rs`: what `` Bun.$`...` `` does with a script before it runs it | 113 of 113 cases taken from Bun's tests of the lexer and the parser pass on both backends: 43 token lists, 18 trees, 40 scripts that are refused with their message and 12 that are taken. The released Bun shows neither tokens nor trees, but it does say whether it takes a script and why not: 170,000 random scripts get the same answer and the same message as from Bun 1.5.0, and `Bun.$.escape` the same text. Words, quotes, variables, globs, `$( )` and backticks, subshells, redirections, pipelines, `&&` and `||`, `if`, `[[ ]]`, references of JavaScript values. Not ported: running anything, which is the interpreter (`src/shell`) |
| sourcemap (`bun/sourcemap.cx`) | `src/sourcemap/Mapping.rs`, the VLQ code of `src/base64/lib.rs`: what `new SourceMap(payload)` of `node:module` does with `mappings`, and `findEntry` | 13 of 13 cases written out in Bun's tests pass on both backends. 120,000 random mappings texts, whole and damaged, give the same rows for the places asked and the same nine errors at the same byte as Bun 1.5.0. Segments of one, four and five numbers, names, rows sorted when a column runs backwards, upstream's lenient reading of a byte that is no digit. Not ported: making a map, Bun's compact internal form, joining the maps of a bundle |
| md (`bun/md.cx`, `bun/mdtab.cx`) | `src/md`: what `Bun.markdown.html(text, options)` does | 955 of 955 cases taken from Bun's Markdown tests pass on both backends: all 827 examples of the spec files its `md-spec.test.ts` runs (CommonMark 0.31.2, the GFM extensions, the tests of MD4C), compared as that test compares them, and 128 statements of its other tests. 680,000 random texts under random options, one in twelve of the later ones not UTF-8, give the same HTML as Bun 1.5.0, byte for byte, and so does every spec example under ten option sets. Blocks, lists tight and loose, link definitions, emphasis, links and images, raw HTML, entities, tables, strikethrough, task lists, bare addresses, wiki links, heading ids, the tag filter. Not ported: the `render` and `react` callbacks (they call JavaScript), the ANSI renderer, and what no option of the released Bun reaches (footnotes, math, directives, MDX) |
| transpiler (`bun/jslex.cx`, `bun/jsparse.cx`, `bun/jsglobals.cx`, program `cxjs.cx`) | `src/js_parser`, `src/js_printer`, `src/ast`: what `Bun.Transpiler.transformSync` does without options, for JavaScript and for TypeScript | partial, see below: 965 of the 1,226 cases taken from Bun's transpiler tests are Bun's bytes, the other 261 are answered "not ported", none differs |
| color (`bun/color.cx`, `bun/colortab.cx`) | `src/css_jsc/color_js.rs` with `src/css/values/color.rs` and the tokenizer of `src/css/css_parser.rs`: what `Bun.color(input, format)` does | All 593 cases taken from Bun's colour tests and their snapshot file pass on both backends, the five with `calc()` since part 21 (`src/css/values/calc.rs`: `calc()` and twenty more math functions wherever a colour takes a number, a percentage or an angle; of 240,000 random colours with such functions, 148 need a sum of lengths in unlike units inside `atan2()`, which is not ported, 239,795 are the same bytes as from Bun, 56 differ in the last digits of a float and 1 by more). Of 820,000 random colours of part 20, 806,473 have an answer without `calc()`: 99.95% of those are the same bytes as from Bun 1.5.0, 377 differ in the last digits of a printed float and 16 by more, all for one reason: Bun takes `powf`, `sinf`, `cosf` and `atan2f` from the machine's C library, whose results are not always the nearest float, and the port has its own, which give the same bits on every system (with the C library's put in, a development build gives Bun's bytes for all of them). Names, hex forms, `rgb()`, `hsl()`, `hwb()`, `lab()`, `lch()`, `oklab()`, `oklch()`, `color()` with nine spaces, `none`, relative colours (`from`), `color-mix()` with the four hue methods, `light-dark()`, system colours, a number as 0xRRGGBB; out as `css`, `hex`, `HEX`, `number`, `rgb`, `rgba`, `hsl`, `lab`, three ANSI forms, objects and arrays. Not ported: `calc()` and the other math functions (the next part), the `ansi` format that asks the terminal, and the rest of `src/css`, the parser and printer for style sheets |
| css style rules (`bun/csstok.cx`, `bun/cssrule.cx`, `bun/cssprop.cx`) | `src/css/selectors` (`parser.rs`, `selector.rs`, `builder.rs`) with `parse_nth` and the identifier and string writers of `src/css/css_parser.rs`; `src/css/properties/custom.rs` (a value kept as tokens), `values/calc.rs`, `length.rs` and `percentage.rs` (lengths and math functions that stay written), `properties/size.rs`, `properties/margin_padding.rs`, `properties/font.rs`, `properties/transform.rs`, `values/angle.rs`, `properties/transition.rs`, `values/easing.rs`, `values/time.rs`, `properties/ui.rs`, `properties/background.rs`, `values/gradient.rs`, `values/image.rs`, `values/position.rs`, `properties/border.rs`, `properties/border_radius.rs` with `values/size.rs`, `properties/border_image.rs`, `properties/flex.rs`, `properties/align.rs`, `values/alpha.rs`, `properties/box_shadow.rs`, `declaration.rs`, `media_query.rs` with `values/ratio.rs`, `values/resolution.rs` and `rules/media.rs`, `rules/supports.rs`, `rules/layer.rs`, the merging of rules in `src/css/rules/mod.rs` and `mangle.rs`, and the cut of a repeated rule in `src/bundler/linker_context/findDuplicateCSSRules.rs`: style rules, `@media`, `@supports`, `@layer`, `@container` and `@page` rules as `bun build` reads them and writes them, minified or in full | Bun's own CSS test file gives 1,065 cases (`minify_test` and `cssTest` calls), and all are replayed: all 1,065 pass on both backends since part 59 (1,064 after part 58, 1,063 after part 57, 1,061 after part 56, 1,059 after part 55, 1,055 after part 54, 493 after part 31, 608 after part 32, 696 after part 33, 808 after part 34, 860 after part 35, 884 after part 36, 904 after part 37; 106 after part 22, which took one rule with one declaration, 262 after part 23, 316 after part 24, 363 after part 25, 368 after part 26, 383 after part 28, 451 after part 30), none fails, 1 is counted as not ported and waits for the part to come. Since part 38 `transition`, its four longhands, `transform` and the properties beside it are read under the vendor prefixes the property table gives them, and a value given under several prefixes is held once and written once for each; of 260,000 random sheets full of them the port writes 140,752 to the byte, refuses 60,825 with Bun, differs on none, and answers "not ported" for 58,423. Since part 37 the alignment and gap properties are read: `align-content` and `justify-content` become `place-content`, likewise `place-self` and `place-items`, `row-gap` and `column-gap` become `gap`, and the alignment names of the old flexbox drafts are kept under their prefixes; of 260,000 random sheets full of them the port writes 134,837 to the byte, refuses 62,494 with Bun, differs on none, and answers "not ported" for 62,669. Since part 36 the flex properties are read, the first with their vendor prefixes: `flex-direction` and `flex-wrap` become `flex-flow`, the three parts become `flex` in its shortest form (`1 1 0%` is `1`), and a value given under several prefixes is written once for each, prefixed first; of 260,000 random sheets full of them the port writes 136,475 to the byte, refuses 63,179 with Bun, differs on none, and answers "not ported" for 60,346. Since part 35 `border` and the 43 properties of its sides are read: the eight sides are held to the end of the rule and written as the fewest declarations upstream finds (`border` with the one part that differs beside it, the three shorthands of a part, `border-block`); of 260,000 random sheets full of them the port writes 135,846 to the byte, refuses 62,438 with Bun, differs on none, and answers "not ported" for 61,716. Since part 33 `transition` with its four longhands and `color-scheme` are read: a time is written in the shorter of seconds and milliseconds, a `cubic-bezier()` that has a name by its name, a longhand after a `transition` is written into it with the shorter lists going round; of 260,000 random sheets full of them the port writes 141,456 to the byte, refuses 60,845 with Bun, differs on none, and answers "not ported" for 57,699. Since part 32 `transform`, `translate`, `rotate`, `scale`, `perspective` and the three keyword properties beside them are read: a minified sheet gets the shorter function where one says the same (`translate(0,2px)` is `translateY(2px)`, `rotateZ` is `rotate`), a scale in percent is written as a number, radians become degrees when that is shorter, and the four are held to the end of the rule; of 260,000 random sheets full of them the port writes 141,440 to the byte, refuses 60,611 with Bun, differs on none, and answers "not ported" for 57,949. Since part 31 `font` and its seven longhands are read (`font-family`, `font-size`, `font-style`, `font-variant-caps`, `font-weight`, `font-stretch`, `line-height`): a minified sheet gets `400` and `700` for `normal` and `bold` and a percentage for a stretch keyword, a family name loses its quotes when that is shorter and reads back as the same name, a longhand after a `font` is written into it, and longhands alone are written in upstream's order but never made a shorthand; of 260,000 random sheets full of such declarations the port writes 134,201 to the byte, refuses 66,562 with Bun, differs on none, and answers "not ported" for 59,237. Since part 30 `margin`, `padding`, `scroll-margin`, `scroll-padding`, `inset` and their sides are read, physical and logical, with `auto`, lengths, percentages and math functions: four sides of a family are written as its shorthand in as few values as say the same, two logical sides as the pair of their axis, a side after a shorthand goes into it, and a value that is no length stays where it stood as the author wrote it; of 260,000 random sheets full of such declarations the port writes 123,874 to the byte, refuses 78,305 with Bun, differs on none, and answers "not ported" for 57,821. Since part 29 `@page` is read, with its selectors (a name, `:first`, `:left`, `:right`, `:last`, `:blank`) and the sixteen margin rules inside it; its declarations are read as those of a style rule and then left alone, in their order and with their repetitions, because upstream minifies nothing in it; none of Bun's cases turns on that alone (they set `margin`, which is not ported), so the count stays, and of 260,000 random sheets with such rules the port writes 110,406 to the byte, refuses 126,010 with Bun, differs on none, and answers "not ported" for 23,584. Since part 28 `@container` is read, with a name, a condition or both: the condition is read by the reader of media queries with the six features of a container in place of the 39 of a medium, so `min-width: 100px` is written `width>=100px` and a feature of `@media` is an unknown name kept as written; a container left with nothing stays, two with the same prelude are not joined, and a `style()` query is answered "not ported"; of 260,000 random sheets with such rules the port writes 101,211 to the byte, refuses 118,779 with Bun, differs on none, and answers "not ported" for 40,010. Since part 27 `@layer` is read, as a block with a name or without and as a statement of names: a layer alone in a layer joins its name (`@layer a.b`), one without rules is left as the statement of its name, and a rule that names a layer is never cut as a repetition; none of Bun's 1,065 cases turns on that alone, so the count stays, and of 260,000 random sheets with such rules Bun writes 135,566, the port writes 118,134 of them to the byte, refuses 105,663 with Bun, differs on none, and answers "not ported" for 36,203. Since part 26 `@supports` rules are read as well, inside and around `@media`: `not`, `and`, `or` and the parentheses around them are read and written anew, `selector()` and a declaration in parentheses are kept as the author wrote them; of 260,000 random sheets with such rules Bun writes 127,008, the port writes 113,746 of them to the byte, refuses 113,659 with Bun, differs on none, and answers "not ported" for 32,595. Since part 25 `@media` rules are read, to any depth, with their queries: media types with `only` and `not`, conditions joined by `and`, `or` and `not`, the 39 features Bun knows with the kind of value each takes (a length, a number, an integer, a ratio, a resolution, a keyword), ranges written either way round, and what is no condition kept as written; rules with the same query are joined, an `@media all` is unwrapped, a `not all` or an empty one dropped, and a top-level rule that a later one repeats is cut as the bundler cuts it; of 260,000 random sheets with such rules Bun writes 162,249, the port writes 136,448 of them to the byte, refuses 74,178 with Bun, differs on none, and answers "not ported" for 49,374. Since part 24 `width`, `height`, their `min-` and `max-` forms and the six logical sizes are read as Bun reads them: keywords with their vendor spellings, lengths, percentages, and `calc()`, `min()`, `max()`, `clamp()`, `round()`, `rem()`, `mod()`, `abs()`, `sign()` and `hypot()` kept as a tree and shortened where arithmetic allows; of 240,000 random sheets of such declarations Bun writes 146,454, the port writes 117,646 of them to the byte, refuses 68,119 with Bun, differs on none, and answers "not ported" for 54,235. Since part 23 a sheet may hold several rules, and a block several declarations: custom properties, properties Bun does not know and `color`, their values kept as lists of tokens in which colours, lengths, angles, times and resolutions are rewritten as Bun rewrites them, `var()` and `env()`, `!important`, the `*zoom` hack; rules with the same selectors or the same declarations are merged, a rule a later one repeats is dropped, and neither happens for a selector some browser may not read or once `revert-rule` is written anywhere. Of 230,000 random sheets Bun writes 114,031 and refuses 115,969; the port writes 91,540 of the first to the byte, refuses 83,470 of the second, differs on none, and answers "not ported" for 54,990. Of 240,000 random style rules, Bun writes 95,215 and refuses 144,785; the port writes 84,539 of the first to the byte, refuses 130,717 of the second, differs on none, and answers "not ported" for 24,744. Type selectors and namespaces, ids, classes, attributes with every operator and flag, the tree-structural classes, An+B with `of`, `:is()` `:where()` `:not()` `:has()`, `:host()`, `::slotted()`, `::part()`, `:lang()`, `:dir()`, `::cue()`, 68 pseudo-classes and 29 pseudo-elements by name with the rules for what may follow which, `&`, forgiving lists, duplicate selectors dropped when minifying. Not ported (as of part 60; the sections below say what each part took): a `url()` that names a file (the bundler loads it), lowering for target browsers, the vendor prefix of `background-clip`, `env()` in a query, a `url()` in an at-rule Bun does not know, and the at-rules `@viewport`, `@-moz-document`, `@starting-style`, `@scope`, `@font-feature-values`, `@position-try`, `@view-transition` and `@function` |
| ini (`bun/ini.cx`) | the `Parser` of `src/ini/lib.rs`, which reads `.npmrc` | 58 of 58 cases taken from Bun's ini tests pass on both backends, each with the variables its test sets. Sections with dotted names, `key[]` arrays, quoted texts read with the JSON reader, comments, escapes, and `${NAME}` / `${NAME?}` from the dotenv map. The released Bun has no door to this parser, so there is no comparison on random input for this part: beyond Bun's own cases the check has only cases written from reading the source. Not ported: what an `.npmrc` means once read (registries, credentials, install options) |

```sh
cx build apps/cxbun/cxbun.cx -o cxbun
./cxbun semver satisfies 1.2.3 '^1.0.0'      # true
./cxbun semver order 1.2.3 1.2.3-beta        # 1
./cxbun semver coerce 'x 16.3 y'             # 16.3.0
./cxbun glob match 'src/**/*.{ts,tsx}' src/a/b.tsx    # true
./cxbun glob match '*' .env hide             # false: wildcards do not take dot files
./cxbun glob scan '**/*.{ts,tsx}' --cwd src  # the matching files under src, sorted, one per line
./cxbun glob scan 'packages/*' --all --follow    # directories too, and through links
./cxbun path posix relative /a/b/c /a/d      # ../../d
./cxbun path win32 join 'C:/a' '../b' 'c.txt'    # C:\b\c.txt
./cxbun path win32 parse 'C:/d/f.txt'        # root, dir, base, ext and name, one per line
./cxbun which sh                             # /usr/bin/sh
./cxbun which tool --rules win32 --path 'C:/tools;C:/bin'    # the Windows rules, on any system
./cxbun dotenv load --cwd app                # the variables a Bun process started in app/ would have
./cxbun dotenv load --clean --set NODE_ENV=production --env-file .env.shared,.env.prod
./cxbun dotenv parse .env                    # util.parseEnv: KEY="value" lines, nothing expanded
./cxbun json parse tsconfig.json             # one line of JSON; comments and trailing commas are read
./cxbun json parse package.json --strict     # one complete JSON value; errors give line:column
./cxbun json5 parse config.json5             # one line; NaN, Infinity and -0 stay those words
./cxbun toml parse bunfig.toml               # one line; a date is Instant(1979-05-27T07:32:00Z)
./cxbun yaml parse config.yaml               # one line, as JavaScript sees it; a shared value is *N the second time
./cxbun xml parse feed.xml                   # one line of JSON: attributes as "@name", text beside them as "#text"
./cxbun xml parse feed.xml --nodes           # { name, attributes, children }, comments and instructions kept
./cxbun patch parse change.patch             # one line of JSON: the files, their names and their hunks
./cxbun patch apply old.txt change.patch     # the patched text; a hunk that does not fit says why
./cxbun diff text old.txt new.txt            # one line of JSON: the runs kept, removed and added, by lines
./cxbun diff text old.txt new.txt --words --ignore-case
./cxbun diff hunks old.txt new.txt --context 1
./cxbun diff patch old.txt new.txt --old-name a/file --new-name b/file > change.patch
./cxbun braces expand 'src/{a,b{c,d}}.ts'    # src/a.ts, src/bc.ts, src/bd.ts, one a line
./cxbun shell check 'ls | wc > n && (cd x; make)'   # silent and exit 0 when Bun's shell takes it; else its message, exit 1
./cxbun shell tree 'echo "$HOME"/*.c'        # the parsed script as one line of JSON; `tokens` for the lexer's view
./cxbun sourcemap find app.js.map 120 14     # where line 120, column 14 of the generated file came from (both from 0)
./cxbun sourcemap decode 'AAAA,CAACA;AACDC'  # the rows of a mappings text, one a line
./cxbun md html README.md --heading-ids      # the HTML that Bun.markdown.html makes of the file; options as --autolinks, --wiki-links, --tag-filter, --no-tables
./cxbun color to hsl 'oklch(0.7 0.15 150)'    # what Bun.color makes of a colour; formats as css, hex, number, rgb, lab, '{rgba}', ansi-256
./cxbun color number css 16711680            # a number as 0xRRGGBB (alpha above, when the number is larger)
./cxbun css minify a.css                     # style rules as `bun build --minify --target=bun` writes them; `css pretty` in full
./cxbun ini parse .npmrc                     # one line of JSON; ${NAME} is replaced from the environment
cx run apps/cxbun/tests/check-cxbun.cx       # from the repository root: CHECK_CXBUN failed=0
cx run apps/cxbun/tests/check-cxbun-css.cx   # the CSS cases of that check, apart since part 30: CHECK_CXBUN_CSS failed=0
cx run apps/cxbun/tests/check-cxbun-css2.cx  # the CSS cases from part 56 on, a file of their own (FINDINGS.md, F34): CHECK_CXBUN_CSS2 failed=0
```

`bun/bytes.cx` is the one module with nothing from upstream in it: the growing byte
buffer that ten of the modules above use, one type for all of them, and since part 36
the plainer buffer of three more and the piece of text of another three (why they are
shared: `FINDINGS.md`, F30).

## What is in reach and what is not

Bun 1.5.0 (December 2026) is written in Rust and is MIT licensed. Its JavaScript engine is
JavaScriptCore, a C++ library from WebKit that Bun links and does not contain. cxbun has an engine
of its own, written in cx (see "The engine"). It is young: what it cannot do yet it says and stops.
Rows marked `out-of-reach` in [upstream.tsv](upstream.tsv) were marked before the engine existed.

The parts that never run JavaScript are in reach, and they are a large share of Bun. The planned
order goes from small to large, and each step is chosen for what it makes cx do:

1. `glob` (the matcher and the directory walk are done), `node_path` and `which` (done), then `dotenv` and `ini` (done): text and paths, POSIX and Windows rules side by side.
2. `parsers` (JSON is done, since `ini` reads quoted values with it, JSON5, TOML, YAML and XML are done too): number reading and printing, Unicode.
3. `text_diff` (done: patches and the search for a diff), `shell_parser` (done: brace expansion, the shell's lexer and parser), `sourcemap` (done: reading the mappings and finding a place; next: making a map), `md` (done: Markdown to HTML), `css` (done: colours, `Bun.color`, with `calc()` and the math functions, the selectors of a style rule, values kept as tokens, custom and unknown properties, and the merging of rules; next: vendor prefixes, at-rules, the properties by group): larger parsers with their own test suites.
4. `archive` (zip, tar) on top of the compression packages already in `pkgs/` (done: reading and writing tar;
   next: zip).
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

`tools/extract-semver-vectors.cx`, `tools/extract-glob-vectors.cx`,
`tools/extract-glob-scan-vectors.cx` and `tools/extract-path-vectors.cx` make the test vectors from
Bun's own test files, so cxbun is checked against what upstream checks. The scan extractor takes the fixture tree from `util.ts`, the pattern tables from `scan.test.ts` and the answers from the snapshot file, and replays them in the order of the tests; the three tests there that ask fast-glob instead of Bun are left out. Only cases written as literals are taken; anything built from
variables is counted as skipped (semver: 106 calls and 22 rows at this pin; glob: 114 assertions)
and never guessed. The path extractor reads twelve files of `test/js/node/path`: calls written out
inside `assert.strictEqual` or `expect(...).toBe`, the tables of rows that the join, resolve,
relative and parse tests loop over, and the named tables of `parse-format.test.js`; a row with
`process.cwd()` or any other computed value in it is left out. The dotenv extractor reads
`test/cli/run/env.test.ts`, whose tests are programs; "Comparing with upstream" says how.
The JSON extractor reads the three tables of the JSONTestSuite corpus in
`test/js/bun/jsonc/json-test-suite.test.ts` (must parse, must throw, parses to this value) and
the assertions of `jsonc.test.ts` that are written out; two corpus rows whose text is computed
are left out. The ini extractor reads `test/js/bun/ini/ini.test.ts` and `foo.ini`: the
`expect(parse(...)).toEqual(...)` assertions, the two `test.each` tables and the 35 `envVarTest`
calls with their variables; one test whose text is computed and nine that build broken UTF-8
from bytes are left out. The JSON5 extractor reads `json5-test-suite.test.ts` and
`json5.test.ts` of `test/js/bun/json5`: `expect(JSON5.parse(...))` with `toEqual` or `toBe`
and a value written out, the `const parsed = JSON5.parse(input)` form with its expectation,
and `expect(() => JSON5.parse(...)).toThrow(...)` with its message; 446 rows from the 491 lines that call it
at this pin. Texts built with `${}` or a helper, and the stringify tests, are left out.
The TOML extractor reads `toml-test-suite.test.ts` and `toml.test.ts` of `test/js/bun/toml`:
the suite's `input` and `expected` pairs (a date there is `dt("kind", "text")`), its
`try { TOML.parse(input) }` blocks with the message each expects, the nine documents given
as base64 because they are not UTF-8, and from the hand-written file the assertions that are
written out (`expect(TOML.parse(...)).toEqual(...)`, `syntaxError(...).message`, one key of
a result); 754 rows at this pin, all 708 cases of the suite among them. A name declared with
`let` is never followed, since the text behind it can change. The stringify tests and the
ones that look at Temporal objects by their methods are left out.
The YAML extractor reads `yaml-test-suite.test.ts`, `yaml-block-scalar-matrix.test.ts` and
`yaml.test.ts` of `test/js/bun/yaml`: the suite's `input` and `expected` pairs and its
`expect(() => { return YAML.parse(input); }).toThrow()` cases, the matrix's
`test.each([[id, text, value], ...])` tables whose callback is the one comparison, and from
the hand-written file the assertions that are written out, a `toThrow("text")` with the
text the message must hold; 2,028 rows at this pin, all 402 cases of the suite among them.
A test marked `todo`, `skip` or `failing` gives no rows: what it says is not so yet. The
stringify tests, and the ones that look at a result with JavaScript (`toBe` of two aliases),
are left out.
The XML extractor reads `xml-test-suite.test.ts` and `xml.test.ts` of `test/js/bun/xml`.
The first is the W3C XML Conformance Test Suite as upstream's generator wrote it down: an
`input` that is a text or, where the case is about encodings, bytes in base64, and then
`expectRejects(input, message)` or `expectParses(input)`, the latter with the canonical
form of the result and the compact object where the suite gives one. From the hand-written
file come the assertions that are written out: `expect(XML.parse(...)).toEqual(...)` in
either form, `syntaxError(...).message` with `toBe` or `toContain`, and `toThrow`. 2,086
rows at this pin, 1,936 of the suite's 1,995 cases among them (the rest look at a result
with JavaScript). A test marked `todo`, `skip` or `failing` gives no rows, and neither do
the stringify tests. `cxbun xml vectors` writes the canonical form itself, as the test
file's `canonicalize` does: attributes in the order of their code points, comments left
out, seven characters escaped.
The patch extractor reads `diff.test.ts` of `test/js/bun/diff`, the tests of
`Bun.diff.parsePatch` and `Bun.diff.applyPatch` in it. They are tables: rows given one
after the other to a body of a few lines, and the rows are written with names, templates
and spreads (`${body}`, `{ ...hunk, oldStart: 5 }`, `replace(2)`). So this extractor
evaluates: texts, numbers, lists and objects, the names a `const` gave, calls of arrow
functions that are one expression, and then the `expect` statements of the body, once for
each row, with `if (typeof expected === "string")` choosing between two of them. 187 rows
at this pin. The rows it leaves out make their patch with `createPatch`, or a list with
`Array(2).fill`, and the tests that build their inputs in loops give none.
The same run writes `diff.vectors.tsv`, from the tests of `lines`, `words`, `chars`,
`hunks` and `createPatch` in that file: a row holds the function and its options, the two
texts, and the result as `JSON.stringify` gives it, or the code and message of the error.
It follows the forms those tests use (`expect(diff.lines(a, b, options)).toEqual(value)`,
the same through the file's `short` helper, whose text it checks before it trusts it,
`toBeUndefined()`, `diff[name](...)` in a table, and `toThrow` with a code and a message).
96 rows at this pin; the tests of `arrays` and the ones that make their texts in loops give
none.

The braces extractor reads `brace.test.ts` of `test/js/bun/shell` and takes what is written
out: `expect($.braces(text)).toEqual([...])`, the same through `const result`, and the rows
`[text, [...]]` of the tables. 34 rows at this pin. The tests of the limits build their
texts in a child process (`Buffer.alloc(256 * 3, "{a,")`), so they give no rows; the check
builds the same texts and holds what Bun answered. The tests that run a shell command are
not about this part.

The shell extractor reads `lex.test.ts` and `parse.test.ts` of the same directory. It takes
the calls ``lex`...` `` and ``parse`...` `` with the value they are compared with (written
after `toEqual(` or kept in `expected`, a JavaScript object that it writes out as JSON with
the keys in upstream's order and `redirect({...})` spelled out), the tables of scripts with
the message each must be refused with, and the `TestBuilder.command` chains: one with
`.error("...")` is a script that is refused, one without is a script that is taken. A
`${{ raw: "..." }}` is put into the script as text and a `${buffer}` becomes the reference
of a JavaScript object, as Bun's own template function does. 113 rows at this pin; 4 calls
are skipped because their script or their value is not written out where the call is, and
what a command prints when it runs is not about this part.

The source map extractor reads three files and takes little, because upstream's tests of
this part mostly build their mappings in loops and compare two runs of Bun with each
other: the two texts that `src/base64/lib.rs` writes out for a number, the maps of
`test/js/node/module/sourcemap.test.js` with the place asked and the snapshot of the
answer, and from `test/js/bun/sourcemap/negative-vlq-mapping.test.ts` the mappings with
the error each must give and the maps that must or must not be taken. 13 rows at this
pin; one call is skipped (its answers are compared as a whole object).

The Markdown extractor has the least to guess of all: upstream's `md-spec.test.ts` reads
spec files, and the extractor reads the same eight files the same way: every example
between two fences of 32 backticks, the arrow that stands for a tab, the flag lines behind
a second "." turned into options as the test turns them. That is 827 rows, compared as the
test compares them, after its `normalizeHtml` (white space around block tags, the order
of attributes and the case of tags do not count), which `cxbun md vectors` has in cx. The
676 examples of `spec.txt` and `spec-gfm.txt` are the examples of the CommonMark and GFM
specifications, which are under CC-BY-SA 4.0; they go to a file of their own,
`md-spec.vectors.tsv`, that says so. From `md-heading-ids.test.ts`,
`md-edge-cases.test.ts` and `gfm-compat.test.ts` it takes the statements that are written
with literals: `expect(Markdown.html(TEXT, OPTIONS)).toBe(TEXT)`, `.toContain`, `.not.toContain`,
the `render` and `renderGFM` helpers with `.trim()` or `normalize()`, and names that a
`const` of the same test gave to a text, to options or to a result. 128 rows at this pin;
147 statements are skipped (loops, generated texts, the callback and React tests).
`tools/extract-md-tables.cx /tmp/bun apps/cxbun/bun/mdtab.cx` writes the three tables
again from upstream's: 351 ranges of Unicode punctuation (`helpers.rs`), 351 case foldings
(`unicode.rs`) and 2,125 named character references (`entity.rs`).
The colour extractor reads `test/js/bun/css/color.test.ts` and its snapshot file. From
the test it takes `expect(color(INPUT, FORMAT)).toBe(...)`, `.toEqual(...)`,
`.toStrictEqual(...)` and `.toBeNull()` with literal arguments, the same inside
`test.each` and `describe.each` over a table written in place or named by a `const`, and
two calls compared with each other (a row `same`); from the snapshots the entries whose
input is a text or a number. 593 rows at this pin: 217 with an answer, 122 nulls, 14
pairs, 240 snapshots. Inputs that are objects or arrays are left out (the command line has
no door for them), and so is the `ansi` format, whose answer depends on the terminal.
`tools/extract-color-tables.cx /tmp/bun apps/cxbun/bun/colortab.cx` writes the tables
again from upstream's: 148 colour names and 42 system colours (`css_parser.rs`,
`color.rs`), the 31 names shorter than their hex form, the 156 routes between colour
spaces that upstream declares with `convert_via!` (`color_generated.rs`), and the table of
16 terminal colours (`color_js.rs`).
The CSS extractor reads `test/js/bun/css/css.test.ts`, the file Bun took over from
Lightning CSS. It takes `minify_test(SOURCE, WANT)` (a row `min`: the minified sheet is
WANT to the byte) and `cssTest(SOURCE, WANT)` (a row `css`: the sheet in full is WANT,
white space aside, as the test compares) when both texts are written out. 1,065 rows at
this pin, 959 and 106; 89 calls are skipped: those with browsers to compile for or with
options, and those whose text goes through `indoc` or holds `${}`. `cxbun css vectors`
replays every row and says how many pass, fail and are not ported, so the count of
passes is the measure of how much of Bun's CSS is ported.
`tools/extract-css-properties.cx /tmp/bun apps/cxbun/bun/cssprop.cx` writes the table of
the 251 property names Bun knows, each with the vendor prefixes it may carry, from the
`define_properties!` table of `src/css/properties/property_table.rs`; a name that is not
there is an unknown property, whose value stays a list of tokens.
`tools/extract-id-tables.cx /tmp/bun apps/cxbun/bun/idtab.cx` writes the identifier tables
again from upstream's (658 ranges that may start an identifier, 766 that may continue one).

When a ported part has changed upstream:

1. `git -C /tmp/bun diff PIN NEW -- <the part's paths>` and carry the change into the cx module.
   The modules keep upstream's control flow and names so the two can be read side by side.
2. Check out the part's files at the new commit and regenerate the vectors:
   `cx run apps/cxbun/tools/extract-semver-vectors.cx /tmp/bun apps/cxbun/tests/vectors`
   (`extract-glob-vectors.cx` and `extract-glob-scan-vectors.cx` for glob, `extract-path-vectors.cx` for node:path,
   `extract-dotenv-vectors.cx` for dotenv, `extract-json-vectors.cx` for JSON,
   `extract-ini-vectors.cx` for ini, `extract-json5-vectors.cx` and `extract-id-tables.cx`
   for JSON5, `extract-toml-vectors.cx` for TOML, `extract-yaml-vectors.cx` for YAML,
   `extract-xml-vectors.cx` for XML, `extract-patch-vectors.cx` for patches and for the
   diff: it writes both files, `extract-braces-vectors.cx` for braces,
   `extract-shell-vectors.cx` for the shell's lexer and parser,
   `extract-sourcemap-vectors.cx` for source maps, `extract-md-vectors.cx` and
   `extract-md-tables.cx` for Markdown, `extract-color-vectors.cx` and
   `extract-color-tables.cx` for colours, `extract-css-vectors.cx` and
   `extract-css-properties.cx` for style sheets).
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

The directory walk is compared with Bun itself: the released `bun` binary of the pinned version
runs `new Bun.Glob(pattern).scanSync(options)` over a tree, `cxbun glob scan` runs over the same
tree, and the sorted paths (or the fact of an error) are compared case by case. The tree has
nested directories, hidden names, names with spaces, glob characters and non-ASCII letters, links
to files and directories (relative, absolute, broken), links that point at an ancestor, and two
links to one target. The cases are random: half of them patterns put together from names and
wildcards, half made from a real path of the tree with some of its segments replaced by `*`,
`**`, classes, braces and groups, so that about half of all scans find something; with random
working directories, absolute patterns, `.` and `..` segments, and every combination of the
options. At this pin: 17,000 scans on the default backend, on Tape and with the floor compiler.
One differed, and only because its pattern walked the system's temporary directory while other
programs wrote there; the other 16,999 gave the same answer. The `bun` binary is a development aid only, like the Rust build above.

`node:path` is compared with Bun itself too. A script run by the released `bun` binary makes
random paths out of separators of both kinds, dots, drive letters, UNC prefixes, names with and
without extensions, spaces and a non-ASCII letter, calls every function of `path.posix` and
`path.win32` on them, and writes the calls and Bun's answers as a vector file, which
`cxbun path vectors` replays. `resolve`, `relative` and `toNamespacedPath` read the working
directory, so the script runs in `/cxbun/cwd`, the directory the vectors assume. At this pin:
220,000 calls, on the default backend, on Tape and with the floor compiler; none differed.

`which` is compared with Bun itself for the POSIX rules: `Bun.which(bin, { PATH, cwd })` in the
released binary against `cxbun which BIN --path LIST --cwd DIR --rules posix`, both started in the
same directory, over a tree with executables, files without the execute bit or with only the
group's, links to files and directories, a dangling link, directories named like commands, and
random lists of absolute, relative, empty and missing `$PATH` entries. At this pin: 11,000
lookups, a fifth of which find something; none differed. Bun on Linux cannot be asked for the
Windows rules, so those are checked against the expectations written in Bun's Windows test.
Upstream's tests for this part are imperative (`test/js/bun/util/which.test.ts`), so there is no
extractor: the cases in `tests/check-cxbun.cx` were carried over by hand.

dotenv is compared with Bun itself in two ways. `util.parseEnv` in the released binary reads
random env files, and `cxbun dotenv parse` reads the same files: 60,000 of them, built from
keys of every allowed and some forbidden shapes, `=` and `: ` with white space and line ends
around them, the three quotes closed and left open, escapes, comments, text after a closing
quote, carriage returns, a byte order mark, and every form of `$` expansion. For the loading,
a directory gets a random choice of the eight default files, three more for `--env-file` and
random texts in all of them; `bun -e` is started there with a random `NODE_ENV` or `BUN_ENV`,
random variables of its own and random `--env-file` arguments (comma lists, missing files, a
directory, an absolute path, the empty text), prints its `process.env`, and
`cxbun dotenv load --clean` with the same variables and arguments must print the same: 9,300
directories (9,000 of them again on Tape and with the floor compiler). None differed in either, on the default backend, on Tape and with the floor
compiler. `tests/vectors/dotenv-compare.txt` keeps 3,500 of the files and
`dotenv-compare.want.txt` what Bun made of each; the check replays them with
`cxbun dotenv lines`.

Bun's env tests are programs: a test writes files, starts Bun on a small script and compares
what the script prints. `tools/extract-dotenv-vectors.cx` follows the ones it can read to the
letter (its header lists the shapes) and leaves the rest out: 75 vectors from 86 tests at this
pin. A vector keeps the files, the variables, the `--env-file` arguments and, as a template,
what the test's script prints, so `cxbun dotenv vectors` can make the same files in a scratch
directory and print the same line.

The JSON reader is compared with Bun itself through the two doors that reach it in the
released binary. `Bun.JSONC.parse` gives the value or the message of the first error, and
`bun build ./t.json` prints every warning and error of a plain JSON file with its line and
column. (`JSON.parse` and `require("x.json")` are JavaScriptCore's reader, not this one.)
`tools/gen-json-cases.cx SEED COUNT` writes the documents: values grown from a grammar that
knows every form upstream accepts (hexadecimal, octal and binary numbers, `_` separators,
`.5`, `-` apart from its digits, both quotes, every escape, lone surrogates, escaped
`\u0074rue`, comments, exotic white space, duplicate and numeric keys), four in ten then
damaged by cutting, doubling or swapping bytes. At this pin: 220,000 documents through the
first door and 7,500 through the second, on the default backend, on Tape and with the floor
compiler; none differed. One difference is known and kept: upstream indexes a document in
windows of 8 KB as it goes, so with no end check it can return a value and never see a stray
`/` far behind it, where the port, which indexes the whole text first, reports it (50 of 576
large documents; `Bun.JSONC.parse` only). `tests/vectors/json-compare.txt` keeps
2,900 of the documents and `json-compare.want.txt` what Bun made of each; the check replays
them with `cxbun json lines`.

The JSON5 reader has its door in the released binary, `Bun.JSON5.parse`, which gives the
value or the message of the error (no place: the message is all a caller sees).
`tools/gen-json-cases.cx SEED COUNT json5` writes the documents: the JSON grammar above plus
what only JSON5 has (keys without quotes, among them escapes, letters of other scripts,
characters that may continue but not start a key and characters that may do neither; signed
and hex numbers of up to 26 digits, `Infinity`, `NaN`; strings that go on over a line end,
`\x` and `\0` escapes, halves of surrogate pairs on either side of a line end), four in ten
then damaged. The values are compared as text in which `NaN`, `Infinity` and `-0` stay
visible, which `JSON.stringify` would hide. At this pin: 320,000 documents, on the default
backend, on Tape and with the floor compiler; none differed. Separately, every code point
from U+0080 to U+10FFFF was tried as the first and as the second character of a key: the
same 136,915 and 140,043 are accepted as by Bun. `tests/vectors/json5-compare.txt` keeps
3,191 of the documents and `json5-compare.want.txt` what Bun made of each; the check replays
them with `cxbun json5 lines`.

The TOML reader's door is `Bun.TOML.parse`, which takes bytes, so the documents need not
be UTF-8. `tools/gen-toml-cases.cx SEED COUNT` writes them: a few lines each of pairs,
table headers and array-of-tables headers over keys from a small pool (so that the rules
about defining a thing twice are met all the time), the four kinds of string with their
escapes, quote runs and line-ending backslashes, numbers in and just outside every limit,
dates and times in and just outside the calendar, arrays and inline tables four deep,
comments; two in ten then damaged, in the middle of a character too. About half the
documents are valid. A date or time comes back from Bun as a Temporal object, which
`toml.rs` does not make: it hands JavaScriptCore the text and a kind. So the values are
compared as text in which a date is the name of its class and what its `toString` prints
(`Instant(1979-05-27T15:32:00Z)`), and `bto_temporal_text` in the port says what Temporal
does with the text: an offset is taken to UTC, second 60 becomes 59, seconds are always
printed and a fraction loses the zeros at its end. At this pin: 520,000 documents, on the
default backend, on Tape and with the floor compiler; none differed, from the first run on.
Tables of up to 1,000 keys and nesting of 500 levels were compared separately.
`tests/vectors/toml-compare.txt` keeps 3,000 of the documents and `toml-compare.want.txt`
what Bun made of each; the check replays them with `cxbun toml lines`.

The YAML reader's door is `Bun.YAML.parse`, which takes bytes too.
`tools/gen-yaml-cases.cx SEED COUNT` writes the streams: block and flow collections inside
one another with compact forms and explicit keys, scalars from pools in which a plain one is
a number, a bool or null half the time (and just not one the other half), quoted scalars
with every escape, literal and folded scalars with every indicator, anchors, aliases, merge
keys, tags, directives and document markers. Two streams in three keep to what is likely
to be taken, the third is wild (indentation off by one, aliases without anchors, tabs, what
the reader refuses), and some are then damaged, in the middle of a character too. About
half the streams are valid. What comes back is JavaScript values, and a YAML document
says more than JSON can: the same array in two places, an object inside itself, NaN. So
both sides print a value on one line as `byl_stringify` does, an array or object that was
printed before as `*N`. Comparing that way found nothing in the reader and three rules of
the step after it, which `YAMLObject.rs` and JavaScriptCore own: bytes that are not UTF-8
become U+FFFD one for each longest possible start of a character (the JSON reader's texts
get one for each byte), the three bytes of a surrogate are that surrogate, and a key that is
a mapping with a property `toString` makes the call throw "No default value". At this
pin: 1.8 million streams, on the default backend, on Tape and with the floor compiler.
`tests/vectors/yaml-compare.txt` keeps 3,000 of the streams and `yaml-compare.want.txt`
what Bun made of each; the check replays them with `cxbun yaml lines`.

The XML reader's door is `Bun.XML.parse`, which takes a text or bytes and gives the compact
object or, with `{ compact: false }`, the tree of nodes: four ways in, and a case line says
which (`x` and `n` from bytes, `X` and `N` from a text). `tools/gen-xml-cases.cx SEED COUNT`
writes the documents: declarations with every pseudo-attribute right and wrong, a DOCTYPE
whose internal subset declares elements, attribute lists with defaults, general and
parameter entities that use one another, and notations; elements with attributes,
references, CDATA sections, comments and processing instructions; then pools of what is
nearly right, damage in the middle of a character too, and one document in forty turned
into UTF-16. About half the documents are read and half refused. Both sides print the
value as JSON. 750,000 documents, on the default backend, on Tape and with the floor
compiler, found one difference, and it is a
thing upstream does without meaning to: U+FFFE and U+FFFF are refused everywhere except
inside the XML declaration, which is read before the index that notices them exists. The
port does the same. The answers have to be escaped as vector fields are, since a message
quotes what the document said raw, a line break in an encoding name included.
`tests/vectors/xml-compare.txt` keeps 3,000 of the documents and `xml-compare.want.txt`
what Bun made of each; the check replays them with `cxbun xml lines`.

Patches have two doors, `Bun.diff.parsePatch(patch)` and `Bun.diff.applyPatch(source,
patch)`, and a case line says which: `p PATCH`, or `a SOURCE`, a zero byte and `PATCH`.
`tools/gen-patch-cases.cx SEED COUNT` writes them: a source from a small pool of lines, so
that a hunk fits in more than one place; hunks made the way a diff tool makes them, with
the counts and the `\ No newline at end of file` markers right; headers of every kind
(git, `Index:`, Mercurial, svn, an email around them, a code fence, a signature); and then
what goes wrong in use: the source changed after the patch was made, the patch applied
already, hunks that name another line, CRLF on one side only, ends trimmed, damage. Both
sides print the result as JSON, or the error's name, code and message. 353,000 cases, on
the default backend, on Tape and with the floor compiler, and five large ones (sources of
up to 200,000 lines whose hunks say they are 40,000 lines from where they are, which uses
up upstream's limit on the search, so that the limit is compared too) found no difference.
`tests/vectors/patch-compare.txt` keeps 3,000 of the cases and `patch-compare.want.txt`
what Bun made of each; the check replays them with `cxbun patch lines`.

The diff has five doors, `Bun.diff.lines`, `words`, `chars`, `hunks` and `createPatch`,
and a case line is `d HEAD`, a zero byte, the old text, a zero byte and the new text. HEAD
is a letter for the door (`l`, `w`, `c`, `h`, `P`) and then the options: `i` ignoreCase,
`s` ignoreWhitespace, `r` stripTrailingCr, `mN` maxEditLength, `xN` context (`X` for
Infinity), and for a patch its names and headers. `tools/gen-diff-cases.cx SEED COUNT [SIZE
[far]]` writes them: two texts from one small vocabulary, the second made from the first by
edits (so that there are many shortest scripts to choose from, which is where an
implementation shows its choice), with CRLF, lines without an end, surrogate pairs and
Hangul; `far` makes the second text mostly new, which takes the search off its fast paths
and into its limits on work. Both sides print the value as JSON, `V undefined` when
maxEditLength was passed, or the error. No difference in 120,000 cases on the default
backend, on Tape and with the floor compiler: 100,000 small ones, texts of 3,000 to
150,000 tokens, far-apart pairs with and without a limit on edits. Two more runs go over
all of UTF-16: each unit from 1 to 65,535 between two words (is it part of a word, white
space, or a token of its own?) and at the end of a line with ignoreWhitespace (is it
trimmed?), 131,070 cases with Bun's answer in each.
`tests/vectors/diff-compare.txt` keeps 800 of the cases and `diff-far-compare.txt` 30
far-apart ones of 600 tokens, each with a `.want.txt` of what Bun made of them; the check
replays them with `cxbun diff lines`.

Upstream's last resort, the search with bounded work, is reached only by texts that are
long and far apart at once, and its answers are megabytes. `gen-diff-cases SEED COUNT SIZE
long` writes such pairs in three shapes: unrelated lines from a small vocabulary; lines
that both texts have once and in the same order, with stretches of unrelated lines between
them (the cut at unique tokens, and then more work than the search is given, so that the
rest is given up as changed); and words with three in ten changed. Thirty of them, from
80,000 to 300,000 tokens a side, with blocks moved and with one text an eighth of the
other among them, gave Bun's answer byte for byte, on the default backend, on Tape and
with the floor compiler; counters in a build made for it showed every path of the search
taken but two rare ones (a box in which neither end made any progress, and a walk between
the outermost paths that finds no meeting point). The check makes three pairs of
80,000 tokens again and compares `cxbun diff digests` of them, a length and a hash for
each answer, with `tests/vectors/diff-long.want.txt`, which was written after the
answers themselves had been compared with Bun's; its last line says that all three went
to the last resort.

Brace expansion has one door with three views, `Bun.$.braces(text)` and the same with
`{ tokenize: true }` or `{ parse: true }`, which give the lexer's tokens and the parser's
tree as JSON. `tools/gen-braces-cases.cx SEED COUNT [small]` writes texts of three kinds: a
soup of braces, commas and backslashes in which most groups are broken; texts grown from
the grammar, groups in groups with empty variants, and then sometimes damaged by a sign
more or less; and texts made to meet a limit (2 to the 10 to 17 words, a group of
thousands of variants, groups 254 to 258 deep, 250 to 260 groups, 20,000 tokens). 520,000
of them, on the default backend, on Tape and with the floor compiler on both, gave what
Bun 1.5.0 gave, from the first build on: the words, the tokens, the tree, or one of the
four errors with its numbers. `tests/vectors/braces-compare.txt` keeps 3,000 of the
`small` kind (the others have answers of megabytes) and the check replays them with
`cxbun braces lines`; the limits are in the check itself.

The shell's lexer and parser have no door in the released Bun: the functions that give the
tokens and the tree belong to `bun:internal-for-testing`, which a release does not carry.
So tokens and trees are checked against upstream's own tests alone (113 cases). What a
release does show is the verdict: `` Bun.$`${{ raw: script }}` `` lexes and parses when the
command is made, throws the lexer's or the parser's message if either refuses, and runs
nothing as long as nobody awaits it. `tools/gen-shell-cases.cx SEED COUNT` writes scripts of
three kinds: a soup of the shell's special characters; scripts grown from the grammar
(commands, assignments, quotes, substitutions, pipelines, `if`, `[[ ]]`, subshells,
redirections) and then sometimes damaged; and scripts made to meet a limit (subshells and
substitutions 126 to 130 deep, 150 to 200 `if` in one another, chains of thousands of
`&&`), and texts for `Bun.$.escape`. 170,000 of them got the same verdict, the same
message and the same escaped text as from Bun 1.5.0, from the first build on.
`tests/vectors/shell-compare.txt` keeps 3,000 and the check replays them with
`cxbun shell lines`. A script that both take can still have been read differently, which
this comparison cannot see; that is what the 61 token lists and trees of the tests are for.

Source maps have a door in the released Bun: `new SourceMap(payload)` of `node:module`
reads `payload.mappings` with the same code Bun uses for its own maps and throws its
message with the byte where reading stopped, and `findEntry(line, column)` gives the row
for a place. `tools/gen-sourcemap-cases.cx SEED COUNT` writes mappings of three kinds:
grown from the format (segments of one, four or five numbers, steps small and large and
backwards, sources and names in range and sometimes not), those damaged by a byte more,
less or changed, and a soup of digits, commas, semicolons and other bytes; one in six is
long, since upstream reads texts of 128 bytes and more with a routine that looks at a
block at a time. With each text go the places to ask for: where the generator put rows,
their neighbours, and a few anywhere. 120,000 texts got the same answers as from Bun
1.5.0, from the first build on: 62% were taken, with 3 million places asked in them, and
38% were refused with one of the nine errors.
`tests/vectors/sourcemap-compare.txt` keeps 800 and the check replays them with
`cxbun sourcemap lines`.

Markdown has the widest door: `Bun.markdown.html(text, options)` gives the HTML for any
bytes, and never an error. `tools/gen-md-cases.cx SEED COUNT` writes texts of a few
lines, each line some block marks (headings, quotes, list items, fences, rules, table
rows, raw HTML, link definitions, indents of spaces and tabs) and then pieces of text:
the marks of emphasis and strikethrough, backticks, brackets and what makes links of them,
wiki links, raw HTML and comments, addresses with and without angle brackets, character
references that exist and that do not, escapes, letters and punctuation outside ASCII, a
0 byte now and then; one text in eight repeats a piece hundreds of times, and one in
twelve has bytes that are not UTF-8. Each goes with
options: the defaults, or each of the fourteen switches on or off. 680,000 of them got
the same HTML as from Bun 1.5.0, byte for byte (the first 500,000, all UTF-8, from the
first build on), and so did the 827 spec examples under ten option sets each. `tests/vectors/md-compare.txt` keeps 1,500
and the check replays them with `cxbun md lines`. Since every byte sequence has an answer
and the answer is long, this is the strictest comparison of any part so far.

Colours are the first part where "the same as Bun" needs a second look.
`Bun.color(input, format)` answers for any text or number, with null for what is not a
colour. `tools/gen-color-cases.cx SEED COUNT` grows colours from the grammar: names, hex
forms of every length, each colour function in its old and new spelling with numbers,
percentages, angles in four units and `none`, `color()` in every space, relative colours
and `color-mix()` nested up to three deep, comments and white space between tokens,
upper case; one case in five is then damaged (a byte dropped, doubled or replaced), one
in a hundred has a `calc()`, one in twenty-five is a number. Each goes with one of the
formats. Of 820,000 such cases, 13,527 need `calc()` and are left for the next part; of
the other 806,473 the port gives Bun's bytes for 806,080. The 393 that differ are all
floats: 377 in the last digits of a printed number, as `hsl(84.0531, ...)` for
`hsl(84.053116, ...)`, and 16 by more where such a digit is magnified (a hue near 0, a
channel that rounds to the next of 256 steps, a test in the search for a colour inside
the screen's range). The cause is known exactly: Bun calls `powf`, `sinf`, `cosf` and
`atan2f` of the machine's C library, which are within one unit in the last place but not
always the nearest float, and the port has its own, correctly rounded and the same on
every system. A development build with the C library's four functions in their place
gives Bun's bytes for all 806,473. So the 393 are differences between Bun on this
machine and Bun on another, and upstream's own test says the same beside one of its
cases. `tests/vectors/color-compare.txt` keeps 3,000 cases with Bun's answers, and the
check replays them with `cxbun color lines` and counts: the same bytes (2,953), numbers
that agree to 2 parts in 100,000 (2), anything else (0, and the check fails on one), and
`calc()` (45 when the file was made; none since part 21).

`calc()` came a part later. `tools/gen-color-cases.cx SEED COUNT calc` puts a math
function into half of the channels: sums and products with and without the white space a
sum needs, parentheses, nested `calc()`, `min` `max` `clamp`, `round` with its four
strategies, `rem` `mod` `abs` `sign` `hypot`, the trigonometric functions on numbers and
angles in four units, `atan2` on pairs of numbers, lengths, percentages and times, `pow`
`log` `sqrt` `exp`, the constants `pi` `e` `infinity` `-infinity` `NaN`, the channel names
of a relative colour, and now and then a value of the wrong type, a missing parenthesis or
a division by zero. Of 240,000 such cases the port gives Bun's bytes for 239,795; 56
differ in the last digits of a float and one by more (a terminal colour one step off), for
the reason above; 148 are answered "not ported": a sum of lengths in unlike units inside
`atan2()`, for which upstream keeps a symbolic sum (Bun's answer was null for every one of
the 148). The random cases found one thing no reading had: upstream remembers a block that
failed and ran to the end of the text, and fails every later try inside it at once, so
`rgb(1 2 calc(2 * 3` is a colour and `rgb(1 2 calc(2 * 28%` is not, the second being read
twice (as a number, then as a percentage). `tests/vectors/calc-compare.txt` keeps 3,000
of these cases with Bun's answers (2,996 the same bytes, 1 near, 3 not ported).

For style sheets the released Bun has a door, `bun build`: a CSS file comes out as Bun
writes it. The comparison builds with `--target=bun`, which compiles for no browser, as
Bun's own tests do (the default target lowers selectors for a list of browsers, which is
not ported). `tools/gen-css-cases.cx SEED COUNT` grows style rules from the grammar of
selectors: names with escapes and bytes above ASCII, namespaces, attributes with every
operator, quoted and bare values and flags, 68 pseudo-classes and 29 pseudo-elements in
every place, An+B in 65 spellings, the functions that take selector lists one inside
another, `&`, the four combinators and a few that do not exist, comments and white
space between the parts; one rule in five is damaged by a byte. Of 240,000 such rules
Bun writes 95,215 and refuses the others. The port writes the same bytes for 84,539 and
refuses 130,717 with Bun; it never writes what Bun refuses, never refuses what Bun
writes, and never writes other bytes. 24,744 are answered "not ported" (Bun writes
10,676 of them): an unknown function, a vendor spelling, a declaration damaged into an
unknown one, a comment a licence wants kept. The random rules found six things no
reading had: after a leading `&` upstream does not see a namespace as one, so `&|*.a` is
written `&|.a`; `&svg|` at the end of a selector is `&`; `&-a` fails the whole sheet
even inside `:is()`, which forgives everything else; the minifier drops a selector that
equals an earlier one of the list (`rules/mangle.rs`), and `:first-child` does not equal
`:nth-child(1)` though both are written `:first-child`; a rule with a vendor spelling is
written twice; a sheet of comments alone is one newline in full and nothing minified.
`tests/vectors/css-compare.txt` keeps 3,000 rules with Bun's answers (1,050 written the
same, 1,645 refused by both, 305 not ported; since part 23 the same file gives 1,071,
1,715 and 214, since part 24 1,092, 1,716 and 192).

`tools/gen-css-cases.cx SEED COUNT sheet` grows whole style sheets: one to five rules
with selectors from a list of 60, so that rules meet others with the same selectors or
the same declarations, and blocks of custom properties, unknown properties, `color`,
`all`, vendor forms, `!important` and the `*zoom` hack, whose values are token lists
grown from the grammar: numbers in 38 spellings alone and with 36 units, 60 colours in
every notation, `var()` and `env()` with fallbacks, functions, blocks, delimiters,
`</style`, comments and white space; one sheet in twelve is damaged by a byte. Of
230,000 such sheets Bun writes 114,031 and refuses the others. The port writes the same
bytes for 91,540 and refuses 83,470 with Bun; it never writes what Bun refuses, never
refuses what Bun writes, and never writes other bytes. 54,990 are answered "not
ported" (Bun writes 22,491 of them): an at-rule, a nested rule, `url()`, a colour
function with `var()` in its alpha, a vendor spelling. The random sheets found four
things no reading had: rules are merged only when the selectors of both can be read by
every browser, and upstream's list of what can is short (`:hover` is on it, `:blank`,
`:open`, `::file-selector-button` and every name it does not know are not); one
`revert-rule` anywhere in a sheet, even inside a function of an unknown property,
switches off both the merging and the dropping of duplicate selectors for the whole
sheet; a percentage of negative zero written with a fraction keeps it (`-0.0%`), while
one written `-0%` does not; and `*zoom: 1`, the hack for an old browser, is skipped up
to its `;` where every other bad declaration fails the sheet. One more came from Bun's
own tests: in a style sheet a relative colour or a `color-mix()` whose origin lies
outside sRGB is not converted to `hsl` or `hwb` but kept as written, where `Bun.color`
clips it. `tests/vectors/css-sheet-compare.txt` keeps 3,000 sheets with Bun's answers
(1,178 written the same, 1,105 refused by both, 717 not ported).

`tools/gen-css-cases.cx SEED COUNT size` grows the same sheets with three declarations in
four taken from the size properties: twenty spellings of the twelve names, the keywords
with their vendor forms, lengths and percentages in 24 numbers and 30 units (some of them
no length), `fit-content()`, and math functions grown from the grammar of `calc()`: sums
and products with and without the white space a sum needs, brackets, the constants,
twenty-one functions one inside another with too few and too many arguments, numbers
as large as `1e30` and as small as `1e-30`. Of 240,000 such sheets Bun writes 146,454 and
refuses the others. The port writes the same bytes for 117,646 and refuses 68,119 with
Bun; it never writes what Bun refuses, never refuses what Bun writes, and never writes
other bytes. 54,235 are answered "not ported" (Bun writes 28,808 of them), nearly all
for the selector or another declaration of the sheet, not for the size. What upstream
does with a size, as the port now does: `calc(10 - 4 - 100% - 2 - 4 - 300% - 8vh + 3ic)`
becomes `calc(6 - 400% - 2 - 4 - 8vh + 3ic)`, since a term is added to the first term it
can be added to and numbers are not such terms; `clamp(10vw, 5px, 20px)` becomes
`max(10vw,5px)`; `1px/3` stays a fraction when the quotient would be rounded in writing
and its parts would not; a function with a number beyond what a float can square is
kept as written (`calc(1e30px*1e30)`); a negative result is raised to zero and a negative
length is not a size at all, so `width:-5px` is kept as tokens and does not replace an
earlier `width`; the sizes of a block are held back and written together, physical ones
before the block ends or a logical one comes, in upstream's order and not the author's;
and a vendor keyword (`-moz-available`) neither replaces an earlier value nor is
replaced. `tests/vectors/css-size-compare.txt` keeps 3,000 sheets with Bun's answers
(1,469 written the same, 834 refused by both, 697 not ported).

Since part 25 the generator has a third word, `media`, for sheets with `@media` rules
around the rules above, their queries grown from the grammar and one in fifteen damaged:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 40000 media > cases.txt

260,000 such sheets (seeds 3 to 9) gave 136,448 written the same, 74,178 refused by both,
none different and 49,374 not ported (`env()` in a query, and the selectors and
properties the parts before leave out). What they settled, each read in the source
afterwards: `(min-width: 100px)` is read as a range and, with no browsers named, written
as `(width>=100px)`; a value before the name turns the operator round, and two operators
must point the same way; a feature Bun knows takes only its kind of value, so
`(width: 10%)` is no feature and is kept as the author wrote it, spaces and all; `2dppx`
is written `2x`; a media type followed by `or` fails the sheet; `@media` rules with the
same query are one rule when nothing stands between them, an `@media` inside another
that repeats the query of one of the four around it gives way to its rules, and that last
only when minifying. One answer is not from `src/css` at all: minified,
`@media print{a{color:red}}b{--x:1}@media print{a{color:red}}` loses its first rule. The
bundler writes every top-level rule on its own and cuts one out when a later one came
out as the same bytes (`findDuplicateCSSRules.rs`), which the port does the same way,
after the fact, on its own output. `tests/vectors/css-media-compare.txt` keeps 3,000
sheets with Bun's answers (1,541 written the same, 901 refused by both, 558 not ported).

Part 26 adds the word `supports`: sheets with `@supports` and `@media` rules, a comment
or white space wherever the grammar lets one stand:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 40000 supports > cases.txt

260,000 such sheets (seeds 3 to 9) gave 113,746 written the same, 113,659 refused by
both, none different and 32,595 not ported. What upstream does here is less than one
would guess: in an `@supports` rule it does not read a declaration at all, so
`(DISPLAY : grid )` comes out with its capitals and its spaces; `and` mixed with `or`
fails the sheet at the top and is text like any other inside parentheses; parentheses
around one condition, or around an `and` inside an `and`, are dropped; two rules with
the same condition are not joined, unlike `@media`. The mode was written after a mistake
of part 25 that the `media` mode could not show (a comment before a media condition kept
as written was kept with it): a generator has to put its gaps between every two tokens.
`tests/vectors/css-supports-compare.txt` keeps 3,000 sheets with Bun's answers (1,317
written the same, 1,305 refused by both, 378 not ported).

Part 27 adds the word `layer`: the sheets of `supports` with `@layer` blocks and
statements among them, names with dots, spaces and commas where they may and may not
stand:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 40000 layer > cases.txt

260,000 such sheets (seeds 3 to 9) gave 118,134 written the same, 105,663 refused by
both, none different and 36,203 not ported. Upstream's ways here: a name is idents with
dots and no white space between them (a comment may stand there); a list of names that
ends where a name has to begin is taken for no names at all, so `@layer a,{...}` opens
a layer without a name; a block takes one name at most and a statement one at least;
minified, `@layer a{@layer b{...}}` is written `@layer a.b{...}`, a block without rules
becomes `@layer a;` because the first mention of a layer fixes its place in the order,
and for the same reason the bundler never cuts a rule that names a layer, though a later
one repeats it; with a `revert-rule` anywhere in the sheet none of the three happens.
`tests/vectors/css-layer-compare.txt` keeps 3,000 sheets with Bun's answers (1,348
written the same, 1,235 refused by both, 417 not ported).

Part 28 adds the word `container`: the sheets of `layer` with `@container` rules among
them, with names that are and are not allowed, size features, features of `@media`,
`style()` and text only kept as written:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 40000 container > cases.txt

260,000 such sheets (seeds 3 to 9) gave 101,211 written the same, 118,779 refused by
both, none different and 40,010 not ported. Upstream's ways here: the name is any ident
but the words CSS keeps for itself (`initial`, `inherit`, `unset`, `default`, `revert`,
`revert-layer`, `revert-rule`) and `none`, `and`, `not`, `or`; a name alone is a whole
prelude, nothing at all is an error, and so is a list with commas; the features are
`width`, `height`, `inline-size`, `block-size`, `aspect-ratio` and `orientation`, read
with the ranges and the old `min-` and `max-` forms of media queries; a rule left with
nothing is written as it is, `@container side{}`, where `@media` and `@supports` are
dropped; the bundler cuts an earlier one a later one repeats.
`tests/vectors/css-container-compare.txt` keeps 3,000 sheets with Bun's answers (1,222
written the same, 1,344 refused by both, 434 not ported).

Part 29 adds the word `page`: the sheets of `container` with `@page` rules among them,
with selectors that are and are not allowed, margin rules with good and bad names, and
style rules and stray text where only declarations may stand:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 40000 page > cases.txt

260,000 such sheets (seeds 3 to 9) gave 110,406 written the same, 126,010 refused by
both, none different and 23,584 not ported. Upstream's ways here: no white space may
stand before the colon of a pseudo-class, though it may after it, and a comment may
stand in either place; any ident is a name, `initial` too; a selector that fails makes
the whole list empty, and what is then left before the block fails the sheet; inside,
a style rule or an at-rule that is no margin rule is an error, a margin rule takes
nothing before its block and declarations alone in it; the declarations are written
first and the margin rules after them, whatever their order was; nothing is merged, so
`color:red;color:blue` stays two declarations, and a rule left empty stays; the bundler
cuts an earlier one a later one repeats.
`tests/vectors/css-page-compare.txt` keeps 3,000 sheets with Bun's answers (1,244
written the same, 1,477 refused by both, 279 not ported).

Part 30 adds the word `box`: style rules of up to seven declarations, three in four of
them of the margin, padding, scroll-margin, scroll-padding and inset families, with one
to five values out of a short list so that sides are often equal, `auto`, negative
lengths, math functions, `var()` and words that are no value, some of them important:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 box > cases.txt

260,000 such sheets (seeds 3 to 15) gave 123,874 written the same, 78,305 refused by
both, none different and 57,821 not ported. Upstream's ways here: each family has a
handler that holds the four sides as values and the four logical sides as whole
declarations; a physical side after logical ones, or the other way round, writes out
what is held first, and the shorthand of four sides does so only when logical ones are
held; what is held is written as the shorthand when all four sides are there, else as
top, bottom, left, right, then the block pair and the inline pair; a value that is no
length (`var()`, five values, nothing) is written where it stands after what is held,
but an unread logical side waits in its slot and a read one after it replaces it;
`scroll-padding` has no handler at all, so four of its sides stay four; padding takes
no negative length (it stays as written) and a math function below zero becomes zero.
One thing only random sheets showed: the handlers live as long as the style sheet and
writing out what is held does not reset whether the last sides were physical or
logical, so `a{margin-block:1px}b{margin:1px;margin-top:2px}` keeps `margin-top` apart
in `b`, where the same rule alone gives `margin:2px 1px 1px`.
`tests/vectors/css-box-compare.txt` keeps 3,000 sheets with Bun's answers (1,445
written the same, 894 refused by both, 661 not ported).

Part 31 adds the word `font`: style rules of up to six declarations, three in four of
them `font`, one of its seven longhands or a property whose name begins with `font-`:
weights as words and numbers, sizes as lengths and keywords, stretches as keywords and
percentages, `oblique` with angles in four units, families as strings, generic names
and runs of idents that need and do not need quotes, and the shorthand with its parts
in any order, too many of them, or none:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 font > cases.txt

260,000 such sheets (seeds 3 to 15) gave 134,201 written the same, 66,562 refused by
both, none different and 59,237 not ported. Upstream's ways here: with no browser
targets the handler never writes out what it holds because of a value, and never adds
the fallback families after `system-ui`; it holds either longhands or one shorthand;
a `font` replaces what is held, a longhand after it changes the field in it, and a
shorthand that then holds what `font` cannot say (caps beyond `small-caps`, a stretch
in percent) is written with those two after it; a value that is not read (`var()`,
five `normal`s, no family) is written in place after what is held; an unknown property
whose name begins with `font-`, with a vendor prefix or without, ends a shorthand that
is held, because `font` resets it, but leaves held longhands alone; a weight is any
number, `0` and `-1` too; `font-size` takes no negative length and no bare number;
`oblique` is written without its angle when that is `14deg`; a family name stays in
quotes when it is or begins with a generic name, is a css-wide keyword or `default`,
has two blanks in a row, or would be longer with escapes than with quotes. An oblique
angle given by a math function is answered "not ported".
`tests/vectors/css-font-compare.txt` keeps 3,000 sheets with Bun's answers (1,540
written the same, 752 refused by both, 708 not ported).

Part 32 adds the word `transform`: style rules of up to five declarations, nearly all
of them `transform` with one to four functions, `translate`, `rotate`, `scale`,
`perspective` or one of the keyword properties: every function name in several
spellings, one argument too many or too few, blanks for commas, lengths, numbers and
angles as tokens and as math functions, percentages where they are and are not taken,
`rotate` with an axis before and after its angle:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 transform > cases.txt

260,000 such sheets (seeds 3 to 15) gave 141,440 written the same, 60,611 refused by
both, none different and 57,949 not ported. Upstream's ways here: nothing is multiplied
out into a matrix, and `rotate3d(0,0,1,a)` stays though `rotate3d(1,0,0,a)` becomes
`rotateX(a)`; functions are written one after another with nothing between, in a
pretty sheet too; an angle of zero is written `0` in every function but as the first
argument of `skew`, which keeps its unit; an angle given by a math function is worked
out (`calc(10deg + 1rad)` is `67.2958deg`), but a length that takes no percentage
(`translateZ`, `perspective`, the third value of `translate`) takes no math function
either: `translateZ(calc(1px + 1px))` leaves the whole declaration as written; the
`rotate` property takes no bare `0` though `rotate()` does; `scale: 50% 2` keeps its
percent sign though `scale(50%, 2)` loses it; `transform`, `translate`, `rotate` and
`scale` are held until the rule ends and written in that order after the inset
properties, a later one replacing an earlier; one whose value is not read writes out
what is held and stays in place. A vendor prefix (`-webkit-transform`) is answered
"not ported". One of the 260,000 sheets differed, and not in a transform: inside
`:has()` upstream drops the first `:scope` that begins a compound and keeps the rest of
the compound, where the selector writer of part 22 dropped the whole compound; it is
put right in this part. `tests/vectors/css-transform-compare.txt` keeps 3,000 sheets with Bun's
answers (1,622 written the same, 705 refused by both, 673 not ported).

Part 33 adds the word `transition`: style rules of up to five declarations, nearly all
of them `transition` with one to three items, one of its four longhands with a list,
`transition-behavior` or `color-scheme`: the parts of an item in every order, missing,
or one too many; times in both units, as math functions, negative and without a unit;
every easing keyword, `cubic-bezier()` with and without a name, `steps()` with every
position and with counts that are no whole number; property names known and unknown,
in capitals, with a prefix, escaped, and the css-wide keywords:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 transition > cases.txt

260,000 such sheets (seeds 3 to 15) gave 141,456 written the same, 60,845 refused by
both, none different and 57,699 not ported. Upstream's ways here: an item takes its
parts in any order, the first time being the duration, and an item of nothing at all
is `all`, so `transition:` and `transition:,` are read (`all` and `all,all`); a word
no part takes is the property, so `transition: ease ease-in` moves a property called
`ease-in`; a css-wide keyword is no property name, and makes the whole value one that
is not read; a known property name is written in lower case and any other as it
stands; `100ms` is written `.1s` and `.05s` is written `50ms`; `steps(4)` gets its
`end`, and `steps(1, start)` is `step-start`; `steps()` takes a whole number token
and no math function, though `cubic-bezier()` takes one; the handler holds the four
lists, a later one replacing an earlier, and writes one `transition` when all four
are there and a shorthand was among what set them, however long ago, with the
shorter lists going round the longer list of properties; else it writes the
longhands that are there, property, duration, delay, timing function; it is written
after the margins and before the fonts; a `transition-behavior` declaration, in any
letter case but without a prefix, writes out what is held. `color-scheme` is read
(`only` first or last, `light` and `dark` in the order they came) and stays where it
is. Two rules merge only when their transitions are equal as upstream holds them:
the `all` of an item that names no property is its own value, not equal to an `all`
that was written, so `a{transition:all 1s}b{transition:1s}` stays two rules with the
same bytes (the random sheets found that). A vendor prefix (`-webkit-transition`) is
answered "not ported".
`tests/vectors/css-transition-compare.txt` keeps 3,000 sheets with Bun's answers
(1,663 written the same, 687 refused by both, 650 not ported).

Part 34 adds the word `background`: style rules of up to five declarations, nearly all
of them `background` with one to three layers, or one of its nine longhands with a
list: the parts of a layer in every order, missing, or one too many; linear, radial
and conic gradients, repeating or not, with every direction, shape, extent and
position, stops with no, one and two places, hints, and the same colour twice running;
the three vendor prefixes on a gradient and the old `-webkit-gradient()`; positions of
one to four words; sizes, repeats and boxes in every letter case, and with words that
are none:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 background > cases.txt

260,000 such sheets (seeds 3 to 15) gave 123,859 written the same, 56,927 refused by
both, none different and 79,214 not ported. Upstream's ways here: a layer of the
shorthand takes its parts in any order, each once, and a size only after a position
and a `/`; one box is the origin and the clip, two are origin then clip; what a layer
leaves out is not written, and a layer of nothing but defaults is `0 0` minified and
`none` in full; `to bottom` and `180deg` are no direction at all, the other sides are
written as the angle minified (`to left` is `270deg`) and as words in full; a radial
gradient's `ellipse farthest-corner` and `at center` are left out, `circle` is kept,
and two lengths need no `ellipse`; two stops running of one colour, both with a place,
are written as one stop with two places; a position is read as its two halves, so
`left 10px top` is no position, `center` is written `50%` minified, and `right 10px`
keeps its words; `background-repeat: repeat no-repeat` is `repeat-x`; the handler
holds the colour and eight lists, a later one replacing an earlier, and writes one
`background` when all nine are there and the lists are as long as the list of images,
the colour on the last layer; else the longhands that are there, colour, image,
position (the two halves singly when their lists differ in length), repeat, size,
attachment, origin, clip; it is written first of all the held properties. A list of
images in which a gradient has a vendor prefix is written twice over: the declaration
as it was read stays where the folded one will come (unless it was the last to set the
images), and before the list itself comes one copy for each of `-webkit-`, `-moz-` and
`-o-` that an image of it has, with every linear and radial gradient of the list given
that prefix, and an unprefixed direction turned into what the old functions meant by
it (`0deg` becomes `90deg`, `to top left` becomes `bottom right`); this happens once
in a rule, not again after a background property has been written. A function that
is no image is entered before its name is looked at, so `background: foo(1` with the
input ending there fails the sheet, where `background-size: foo(1` is closed and
kept. `image-set()` images (and until part 45 `url()`), and `-webkit-background-clip`,
are answered "not ported".
`tests/vectors/css-background-compare.txt` keeps 3,000 sheets with Bun's answers
(1,466 written the same, 653 refused by both, 881 not ported).

Part 35 adds the word `border`: style rules of up to seven declarations, nearly all of
them one of the 44 border properties of the sides (`border`, a side, a part of a side,
the three shorthands of a part, the logical axes and their parts) with widths, styles
and colours in every order, missing, doubled, in every letter case, negative, in
`calc()`, and with words that are none:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 border > cases.txt

260,000 such sheets (seeds 3 to 15) gave 135,846 written the same, 62,438 refused by
both, none different and 61,716 not ported. Upstream's ways here: `border`, a side and
an axis take width, style and colour in any order, each once, and write them in that
order without `medium`, `none` and `currentcolor`, or `none` when nothing is left; a
width of its own (`border-top-width`, `border-width`, `border-block-width`) may not be
negative, so `-1px` there stays as written and a `calc()` below zero is `0`, but the
width inside `border` or `border-top` may; the handler holds the three parts of the
eight sides to the end of the rule and writes the four physical sides first, top,
bottom, left, right, then the four logical ones. All four sides equal and a `border`
among the declarations is `border`; three equal is `border` and the fourth side by the
one part that differs, or whole when more does; with two parts equal on all sides it
is `border` and the shorthand of the third (`border-width: 1px 2px 2px 1px`). Without
a `border` among them four equal sides are the three shorthands `border-style`,
`border-width`, `border-color`, in that order, never `border`. Two logical sides of an
axis that are equal are `border-block` or `border-inline`; two axes equal are written
with the physical names. A property of the other kind of side than the one before
writes out what is held (`border-top` then `border-block-start` stay two
declarations), and which kind came last is carried into the next rule of the sheet;
`border` itself sets the four physical sides, empties the logical ones, and writes
nothing out. It is written second of the held properties, after the background.
`border-image` and its longhands were answered "not ported" until part 47 (so was
`border-radius` until part 39).
`tests/vectors/css-border-compare.txt` keeps 3,000 sheets with Bun's answers
(1,588 written the same, 719 refused by both, 693 not ported).

Part 36 adds the word `flex`: style rules of up to seven declarations, nearly all of
them one of the 17 flex properties (`flex`, its three parts, `flex-flow`, its two parts,
`order`, and the nine names of the drafts of 2009 and 2012 such as `box-orient` and
`flex-positive`), plain or under `-webkit-`, `-ms-`, `-moz-` and prefixes no table
has, with numbers, bases and words in every order, missing, one too many, negative,
in `calc()`, and with no value at all:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 flex > cases.txt

260,000 such sheets (seeds 3 to 15) gave 136,475 written the same, 63,179 refused by
both, none different and 60,346 not ported. Upstream's ways here: `flex` takes a
number, with a second number right after it, and a basis, in either order, and
`none`; what is missing is 1, 1 and `0%`, so `flex:` with nothing is `flex:1`, and
`flex-flow:` with nothing is `flex-flow:row`; it is written without what the reader
would put back (`1 1 0%` is `1`, `1 1 auto` is `auto`, `2 1 10px` is `2 10px`), but a
basis that is a length of nothing keeps both numbers (`1 1 0`), since `flex: 0` alone
would be read as a number; a basis may not be negative in `flex` and `flex-basis`
and may in `-ms-flex-preferred-size`; `order` takes an integer as written and no
`calc()`. A name is read under the prefixes the property table gives it and no
other: `-ms-flex-grow` and `-moz-flex` are unknown properties and pass through
untouched, while the names of the old drafts are read with no prefix too. The
handler holds fifteen values, each with the set of prefixes it came under. A
declaration with the value that is held adds its prefix to the set; one with
another value under a prefix the set lacks writes out everything held first
(`flex-grow:2;-webkit-flex-grow:1` stays as it is, `-webkit-flex-grow:1;flex-grow:1`
is one value under two prefixes). At the end the old names are written first, in
upstream's order; then `flex-flow` for the prefixes direction and wrap share, and
either alone for the rest; then `flex` for the prefixes grow, shrink and basis all
share, and each alone for the rest, `-ms-flex-positive` and its like before the
modern name; `order` last. A value under several prefixes is one declaration written
once for each, `-webkit-` first and the plain name last, and it stays one when a rule
is minified again after taking in a later rule of the same selector: it then asks
for all its prefixes at once, which a value held under only one of them does not
cover (the random sheets found that, in four of the first 80,000). Flex is written third of the
held properties, after the border.
`tests/vectors/css-flex-compare.txt` keeps 3,000 sheets with Bun's answers
(1,610 written the same, 716 refused by both, 674 not ported).

Part 37 adds the word `align`: style rules of up to seven declarations, nearly all of
them one of the 18 alignment properties (`align-content`, `justify-content`,
`place-content`, the same three for `-self` and `-items`, `row-gap`, `column-gap`, `gap`,
and `box-align`, `box-pack`, `flex-pack`, `flex-align`, `flex-item-align` and
`flex-line-pack` of the drafts of 2009 and 2012), plain or under a vendor prefix, with
one to three of the alignment words in every order, `safe` and `unsafe` before them or
alone, `legacy` on either side, lengths, numbers, functions and nothing at all:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 align > cases.txt

260,000 such sheets (seeds 3 to 15) gave 134,837 written the same, 62,494 refused by
both, none different and 62,669 not ported. Upstream's ways here: `first baseline` is
written `baseline`; `legacy left` and `left legacy` are both `legacy left`; each
property takes its own words and no other (`align-content: left`, `justify-content:
baseline` and `align-items: auto` stay as written). A place shorthand without a second
value takes the first for both, and is written without a second that says the same;
beside a baseline `place-content` puts `start`. The second value of `place-content` is
read, not tried: when it is no value, the one token it looked at stays taken, so
`place-content: center 5px`, `center bogus`, `center safe` and even `center var(--x)`
are all `place-content:center`, while `center bogus x` stays as written; `place-self`
and `place-items` try theirs and have no such thing. A gap is `normal` or a length or
percentage that is not negative (`-1px` is no value, a `calc()` below zero is zero);
`gap` writes the column only when it is another value, and `0` and `0%` are two values.
The handler holds ten values with the set of prefixes each came under, by the same rule
as flex, and `justify-self`, `justify-items` and the two gaps plainly, the newest
standing. At the end the old names are written first as they are held (`box-align`,
`box-pack`, `flex-pack`, `flex-align`, `flex-item-align`, `flex-line-pack`), then for
content, self and items the place shorthand when both halves are held and the align
half is held under the plain name (for `place-content` the justify half too), else each
half alone, then `gap` for the two gaps together. A value held under the plain name is
written under the plain name only: `-webkit-align-content:center;align-content:center`
is `align-content:center`, and `-webkit-align-items:center;align-items:center;
-webkit-align-items:start` is `align-items:start`. Alignment is written fourth of the
held properties, after flex.
`tests/vectors/css-align-compare.txt` keeps 3,000 sheets with Bun's answers
(1,545 written the same, 706 refused by both, 749 not ported).

Part 38 adds the word `prefixed`: style rules of up to five declarations, each a
transition or transform declaration as the words `transition` and `transform` make
them, half of them under `-webkit-`, `-moz-`, `-ms-`, `-o-` or a prefix no table has,
and two in five given again, with the same value, under one to three other prefixes
or none, as style sheets written for old browsers have them:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 prefixed > cases.txt

260,000 such sheets (seeds 3 to 15) gave 140,752 written the same, 60,825 refused by
both, none different and 58,423 not ported. Upstream's ways here: `transition` and its
four longhands are read under `-webkit-`, `-moz-` and `-ms-`, `transform` under those
and `-o-`, `transform-style`, `backface-visibility` and `perspective` under `-webkit-`
and `-moz-`; any other pair is an unknown property that passes through in place, so
`-o-transition-duration:1s;-webkit-transition-duration:1s;transition-duration:1s`
comes out with the `-o-` one first and the other two after it at the end. The handlers
hold what they held before, now with the set of prefixes each value came under, by
the rule of flex: the same value under another prefix joins the set, another value
under a prefix the set lacks writes out everything held first, and another value
under a prefix the set has replaces it for the whole set. So `-webkit-transition:
opacity 1s;transition:opacity 1s` stays two lines and `transition:opacity 2s;
-webkit-transition:opacity 1s` keeps its order, while a rule that already holds
`-webkit-transform:scale(2);transform:scale(2)` and takes in a later rule with
`-webkit-transform:scale(3)` is minified again and comes out as `-webkit-transform:
scale(3);transform:scale(3)`: the plain value changed with the prefixed one. That is
upstream's answer and the port's. The transition shorthand is written for the
prefixes all four lists share, when a shorthand was among what set them, and each
list alone for the prefixes it has left (`-webkit-transition:opacity 1s;
transition-duration:1s` stays as it is). In a list of transition properties a known
name under a prefix its row has is written in lower case, prefix and all
(`-WEBKIT-Transform`), and any other name as written (`-WEBKIT-Opacity`).
`tests/vectors/css-prefixed-compare.txt` keeps 3,000 sheets with Bun's answers
(1,624 written the same, 691 refused by both, 685 not ported).

Part 39 adds the word `radius`: style rules of up to seven declarations, nearly all of
them `border-radius` or one of its eight corners, two in five under `-webkit-` or `-moz-`,
with one to five radii from a short list so that equal ones meet often, and a `/` with
a second row in a third of the shorthands:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 radius > cases.txt

260,000 such sheets (seeds 3 to 15) gave 136,199 written the same, 63,239 refused by
both, none different and 60,562 not ported. Upstream's ways here: `border-radius` and
the four physical corners are read under `-webkit-` and `-moz-` as well, the four
logical corners (`border-start-start-radius` and so on) only plain; any other pair,
and `-moz-border-radius-topleft`, is an unknown property that passes through in place.
A radius is a length or percentage that is not negative: `-1px` leaves the whole value
as tokens, and a math function that comes out below zero is written as `0`
(`calc(1px - 2px)`), while one that cannot be worked out stays (`calc(10% - 20px)`).
A corner takes one radius or two, and two equal ones are written once. The shorthand
takes one to four horizontal radii and after a `/` one to four vertical ones, and is
written with the fewest that say the same, the part after the `/` only when a vertical
radius differs from its horizontal one: `1px 2px 1px 2px` is `1px 2px`, `1px 2px/1px
2px` is `1px 2px`, `1px/1px 2px` stays. The handler holds the four corners, each with
the set of prefixes it came under by the rule of flex, and writes `border-radius` for
the prefixes all four share and each corner alone for what it has left; so four
corners make the shorthand in any order, three stay three, `border-radius:1px;
border-top-left-radius:5px` is `border-radius:5px 1px 1px`, and `-webkit-border-radius:
1px` before four plain corners of `1px` is `-webkit-border-radius:1px;border-radius:
1px`. The logical corners are held as they were read, with a value or with tokens,
and written after the physical ones in upstream's order; a corner of the other kind
writes out what is held, and `border-radius` drops the logical corners held before it
without writing them (`border-start-start-radius:1px;border-radius:2px` is
`border-radius:2px`). Upstream keeps this handler inside the border handler and
finalizes it right after it, so held radii are written after a `border` that came
later in the rule, and before `margin`. `tests/vectors/css-radius-compare.txt` keeps
3,000 sheets with Bun's answers (1,546 written the same, 716 refused by both, 738 not
ported).

Part 40 adds the word `misc`: style rules of up to five declarations, nearly all of
them `opacity`, `aspect-ratio`, `box-sizing` or `border-spacing`, with values from
short lists of numbers, percentages, math functions and lengths, `box-sizing` half the
time under `-webkit-` or `-moz-`:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 misc > cases.txt

260,000 such sheets (seeds 3 to 15) gave 138,818 written the same, 60,904 refused by
both, none different and 60,278 not ported. These four have a value type of their own
upstream and no handler, so a declaration stays where it was written, beside an equal
one too (`opacity:.5;opacity:.6` and `box-sizing:border-box;box-sizing:border-box`
both stay two), and only its value is rewritten. `opacity` is a number, or a
percentage that becomes its fraction (`50%` is `.5`, `150%` is `1.5`; nothing is
clamped, `-1` stays), written with six digits (`.123456789` is `.123457`,
`-0.0000001` is `-1e-7`). A math function of numbers or of percentages is worked out
(`calc(50% + 10%)` is `.6`, `clamp(0, .5, .2)` is `.2`, `calc(NaN)` is `0`), one that
mixes the two is no value and stays as tokens (`calc(50% + .1)`, `min(.5,20%)`).
`aspect-ratio` takes `auto`, a ratio, or both in either order, and writes `auto`
first; a ratio is one number or two around a `/`, and a second number of one is not
written (`2/1` is `2`), while zero and negative numbers are kept (`0/0`, `-1/2`).
`border-spacing` takes one length or two, writes two equal ones once, takes negative
lengths, and takes no percentage (`10%` stays as tokens). `box-sizing` takes
`content-box` and `border-box`, under `-webkit-` and `-moz-` too; `-ms-box-sizing`
is an unknown property and keeps its letter case. Rules whose declarations are equal
by value merge (`a{opacity:.5}b{opacity:50%}` is `a,b{opacity:.5}`), and a prefix
makes two declarations different. `tests/vectors/css-misc-compare.txt` keeps 3,000
sheets with Bun's answers (1,560 written the same, 727 refused by both, 713 not
ported).

Part 41 adds the word `shadow`: style rules of up to six declarations, nearly all of
them `box-shadow` or `text-shadow`, a `box-shadow` often under `-webkit-` or `-moz-`,
with one of four whole values most of the time, so that equal ones meet, and otherwise
a shadow put together from lengths, colours and `inset` in any order:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 shadow > cases.txt

260,000 such sheets (seeds 3 to 15) gave 137,565 written the same, 61,094 refused by
both, none different and 61,341 not ported. A shadow is two offsets, then a blur and a
spread where they are written, a colour, and for `box-shadow` the word `inset`; the
three parts come in any order and each once (`red 1px 2px inset` is
`inset 1px 2px red`). A blur and a spread of `0px` are left out, the blur only when the
spread is (`1px 2px 0 3px` keeps both), and so is `currentColor`. Only `0px` counts as
that zero: `1px 2px 0em` is written `1px 2px 0`. The two properties differ in what a
length is: `box-shadow` works out a math function (`calc(1px + 2px) 2px` is
`3px 2px`), `text-shadow` takes a single token and leaves a value with `calc()` as it
was written. A blur may be negative; a percentage, a number other than `0`, a fifth
length or an empty item of the list is no value, and the declaration stays as tokens.
`none` is not a list either and stays as the word.

`box-shadow` is read under `-webkit-` and `-moz-` too (`-ms-box-shadow` is an unknown
property), and one handler holds the list with the set of prefixes it was written
under: the same list under another prefix joins the set, another list under a prefix
the set lacks writes what is held first, and another list under a prefix of the set
replaces the value under every prefix held (`-webkit-box-shadow:1px 2px red;
box-shadow:1px 2px red;box-shadow:3px 4px` is `-webkit-box-shadow:3px 4px;
box-shadow:3px 4px`). It is written after `transform`, once for each prefix with the
plain name last. A `box-shadow` of tokens writes what is held and stays in its place.
`text-shadow` has no handler of its own: like `color`, a later one takes the place of
the first, tokens that are always valid (`var()`, `inherit`, and for the two shadow
properties `none`) replace it as well, and other tokens stay beside it as a fallback
(`text-shadow:1px 2px;text-shadow:foo(1)` keeps both).
`tests/vectors/css-shadow-compare.txt` keeps 3,000 sheets with Bun's answers (1,563
written the same, 713 refused by both, 724 not ported).

Part 42 adds the word `style`: the sheets of `container`, where seven of eight
`@container` rules have a condition made of `style()` queries: one declaration, or
declarations in parentheses joined by `not`, `and` and `or`, the declarations from a
list of custom properties, known properties and forms that are no declaration:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 style > cases.txt

260,000 such sheets (seeds 3 to 15) gave 109,786 written the same, 108,429 refused by
both, none different and 41,785 not ported. Inside `style(` stands one declaration or a
condition; a declaration is read like one of a rule and written the same way, so
`style(margin: 1px 1px 1px 1px)` is `style(margin:1px)` and `style(COLOR: #FF0000)` is
`style(color:red)`. Three things differ from a rule. The white space after the colon
is skipped, so an empty custom property is written `--a:` and not `--a: `. A `{}`
block is part of the value of any property, not only of a custom one. And
`!important` is read and dropped, but upstream's typed reader runs to the end of the
block, so before an `!important` no typed value ends and the tokens are kept:
`style(color:blue !important)` is `style(color:blue)`, while `style(color:blue)` is
`style(color:#00f)`. A condition puts each declaration in parentheses; an operation
inside another keeps its parentheses when its word differs, `not` takes one
parenthesised operand, and parentheses around a single declaration are dropped
(`style((--a: 1))` is `style(--a:1)`). What is no style query is kept as written,
byte for byte, when its brackets are closed: a name without a value (`style(--a)`), a
comparison (`style(--a > 1)`), a semicolon, `and` mixed with `or`. A declaration of a
property that is not ported (`display`) makes the sheet "not ported".
`tests/vectors/css-style-compare.txt` keeps 3,000 sheets with Bun's answers (1,248
written the same, 1,288 refused by both, 464 not ported).

Part 43 adds the word `palette`: the sheets of `container`, where about half of the
rules are `@font-palette-values` rules: a name from a short list (so that equal
rules meet), up to four declarations of `font-family`, `base-palette` and
`override-colors` with values that are read, values that are not, other properties,
at-rules and style rules in between:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 palette > cases.txt

260,000 such sheets (seeds 3 to 15) gave 165,205 written the same, 65,901 refused by
both, none different and 28,894 not ported. The rule (`rules/font_palette_values.rs`)
takes one dashed name and a block; anything else in its prelude Bun refuses. In the
block only three properties are kept, in the order they are written and as often as
they are written; any other declaration, a custom property too, is left out, and so
is every declaration with `!important`. `font-family` is a list of family names as
the font properties write them (`"Foo Bar"` is `Foo Bar`); a generic name anywhere in
it (`serif`, `system-ui`) or a list that is not read drops the declaration.
`base-palette` is `light`, `dark` or an integer from 0 to 65535 (`+3` is `3`); when
one of those is read and more follows, the declaration is dropped, and when none is
read the value stays as tokens under the name as it is written, so
`base-palette:99999` and `Base-Palette:#FF0000 x` (as `Base-Palette:red x`) are kept.
`override-colors` is a list of an index and a colour, the colours shortened as
anywhere (`0 rgb(0 0 255)` is `0 #00f`); an index over 65535, `currentColor` or
anything else not read keeps the whole value as tokens, where a colour word stays as
it is written. An at-rule inside the block is skipped with its block or up to its
`;`, and anything else that is no declaration up to the next `;`. Nothing in the rule
is merged; when minifying, a rule at the top level that a later one repeats byte for
byte is cut, as any rule is. `tests/vectors/css-palette-compare.txt` keeps 3,000
sheets with Bun's answers (1,942 written the same, 731 refused by both, 327 not ported).

Part 44 adds the word `property`: the sheets of `container`, where about half of the
rules are `@property` rules: the three descriptors in any order, now and then one
left out, written twice or replaced by something else, a syntax of one to four
components with and without multipliers, and initial values the syntax takes and
values it does not:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 property > cases.txt

260,000 such sheets (seeds 3 to 15) gave 117,760 written the same, 95,128 refused by
both, none different and 47,112 not ported. The rule (`rules/property.rs`) takes one
dashed name and a block of `syntax`, `inherits` and `initial-value`, the last of each
counting; Bun refuses the sheet when `syntax` or `inherits` is missing, when
`initial-value` is missing under any syntax but `"*"`, when the syntax string is not
one (`values/syntax.rs`: `"<bogus>"`, a bar at the end, two multipliers, a multiplier
on `<transform-list>`), and when the block holds any other declaration, an at-rule
or a style rule. The rule is written in one order, the syntax without its spaces
(`" <color> | <length> "` is `"<color>|<length>"`). The initial value is read under
the first component that takes all of it, a `+` as a list with spaces and a `#` as a
list with commas, and written as that kind of value is written anywhere (`White` as
`#fff`, `calc(1px + 2px)` as `3px`, `0.5turn` as `.5turn`, `2dppx` as `2x`); a value no
component takes stays as tokens, so `syntax:"<color>"` with `initial-value:25px`
passes, and so does `red !important`. A value of white space or comments alone is
empty, which only `"*"` allows. Not ported: `<url>` and `<transform-function>`
components, a math function as an `<angle>`, a `+` on `<time>` or `<image>`,
a syntax of more than 32 components, and an `@property` inside another rule, which Bun
keeps as an at-rule it does not know. `tests/vectors/css-property-compare.txt` keeps
3,000 sheets with Bun's answers (1,343 written the same, 1,079 refused by both, 578
not ported).

Part 45 adds the word `url`: the sheets of `container`, where most style rules hold
`url()` values: a url token or the function with a string, with spaces, quotes,
parentheses, escapes and control bytes in the text, alone and in lists, in
`background`, `background-image`, custom properties and properties that are not read:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 url > cases.txt

260,000 such sheets (seeds 3 to 15) gave 150,344 written the same, 73,403 refused by
both, none different and 36,253 not ported. A `url()` (`values/url.rs`) is the text of
a url token (`url(a b)` with a space, a quote or a parenthesis inside is no token and
fails the declaration) or of the one string inside the function, the name in any case.
When minifying it is written without quotes, with a backslash before a parenthesis,
a quote and a backslash and with white space and control bytes in hex, unless the
quoted form is shorter (`url("http://x.com/a b.png")` stays, `url("#a(b)")` is
`url(#a\(b\))`); when not minifying it is always quoted. It is a value in a token list
(a custom property, a property that is not read, the arguments of a function) and an
image (`background`, `background-image`, an `<image>` of `@property`), where two with
the same text are equal and their rules merge. In a selector function the token stays
as it was written and is never quoted.

`bun build` does more with a `url()` than write it: one that names a file is loaded
by the bundler, and the output names the copy. That is not ported, and `cxbun css
minify` answers "not ported" for such a url instead of writing the name. Left alone,
and so ported, are the urls of another site (`http://`, `https://`, `//`), `data:`
urls and a url that is only a fragment (`#a`). Bun's own tests bundle nothing and
expect every url as it stands; `cxbun css vectors` replays them that way
(`csr_sheet_text_unbundled`), which is where the seven rows with file names pass.
`image-set()` is still not ported. `tests/vectors/css-url-compare.txt` keeps 3,000
sheets with Bun's answers (1,688 written the same, 885 refused by both, 427 not
ported).

Part 46 adds the word `face`: the sheets of `container`, where most rules are
`@font-face` rules: sources with `format()` and `tech()`, `local()` families, one and
two weights, stretches and angles, `unicode-range` lists that question marks can and
cannot spell, the names in capitals, other declarations, and what is no declaration:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 face > cases.txt

260,000 such sheets (seeds 3 to 15) gave 183,151 written the same, 54,936 refused by
both, none different and 21,913 not ported. An `@font-face` rule
(`rules/font_face.rs`) takes nothing before its block and keeps its declarations in
the order they are written, the same one twice too. Six have values of their own:

- `src` is a list of sources: a `url()` with an optional `format()`, whose name is
  written in quotes (`format(woff)` is `format("woff")`, the seven names Bun knows in
  small letters), and an optional `tech()` list of the eleven names Bun knows; or
  `local()` with one family.
- `font-family` is one family, without quotes when it can be.
- `font-weight` and `font-stretch` are one value or two; the same twice is written
  once. When minifying `normal` and `bold` are `400` and `700` and a stretch word is
  its percentage, so `normal 400` is `400 400`: the two were not the same value.
- `font-style` is `normal`, `italic`, or `oblique` with up to two angles; the default
  of `14deg` is left out, and the second angle when it repeats the first.
- `unicode-range` is a list of ranges in small hex digits without leading zeros
  (`U+0025-00FF` is `U+25-ff`); a range that is every value under its first digits is
  written with question marks (`U+400-4FF` is `U+4??`, `U+0-FFFF` is `U+????`).

A value that is not read that way (`font-family:Foo,Bar`, `src:url(#a) tech(foo)`,
`unicode-range:U+110000`, `font-style:oblique 0`) is kept as tokens under the name as
it was written, and so is any other declaration (`font-display:swap`,
`Color:#FF0000` as `Color:red`). `!important` drops the declaration. What is no
declaration is left out up to the next `;`, an at-rule with its block. At the top
level a rule that a later one repeats is cut when minifying, as the bundler does;
inside `@media` none is. Not ported: a source that names a file, which the bundler
loads, and an angle of `oblique` that a math function gives.
`tests/vectors/css-face-compare.txt` keeps 3,000 sheets with Bun's answers (2,094
written the same, 651 refused by both, 255 not ported).

Part 47 adds the word `bimage`: sheets whose declarations are mostly `border-image`
and its five longhands, with slashes, `fill`, one to five numbers, repeat words,
gradients and urls, the three prefixes old sheets write the shorthand under, and the
border declarations that reset it or are written around it:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 bimage > cases.txt

260,000 such sheets (seeds 3 to 15) gave 139,443 written the same, 62,170 refused by
both, none different and 58,387 not ported. `border-image`
(`properties/border_image.rs`) is an image, a slice of one to four numbers or
percentages with an optional `fill`, a width and an outset after slashes, and one or
two repeat words, in any order:

- Each part is written in its shortest form (`30 30 30 30` is `30`, `round round` is
  `round`), and a part that has its default is left out: a slice of `100%`, a width
  of `1`, an outset of `0`, `stretch`. Only defaults is `none`. An outset of `0px` is
  not the default and is written (`30//0`).
- The image is left out when it is `none`, and the space after it stays, so
  `border-image:30` is written `border-image: 30` when minifying too. That is
  upstream's writer, kept as it is.
- `fill` alone, a slash with nothing after it, five numbers, and two images are not
  read, and the value stays as tokens.
- The handler holds the five parts. With all five it writes one `border-image`, under
  every prefix the rule gave it (`-webkit-border-image:A;border-image:A` stays two
  declarations with one value; with a later `border-image:B` both names get `B`);
  with fewer it writes the longhands, source, slice, width, outset, repeat. A
  prefixed gradient as the image narrows the prefixes to its own.
- `border` resets the image: a `border-image` before it is dropped. A `border-image`
  about to be written whole lets the sides be written as `border` where they could
  not be otherwise. It is written after the sides and before `border-radius`.
- `-ms-border-image` and a prefixed longhand are names upstream does not know, and
  stay tokens.

Not ported: `mask-box-image`, which reads the same value but belongs to the mask
handler; `image-set()`; and an image that names a file, which the bundler loads.
`tests/vectors/css-bimage-compare.txt` keeps 3,000 sheets with Bun's answers (1,568
written the same, 731 refused by both, 701 not ported).

Part 48 adds the word `import`: sheets that begin with `@charset`, `@layer` statements
and `@import` rules, the imports with a layer, a `supports()` condition or declaration
and media queries, the same url more than once, and imports where none may stand:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 import > cases.txt

260,000 such sheets (seeds 3 to 15) gave 57,001 written the same, 122,936 refused by
both, none different and 80,063 not ported. An `@import` rule (`rules/import.rs` and
its part of `css_parser.rs`) is a url or a string, then in this order and each only
once: `layer` or `layer(name)`, `supports(...)`, and a list of media queries.

- The url is written as a string (`url(a.css)` is `"a.css"`).
- `supports()` holds a condition, written as `@supports` writes it and in parentheses,
  or else one declaration. A declaration is written without a second pair of
  parentheses, its property in small letters when Bun knows it; a property under a
  prefix it takes gets the second pair (`supports(-webkit-mask: none)` is
  `supports((-webkit-mask:none))`), because upstream's writer could join several
  prefixes with `or` there. The value is kept as written, from its first byte to the
  parenthesis.
- A function after these (`source(none)`, another tool's syntax) is refused, and so is
  a block after the rule.
- Imports stand before every other rule. Only `@charset` and `@layer` statements may
  stand before them; an `@layer` statement after an import ends the imports. An import
  anywhere else, and inside another rule, is refused.
- `@charset` as the first rule of a sheet is skipped with everything up to the next
  `;`, whatever that is (`@charset{}a{color:red};` leaves nothing). Anywhere else at
  the top level it must be one string and is left out.

`cxbun css minify` answers as `bun build` does, and the bundler does more to imports
than write them. One thing is ported: when a sheet imports another site's, the
`@layer` statements before the first import are written as one (`@layer x;@layer y,x;`
is `@layer x,y,x;`). The rest is answered "not ported": an import that names a file or
a `data:` url, which the bundler loads and puts in the place of the rule; a url
imported twice, where the bundler drops the earlier import when the later makes it
redundant and may leave a layer behind; and any import when not minifying, where the
bundler writes the name of the file after the imports. `cxbun css vectors` writes an
import as it stands, as Bun's own tests see it. Also not ported: a bracket left open
to the end of the sheet, `@namespace`, and `@charset` inside another rule.
`tests/vectors/css-import-compare.txt` keeps 3,000 sheets with Bun's answers (695
written the same, 1,415 refused by both, 890 not ported).

Part 49 ports `@namespace` and adds the word `namespace`: sheets with `@namespace`
rules after `@charset`, `@layer` statements and an import, with a prefix or none, a
url or a string, selectors that use the prefixes, and the rule where it may not stand:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 namespace > cases.txt

260,000 such sheets (seeds 3 to 15) gave 109,726 written the same, 82,553 refused by
both, none different and 67,721 not ported. A `@namespace` rule (`rules/namespace.rs`
and its part of `css_parser.rs`) is a prefix, if there is one, and then a url or a
string, and nothing more.

- The url is written as a string (`url(http://x)` is `"http://x"`), the prefix as an
  identifier is written (an escape in it is worked out), and one space stands between.
- The rules stand after the imports and before every other rule. An `@layer` statement
  that follows one ends them, as does any other rule; a `@namespace` after that is
  refused, and so is an import after a `@namespace`.
- A prefix declared twice stays twice, and two equal rules stay two: nothing is
  merged or dropped. Bun does not check a selector against the prefixes of the sheet,
  so `foo|b` is written although no rule declares `foo`.
- Not ported: `@namespace` inside another rule, which upstream keeps as an at-rule it
  does not know.

`tests/vectors/css-namespace-compare.txt` keeps 3,000 sheets with Bun's answers (1,251
written the same, 957 refused by both, 792 not ported).

Part 50 ports `@keyframes` and adds the word `keyframes`: such rules, plain and under a
prefix, their names words and strings, the selectors of their keyframes good and bad,
declarations with what is not one between them, rules that repeat, and the rule
inside other rules:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 keyframes > cases.txt

260,000 such sheets (seeds 3 to 15) gave 186,016 written the same, 54,607 refused by
both, none different and 19,377 not ported. A `@keyframes` rule (`rules/keyframes.rs`)
is a name and a list of keyframes, each a list of selectors and a block of
declarations.

- The name is a word that is not `none` or one of the words every property takes
  (`initial`, `inherit`, `unset`, `default`, `revert`, `revert-layer`, `revert-rule`),
  or a string. A string is written as a word (`"k"` is `k`, `"a b"` is `a\ b`) unless
  it is one of those words; then it stays a string.
- A selector is a percentage, `from`, `to`, or the name of a timeline range (`cover`,
  `contain`, `entry`, `exit`, `entry-crossing`, `exit-crossing`, `scroll`) and a
  percentage. A percentage may be `calc()`. Minified, `from` is `0%` and `100%` is
  `to`; not minified, both stay as written.
- Nothing in a keyframe is merged or reordered: `margin-top` and its three fellows
  stay four declarations and `color` twice stays twice. Each value is still written
  as its property writes it (`#ff0000` is `red`), and `!important` declarations come
  last.
- Upstream reads the list and the blocks with error recovery, and so does the port. A
  keyframe whose selectors do not read is left out with its block; everything before
  a `{` counts as its selectors, a `;` too, so `opacity:0;to{opacity:1}` is one bad
  keyframe. An at-rule in the list is left out. In a block, what is not a declaration
  is left out up to the next `;` (a rule inside takes the declaration after it along)
  and an at-rule up to its `;` or with its block.
- When minifying, a keyframe without declarations is left out, unless `revert-rule`
  is written anywhere in the sheet. A rule that a later top-level rule repeats byte
  for byte is cut like any other rule, so `@keyframes k` and `@keyframes "k"` with the
  same keyframes are one.
- The prefixes are `-webkit-`, `-moz-`, `-ms-` and `-o-`; any other is an at-rule
  upstream does not know.
- Not ported: a backslash in the name (Bun 1.5.0 refuses `\6b`, writes `k\62` as
  `k62`, and refuses `k\ b`), a prefix upstream does not know, the rule inside a style
  rule, and a keyframe that holds a property not ported yet.

`tests/vectors/css-keyframes-compare.txt` keeps 3,000 sheets with Bun's answers (2,139
written the same, 616 refused by both, 245 not ported).

Part 51 ports `animation` and `animation-name` and adds the word `animation`: rules
whose declarations are mostly those two, the nine parts of an animation in any order,
names that are keywords of another part, strings as names, timelines, lists with
empty items, the names under vendor prefixes, and the same declaration twice:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 animation > cases.txt

260,000 such sheets (seeds 3 to 15) gave 250,061 written the same, 3,683 refused by
both, none different and 6,256 not ported. These two are the animation properties
upstream types (`properties/animation.rs`); `animation-duration` and the other
longhands are properties it does not know and stay as written.

- An animation is up to nine parts in any order: a duration, an easing, a delay, an
  iteration count (a number, `calc()` too, or `infinite`), a direction, a fill mode,
  a play state, a name and a timeline (`auto`, `none` or a dashed name). Upstream
  tries them in that order for every word, so the first time is the duration, `none`
  is the fill mode before it is the name, and `auto` alone is a name.
- It is written in upstream's order with every default left out: `spin 1s` is
  `1s spin`, `1s ease 0s 1 normal none running spin auto` is `1s spin`, and an
  animation of defaults only is `none`. A zero duration stays when a delay follows.
- A name that could be read as another part keeps that part in front of it, default
  or not: the string `"infinite"` is written `1 infinite`, `"reverse"` is
  `normal reverse`, and `ease ease` stays `ease ease`.
- A name is a word that is not one every property takes, or a string. A string is
  written as a word unless it is `none` or one of those words. `animation-name` takes
  a list of names and nothing else.
- An empty item of the `animation` list is an animation of defaults: `a,` is
  `a,none`. In `animation-name` it is not a name, and the value stays as written.
- Upstream has no handler for the two: two `animation` declarations in a rule both
  stay, the same one twice too, and `animation-name` is not folded into `animation`.
  Rules with equal declarations are still joined, and `1s a` equals `a 1s`.
- A value that does not read stays as written (`var()`, a third time, a second
  timeline). The prefixes are `-webkit-`, `-moz-`, `-ms-` and `-o-`.
- Not ported: a backslash in a name, and a string name with white space at an end
  (upstream reads a string name again as a value to see whether it is a keyword).

`tests/vectors/css-animation-compare.txt` keeps 3,000 sheets with Bun's answers (2,888
written the same, 51 refused by both, 61 not ported).

Part 52 ports the vendor forms of selectors and adds the word `vendor`: style rules
whose selectors hold `:-webkit-any()` and `:-moz-any()`, the pseudo-classes and
pseudo-elements upstream knows under a prefix (`:-moz-full-screen`,
`::-webkit-input-placeholder`), names it does not know, and few different blocks, so
that rules meet that are the same but for a prefix:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 vendor > cases.txt

260,000 such sheets (seeds 3 to 15) gave 195,874 written the same, 62,786 refused by
both, none different and 1,340 not ported.

- A style rule has a set of prefixes (`rules/style.rs`, `get_prefix` of
  `selectors/selector.rs`). A list of several selectors with a vendor form in it has
  none and is written as it stands. One selector gives the prefixes of the forms at
  its top: `:fullscreen` none, `:-moz-full-screen` `-moz-`, `:-webkit-any()`
  `-webkit-`; `:is()`, `:not()`, `:where()`, `:has()`, `:lang()` and `:dir()` count as
  unprefixed. Two different prefixes in one selector give none.
- Upstream walks the selector in matching order, the last compound first and a
  pseudo-element ahead of the compound it stands on, and a prefix met after the
  unprefixed mark is added to it. So `a:-moz-any(b)::selection` is written twice,
  `a:-moz-any(b)::selection{...}a:is(b)::selection{...}`, and `a:-moz-any(b)` once.
- A rule is written once for each prefix of its set, in the order `-webkit-`, `-moz-`,
  `-ms-`, `-o-`, none. In each writing a known pseudo keeps its own spelling when that
  is the prefix being written and loses it otherwise, `:-webkit-any()` and
  `:-moz-any()` take the prefix being written or become `:is()`, and `:is()` becomes
  `:-webkit-any()` or `:-moz-any()` when its list has no combinator and weighs a class
  or more.
- Neighbours with equal declarations whose selectors are the same but for a prefix
  become the earlier rule with both sets: `::-moz-selection{...}::selection{...}` stays
  two rules, and `::selection{...}::-moz-selection{...}` is written `::selection` twice,
  because the kept rule has no `-moz-` spelling of its own.
- `:any()` without a prefix, `:-ms-any()` and other names upstream does not know stay
  as written, with their arguments.
- Not ported: an attribute with a namespace, `::picker()`, the `::view-transition-*()`
  functions, and a rule written for `-webkit-` or `-moz-` that holds an `:is()` whose
  weight this port does not work out (anything but names, classes, ids and
  attributes in it).

`tests/vectors/css-vendor-compare.txt` keeps 3,000 sheets with Bun's answers (2,302
written the same, 681 refused by both, 17 not ported).

Part 53 ports three more forms of selectors and adds the word `picker`: attributes
with a namespace, `::picker()` and the `::view-transition-*()` functions, each with
what may follow it and with the mistakes Bun refuses:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 picker > cases.txt

260,000 such sheets (seeds 3 to 15) gave 154,792 written the same, 104,492 refused by
both, none different and 716 not ported.

- An attribute may name a namespace: `[*|lang]` for any, `[svg|lang]` for a prefix,
  which need not be declared and keeps its case. Nothing may stand between the
  prefix, the bar and the name. `[|lang]` is the plain attribute `[lang]`. With a
  namespace the value is always written as a string, `[*|lang="en"]`, where the plain
  attribute writes the shorter of word and string.
- `::picker(name)` takes one identifier. It is element-backed like
  `::details-content`: pseudo-classes of state and known pseudo-elements may follow
  it, `::picker(select)::after`, and tree-structural classes, unknown names and
  combinators may not. The name is matched as written: `::PICKER()` is an unknown
  function and stays as it stands.
- `::view-transition-old()`, `-new()`, `-group()`, `-image-pair()` and
  `-group-children()` take `*` or a name, then classes with nothing between:
  `::view-transition-group(*.slide)`, `(.a.b)`. A reserved word (`inherit`) is no name
  and no class; `none` is both. `:only-child` may follow, with the classes of user
  action.
- The random sheets found a miss older than this part: after an element-backed
  pseudo-element an unknown function (`::details-content::foo(1)`) is an error
  unless its name starts with `-webkit-`. The port only knew that of names without
  an argument.
- Not ported: these forms inside a style rule in a style rule, as all nesting.

`tests/vectors/css-picker-compare.txt` keeps 3,000 sheets with Bun's answers (1,783
written the same, 1,211 refused by both, 6 not ported).

Part 54 ports `rgb()` and `hsl()` whose alpha is not known yet, as in
`rgb(0 0 0 / var(--x))`, and adds the word `ucolor`:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 ucolor > cases.txt

260,000 such sheets (seeds 3 to 15) gave 216,244 written the same, 27,131 refused by
both, none different and 16,625 not ported (properties of other parts).

- Bun reads the three channels as it does for a colour and writes them as numbers:
  `rgb(4.7% 13.3% 22% / var(--a))` becomes `rgb(12 34 56/var(--a))`, and
  `hsl(.5turn 50 50/var(--a))` becomes `hsl(180 50% 50%/var(--a))`. What follows the
  `/` is kept as tokens, so anything may stand there, also nothing.
- The channels of `rgb()` are rounded and clamped to 0 and 255. The hue of `hsl()` is
  kept as written, 400 stays 400, while its percentages are clamped.
- `from` works: `rgb(from red calc(r/2) g 10/var(--a))` is `rgb(128 0 10/var(--a))`.
- It is this form only under the names `rgb` and `hsl` in the modern syntax. With
  commas, with `none` as a channel, with `var()` as a channel or under `rgba`, `hsla`,
  `hwb`, `lab` and the others the text stays a function Bun does not look into.
- Not ported: an origin colour that is a `light-dark()`, which Bun writes as a
  `light-dark()` of two such colours.

`tests/vectors/css-ucolor-compare.txt` keeps 3,000 sheets with Bun's answers (2,483
written the same, 332 refused by both, 185 not ported).

Part 55 ports style rules inside style rules, and adds the word `nest`:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 nest > cases.txt

260,000 such sheets (seeds 3 to 15) gave 192,457 written the same, 31,390 refused by
both, none different and 36,153 not ported (at-rules of other parts inside a rule).

- Bun does not unfold nesting; it writes it as nesting. A selector that names no `&`
  gets one: `.a{.b{color:red}}` becomes `.a{& .b{color:red}}`, `.a{>.b{}}` gives
  `&>.b`, and a lone `*` or `:hover` gives `& *` and `& :hover`. A selector that
  names `&` anywhere, also inside `:not()` or `:nth-child(1 of &)`, stays as it is.
- Declarations may stand after a rule. They stay where they are and are minified as
  a group of their own, so `margin-top` before a rule and the three other sides after
  it are not joined into `margin`, and `color:red;.b{x:y}color:blue` keeps both.
- A name, a colon and then a block before the `;` is a rule, not a declaration:
  `.a{a:hover{color:red}}` is `.a{& a:hover{color:red}}`. Only a custom property takes
  a block as its value.
- Rules inside a rule are joined as at the top (`.b{color:red}.b{top:0}` is one rule),
  an empty one is dropped and an emptied parent with it; a rule that holds rules is
  never joined with its neighbour.
- `@media`, `@supports`, `@layer` and `@container` inside a rule take declarations and
  rules: `.a{@media print{color:red;.b{top:0}}}` gives `@media print{color:red;& .b{top:0}}`.
- Not ported: the other at-rules inside a rule (`@nest`, `@scope`, `@starting-style`
  and those Bun does not know, which it keeps as written), and a rule with a vendor
  prefix that holds rules or stands inside one.

`tests/vectors/css-nest-compare.txt` keeps 3,000 sheets with Bun's answers (2,200
written the same, 375 refused by both, 425 not ported).

Part 56 ports `@custom-media` and the at-rules Bun does not know, such as `@apply` and
`@tailwind`, and adds the word `unknown`:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 unknown > cases.txt

260,000 such sheets (seeds 3 to 15) gave 179,488 written the same, 26,923 refused by
both, none different and 53,589 not ported (a url, at-rules Bun knows that are not
ported yet).

- `@custom-media --m (min-width:1px);` is a dashed name and a list of media queries,
  written as `@media` writes them: `@custom-media --m (width>=1px);`. No query at all
  is `all`. It is this rule only at the top level; inside `@media` or a style rule Bun
  keeps the same text as tokens, without reading the queries.
- An at-rule Bun does not know keeps its name as written, capitals too. What follows
  the name is kept as tokens and minified as the value of a custom property is:
  `@foo #fff rgb(0 0 0) 10PX 1.50em;` becomes `@foo #fff #000 10px 1.5em;`. A missing
  `;` is added: `.a{@apply x}` gives `.a{@apply x;}`.
- A block is tokens too, so `@foo{.a{color:#ff0000}}` gives `@foo{.a{color:red}}` and
  nothing in it is read as a rule. White space inside stays, at the two ends it goes,
  and a block of white space or a comment alone is `{ }`.
- Such a rule may stand anywhere, also between the declarations of a style rule, and
  the style rules on its two sides are not joined across it.
- Not ported: a `url()` in such a rule (Bun keeps one after the name and loads one in
  the block as a file), an `@import` after such a rule (the bundler reorders), and
  the names Bun knows that have no part yet: `@viewport`,
  `@-moz-document`, `@starting-style`, `@scope`, `@font-feature-values`,
  `@position-try`, `@view-transition`, `@function`.

`tests/vectors/css-unknown-compare.txt` keeps 3,000 sheets with Bun's answers (2,055
written the same, 305 refused by both, 640 not ported).

Part 57 ports `@counter-style` and adds the word `counter`:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 counter > cases.txt

260,000 such sheets (seeds 3 to 15) gave 144,212 written the same, 83,828 refused by
both, none different and 31,960 not ported (nearly all of them sheets Bun refuses,
with the rule inside a style rule).

- The rule is a name and a block of declarations: `@counter-style thumbs{system:cyclic;symbols:X}`.
  The name keeps its capitals; `inherit`, `initial`, `unset`, `default` and `revert`
  are refused as names, `none` and `decimal` are taken.
- Each declaration is kept for itself. A property may stand twice, and
  `margin-top`, `margin-bottom`, `margin-left` and `margin-right` are not joined to
  `margin`, as they would be in a style rule. The values are minified as usual:
  `color:#ff0000` becomes `color:red`.
- A rule or an at-rule inside the block is refused, and so is the rule without a
  block. It may stand in `@media`, `@supports` and `@layer`.
- Not ported: a `url()` in it, and the rule inside a style rule (Bun refuses that).

`tests/vectors/css-counter-compare.txt` keeps 3,000 sheets with Bun's answers (1,679
written the same, 957 refused by both, 364 not ported).

Part 58 ports `image-set()` and adds the word `imageset`:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 imageset > cases.txt

260,000 such sheets (seeds 3 to 15) gave 169,599 written the same, 34,179 refused by
both, none different and 56,222 not ported (the mask properties, and images that name
a file).

- `image-set()` and `-webkit-image-set()` are images wherever a property takes one:
  the background properties and `border-image`. An option is an image, a resolution
  and a `type()`: `image-set("a.png" 1x, linear-gradient(red, blue) 2x type("image/png"))`.
- Where no resolution stands, `1x` is written; `dppx` is written `x`; the `type()`
  comes after the resolution whichever stood first.
- A string or a `url()` is written as a string in the plain function and as a `url()`
  in the prefixed one, as Bun does.
- An option may be `none`, a gradient or another set. Anything else in it (`calc()` as
  the resolution, two resolutions, a `type()` without a string, an empty set) leaves
  the whole value as it was written.
- A prefixed set takes part in the fallbacks of the background properties as a
  prefixed gradient does: `background-image:-webkit-image-set(X);background-image:image-set(X)`
  keeps both declarations.
- Not ported: an image that names a file, in a set too, which the bundler loads.

`tests/vectors/css-imageset-compare.txt` keeps 3,000 sheets with Bun's answers (1,999
written the same, 375 refused by both, 626 not ported).

Part 59 ports the mask properties and adds the word `mask`:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 mask > cases.txt

260,000 such sheets (seeds 3 to 15) gave 247,956 written the same, 3,737 refused by
both, none different and 8,307 not ported (images that name a file, nearly all).
With this part every one of the 1,065 rows taken from Bun's own CSS tests passes.
That is the end of that list and not of Bun's CSS: `display`, `overflow`, `outline`
and other properties Bun reads by a grammar of their own have no row there, and are
still answered "not ported".

- Bun gives the mask properties to no handler: a declaration is read and written for
  itself and stays where it stood. Two of one property both stay, equal ones too, and
  longhands are never joined into `mask`.
- `mask` and its longhands are lists of layers. `mask-image`, `mask-repeat`,
  `mask-size`, `mask-position-x` and `mask-position-y` read what the background
  properties of those names read; `mask-origin` takes seven boxes, `mask-clip` those
  and `no-clip`; `mask-composite` is `add`, `subtract`, `intersect` or `exclude`;
  `mask-mode` is `luminance`, `alpha` or `match-source`; `mask-type` is one word.
- `mask` writes the image and then only what is not the default: `mask:url(#a) 0% 0%/auto
  repeat border-box add match-source` is `mask:url(#a)`, an empty `mask:` is
  `mask:none`, and `no-clip` alone is written `border-box no-clip`.
- `mask-border` is a border image and a mode (`mask-border:luminance` is
  `mask-border:none luminance`); `mask-box-image` and its longhands are a border
  image under another name, with `-webkit-` too.
- `-webkit-` is read on `mask`, `mask-image`, `mask-repeat`, `mask-size`,
  `mask-origin`, `mask-clip` and `mask-source-type`. Any other prefix, and `-webkit-`
  on the others, makes a name Bun does not know.
- `mask-position` and `-webkit-mask-composite` are in Bun's table and are never
  read: they stay as they were written (`mask-position:left top` is not made `0 0`).
- Not ported: an image that names a file, which the bundler loads.

`tests/vectors/css-mask-compare.txt` keeps 3,000 sheets with Bun's answers (2,867
written the same, 40 refused by both, 93 not ported).

Part 60 ports the 21 properties of Bun's table that were still answered "not ported",
and adds the word `display`:

    cx build apps/cxbun/tools/gen-css-cases.cx -o gen && ./gen 3 20000 display > cases.txt

260,000 such sheets (seeds 3 to 15) gave 255,604 written the same, 3,998 refused by
both, none different and 398 not ported (a file to load). Since older sheets held
these properties too, the 37 older words of the generator were compared with Bun
once more, 4,000 sheets each: none different. And every one of the 251 names in
Bun's table was given 42 values of all kinds (10,542 sheets): 10,541 came out as Bun
writes them and one is not ported (`-webkit-background-clip`). No name of the table
is refused for being that name any more; what is still not ported is listed in the
table at the top (a file to load, the browser targets, some at-rules).

- None of these has a handler upstream: a declaration is read and written for
  itself, and two of one property both stay.
- `display` is one of fourteen words (`none`, `contents`, `table-row` ...) or a pair
  of an outside (`block`, `inline`, `run-in`) and an inside (`flow`, `flow-root`,
  `table`, `flex`, `grid`, `ruby`, and `-webkit-flex`, `-ms-flexbox`, `-webkit-box`,
  `-moz-box`), with `list-item`. It is written in its short form: `block flow` is
  `block`, `inline flow-root` is `inline-block`, `block flex` is `flex`, `inline
  -ms-flexbox` is `-ms-inline-flexbox`, `flow` is `block`.
- `overflow` is one or two of five words, one where both are the same.
  `overflow-x`, `overflow-y`, `visibility`, `text-overflow` (also `-o-`), `position`
  (with `-webkit-sticky`) and `direction` are one word, written in small letters.
- `outline` is a width, a style and a colour in any order, written in that order
  without the parts that are the default (`outline:medium none currentcolor` is
  `outline:none`); its style may be `auto`. `outline-width`, `outline-style`,
  `outline-color`, `text-decoration-color` and `text-emphasis-color` are one such part.
- `box-flex-group` is a whole number (`+1` is `1`).
- `view-transition-name`, `view-transition-class` and `view-transition-group` are a
  word of their own or the author's names, which stay as written; `composes` is left
  as written, as upstream leaves it.
- `transform-origin` and `perspective-origin`: Bun 1.5.0's table gives them the value
  type of `position`, so `transform-origin:STATIC` is written `static` and a real
  origin (`left top`, `50% 50%`) stays as it was written. The port does the same.

`tests/vectors/css-display-compare.txt` keeps 3,000 sheets with Bun's answers (2,945
written the same, 48 refused by both, 7 not ported).

The ini reader cannot be compared with Bun itself: its tests reach it through
`bun:internal-for-testing`, which a released binary does not have. Its 58 vectors are Bun's own
expectations; the other ini cases in the check (broken UTF-8, a section name of 520 parts,
variables that are and are not set) say what the port does after a reading of the source, and
are there so that a change shows.

Things upstream does that the port keeps, because the aim is the same answers:

- `Bun.markdown.html` documents four options that do nothing in Bun 1.5.0: `underline`,
  `latexMath`, `hardSoftBreaks` and `collapseWhitespace` give the same HTML on or off
  (upstream's own spec files for three of them are not among those its test runs). The port
  has no switch for them. An option may be written `tag_filter` as well as `tagFilter`.
  `headings: { autolink: true }` without `ids` does nothing. A `'` in text is not escaped
  and a `"` is. A 0 byte becomes U+FFFD, a byte order mark at the start is passed over, and
  bytes that are not UTF-8 are read as they are and come out as U+FFFD, since the result is
  a string of JavaScript (in a link destination they are percent-encoded first).

- In an ini file a quoted text is JSON: `n = '1'` is the number 1, `'[1, 2]' = x` has the key
  `1,2`, and `'{"a": 1}' = x` the key `[Object object]`. A section over a key that holds a
  string is passed over with all its lines. `${NAME}` stays as written when NAME is not set,
  and an inner `${` wins over the one around it.

- The TOML reader gives upstream's messages to the letter, with the byte it met in quotes
  or as `(0xHH)`. An integer past 2^53 - 1 is an error and not a rounded number, a bare
  word where a value stands is answered with `Strings must be quoted: "word"`, a backslash
  before a 0 byte that ends the text is an "Unterminated escape sequence", and the block
  numbers that decide whether a dotted key may extend a table are counted as upstream
  counts them.

- The YAML reader takes what upstream takes, which is more than the specification in
  places and is written down in upstream's tests as `todo`: control characters in a plain
  scalar, a tag with no space before its node, `!!int 1.5` as 1.5. `1_000` is a string and
  `0o17` is 15; `yes` and `on` are strings. Keys become property names: `1.0`, `1` and
  `0x1` are the same key, the last one's value stays at the first one's place, and keys
  that are array indexes come first. A key that is a sequence is its items joined with
  commas, one that is a mapping is `[object Object]`, and the waiting order of
  `YAMLObject.rs` is kept, so such a key is named with what its object holds by then. The
  properties a merge key brings come in upstream's order, the last of the source first.

- A patch is applied as upstream applies it, which is stricter than the package `diff` it
  started from: a hunk goes where it says or at the nearest line where all its lines fit,
  never before the end of the hunk before it; a patch whose changes are in the source
  already is refused and says so; the last newline is added or removed only at the end of
  the source. A patch for two files, a binary patch and a text without a hunk are refused
  before anything is applied; a patch that only renames a file or changes its mode changes
  no lines. A patch with LF is applied to a source with CRLF and the other way round, and
  the result keeps the source's line endings.

- Braces are upstream's, which are not bash's in everything: there are no sequences
  (`{1..3}` is text), `{a}` and `{}` are text, a group left open is text but a closed one
  inside it still expands, and a text without a group comes back as it was given,
  backslashes included, while a text with one loses them. A text that would give more
  than 65,536 words, has more than 256 groups, or (without a group in a group) more than
  65,535 tokens is refused with upstream's message. Upstream's cost is kept too: the lexer
  reads the rest of the tokens again for every group that is never closed, so 100,000 of
  those take seconds, there (12 s) as here (30 s).

- The shell's lexer and parser are upstream's, which is not a POSIX shell in everything,
  and the odd corners are kept because programs written for Bun meet them: a word ends at
  a space and not at a tab; `0<file` is read as input with append; `[[` as the last thing
  of a script is read as `]]`; a backslash at the very end ends the script; inside
  backticks a quoted piece joins the word before it; `|&`, `&`, a subshell with a
  redirection and most operators of `[[ ]]` are refused with upstream's message. One limit
  differs: upstream stops nesting statements where its stack runs low (between 3,000 and
  10,000 `if` in one another on Linux), the port at 1,000, with upstream's message.
  Subshells and substitutions stop at 128 deep in both.

- A mappings text is read as upstream reads it, which is more forgiving than the format:
  a byte that is no base64 digit counts as a digit that says "more follows", so a comma
  or a semicolon can vanish into the number before it; a number is at most eight bytes;
  a segment of one number moves the column and gives no row; what follows the fifth
  number of a segment is read as a new segment. Rows are sorted only if some column step
  was negative, and rows at the same place keep their order, so the last of them is the
  one found. A place before the first row of its line has no row, even if the line before
  has one.

- A diff is upstream's to the token, and where the port cannot give that it gives nothing:
  ignoreCase on a text with a letter beyond Latin-1 ends with exit 3 and a message, and
  `cxbun diff lines` prints `U` for it. Texts that are long and far apart get upstream's
  answer too, which is then not the shortest script but the one its bounded search settles
  on. Upstream's quirks are kept: `words` and `chars` take `ignoreWhitespace` and do
  nothing with it (the command line refuses the option there), and the patch of two equal
  texts is the empty text, without a header.

- The XML reader reads and does not validate, as upstream: a document that breaks its own
  DOCTYPE is read, an external entity is never fetched, and a reference to an entity that
  only an external subset could declare is an error or not by the standalone rules upstream
  applies. In the compact object an attribute is `@name`, text beside attributes or
  children `#text`, an element met again under one name an array, an empty element `""`;
  comments, processing instructions and white space between elements are only in the tree
  of nodes. `__proto__` is a name like any other. An entity may grow a document to 100
  times its size or by 1 MiB, whichever is more, and no further. Bun itself gives up with
  a RangeError near 21,000 nested elements when it builds the JavaScript value; that
  depends on its stack and is not a rule, so the port follows the reader's own limit of
  100,000.

- The JSON5 reader makes keys of the words `true`, `false` and `null` (and of `NaN` and
  `Infinity`), refuses a number as a key, reads `-NaN` as NaN, and takes a byte that is not
  UTF-8 as the code point of its own value where a key may start, so the byte AA alone is the
  key `ª`. U+200B, which some tools treat as white space, is an error, as in upstream.

- The JSON reader takes JavaScript's spellings whatever the options: `0x10`, `017` (octal),
  `089` (decimal), `1_000`, `.5`, `5.`, single quotes, `\x41`, a key that repeats (the last
  one wins, with a warning if asked). `Bun.JSONC.parse("")` throws; an empty `.json` file is an
  empty object. A printed object lists its index keys first, in number order, as JavaScript does.

- In an env file, what follows a closing quote on its line is dropped, `KEY` and its `=` may
  be on two lines, and so may `=` and a quoted value. `\n` and `\r` are turned into the bytes
  only inside double quotes, and `\"` there stays two characters.
- A value is expanded whatever its quotes were, single quotes too. A name that is not set
  expands to nothing; a name that is set later in the same file expands to that key's text as
  it was written, not as it ends up.
- A directory named with `--env-file` is passed over; the released binary prints nothing for
  it when it runs a script.
- With `followSymlinks`, `link/../*` lists the directory that `link` points to, not its parent:
  the walk goes on with the handle it opened for the link and does not open `link/..`.
- A scan with an absolute pattern that has no wildcard at all (`/a/b/file.md`) returns nothing,
  also when the file is there.

## The tar reader (part 61)

`bun/tar.cx` is the reader of upstream's `src/tar`: header blocks in the v7, ustar, pax and
GNU forms, the old and pax sparse formats, the gzip layers around an archive, the rules of
`bun publish` archives, and the composing of names that Windows does (`bun/tartab.cx` holds
the Unicode 6.0 tables). It is a program of its own, `cxtar.cx`:

```sh
cx build apps/cxbun/cxtar.cx -o cxtar
./cxtar list package.tgz --npm     # entry by entry, in the form of Bun's readTar log
./cxtar vectors apps/cxbun/tests/vectors/tar.vectors.tsv
cx run apps/cxbun/tests/check-cxbun-tar.cx   # CHECK_CXBUN_TAR failed=0
cx run apps/cxbun/tests/check-cxbun-config.cx   # CHECK_CXBUN_CONFIG failed=0: very many keys, very long dotted keys
```

It is not a subcommand of `cxbun.cx` because the default backend for x86_64 takes 256 struct
types in a program and the Windows build of cxbun has room for one more (`FINDINGS.md`, F30).

The answers to compare with are upstream's own: `test/js/bun/archive-golden` records what Bun
makes of 2,482 archives, each read in 48 ways (three systems, npm or not, in one piece or in
pieces, four patterns of skipping data). The port gives all 119,136 of them. The stored file
keeps the 953 archives of 2,048 bytes or less, 45,744 answers, to stay near 1.3 MB; it is
written by `tools/extract-tar-vectors.cx`, whose header says how the archives are dumped from
upstream's tests. Not ported: writing archives, `extract`, zip.

## The tar writer (part 62)

The writer of `src/tar/writer.rs` is in `bun/tar.cx` too: ustar, with a pax header where ustar
falls short and a GNU long name where npm would not find the pax one. `cxtar vectors
tests/vectors/tar-write.vectors.tsv` replays 413 cases taken from upstream's recorded writer
tests (`tools/extract-tar-writer-vectors.cx` writes the file). Of upstream's 656 cases the 231
gzip ones recorded only as a hash are left out: matching the hash needs upstream's compressor
byte for byte, and writing gzip is not ported. The other cases not stored are large.

## The zip reader (part 64)

`bun/zipread.cx` with `bun/zipend.cx` is the reader of `src/zip`: the end records, the central
directory, the local headers and the rules that refuse a zip file two readers could take two
ways, names (UTF-8, code page 437, the Unicode path field), times and contents. `cxzip.cx` shows
what `zlib.ZipBuffer` of Bun shows:

    cx build apps/cxbun/cxzip.cx -o cxzip
    ./cxzip list file.zip
    ./cxzip vectors apps/cxbun/tests/vectors/zip.vectors.tsv

Of 939 zip files that Bun's tests make, 915 are listed byte for byte as Bun 1.5.0 lists them. The
other 24 hold entries in Deflate64 or zstd, which are not ported, or a damaged deflate stream,
where zlib says what is wrong with it and the inflate package of cx only that something is. About
48,000 damaged copies of these files gave the same answers but for those two things. The vector
file keeps the 915 and 689 damaged ones. Not ported: reading from a file in
pieces, passwords, and the rules `Bun.Archive` adds about paths.

The writer of `src/zip/writer.rs` is in `bun/zipread.cx` too, as far as writing an archive that was
read: `cxzip rewrite` gives the bytes of `ZipBuffer.toBufferSync`. They are Bun's for 936 of the 939
files and about 36,000 damaged ones; the rest are not ported: a file whose comment or last entries
hold what looks like a second end record (upstream reads its own result again), and an entry whose
size field wrapped at 4 GiB. The check replays the length and CRC-32 of Bun's answer for each
stored vector. Not ported: adding or changing entries, which needs compression.

`cxzip files` gives what `Bun.Archive(bytes).files()` gives for a zip file (`src/archive/zip/read.rs`
and the destination rules of `src/archive/extract`): where each entry would go, which entries
may share a path, and what is refused. It is the same as Bun 1.5.0 for all 939 recorded files
and about 40,000 damaged ones, apart from what is marked not ported: input Bun reads as a tar file,
other compression methods and zlib's error wording. Without a glob, a password or a name
encoding; paths as on Linux (the Windows and macOS name rules are not ported).

## Terminal strings (part 63)

`bun/ansi.cx` holds what Bun does with text that is shown in a terminal: `Bun.stripANSI`,
`Bun.stringWidth`, `Bun.wrapAnsi` and `Bun.sliceAnsi` (`src/jsc/bindings`), with the width and
grapheme classes of `bun/widthtab.cx`, generated from upstream's tables. Strings are UTF-16
code units, as in JavaScript. It is a program of its own, `cxansi.cx`, with one call a line
(the form is at the head of the file):

```sh
cx build apps/cxbun/cxansi.cx -o cxansi
./cxansi vectors apps/cxbun/tests/vectors/ansi.vectors.tsv
```

The vectors are not written by hand: Bun 1.5.0 ran its own six test files of these functions
with each of them wrapped so that every call and its answer were recorded. 25,828 distinct
calls were recorded and all are answered the same; the 21,096 whose line is up to 500 bytes are
stored and checked by `tests/check-cxbun-ansi.cx`. 200,000 or more random calls of each
function gave the same answers as Bun. Not ported: the `perCodePoint` option of `stringWidth`,
which needs the tables of ICU.

On one Linux x86_64 machine, the stored vectors twenty times over took 0.77 s of CPU with
cx.com 0.5.150, 0.97 s with `--via-tape`, 0.52 s with `gcc -O0` and 0.26 s with `gcc -O2`
(1.5 and 3.0 times; 454, 508, 181 and 97 million instructions for one copy).

## The transpiler (part 67)

`cxjs js FILE` and `cxjs ts FILE` write the file as `Bun.Transpiler` writes it.  The answer is one of
three: Bun's bytes, "refused" (exit 1) or "not ported" (exit 3), the last two with a line number.  A
form that cannot be written exactly is not ported rather than approximated.

`tests/vectors/transpiler.vectors.tsv` holds the calls of Bun's own tests that set no option, with the
answers of Bun 1.5.0, recorded by running the tests with `Bun.Transpiler` wrapped;
`transpiler-compare.vectors.tsv` holds random input.  Random damaged types give a few refusals of
text that Bun takes, all of text no program would hold, and one known invalid call with type
arguments is written as a comparison.

Ported: the lexer, expressions and statements, functions, arrows (with return types between `?`
and `:`), classes and constructor parameter properties, `import` and `export` with their type-only
forms and `import x =`, TypeScript types (dropped), enums with literal values and with values that
are calls, `new` or functions, namespaces and their exported variables.  Not ported: names declared
twice and most dead-code rules, constant folding beyond the simplest forms, reading an enum member
(upstream inlines it), other computed enum members, decorators, `export =`, JSX, minify, and the
options.

Nesting stops at 500 levels, so a 1 MB stack is enough.  Files up to 1 MB are read.

Later additions: private class names; `__dirname` and `__filename`; `void` of a name; `NaN` and
`Infinity`; small constant arithmetic after `import()`; and the first few shapes of `minify.syntax`
(line mode `m` of `cxjs`), everything else under minify being answered "not ported".

Also since: constants after `import()` fold as upstream folds them, and a function declared in a
block of a module is written as `let name = function` at the top of the block.

A `var` may name again what a `var`, a parameter or a function at the head of its function declares:
both stay as written. Still not ported there: a second function of a name (upstream keeps the last),
a `var` in a block of the file, and one in a `catch` of the same name. Statements that only read a
known global or its member (`Symbol.iterator;`, `Math;`) are dropped, with upstream's own list of
names (`bun/jsglobals.cx`).

## The bundler

`Bun.build()` and `cxrun build FILES` link modules as Bun does and print the same text. `bun/jsbuild.cx` holds the
linker (binding of imports, wrappers of CommonJS and lazy modules, tree shaking, names, chunks) and what JavaScript
calls of it; the reader, the visitor and the printer are those of the transpiler. `bun/js/build.js` reads the options,
asks the plugins, runs the loaders and names the outputs, `bun/js/resolve.js` finds modules, `bun/js/bcss.js` orders
and joins style sheets, `bun/js/metafile.js` writes the metafile and `bun/js/bunrt.js` is the text of the helpers that
a bundle carries.

Not there: source maps, `--compile`, HTML entry points and the dev server, `--minify-restructure` but for a small part,
the merging of small chunks (`minChunkSize` is read and refused where Bun refuses it), native `onBeforeParse` plugins.

## The engine

`cxbun run FILE` runs a JavaScript or TypeScript file and `cxbun test FILE` runs a file written for
`bun:test`, both without Bun. `cxbun -e CODE`, `-p CODE` and `-` (standard input) run a program that
is not in a file; `--preload`, `--cwd` and `--smol` are taken, an option that is not ported is
refused. `cxrun.cx` is the engine alone, with the same command line.

| File | What it does |
|---|---|
| `bun/jsparse.cx` | the transpiler's parser; `bje_tree` gives the engine the tree as written |
| `bun/jscode.cx` | tree to bytecode |
| `bun/jsvm.cx` | runs the bytecode: calls, generators, async functions, promises |
| `bun/jsval.cx` | values, strings, objects |
| `bun/jsbig.cx` | BigInt |
| `bun/jsbytes.cx` | `ArrayBuffer`, typed arrays, `Buffer` |
| `bun/jsfmt.cx` | the ported parsers (YAML, TOML, JSON5, XML, Markdown, colors) as functions of `Bun` |
| `bun/jsregex.cx` | regular expressions, all of ES2025 with the flags `d g i m s u v y`: a pattern becomes numbers for a small machine that goes back through a stack of its own, so a long text cannot end the program. 120,000 random patterns find the same as in Bun 1.5.0 and are refused in the same words |
| `bun/ucd.cx`, `bun/ucdtab.cx` | the sets of `\p{}`, the change of case, and `String.prototype.normalize`, from tables that `tools/extract-unicode-tables.cx` makes of the Unicode Character Database. Every character gives what Bun 1.5.0 gives |
| `bun/js/more.js` | `Bun.CSRF` and `Bun.FileSystemRouter` |
| `bun/jshash.cx` | digests, HMAC, key derivation, random bytes, over `pkgs/crypto` |
| `bun/jszip.cx` | deflate and inflate as streams, for `zlib` and `Bun.gzipSync` |
| `bun/jsbrotli.cx` | Brotli (RFC 7932) as streams, both directions, written from the RFC; not there: the large window of more than 24 bits, and the words of the static dictionary in what the encoder writes |
| `bun/brdict.cx` | the static dictionary of RFC 7932 appendix A (122,784 bytes, CRC-32 0x5136cb04 as the RFC says), kept as a Zstandard frame of 56,299 bytes and checked when it is opened |
| `bun/jszstd.cx` | Zstandard (RFC 8878) as streams, both directions, written from the RFC, for `zlib`, `Bun.zstdCompress` and the like, `CompressionStream` and the bodies of `fetch` |
| `bun/jslz.cx` | what the two encoders share: the window, the search for earlier copies, the lengths of a Huffman code |
| `bun/jshttp.cx` | the HTTP/1 parser of `node:http`, ported from Bun's `src/http1` |
| `bun/js/serve.js` | `Bun.serve`, and the listener under `http.Server`: each connection is a `net.Socket` read by that parser |
| `bun/js/client.js` | `fetch`: kept connections, redirects, proxies, bodies as streams |
| `bun/js/cookie.js` | `Bun.Cookie`, `Bun.CookieMap`, the request of a route |
| `bun/js/plugin.js` | `Bun.plugin` |
| `bun/js/tls.js`, `bun/js/secure.js` | TLS 1.3 and 1.2 for both sides, without input or output; the contexts and the checks of `node:tls`. `bun/js/socket.js` carries the records |
| `bun/js/keys.js`, `bun/js/asym.js`, `bun/js/subtle.js`, `bun/js/cipher.js` | key files and certificates, signatures and key exchange, `crypto.subtle`, ciphers |
| `bun/jspk.cx`, `bun/jspq.cx`, `bun/jscipher.cx` | the arithmetic under them: RSA and the curves, ML-KEM and ML-DSA, the block and stream ciphers |
| `bun/js/cjs.js` | `module`, `require.cache`, `require.extensions`, `node:module` |
| `bun/jssum.cx` | the hashes of `Bun.hash` |
| `bun/js/extra.js` | `Bun.hash`, `navigator`, `escape`, `DisposableStack` and other small names |
| `bun/jsup.cx`, `bun/jsin.cx` | files of Bun's own library (`src/js`), as text |
| `bun/jslib.cx`, `bun/js/*.js` | the library: natives in cx, the rest in JavaScript |
| `bun/jsnet.cx`, `bun/js/socket.js` | the event loop over `sys.aio` (epoll, kqueue, a completion port) and the sockets of `Bun.listen`, `Bun.connect` and `node:net` |
| `bun/jsrun.cx` | modules (`import`, `require`, JSON, `node_modules`) and the event loop |

The files of `bun/js` are built in as `bun/jstext.cx`, which `bun/js/pack.cx` writes.

Bun writes much of its Node.js library in TypeScript. The engine runs those files as they are: `util`,
`tls`, `https`, `assert`, `events`, `stream`, `readline`, `timers`, `async_hooks`, `diagnostics_channel`, `perf_hooks`,
`tty`, `net`, `dns`, `crypto`, `zlib`, `vm`, `worker_threads`, `node:test` and the file streams are Bun's own text in `bun/jsup.cx` and `bun/jsin.cx`, which
`bun/js/up.cx` writes, and `bun/js/bind.js` and `bun/js/crypto.js` have the functions that are native in
Bun. `fs`, `path`, `os`, `url`, `child_process`, `process`, `Buffer`, the streams of the web, `Headers`,
`Request`, `Response`, `FormData` and the `Bun` object are written here, each with the part that programs
and Bun's tests use most.

TLS: `tls.connect`, `tls.createServer`, `https`, `fetch`, `Bun.serve`, `Bun.listen` and `Bun.connect` refuse a certificate they cannot trust unless the program says
otherwise. The trusted roots are the 118 of Bun (`bun/jsroots.cx`), the file and the directory OpenSSL looks in, and with `--use-system-ca` those of the system,
which on Windows are not read yet. TLS 1.0 and 1.1 are not there.
What Bun offers although it is no longer safe (key files protected through MD5, old ciphers) is there too, marked `@deprecated` in the source and never a default.

Sockets: a callback of the loop never runs a program. It leaves an event, and each turn hands out one, so `nextTick` and the promises
are served after every event; after 64 of them the timers have their turn. Names are looked up by the resolver of the system, in the
call that waits. Questions to a name server (`dns.resolve*`), UDP, socket paths of more than 107 bytes, abstract
sockets, named pipes of Windows, and the type of service are not there.

A program may take 2 GB (`CXBUN_HEAP_MB` changes it), then it ends with "out of memory"; a test that never ends is stopped at its time limit, also inside an endless loop.

Memory that nothing points to is used again: `bun/jsheap.cx` marks and sweeps and moves nothing. It runs when what
was taken since the last time exceeds what was alive then, and at least 32 MB. `CXBUN_GC_STRESS=N` runs it at every
Nth allocation and fills what it frees, which shows a root that was forgotten. `WeakMap`, `WeakRef` and
`FinalizationRegistry` still hold what they know.

Not there yet: Argon2; HTTP/2;
`vm.Module`; `Worker` (`MessageChannel` works in one thread). `dgram`,
`http2` and `cluster` load, and say so when a connection is asked for.
`Bun.serve` has no WebSocket and no HTML bundles yet;
`declare enum`, BigInt as a property key. CommonJS files, `Function()` and scripts run as loose code unless
they say "use strict"; of that, `with` and the tie between `arguments` and the parameters are not there. The context of a script of `vm` has a global object of its own and shares `Array`, `Error` and the like with the program. `\p{...}` in a regular expression knows ASCII only and refuses the rest.

`cx run apps/cxbun/tests/check-cxbun-run.cx` compares it with what Bun 1.5.0 prints.

`apps/cxbun/tests/suite.cx` runs Bun's own test files, or those of Node.js in Bun's tree, on the engine and writes a
line for each. It needs Linux, `/bin/sh`, `timeout`, and a checkout of Bun 1.5.0. With a limit for all together:

    cx build apps/cxbun/cxrun.cx -o /tmp/cxrun && cx build apps/cxbun/tests/suite.cx -o /tmp/suite
    systemd-run --user --wait --pipe --collect -p MemoryMax=6G -p MemorySwapMax=0 -p OOMPolicy=continue \
      -p TasksMax=600 -p RuntimeMaxSec=3h /tmp/suite /tmp/cxrun /path/to/bun/test /tmp/cxbun-suite 5 bun -aot/

## Open on Windows

The walk builds for Windows and the 133 upstream cases are judged there like everywhere else.
The ten check cases that need links are judged on Windows too, wherever real links can be made:
the walk lists a directory from its handle and takes link kinds and file identity from std's
directory-handle calls (`sy_dir_openat`, `sy_statat`), which came out of this port (FINDINGS.md,
F10). A Windows that refuses to make links, and Wine, which only pretends to, still print those
cases without judging them. Not looked at on Windows at all: UNC paths and upstream's kernel
name filter.

`which` with the Windows rules is judged on every system, Windows included, but only against a
plain tree: links, app execution aliases (which upstream takes as existing without following
them) and a rooted path without a drive (`\tools\x`, which gets the drive of the working
directory) have not been tried on a Windows machine. On macOS upstream asks the kernel whether a
file can be executed (it opens it with `O_EXEC`); the port reads the owner's execute bit there
as on Linux.

`node:path` has no file access and is judged in full on Windows. Two things are particular to
a Windows system. `path.win32.resolve('C:x')` reads there the working directory that the process
keeps for drive `C:` (the `=C:` variable); the port uses the process's one working directory.
And for `path posix` the command line turns the working directory into a POSIX one the way Node
does (`C:\a\b` becomes `/a/b`); no test here covers that.

## Adding a part

Put the module in `bun/<part>.cx` with the prefix `b<xx>_`, add its `part` and `file` rows to
`upstream.tsv`, add a subcommand to `cxbun.cx` with a `vectors` mode, write an extractor for
upstream's tests of that part, and add the cases to `tests/check-cxbun.cx`. Upstream test suites
that need a network or minutes of run time do not go into the pull-request check; they belong in a
nightly run.

## Licence

cxbun is MIT OR Apache-2.0 like the rest of this repository. It is derived from Bun (MIT) and its
vectors from Bun's tests, parts of which come from node-semver (ISC) and from micromatch,
glob-match, globlin and fast-glob (MIT), and its path part follows Node.js (MIT) through Bun: see [NOTICE.md](NOTICE.md).
Some files are under another licence: `bun/color.cx`, `bun/colortab.cx`, `bun/csstok.cx`, `bun/cssrule.cx` and `bun/cssprop.cx` follow Bun's CSS code, a port of
Lightning CSS, and are under the Mozilla Public License 2.0 as that is, and so is `tests/vectors/css.vectors.tsv`, taken from the tests of Lightning CSS through Bun's; one test file, `tests/vectors/md-spec.vectors.tsv`,
is under CC-BY-SA 4.0 (all in NOTICE.md).
