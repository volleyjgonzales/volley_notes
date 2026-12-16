#!/usr/bin/env python3
"""Build 08-navigation-control.html from the Markdown files in nav_page/.

The Markdown files are the source; the HTML page is the document people read. Each entry of TABS below is one
tab of the page, built from one Markdown file. This script turns them into one HTML page with:
  - a tab bar, and for each tab a section list that follows the scroll position,
  - one symbol lookup for the whole page, built from the tables under every level-2 heading with "notation" in it,
  - interactive figures wherever the Markdown has a `<!-- widget: name -->` line.

A source file can pull in another with a line `<!-- include: other.md -->` (a path inside nav_page/).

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


def image_size(path):
    """Width and height of an SVG, PNG or JPEG in pixels, or None. The page uses them to reserve the picture's
    space before it loads, so the text below it does not move."""
    try:
        data = path.read_bytes()
    except OSError:
        return None
    if path.suffix.lower() == ".svg":
        head = data[:2000].decode("utf-8", "replace")
        m = re.search(r'viewBox="[\d.eE+-]+[ ,]+[\d.eE+-]+[ ,]+([\d.]+)[ ,]+([\d.]+)"', head)
        return (round(float(m.group(1))), round(float(m.group(2)))) if m else None
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return int.from_bytes(data[16:20], "big"), int.from_bytes(data[20:24], "big")
    if data[:2] == b"\xff\xd8":
        i = 2
        while i + 9 < len(data) and data[i] == 0xFF:
            marker, size = data[i + 1], int.from_bytes(data[i + 2:i + 4], "big")
            if 0xC0 <= marker <= 0xCF and marker not in (0xC4, 0xC8, 0xCC):
                return int.from_bytes(data[i + 7:i + 9], "big"), int.from_bytes(data[i + 5:i + 7], "big")
            i += 2 + size
    return None
DOC = HERE.parent
OUT = DOC / "08-navigation-control.html"
ASSETS = HERE / "nav_page"

# One tab per entry: (id, label on the tab, source file, prefix for the ids of its headings).
# The first tab is the one shown when the page opens without a link to a section. Its headings keep their
# plain ids so that links made before the page had tabs still work.
TABS = [
    ("motion", "Motion control", "content.md", ""),
    ("state", "State estimation", "state_estimation.md", "se-"),
]
PAGE_TITLE = "08. Navigation: motion control and state estimation"
INCLUDE = re.compile(r"^<!--\s*include:\s*([\w./-]+)\s*-->\s*$", re.M)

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


def parse_glossary(protected_sources, store, md, restore):
    """Symbols from the tables under every level-2 heading that has "notation" in it, in every source."""
    g = Glossary()
    sections = []
    for protected in protected_sources:
        for m in re.finditer(r"^## [^\n]*[Nn]otation[^\n]*\n(.*?)(?=^## |\Z)", protected, re.S | re.M):
            sections.extend(re.split(r"^### ", m.group(1), flags=re.M)[1:])
    for sec in sections:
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
def read_source(name, seen=()):
    """A source file with its md-only parts removed and its include lines replaced by the files they name."""
    if name in seen:
        raise SystemExit(f"{name} includes itself")
    path = ASSETS / name
    if not path.is_file():
        raise SystemExit(f"{path} does not exist (named in TABS or in an include line)")
    text = re.sub(r"<!-- md-only -->.*?<!-- /md-only -->\n?", "", path.read_text(), flags=re.S)
    return INCLUDE.sub(lambda m: read_source(m.group(1), seen + (name,)).rstrip("\n") + "\n", text)


def build():
    store = Store()
    md = MarkdownIt("commonmark", {"html": True}).enable("table")
    sources = [protect(read_source(src), store) for _, _, src, _ in TABS]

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

    gloss = parse_glossary(sources, store, md, restore)
    pats = gloss.patterns()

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

    # Figures are numbered in the order they appear, across the tabs. A widget is named by its marker; a
    # picture by its file name. `@fig:name@` in the text becomes a link that reads "Figure N".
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
        size = image_size(DOC / src)
        dims = f' width="{size[0]}" height="{size[1]}"' if size else ""
        return (f'<figure class="static-fig" id="fig-{name}" data-fig-no="{n}" data-title="{alt}">'
                f'<a href="{src}" target="_blank" rel="noopener"><img src="{src}" alt="{alt}"{dims}></a>'
                f'<figcaption class="fig-cap"><b class="fig-no">Figure {n}.</b> {title} '
                'Click the picture to open it at full size.</figcaption></figure>')

    def figref(m):
        if m.group(1) not in fig_no:
            raise SystemExit(f"@fig:{m.group(1)}@ names no figure; the figures are {', '.join(fig_no)}")
        return f'<a class="figref" href="#fig-{m.group(1)}">Figure {fig_no[m.group(1)]}</a>'

    panels, navs, buttons, bodies, counts, used_ids = [], [], [], [], [], set()
    for (tab, label, src, prefix), protected in zip(TABS, sources):
        # headings: ids and this tab's section list
        tokens = md.parse(protected)
        toc, title = [], label
        for i, t in enumerate(tokens):
            if t.type != "heading_open":
                continue
            raw = tokens[i + 1].content
            plain = PLACE_I.sub(lambda m: store.inline[int(m.group(1))], raw)
            level = int(t.tag[1])
            if level == 1:
                title = plain
                continue
            slug = base = prefix + slugify(plain)
            n = 2
            while slug in used_ids:   # the same heading text twice, for example "Open questions"
                slug, n = f"{base}-{n}", n + 1
            used_ids.add(slug)
            t.attrSet("id", slug)
            if level <= 3:
                toc.append((level, slug, restore(md.renderInline(raw), link=False)))
        body = md.renderer.render(tokens, md.options, {})
        body = re.sub(r"<p>@@MB(\d+)@@</p>", block, body)
        body = PLACE_B.sub(block, body)
        body = restore(body)
        body = re.sub(r"<h1>.*?</h1>\n?", "", body, count=1, flags=re.S)
        body = body.replace("<code>[v]</code>", '<span class="mark mark-v" title="Verified: the cited lines were '
                            're-read by hand">verified</span>')
        body = body.replace("<code>[i]</code>", '<span class="mark mark-i" title="Inferred: a conclusion drawn '
                            'from the code; it needs a test">inferred</span>')
        body = body.replace("<table>", '<div class="table-wrap"><table>').replace("</table>", "</table></div>")
        body = re.sub(r'<!--\s*widget:\s*([\w-]+)\s*-->'
                      r'|<p><img src="([^"]+)" alt="([^"]*)"(?: title="([^"]*)")?\s*/?></p>', figure, body)
        bodies.append(body)
        panels.append((tab, title, src))
        navs.append(f'<div class="toc-group" data-tab="{tab}">'
                    + "".join(f'<a class="toc-l{lvl}" href="#{slug}">{text}</a>' for lvl, slug, text in toc)
                    + "</div>")
        buttons.append(f'<button type="button" class="tab" role="tab" id="tabbtn-{tab}" data-tab="{tab}" '
                       f'aria-controls="tab-{tab}">{html.escape(label)}</button>')
        counts.append(f"{label}: {len(toc)} sections")

    # figure links can point into another tab, so they are resolved once every tab has its figures
    bodies = [re.sub(r"@fig:([\w-]+)@", figref, b) for b in bodies]
    body = "".join(
        f'<section class="tab-panel" id="tab-{tab}" data-tab="{tab}" role="tabpanel" '
        f'aria-labelledby="tabbtn-{tab}"><h1>{html.escape(title)}</h1>'
        f'<p class="generated">Generated from <code>scripts/nav_page/{src}</code> by '
        '<code>scripts/build_nav_html.py</code>. Edit that file, not this page. Hover any symbol for its '
        'meaning, or press <kbd>g</kbd> for the full list. Every figure has a Full screen button; there, scroll '
        'to zoom and drag to move. The equations need an internet connection to draw.</p>'
        f'{b}</section>'
        for (tab, title, src), b in zip(panels, bodies))
    nav = "".join(navs)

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
        "{{TITLE}}": html.escape(PAGE_TITLE),
        "{{CSS}}": (ASSETS / "page.css").read_text(),
        "{{JS}}": (ASSETS / "page.js").read_text() + "\n" + (ASSETS / "widgets.js").read_text(),
        "{{MATHJAX}}": MATHJAX,
        "{{TABS}}": "".join(buttons),
        "{{NAV}}": nav,
        "{{BODY}}": body,
        "{{GLOSSARY}}": "".join(groups),
        "{{COUNT}}": str(len(gloss.entries)),
    }.items():
        page = page.replace(key, value)
    OUT.write_text(page)

    widgets = re.findall(r'data-widget="([\w-]+)"', body)
    print(f"{OUT}  ({len(page) // 1024} KiB)")
    print(f"  {'; '.join(counts)}")
    print(f"  symbols: {len(gloss.entries)}  equations: {len(store.block)}  "
          f"inline math: {len(store.inline)}  figures: {', '.join(widgets)}")
    left = PLACE_I.findall(page) + PLACE_B.findall(page)
    if left:
        raise SystemExit(f"unreplaced math placeholders: {left[:5]}")


if __name__ == "__main__":
    build()
