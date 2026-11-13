"""Convert the ticket folder's Markdown drafts to Atlassian Document Format (ADF) for acli.

Usage:
  python3 -I scripts/md_to_adf.py ticket.md --section Description -o out/ticket_description.adf.json
  python3 -I scripts/md_to_adf.py comment_SW2-1199.md -o out/comment_SW2-1199.adf.json [--key SW2-XXXX=SW2-1234]

Handles the subset the drafts use: paragraphs (wrapped lines joined), **bold**, `code`, [text](url), bullet and
numbered lists (one level, with continuation lines), fenced code blocks and pipe tables (first row = header).
Every SW2-nnnn becomes a link to its Jira page and every #nnnn a link to the volley PR. The draft's "# ..." title
line is skipped. Exits non-zero if any Markdown syntax is left in the text (unconverted ** or ` or ]( or a |---| row).
"""
import argparse
import json
import re
import sys

JIRA = "https://volleyautomation.atlassian.net/browse/"
PR = "https://github.com/VolleyAutomation/volley/pull/"
INLINE = re.compile(r"\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)|\b(SW2-[0-9X]+)\b|(?<![\w/])#(\d{3,5})\b")


def inline(text: str, marks=None) -> list:
    marks = marks or []
    out, pos = [], 0

    def plain(s):
        if s:
            node = {"type": "text", "text": s}
            if marks:
                node["marks"] = [dict(m) for m in marks]
            out.append(node)

    for m in INLINE.finditer(text):
        plain(text[pos:m.start()])
        bold, code, link_text, url, key, pr = m.groups()
        if bold is not None:
            out += inline(bold, marks + [{"type": "strong"}])
        elif code is not None:
            out.append({"type": "text", "text": code, "marks": [dict(x) for x in marks] + [{"type": "code"}]})
        elif link_text is not None:
            out += inline(link_text, marks + [{"type": "link", "attrs": {"href": url}}]) if not any(
                mk["type"] == "link" for mk in marks) else inline(link_text, marks)
        elif key is not None:
            if any(mk["type"] in ("link", "code") for mk in marks):
                plain(key)
            else:
                out.append({"type": "text", "text": key,
                            "marks": [dict(x) for x in marks] + [{"type": "link", "attrs": {"href": JIRA + key}}]})
        elif pr is not None:
            out.append({"type": "text", "text": f"#{pr}",
                        "marks": [dict(x) for x in marks] + [{"type": "link", "attrs": {"href": PR + pr}}]})
        pos = m.end()
    plain(text[pos:])
    return out


def para(text: str) -> dict:
    return {"type": "paragraph", "content": inline(text.strip())}


def table(rows: list[str]) -> dict:
    cells = [[c.strip() for c in r.strip().strip("|").split("|")] for r in rows]
    header, body = cells[0], [r for r in cells[1:] if not all(re.fullmatch(r":?-+:?", c) for c in r)]
    def row(cs, kind):
        return {"type": "tableRow", "content": [{"type": kind, "content": [para(c)]} for c in cs]}
    return {"type": "table", "attrs": {"isNumberColumnEnabled": False, "layout": "default"},
            "content": [row(header, "tableHeader")] + [row(r, "tableCell") for r in body]}


def convert(lines: list[str]) -> dict:
    doc, i = [], 0
    while i < len(lines):
        line = lines[i]
        s = line.strip()
        if not s or s.startswith("# "):
            i += 1
            continue
        if s.startswith("```"):
            j = i + 1
            while not lines[j].strip().startswith("```"):
                j += 1
            indent = len(line) - len(line.lstrip())
            code = "\n".join(l[indent:] if not indent or l[:indent].isspace() else l.lstrip()
                             for l in lines[i + 1:j])
            doc.append({"type": "codeBlock", "content": [{"type": "text", "text": code}]})
            i = j + 1
            continue
        if s.startswith("|"):
            j = i
            while j < len(lines) and lines[j].strip().startswith("|"):
                j += 1
            doc.append(table(lines[i:j]))
            i = j
            continue
        m = re.match(r"(\s*)(-|\d+\.)\s+(.*)", line)
        if m:
            kind = "bulletList" if m[2] == "-" else "orderedList"
            items, j = [], i
            while j < len(lines):
                mm = re.match(r"(\s*)(-|\d+\.)\s+(.*)", lines[j])
                if not mm or (mm[2] == "-") != (kind == "bulletList") or len(mm[1]) != len(m[1]):
                    break
                text_lines, blocks, k = [mm[3]], [], j + 1
                while k < len(lines) and lines[k].strip() and not re.match(r"\s*(-|\d+\.)\s+", lines[k]) \
                        and len(lines[k]) - len(lines[k].lstrip()) > len(m[1]):
                    if lines[k].strip().startswith("```") or lines[k].strip().startswith("|"):
                        break
                    text_lines.append(lines[k].strip())
                    k += 1
                content = [para(" ".join(text_lines))]
                # nested blocks (code / table / sub-list) indented under this item
                while k < len(lines) and (not lines[k].strip() or len(lines[k]) - len(lines[k].lstrip()) > len(m[1])):
                    if not lines[k].strip():
                        nxt = next((l for l in lines[k:] if l.strip()), "")
                        if len(nxt) - len(nxt.lstrip()) <= len(m[1]):
                            break
                        k += 1
                        continue
                    end = k
                    while end < len(lines) and (not lines[end].strip() or
                                                len(lines[end]) - len(lines[end].lstrip()) > len(m[1])):
                        end += 1
                    sub = [l for l in lines[k:end]]
                    content += convert(sub)["content"]
                    k = end
                items.append({"type": "listItem", "content": content})
                j = k
            doc.append({"type": kind, "content": items})
            i = j
            continue
        j = i
        buf = []
        while j < len(lines) and lines[j].strip() and not lines[j].strip().startswith(("```", "|")) \
                and not re.match(r"\s*(-|\d+\.)\s+", lines[j]):
            buf.append(lines[j].strip())
            j += 1
        doc.append(para(" ".join(buf)))
        i = j
    return {"type": "doc", "version": 1, "content": doc}


def leftovers(node, found):
    if node.get("type") == "text":
        is_code = any(m["type"] == "code" for m in node.get("marks", []))
        t = node["text"]
        if not is_code and ("**" in t or "`" in t or "](" in t or re.search(r"\|\s*-{3}", t)):
            found.append(t[:80])
    for c in node.get("content", []):
        leftovers(c, found)
    return found


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("markdown")
    ap.add_argument("--section", help="convert only the text under this '## ' heading")
    ap.add_argument("--key", action="append", default=[], help="OLD=NEW replacement, e.g. SW2-XXXX=SW2-1234")
    ap.add_argument("-o", "--out", required=True)
    args = ap.parse_args()
    text = open(args.markdown).read()
    for pair in args.key:
        old, new = pair.split("=")
        text = text.replace(old, new)
    lines = text.splitlines()
    if args.section:
        start = lines.index(f"## {args.section}") + 1
        end = next((k for k in range(start, len(lines)) if lines[k].startswith("## ")), len(lines))
        lines = lines[start:end]
    doc = convert(lines)
    bad = leftovers(doc, [])
    json.dump(doc, open(args.out, "w"), indent=1)
    print(f"{args.out}: {len(doc['content'])} blocks" + (f"  !! markdown left: {bad}" if bad else ""))
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
