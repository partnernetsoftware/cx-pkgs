# Notices for apps/cxbun

cxbun is a rewrite in cx of parts of Bun. No upstream source file is copied into this directory;
the cx modules follow the structure and behaviour of the upstream files named in `upstream.tsv`,
and `tests/vectors/` holds test inputs and expected results taken from upstream's tests.

## Bun

`bun/semver.cx` is derived from `src/semver` and `src/semver_jsc/SemverObject.rs` of
[oven-sh/bun](https://github.com/oven-sh/bun) at the commit pinned in `upstream.tsv`.
`tests/vectors/semver*` is derived from `test/cli/install/semver.test.ts`, `semver-fixture.js` and
`__snapshots__/semver.test.ts.snap`, and from the unit tables in `src/semver`.

`bun/jslex.cx` and `bun/jsparse.cx` are derived from `src/js_parser`, `src/js_printer` and `src/ast`
(MIT, as Bun); `tests/vectors/transpiler.vectors.tsv` is derived from
`test/bundler/transpiler/transpiler.test.js`.

`bun/zipread.cx` and `bun/zipend.cx` are derived from `src/zip` and from the zip layer of Bun's
`node:zlib`; `tests/vectors/zip.vectors.tsv` holds zip files that Bun's tests make, damaged copies of
them and what Bun 1.5.0 shows of each.

`bun/tar.cx` is derived from `src/tar` (`header.rs`, `num.rs`, `reader.rs`, `decoder.rs`,
`gzip.rs`, `npm.rs`, `writer.rs`) and `bun/tartab.cx` from the tables of `compose.rs`. Upstream says that
parts of `src/tar` derive from [libarchive](https://github.com/libarchive/libarchive)
(New BSD License, Copyright (c) 2003-2018 Tim Kientzle and others).
`tests/vectors/tar.vectors.tsv` holds archives and recorded answers from
`test/js/bun/archive-golden`.

`bun/ansi.cx` is derived from `src/jsc/bindings` (`stripANSI.cpp`, `stringWidth.cpp`,
`wrapAnsi.cpp`, `sliceAnsi.cpp`, `ANSIHelpers.h`), and `bun/widthtab.cx` is generated from
`stringWidthTables.h`, which upstream generates from the Unicode Character Database.
`tests/vectors/ansi.vectors.tsv` holds the calls made by the tests of those functions in
`test/js/bun/util`, with the answers of Bun 1.5.0.

`bun/glob.cx` is derived from `src/glob/matcher.rs` and `src/glob/lib.rs`.
`tests/vectors/glob.vectors.tsv` is derived from `test/js/bun/glob/match.test.ts`;
`tests/vectors/glob-compare*.txt` holds generated inputs and the answers of upstream's matcher.

`bun/globwalk.cx` is derived from `src/glob/GlobWalker.rs`, with the handling of the working
directory from `src/runtime/api/glob.rs` in `cxbun.cx`.
`tests/vectors/glob-scan.vectors.tsv` is derived from `test/js/bun/glob/scan.test.ts`, `util.ts`
and `__snapshots__/scan.test.ts.snap`.

`bun/dotenv.cx` is derived from `src/dotenv/env_loader.rs`.
`tests/vectors/dotenv.vectors.tsv` is derived from `test/cli/run/env.test.ts`;
`tests/vectors/dotenv-compare*.txt` holds generated inputs and the answers of Bun 1.5.0.

`bun/json.cx` is derived from `src/parsers/json.rs`, `json_index.rs` and `json_stage2.rs`.
`tests/vectors/json.vectors.tsv` is derived from `test/js/bun/jsonc/jsonc.test.ts` and
`json-test-suite.test.ts`; the latter carries the test_parsing corpus of
[JSONTestSuite](https://github.com/nst/JSONTestSuite) (MIT License, Copyright (c) 2016 Nicolas
Seriot). `tests/vectors/json-compare*.txt` holds generated inputs and the answers of Bun 1.5.0.

`bun/json5.cx` is derived from `src/parsers/json5.rs`, and `bun/idtab.cx` is generated from
the tables of `src/bun_core/string/identifier.rs`. `tests/vectors/json5.vectors.tsv` is
derived from `test/js/bun/json5/json5.test.ts` and `json5-test-suite.test.ts`; the latter was
generated upstream from [json5-tests](https://github.com/json5/json5-tests) (MIT License,
Copyright (c) 2012-2016 Aseem Kishore, and others). `tests/vectors/json5-compare*.txt` holds
generated inputs and the answers of Bun 1.5.0.

`bun/toml.cx` is derived from `src/parsers/toml.rs`. `tests/vectors/toml.vectors.tsv` is
derived from `test/js/bun/toml/toml.test.ts` and `toml-test-suite.test.ts`; the latter was
generated upstream from [toml-test](https://github.com/toml-lang/toml-test) (MIT License,
Copyright (c) 2018 TOML authors). `tests/vectors/toml-compare*.txt` holds generated inputs
and the answers of Bun 1.5.0.

`bun/yaml.cx` is derived from `src/parsers/yaml.rs` and, for the document as JavaScript sees
it, from `src/runtime/api/YAMLObject.rs`. `tests/vectors/yaml.vectors.tsv` is derived from
`test/js/bun/yaml/yaml.test.ts`, `yaml-block-scalar-matrix.test.ts` and
`yaml-test-suite.test.ts`; the last was generated upstream from the
[YAML Test Suite](https://github.com/yaml/yaml-test-suite) (MIT License, Copyright (c)
2016-2020 Ingy döt Net). `tests/vectors/yaml-compare*.txt` holds generated inputs and the
answers of Bun 1.5.0.

`bun/xml.cx` is derived from `src/parsers/xml.rs`, `src/parsers/xml_index.rs` and
`scripts/build/xmlByteClass.ts`. `tests/vectors/xml.vectors.tsv` is derived from
`test/js/bun/xml/xml.test.ts` and `xml-test-suite.test.ts`; the latter was generated upstream
from the [W3C XML Conformance Test Suite](https://www.w3.org/XML/Test/) (xmlts20130923,
Copyright (c) W3C, distributed under the W3C Software and Document licences; its cases were
contributed by James Clark, Sun Microsystems, OASIS and NIST, IBM, Fuji Xerox, and Richard
Tobin of the University of Edinburgh). `tests/vectors/xml-compare*.txt` holds generated
inputs and the answers of Bun 1.5.0.

`bun/patch.cx` is derived from `src/text_diff/patch.rs`, with the rules for what may be
applied from `src/runtime/api/DiffObject.rs`. Upstream's file is itself a port of
`parsePatch` and `applyPatch` of the package [diff](https://github.com/kpdecker/jsdiff)
9.0.0 (Copyright (c) 2009-2015, Kevin Decker, BSD 3-Clause License; see below).
`tests/vectors/patch.vectors.tsv` is derived from `test/js/bun/diff/diff.test.ts`;
`tests/vectors/patch-compare*.txt` holds generated inputs and the answers of Bun 1.5.0.

`bun/diff.cx` is derived from `src/text_diff/tokens.rs`, `lines.rs`, `bit_rows.rs`,
`bits.rs` and `lib.rs`, with the options and the shape of the results from
`src/runtime/api/DiffObject.rs`, and the making and printing of a patch from the first part
of `src/text_diff/patch.rs`. Upstream's search is its own; the result it is written to give,
and the patch format, are those of the package `diff` 9.0.0 named above.
`tests/vectors/diff.vectors.tsv` is derived from `test/js/bun/diff/diff.test.ts`;
`tests/vectors/diff-compare*.txt` and `diff-far-compare*.txt` hold generated inputs and the
answers of Bun 1.5.0; `diff-long.want.txt` holds lengths and hashes of such answers.

`bun/braces.cx` is derived from `src/shell_parser/braces.rs`.
`tests/vectors/braces.vectors.tsv` is derived from `test/js/bun/shell/brace.test.ts`;
`tests/vectors/braces-compare*.txt` holds generated inputs and the answers of Bun 1.5.0.

`bun/shell.cx` is derived from `src/shell_parser/parse.rs` and `src/shell_parser/json_fmt.rs`.
`tests/vectors/shell.vectors.tsv` is derived from `test/js/bun/shell/lex.test.ts` and
`test/js/bun/shell/parse.test.ts`; `tests/vectors/shell-compare*.txt` holds generated inputs
and the answers of Bun 1.5.0.

`bun/sourcemap.cx` is derived from `src/sourcemap/Mapping.rs`, `src/sourcemap/error.rs` and
the `vlq` module of `src/base64/lib.rs`. `tests/vectors/sourcemap.vectors.tsv` is derived from
`src/base64/lib.rs`, `test/js/node/module/sourcemap.test.js` and
`test/js/bun/sourcemap/negative-vlq-mapping.test.ts`; `tests/vectors/sourcemap-compare*.txt`
holds generated inputs and the answers of Bun 1.5.0.

`bun/md.cx` is derived from `src/md`, and `bun/mdtab.cx` is generated from the tables of
`src/md/helpers.rs`, `unicode.rs` and `entity.rs`. Upstream's `src/md` is itself a port of
[MD4C](https://github.com/mity/md4c) (MIT License, Copyright (c) 2016-2026 Martin Mitáš).
`tests/vectors/md.vectors.tsv` is derived from `test/js/bun/md`: from `md-heading-ids.test.ts`,
`md-edge-cases.test.ts` and `gfm-compat.test.ts`, and from the spec files `spec-tables.txt`,
`spec-strikethrough.txt`, `spec-tasklists.txt`, `spec-permissive-autolinks.txt`,
`coverage.txt` and `regressions.txt`, which are the tests of MD4C.
`tests/vectors/md-spec.vectors.tsv` is derived from `spec.txt` and `spec-gfm.txt` of the same
directory: the examples of the [CommonMark Spec](https://spec.commonmark.org/0.31.2/)
0.31.2 by John MacFarlane and of the
[GitHub Flavored Markdown Spec](https://github.github.com/gfm/) 0.29. Both specifications are
licensed under [CC-BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), and so is
that one file, unlike the rest of this directory; each example is one row there, its Markdown
and its HTML unchanged but for the escapes of a vector field. `tests/vectors/md-compare*.txt`
holds generated inputs and the answers of Bun 1.5.0.

`bun/color.cx` holds what were once twenty modules (colours, tokens, selectors, values, rules): the paragraphs below name its
parts one after the other, and all of them are under the MPL 2.0.

`bun/color.cx` is derived from `src/css_jsc/color_js.rs`, `src/css/values/color.rs`,
`color_generated.rs`, `calc.rs`, `angle.rs`, `percentage.rs`, `number.rs`, and the units of
`length.rs` and `time.rs`, and from the tokenizer,
the parser and the number printing of `src/css/css_parser.rs`; `bun/colortab.cx` is generated
from the tables of those files. Upstream's `src/css` is, in the words of Bun's documentation,
"a direct port of LightningCSS": [Lightning CSS](https://github.com/parcel-bundler/lightningcss)
by Devon Govett and the Parcel contributors, whose tokenizer follows
[rust-cssparser](https://github.com/servo/rust-cssparser) of the Servo project. Both are
licensed under the [Mozilla Public License 2.0](https://mozilla.org/MPL/2.0/), which stays
with a file through its translations. `bun/color.cx` and `bun/colortab.cx` are therefore kept
under the MPL 2.0, and say so at their top, unlike the rest of this directory; the licence
asks nothing of the files beside them or of a program built with them, beyond these two files
staying available in source under it. The float functions and the float printing in
`bun/color.cx` are written here from the mathematics and are taken from no C library.
`bun/color.cx` is the tokenizer and the block reader that were in `bun/color.cx`, moved out
for the style sheet parts to share, and `bun/color.cx` is derived from `src/css/selectors`
(`parser.rs`, `selector.rs`, `builder.rs`), `src/css/rules/style.rs` and `mangle.rs`, and the
nth and identifier code of `src/css/css_parser.rs`; the selector code of Lightning CSS in turn
follows the `selectors` crate of the Servo project, also under the MPL 2.0. Both files are
kept under the MPL 2.0 like the two above and say so at their top.
`bun/color.cx` is derived from `src/css/properties/custom.rs` (`TokenList`, `Variable`,
`EnvironmentVariable`, `UnresolvedColor`) and the token writers of `src/css/css_parser.rs`,
`bun/color.cx` from `src/css/declaration.rs`, `src/css/properties/prefix_handler.rs`, the
rule minifier of `src/css/rules/mod.rs`, `rules/style.rs` and the rule body parser of
`src/css/css_parser.rs`, and `bun/cssprop.cx` is generated from
`src/css/properties/property_table.rs`. All three follow Lightning CSS through Bun, are kept
under the MPL 2.0 and say so at their top.
`bun/color.cx` is derived from `src/css/values/calc.rs`, `length.rs` and `percentage.rs`,
and the size values and their handler in `bun/color.cx` from `src/css/properties/size.rs`;
`bun/color.cx` is kept under the MPL 2.0 as well and says so at its top.
`bun/color.cx` is derived from `src/css/media_query.rs`, `values/ratio.rs` and
`values/resolution.rs`, and the `@media` rules in `bun/color.cx` from `src/css/rules/media.rs`,
`rules/mod.rs` and `rules/mangle.rs`; `bun/color.cx` is kept under the MPL 2.0 as well and
says so at its top. The part of `bun/color.cx` named for it (csssup) is derived from `src/css/rules/supports.rs` and is kept
under the MPL 2.0 as well. The `@layer` rules in `bun/color.cx` follow
`src/css/rules/layer.rs` and `rules/mangle.rs`, the `@container` rules there and their conditions in
`bun/color.cx` follow `src/css/rules/container.rs`, the `@page` rules `src/css/rules/page.rs`. `bun/color.cx` and the handler of margin, padding and inset in `bun/color.cx` are derived from
`src/css/properties/margin_padding.rs`; `bun/color.cx` is kept under the MPL 2.0 as well and says so at its top. `bun/color.cx` and the font handler in
`bun/color.cx` are derived from `src/css/properties/font.rs`; `bun/color.cx` is under the MPL 2.0 as well. `bun/color.cx` is derived from
`src/css/properties/transform.rs` and `src/css/values/angle.rs` and is under the MPL 2.0 as well. `bun/color.cx` is derived from `src/css/properties/transition.rs`,
`src/css/values/easing.rs` and `src/css/values/time.rs` and is under the MPL 2.0 as well; the color-scheme
code in `bun/color.cx` is derived from `src/css/properties/ui.rs`. `bun/color.cx` and the background handler in `bun/color.cx` are derived from
`src/css/properties/background.rs`, `src/css/values/gradient.rs`, `src/css/values/image.rs`, `src/css/values/position.rs` and the image part of
`src/css/small_list.rs`; `bun/color.cx` is under the MPL 2.0 as well. `bun/color.cx` and the border handler in `bun/color.cx` are derived from
`src/css/properties/border.rs`, and the border-radius part of both from `src/css/properties/border_radius.rs` and
`src/css/values/size.rs`; `bun/color.cx` is under the MPL 2.0 as well. `bun/color.cx` and the flex handler in `bun/color.cx` are derived from
`src/css/properties/flex.rs`; `bun/color.cx` is under the MPL 2.0 as well. `bun/color.cx` and the alignment handler in `bun/color.cx` are derived from
`src/css/properties/align.rs`; `bun/color.cx` is under the MPL 2.0 as well. `bun/color.cx` is derived from
`src/css/values/alpha.rs`, `src/css/values/ratio.rs`, `src/css/values/size.rs` and the `AspectRatio` and `BoxSizing` types of
`src/css/properties/size.rs`, and is under the MPL 2.0 as well. The part of `bun/color.cx` named for it (cssshadow) is derived from
`src/css/properties/box_shadow.rs` and the `TextShadow` type of `src/css/properties/text.rs`, and is under the MPL 2.0 as well. The cut of a repeated rule in `bun/color.cx` follows
`src/bundler/linker_context/findDuplicateCSSRules.rs`, which is Bun's own (MIT).
`tests/vectors/css.vectors.tsv` is derived from `test/js/bun/css/css.test.ts`, which carries
the MPL 2.0 notice itself (its tests are those of Lightning CSS); the vector file is under
the MPL 2.0 as well and says so in its first lines. `tests/vectors/css-compare*.txt` and
`css-sheet-compare*.txt`, `css-size-compare*.txt`, `css-media-compare*.txt`,
`css-supports-compare*.txt` and `css-layer-compare*.txt` hold
generated inputs and the answers of Bun 1.5.0.
`tests/vectors/color.vectors.tsv` is derived from `test/js/bun/css/color.test.ts` and
`__snapshots__/color.test.ts.snap`, which are Bun's own; `tests/vectors/color-compare*.txt`
and `calc-compare*.txt` hold generated inputs and the answers of Bun 1.5.0.

The linker in `bun/jsbuild.cx` is derived from `src/bundler` (`LinkerContext.rs`, `linker_context/`, `Chunk.rs`) and the
renamer of `src/js_printer`, whose design is that of [esbuild](https://github.com/evanw/esbuild) (MIT License, Copyright
(c) 2020 Evan Wallace); parts of `bun/jsvisit.cx` from `src/js_parser/visit/mangle_stmts.rs` and `substitute.rs`.
`bun/js/bunrt.js` is derived from `src/runtime.js` and `src/bundler/ParseTask.rs`, `bun/js/build.js` from
`src/runtime/api/JSBundler.rs`, `src/js/builtins/BundlerPlugin.ts` and `src/runtime/cli/build_command.rs`,
`bun/js/bcss.js` from `findImportedFilesInCSSOrder.rs` and `src/css/css_modules.rs`, `bun/js/metafile.js` from
`src/bundler/linker_context/MetafileBuilder.rs`.

`bun/ini.cx` is derived from `src/ini/lib.rs`, which reproduces the behaviour of npm's `ini`
package. `tests/vectors/ini.vectors.tsv` is derived from `test/js/bun/ini/ini.test.ts` and
`foo.ini`.

Bun's `LICENSE.md` says "Bun itself is MIT-licensed." and gives no copyright line; the copyright
holders are the authors of oven-sh/bun. The MIT terms:

    Permission is hereby granted, free of charge, to any person obtaining a copy
    of this software and associated documentation files (the "Software"), to deal
    in the Software without restriction, including without limitation the rights
    to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
    copies of the Software, and to permit persons to whom the Software is
    furnished to do so, subject to the following conditions:

    The above copyright notice and this permission notice shall be included in all
    copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
    IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
    FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
    LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
    OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
    SOFTWARE.

JavaScriptCore and the other libraries Bun links are not used here.

## glob-match, micromatch and others (glob)

Bun's `src/glob/matcher.rs` says that portions of it are derived from works under the MIT License,
and carries these copyright lines:

    Copyright (c) 2023 Devon Govett
    Copyright (c) 2023 Stephen Gregoratto
    Copyright (c) 2024 shulaoda

Bun's `test/js/bun/glob/match.test.ts` says the same of itself, with these copyright lines:

    Copyright (c) 2014-present, Jon Schlinkert
    Copyright (c) 2023 Devon Govett
    Copyright (c) 2023 Stephen Gregoratto

Both give the MIT terms printed above under "Bun".

## fast-glob (glob scan)

Bun's `test/js/bun/glob/scan.test.ts` says that portions of it are derived from works under the
MIT License (the end-to-end cases of [mrmlnc/fast-glob](https://github.com/mrmlnc/fast-glob), whose
answers are in the snapshot file), with this copyright line and the MIT terms printed above:

    Copyright (c) Denis Malinochkin

## Node.js (node:path)

The files of Bun's `src/js` in `bun/jsup.cx` and `bun/jsin.cx` (MIT, as Bun) come in large part from the library of Node.js, under
this same license.

Bun's `src/node_path/lib.rs` says of each function that it is based on the function of the same
name in `lib/path.js` of Node.js v21.6.1, and its tests in `test/js/node/path` follow Node's
path tests. `bun/nodepath.cx` follows Bun's file, and so Node's. Node's `lib/path.js` carries
this copyright line, with the MIT terms printed above under "Bun":

    Copyright Joyent, Inc. and other Node contributors.

## node-semver

Bun's `semver.test.ts` includes cases from the test fixtures of
[npm/node-semver](https://github.com/npm/node-semver), and carries this notice:

    The ISC License

    Copyright (c) Isaac Z. Schlueter and Contributors

    Permission to use, copy, modify, and/or distribute this software for any
    purpose with or without fee is hereby granted, provided that the above
    copyright notice and this permission notice appear in all copies.

    THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
    WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
    MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
    ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
    WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
    ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR
    IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

## diff (jsdiff)

Copyright (c) 2009-2015, Kevin Decker. All rights reserved.

Redistribution and use of this software in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

* Redistributions of source code must retain the above copyright notice, this list of
  conditions and the following disclaimer.
* Redistributions in binary form must reproduce the above copyright notice, this list of
  conditions and the following disclaimer in the documentation and/or other materials
  provided with the distribution.
* Neither the name of Kevin Decker nor the names of its contributors may be used to endorse
  or promote products derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS
OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE
COPYRIGHT OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL,
EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE
GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED
AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING
NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED
OF THE POSSIBILITY OF SUCH DAMAGE.

`bun/jsroots.cx` holds Bun's `packages/bun-usockets/root_certs.der`, which Bun makes from `certdata.txt` of
[Mozilla NSS](https://hg.mozilla.org/projects/nss) (Mozilla Public License 2.0).
`bun/jszstd.cx`, `bun/jszstd.cx` and `bun/jszstd.cx` are written from RFC 7932 and RFC 8878 and are not ports.
`bun/brdict.cx` is the static dictionary of RFC 7932, appendix A, taken from the text of the RFC
(Copyright (c) 2016 IETF Trust and the persons identified as the document authors).

`bun/ucdtab.cx` is made of the data files of the Unicode Character Database, versions 17.0.0 and 18.0.0:

```
UNICODE LICENSE V3

COPYRIGHT AND PERMISSION NOTICE

Copyright (c) 1991-2027 Unicode, Inc.

NOTICE TO USER: Carefully read the following legal agreement. BY
DOWNLOADING, INSTALLING, COPYING OR OTHERWISE USING DATA FILES, AND/OR
SOFTWARE, YOU UNEQUIVOCALLY ACCEPT, AND AGREE TO BE BOUND BY, ALL OF THE
TERMS AND CONDITIONS OF THIS AGREEMENT. IF YOU DO NOT AGREE, DO NOT
DOWNLOAD, INSTALL, COPY, DISTRIBUTE OR USE THE DATA FILES OR SOFTWARE.

Permission is hereby granted, free of charge, to any person obtaining a
copy of data files and any associated documentation (the "Data Files") or
software and any associated documentation (the "Software") to deal in the
Data Files or Software without restriction, including without limitation
the rights to use, copy, modify, merge, publish, distribute, and/or sell
copies of the Data Files or Software, and to permit persons to whom the
Data Files or Software are furnished to do so, provided that either (a)
this copyright and permission notice appear with all copies of the Data
Files or Software, or (b) this copyright and permission notice appear in
associated Documentation.

THE DATA FILES AND SOFTWARE ARE PROVIDED "AS IS", WITHOUT WARRANTY OF ANY
KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT OF
THIRD PARTY RIGHTS.

IN NO EVENT SHALL THE COPYRIGHT HOLDER OR HOLDERS INCLUDED IN THIS NOTICE
BE LIABLE FOR ANY CLAIM, OR ANY SPECIAL INDIRECT OR CONSEQUENTIAL DAMAGES,
OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS,
WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION,
ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THE DATA
FILES OR SOFTWARE.

Except as contained in this notice, the name of a copyright holder shall
not be used in advertising or otherwise to promote the sale, use or other
dealings in these Data Files or Software without prior written
authorization of the copyright holder.
```
