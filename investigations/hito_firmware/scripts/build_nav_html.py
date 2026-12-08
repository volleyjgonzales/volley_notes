#!/usr/bin/env python3
"""Build 08-navigation-control.html from nav_page/content.md.

The Markdown file is the source; the HTML page is the document people read. This script turns it into one HTML page with:
  - a section list that follows the scroll position,
  - a symbol lookup built from the tables under "Notation and variables",
  - interactive figures wherever the Markdown has a `<!-- widget: name -->` line.

Run from anywhere:
    python3 investigations/hito_firmware/scripts/build_nav_html.py

Needs markdown-it-py (`python3 -c "import markdown_it"`). The page loads MathJax
from a CDN to draw the equations; everything else is inlined from nav_page/.
"""
import html
import re
from pathlib import Path

from markdown_it import MarkdownIt

HERE = Path(__file__).resolve().parent
DOC = HERE.parent
OUT = DOC / "08-navigation-control.html"
ASSETS = HERE / "nav_page"
SRC = ASSETS / "content.md"

MATHJAX = "https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-svg.js"

# Symbols written with a running index in the text, mapped to their table row.
ALIASES = {
    r"v_{cmd,i}": r"v_{cmd,f}",
    r"v_{cmd,l}": r"v_{cmd,f}",
    r"v_{cmd,t}": r"v_{cmd,f}",
    r"\bar{v}_{t,k}": r"\bar{v}_t",
    r"\bar{v}_{t,k+1}": r"\bar{v}_t",
    r"\delta_i": r"\delta_f",
    r"\bar{\mathbf{v}}_i": r"\bar{\mathbf{v}}_f",
    r"e_{y,k}": r"e_y",
    r"e_{y,k-1}": r"e_y",
    r"e_{y,i}": r"e_y",
    r"e_{\theta,k}": r"e_\theta",
    r"\Delta e_{y,i}": r"\Delta e_{y,k}",
    r"e_{y,l}": r"e_{y,f}",
    r"e_{y,t}": r"e_{y,b}",
}
# Too short to pick out of a longer expression; matched only when they stand alone.
EXACT_ONLY = {"k", "n"}

KIND = {"Parameters": "Parameter", "Signals": "Signal", "Vectors": "Vector", "Matrices": "Matrix"}

INLINE = re.compile(r"(`+)(.+?)\1|\$([^$\n]+?)\$")
PLACE_I = re.compile(r"@@MI(\d+)@@")
PLACE_B = re.compile(r"@@MB(\d+)@@")


# ---------------------------------------------------------------- math protection
class Store:
    def __init__(self):
        self.inline, self.block = [], []


def protect(text, store):
    """Swap every piece of math for a placeholder so Markdown cannot touch it."""
    out, lines, i = [], text.split("\n"), 0
    while i < len(lines):
        m = re.match(r"^(\s*)```(\w*)\s*$", lines[i])
        if m:
            indent, lang = m.groups()
            j = i + 1
            while j < len(lines) and not re.match(r"^\s*```\s*$", lines[j]):
                j += 1
            if lang == "math":
                store.block.append("\n".join(b.strip() for b in lines[i + 1:j]))
                out.append(f"{indent}@@MB{len(store.block) - 1}@@")
            else:
                out.extend(lines[i:j + 1])
            i = j + 1
            continue

        def rep(mm):
            if mm.group(1):
                return mm.group(0)
            store.inline.append(mm.group(3))
            return f"@@MI{len(store.inline) - 1}@@"

        out.append(INLINE.sub(rep, lines[i]))
        i += 1
    return "\n".join(out)


def slugify(text):
    text = re.sub(r"[`*]", "", text.lower())
    text = re.sub(r"[^a-z0-9 _-]", "", text)
    return text.strip().replace(" ", "-")


