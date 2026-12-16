// Figure "successors" (content/07-expansion.md): one expansion of one state, the paper's Fig. 5 made visible.
// The reader picks a state s = (v, I) on a space-time diagram and moves its arrival time t(s); the figure runs
// engine.getSuccessors() and shows the reach window on each neighbouring column, every safe interval of every
// neighbour accepted (with t' and the wait) or rejected (with the reason), the lines of the pseudo-code that decide
// the candidate picked in the table, and the table of candidates with the numbers of the boxed equation.
(function (K) {
  'use strict';
  var S = K.S, H = K.H, E = K.engine, V = K.views, WS = K.worlds, INF = Infinity;

  function ft(t) { return E.fmtTime(t); }
  function sub(b, s) { return K.sy(b, s); }
  var TLO = sub('t', 'lo'), THI = sub('t', 'hi'), TP = '<i>t</i>′';

  // The two worlds of the figure. In the paper's world only B is expanded, as in the paper's Fig. 7; its two
  // neighbours A and C are the other columns.
  function setup(name) {
    var W = WS[name], c = {};
    if (name === 'paper-fig6') {
      var A = E.findConfig(W, 'A'), B = E.findConfig(W, 'B'), C = E.findConfig(W, 'C');
      c = { W: W, cols: [A, B, C], t: [0, 10], pickable: [B], start: { v: B, j: 0, t: 0 },
            names: { 1: 'obstacle 1 (across C)', 2: 'obstacle 2 (up the column)' } };
    } else {
      c = { W: W, cols: W.configs.map(function (x) { return x.v; }), t: [0, 22], pickable: null,
            start: { v: E.findConfig(W, '4'), j: 0, t: 4 }, names: { 1: 'walker (1)', 2: 'crosser at 7 (2)', 3: 'crosser at 4 (3)' } };
    }
    c.name = name;
    c.tl = E.timelines(W);
    return c;
  }
  function cellName(W, v) { return (W.name === 'corridor' ? 'cell ' : '') + W.configs[v].label; }
  function stateText(W, v, j) {
    return (W.name === 'paper-fig6' ? 'S<sub>' + W.configs[v].label + j + '</sub> = ' : '') + V.stateName(W, v, j);
  }

  // What happened to one candidate (one safe interval J of one neighbour u), in numbers and in words.
  function explain(c, res, it) {
    var W = c.W, J = it.J, x = { verdict: '', lines: [] };
    x.overlap = J.a + ' ≤ ' + ft(it.thi) + (J.a <= it.thi ? '' : ' fails') + ', ' + ft(J.b) + ' ≥ ' + it.tlo + (J.b >= it.tlo ? '' : ' fails');
    var where = cellName(W, it.u) + ' during ' + E.fmtInterval(J);
    if (it.status === 'window') {
      x.lines = [6, 7, 9, 10];
      x.verdict = it.side === 'after'
        ? where + ' begins at ' + sub('a', '') + '′ = ' + J.a + ', after the latest arrival ' + THI + ' = ' + ft(res.I.b) + ' + ' + it.d + ' = ' + ft(it.thi) +
          '. To get there the robot would have to stay at ' + cellName(W, res.s.v) + ' after ' + sub('b', '') + ' = ' + ft(res.I.b) + ', where it is no longer safe. Out of reach (lines 9 and 10).'
        : where + ' ends at ' + sub('b', '') + '′ = ' + ft(J.b) + ', before the earliest arrival ' + TLO + ' = ' + res.t + ' + ' + it.d + ' = ' + it.tlo +
          '. Even leaving at once arrives too late. Out of reach (lines 9 and 10).';
      return x;
    }
    var first = Math.max(it.tlo, J.a);
    x.first = first;
    if (it.status === 'ok') {
      x.lines = [6, 7, 9, 11, 14, 15];
      var pushed = it.tPrime > first;
      x.verdict = where + ' overlaps the window [' + it.tlo + ', ' + ft(it.thi) + ']. The earliest arrival is ' + TP + ' = max(' + it.tlo + ', ' + J.a + ') = ' + first +
        (pushed ? ', which collides, so the next free arrival is ' + TP + ' = ' + it.tPrime : '') +
        (it.w ? ': wait ' + sub('w', '') + ' = ' + it.w + ' at ' + cellName(W, res.s.v) + ' until ' + (it.tPrime - it.d) + ', then move.' : ': move at once, no wait.') +
        ' Cost ' + sub('c', '') + ' = ' + it.w + ' + ' + it.d + ' = ' + it.cost + '. A successor (lines 11, 14 and 15).';
      return x;
    }
    x.lines = [6, 7, 9, 11, 12, 13];
    var c0 = it.conflicts[0], hit = c0.conflicts.map(function (q) {
      return q.kind === 'swap' ? 'meets ' + c.names[q.k] + ' coming the other way (a swap)' : 'meets ' + c.names[q.k] + ' at ' + cellName(W, q.at) + ' at ' + q.t;
    }).join(' and ');
    var last = Math.min(it.thi, J.b);
    x.verdict = where + ' overlaps the window, and the earliest arrival is ' + TP + ' = max(' + it.tlo + ', ' + J.a + ') = ' + first +
      ': leave ' + cellName(W, res.s.v) + ' at ' + (first - it.d) + '. That move ' + hit + '.' +
      (it.conflicts.length > 1 ? ' The later arrivals ' + it.conflicts.slice(1).map(function (q) { return q.t; }).join(', ') + ' collide too.' : '') +
      (last === it.conflicts[it.conflicts.length - 1].t ? ' ' + (it.conflicts.length > 1 ? 'They were' : 'It was') + ' the last arrival the window allows, so there is no successor in this interval (lines 11 to 13).'
                                                        : ' No arrival is free, so there is no successor (lines 11 to 13).');
    return x;
  }

  // ------------------------------------------------------------------ the drawing of one expansion
  // Like views.spaceTime().expansion(), with two changes the figures of sections 07 and 08 need: a mark's label
  // goes to the side away from the state's column (under the mark at the edge of the drawing), so that labels stay
  // inside the drawing and off the state; and the reach windows carry no labels, which would collide with the
  // marks at t_lo and t_hi (the tables give the numbers). o.short writes "window" for both sides of a missed window;
  // o.inside puts every label above or below its mark, in its own column (for diagrams of a few wide columns).
  // o.pick: index (among the drawn items) of a candidate to outline. Returns the drawn items.
  function tsp(base, s, rest) {
    var out = [S('tspan', { 'font-style': 'italic' }, [base])];
    if (s) out.push(S('tspan', { 'baseline-shift': 'sub', 'font-size': '75%' }, [s]));
    if (rest) out.push(S('tspan', {}, [rest]));
    return out;
  }
  function drawExpansion(d, res, o) {
    o = o || {};
    var items = res.items.filter(function (it) { return d.has(it.u); });
    var r = Math.min(7, d.rowH * 0.42);
    var cv = d.columns.indexOf(res.s.v), nC = d.columns.length;
    d.state(res.s.v, res.s.j, res.t, { label: o.labels !== false });
    function text(layer, x, y, anchor, parts) {
      var t = S('text', { x: x, y: y, 'text-anchor': anchor, class: 'halo ' + (layer === 'window' ? 'sv-window-t' : 'sv-mark-t') });
      parts.forEach(function (p) { t.appendChild(typeof p === 'string' ? document.createTextNode(p) : p); });
      d.layer(layer === 'window' ? 'window' : 'marks').lastChild.appendChild(t);
    }
    function move(it, t, ok) {
      if (t > d.tMax) return;
      var g = S('g', { class: ok ? 'sv-move ok' : 'sv-move no' }), dep = t - it.d;
      g.appendChild(S('polyline', { points: d.x(res.s.v) + ',' + d.y(res.t) + ' ' + d.x(res.s.v) + ',' + d.y(dep) + ' ' + d.x(it.u) + ',' + d.y(t) }));
      d.layer('moves').appendChild(g);
    }
    function free(u, t) { return t >= d.tMin && t <= d.tMax && E.safeIndexAt(d.tl[u], t) >= 0; }
    function mark(it, ok, t, label, sel) {
      if (t > d.tMax) return;
      var cx = d.x(it.u), cy = d.y(t), ci = d.columns.indexOf(it.u);
      // The label goes to the side away from the state's column. The last column has room on its right (widen()
      // made it). The first column has none on its left, so there the label goes above or below the mark, into a
      // safe part of the column, and only to the right if neither is free.
      var side = ci < cv && ci > 0 ? 'left' : 'right';
      // a label over an obstacle's block would cover its number: then try above or below the mark too (but not
      // under a mark next to the state's dot, where the label t(s) = ... is)
      var nb = side === 'left' ? ci - 1 : ci + 1, blocked = nb >= 0 && nb < nC && !free(d.columns[nb], t);
      if (o.inside || (ci === 0 && ci < cv) || blocked) {
        side = free(it.u, t + 1) ? 'above' : free(it.u, t - 1) && !(Math.abs(ci - cv) === 1 && (t === res.t || t - 1 === res.t)) ? 'below' : side;
      }
      var g = S('g', { class: ok ? 'sv-ok' : 'sv-no' });
      d.layer('marks').appendChild(g);
      if (sel) g.appendChild(S('circle', { cx: cx, cy: cy, r: r + 4, class: 'sc-ring' }));
      if (ok) {
        g.appendChild(S('circle', { cx: cx, cy: cy, r: r, class: 'sv-ok-dot' }));
        g.appendChild(S('path', { d: 'M' + (cx - r * 0.5) + ',' + cy + 'l' + r * 0.35 + ',' + r * 0.4 + 'l' + r * 0.6 + ',-' + r * 0.8, class: 'sv-ok-tick' }));
      } else {
        g.appendChild(S('path', { d: 'M' + (cx - r) + ',' + (cy - r) + 'l' + 2 * r + ',' + 2 * r + 'm0,-' + 2 * r + 'l-' + 2 * r + ',' + 2 * r, class: 'sv-no-x' }));
      }
      if (o.labels !== false && label) {
        if (side === 'below') text('marks', cx, cy + r + 13, 'middle', label);
        else if (side === 'above') text('marks', cx, cy - r - 5, 'middle', label);
        else text('marks', side === 'left' ? cx - r - 4 : cx + r + 4, cy + 4, side === 'left' ? 'end' : 'start', label);
      }
    }
    var seen = {};
    items.forEach(function (it, i) {
      if (!seen[it.u]) {
        seen[it.u] = true;
        d.window(it.u, it.tlo, it.thi, { labels: false });
      }
      var sel = i === o.pick;
      if (sel) {
        var J = it.J;
        if (J.a <= d.tMax) {
          var y0 = d.y(Math.min(J.b, d.tMax)) - d.rowH / 2, y1 = d.y(Math.max(J.a, d.tMin)) + d.rowH / 2;
          d.layer('state').appendChild(S('rect', { x: d.x(it.u) - d.colW / 2 + 1, y: y0 - 1, width: d.colW - 2, height: y1 - y0 + 2, rx: 4, class: 'sc-pick' }));
        }
      }
      if (it.status === 'ok') {
        move(it, it.tPrime, true);
        mark(it, true, it.tPrime, tsp('t', null, '′ = ' + it.tPrime + (it.w ? ', ' : '')).concat(it.w ? tsp('w', null, ' = ' + it.w) : []), sel);
      } else if (it.status === 'blocked') {
        var c0 = it.conflicts[0];
        move(it, c0.t, false);
        mark(it, false, c0.t, [c0.conflicts.every(function (q) { return q.kind === 'swap'; }) ? 'swap' : 'collision'], sel);
      } else {
        mark(it, false, it.side === 'after' ? it.J.a : it.J.b, o.short ? ['window'] : it.side === 'after' ? ['after '].concat(tsp('t', 'hi')) : ['before '].concat(tsp('t', 'lo')), sel);
      }
    });
    return items;
  }
  // Room on the right of a space-time diagram for the labels of the last column.
  function widen(d, px) {
    var vb = d.vb0 = d.vb0 || d.svg.getAttribute('viewBox').split(' ').map(Number);
    d.svg.setAttribute('viewBox', vb[0] + ' ' + vb[1] + ' ' + (vb[2] + px) + ' ' + vb[3]);
    d.svg.style.setProperty('--svmax', Math.round((vb[2] + px) * 1.5) + 'px');
  }
  K.sectionC = { drawExpansion: drawExpansion, widen: widen };

  K.W['successors'] = function (fig) {
    var st = { world: 'corridor', v: 0, j: 0, t: 0, pick: 0 }, c, d, res;
    fig.appendChild(H('h4', {}, 'Expansion: the successors of one state'));
    fig.appendChild(H('p', { class: 'lede', html: 'Click a safe interval to expand it, drag the orange dot (or use the slider) to change ' +
      K.sy('t') + '(s), and pick a row of the table to see the rule for that candidate.' }));
    var holder = H('div', {});   // placeholder; the drawing is swapped in when the world changes
    fig.appendChild(holder);

    // controls
    var worldSel = K.select('World', [['corridor', 'the corridor'], ['paper-fig6', 'the paper\'s Fig. 6 (A, B, C)']], st.world, function (v) {
      setWorld(v); draw();
    });
    var stateWrap = H('div', {});
    var tOut = H('output', { class: 'sc-tval' });
    var tIn = H('input', { type: 'range', id: 'sc-t-' + Math.random().toString(36).slice(2, 7), min: 0, max: 1, step: 1, value: 0 });
    tIn.addEventListener('input', function () { st.t = +tIn.value; draw(); });
    function nudge(k) { setT(st.t + k); }
    var minus = H('button', { type: 'button', class: 'btn', 'aria-label': 'Arrive one timestep earlier', onclick: function () { nudge(-1); } }, '− 1');
    var plus = H('button', { type: 'button', class: 'btn', 'aria-label': 'Arrive one timestep later', onclick: function () { nudge(1); } }, '+ 1');
    var tCtl = H('div', { class: 'ctl sc-tctl' }, [H('label', { for: tIn.id, html: 'Arrival time ' + K.sy('t') + '(s)' }), tOut, tIn,
      H('div', { class: 'row' }, [minus, plus])]);
    fig.appendChild(H('div', { class: 'controls' }, [worldSel, stateWrap, tCtl]));
    var note = H('p', { class: 'note sc-note', 'aria-live': 'polite' });
    fig.appendChild(note);
    var verdict = H('div', { class: 'sc-verdict', 'aria-live': 'polite' });
    fig.appendChild(verdict);
    var tableWrap = H('div', { class: 'sc-tablewrap' });
    fig.appendChild(tableWrap);
    var code = V.algo(V.PSEUDO.getSuccessors, { title: 'getSuccessors (the paper\'s Fig. 5)', compact: true });
    fig.appendChild(code.el);
    var legendWrap = H('div', {});
    fig.appendChild(legendWrap);

    function setT(t) {
      var I = c.tl[st.v].safe[st.j], hi = Math.min(I.b, c.t[1]);
      st.t = K.clamp(t, I.a, hi);
      draw();
    }
    function pickState(v, j, t) {
      st.v = v; st.j = j;
      var I = c.tl[v].safe[j];
      st.t = K.clamp(t === undefined ? I.a : t, I.a, Math.min(I.b, c.t[1]));
      st.pick = -1;
    }

    function setWorld(name) {
      st.world = name;
      c = setup(name);
      pickState(c.start.v, c.start.j, c.start.t);
      // the drawing
      d = V.spaceTime(c.W, { columns: c.cols, t: c.t, intervalLabels: 'none',
        ariaLabel: 'Space-time diagram of the ' + (name === 'corridor' ? 'corridor' : 'paper\'s example') + ' with the state being expanded, the reach windows and the successors' });
      d.svg.classList.add('sc-svg');
      var svgOld = fig.querySelector('svg.sc-svg');
      if (svgOld) svgOld.parentNode.replaceChild(d.svg, svgOld); else holder.parentNode.replaceChild(d.svg, holder);
      addPointer();
      // the state list
      var opts = [];
      c.cols.forEach(function (v) {
        if (c.pickable && c.pickable.indexOf(v) < 0) return;
        c.tl[v].safe.forEach(function (I) {
          if (I.a > c.t[1]) return;
          opts.push([v + ':' + I.j, (name === 'paper-fig6' ? 'S_' + c.W.configs[v].label + I.j + ' = ' : '') + '(' + c.W.configs[v].label + ', I' + I.j + ') = ' + E.fmtInterval(I)]);
        });
      });
      stateWrap.innerHTML = '';
      stateWrap.appendChild(K.select('State ' + K.sy('s') + ' = (' + K.sy('v') + ', ' + K.sy('I') + ')', opts, st.v + ':' + st.j, function (val) {
        var p = val.split(':'); pickState(+p[0], +p[1]); draw();
      }));
      stateWrap.firstChild.classList.add('sc-statectl');
      var items = [['safe', 'safe interval'], ['state', 'state expanded, its ' + K.sy('t') + '(s)'], ['window', 'reach window ' + TLO + ' to ' + THI],
        ['ok', 'successor at ' + TP], ['no', 'rejected']];
      Object.keys(c.names).forEach(function (k) { items.push(['obs' + k, c.names[k]]); });
      legendWrap.innerHTML = '';
      legendWrap.appendChild(V.legend(items));
      note.innerHTML = name === 'paper-fig6'
        ? 'As in the paper, only B is expanded here; the columns A and C are its two neighbours.'
        : 'Every safe interval of every cell can be clicked.';
    }

    // Clicking picks a state; dragging in the expanded state's interval moves t(s). A transparent rectangle over
    // the plot takes the pointer; data-nopan keeps full screen from panning while the dot is dragged.
    function addPointer() {
      var cols = d.columns, L = d.x(cols[0]) - d.colW / 2, T = d.y(d.tMax) - d.rowH / 2;
      var hit = S('rect', { x: L, y: T, width: cols.length * d.colW, height: (d.tMax - d.tMin + 1) * d.rowH, class: 'sv-hit sc-hit', 'data-nopan': '' });
      d.svg.insertBefore(hit, d.layer('lattice'));
      var dragging = false;
      function at(ev) {
        var m = d.svg.getScreenCTM(), pt = d.svg.createSVGPoint();
        pt.x = ev.clientX; pt.y = ev.clientY;
        var p = pt.matrixTransform(m.inverse());
        var ci = Math.floor((p.x - L) / d.colW), t = d.tMax - Math.floor((p.y - T) / d.rowH);
        return { v: cols[K.clamp(ci, 0, cols.length - 1)], t: K.clamp(t, d.tMin, d.tMax) };
      }
      hit.addEventListener('pointerdown', function (ev) {
        if (ev.button !== 0) return;
        var p = at(ev), j = E.safeIndexAt(c.tl[p.v], p.t);
        if (p.v === st.v && j === st.j) {
          dragging = true;
          try { hit.setPointerCapture(ev.pointerId); } catch (e) { /* gone */ }
          setT(p.t);
        } else if (j < 0) {
          var part = c.tl[p.v].parts.filter(function (q) { return q.a <= p.t && p.t <= q.b; })[0];
          note.innerHTML = cellName(c.W, p.v) + ' at ' + K.sy('t') + ' = ' + p.t + ' is a collision interval (' + (part ? c.names[part.k] : 'an obstacle') +
            ' is there): no state, the robot is never there.';
        } else if (c.pickable && c.pickable.indexOf(p.v) < 0) {
          note.innerHTML = 'Only B is expanded in this world, as in the paper. The corridor lets you expand any state.';
        } else {
          pickState(p.v, j, p.t);
          stateWrap.querySelector('select').value = p.v + ':' + j;
          draw();
        }
        ev.preventDefault();
      });
      hit.addEventListener('pointermove', function (ev) { if (dragging) { var p = at(ev); setT(p.t); } });
      function up() { dragging = false; }
      hit.addEventListener('pointerup', up);
      hit.addEventListener('pointercancel', up);
    }

    function draw() {
      var W = c.W, I = c.tl[st.v].safe[st.j];
      res = E.getSuccessors(W, { v: st.v, j: st.j }, st.t, c.tl);
      var items = res.items.filter(function (it) { return d.has(it.u); });
      if (st.pick < 0 || st.pick >= items.length) {
        var b = items.findIndex(function (it) { return it.status === 'blocked'; });
        st.pick = b >= 0 ? b : 0;
      }
      // controls
      tIn.min = I.a; tIn.max = Math.min(I.b, c.t[1]); tIn.value = st.t;
      tIn.disabled = I.a === Math.min(I.b, c.t[1]);
      tOut.textContent = st.t + '  in ' + E.fmtInterval(I);
      minus.disabled = st.t <= I.a; plus.disabled = st.t >= Math.min(I.b, c.t[1]);
      // drawing
      d.clear();
      drawExpansion(d, res, { pick: st.pick });
      // room on the right only when the last column has marks, whose labels go there
      var lastV = d.columns[d.columns.length - 1];
      widen(d, lastV !== st.v && items.some(function (it) { return it.u === lastV; }) ? 64 : 0);
      var sd = d.layer('state').querySelector('.sv-state-dot');
      if (sd) sd.classList.add('sc-handle');
      // table
      table(items);
      var x = explain(c, res, items[st.pick]);
      verdict.innerHTML = '<b>' + stateText(W, items[st.pick].u, items[st.pick].j) + ':</b> ' + x.verdict;
      code.light(x.lines);
    }

    function table(items) {
      var W = c.W, I = res.I;
      var head = '<tr><th>Candidate ' + K.sy('I') + '′ = [' + K.sy('a') + '′, ' + K.sy('b') + '′]</th><th>Overlap: ' + K.sy('a') + '′ ≤ ' + THI + ', ' + K.sy('b') + '′ ≥ ' + TLO +
        '</th><th>' + TP + ' = max(' + TLO + ', ' + K.sy('a') + '′)</th><th>Move free?</th><th>' + K.sy('w') + ' = ' + TP + ' − ' + TLO +
        '</th><th>' + K.sy('c') + ' = ' + K.sy('w') + ' + ' + K.sy('d') + '</th><th>Result</th></tr>';
      var rows = [], lastU = -1;
      items.forEach(function (it, i) {
        if (it.u !== lastU) {
          lastU = it.u;
          rows.push('<tr class="sc-group"><td colspan="7">Move to ' + cellName(W, it.u) + ', ' + K.sy('d') + ' = ' + it.d + ': ' +
            TLO + ' = ' + K.sy('t') + '(s) + ' + K.sy('d') + ' = ' + res.t + ' + ' + it.d + ' = ' + it.tlo + ', ' +
            THI + ' = ' + K.sy('b') + ' + ' + K.sy('d') + ' = ' + ft(I.b) + ' + ' + it.d + ' = ' + ft(it.thi) + '</td></tr>');
        }
        var x = explain(c, res, it), cls = 'sc-row ' + (it.status === 'ok' ? 'ok' : 'no') + (i === st.pick ? ' sel' : '');
        var tp = '', free = '', w = '', cost = '', result;
        if (it.status === 'window') { tp = '–'; free = '–'; w = '–'; cost = '–'; result = 'rejected'; }
        else {
          tp = 'max(' + it.tlo + ', ' + it.J.a + ') = ' + x.first;
          if (it.status === 'ok') {
            free = it.tPrime > x.first ? 'no at ' + x.first + '; yes at ' + it.tPrime : 'yes';
            w = it.tPrime + ' − ' + it.tlo + ' = ' + it.w; cost = it.w + ' + ' + it.d + ' = ' + it.cost; result = 'successor';
          } else {
            free = 'no: ' + (it.conflicts[0].conflicts.every(function (q) { return q.kind === 'swap'; }) ? 'swap' : 'collision');
            w = '–'; cost = '–'; result = 'rejected';
          }
        }
        rows.push('<tr class="' + cls + '" data-i="' + i + '"><td><button type="button" class="sc-pickbtn" data-i="' + i + '" aria-pressed="' + (i === st.pick) + '">' +
          stateText(W, it.u, it.j) + ' = ' + E.fmtInterval(it.J) + '</button></td><td>' + x.overlap + '</td><td>' + tp + '</td><td>' + free + '</td><td>' + w + '</td><td>' + cost +
          '</td><td class="sc-res">' + result + '</td></tr>');
      });
      tableWrap.innerHTML = '<table class="sc-table"><thead>' + head + '</thead><tbody>' + rows.join('') + '</tbody></table>';
      Array.prototype.forEach.call(tableWrap.querySelectorAll('tr.sc-row'), function (tr) {
        tr.addEventListener('click', function () { st.pick = +tr.dataset.i; draw(); });
      });
    }

    setWorld(st.world);
    draw();
    // test hook for the headless check: SIPP.figs.successors.set('corridor', '4', 0, 7)
    K.figs = K.figs || {};
    K.figs.successors = {
      set: function (world, label, j, t, pick) {
        if (world !== st.world) { worldSel.querySelector('select').value = world; setWorld(world); }
        var v = E.findConfig(c.W, label);
        pickState(v, j, t);
        stateWrap.querySelector('select').value = v + ':' + j;
        if (pick !== undefined) st.pick = pick;
        draw();
      },
      state: function () { return { world: st.world, v: st.v, j: st.j, t: st.t, pick: st.pick }; }
    };
    K.figCaption(fig, 'The state being expanded is the orange box: a configuration during one of its safe intervals, ' +
      'with the orange dot at the time ' + K.sy('t') + '(s) the robot got there. The teal bar on each neighbouring column is the reach window, from ' +
      TLO + ' (leave at once) to ' + THI + ' (leave at the end of the orange box). Every green block that the window touches is a candidate: ' +
      'a green tick is a successor at its earliest arrival ' + TP + ', reached by the dashed wait and move; a red cross is a candidate that the window misses, or whose move ' +
      'crosses an obstacle\'s line (a swap). Moving the dot up never adds a tick.');
  };
})(window.SIPP);
