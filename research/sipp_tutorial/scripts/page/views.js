// Drawings several figures share. They fix the visual language of the page, so use them rather than drawing the
// same things again. Everything is on SIPP.views (V below); E is SIPP.engine, K is SIPP (kit.js).
//
// ------------------------------------------------------------------ what each colour means (the same in every figure)
//   safe time            pale green block with a green edge        .sv-safe        --safe-fill, --safe-line
//   collision time       a solid block in the obstacle's colour    .sv-coll.obs-k  --obs1 .. --obs4
//                        Obstacles are told apart by colour (slate, brown, magenta, violet, then again) and by
//                        their number k, written in the block when it fits. Their moves are thin lines in the same
//                        colour (.sv-track), so a swap shows as two crossing lines.
//   the robot, its path  blue: a filled dot, a thick line          .sv-path        --primary
//                        (vertical = wait, slanted = move)
//   the goal             ink: a double ring, the word "goal"        .sv-goal        --ink
//   the state expanded   orange outline around its safe interval, an orange dot at t(s)   .sv-state  --accent
//                        (the same orange lights the pseudo-code line being run)
//   reach window         teal bar beside the target column, from t_lo to t_hi              .sv-window --window
//   accepted successor   green dot with a tick, at its arrival time t'                     .sv-ok     --green
//   rejected successor   red cross, with the reason in a word ("window", "swap")           .sv-no     --red
//   now                  dashed ink line across all columns                                .sv-now
//   walls                dark grey squares                                                 .sv-wall   --wall
// Colour is never written as a literal: only these classes and the CSS variables in page.css.
//
// ------------------------------------------------------------------ API
// V.spaceTime(W, opts)     The space-time diagram: one column per configuration, time upward.
//     opts: columns ([v], default all, in order), t ([tMin, tMax], default [t0, t0 + 20]), intervalLabels
//           ('none' | 'index' | 'bounds'), tracks (draw obstacle moves, default true), onClick (fn({v, t, j, part})),
//           ariaLabel, startGoal (mark the start and goal under their columns, default true)
//     Returns a view d; append d.svg to the figure. Overlays (each returns its SVG element):
//       d.path(points, {cls})                a timed path; cls 'sv-path' by default, 'sv-path alt' for a second one
//       d.state(v, j, t, {label})            highlight safe interval j of v and mark t(s)
//       d.window(u, tlo, thi, {labels})      the reach window [t_lo, t_hi] on column u
//       d.successor(u, t, ok, text, {from})  a tick or a cross at (u, t); from {v, t, d} also draws the wait and move
//       d.expansion(res, {labels, windowLabels})  all of the above for one getSuccessors() result; labels (default
//                                            true) names t(s) and each mark, windowLabels (false) writes t_lo, t_hi
//       d.robot(v, t)                        the robot as a dot
//       d.now(t)                             the "now" line
//       d.lattice(mode)                      'time': a node per timestep; 'interval': a node per safe interval; null: none
//       d.clear(layer)                       remove one layer's overlays ('path', 'state', 'window', 'moves', 'marks',
//                                            'now', 'robot', 'lattice') or all of them when called with nothing
//       d.layer(name), d.x(v), d.y(t)        a layer's <g> and the coordinates, for drawing something of your own
//     Example: var d = V.spaceTime(W, {t: [0, 22]}); fig.appendChild(d.svg); d.path(E.sipp(W).plan.points);
//
// V.gridView(W, opts)      A 2-D grid world at one time. opts: cell (size, 44), onClick (fn({v, x, y})), labels
//     (write each cell's label, false), ariaLabel. Returns g:
//       g.setTime(t)           obstacles and the robot where they are at t (t may be fractional, for animation)
//       g.setPath(points)      draw a timed path; the robot then follows it. g.setPath(null) removes it
//       g.badges({v: text})    small numbers in the cells' corners, such as m(v). g.badges(null) removes them
//       g.robotAt(v)           put the robot at v whatever the time (a search step); g.robotAt(null) undoes it
//       g.highlight(v, kind)   kind 'expand' | 'ok' | 'no' | 'window' | 'seen'; g.clearHighlights()
//       g.layer(name), g.cx(v), g.cy(v)
//     Example: var g = V.gridView(W); fig.appendChild(g.svg); g.setPath(r.plan.points); g.setTime(3);
//
// V.timelineStrip(W, v, opts)   One configuration's timeline (the paper's Fig. 3) as a horizontal bar.
//     opts: tMax (default 20), label (the name on the left). Returns {svg, mark(t), clearMark()}.
//     Example: fig.appendChild(V.timelineStrip(W, E.findConfig(W, 'C'), {tMax: 10}).svg);
//
// V.stepper(fig, opts)     First, Back, Play/Pause, Next, Last, a speed, "Step i of n" and a caption box.
//     opts: count, render(i) (draws step i and returns {title, html} for the caption), start (0), interval (ms, 900).
//     Arrow keys, Home and End step it while the pointer is over the figure, the focus is in it, or it is full
//     screen. Returns {el, go(i), index(), setCount(n), stop()}. Append el after the drawing.
//     Example: var st = V.stepper(fig, {count: tr.length, render: function (i) { ...; return {title: 'Step', html: '...'}; }});
//
// V.algo(lines, opts)      A pseudo-code block (pre.algo) whose lines can be lit. Returns {el, light([lineNumbers])}.
//     V.PSEUDO.sipp and V.PSEUDO.getSuccessors hold the paper's Fig. 4 and Fig. 5 in our notation, with the
//     paper's line numbers. Example: var a = V.algo(V.PSEUDO.sipp); fig.appendChild(a.el); a.light([4, 5]);
//
// V.legend(items)          A legend whose swatches are drawn like the figures: items [[kind, html]], kind one of
//     'safe', 'obs1' .. 'obs4', 'path', 'robot', 'goal', 'state', 'window', 'ok', 'no', 'now', 'wall', and for the
//     grid view's highlights 'expand', 'okcell', 'nocell', 'seen'.
//     Example: fig.appendChild(V.legend([['safe', 'safe interval'], ['obs1', 'obstacle 1']]));
//
// V.obsClass(k)            'obs-1' .. 'obs-4' for obstacle k (the colours repeat after four).
// V.stateName(W, v, j)     HTML for a state as the notation writes it, s = (v, I): '(B, I<sub>0</sub>)'.
(function (K) {
  'use strict';
  var S = K.S, H = K.H, E = K.engine, INF = Infinity;
  var V = K.views = {};

  function obsClass(k) { return 'obs-' + (((k - 1) % 4) + 1); }
  // A state as the notation writes it, s = (v, I): '(B, I<sub>0</sub>)'.
  function stateName(W, v, j) { return '(' + W.configs[v].label + ', <i>I</i><sub>' + j + '</sub>)'; }
  function add(parent, tag, attrs, kids) { var e = S(tag, attrs, kids); parent.appendChild(e); return e; }
  // italic base with a subscript, for SVG text: sub(['t', 'lo'])
  function subText(base, sub, rest) {
    var kids = [S('tspan', { 'font-style': 'italic' }, [base])];
    if (sub) kids.push(S('tspan', { 'baseline-shift': 'sub', 'font-size': '75%' }, [sub]));
    if (rest) kids.push(S('tspan', {}, [rest]));
    return kids;
  }
  function svgRoot(w, h, label, maxScale) {
    var svg = S('svg', { viewBox: '0 0 ' + w + ' ' + h, role: 'img', 'aria-label': label, class: 'sv' });
    // in the page the drawing is never wider than maxScale times its viewBox; full screen ignores this
    svg.style.setProperty('--svmax', Math.round(w * (maxScale || 1.35)) + 'px');
    return svg;
  }
  function tickStep(px) { var steps = [1, 2, 5, 10, 20, 50]; for (var i = 0; i < steps.length; i++) if (steps[i] * px >= 15) return steps[i]; return 100; }
  function clear(g) { while (g.firstChild) g.removeChild(g.firstChild); }

  // ================================================================== space-time diagram
  V.spaceTime = function (W, opts) {
    opts = opts || {};
    var cols = opts.columns || W.configs.map(function (c) { return c.v; });
    var tr = opts.t || [W.t0, W.t0 + 20], tMin = tr[0], tMax = tr[1];
    var tl = E.timelines(W), nC = cols.length, nR = tMax - tMin + 1;
    var colW = K.clamp(400 / nC, 30, 60), rowH = K.clamp(420 / nR, 15, 30);
    var L = 40, R = 10, T = 26, B = opts.startGoal === false ? 30 : 46;
    var PW = nC * colW, PH = nR * rowH, WV = L + PW + R, HV = T + PH + B;
    var colOf = {};
    cols.forEach(function (v, i) { colOf[v] = i; });
    function x(v) { return L + (colOf[v] + 0.5) * colW; }
    function y(t) { return T + (tMax - Math.min(t, tMax + 0.5) + 0.5) * rowH; }
    // the top and bottom of the band of timesteps [a, b], clipped to the drawing
    function band(a, b) { return [y(Math.min(b, tMax)) - rowH / 2, y(Math.max(a, tMin)) + rowH / 2]; }
    var svg = svgRoot(WV, HV, opts.ariaLabel || 'Space-time diagram of ' + (W.name || 'the world') + ': configurations across, time upward', 1.5);
    var base = add(svg, 'g', {}), under = add(base, 'g', {});
    var layers = {};
    ['lattice', 'state', 'window', 'moves', 'path', 'marks', 'now', 'robot'].forEach(function (n) {
      layers[n] = add(svg, 'g', { class: 'sv-over sv-l-' + n });
    });

    // time axis and grid lines
    var step = tickStep(rowH);
    for (var t = tMin; t <= tMax; t++) {
      if ((t - tMin) % step) continue;
      add(base, 'line', { x1: L, x2: L + PW, y1: y(t), y2: y(t), class: 'sv-grid' });
      add(base, 'text', { x: L - 7, y: y(t) + 4, 'text-anchor': 'end', class: 'sv-tick' }, [String(t)]);
    }
    add(base, 'text', { x: L - 7, y: T - 10, 'text-anchor': 'end', class: 'sv-axis' }, subText('t'));
    add(base, 'line', { x1: L, x2: L, y1: T + PH, y2: T - 6, class: 'sv-axisline', 'marker-end': 'url(#ah-muted)' });

    // the blocks of every column
    var inset = Math.min(4, colW * 0.08), bw = colW - 2 * inset;
    var fs = Math.min(12, rowH * 0.8);
    cols.forEach(function (v) {
      var cx = x(v), x0 = cx - bw / 2;
      tl[v].safe.forEach(function (I) {
        if (I.b < tMin || I.a > tMax) return;
        var yb = band(I.a, I.b), open = I.b > tMax;
        add(base, 'rect', { x: x0, y: yb[0], width: bw, height: yb[1] - yb[0], class: 'sv-safe-fill' });
        add(base, 'path', { class: 'sv-safe-line', d: open ? 'M' + x0 + ',' + yb[0] + 'V' + yb[1] + 'H' + (x0 + bw) + 'V' + yb[0]
                                                         : 'M' + x0 + ',' + yb[0] + 'V' + yb[1] + 'H' + (x0 + bw) + 'V' + yb[0] + 'Z' });
        if (open && I.b === INF) add(base, 'text', { x: cx, y: T - 4, 'text-anchor': 'middle', class: 'sv-inf' }, ['∞']);
        if (opts.intervalLabels && opts.intervalLabels !== 'none' && yb[1] - yb[0] >= 20) {
          var txt = opts.intervalLabels === 'bounds' ? E.fmtInterval(I) : null;
          var el = add(base, 'text', { x: cx, y: yb[1] - 8, 'text-anchor': 'middle', class: 'sv-ilab' },
                       txt ? [txt] : subText('I', String(I.j)));
          if (txt) el.setAttribute('font-size', Math.min(10, bw / txt.length * 1.9));
        }
      });
      tl[v].parts.forEach(function (p) {
        if (p.b < tMin || p.a > tMax) return;
        var yb = band(p.a, p.b);
        add(base, 'rect', { x: x0, y: yb[0], width: bw, height: yb[1] - yb[0], rx: 2, class: 'sv-coll ' + obsClass(p.k) });
        if (yb[1] - yb[0] >= 11 && bw >= 14) add(base, 'text', { x: cx, y: (yb[0] + yb[1]) / 2 + fs * 0.36, 'text-anchor': 'middle', 'font-size': fs, class: 'sv-collnum' }, [String(p.k)]);
      });
    });
    // obstacle moves between two drawn columns, under the blocks so that only the part between them shows
    if (opts.tracks !== false) {
      W.obstacles.forEach(function (o) {
        for (var t = tMin; t < tMax; t++) {
          var p = E.obstacleAt(o, t), q = E.obstacleAt(o, t + 1);
          if (p === null || q === null || p === q || colOf[p] === undefined || colOf[q] === undefined) continue;
          add(under, 'line', { x1: x(p), y1: y(t), x2: x(q), y2: y(t + 1), class: 'sv-track ' + obsClass(o.k) });
        }
      });
    }
    // column labels, start and goal
    cols.forEach(function (v) {
      var lab = W.configs[v].label;
      add(base, 'text', { x: x(v), y: T + PH + 16, 'text-anchor': 'middle', class: 'sv-col', 'font-size': Math.min(12.5, colW / Math.max(2, lab.length) * 1.5) }, [lab]);
      if (opts.startGoal === false) return;
      if (v === W.start) add(base, 'text', { x: x(v), y: T + PH + 33, 'text-anchor': 'middle', class: 'sv-sg sv-start-t' }, ['start']);
      if (v === W.goal) {
        add(base, 'text', { x: x(v), y: T + PH + 33, 'text-anchor': 'middle', class: 'sv-sg sv-goal-t' }, ['goal']);
      }
    });
    add(base, 'text', { x: L - 7, y: T + PH + 16, 'text-anchor': 'end', class: 'sv-axis' }, subText('v'));

    // clicks: one transparent rectangle over the plot finds the column and the timestep
    if (opts.onClick) {
      var hit = add(svg, 'rect', { x: L, y: T, width: PW, height: PH, class: 'sv-hit' });
      svg.insertBefore(hit, layers.lattice);
      hit.addEventListener('click', function (ev) {
        var m = svg.getScreenCTM(), pt = svg.createSVGPoint();
        pt.x = ev.clientX; pt.y = ev.clientY;
        var p = pt.matrixTransform(m.inverse());
        var ci = Math.floor((p.x - L) / colW), t = tMax - Math.floor((p.y - T) / rowH);
        if (ci < 0 || ci >= nC || t < tMin || t > tMax) return;
        var v = cols[ci], part = tl[v].parts.filter(function (q) { return q.a <= t && t <= q.b; })[0] || null;
        opts.onClick({ v: v, t: t, j: E.safeIndexAt(tl[v], t), part: part });
      });
    }

    var d = { svg: svg, tl: tl, x: x, y: y, colW: colW, rowH: rowH, tMin: tMin, tMax: tMax, columns: cols };
    d.layer = function (n) { return layers[n]; };
    d.clear = function (n) { if (n) clear(layers[n]); else Object.keys(layers).forEach(function (k) { clear(layers[k]); }); };
    d.has = function (v) { return colOf[v] !== undefined; };

    d.path = function (points, o) {
      o = o || {};
      var pts = points.filter(function (p) { return d.has(p.v); });
      var g = add(layers.path, 'g', { class: o.cls || 'sv-path' });
      add(g, 'polyline', { points: pts.map(function (p) { return x(p.v) + ',' + y(p.t); }).join(' '), class: 'sv-path-line' });
      pts.forEach(function (p, i) { if (i === 0 || i === pts.length - 1 || pts[i - 1].v !== p.v) add(g, 'circle', { cx: x(p.v), cy: y(p.t), r: 3.2, class: 'sv-path-dot' }); });
      return g;
    };
    d.robot = function (v, t) {
      return add(layers.robot, 'circle', { cx: x(v), cy: y(t), r: Math.min(8, colW * 0.2), class: 'sv-robot' });
    };
    d.state = function (v, j, t, o) {
      o = o || {};
      var I = tl[v].safe[j], g = add(layers.state, 'g', { class: 'sv-state' });
      if (!I) return g;
      var yb = band(I.a, I.b);
      add(g, 'rect', { x: x(v) - bw / 2 - 2, y: yb[0] - 2, width: bw + 4, height: yb[1] - yb[0] + 4, rx: 4, class: 'sv-state-box' });
      if (t !== undefined && t !== null && t <= tMax) {
        add(g, 'circle', { cx: x(v), cy: y(t), r: 5, class: 'sv-state-dot' });
        if (o.label !== false) {
          add(g, 'text', { x: x(v), y: y(t) + 17, 'text-anchor': 'middle', class: 'sv-state-t halo' },
              subText('t', null, '(s) = ' + t));
        }
      }
      return g;
    };
    d.window = function (u, tlo, thi, o) {
      o = o || {};
      var g = add(layers.window, 'g', { class: 'sv-window' });
      if (tlo > tMax) return g;
      var xb = x(u) - bw / 2 - 1, y0 = y(tlo), y1 = thi > tMax ? T - 2 : y(thi);
      add(g, 'line', { x1: xb, x2: xb, y1: y0, y2: y1, class: 'sv-window-bar' });
      add(g, 'line', { x1: xb, x2: xb + 7, y1: y0, y2: y0, class: 'sv-window-cap' });
      if (thi <= tMax) add(g, 'line', { x1: xb, x2: xb + 7, y1: y1, y2: y1, class: 'sv-window-cap' });
      if (o.labels) {
        add(g, 'text', { x: xb + 3, y: y0 + 13, class: 'sv-window-t halo' }, subText('t', 'lo'));
        if (thi <= tMax) add(g, 'text', { x: xb + 3, y: y1 - 5, class: 'sv-window-t halo' }, subText('t', 'hi'));
      }
      return g;
    };
    d.successor = function (u, t, ok, text, o) {
      o = o || {};
      if (o.from && t <= tMax) {
        var dep = t - (o.from.d || 1), mg = add(layers.moves, 'g', { class: ok ? 'sv-move ok' : 'sv-move no' });
        add(mg, 'polyline', { points: x(o.from.v) + ',' + y(o.from.t) + ' ' + x(o.from.v) + ',' + y(dep) + ' ' + x(u) + ',' + y(t) });
      }
      var g = add(layers.marks, 'g', { class: ok ? 'sv-ok' : 'sv-no' });
      if (t > tMax) return g;
      var cx = x(u), cy = y(t), r = Math.min(7, rowH * 0.42);
      if (ok) {
        add(g, 'circle', { cx: cx, cy: cy, r: r, class: 'sv-ok-dot' });
        add(g, 'path', { d: 'M' + (cx - r * 0.5) + ',' + cy + 'l' + r * 0.35 + ',' + r * 0.4 + 'l' + r * 0.6 + ',-' + r * 0.8, class: 'sv-ok-tick' });
      } else {
        add(g, 'path', { d: 'M' + (cx - r) + ',' + (cy - r) + 'l' + 2 * r + ',' + 2 * r + 'm0,-' + 2 * r + 'l-' + 2 * r + ',' + 2 * r, class: 'sv-no-x' });
      }
      if (text) add(g, 'text', { x: cx + r + 3, y: cy + 4, class: 'sv-mark-t halo' }, [text]);
      return g;
    };
    // Everything one expansion shows: the state, a reach window per target column, and a mark per item.
    d.expansion = function (res, o) {
      o = o || {};
      d.state(res.s.v, res.s.j, res.t, { label: o.labels !== false });
      var seen = {};
      res.items.forEach(function (it) {
        if (!d.has(it.u)) return;
        if (!seen[it.u]) { seen[it.u] = true; d.window(it.u, it.tlo, it.thi, { labels: !!o.windowLabels }); }
        if (it.status === 'ok') d.successor(it.u, it.tPrime, true, o.labels === false ? '' : "t′ = " + it.tPrime, { from: { v: res.s.v, t: res.t, d: it.d } });
        else if (it.status === 'blocked') {
          var c = it.conflicts[0];
          d.successor(it.u, c.t, false, o.labels === false ? '' : c.conflicts.every(function (x) { return x.kind === 'swap'; }) ? 'swap' : 'collision',
                      { from: { v: res.s.v, t: res.t, d: it.d } });
        } else {
          d.successor(it.u, it.side === 'after' ? it.J.a : it.J.b, false, o.labels === false ? '' : 'window');
        }
      });
    };
    d.now = function (t) {
      var g = add(layers.now, 'g', { class: 'sv-now' });
      if (t < tMin || t > tMax) return g;
      add(g, 'line', { x1: L - 2, x2: L + PW, y1: y(t), y2: y(t) });
      return g;
    };
    d.lattice = function (mode) {
      clear(layers.lattice);
      if (!mode) return;
      cols.forEach(function (v) {
        if (mode === 'time') {
          for (var t = tMin; t <= tMax; t++) {
            if (E.safeIndexAt(tl[v], t) >= 0) add(layers.lattice, 'circle', { cx: x(v), cy: y(t), r: Math.min(3, rowH * 0.18), class: 'sv-node' });
          }
        } else {
          tl[v].safe.forEach(function (I) {
            if (I.b < tMin || I.a > tMax) return;
            var yb = band(I.a, I.b), cy = (yb[0] + yb[1]) / 2, r = Math.min(9, colW * 0.24, (yb[1] - yb[0]) / 2);
            add(layers.lattice, 'circle', { cx: x(v), cy: cy, r: r, class: 'sv-node big' });
          });
        }
      });
    };
    return d;
  };

  // ================================================================== grid view
  V.gridView = function (W, opts) {
    opts = opts || {};
    var G = W.grid, c = opts.cell || 44, pad = 6, WV = G.cols * c + 2 * pad, HV = G.rows * c + 2 * pad;
    var svg = svgRoot(WV, HV, opts.ariaLabel || 'The grid of ' + (W.name || 'the world') + ' with its walls, obstacles, robot and goal', 1.6);
    function cx(v) { return pad + (W.configs[v].x + 0.5) * c; }
    function cy(v) { return pad + (W.configs[v].y + 0.5) * c; }
    var base = add(svg, 'g', {}), layers = {}, cells = {};
    ['hl', 'badges', 'path', 'obstacles', 'robot', 'top'].forEach(function (n) { layers[n] = add(svg, 'g', { class: 'gv-l-' + n }); });
    for (var yy = 0; yy < G.rows; yy++) {
      for (var xx = 0; xx < G.cols; xx++) {
        var v = G.at[yy][xx];
        var r = add(base, 'rect', { x: pad + xx * c, y: pad + yy * c, width: c, height: c, class: v < 0 ? 'sv-wall' : 'gv-cell' });
        if (v >= 0) {
          cells[v] = r;
          if (opts.onClick) {
            r.classList.add('gv-click');
            r.addEventListener('click', (function (v) { return function () { opts.onClick({ v: v, x: W.configs[v].x, y: W.configs[v].y }); }; })(v));
          }
          if (opts.labels) add(base, 'text', { x: pad + xx * c + 3, y: pad + yy * c + c - 4, class: 'gv-label' }, [W.configs[v].label]);
        }
      }
    }
    // A cell's corners: its label bottom left, the start's "S" bottom right, a badge top right, a wait top centre.
    // The goal is a double ring.
    // the goal's rings stay on top, so an obstacle or the robot on the goal does not hide it
    var gx = cx(W.goal), gy = cy(W.goal);
    add(layers.top, 'circle', { cx: gx, cy: gy, r: c * 0.4, class: 'sv-goal' });
    add(layers.top, 'circle', { cx: gx, cy: gy, r: c * 0.46, class: 'sv-goal' });
    add(base, 'text', { x: gx, y: gy + 4.5, 'text-anchor': 'middle', class: 'gv-goal-t' }, ['G']);
    add(base, 'text', { x: cx(W.start) + c / 2 - 3, y: cy(W.start) + c / 2 - 4, 'text-anchor': 'end', class: 'gv-start-t' }, ['S']);
    add(base, 'rect', { x: pad, y: pad, width: G.cols * c, height: G.rows * c, class: 'gv-frame' });

    var g = { svg: svg, cx: cx, cy: cy, cell: c, points: null, t: W.t0, fixed: null };
    g.robotAt = function (v) { g.fixed = v === undefined ? null : v; g.setTime(g.t); };
    g.layer = function (n) { return layers[n]; };
    function lerp(a, b, f) { return a + (b - a) * f; }
    // where a timed path is at time t: a configuration, or between two during a move
    function along(points, t) {
      if (t <= points[0].t) return [cx(points[0].v), cy(points[0].v)];
      for (var i = 1; i < points.length; i++) {
        var p = points[i - 1], q = points[i];
        if (t <= q.t) {
          if (p.v === q.v) return [cx(p.v), cy(p.v)];
          var f = K.clamp((t - p.t) / (q.t - p.t), 0, 1);
          return [lerp(cx(p.v), cx(q.v), f), lerp(cy(p.v), cy(q.v), f)];
        }
      }
      var l = points[points.length - 1];
      return [cx(l.v), cy(l.v)];
    }
    g.setTime = function (t) {
      g.t = t;
      clear(layers.obstacles); clear(layers.robot);
      var t0 = Math.floor(t), f = t - t0;
      W.obstacles.forEach(function (o) {
        var p = E.obstacleAt(o, t0), q = E.obstacleAt(o, t0 + 1);
        if (p === null && (q === null || f === 0)) return;
        var px, py, op = 1;
        if (p === null) { px = cx(q); py = cy(q); op = f; }
        else if (q === null) { px = cx(p); py = cy(p); op = 1 - f; }
        else { px = lerp(cx(p), cx(q), f); py = lerp(cy(p), cy(q), f); }
        var gg = add(layers.obstacles, 'g', { class: 'gv-obs ' + obsClass(o.k), opacity: op });
        var s = c * 0.66;
        add(gg, 'rect', { x: px - s / 2, y: py - s / 2, width: s, height: s, rx: 5, class: 'gv-obs-body' });
        add(gg, 'text', { x: px, y: py + 4.5, 'text-anchor': 'middle', class: 'gv-obs-t' }, [String(o.k)]);
        // its direction: toward where it is one timestep later
        var nx = q !== null ? q : null, n2 = E.obstacleAt(o, t0 + 2);
        var tgt = f > 0 ? n2 : nx, from = f > 0 ? q : p;
        if (tgt !== null && from !== null && tgt !== from) {
          var dx = cx(tgt) - cx(from), dy = cy(tgt) - cy(from), len = Math.hypot(dx, dy);
          add(gg, 'line', { x1: px + dx / len * s * 0.52, y1: py + dy / len * s * 0.52, x2: px + dx / len * c * 0.62, y2: py + dy / len * c * 0.62,
                            class: 'gv-obs-dir', 'marker-end': 'url(#ah-ink)' });
        }
      });
      var rp = g.fixed !== null ? [cx(g.fixed), cy(g.fixed)] : g.points ? along(g.points, t) : [cx(W.start), cy(W.start)];
      add(layers.robot, 'circle', { cx: rp[0], cy: rp[1], r: c * 0.27, class: 'sv-robot' });
      add(layers.robot, 'text', { x: rp[0], y: rp[1] + 4.5, 'text-anchor': 'middle', class: 'gv-robot-t' }, ['R']);
    };
    g.setPath = function (points) {
      g.points = points && points.length ? points : null;
      clear(layers.path);
      if (g.points) {
        add(layers.path, 'polyline', { points: g.points.map(function (p) { return cx(p.v) + ',' + cy(p.v); }).join(' '), class: 'gv-path' });
        // a wait is drawn as a ring with its length, where it happens
        E.stepsOf(g.points).forEach(function (s) {
          if (s.kind !== 'wait') return;
          add(layers.path, 'circle', { cx: cx(s.v), cy: cy(s.v), r: c * 0.4, class: 'gv-wait' });
          add(layers.path, 'text', { x: cx(s.v), y: cy(s.v) - c * 0.5 + 11, 'text-anchor': 'middle', class: 'gv-wait-t halo' }, subText('w', null, ' = ' + (s.t1 - s.t0)));
        });
      }
      g.setTime(g.t);
    };
    g.badges = function (map) {
      clear(layers.badges);
      if (!map) return;
      Object.keys(map).forEach(function (v) {
        v = +v;
        var bx = cx(v) + c / 2 - 3, by = cy(v) - c / 2 + 3;
        add(layers.badges, 'rect', { x: bx - 13, y: by, width: 13, height: 13, rx: 3, class: 'gv-badge' });
        add(layers.badges, 'text', { x: bx - 6.5, y: by + 10, 'text-anchor': 'middle', class: 'gv-badge-t' }, [String(map[v])]);
      });
    };
    g.highlight = function (v, kind) {
      add(layers.hl, 'rect', { x: cx(v) - c / 2 + 1.5, y: cy(v) - c / 2 + 1.5, width: c - 3, height: c - 3, rx: 3, class: 'gv-hl ' + kind });
    };
    g.clearHighlights = function () { clear(layers.hl); };
    g.setTime(W.t0);
    return g;
  };

  // ================================================================== timeline strip (the paper's Fig. 3)
  V.timelineStrip = function (W, v, opts) {
    opts = opts || {};
    var tMax = opts.tMax || 20, tl = E.timeline(W, v), lab = opts.label === undefined ? W.configs[v].label : opts.label;
    var Lw = lab ? 40 : 10, Rw = 24, px = K.clamp(380 / (tMax + 1), 12, 32), WV = Lw + (tMax + 1) * px + Rw, HV = 74, y0 = 26, bh = 24;
    var svg = svgRoot(WV, HV, opts.ariaLabel || 'The timeline of ' + W.configs[v].label + ': its safe and collision intervals', 1.5);
    function x(t) { return Lw + Math.min(t, tMax + 1) * px; }
    if (lab) add(svg, 'text', { x: Lw - 8, y: y0 + bh / 2 + 4.5, 'text-anchor': 'end', class: 'sv-col' }, [lab]);
    var bounds = {};
    tl.safe.forEach(function (I) {
      if (I.a > tMax) return;
      var x0 = x(I.a), x1 = x(I.b + 1), open = I.b > tMax;
      add(svg, 'rect', { x: x0, y: y0, width: x1 - x0, height: bh, class: 'sv-safe-fill' });
      add(svg, 'path', { class: 'sv-safe-line', d: open ? 'M' + x1 + ',' + y0 + 'H' + x0 + 'V' + (y0 + bh) + 'H' + x1 : 'M' + x0 + ',' + y0 + 'H' + x1 + 'V' + (y0 + bh) + 'H' + x0 + 'Z' });
      if (x1 - x0 >= 22) add(svg, 'text', { x: (x0 + x1) / 2, y: y0 - 7, 'text-anchor': 'middle', class: 'sv-ilab' }, subText('I', String(I.j)));
      if (open) add(svg, 'text', { x: x1 + 4, y: y0 + bh / 2 + 5, class: 'sv-inf' }, ['∞']);
      bounds[I.a] = true;
      if (I.b <= tMax) bounds[I.b] = true;
    });
    tl.parts.forEach(function (p) {
      if (p.a > tMax) return;
      var x0 = x(p.a), x1 = x(p.b + 1);
      add(svg, 'rect', { x: x0, y: y0, width: x1 - x0, height: bh, rx: 2, class: 'sv-coll ' + obsClass(p.k) });
      if (x1 - x0 >= 12) add(svg, 'text', { x: (x0 + x1) / 2, y: y0 + bh / 2 + 4.5, 'text-anchor': 'middle', class: 'sv-collnum' }, [String(p.k)]);
    });
    // each timestep is a cell of the bar; a bound is written under the cell it names
    Object.keys(bounds).forEach(function (t) {
      t = +t;
      add(svg, 'text', { x: x(t) + px / 2, y: y0 + bh + 15, 'text-anchor': 'middle', class: 'sv-tick' }, [String(t)]);
    });
    for (var t = 0; t <= tMax; t++) add(svg, 'line', { x1: x(t), x2: x(t), y1: y0 + bh, y2: y0 + bh + 3, class: 'sv-axisline' });
    var mk = add(svg, 'g', { class: 'sv-over' });
    return {
      svg: svg, x: x,
      mark: function (t) {
        clear(mk);
        if (t > tMax) return;
        add(mk, 'path', { d: 'M' + (x(t) + px / 2) + ',' + (y0 - 1) + 'l-5,-8h10z', class: 'sv-mark-arrow' });
        add(mk, 'rect', { x: x(t) + 1, y: y0 + 1, width: px - 2, height: bh - 2, class: 'sv-mark-cell' });
      },
      clearMark: function () { clear(mk); }
    };
  };

  // ================================================================== step controls
  V.stepper = function (fig, o) {
    var st = { i: o.start || 0, n: o.count, timer: null, ms: o.interval || 900 };
    function btn(label, title, fn) { return H('button', { type: 'button', class: 'btn step-btn', title: title, 'aria-label': title, onclick: fn }, label); }
    var first = btn('«', 'First step', function () { stop(); go(0); });
    var back = btn('‹ Back', 'Previous step', function () { stop(); go(st.i - 1); });
    var play = btn('Play', 'Play or pause', function () { if (st.timer) stop(); else start(); });
    var next = btn('Next ›', 'Next step', function () { stop(); go(st.i + 1); });
    var last = btn('»', 'Last step', function () { stop(); go(st.n - 1); });
    var pos = H('output', { class: 'step-pos' });
    var sid = 'spd' + Math.random().toString(36).slice(2, 8);
    var speed = H('select', { id: sid, class: 'step-speed' }, [['0.5', 'slow'], ['1', 'normal'], ['2', 'fast'], ['4', 'faster']].map(function (s) {
      var op = H('option', { value: s[0] }, s[1]); if (s[0] === '1') op.selected = true; return op;
    }));
    speed.addEventListener('change', function () { if (st.timer) { stop(); start(); } });
    var capT = H('strong', {}), capP = H('p', {});
    var el = H('div', { class: 'stepper sv-stepper' }, [
      H('div', { class: 'row' }, [first, back, play, next, last, pos,
        H('span', { class: 'step-speed-wrap' }, [H('label', { for: sid }, 'Speed'), speed]),
        H('span', { class: 'key-hint' }, 'or the ← and → keys')]),
      H('div', { class: 'step-cap', 'aria-live': 'polite' }, [capT, capP])
    ]);
    function go(i) {
      st.i = K.clamp(i, 0, Math.max(0, st.n - 1));
      var cap = o.render(st.i) || {};
      capT.innerHTML = cap.title || '';
      capP.innerHTML = cap.html || '';
      pos.textContent = 'Step ' + (st.i + 1) + ' of ' + st.n;
      first.disabled = back.disabled = st.i === 0;
      next.disabled = last.disabled = st.i >= st.n - 1;
    }
    function start() {
      if (st.i >= st.n - 1) go(0);
      play.textContent = 'Pause';
      st.timer = setInterval(function () {
        if (st.i >= st.n - 1) { stop(); return; }
        go(st.i + 1);
      }, st.ms / parseFloat(speed.value));
    }
    function stop() { if (st.timer) clearInterval(st.timer); st.timer = null; play.textContent = 'Play'; }
    var over = false;
    fig.addEventListener('pointerenter', function () { over = true; });
    fig.addEventListener('pointerleave', function () { over = false; });
    document.addEventListener('keydown', function (ev) {
      var k = ev.key;
      if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].indexOf(k) < 0 || ev.ctrlKey || ev.metaKey || ev.altKey || ev.shiftKey) return;
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(ev.target.tagName)) return;
      var full = document.querySelector('figure.fs');
      if (full ? full !== fig : !(over || fig.contains(document.activeElement))) return;
      ev.preventDefault();
      stop();
      go(k === 'ArrowRight' ? st.i + 1 : k === 'ArrowLeft' ? st.i - 1 : k === 'Home' ? 0 : st.n - 1);
    }, true);
    go(st.i);
    return {
      el: el, go: function (i) { stop(); go(i); }, index: function () { return st.i; }, stop: stop,
      setCount: function (n) { st.n = n; go(Math.min(st.i, n - 1)); }
    };
  };

  // ================================================================== pseudo-code
  V.PSEUDO = {
    // The paper's Fig. 4, A* with safe intervals, in our notation and with its line numbers.
    sipp: [
      'g(s_start) = 0;  OPEN = ∅',
      'insert s_start into OPEN with f(s_start) = h(s_start)',
      'while s_goal has not been expanded:',
      '  remove the state s with the smallest f from OPEN',
      '  successors = getSuccessors(s)',
      '  for each s′ in successors:',
      '    if s′ was never reached before:',
      '      f(s′) = g(s′) = ∞',
      '    if g(s′) > g(s) + c(s, s′):',
      '      g(s′) = g(s) + c(s, s′)',
      '      t(s′) = t′                  (updateTime)',
      '      f(s′) = g(s′) + h(s′)',
      '      insert s′ into OPEN with f(s′)'
    ],
    // The paper's Fig. 5, getSuccessors, in our notation and with its line numbers.
    getSuccessors: [
      'getSuccessors(s):            s = (v, [a, b]), entered at t(s)',
      '  successors = ∅',
      '  for each motion e = (v, u):',
      '    u = where e leads',
      '    d = d(v, u)',
      '    t_lo = t(s) + d             leave at once',
      '    t_hi = b + d                leave at the last moment',
      '    for each safe interval [a′, b′] of u:',
      '      if a′ > t_hi or b′ < t_lo:',
      '        continue                out of reach',
      '      t′ = earliest arrival in [a′, b′] with no collision',
      '      if there is no such t′:',
      '        continue                every arrival collides',
      '      s′ = (u, [a′, b′]) with t(s′) = t′',
      '      insert s′ into successors',
      '  return successors'
    ]
  };
  V.algo = function (lines, o) {
    o = o || {};
    var spans = lines.map(function (txt, i) {
      return H('span', { class: 'ln' }, [H('span', { class: 'no' }, String(i + 1)), txt]);
    });
    var pre = H('pre', { class: 'algo' + (o.compact ? ' compact' : '') }, spans);
    if (o.title) pre.insertBefore(H('span', { class: 'algo-title' }, o.title), pre.firstChild);
    return {
      el: pre,
      light: function (nums) {
        spans.forEach(function (s, i) { s.classList.toggle('on', (nums || []).indexOf(i + 1) >= 0); });
      }
    };
  };

  // ================================================================== legend
  var SWATCH = {
    safe: function (g) { add(g, 'rect', { x: 1, y: 2, width: 20, height: 12, class: 'sv-safe-fill' }); add(g, 'rect', { x: 1, y: 2, width: 20, height: 12, class: 'sv-safe-line' }); },
    path: function (g) { add(g, 'polyline', { points: '2,13 8,13 8,8 20,3', class: 'sv-path-line' }); },
    robot: function (g) { add(g, 'circle', { cx: 11, cy: 8, r: 6, class: 'sv-robot' }); },
    goal: function (g) { add(g, 'circle', { cx: 11, cy: 8, r: 6.5, class: 'sv-goal' }); add(g, 'circle', { cx: 11, cy: 8, r: 4, class: 'sv-goal' }); },
    state: function (g) { add(g, 'rect', { x: 2, y: 2, width: 18, height: 12, rx: 3, class: 'sv-state-box' }); add(g, 'circle', { cx: 11, cy: 11, r: 3, class: 'sv-state-dot' }); },
    window: function (g) { add(g, 'line', { x1: 6, x2: 6, y1: 1, y2: 15, class: 'sv-window-bar' }); add(g, 'line', { x1: 6, x2: 13, y1: 1, y2: 1, class: 'sv-window-cap' }); add(g, 'line', { x1: 6, x2: 13, y1: 15, y2: 15, class: 'sv-window-cap' }); },
    ok: function (g) { add(g, 'circle', { cx: 11, cy: 8, r: 6, class: 'sv-ok-dot' }); add(g, 'path', { d: 'M8,8l2,2.4l3.6,-4.8', class: 'sv-ok-tick' }); },
    no: function (g) { add(g, 'path', { d: 'M5,2l12,12m0,-12l-12,12', class: 'sv-no-x' }); },
    now: function (g) { add(g, 'line', { x1: 1, x2: 21, y1: 8, y2: 8, class: 'sv-now-line' }); },
    wall: function (g) { add(g, 'rect', { x: 3, y: 0, width: 16, height: 16, class: 'sv-wall' }); },
    seen: function (g) { add(g, 'rect', { x: 3, y: 0, width: 16, height: 16, class: 'gv-cell' }); add(g, 'rect', { x: 4.5, y: 1.5, width: 13, height: 13, rx: 2, class: 'gv-hl seen' }); },
    expand: function (g) { add(g, 'rect', { x: 3, y: 0, width: 16, height: 16, class: 'gv-cell' }); add(g, 'rect', { x: 4.5, y: 1.5, width: 13, height: 13, rx: 2, class: 'gv-hl expand' }); },
    okcell: function (g) { add(g, 'rect', { x: 3, y: 0, width: 16, height: 16, class: 'gv-cell' }); add(g, 'rect', { x: 4.5, y: 1.5, width: 13, height: 13, rx: 2, class: 'gv-hl ok' }); },
    nocell: function (g) { add(g, 'rect', { x: 3, y: 0, width: 16, height: 16, class: 'gv-cell' }); add(g, 'rect', { x: 4.5, y: 1.5, width: 13, height: 13, rx: 2, class: 'gv-hl no' }); }
  };
  V.legend = function (items) {
    return H('div', { class: 'legend sv-legend' }, items.map(function (it) {
      var sw = S('svg', { viewBox: '0 0 22 16', width: 22, height: 16, class: 'sv-sw', 'aria-hidden': 'true' });
      var m = /^obs(\d)$/.exec(it[0]);
      if (m) add(sw, 'rect', { x: 1, y: 2, width: 20, height: 12, rx: 2, class: 'sv-coll ' + obsClass(+m[1]) });
      else if (SWATCH[it[0]]) SWATCH[it[0]](sw);
      var span = H('span', {}, [sw]);
      span.appendChild(H('span', { html: it[1] }));
      return span;
    }));
  };

  V.obsClass = obsClass;
  V.stateName = stateName;
})(window.SIPP);
