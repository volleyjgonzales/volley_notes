// Reads the rendered deck back from headless Chrome, for pptx.py.
//
//   node extract.mjs   (after node build.mjs; npm run pptx runs all three steps)
//
// For each slide (1920 x 1080), it records every element with a fill or border (box, gradient, radius, borders), every
// block of text with the browser's own line breaks and the font, size, weight, colour, line height and letter spacing
// of each run, and a 4x crop of every icon. No pseudo-elements or masks in src/slides.css: only real elements are
// seen. Speaker notes stay in the HTML deck; the Google Slides copy has none.
//
// Writes dist/pptx/items.json and dist/pptx/icons/*.png.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, 'dist/pptx');

// ---------------------------------------------------------------- read the rendered slides
const EXTRACT = String.raw`(() => {
  const sec = Reveal.getCurrentSlide();
  const S = sec.getBoundingClientRect();
  const k = 1920 / S.width;
  const R = (r) => ({ x: (r.left - S.left) * k, y: (r.top - S.top) * k, w: r.width * k, h: r.height * k });
  const out = [];
  let order = 0;
  // stacking path, outermost first: a child of a z-index:3 bar paints above a z-index:2 overlay whatever its own z
  const zOf = (el) => { const p = []; for (let e = el; e && e !== sec; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.zIndex !== 'auto' && cs.position !== 'static') p.unshift(+cs.zIndex); } return p; };
  const firstColor = (img) => { const m = /rgba?\([^)]*\)|#[0-9a-f]{3,8}/i.exec(img); return m ? m[0] : null; };
  const isInline = (el) => getComputedStyle(el).display === 'inline';
  const blockOf = (node) => { let e = node.parentElement; while (e && isInline(e)) e = e.parentElement; return e; };

  // boxes
  for (const el of sec.querySelectorAll('*')) {
    if (el.closest('aside') || el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = R(el.getBoundingClientRect());
    if (r.w < 0.5 || r.h < 0.5) continue;
    if (el.tagName.toLowerCase() === 'svg') { out.push({ kind: 'icon', ...r, color: cs.color, z: zOf(el), order: order++ }); continue; }
    if (el.classList.contains('frame')) continue; // the page glow: the slide background stays white
    let fill = cs.backgroundColor;
    if (/rgba\(0, 0, 0, 0\)|transparent/.test(fill)) fill = null;
    if (!fill && cs.backgroundImage !== 'none') fill = firstColor(cs.backgroundImage);
    const sides = ['Top', 'Right', 'Bottom', 'Left'].map((s) => ({
      s, w: parseFloat(cs['border' + s + 'Width']) * k, style: cs['border' + s + 'Style'], color: cs['border' + s + 'Color'],
    })).map((b) => (b.style === 'none' || b.w === 0 || /rgba\([^)]*,\s*0\)/.test(b.color) ? null : b));
    const all = sides.every((b) => b) && sides.every((b) => b.color === sides[0].color && b.style === sides[0].style);
    const rad = parseFloat(cs.borderTopLeftRadius) * k;
    if (fill || all) {
      out.push({ kind: 'box', ...r, fill, gradient: cs.backgroundImage !== 'none' ? cs.backgroundImage : null, border: all ? sides[0] : null, radius: rad, z: zOf(el), order: order++ });
    }
    if (!all) for (const b of sides) {
      if (!b) continue;
      const t = b.w;
      const line = b.s === 'Top' ? { x: r.x, y: r.y, w: r.w, h: t } : b.s === 'Bottom' ? { x: r.x, y: r.y + r.h - t, w: r.w, h: t }
        : b.s === 'Left' ? { x: r.x, y: r.y, w: t, h: r.h } : { x: r.x + r.w - t, y: r.y, w: t, h: r.h };
      out.push({ kind: 'box', ...line, fill: b.color, border: null, radius: 0, z: zOf(el), order: order++ });
    }
  }

  // text: one text box per block, with the browser's line breaks
  const walker = document.createTreeWalker(sec, NodeFilter.SHOW_TEXT);
  const blocks = new Map();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.nodeValue.trim() || n.parentElement.closest('aside, svg')) continue;
    const b = blockOf(n);
    if (!blocks.has(b)) blocks.set(b, []);
    blocks.get(b).push(n);
  }
  for (const [b, nodes] of blocks) {
    const bcs = getComputedStyle(b);
    let lastTop = null, rect = null;
    const runs = [];
    for (const n of nodes) {
      const cs = getComputedStyle(n.parentElement);
      const fs = parseFloat(cs.fontSize);
      const upper = cs.textTransform === 'uppercase';
      const style = { font: cs.fontFamily.split(',')[0].replace(/["']/g, '').trim(), weight: +cs.fontWeight, size: fs * k,
        color: cs.color, italic: cs.fontStyle === 'italic', lh: (parseFloat(cs.lineHeight) || fs * 1.2) * k,
        tracking: (parseFloat(cs.letterSpacing) || 0) * k };
      const text = n.nodeValue.replace(/\s+/g, ' ');
      // split into words and spaces; a word whose top moved down starts a new line
      const parts = text.match(/\S+|\s+/g) || [];
      let off = 0, cur = '';
      const range = document.createRange();
      for (const p of parts) {
        const start = n.nodeValue.indexOf(p.trim() || p, off);
        if (/\S/.test(p)) {
          range.setStart(n, start); range.setEnd(n, start + p.length);
          const rs = range.getClientRects();
          if (rs.length) {
            const rr = R(rs[0]);
            rect = rect ? { x0: Math.min(rect.x0, rr.x), y0: Math.min(rect.y0, rr.y), x1: Math.max(rect.x1, rr.x + rr.w), y1: Math.max(rect.y1, rr.y + rr.h) }
              : { x0: rr.x, y0: rr.y, x1: rr.x + rr.w, y1: rr.y + rr.h };
            if (lastTop !== null && rr.y - lastTop > fs * k * 0.6) { cur = cur.replace(/ $/, ''); runs.push({ text: cur, ...style }); cur = ''; runs.push({ text: '\n', ...style }); }
            lastTop = rr.y;
          }
          off = start + p.length;
        } else { off += 0; }
        cur += upper ? p.toUpperCase() : p;
      }
      if (cur) runs.push({ text: cur, ...style });
    }
    if (!rect) continue;
    // trim leading/trailing spaces of the whole block
    if (runs.length) { runs[0].text = runs[0].text.replace(/^ +/, ''); runs[runs.length - 1].text = runs[runs.length - 1].text.replace(/ +$/, ''); }
    const align = bcs.textAlign === 'center' || bcs.justifyContent === 'center' ? 'CENTER' : bcs.textAlign === 'right' || bcs.textAlign === 'end' ? 'END' : 'START';
    out.push({ kind: 'text', x: rect.x0, y: rect.y0, w: rect.x1 - rect.x0, h: rect.y1 - rect.y0, runs: runs.filter((r) => r.text), align, z: zOf(b), order: order++ });
  }
  return { items: out };
})()`;

