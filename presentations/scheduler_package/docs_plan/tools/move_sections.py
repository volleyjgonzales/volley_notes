#!/usr/bin/env python3
"""Stage 1: move every <h2> section of the nine old content files into the twelve new ones, verbatim.

    python3 docs_plan/tools/move_sections.py            # dry run: print the plan and the checks
    python3 docs_plan/tools/move_sections.py --write    # write the twelve files and delete the nine old ones

A section is an <h2> line and everything up to the next <h2> line (or the end of the file). Material between
an old file's <h1> and its first <h2> (intro paragraphs, evidence boxes) goes, unchanged, to the top of the new
file that receives most of that old file's sections. Old <h1> lines and old header comments are replaced by new
ones (an old header comment with file-specific notes is kept as a second comment). Checks printed at the end:
the set of element ids before and after is identical, and the word count of the content (comments and <h1>
excluded) matches once the new intro / scope placeholders are taken out.
Section order inside a new file is the order of PLAN.md section 4.1. Ids never change.
"""
from __future__ import annotations

import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CONTENT = ROOT / 'site' / 'src' / 'content'

OLD = {
    '01': '01-background.html', '02': '02-layout-file.html', '03': '03-task-planning.html',
    '04': '04-motion-planning.html', '05': '05-action-graph.html', '06': '06-dispatch.html',
    '07': '07-issue-and-proposal.html', '08': '08-verification.html', '09': '09-simulation.html',
}

# new tab: (file, title, prefix, [(old file, h2 id or '*' for "all remaining, in old order")])
NEW = [
    ('01', '01-overview.html', 'Overview', 'ov', [
        ('01', 'bg-how-to-use-this-guide'), ('01', 'bg-what-problem-does-this-software-solve'),
        ('01', 'bg-where-the-scheduler-runs-the-node-and-its-interfaces'), ('01', 'bg-vocabulary'),
        ('01', 'bg-package-anatomy-files-and-classes'), ('03', 'bg-the-whole-journey-of-one-job'),
        ('05', 'bg-known-limitations-and-reading-checkpoint')]),
    ('02', '02-garage-model.html', 'Garage model', 'gm', [
        ('01', 'bg-the-physical-garage-and-its-coordinate-system'), ('01', 'bg-the-garage-model-in-code'),
        ('01', 'bg-discretegaragestate-the-bridge-between-the-garage-and-the-planner'),
        ('02', 'ly-agv-coordinate-system'), ('02', 'ly-vertices-and-edges'), ('02', 'ly-vrc-support-status')]),
    ('03', '03-layout-file.html', 'Layout file', 'ly', [('02', '*')]),
    ('04', '04-plan-call.html', 'Plan call and data', 'pc', [
        ('01', 'bg-ros-messages-and-services'), ('01', 'bg-objects-ownership-and-lifetimes'),
        ('01', 'bg-one-plan-call-step-by-step'), ('01', 'bg-the-base-schedule-reserved-assets-and-keep-out-filters'),
        ('01', 'bg-event-types-and-polymorphism'), ('01', 'bg-directed-acyclic-graphs-then-scheduleeventdag'),
        ('01', 'bg-schedulecontext-the-per-call-workspace')]),
    ('05', '05-task-planning.html', 'Task planning', 'tp', [('03', '*')]),
    ('06', '06-motion-planning.html', 'Motion planning', 'mp', [('04', '*')]),
    ('07', '07-action-graph.html', 'Action graph', 'ag', [
        ('05', 'ad-why-a-timed-plan-is-not-enough'), ('05', 'ad-the-adg-in-our-software')]),
    ('08', '08-dispatch.html', 'Dispatch', 'ds', [('06', '*')]),
    ('09', '09-build-test-debug.html', 'Build, test and debug', 'dv', [
        ('01', 'bg-packages-build-system-and-dependencies'), ('01', 'bg-debugging-and-testing'),
        ('01', 'bg-c-concepts-and-idioms-in-context'),
        ('01', 'bg-reading-the-c-code-a-call-trace-and-a-route-through-the-source'), ('08', '*')]),
    ('10', '10-simulation.html', 'Simulation', 'sm', [('09', '*')]),
    ('11', '11-refactor.html', 'Refactor', 'pr', [('07', '*')]),
    ('12', '12-theory.html', 'Theory and design notes', 'th', [
        ('05', 'ad-graphs-and-orders'), ('05', 'ad-from-a-timed-plan-to-an-adg'), ('05', 'ad-executing-an-adg'),
        ('05', 'ad-beyond-the-basic-adg'), ('05', 'ad-check-your-understanding'), ('05', 'ad-references'),
        ('05', 'bg-faq-design-questions'), ('04', 'mp-solver-inputs-and-outputs'),
        ('07', 'pr-evaluating-the-event-graph-strategy')]),
]

