const M = Bun.markdown, t = f => { try { const r = f(); console.log(typeof r === "string" ? JSON.stringify(r) : r); } catch (e) { console.log(e?.name, e?.code, e?.message); } };
console.log(Object.keys(M), M.html.length, M.ansi.length, M.render.length, M.react.length, M.render.name, M[Symbol.toStringTag]);
for (const v of [undefined, null, 5, {}, true, Symbol("x"), "", [], new Uint8Array([35, 32, 65]), new String("# b"), new ArrayBuffer(2), new Blob(["a"])]) { t(() => M.html(v)); t(() => M.render(v)); t(() => M.react(v).props.children); }
t(() => M.html("a", 5)); t(() => M.html("a", "x")); t(() => M.html("a", null)); t(() => M.render("a", 5)); t(() => M.render("a", { paragraph: 5 })); t(() => M.render("a", { paragraph: null })); t(() => M.react("a", 3)); t(() => M.react("a", { p: 5 }).props.children);
t(() => M.html("# a\nhttp://x.y a@b.co www.d.e", { headings: 1 })); for (const a of [true, 1, "x", { url: 1 }, { www: true }, { email: true }, false, null, []]) t(() => M.html("http://x.y a@b.co www.d.e", { autolinks: a }));
for (const h of [true, 1, { ids: true }, { autolink: true }, { ids: true, autolink: true }, [], null]) t(() => M.html("# a b", { headings: h }));
const doc = "# Hi *a* & &amp; `c`\n\ntext **b** ~~d~~ [l](/u \"t&amp;\\*\") ![i*m*g](s.png 't') <http://a.b> <a@b.c> www.x.y a@b.co https://q.r/?a&b <b>raw</b>  \nbr\\\nnext\nsoft\0\n\n> q\n\n- a\n  1. x\n  2. y\n- [x] t\n- [ ] u\n\n3. z\n\n```js title\ncode <b>\n```\n\n    ind\n\n| a | b |\n|:--|--:|\n| 1 | **2** |\n\n---\n<div>\nx\n</div>\n\n[[w|label]] $x$ __u__ é&nbsp;&#x1f600;&bogus; ![a ![b](c)](d)\n\n# Hi *a* & &amp; `c`";
const all = { autolinks: true, headings: true, wikiLinks: true, latexMath: true, underline: true };
const names = ["heading", "paragraph", "blockquote", "code", "list", "listItem", "hr", "table", "thead", "tbody", "tr", "th", "td", "html", "strong", "emphasis", "link", "image", "codespan", "strikethrough", "text"];
const cb = Object.fromEntries(names.map(n => [n, function (...a) { return `{${n}:${a.length}:${JSON.stringify(a)}}`; }]));
t(() => M.render(doc)); t(() => M.render(doc, cb)); t(() => M.render(doc, cb, all)); t(() => M.render(doc, { paragraph: c => null, text: c => c.toUpperCase(), link: (c, m) => undefined, heading: () => 5 }));
t(() => M.render(doc, { get link() { throw 7; } }));
t(() => M.react(doc)); t(() => M.react(doc, {}, all)); t(() => JSON.stringify(M.react(doc, { h1: "X", p: () => 1, br: "BR", a: "", img: true, code: 0 }, { ...all, reactVersion: 18 }).props.children.slice(0, 2)));
t(() => Object.getOwnPropertyDescriptors(M.react("a"))); t(() => M.react("a", null, { reactVersion: 18 }).$$typeof); t(() => M.html(doc, all)); t(() => M.html(doc, { tag_filter: true, wiki_links: true, no_html_spans: true }));
for (const o of [{ reactVersion: 17 }, { reactVersion: 19 }, { reactVersion: "18" }, { reactVersion: NaN }]) t(() => M.react("a", null, o).$$typeof);