async function readSlides() {
  const chrome = process.env.CHROME ?? 'google-chrome';
  const proc = spawn(chrome, ['--headless=new', '--disable-gpu', '--remote-debugging-port=0', 'about:blank']);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const wsUrl = await new Promise((resolve, reject) => {
    let err = '';
    proc.stderr.on('data', (d) => { err += d; const m = /DevTools listening on (ws:\/\/\S+)/.exec(d.toString()); if (m) resolve(m[1]); });
    proc.on('exit', (code) => reject(new Error(`chrome exited (${code}): ${err.slice(-500)}`)));
  });
  const ws = new WebSocket(wsUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const n = ++id;
    pending.set(n, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
    ws.send(JSON.stringify({ id: n, method, params, sessionId }));
  });
  try {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const s = (m, p) => send(m, p, sessionId);
    await s('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
    await s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await s('Page.navigate', { url: `file://${path.join(here, 'dist/index.html')}` });
    await sleep(1500);
    const ev = async (expression) => (await s('Runtime.evaluate', { expression, returnByValue: true })).result.value;
    const total = await ev('Reveal.getTotalSlides()');
    const slides = [];
    const iconDir = path.join(OUT, 'icons');
    fs.rmSync(iconDir, { recursive: true, force: true });
    fs.mkdirSync(iconDir, { recursive: true });
    for (let i = 0; i < total; i++) {
      await ev(`Reveal.slide(${i})`);
      await sleep(500);
      const sl = await ev(EXTRACT);
      // icons: a 4x crop of the rendered page, background included (it is the shape drawn under the icon anyway)
      let n = 0;
      for (const it of sl.items.filter((x) => x.kind === 'icon')) {
        const pad = 1;
        const shot = await s('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false,
          clip: { x: it.x - pad, y: it.y - pad, width: it.w + 2 * pad, height: it.h + 2 * pad, scale: 4 } });
        it.png = `icons/s${i + 1}_${++n}.png`;
        it.x -= pad; it.y -= pad; it.w += 2 * pad; it.h += 2 * pad;
        fs.writeFileSync(path.join(OUT, it.png), Buffer.from(shot.data, 'base64'));
      }
      slides.push(sl);
    }
    return slides;
  } finally { ws.close(); proc.kill(); }
}


fs.mkdirSync(OUT, { recursive: true });
const slides = await readSlides();
fs.writeFileSync(path.join(OUT, 'items.json'), JSON.stringify(slides, null, 1));
const icons = slides.reduce((n, s) => n + s.items.filter((x) => x.kind === 'icon').length, 0);
console.log(`extract: ${slides.length} slides, ${slides.reduce((n, s) => n + s.items.length, 0)} items, ${icons} icons`);