# old header comments with notes specific to that file (sources, colour roles), kept in the receiving file
KEEP_OLD_HEADER = {'06', '09'}

HEADER = '''<!--
  {num} — source of truth for the "{title}" tab. Edit this file; the site build (site/) renders it.
  Plan and rules for the rework: docs_plan/PLAN.md. Build check: see PLAN.md section 10.

  Conventions (shared by all twelve tabs)
  - <h2 data-num> / <h3 data-num> / <h4 data-num>: numbered at build time ("<h2>.<k>", "<h2>.<k>.<j>").
    No number in the text.
  - Every heading and figure has a stable id. Ids keep the prefix of the tab they were first written in
    ("bg-", "ad-", "ly-", "nm-", ...), so links survive moves between tabs. New ids in this tab use "{prefix}-".
  - <a class="ref" href="#id">section 7</a> / <a class="ref" href="#…-fig-…">Figure 3</a>: the build
    replaces the number with the current one; a reference into another tab also names that tab.
  - <figure id="…-fig-NAME"><img src="figures/NAME.svg" alt="…"><figcaption>…</figcaption></figure>:
    numbered at build time; NAME is the SVG from scripts/diagrams.
  - <span class="math">TeX</span>, <div class="math">TeX</div>: rendered to MathML at build time.
  - Links to another tab: <a href="#doc-KEY">Tab name</a> (keys in site/src/data/docs.ts). Keyword links
    (glossary.yaml) and code highlighting are added at build time.
  - The tab opens with <blockquote class="scope"> (PLAN.md section 6). Detail that is correct but not needed
    by every reader goes in <details class="deep-dive"><summary>Deep dive: …</summary> … </details>.
-->
'''

PLACEHOLDER = '''<h1>{num} — {title}</h1>
<p><em>Placeholder intro for the {title} tab: stage 2 writes the one or two sentences that say what this tab explains and for whom.</em></p>
<blockquote class="scope">
  <p><strong>You will learn:</strong> to be written in stage 2.</p>
  <p><strong>Read first:</strong> to be written in stage 2. <strong>Not covered here:</strong> to be written in stage 2.</p>
  <p><strong>Checked against:</strong> not yet; the sections below were checked against <code>main</code> at <code>a468657f</code> (2026-11-05) or earlier.</p>
</blockquote>
'''

H2 = re.compile(r'^<h2\b[^>]*\bid="([^"]+)"', re.M)


def split(text: str):
    """(header comment, h1 line, preamble, [(id, section text)])"""
    m = re.match(r'\s*(<!--.*?-->\n)', text, re.S)
    header = m.group(1) if m else ''
    rest = text[m.end():] if m else text
    h1 = re.search(r'^<h1>.*?</h1>\n', rest, re.M | re.S)
    if not h1:
        raise SystemExit('no <h1>')
    pre_h1 = rest[:h1.start()]
    if pre_h1.strip():
        raise SystemExit(f'material between header comment and <h1>: {pre_h1[:80]!r}')
    body = rest[h1.end():]
    starts = [m.start() for m in H2.finditer(body)]
    preamble = body[:starts[0]] if starts else body
    secs = []
    for k, a in enumerate(starts):
        b = starts[k + 1] if k + 1 < len(starts) else len(body)
        sid = H2.match(body, a).group(1)
        secs.append((sid, body[a:b]))
    if len(starts) != len(re.findall(r'<h2\b', body)):
        raise SystemExit('an <h2> does not start a line')
    return header, h1.group(0), preamble, secs


def strip_comments(s: str) -> str:
    return re.sub(r'<!--.*?-->', ' ', s, flags=re.S)


