#!/usr/bin/env python3
"""Write dist/pptx/slides.pptx from dist/pptx/items.json (written by extract.mjs). Standard library only.

Google Slides converts an uploaded .pptx into native shapes and keeps things its API can't set: zero text padding,
exact line spacing, letter spacing, corner radius and embedded images. Every element keeps the position and size it
had in the browser (1920 px -> 10 in).
"""
from __future__ import annotations

import json
import re
import zipfile
from pathlib import Path
from xml.sax.saxutils import escape

HERE = Path(__file__).resolve().parent
OUT = HERE / "dist/pptx"
EMU = 9144000 / 1920  # EMU per px
PT = 720 / 1920  # pt per px
W, H = 9144000, 5143500

# Font names that carry the weight, so the converted deck keeps 500 and 600 instead of rounding to regular/bold
FACES = {
    ("IBM Plex Sans", 400): ("IBM Plex Sans", False), ("IBM Plex Sans", 500): ("IBM Plex Sans Medium", False),
    ("IBM Plex Sans", 600): ("IBM Plex Sans SemiBold", False), ("IBM Plex Sans", 700): ("IBM Plex Sans", True),
    ("JetBrains Mono", 400): ("JetBrains Mono", False), ("JetBrains Mono", 500): ("JetBrains Mono Medium", False),
    ("JetBrains Mono", 600): ("JetBrains Mono SemiBold", False), ("JetBrains Mono", 700): ("JetBrains Mono", True),
}
ASCENT_DESCENT = {"IBM Plex Sans": 1.3, "JetBrains Mono": 1.32}  # content-area height / font size


def emu(px: float) -> int:
    return round(px * EMU)


def hexcol(css: str) -> str:
    if css.startswith("#"):
        return css[1:7].upper()
    r, g, b = [round(float(v)) for v in re.findall(r"[\d.]+", css)[:3]]
    return f"{r:02X}{g:02X}{b:02X}"


def alpha(css: str) -> float:
    m = re.match(r"rgba\([^)]*,\s*([\d.]+)\)", css)
    return float(m.group(1)) if m else 1.0


def xfrm(x, y, w, h):
    return f'<a:xfrm><a:off x="{emu(x)}" y="{emu(y)}"/><a:ext cx="{max(emu(w), 1)}" cy="{max(emu(h), 1)}"/></a:xfrm>'


def gradient_fill(css, width):
    """linear-gradient(90deg, C1 [pos], C2 [pos], ...) -> DrawingML gradFill; positions in %, px or calc(100% - Npx)."""
    if not css or not css.startswith("linear-gradient(90deg"):
        return None
    body = css[len("linear-gradient(90deg"):-1]  # drop only the closing parenthesis of linear-gradient(
    parts = re.findall(r"(rgba?\([^)]*\)|#[0-9a-fA-F]{3,8})\s*((?:calc\([^)]*\))|[\d.]+(?:%|px))?", body)
    if len(parts) < 2:
        return None
    stops = []
    for k, (col, pos) in enumerate(parts):
        if not pos:
            f = k / (len(parts) - 1)
        elif pos.endswith("%"):
            f = float(pos[:-1]) / 100
        elif pos.endswith("px"):
            f = float(pos[:-2]) / width
        else:
            m = re.match(r"calc\(100% - ([\d.]+)px\)", pos)
            f = 1 - float(m.group(1)) / width if m else k / (len(parts) - 1)
        stops.append(f'<a:gs pos="{round(max(0, min(1, f)) * 100000)}"><a:srgbClr val="{hexcol(col)}"/></a:gs>')
    return f'<a:gradFill rotWithShape="1"><a:gsLst>{"".join(stops)}</a:gsLst><a:lin ang="0" scaled="0"/></a:gradFill>'


