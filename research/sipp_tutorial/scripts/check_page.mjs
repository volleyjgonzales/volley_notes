// Loads the built page (index.html) in headless Chrome and reports what went wrong: JavaScript errors and console
// errors with the <script data-src> file they came from, and every figure with its number, its name and whether it
// drew. Writes a PNG of each figure. No npm dependencies: it drives Chrome through the DevTools protocol with
// Node's own WebSocket and fetch.
//
//   node research/sipp_tutorial/scripts/check_page.mjs [options]
//     --only a,b        only these figures (by name)
//     --width N         page width in CSS pixels (default 1100; use 420 for the narrow check)
//     --dark            prefers-color-scheme: dark
//     --scale N         device pixel ratio of the screenshots (default 1)
//     --out DIR         where the PNGs go (default: a new folder under the system temp directory)
//     --eval 'js'       run this in the page before the screenshots (it may return a promise)
//     --full            also a screenshot of the whole page
//     --page FILE       another HTML file (default ../index.html)
//     --chrome PATH     the browser (default /usr/bin/google-chrome)
// Exits with 1 if a script failed, the console has an error, or a figure failed, is unknown or is empty.
// MathJax is blocked: it needs the network and nothing here waits for it.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { createServer } from 'node:net';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
function opt(name, def) { const i = args.indexOf('--' + name); return i < 0 ? def : args[i + 1]; }
function flag(name) { return args.includes('--' + name); }
if (flag('help')) { console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport')[0]); process.exit(0); }
const width = parseInt(opt('width', '1100'), 10);
const scale = parseFloat(opt('scale', '1'));
const dark = flag('dark');
const only = opt('only', '') ? opt('only', '').split(',').map((s) => s.trim()).filter(Boolean) : null;
const evalJs = opt('eval', null);
const pagePath = resolve(opt('page', join(HERE, '..', 'index.html')));
const chromePath = opt('chrome', '/usr/bin/google-chrome');
const out = resolve(opt('out', mkdtempSync(join(tmpdir(), 'sipp-check-'))));
if (!existsSync(pagePath)) { console.error('no page at ' + pagePath + '; run build_sipp_html.py first'); process.exit(2); }
mkdirSync(out, { recursive: true });

// Which <script data-src> holds each line of the page, so an error can name its file.
const html = readFileSync(pagePath, 'utf8');
const scriptLines = [];
{
  const re = /<script data-src="([^"]+)">/g;
  let m;
  while ((m = re.exec(html))) {
    const startLine = html.slice(0, m.index).split('\n').length - 1;
    const end = html.indexOf('</script>', m.index);
    const endLine = html.slice(0, end).split('\n').length - 1;
    scriptLines.push({ src: m[1], startLine, endLine });
  }
}
function whereIs(line) {
  if (line === undefined || line === null) return '?';
  const s = scriptLines.find((x) => line >= x.startLine && line <= x.endLine);
  return s ? s.src + ':' + (line - s.startLine) : 'index.html:' + (line + 1);
}