# ---------------------------------------------------------------- glossary
class Glossary:
    def __init__(self):
        self.entries = []   # dict(keys, title, kind, fields)
        self.by_key = {}    # tex -> entry index

    def add(self, keys, title, kind, fields):
        idx = len(self.entries)
        self.entries.append({"keys": keys, "title": title, "kind": kind, "fields": fields})
        for k in keys:
            self.by_key.setdefault(k, idx)

    def patterns(self):
        """(regex, entry index) for every key and alias, longest first."""
        pats = []
        for key, idx in list(self.by_key.items()) + [(a, self.by_key[t]) for a, t in ALIASES.items()
                                                      if t in self.by_key]:
            if key in EXACT_ONLY:
                continue
            if key.startswith("\\"):
                left = ""  # a TeX command cannot be the tail of another symbol
            else:
                left = r"(?<![A-Za-z\\_^])" if len(key) == 1 else r"(?<![A-Za-z\\])"
            if key[-1].isalpha():
                # may carry a tick or order index, never another letter or a named subscript
                right = r"(?![A-Za-z])(?!_(?!k\b|i\b|n\b|\{k|\{i|\{n|\{\())"
            else:
                right = ""
            pats.append((len(key), re.compile(left + re.escape(key) + right), idx))
        pats.sort(key=lambda p: -p[0])
        return [(p, i) for _, p, i in pats]

    def detect(self, tex, pats):
        """Entry indices of the symbols that appear in `tex`, in order of appearance."""
        t = tex.strip()
        if t in self.by_key:
            return [self.by_key[t]]
        work = re.sub(r"\\(text|operatorname|begin|end)\{[^}]*\}", lambda m: " " * len(m.group(0)), tex)
        work = re.sub(r"\\d?frac\{d(\\mathbf\{e\})\}\{d[st]\}",
                      lambda m: m.group(1).center(len(m.group(0))), work)
        found = {}
        for pat, idx in pats:
            def blank(m, idx=idx):
                found.setdefault(idx, m.start())
                found[idx] = min(found[idx], m.start())
                return " " * len(m.group(0))
            work = pat.sub(blank, work)
        return [i for i, _ in sorted(found.items(), key=lambda kv: kv[1])]


def parse_glossary(protected, store, md, restore):
    g = Glossary()
    m = re.search(r"^## Notation and variables\n(.*?)(?=^## )", protected, re.S | re.M)
    if not m:
        return g
    for sec in re.split(r"^### ", m.group(1), flags=re.M)[1:]:
        title, _, body = sec.partition("\n")
        kind = KIND.get(title.split(":")[0].strip())
        rows = [ln for ln in body.split("\n") if ln.startswith("|")]
        if not kind or len(rows) < 3:
            continue
        cells = [[c.strip() for c in r.strip().strip("|").split("|")] for r in rows]
        head = cells[0]
        if head[0] != "Symbol":
            continue
        for row in cells[2:]:
            keys = [re.sub(r"\(\\alpha\)$", "", store.inline[int(n)]) for n in PLACE_I.findall(row[0])]
            if not keys:
                continue
            fields = [(h, restore(md.renderInline(c), link=False)) for h, c in zip(head[1:], row[1:]) if c]
            g.add(keys, restore(md.renderInline(row[0]), link=False), kind, fields)
    return g