class Slide:
    def __init__(self):
        self.parts: list[str] = []
        self.rels: list[tuple[str, str]] = []  # (rId, media path)
        self.n = 1

    def nid(self):
        self.n += 1
        return self.n

    def box(self, it):
        fill, border = it.get("fill"), it.get("border")
        if fill and alpha(fill) < 0.05 and not border:
            return
        x, y, w, h = it["x"], it["y"], it["w"], it["h"]
        ln = '<a:ln><a:noFill/></a:ln>'
        if border:
            bw = border["w"]
            # a CSS border is inside the box; a DrawingML line is centred on the edge
            x, y, w, h = x + bw / 2, y + bw / 2, w - bw, h - bw
            dash = {"dashed": "dash", "dotted": "sysDot"}.get(border["style"], "solid")
            ln = (f'<a:ln w="{emu(bw)}"><a:solidFill><a:srgbClr val="{hexcol(border["color"])}"/></a:solidFill>'
                  f'<a:prstDash val="{dash}"/></a:ln>')
        r = it.get("radius", 0)
        short = max(min(w, h), 0.01)
        if r >= short / 2 - 0.5 and abs(w - h) < 1:
            geom = '<a:prstGeom prst="ellipse"><a:avLst/></a:prstGeom>'
        elif r > 0.5:
            adj = min(50000, round(r / short * 100000))
            geom = f'<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val {adj}"/></a:avLst></a:prstGeom>'
        else:
            geom = '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>'
        grad = gradient_fill(it.get("gradient"), it["w"])
        fillx = grad or (f'<a:solidFill><a:srgbClr val="{hexcol(fill)}"/></a:solidFill>' if fill else '<a:noFill/>')
        i = self.nid()
        self.parts.append(
            f'<p:sp><p:nvSpPr><p:cNvPr id="{i}" name="Shape {i}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>'
            f'<p:spPr>{xfrm(x, y, w, h)}{geom}{fillx}{ln}</p:spPr>'
            f'<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="en-US"/></a:p></p:txBody></p:sp>')

    def text(self, it):
        runs = [r for r in it["runs"] if r["text"]]
        if not "".join(r["text"] for r in runs).strip():
            return
        first = next(r for r in runs if r["text"].strip())
        lh = first["lh"]
        content = ASCENT_DESCENT.get(first["font"], 1.3) * first["size"]
        # the CSS line box starts half the leading above the glyphs; Google Slides puts the glyphs a little lower than
        # CSS when the line height is below the font's content height, by 0.23 of the difference (measured in a test deck)
        top = it["y"] + 0.23 * (content - lh) if lh < content else it["y"] - (lh - content) / 2
        nlines = 1 + sum(r["text"].count("\n") for r in runs)
        slack = max(6.0, it["w"] * 0.04)
        x, w = it["x"], it["w"] + slack
        algn = {"START": "l", "CENTER": "ctr", "END": "r"}[it["align"]]
        if algn == "ctr":
            x -= slack / 2
        elif algn == "r":
            x -= slack
        paras, cur = [], []
        for r in runs:
            pieces = r["text"].split("\n")
            for j, piece in enumerate(pieces):
                if j:
                    paras.append(cur)
                    cur = []
                if piece:
                    cur.append({**r, "text": piece})
        paras.append(cur)
        ppr = (f'<a:pPr algn="{algn}"><a:lnSpc><a:spcPts val="{round(lh * PT * 100)}"/></a:lnSpc>'
               '<a:spcBef><a:spcPts val="0"/></a:spcBef><a:spcAft><a:spcPts val="0"/></a:spcAft><a:buNone/></a:pPr>')
        body = ""
        for p in paras:
            rs = ""
            for r in p:
                face, bold = FACES.get((r["font"], r["weight"]), (r["font"], r["weight"] >= 700))
                spc = f' spc="{round(r["tracking"] * PT * 100)}"' if r.get("tracking") else ""
                rs += (f'<a:r><a:rPr lang="en-US" sz="{round(r["size"] * PT * 100)}" b="{int(bold)}" i="{int(r["italic"])}"{spc} dirty="0">'
                       f'<a:solidFill><a:srgbClr val="{hexcol(r["color"])}"/></a:solidFill>'
                       f'<a:latin typeface="{escape(face)}"/><a:cs typeface="{escape(face)}"/></a:rPr>'
                       f'<a:t>{escape(r["text"])}</a:t></a:r>')
            body += f'<a:p>{ppr}{rs}<a:endParaRPr lang="en-US" sz="{round(first["size"] * PT * 100)}"/></a:p>'
        i = self.nid()
        self.parts.append(
            f'<p:sp><p:nvSpPr><p:cNvPr id="{i}" name="Text {i}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>'
            f'<p:spPr>{xfrm(x, top, w, nlines * lh)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>'
            f'<p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="t" rtlCol="0"><a:noAutofit/></a:bodyPr>'
            f'<a:lstStyle/>{body}</p:txBody></p:sp>')

    def icon(self, it):
        rid = f"rId{len(self.rels) + 2}"
        self.rels.append((rid, it["png"]))
        i = self.nid()
        self.parts.append(
            f'<p:pic><p:nvPicPr><p:cNvPr id="{i}" name="Icon {i}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>'
            f'<p:blipFill><a:blip r:embed="{rid}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>'
            f'<p:spPr>{xfrm(it["x"], it["y"], it["w"], it["h"])}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>')

    def xml(self):
        return (XML + '<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
                'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
                'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:bg><p:bgPr>'
                '<a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>'
                '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>'
                + "".join(self.parts) + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>')


XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
NS = ('xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
      'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"')
REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"


def rels(items):
    return (XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            + "".join(f'<Relationship Id="{i}" Type="{REL}/{t}" Target="{tg}"/>' for i, t, tg in items) + "</Relationships>")


THEME = (XML + '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Status"><a:themeElements>'
         '<a:clrScheme name="Status">' + "".join(
             f'<a:{k}><a:srgbClr val="{v}"/></a:{k}>' for k, v in [
                 ("dk1", "0F172A"), ("lt1", "FFFFFF"), ("dk2", "334155"), ("lt2", "F8FAFC"), ("accent1", "1D4ED8"),
                 ("accent2", "15803D"), ("accent3", "B45309"), ("accent4", "1E40AF"), ("accent5", "4338CA"),
                 ("accent6", "64748B"), ("hlink", "1D4ED8"), ("folHlink", "4338CA")]) + '</a:clrScheme>'
         '<a:fontScheme name="Status"><a:majorFont><a:latin typeface="IBM Plex Sans"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont>'
         '<a:minorFont><a:latin typeface="IBM Plex Sans"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme>'
         '<a:fmtScheme name="Status"><a:fillStyleLst>' + '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>' * 3 +
         '</a:fillStyleLst><a:lnStyleLst>' + '<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>' * 3 +
         '</a:lnStyleLst><a:effectStyleLst>' + '<a:effectStyle><a:effectLst/></a:effectStyle>' * 3 +
         '</a:effectStyleLst><a:bgFillStyleLst>' + '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>' * 3 +
         '</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>')

TREE = ('<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>'
        '</p:spTree></p:cSld>')
MASTER = (XML + f'<p:sldMaster {NS}>{TREE}'
          '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" '
          'accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>'
          '<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>')
LAYOUT = (XML + f'<p:sldLayout {NS} type="blank" preserve="1">{TREE}'
          '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>')


def make_glow():
    """The slides' corner glow: radial-gradient(1200px 400px at 100% 0%, #f4f6fd, #fff 70%), as a 960x540 PNG."""
    import struct, zlib
    w, h = 960, 540
    c0, c1 = (0xF4, 0xF6, 0xFD), (0xFF, 0xFF, 0xFF)
    rows = bytearray()
    for y in range(h):
        rows.append(0)
        for x in range(w):
            d = (((x * 2 - 1920) / 1200) ** 2 + ((y * 2) / 400) ** 2) ** 0.5  # 1 = the ellipse's edge
            t = min(1.0, d / 0.7)
            rows += bytes(round(c0[i] + (c1[i] - c0[i]) * t) for i in range(3))
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    png = (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
           + chunk(b"IDAT", zlib.compress(bytes(rows), 9)) + chunk(b"IEND", b""))
    (OUT / "icons").mkdir(exist_ok=True)
    (OUT / "icons/glow.png").write_bytes(png)
    return "icons/glow.png"


def zcmp_key(it):
    return (tuple(it["z"]) + (0,) * (6 - len(it["z"])), it["order"])


def main():
    slides = json.loads((OUT / "items.json").read_text())
    glow = make_glow()
    built = []
    for sl in slides:
        s = Slide()
        s.icon({"x": 0, "y": 0, "w": 1920, "h": 1080, "png": glow})
        for it in sorted(sl["items"], key=zcmp_key):
            {"box": s.box, "text": s.text, "icon": s.icon}[it["kind"]](it)
        built.append(s)

    path = OUT / "slides.pptx"
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        n = len(built)
        z.writestr("[Content_Types].xml", XML +
                   '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
                   '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
                   '<Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>'
                   '<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>'
                   '<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>'
                   '<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>'
                   '<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>'
                   + "".join(f'<Override PartName="/ppt/slides/slide{i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>' for i in range(n))
                   + '</Types>')
        z.writestr("_rels/.rels", rels([("rId1", "officeDocument", "ppt/presentation.xml")]))
        z.writestr("ppt/presentation.xml", XML + f'<p:presentation {NS}>'
                   '<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>'
                   + "".join(f'<p:sldId id="{256 + i}" r:id="rId{i + 3}"/>' for i in range(n)) +
                   f'</p:sldIdLst><p:sldSz cx="{W}" cy="{H}"/><p:notesSz cx="{H}" cy="{W}"/></p:presentation>')
        z.writestr("ppt/_rels/presentation.xml.rels", rels(
            [("rId1", "slideMaster", "slideMasters/slideMaster1.xml"), ("rId2", "theme", "theme/theme1.xml")]
            + [(f"rId{i + 3}", "slide", f"slides/slide{i + 1}.xml") for i in range(n)]))
        z.writestr("ppt/theme/theme1.xml", THEME)
        z.writestr("ppt/slideMasters/slideMaster1.xml", MASTER)
        z.writestr("ppt/slideMasters/_rels/slideMaster1.xml.rels", rels(
            [("rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"), ("rId2", "theme", "../theme/theme1.xml")]))
        z.writestr("ppt/slideLayouts/slideLayout1.xml", LAYOUT)
        z.writestr("ppt/slideLayouts/_rels/slideLayout1.xml.rels", rels(
            [("rId1", "slideMaster", "../slideMasters/slideMaster1.xml")]))
        media = {}
        for i, s in enumerate(built):
            z.writestr(f"ppt/slides/slide{i + 1}.xml", s.xml())
            entries = [("rId1", "slideLayout", "../slideLayouts/slideLayout1.xml")]
            for rid, png in s.rels:
                name = media.setdefault(png, f"image{len(media) + 1}.png")
                entries.append((rid, "image", f"../media/{name}"))
            z.writestr(f"ppt/slides/_rels/slide{i + 1}.xml.rels", rels(entries))
        for png, name in media.items():
            z.write(OUT / png, f"ppt/media/{name}")
    print(f"pptx: {path.relative_to(HERE)} ({path.stat().st_size // 1024} KB, {len(built)} slides, {len(media)} icons)")


if __name__ == "__main__":
    main()
