"""Render ADF JSON to an HTML page styled roughly like Jira, to check a post before sending it.

Usage: python3 -I scripts/adf_preview.py out/ticket_description.adf.json [more.adf.json ...] -o out/preview.html
Each document gets its own section. Also prints every link (text -> href) so they can be checked.
"""
import argparse
import html
import json

CSS = """
body{font:14px/1.5 -apple-system,'Segoe UI',Roboto,sans-serif;color:#172B4D;max-width:980px;margin:24px auto;}
h2.doc{font-size:12px;text-transform:uppercase;color:#6B778C;border-bottom:1px solid #DFE1E6;padding-bottom:4px}
section{border:1px solid #DFE1E6;border-radius:4px;padding:8px 20px;margin-bottom:28px}
code{background:#F4F5F7;border-radius:3px;padding:1px 4px;font:12px 'SFMono-Regular',Menlo,monospace;color:#172B4D}
pre{background:#F4F5F7;padding:10px;border-radius:3px;overflow-x:auto;font:12px Menlo,monospace}
table{border-collapse:collapse;margin:8px 0;width:100%}th,td{border:1px solid #C1C7D0;padding:6px 8px;vertical-align:top}
th{background:#F4F5F7;text-align:left}a{color:#0052CC;text-decoration:none}td p,th p{margin:0}
"""


def render(node, links) -> str:
    t = node.get("type")
    kids = "".join(render(c, links) for c in node.get("content", []))
    if t == "doc":
        return kids
    if t == "text":
        s = html.escape(node["text"])
        for m in node.get("marks", []):
            if m["type"] == "strong":
                s = f"<strong>{s}</strong>"
            elif m["type"] == "code":
                s = f"<code>{s}</code>"
            elif m["type"] == "link":
                links.append((node["text"], m["attrs"]["href"]))
                s = f'<a href="{html.escape(m["attrs"]["href"])}">{s}</a>'
        return s
    tags = {"paragraph": "p", "bulletList": "ul", "orderedList": "ol", "listItem": "li", "table": "table",
            "tableRow": "tr", "tableHeader": "th", "tableCell": "td"}
    if t == "codeBlock":
        return f"<pre>{kids}</pre>"
    if t == "heading":
        return f"<h{node['attrs']['level']}>{kids}</h{node['attrs']['level']}>"
    if t in tags:
        return f"<{tags[t]}>{kids}</{tags[t]}>"
    raise ValueError(f"unsupported ADF node {t}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("adf", nargs="+")
    ap.add_argument("-o", "--out", required=True)
    args = ap.parse_args()
    parts = []
    for path in args.adf:
        links = []
        body = render(json.load(open(path)), links)
        parts.append(f'<h2 class="doc">{html.escape(path)}</h2><section>{body}</section>')
        print(f"{path}: {len(links)} links")
        for text, href in links:
            print(f"   {text!r:45} -> {href}")
    open(args.out, "w").write(f"<!doctype html><meta charset=utf-8><style>{CSS}</style>{''.join(parts)}")


if __name__ == "__main__":
    main()
