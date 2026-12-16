// Runs last: draws every figure, numbers it and gives it a Full screen button. Taken from the Hito navigation page.
(function () {
  'use strict';
  var K = window.SIPP, W = K.W, H = K.H, clamp = K.clamp;

  // ------------------------------------------------------------------ full screen and zoom
  // Every figure gets a "Full screen" button. In full screen the drawing fills the left of the screen and
  // can be zoomed and moved. Zooming changes the drawing's laid-out size, so an SVG is drawn again at the
  // new size and stays sharp; nothing is turned into pixels.
  var FS = null;
  function zoomable(fig) {
    var kids = Array.prototype.slice.call(fig.children).filter(function (c) { return c.tagName !== 'NOSCRIPT'; });
    var art = kids.filter(function (c) { return c.tagName.toLowerCase() === 'svg'; });
    var flow = null;
    if (!art.length) {
      flow = fig.querySelector(':scope > .flow');
      art = flow ? [flow] : kids.filter(function (c) { return c.tagName === 'A' || c.tagName === 'IMG'; });
    }
    if (!art.length) return;
    var first = kids.indexOf(art[0]), last = kids.indexOf(art[art.length - 1]);
    var titles = H('div', { class: 'fig-titles' }), pre = H('div', { class: 'fig-pre' }),
        canvas = H('div', { class: 'fig-canvas' }), panel = H('div', { class: 'fig-panel' });
    kids.forEach(function (c, i) {
      if (i > last) panel.appendChild(c);
      else if (i >= first) canvas.appendChild(c);
      else if (c.tagName === 'H4' || c.classList.contains('lede')) titles.appendChild(c);
      else pre.appendChild(c);
    });
    // A picture that is a link would be dragged away by the browser when the pointer goes down on it.
    Array.prototype.forEach.call(canvas.querySelectorAll('img, a'), function (el) { el.draggable = false; });
    var stage = H('div', { class: 'fig-stage' }, canvas);
    var z = 1, x = 0, y = 0, W1 = 0, drag = null, quiet = false, fitW = 0, fitH = 0;
    var zl = H('output', { class: 'fig-zoom' }, '100%');
    function tool(label, title, fn) { return H('button', { type: 'button', class: 'btn', title: title, 'aria-label': title, onclick: fn }, label); }
    var toggle = H('button', { type: 'button', class: 'btn fig-fs', onclick: function () { if (FS && FS.fig === fig) leave(); else enter(); } },
      'Full screen');
    var tools = H('div', { class: 'fig-tools' }, [
      H('span', { class: 'fig-hint' }, 'Scroll to zoom, drag to move'),
      tool('−', 'Zoom out', function () { zoomAt(1 / 1.5); }), zl, tool('+', 'Zoom in', function () { zoomAt(1.5); }),
      tool('Fit', 'Fit the figure to the screen', fit)
    ]);
    // Full screen gives the side of the window to the controls only when there are some. A panel that holds
    // only a caption, a legend or a note goes under the picture, which then has the whole width. Where there
    // is a side panel, a button folds it away.
    var side = pre.children.length > 0 || !!panel.querySelector('input, select, button, table, details, .cards');
    if (!pre.children.length && !panel.children.length) fig.classList.add('fig-solo');
    else if (!side) fig.classList.add('fig-slim');
    if (side) {
      var fold = tool('Hide panel', 'Hide or show the panel beside the figure', function () {
        fold.textContent = fig.classList.toggle('fig-nopanel') ? 'Show panel' : 'Hide panel';
      });
      tools.appendChild(fold);
    }
    tools.appendChild(toggle);
    fig.appendChild(H('div', { class: 'fig-head' }, [titles, tools]));
    if (pre.children.length) fig.appendChild(pre);
    fig.appendChild(stage);
    if (panel.children.length) fig.appendChild(panel);

    function apply() {
      if (flow) flow.style.zoom = z; else canvas.style.width = (W1 * z) + 'px';
      var cw = canvas.offsetWidth, ch = canvas.offsetHeight, sw = stage.clientWidth, sh = stage.clientHeight;
      x = clamp(x, Math.min(80 - cw, 0), Math.max(sw - 80, 0));
      y = clamp(y, Math.min(80 - ch, 0), Math.max(sh - 80, 0));
      canvas.style.left = x + 'px';
      canvas.style.top = y + 'px';
      zl.textContent = Math.round(z * 100) + '%';
    }
    function fit() {
      var sw = stage.clientWidth, sh = stage.clientHeight, pad = 20;
      z = 1;
      fitW = sw; fitH = sh;
      if (flow) {
        W1 = Math.min(sw - 2 * pad, 1000);
        flow.style.zoom = 1;
        flow.style.width = W1 + 'px';
      } else {
        canvas.style.width = '1000px';
        var ratio = canvas.offsetHeight / 1000 || 0.5;
        W1 = Math.max(120, Math.min(sw - 2 * pad, (sh - 2 * pad) / ratio));
        canvas.style.width = W1 + 'px';
      }
      x = (sw - canvas.offsetWidth) / 2;
      y = Math.max(pad, (sh - canvas.offsetHeight) / 2);
      apply();
    }
    // zoom by a factor, keeping the point (cx, cy) of the stage where it is
    function zoomAt(f, cx, cy) {
      if (!FS || FS.fig !== fig) return;
      if (cx === undefined) { cx = stage.clientWidth / 2; cy = stage.clientHeight / 2; }
      var nz = clamp(z * f, 1, 12), k = nz / z;
      x = cx - (cx - x) * k;
      y = cy - (cy - y) * k;
      z = nz;
      apply();
    }
    function enter() {
      if (FS) FS.leave();
      FS = { fig: fig, leave: leave, zoomAt: zoomAt, fit: fit, real: false };
      fig.classList.add('fs');
      document.documentElement.classList.add('fs-lock');
      toggle.textContent = 'Exit full screen';
      fit();
      if (fig.requestFullscreen) {
        var p = fig.requestFullscreen();
        if (p && p.catch) p.catch(function () { /* not allowed here: the figure still fills the window */ });
      }
    }
    function leave() {
      if (!FS || FS.fig !== fig) return;
      FS = null;
      fig.classList.remove('fs');
      document.documentElement.classList.remove('fs-lock');
      toggle.textContent = 'Full screen';
      canvas.style.width = canvas.style.left = canvas.style.top = '';
      if (flow) flow.style.zoom = flow.style.width = '';
      if (document.fullscreenElement === fig) document.exitFullscreen();
      fig.scrollIntoView({ block: 'nearest' });
    }
    stage.addEventListener('wheel', function (ev) {
      if (!FS || FS.fig !== fig) return;
      ev.preventDefault();
      var r = stage.getBoundingClientRect(), d = ev.deltaY * (ev.deltaMode === 1 ? 32 : 1);
      zoomAt(Math.exp(-d * (ev.ctrlKey ? 0.01 : 0.0016)), ev.clientX - r.left, ev.clientY - r.top);
    }, { passive: false });
    stage.addEventListener('pointerdown', function (ev) {
      if (!FS || FS.fig !== fig || ev.button !== 0 || ev.target.closest('[data-nopan]')) return;
      drag = { id: ev.pointerId, px: ev.clientX, py: ev.clientY, x: x, y: y, on: false };
    });
    stage.addEventListener('pointermove', function (ev) {
      if (!drag || ev.pointerId !== drag.id) return;
      var dx = ev.clientX - drag.px, dy = ev.clientY - drag.py;
      if (!drag.on) {
        if (Math.hypot(dx, dy) < 5) return;
        drag.on = true;
        try { stage.setPointerCapture(drag.id); } catch (e) { /* the pointer is already gone */ }
        stage.classList.add('panning');
      }
      x = drag.x + dx;
      y = drag.y + dy;
      apply();
    });
    function drop() {
      if (drag && drag.on) {
        // the click that ends a drag must not also press something in the figure
        quiet = true;
        setTimeout(function () { quiet = false; }, 0);
        stage.classList.remove('panning');
      }
      drag = null;
    }
    // The browser must not start a drag of its own (of a link, a picture or selected text) in place of the pan.
    stage.addEventListener('dragstart', function (ev) { if (FS && FS.fig === fig) ev.preventDefault(); });
    stage.addEventListener('mousedown', function (ev) {
      if (FS && FS.fig === fig && ev.button === 0 && !ev.target.closest('[data-nopan], input, select, button, textarea')) ev.preventDefault();
    });
    stage.addEventListener('pointerup', drop);
    stage.addEventListener('pointercancel', drop);
    stage.addEventListener('click', function (ev) {
      var full = FS && FS.fig === fig;
      if (quiet) { ev.preventDefault(); ev.stopPropagation(); }
      else if (full && ev.target.closest('a')) ev.preventDefault();
    }, true);
    // when the stage changes size, fit again but keep the zoom and the point that was at the centre
    function refit() {
      var zOld = z, fx = (fitW / 2 - x) / (canvas.offsetWidth || 1), fy = (fitH / 2 - y) / (canvas.offsetHeight || 1);
      fit();
      if (zOld <= 1) return;
      z = zOld;
      apply();
      x = stage.clientWidth / 2 - fx * canvas.offsetWidth;
      y = stage.clientHeight / 2 - fy * canvas.offsetHeight;
      apply();
    }
    if (window.ResizeObserver) {
      new ResizeObserver(function () {
        if (FS && FS.fig === fig && (stage.clientWidth !== fitW || stage.clientHeight !== fitH)) refit();
      }).observe(stage);
    }
  }
  document.addEventListener('fullscreenchange', function () {
    if (!FS) return;
    if (document.fullscreenElement === FS.fig) FS.real = true;
    else if (FS.real) FS.leave();
  });
  document.addEventListener('keydown', function (ev) {
    if (!FS) return;
    var t = ev.target;
    var typing = /^(TEXTAREA|SELECT)$/.test(t.tagName) || (t.tagName === 'INPUT' && !/^(range|checkbox)$/.test(t.type));
    if (ev.key === 'Escape') { ev.stopPropagation(); FS.leave(); return; }
    if (typing || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    ev.stopPropagation();   // the page's own keys (g, /) act on things behind the figure
    if (ev.key === '+' || ev.key === '=') FS.zoomAt(1.5);
    else if (ev.key === '-') FS.zoomAt(1 / 1.5);
    else if (ev.key === '0') FS.fit();
    else if (ev.key === '/') ev.preventDefault();
  }, true);

  // ------------------------------------------------------------------ start
  // The title over a figure carries the same number as the caption under it.
  function numbered(fig) {
    var h = fig.querySelector('h4');
    if (h && fig.dataset.figNo) h.insertBefore(H('span', { class: 'fig-no' }, 'Figure ' + fig.dataset.figNo), h.firstChild);
  }
  Array.prototype.forEach.call(document.querySelectorAll('figure.widget'), function (fig) {
    var fn = W[fig.dataset.widget];
    fig.innerHTML = '';
    if (!fn) { fig.textContent = 'Unknown figure: ' + fig.dataset.widget; return; }
    try { fn(fig); } catch (err) { fig.textContent = 'This figure failed to draw: ' + err.message; return; }
    numbered(fig);
    zoomable(fig);
  });
  Array.prototype.forEach.call(document.querySelectorAll('figure.static-fig'), function (fig) {
    fig.insertBefore(H('h4', {}, fig.dataset.title || ''), fig.firstChild);
    numbered(fig);
    zoomable(fig);
  });
})();
