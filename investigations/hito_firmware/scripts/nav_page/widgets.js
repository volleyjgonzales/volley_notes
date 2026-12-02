// Interactive figures. Each one fills a <figure class="widget" data-widget="name">.
// Dimensions are in millimetres and match investigations/hito_mag_sensors/scripts/figkit.py.
// Control values are the sample config's; see the parameter table in the document.
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var W = {}, NAV = { sensor: { m: 0, seen: true } }, uid = 0;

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
  function hex2(n) { return ('0' + n.toString(16).toUpperCase()).slice(-2); }
  function sy(base, sub) { return '<i>' + base + '</i>' + (sub ? '<sub>' + sub + '</sub>' : ''); }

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

  // ------------------------------------------------------------------ phase flow
  W['phase-flow'] = function (fig) {
    var steps = [
      ['Step_Pre', 'Stop, rotate in place to the new heading, set the wheels'],
      ['Step_Run', 'Follow the tape: the tracking law and the speed ramp'],
      ['Step_Over', 'Brake to a stop on the end tag, still tracking'],
      ['Step_End', 'Mark the edge complete and release it']
    ];
    fig.appendChild(H('h4', {}, 'One edge, four phases'));
    var flow = H('div', { class: 'flow' });
    steps.forEach(function (s, i) {
      if (i) flow.appendChild(H('div', { class: 'arrow', 'aria-hidden': 'true' }, '→'));
      flow.appendChild(H('div', { class: 'step' }, [H('b', {}, s[0]), H('span', {}, s[1])]));
    });
    fig.appendChild(flow);
  };

  // ------------------------------------------------------------------ sensor bar
  W['sensor-bar'] = function (fig) {
    var MMAX = 75, PITCH = 10, N = 16, BODY = 193, DEPTH = 20, Z = 3.4, CX = 450;
    var st = { t: 12, w: 30 };

    fig.appendChild(H('h4', {}, 'One sensor bar: what it sends for a given tape position'));
    fig.appendChild(H('p', { class: 'lede' }, 'Drag the tape or use the slider. The bar reports where the tape ' +
      'centre is along its length, as a whole number of millimetres.'));

    var svg = S('svg', { viewBox: '0 0 900 236', role: 'img',
                         'aria-label': 'A sensor bar with 16 sensing points over a strip of magnetic tape' });
    svg.style.touchAction = 'pan-y';
    svg.style.cursor = 'ew-resize';
    var tape = S('rect', { y: 28, height: 146, class: 'f-tape', opacity: 0.6 });
    var tapeLbl = S('text', { y: 20, 'text-anchor': 'middle' }, ['tape']);
    var bw = BODY * Z, bh = DEPTH * Z, by = 66;
    svg.appendChild(tape);
    svg.appendChild(tapeLbl);
    svg.appendChild(S('rect', { x: CX - bw / 2, y: by, width: bw, height: bh, rx: 8, class: 'f-primary', opacity: 0.13 }));
    svg.appendChild(S('rect', { x: CX - bw / 2, y: by, width: bw, height: bh, rx: 8, class: 'f-none s-primary',
                                'stroke-width': 2 }));
    svg.appendChild(S('text', { x: CX - bw / 2, y: by - 8, class: 'strong' }, ['sensor bar, 193 mm']));
    svg.appendChild(S('text', { x: CX + bw / 2, y: by - 8, 'text-anchor': 'end' },
      ['16 sensing points, 10 mm apart']));
    var pts = [];
    for (var i = 0; i < N; i++) {
      var px = -PITCH * (N - 1) / 2 + i * PITCH;
      var c = S('circle', { cx: CX + px * Z, cy: by + 28, r: 7, 'stroke-width': 1.6 });
      svg.appendChild(c);
      svg.appendChild(S('text', { x: CX + px * Z, y: by + 54, 'text-anchor': 'middle', class: 'mono',
                                  'font-size': 10 }, ['S' + (i + 1)]));
      pts.push({ el: c, x: px });
    }
    var ry = 190;
    svg.appendChild(S('line', { x1: CX - MMAX * Z, y1: ry, x2: CX + MMAX * Z, y2: ry, class: 's-muted',
                                'stroke-width': 1.4 }));
    for (var v = -MMAX; v <= MMAX; v += 25) {
      svg.appendChild(S('line', { x1: CX + v * Z, y1: ry - 5, x2: CX + v * Z, y2: ry + 5, class: 's-muted',
                                  'stroke-width': 1.4 }));
      svg.appendChild(S('text', { x: CX + v * Z, y: ry + 22, 'text-anchor': 'middle', class: 'mono' },
        [v > 0 ? '+' + v : String(v)]));
    }
    svg.appendChild(S('text', { x: CX - MMAX * Z - 14, y: ry + 4, 'text-anchor': 'end' }, ['reading m (mm)']));
    var drop = S('line', { y1: 174, y2: ry - 8, class: 's-accent', 'stroke-width': 1.4, 'stroke-dasharray': '3 3' });
    var mark = S('path', { class: 'f-accent' });
    var markLbl = S('text', { y: ry - 12, class: 'mono strong', 'font-size': 13 });
    svg.appendChild(drop);
    svg.appendChild(mark);
    svg.appendChild(markLbl);
    fig.appendChild(svg);

    var rail = S('svg', { viewBox: '0 0 900 84', role: 'img',
                          'aria-label': 'The range two bytes can carry, with the sliver the sensor uses' });
    rail.appendChild(S('text', { x: 30, y: 14, class: 'strong' },
      ['What two bytes can carry, drawn to scale: −32768 to 32767 (65,536 values)']));
    rail.appendChild(S('rect', { x: 30, y: 24, width: 840, height: 16, rx: 4, class: 'f-faint s-border' }));
    rail.appendChild(S('rect', { x: 450 - 0.96, y: 19, width: 1.92, height: 26, class: 'f-accent' }));
    rail.appendChild(S('line', { x1: 450, y1: 45, x2: 450, y2: 58, class: 's-accent', 'stroke-width': 1 }));
    rail.appendChild(S('text', { x: 450, y: 74, 'text-anchor': 'middle', class: 'strong' },
      ['what the sensor sends: −75 to +75 mm (151 values, 0.23 % of the range)']));
    rail.appendChild(S('text', { x: 30, y: 56, class: 'mono' }, ['−32768']));
    rail.appendChild(S('text', { x: 870, y: 56, 'text-anchor': 'end', class: 'mono' }, ['32767']));
    fig.appendChild(rail);

    var cT = card('Tape centre under the bar'), cM = card('Sensor sends, ' + sy('m')),
        cF = card('CAN frame, 4 bytes'), cD = card('Driver stores');
    var sl = slider({ label: 'Tape centre along the bar', min: -110, max: 110, step: 0.5, value: st.t, digits: 1,
                      unit: 'mm', on: function (x) { st.t = x; draw(); } });
    var controls = H('div', { class: 'controls' }, [
      sl.el,
      select('Tape width', [['30', "30 mm (Hito's spec)"], ['50.8', '50.8 mm (2 in, Grid Tape Layout)']], '30',
        function (x) { st.w = parseFloat(x); draw(); })
    ]);
    fig.appendChild(controls);
    fig.appendChild(H('div', { class: 'cards' }, [cT.el, cM.el, cF.el, cD.el]));
    fig.appendChild(H('p', { class: 'note', html: 'Inside ±75 mm the reading is the tape centre to the nearest ' +
      'millimetre. Between there and the point where no sensing point is over the tape, what the real sensor ' +
      'sends was not tested. Positive is drawn to the right; which end of the bar reads positive is not confirmed.' }));

    function bytes(list) {
      var names = ['status', 'tape flag', sy('m') + ' high', sy('m') + ' low'];
      return '<div class="bytes">' + list.map(function (b, i) {
        return '<div class="byte"><b>' + b + '</b><span>' + names[i] + '</span></div>';
      }).join('') + '</div>';
    }
    function draw() {
      var t = st.t, w = st.w, m = Math.round(t), lit = 0;
      tape.setAttribute('x', CX + t * Z - w * Z / 2);
      tape.setAttribute('width', w * Z);
      tapeLbl.setAttribute('x', CX + t * Z);
      pts.forEach(function (p) {
        var on = Math.abs(p.x - t) <= w / 2;
        if (on) lit++;
        p.el.setAttribute('class', on ? 'f-accent s-accent' : 'f-card s-primary');
      });
      var state = Math.abs(m) <= MMAX ? 'in' : (lit > 0 ? 'edge' : 'off');
      var mx = CX + clamp(m, -MMAX, MMAX) * Z;
      drop.setAttribute('x1', CX + t * Z);
      drop.setAttribute('x2', CX + t * Z);
      drop.style.display = state === 'in' ? '' : 'none';
      mark.style.display = state === 'in' ? '' : 'none';
      markLbl.style.display = state === 'in' ? '' : 'none';
      mark.setAttribute('d', 'M' + (mx - 6) + ',' + (ry - 10) + ' L' + (mx + 6) + ',' + (ry - 10) + ' L' + mx + ',' + (ry - 1) + ' z');
      markLbl.setAttribute('x', mx + 10);
      markLbl.textContent = (m > 0 ? '+' : '') + m;
      cT.v.innerHTML = fmt(t, 1) + ' <small>mm</small>';
      if (state === 'in') {
        var u = m & 0xFFFF;
        cM.v.innerHTML = (m > 0 ? '+' : '') + m + ' <small>mm</small>';
        cF.v.innerHTML = bytes(['00', '≠0', hex2(u >> 8), hex2(u & 0xFF)]);
        cD.v.innerHTML = m + ' <small>mm, tape seen</small>';
      } else if (state === 'edge') {
        cM.v.innerHTML = '<small>outside ±75 mm: not tested</small>';
        cF.v.innerHTML = bytes(['00', '?', '?', '?']);
        cD.v.innerHTML = '<small>whatever the frame carries</small>';
      } else {
        cM.v.innerHTML = '<small>no tape</small>';
        cF.v.innerHTML = bytes(['00', '00', '··', '··']);
        cD.v.innerHTML = '0 <small>mm, marked "no tape"</small>';
      }
      NAV.sensor = { m: state === 'in' ? m : 0, seen: state === 'in' };
    }
    var dragging = false;
    function fromEvent(ev) {
      var p = svg.createSVGPoint();
      p.x = ev.clientX; p.y = ev.clientY;
      var q = p.matrixTransform(svg.getScreenCTM().inverse());
      return clamp(Math.round((q.x - CX) / Z * 2) / 2, -110, 110);
    }
    function dragTo(ev) { st.t = fromEvent(ev); sl.set(st.t); draw(); }
    svg.addEventListener('pointerdown', function (ev) { dragging = true; svg.setPointerCapture(ev.pointerId); dragTo(ev); });
    svg.addEventListener('pointermove', function (ev) { if (dragging) dragTo(ev); });
    svg.addEventListener('pointerup', function () { dragging = false; });
    svg.addEventListener('pointercancel', function () { dragging = false; });
    draw();
  };

  // ------------------------------------------------------------------ five-frame filter
  W['median-filter'] = function (fig) {
    var hist, g = 0, NF = 7, X0 = 150, DX = 95;
    function reset() { hist = [4, 3, 3, 4, 3, 5, 4].map(function (v) { return { v: v, seen: true }; }); }
    function push(v, seen) { hist.shift(); hist.push({ v: seen ? v : 0, seen: seen }); draw(); }
    function fx(i) { return X0 + i * DX; }
    reset();

    fig.appendChild(H('h4', {}, "The driver's filter: five frames in, one value out"));
    fig.appendChild(H('p', { class: 'lede' }, 'Each button adds one frame from the sensor; older frames move left. ' +
      'Try one spike, then several "no tape" frames in a row.'));
    var next = H('input', { type: 'number', min: -75, max: 75, step: 1, value: 4, 'aria-label': 'Next reading in mm' });
    var gain = H('input', { type: 'number', min: -20, max: 20, step: 1, value: 0, 'aria-label': 'Offset g in mm' });
    gain.addEventListener('input', function () { g = parseFloat(gain.value) || 0; draw(); });
    function val() { return clamp(Math.round(parseFloat(next.value) || 0), -75, 75); }
    fig.appendChild(H('div', { class: 'row' }, [
      H('span', { html: 'Next reading ' + sy('m', 'n') }), H('span', { class: 'ctl' }, next),
      H('button', { type: 'button', class: 'btn', onclick: function () { push(val(), true); } }, 'Add this reading'),
      H('button', { type: 'button', class: 'btn', onclick: function () { push(clamp(val() + 40, -75, 75), true); } },
        'Add a spike (+40 mm)'),
      H('button', { type: 'button', class: 'btn', onclick: function () { push(0, false); } }, 'Add a "no tape" frame'),
      H('button', { type: 'button', class: 'btn', onclick: function () { push(NAV.sensor.m, NAV.sensor.seen); } },
        'Take it from the sensor figure below'),
      H('button', { type: 'button', class: 'btn', onclick: function () { reset(); draw(); } }, 'Reset')
    ]));
    fig.appendChild(H('div', { class: 'row' }, [H('span', { html: 'Offset ' + sy('g') + ' (config key <code>gain</code>)' }),
                                                H('span', { class: 'ctl' }, gain)]));

    // time line: frames on the sensor's clock, ticks on the navigation clock
    var svg = S('svg', { viewBox: '0 0 900 226', role: 'img',
                         'aria-label': 'Sensor frames on a time line, with the five-frame window read at a navigation tick' });
    svg.appendChild(S('defs', {}, [marker('mf-muted', 'f-muted')]));
    var FY = 86, TY = 196;
    svg.appendChild(S('text', { x: 8, y: FY - 30, class: 'strong' }, ['sensor frames']));
    svg.appendChild(S('text', { x: 8, y: FY - 15, 'font-size': 11 }, ['one every Tₘ']));
    svg.appendChild(S('text', { x: 8, y: TY - 12, class: 'strong' }, ['navigation ticks']));
    svg.appendChild(S('text', { x: 8, y: TY + 3, 'font-size': 11 }, ['one every tₛ']));
    svg.appendChild(S('rect', { x: fx(2) - 40, y: 18, width: 4 * DX + 80, height: 114, rx: 10, class: 'f-primary', opacity: 0.08 }));
    svg.appendChild(S('rect', { x: fx(2) - 40, y: 18, width: 4 * DX + 80, height: 114, rx: 10, class: 'f-none s-primary',
                                'stroke-width': 1.6 }));
    svg.appendChild(S('text', { x: fx(4), y: 12, 'text-anchor': 'middle', class: 'strong' },
      ['the window read at tick k: the five newest frames']));
    svg.appendChild(S('line', { x1: fx(0) - 30, y1: FY, x2: fx(6) + 60, y2: FY, class: 's-muted', 'stroke-width': 1.2,
                                'marker-end': 'url(#mf-muted)' }));
    svg.appendChild(S('text', { x: fx(6) + 64, y: FY + 4, 'font-size': 11 }, ['time']));
    var dots = [], vals = [];
    var names = ['n−6', 'n−5', 'n−4', 'n−3', 'n−2', 'n−1', 'n'];
    var times = ['tₙ − 6Tₘ', 'tₙ − 5Tₘ', 'tₙ − 4Tₘ', 'tₙ − 3Tₘ', 'tₙ − 2Tₘ', 'tₙ − Tₘ', 'tₙ'];
    for (var i = 0; i < NF; i++) {
      var d = S('circle', { cx: fx(i), cy: FY, r: 7, 'stroke-width': 1.8 });
      var v = S('text', { x: fx(i), y: FY - 16, 'text-anchor': 'middle', class: 'mono strong', 'font-size': 15 });
      svg.appendChild(d); svg.appendChild(v);
      svg.appendChild(S('text', { x: fx(i), y: FY + 22, 'text-anchor': 'middle', class: 'mono', 'font-size': 11.5 }, [names[i]]));
      svg.appendChild(S('text', { x: fx(i), y: FY + 36, 'text-anchor': 'middle', 'font-size': 10 }, [times[i]]));
      dots.push(d); vals.push(v);
    }
    // the previous tick's window, when two frames arrive per tick
    svg.appendChild(S('line', { x1: fx(0) - 12, y1: 146, x2: fx(4) + 12, y2: 146, class: 's-muted', 'stroke-width': 1.6,
                                'stroke-dasharray': '5 4' }));
    svg.appendChild(S('text', { x: fx(0) - 12, y: 161, 'font-size': 11 },
      ['window read at tick k−1, if two frames arrive per tick: three frames are shared']));
    svg.appendChild(S('line', { x1: fx(0) - 30, y1: TY, x2: fx(6) + 60, y2: TY, class: 's-muted', 'stroke-width': 1.2,
                                'marker-end': 'url(#mf-muted)' }));
    [[fx(4) + 24, 'k−1', 's-muted'], [fx(6) + 24, 'k', 's-primary']].forEach(function (tk) {
      svg.appendChild(S('line', { x1: tk[0], y1: TY - 10, x2: tk[0], y2: TY + 10, class: tk[2], 'stroke-width': 2.4 }));
      svg.appendChild(S('text', { x: tk[0], y: TY + 24, 'text-anchor': 'middle', class: 'mono strong' }, [tk[1]]));
    });
    svg.appendChild(S('line', { x1: fx(6) + 24, y1: 132, x2: fx(6) + 24, y2: TY - 12, class: 's-primary', 'stroke-width': 1.2,
                                'stroke-dasharray': '3 3' }));
    fig.appendChild(svg);

    var b = H('div', { class: 'slots' }), res = H('div', { class: 'result' }), flag = H('div', { class: 'row' });
    fig.appendChild(H('div', { class: 'stage' }, 'The window sorted by size: smallest and largest dropped'));
    fig.appendChild(b);
    fig.appendChild(H('div', { class: 'stage' }, 'What the navigation gets at tick k'));
    fig.appendChild(res);
    fig.appendChild(flag);

    function draw() {
      hist.forEach(function (o, i) {
        dots[i].setAttribute('class', o.seen ? (i >= 2 ? 'f-primary s-primary' : 'f-muted s-muted') : 'f-card s-red');
        dots[i].setAttribute('stroke-dasharray', o.seen ? '' : '3 2');
        vals[i].textContent = o.seen ? String(o.v) : '0 ✕';
        vals[i].setAttribute('opacity', i >= 2 ? 1 : 0.5);
      });
      var win = hist.slice(2).map(function (o, i) { return { v: o.v, seen: o.seen, name: names[i + 2] }; });
      var sorted = win.slice().sort(function (x, y) { return x.v - y.v; });
      b.innerHTML = '';
      sorted.forEach(function (o, i) {
        var drop = i === 0 || i === 4;
        b.appendChild(H('div', { class: 'slot ' + (drop ? 'drop' : 'keep') + (o.seen ? '' : ' lost') },
          [H('b', {}, String(o.v)),
           H('span', {}, 'rank (' + (i + 1) + ')' + (drop ? ', dropped' : '') + ' · frame ' + o.name + (o.seen ? '' : ', no tape'))]));
      });
      var mid = sorted.slice(1, 4), mean = (mid[0].v + mid[1].v + mid[2].v) / 3,
          seen = win.filter(function (o) { return o.seen; }).length;
      res.innerHTML = '<i>m̄</i><sub>k</sub> = (' + mid.map(function (o) { return o.v; }).join(' + ') + ') / 3 + ' + g +
        ' = ' + fmt(mean + g, 2) + ' mm';
      flag.innerHTML = seen === 5
        ? 'On tape, <i>z̄</i><sub>k</sub> <span class="badge ok">1: all five frames saw tape</span>'
        : 'On tape, <i>z̄</i><sub>k</sub> <span class="badge warn">0: only ' + seen + ' of 5 frames saw tape</span> ' +
          '<span>The straight-edge law uses the value above anyway.</span>';
    }
    draw();
    fig.appendChild(H('p', { class: 'note' }, 'A frame marked ✕ saw no tape and is stored as 0. The spacing of the ' +
      'ticks is drawn for two frames per tick, which is what a 10 ms frame period gives with the 20 ms tick.'));
  };

  // ------------------------------------------------------------------ tracking law
  W['tracking-law'] = function (fig) {
    var P0 = { kp: 0.005, kd: 0.006, ka: 0.08, demax: 8, cdmax: 0.4, cpmax: 0.3, rho: 876, dmax: 120, lfb: 2454, llr: 1494 };
    var P = Object.assign({}, P0);
    var MODES = {
      forward: { beta: 0, pair: 'fb', flip: false, lead: 'front', trail: 'back' },
      backward: { beta: 180, pair: 'fb', flip: true, lead: 'back', trail: 'front' },
      leftside: { beta: 90, pair: 'lr', flip: false, lead: 'left', trail: 'right' },
      rightside: { beta: -90, pair: 'lr', flip: true, lead: 'right', trail: 'left' }
    };
    var st = { mode: 'forward', ef: 30, eb: 10, de: 0, v: 400, exag: true };
    var K = 0.2, CX = 450, CY = 232, U = 110, AL = 3003, AW = 1805;
    function X(x) { return CX + x * K; }
    function Y(y) { return CY - y * K; }

    fig.appendChild(H('h4', {}, 'The tracking law, one tick'));
    fig.appendChild(H('p', { class: 'lede' }, 'Set the two tape offsets and the travel mode. The figure is in the ' +
      'body frame: the vehicle stays put and the tape moves under it. The arrows are the three terms of step 4 ' +
      'and their sum at each wheel.'));

    var svg = S('svg', { viewBox: '0 0 900 470', role: 'img',
                         'aria-label': 'Plan view of the vehicle with the tape and the velocity wanted at each wheel' });
    svg.appendChild(S('defs', {}, [
      marker('tl-ink', 'f-ink'), marker('tl-primary', 'f-primary'), marker('tl-accent', 'f-accent'),
      marker('tl-muted', 'f-muted'),
      S('clipPath', { id: 'tl-clip' }, [S('rect', { x: 4, y: 4, width: 892, height: 462, rx: 10 })])
    ]));
    var tape = S('line', { class: 's-tape', 'stroke-width': 30 * K, opacity: 0.75, 'clip-path': 'url(#tl-clip)' });
    svg.appendChild(tape);
    svg.appendChild(S('rect', { x: X(-AL / 2), y: Y(AW / 2), width: AL * K, height: AW * K, rx: 10,
                                class: 'f-card s-strong', 'fill-opacity': 0.5, 'stroke-width': 2 }));
    svg.appendChild(S('rect', { x: X(AL / 2) - 7, y: Y(AW / 2) + 5, width: 7, height: AW * K - 10, rx: 2, class: 'f-accent' }));
    svg.appendChild(S('text', { x: X(AL / 2) - 14, y: Y(AW / 2) + 18, 'text-anchor': 'end' }, ['front']));
    svg.appendChild(S('line', { x1: CX, y1: CY, x2: X(260), y2: CY, class: 's-red', 'stroke-width': 1.6 }));
    svg.appendChild(S('line', { x1: CX, y1: CY, x2: CX, y2: Y(260), class: 's-green', 'stroke-width': 1.6 }));
    svg.appendChild(S('text', { x: X(260) + 4, y: CY + 14, class: 'mono', 'font-size': 11 }, ['+x']));
    svg.appendChild(S('text', { x: CX + 6, y: Y(260) + 4, class: 'mono', 'font-size': 11 }, ['+y']));
    var SENS = { front: [1227, 0, 1], back: [-1227, 0, 1], left: [0, 747, 0], right: [0, -747, 0] }, sens = {};
    Object.keys(SENS).forEach(function (n) {
      var s = SENS[n], w = s[2] ? 8 : 193 * K, h = s[2] ? 193 * K : 8;
      sens[n] = S('rect', { x: X(s[0]) - w / 2, y: Y(s[1]) - h / 2, width: w, height: h, rx: 2 });
      svg.appendChild(sens[n]);
      svg.appendChild(S('text', { x: X(s[0]) + (s[2] ? (s[0] > 0 ? -10 : 10) : 0), y: Y(s[1]) + (s[2] ? -26 : (s[1] > 0 ? -10 : 20)),
                                  'text-anchor': s[2] ? (s[0] > 0 ? 'end' : 'start') : 'middle', 'font-size': 11 }, [n + ' sensor']));
    });
    var dots = [S('circle', { r: 4.5, class: 'f-accent' }), S('circle', { r: 4.5, class: 'f-accent' })];
    function offLbl(sub) {
      var val = S('tspan', {}, ['']);
      var t = S('text', { class: 'mono strong', 'font-size': 11.5 },
        [S('tspan', { 'font-style': 'italic' }, ['e']), S('tspan', { 'baseline-shift': 'sub', 'font-size': 9 }, [sub]), val]);
      t.val = val;
      return t;
    }
    var dotLbl = [offLbl('f'), offLbl('b')];
    dots.concat(dotLbl).forEach(function (d) { svg.appendChild(d); });
    function wheelParts(name) {
      var g = S('g'), rect = S('rect', { x: -24, y: -9, width: 48, height: 18, rx: 4, class: 'f-ink', opacity: 0.85 });
      g.appendChild(rect);
      svg.appendChild(g);
      var lines = {
        travel: S('line', { class: 's-muted', 'stroke-width': 2, 'stroke-dasharray': '5 4', 'marker-end': 'url(#tl-muted)' }),
        slide: S('line', { class: 's-primary', 'stroke-width': 2.4, 'marker-end': 'url(#tl-primary)' }),
        rotate: S('line', { class: 's-accent', 'stroke-width': 2.4, 'marker-end': 'url(#tl-accent)' }),
        sum: S('line', { class: 's-ink', 'stroke-width': 3.2, 'marker-end': 'url(#tl-ink)' })
      };
      ['travel', 'slide', 'rotate', 'sum'].forEach(function (k) { svg.appendChild(lines[k]); });
      var lbl = S('text', { 'text-anchor': 'middle', 'font-size': 11 }, [name + ' wheel']);
      svg.appendChild(lbl);
      return { g: g, lines: lines, lbl: lbl };
    }
    var wheels = { f: wheelParts('front'), b: wheelParts('back') };
    fig.appendChild(svg);
    fig.appendChild(H('div', { class: 'legend', html:
      '<span><span class="sw" style="border-top-style:dashed;color:var(--muted)"></span>travel, <b>d</b>(' + sy('β') + ')</span>' +
      '<span><span class="sw" style="color:var(--primary)"></span>slide, ' + sy('c', 'd') + ' <b>d</b>(' + sy('β') + ' − ' + sy('ψ') + ' − 90°)</span>' +
      '<span><span class="sw" style="color:var(--accent)"></span>rotate, ±' + sy('c', 'ψ') + ' <b>e</b><sub>2</sub></span>' +
      '<span><span class="sw" style="color:var(--ink)"></span>sum, <b>w</b><sub>f</sub> and <b>w</b><sub>b</sub></span>' +
      '<span><span class="sw" style="color:var(--tape);border-top-width:6px"></span>tape</span>' }));

    var sEf = slider({ label: 'Offset at the leading sensor, ' + sy('e', 'f'), min: -75, max: 75, step: 1, value: st.ef,
                       unit: 'mm', on: function (x) { st.ef = x; draw(); } });
    var sEb = slider({ label: 'Offset at the trailing sensor, ' + sy('e', 'b'), min: -75, max: 75, step: 1, value: st.eb,
                       unit: 'mm', on: function (x) { st.eb = x; draw(); } });
    var sDe = slider({ label: 'Change in ' + sy('e') + ' since the last tick, before its limit', min: -20, max: 20,
                       step: 0.5, value: st.de, digits: 1, unit: 'mm', on: function (x) { st.de = x; draw(); } });
    var sV = slider({ label: 'Travel speed, ' + sy('v'), min: 0, max: 1000, step: 10, value: st.v, unit: 'mm/s',
                      on: function (x) { st.v = x; draw(); } });
    fig.appendChild(H('div', { class: 'controls' }, [
      select('Travel mode', [['forward', 'Forward'], ['backward', 'Backward'], ['leftside', 'Leftside (strafe)'],
                             ['rightside', 'Rightside (strafe)']], st.mode, function (x) { st.mode = x; draw(); }),
      sV.el, sEf.el, sEb.el, sDe.el
    ]));
    function preset(label, ef, eb, de) {
      return H('button', { type: 'button', class: 'btn', onclick: function () {
        st.ef = ef; st.eb = eb; st.de = de; sEf.set(ef); sEb.set(eb); sDe.set(de); draw();
      } }, label);
    }
    var exag = H('input', { type: 'checkbox', id: 'tl-exag' });
    exag.checked = true;
    exag.addEventListener('change', function () { st.exag = exag.checked; draw(); });
    fig.appendChild(H('div', { class: 'row' }, [
      H('span', {}, 'Try:'), preset('On the tape', 0, 0, 0), preset('Offset, parallel', 40, 40, 0),
      preset('Yawed about the centre', 40, -40, 0), preset('Edge of the sensor range', 75, 75, 8),
      preset('Largest heading error', 75, -75, 0),
      H('label', { for: 'tl-exag' }, [exag, ' draw the offsets 5× larger'])
    ]));

    var table = H('table', { class: 'readout' });
    fig.appendChild(H('div', { class: 'table-wrap' }, table));

    var det = H('details', { class: 'params' }, [H('summary', {}, 'Parameters (sample config values)')]);
    var grid = H('div', { class: 'controls' });
    [['kp', sy('k', 'p') + ', 1/mm', 0.001], ['kd', sy('k', 'd') + ', 1/mm', 0.001], ['ka', sy('k', 'a') + ', 1/deg', 0.01],
     ['demax', 'Δ' + sy('e', 'max') + ', mm', 1], ['cdmax', sy('c', 'd,max'), 0.05], ['cpmax', sy('c', 'ψ,max'), 0.05],
     ['lfb', sy('ℓ') + ' driving, mm', 1], ['llr', sy('ℓ') + ' strafing, mm', 1], ['rho', sy('ρ') + ', mm', 1],
     ['dmax', sy('δ', 'max') + ', deg', 1]].forEach(function (p) {
      var id = 'tlp-' + p[0], inp = H('input', { type: 'number', id: id, step: p[2], value: P[p[0]] });
      inp.addEventListener('input', function () { var x = parseFloat(inp.value); if (isFinite(x)) { P[p[0]] = x; draw(); } });
      grid.appendChild(H('div', { class: 'ctl' }, [H('label', { for: id, html: p[1] }), inp]));
    });
    det.appendChild(grid);
    det.appendChild(H('div', { class: 'row' }, H('button', { type: 'button', class: 'btn', onclick: function () {
      P = Object.assign({}, P0);
      Array.prototype.forEach.call(grid.querySelectorAll('input'), function (inp) { inp.value = P[inp.id.slice(4)]; });
      draw();
    } }, 'Back to the sample values')));
    fig.appendChild(det);
    fig.appendChild(H('p', { class: 'note', html: 'Drawn on the assumption stated at the top of the page: every ' +
      'correction acts to reduce its error, so a positive offset means the body is to the left of the tape, ' +
      'looking along the travel direction. The signs were not checked on a vehicle. The wheels are drawn on the ' +
      'centre line at ±' + sy('ρ') + ', as the code models them. Angles are shown wrapped to ±180°. Before ' +
      'sending, each speed is also multiplied by its wheel\'s direction constant, which is not shown.' }));

    function wrap(a) { return ((a + 180) % 360 + 360) % 360 - 180; }
    function setLine(l, a, b) {
      l.setAttribute('x1', a[0]); l.setAttribute('y1', a[1]); l.setAttribute('x2', b[0]); l.setAttribute('y2', b[1]);
      l.style.display = Math.hypot(b[0] - a[0], b[1] - a[1]) < 3 ? 'none' : '';
    }
    function lim(on) { return on ? '<span class="badge warn">at its limit</span>' : ''; }
    function draw() {
      var m = MODES[st.mode], beta = rad(m.beta), ell = m.pair === 'fb' ? P.lfb : P.llr, ex = st.exag ? 5 : 1;
      var dB = [Math.cos(beta), Math.sin(beta)], nR = [Math.cos(beta - Math.PI / 2), Math.sin(beta - Math.PI / 2)];
      Object.keys(sens).forEach(function (n) {
        var used = n === m.lead || n === m.trail;
        sens[n].setAttribute('class', used ? 'f-primary' : 'f-muted');
        sens[n].setAttribute('opacity', used ? 1 : 0.35);
      });
      // the tape, as seen from the body
      var p1 = [dB[0] * ell / 2 + ex * st.ef * nR[0], dB[1] * ell / 2 + ex * st.ef * nR[1]];
      var p2 = [-dB[0] * ell / 2 + ex * st.eb * nR[0], -dB[1] * ell / 2 + ex * st.eb * nR[1]];
      var dx = p1[0] - p2[0], dy = p1[1] - p2[1], n = Math.hypot(dx, dy), mx = (p1[0] + p2[0]) / 2, my = (p1[1] + p2[1]) / 2;
      setLine(tape, [X(mx - dx / n * 3000), Y(my - dy / n * 3000)], [X(mx + dx / n * 3000), Y(my + dy / n * 3000)]);
      [[p1, st.ef, 1], [p2, st.eb, -1]].forEach(function (d, i) {
        var px = X(d[0][0]), py = Y(d[0][1]);
        dots[i].setAttribute('cx', px); dots[i].setAttribute('cy', py);
        // towards the body centre, so the label stays inside the outline
        var tx = -d[2] * dB[0], ty = d[2] * dB[1];
        dotLbl[i].setAttribute('x', px + tx * 14 + (m.pair === 'lr' ? 12 : 0));
        dotLbl[i].setAttribute('y', py + ty * 22 + (m.pair === 'fb' ? 24 : 4));
        dotLbl[i].setAttribute('text-anchor', m.pair === 'lr' ? 'start' : (tx > 0 ? 'start' : 'end'));
        dotLbl[i].val.textContent = ' = ' + d[1] + ' mm';
      });
      // the law
      var e = (st.ef + st.eb) / 2, psi = deg(Math.atan2(st.ef - st.eb, ell));
      var de = clamp(st.de, -P.demax, P.demax);
      var rd = P.kp * e + P.kd * de, rp = -P.ka * psi;
      var cd = clamp(rd, -P.cdmax, P.cdmax), cp = clamp(rp, -P.cpmax, P.cpmax);
      var sa = beta - rad(psi) - Math.PI / 2, slide = [cd * Math.cos(sa), cd * Math.sin(sa)];
      var w = { f: [dB[0] + slide[0], dB[1] + slide[1] + cp], b: [dB[0] + slide[0], dB[1] + slide[1] - cp] };
      var u = {};
      ['f', 'b'].forEach(function (k) {
        var sp = st.v * Math.hypot(w[k][0], w[k][1]), an = deg(Math.atan2(w[k][1], w[k][0]));
        if (m.flip) { sp = -sp; an += 180; }
        u[k] = { v: sp, d: wrap(an) };
        var ox = X(k === 'f' ? P.rho : -P.rho), oy = CY, rot = k === 'f' ? cp : -cp;
        var t1 = [ox + U * dB[0], oy - U * dB[1]], t2 = [t1[0] + U * slide[0], t1[1] - U * slide[1]], t3 = [t2[0], t2[1] - U * rot];
        var L = wheels[k].lines;
        setLine(L.travel, [ox, oy], t1); setLine(L.slide, t1, t2); setLine(L.rotate, t2, t3); setLine(L.sum, [ox, oy], t3);
        wheels[k].g.setAttribute('transform', 'translate(' + ox + ',' + oy + ') rotate(' + (-deg(Math.atan2(w[k][1], w[k][0]))) + ')');
        wheels[k].lbl.setAttribute('x', ox);
        wheels[k].lbl.setAttribute('y', (m.pair === 'fb') ? oy + 62 : oy + (dB[1] > 0 ? 34 : -24));
      });
      function clampNote(d) { return Math.abs(d) > P.dmax ? '<span class="badge warn">driver clamps to ±' + P.dmax + '°</span>' : ''; }
      table.innerHTML =
        '<tr><td>Measurement <b>y</b></td><td>' + sy('e', 'f') + ' = ' + st.ef + ' mm</td><td>' + sy('e', 'b') + ' = ' + st.eb + ' mm</td></tr>' +
        '<tr><td>Error <b>x</b></td><td>' + sy('e') + ' = ' + fmt(e, 1) + ' mm</td><td>' + sy('ψ') + ' = ' + fmt(psi, 2) + '°</td></tr>' +
        '<tr><td>Step 1</td><td>Δ' + sy('e', 'k') + ' = ' + fmt(de, 1) + ' mm' + lim(de !== st.de) + '</td><td></td></tr>' +
        '<tr><td>Step 2, before limits <b>r</b></td><td>' + sy('r', 'd') + ' = ' + fmt(rd, 3) + '</td><td>' + sy('r', 'ψ') + ' = ' + fmt(rp, 3) + '</td></tr>' +
        '<tr><td>Step 3, after limits <b>c</b></td><td>' + sy('c', 'd') + ' = ' + fmt(cd, 3) + lim(cd !== rd) + '</td><td>' + sy('c', 'ψ') + ' = ' + fmt(cp, 3) + lim(cp !== rp) + '</td></tr>' +
        '<tr><td>Step 4, wheel velocity ÷ ' + sy('v') + '</td><td><b>w</b><sub>f</sub> = [' + fmt(w.f[0], 3) + ', ' + fmt(w.f[1], 3) + ']</td><td><b>w</b><sub>b</sub> = [' + fmt(w.b[0], 3) + ', ' + fmt(w.b[1], 3) + ']</td></tr>' +
        '<tr><td>Step 5, front wheel</td><td>' + sy('v', 'f') + ' = ' + fmt(u.f.v, 0) + ' mm/s</td><td>' + sy('δ', 'f') + ' = ' + fmt(u.f.d, 1) + '°' + clampNote(u.f.d) + '</td></tr>' +
        '<tr><td>Step 5, back wheel</td><td>' + sy('v', 'b') + ' = ' + fmt(u.b.v, 0) + ' mm/s</td><td>' + sy('δ', 'b') + ' = ' + fmt(u.b.d, 1) + '°' + clampNote(u.b.d) + '</td></tr>';
    }
    draw();
  };

  // ------------------------------------------------------------------ speed ramp
  W['speed-ramp'] = function (fig) {
    var C = { ts: 0.02, vmin: 70, acc: 200, dec: 120, astop: 500, dstop: 500, dpre: 10 };
    var CAPS = { driving: [1000, 800], strafing: [400, 200] };
    var st = { L: 6000, vedge: 1000, mode: 'driving', loaded: false, end: 'stop', vnext: 400 };
    var X0 = 64, X1 = 876, Y0 = 268, Y1 = 26;

    fig.appendChild(H('h4', {}, 'The speed plan along one edge'));
    fig.appendChild(H('p', { class: 'lede' }, 'Travel speed against distance along the edge, from the rules in ' +
      'this section and the sample config values.'));
    var svg = S('svg', { viewBox: '0 0 900 316', role: 'img', 'aria-label': 'Travel speed against distance along one edge' });
    var g = S('g');
    svg.appendChild(g);
    fig.appendChild(svg);

    var sNext = slider({ label: "Next edge's speed", min: 70, max: 1000, step: 10, value: st.vnext, unit: 'mm/s',
                         on: function (x) { st.vnext = x; draw(); } });
    var loaded = H('input', { type: 'checkbox', id: 'sr-loaded' });
    loaded.addEventListener('change', function () { st.loaded = loaded.checked; draw(); });
    fig.appendChild(H('div', { class: 'controls' }, [
      slider({ label: 'Edge length', min: 600, max: 12000, step: 100, value: st.L, unit: 'mm',
               on: function (x) { st.L = x; draw(); } }).el,
      slider({ label: 'Speed the edge asks for, ' + sy('v', 'edge'), min: 50, max: 1200, step: 10, value: st.vedge,
               unit: 'mm/s', on: function (x) { st.vedge = x; draw(); } }).el,
      select('Travel', [['driving', 'Forward or backward'], ['strafing', 'Strafing']], st.mode,
        function (x) { st.mode = x; draw(); }),
      select('At the end node', [['stop', 'Stop'], ['pass', 'Continue onto the next edge']], st.end,
        function (x) { st.end = x; sNext.el.style.display = x === 'pass' ? '' : 'none'; draw(); }),
      sNext.el
    ]));
    sNext.el.style.display = 'none';
    fig.appendChild(H('div', { class: 'row' }, H('label', { for: 'sr-loaded' }, [loaded, ' loaded (lift at the top)'])));
    var cC = card('Cruise speed, ' + sy('v', 'cruise')), cB = card('Braking starts'), cT = card('Time on the edge'),
        cS = card('Time at ' + sy('v', 'min'));
    fig.appendChild(H('div', { class: 'cards' }, [cC.el, cB.el, cT.el, cS.el]));
    fig.appendChild(H('p', { class: 'note' }, 'A sketch, stepped one tick at a time. It is not the firmware: it ' +
      'starts from rest and leaves out the tags, the external speed limit and the stop states.'));

    function simulate() {
      var vmax = CAPS[st.mode][st.loaded ? 1 : 0], vcruise = clamp(st.vedge, C.vmin, vmax);
      var stop = st.end === 'stop', vend = stop ? C.vmin : Math.min(clamp(st.vnext, C.vmin, vmax), vcruise);
      var v = 0, s = 0, t = 0, braking = false, over = false, brakeS = null, slow = 0, pts = [[0, 0]];
      for (var i = 0; i < 400000; i++) {
        var rem = st.L - s;
        if (stop && !over && rem < C.dpre) over = true;
        if (over) {
          v = Math.max(v - C.astop * C.ts, 0);
        } else {
          var d = v / C.dec * (v + vend) / 2;
          if (!braking && (stop ? rem - C.dstop : rem) < d) { braking = true; brakeS = s; }
          var vlim = braking ? vend : vcruise;
          if (v < vlim) v = Math.min(v + C.acc * C.ts, vlim);
          else if (v > vlim) v = Math.max(v - C.dec * C.ts, vlim);
        }
        s += v * C.ts; t += C.ts;
        if (!over && v === C.vmin) slow += C.ts;
        pts.push([s, v]);
        if ((over && v === 0) || (!stop && s >= st.L)) break;
      }
      return { pts: pts, vmax: vmax, vcruise: vcruise, vend: vend, stop: stop, brakeS: brakeS, t: t, slow: slow };
    }
    function draw() {
      var r = simulate(), vtop = Math.max(r.vcruise, 200) * 1.12;
      function PX(s) { return X0 + (X1 - X0) * s / st.L; }
      function PY(v) { return Y0 - (Y0 - Y1) * v / vtop; }
      while (g.firstChild) g.removeChild(g.firstChild);
      if (r.stop) {
        g.appendChild(S('rect', { x: PX(st.L - C.dstop), y: Y1, width: PX(st.L) - PX(st.L - C.dstop), height: Y0 - Y1,
                                  class: 'f-accent', opacity: 0.1 }));
        g.appendChild(S('text', { x: PX(st.L - C.dstop / 2), y: Y1 + 14, 'text-anchor': 'middle', 'font-size': 11 },
          ['final approach']));
      }
      [[0, '0'], [C.vmin, 'v_min ' + C.vmin], [r.vcruise, 'v_cruise ' + r.vcruise]].forEach(function (y) {
        g.appendChild(S('line', { x1: X0, y1: PY(y[0]), x2: X1, y2: PY(y[0]), class: 's-border', 'stroke-width': 1,
                                  'stroke-dasharray': y[0] ? '4 4' : '' }));
        g.appendChild(S('text', { x: X0 - 6, y: PY(y[0]) + (y[0] === C.vmin ? -3 : 4), 'text-anchor': 'end', class: 'mono',
                                  'font-size': 10.5 }, [y[0] ? String(y[0]) : '0']));
      });
      g.appendChild(S('line', { x1: X0, y1: Y0, x2: X0, y2: Y1, class: 's-muted', 'stroke-width': 1.2 }));
      g.appendChild(S('line', { x1: X0, y1: Y0, x2: X1, y2: Y0, class: 's-muted', 'stroke-width': 1.2 }));
      var step = st.L <= 2000 ? 250 : st.L <= 5000 ? 500 : st.L <= 9000 ? 1000 : 2000;
      for (var x = 0; x <= st.L; x += step) {
        g.appendChild(S('line', { x1: PX(x), y1: Y0, x2: PX(x), y2: Y0 + 5, class: 's-muted', 'stroke-width': 1.2 }));
        g.appendChild(S('text', { x: PX(x), y: Y0 + 19, 'text-anchor': 'middle', class: 'mono', 'font-size': 10.5 }, [String(x)]));
      }
      g.appendChild(S('text', { x: (X0 + X1) / 2, y: Y0 + 40, 'text-anchor': 'middle' }, ['distance along the edge, s (mm)']));
      g.appendChild(S('text', { x: 16, y: (Y0 + Y1) / 2, 'text-anchor': 'middle', transform: 'rotate(-90 16 ' + (Y0 + Y1) / 2 + ')' },
        ['travel speed v (mm/s)']));
      if (r.brakeS !== null) {
        g.appendChild(S('line', { x1: PX(r.brakeS), y1: Y0, x2: PX(r.brakeS), y2: Y1, class: 's-primary', 'stroke-width': 1.4,
                                  'stroke-dasharray': '5 4' }));
        g.appendChild(S('text', { x: PX(r.brakeS) - 6, y: Y1 + 14, 'text-anchor': 'end', 'font-size': 11 }, ['braking starts']));
      }
      g.appendChild(S('polyline', { points: r.pts.map(function (p) { return fmt(PX(Math.min(p[0], st.L)), 1) + ',' + fmt(PY(p[1]), 1); }).join(' '),
                                    class: 'f-none s-ink', 'stroke-width': 2.6, 'stroke-linejoin': 'round' }));
      cC.v.innerHTML = r.vcruise + ' <small>mm/s (cap ' + r.vmax + ')</small>';
      cB.v.innerHTML = r.brakeS === null ? '<small>never</small>'
        : fmt(st.L - r.brakeS, 0) + ' <small>mm before the node</small>';
      cT.v.innerHTML = fmt(r.t, 1) + ' <small>s</small>';
      cS.v.innerHTML = fmt(r.slow, 1) + ' <small>s</small>';
    }
    draw();
  };

  // ------------------------------------------------------------------ start
  Array.prototype.forEach.call(document.querySelectorAll('figure.widget'), function (fig) {
    var fn = W[fig.dataset.widget];
    fig.innerHTML = '';
    if (!fn) { fig.textContent = 'Unknown figure: ' + fig.dataset.widget; return; }
    try { fn(fig); } catch (err) { fig.textContent = 'This figure failed to draw: ' + err.message; }
  });
})();
