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
  // The parts of a figure are laid out and labelled the same way everywhere: what the picture shows (legend),
  // what you set (controls), the formulas that take the inputs to the outputs (formulas), and what comes out
  // (cards or a readout table). labelParts, at the end of this file, puts the headings on.
  // items: [[css for the swatch, html of the text], ...]
  function legend(fig, items) {
    fig.appendChild(H('div', { class: 'legend', html: items.map(function (i) {
      return '<span><span class="sw" style="' + i[0] + '"></span>' + i[1] + '</span>';
    }).join('') }));
  }
  // rows: [[what the formula gives, in words (html), the formula in TeX], ...]. MathJax draws them with the page.
  function formulas(fig, rows) {
    fig.appendChild(H('div', { class: 'formulas' }, rows.map(function (r) {
      return H('div', { class: 'formula' }, [H('span', { class: 'what', html: r[0] }),
                                             H('span', { class: 'tex' }, '\\(' + r[1] + '\\)')]);
    })));
  }
  // A label typeset by MathJax, for use inside a drawing: the same glyphs as the equations in the text.
  // MathJax loads after this script, so until it is ready a label is plain text; a figure calls afterMath(draw)
  // to be drawn again once it is.
  var mathCache = {}, mathWaiting = [];
  function mathOn() {
    return document.documentElement.classList.contains('math-ready') && window.MathJax && typeof MathJax.tex2svg === 'function';
  }
  document.addEventListener('math-ready', function () {
    mathWaiting.splice(0).forEach(function (fn) { try { fn(); } catch (e) { /* that figure keeps its plain labels */ } });
  });
  function afterMath(fn) { if (!mathOn()) mathWaiting.push(fn); }
  // (x, y) is the point on the baseline that the label is anchored to. o: size (the height of one em, in the
  // drawing's units), anchor ('start', 'middle' or 'end'), color (a CSS colour), plain (the text shown until
  // MathJax is ready), bg (false for no backing).
  function mathLabel(tex, x, y, o) {
    o = o || {};
    var size = o.size || 18, at = o.anchor || 'middle', color = o.color || 'var(--ink)';
    if (!mathOn()) {
      return S('text', { x: fmt(x, 1), y: fmt(y, 1), 'text-anchor': at, 'font-size': fmt(size * 0.85, 1), style: 'fill:' + color },
        [o.plain === undefined ? '' : o.plain]);
    }
    var c = mathCache[tex];
    if (!c) {
      var node = MathJax.tex2svg(tex, { display: false }).querySelector('svg'),
          vb = node.getAttribute('viewBox').split(/\s+/).map(parseFloat);
      c = mathCache[tex] = { g: node.querySelector('g'), y0: vb[1], w: vb[2], h: vb[3] };
    }
    var k = size / 1000, wd = c.w * k, x0 = at === 'middle' ? x - wd / 2 : at === 'end' ? x - wd : x;
    var out = S('g', { class: 'math-label', style: 'color:' + color });
    if (o.bg !== false) {
      out.appendChild(S('rect', { x: fmt(x0 - 3, 1), y: fmt(y + c.y0 * k - 2, 1), width: fmt(wd + 6, 1), height: fmt(c.h * k + 4, 1),
                                  rx: 3, class: 'f-card', opacity: 0.85 }));
    }
    var inner = S('g', { transform: 'translate(' + fmt(x0, 2) + ' ' + fmt(y, 2) + ') scale(' + k + ')' });
    inner.appendChild(c.g.cloneNode(true));
    out.appendChild(inner);
    return out;
  }
  // An input that is not adjustable here: shown with the controls so that every number in the formulas has a source.
  function fixed(label, value) {
    return H('div', { class: 'ctl fixed' }, [H('span', { class: 'lbl', html: label }), H('output', { html: value })]);
  }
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

  // ------------------------------------------------------------------ UML class diagram
  W['class-diagram'] = function (fig) {
    // Each class: where its box goes, what the box shows, and the member list for the card under the drawing.
    // attrs and ops are the lines in the box: [name, TeX of the symbol in these notes, plain-text fallback].
    // members: ['#', group title] or [member, TeX, meaning, where it comes from or goes]. {id} links to a class.
    var C = {
      hsm: { name: 'IHsm', x: 16, y: 14, w: 84, attrs: [['m_state']],
        at: 'iPlat/plat/ihsm.h:22', parents: 'none',
        role: 'Base class of a state machine. It holds the current state and delivers events to it.',
        members: [['m_state', '', 'The current state: a pointer to its handler function', ''],
                  ['m_temp', '', 'Scratch value used while changing state', '']],
        methods: [['init()', 'Enters the first state'], ['dispatch()', 'Delivers one event to the current state'],
                  ['subscribeEvent()', 'Asks to receive an event, such as the navigation timer']] },
      navframe: { name: 'iNavFrame', stereo: 'abstract', x: 116, y: 14, w: 110,
        attrs: [['m_pose'], ['m_work_mode']],
        at: 'iPlat/plat/inav.h:48', parents: 'none',
        role: 'What the application can ask of any navigation module, and the data every one of them has.',
        members: [['m_pose', 'p_x,\\ p_y,\\ p_\\theta', 'Stored pose, of type {pose}', 'Only navigation writes it'],
                  ['m_work_mode', '', 'Path, manual command or node action', 'Set by setWorkMode()'],
                  ['m_work_state', '', 'Start, run, brake or stop', ''],
                  ['m_move_mode', '', 'Travel type and base angle, as reported outward', 'Copied to {glob}'],
                  ['is_loading', '', 'Whether the vehicle carries a load', 'Set by {project}']],
        methods: [['run_path()', 'Hands over the current and the next edge'], ['start(), stop()', 'Starts or stops motion; the argument of stop() is the stop level'],
                  ['run_cmd()', 'Takes a manual command'], ['reLocation()', 'Replaces the whole pose'],
                  ['getPose()', 'Returns m_pose']] },
      pose: { name: 'IPose', stereo: 'struct', x: 326, y: 14, w: 154, attrs: [['x, y, angle', 'p_x, p_y, p_\\theta', '']],
        at: 'iPlat/plat/ibase_struct.h:67', parents: 'none',
        role: 'The pose: three numbers and nothing else.',
        members: [['x, y', 'p_x,\\ p_y', 'Position of the body centre in the map frame, in mm', ''],
                  ['angle', 'p_\\theta', 'Direction of the body\'s front in the map frame, counter-clockwise, in [0, 360)', '']],
        methods: [] },
      canbus: { name: 'CanBus', x: 524, y: 14, w: 110, ops: ['sendCanFrm()'],
        at: 'iPlat/io_service/ican_bus.h:20', parents: 'none',
        role: 'The CAN bus. It passes each received frame to the object that registered the frame\'s identifier, and sends frames for the drivers.',
        members: [['canfrm_usr[2]', '', 'Per bus: which object handles which identifier', 'Filled by subscribeCobID() of {candev}']],
        methods: [['sendCanFrm()', 'Sends one frame'], ['dealCanBusData()', 'Reads a frame and passes it on']] },
      candev: { name: 'CanDev', x: 696, y: 14, w: 120, attrs: [['m_last_time']], ops: ['dealCanFrame()'],
        at: 'iPlat/io_service/ican_dev.h:16', parents: 'none',
        role: 'Anything that receives CAN frames.',
        members: [['m_last_time', '', 'When the last frame arrived. A driver sets it itself.', 'Read by isAlive()']],
        methods: [['subscribeCobID()', 'Registers an identifier with {canbus}'], ['dealCanFrame()', 'Called for each frame with a registered identifier. Each driver supplies its own.'],
                  ['isAlive()', 'Whether frames still arrive']] },
      nav: { name: 'INavMagDS', x: 16, y: 110, w: 214,
        attrs: [['m_pose', 'p_x, p_y, p_\\theta', ''], ['m_steers[2], m_msgs[4]'], ['m_cur_path, m_next_path'],
                ['steer_rt_pos_dev[2]', '\\Delta s_f, \\Delta s_b', ''], ['center_f[2], center_b[2]', '\\bar{m}', ''],
                ['m_dis_diff[2]', 'e_{y,f}, e_{y,b}', ''], ['m_angle_diff', 'e_\\theta', ''], ['m_segment_mileage', 's', 's'],
                ['m_last_run_ctrl_speed', '\\bar{v}_t', ''], ['m_last_turn_ctrl_speed', '\\omega', ''],
                ['l_pre_turn_ontime_angle_abs', '\\varphi', ''], ['ctrl_decision_f[], _b[]', 'v_{cmd}, \\delta', ''],
                ['kp, kd, ka', 'k_p, k_d, k_a', '']],
        ops: ['onTimer()', 'calc_driver_data()', 'calc_diff()', 'calc_ctrl_decision()', 'runToAimAngle()'],
        at: 'iNavMagDSII/inav_mag_ds.cpp:133', parents: '{hsm}, {navframe}',
        role: 'Navigation: the state machine, the speed ramp, the tracking law and rotation in place. There is one object of this class.',
        members: [
          ['#', 'Inherited from iNavFrame'],
          ['m_pose', 'p_x,\\ p_y,\\ p_\\theta', 'Stored pose', 'Copied to and from {glob}'],
          ['m_work_mode, m_work_state', '', 'Path, manual command or node action; start, run, brake or stop', ''],
          ['#', 'Devices'],
          ['m_steers[2]', '', 'Front wheel [0] and back wheel [1]', 'Pointers of type {steer}, set at :2520-2521'],
          ['m_msgs[4]', '', 'Front, back, left and right tape sensor', 'Pointers of type {mag}, set at :2522-2523'],
          ['front_mgs, back_mgs', '', 'Leading and trailing sensor for the current travel mode', 'Point into m_msgs[], :605-631'],
          ['stop_mgs', '', 'Sensor at right angles to travel, read near the end of an edge', ':662-664'],
          ['m_rfid_reader', '', 'Floor tag reader', 'Pointer of type {rfid}, set at :2524'],
          ['#', 'Edge in progress'],
          ['m_cur_path, m_next_path', 'L,\\ \\psi,\\ v_{edge}', 'Current and next edge', 'Shared pointers to {path}, from run_path()'],
          ['m_cur_process', '', 'Segment phase: Step_Pre, Step_Run, Step_Over or Step_End', ''],
          ['m_inner_move_mode', '', 'Travel mode: forward, backward, left or right', ''],
          ['m_angle_base', '\\beta', 'Angle from the body\'s front to its travel axis', ''],
          ['m_segment_mileage', 's', 'Distance travelled along the edge', 'calc_position()'],
          ['#', 'Measured each tick'],
          ['steer_rt_pos_dev[2]', '\\Delta s_f,\\ \\Delta s_b', 'Distance each wheel rolled in the tick', 'From m_position_r of {tongyi}, through getRtPosition()'],
          ['steer_rt_speed[2], steer_rt_angle[2]', '', 'Measured wheel speed and steering angle', 'getRtSpeedAngle()'],
          ['center_f[2], center_b[2]', '\\bar{m}', 'Filtered reading of the leading and trailing sensor', 'From data_cache[] of {hmag}, through getCenterData()'],
          ['on_tap_f, on_tap_b', '\\bar{z}', 'Whether each of the two sensors is on the tape', 'Return value of getCenterData()'],
          ['m_dis_diff[2]', 'e_{y,f},\\ e_{y,b}', 'Tape offset at the leading and trailing sensor', 'calc_diff()'],
          ['m_angle_diff', 'e_\\theta', 'Heading error', 'calc_diff()'],
          ['#', 'Speed along the edge'],
          ['m_last_run_ctrl_speed', '\\bar{v}_t', 'Target travel speed', 'calc_run_speed()'],
          ['m_run_speed_limit', 'v_{cruise}', 'Cruise speed for the edge, after the caps', ''],
          ['m_end_part_speed_limit', 'v_{end}', 'Speed wanted at the end of the edge', ''],
          ['m_decelerate_distance', 'd', 'Remaining distance at which braking starts', ''],
          ['m_min_runspeed_limit', 'v_{min}', 'Lowest travel speed while moving', 'Key run_min_speed'],
          ['m_run_accelerate_rate', 'a_{acc}', 'Rate at which the travel speed rises', 'Key run_speed_acc'],
          ['m_run_decelerate_rate', 'a_{dec}', 'Rate at which it falls', 'Key run_speed_dec'],
          ['m_run_decelerate_rate_over', 'a_{stop}', 'Second deceleration rate', 'Key run_speed_dec_over'],
          ['m_final_stop_distance', 'd_{stop}', 'Final stop distance', 'Key run_stop_region'],
          ['m_pre_stop_distance', 'd_{pre}', 'Pre-stop distance', 'Key pre_stop_distance'],
          ['tag_pre_detect_dis', 'd_{tag}', 'Tag pre-detect distance', 'Key tag_pre_detect_dis'],
          ['m_blind_dis', 'd_{blind}', 'Travel allowed with a tape sensor off the tape', 'Key blind_dis'],
          ['stop_level', '\\kappa', 'Stop level: the argument of the last stop() call', ''],
          ['#', 'Tracking law'],
          ['kp, kd, ka', 'k_p,\\ k_d,\\ k_a', 'Gains on the lateral error, its change and the heading error', 'Keys kp, kd, ka'],
          ['m_max_delta_diff', '\\Delta e_{y,max}', 'Limit on the change of the lateral error in one tick', 'Key max_delta_diff'],
          ['dis_influence_factor', 'c_{y,max}', 'Limit on the lateral correction', 'Hardcoded'],
          ['angle_influence_factor', 'c_{\\theta,max}', 'Limit on the heading correction', 'Hardcoded'],
          ['#', 'Rotation in place'],
          ['l_pre_turn_dir', '\\sigma', 'Direction of the turn', ''],
          ['l_pre_turn_aim_angle_abs', '\\Theta', 'Angle to turn, fixed when the rotation starts', ''],
          ['l_pre_turn_ontime_angle_abs', '\\varphi', 'Angle turned so far', 'Sum of the absolute heading increments'],
          ['m_aim_head_angle', '\\theta_{tgt}', 'Target heading in a turn before an edge', ''],
          ['m_last_turn_ctrl_speed', '\\omega', 'Yaw rate during rotation in place', 'calc_turn_speed()'],
          ['m_min_turnspeed_limit', '\\omega_{min}', 'Creep rate near the target and during the tape search', 'Key turn_min_rate'],
          ['m_max_turnspeed_limit', '\\omega_{max}', 'Largest yaw rate of a rotation in place', 'Key turn_max_rate'],
          ['m_turn_accelerate_rate', '\\dot{\\omega}_{acc}', 'Rate at which the yaw rate rises', 'Key turn_rate_acc'],
          ['m_turn_decelerate_rate', '\\dot{\\omega}_{dec}', 'Rate at which the yaw rate falls', 'Key turn_rate_dec'],
          ['m_precise_stop_angle_region', '\\theta_{slow}', 'Remaining angle below which the rotation creeps', 'Key turn_stop_region'],
          ['m_pre_stop_angle', '\\theta_{pre}', 'Angle before the target at which the tape search begins', 'Key pre_stop_angle'],
          ['m_allow_turn_incream', '\\theta_{over}', 'Angle past the target at which the tape search is given up', 'Key allow_turn_incream'],
          ['#', 'Wheel commands'],
          ['ctrl_decision_f[2], ctrl_decision_b[2]', 'v_{cmd},\\ \\delta', 'For the front and back wheel: [0] the drive speed, [1] the steering angle', 'To m_aim_speed and m_aim_angle of {tongyi}, through updateAimSpeedAngle()'],
          ['#', 'Geometry and signs, from the config'],
          ['auto_f, auto_b', '\\rho', 'Where each wheel sits: a radius rho and an angle theta', 'Keys auto_f_rho, auto_f_theta, auto_b_rho, auto_b_theta'],
          ['manual_f, manual_b', '\\delta_{rot}', 'A radius rho and an angle tau; tau sets the steering angle for a rotation', 'Keys manual_rho, manual_tau'],
          ['mgs_distance_fb, mgs_distance_lr', '\\ell', 'Distance between the two sensors in use', 'Keys of the same names'],
          ['steer_in_13', '', 'Which diagonal the wheels sit on', 'Key quadrant_13'],
          ['Steer_F_Pos_Dir, Steer_B_Pos_Dir', '\\sigma_f,\\ \\sigma_b', 'Sign applied to each position count', 'Keys of the same names'],
          ['Steer_F_Run_Dir, Steer_B_Run_Dir', '', 'Sign applied to each speed command', 'Keys of the same names'],
          ['Angle_Direction_Upload', '\\sigma_\\theta', 'Sign applied to the heading increment in the turn before an edge', 'Key m_Angle_Direction_Upload'],
          ['#', 'Not members: variables of the file inav_mag_ds.cpp'],
          ['rt_bs', 'e_y', 'Tape error; rt_bs.normal is the lateral error', 'Copied to {glob} at :2087'],
          ['rt_speed', '\\bar{v}_t,\\ \\omega', 'Commanded travel speed and yaw rate', 'Copied to {glob}'],
          ['rotate_action', '\\theta_{tgt}', 'The rotate action at a node; its act_data is the target heading', 'Set by setRotateAction()']],
        methods: [['onTimer()', 'Runs every tick and calls the function for the work mode'], ['run_path()', 'Takes over the current and the next edge'],
                  ['calc_driver_data()', 'Reads both wheels and fills steer_rt_pos_dev[]'], ['calc_position()', 'Adds the distance travelled and places the pose on the edge'],
                  ['calc_diff()', 'Computes the tape errors'], ['calc_run_speed()', 'The speed ramp'], ['calc_ctrl_decision()', 'The tracking law: fills ctrl_decision_f[] and _b[]'],
                  ['runToAimAngle()', 'One tick of a rotation at a node'], ['preprocess_preTurnCtrl()', 'One tick of the turn before an edge'],
                  ['loadParam()', 'Reads the config keys into the members']] },
      steer: { name: 'SteerWheel', stereo: 'interface', x: 326, y: 118, w: 154, ops: ['getRtPosition()', 'updateAimSpeedAngle()'],
        at: 'iPlat/device/motor_driver.h:115', parents: 'none',
        role: 'Interface to one steered drive wheel, whatever its maker. Navigation only ever uses this type.',
        members: [],
        methods: [['getRtPosition()', 'Returns the position count and the distance per count'], ['getRtSpeedAngle()', 'Returns the measured speed in mm/s and the steering angle in degrees'],
                  ['updateAimSpeedAngle()', 'Takes a drive speed in mm/s and a steering angle in degrees'], ['updateAimSpeedAngleRate()', 'Takes a drive speed and a steering rate']] },
      tongyi: { name: 'TongYiSteerWheelII', x: 524, y: 118, w: 152,
        attrs: [['m_position_r', 'N', 'N'], ['m_aim_speed', 'v_{cmd}', ''], ['m_aim_angle', '\\delta', ''], ['counts_2_mm', 'q_s', '']],
        at: 'iElement/motor_driver/tongyi_steer_wheel.h:28', parents: '{steer}, {candev}',
        role: 'Driver for one wheel: a traction drive and a steering drive on the CAN bus. There are two objects, "front" and "back".',
        members: [
          ['#', 'Reported by the drives'],
          ['m_position_r', 'N_f,\\ N_b', 'Position count of the traction drive', 'From its frame, bytes 0 to 3. Read by {nav} through getRtPosition().'],
          ['m_rt_speed', '', 'Measured speed of the traction drive, in 0.1 r/min', 'From the same frame, bytes 4 to 7'],
          ['m_position_t', '', 'Position count of the steering drive, times Turn_Dir', 'From the steering drive\'s frame'],
          ['m_status_r, m_status_t', '', 'Status word of each drive', ''],
          ['m_last_time, m_last_time_t', '', 'When each drive last sent a frame', 'm_last_time is inherited from {candev}'],
          ['#', 'Commanded by navigation'],
          ['m_aim_speed', 'v_{cmd}', 'Drive speed to send, times Run_Dir', 'From ctrl_decision_f[0] or _b[0] of {nav}'],
          ['m_aim_angle', '\\delta', 'Steering angle to send, clamped and times Turn_Dir', 'From ctrl_decision_f[1] or _b[1] of {nav}'],
          ['#', 'From the config'],
          ['node_id_run, node_id_turn', '', 'CAN address of the traction and the steering drive', 'Keys of the same names'],
          ['m_diameter', 'D_w', 'Diameter of the drive wheel', 'Key diameter'],
          ['m_gear_ratio_r, m_gear_ratio_t', 'n_r,\\ n_t', 'Traction and steering reduction', 'Keys gear_ratio_r, gear_ratio_t'],
          ['m_cycle_pulse_r, m_cycle_pulse_t', 'N_{rev}', 'Counts per motor turn', 'Keys cycle_pulse_r, cycle_pulse_t'],
          ['m_min_angle, m_max_angle', '\\delta_{max}', 'Steering angle limits', 'Keys min_angle, max_angle'],
          ['m_Run_Dir, m_Turn_Dir', '', 'Signs applied to the speed command and to the steering angle and count', 'Keys Run_Dir, Turn_Dir'],
          ['#', 'Computed once'],
          ['counts_2_mm', 'q_s', 'Distance the wheel rolls per position count', 'tongyi_steer_wheel.cpp:718'],
          ['mmps_2_dec', '', 'Drive speed units per mm/s', ':717'],
          ['degree_2_inc', '', 'Steering counts per degree', ':721']],
        methods: [['dealCanFrame()', 'Decodes each frame from the two drives'], ['getRtPosition()', 'Returns m_position_r and counts_2_mm'],
                  ['updateAimSpeedAngle()', 'Stores m_aim_speed and m_aim_angle; sends nothing'], ['flushCtrlData()', 'Sends the stored targets to the drives. The application\'s timer calls it.']] },
      mag: { name: 'MagSensor', stereo: 'interface', x: 326, y: 228, w: 154, ops: ['getCenterData()'],
        at: 'iPlat/device/magsensor.h:23', parents: 'none',
        role: 'Interface to one tape sensor. MagTapeSensor is a second name for the same type.',
        members: [],
        methods: [['getCenterData()', 'Gives the filtered reading and returns whether the sensor is on the tape'], ['getOriginData()', 'Gives the latest unfiltered reading'],
                  ['has_fork()', 'Whether a second strip is seen']] },
      hmag: { name: 'HinsonMagTapeSensor', x: 524, y: 228, w: 152,
        attrs: [['data_cache[5]', '\\tilde{m}', ''], ['lost_tap_cache[5]', 'z', 'z'], ['gain', 'g', 'g']],
        at: 'iElement/magsensors/hinson_mgs.h:18', parents: '{mag}, {candev}',
        role: 'Driver for one tape sensor. There are four objects: "front", "back", "left" and "right".',
        members: [['data_cache[5]', '\\tilde{m}', 'The last five readings as stored: the position, or 0 when no tape was seen', 'From the sensor\'s frame, bytes 2 and 3'],
                  ['lost_tap_cache[5]', 'z', 'For the same five frames: 1 if no tape was seen', 'The opposite of the tape-seen flag'],
                  ['cache_index', '', 'Which of the five places is written next', ''],
                  ['gain', 'g', 'Offset added to the reading', 'Key gain'],
                  ['negative_dir', '', 'Whether the reading is negated', 'Config'],
                  ['node_id', '', 'CAN address of the sensor', 'Key node_id'],
                  ['m_last_time', '', 'When the sensor last sent a good frame', 'Inherited from {candev}']],
        methods: [['dealCanFrame()', 'Decodes one frame and stores the reading'], ['getCenterData()', 'Median filter over the five readings, plus the offset. Read by {nav}.'],
                  ['isAlive()', 'Whether frames still arrive']] },
      rfid: { name: 'RfidIface', stereo: 'interface', x: 326, y: 326, w: 154, ops: ['getLastIDAngle()'],
        at: 'iPlat/device/rfid.h:28', parents: 'none',
        role: 'Interface to the floor tag reader.',
        members: [],
        methods: [['getLastIDAngle()', 'Gives the id and angle of a newly read tag'], ['getLastID()', 'Gives the id only'], ['getLastAngle()', 'Gives the angle only']] },
      hrfid: { name: 'HinsonRfidReader', x: 524, y: 326, w: 152,
        attrs: [['m_last_id'], ['last_angle_', '\\theta_{tag}', ''], ['angle_correct', '\\theta_{off}', '']],
        at: 'GalaxyBattleShip/hinson_rfid.h:14', parents: '{rfid}',
        role: 'Driver for the tag reader, on a serial port. There is one object.',
        members: [['m_last_id', '', 'Id of the last tag read', ''],
                  ['last_angle_', '\\theta_{tag}', 'Angle the reader reports for that tag, after the offset', 'Read by {nav} in tagDetectProcess()'],
                  ['angle_correct', '\\theta_{off}', 'Offset added to the angle', 'Key angle_correct'],
                  ['new_data_flag, new_data_flag_angle_', '', 'Whether a tag was read since the last query', ''],
                  ['m_serial', '', 'The serial port', '']],
        methods: [['recvData()', 'Decodes the bytes from the serial port'], ['getLastIDAngle()', 'Gives the id and angle once per new tag']] },
      path: { name: 'IMainPath', stereo: 'struct', x: 16, y: 470, w: 130, attrs: [['node[2]'], ['length', 'L', 'L'], ['max_speed', 'v_{edge}', '']],
        at: 'iPlat/api/api_data.h:171', parents: 'none',
        role: 'One edge of an order, as navigation receives it.',
        members: [['node[2]', '', 'Start node [0] and end node [1]', ''],
                  ['node[i].x, node[i].y', 'x_0, y_0,\\ x_1, y_1', 'Node position in the map', 'From the order'],
                  ['node[i].dir_angle', '\\psi,\\ \\psi_1', 'Direction of the edge at that node', ''],
                  ['node[i].theta, has_theta', '\\theta_{node}', 'Heading the order asks for at the node, if any', ''],
                  ['node[i].tag_id', '', 'Id of the floor tag at the node', ''],
                  ['length', 'L', 'Length of the edge', ''],
                  ['max_speed', 'v_{edge}', 'Speed the edge asks for', ''],
                  ['type', '', 'Line, arc or Bezier curve', '']],
        methods: [] },
      glob: { name: 'Global_<T>', stereo: 'template', x: 176, y: 470, w: 150, attrs: [['m_rdata : T']], ops: ['Get(), Set()'],
        at: 'iPlat/itools/iutility.h:210', parents: 'none',
        role: 'One shared value of type T for the whole program, behind a lock. Navigation uses four: Global_<IPose>, Global_<ISpeed>, Global_<IBias> and Global_<IMoveMode>.',
        members: [['m_rdata', '', 'The shared value. There is one per type T, not one per object.', ''],
                  ['m_mtxrt', '', 'The lock', ''],
                  ['#', 'The four that navigation uses'],
                  ['Global_<IPose>', 'p_x,\\ p_y,\\ p_\\theta', 'Shared copy of the pose', 'Written by {nav} and {project}; read by the API'],
                  ['Global_<ISpeed>', '\\bar{v}_t,\\ \\omega', 'Commanded travel speed and yaw rate', 'Written by {nav}'],
                  ['Global_<IBias>', 'e_y,\\ e_\\theta', 'Tape error', 'Written by {nav}'],
                  ['Global_<IMoveMode>', '', 'Travel type and base angle', 'Written by {nav}']],
        methods: [['Get()', 'Copies the shared value out'], ['Set()', 'Replaces the shared value']] },
      project: { name: 'Project', x: 366, y: 470, w: 120,
        at: 'GalaxyBattleShip/project.h:54', parents: '{hsm}, IPrj (not drawn)',
        role: 'The application. It turns an order into edges, calls navigation, handles relocation from a tag, and runs the timer that sends the wheel commands.',
        members: [],
        methods: [['iplat::GetNavObj().run_path()', 'Hands navigation the current and next edge (project.cpp:1357)'],
                  ['iplat::GetSteerModule() and two more', 'Give navigation its device pointers from {hw} (project.cpp:3651-3668)'],
                  ['flushCtrlData() on both wheels', 'Sends the stored wheel commands (project.cpp:565-566)']] },
      hw: { name: 'HardwarePtr', stereo: 'singleton', x: 642, y: 456, w: 174, attrs: [['steer_wheel[2]'], ['mgs[4]'], ['rfid_reader']],
        at: 'GalaxyBattleShip/hardware_ptr.h:71', parents: 'none',
        role: 'The one object that creates and holds every device driver.',
        members: [['steer_wheel[2]', '', 'The front and back wheel drivers', 'Two objects of {tongyi}, created at hardware_ptr.cpp:74-75'],
                  ['mgs[4]', '', 'The front, back, left and right tape sensor drivers', 'Four objects of {hmag}, :64-67'],
                  ['rfid_reader', '', 'The tag reader driver', 'One object of {hrfid}, :69']],
        methods: [['get_instance()', 'Returns the one object']] }
    };
    // Relations. kind: gen (inherits), comp (creates and holds), assoc (holds a pointer), dep (calls).
    // pts: the line, from the class at the tail to the class at the head. label: [text, x, y, anchor].
    var R = [
      { kind: 'gen', pts: [[56, 110], [56, 59]] },
      { kind: 'gen', pts: [[171, 110], [171, 86]] },
      { kind: 'comp', pts: [[226, 40], [326, 40]], labels: [['m_pose', 280, 34, 'middle'], ['1', 319, 53, 'end']] },
      { kind: 'dep', pts: [[634, 34], [696, 34]], labels: [['calls', 664, 28, 'middle']] },
      { kind: 'assoc', pts: [[230, 160], [326, 160]], labels: [['m_steers', 276, 154, 'middle'], ['2', 317, 173, 'end']] },
      { kind: 'assoc', pts: [[230, 262], [326, 262]], labels: [['m_msgs', 276, 256, 'middle'], ['4', 317, 275, 'end']] },
      { kind: 'assoc', pts: [[230, 360], [326, 360]], labels: [['m_rfid_reader', 276, 354, 'middle'], ['1', 317, 373, 'end']] },
      { kind: 'gen', pts: [[524, 136], [480, 136]] },
      { kind: 'gen', pts: [[524, 246], [480, 246]] },
      { kind: 'gen', pts: [[524, 344], [480, 344]] },
      { kind: 'gen', pts: [[676, 130], [756, 130], [756, 82]] },
      { kind: 'gen', pts: [[676, 240], [756, 240], [756, 130]], join: true },
      { kind: 'comp', pts: [[712, 456], [712, 196], [676, 196]], labels: [['2', 682, 190, 'start']] },
      { kind: 'comp', pts: [[712, 290], [676, 290]], join: true, labels: [['4', 682, 284, 'start']] },
      { kind: 'comp', pts: [[712, 388], [676, 388]], join: true, labels: [['1', 682, 382, 'start']] },
      { kind: 'assoc', pts: [[40, 418], [40, 470]], labels: [['m_cur_path,', 47, 437, 'start'], ['m_next_path', 47, 450, 'start']] },
      { kind: 'dep', pts: [[200, 418], [200, 470]], labels: [['Get(), Set()', 207, 462, 'start']] },
      { kind: 'dep', pts: [[426, 470], [426, 408], [230, 408]], labels: [['run_path(), stop()', 240, 402, 'start']] },
      { kind: 'dep', pts: [[366, 492], [326, 492]] },
      { kind: 'dep', pts: [[486, 492], [642, 492]], labels: [['get_instance()', 564, 486, 'middle']] }
    ];
    var KINDS = { gen: 'Inherits', comp: 'Creates and holds', assoc: 'Holds a pointer to', dep: 'Calls' };
    var st = { sel: 'nav', show: 'all' };

    fig.appendChild(H('h4', {}, 'Classes of the navigation code and its devices'));
    var svg = S('svg', { viewBox: '0 0 832 570', role: 'img',
                         'aria-label': 'UML class diagram: INavMagDS, its two base classes, the three device interfaces, their drivers, and the objects that create and connect them' });
    var gRel = S('g'), gBox = S('g');
    svg.appendChild(gRel); svg.appendChild(gBox);
    fig.appendChild(svg);

    // box geometry
    var NAME_H = 22, STEREO_H = 12, LINE_H = 15, PAD = 8;
    Object.keys(C).forEach(function (id) {
      var c = C[id];
      c.id = id; c.attrs = c.attrs || []; c.ops = c.ops || [];
      c.headH = NAME_H + (c.stereo ? STEREO_H : 0);
      c.attrH = c.attrs.length ? c.attrs.length * LINE_H + PAD : 0;
      c.opH = c.ops.length ? c.ops.length * LINE_H + PAD : 0;
      c.h = c.headH + c.attrH + c.opH + (c.attrs.length || c.ops.length ? 0 : 6);
    });
    function head(kind, p, q) {   // the UML end mark at p, for a line that arrives from q
      var a = Math.atan2(p[1] - q[1], p[0] - q[0]), co = Math.cos(a), si = Math.sin(a);
      function pt(l, t) { return fmt(p[0] - l * co + t * si, 1) + ',' + fmt(p[1] - l * si - t * co, 1); }
      if (kind === 'gen') return S('path', { d: 'M' + pt(0, 0) + ' L' + pt(13, 7) + ' L' + pt(13, -7) + ' Z', class: 'f-card s-ink', 'stroke-width': 1.5 });
      return S('path', { d: 'M' + pt(10, 5) + ' L' + pt(0, 0) + ' L' + pt(10, -5), class: 'f-none s-ink', 'stroke-width': 1.5 });
    }
    function diamond(p, q) {      // the filled diamond at p, for a line that leaves towards q
      var a = Math.atan2(q[1] - p[1], q[0] - p[0]), co = Math.cos(a), si = Math.sin(a);
      function pt(l, t) { return fmt(p[0] + l * co - t * si, 1) + ',' + fmt(p[1] + l * si + t * co, 1); }
      return S('path', { d: 'M' + pt(0, 0) + ' L' + pt(8, 5) + ' L' + pt(16, 0) + ' L' + pt(8, -5) + ' Z', class: 'f-ink s-ink', 'stroke-width': 1 });
    }
    function drawRelations() {
      gRel.textContent = '';
      R.forEach(function (r) {
        var g = S('g', { opacity: st.show === 'all' || st.show === r.kind ? 1 : 0.12 }), n = r.pts.length;
        g.appendChild(S('polyline', { points: r.pts.map(function (p) { return p[0] + ',' + p[1]; }).join(' '), class: 'f-none s-ink',
                                      'stroke-width': 1.5, 'stroke-dasharray': r.kind === 'dep' ? '6 4' : '' }));
        if (r.kind === 'comp') { if (!r.join) g.appendChild(diamond(r.pts[0], r.pts[1])); }
        else if (!r.join) g.appendChild(head(r.kind, r.pts[n - 1], r.pts[n - 2]));
        if (r.join) g.appendChild(S('circle', { cx: r.pts[r.kind === 'comp' ? 0 : n - 1][0], cy: r.pts[r.kind === 'comp' ? 0 : n - 1][1], r: 2.4, class: 'f-ink' }));
        (r.labels || []).forEach(function (l) {
          g.appendChild(S('text', { x: l[1], y: l[2], 'text-anchor': l[3], class: 'mono', style: 'font-size:10.5px' }, [l[0]]));
        });
        gRel.appendChild(g);
      });
    }
    function drawBoxes() {
      gBox.textContent = '';
      Object.keys(C).forEach(function (id) {
        var c = C[id], sel = st.sel === id, g = S('g', { tabindex: 0, role: 'button', 'aria-label': 'Class ' + c.name, 'data-class': id });
        g.style.cursor = 'pointer';
        g.appendChild(S('rect', { x: c.x, y: c.y, width: c.w, height: c.h, class: 'f-card ' + (sel ? 's-accent' : 's-ink'), 'stroke-width': sel ? 2.6 : 1.4 }));
        g.appendChild(S('rect', { x: c.x, y: c.y, width: c.w, height: c.headH, class: sel ? 'f-accent' : 'f-primary', opacity: sel ? 0.2 : 0.1 }));
        var y = c.y;
        if (c.stereo) g.appendChild(S('text', { x: c.x + c.w / 2, y: y + 12, 'text-anchor': 'middle', style: 'font-size:10px' }, ['«' + c.stereo + '»']));
        var nm = S('text', { x: c.x + c.w / 2, y: y + c.headH - 7, 'text-anchor': 'middle', class: 'strong', style: 'font-size:12.5px' }, [c.name]);
        if (c.stereo === 'abstract' || c.stereo === 'interface') nm.setAttribute('font-style', 'italic');
        g.appendChild(nm);
        y += c.headH;
        [[c.attrs, c.attrH], [c.ops.map(function (o) { return [o]; }), c.opH]].forEach(function (part) {
          if (!part[0].length) return;
          g.appendChild(S('line', { x1: c.x, y1: y, x2: c.x + c.w, y2: y, class: 's-ink', 'stroke-width': 1 }));
          part[0].forEach(function (a, i) {
            var ly = y + PAD / 2 + (i + 1) * LINE_H - 4;
            g.appendChild(S('text', { x: c.x + 7, y: ly, class: 'mono', style: 'font-size:10.5px' }, [a[0]]));
            if (a[1]) g.appendChild(mathLabel(a[1], c.x + c.w - 6, ly, { size: 12, anchor: 'end', bg: false, color: 'var(--ink)', plain: a[2] || '' }));
          });
          y += part[1];
        });
        g.addEventListener('click', function () { pick(id); });
        g.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pick(id); } });
        gBox.appendChild(g);
      });
    }
    function mark(kind) {
      var line = '<line x1="2" y1="7" x2="' + (kind === 'gen' ? 31 : 44) + '" y2="7" stroke="currentColor" stroke-width="1.5"' +
        (kind === 'dep' ? ' stroke-dasharray="5 3"' : '') + '/>';
      var end = kind === 'gen' ? '<path d="M44,7 L31,1 L31,13 Z" fill="none" stroke="currentColor" stroke-width="1.5"/>'
        : kind === 'comp' ? '<path d="M2,7 L10,2.5 L18,7 L10,11.5 Z" fill="currentColor"/>'
        : '<path d="M35,2.5 L44,7 L35,11.5" fill="none" stroke="currentColor" stroke-width="1.5"/>';
      return '<svg viewBox="0 0 46 14" aria-hidden="true">' + line + end + '</svg>';
    }
    fig.appendChild(H('div', { class: 'legend uml-legend', html:
      '<span>' + mark('gen') + 'Inherits from the class at the triangle</span>' +
      '<span>' + mark('comp') + 'The class at the diamond creates and holds the other</span>' +
      '<span>' + mark('assoc') + 'Holds a pointer to: the member\'s name, and how many</span>' +
      '<span>' + mark('dep') + 'Calls</span>' +
      '<span><span class="sw" style="color:var(--accent);border-top-width:3px"></span>The selected class</span>' }));
    figCaption(fig, 'UML class diagram of the navigation code. Each box is a class: its name, the members these notes use most ' +
      'with their symbols, and its main functions. Names in italics are interfaces: types that only list functions. ' +
      '<code>INavMagDS</code> holds pointers of the interface types, and the drivers on the right supply the code behind them. ' +
      'Classes outside navigation and its devices are left out, and so are <code>Project</code>\'s own base classes. ' +
      'Click a class to list its members under the drawing.');

    var selClass = select('Class', Object.keys(C).map(function (id) { return [id, C[id].name]; }), st.sel, function (v) { pick(v); });
    var selEl = selClass.querySelector('select');
    fig.appendChild(H('div', { class: 'controls' }, [
      selClass,
      select('Relations shown', [['all', 'All'], ['gen', 'Inheritance only'], ['comp', 'Creates and holds'], ['assoc', 'Holds a pointer to'], ['dep', 'Calls']],
        st.show, function (v) { st.show = v; drawRelations(); })
    ]));
    var cardEl = H('div', { class: 'uml-card' });
    fig.appendChild(cardEl);
    fig.appendChild(H('p', { class: 'note', html: 'Read from the class declarations. A line reference that starts with a colon is in ' +
      '<code>iNavMagDSII/inav_mag_ds.cpp</code>. Members that these notes do not use are left out of the lists.' }));

    function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
    function rich(s) {   // escape, then turn {id} into a button that selects that class
      return esc(s).replace(/\{(\w+)\}/g, function (m, id) {
        return C[id] ? '<button type="button" class="uml-link" data-goto="' + id + '">' + esc(C[id].name) + '</button>' : m;
      });
    }
    function related(id) {
      var out = [];
      function has(c, p) { return p[0] >= c.x - 1 && p[0] <= c.x + c.w + 1 && p[1] >= c.y - 1 && p[1] <= c.y + c.h + 1; }
      function at(p) { return Object.keys(C).filter(function (k) { return has(C[k], p); })[0]; }
      R.forEach(function (r) {
        var tail = r.tail || at(r.pts[0]), headId = r.head || at(r.pts[r.pts.length - 1]);
        if (tail === id && headId) { if (r.kind !== 'gen') out.push(KINDS[r.kind] + ' {' + headId + '}'); }
        else if (headId === id && tail) out.push({ gen: 'Inherited by', comp: 'Created and held by', assoc: 'Pointed to by', dep: 'Called by' }[r.kind] + ' {' + tail + '}');
      });
      return out;
    }
    // The two branches that join another line start or end on that line, not on a box.
    R[11].head = 'candev'; R[13].tail = 'hw'; R[14].tail = 'hw';
    function renderCard() {
      var c = C[st.sel];
      if (mathOn() && MathJax.typesetClear) MathJax.typesetClear([cardEl]);
      var h = '<div class="uml-head">' + (c.stereo ? '<span class="uml-stereo">«' + c.stereo + '»</span>' : '') +
        '<b>' + esc(c.name) + '</b><span class="uml-at"><code>' + esc(c.at) + '</code></span></div>' +
        '<p class="uml-role">' + rich(c.role) + '</p>' +
        '<p class="uml-rel"><b>Inherits from:</b> ' + rich(c.parents) + '. <b>Other lines in the diagram:</b> ' + rich(related(c.id).join('; ')) + '.</p>';
      if (c.members.length) {
        h += '<div class="table-wrap"><table class="uml-members"><thead><tr><th>Member</th><th>Symbol</th><th>What it holds</th><th>Set from, or goes to</th></tr></thead><tbody>' +
          c.members.map(function (m) {
            if (m[0] === '#') return '<tr class="grp"><td colspan="4">' + esc(m[1]) + '</td></tr>';
            return '<tr><td><code>' + esc(m[0]) + '</code></td><td>' + (m[1] ? '\\(' + m[1] + '\\)' : '') + '</td><td>' + rich(m[2]) + '</td><td>' + rich(m[3]) + '</td></tr>';
          }).join('') + '</tbody></table></div>';
      } else {
        h += '<p class="uml-rel">No data members: this type only lists functions.</p>';
      }
      if (c.methods.length) {
        h += '<div class="table-wrap"><table class="uml-members"><thead><tr><th>Function</th><th>What it does</th></tr></thead><tbody>' +
          c.methods.map(function (m) { return '<tr><td><code>' + esc(m[0]) + '</code></td><td>' + rich(m[1]) + '</td></tr>'; }).join('') +
          '</tbody></table></div>';
      }
      cardEl.innerHTML = h;
      if (mathOn() && MathJax.typesetPromise) MathJax.typesetPromise([cardEl]).catch(function () {});
    }
    cardEl.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-goto]');
      if (b) pick(b.getAttribute('data-goto'));
    });
    function pick(id) { st.sel = id; selEl.value = id; drawBoxes(); renderCard(); }
    function draw() { drawRelations(); drawBoxes(); renderCard(); }
    draw();
    afterMath(draw);
  };

  // ------------------------------------------------------------------ call tree of one navigation tick
  W['call-tree-tick'] = function (fig) {
    var DS = sy('Δs', 'f') + ', ' + sy('Δs', 'b');
    // A node: fn (the function), at (where it is defined or called), why (html), cond (the test that selects it),
    // hit (this is calc_driver_data), reads (what it does with the wheel travel), mode, detail (hidden in the short view).
    var TREE = { fn: 'I_NAV_TIMER_SIG', at: 'every 20 ms', why: 'The navigation timer\'s event, set up at <code>:2527-2528</code>', event: true, kids: [
      { fn: 'INavMagDS::base()', at: ':2533', why: 'The state machine\'s one state. It handles this event only.', kids: [
        { fn: 'onTimer()', at: ':2554', why: 'Picks one of three functions by the work mode', kids: [
          { mode: 'path', cond: 'Work mode: path', fn: 'onTimerPath()', at: ':3246', why: 'Driving an edge of an order', kids: [
            { hit: true, fn: 'calc_driver_data()', at: 'called at :3250', why: 'First line. Runs whether or not there is an edge.' },
            { cond: 'An edge is set', fn: 'onTimerPathRun()', at: ':3268', why: 'Picks by the segment phase. <code>onTimerPathStop()</code> (<code>:3302</code>) calls the same function.', kids: [
              { cond: 'Step_Pre', fn: 'auto_run_preprocessing()', at: ':673', why: 'The turn before an edge, in four steps', kids: [
                { cond: 'Step 0', fn: 'preprocess_stopStable()', at: ':960', reads: 'standstill test (<code>:963-964</code>)' },
                { cond: 'Step 1', fn: 'preprocess_adjSteer2RotateState()', at: ':976', why: 'Turns the wheels for a rotation', detail: true },
                { cond: 'Step 2', fn: 'preprocess_preTurnCtrl()', at: ':1001', reads: 'heading ' + sy('p', 'θ') + ' and angle turned ' + sy('φ') + ' (<code>:1027-1039</code>); standstill tests (<code>:1069-1070</code>, <code>:1115-1116</code>)' },
                { cond: 'Step 3', fn: 'preprocess_adjSteer2RunState()', at: ':1225', why: 'Turns the wheels back for driving', detail: true }
              ] },
              { cond: 'Step_Run', fn: 'auto_run_running()', at: ':1238', reads: 'distance along the edge ' + sy('s') + ' (<code>:1242</code>)', kids: [
                { fn: 'tagDetectProcess()', at: 'called at :1250', detail: true }, { fn: 'calc_position()', at: 'called at :1252', why: 'Takes the distance from <code>:1242</code>', detail: true },
                { fn: 'calc_diff()', at: 'called at :1259', detail: true }, { fn: 'calc_run_speed()', at: 'called at :1299', detail: true },
                { fn: 'calc_ctrl_decision()', at: 'called at :1301', detail: true }
              ] },
              { cond: 'Step_Over', fn: 'auto_run_overprocessing()', at: ':2207', reads: 'distance along the edge ' + sy('s') + ' (<code>:2213</code>); standstill test (<code>:2236</code>)' },
              { cond: 'Step_End', fn: 'auto_run_endprocessing()', at: ':2195', why: 'Marks the edge complete', detail: true },
              { cond: 'Then, in every phase', fn: 'updateAimSpeedAngle() on both wheels', at: ':3290-3291', why: 'Stores the wheel commands in the wheel drivers', detail: true }
            ] },
            { cond: 'No edge', fn: 'updateAimSpeedAngle(0, …) on both wheels', at: ':3261-3262', why: 'Commands zero speed. The wheel travel just computed is not used.', detail: true }
          ] },
          { mode: 'act', cond: 'Work mode: node action', fn: 'onTimerAction()', at: ':2899', why: 'Rotating in place at a node', kids: [
            { hit: true, fn: 'calc_driver_data()', at: 'called at :2903', why: 'First line. Runs whether or not an action is active.' },
            { cond: 'An action is active', fn: 'processRotateAction()', at: ':2925', why: 'Three steps: wheels to the rotation angle, rotate, wheels back', kids: [
              { cond: 'Step 2', fn: 'runToAimAngle()', at: ':3009, called at :2954', reads: 'heading ' + sy('p', 'θ') + ' and angle turned ' + sy('φ') + ' (<code>:3036-3049</code>); standstill tests (<code>:3074-3075</code>, <code>:3122-3123</code>)' }
            ] },
            { cond: 'Then, if an action is active', fn: 'updateAimSpeedAngle() on both wheels', at: ':2917-2918', why: 'Stores the wheel commands in the wheel drivers', detail: true }
          ] },
          { mode: 'cmd', cond: 'Work mode: manual command', fn: 'onTimerCommand()', at: ':2576', why: 'Driving by joystick or panel', kids: [
            { hit: true, fn: 'calc_driver_data()', at: 'called at :2578', why: 'First line' },
            { cond: 'Running or starting', fn: 'onTimerCommandRun()', at: ':2586', why: 'Does not read the wheel travel' },
            { cond: 'Otherwise', fn: 'onTimerCommandStop()', at: ':2770', why: 'Does not read the wheel travel' }
          ] },
          { mode: 'none', cond: 'Any other value', fn: 'No call', at: ':2570-2574', why: 'Sets the work mode to manual command and returns. <code>calc_driver_data()</code> does not run on this tick.', detail: true, plain: true }
        ] }
      ] }
    ] };
    var MODES = { all: 'All three', path: 'Path: driving an edge', act: 'Node action: rotating at a node', cmd: 'Manual command' };
    var SUMMARY = {
      path: ['onTimerPath()', ':3250', 'By phase: <code>preprocess_stopStable()</code>, <code>preprocess_preTurnCtrl()</code>, <code>auto_run_running()</code>, <code>auto_run_overprocessing()</code>'],
      act: ['onTimerAction()', ':2903', '<code>runToAimAngle()</code>'],
      cmd: ['onTimerCommand()', ':2578', 'Nothing']
    };
    var st = { mode: 'all', detail: 'short' };

    fig.appendChild(H('h4', {}, 'One navigation tick: where calc_driver_data runs and who reads its result'));
    var holder = H('div', { class: 'ct-holder' });
    fig.appendChild(holder);
    fig.appendChild(H('div', { class: 'legend', html:
      '<span><span class="ct-key hit"></span><code>calc_driver_data()</code></span>' +
      '<span><span class="ct-key read"></span>Reads the wheel travel ' + DS + ' that it stored</span>' +
      '<span><span class="ct-tag cond">Label</span>The test that selects the call</span>' }));
    figCaption(fig, 'The call tree of one navigation tick, top to bottom: each function calls the ones indented under it. ' +
      '<code>calc_driver_data()</code> is the first call in each work mode\'s function, so it runs once per tick and before ' +
      'every function that reads the wheel travel. Line references are in <code>iNavMagDSII/inav_mag_ds.cpp</code>.');
    fig.appendChild(H('div', { class: 'controls' }, [
      select('Work mode', Object.keys(MODES).map(function (k) { return [k, MODES[k]]; }), st.mode, function (v) { st.mode = v; draw(); }),
      select('Detail', [['short', 'calc_driver_data and its readers'], ['full', 'Every call in the tick']], st.detail, function (v) { st.detail = v; draw(); })
    ]));
    var table = H('table', { class: 'readout' });
    fig.appendChild(H('div', { class: 'table-wrap' }, table));
    fig.appendChild(H('p', { class: 'note', html: 'Read from the code. All of this runs on one thread, the event thread; ' + figRef('call-stacks-threads') +
      ' shows the other threads involved.' }));

    function keep(n) {   // whether the node, or anything under it, is shown
      if (n.mode && st.mode !== 'all' && n.mode !== st.mode) return false;
      if (st.detail === 'full' || !n.detail) return true;
      return (n.kids || []).some(keep);
    }
    function node(n) {
      var cls = 'ct-frame' + (n.hit ? ' hit' : '') + (n.reads ? ' read' : '') + (n.event ? ' event' : '');
      var parts = [];
      if (n.cond) parts.push(H('span', { class: 'ct-tag cond' }, n.cond));
      parts.push(n.plain ? H('b', {}, n.fn) : H('code', {}, n.fn));
      parts.push(H('span', { class: 'ct-at' }, n.at));
      if (n.reads) parts.push(H('span', { class: 'ct-why', html: '<b>Reads ' + DS + ':</b> ' + n.reads }));
      else if (n.why) parts.push(H('span', { class: 'ct-why', html: n.why }));
      var li = H('li', {}, [H('div', { class: cls }, parts)]);
      var kids = (n.kids || []).filter(keep);
      if (kids.length) li.appendChild(H('ul', {}, kids.map(node)));
      return li;
    }
    function draw() {
      holder.textContent = '';
      holder.appendChild(H('ul', { class: 'calltree' }, [node(TREE)]));
      var keys = st.mode === 'all' ? ['path', 'act', 'cmd'] : [st.mode];
      table.innerHTML = '<tr><th>Work mode</th><th>Called from</th><th>At</th><th>Its result is then read by</th></tr>' +
        keys.map(function (k) {
          return '<tr><td>' + MODES[k].split(':')[0] + '</td><td><code>' + SUMMARY[k][0] + '</code></td><td><code>' + SUMMARY[k][1] +
            '</code></td><td>' + SUMMARY[k][2] + '</td></tr>';
        }).join('');
    }
    draw();
  };

  // ------------------------------------------------------------------ the four threads around the encoder count
  W['call-stacks-threads'] = function (fig) {
    // share: [kind, 'w' or 'r', text]. kind picks the colour: q the event queue, n the position count, c the wheel command.
    var THREADS = [
      { name: 'Timer thread', sub: 'A loop that sleeps 1 ms', frames: [
        ['Loop: sleep 1 ms', 'iPlat/src/iplat.cpp:140-144', 'Started with the refresh thread. It has no name in the code.'],
        ['iplat_timer::timeOut(1)', 'iPlat/src/itimer.cpp:36', 'Adds 1 ms to every timer. The navigation timer is due after 20 calls.'],
        ['insert_supper_event()', 'iPlat/src/ievent.cpp:104', 'Puts <code>I_NAV_TIMER_SIG</code> at the front of the queue', ['q', 'w', 'event queue']]
      ] },
      { name: 'Event thread', sub: 'Named EventThread: handles one event at a time', frames: [
        ['event_deque::dispatchEvent()', 'iPlat/src/ievent.cpp:137', 'Waits for an event and hands it to every state machine that asked for it', ['q', 'r', 'event queue']],
        ['IHsm::dispatch()', 'iPlat/src/ihsm.cpp:65', 'Passes the event to the current state'],
        ['INavMagDS::base()', ':2533', ''],
        ['onTimer()', ':2554', 'Picks one function by the work mode'],
        ['onTimerPath(), onTimerAction() or onTimerCommand()', ':3246, :2899, :2576', ''],
        ['calc_driver_data()', ':1903', 'The first call in each of the three', null, 'hit'],
        ['TongYiSteerWheelII::getRtPosition()', 'iElement/src/tongyi_steer_wheel.cpp:59', 'Returns the count as it is at that moment. No lock.', ['n', 'r', 'm_position_r']],
        ['Later in the same tick: updateAimSpeedAngle()', 'tongyi_steer_wheel.cpp:30', 'Stores the wheel command. Sends nothing.', ['c', 'w', 'm_aim_speed, m_aim_angle'], 'later']
      ] },
      { name: 'Fast IO thread', sub: 'Named HF_IO_Thread: wakes when a CAN frame arrives', frames: [
        ['RecvIOThread_HF()', 'iPlat/src/multiplexing_io.cpp:58', 'Waits on the CAN sockets'],
        ['CanBus::dealCanBusData()', 'iPlat/src/ican_bus.cpp:66', 'Reads one frame and looks up who registered its identifier'],
        ['TongYiSteerWheelII::dealCanFrame()', 'tongyi_steer_wheel.cpp:67', 'Called for the identifiers the wheel driver registered'],
        ['decoderRealTimeSpeed()', 'tongyi_steer_wheel.cpp:206', 'Bytes 0 to 3 of the drive\'s frame become the count', ['n', 'w', 'm_position_r']]
      ] },
      { name: 'Refresh thread', sub: 'Named RefreshThread: woken every 50 ms by the application\'s timer', frames: [
        ['iplat::refreshProcess()', 'iPlat/src/irefresh.cpp:37', 'Waits until the event thread calls <code>readyToRefresh()</code> (<code>project.cpp:1910</code>, <code>:2056</code>)'],
        ['Project::refresh()', 'GalaxyBattleShip/project.cpp:519', ''],
        ['TongYiSteerWheelII::flushCtrlData()', 'tongyi_steer_wheel.cpp:320, called at project.cpp:565-566', 'Sends the stored command to the two drives', ['c', 'r', 'm_aim_speed, m_aim_angle']],
        ['CanBus::sendCanFrm()', 'iPlat/src/ican_bus.cpp:62', 'Writes the frames to the bus']
      ] }
    ];
    fig.appendChild(H('h4', {}, 'Four threads, four call stacks'));
    fig.appendChild(H('div', { class: 'stacks' }, THREADS.map(function (t) {
      return H('div', { class: 'stack' }, [
        H('div', { class: 'stack-head' }, [H('b', {}, t.name), H('span', {}, t.sub)]),
        H('ol', {}, t.frames.map(function (f) {
          var kids = [H('code', {}, f[0]), H('span', { class: 'ct-at' }, f[1])];
          if (f[2]) kids.push(H('span', { class: 'ct-why', html: f[2] }));
          if (f[3]) kids.push(H('span', { class: 'ct-tag share ' + f[3][0], html: (f[3][1] === 'w' ? 'writes ' : 'reads ') + (f[3][0] === 'q' ? 'the ' + f[3][2] : '<code>' + f[3][2] + '</code>') }));
          return H('li', { class: 'ct-frame' + (f[4] ? ' ' + f[4] : '') }, kids);
        }))
      ]);
    })));
    fig.appendChild(H('div', { class: 'legend', html:
      '<span><span class="ct-key hit"></span><code>calc_driver_data()</code></span>' +
      '<span><span class="ct-tag share q">the event queue</span>How the timer thread starts a tick on the event thread</span>' +
      '<span><span class="ct-tag share n">m_position_r</span>The position count: written when a frame arrives, read once per tick</span>' +
      '<span><span class="ct-tag share c">m_aim_speed</span>The wheel command: stored each tick, sent every 50 ms</span>' }));
    figCaption(fig, 'The four threads that take part between a drive\'s frame and the wheel command. Each column is one thread\'s ' +
      'call stack, outermost call at the top. The threads do not call each other: they meet only at the three shared ' +
      'values marked in colour, one thread writing and another reading. So <code>calc_driver_data()</code> does not run ' +
      'when a frame arrives. It runs on the timer and reads whatever count the last frame left.');
    fig.appendChild(H('p', { class: 'note', html: 'Read from the code; nothing here was timed on a vehicle. Line references without a file ' +
      'are in <code>iNavMagDSII/inav_mag_ds.cpp</code>.' }));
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
    formulas(fig, [
      ['The sensor sends the position of the tape centre along the bar, ' + sy('x') + ', to the nearest millimetre. Checked only inside ±75 mm',
       'm = \\operatorname{round}(x), \\qquad \\lvert m \\rvert \\le 75 \\text{ mm}'],
      ['The CAN frame carries ' + sy('m') + ' as a signed 16-bit number in two bytes, high byte first',
       'u = m \\bmod 65536, \\qquad \\text{high} = \\left\\lfloor \\frac{u}{256} \\right\\rfloor, \\qquad \\text{low} = u \\bmod 256'],
      ['The driver stores the reading, or 0 when the frame says no tape',
       '\\tilde{m} = \\begin{cases} m & \\text{if tape was seen} \\\\ 0 & \\text{if not} \\end{cases}']
    ]);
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
    formulas(fig, [
      ['What the driver stores for frame ' + sy('n') + ': the reading, or 0 for a "no tape" frame',
       '\\tilde{m}_n = \\begin{cases} m_n & \\text{if } z_n = 1 \\\\ 0 & \\text{if } z_n = 0 \\end{cases}'],
      ['The five most recent stored values, put in order of size',
       '\\tilde{m}_{(1)} \\le \\tilde{m}_{(2)} \\le \\tilde{m}_{(3)} \\le \\tilde{m}_{(4)} \\le \\tilde{m}_{(5)}'],
      ['The reading the driver returns: the mean of the middle three, plus the offset ' + sy('g'),
       '\\bar{m}_k = \\tfrac{1}{3}\\left(\\tilde{m}_{(2)} + \\tilde{m}_{(3)} + \\tilde{m}_{(4)}\\right) + g']
    ]);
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
    formulas(fig, [
      ['Step 1: the frame is read only if it has four data bytes', '\\text{length} = 4'],
      ['Steps 2 to 4: the tape flag, from the two status bytes ' + sy('b', '0') + ' and ' + sy('b', '1'),
       'z_n = \\begin{cases} 1 & \\text{if } b_0 = 0 \\text{ and } b_1 \\ne 0 \\\\ 0 & \\text{otherwise} \\end{cases}'],
      ['Step 5: the position, from bytes ' + sy('b', '2') + ' and ' + sy('b', '3') + ' read as one signed 16-bit number',
       'u = 256\\, b_2 + b_3, \\qquad m_n = \\begin{cases} u & \\text{if } u \\le 32767 \\\\ u - 65536 & \\text{if } u > 32767 \\end{cases}'],
      ['Step 6: what the driver stores', '\\tilde{m}_n = \\begin{cases} m_n & \\text{if } z_n = 1 \\\\ 0 & \\text{if } z_n = 0 \\end{cases}']
    ]);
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
    formulas(fig, [
      ['The geometry: where the tape crosses the leading and the trailing bar, for the offset and the turn you set',
       'e_{y,f} = \\frac{y_c + \\tfrac{\\ell}{2} \\sin e_\\theta}{\\cos e_\\theta}, \\qquad e_{y,b} = \\frac{y_c - \\tfrac{\\ell}{2} \\sin e_\\theta}{\\cos e_\\theta}'],
      ['The same two offsets as the driver returns them: the trailing bar reads with the opposite sign',
       'e_{y,f} = \\bar{m}_{lead}, \\qquad e_{y,b} = -\\bar{m}_{trail}'],
      ['What the firmware computes, lateral error: the mean of the two offsets', 'e_y = \\tfrac{1}{2}\\left(e_{y,f} + e_{y,b}\\right)'],
      ['What the firmware computes, heading error: their difference over the sensor spacing',
       'e_\\theta = \\operatorname{atan2}\\left(e_{y,f} - e_{y,b},\\ \\ell\\right)'],
      ['How the lateral error relates to the distance you set', 'e_y = \\frac{y_c}{\\cos e_\\theta}']
    ]);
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
    formulas(fig, [
      ['Gain times error, each held inside its limit: two plain numbers, fractions of the travel speed',
       'k_p\\, e_y \\in [-c_{y,max},\\ c_{y,max}], \\qquad -k_a\\, e_\\theta \\in [-c_{\\theta,max},\\ c_{\\theta,max}]'],
      ['Body target velocity: travel along the body\'s travel axis, plus a slide towards the tape',
       '\\bar{\\mathbf{v}} = \\bar{v}_t \\left( \\hat{\\mathbf{t}} - k_p\\, e_y\\, \\hat{\\mathbf{y}}_e \\right)'],
      ['Body target yaw rate: turn back towards the tape direction', '\\bar{\\omega} = -\\frac{\\bar{v}_t\\, k_a\\, e_\\theta}{\\rho}'],
      ['Each wheel: the body velocity plus what the turn adds at that wheel, with the wheels at ' + sy('ρ') + ' ahead of and behind the centre',
       '\\bar{\\mathbf{v}}_f = \\bar{\\mathbf{v}} + \\bar{\\omega}\\, \\hat{\\mathbf{z}} \\times \\mathbf{r}_f = \\bar{\\mathbf{v}} - \\bar{v}_t\\, k_a e_\\theta\\, \\hat{\\mathbf{y}}, \\qquad ' +
       '\\bar{\\mathbf{v}}_b = \\bar{\\mathbf{v}} + \\bar{v}_t\\, k_a e_\\theta\\, \\hat{\\mathbf{y}}'],
      ['What is sent to each wheel drive: the length of its target velocity, and its angle from the body\'s front',
       'v_{cmd,f} = \\lVert \\bar{\\mathbf{v}}_f \\rVert, \\qquad \\delta_f = \\operatorname{atan2}\\left(\\bar{v}_{f,y},\\ \\bar{v}_{f,x}\\right)']
    ]);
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
    var sH = slider({ label: 'Body turned from the tape, ' + sy('α'), min: -180, max: 180, step: 1, value: st.head, unit: '°',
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
    formulas(fig, [
      ['The yaw rate as a vector: straight up for a counter-clockwise turn, straight down for a clockwise one',
       '\\bar{\\omega}\\, \\hat{\\mathbf{z}} = \\begin{bmatrix} 0 \\\\ 0 \\\\ \\bar{\\omega} \\end{bmatrix}'],
      ['The cross product with a wheel\'s position: the position turned a quarter turn on the floor, times the yaw rate',
       '\\bar{\\omega}\\, \\hat{\\mathbf{z}} \\times \\mathbf{r} = \\bar{\\omega} \\begin{bmatrix} -r_y \\\\ r_x \\\\ 0 \\end{bmatrix}'],
      ['With the wheels where the code has them, ' + sy('ρ') + ' ahead of and behind the centre',
       '\\mathbf{r}_f = \\begin{bmatrix} \\rho \\\\ 0 \\\\ 0 \\end{bmatrix}: \\ \\bar{\\omega}\\, \\hat{\\mathbf{z}} \\times \\mathbf{r}_f = \\bar{\\omega} \\rho\\, \\hat{\\mathbf{y}}, \\qquad ' +
       '\\bar{\\omega}\\, \\hat{\\mathbf{z}} \\times \\mathbf{r}_b = -\\bar{\\omega} \\rho\\, \\hat{\\mathbf{y}}'],
      ['The slider sets the turning term as a fraction of the travel speed, so the table gives each product in units of ' + VT,
       '\\frac{\\bar{\\omega}\\, \\rho}{\\bar{v}_t}'],
      ['The same vector in the edge frame: turned by the angle of the body from the tape, ' + sy('α'),
       '\\begin{bmatrix} \\cos\\alpha & -\\sin\\alpha \\\\ \\sin\\alpha & \\cos\\alpha \\end{bmatrix} \\begin{bmatrix} x \\\\ y \\end{bmatrix}']
    ]);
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

    formulas(fig, [
      ['The errors, from the two offsets and the sensor spacing ' + sy('ℓ'),
       'e_y = \\tfrac{1}{2}\\left(e_{y,f} + e_{y,b}\\right), \\qquad e_\\theta = \\operatorname{atan2}\\left(e_{y,f} - e_{y,b},\\ \\ell\\right)'],
      ['Step 1: the change in the lateral error since the last tick, held inside its limit',
       '\\Delta e_{y,k} = \\operatorname{clamp}\\left(e_{y,k} - e_{y,k-1},\\ \\pm \\Delta e_{y,max}\\right)'],
      ['Step 2: the two corrections before their limits', 'r_y = k_p\\, e_{y,k} + k_d\\, \\Delta e_{y,k}, \\qquad r_\\theta = -k_a\\, e_{\\theta,k}'],
      ['Step 3: the corrections held inside their limits',
       'c_y = \\operatorname{clamp}\\left(r_y,\\ \\pm c_{y,max}\\right), \\qquad c_\\theta = \\operatorname{clamp}\\left(r_\\theta,\\ \\pm c_{\\theta,max}\\right)'],
      ['Step 4: each wheel\'s target velocity, as travel plus slide plus rotate (minus for the back wheel)',
       '\\bar{\\mathbf{v}}_{f,b} = \\bar{v}_t \\left[\\, \\mathbf{d}(\\beta) + c_y\\, \\mathbf{d}(\\beta - e_\\theta - 90^\\circ) \\pm c_\\theta\\, \\hat{\\mathbf{y}} \\,\\right]'],
      ['Step 5: the command to each wheel. In backward and rightside travel the speed is negated and the angle turned by 180°',
       'v_{cmd} = \\lVert \\bar{\\mathbf{v}} \\rVert, \\qquad \\delta = \\operatorname{atan2}\\left(\\bar{v}_y,\\ \\bar{v}_x\\right)']
    ]);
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
    formulas(fig, [
      ['The two corrections, each held inside its limit',
       'c_y = \\operatorname{clamp}\\left(k_p\\, e_y,\\ \\pm c_{y,max}\\right), \\qquad c_\\theta = \\operatorname{clamp}\\left(-k_a\\, e_\\theta,\\ \\pm c_{\\theta,max}\\right)'],
      ['Each wheel\'s target velocity over the travel speed: plus for the front wheel, minus for the back. ' + sy('β') +
       ' is 0° driving forward and 90° strafing left',
       '\\frac{\\bar{\\mathbf{v}}_{f,b}}{\\bar{v}_t} = \\mathbf{d}(\\beta) + c_y\\, \\mathbf{d}(\\beta - e_\\theta - 90^\\circ) \\pm c_\\theta\\, \\hat{\\mathbf{y}}'],
      ['The wheel\'s speed, in units of ' + VT + ': the length of that vector', '\\frac{v_{cmd}}{\\bar{v}_t} = \\left\\lVert \\frac{\\bar{\\mathbf{v}}}{\\bar{v}_t} \\right\\rVert'],
      ['The wheel\'s steering angle: the angle of that vector from the body\'s front', '\\delta = \\operatorname{atan2}\\left(\\bar{v}_y,\\ \\bar{v}_x\\right)']
    ]);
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

    legend(fig, [
      ['color:var(--ink)', 'black line: the target travel speed, ' + VT],
      ['color:var(--accent);border-top-width:8px;opacity:.3', 'orange band: the final approach, the last ' + sy('d', 'stop') + ' before a stop'],
      ['color:var(--primary);border-top-style:dashed', 'blue dashed line: where braking starts'],
      ['color:var(--border);border-top-style:dashed', 'dashed lines: ' + sy('v', 'min') + ' and ' + sy('v', 'cruise')]
    ]);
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
    formulas(fig, [
      ['Cruise speed: what the edge asks for, inside the floor and the cap for the travel mode and load',
       'v_{cruise} = \\min(\\max(v_{edge},\\ v_{min}),\\ v_{max})'],
      ['Distance needed to brake from the present speed to the end speed', 'd = \\frac{\\bar{v}_t}{a_{dec}} \\cdot \\frac{\\bar{v}_t + v_{end}}{2}'],
      ['Braking starts when the distance left is under that (before a stop, measured to the start of the final approach)',
       'L - s - d_{stop} < d'],
      ['Each tick the speed moves toward its limit by', 'a_{acc}\\, t_s \\ \\text{up}, \\qquad a_{dec}\\, t_s \\ \\text{down}'],
      ['The final stop: from the last ' + sy('d', 'pre') + ' the speed falls to zero at', 'a_{stop}']
    ]);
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

  // The turn rate during a rotation in place, from the rules of calc_turn_speed and runToAimAngle.
  W['turn-profile'] = function (fig) {
    var C = { ts: 0.02, acc: 0.02, dec: 0.2, pre: 2 };   // tick (s); ramps in deg/s per ms; search window (deg)
    var PRESETS = { sample: { wmin: 2, wmax: 10, region: 35 }, hito16: { wmin: 6, wmax: 10, region: 20 } };
    var st = { A: 90, wmin: 2, wmax: 10, region: 35, delay: 100 };
    var X0 = 64, X1 = 876, Y0 = 250, Y1 = 26;

    fig.appendChild(H('h4', {}, 'The turn rate through one rotation'));
    var svg = S('svg', { viewBox: '0 0 900 300', role: 'img', 'aria-label': 'Turn rate against the angle turned' });
    var g = S('g');
    svg.appendChild(g);
    fig.appendChild(svg);
    legend(fig, [
      ['color:var(--ink)', 'black line: the turn rate asked for, ' + sy('ω')],
      ['color:var(--accent);border-top-width:8px;opacity:.3', 'orange band: the slow region, the last ' + sy('θ', 'slow') + ' before the target'],
      ['color:var(--primary);border-top-width:8px;opacity:.45', 'blue band: the tape search, the last ' + sy('θ', 'pre') + ' (2°)'],
      ['color:var(--border);border-top-style:dashed', 'dashed lines: ' + sy('ω', 'min') + ' and ' + sy('ω', 'max')]
    ]);
    figCaption(fig, 'The turn rate the firmware asks for, plotted against the angle it believes it has turned. The rate ' +
      'climbs to the maximum, holds it, and drops to the minimum rate for the last part of the turn. In the final ' +
      'search window the vehicle keeps the minimum rate until its sensors find the tape. The controls set the ' +
      'size of the turn and three config keys; the cards give the times and how far the body moves if the wheels ' +
      'take a moment to stop after the tape is seen.');
    var sMin = slider({ label: 'Minimum rate, ' + sy('ω', 'min') + ', key <code>turn_min_rate</code>', min: 1, max: 10, step: 0.5, value: st.wmin,
                        unit: '°/s', digits: 1, on: function (x) { st.wmin = x; draw(); } });
    var sMax = slider({ label: 'Maximum rate, ' + sy('ω', 'max') + ', key <code>turn_max_rate</code>', min: 4, max: 40, step: 1, value: st.wmax,
                        unit: '°/s', on: function (x) { st.wmax = x; draw(); } });
    var sReg = slider({ label: 'Slow region, ' + sy('θ', 'slow') + ', key <code>turn_stop_region</code>', min: 2, max: 45, step: 1, value: st.region,
                        unit: '°', on: function (x) { st.region = x; draw(); } });
    function preset(name) {
      var p = PRESETS[name];
      st.wmin = p.wmin; st.wmax = p.wmax; st.region = p.region;
      sMin.set(p.wmin); sMax.set(p.wmax); sReg.set(p.region);
      draw();
    }
    fig.appendChild(H('div', { class: 'controls' }, [
      select('Start from', [['sample', 'The sample config'], ['hito16', 'Vehicle hito16 (read 2026-12-11)']], 'sample', preset),
      slider({ label: 'Angle to turn, ' + sy('Θ'), min: 5, max: 180, step: 5, value: st.A, unit: '°',
               on: function (x) { st.A = x; draw(); } }).el,
      sMin.el, sMax.el, sReg.el,
      slider({ label: 'Delay from seeing the tape to stopped wheels, ' + sy('τ') + ' (assumed)', min: 0, max: 300, step: 10,
               value: st.delay, unit: 'ms', on: function (x) { st.delay = x; draw(); } }).el,
      fixed('Rise and fall of the rate (keys <code>turn_rate_acc</code>, <code>turn_rate_dec</code>; fixed here)', '20, 200 °/s²'),
      fixed('Tick, ' + sy('t', 's') + ' (fixed)', '20 ms')
    ]));
    formulas(fig, [
      ['Angle still to turn, from the angle turned so far ' + sy('φ'), '\\theta_r = \\Theta - \\varphi'],
      ['The rate for the next tick, in the slow region', '\\omega = \\omega_{min} \\quad \\text{if } \\theta_r \\le \\theta_{slow}'],
      ['The rate before that: it rises to the maximum, until the slowing point',
       '\\omega_{k+1} = \\min(\\omega_k + \\dot{\\omega}_{acc}\\, t_s,\\ \\omega_{max}) \\quad \\text{until } \\theta_r - \\theta_{slow} \\le \\frac{\\omega_k^2}{2\\, \\dot{\\omega}_{dec}}'],
      ['Angle turned and time, added up tick by tick', '\\varphi_{k+1} = \\varphi_k + \\omega_k\\, t_s, \\qquad T = \\sum t_s'],
      ['How far the body turns between seeing the tape and stopping', '\\omega_{min}\\; \\tau']
    ]);
    var cT = card('Time for the turn, ' + sy('T')), cS = card('Time at the minimum rate'), cP = card('Highest rate reached'),
        cD = card('Body turn during the delay, ' + sy('ω', 'min') + ' ' + sy('τ'));
    fig.appendChild(H('div', { class: 'cards' }, [cT.el, cS.el, cP.el, cD.el]));
    fig.appendChild(H('p', { class: 'note' }, 'A sketch, stepped one tick at a time from the rules in this section. It is ' +
      'not the firmware: it starts from rest, ends the turn exactly at the target, and leaves out the stop states. ' +
      'The acceleration and deceleration are the sample values, 20 and 200 °/s². The delay is an assumption for ' +
      'trying out numbers; nothing in the code states it.'));

    // one call of calc_turn_speed: the rate for this tick from the angle still to turn and the last rate
    function rate(rem, last, s) {
      var up = last + 1000 * C.ts * C.acc, down = last - 1000 * C.ts * C.dec;
      if (rem <= st.region) return Math.min(up, st.wmin);
      if (!s.braking && rem - st.region <= last * last / (2 * C.dec * 1000)) s.braking = true;
      if (s.braking) return last < st.wmin ? Math.min(up, st.wmin) : Math.max(down, st.wmin);
      return Math.min(up, st.wmax);
    }
    function simulate() {
      var s = { braking: false }, w = 0, a = 0, t = 0, slow = 0, peak = 0, pts = [[0, 0]];
      for (var i = 0; i < 200000 && a < st.A; i++) {
        // inside the search window the code asks for the rate that belongs to the window's edge
        w = st.A - a < C.pre ? rate(C.pre, w, s) : rate(st.A - a, w, s);
        a += w * C.ts; t += C.ts;
        if (w === st.wmin) slow += C.ts;
        peak = Math.max(peak, w);
        pts.push([Math.min(a, st.A), w]);
      }
      return { pts: pts, t: t, slow: slow, peak: peak, wend: w };
    }
    function draw() {
      var r = simulate(), wtop = Math.max(st.wmax, st.wmin, 10) * 1.15;
      function PX(a) { return X0 + (X1 - X0) * a / st.A; }
      function PY(w) { return Y0 - (Y0 - Y1) * w / wtop; }
      while (g.firstChild) g.removeChild(g.firstChild);
      var reg = Math.min(st.region, st.A), pre = Math.min(C.pre, st.A);
      g.appendChild(S('rect', { x: PX(st.A - reg), y: Y1, width: PX(st.A) - PX(st.A - reg), height: Y0 - Y1,
                                class: 'f-accent', opacity: 0.1 }));
      g.appendChild(S('text', { x: PX(st.A - reg / 2), y: Y1 + 14, 'text-anchor': 'middle', 'font-size': 11 }, ['slow region']));
      g.appendChild(S('rect', { x: PX(st.A - pre), y: Y1, width: PX(st.A) - PX(st.A - pre), height: Y0 - Y1,
                                class: 'f-primary', opacity: 0.22 }));
      g.appendChild(S('text', { x: PX(st.A) - 4, y: Y1 + 30, 'text-anchor': 'end', 'font-size': 11 }, ['tape search']));
      [0, st.wmin, st.wmax].forEach(function (y) {
        g.appendChild(S('line', { x1: X0, y1: PY(y), x2: X1, y2: PY(y), class: 's-border', 'stroke-width': 1,
                                  'stroke-dasharray': y ? '4 4' : '' }));
        g.appendChild(S('text', { x: X0 - 6, y: PY(y) + 4, 'text-anchor': 'end', class: 'mono', 'font-size': 10.5 }, [fmt(y, y % 1 ? 1 : 0)]));
      });
      g.appendChild(S('line', { x1: X0, y1: Y0, x2: X0, y2: Y1, class: 's-muted', 'stroke-width': 1.2 }));
      g.appendChild(S('line', { x1: X0, y1: Y0, x2: X1, y2: Y0, class: 's-muted', 'stroke-width': 1.2 }));
      var step = st.A <= 20 ? 5 : st.A <= 60 ? 10 : st.A <= 120 ? 15 : 30;
      for (var x = 0; x <= st.A; x += step) {
        g.appendChild(S('line', { x1: PX(x), y1: Y0, x2: PX(x), y2: Y0 + 5, class: 's-muted', 'stroke-width': 1.2 }));
        g.appendChild(S('text', { x: PX(x), y: Y0 + 19, 'text-anchor': 'middle', class: 'mono', 'font-size': 10.5 }, [String(x)]));
      }
      g.appendChild(S('text', { x: (X0 + X1) / 2, y: Y0 + 40, 'text-anchor': 'middle' }, ['angle turned, by the stored heading (°)']));
      g.appendChild(S('text', { x: 16, y: (Y0 + Y1) / 2, 'text-anchor': 'middle', transform: 'rotate(-90 16 ' + (Y0 + Y1) / 2 + ')' },
        ['turn rate asked for (°/s)']));
      g.appendChild(S('polyline', { points: r.pts.map(function (p) { return fmt(PX(p[0]), 1) + ',' + fmt(PY(p[1]), 1); }).join(' '),
                                    class: 'f-none s-ink', 'stroke-width': 2.6, 'stroke-linejoin': 'round' }));
      cT.v.innerHTML = fmt(r.t, 1) + ' <small>s</small>';
      cS.v.innerHTML = fmt(r.slow, 1) + ' <small>s</small>';
      cP.v.innerHTML = fmt(r.peak, 1) + ' <small>°/s</small>';
      cD.v.innerHTML = fmt(r.wend * st.delay / 1000, 2) + ' <small>° at ' + fmt(r.wend, 1) + ' °/s</small>';
    }
    draw();
  };

  // Which phase a tick of a rotate action is in: from the angle turned so far and the tape latch.
  W['rotation-phases'] = function (fig) {
    var st = { A: 90, pre: 2, over: 25, phi: 89, latch: 'none' };
    var X0 = 176, X1 = 876, LANE = 32, GAP = 6;
    var TOP = 350, FULL = { top: TOP + 48 }, ZOOM = { top: TOP + 236 };
    var CX = 450, CY = 178, RING0 = 104, RING1 = 120, COL = 196;
    var PH = {
      rot: { name: 'Rotating', short: 'rotating', code: 'kRotating', cls: 'f-primary' },
      creep: { name: 'Creeping onto the tape', short: 'creeping', code: 'kCreepingOntoTape', cls: 'f-accent' },
      tape: { name: 'Settling on the tape', short: 'settling on tape', code: 'kSettlingOnTape', cls: 'f-green' },
      past: { name: 'Settling past the target', short: 'past target', code: 'kSettlingPastTarget', cls: 'f-red' }
    };
    var LATCH = [['none', 'Neither wheel'], ['front', 'Front wheel only'], ['back', 'Back wheel only'], ['both', 'Both wheels']];

    fig.appendChild(H('h4', {}, 'The phase of a rotation, from the angle turned so far'));
    var svg = S('svg', { viewBox: '0 0 900 712', role: 'img',
                         'aria-label': 'Top: the vehicle seen from above, turned by the angle so far, with rays at the angles where the phase changes. Bottom: the phase of each tick against the angle turned so far, for each state of the tape latch, over the whole turn and close to the target' });
    var g = S('g');
    svg.appendChild(g);
    fig.appendChild(svg);
    legend(fig, [
      ['color:var(--primary);border-top-width:8px;opacity:.45', 'blue: rotating, the rate from the profile'],
      ['color:var(--accent);border-top-width:8px;opacity:.45', 'orange: creeping onto the tape at ' + sy('ω', 'min')],
      ['color:var(--green);border-top-width:8px;opacity:.45', 'green: settling on the tape, both wheels held'],
      ['color:var(--red);border-top-width:8px;opacity:.45', 'red: settling past the target, rate 0'],
      ['color:var(--ink);border-top-width:2px', 'solid line, arrow and dot: this tick\'s ' + sy('φ') + ' and latch'],
      ['color:var(--muted);border-top-style:dashed', 'dashed rays and lines: where the phase changes, and the target ' + sy('Θ')]
    ]);
    figCaption(fig, 'The phase a tick of a rotate action is in, picked from the angle the firmware believes it has turned ' +
      'so far, ' + sy('φ') + ', and from whether both wheels\' sensors have found the tape. At the top, the vehicle seen from ' +
      'above has turned by ' + sy('φ') + ' from its starting heading; the rays mark where the tape search starts, the target and ' +
      'where the search is given up, and the ring is coloured by the phase over each part of the turn. Below, the top lane of each band is ' +
      'a tick with at most one wheel latched, the bottom lane one with both latched. The upper band is the whole turn, ' +
      'and the lower band magnifies the dashed box around the target, where the tape search starts ' + sy('θ', 'pre') +
      ' before ' + sy('Θ') + '. The search runs on to ' + sy('Θ') + ' + ' + sy('θ', 'over') + ', so most of it lies past the target.');
    var sPhi = slider({ label: 'Angle turned so far, ' + sy('φ'), min: 0, max: 240, step: 0.5, value: st.phi, unit: '°', digits: 1,
                        on: function (x) { st.phi = x; draw(); } });
    fig.appendChild(H('div', { class: 'controls' }, [
      slider({ label: 'Angle to turn, ' + sy('Θ'), min: 5, max: 180, step: 5, value: st.A, unit: '°',
               on: function (x) { st.A = x; draw(); } }).el,
      slider({ label: 'Search lead, ' + sy('θ', 'pre') + ', key <code>pre_stop_angle</code>', min: 0, max: 10, step: 0.5, value: st.pre,
               unit: '°', digits: 1, on: function (x) { st.pre = x; draw(); } }).el,
      slider({ label: 'Overshoot allowed, ' + sy('θ', 'over') + ', key <code>allow_turn_incream</code>', min: 0, max: 45, step: 1,
               value: st.over, unit: '°', on: function (x) { st.over = x; draw(); } }).el,
      sPhi.el,
      select('Wheels latched on the tape', LATCH, st.latch, function (x) { st.latch = x; draw(); })
    ]));
    formulas(fig, [
      ['Settling past the target', '\\varphi > \\Theta + \\theta_{over}'],
      ['Otherwise, settling on the tape', '\\varphi > \\Theta - \\theta_{pre} \\ \\text{and both wheels latched}'],
      ['Otherwise, creeping onto the tape', '\\varphi > \\Theta - \\theta_{pre}'],
      ['Otherwise, rotating', '\\varphi \\le \\Theta - \\theta_{pre}']
    ]);
    var table = H('table', { class: 'readout' });
    fig.appendChild(H('div', { class: 'table-wrap' }, table));
    fig.appendChild(H('p', { class: 'note', html: 'Read from <code>runToAimAngle</code> on <code>main</code> (<code>:3071-3221</code>). The ' +
      'phase names are those of <code>SelectPhase</code> on the unmerged branch <code>jmg/SW2-1457/rotate-in-place-functional-core</code>, ' +
      'which gives the same wheel commands as <code>main</code> in every tick of a host test of 20,000 random turns. ' + sy('φ') + ' is the ' +
      'angle integrated from the wheels, not the body\'s. The top view is a sketch: the body\'s proportions are not to scale, and ' +
      'the wheels are drawn on the front-left and back-right diagonal that key <code>quadrant_13</code> selects. Nothing here was run on ' +
      'a vehicle. The starting values are the sample ' +
      'config\'s, which hito16 shares.' }));

    function deg(v) { var s = fmt(Math.abs(v), 1).replace(/\.0$/, ''); return (v < -1e-9 ? '−' : '') + s + '°'; }
    function both() { return st.latch === 'both'; }
    function phaseOf(phi, b) {
      if (phi > st.A + st.over) return 'past';
      if (phi > st.A - st.pre) return b ? 'tape' : 'creep';
      return 'rot';
    }
    function step(span) { return span <= 8 ? 1 : span <= 16 ? 2 : span <= 40 ? 5 : span <= 80 ? 10 : span <= 160 ? 20 : 30; }
    function T(x, y, s, o) {
      o = o || {};
      return S('text', { x: fmt(x, 1), y: fmt(y, 1), 'text-anchor': o.anchor || 'middle', class: o.cls || '',
                         style: 'font-size:' + (o.size || 12.5) + 'px' + (o.weight ? ';font-weight:' + o.weight : '') }, [s]);
    }
    function panel(p, lo, hi, title, isFull) {
      function PX(v) { return X0 + (X1 - X0) * (v - lo) / (hi - lo); }
      var b1 = st.A - st.pre, b2 = st.A + st.over, axisY = p.top + 2 * LANE + GAP + 6;
      g.appendChild(T(X0 - 10, p.top - 12, title, { anchor: 'end', weight: 600 }));
      [false, true].forEach(function (b, row) {
        var y = p.top + row * (LANE + GAP);
        g.appendChild(S('rect', { x: X0, y: y, width: X1 - X0, height: LANE, class: 'f-faint' }));
        g.appendChild(T(X0 - 10, y + LANE / 2 + 4, b ? 'both latched' : 'not both latched', { anchor: 'end' }));
        [[lo, b1, 'rot'], [b1, b2, b ? 'tape' : 'creep'], [b2, hi, 'past']].forEach(function (seg) {
          var a = Math.max(seg[0], lo, 0), z = Math.min(seg[1], hi);
          if (z <= a) return;
          var w = PX(z) - PX(a), ph = PH[seg[2]];
          g.appendChild(S('rect', { x: fmt(PX(a), 1), y: y, width: fmt(w, 1), height: LANE, class: ph.cls, opacity: 0.3 }));
          if (w > ph.short.length * 7 + 14) g.appendChild(T(PX(a) + w / 2, y + LANE / 2 + 4, ph.short, { cls: 'halo' }));
        });
      });
      g.appendChild(S('line', { x1: X0, y1: axisY, x2: X1, y2: axisY, class: 's-muted', 'stroke-width': 1.2 }));
      var dx = step(hi - lo);
      for (var x = Math.ceil(lo / dx) * dx; x <= hi + 1e-9; x += dx) {
        g.appendChild(S('line', { x1: fmt(PX(x), 1), y1: axisY, x2: fmt(PX(x), 1), y2: axisY + 5, class: 's-muted', 'stroke-width': 1.2 }));
        g.appendChild(T(PX(x), axisY + 18, String(Math.round(x)), { cls: 'mono', size: 11.5 }));
      }
      var marks = [[b1, '\\Theta - \\theta_{pre}', 'Θ − θpre', 's-muted'], [st.A, '\\Theta', 'Θ', 's-ink'],
                   [b2, '\\Theta + \\theta_{over}', 'Θ + θover', 's-muted']]
        .filter(function (m) { return m[0] >= Math.max(lo, 0) - 1e-9 && m[0] <= hi + 1e-9; });
      // over the whole turn the start of the search sits next to the target: it is labelled in the lower band
      function crowded(m) { return isFull && m[1] !== '\\Theta' && Math.abs(PX(m[0]) - PX(st.A)) < 70; }
      var lastX = -1e9, lift = 0;
      marks.forEach(function (m) {
        var x = PX(m[0]);
        if (!crowded(m)) { lift = x - lastX < 92 ? (lift + 18) % 54 : 0; lastX = x; }
        g.appendChild(S('line', { x1: fmt(x, 1), y1: p.top - 6 - lift, x2: fmt(x, 1), y2: axisY, class: m[3],
                                  'stroke-width': 1.2, 'stroke-dasharray': '4 3' }));
        if (!crowded(m)) g.appendChild(mathLabel(m[1], x, p.top - 10 - lift, { size: 16, plain: m[2] }));
      });
      if (st.phi >= lo && st.phi <= hi) {
        var px = PX(st.phi), cy = p.top + (both() ? LANE + GAP : 0) + LANE / 2;
        g.appendChild(S('line', { x1: fmt(px, 1), y1: p.top - 2, x2: fmt(px, 1), y2: axisY, class: 's-ink', 'stroke-width': 2 }));
        g.appendChild(S('circle', { cx: fmt(px, 1), cy: cy, r: 5.5, class: 'f-ink halo' }));
      }
      return PX;
    }
    // the vehicle from above, turned by phi from its starting heading (straight up), counterclockwise
    function polar(a, r) { return [CX - r * Math.sin(rad(a)), CY - r * Math.cos(rad(a))]; }
    function arc(a0, a1, r0, r1, cls) {
      if (a1 - a0 < 0.05) return;
      var big = a1 - a0 > 180 ? 1 : 0, o0 = polar(a0, r1), o1 = polar(a1, r1), i1 = polar(a1, r0), i0 = polar(a0, r0);
      g.appendChild(S('path', { d: 'M' + o0.map(function (v) { return fmt(v, 1); }).join(',') +
        ' A' + r1 + ',' + r1 + ' 0 ' + big + ' 0 ' + o1.map(function (v) { return fmt(v, 1); }).join(',') +
        ' L' + i1.map(function (v) { return fmt(v, 1); }).join(',') +
        ' A' + r0 + ',' + r0 + ' 0 ' + big + ' 1 ' + i0.map(function (v) { return fmt(v, 1); }).join(',') + ' Z',
        class: cls, opacity: 0.45 }));
    }
    function agvPanel() {
      var b1 = st.A - st.pre, b2 = st.A + st.over, end = Math.max(b2 + 30, st.phi + 8);
      g.appendChild(T(X0 - 10, 24, 'Top view', { anchor: 'end', weight: 600 }));
      g.appendChild(S('circle', { cx: CX, cy: CY, r: RING1, class: 'f-none s-border', 'stroke-width': 1 }));
      arc(0, Math.max(b1, 0), RING0, RING1, PH.rot.cls);
      arc(Math.max(b1, 0), b2, RING0, RING1, both() ? PH.tape.cls : PH.creep.cls);
      arc(b2, Math.min(end, 359.9), RING0, RING1, PH.past.cls);
      // the body: about 1:2, an arrow at the front, the two steer wheels on one diagonal
      var body = S('g', { transform: 'rotate(' + fmt(-st.phi, 2) + ' ' + CX + ' ' + CY + ')' });
      body.appendChild(S('rect', { x: CX - 36, y: CY - 76, width: 72, height: 152, rx: 8, class: 'f-faint s-muted', 'stroke-width': 1.5 }));
      body.appendChild(S('rect', { x: CX - 30, y: CY - 68, width: 12, height: 26, rx: 2, class: 'f-ink' }));
      body.appendChild(S('rect', { x: CX + 18, y: CY + 42, width: 12, height: 26, rx: 2, class: 'f-ink' }));
      body.appendChild(S('path', { d: 'M' + CX + ',' + (CY - 70) + ' l-11,17 h22 z', class: 'f-muted' }));
      g.appendChild(body);
      // rays from the centre to the ring: the start heading, the phase boundaries, the target and this tick's phi
      var rays = [[0, '\\text{start}', 'start', 's-muted', ''], [b1, '\\Theta - \\theta_{pre}', 'Θ − θpre', 's-muted', '4 3'],
                  [st.A, '\\Theta', 'Θ', 's-ink', '4 3'], [b2, '\\Theta + \\theta_{over}', 'Θ + θover', 's-muted', '4 3'],
                  [st.phi, '\\varphi', 'φ', 's-ink', '']]
        .filter(function (r, i) { return i !== 1 || r[0] >= 0; });
      rays.forEach(function (r) {
        var isPhi = r[2] === 'φ', tip = polar(r[0], RING1 + (isPhi ? 10 : 4));
        g.appendChild(S('line', { x1: CX, y1: CY, x2: fmt(tip[0], 1), y2: fmt(tip[1], 1), class: r[3],
                                  'stroke-width': isPhi ? 2.6 : 1.3, 'stroke-dasharray': r[4],
                                  'marker-end': isPhi ? 'url(#ah-ink)' : '' }));
      });
      // labels in a column on each side, pushed apart so that close rays stay readable, with a leader to each ray
      var sides = { left: [], right: [] };
      rays.forEach(function (r) {
        var a = ((r[0] % 360) + 360) % 360, tip = polar(r[0], RING1 + 6);
        (a > 0.5 && a < 179.5 ? sides.left : sides.right).push({ r: r, tip: tip, y: tip[1] });
      });
      ['left', 'right'].forEach(function (k) {
        var L = sides[k].sort(function (p, q) { return p.y - q.y || p.r[0] - q.r[0]; }), lo = 30, hi = TOP - 22, gap = 22;
        L.forEach(function (l, i) { l.y = Math.max(l.y, i ? L[i - 1].y + gap : lo); });
        var over = L.length ? L[L.length - 1].y - hi : 0;
        if (over > 0) for (var i = L.length - 1; i >= 0; i--) {
          L[i].y = Math.min(L[i].y - over, i < L.length - 1 ? L[i + 1].y - gap : hi);
          L[i].y = Math.max(L[i].y, lo);
        }
        L.forEach(function (l) {
          var sx = k === 'left' ? -1 : 1, x = CX + sx * COL, elbow = CX + sx * (COL - 16);
          g.appendChild(S('polyline', { points: [l.tip, [elbow, l.y], [x - sx * 4, l.y]].map(function (q) {
            return fmt(q[0], 1) + ',' + fmt(q[1], 1); }).join(' '), class: 'f-none s-border', 'stroke-width': 1 }));
          g.appendChild(mathLabel(l.r[1], x, l.y + 5, { size: 16, plain: l.r[2], anchor: k === 'left' ? 'end' : 'start' }));
        });
      });
      g.appendChild(S('circle', { cx: CX, cy: CY, r: 3, class: 'f-ink' }));
      g.appendChild(T(876, TOP - 30, 'drawn turning counterclockwise; φ counts either direction', { size: 11.5, anchor: 'end' }));
    }
    function draw() {
      while (g.firstChild) g.removeChild(g.firstChild);
      agvPanel();
      var b1 = st.A - st.pre, b2 = st.A + st.over;
      var dFull = step(Math.max(b2, st.phi) * 1.1), hiFull = Math.ceil((Math.max(b2, st.phi) * 1.06 + 2) / dFull) * dFull;
      var zp = Math.max(2, st.pre), zlo = Math.max(0, b1 - zp), zhi = Math.min(st.A + zp, hiFull);
      var PXf = panel(FULL, 0, hiFull, 'Whole turn', true);
      // the magnified range, and lines down to the lower band
      var bottom = FULL.top + 2 * LANE + GAP;
      g.appendChild(S('rect', { x: fmt(PXf(zlo), 1), y: FULL.top - 3, width: fmt(Math.max(PXf(zhi) - PXf(zlo), 2), 1),
                                height: bottom - FULL.top + 6, class: 'f-none s-ink', 'stroke-width': 1, 'stroke-dasharray': '3 3' }));
      g.appendChild(S('line', { x1: fmt(PXf(zlo), 1), y1: bottom + 3, x2: X0, y2: ZOOM.top - 40, class: 's-border', 'stroke-width': 1,
                                'stroke-dasharray': '3 3' }));
      g.appendChild(S('line', { x1: fmt(PXf(zhi), 1), y1: bottom + 3, x2: X1, y2: ZOOM.top - 40, class: 's-border', 'stroke-width': 1,
                                'stroke-dasharray': '3 3' }));
      panel(ZOOM, zlo, zhi, 'Close to the target', false);
      g.appendChild(T((X0 + X1) / 2, ZOOM.top + 2 * LANE + GAP + 6 + 40, 'angle turned so far, φ (°)', { size: 13 }));

      var now = phaseOf(st.phi, both());
      var rows = [
        ['rot', b1 > 0 ? '0 to ' + deg(b1) : 'none: ' + sy('Θ') + ' ≤ ' + sy('θ', 'pre'), 'Both roll at the rate from the profile. A latch left from an earlier action does not hold a wheel here.',
         sy('φ') + ' passes ' + deg(b1)],
        ['creep', deg(Math.max(b1, 0)) + ' to ' + deg(b2), 'Both roll at ' + sy('ω', 'min') + ', except a wheel whose sensor has found the tape, which is held at 0',
         'Both wheels are latched, or ' + sy('φ') + ' passes ' + deg(b2)],
        ['tape', deg(Math.max(b1, 0)) + ' to ' + deg(b2), 'Both held at 0',
         sy('N', 'still') + ' ticks in a row with both wheels still: the action finishes and the latch is cleared'],
        ['past', 'above ' + deg(b2), 'Both at 0: the rate is 0',
         sy('N', 'still') + ' still ticks: the action finishes as a success, and the latch is kept']
      ];
      table.innerHTML = '<tr><th>Phase</th><th>Range of ' + sy('φ') + '</th><th>Wheels</th><th>Ends when</th></tr>' +
        rows.map(function (r) {
          var on = r[0] === now, ph = PH[r[0]];
          return '<tr' + (on ? ' style="background:var(--faint);font-weight:600"' : '') + '><td>' + (on ? '▶ ' : '') + ph.name +
            '<br><code>' + ph.code + '</code></td><td>' + r[1] + '</td><td>' + r[2] + '</td><td>' + r[3] + '</td></tr>';
        }).join('');
    }
    draw();
    afterMath(draw);
  };

  // The stored heading against the body's heading through: drive an edge, rotate at its end node, drive on.
  W['heading-estimate'] = function (fig) {
    var st = { T: 90, eps: 1.4, over: 0.8, next: 'edge' };
    var X0 = 64, X1 = 876, A0 = 150, A1 = 30, B0 = 300, B1 = 196;
    // phases on a schematic time axis: [name, from, to]
    var PH = [['drive edge A', 0, 3], ['rotate at the node', 3, 8], ['at rest', 8, 10], ['drive edge B', 10, 14]];

    fig.appendChild(H('h4', {}, 'Stored heading and body heading across drive, rotate, drive'));
    var svg = S('svg', { viewBox: '0 0 900 346', role: 'img',
                         'aria-label': 'The stored heading and the heading of the body against time, and their difference' });
    var g = S('g');
    svg.appendChild(g);
    fig.appendChild(svg);
    legend(fig, [
      ['color:var(--accent);border-top-width:2px', 'orange line: the stored heading, ' + sy('p', 'θ')],
      ['color:var(--ink);border-top-width:4px', 'dark line: the heading of the body'],
      ['color:var(--red)', 'red line, lower chart: stored heading minus body heading'],
      ['color:var(--primary);border-top-width:8px;opacity:.2', 'bands: the four phases']
    ]);
    figCaption(fig, 'Top: the heading the firmware stores (orange) and the heading of the body (dark), through an edge, a ' +
      'rotation at its end node and the next edge. Bottom: the stored heading minus the body heading, on a larger ' +
      'scale. While driving the stored heading is the map\'s value. In the rotation it is integrated from the ' +
      'wheels, so a scale error grows with the angle turned, and the body stops where the sensors find the tape, ' +
      'not where the stored heading says. The start of the next edge overwrites the stored heading.');
    fig.appendChild(H('div', { class: 'controls' }, [
      slider({ label: 'Size of the rotation, ' + sy('Θ'), min: 30, max: 180, step: 30, value: st.T, unit: '°',
               on: function (x) { st.T = x; draw(); } }).el,
      slider({ label: 'Scale error of the wheel integration, ' + sy('ε'), min: -3, max: 3, step: 0.1, value: st.eps, unit: '%', digits: 1,
               on: function (x) { st.eps = x; draw(); } }).el,
      slider({ label: 'Body stops this far past the tape, ' + sy('o'), min: -1, max: 2, step: 0.1, value: st.over, unit: '°', digits: 1,
               on: function (x) { st.over = x; draw(); } }).el,
      select('After the rotation', [['edge', 'The order continues onto edge B'], ['end', 'The order ends on the rotation']],
        st.next, function (x) { st.next = x; draw(); }),
      fixed('Difference above which the body is turned before an edge (hardcoded)', '2°')
    ]));
    formulas(fig, [
      ['While driving an edge: the stored heading is the map\'s value, whatever the body does', 'p_\\theta = \\psi - \\beta'],
      ['After the rotation, the body: it stops where the sensors find the tape, plus the overshoot', '\\text{body} = \\Theta + o'],
      ['After the rotation, the stored heading: the wheel integration of the same turn, with its scale error',
       'p_\\theta = (1 + \\varepsilon)\\,(\\Theta + o)'],
      ['Their difference', 'p_\\theta - \\text{body} = \\varepsilon\\,(\\Theta + o)'],
      ['The body is turned before edge B if', '\\lvert p_\\theta - \\Theta \\rvert > 2^\\circ']
    ]);
    var cE = card('Stored heading after the rotation, ' + sy('p', 'θ')), cB = card('Body heading after the rotation'),
        cD = card('Stored minus body'), cP = card('Turn before edge B');
    fig.appendChild(H('div', { class: 'cards' }, [cE.el, cB.el, cD.el, cP.el]));
    fig.appendChild(H('p', { class: 'note' }, 'A sketch of the rules in this section, not a recording. The time axis is ' +
      'not to scale. The body is drawn square on the tape while driving, and the short turn before edge B is left ' +
      'out. The starting values are the one field measurement from ticket SW2-1457.'));

    function draw() {
      var T = st.T, body1 = T + st.over, stored1 = body1 * (1 + st.eps / 100), edge = st.next === 'edge';
      // [time, stored, body]
      var P = [[0, 0, 0], [3, 0, 0], [8, stored1, body1], [10, stored1, body1]];
      if (edge) { P.push([10, T, body1]); for (var i = 1; i <= 16; i++) P.push([10 + i / 4, T, T + st.over * Math.exp(-i / 3)]); }
      else P.push([14, stored1, body1]);
      var top = Math.max(stored1, body1, T) * 1.08;
      var emax = Math.max(1, Math.abs(stored1 - body1), Math.abs(st.over)) * 1.25;
      function PX(t) { return X0 + (X1 - X0) * t / 14; }
      function PA(h) { return A0 - (A0 - A1) * h / top; }
      function PB(e) { return (B0 + B1) / 2 - (B0 - B1) / 2 * e / emax; }
      function line(f, cls, w) {
        return S('polyline', { points: P.map(function (p) { return fmt(PX(p[0]), 1) + ',' + fmt(f(p), 1); }).join(' '),
                               class: 'f-none ' + cls, 'stroke-width': w, 'stroke-linejoin': 'round' });
      }
      while (g.firstChild) g.removeChild(g.firstChild);
      PH.forEach(function (ph, i) {
        if (i % 2) g.appendChild(S('rect', { x: PX(ph[1]), y: A1 - 14, width: PX(ph[2]) - PX(ph[1]), height: B0 - A1 + 14,
                                             class: 'f-primary', opacity: 0.07 }));
        var label = i === 3 && !edge ? 'no further edge' : ph[0];
        g.appendChild(S('text', { x: (PX(ph[1]) + PX(ph[2])) / 2, y: A1 - 18, 'text-anchor': 'middle', class: 'strong', 'font-size': 12 }, [label]));
      });
      // top chart: headings
      [0, T].forEach(function (h) {
        g.appendChild(S('line', { x1: X0, y1: PA(h), x2: X1, y2: PA(h), class: 's-border', 'stroke-width': 1, 'stroke-dasharray': h ? '4 4' : '' }));
        g.appendChild(S('text', { x: X0 - 6, y: PA(h) + 4, 'text-anchor': 'end', class: 'mono', 'font-size': 10.5 }, [String(h)]));
      });
      g.appendChild(S('line', { x1: X0, y1: A0, x2: X0, y2: A1, class: 's-muted', 'stroke-width': 1.2 }));
      g.appendChild(S('text', { x: 16, y: (A0 + A1) / 2, 'text-anchor': 'middle', transform: 'rotate(-90 16 ' + (A0 + A1) / 2 + ')' }, ['heading (°)']));
      g.appendChild(line(function (p) { return PA(p[2]); }, 's-ink', 3.4));
      g.appendChild(line(function (p) { return PA(p[1]); }, 's-accent', 1.8));
      g.appendChild(S('line', { x1: X0 + 14, y1: A1 + 8, x2: X0 + 40, y2: A1 + 8, class: 's-accent', 'stroke-width': 1.8 }));
      g.appendChild(S('text', { x: X0 + 46, y: A1 + 12, 'font-size': 11.5 }, ['stored heading']));
      g.appendChild(S('line', { x1: X0 + 14, y1: A1 + 26, x2: X0 + 40, y2: A1 + 26, class: 's-ink', 'stroke-width': 3.4 }));
      g.appendChild(S('text', { x: X0 + 46, y: A1 + 30, 'font-size': 11.5 }, ['body heading']));
      // bottom chart: stored minus body
      var tick = emax > 3 ? 2 : emax > 1.5 ? 1 : 0.5;
      for (var e = -Math.floor(emax / tick) * tick; e <= emax; e += tick) {
        g.appendChild(S('line', { x1: X0, y1: PB(e), x2: X1, y2: PB(e), class: 's-border', 'stroke-width': 1,
                                  'stroke-dasharray': Math.abs(e) < 1e-9 ? '' : '4 4' }));
        g.appendChild(S('text', { x: X0 - 6, y: PB(e) + 4, 'text-anchor': 'end', class: 'mono', 'font-size': 10.5 }, [fmt(e, tick < 1 ? 1 : 0)]));
      }
      g.appendChild(S('line', { x1: X0, y1: B0, x2: X0, y2: B1, class: 's-muted', 'stroke-width': 1.2 }));
      g.appendChild(S('text', { x: 16, y: (B0 + B1) / 2, 'text-anchor': 'middle', transform: 'rotate(-90 16 ' + (B0 + B1) / 2 + ')' }, ['stored − body (°)']));
      g.appendChild(line(function (p) { return PB(p[1] - p[2]); }, 's-red', 2.4));
      if (edge) g.appendChild(S('text', { x: PX(10) + 8, y: B0 + 16, 'font-size': 11 }, ['edge start: stored heading overwritten']));
      g.appendChild(S('text', { x: (X0 + X1) / 2, y: B0 + 36, 'text-anchor': 'middle' }, ['time (not to scale)']));

      var d = stored1 - T;
      cE.v.innerHTML = fmt(stored1, 2) + ' <small>° (target ' + T + ')</small>';
      cB.v.innerHTML = fmt(body1, 2) + ' <small>°</small>';
      cD.v.innerHTML = (stored1 - body1 >= 0 ? '+' : '') + fmt(stored1 - body1, 2) + ' <small>°</small>';
      cP.v.innerHTML = !edge ? '<small>none: the stored heading stays ' + fmt(stored1, 2) + '°</small>'
        : Math.abs(d) > 2 ? 'yes <small>stored is ' + fmt(Math.abs(d), 2) + '° from edge B, above 2°</small>'
        : 'no <small>stored is ' + fmt(Math.abs(d), 2) + '° from edge B</small>';
    }
    draw();
  };

  // How a rotation's heading increment follows from the arcs the two drive wheels roll.
  // ------------------------------------------------------------------ traction drive frame, byte by byte
  W['encoder-frame'] = function (fig) {
    // Sample config: wheel diameter 200 mm, gear ratio 32, 65536 counts per motor turn. Q is mm per count and
    // VK the drive's speed units (0.1 r/min of the motor) per mm/s. TICK and GUARD are navigation's.
    var Q = 200 * Math.PI / (65536 * 32), VK = 60 / (200 * Math.PI) * 32 * 10, GUARD = 100;
    var WHEELS = [['front', 3], ['back', 5]];
    var st = { id: 3, N: Math.round(500 / Q), dN: Math.round(8 / Q), v: 400 };
    var CW = 17, CH = 34, Y0 = 104, BW = 62;
    var xId = 20, xLen = xId + 11 * CW + 14, xData = xLen + 4 * CW + 24;
    function byteX(k) { return xData + k * (BW + 6) + (k >= 4 ? 10 : 0); }
    function grp(n) { return (n < 0 ? '−' : '') + Math.abs(n).toLocaleString('en-US'); }
    function num(x, d) { return fmt(x, d).replace('-', '−'); }

    fig.appendChild(H('h4', {}, 'One traction drive frame, byte by byte'));
    var svg = S('svg', { viewBox: '0 0 900 236', role: 'img',
                         'aria-label': 'A traction drive CAN frame: identifier, length, four position bytes and four speed bytes' });
    function bits(x, n, title) {
      var cells = [];
      for (var i = 0; i < n; i++) {
        svg.appendChild(S('rect', { x: x + i * CW, y: Y0, width: CW, height: CH, class: 'f-faint s-muted', 'stroke-width': 0.7 }));
        var d = S('text', { x: x + i * CW + CW / 2, y: Y0 + CH / 2 + 5, 'text-anchor': 'middle', class: 'mono', 'font-size': 13 });
        svg.appendChild(d);
        cells.push(d);
      }
      svg.appendChild(S('rect', { x: x, y: Y0, width: n * CW, height: CH, class: 'f-none s-ink', 'stroke-width': 2.2 }));
      svg.appendChild(S('text', { x: x + n * CW / 2, y: Y0 - 44, 'text-anchor': 'middle', class: 'strong' }, [title]));
      var hex = S('text', { x: x + n * CW / 2, y: Y0 - 26, 'text-anchor': 'middle', class: 'mono strong', 'font-size': 15 });
      svg.appendChild(hex);
      return { cells: cells, hex: hex };
    }
    function setBits(gp, value) {
      gp.cells.forEach(function (d, i) { d.textContent = String((value >> (gp.cells.length - 1 - i)) & 1); });
    }
    function brace(x1, x2, y, label, sub) {
      svg.appendChild(S('path', { d: 'M' + x1 + ',' + (y - 5) + ' V' + y + ' H' + x2 + ' V' + (y - 5), class: 'f-none s-muted', 'stroke-width': 1.4 }));
      svg.appendChild(S('text', { x: (x1 + x2) / 2, y: y + 16, 'text-anchor': 'middle', class: 'strong' }, [label]));
      if (sub) svg.appendChild(S('text', { x: (x1 + x2) / 2, y: y + 31, 'text-anchor': 'middle', 'font-size': 11 }, [sub]));
    }
    var gId = bits(xId, 11, 'identifier, 11 bits'), gLen = bits(xLen, 4, 'length, 4 bits');
    var WEIGHT = ['× 1', '× 256', '× 256²', '× 256³'];
    var cells = [0, 1, 2, 3, 4, 5, 6, 7].map(function (k) {
      var x = byteX(k), r = S('rect', { x: x, y: Y0, width: BW, height: CH, class: (k < 4 ? 'f-primary' : 'f-accent') + ' s-ink',
                                         'fill-opacity': 0.22, 'stroke-width': 1.6 });
      var d = S('text', { x: x + BW / 2, y: Y0 + CH / 2 + 6, 'text-anchor': 'middle', class: 'mono strong', 'font-size': 16 });
      svg.appendChild(r); svg.appendChild(d);
      svg.appendChild(S('text', { x: x + BW / 2, y: Y0 - 8, 'text-anchor': 'middle', 'font-size': 11.5 }, ['byte ' + k]));
      svg.appendChild(S('text', { x: x + BW / 2, y: Y0 + CH + 13, 'text-anchor': 'middle', class: 'mono', 'font-size': 9.5 }, [WEIGHT[k % 4]]));
      return d;
    });
    var by = Y0 + CH + 30;
    brace(xId, xId + 11 * CW, by, 'frame type and drive');
    brace(xLen, xLen + 4 * CW, by, 'data bytes');
    brace(byteX(0), byteX(3) + BW, by, 'position count', 'one signed 32-bit number, low byte first');
    brace(byteX(4), byteX(7) + BW, by, 'speed', 'one signed 32-bit number, low byte first');
    // bytes 1 and 2, which the driver also reads as an object index
    var ixBox = S('rect', { x: byteX(1) - 3, y: Y0 - 3, width: 2 * BW + 12, height: CH + 6, rx: 4, class: 'f-none s-red', 'stroke-width': 2.4,
                            'stroke-dasharray': '6 4' });
    var ixTxt = S('text', { x: byteX(1) + BW + 3, y: Y0 - 46, 'text-anchor': 'middle', 'font-size': 11.5 });
    svg.appendChild(ixBox); svg.appendChild(ixTxt);
    svg.appendChild(S('path', { d: 'M' + byteX(1) + ',' + (Y0 - 24) + ' V' + (Y0 - 30) + ' H' + (byteX(2) + BW) + ' V' + (Y0 - 24),
                                class: 'f-none s-muted', 'stroke-width': 1.2 }));
    svg.appendChild(S('text', { x: 20, y: 228, 'font-size': 11 },
      ['Arrival order is left to right. The bits a CAN controller adds for arbitration and error checking are left out.']));
    fig.appendChild(svg);
    legend(fig, [
      ['color:var(--primary);border-top-width:8px;opacity:.5', 'Bytes 0 to 3: position count'],
      ['color:var(--accent);border-top-width:8px;opacity:.5', 'Bytes 4 to 7: speed'],
      ['color:var(--muted)', 'Bytes 1 and 2: also tested as an object index'],
      ['color:var(--red);border-top-style:dashed', 'Object index matched']
    ]);
    figCaption(fig, 'One position and speed frame from a traction drive, as the program receives it. The controls set what the ' +
      'drive reports; the table decodes the frame as the driver does and follows the count to the wheel travel that ' +
      'navigation uses.');

    var sP = slider({ label: 'Wheel position reported', min: -1000, max: 6000, step: 1, value: st.N * Q, unit: 'mm',
                      on: function (x) { st.N = Math.round(x / Q); draw(); } });
    var sD = slider({ label: 'Travel since the previous tick', min: -150, max: 150, step: 0.5, value: st.dN * Q, digits: 1, unit: 'mm',
                      on: function (x) { st.dN = Math.round(x / Q); draw(); } });
    var sV = slider({ label: 'Speed reported', min: -1000, max: 1000, step: 10, value: st.v, unit: 'mm/s',
                      on: function (x) { st.v = x; draw(); } });
    function preset(label, N, dmm, v) {
      return H('button', { type: 'button', class: 'btn', onclick: function () {
        st.N = N; st.dN = Math.round(dmm / Q); st.v = v;
        sP.set(N * Q); sD.set(dmm); sV.set(v); draw();
      } }, label);
    }
    fig.appendChild(H('div', { class: 'controls' }, [
      select('Drive', WHEELS.map(function (x) { return [String(x[1]), x[0] + ' wheel (0x18' + x[1] + ')']; }), String(st.id),
        function (x) { st.id = parseInt(x, 10); draw(); }),
      sP.el, sD.el, sV.el,
      fixed('Travel per count, ' + sy('q', 's'), '0.00029961 mm'),
      fixed('Largest increment accepted, ' + sy('Δs', 'max'), GUARD + ' mm')
    ]));
    fig.appendChild(H('div', { class: 'row' }, [
      H('span', {}, 'Try:'), preset('+1 mm', 3338, 1, 50), preset('One wheel turn', 2097152, 8, 400),
      preset('−1 mm', -3338, -1, -50), preset('Jump over 100 mm', Math.round(500 / Q), 120, 400),
      preset('Bytes 1 and 2 = 64 60', 0x00606480, 2, 100)
    ]));
    formulas(fig, [
      ['Position count', 'N = b_0 + 2^{8}\\, b_1 + 2^{16}\\, b_2 + 2^{24}\\, b_3 \\ \\left(-\\, 2^{32} \\text{ if } b_3 \\ge 128\\right)'],
      ['Speed, in mm/s', 'v = \\frac{\\pi D_w}{600\\, n_r} \\left( b_4 + 2^{8}\\, b_5 + 2^{16}\\, b_6 + 2^{24}\\, b_7 \\right)'],
      ['Object index tested', '2^{8}\\, b_2 + b_1'],
      ['Change in the count per tick', '\\Delta N = \\sigma N - \\sigma N_{prev}'],
      ['Wheel travel per tick', '\\Delta s = q_s\\, \\Delta N, \\qquad q_s = \\frac{\\pi D_w}{N_{rev}\\, n_r}'],
      ['Glitch guard', '\\Delta s := 0 \\ \\text{ if } \\lvert \\Delta s \\rvert > \\Delta s_{max}']
    ]);
    var table = H('table', { class: 'readout' });
    fig.appendChild(H('div', { class: 'table-wrap' }, table));
    fig.appendChild(H('p', { class: 'note', html: 'Built from the layout in the driver and the sample config, not captured from a vehicle. ' +
      'The previous tick\'s count is taken as read correctly. Both direction constants ' + sy('σ') + ' are +1.' }));

    function le(n) { var u = n >>> 0; return [u & 255, (u >>> 8) & 255, (u >>> 16) & 255, (u >>> 24) & 255]; }
    function join(b) { var u = b[0] + 256 * b[1] + 65536 * b[2] + 16777216 * b[3]; return b[3] >= 128 ? u - 4294967296 : u; }
    function sum(b) {
      return [b[0] + '', '256 × ' + b[1], '65,536 × ' + b[2], '16,777,216 × ' + b[3]].filter(function (x, i) { return i === 0 || b[i] !== 0; }).join(' + ') +
        (b[3] >= 128 ? ' − 4,294,967,296' : '');
    }
    function draw() {
      var name = WHEELS.filter(function (x) { return x[1] === st.id; })[0][0];
      var can = 0x180 + st.id, raw = Math.round(st.v * VK), pb = le(st.N), vb = le(raw), b = pb.concat(vb);
      setBits(gId, can); gId.hex.textContent = '0x' + can.toString(16).toUpperCase();
      setBits(gLen, 8); gLen.hex.textContent = '8';
      cells.forEach(function (d, k) { d.textContent = hex2(b[k]); });
      var N = join(pb), V = join(vb), index = (b[2] << 8) | b[1], hitPos = index === 0x6064, hitStat = index === 0x6041;
      ixBox.style.display = hitPos || hitStat ? '' : 'none';
      ixTxt.textContent = 'object index 0x' + ('000' + index.toString(16).toUpperCase()).slice(-4);
      ixTxt.setAttribute('class', hitPos || hitStat ? 'strong f-red' : '');
      var stored = hitPos ? V : N, prev = st.N - st.dN, dN = stored - prev, ds = dN * Q, over = Math.abs(ds) > GUARD;
      var rows = [];
      rows.push(['Identifier', '0x' + can.toString(16).toUpperCase() + ' = 0x180 + ' + st.id,
                 'position and speed frame from the ' + name + ' traction drive (config key <code>node_id_run</code>)']);
      rows.push(['Bytes 0 to 3: position', pb.map(hex2).join(' '), sum(pb) + ' → <b>' + sy('N') + ' = ' + grp(N) + ' counts</b>']);
      rows.push(['Bytes 4 to 7: speed', vb.map(hex2).join(' '), sum(vb) + ' = ' + grp(V) + ' → ' + grp(V) + ' ÷ ' + fmt(VK, 2) + ' = <b>' +
                 num(V / VK, 1) + ' mm/s</b>']);
      rows.push(['Bytes 1 and 2 as an object index', '0x' + ('000' + index.toString(16).toUpperCase()).slice(-4),
                 hitPos ? '"actual position" <span class="badge warn">match</span> the count is replaced by bytes 4 to 7, ' + grp(V)
                   : hitStat ? '"status word" <span class="badge warn">match</span> the stored status word is replaced by bytes 4 and 5'
                   : 'no match: nothing more happens']);
      rows.push(['Stored by the driver', sy('N') + ' = ' + grp(stored), hitPos ? 'the speed value, not the count' : 'the count']);
      rows.push(['Change since the previous tick', sy('ΔN') + ' = ' + grp(dN), grp(stored) + ' − ' + grp(prev) + ' (the previous count)']);
      rows.push(['Wheel travel in this tick', sy('Δs') + ' = ' + (over ? '0' : num(ds, 3)) + ' mm',
                 grp(dN) + ' × 0.00029961 = ' + num(ds, 1) + ' mm' +
                 (over ? ' <span class="badge warn">over ' + GUARD + ' mm</span> set to 0, and the travel is lost' : '')]);
      table.innerHTML = rows.map(function (r) { return '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td><td>' + r[2] + '</td></tr>'; }).join('');
    }
    draw();
  };

  // ------------------------------------------------------------------ signs in the heading update
  W['heading-signs'] = function (fig) {
    // Wheel centres from Hito's wheel drawing (key quadrant_13 = 1_3: quadrants 1 and 3), the steering angle of a
    // rotation, and the two direction constants, as in both config files. START is the heading the turn starts at.
    var RF = [905, 76.5], RB = [-905, -76.5], DROT = -85, RUN = -1, POS = 1, START = 50;
    var st = { sigma: 1, phi: 30 };
    var CX = 400, CY = 272, K = 0.15;
    var HALO = 'paint-order:stroke;stroke:var(--card);stroke-width:5px;stroke-linejoin:round';

    fig.appendChild(H('h4', {}, 'Sign check for the heading update'));
    var svg = S('svg', { viewBox: '30 0 700 545', role: 'img',
                         'aria-label': 'Top view of the vehicle with the map frame, the body frame, the heading, the angle turned and the velocity of each drive wheel in a rotation' });
    var g = S('g');
    svg.appendChild(g);
    fig.appendChild(svg);
    legend(fig, [
      ['color:var(--slate)', 'Map frame, ' + sy('X') + ' ' + sy('Y')],
      ['color:var(--red)', 'Body <b>x̂</b>, front'],
      ['color:var(--green)', 'Body <b>ŷ</b>, left'],
      ['color:var(--muted);border-top-style:dashed', 'Body <b>x̂</b> at the start of the turn'],
      ['color:var(--ink);border-top-width:2px', 'Stored heading, ' + sy('p', 'θ')],
      ['color:var(--strong);border-top-width:4px', 'Angle turned, ' + sy('φ')],
      ['color:var(--accent);border-top-width:5px', 'Front wheel velocity'],
      ['color:var(--primary);border-top-width:5px', 'Back wheel velocity'],
      ['color:var(--muted);border-top-width:0', '+ / −: rolling sense of a positive and a negative speed command']
    ]);
    figCaption(fig, 'Top view with the map frame and the body frame. The stored heading ' + sy('p', 'θ') + ' is the angle from the map ' +
      sy('X') + ' axis to the body <b>x̂</b> axis, positive counter-clockwise. The angle turned ' + sy('φ') + ' is measured from ' +
      'the body\'s direction at the start of the turn and has no sign. The table follows the sign of each quantity ' +
      'through one tick of a rotation, from the turn direction ' + sy('σ') + ' to the change in ' + sy('p', 'θ') + '.');
    fig.appendChild(H('div', { class: 'controls' }, [
      select('Turn direction, ' + sy('σ'), [['1', 'σ = +1, counter-clockwise'], ['-1', 'σ = −1, clockwise']], '1',
        function (x) { st.sigma = parseInt(x, 10); draw(); }),
      slider({ label: 'Angle turned so far, ' + sy('φ'), min: 0, max: 40, step: 1, value: st.phi, unit: '°',
               on: function (x) { st.phi = x; draw(); } }).el,
      fixed('Heading at the start of the turn, ' + sy('p', 'θ,0'), START + '°'),
      fixed('Steering angle in a rotation, ' + sy('δ', 'rot'), '−85°'),
      fixed('<code>Steer_F_Run_Dir</code>, <code>Steer_B_Run_Dir</code>', '−1'),
      fixed('<code>Steer_F_Pos_Dir</code>, <code>Steer_B_Pos_Dir</code>', '+1')
    ]));
    formulas(fig, [
      ['Speed commands', 'v_{cmd,f} = -\\rho\\, \\omega\\, \\sigma\\, \\tfrac{\\pi}{180}, \\qquad v_{cmd,b} = +\\rho\\, \\omega\\, \\sigma\\, \\tfrac{\\pi}{180}'],
      ['Wheel velocity, body frame', '\\mathbf{v}_f = v_{cmd,f}\\, \\mathbf{d}(\\delta_{rot}), \\qquad \\mathbf{v}_b = v_{cmd,b}\\, \\mathbf{d}(\\delta_{rot})'],
      ['Velocity the rotation requires at <b>r</b>', '\\sigma\\, \\omega\\, \\hat{\\mathbf{z}} \\times \\mathbf{r} = \\sigma\\, \\omega \\begin{bmatrix} -r_y \\\\ r_x \\end{bmatrix}'],
      ['Encoder increment, with the two direction constants', '\\Delta s = (-1)(+1)\\, v_{cmd}\\, t_s'],
      ['Heading update, per tick', '\\Delta p_\\theta = -\\tfrac{180}{\\pi} \\cdot \\frac{\\Delta s_b - \\Delta s_f}{2\\, \\rho} = \\sigma\\, \\omega\\, t_s'],
      ['Angle turned, per tick', '\\Delta\\varphi = \\lvert \\Delta p_\\theta \\rvert = \\omega\\, t_s'],
      ['Since the start of the turn', 'p_\\theta = p_{\\theta,0} + \\sigma\\, \\varphi']
    ]);
    var table = H('table', { class: 'readout' });
    fig.appendChild(H('div', { class: 'table-wrap' }, table));
    fig.appendChild(H('p', { class: 'note', html: 'Signs are from the code and both config files; none was measured on a vehicle. ' +
      'Two conventions are assumed: steering angles are counter-clockwise from <b>x̂</b>, as in tape following, and the ' +
      'encoder count rises when a drive is sent a positive speed. Wheel centres are from Hito\'s wheel drawing. The signs ' +
      'do not depend on the heading.' }));

    var hd = START;   // the heading the body is drawn at
    // a body-frame point in mm, and a body-frame direction in degrees, on the screen
    function B(x, y) {
      var h = rad(hd);
      return [CX + K * (x * Math.cos(h) - y * Math.sin(h)), CY - K * (x * Math.sin(h) + y * Math.cos(h))];
    }
    function D(a, len) { var t = rad(hd + a); return [len * Math.cos(t), -len * Math.sin(t)]; }
    // a point at a screen angle (degrees, counter-clockwise from the map X direction) and a radius, about the centre
    function A(a, r) { return [CX + r * Math.cos(rad(a)), CY - r * Math.sin(rad(a))]; }
    function add(tag, attrs, kids) { var e = S(tag, attrs, kids); g.appendChild(e); return e; }
    function line(a, b, cls, wd, arrow, dash) {
      var o = { x1: fmt(a[0], 1), y1: fmt(a[1], 1), x2: fmt(b[0], 1), y2: fmt(b[1], 1), class: cls, 'stroke-width': wd };
      if (arrow) o['marker-end'] = 'url(#ah-' + arrow + ')';
      if (dash) o['stroke-dasharray'] = dash;
      return add('line', o);
    }
    function text(p, str, anchor, size, cls) {
      return add('text', { x: fmt(p[0], 1), y: fmt(p[1], 1), class: cls || '', 'font-size': size || 15, 'text-anchor': anchor || 'middle', style: HALO }, [str]);
    }
    function math(tex, p, o) { g.appendChild(mathLabel(tex, p[0], p[1], o)); }
    // an arc about the body centre from screen angle a0 to a1, in degrees
    function arc(a0, a1, r, cls, wd, arrow) {
      var p0 = A(a0, r), p1 = A(a1, r), o = { d: 'M' + fmt(p0[0], 1) + ',' + fmt(p0[1], 1) + ' A' + r + ',' + r + ' 0 0 ' + (a1 > a0 ? 0 : 1) + ' ' +
        fmt(p1[0], 1) + ',' + fmt(p1[1], 1), class: 'f-none ' + cls, 'stroke-width': wd };
      if (arrow) o['marker-end'] = 'url(#ah-' + arrow + ')';
      return add('path', o);
    }
    function wrap(a) { while (a > 180) a -= 360; while (a <= -180) a += 360; return a; }
    function word(x) { return x > 0 ? 'positive' : 'negative'; }
    function ang(x) { return (x < 0 ? '−' : '') + fmt(Math.abs(x), 1) + '°'; }
    function ok(t) { return ' <span class="badge ok">' + t + '</span>'; }

    function draw() {
      var s = st.sigma, phi = st.phi, O = [CX, CY];
      hd = START + s * phi;
      while (g.firstChild) g.removeChild(g.firstChild);
      // the map frame, fixed to the floor
      var M = [74, 500];
      line(M, [M[0] + 92, M[1]], 's-slate', 2.2, 'muted');
      line(M, [M[0], M[1] - 92], 's-slate', 2.2, 'muted');
      math('X', [M[0] + 108, M[1] + 6], { plain: 'X' });
      math('Y', [M[0], M[1] - 102], { plain: 'Y' });
      text([M[0] + 44, M[1] + 28], 'map frame');
      // the body
      add('g', { transform: 'translate(' + CX + ' ' + CY + ') rotate(' + (-hd) + ')', opacity: 0.45 }, [agvBody(K, { chevronOpacity: 0.2 })]);
      // the map X direction through the body centre, and the body's direction at the start of the turn
      line(O, A(0, 205), 's-slate', 1.4, null, '5 5');
      math('\\parallel X', [A(0, 212)[0], CY + 6], { anchor: 'start', size: 16, plain: '∥ X' });
      line(O, A(START, 168), 's-muted', 1.6, null, '3 5');
      math('\\hat{\\mathbf{x}}_0', [A(START, 184)[0], A(START, 184)[1] + 6], { color: 'var(--muted)', plain: 'x̂ at start' });
      // the body frame
      line(O, A(hd, 100), 's-red', 2.6, 'red');
      line(O, A(hd + 90, 100), 's-green', 2.6, 'green');
      math('\\hat{\\mathbf{x}}', [A(hd + s * 9, 112)[0], A(hd + s * 9, 112)[1] + 6], { color: 'var(--red)', plain: 'x̂' });
      math('\\hat{\\mathbf{y}}', [A(hd + 90, 116)[0], A(hd + 90, 116)[1] + 6], { color: 'var(--green)', plain: 'ŷ' });
      // the stored heading: from the map X direction to the body x axis
      arc(0, hd, 44, 's-ink', 1.8, 'ink');
      var pl = hd < 28 ? A(-12, 62) : A(hd / 2, 62);
      math('p_\\theta', [pl[0], pl[1] + 6], { plain: 'p_θ' });
      // the angle turned: from the body's direction at the start of the turn to the body x axis
      if (phi > 0) arc(START, hd, 78, 's-strong', 2.6, phi >= 6 ? 'strong' : null);
      var fl = A((START + hd) / 2, 98);
      math('\\varphi', [fl[0], fl[1] + 6], { color: 'var(--strong)', plain: 'φ' });
      add('circle', { cx: CX, cy: CY, r: 7.5, class: 'f-card s-ink', 'stroke-width': 1.8 });
      add('circle', { cx: CX, cy: CY, r: 2.4, class: 'f-ink' });
      var zl = A(hd - 135, 30);
      math('\\hat{\\mathbf{z}}\\ \\text{up}', [zl[0], zl[1] + 6], { size: 15, plain: 'ẑ up' });
      // the turn
      arc(hd + (s > 0 ? 58 : 122), hd + (s > 0 ? 122 : 58), 200, 's-ink', 2.4, 'ink');
      var sl = A(hd + 90, 224);
      math('\\sigma = ' + (s > 0 ? '+1' : '-1'), [sl[0], sl[1] + 6], { plain: 'σ = ' + (s > 0 ? '+1' : '−1') });
      // the two drive wheels: steered to DROT, with the velocity that the sign of the speed command gives
      var rows = { cmd: [], vel: [], need: [], sent: [], enc: [] }, ds = {};
      [['f', RF, -s, 'accent', 'front'], ['b', RB, s, 'primary', 'back']].forEach(function (q) {
        var k = q[0], r = q[1], v = q[2], c = B(r[0], r[1]), u = D(DROT, 1), n = D(DROT + 90, 1);
        add('rect', { x: -100 * K, y: -40 * K, width: 200 * K, height: 80 * K, rx: 3, class: 'f-ink',
                      transform: 'translate(' + fmt(c[0], 1) + ' ' + fmt(c[1], 1) + ') rotate(' + (-(hd + DROT)) + ')' });
        text([c[0] + 32 * u[0] - 15 * n[0], c[1] + 32 * u[1] - 15 * n[1] + 6], '+', 'middle', 19, 'strong');
        text([c[0] - 32 * u[0] - 15 * n[0], c[1] - 32 * u[1] - 15 * n[1] + 6], '−', 'middle', 19, 'strong');
        var tip = [c[0] + v * 84 * u[0], c[1] + v * 84 * u[1]];
        line(c, tip, 's-' + q[3], 4.5, q[3]);
        math('\\mathbf{v}_' + k, [tip[0] + v * 24 * u[0], tip[1] + v * 24 * u[1] + 6], { color: 'var(--' + q[3] + ')', plain: 'v_' + k });
        var o = D(k === 'f' ? 0 : 180, 1);
        text([c[0] + 30 * o[0], c[1] + 30 * o[1] + 5], q[4], 'middle');
        var got = wrap(v > 0 ? DROT : DROT + 180), need = deg(Math.atan2(s * r[0], -s * r[1]));
        var sent = v * RUN, enc = sent * POS;
        ds[k] = enc;
        rows.cmd.push(sy('v', 'cmd,' + k) + ' = ' + (k === 'f' ? '−' : '+') + sy('ρ') + sy('ω') + sy('σ') + ': ' + word(v));
        rows.vel.push(ang(got) + ' from <b>x̂</b>, towards ' + (got > 0 ? '+' : '−') + '<b>ŷ</b>');
        rows.need.push(ang(need) + ok('agrees'));
        rows.sent.push(word(sent));
        rows.enc.push(sy('Δs', k) + ' ' + word(enc));
      });
      var code = ds.b - ds.f, dp = -code, now = START + s * phi;
      function row(a, b, c) { return '<tr><td>' + a + '</td><td>' + b + '</td><td>' + (c === undefined ? '' : c) + '</td></tr>'; }
      table.innerHTML =
        '<tr><th></th><th>Front wheel</th><th>Back wheel</th></tr>' +
        row('Turn direction', sy('σ') + ' = ' + (s > 0 ? '+1' : '−1'), s > 0 ? 'counter-clockwise from above' : 'clockwise from above') +
        row('Speed command', rows.cmd[0], rows.cmd[1]) +
        row('Wheel velocity, body frame', rows.vel[0], rows.vel[1]) +
        row('Velocity the turn requires', rows.need[0], rows.need[1]) +
        row('Sent to the drive (× Run_Dir)', rows.sent[0], rows.sent[1]) +
        row('Encoder increment (× Pos_Dir)', rows.enc[0], rows.enc[1]) +
        row('Code: ½(' + sy('Δs', 'b') + ' − ' + sy('Δs', 'f') + ') / ' + sy('ρ'), word(code)) +
        row('After the negation', word(dp)) +
        row('Stored heading ' + sy('p', 'θ') + ', per tick', dp > 0 ? 'rises' : 'falls',
            (dp > 0 ? 'counter-clockwise' : 'clockwise') + ok(dp * s > 0 ? 'agrees with σ' : 'disagrees')) +
        row('Angle turned ' + sy('φ') + ', per tick', 'rises', 'by |' + sy('Δp', 'θ') + '|, either way') +
        row('Since the start of the turn', sy('p', 'θ') + ' = ' + START + '° ' + (s > 0 ? '+' : '−') + ' ' + fmt(phi, 0) + '° = ' + fmt(now, 0) + '°',
            sy('φ') + ' = ' + fmt(phi, 0) + '°');
    }
    draw();
    afterMath(draw);
  };

  W['heading-integration'] = function (fig) {
    // The firmware's input is the encoder travel of the two drive wheels. s is that travel, R the real distance
    // of the wheels from the centre, RHO the distance the config gives.
    var RHO = 876, st = { s: 460, R: 876 };
    var WV = 900, HV = 610, CX = 450, CY = 305, K = 0.16;
    var HALO = 'paint-order:stroke;stroke:var(--card);stroke-width:5px;stroke-linejoin:round';

    fig.appendChild(H('h4', {}, 'Heading from encoder travel'));
    var svg = S('svg', { viewBox: '90 0 ' + (WV - 180) + ' ' + HV, role: 'img',
                         'aria-label': 'Top view of the vehicle rotating about its centre, with the arc each drive wheel rolls' });
    var g = S('g');
    svg.appendChild(g);
    fig.appendChild(svg);
    legend(fig, [
      ['color:var(--strong);opacity:.35', 'Body at start'],
      ['color:var(--strong)', 'Body after rotation'],
      ['color:var(--accent);border-top-width:5px', 'Front wheel travel, ' + sy('Δs', 'f')],
      ['color:var(--primary);border-top-width:5px', 'Back wheel travel, ' + sy('Δs', 'b')],
      ['color:var(--ink);border-top-width:2px', 'Actual rotation, ' + sy('θ', 'true')],
      ['color:var(--red);border-top-style:dotted', 'Stored heading, ' + sy('p', 'θ')],
      ['color:var(--muted);border-top-style:dashed', 'Wheel path, radius ' + sy('ρ', 'true')],
      ['color:var(--slate);border-top-style:dotted', 'Configured radius, ' + sy('ρ')]
    ]);
    figCaption(fig, 'Rotation about the body centre, top view. The firmware reads the travel of each drive wheel ' +
      'from its encoder and divides it by the configured radius ' + sy('ρ') + ' to update the stored heading ' +
      sy('p', 'θ') + '. The stored heading matches the body only when ' + sy('ρ') + ' equals the actual radius ' +
      sy('ρ', 'true') + '.');
    var sS = slider({ label: 'Encoder travel per wheel, |' + sy('Δs', 'f') + '| = |' + sy('Δs', 'b') + '|', min: 0, max: 1400, step: 10,
                      value: st.s, unit: 'mm', on: function (x) { stopPlay(); st.s = x; draw(); } });
    var play = H('button', { type: 'button', class: 'btn', onclick: function () { startPlay(); } }, '▶ Play from 0');
    fig.appendChild(H('div', { class: 'controls' }, [
      sS.el,
      slider({ label: 'Actual wheel radius, ' + sy('ρ', 'true'), min: 840, max: 940, step: 2, value: st.R,
               unit: 'mm', on: function (x) { st.R = x; draw(); } }).el,
      fixed('Configured radius, ' + sy('ρ') + ' (<code>auto_f_rho</code>, <code>auto_b_rho</code>)', RHO + ' mm'),
      H('div', { class: 'ctl stack' }, [play])
    ]));
    formulas(fig, [
      ['Yaw increment', '\\Delta\\theta = \\frac{\\lvert \\Delta s_f \\rvert + \\lvert \\Delta s_b \\rvert}{2\\,\\rho}'],
      ['Stored heading change', '\\Delta p_\\theta = \\tfrac{180}{\\pi}\\, \\Delta\\theta'],
      ['Actual rotation', '\\theta_{\\text{true}} = \\tfrac{180}{\\pi} \\cdot \\frac{\\lvert \\Delta s \\rvert}{\\rho_{\\text{true}}}'],
      ['Heading error', '\\Delta p_\\theta - \\theta_{\\text{true}} = \\theta_{\\text{true}} \\left( \\frac{\\rho_{\\text{true}}}{\\rho} - 1 \\right)']
    ]);
    var cE = card('Stored heading change, ' + sy('Δp', 'θ')), cA = card('Actual rotation, ' + sy('θ', 'true')),
        cT = card('Heading error, ' + sy('Δp', 'θ') + ' − ' + sy('θ', 'true'));
    fig.appendChild(H('div', { class: 'cards' }, [cE.el, cA.el, cT.el]));
    fig.appendChild(H('p', { class: 'note', html: 'Geometry only; the rotation is enlarged for clarity. One 20 ms tick at 10°/s is 0.2° ' +
      'and about 3 mm of wheel travel. The config gives ' + sy('ρ') + ' = 876 mm; Hito\'s wheel drawing gives 908 mm. ' +
      'Magnitudes are shown; the signs in the code were not verified on a vehicle. The encoders are assumed to ' +
      'report the true wheel travel.' }));

    // play the rotation from zero travel up to the value that was set
    var timer = null;
    function stopPlay() { if (timer) { cancelAnimationFrame(timer); timer = null; } }
    function startPlay() {
      stopPlay();
      var goal = st.s > 0 ? st.s : 460, t0 = null;
      function step(t) {
        if (t0 === null) t0 = t;
        var f = Math.min(1, (t - t0) / 2500);
        st.s = Math.round(goal * f / 10) * 10;
        sS.set(st.s);
        draw();
        timer = f < 1 ? requestAnimationFrame(step) : null;
      }
      timer = requestAnimationFrame(step);
    }

    // a point at angle a (degrees, counter-clockwise from the body's starting x axis) and radius r (mm)
    function P(a, r) { return [CX + r * K * Math.cos(rad(a)), CY - r * K * Math.sin(rad(a))]; }
    function arc(a0, a1, r, cls, w, arrow) {
      var p0 = P(a0, r), p1 = P(a1, r), o = { d: 'M' + fmt(p0[0], 1) + ',' + fmt(p0[1], 1) + ' A' + fmt(r * K, 1) + ',' + fmt(r * K, 1) +
        ' 0 ' + (Math.abs(a1 - a0) > 180 ? 1 : 0) + ' 0 ' + fmt(p1[0], 1) + ',' + fmt(p1[1], 1), class: 'f-none ' + cls, 'stroke-width': w };
      if (arrow) o['marker-end'] = 'url(#ah-' + arrow + ')';
      return S('path', o);
    }
    function wheel(a, r, cls, opacity) {
      var p = P(a, r);
      return S('rect', { x: -40 * K, y: -100 * K, width: 80 * K, height: 200 * K, rx: 3, class: cls, opacity: opacity,
                         transform: 'translate(' + fmt(p[0], 1) + ' ' + fmt(p[1], 1) + ') rotate(' + (-a) + ')' });
    }
    function label(p, base, sub, rest, cls, anchor) {
      return S('text', { x: p[0], y: p[1], class: 'strong ' + (cls || ''), 'font-size': 16, 'text-anchor': anchor || 'start', style: HALO },
        [S('tspan', { 'font-style': 'italic' }, [base]), S('tspan', { 'baseline-shift': 'sub', 'font-size': 11.5 }, [sub || '']), rest || '']);
    }
    function draw() {
      var s = st.s, R = st.R, a = deg(s / R), est = deg(s / RHO);
      while (g.firstChild) g.removeChild(g.firstChild);
      // where the body started
      var ghost = S('g', { transform: 'translate(' + CX + ' ' + CY + ')', opacity: 0.2 }, [agvBody(K, { chevronOpacity: 0 })]);
      g.appendChild(ghost);
      g.appendChild(wheel(0, R, 'f-ink', 0.25));
      g.appendChild(wheel(180, R, 'f-ink', 0.25));
      // the body now
      g.appendChild(S('g', { transform: 'translate(' + CX + ' ' + CY + ') rotate(' + (-a) + ')', opacity: 0.6 }, [agvBody(K, { chevronOpacity: 0.3 })]));
      // the circle the wheels move on, and the config's circle when it differs
      g.appendChild(S('circle', { cx: CX, cy: CY, r: R * K, class: 'f-none s-muted', 'stroke-width': 1.2, 'stroke-dasharray': '6 5' }));
      if (R !== RHO) {
        g.appendChild(S('circle', { cx: CX, cy: CY, r: RHO * K, class: 'f-none s-slate', 'stroke-width': 1, 'stroke-dasharray': '2 4' }));
        var pc = P(-52, RHO);
        g.appendChild(S('text', { x: pc[0] + (R > RHO ? -6 : 6), y: pc[1] + (R > RHO ? -4 : 12), 'text-anchor': R > RHO ? 'end' : 'start', 'font-size': 13.5, style: HALO },
          ['configured radius']));
      }
      // radii to the front wheel, before and after, and the angle between them
      [0, a].forEach(function (x) {
        var p = P(x, R);
        g.appendChild(S('line', { x1: CX, y1: CY, x2: p[0], y2: p[1], class: 's-ink', 'stroke-width': 1.4 }));
      });
      var pb = P(180 + a, R);
      g.appendChild(S('line', { x1: CX, y1: CY, x2: pb[0], y2: pb[1], class: 's-ink', 'stroke-width': 1.4, opacity: 0.45 }));
      g.appendChild(S('line', { x1: CX, y1: CY, x2: P(180, R)[0], y2: CY, class: 's-ink', 'stroke-width': 1.4, opacity: 0.45 }));
      if (a > 0) g.appendChild(arc(0, a, 300, 's-ink', 1.6));
      var pa = P(a / 2, 420);
      g.appendChild(S('text', { x: pa[0], y: pa[1] + 5, class: 'strong', 'font-size': 16, 'text-anchor': 'middle', style: HALO }, [fmt(a, 1) + '°']));
      var pr = P(0, R / 2);
      g.appendChild(S('text', { x: pr[0], y: pr[1] + 20, class: 'strong', 'font-size': 14.5, 'text-anchor': 'middle', style: HALO },
        ['wheel radius ' + fmt(R, 0) + ' mm']));
      // the arcs the wheels roll
      if (a > 0) {
        g.appendChild(arc(0, a, R, 's-accent', 5, a >= 3 ? 'accent' : null));
        g.appendChild(arc(180, 180 + a, R, 's-primary', 5, a >= 3 ? 'primary' : null));
      }
      g.appendChild(wheel(a, R, 'f-ink', 1));
      g.appendChild(wheel(180 + a, R, 'f-ink', 1));
      var lf = P(a / 2, R + 110), lb = P(180 + a / 2, R + 110);
      g.appendChild(mathLabel('\\lvert \\Delta s_f \\rvert = ' + fmt(s, 0) + '\\ \\text{mm}', lf[0] + 8, lf[1] + 6,
        { anchor: 'start', size: 17, color: 'var(--accent)', plain: '|Δs_f| = ' + fmt(s, 0) + ' mm' }));
      g.appendChild(mathLabel('\\lvert \\Delta s_b \\rvert = ' + fmt(s, 0) + '\\ \\text{mm}', lb[0] - 8, lb[1] + 6,
        { anchor: 'end', size: 17, color: 'var(--primary)', plain: '|Δs_b| = ' + fmt(s, 0) + ' mm' }));
      // where the stored heading points after the update
      var e0 = P(est, 0), e1 = P(est, 1400);
      g.appendChild(S('line', { x1: e0[0], y1: e0[1], x2: e1[0], y2: e1[1], class: 's-red', 'stroke-width': 2, 'stroke-dasharray': '3 4',
                                'marker-end': 'url(#ah-red)' }));
      g.appendChild(S('text', { x: e1[0] + 8, y: e1[1] - 8, class: 'strong f-red', 'font-size': 15, style: HALO }, ['stored heading']));
      g.appendChild(S('circle', { cx: CX, cy: CY, r: 3.5, class: 'f-ink' }));

      var err = parseFloat(fmt(est - a, 2));
      cE.v.innerHTML = fmt(est, 2) + ' <small>°</small>';
      cA.v.innerHTML = fmt(a, 2) + ' <small>°</small>';
      cT.v.innerHTML = (err < 0 ? '−' : '+') + fmt(Math.abs(err), 2) + ' <small>°' +
        (R === RHO || a === 0 ? '' : ' (' + (R > RHO ? '+' : '−') + fmt(Math.abs(R / RHO - 1) * 100, 1) + '% of the rotation)') + '</small>';
    }
    draw();
    afterMath(draw);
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
  // The same heading over the same kind of part in every figure.
  var PARTS = [['.legend', 'Legend'], ['.controls', 'Inputs'], ['.formulas', 'Equations'],
               ['.cards', 'Outputs'], ['table.readout', 'Outputs']];
  function labelParts(fig) {
    PARTS.forEach(function (p) {
      Array.prototype.forEach.call(fig.querySelectorAll(p[0]), function (el) {
        var text = p[0] === '.controls' && el.closest('details') ? 'Config values' : p[1];
        var at = el.parentNode.classList.contains('table-wrap') ? el.parentNode : el;   // the heading goes above the frame of a table
        at.parentNode.insertBefore(H('div', { class: 'part-label' }, text), at);
      });
    });
  }
  Array.prototype.forEach.call(document.querySelectorAll('figure.widget'), function (fig) {
    var fn = W[fig.dataset.widget];
    fig.innerHTML = '';
    if (!fn) { fig.textContent = 'Unknown figure: ' + fig.dataset.widget; return; }
    try { fn(fig); } catch (err) { fig.textContent = 'This figure failed to draw: ' + err.message; return; }
    labelParts(fig);
    numbered(fig);
    zoomable(fig);
  });
  Array.prototype.forEach.call(document.querySelectorAll('figure.static-fig'), function (fig) {
    fig.insertBefore(H('h4', {}, fig.dataset.title || ''), fig.firstChild);
    numbered(fig);
    zoomable(fig);
  });
})();