def ids(s: str) -> list[str]:
    return re.findall(r'\bid="([^"]+)"', strip_comments(s))


def words(s: str) -> int:
    s = strip_comments(s)
    s = re.sub(r'<h1>.*?</h1>', ' ', s, flags=re.S)
    s = re.sub(r'<[^>]+>', ' ', s)
    return len(s.split())


def main(write: bool):
    old = {k: (CONTENT / f).read_text(encoding='utf-8') for k, f in OLD.items()}
    parsed = {k: split(t) for k, t in old.items()}
    pool = {k: dict(p[3]) for k, p in parsed.items()}
    order = {k: [sid for sid, _ in p[3]] for k, p in parsed.items()}
    # resolve '*' after the explicit picks, so "old 03 minus X" works
    explicit = {(o, s) for _, _, _, _, picks in NEW for o, s in picks if s != '*'}
    plan: dict[str, list[tuple[str, str]]] = {}
    for num, _, _, _, picks in NEW:
        out = []
        for o, s in picks:
            if s == '*':
                out += [(o, sid) for sid in order[o] if (o, sid) not in explicit]
            else:
                if s not in pool[o]:
                    raise SystemExit(f'{s} is not an <h2> id of old {OLD[o]}')
                out.append((o, s))
        plan[num] = out
    used = Counter((o, s) for v in plan.values() for o, s in v)
    dup = [x for x, c in used.items() if c > 1]
    missing = [(o, s) for o in order for s in order[o] if (o, s) not in used]
    if dup or missing:
        raise SystemExit(f'duplicate {dup} / unplaced {missing}')
    # preamble goes to the new file that receives most sections of that old file
    pre_target = {}
    for o in OLD:
        c = Counter(num for num, v in plan.items() for oo, _ in v if oo == o)
        pre_target[o] = c.most_common(1)[0][0]

    files: dict[str, str] = {}
    placeholder_words = 0
    for num, fname, title, prefix, _ in NEW:
        text = HEADER.format(num=num, title=title, prefix=prefix)
        for o in OLD:
            if pre_target[o] == num and o in KEEP_OLD_HEADER and parsed[o][0]:
                text += parsed[o][0].replace('<!--', f'<!-- Notes from the header of the old {OLD[o]}:', 1)
        ph = PLACEHOLDER.format(num=num, title=title)
        placeholder_words += words(ph)
        text += ph
        for o in OLD:
            if pre_target[o] == num and parsed[o][2].strip():
                text += parsed[o][2]
        for o, s in plan[num]:
            sec = pool[o][s]
            text += sec if sec.endswith('\n') else sec + '\n'
        files[fname] = text

    print('Placement:')
    for num, fname, title, prefix, _ in NEW:
        pre = [OLD[o] for o in OLD if pre_target[o] == num and parsed[o][2].strip()]
        print(f'  {fname:26} {len(plan[num]):2} sections' + (f'  + preamble of {", ".join(pre)}' if pre else ''))
        for o, s in plan[num]:
            print(f'      from {o}: {s}')

    old_ids = Counter(i for t in old.values() for i in ids(t))
    new_ids = Counter(i for t in files.values() for i in ids(t))
    old_words = sum(words(t) for t in old.values())
    new_words = sum(words(t) for t in files.values())
    print(f'\nids: {sum(old_ids.values())} before, {sum(new_ids.values())} after, '
          f'identical multiset: {old_ids == new_ids}')
    print(f'words (comments and <h1> excluded): {old_words} before, {new_words} after, of which {placeholder_words} '
          f'in the new intro / scope placeholders -> moved content {new_words - placeholder_words}, '
          f'match: {new_words - placeholder_words == old_words}')
    ok = old_ids == new_ids and new_words - placeholder_words == old_words
    if not ok:
        raise SystemExit('CHECK FAILED: nothing written')
    if write:
        for fname, text in files.items():
            (CONTENT / fname).write_text(text, encoding='utf-8')
        for f in OLD.values():
            if f not in files:
                (CONTENT / f).unlink()
        print(f'wrote {len(files)} files, deleted {len([f for f in OLD.values() if f not in files])} old ones')


if __name__ == '__main__':
    main('--write' in sys.argv[1:])