function freePort() {
  return new Promise((res, rej) => {
    const srv = createServer();
    srv.listen(0, '127.0.0.1', () => { const p = srv.address().port; srv.close(() => res(p)); });
    srv.on('error', rej);
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const profile = mkdtempSync(join(tmpdir(), 'sipp-chrome-'));
let chrome = null, ws = null;
function cleanup() {
  try { if (ws) ws.close(); } catch { /* already closed */ }
  try { if (chrome && chrome.exitCode === null) chrome.kill('SIGKILL'); } catch { /* already gone */ }
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* the browser may still hold a file */ }
}
process.on('exit', cleanup);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { cleanup(); process.exit(130); });

async function main() {
  const port = await freePort();
  chrome = spawn(chromePath, [
    '--headless=new', '--remote-debugging-port=' + port, '--remote-debugging-address=127.0.0.1',
    '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    '--disable-gpu', '--hide-scrollbars', '--mute-audio', '--allow-file-access-from-files',
    '--window-size=' + width + ',900', 'about:blank'
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  let chromeErr = '';
  chrome.stderr.on('data', (d) => { chromeErr += d; });

  let target = null;
  for (let i = 0; i < 100 && !target; i++) {
    await sleep(100);
    try {
      const list = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
      target = list.find((t) => t.type === 'page');
    } catch { /* not up yet */ }
  }
  if (!target) throw new Error('Chrome did not start on port ' + port + '\n' + chromeErr.slice(-2000));

  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('cannot connect to Chrome')); });
  let nextId = 1;
  const pending = new Map(), handlers = {};
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id); pending.delete(msg.id);
      if (msg.error) p.rej(new Error(msg.error.message)); else p.res(msg.result);
    } else if (msg.method && handlers[msg.method]) handlers[msg.method].forEach((f) => f(msg.params));
  };
  const send = (method, params = {}) => new Promise((res, rej) => {
    const id = nextId++;
    pending.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const on = (method, f) => { (handlers[method] = handlers[method] || []).push(f); };
  async function evaluate(expr) {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
    return r.result.value;
  }

  const problems = [];
  on('Runtime.exceptionThrown', (p) => {
    const d = p.exceptionDetails;
    const text = (d.exception && d.exception.description) || d.text;
    problems.push({ kind: 'exception', where: whereIs(d.lineNumber), text: text.split('\n').slice(0, 3).join(' | ') });
  });
  on('Runtime.consoleAPICalled', (p) => {
    if (p.type !== 'error' && p.type !== 'assert') return;
    const f = p.stackTrace && p.stackTrace.callFrames[0];
    const text = p.args.map((a) => a.value !== undefined ? String(a.value) : (a.description || a.type)).join(' ');
    problems.push({ kind: 'console.error', where: f ? whereIs(f.lineNumber) : '?', text });
  });
  on('Log.entryAdded', (p) => {
    const e = p.entry;
    if (e.level !== 'error') return;
    if (/mathjax/i.test(e.url || '') || /mathjax/i.test(e.text)) return;   // blocked on purpose
    problems.push({ kind: 'log', where: e.url ? e.url.replace(/^.*\//, '') + (e.lineNumber !== undefined ? ':' + e.lineNumber : '') : e.source, text: e.text });
  });

  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');
  await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['*mathjax*', '*cdn.jsdelivr.net*'] });
  await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: scale, mobile: width < 600 });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }] });
  const loaded = new Promise((res) => on('Page.loadEventFired', res));
  await send('Page.navigate', { url: pathToFileURL(pagePath).href });
  await Promise.race([loaded, sleep(15000)]);
  await sleep(300);
  // the sticky top bar and section list would sit over the clipped screenshots
  await evaluate(`(() => { const s = document.createElement('style');
    s.textContent = '.topbar, #toc { position: static !important; } html { scroll-behavior: auto !important; }';
    document.head.appendChild(s); })()`);
  if (evalJs) {
    try { await evaluate(evalJs); } catch (err) { problems.push({ kind: 'eval', where: '--eval', text: err.message }); }
    await sleep(300);
  }

  const figs = await evaluate(`(() => Array.from(document.querySelectorAll('figure.widget, figure.static-fig')).map((f) => {
    const name = f.dataset.widget || f.id.replace(/^fig-/, '');
    const txt = f.textContent.trim();
    let status = 'ok', note = '';
    if (/^This figure failed to draw/.test(txt)) { status = 'failed'; note = txt.slice(0, 200); }
    else if (/^Unknown figure/.test(txt)) { status = 'unknown'; note = txt; }
    else {
      const art = f.querySelectorAll('svg.sv, svg[role="img"], canvas, img, pre, table');
      const r = f.getBoundingClientRect();
      if (!art.length && txt.length < 40) { status = 'empty'; note = 'no drawing'; }
      else if (r.height < 60) { status = 'empty'; note = 'height ' + Math.round(r.height) + 'px'; }
      else {
        const flat = Array.from(f.querySelectorAll('svg[role="img"]')).filter((s) => { const b = s.getBoundingClientRect(); return b.width < 10 || b.height < 10; });
        if (flat.length) { status = 'empty'; note = flat.length + ' drawing(s) with no size'; }
      }
    }
    return { name, no: f.dataset.figNo || '?', status, note, kind: f.classList.contains('widget') ? 'widget' : 'picture' };
  }))()`);

  const shown = only ? figs.filter((f) => only.includes(f.name)) : figs;
  if (only) only.filter((n) => !figs.some((f) => f.name === n)).forEach((n) => problems.push({ kind: 'only', where: '--only', text: 'no figure named ' + n }));
  for (const f of shown) {
    const box = await evaluate(`(() => { const e = document.getElementById('fig-${f.name}'); e.scrollIntoView({block: 'start'});
      const r = e.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; })()`);
    await sleep(60);
    const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true,
      clip: { x: Math.max(0, box.x - 4), y: Math.max(0, box.y - 4), width: box.w + 8, height: box.h + 8, scale: 1 } });
    f.file = join(out, String(f.no).padStart(2, '0') + '-' + f.name + (dark ? '-dark' : '') + '-' + width + '.png');
    writeFileSync(f.file, Buffer.from(shot.data, 'base64'));
  }
  let fullFile = null;
  if (flag('full')) {
    const m = await send('Page.getLayoutMetrics');
    const size = m.cssContentSize || m.contentSize;
    const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true,
      clip: { x: 0, y: 0, width: size.width, height: size.height, scale: 1 } });
    fullFile = join(out, 'page' + (dark ? '-dark' : '') + '-' + width + '.png');
    writeFileSync(fullFile, Buffer.from(shot.data, 'base64'));
  }
  try { await send('Browser.close'); } catch { /* closing anyway */ }

  // ---- report
  console.log('page    ' + pagePath + '  (width ' + width + (dark ? ', dark' : '') + ')');
  if (problems.length) {
    console.log('\nerrors (' + problems.length + ')');
    problems.forEach((p) => console.log('  ' + p.kind.padEnd(13) + ' ' + p.where.padEnd(26) + ' ' + p.text));
  } else console.log('errors  none');
  console.log('\nfigures (' + shown.length + (only ? ' of ' + figs.length : '') + ')');
  shown.forEach((f) => console.log('  ' + String(f.no).padStart(2) + '  ' + f.name.padEnd(28) + ' ' + f.status.padEnd(8) + (f.note ? ' ' + f.note : '')));
  const bad = shown.filter((f) => f.status !== 'ok');
  console.log('\nscreenshots in ' + out + (fullFile ? '\nwhole page   ' + fullFile : ''));
  const failed = problems.length > 0 || bad.length > 0;
  console.log(failed ? 'FAILED: ' + problems.length + ' error(s), ' + bad.length + ' figure(s) not drawn' : 'OK: no errors, every figure drew');
  return failed ? 1 : 0;
}

// Kill the browser, wait until it has exited (its helpers write into the profile until then), then remove the
// profile directory.
async function shutdown() {
  try { if (ws) ws.close(); } catch { /* already closed */ }
  if (chrome && chrome.exitCode === null && chrome.signalCode === null) {
    const gone = new Promise((r) => chrome.once('exit', r));
    try { chrome.kill('SIGKILL'); } catch { /* already gone */ }
    await Promise.race([gone, sleep(3000)]);
  }
  for (let i = 0; i < 10; i++) {
    try { rmSync(profile, { recursive: true, force: true }); break; } catch { await sleep(200); }
  }
}
main().then(async (code) => { await shutdown(); process.exit(code); },
  async (err) => { console.error('check_page: ' + (err.stack || err)); await shutdown(); process.exit(2); });
