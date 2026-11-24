#!/usr/bin/env python3
"""Check every C++ entry of site/src/data/definitions.yaml against the snapshots, the way
site/src/lib/render.ts extracts them (file present in the snapshot, each part's line prefix found).
Prints one line per broken entry; exit 1 if any. Run from anywhere."""
import pathlib, re, sys, yaml

ROOT = pathlib.Path(__file__).resolve().parents[2]
SITE = ROOT / 'site'
cfg = yaml.safe_load((SITE / 'src/data/definitions.yaml').read_text())
snaps = {}

def snapshot_file(frm, file):
    if frm == 'repo':
        p = ROOT / file
        return p.read_text() if p.exists() else None
    if frm == 'content':
        p = SITE / 'src/content' / file
        if not p.exists():
            return None
        html = p.read_text()
        un = lambda x: re.sub(r'<[^>]+>', '', x).replace('&lt;', '<').replace('&gt;', '>').replace('&quot;', '"').replace('&#39;', "'").replace('&amp;', '&')
        return '\n'.join(un(m) for m in re.findall(r'<pre><code class="language-cpp">([\s\S]*?)</code></pre>', html))
    if frm not in snaps:
        snaps[frm] = (ROOT / 'sources' / f'repomix-{frm}.xml').read_text()
    s = snaps[frm]
    head = f'<file path="{file}">\n'
    a = s.find(head)
    if a < 0:
        return None
    return s[a + len(head): s.find('\n</file>', a)]

bad = 0
for e in cfg['cpp']:
    if 'sketch' in e:
        continue
    src = snapshot_file(e['from'], e['file'])
    if src is None:
        print(f"MISSING FILE  {e['names'][0]:40} {e['from']}:{e['file']}")
        bad += 1
        continue
    lines = src.split('\n')
    for pt in e['parts']:
        pre = pt if isinstance(pt, str) else pt['start']
        if not any(l.lstrip().startswith(pre) for l in lines):
            print(f"MISSING PART  {e['names'][0]:40} {e['from']}:{e['file']}  {pre!r}")
            bad += 1
print(f'{bad} problem(s)')
sys.exit(1 if bad else 0)
