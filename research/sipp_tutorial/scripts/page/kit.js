// Shared helpers for the interactive figures. Everything lives on window.SIPP:
//   SIPP.W        the figure registry: SIPP.W['name'] = function (fig) { ... } fills <figure data-widget="name">
//   SIPP.S, .H    make an SVG or an HTML element: S('rect', {x: 0, class: 'f-primary'}, [children])
//   SIPP.slider, .select, .card, .figCaption, .figRef, .sy, .clamp, .fmt
// The helpers are the ones the Hito navigation page uses (investigations/hito_firmware/scripts/nav_page/widgets.js).
(function () {
  'use strict';
  var K = window.SIPP = window.SIPP || {};
  var NS = 'http://www.w3.org/2000/svg';
  var W = K.W = {}, uid = 0;

  function S(tag, attrs, kids) {
    var e = document.createElementNS(NS, tag), k;
    for (k in (attrs || {})) e.setAttribute(k, attrs[k]);
    (kids || []).forEach(function (c) { e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function H(tag, attrs, kids) {
    var e = document.createElement(tag), k;
    for (k in (attrs || {})) {
      if (k === 'class') e.className = attrs[k];
      else if (k === 'html') e.innerHTML = attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k]);
    }
    if (kids !== undefined && kids !== null) {
      (Array.isArray(kids) ? kids : [kids]).forEach(function (c) {
        if (c !== undefined && c !== null) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      });
    }
    return e;
  }
  function clamp(x, lo, hi) { return Math.min(hi, Math.max(lo, x)); }
  function rad(d) { return d * Math.PI / 180; }
  function deg(r) { return r * 180 / Math.PI; }
  function fmt(x, n) { var s = x.toFixed(n); return parseFloat(s) === 0 ? (0).toFixed(n) : s; }
  // The caption under a figure: its number, then full sentences that say what the picture shows.
  function figCaption(fig, html) {
    fig.appendChild(H('figcaption', { class: 'fig-cap', html: '<b class="fig-no">Figure ' + fig.dataset.figNo + '.</b> ' + html }));
  }
  // "Figure N" for another figure on the page, as a link.
  function figRef(name) {
    var f = document.getElementById('fig-' + name);
    return '<a class="figref" href="#fig-' + name + '">Figure ' + (f ? f.dataset.figNo : '?') + '</a>';
  }
  function sy(base, sub) { return '<i>' + base + '</i>' + (sub ? '<sub>' + sub + '</sub>' : ''); }
  // A labelled range input with its value shown: slider({label, min, max, step, value, digits, unit, on}).
  function slider(o) {
    var id = 'ctl' + (++uid);
    var out = H('output', { for: id });
    var inp = H('input', { type: 'range', id: id, min: o.min, max: o.max, step: o.step, value: o.value });
    function show() { out.textContent = fmt(parseFloat(inp.value), o.digits || 0) + (o.unit ? ' ' + o.unit : ''); }
    inp.addEventListener('input', function () { show(); o.on(parseFloat(inp.value)); });
    show();
    return {
      el: H('div', { class: 'ctl' }, [H('label', { for: id, html: o.label }), out, inp]),
      set: function (v) { inp.value = v; show(); }
    };
  }
  function select(label, options, value, on) {
    var id = 'ctl' + (++uid);
    var sel = H('select', { id: id }, options.map(function (o) {
      var op = H('option', { value: o[0] }, o[1]);
      if (o[0] === value) op.selected = true;
      return op;
    }));
    sel.addEventListener('change', function () { on(sel.value); });
    return H('div', { class: 'ctl stack' }, [H('label', { for: id, html: label }), sel]);
  }
  function card(label) {
    var v = H('div', { class: 'v' });
    return { el: H('div', { class: 'card' }, [H('div', { class: 'k', html: label }), v]), v: v };
  }
  function marker(id, cls) {
    return S('marker', { id: id, viewBox: '0 0 10 10', refX: 8.5, refY: 5, markerWidth: 6, markerHeight: 6,
                         orient: 'auto-start-reverse' }, [S('path', { d: 'M0,0 L10,5 L0,10 z', class: cls })]);
  }

  // Arrowheads shared by every figure.
  document.body.appendChild(S('svg', { width: 0, height: 0, style: 'position:absolute', 'aria-hidden': 'true' }, [
    S('defs', {}, [marker('ah-red', 'f-red'), marker('ah-green', 'f-green'), marker('ah-ink', 'f-ink'),
                   marker('ah-accent', 'f-accent'), marker('ah-muted', 'f-muted'), marker('ah-primary', 'f-primary'),
                   marker('ah-strong', 'f-strong')])
  ]));


  K.S = S; K.H = H; K.clamp = clamp; K.fmt = fmt; K.figCaption = figCaption; K.figRef = figRef; K.sy = sy;
  K.slider = slider; K.select = select; K.card = card;
})();