# ---------------------------------------------------------------- build
def build():
    store = Store()
    source = re.sub(r"<!-- md-only -->.*?<!-- /md-only -->\n?", "", SRC.read_text(), flags=re.S)
    protected = protect(source, store)
    md = MarkdownIt("commonmark", {"html": True}).enable("table")

    gloss = Glossary()
    pats = []

    def tex_html(tex):
        return html.escape(tex, quote=False)

    def restore(fragment, link=True):
        def inline(m):
            tex = store.inline[int(m.group(1))]
            syms = gloss.detect(tex, pats) if link else []
            attr = f' data-syms="{",".join(map(str, syms))}" tabindex="0"' if syms else ""
            return f'<span class="mi"{attr}>\\({tex_html(tex)}\\)</span>'
        return PLACE_I.sub(inline, fragment)

    gloss = parse_glossary(protected, store, md, restore)
    pats = gloss.patterns()

    # headings: ids and the section list
    tokens = md.parse(protected)
    toc, title = [], "Navigation control"
    for i, t in enumerate(tokens):
        if t.type != "heading_open":
            continue
        raw = tokens[i + 1].content
        plain = PLACE_I.sub(lambda m: store.inline[int(m.group(1))], raw)
        level = int(t.tag[1])
        if level == 1:
            title = plain
            continue
        slug = slugify(plain)
        t.attrSet("id", slug)
        if level <= 3:
            toc.append((level, slug, restore(md.renderInline(raw), link=False)))
    body = md.renderer.render(tokens, md.options, {})

    # equations, with the symbols each one uses listed underneath
    def block(m):
        tex = store.block[int(m.group(1))]
        syms = gloss.detect(tex, pats)
        chips = "".join(
            f'<button type="button" class="chip" data-sym="{i}">{gloss.entries[i]["title"]}</button>'
            for i in syms)
        chips = f'<div class="chips"><span class="chips-label">Symbols</span>{chips}</div>' if chips else ""
        key = tex.lstrip().startswith("\\boxed")
        label = '<div class="eq-key">Main relationship</div>' if key else ""
        return (f'<div class="eq{" eq-main" if key else ""}">{label}'
                f'<div class="eq-math">\\[{tex_html(tex)}\\]</div>{chips}</div>')

    body = re.sub(r"<p>@@MB(\d+)@@</p>", block, body)
    body = PLACE_B.sub(block, body)
    body = restore(body)
    body = re.sub(r"<h1>.*?</h1>\n?", "", body, count=1, flags=re.S)
    body = body.replace("<code>[v]</code>", '<span class="mark mark-v" title="Verified: the cited lines were '
                        're-read by hand">verified</span>')
    body = body.replace("<code>[i]</code>", '<span class="mark mark-i" title="Inferred: a conclusion drawn from '
                        'the code; it needs a test">inferred</span>')
    body = body.replace("<table>", '<div class="table-wrap"><table>').replace("</table>", "</table></div>")
    # Figures are numbered in the order they appear. A widget is named by its marker; a picture by its file
    # name. `@fig:name@` in the text becomes a link that reads "Figure N".
    fig_no = {}

    def figure(m):
        if m.group(1):
            name = m.group(1)
            fig_no[name] = n = len(fig_no) + 1
            return (f'<figure class="widget" id="fig-{name}" data-widget="{name}" data-fig-no="{n}">'
                    '<noscript>This figure needs JavaScript.</noscript></figure>')
        src, alt, title = m.group(2), m.group(3), m.group(4) or m.group(3)
        name = Path(src).stem.replace("_", "-")
        fig_no[name] = n = len(fig_no) + 1
        return (f'<figure class="static-fig" id="fig-{name}" data-fig-no="{n}" data-title="{alt}">'
                f'<a href="{src}" target="_blank" rel="noopener"><img src="{src}" alt="{alt}" loading="lazy"></a>'
                f'<figcaption class="fig-cap"><b class="fig-no">Figure {n}.</b> {title} '
                'Click the picture to open it at full size.</figcaption></figure>')

    body = re.sub(r'<!--\s*widget:\s*([\w-]+)\s*-->'
                  r'|<p><img src="([^"]+)" alt="([^"]*)"(?: title="([^"]*)")?\s*/?></p>', figure, body)

    def figref(m):
        if m.group(1) not in fig_no:
            raise SystemExit(f"@fig:{m.group(1)}@ names no figure; the figures are {', '.join(fig_no)}")
        return f'<a class="figref" href="#fig-{m.group(1)}">Figure {fig_no[m.group(1)]}</a>'

    body = re.sub(r"@fig:([\w-]+)@", figref, body)

    # section list
    nav = "".join(f'<a class="toc-l{lvl}" href="#{slug}">{text}</a>' for lvl, slug, text in toc)

    # symbol lookup
    groups = []
    for kind, plural in (("Parameter", "Parameters"), ("Signal", "Signals"), ("Vector", "Vectors"),
                         ("Matrix", "Matrices")):
        items = []
        for idx, e in enumerate(gloss.entries):
            if e["kind"] != kind:
                continue
            unit = next((v for h, v in e["fields"] if h == "Unit"), "")
            dim = next((v for h, v in e["fields"] if h == "Dimension"), "")
            tag = " · ".join(x for x in (kind, re.sub(r"<[^>]+>", "", unit) and unit, dim) if x)
            rows = "".join(f"<dt>{h}</dt><dd>{v}</dd>" for h, v in e["fields"] if h not in ("Unit", "Dimension"))
            search = html.escape(" ".join([" ".join(e["keys"])] + [re.sub(r"<[^>]+>", " ", v)
                                                                     for _, v in e["fields"]]).lower())
            items.append(f'<article class="g-entry" id="g-{idx}" data-search="{search}">'
                         f'<div class="g-head"><span class="g-sym">{e["title"]}</span>'
                         f'<span class="g-tag">{tag}</span></div><dl>{rows}</dl></article>')
        if items:
            groups.append(f'<section class="g-group"><h3>{plural}</h3>{"".join(items)}</section>')

    page = (ASSETS / "page.html").read_text()
    for key, value in {
        "{{TITLE}}": html.escape(title),
        "{{CSS}}": (ASSETS / "page.css").read_text(),
        "{{JS}}": (ASSETS / "page.js").read_text() + "\n" + (ASSETS / "widgets.js").read_text(),
        "{{MATHJAX}}": MATHJAX,
        "{{NAV}}": nav,
        "{{BODY}}": body,
        "{{GLOSSARY}}": "".join(groups),
        "{{COUNT}}": str(len(gloss.entries)),
    }.items():
        page = page.replace(key, value)
    OUT.write_text(page)

    widgets = re.findall(r'data-widget="([\w-]+)"', body)
    print(f"{OUT}  ({len(page) // 1024} KiB)")
    print(f"  sections: {len(toc)}  symbols: {len(gloss.entries)}  equations: {len(store.block)}  "
          f"inline math: {len(store.inline)}  figures: {', '.join(widgets)}")
    left = PLACE_I.findall(page) + PLACE_B.findall(page)
    if left:
        raise SystemExit(f"unreplaced math placeholders: {left[:5]}")


if __name__ == "__main__":
    build()
