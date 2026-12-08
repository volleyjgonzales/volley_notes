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
  // The target travel speed: v with a bar and the subscript t, for the travel axis.
  var VT = '<i>v\u0304</i><sub>t</sub>';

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
    figCaption(fig, 'The four phases the navigation goes through on every edge, from left to right. It first stops, rotates in place ' +
      'to the new heading and sets the wheels. It then follows the tape under the tracking law and the speed ramp. ' +
      'Near the end it brakes to a stop on the end tag, still tracking. Last it marks the edge complete and releases ' +
      'it. The names in bold are the phase names in the code.');
  };

  // ------------------------------------------------------------------ sensor bar
  W['sensor-bar'] = function (fig) {
    var MMAX = 75, PITCH = 10, N = 16, BODY = 193, DEPTH = 20, Z = 3.4, CX = 450;
    var st = { t: 12, w: 30 };

    fig.appendChild(H('h4', {}, 'One sensor bar: what it sends for a given tape position'));

    var svg = S('svg', { viewBox: '0 0 900 236', role: 'img',
                         'aria-label': 'A sensor bar with 16 sensing points over a strip of magnetic tape' });
    svg.style.touchAction = 'pan-y';
    svg.style.cursor = 'ew-resize';
    svg.setAttribute('data-nopan', '1');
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
    figCaption(fig, 'One sensor bar seen from above, with its 16 sensing points and the tape under it. Drag the tape or use the ' +
      'slider to move it. The bar reports where the tape centre is along its length, as a whole number of ' +
      'millimetres. The cards follow that reading on its way to the program: the position you set, the number the ' +
      'sensor sends, the four bytes of the CAN frame, and the value the driver stores.');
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
        'Take it from Figure ' + document.getElementById('fig-sensor-bar').dataset.figNo),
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
    figCaption(fig, 'The driver\'s filter on a time line. The boxes are the last frames from one sensor, newest on the right, and the ' +
      'marks under them are the navigation ticks. At each tick the driver sorts its window of five frames by size, ' +
      'drops the smallest and the largest and averages the middle three; that average plus the offset is what the ' +
      'navigation gets. Each button adds one frame and moves the older frames left. Try one spike, then several ' +
      '"no tape" frames in a row.');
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
    figCaption(fig, 'One frame from a tape sensor, drawn as the bits the program receives, in the order they arrive. Thick lines ' +
      'separate the fields. Click a data bit to flip it, or use the controls, and the table under them decodes the ' +
      'frame the way the driver does.');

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
    figCaption(fig, 'The vehicle over a straight tape, seen from above. You set where the vehicle really is: how far its centre is ' +
      'from the tape and how far it is turned. The figure finds where the tape crosses the leading and the trailing ' +
      'sensor bar, which are the two readings the code gets. It then applies the two formulas below to those ' +
      'readings and compares the errors they give with what you set.');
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
    fig.appendChild(H('p', { class: 'note', html: 'Drawn at the scale of ' + figRef('tracking-law') + ', with the AGV as in ' +
      figRef('agv-mag-sensor-layout') + '. The two circles are enlarged five times. The edge frame has its origin at the start ' +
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

  // ------------------------------------------------------------------ wheel vectors (step 4)
  W['wheel-vectors'] = function (fig) {
    var P = { kp: 0.005, ka: 0.08, cymax: 0.4, ctmax: 0.3 };
    var BETA = { forward: 0, backward: 180, leftside: 90, rightside: -90 };
    var st = { mode: 'forward', ey: 40, et: 10, step: 1 };
    // The picture is built up in N steps; step ALL shows everything at full strength. STEP_OF says in which
    // step each piece first appears, and FOCUS which pieces a step is about: the others are drawn faint.
    var N = 8, ALL = 9;
    var STEP_OF = { band: 1, edge: 1, bx: 1, by: 1, ey: 3, dir: 2, beta: 2, et: 3, travel: 4, slide: 5, body: 5, rot: 6, yaw: 6, sum: 7, delta: 8 };
    var FOCUS = { 1: ['band', 'edge', 'bx', 'by'], 2: ['bx', 'dir', 'beta'], 3: ['band', 'edge', 'dir', 'et', 'ey'], 4: ['travel'],
                  5: ['band', 'ey', 'edge', 'travel', 'slide', 'body'], 6: ['by', 'body', 'rot', 'yaw'], 7: ['body', 'rot', 'sum'], 8: ['bx', 'sum', 'delta'] };
    // The picture is in the edge frame: the tape lies flat and travel is to the right, whatever the travel
    // mode. It has two parts. Left: the AGV over the tape. Right, inside the frame ZM: the body centre
    // enlarged, where the arrows are built, all starting at ORG.
    var WV = 1040, HV = 560, U = 200;
    var ZM = [436, 8, 1032, 552], ORG = [690, 288];
    // the AGV: where the body centre is when it is on the tape, pixels per mm, pixels per unit of v, wheel
    // distance in mm, how much the offset is enlarged, the radius of the lens, and a speed for the examples
    var AC = [232, 270], KA = 0.113, UA = 64, RHO = 876, EX = 4, LENS = 34, VREF = 400;
    // in the enlarged view: pixels per mm between the body centre and the tape
    var SE = 1.4;

    fig.appendChild(H('h4', {}, 'The law as arrows: from the body\'s motion to the wheels'));

    var chips = [], capT = H('strong', {}), capP = H('p', {});
    function go(k) { st.step = clamp(k, 1, ALL); draw(); }
    var back = H('button', { type: 'button', class: 'btn', onclick: function () { go(st.step - 1); } }, '‹ Back');
    var next = H('button', { type: 'button', class: 'btn', onclick: function () { go(st.step + 1); } }, 'Next ›');
    for (var ci = 1; ci <= ALL; ci++) {
      chips.push(H('button', { type: 'button', class: 'btn step-btn', 'data-step': ci, title: ci === ALL ? 'Show everything' : 'Step ' + ci,
                               onclick: function () { go(parseInt(this.getAttribute('data-step'), 10)); } }, ci === ALL ? 'All' : String(ci)));
    }
    fig.appendChild(H('div', { class: 'stepper' }, [
      H('div', { class: 'row' }, [H('span', {}, 'Build it up:'), back].concat(chips, [next, H('span', { class: 'key-hint' }, 'or the ← and → keys')])),
      H('div', { class: 'step-cap', 'aria-live': 'polite' }, [capT, capP])
    ]));

    var svg = S('svg', { viewBox: '0 0 ' + WV + ' ' + HV, role: 'img',
                         'aria-label': 'The AGV over the tape, and an enlarged view of its centre: the unit vectors of the edge and the body, the target velocity of the body, the part added by turning, and the target velocity at each wheel' });
    function mk(tag, attrs, kids) { var e = S(tag, attrs, kids); svg.appendChild(e); return e; }

    // ---- left: the AGV over the tape
    mk('line', { class: 's-tape', 'stroke-width': 6, opacity: 0.75, x1: 6, y1: AC[1], x2: 426, y2: AC[1] });
    var A = { agv: agvBody(KA, { chevronOpacity: 0.22 }) };
    svg.appendChild(A.agv);
    A.front = mk('text', { class: 'halo', 'text-anchor': 'middle', 'font-size': 12 }, ['front']);
    A.off = mk('line', { class: 's-accent', 'stroke-width': 2 });
    A.offDot = mk('circle', { r: 3, class: 'f-accent', cx: AC[0], cy: AC[1] });
    A.x = mk('line', { class: 's-red', 'stroke-width': 1.5, 'marker-end': 'url(#ah-red)' });
    A.y = mk('line', { class: 's-green', 'stroke-width': 1.5, 'marker-end': 'url(#ah-green)' });
    A.dot = mk('circle', { r: 2.6, class: 'f-ink' });
    A.xaxis = mk('line', { class: 's-red', 'stroke-width': 1.2, 'stroke-dasharray': '5 4', opacity: 0.7 });
    ['f', 'b'].forEach(function (k) {
      A['r' + k] = mk('line', { class: 's-ink', 'stroke-width': 2, 'marker-end': 'url(#ah-ink)' });
      A['wheel' + k] = mk('g', {}, [S('rect', { x: -17, y: -6, width: 34, height: 12, rx: 3, class: 'f-ink', opacity: 0.85 })]);
    });
    ['f', 'b'].forEach(function (k) {
      A['bv' + k] = mk('line', { class: 's-strong', 'stroke-width': 2.4, 'marker-end': 'url(#ah-strong)' });
      A['wr' + k] = mk('line', { class: 's-accent', 'stroke-width': 2.6, 'marker-end': 'url(#ah-accent)' });
      A['sum' + k] = mk('line', { class: 's-ink', 'stroke-width': 2.8, 'marker-end': 'url(#ah-ink)' });
    });
    A.yaw = mk('path', { class: 'f-none s-accent', 'stroke-width': 2.2, 'marker-end': 'url(#ah-accent)' });
    // each wheel's steering angle: from a line along the body's front to the wheel's target velocity
    ['f', 'b'].forEach(function (k) {
      A['dx' + k] = mk('line', { class: 's-red', 'stroke-width': 1.4, 'stroke-dasharray': '4 3' });
      A['da' + k] = mk('path', { class: 'f-none s-ink', 'stroke-width': 1.5 });
    });
    // the lens over the body centre, and the frame it is enlarged into
    A.lead = [-1, 1].map(function () {
      return mk('line', { class: 's-muted', 'stroke-width': 1, 'stroke-dasharray': '3 4', opacity: 0.8 });
    });
    A.lens = mk('circle', { r: LENS, class: 'f-none s-muted', 'stroke-width': 1.4, 'stroke-dasharray': '3 4' });
    mk('rect', { x: ZM[0], y: ZM[1], width: ZM[2] - ZM[0], height: ZM[3] - ZM[1], rx: 10, class: 'f-none s-muted',
                 'stroke-width': 1.2, 'stroke-dasharray': '3 4', opacity: 0.8 });
    mk('text', { class: 'halo', x: 12, y: ZM[1] + 24, 'font-size': 13.5, 'font-weight': 600 }, ['The AGV over the tape']);
    var zmTitle = mk('text', { x: ZM[0] + 14, y: ZM[1] + 24, 'font-size': 13.5, 'font-weight': 600 },
                     ['Enlarged: the body centre, with every arrow drawn from it']);
    // the edge frame, fixed to the tape
    var EO = [20, AC[1]];
    mk('line', { class: 's-ink', 'stroke-width': 1.8, 'marker-end': 'url(#ah-ink)', x1: EO[0], y1: EO[1], x2: EO[0] + 34, y2: EO[1] });
    mk('line', { class: 's-ink', 'stroke-width': 1.8, 'marker-end': 'url(#ah-ink)', x1: EO[0], y1: EO[1], x2: EO[0], y2: EO[1] - 34 });
    mk('circle', { cx: EO[0], cy: EO[1], r: 3, class: 'f-ink' });
    var offNote = mk('text', { class: 'halo', x: 12, y: 530, 'font-size': 12 });
    mk('text', { class: 'halo', x: 12, y: 547, 'font-size': 12 }, ['The heading error is drawn at its true angle.']);

    // ---- right: the enlarged view
    var band = mk('line', { class: 's-tape', 'stroke-width': 24, opacity: 0.5 });
    var wedgeB = mk('path', { class: 'f-ink' }), wedgeE = mk('path', { class: 'f-ink' });
    var L = {
      tape: mk('line', { class: 's-ink', 'stroke-width': 1.2, 'stroke-dasharray': '8 5' }),
      ey: mk('line', { class: 's-accent', 'stroke-width': 2.2, 'marker-end': 'url(#ah-accent)' }),
      xe: mk('line', { class: 's-ink', 'stroke-width': 1.8, 'marker-end': 'url(#ah-ink)' }),
      ye: mk('line', { class: 's-ink', 'stroke-width': 1.8, 'marker-end': 'url(#ah-ink)' }),
      x: mk('line', { class: 's-red', 'stroke-width': 1.8, 'marker-end': 'url(#ah-red)' }),
      y: mk('line', { class: 's-green', 'stroke-width': 1.8, 'marker-end': 'url(#ah-green)' }),
      dir: mk('line', { class: 's-muted', 'stroke-width': 2, 'marker-end': 'url(#ah-muted)' }),
      arcB: mk('path', { class: 'f-none s-ink', 'stroke-width': 1.6 }),
      arcE: mk('path', { class: 'f-none s-ink', 'stroke-width': 1.6 }),
      arcDF: mk('path', { class: 'f-none s-ink', 'stroke-width': 1.6 }),
      arcDB: mk('path', { class: 'f-none s-ink', 'stroke-width': 1.6 }),
      travel: mk('line', { class: 's-muted', 'stroke-width': 2.8, 'stroke-dasharray': '7 4', 'marker-end': 'url(#ah-muted)' }),
      slide: mk('line', { class: 's-primary', 'stroke-width': 3, 'marker-end': 'url(#ah-primary)' }),
      body: mk('line', { class: 's-strong', 'stroke-width': 3.4, 'marker-end': 'url(#ah-strong)' }),
      rotF: mk('line', { class: 's-accent', 'stroke-width': 3, 'marker-end': 'url(#ah-accent)' }),
      rotB: mk('line', { class: 's-accent', 'stroke-width': 3, 'marker-end': 'url(#ah-accent)' }),
      sumF: mk('line', { class: 's-ink', 'stroke-width': 3.4, 'marker-end': 'url(#ah-ink)' }),
      sumB: mk('line', { class: 's-ink', 'stroke-width': 3.4, 'marker-end': 'url(#ah-ink)' })
    };
    // a dot where each angle starts, and a circle where each arrow starts
    var D = {
      beta: mk('circle', { r: 3.2, class: 'f-ink' }), et: mk('circle', { r: 3.2, class: 'f-ink' }),
      df: mk('circle', { r: 3.2, class: 'f-ink' }), db: mk('circle', { r: 3.2, class: 'f-ink' }),
      ey: mk('circle', { r: 3.2, class: 'f-accent' }),
      slide: mk('circle', { r: 5.5, class: 'f-none s-primary', 'stroke-width': 1.8 }),
      rot: mk('circle', { r: 5.5, class: 'f-none s-accent', 'stroke-width': 1.8 })
    };
    var dot = mk('circle', { r: 5.5, class: 'f-card s-ink', 'stroke-width': 1.8 });

    // a label made of plain, bold, italic and subscript pieces
    function mtext(parts, cls, size) {
      var tx = S('text', { class: cls + ' halo', 'font-size': size || 15, 'text-anchor': 'middle' }), low = false;
      parts.forEach(function (pc) {
        var a = {};
        if (pc[1] === 'b') a['font-weight'] = 700;
        if (pc[1] === 'i' || pc[1] === 's') a['font-style'] = 'italic';
        if (pc[1] === 's') { a['font-size'] = (size || 15) * 0.74; if (!low) a.dy = 3.5; low = true; }
        else if (low) { a.dy = -3.5; low = false; }
        tx.appendChild(S('tspan', a, [pc[0]]));
      });
      if (low) tx.appendChild(S('tspan', { dy: -3.5 }, ['']));
      svg.appendChild(tx);
      return tx;
    }
    var XH = 'x̂', YH = 'ŷ', TH = 't̂', ZH = 'ẑ', VB = 'v̄', WB = 'ω̄';
    var bVal = S('tspan', {}, ['']), eVal = S('tspan', {}, ['']), tVal = S('tspan', {}, ['']);
    var dfVal = S('tspan', {}, ['']), dbVal = S('tspan', {}, ['']), eyVal = S('tspan', {}, ['']);
    var T = {
      xe: mtext([[XH, 'b'], ['e', 's'], [', along the tape', '']], 'f-ink'),
      ye: mtext([[YH, 'b'], ['e', 's'], [', left of the tape', '']], 'f-ink'),
      x: mtext([[XH, 'b'], [', front', '']], 'f-red'),
      y: mtext([[YH, 'b'], [', left side', '']], 'f-green'),
      dir: mtext([[TH, 'b'], [', travel axis', '']], 'f-muted', 16),
      travel: mtext([['travel, ', ''], [TH, 'b']], 'f-muted', 16),
      slide: mtext([['slide, −', ''], ['k', 'i'], ['p', 's'], [' ', ''], ['e', 'i'], ['y', 's'], [' ', ''], [YH, 'b'], ['e', 's']], 'f-primary'),
      body: mtext([[VB, 'b'], [', body centre', '']], 'f-strong', 16),
      rotF: mtext([[WB + ' ', ''], [ZH, 'b'], [' × ', ''], ['r', 'b'], ['f', 's']], 'f-accent'),
      rotB: mtext([[WB + ' ', ''], [ZH, 'b'], [' × ', ''], ['r', 'b'], ['b', 's']], 'f-accent'),
      sumF: mtext([[VB, 'b'], ['f', 's'], [', front wheel', '']], 'f-ink', 16),
      sumB: mtext([[VB, 'b'], ['b', 's'], [', back wheel', '']], 'f-ink', 16),
      beta: mtext([['β', 'i']], 'f-ink', 16),
      et: mtext([['e', 'i'], ['θ', 's']], 'f-ink', 16),
      band: mtext([['the tape', '']], 'f-muted'),
      eyZ: mtext([['e', 'i'], ['y', 's']], 'f-accent-text', 16),
      axe: mtext([[XH, 'b'], ['e', 's']], 'f-ink', 14),
      aye: mtext([[YH, 'b'], ['e', 's']], 'f-ink', 14),
      df: mtext([['δ', 'i'], ['f', 's']], 'f-ink', 16),
      db: mtext([['δ', 'i'], ['b', 's']], 'f-ink', 16),
      adf: mtext([['δ', 'i'], ['f', 's']], 'f-ink', 14),
      adb: mtext([['δ', 'i'], ['b', 's']], 'f-ink', 14),
      // on the AGV
      agvF: mtext([[VB, 'b'], ['f', 's']], 'f-ink', 15),
      agvB: mtext([[VB, 'b'], ['b', 's']], 'f-ink', 15),
      rf: mtext([['r', 'b'], ['f', 's']], 'f-ink', 14),
      rb: mtext([['r', 'b'], ['b', 's']], 'f-ink', 14),
      yaw: mtext([[WB, '']], 'f-accent', 16),
      off: mtext([['e', 'i'], ['y', 's']], 'f-accent-text', 14)
    };
    T.beta.appendChild(bVal);
    T.dir.appendChild(tVal);
    T.et.appendChild(eVal);
    T.df.appendChild(dfVal); T.db.appendChild(dbVal); T.eyZ.appendChild(eyVal);
    T.axe.setAttribute('x', EO[0] + 30); T.axe.setAttribute('y', EO[1] + 21);
    T.aye.setAttribute('x', EO[0] + 17); T.aye.setAttribute('y', EO[1] - 36);
    ['sumF', 'sumB', 'agvF', 'agvB', 'off', 'dir', 'travel', 'body', 'beta', 'et', 'yaw', 'df', 'db', 'adf', 'adb', 'eyZ', 'axe', 'aye'].forEach(function (k) { T[k].setAttribute('font-weight', 600); });
    fig.appendChild(svg);
    fig.appendChild(H('div', { class: 'legend', html:
      '<span><span class="sw" style="border-top-width:2px;color:var(--ink)"></span>edge axes, <b>' + XH + '</b><sub>e</sub> and <b>' + YH + '</b><sub>e</sub></span>' +
      '<span><span class="sw" style="border-top-width:2px;color:var(--red)"></span><span class="sw" style="border-top-width:2px;color:var(--green)"></span>body axes, <b>' + XH + '</b> and <b>' + YH + '</b></span>' +
      '<span><span class="sw" style="border-top-width:2px;color:var(--muted)"></span>travel axis, <b>' + TH + '</b></span>' +
      '<span><span class="sw" style="border-top-style:dashed;color:var(--muted)"></span>travel</span>' +
      '<span><span class="sw" style="color:var(--primary)"></span>slide</span>' +
      '<span><span class="sw" style="color:var(--strong)"></span>target velocity of the body, <b>' + VB + '</b></span>' +
      '<span><span class="sw" style="color:var(--accent)"></span>the part added by turning</span>' +
      '<span><span class="sw" style="color:var(--ink)"></span>target velocity at each wheel, <b>' + VB + '</b><sub>f</sub> and <b>' + VB + '</b><sub>b</sub></span>' +
      '<span><span class="sw" style="color:var(--tape);border-top-width:6px"></span>tape</span>' }));

    figCaption(fig, 'The tracking law as kinematics, built up in steps. It is drawn in the edge frame: the tape ' +
      'lies flat and travel is to the right in every travel mode, and it is the body that is offset and turned. ' +
      'On the left is the AGV over the tape. On the right is its centre enlarged, where the target velocity of the ' +
      'body is built from travel and slide, the part that turning adds at each wheel is put on top, and the result ' +
      'is each wheel\'s target velocity and steering angle. Every arrow starts at a circle and ends at its ' +
      'arrowhead. Every angle is an arc from a dot on the line it is measured from to an arrowhead on the line it ' +
      'is measured to. Thin arrows are unit vectors; thick arrows are velocities divided by ' + VT +
      ', so travel is as long as a unit vector.');

    var sY = slider({ label: 'Lateral error, ' + sy('e', 'y'), min: -75, max: 75, step: 1, value: st.ey, unit: 'mm',
                      on: function (x) { st.ey = x; draw(); } });
    var sT = slider({ label: 'Heading error, ' + sy('e', 'θ'), min: -15, max: 15, step: 0.5, value: st.et, digits: 1, unit: '°',
                      on: function (x) { st.et = x; draw(); } });
    fig.appendChild(H('div', { class: 'controls' }, [
      select('Travel mode, which sets ' + sy('β'), [['forward', 'Forward, β = 0°'], ['leftside', 'Leftside (strafe), β = 90°'],
        ['backward', 'Backward, β = 180°'], ['rightside', 'Rightside (strafe), β = −90°']], st.mode,
        function (x) { st.mode = x; draw(); }),
      sY.el, sT.el
    ]));
    function preset(label, ey, et) {
      return H('button', { type: 'button', class: 'btn', onclick: function () {
        st.ey = ey; st.et = et; sY.set(ey); sT.set(et); draw();
      } }, label);
    }
    fig.appendChild(H('div', { class: 'row' }, [
      H('span', {}, 'Try:'), preset('On the tape', 0, 0), preset('Offset only', 60, 0), preset('Turned only', 0, 10),
      preset('Both', 40, 10), preset('Turned the other way', 40, -10), preset('A turn the sensors can measure, 3°', 40, 3)
    ]));
    var table = H('table', { class: 'readout' });
    fig.appendChild(H('div', { class: 'table-wrap' }, table));
    fig.appendChild(H('p', { class: 'note', html: 'On the AGV, each wheel is turned to the direction of its target ' +
      'velocity, and the tape offset is drawn ' + EX + '× larger so that it can be seen. In the enlarged view the ' +
      'distance from the body centre to the tape is not to the same scale as the arrows. The gains are the sample values, ' +
      sy('k', 'p') + ' = ' + P.kp + ' per mm and ' + sy('k', 'a') + ' = ' + P.ka + ' per degree, with no derivative term. The code holds ' +
      sy('k', 'p') + ' ' + sy('e', 'y') + ' within ±' + P.cymax + ' and ' + sy('k', 'a') + ' ' + sy('e', 'θ') + ' within ±' + P.ctmax +
      ', and the figure does the same and says when a limit is reached. The sensors cannot report a heading error ' +
      'beyond about 3.5° when driving and 5.7° when strafing; the slider goes to 15° so that the angle can be seen, and the ' +
      'heading term is at its limit beyond 3.75°. Steering angles are measured from the body\'s front; for backward ' +
      'and rightside travel the code sends the same velocity as a negative speed with the angle turned by 180°. ' +
      'Positive ' + sy('e', 'θ') + ' is drawn with the body turned counter-clockwise from the tape, and positive ' +
      sy('e', 'y') + ' with the body to the left of it: the convention this page assumes, not checked on a vehicle. ' +
      'The wheels are drawn where the code has them, on the body\'s ' + sy('x') + ' axis; ' + figRef('cross-product') +
      ' shows the cross product in three dimensions and what changes with the positions in Hito\'s wheel drawing. ' +
      figRef('tracking-law') + ' draws the same law as the code computes it, in the body frame.' }));

    function at(o, len, ang) { return [o[0] + len * Math.cos(ang), o[1] - len * Math.sin(ang)]; }
    function arc(o, r, a0, a1) {
      var p0 = at(o, r, a0), p1 = at(o, r, a1);
      return 'M' + fmt(p0[0], 1) + ',' + fmt(p0[1], 1) + ' A' + r + ',' + r + ' 0 ' + (Math.abs(a1 - a0) > Math.PI ? 1 : 0) +
        ' ' + (a1 > a0 ? 0 : 1) + ' ' + fmt(p1[0], 1) + ',' + fmt(p1[1], 1);
    }
    function num(x) { return fmt(x, 3); }
    function lim(on) { return on ? '<span class="badge warn">at its limit</span>' : ''; }

    function draw() {
      var bd = BETA[st.mode], beta = rad(bd), et = rad(st.et);
      var ry = P.kp * st.ey, rt = -P.ka * st.et;
      var cy = clamp(ry, -P.cymax, P.cymax), ct = clamp(rt, -P.ctmax, P.ctmax);
      // In body coordinates, in units of v. aT is the angle of the tape direction as the body sees it.
      var aT = beta - et;
      var tHat = [Math.cos(beta), Math.sin(beta)], yE = [Math.cos(aT + Math.PI / 2), Math.sin(aT + Math.PI / 2)];
      var slide = [-cy * yE[0], -cy * yE[1]];
      var vb = [tHat[0] + slide[0], tHat[1] + slide[1]];
      var wf = [vb[0], vb[1] + ct], wb = [vb[0], vb[1] - ct];
      // rot turns a body-frame angle into the angle drawn: the tape, at beta - e_theta in the body frame, lies flat
      var o = ORG, rot = et - beta, cr = Math.cos(rot), sr = Math.sin(rot);
      function pt(v) { return [o[0] + U * (v[0] * cr - v[1] * sr), o[1] - U * (v[0] * sr + v[1] * cr)]; }
      function ab(len, a) { return at(o, len, a + rot); }
      var t1 = pt(tHat), t2 = pt(vb), t3f = pt(wf), t3b = pt(wb);

      // segments already drawn and labels already placed: a new label avoids both
      var segs = [], boxes = [];
      // a piece is shown from its step on, and drawn faint in the steps that are not about it
      function shown(g) { return st.step === ALL || STEP_OF[g] <= st.step; }
      function strong(g) { return st.step === ALL || FOCUS[st.step].indexOf(g) >= 0; }
      function tone(el, g) { el.style.opacity = strong(g) ? '' : 0.2; }
      function show(el, on, g) { el.style.display = on ? '' : 'none'; tone(el, g); }
      Object.keys(T).forEach(function (k) { T[k].style.display = ''; });
      function line(el, a, b, min, g) {
        var len = Math.hypot(b[0] - a[0], b[1] - a[1]), on = len >= (min || 0) && shown(g);
        el.setAttribute('x1', a[0]); el.setAttribute('y1', a[1]); el.setAttribute('x2', b[0]); el.setAttribute('y2', b[1]);
        show(el, on, g);
        if (on && strong(g)) segs.push([a, b]);
        return on;
      }
      function mark(el, pnt, on, g) {
        el.setAttribute('cx', fmt(pnt[0], 1)); el.setAttribute('cy', fmt(pnt[1], 1));
        show(el, on && shown(g), g);
      }
      function cost(bx) {
        var c = 0;
        if (bx[0] < ZM[0] + 8 || bx[1] < ZM[1] + 8 || bx[2] > ZM[2] - 8 || bx[3] > ZM[3] - 8) c += 5000;
        boxes.forEach(function (q) {
          var ox = Math.min(bx[2], q[2]) - Math.max(bx[0], q[0]), oy = Math.min(bx[3], q[3]) - Math.max(bx[1], q[1]);
          if (ox > -4 && oy > -2) c += 400 + (ox + 4) * (oy + 2);
        });
        segs.forEach(function (sg) {
          var n = Math.max(2, Math.ceil(Math.hypot(sg[1][0] - sg[0][0], sg[1][1] - sg[0][1]) / 5));
          for (var i = 0; i <= n; i++) {
            var x = sg[0][0] + (sg[1][0] - sg[0][0]) * i / n, y = sg[0][1] + (sg[1][1] - sg[0][1]) * i / n;
            if (x > bx[0] - 1 && x < bx[2] + 1 && y > bx[1] - 1 && y < bx[3] + 1) c += 12;
          }
        });
        return c;
      }
      // put a label at the first of its candidate centres that is clear, or at the least crowded one
      function place(tx, cands, on, g) {
        if (!shown(g) || !strong(g)) on = false;
        tx.style.display = on === false ? 'none' : '';
        if (on === false) return;
        var w = width(tx), h = 19, best = null, bc = Infinity;
        cands.forEach(function (c, i) {
          var bx = [c[0] - w / 2, c[1] - h / 2, c[0] + w / 2, c[1] + h / 2], k = cost(bx) + i * 3;
          if (k < bc) { bc = k; best = { c: c, bx: bx }; }
        });
        tx.setAttribute('x', fmt(best.c[0], 1)); tx.setAttribute('y', fmt(best.c[1] + 4.5, 1));
        boxes.push(best.bx);
      }
      // candidate centres beside a segment a-b: at each fraction, on both sides, far enough to clear a w by h box
      function beside(a, b, w, fracs, gap) {
        var dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1, nx = -dy / n, ny = dx / n, out = [];
        var d = (gap || 7) + (w / 2) * Math.abs(nx) + 8.5 * Math.abs(ny);
        fracs.forEach(function (f) {
          var m = [a[0] + dx * f, a[1] + dy * f];
          out.push([m[0] + nx * d, m[1] + ny * d], [m[0] - nx * d, m[1] - ny * d]);
        });
        return out;
      }
      function beyond(a, b, w, gap) {
        var dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1, ux = dx / n, uy = dy / n;
        var d = (gap || 12) + (w / 2) * Math.abs(ux) + 8.5 * Math.abs(uy);
        return [[b[0] + ux * d, b[1] + uy * d]];
      }
      function width(tx) { var w = 0; try { w = tx.getComputedTextLength(); } catch (e) { /* not laid out */ } return w || tx.textContent.length * 7; }
      function put(el, a, b) {
        el.setAttribute('x1', fmt(a[0], 1)); el.setAttribute('y1', fmt(a[1], 1)); el.setAttribute('x2', fmt(b[0], 1)); el.setAttribute('y2', fmt(b[1], 1));
      }
      function label(tx, pnt, on) {
        tx.style.display = on ? '' : 'none';
        tx.setAttribute('x', fmt(pnt[0], 1)); tx.setAttribute('y', fmt(pnt[1] + 4.5, 1));
      }

      dot.setAttribute('cx', o[0]); dot.setAttribute('cy', o[1]);
      boxes.push([ZM[0] + 10, ZM[1] + 8, ZM[0] + 24 + width(zmTitle), ZM[1] + 32]);

      // ---- the AGV: e_y to the left of the tape and turned by e_theta, each wheel turned to its target velocity
      var off = EX * st.ey * KA, c0 = [AC[0], AC[1] - off];
      function body(x, y) { return [c0[0] + x * cr - y * sr, c0[1] - (x * sr + y * cr)]; }
      A.agv.setAttribute('transform', 'translate(' + fmt(c0[0], 1) + ',' + fmt(c0[1], 1) + ') rotate(' + fmt(-deg(rot), 2) + ')');
      put(A.x, c0, body(24, 0)); put(A.y, c0, body(0, 24));
      put(A.xaxis, body(-RHO * KA - 40, 0), body(RHO * KA + 56, 0));
      [A.dot, A.lens].forEach(function (el) { el.setAttribute('cx', fmt(c0[0], 1)); el.setAttribute('cy', fmt(c0[1], 1)); });
      [[[ZM[0], ZM[1]], -1], [[ZM[0], ZM[3]], 1]].forEach(function (c, i) {
        var a = Math.atan2(c[0][1] - c0[1], c[0][0] - c0[0]), b = Math.acos(LENS / Math.hypot(c[0][0] - c0[0], c[0][1] - c0[1]));
        put(A.lead[i], [c0[0] + LENS * Math.cos(a + c[1] * b), c0[1] + LENS * Math.sin(a + c[1] * b)], c[0]);
      });
      put(A.off, AC, c0);
      A.off.style.display = A.offDot.style.display = Math.abs(off) < 4 ? 'none' : '';
      label(T.off, [AC[0] - 13, (AC[1] + c0[1]) / 2], Math.abs(off) >= 4);
      // "front" goes beside the front end, on whichever side is higher in the picture
      var hl = AGV.L * KA / 2, hw = AGV.W * KA / 2, f1 = body(hl - 26, hw + 13), f2 = body(hl - 26, -hw - 13), fp = f1[1] <= f2[1] ? f1 : f2;
      A.front.setAttribute('x', fmt(clamp(fp[0], 24, 404), 1)); A.front.setAttribute('y', fmt(fp[1] + 4, 1));
      offNote.textContent = 'Tape offset ' + st.ey + ' mm, drawn ' + EX + '× larger.';
      var sumOn = shown('sum'), vbAng = Math.atan2(vb[1], vb[0]) + rot, vbLen = UA * Math.hypot(vb[0], vb[1]);
      [['f', wf, 1], ['b', wb, -1]].forEach(function (q) {
        var k = q[0], c = body(q[2] * RHO * KA, 0), an = Math.atan2(q[1][1], q[1][0]) + rot, len = UA * Math.hypot(q[1][0], q[1][1]);
        A['wheel' + k].setAttribute('transform', 'translate(' + fmt(c[0], 1) + ',' + fmt(c[1], 1) + ') rotate(' + fmt(-deg(an), 1) + ')');
        // where the wheel is, from the body centre
        put(A['r' + k], c0, c);
        show(A['r' + k], shown('yaw'), 'yaw');
        label(k === 'f' ? T.rf : T.rb, body(q[2] * RHO * KA * 0.62, -13), shown('yaw') && strong('yaw'));
        // the body's velocity copied to the wheel, then the part added by turning, then their sum
        var tip = at(c, vbLen, vbAng), from = sumOn ? tip : c, wr = q[2] * ct;
        put(A['bv' + k], c, tip);
        show(A['bv' + k], sumOn, 'body');
        put(A['wr' + k], from, at(from, UA * Math.abs(wr), rot + (wr >= 0 ? 1 : -1) * Math.PI / 2));
        show(A['wr' + k], shown('rot') && UA * Math.abs(wr) >= 4, 'rot');
        put(A['sum' + k], c, at(c, len, an));
        show(A['sum' + k], sumOn, 'sum');
        // beside the sum arrow, on the side away from the other wheel's arrow
        var side = (k === 'f' ? 1 : -1) * (ct >= 0 ? 1 : -1), m = at(c, 0.8 * len, an);
        label(k === 'f' ? T.agvF : T.agvB, [clamp(m[0] - 16 * Math.sin(an) * side, 22, 404), m[1] - 16 * Math.cos(an) * side], sumOn && strong('sum'));
        // the steering angle: from a line along the body's front, through the wheel, round to the wheel's target velocity
        var dAng = Math.atan2(q[1][1], q[1][0]), dOn = shown('delta'), RA = 30;
        put(A['dx' + k], c, at(c, 46, rot));
        show(A['dx' + k], dOn, 'delta');
        A['da' + k].setAttribute('d', dOn && Math.abs(dAng) > 0.02 ? arc(c, RA, rot, rot + dAng) : '');
        A['da' + k].setAttribute('marker-end', Math.abs(dAng) * RA > 14 ? 'url(#ah-ink)' : '');
        tone(A['da' + k], 'delta');
        label(k === 'f' ? T.adf : T.adb, at(c, RA + 15, rot + dAng / 2 + (Math.abs(dAng) < 0.5 ? (side * 0.6) : 0)), dOn && strong('delta'));
      });
      // the turn: an arc about the body centre, on the body's left side, in the direction of the target yaw rate
      var RY = LENS + 14, yawOn = shown('yaw') && ct !== 0, sg = ct > 0 ? 1 : -1;
      A.yaw.setAttribute('d', yawOn ? arc(c0, RY, rot + Math.PI / 2 - sg * 0.95, rot + Math.PI / 2 + sg * 0.95) : '');
      tone(A.yaw, 'yaw');
      label(T.yaw, at(c0, RY + 15, rot + Math.PI / 2), yawOn && strong('yaw'));

      // ---- the enlarged view. Lines first, so that every label can avoid every line.
      bVal.textContent = ' = ' + bd + '°';
      tVal.textContent = bd === 0 ? ' = ' + XH : (bd === 90 ? ' = ' + YH : (bd === 180 ? ' = −' + XH : ' = −' + YH));
      eVal.textContent = ' = ' + fmt(st.et, 1) + '°';
      var tA = ab(-0.3 * U, aT), tB = ab(1.25 * U, aT), xeT = ab(U, aT), yeT = ab(U, aT + Math.PI / 2), xT = ab(U, 0), yT = ab(U, Math.PI / 2);
      line(L.tape, tA, tB, 0, 'edge');
      // The tape itself: below the body centre when the body is to its left, through it when the error is zero.
      // e_y runs from the tape to the level of the body centre, drawn just beside the centre.
      var yb = o[1] + SE * st.ey, exx = o[0] - 16, hasEy = Math.abs(SE * st.ey) >= 6;
      line(band, [ZM[0] + 14, yb], [ZM[2] - 14, yb], 0, 'band');
      band.style.opacity = strong('band') ? 0.5 : 0.22;
      line(L.ey, [exx, yb], [exx, o[1]], 6, 'ey');
      mark(D.ey, [exx, yb], hasEy, 'ey');
      eyVal.textContent = ' = ' + st.ey + ' mm';
      line(L.xe, o, xeT, 0, 'edge'); line(L.ye, o, yeT, 0, 'edge');
      line(L.x, o, xT, 0, 'bx'); line(L.y, o, yT, 0, 'by');
      line(L.dir, o, t1, 0, 'dir');
      if (shown('travel')) L.dir.style.display = 'none';
      line(L.travel, o, t1, 0, 'travel');
      var hasS = line(L.slide, t1, t2, 6, 'slide');
      line(L.body, o, t2, 0, 'body');
      var hasR = line(L.rotF, t2, t3f, 6, 'rot');
      line(L.rotB, t2, t3b, 6, 'rot');
      line(L.sumF, o, t3f, 0, 'sum'); line(L.sumB, o, t3b, 0, 'sum');
      mark(D.slide, t1, hasS, 'slide'); mark(D.rot, t2, hasR, 'rot');

      // the angles, each from the line it is measured from (a dot) to the line it is measured to (an arrowhead):
      // beta from the body's front to its travel axis, e_theta from the tape to the travel axis
      function angle(arcEl, wedge, startDot, r, a0, a1, has, g) {
        var on = has && shown(g), d = on ? arc(o, r, rot + a0, rot + a1) : '';
        arcEl.setAttribute('d', d);
        arcEl.setAttribute('marker-end', Math.abs(a1 - a0) * r > 16 ? 'url(#ah-ink)' : '');
        tone(arcEl, g);
        if (wedge) {
          wedge.setAttribute('d', d ? d + ' L' + o + ' z' : '');
          wedge.style.opacity = strong(g) ? 0.1 : 0.03;
        }
        mark(startDot, ab(r, a0), on, g);
        if (on && strong(g)) for (var i = 0; i < 8; i++) segs.push([ab(r, a0 + (a1 - a0) * i / 8), ab(r, a0 + (a1 - a0) * (i + 1) / 8)]);
      }
      var RB = 58, RE = U * 0.62, hasB = bd !== 0, hasE = Math.abs(st.et) >= 0.25;
      angle(L.arcB, wedgeB, D.beta, RB, 0, beta, hasB, 'beta');
      angle(L.arcE, wedgeE, D.et, RE, aT, beta, hasE, 'et');
      // the steering angles, from the body's front round to each wheel's target velocity
      var dF = Math.atan2(wf[1], wf[0]), dB = Math.atan2(wb[1], wb[0]), RDF = U * 0.36, RDB = U * 0.47;
      dfVal.textContent = ' = ' + fmt(deg(dF), 1) + '°';
      dbVal.textContent = ' = ' + fmt(deg(dB), 1) + '°';
      angle(L.arcDF, null, D.df, RDF, 0, dF, Math.abs(dF) > 0.004, 'delta');
      angle(L.arcDB, null, D.db, RDB, 0, dB, Math.abs(dB) > 0.004, 'delta');

      // labels, the ones with the least freedom first
      var w;
      w = width(T.et);
      place(T.et, (Math.abs(st.et) >= 7 ? [ab(RE + 12 + w / 2, beta - et / 2)] : [])
        .concat(beside(ab(RE * 0.7, aT), ab(RE * 1.4, aT), w, [0.5, 0.9, 0.1], 6),
                beside(ab(RE * 0.7, beta), ab(RE * 1.4, beta), w, [0.5, 0.9], 6)), true, 'et');
      w = width(T.beta);
      place(T.beta, hasB ? [ab(RB + 16 + w / 2 * Math.abs(Math.cos(rot + beta / 2)), beta / 2), ab(RB + 30, beta * 0.3), ab(RB + 30, beta * 0.7)]
                         : beside(o, t1, w, [0.2, 0.12], 9).concat(beyond(t1, o, w, 14)), true, 'beta');
      w = width(T.df);
      place(T.df, [ab(RDF + 14 + w / 2, dF / 2), ab(RDF + 14 + w / 2, dF * 0.8), ab(RDF + 14 + w / 2, dF * 0.25)]
        .concat(beside(o, t3f, w, [0.45, 0.6, 0.3], 8)), true, 'delta');
      w = width(T.db);
      place(T.db, [ab(RDB + 14 + w / 2, dB / 2), ab(RDB + 14 + w / 2, dB * 0.8), ab(RDB + 14 + w / 2, dB * 0.25)]
        .concat(beside(o, t3b, w, [0.6, 0.75, 0.45], 8)), true, 'delta');
      place(T.dir, beyond(o, t1, width(T.dir)).concat(beside(o, t1, width(T.dir), [0.6, 0.75, 0.45, 0.88])), !shown('travel'), 'dir');
      place(T.sumF, beyond(o, t3f, width(T.sumF)).concat(beside(o, t3f, width(T.sumF), [0.9, 0.75])), true, 'sum');
      place(T.sumB, beyond(o, t3b, width(T.sumB)).concat(beside(o, t3b, width(T.sumB), [0.9, 0.75])), true, 'sum');
      place(T.body, beside(o, t2, width(T.body), [0.55, 0.7, 0.4]).concat(beyond(o, t2, width(T.body))), true, 'body');
      place(T.travel, beside(o, t1, width(T.travel), [0.5, 0.62, 0.38, 0.8]), true, 'travel');
      place(T.slide, hasS ? beside(t1, t2, width(T.slide), [0.5, 0.2, 0.8]).concat(beyond(t2, t1, width(T.slide))) : [], hasS, 'slide');
      place(T.rotF, hasR ? beside(t2, t3f, width(T.rotF), [0.5, 0.75, 0.3]).concat(beyond(t2, t3f, width(T.rotF))) : [], hasR, 'rot');
      place(T.rotB, hasR ? beside(t2, t3b, width(T.rotB), [0.5, 0.75, 0.3]).concat(beyond(t2, t3b, width(T.rotB))) : [], hasR, 'rot');
      w = width(T.eyZ);
      place(T.eyZ, hasEy ? [[exx - 8 - w / 2, (yb + o[1]) / 2], [exx - 8 - w / 2, yb + (st.ey > 0 ? -14 : 14)]]
                         : [[exx - 8 - w / 2, o[1] + 28], [exx - 8 - w / 2, o[1] - 28]], true, 'ey');
      w = width(T.band);
      place(T.band, [[ZM[0] + 30 + w / 2, yb], [ZM[2] - 30 - w / 2, yb], [ZM[0] + 30 + w / 2, yb + 22], [ZM[0] + 30 + w / 2, yb - 22]], true, 'band');
      place(T.xe, beyond(o, xeT, width(T.xe)).concat(beside(o, xeT, width(T.xe), [0.6, 0.8]), beyond(o, tA, width(T.xe), 8)), true, 'edge');
      place(T.ye, beyond(o, yeT, width(T.ye)).concat(beside(o, yeT, width(T.ye), [0.85, 0.7])), true, 'edge');
      place(T.y, beyond(o, yT, width(T.y)).concat(beside(o, yT, width(T.y), [0.85, 0.7])), true, 'by');
      place(T.x, beyond(o, xT, width(T.x)).concat(beside(o, xT, width(T.x), [0.85, 0.7])), true, 'bx');

      // ---- the numbers
      var E = sy('e', 'θ'), V = VT;
      // the two gain-times-error products, as written and as numbers; each says when its limit holds it
      var KPE = sy('k', 'p') + ' ' + sy('e', 'y'), KAE = sy('k', 'a') + ' ' + E;
      var kpeNum = P.kp + ' × ' + st.ey + ' = ' + num(ry) + (cy !== ry ? ', held at its limit of ' + num(cy) : '');
      var kaeNum = '−' + P.ka + ' × ' + fmt(st.et, 1) + ' = ' + num(rt) + (ct !== rt ? ', held at its limit of ' + num(ct) : '');
      var om = VREF * ct / RHO, turn = ct === 0 ? '' : (ct > 0 ? ', counter-clockwise' : ', clockwise');
      function wheelRow(name, sub, wv) {
        return '<tr><td>' + name + ' wheel, <b>' + VB + '</b><sub>' + sub + '</sub></td><td>speed ' + sy('v', 'cmd,' + sub) + ' = ' + num(Math.hypot(wv[0], wv[1])) + ' ' + V +
          '</td><td>steering angle ' + sy('δ', sub) + ' = ' + fmt(deg(Math.atan2(wv[1], wv[0])), 1) + '° from <b>' + XH + '</b></td></tr>';
      }
      table.innerHTML =
        '<tr><td>Errors, set here</td><td>' + sy('e', 'y') + ' = ' + st.ey + ' mm</td><td>' + E + ' = ' + fmt(st.et, 1) + '°</td></tr>' +
        '<tr><td>Gain times error</td><td>' + KPE + ' = ' + num(cy) + lim(cy !== ry) + '</td><td>−' + KAE + ' = ' + num(ct) + lim(ct !== rt) + '</td></tr>' +
        '<tr><td>Body target velocity <b>' + VB + '</b></td><td>along the tape: ' + num(Math.cos(et)) + ' ' + V + '</td><td>across it, left positive: ' + num(Math.sin(et) - cy) + ' ' + V + '</td></tr>' +
        '<tr><td>Target yaw rate ' + WB + '</td><td>' + WB + sy('ρ') + ' = −' + KAE + ' ' + V + ' = ' + num(ct) + ' ' + V + '</td><td>at ' + V + ' = ' + VREF + ' mm/s: ' +
          fmt(Math.abs(deg(om)), 1) + '°/s' + turn + '</td></tr>' +
        wheelRow('Front', 'f', wf) + wheelRow('Back', 'b', wb);

      // ---- the step buttons and the caption for this step
      var B = sy('β'), TB = '<b>' + TH + '</b>', XE = '<b>' + XH + '</b><sub>e</sub>', YE = '<b>' + YH + '</b><sub>e</sub>';
      var XB = '<b>' + XH + '</b>', YB = '<b>' + YH + '</b>', VBH = '<b>' + VB + '</b>';
      var modeName = { forward: 'driving forward', backward: 'driving backward', leftside: 'strafing left', rightside: 'strafing right' }[st.mode];
      var CAP = [
        ['Two frames', 'Start at the body centre, the circle. The grey band is the tape. The black arrows belong to the edge: ' + XE +
          ' along the tape, in the direction of travel, and ' + YE + ' to its left. They are fixed to the tape, as on the left, and ' +
          'are drawn again from the body centre so that the body can be compared with them. The red and green arrows belong to the ' +
          'body: ' + XB + ' out of its front and ' + YB + ' out of its left side. All four are unit vectors, of length 1.'],
        ['The body\'s travel axis', TB + ' is the way the body moves when it applies no correction. It is fixed to the body, at the ' +
          'angle ' + B + ' from its front ' + XB + ': ' + bd + '° when ' + modeName + '. ' +
          (bd === 0 ? 'Here ' + B + ' = 0°, so ' + TB + ' is ' + XB + ' itself and there is no arc to draw.'
                    : 'The arc starts at its dot on ' + XB + ' and ends on ' + TB + '.')],
        ['The two errors', 'The heading error ' + E + ' is the angle from the tape direction ' + XE + ' round to the travel axis ' + TB +
          ': ' + fmt(st.et, 1) + '° here. The law works to make it zero, with the travel axis along the tape. The lateral error ' +
          sy('e', 'y') + ' = ' + st.ey + ' mm is how far the body centre is to the left of the tape, measured along ' + YE + ': ' +
          (st.ey === 0 ? 'zero here, so the tape runs through the body centre.'
                       : 'the orange arrow from the tape to the level of the body centre. It is ' + (st.ey > 0 ? 'positive' : 'negative') +
                         ' because the body is ' + (st.ey > 0 ? 'to the left of the tape, above it in this picture.' : 'to the right of the tape, below it in this picture.'))],
        ['The body\'s target velocity, part 1: travel', 'One unit along the travel axis ' + TB + '. One unit stands for the travel speed ' +
          V + ', because every thick arrow is a velocity divided by ' + V + '. With no error this is the whole target.'],
        ['The body\'s target velocity, part 2: slide', 'The slide is in proportion to the lateral error, and always points from the body ' +
          'to the tape. It is −' + KPE + ' ' + YE + ', with ' + KPE + ' = ' + kpeNum + '. ' +
          (cy === 0 ? 'Here the body is on the tape, so the slide is zero and there is no arrow. '
            : 'Here the body is ' + Math.abs(st.ey) + ' mm ' + (st.ey > 0 ? 'above' : 'below') + ' the tape, so the arrow points ' +
              (st.ey > 0 ? 'down' : 'up') + ', and it starts at the circle where travel ends. ') +
          'Move the lateral error slider through zero to see it shrink, vanish and turn round. Travel plus slide is the target ' +
          'velocity of the body centre, ' + VBH + ': the dark blue arrow.'],
        ['The body\'s target yaw rate, and what turning does at each wheel', ct === 0 ? 'The law asks the body to turn at ' + WB + ' = −' + V + ' ' +
          KAE + ' / ' + sy('ρ') + ', in proportion to the heading error. Here there is no heading error, so the body is not asked to turn.'
          : 'The law also asks the body to turn, in proportion to the heading error: ' + WB + ' = −' + V + ' ' + KAE + ' / ' + sy('ρ') +
            ', with −' + KAE + ' = ' + kaeNum + '. That is ' + (ct > 0 ? 'counter-clockwise' : 'clockwise') +
            ' here, to bring the travel axis back onto the tape. A turning body moves each wheel at right angles to the line from the ' +
            'centre to the wheel: ' + WB + ' <b>' + ZH + '</b> × <b>r</b>. The code has both wheels on the body\'s ' + sy('x') +
            ' axis, the dashed red line, ' + RHO + ' mm from the centre, so <b>r</b><sub>f</sub> and <b>r</b><sub>b</sub> lie along it and ' +
            'the turning part is along ' + YB + '. That is ' + num(ct) + ' ' + YB + ' at the front wheel and ' +
            num(-ct) + ' ' + YB + ' at the back wheel, in units of ' + V + '. Both are drawn from the tip of ' + VBH + ', and on the AGV at the wheels.'],
        ['The target velocity at each wheel', 'A wheel moves with the body centre plus its own turning part: ' + VBH + '<sub>f</sub> and ' + VBH +
          '<sub>b</sub>, from the centre to the end of each chain. Their lengths are ' + num(Math.hypot(wf[0], wf[1])) + ' and ' +
          num(Math.hypot(wb[0], wb[1])) + ' in units of ' + V + '. The AGV on the left shows the same sum at each wheel.'],
        ['The wheel commands: a speed and a steering angle', 'Each wheel is sent two numbers. Its drive speed is the length of its target ' +
          'velocity: ' + sy('v', 'cmd,f') + ' = ' + num(Math.hypot(wf[0], wf[1])) + ' ' + V + ' and ' + sy('v', 'cmd,b') + ' = ' +
          num(Math.hypot(wb[0], wb[1])) + ' ' + V + '. Its steering angle is measured from the body\'s front ' + XB + ' round to its target ' +
          'velocity: ' + sy('δ', 'f') + ' = ' + fmt(deg(dF), 1) + '° and ' + sy('δ', 'b') + ' = ' + fmt(deg(dB), 1) + '°. Each arc starts at its dot on ' +
          XB + '. On the AGV the same angles are drawn at the wheels, from a dashed line along ' + XB + '.'],
        ['Everything at once', 'All the pieces at full strength. Use the numbered steps to see them one at a time.']
      ][st.step - 1];
      capT.textContent = (st.step === ALL ? '' : 'Step ' + st.step + ' of ' + N + '. ') + CAP[0];
      capP.innerHTML = CAP[1];
      chips.forEach(function (c, i) { c.classList.toggle('btn-primary', i + 1 === st.step); });
      back.disabled = st.step === 1; next.disabled = st.step === ALL;
    }
    draw();
    // The left and right arrow keys step the figure while the pointer is over it, the focus is inside it, or
    // it is full screen. A slider or a list that has the focus keeps its own use of the keys.
    var over = false;
    fig.addEventListener('pointerenter', function () { over = true; });
    fig.addEventListener('pointerleave', function () { over = false; });
    document.addEventListener('keydown', function (ev) {
      if ((ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') || ev.ctrlKey || ev.metaKey || ev.altKey || ev.shiftKey) return;
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(ev.target.tagName)) return;
      var full = document.querySelector('figure.fs');
      if (full ? full !== fig : !(over || fig.contains(document.activeElement))) return;
      ev.preventDefault();
      go(st.step + (ev.key === 'ArrowRight' ? 1 : -1));
    }, true);
    // a printed page shows the whole picture
    var kept = null;
    window.addEventListener('beforeprint', function () { kept = st.step; st.step = ALL; draw(); });
    window.addEventListener('afterprint', function () { if (kept) { st.step = kept; kept = null; draw(); } });
  };

  // ------------------------------------------------------------------ the cross product, in three dimensions
  W['cross-product'] = function (fig) {
    // wheel positions in mm, in the body frame: as the code has them, and as the wheel drawing has them
    var POS = { code: { f: [876, 0], b: [-876, 0] }, drawing: { f: [905, 76.5], b: [-905, -76.5] } };
    var RHO = 876, HOME = { az: 35, el: 30, zoom: 1, pan: [0, 0] };
    var st = { om: -0.3, head: 15, pos: 'code', az: HOME.az, el: HOME.el, zoom: 1, pan: [0, 0], play: false };
    // centre of the picture, pixels per mm at the centre, camera distance in mm, and the lengths in mm that
    // one unit of the yaw-rate vector and one unit of v are drawn with
    var WV = 900, HV = 560, C = [450, 305], K = 0.185, DIST = 9000, ZL = 2600, VL = 2150;

    fig.appendChild(H('h4', {}, 'The cross product in three dimensions: what turning adds at each wheel'));
    var svg = S('svg', { viewBox: '0 0 ' + WV + ' ' + HV, role: 'img', class: 'view3d', 'data-nopan': '1',
                         'aria-label': 'The AGV on the floor in a view that can be turned, with the fixed edge frame and the tape, the yaw rate as a vector along the vertical axis, the position vector of each wheel, and their cross products at the wheels' });
    function mk(tag, attrs, kids) { var e = S(tag, attrs, kids); svg.appendChild(e); return e; }
    var floor = mk('path', { class: 'f-faint s-border', 'stroke-width': 1 }), grid = mk('path', { class: 'f-none s-border', 'stroke-width': 0.8, opacity: 0.8 });
    var tape = mk('path', { class: 'f-tape', opacity: 0.7 });
    // the edge frame, fixed to the floor
    var E = {
      x: mk('line', { class: 's-ink', 'stroke-width': 2, 'marker-end': 'url(#ah-ink)' }),
      y: mk('line', { class: 's-ink', 'stroke-width': 2, 'marker-end': 'url(#ah-ink)' }),
      z: mk('line', { class: 's-ink', 'stroke-width': 2, 'marker-end': 'url(#ah-ink)' }),
      o: mk('circle', { r: 3.2, class: 'f-ink' })
    };
    var body = mk('path', { class: 'f-card s-strong', 'fill-opacity': 0.55, 'stroke-width': 2 }), bumper = mk('line', { class: 's-accent', 'stroke-width': 4 });
    var xaxis = mk('line', { class: 's-red', 'stroke-width': 1.4, 'stroke-dasharray': '6 4', opacity: 0.8 });
    var wheel = { f: mk('path', { class: 'f-ink', opacity: 0.85 }), b: mk('path', { class: 'f-ink', opacity: 0.85 }) };
    var L = {
      x: mk('line', { class: 's-red', 'stroke-width': 2, 'marker-end': 'url(#ah-red)' }),
      y: mk('line', { class: 's-green', 'stroke-width': 2, 'marker-end': 'url(#ah-green)' }),
      z: mk('line', { class: 's-muted', 'stroke-width': 2, 'marker-end': 'url(#ah-muted)' }),
      head: mk('path', { class: 'f-none s-ink', 'stroke-width': 1.4, 'marker-end': 'url(#ah-ink)' }),
      rf: mk('line', { class: 's-ink', 'stroke-width': 2.4, 'marker-end': 'url(#ah-ink)' }),
      rb: mk('line', { class: 's-ink', 'stroke-width': 2.4, 'marker-end': 'url(#ah-ink)' }),
      sqf: mk('path', { class: 'f-none s-ink', 'stroke-width': 1.2 }),
      sqb: mk('path', { class: 'f-none s-ink', 'stroke-width': 1.2 }),
      spin: mk('path', { class: 'f-none s-primary', 'stroke-width': 1.8, 'marker-end': 'url(#ah-primary)' }),
      om: mk('line', { class: 's-primary', 'stroke-width': 3.4, 'marker-end': 'url(#ah-primary)' }),
      cf: mk('line', { class: 's-accent', 'stroke-width': 3.2, 'marker-end': 'url(#ah-accent)' }),
      cb: mk('line', { class: 's-accent', 'stroke-width': 3.2, 'marker-end': 'url(#ah-accent)' })
    };
    var dot = mk('circle', { r: 5, class: 'f-card s-ink', 'stroke-width': 1.8 });
    var DF = mk('circle', { r: 5, class: 'f-none s-accent', 'stroke-width': 1.8 }), DB = mk('circle', { r: 5, class: 'f-none s-accent', 'stroke-width': 1.8 });
    function lbl(parts, cls, size) {
      var tx = S('text', { class: cls + ' halo', 'font-size': size || 15, 'text-anchor': 'middle', 'font-weight': 600 }), low = false;
      parts.forEach(function (pc) {
        var a = {};
        if (pc[1] === 'b') a['font-weight'] = 700;
        if (pc[1] === 's') { a['font-size'] = (size || 15) * 0.74; a['font-style'] = 'italic'; if (!low) a.dy = 3.5; low = true; }
        else if (low) { a.dy = -3.5; low = false; }
        tx.appendChild(S('tspan', a, [pc[0]]));
      });
      if (low) tx.appendChild(S('tspan', { dy: -3.5 }, ['']));
      svg.appendChild(tx);
      return tx;
    }
    var XH = 'x̂', YH = 'ŷ', ZH = 'ẑ', WB = 'ω̄';
    var T = {
      ex: lbl([[XH, 'b'], ['e', 's'], [', along the tape', '']], 'f-ink', 14), ey: lbl([[YH, 'b'], ['e', 's']], 'f-ink', 14),
      ez: lbl([[ZH, 'b'], [', up', '']], 'f-ink', 14), eo: lbl([['edge frame, fixed', '']], 'f-muted', 12), tape: lbl([['the tape', '']], 'f-muted', 12),
      x: lbl([[XH, 'b'], [', front', '']], 'f-red', 14), y: lbl([[YH, 'b'], [', left side', '']], 'f-green', 14),
      rf: lbl([['r', 'b'], ['f', 's']], 'f-ink'), rb: lbl([['r', 'b'], ['b', 's']], 'f-ink'),
      om: lbl([[WB + ' ', ''], [ZH, 'b']], 'f-primary', 16),
      cf: lbl([[WB + ' ', ''], [ZH, 'b'], [' × ', ''], ['r', 'b'], ['f', 's']], 'f-accent'),
      cb: lbl([[WB + ' ', ''], [ZH, 'b'], [' × ', ''], ['r', 'b'], ['b', 's']], 'f-accent'),
      wf: lbl([['front wheel', '']], 'f-muted', 12), wb: lbl([['back wheel', '']], 'f-muted', 12)
    };
    mk('text', { class: 'halo', x: 12, y: 20, 'font-size': 12.5 }, ['Drag to turn the view. Shift-drag or right-drag to move it. Ctrl + scroll to zoom (scroll alone in full screen). Double-click to reset.']);
    fig.appendChild(svg);
    fig.appendChild(H('div', { class: 'legend', html:
      '<span><span class="sw" style="color:var(--primary)"></span>yaw rate, ' + WB + ' <b>' + ZH + '</b>: up when the turn is counter-clockwise</span>' +
      '<span><span class="sw" style="color:var(--ink)"></span>wheel positions, <b>r</b><sub>f</sub> and <b>r</b><sub>b</sub></span>' +
      '<span><span class="sw" style="color:var(--accent)"></span>the part added by turning, ' + WB + ' <b>' + ZH + '</b> × <b>r</b></span>' +
      '<span><span class="sw" style="border-top-width:2px;color:var(--ink)"></span>edge frame, fixed to the floor</span>' +
      '<span><span class="sw" style="border-top-width:2px;color:var(--red)"></span><span class="sw" style="border-top-width:2px;color:var(--green)"></span>body axes</span>' +
      '<span><span class="sw" style="border-top:2px dashed;color:var(--red)"></span>the body\'s ' + sy('x') + ' axis</span>' +
      '<span><span class="sw" style="color:var(--tape);border-top-width:6px"></span>tape</span>' }));
    figCaption(fig, 'The turn of the body and what it does at each wheel, in a view you can turn. The floor, the tape and the ' +
      'black edge frame are fixed; the body is turned from the tape by the heading you set, and its red and green axes turn ' +
      'with it. <b>' + ZH + '</b> points straight up out of the floor and is the same for both frames. The target yaw rate is a ' +
      'vector along <b>' + ZH + '</b>: up when the body turns counter-clockwise, down when it turns clockwise. <b>r</b><sub>f</sub> ' +
      'and <b>r</b><sub>b</sub> lie on the floor, from the body centre to each wheel. The cross product ' + WB + ' <b>' + ZH +
      '</b> × <b>r</b> is the velocity that turning gives a wheel. It lies on the floor, at right angles to <b>r</b>: a quarter ' +
      'turn counter-clockwise from <b>r</b>, seen from above, when ' + WB + ' is positive, and the other way when it is negative. ' +
      'Its length is ' + WB + ' times the length of <b>r</b>. The two wheels are on opposite sides of the centre, so their ' +
      'turning parts are opposite. Press Play to let the body turn at that rate: each wheel then moves along its orange arrow. ' +
      'This is the orange arrow of step 6 in ' + figRef('wheel-vectors') + '.');

    var sO = slider({ label: 'Turning term, ' + WB + sy('ρ') + ' / ' + VT, min: -0.3, max: 0.3, step: 0.01, value: st.om, digits: 2,
                      on: function (x) { st.om = x; draw(); } });
    var sH = slider({ label: 'Body turned from the tape', min: -180, max: 180, step: 1, value: st.head, unit: '°',
                      on: function (x) { st.head = x; draw(); } });
    fig.appendChild(H('div', { class: 'controls' }, [
      sO.el, sH.el,
      select('Where the wheels are', [['code', 'As the code has them: on the x axis, 876 mm out'],
                                      ['drawing', 'As the wheel drawing has them: 905 mm out, 76.5 mm to the side']], st.pos,
        function (x) { st.pos = x; draw(); })
    ]));
    function view(label, az, el) {
      return H('button', { type: 'button', class: 'btn', onclick: function () { st.az = az; st.el = el; st.zoom = 1; st.pan = [0, 0]; draw(); } }, label);
    }
    function zoomBy(f) { st.zoom = clamp(st.zoom * f, 0.4, 8); draw(); }
    var playBtn = H('button', { type: 'button', class: 'btn', onclick: function () { st.play = !st.play; turned = 0; last = 0; if (st.play) requestAnimationFrame(tick); draw(); } }, 'Play the turn');
    fig.appendChild(H('div', { class: 'row' }, [
      H('span', {}, 'View:'), view('At an angle', HOME.az, HOME.el), view('From above', 0, 90), view('From behind, low', -90, 14),
      view('From the side', 0, 14),
      H('button', { type: 'button', class: 'btn', title: 'Zoom out', 'aria-label': 'Zoom out', onclick: function () { zoomBy(1 / 1.3); } }, '−'),
      H('button', { type: 'button', class: 'btn', title: 'Zoom in', 'aria-label': 'Zoom in', onclick: function () { zoomBy(1.3); } }, '+'),
      playBtn
    ]));
    var table = H('table', { class: 'readout' });
    fig.appendChild(H('div', { class: 'table-wrap' }, table));
    fig.appendChild(H('p', { class: 'note', html: 'The config gives each wheel a distance and an angle from the body centre ' +
      '(keys <code>auto_f_rho</code>, <code>auto_f_theta</code>, <code>auto_b_rho</code>, <code>auto_b_theta</code>). The sample ' +
      'config has 876 mm at 0° and at 180°, which puts both wheels on the body\'s ' + sy('x') + ' axis, and the code takes the ' +
      'turning part at right angles to that. Hito\'s wheel location drawing, which ' + figRef('agv-mag-sensor-layout') +
      ' follows, has the wheel centres at (905, 76.5) and (−905, −76.5) mm. Which is right for the vehicle is not known. ' +
      'The body centre is drawn on the tape; the lateral error plays no part in the cross product. ' +
      'The lengths of the three kinds of arrow are not to one scale.' }));

    // ---- the view: drag to turn, shift-drag or right-drag to move, ctrl + scroll to zoom
    var drag = null;
    function scale() { var r = svg.getBoundingClientRect(); return r.width ? WV / r.width : 1; }
    svg.addEventListener('pointerdown', function (ev) {
      if (ev.button > 2) return;
      drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, move: ev.button !== 0 || ev.shiftKey, az: st.az, el: st.el, pan: st.pan.slice() };
      try { svg.setPointerCapture(ev.pointerId); } catch (err) { /* the pointer is already gone */ }
      svg.classList.add('turning');
      ev.preventDefault();
    });
    svg.addEventListener('pointermove', function (ev) {
      if (!drag || ev.pointerId !== drag.id) return;
      var k = scale(), dx = (ev.clientX - drag.x) * k, dy = (ev.clientY - drag.y) * k;
      if (drag.move) st.pan = [drag.pan[0] + dx, drag.pan[1] + dy];
      else { st.az = drag.az - dx * 0.4; st.el = clamp(drag.el + dy * 0.4, -89, 89); }
      draw();
    });
    function drop(ev) { if (drag && ev.pointerId === drag.id) { drag = null; svg.classList.remove('turning'); } }
    svg.addEventListener('pointerup', drop);
    svg.addEventListener('pointercancel', drop);
    svg.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
    svg.addEventListener('dblclick', function () { st.az = HOME.az; st.el = HOME.el; st.zoom = 1; st.pan = [0, 0]; draw(); });
    svg.addEventListener('wheel', function (ev) {
      // on the page a plain scroll must still scroll the page
      if (!fig.classList.contains('fs') && !ev.ctrlKey && !ev.metaKey) return;
      ev.preventDefault();
      ev.stopPropagation();
      var r = svg.getBoundingClientRect(), k = scale(), cx = (ev.clientX - r.left) * k - C[0], cy = (ev.clientY - r.top) * k - C[1];
      // a pinch on a touchpad arrives as small ctrl + scroll steps; a mouse wheel as large ones
      var d = ev.deltaY * (ev.deltaMode === 1 ? 32 : 1), rate = ev.ctrlKey && Math.abs(d) < 40 ? 0.01 : 0.0018;
      var nz = clamp(st.zoom * Math.exp(-d * rate), 0.4, 8), f = nz / st.zoom;
      // keep the point under the pointer where it is
      st.pan = [cx - (cx - st.pan[0]) * f, cy - (cy - st.pan[1]) * f];
      st.zoom = nz;
      draw();
    }, { passive: false });
    // ---- play: the body turns at the yaw rate, a full turn at most
    var last = 0, turned = 0;
    function tick(now) {
      if (!st.play) return;
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 0, step = st.om * 130 * dt;
      last = now;
      turned += Math.abs(step);
      st.head = ((st.head + step + 540) % 360) - 180;
      sH.set(Math.round(st.head));
      if (turned >= 360 || st.om === 0) st.play = false;
      draw();
      if (st.play) requestAnimationFrame(tick);
    }

    function draw() {
      var a = rad(st.az), e = rad(st.el), ca = Math.cos(a), sa = Math.sin(a), se = Math.sin(e), ce = Math.cos(e);
      var h = rad(st.head), ch = Math.cos(h), sh = Math.sin(h);
      playBtn.textContent = st.play ? 'Stop' : 'Play the turn';
      // a point in mm in the fixed edge frame, z up, to the picture: turned by the view, then seen in perspective
      function P(x, y, z) {
        z = z || 0;
        var xr = x * ca + y * sa, yr = -x * sa + y * ca, s = K * st.zoom * DIST / (DIST + yr * ce - z * se);
        return [C[0] + st.pan[0] + s * xr, C[1] + st.pan[1] - s * (yr * se + z * ce)];
      }
      // the same for a point given in the body frame
      function B(x, y, z) { return P(x * ch - y * sh, x * sh + y * ch, z); }
      function path(pts, close) { return 'M' + pts.map(function (q) { return fmt(q[0], 1) + ',' + fmt(q[1], 1); }).join(' L') + (close ? ' z' : ''); }
      function put(el, p0, p1, min) {
        el.setAttribute('x1', fmt(p0[0], 1)); el.setAttribute('y1', fmt(p0[1], 1)); el.setAttribute('x2', fmt(p1[0], 1)); el.setAttribute('y2', fmt(p1[1], 1));
        var on = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) >= (min || 0);
        el.style.display = on ? '' : 'none';
        return on;
      }
      function text(tx, q, dx, dy, on) {
        tx.style.display = on === false ? 'none' : '';
        tx.setAttribute('x', fmt(q[0] + (dx || 0), 1)); tx.setAttribute('y', fmt(q[1] + (dy || 0) + 4.5, 1));
      }
      // a label a little beyond the end of an arrow from p0 to p1
      function beyond(tx, p0, p1, gap, on) {
        var dx = p1[0] - p0[0], dy = p1[1] - p0[1], n = Math.hypot(dx, dy) || 1;
        var w = 0; try { w = tx.getComputedTextLength(); } catch (err) { /* not laid out */ }
        var d = (gap || 12) + (w / 2) * Math.abs(dx / n) + 8 * Math.abs(dy / n);
        text(tx, [p1[0] + dx / n * d, p1[1] + dy / n * d], 0, 0, on && n > 14);
      }
      // ---- fixed to the floor: the floor, the tape along x_e, and the edge frame
      var FX = 1950, FY = 1550, g = [], i;
      floor.setAttribute('d', path([P(-FX, -FY), P(FX, -FY), P(FX, FY), P(-FX, FY)], true));
      for (i = -1500; i <= 1500; i += 500) g.push(path([P(i, -FY), P(i, FY)]));
      for (i = -1500; i <= 1500; i += 500) g.push(path([P(-FX, i), P(FX, i)]));
      grid.setAttribute('d', g.join(' '));
      tape.setAttribute('d', path([P(-FX, -15), P(FX, -15), P(FX, 15), P(-FX, 15)], true));
      text(T.tape, P(FX - 330, -110), 0, 0);
      var EX0 = -1700, EY0 = -1250, eo = P(EX0, EY0), ex = P(EX0 + 400, EY0), ey = P(EX0, EY0 + 400), ez = P(EX0, EY0, 400);
      put(E.x, eo, ex, 6); put(E.y, eo, ey, 6); put(E.z, eo, ez, 6);
      E.o.setAttribute('cx', fmt(eo[0], 1)); E.o.setAttribute('cy', fmt(eo[1], 1));
      beyond(T.ex, eo, ex, 10, true); beyond(T.ey, eo, ey, 10, true); beyond(T.ez, eo, ez, 10, true);
      text(T.eo, P(EX0 + 200, EY0 - 170), 0, 0);

      // ---- fixed to the body, which is turned from the tape by the heading
      var hl = AGV.L / 2, hw = AGV.W / 2;
      body.setAttribute('d', path([B(-hl, -hw), B(hl, -hw), B(hl, hw), B(-hl, hw)], true));
      put(bumper, B(hl, -hw), B(hl, hw));
      put(xaxis, B(-1750, 0), B(1750, 0));
      var o = P(0, 0, 0);
      dot.setAttribute('cx', fmt(o[0], 1)); dot.setAttribute('cy', fmt(o[1], 1));
      var ax = B(360, 0, 0), ay = B(0, 360, 0), az = P(0, 0, 360);
      put(L.x, o, ax, 8); put(L.y, o, ay, 8); put(L.z, o, az, 8);
      L.z.style.display = st.om === 0 ? L.z.style.display : 'none';
      beyond(T.x, o, ax, 10, true); beyond(T.y, o, ay, 10, true);
      // the heading: an arc on the floor from the tape direction to the body's x axis
      var hp = [], n = 12;
      for (i = 0; i <= n; i++) hp.push(P(560 * Math.cos(h * i / n), 560 * Math.sin(h * i / n)));
      L.head.setAttribute('d', Math.abs(st.head) >= 3 ? path(hp) : '');

      // the yaw-rate vector along z, and an arc about it in the direction of the turn
      var top = P(0, 0, st.om * ZL), hasO = st.om !== 0 && put(L.om, o, top, 6);
      if (st.om === 0) L.om.style.display = 'none';
      beyond(T.om, o, top, 12, hasO);
      var arc = [], sgn = st.om > 0 ? 1 : -1;
      n = 14;
      for (i = 0; i <= n; i++) { var t = sgn * (0.5 + 4.4 * i / n); arc.push(B(250 * Math.cos(t), 250 * Math.sin(t), 0)); }
      L.spin.setAttribute('d', st.om === 0 ? '' : path(arc));

      // each wheel: where it is, and omega z-hat cross r, which is omega times (-r_y, r_x, 0)
      var rows = '';
      ['f', 'b'].forEach(function (k) {
        var r = POS[st.pos][k], w = B(r[0], r[1], 0), D = k === 'f' ? DF : DB;
        wheel[k].setAttribute('d', path([B(r[0] - 100, r[1] - 40), B(r[0] + 100, r[1] - 40), B(r[0] + 100, r[1] + 40), B(r[0] - 100, r[1] + 40)], true));
        put(L['r' + k], o, w);
        text(T['r' + k], B(r[0] * 0.55, r[1] * 0.55, 0), 0, -13);
        text(T['w' + k], B(r[0] + (k === 'f' ? 80 : -80), r[1] - 330, 0), 0, 0);
        // in units of v: the yaw rate is om * v / RHO, so the cross product is om / RHO * (-r_y, r_x)
        var c = [-st.om * r[1] / RHO, st.om * r[0] / RHO], tip = B(r[0] + c[0] * VL, r[1] + c[1] * VL, 0);
        var on = put(L['c' + k], w, tip, 5);
        D.setAttribute('cx', fmt(w[0], 1)); D.setAttribute('cy', fmt(w[1], 1));
        D.style.display = on ? '' : 'none';
        beyond(T['c' + k], w, tip, 12, on);
        // the right angle between r and the cross product, drawn on the floor
        var rl = Math.hypot(r[0], r[1]), u = [-r[0] / rl * 70, -r[1] / rl * 70], cl = Math.hypot(c[0], c[1]) || 1, m = [c[0] / cl * 70, c[1] / cl * 70];
        L['sq' + k].setAttribute('d', on ? path([B(r[0] + u[0], r[1] + u[1]), B(r[0] + u[0] + m[0], r[1] + u[1] + m[1]), B(r[0] + m[0], r[1] + m[1])]) : '');
        var off = deg(Math.atan2(c[1], c[0])) - (c[1] >= 0 ? 90 : -90);
        function vec3(v, digits) { return '[' + fmt(v[0], digits) + ', ' + fmt(v[1], digits) + ', 0]'; }
        function inEdge(v) { return [v[0] * ch - v[1] * sh, v[0] * sh + v[1] * ch]; }
        rows += '<tr><td>' + (k === 'f' ? 'Front' : 'Back') + ' wheel, in the body frame</td><td><b>r</b><sub>' + k + '</sub> = ' + vec3(r, 1) + ' mm</td><td>' +
          WB + ' <b>' + ZH + '</b> × <b>r</b><sub>' + k + '</sub> = ' + vec3(c, 3) + ' ' + VT +
          (st.om === 0 ? '' : ': ' + (Math.abs(off) < 0.05 ? 'along <b>' + YH + '</b> exactly' : fmt(Math.abs(off), 1) + '° off <b>' + YH + '</b>') +
            ', length ' + fmt(Math.hypot(c[0], c[1]), 3) + ' ' + VT) + '</td></tr>' +
          '<tr><td>The same, in the edge frame</td><td>' + vec3(inEdge(r), 1) + ' mm</td><td>' + vec3(inEdge(c), 3) + ' ' + VT + '</td></tr>';
      });
      table.innerHTML =
        '<tr><td>Yaw rate</td><td>' + WB + ' <b>' + ZH + '</b> = [0, 0, ' + WB + '], in either frame</td><td>' + WB + ' = ' + fmt(st.om, 2) + ' ' + VT + ' / ' + sy('ρ') +
          (st.om === 0 ? ': no turn' : (st.om > 0 ? ': counter-clockwise, so the vector points up' : ': clockwise, so the vector points down')) + '</td></tr>' + rows +
        '<tr><td>The rule</td><td>[0, 0, ' + WB + '] × [' + sy('r', 'x') + ', ' + sy('r', 'y') + ', 0]</td><td>= ' + WB + ' [−' + sy('r', 'y') + ', ' + sy('r', 'x') +
          ', 0]: <b>r</b> turned a quarter turn, times ' + WB + '</td></tr>';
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

    var svg = S('svg', { viewBox: '0 0 900 470', role: 'img',
                         'aria-label': 'Plan view of the vehicle with the tape and the target velocity at each wheel' });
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
      '<span><span class="sw" style="color:var(--ink)"></span>sum: the target velocities <b>v\u0304</b><sub>f</sub> and <b>v\u0304</b><sub>b</sub>, ÷ ' + VT + '</span>' +
      '<span><span class="sw" style="color:var(--tape);border-top-width:6px"></span>tape</span>' }));

    figCaption(fig, 'One tick of the tracking law as the code computes it, drawn in the body frame: the vehicle stays put and the ' +
      'tape moves under it. You set the two tape offsets and the travel mode. At each wheel the arrows are the three ' +
      'terms of step 4, travel, slide and rotate, and their sum, which is the wheel\'s target velocity. The table ' +
      'lists every step from the two readings to the wheel commands. ' + figRef('wheel-vectors') +
      ' draws the same law as kinematics, in the edge frame.');
    var sEf = slider({ label: 'Offset at the leading sensor, ' + sy('e', 'y,f'), min: -75, max: 75, step: 1, value: st.ef,
                       unit: 'mm', on: function (x) { st.ef = x; draw(); } });
    var sEb = slider({ label: 'Offset at the trailing sensor, ' + sy('e', 'y,b'), min: -75, max: 75, step: 1, value: st.eb,
                       unit: 'mm', on: function (x) { st.eb = x; draw(); } });
    var sDe = slider({ label: 'Change in ' + sy('e', 'y') + ' since the last tick, before its limit', min: -20, max: 20,
                       step: 0.5, value: st.de, digits: 1, unit: 'mm', on: function (x) { st.de = x; draw(); } });
    var sV = slider({ label: 'Travel speed, ' + VT, min: 0, max: 1000, step: 10, value: st.v, unit: 'mm/s',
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
      'looking along the travel direction. The signs were not checked on a vehicle. The AGV is drawn as in ' +
      figRef('agv-mag-sensor-layout') + ', with its frame at the body centre (red ' + sy('x') + ' forward, green ' + sy('y') + ' left). The ' +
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
        '<tr><td>Step 4, target velocity ÷ ' + VT + '</td><td><b>v\u0304</b><sub>f</sub> / ' + VT + ' = [' + fmt(w.f[0], 3) + ', ' + fmt(w.f[1], 3) + ']</td><td><b>v\u0304</b><sub>b</sub> / ' + VT + ' = [' + fmt(w.b[0], 3) + ', ' + fmt(w.b[1], 3) + ']</td></tr>' +
        '<tr><td>Step 5, front wheel</td><td>' + sy('v', 'cmd,f') + ' = ' + fmt(u.f.v, 0) + ' mm/s</td><td>' + sy('δ', 'f') + ' = ' + fmt(u.f.d, 1) + '°' + clampNote(u.f.d) + '</td></tr>' +
        '<tr><td>Step 5, back wheel</td><td>' + sy('v', 'cmd,b') + ' = ' + fmt(u.b.v, 0) + ' mm/s</td><td>' + sy('δ', 'b') + ' = ' + fmt(u.b.d, 1) + '°' + clampNote(u.b.d) + '</td></tr>';
    }
    draw();
  };

  // ------------------------------------------------------------------ driving and strafing, wheel by wheel
  W['wheel-cases'] = function (fig) {
    var P = { kp: 0.005, ka: 0.08, cymax: 0.4, ctmax: 0.3, rho: 876 };
    var st = { ey: 40, et: 2 };
    var WV = 940, HV = 606, PW = 470, CW = 235, K = 0.085, UA = 46, U = 150, EX = 5;
    var CASES = [{ beta: 0, title: 'Driving forward: travel is along the body\'s x axis' },
                 { beta: 90, title: 'Strafing left: travel is along the body\'s y axis' }];
    var XH = 'x̂', YH = 'ŷ', VB = 'v̄';

    fig.appendChild(H('h4', {}, 'Driving and strafing: the same three terms, laid out differently'));
    var svg = S('svg', { viewBox: '0 0 ' + WV + ' ' + HV, role: 'img',
                         'aria-label': 'The AGV driving forward and strafing left, each with the target velocity of its two wheels drawn as a travel part, a lateral part and a heading part' });
    svg.appendChild(S('line', { class: 's-border', 'stroke-width': 1.2, x1: PW, y1: 10, x2: PW, y2: HV - 10 }));
    var dyn = S('g');
    svg.appendChild(dyn);
    fig.appendChild(svg);
    fig.appendChild(H('div', { class: 'legend', html:
      '<span><span class="sw" style="border-top-style:dashed;color:var(--muted)"></span>travel, length 1</span>' +
      '<span><span class="sw" style="color:var(--primary)"></span>lateral term, ' + sy('k', 'p') + ' ' + sy('e', 'y') + '</span>' +
      '<span><span class="sw" style="color:var(--accent)"></span>heading term, ' + sy('k', 'a') + ' ' + sy('e', 'θ') + '</span>' +
      '<span><span class="sw" style="color:var(--ink)"></span>the wheel\'s target velocity, divided by ' + VT + '</span>' +
      '<span><span class="sw" style="border-top:2px dashed;color:var(--red)"></span>the body\'s ' + sy('x') + ' axis, where steering angles start</span>' +
      '<span><span class="sw" style="color:var(--tape);border-top-width:6px"></span>tape</span>' }));
    figCaption(fig, 'Why the driving and strafing expressions look different. Both halves are in the body frame, with the ' +
      'body\'s front to the right. At the top of each is the AGV over the tape with its two wheels steered. Under it, each ' +
      'wheel\'s target velocity is built from the same three pieces: one unit of travel, the lateral term and the heading ' +
      'term. When driving, travel is along the body\'s ' + sy('x') + ' axis and both terms push sideways, so both only steer ' +
      'the wheel: the lateral term the same way on both wheels, the heading term opposite ways. When strafing, travel is along ' +
      'the body\'s ' + sy('y') + ' axis. The lateral term is still square to travel and steers both wheels the same way, but the ' +
      'heading term now lies along travel, so it cannot steer: it makes one wheel roll faster and the other slower.');

    var sY = slider({ label: 'Lateral error, ' + sy('e', 'y'), min: -75, max: 75, step: 1, value: st.ey, unit: 'mm',
                      on: function (x) { st.ey = x; draw(); } });
    var sT = slider({ label: 'Heading error, ' + sy('e', 'θ'), min: -5.7, max: 5.7, step: 0.1, value: st.et, digits: 1, unit: '°',
                      on: function (x) { st.et = x; draw(); } });
    fig.appendChild(H('div', { class: 'controls' }, [sY.el, sT.el]));
    function preset(label, ey, et) {
      return H('button', { type: 'button', class: 'btn', onclick: function () { st.ey = ey; st.et = et; sY.set(ey); sT.set(et); draw(); } }, label);
    }
    fig.appendChild(H('div', { class: 'row' }, [H('span', {}, 'Try:'), preset('Offset only', 60, 0), preset('Turned only', 0, 2),
      preset('Both', 40, 2), preset('Turned the other way', 40, -2), preset('On the tape', 0, 0)]));
    var table = H('table', { class: 'readout' });
    fig.appendChild(H('div', { class: 'table-wrap' }, table));
    fig.appendChild(H('p', { class: 'note', html: 'The gains are the sample values, ' + sy('k', 'p') + ' = ' + P.kp + ' per mm and ' +
      sy('k', 'a') + ' = ' + P.ka + ' per degree. The code clamps ' + sy('k', 'p') + ' ' + sy('e', 'y') + ' to ±' + P.cymax + ' and ' +
      sy('k', 'a') + ' ' + sy('e', 'θ') + ' to ±' + P.ctmax + ', and the figure does the same. The lateral term is square to the ' +
      'tape, which is turned from the travel axis by ' + sy('e', 'θ') + '; the labels give its size and treat it as square to ' +
      'travel, which is right to within a few thousandths for the heading errors the sensors can report. On the AGV the tape ' +
      'offset is drawn ' + EX + '× larger. Positive ' + sy('e', 'y') + ' is the body to the left of the tape, looking along travel.' }));

    function draw() {
      while (dyn.firstChild) dyn.removeChild(dyn.firstChild);
      function add(tag, attrs, kids) { var e = S(tag, attrs, kids); dyn.appendChild(e); return e; }
      function arrow(a, b, cls, w, head, dash) {
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 2.5) return;
        var o = { class: cls, 'stroke-width': w, x1: fmt(a[0], 1), y1: fmt(a[1], 1), x2: fmt(b[0], 1), y2: fmt(b[1], 1), 'marker-end': 'url(#ah-' + head + ')' };
        if (dash) o['stroke-dasharray'] = dash;
        add('line', o);
      }
      // a label of plain, bold, italic and subscript pieces
      function label(x, y, parts, cls, anchor, size) {
        var tx = add('text', { class: cls + ' halo', x: fmt(x, 1), y: fmt(y + 4.5, 1), 'font-size': size || 13, 'text-anchor': anchor || 'start' }), low = false;
        parts.forEach(function (pc) {
          var a = {};
          if (pc[1] === 'b') a['font-weight'] = 700;
          if (pc[1] === 'i' || pc[1] === 's') a['font-style'] = 'italic';
          if (pc[1] === 's') { a['font-size'] = (size || 13) * 0.76; if (!low) a.dy = 3; low = true; }
          else if (low) { a.dy = -3; low = false; }
          tx.appendChild(S('tspan', a, [pc[0]]));
        });
        if (low) tx.appendChild(S('tspan', { dy: -3 }, ['']));
        return tx;
      }
      function sgn(x, d) { return (x < 0 ? '−' : '') + fmt(Math.abs(x), d === undefined ? 2 : d); }
      var ry = P.kp * st.ey, rt = -P.ka * st.et, cy = clamp(ry, -P.cymax, P.cymax), ct = clamp(rt, -P.ctmax, P.ctmax);
      var limY = cy !== ry ? ', limited' : '', limT = ct !== rt ? ', limited' : '', et = rad(st.et), rows = '';

      CASES.forEach(function (cs, ci) {
        var px = ci * PW, beta = rad(cs.beta), strafe = ci === 1, aT = beta - et;
        var tHat = [Math.cos(beta), Math.sin(beta)], slide = [cy * Math.cos(aT - Math.PI / 2), cy * Math.sin(aT - Math.PI / 2)];
        label(px + 14, 22, [[cs.title, '']], 'f-ink', 'start', 14).setAttribute('font-weight', 600);

        // ---- the AGV over the tape
        var c = [px + PW / 2, 122], nR = [Math.cos(beta - Math.PI / 2), Math.sin(beta - Math.PI / 2)], off = EX * st.ey * K;
        var tc = [c[0] + off * nR[0], c[1] - off * nR[1]], td = [Math.cos(aT), -Math.sin(aT)], ext = strafe ? 96 : 205;
        add('line', { class: 's-tape', 'stroke-width': 5, opacity: 0.75, x1: tc[0] - ext * td[0], y1: tc[1] - ext * td[1], x2: tc[0] + ext * td[0], y2: tc[1] + ext * td[1] });
        var b = agvBody(K, { chevronOpacity: 0.22 });
        b.setAttribute('transform', 'translate(' + c[0] + ',' + c[1] + ')');
        dyn.appendChild(b);
        add('line', { class: 's-red', 'stroke-width': 1.2, 'stroke-dasharray': '5 4', opacity: 0.7, x1: c[0] - 118, y1: c[1], x2: c[0] + 150, y2: c[1] });
        label(c[0] + AGV.L * K / 2 - 4, c[1] - AGV.W * K / 2 - 9, [['front', '']], 'f-muted', 'end', 11.5);
        label(c[0] + 154, c[1], [[XH, 'b']], 'f-red', 'start', 13);

        [['b', -1, 'Back'], ['f', 1, 'Front']].forEach(function (wq, j) {
          var k = wq[0], s = wq[1], turn = [0, s * ct], w = [tHat[0] + slide[0] + turn[0], tHat[1] + slide[1] + turn[1]];
          var speed = Math.hypot(w[0], w[1]), dl = Math.atan2(w[1], w[0]);
          // on the AGV: the wheel steered, and its target velocity
          var wc = [c[0] + s * P.rho * K, c[1]];
          add('rect', { x: -14, y: -5, width: 28, height: 10, rx: 3, class: 'f-ink', opacity: 0.85,
                        transform: 'translate(' + fmt(wc[0], 1) + ',' + fmt(wc[1], 1) + ') rotate(' + fmt(-deg(dl), 1) + ')' });
          arrow(wc, [wc[0] + UA * w[0], wc[1] - UA * w[1]], 's-ink', 2.6, 'ink');

          // ---- the wheel's target velocity, built up
          var cx = px + j * CW;
          label(cx + 14, 232, [[wq[2] + ' wheel', '']], 'f-ink', 'start', 13.5).setAttribute('font-weight', 600);
          label(cx + 14, 250, [['speed ' + fmt(speed, 2) + ' ', ''], ['v\u0304', 'i'], ['t', 's'], [', ', ''], ['δ', 'i'], [k, 's'], [' = ' + sgn(deg(dl), 1) + '°', '']], 'f-muted', 'start', 12.5);
          // the pieces, named and with their sizes, in the colours of their arrows
          var KP = [['k', 'i'], ['p', 's'], [' ', ''], ['e', 'i'], ['y', 's']], KA = [['k', 'i'], ['a', 's'], [' ', ''], ['e', 'i'], ['θ', 's']];
          var hSign = s > 0 ? '−' : '+', hVal = s * ct, bx = cx + 14;
          if (!strafe) {
            label(bx, 274, [['lateral: −', '']].concat(KP, [[' = ' + sgn(-cy) + limY, '']]), 'f-primary', 'start', 12.5);
            label(bx, 291, [['heading: ' + hSign, '']].concat(KA, [[' = ' + sgn(hVal) + limT, '']]), 'f-accent', 'start', 12.5);
            label(bx, 308, [['forward 1, sideways ' + sgn(-cy + hVal), '']], 'f-ink', 'start', 12.5).setAttribute('font-weight', 600);
          } else {
            label(bx, 274, [['heading: ' + hSign, '']].concat(KA, [[' = ' + sgn(hVal) + limT, '']]), 'f-accent', 'start', 12.5);
            label(bx, 291, [['lateral: ', '']].concat(KP, [[' = ' + sgn(cy) + limY, '']]), 'f-primary', 'start', 12.5);
            label(bx, 308, [['along travel ' + sgn(1 + hVal) + ', sideways ' + sgn(cy), '']], 'f-ink', 'start', 12.5).setAttribute('font-weight', 600);
          }
          var o = strafe ? [cx + CW / 2, 582] : [cx + 34, 462];
          function pt(v) { return [o[0] + U * v[0], o[1] - U * v[1]]; }
          // travel first, then the term that lies along the same line, then the one square to it
          var t1 = pt(tHat), mid = strafe ? [tHat[0] + turn[0], tHat[1] + turn[1]] : [tHat[0] + slide[0], tHat[1] + slide[1]];
          var t2 = pt(mid), t3 = pt(w);
          // the body's x axis through the wheel, where the steering angle starts
          add('line', { class: 's-red', 'stroke-width': 1.2, 'stroke-dasharray': '5 4', opacity: 0.7, x1: o[0], y1: o[1], x2: o[0] + (strafe ? 84 : U + 14), y2: o[1] });
          arrow(o, t1, 's-muted', 2.6, 'muted', '7 4');
          // where two pieces lie on one line, the heading term is drawn a little to one side so that both show
          var side = strafe ? (cy >= 0 ? -9 : 9) : 9;
          if (strafe) {
            arrow([t1[0] + side, t1[1]], [t2[0] + side, t2[1]], 's-accent', 3, 'accent');
            arrow(t2, t3, 's-primary', 3, 'primary');
          } else {
            arrow(t1, t2, 's-primary', 3, 'primary');
            arrow([t2[0] + side, t2[1]], [t3[0] + side, t3[1]], 's-accent', 3, 'accent');
          }
          arrow(o, t3, 's-ink', 3.2, 'ink');
          add('circle', { cx: o[0], cy: o[1], r: 4.5, class: 'f-card s-ink', 'stroke-width': 1.6 });
          label(strafe ? o[0] + (cy >= 0 ? -13 : 13) : (o[0] + t1[0]) / 2, strafe ? (o[1] + t1[1]) / 2 : o[1] + (w[1] <= 0 ? -12 : 14), [['1', '']], 'f-muted', 'middle', 13);
          // the steering angle, from the body's x axis round to the target velocity
          if (Math.abs(dl) > 0.02) {
            var RA = strafe ? 34 : 70, p0 = [o[0] + RA, o[1]], p1 = [o[0] + RA * Math.cos(dl), o[1] - RA * Math.sin(dl)];
            add('path', { class: 'f-none s-ink', 'stroke-width': 1.4, d: 'M' + fmt(p0[0], 1) + ',' + fmt(p0[1], 1) + ' A' + RA + ',' + RA + ' 0 0 ' + (dl > 0 ? 0 : 1) + ' ' + fmt(p1[0], 1) + ',' + fmt(p1[1], 1),
                          'marker-end': Math.abs(dl) * RA > 14 ? 'url(#ah-ink)' : '' });
            add('circle', { cx: p0[0], cy: p0[1], r: 2.8, class: 'f-ink' });
            label(o[0] + (RA + 14) * Math.cos(dl / 2), o[1] - (RA + 14) * Math.sin(dl / 2), [['δ', 'i'], [k, 's']], 'f-ink', 'middle', 13.5);
          }
          rows += '<tr><td>' + (strafe ? 'Strafing left' : 'Driving forward') + ', ' + wq[2].toLowerCase() + ' wheel</td><td><b>' + VB + '</b><sub>' + k + '</sub> / ' + VT +
            ' = [' + fmt(w[0], 3) + ', ' + fmt(w[1], 3) + ']</td><td>speed ' + fmt(speed, 3) + ' ' + VT + ', steering angle ' + sy('δ', k) + ' = ' + fmt(deg(dl), 1) + '°</td></tr>';
        });
      });
      table.innerHTML =
        '<tr><td>Set here</td><td>' + sy('e', 'y') + ' = ' + st.ey + ' mm, ' + sy('e', 'θ') + ' = ' + fmt(st.et, 1) + '°</td><td>' + sy('k', 'p') + ' ' + sy('e', 'y') + ' = ' +
          fmt(cy, 3) + (limY ? ' <span class="badge warn">at its limit</span>' : '') + ', ' + sy('k', 'a') + ' ' + sy('e', 'θ') + ' = ' + fmt(-ct, 3) +
          (limT ? ' <span class="badge warn">at its limit</span>' : '') + '</td></tr>' + rows;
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
    var svg = S('svg', { viewBox: '0 0 900 316', role: 'img', 'aria-label': 'Travel speed against distance along one edge' });
    var g = S('g');
    svg.appendChild(g);
    fig.appendChild(svg);

    figCaption(fig, 'The travel speed planned along one edge, plotted against the distance travelled, from the rules in this section ' +
      'and the sample config values. The vehicle speeds up to its cruise speed, holds it, and brakes before the end ' +
      'of the edge, either to a stop or to the speed of the next edge. The controls set the edge length, the speed ' +
      'the edge asks for, the travel mode and what happens at the end node; the cards give the resulting cruise ' +
      'speed, where braking starts and the times.');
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
        ['target travel speed (mm/s)']));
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
