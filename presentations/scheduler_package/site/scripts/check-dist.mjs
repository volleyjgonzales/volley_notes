// Sanity check of a built page (default dist/index.html): one tab panel and one tab per entry of
// src/data/docs.ts, the five group labels in the tab bar, every element id unique, every in-page #link
// resolvable (or an old tab key with an alias). Run after a build: node scripts/check-dist.mjs [path/to/index.html]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.resolve(process.argv[2] ?? path.join(SITE, 'dist', 'index.html'));
const html = fs.readFileSync(file, 'utf8');
const docsTs = fs.readFileSync(path.join(SITE, 'src/data/docs.ts'), 'utf8');
const keys = [...docsTs.matchAll(/^\s+key: '([^']+)'/gm)].map((m) => m[1]);
const groups = JSON.parse(/GROUPS = (\[[^\]]+\])/.exec(docsTs)[1].replace(/'/g, '"'));
const aliases = Object.keys(JSON.parse(/<script type="application\/json" id="doc-aliases">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '{}'));

const problems = [];
// ids outside inlined SVG figures and the hidden type definitions (those carry their own ids)
const body = html
  .replace(/<svg[\s\S]*?<\/svg>/g, '')
  .replace(/<div id="decls"[\s\S]*?<\/div>\s*<dialog/, '<dialog');
const ids = [...body.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
const seen = new Map();
for (const id of ids) seen.set(id, (seen.get(id) ?? 0) + 1);
const dups = [...seen].filter(([, n]) => n > 1).map(([id, n]) => `${id} x${n}`);
if (dups.length) problems.push(`duplicate ids: ${dups.slice(0, 20).join(', ')}${dups.length > 20 ? ' ...' : ''}`);

const panels = [...html.matchAll(/<article class="doc" id="doc-([^"]+)"[^>]*role="tabpanel"/g)].map((m) => m[1]);
if (panels.join() !== keys.join()) problems.push(`tab panels ${panels.join(', ')} do not match docs.ts keys ${keys.join(', ')}`);
const tabs = [...html.matchAll(/<a class="tab" role="tab" id="tab-([^"]+)"/g)].map((m) => m[1]);
if (tabs.join() !== keys.join()) problems.push(`tabs ${tabs.join(', ')} do not match docs.ts keys`);
const labels = [...html.matchAll(/<span class="tab-group-label"[^>]*>([^<]+)<\/span>/g)].map((m) => m[1]);
if (labels.join() !== groups.join()) problems.push(`group labels [${labels.join(', ')}] do not match [${groups.join(', ')}]`);

const idSet = new Set(ids);
const broken = new Set();
for (const m of body.matchAll(/href="#([^"]+)"/g)) {
  const id = decodeURIComponent(m[1]);
  if (idSet.has(id)) continue;
  if (id.startsWith('doc-') && aliases.includes(id.slice(4))) continue;
  broken.add(id);
}
if (broken.size) problems.push(`links to missing ids: ${[...broken].slice(0, 20).join(', ')}`);

console.log(
  `check-dist: ${file}: ${panels.length} tab panels, ${labels.length} group labels, ` +
    `${ids.length} ids, ${problems.length ? problems.length + ' problem(s)' : 'OK'}`,
);
for (const p of problems) console.log(`  - ${p}`);
process.exit(problems.length ? 1 : 0);
