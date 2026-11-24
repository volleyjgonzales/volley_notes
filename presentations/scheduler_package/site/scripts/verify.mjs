// Check the study sources without touching dist/: renders every tab with the real pipeline (src/lib/render.ts)
// in this process, collects every problem and prints them grouped by file. Safe to run while other people edit
// other tabs: it only reads the sources, writes nothing in the repository, and does not run the figure sync.
//
//   npm run verify                       # all tabs; exit 1 on any problem
//   npm run verify -- task-planning      # one tab (key or file name, e.g. 05 or 05-task-planning.html):
//                                        # every tab is still rendered, so links into other tabs are checked,
//                                        # but only this tab's problems decide the exit code
//   npm run verify -- --full [keys...]   # also run the Astro build into a temporary directory outside the
//                                        # repository and check the built page (removed afterwards)
//
// Exit code: 0 = clean (for the selected tabs), 1 = problems, 2 = the check itself failed.
import { registerHooks } from 'node:module';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(SITE); // render.ts resolves everything from the working directory

// render.ts imports '../data/docs' without an extension; Node strips the TypeScript types itself
registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx);
    } catch (err) {
      if (spec.startsWith('.') && !/\.[cm]?[jt]s$/.test(spec)) return next(`${spec}.ts`, ctx);
      throw err;
    }
  },
});

const args = process.argv.slice(2);
const full = args.includes('--full');
const wanted = args.filter((a) => !a.startsWith('--'));

const { DOCS } = await import(pathToFileURL(path.join(SITE, 'src/data/docs.ts')).href);
const pick = (a) =>
  DOCS.find((d) => d.key === a || d.num === a || d.num === a.padStart(2, '0') || path.basename(d.file) === path.basename(a));
const selected = [];
for (const a of wanted) {
  const d = pick(a);
  if (!d) {
    console.error(`verify: unknown tab "${a}". Keys: ${DOCS.map((x) => x.key).join(', ')}`);
    process.exit(2);
  }
  selected.push(d);
}

const t0 = Date.now();
const render = await import(pathToFileURL(path.join(SITE, 'src/lib/render.ts')).href);
try {
  await render.renderAll({ throwOnIssues: false });
} catch (err) {
  console.error('verify: the render pipeline crashed (not a content problem you can see per file):');
  console.error(err && err.stack ? err.stack : err);
  process.exit(2);
}
const issues = render.renderIssues();
console.log(`verify: rendered ${DOCS.length} tabs in ${((Date.now() - t0) / 1000).toFixed(1)} s`);

const tabFiles = new Set(DOCS.map((d) => d.file));
const print = (list) => console.log(render.formatIssues(list).replace(/^(src\/content\/)/gm, ''));

let failing = [];
if (selected.length) {
  const own = issues.filter((i) => selected.some((d) => d.file === i.file));
  const shared = issues.filter((i) => !tabFiles.has(i.file));
  const others = issues.filter((i) => tabFiles.has(i.file) && !own.includes(i));
  for (const d of selected) {
    const n = own.filter((i) => i.file === d.file).length;
    console.log(`\n== ${path.basename(d.file)} [${d.key}]: ${n ? `${n} problem${n === 1 ? '' : 's'}` : 'no problems'}`);
  }
  if (own.length) print(own);
  if (shared.length) {
    console.log(`\n== shared data files: ${shared.length} problem(s). Fix those that concern your tab (an id you removed or renamed).`);
    print(shared);
  }
  if (others.length) {
    const counts = new Map();
    for (const i of others) counts.set(i.file, (counts.get(i.file) ?? 0) + 1);
    console.log(`\n== other tabs (not yours, ignore): ${[...counts].map(([f, n]) => `${path.basename(f)} ${n}`).join(', ')}`);
  }
  failing = own;
} else if (issues.length) {
  console.log('');
  print(issues);
  failing = issues;
}

let fullOk = true;
if (full) {
  // the Astro build into a fresh directory outside the repository; prebuild (the figure sync) is not run
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'scheduler-study-verify-'));
  try {
    console.log(`\nverify --full: astro build --outDir ${out}`);
    const astro = path.join(SITE, 'node_modules', '.bin', 'astro');
    const r = spawnSync(astro, ['build', '--outDir', out], {
      cwd: SITE,
      env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' },
      encoding: 'utf8',
    });
    if (r.status !== 0) {
      fullOk = false;
      console.log((r.stdout || '') + (r.stderr || ''));
      console.log('verify --full: the Astro build failed');
    } else {
      const c = spawnSync(process.execPath, [path.join(SITE, 'scripts', 'check-dist.mjs'), path.join(out, 'index.html')], {
        encoding: 'utf8',
      });
      process.stdout.write(c.stdout + c.stderr);
      if (c.status !== 0) fullOk = false;
    }
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
}

const scope = selected.length ? selected.map((d) => d.key).join(', ') : 'all tabs';
if (failing.length || !fullOk) {
  console.log(`\nverify: FAIL (${scope}: ${failing.length} problem${failing.length === 1 ? '' : 's'}${fullOk ? '' : ', full build failed'})`);
  process.exit(1);
}
console.log(`\nverify: OK (${scope})${issues.length ? `; ${issues.length} problem(s) elsewhere, see above` : ''}`);
