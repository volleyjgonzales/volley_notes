// Copy the exercise pages (../exercises) into public/exercises so the site serves them beside index.html
// (dist/exercises/event_dag/index.html). The pages have no build step; they are copied as they are, without
// their README.md and the Node check script (check.js), which are not part of a page.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(here, '../../exercises');
const dst = path.resolve(here, '../public/exercises');
const skip = new Set(['README.md', 'check.js']);
fs.rmSync(dst, { recursive: true, force: true });
let n = 0;
fs.cpSync(src, dst, {
  recursive: true,
  filter: (from) => {
    const keep = !skip.has(path.basename(from));
    if (keep && fs.statSync(from).isFile()) n++;
    return keep;
  },
});
console.log(`sync-exercises: ${n} files -> public/exercises`);
