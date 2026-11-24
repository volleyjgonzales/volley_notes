#!/usr/bin/env python3
"""Stage 1: rewrite <a href="#doc-OLDKEY">Old tab name</a> links (background, proposal, verification) to the
tab that now holds the content they point at. Only the href and the link text (the tab name) change.
Background links are resolved per occurrence (by line), the others go to one tab each."""
import re, pathlib
C = pathlib.Path(__file__).resolve().parents[2] / 'site/src/content'
TAB = {'overview': 'Overview', 'garage-model': 'Garage model', 'plan-call': 'Plan call and data',
       'refactor': 'Refactor', 'build-test-debug': 'Build, test and debug'}
FIXED = {'proposal': 'refactor', 'verification': 'build-test-debug'}
# (file, line) -> tab for #doc-background, chosen by the section ids the sentence goes on to cite
BACKGROUND = {('11-refactor.html', 27): 'plan-call', ('11-refactor.html', 144): 'overview',
              ('11-refactor.html', 463): 'overview', ('11-refactor.html', 1775): 'garage-model',
              ('11-refactor.html', 2208): 'garage-model', ('11-refactor.html', 2908): 'garage-model',
              ('12-theory.html', 283): 'garage-model'}
n = 0
for f in sorted(C.glob('*.html')):
    s = f.read_text()
    def repl(m):
        global n
        line = s.count('\n', 0, m.start()) + 1
        key = FIXED.get(m.group(1)) or BACKGROUND[(f.name, line)]
        n += 1
        return f'<a href="#doc-{key}">{TAB[key]}</a>'
    t = re.sub(r'<a href="#doc-(background|proposal|verification)">[^<]*</a>', repl, s)
    if t != s:
        f.write_text(t)
print(n, 'links rewritten')
