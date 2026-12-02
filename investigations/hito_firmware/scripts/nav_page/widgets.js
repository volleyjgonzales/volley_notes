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

  // Arrowheads shared by every figure.
  document.body.appendChild(S('svg', { width: 0, height: 0, style: 'position:absolute', 'aria-hidden': 'true' }, [
    S('defs', {}, [marker('ah-red', 'f-red'), marker('ah-green', 'f-green'), marker('ah-ink', 'f-ink'),
                   marker('ah-accent', 'f-accent'), marker('ah-muted', 'f-muted'), marker('ah-primary', 'f-primary')])
  ]));

  // The AGV as the layout figure draws it (hito_mag_sensors/scripts/draw_layout.py and figkit.py): white
  // body with a blue outline, orange front bumper, two slots at the rear, a chevron pointing forward,
  // four casters and the RFID reader. Local frame: origin at the body centre, +x forward (to the right),
  // +y left (up). K is pixels per millimetre. Dimensions in mm.
  var AGV = {
    L: 3003, W: 1805, caster: [1005, 590], casterD: 200, drive: [905, 76.5], driveSize: [200, 80], rfid: 60,
    sensLen: 193, sensDepth: 20,
    sensors: { front: [1227, 0, 'across'], back: [-1227, 0, 'across'], left: [0, 747, 'along'], right: [0, -747, 'along'] }
  };
  function agvBody(K, opts) {
    opts = opts || {};
    var g = S('g'), L = AGV.L * K, Wd = AGV.W * K;
    function A(o) { if (opts.fixedStroke) o['vector-effect'] = 'non-scaling-stroke'; return o; }
    g.appendChild(S('rect', A({ x: -L / 2, y: -Wd / 2, width: L, height: Wd, rx: 8, class: 'f-card s-strong',
                                'fill-opacity': 0.55, 'stroke-width': 2 })));
    g.appendChild(S('rect', { x: L / 2 - 7, y: -Wd / 2 + 4, width: 7, height: Wd - 8, rx: 2, class: 'f-accent' }));
    [-0.35, 0.35].forEach(function (dy) {
      g.appendChild(S('line', A({ x1: -L / 2 + 8, y1: dy * Wd / 2, x2: -L / 2 + 22, y2: dy * Wd / 2, class: 's-slate',
                                  'stroke-width': 2.5, 'stroke-linecap': 'round' })));
    });
    var cx = 560 * K;
    g.appendChild(S('path', { d: 'M' + (cx - 72 * K) + ',' + (-88 * K) + ' L' + (cx + 88 * K) + ',0 L' + (cx - 72 * K) + ',' + (88 * K) + ' z',
                              class: 'f-strong', opacity: opts.chevronOpacity === undefined ? 1 : opts.chevronOpacity }));
    [1, -1].forEach(function (sx) {
      [1, -1].forEach(function (sy) {
        var x = sx * AGV.caster[0] * K, y = -sy * AGV.caster[1] * K;
        g.appendChild(S('circle', A({ cx: x, cy: y, r: AGV.casterD * K / 2, class: 'f-faint s-slate', 'stroke-width': 1.2 })));
        g.appendChild(S('line', A({ x1: x - 4, y1: y, x2: x + 4, y2: y, class: 's-slate', 'stroke-width': 1 })));
        g.appendChild(S('line', A({ x1: x, y1: y - 4, x2: x, y2: y + 4, class: 's-slate', 'stroke-width': 1 })));
      });
    });
    if (opts.driveWheels) {
      [[1, 1], [-1, -1]].forEach(function (s) {
        var wl = AGV.driveSize[0] * K, ww = AGV.driveSize[1] * K;
        g.appendChild(S('rect', { x: s[0] * AGV.drive[0] * K - wl / 2, y: -s[1] * AGV.drive[1] * K - ww / 2, width: wl,
                                  height: ww, rx: 3, class: 'f-ink' }));
      });
    }
    var r = AGV.rfid * K;
    g.appendChild(S('rect', A({ x: -r / 2, y: -r / 2, width: r, height: r, rx: 1, class: 'f-card s-accent', 'stroke-width': 1.6 })));
    return g;
  }
  // One tape sensor bar in the AGV's local frame.
  function agvSensor(name, K) {
    var s = AGV.sensors[name], across = s[2] === 'across';
    var w = (across ? AGV.sensDepth : AGV.sensLen) * K, h = (across ? AGV.sensLen : AGV.sensDepth) * K;
    return S('rect', { x: s[0] * K - w / 2, y: -s[1] * K - h / 2, width: w, height: h, rx: 1 });
  }
  // A coordinate frame: red x axis, green y axis, as in the layout figure. Angles are counter-clockwise.
  function frameTriad(parent, xLabel, yLabel) {
    function label(parts) {
      return S('text', { class: 'mono strong', 'font-size': 12 },
        [S('tspan', { 'font-style': 'italic' }, [parts[0]]), S('tspan', { 'baseline-shift': 'sub', 'font-size': 9 }, [parts[1] || ''])]);
    }
    var x = S('line', { class: 's-red', 'stroke-width': 2.4, 'marker-end': 'url(#ah-red)' });
    var y = S('line', { class: 's-green', 'stroke-width': 2.4, 'marker-end': 'url(#ah-green)' });
    var o = S('circle', { r: 3.5, class: 'f-ink' }), xl = label(xLabel), yl = label(yLabel);
    xl.setAttribute('class', 'mono strong f-red'); yl.setAttribute('class', 'mono strong f-green');
    [x, y, o, xl, yl].forEach(function (e) { parent.appendChild(e); });
    return {
      set: function (ox, oy, ang, len) {
        var c = Math.cos(ang), s = Math.sin(ang);
        var xe = [ox + len * c, oy - len * s], ye = [ox - len * s, oy - len * c];
        x.setAttribute('x1', ox); x.setAttribute('y1', oy); x.setAttribute('x2', xe[0]); x.setAttribute('y2', xe[1]);
        y.setAttribute('x1', ox); y.setAttribute('y1', oy); y.setAttribute('x2', ye[0]); y.setAttribute('y2', ye[1]);
        o.setAttribute('cx', ox); o.setAttribute('cy', oy);
        xl.setAttribute('x', xe[0] + 9 * c - 4); xl.setAttribute('y', xe[1] - 9 * s + 4);
        yl.setAttribute('x', ye[0] - 9 * s - 4); yl.setAttribute('y', ye[1] - 9 * c + 4);
      }
    };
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

  // ------------------------------------------------------------------ CAN frame bit fields
  W['can-frame'] = function (fig) {
    var SENSORS = [['front', 0x21], ['back', 0x22], ['left', 0x23], ['right', 0x24]];
    var st = { id: 0x21, dlc: 4, b: [0, 2, 0, 12] };
    var CW = 17, CH = 34, Y0 = 96, BG = 8;
    var xId = 20, xLen = xId + 11 * CW + 14, xData = xLen + 4 * CW + 24;
    function byteX(k) { return xData + k * (8 * CW + BG); }

    fig.appendChild(H('h4', {}, 'One sensor frame, bit by bit'));
    fig.appendChild(H('p', { class: 'lede' }, 'The boxes are the bits the program receives, in the order they arrive. ' +
      'Thick lines separate the fields. Click a data bit to flip it, or use the controls, and read the decoding below.'));

    var svg = S('svg', { viewBox: '0 0 900 236', role: 'img',
                         'aria-label': 'A tape sensor CAN frame drawn as bit boxes: identifier, length and four data bytes' });
    var FIELD = ['f-slate', 'f-accent', 'f-primary', 'f-primary'];
    function group(x, n, cls, title, onClick) {
      var cells = [];
      for (var i = 0; i < n; i++) {
        var r = S('rect', { x: x + i * CW, y: Y0, width: CW, height: CH, class: cls + ' s-muted', 'stroke-width': 0.7 });
        var d = S('text', { x: x + i * CW + CW / 2, y: Y0 + CH / 2 + 5, 'text-anchor': 'middle', class: 'mono', 'font-size': 13 });
        if (onClick) {
          (function (bit) {
            r.style.cursor = 'pointer';
            r.addEventListener('click', function () { onClick(bit); });
          })(n - 1 - i);
        }
        svg.appendChild(r); svg.appendChild(d);
        cells.push({ r: r, d: d });
      }
      var frame = S('rect', { x: x, y: Y0, width: n * CW, height: CH, class: 'f-none s-ink', 'stroke-width': 2.2 });
      frame.style.pointerEvents = 'none';
      svg.appendChild(frame);
      var name = S('text', { x: x + n * CW / 2, y: Y0 - 44, 'text-anchor': 'middle', class: 'strong' }, [title]);
      var hex = S('text', { x: x + n * CW / 2, y: Y0 - 26, 'text-anchor': 'middle', class: 'mono strong', 'font-size': 15 });
      svg.appendChild(name); svg.appendChild(hex);
      return { cells: cells, hex: hex, frame: frame, name: name };
    }
    function brace(x1, x2, y, label, sub) {
      svg.appendChild(S('path', { d: 'M' + x1 + ',' + (y - 5) + ' V' + y + ' H' + x2 + ' V' + (y - 5), class: 'f-none s-muted', 'stroke-width': 1.4 }));
      svg.appendChild(S('text', { x: (x1 + x2) / 2, y: y + 16, 'text-anchor': 'middle', class: 'strong' }, [label]));
      if (sub) svg.appendChild(S('text', { x: (x1 + x2) / 2, y: y + 31, 'text-anchor': 'middle', 'font-size': 11 }, [sub]));
    }
    var gId = group(xId, 11, 'f-faint', 'identifier, 11 bits'), gLen = group(xLen, 4, 'f-faint', 'length, 4 bits');
    var gB = [0, 1, 2, 3].map(function (k) {
      var g = group(byteX(k), 8, FIELD[k], 'data byte ' + k, function (bit) { st.b[k] ^= (1 << bit); sync(); draw(); });
      for (var i = 0; i < 8; i++) {
        svg.appendChild(S('text', { x: byteX(k) + i * CW + CW / 2, y: Y0 - 6, 'text-anchor': 'middle', class: 'mono', 'font-size': 8.5 },
          [String(7 - i)]));
      }
      return g;
    });
    svg.appendChild(S('text', { x: xData - 6, y: Y0 - 6, 'text-anchor': 'end', 'font-size': 8.5 }, ['bit']));
    var by = Y0 + CH + 16;
    brace(xId, xId + 11 * CW, by, 'which sensor');
    brace(xLen, xLen + 4 * CW, by, 'data bytes');
    brace(byteX(0), byteX(0) + 8 * CW, by, 'sensor status', '0 = normal');
    brace(byteX(1), byteX(1) + 8 * CW, by, 'strip status', 'one bit per strip');
    brace(byteX(2), byteX(3) + 8 * CW, by, 'position of the selected strip', 'one signed 16-bit number in mm, high byte first');
    ['R', 'M', 'L'].forEach(function (c, i) {
      svg.appendChild(S('text', { x: byteX(1) + (5 + i) * CW + CW / 2, y: Y0 + CH + 11, 'text-anchor': 'middle', class: 'mono strong f-accent-text',
                                  'font-size': 10 }, [c]));
    });
    svg.appendChild(S('text', { x: 20, y: 224, 'font-size': 11 },
      ['R, M, L: the bits for the right, middle and left strip. Arrival order is left to right. The bits a CAN controller adds for ' +
       'arbitration and error checking are left out.']));
    fig.appendChild(svg);

    // controls
    var sPos = slider({ label: 'Position in bytes 2 and 3', min: -75, max: 75, step: 1, value: 12, unit: 'mm',
                        on: function (x) { var u = x & 0xFFFF; st.b[2] = u >> 8; st.b[3] = u & 0xFF; draw(); } });
    function check(id, label, get, set) {
      var c = H('input', { type: 'checkbox', id: id });
      c.addEventListener('change', function () { set(c.checked); draw(); });
      c.sync = function () { c.checked = get(); };
      return { el: H('label', { for: id }, [c, ' ' + label]), c: c };
    }
    var cks = [
      check('cf-l', 'left strip', function () { return !!(st.b[1] & 1); }, function (on) { st.b[1] = on ? st.b[1] | 1 : st.b[1] & ~1; }),
      check('cf-m', 'middle strip', function () { return !!(st.b[1] & 2); }, function (on) { st.b[1] = on ? st.b[1] | 2 : st.b[1] & ~2; }),
      check('cf-r', 'right strip', function () { return !!(st.b[1] & 4); }, function (on) { st.b[1] = on ? st.b[1] | 4 : st.b[1] & ~4; }),
      check('cf-e', 'sensor error', function () { return st.b[0] !== 0; }, function (on) { st.b[0] = on ? 1 : 0; }),
      check('cf-s', 'only 3 data bytes', function () { return st.dlc !== 4; }, function (on) { st.dlc = on ? 3 : 4; })
    ];
    function sync() {
      cks.forEach(function (k) { k.c.sync(); });
      var v = (st.b[2] << 8) | st.b[3]; if (v > 32767) v -= 65536;
      sPos.set(clamp(v, -75, 75));
    }
    function preset(label, dlc, b) {
      return H('button', { type: 'button', class: 'btn', onclick: function () { st.dlc = dlc; st.b = b.slice(); sync(); draw(); } }, label);
    }
    fig.appendChild(H('div', { class: 'controls' }, [
      select('Sensor', SENSORS.map(function (s) { return [String(s[1]), s[0] + ' (0x0' + s[1].toString(16) + ')']; }), String(st.id),
        function (x) { st.id = parseInt(x, 10); draw(); }),
      sPos.el
    ]));
    fig.appendChild(H('div', { class: 'row' }, cks.map(function (k) { return k.el; })));
    fig.appendChild(H('div', { class: 'row' }, [
      H('span', {}, 'Try:'), preset('+12 mm', 4, [0, 2, 0x00, 0x0C]), preset('−14 mm', 4, [0, 2, 0xFF, 0xF2]),
      preset('Two strips, +5 mm', 4, [0, 6, 0x00, 0x05]), preset('No tape', 4, [0, 0, 0, 0]),
      preset('Sensor error', 4, [1, 2, 0x00, 0x0C]), preset('3-byte frame', 3, [0, 2, 0x00, 0x0C])
    ]));
    var table = H('table', { class: 'readout' });
    fig.appendChild(H('div', { class: 'table-wrap' }, table));
    fig.appendChild(H('p', { class: 'note' }, 'The examples are built from the layout, not captured from a vehicle. ' +
      '"Two strips, +5 mm" is the reading the debug note decoded on AGV 16 when the left sensor picked up a second signal.'));

    function setBits(g, value, n) {
      for (var i = 0; i < n; i++) {
        var bit = (value >> (n - 1 - i)) & 1;
        g.cells[i].d.textContent = String(bit);
        g.cells[i].r.setAttribute('fill-opacity', bit ? 0.5 : 0.14);
        g.cells[i].d.setAttribute('class', 'mono' + (bit ? ' strong' : ''));
      }
    }
    function draw() {
      var name = SENSORS.filter(function (s) { return s[1] === st.id; })[0][0];
      setBits(gId, st.id, 11); gId.hex.textContent = '0x0' + st.id.toString(16);
      setBits(gLen, st.dlc, 4); gLen.hex.textContent = String(st.dlc);
      gB.forEach(function (g, k) {
        var absent = k >= st.dlc;
        setBits(g, st.b[k], 8);
        g.hex.textContent = absent ? 'not sent' : hex2(st.b[k]);
        g.cells.forEach(function (c) {
          c.r.setAttribute('opacity', absent ? 0.25 : 1); c.d.setAttribute('opacity', absent ? 0.25 : 1);
          if (absent) c.d.textContent = '·';
        });
        g.frame.setAttribute('stroke-dasharray', absent ? '5 4' : '');
      });
      var b = st.b, raw = (b[2] << 8) | b[3], val = raw > 32767 ? raw - 65536 : raw;
      var strips = [[1, 'left'], [2, 'middle'], [4, 'right']].filter(function (s) { return b[1] & s[0]; }).map(function (s) { return s[1]; });
      var rows = [];
      rows.push(['Identifier', '0x0' + st.id.toString(16) + ' = ' + st.id, 'the ' + name + ' sensor (config key <code>node_id</code>)']);
      var stored, seen, why;
      if (st.dlc !== 4) {
        rows.push(['Step 1: length', String(st.dlc), 'not 4 <span class="badge warn">stored as "no tape"</span> the remaining steps are skipped']);
        stored = 0; seen = false; why = 'The frame also does not count as a sign of life from the sensor.';
      } else {
        rows.push(['Step 1: length', '4', 'accepted']);
        if (b[0] !== 0) {
          rows.push(['Step 2: byte 0, sensor status', hex2(b[0]), 'not 0 <span class="badge warn">sensor error raised, stored as "no tape"</span>']);
          stored = 0; seen = false; why = 'The frame also does not count as a sign of life from the sensor.';
        } else {
          rows.push(['Steps 2 and 3: byte 0, sensor status', '00', 'normal; the frame counts as a sign of life']);
          var other = (b[1] & ~7) ? ' and unknown bits' : '';
          rows.push(['Step 4: byte 1, strip status', hex2(b[1]) + ' = binary ' + ('0000000' + b[1].toString(2)).slice(-8),
                     b[1] === 0 ? 'no strip <span class="badge warn">stored as "no tape"</span>'
                       : (strips.join(' and ') || 'none of the three') + other + ' <span class="badge ok">tape seen</span>' +
                         (strips.length > 1 ? ' The driver does not notice that there is more than one strip.' : '')]);
          if (b[1] === 0) { stored = 0; seen = false; why = 'Bytes 2 and 3 are not read.'; }
          else {
            rows.push(['Step 5: bytes 2 and 3, position', hex2(b[2]) + ' ' + hex2(b[3]),
                       '256 × ' + b[2] + ' + ' + b[3] + ' = ' + raw + (raw > 32767 ? '; ' + raw + ' − 65536 = ' + val : '') + ' → <b>' +
                       (val > 0 ? '+' : '') + val + ' mm</b>' +
                       (Math.abs(val) > 75 ? ' <span class="badge warn">outside ±75 mm; the driver uses it anyway</span>' : '')]);
            stored = val; seen = true; why = '';
          }
        }
      }
      rows.push(['Step 6: stored by the driver', '<i>m̃</i><sub>n</sub> = ' + stored + ' mm, <i>z</i><sub>n</sub> = ' + (seen ? 1 : 0),
                 (seen ? 'a reading' : 'a "no tape" frame') + (why ? '. ' + why : '')]);
      table.innerHTML = rows.map(function (r) { return '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td><td>' + r[2] + '</td></tr>'; }).join('');
    }
    sync(); draw();
  };

  // ------------------------------------------------------------------ error geometry
  W['error-geometry'] = function (fig) {
    var MODES = {
      forward: { beta: 0, lead: 'front', trail: 'back', pair: 'fb' },
      backward: { beta: 180, lead: 'back', trail: 'front', pair: 'fb' },
      leftside: { beta: 90, lead: 'left', trail: 'right', pair: 'lr' },
      rightside: { beta: -90, lead: 'right', trail: 'left', pair: 'lr' }
    };
    var ELL = { fb: 2454, lr: 1494 }, MMAX = 75, TAPE = 30;
    var K = 0.2, CX = 450, HV = 640, ZM = 5, LR = 86;
    var st = { mode: 'forward', yc: 30, psi: 1.5, round: false };

    fig.appendChild(H('h4', {}, 'From two tape readings to the error: the geometry'));
    fig.appendChild(H('p', { class: 'lede' }, 'Set where the vehicle really is over a straight tape. The figure ' +
      'finds where the tape crosses each sensor bar, then applies the two formulas below and compares the result ' +
      'with what you set.'));

    var svg = S('svg', { viewBox: '0 0 900 ' + HV, role: 'img',
                         'aria-label': 'Plan view of the vehicle over the tape, with the map, edge and AGV frames and two enlarged sensors' });
    var clip = [S('circle', { r: LR }), S('circle', { r: LR })];
    svg.appendChild(S('defs', {}, [S('clipPath', { id: 'eg-clip-0' }, [clip[0]]), S('clipPath', { id: 'eg-clip-1' }, [clip[1]])]));

    // everything that is also shown enlarged goes in the scene
    var scene = S('g', { id: 'eg-scene' });
    var tape = S('rect', { x: -400, width: 1700, height: TAPE * K, class: 'f-tape', opacity: 0.75 });
    var tapeMid = S('line', { x1: -400, x2: 1300, class: 's-muted', 'stroke-width': 1, 'stroke-dasharray': '6 4',
                              'vector-effect': 'non-scaling-stroke' });
    var bodyG = S('g'), sens = {};
    bodyG.appendChild(agvBody(K, { fixedStroke: true, driveWheels: true }));
    Object.keys(AGV.sensors).forEach(function (n) { sens[n] = agvSensor(n, K); bodyG.appendChild(sens[n]); });
    scene.appendChild(tape); scene.appendChild(tapeMid); scene.appendChild(bodyG);
    var pts = [], cross = [];
    for (var i = 0; i < 32; i++) {
      var c = S('circle', { r: 3.2 * K, 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' });
      pts.push(c); scene.appendChild(c);
    }
    svg.appendChild(scene);

    // frames and labels, not enlarged
    var over = S('g');
    svg.appendChild(over);
    var travel = S('text', { x: 884, 'text-anchor': 'end', class: 'strong' }, ['direction of travel →']);
    var tapeLbl = S('text', { x: 884, 'text-anchor': 'end', 'font-size': 11 }, ['tape, with its centre line']);
    function subLabel(base, sb, size) {
      var val = S('tspan', {}, ['']);
      var tx = S('text', { class: 'mono strong', 'font-size': size },
        [S('tspan', { 'font-style': 'italic' }, [base]), S('tspan', { 'baseline-shift': 'sub', 'font-size': size * 0.75 }, [sb]), val]);
      tx.val = val;
      return tx;
    }
    var ycLine = S('line', { class: 's-accent', 'stroke-width': 2.4 }), ycLbl = subLabel('y', 'c', 11.5);
    [travel, tapeLbl, ycLine, ycLbl].forEach(function (e) { over.appendChild(e); });
    var fEdge = frameTriad(over, ['x', 'e'], ['y', 'e']), fMap = frameTriad(over, ['x', 'map'], ['y', 'map']),
        fAgv = frameTriad(over, ['x', ''], ['y', '']);
    var edgeCap = S('text', { 'font-size': 11 }, ['edge frame']), mapCap = S('text', { 'font-size': 11 }, ['map frame']),
        agvCap = S('text', { 'font-size': 11, 'text-anchor': 'end' }, ['AGV frame']);
    [edgeCap, mapCap, agvCap].forEach(function (e) { over.appendChild(e); });

    // two enlargements
    var lens = [0, 1].map(function (i) {
      var lead = S('line', { class: 's-muted', 'stroke-width': 1.2, 'stroke-dasharray': '4 4' });
      over.appendChild(lead);
      var inner = S('g', { 'clip-path': 'url(#eg-clip-' + i + ')' });
      var bg = S('circle', { r: LR, class: 'f-card' });
      var use = S('use', { href: '#eg-scene' });
      var dim = S('line', { class: 's-accent', 'stroke-width': 2.6, 'marker-end': 'url(#ah-accent)' });
      var hit = S('circle', { r: 4.5, class: 'f-accent' });
      inner.appendChild(bg); inner.appendChild(use); inner.appendChild(dim); inner.appendChild(hit);
      var ring = S('circle', { r: LR, class: 'f-none s-primary', 'stroke-width': 2 });
      var cap = S('text', { 'text-anchor': 'middle', class: 'strong', 'font-size': 11.5 });
      var val = subLabel('e', i ? 'y,b' : 'y,f', 13);
      [inner, ring, cap, val].forEach(function (e) { svg.appendChild(e); });
      return { lead: lead, bg: bg, use: use, dim: dim, hit: hit, ring: ring, cap: cap, val: val };
    });
    fig.appendChild(svg);
    fig.appendChild(H('div', { class: 'legend', html:
      '<span><span class="sw" style="color:var(--red)"></span>' + sy('x') + ' axis of a frame</span>' +
      '<span><span class="sw" style="color:var(--green)"></span>' + sy('y') + ' axis of a frame</span>' +
      '<span><span class="sw" style="color:var(--accent)"></span>offsets: ' + sy('y', 'c') + ' at the centre, ' +
      sy('e', 'y,f') + ' and ' + sy('e', 'y,b') + ' in the enlargements</span>' +
      '<span><span class="sw" style="color:var(--tape);border-top-width:6px"></span>tape</span>' }));

    var sY = slider({ label: 'Body centre left of the tape, ' + sy('y', 'c'), min: -75, max: 75, step: 1, value: st.yc, unit: 'mm',
                      on: function (x) { st.yc = x; draw(); } });
    var sP = slider({ label: 'Body turned from the tape, ' + sy('e', 'θ'), min: -6, max: 6, step: 0.1, value: st.psi, digits: 1,
                      unit: '°', on: function (x) { st.psi = x; draw(); } });
    fig.appendChild(H('div', { class: 'controls' }, [
      select('Travel mode', [['forward', 'Forward'], ['backward', 'Backward'], ['leftside', 'Leftside (strafe)'],
                             ['rightside', 'Rightside (strafe)']], st.mode, function (x) { st.mode = x; draw(); }),
      sY.el, sP.el
    ]));
    function preset(label, yc, psi) {
      return H('button', { type: 'button', class: 'btn', onclick: function () {
        st.yc = yc; st.psi = psi; sY.set(yc); sP.set(psi); draw();
      } }, label);
    }
    var rnd = H('input', { type: 'checkbox', id: 'eg-round' });
    rnd.addEventListener('change', function () { st.round = rnd.checked; draw(); });
    fig.appendChild(H('div', { class: 'row' }, [
      H('span', {}, 'Try:'), preset('On the tape', 0, 0), preset('Offset only', 50, 0), preset('Turned only', 0, 3),
      preset('Both', 30, 1.5), preset('Edge of the range', 25, -2.3),
      H('label', { for: 'eg-round' }, [rnd, ' round the readings to 1 mm, as the sensor does'])
    ]));
    var table = H('table', { class: 'readout' });
    fig.appendChild(H('div', { class: 'table-wrap' }, table));
    fig.appendChild(H('p', { class: 'note', html: 'Drawn at the scale of the tracking-law figure, with the AGV as in ' +
      'the layout figure. The two circles are enlarged five times. The edge frame has its origin at the start ' +
      'node of the edge, which is outside the picture; its axes are drawn on the tape. The map frame is drawn ' +
      'turned to show that an edge can run at any heading in the map. Positive offsets are drawn to the left of ' +
      'travel, the convention this page assumes; it was not checked on a vehicle.' }));

    function setLine(l, a, b) {
      l.setAttribute('x1', a[0]); l.setAttribute('y1', a[1]); l.setAttribute('x2', b[0]); l.setAttribute('y2', b[1]);
    }
    function signed(x, n) { return (x > 0 ? '+' : '') + fmt(x, n); }
    function draw() {
      var m = MODES[st.mode], ell = ELL[m.pair], fb = m.pair === 'fb';
      var CY = fb ? 430 : 332, LY = fb ? 104 : 126, LX = fb ? [730, 170] : [790, 110];
      var psi = rad(st.psi), th = psi - rad(m.beta);
      var u = [Math.cos(psi), Math.sin(psi)], n = [-Math.sin(psi), Math.cos(psi)];
      function SX(x) { return CX + x * K; }
      function SY(y) { return CY - y * K; }

      tape.setAttribute('y', CY - TAPE * K / 2);
      tapeMid.setAttribute('y1', CY); tapeMid.setAttribute('y2', CY);
      bodyG.setAttribute('transform', 'translate(' + SX(0) + ',' + SY(st.yc) + ') rotate(' + (-deg(th)) + ')');
      Object.keys(sens).forEach(function (name) {
        var used = name === m.lead || name === m.trail;
        sens[name].setAttribute('class', used ? 'f-primary' : 'f-muted');
        sens[name].setAttribute('opacity', used ? 0.55 : 0.35);
      });
      travel.setAttribute('y', CY - 30); tapeLbl.setAttribute('y', CY + 22);

      // the two sensors in use: centre p, exact offset e along the bar, and the crossing point q
      var r = [1, -1].map(function (sgn, i) {
        var p = [sgn * ell / 2 * u[0], st.yc + sgn * ell / 2 * u[1]];
        var e = p[1] / Math.cos(psi);
        for (var j = 0; j < 16; j++) {
          var t = -75 + 10 * j, q = [p[0] + t * n[0], p[1] + t * n[1]], on = Math.abs(q[1]) <= TAPE / 2;
          pts[i * 16 + j].setAttribute('cx', SX(q[0])); pts[i * 16 + j].setAttribute('cy', SY(q[1]));
          pts[i * 16 + j].setAttribute('class', on ? 'f-accent s-accent' : 'f-card s-primary');
        }
        return { p: p, e: e, shown: st.round ? Math.round(e) : e };
      });

      // frames
      fAgv.set(SX(0), SY(st.yc), th, 300 * K);
      agvCap.setAttribute('x', SX(0) - 10); agvCap.setAttribute('y', SY(st.yc) + (fb ? 24 : -14));
      fEdge.set(40, CY, 0, 54);
      edgeCap.setAttribute('x', 30); edgeCap.setAttribute('y', CY + 38);
      fMap.set(58, HV - 58, rad(-25), 54);
      mapCap.setAttribute('x', 30); mapCap.setAttribute('y', HV - 14);
      setLine(ycLine, [SX(0) + 0.01, CY], [SX(0), SY(st.yc)]);
      ycLbl.setAttribute('x', SX(0) + 12); ycLbl.setAttribute('y', CY + (st.yc >= 0 ? 18 : -10));
      ycLbl.val.textContent = ' = ' + st.yc + ' mm';

      // enlargements, centred on each sensor: 1 px = 1 mm
      r.forEach(function (s, i) {
        var L = lens[i], lx = LX[i], sx = SX(s.p[0]), sy0 = SY(s.p[1]);
        clip[i].setAttribute('cx', lx); clip[i].setAttribute('cy', LY);
        [L.bg, L.ring].forEach(function (c) { c.setAttribute('cx', lx); c.setAttribute('cy', LY); });
        L.use.setAttribute('transform', 'translate(' + lx + ',' + LY + ') scale(' + ZM + ') translate(' + (-sx) + ',' + (-sy0) + ')');
        var qx = lx + ZM * K * (-s.e * n[0]), qy = LY - ZM * K * (-s.e * n[1]);
        setLine(L.dim, [lx, LY], [qx, qy]);
        L.dim.style.display = Math.abs(s.e) < 4 ? 'none' : '';
        L.hit.setAttribute('cx', qx); L.hit.setAttribute('cy', qy);
        var dx = sx - lx, dy = sy0 - LY, dl = Math.hypot(dx, dy);
        setLine(L.lead, [lx + dx / dl * LR, LY + dy / dl * LR], [sx, sy0]);
        var out = Math.abs(s.e) > MMAX;
        // captions sit between the two circles when driving, and under them when strafing
        var tx = fb ? lx + (i ? 1 : -1) * (LR + 12) : lx, anchor = fb ? (i ? 'start' : 'end') : 'middle';
        L.cap.setAttribute('x', tx); L.cap.setAttribute('y', fb ? LY - 6 : LY + LR + 18);
        L.cap.setAttribute('text-anchor', anchor);
        L.cap.textContent = (i ? 'trailing' : 'leading') + ' sensor (' + (i ? m.trail : m.lead) + '), 5×';
        L.val.setAttribute('x', tx); L.val.setAttribute('y', fb ? LY + 14 : LY + LR + 36);
        L.val.setAttribute('text-anchor', anchor);
        L.val.setAttribute('class', 'mono strong' + (out ? ' f-red' : ''));
        L.val.val.textContent = ' = ' + signed(s.shown, st.round ? 0 : 1) + ' mm' + (out ? ' (out of range)' : '');
      });

      // the firmware's two formulas, and the comparison
      var ef = r[0].shown, eb = r[1].shown, e = (ef + eb) / 2, psiC = deg(Math.atan2(ef - eb, ell));
      var out = Math.abs(r[0].e) > MMAX || Math.abs(r[1].e) > MMAX;
      table.innerHTML =
        '<tr><td>Set here, in the edge frame</td><td>' + sy('y', 'c') + ' = ' + fmt(st.yc, 1) + ' mm</td><td>' + sy('e', 'θ') + ' = ' + fmt(st.psi, 2) + '°</td></tr>' +
        '<tr><td>Offsets along the two bars</td><td>' + sy('e', 'y,f') + ' = ' + signed(ef, 2) + ' mm</td><td>' + sy('e', 'y,b') + ' = ' + signed(eb, 2) + ' mm' +
          (out ? '<span class="badge warn">beyond ±75 mm: a sensor loses the tape</span>' : '') + '</td></tr>' +
        '<tr><td>Readings the driver returns</td><td><i>m̄</i><sub>lead</sub> = ' + signed(ef, 2) + ' mm</td><td><i>m̄</i><sub>trail</sub> = ' + signed(-eb, 2) + ' mm</td></tr>' +
        '<tr><td>Formula: ' + sy('e', 'y') + ' = ½(' + sy('e', 'y,f') + ' + ' + sy('e', 'y,b') + ')</td><td>' + sy('e', 'y') + ' = ' + fmt(e, 3) + ' mm</td><td>' + sy('e', 'y') + ' − ' + sy('y', 'c') + ' = ' +
          signed(e - st.yc, 3) + ' mm</td></tr>' +
        '<tr><td>Formula: ' + sy('e', 'θ') + ' = atan2(' + sy('e', 'y,f') + ' − ' + sy('e', 'y,b') + ', ' + sy('ℓ') + ')</td><td>' + sy('e', 'θ') + ' = ' + fmt(psiC, 3) + '°</td><td>difference = ' +
          signed(psiC - st.psi, 3) + '°</td></tr>' +
        '<tr><td>Sensor spacing</td><td>' + sy('ℓ') + ' = ' + ell + ' mm</td><td>' + m.lead + ' and ' + m.trail + ' sensors</td></tr>';
    }
    draw();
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
    var bodyG = agvBody(K, { chevronOpacity: 0.22 });
    bodyG.setAttribute('transform', 'translate(' + CX + ',' + CY + ')');
    svg.appendChild(bodyG);
    svg.appendChild(S('text', { x: X(AL / 2) - 14, y: Y(AW / 2) + 18, 'text-anchor': 'end' }, ['front']));
    frameTriad(svg, ['x', ''], ['y', '']).set(CX, CY, 0, 300 * K);
    var SENS = { front: [1227, 0, 1], back: [-1227, 0, 1], left: [0, 747, 0], right: [0, -747, 0] }, sens = {};
    Object.keys(SENS).forEach(function (n) {
      var s = SENS[n];
      sens[n] = agvSensor(n, K);
      sens[n].setAttribute('transform', 'translate(' + CX + ',' + CY + ')');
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
    var dotLbl = [offLbl('y,f'), offLbl('y,b')];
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
      '<span><span class="sw" style="color:var(--primary)"></span>slide, ' + sy('c', 'y') + ' <b>d</b>(' + sy('β') + ' − ' + sy('e', 'θ') + ' − 90°)</span>' +
      '<span><span class="sw" style="color:var(--accent)"></span>rotate, ±' + sy('c', 'θ') + ' <b>ŷ</b></span>' +
      '<span><span class="sw" style="color:var(--ink)"></span>sum, <b>w</b><sub>f</sub> and <b>w</b><sub>b</sub></span>' +
      '<span><span class="sw" style="color:var(--tape);border-top-width:6px"></span>tape</span>' }));

    var sEf = slider({ label: 'Offset at the leading sensor, ' + sy('e', 'y,f'), min: -75, max: 75, step: 1, value: st.ef,
                       unit: 'mm', on: function (x) { st.ef = x; draw(); } });
    var sEb = slider({ label: 'Offset at the trailing sensor, ' + sy('e', 'y,b'), min: -75, max: 75, step: 1, value: st.eb,
                       unit: 'mm', on: function (x) { st.eb = x; draw(); } });
    var sDe = slider({ label: 'Change in ' + sy('e', 'y') + ' since the last tick, before its limit', min: -20, max: 20,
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
     ['demax', 'Δ' + sy('e', 'y,max') + ', mm', 1], ['cdmax', sy('c', 'y,max'), 0.05], ['cpmax', sy('c', 'θ,max'), 0.05],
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
      'looking along the travel direction. The signs were not checked on a vehicle. The AGV is drawn as in the ' +
      'layout figure, with its frame at the body centre (red ' + sy('x') + ' forward, green ' + sy('y') + ' left). The ' +
      'two drive wheels are drawn on the centre line at ±' + sy('ρ') + ', as the code models them. Angles are shown wrapped to ±180°. Before ' +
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
        wheels[k].lbl.setAttribute('y', (m.pair === 'fb') ? oy + 80 : oy + (dB[1] > 0 ? 34 : -24));
      });
      function clampNote(d) { return Math.abs(d) > P.dmax ? '<span class="badge warn">driver clamps to ±' + P.dmax + '°</span>' : ''; }
      table.innerHTML =
        '<tr><td>Measurement <b>y</b></td><td>' + sy('e', 'y,f') + ' = ' + st.ef + ' mm</td><td>' + sy('e', 'y,b') + ' = ' + st.eb + ' mm</td></tr>' +
        '<tr><td>Error <b>e</b></td><td>' + sy('e', 'y') + ' = ' + fmt(e, 1) + ' mm</td><td>' + sy('e', 'θ') + ' = ' + fmt(psi, 2) + '°</td></tr>' +
        '<tr><td>Step 1</td><td>Δ' + sy('e', 'y,k') + ' = ' + fmt(de, 1) + ' mm' + lim(de !== st.de) + '</td><td></td></tr>' +
        '<tr><td>Step 2, before limits <b>r</b></td><td>' + sy('r', 'y') + ' = ' + fmt(rd, 3) + '</td><td>' + sy('r', 'θ') + ' = ' + fmt(rp, 3) + '</td></tr>' +
        '<tr><td>Step 3, after limits <b>c</b></td><td>' + sy('c', 'y') + ' = ' + fmt(cd, 3) + lim(cd !== rd) + '</td><td>' + sy('c', 'θ') + ' = ' + fmt(cp, 3) + lim(cp !== rp) + '</td></tr>' +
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
