// Figure "weighted" (content/10-limits.md): weighted SIPP, f = g + eps h, on the example of Yakovlev, Andreychuk
// and Stern (ICAPS 2020, Fig. 1), built from the numbers in their text (worlds10.weighted()). The reader picks eps and
// what happens to a state reached again with a smaller g after its expansion, and steps through the search, which
// engine-10-weighted.js runs.
(function (K) {
  'use strict';
  var S = K.S, H = K.H, E = K.engine, V = K.views, WT = K.weighted, WS = K.worlds10;

  K.W['weighted'] = function (fig) {
    var W = WS.weighted(), tl = E.timelines(W), st = { eps: 2, mode: 'none', r: null };
    var lab = function (v) { return W.configs[v].label; };
    var B = E.findConfig(W, 'B');
    fig.appendChild(H('h4', {}, 'An inflated heuristic: weighted SIPP expands C too early'));
    fig.appendChild(H('p', { class: 'lede', html: 'Step through the search; change the weight ' + K.sy('ε') + ' and what is done with a better arrival at a state already expanded.' }));

    // ---------------------------------------------------------------- the graph
    var WV = 560, HV = 272, R = 20;
    function px(v) { return 46 + W.configs[v].x * 117; }
    function py(v) { return 62 + W.configs[v].y * 72; }
    var svg = S('svg', { viewBox: '0 0 ' + WV + ' ' + HV, role: 'img', class: 'sv',
      'aria-label': 'The graph: S to D takes 3, S to E 4, D to C 3, E to C 4, C to B 3, B to G 4. B is free until the obstacle comes at 10.' });
    svg.style.setProperty('--svmax', Math.round(WV * 1.35) + 'px');
    fig.appendChild(svg);
    var gEdges = S('g', {}), gOver = S('g', { class: 'sv-over' }), gNodes = S('g', {}), gTop = S('g', { class: 'sv-over' });
    [gEdges, gOver, gNodes, gTop].forEach(function (g) { svg.appendChild(g); });
    var drawn = {};
    W.out.forEach(function (ms, v) {
      ms.forEach(function (m) {
        var k = Math.min(v, m.u) + '-' + Math.max(v, m.u);
        if (drawn[k]) return;
        drawn[k] = true;
        gEdges.appendChild(S('line', { x1: px(v), y1: py(v), x2: px(m.u), y2: py(m.u), class: 'wg-edge' }));
        var mx = (px(v) + px(m.u)) / 2, my = (py(v) + py(m.u)) / 2, dy = py(m.u) === py(v) ? -8 : 0, dx = py(m.u) === py(v) ? 0 : (py(m.u) < py(v) ? -10 : -10);
        gEdges.appendChild(S('text', { x: mx + dx, y: my + dy, 'text-anchor': 'middle', class: 'wg-d halo' }, [String(m.d)]));
      });
    });
    var nodeEl = {};
    W.configs.forEach(function (c) {
      var v = c.v, g = S('g', {});
      nodeEl[v] = S('circle', { cx: px(v), cy: py(v), r: R, class: 'wg-node' });
      g.appendChild(nodeEl[v]);
      if (v === W.goal) g.appendChild(S('circle', { cx: px(v), cy: py(v), r: R + 4, class: 'sv-goal' }));
      g.appendChild(S('text', { x: px(v), y: py(v) + 5, 'text-anchor': 'middle', class: 'wg-name' }, [c.label]));
      g.appendChild(S('text', { x: px(v), y: py(v) + R + 17, 'text-anchor': 'middle', class: 'wg-h' }, [S('tspan', { 'font-style': 'italic' }, ['h']), ' = ' + W.h[v]]));
      gNodes.appendChild(g);
    });
    // B's safe interval and the obstacle that ends it
    var I = tl[B].safe[0], o = W.obstacles[0];
    gNodes.appendChild(S('text', { x: px(B), y: py(B) - R - 8, 'text-anchor': 'middle', class: 'wg-safe' }, ['safe ' + E.fmtInterval(I)]));
    var ob = S('g', { class: 'obs-1' });
    ob.appendChild(S('rect', { x: px(B) - 44, y: py(B) - R - 40, width: 18, height: 18, rx: 3, class: 'sv-coll' }));
    ob.appendChild(S('text', { x: px(B) - 35, y: py(B) - R - 27, 'text-anchor': 'middle', class: 'sv-collnum', 'font-size': 11 }, ['1']));
    gNodes.appendChild(ob);
    gNodes.appendChild(S('text', { x: px(B) - 20, y: py(B) - R - 27, class: 'wg-h' }, ['arrives at ' + o.start]));

    var stepper = V.stepper(fig, { count: 1, render: function (i) { return render(i); } });
    fig.appendChild(stepper.el);
    var epsSel = K.select('Weight ' + K.sy('ε') + ' in ' + K.sy('f') + ' = ' + K.sy('g') + ' + ' + K.sy('ε') + K.sy('h'),
      [['1', '1 (SIPP)'], ['1.1', '1.1'], ['1.5', '1.5'], ['2', '2'], ['3', '3']], String(st.eps), function (v) { st.eps = +v; rebuild(); });
    var modeSel = K.select('A better arrival at a state already expanded', [['none', 'is thrown away (WSIPP)'], ['reopen', 're-expands the state (WSIPPr)'],
      ['duplicate', 'two copies of each state (WSIPPd)']], st.mode, function (v) { st.mode = v; rebuild(); });
    fig.appendChild(H('div', { class: 'controls' }, [epsSel, modeSel]));
    var out = H('p', {});
    fig.appendChild(out);
    var table = H('table', { class: 'readout' });
    fig.appendChild(table);
    fig.appendChild(V.legend([['state', 'state expanded'], ['seen', 'expanded before'], ['ok', 'successor'], ['no', 'lost: too late, or thrown away'],
      ['goal', 'goal G'], ['obs1', 'the obstacle that comes to B']]));

    function name(x) { return lab(x.v) + (x.copy ? '<sub>' + x.copy + '</sub>' : ''); }
    function num(x) { return x === Infinity ? '∞' : String(Math.round(x * 100) / 100); }
    function edgeMark(v, u, ok, text) {
      var e = S('line', { x1: px(v), y1: py(v), x2: px(u), y2: py(u), class: ok ? 'wg-go ok' : 'wg-go no' });
      gOver.appendChild(e);
      var mx = px(v) + (px(u) - px(v)) * 0.62, my = py(v) + (py(u) - py(v)) * 0.62;
      if (!ok) {
        var r = 6;
        gTop.appendChild(S('path', { d: 'M' + (mx - r) + ',' + (my - r) + 'l' + 2 * r + ',' + 2 * r + 'm0,-' + 2 * r + 'l-' + 2 * r + ',' + 2 * r, class: 'sv-no-x' }));
      }
      if (text) slot(u, ok, text);
    }
    // a line of text under a node's h, saying what this step did to it
    var slots = {};
    function slot(u, ok, text) {
      var n = slots[u] = (slots[u] || 0) + 1;
      gTop.appendChild(S('text', { x: px(u), y: py(u) + R + 17 + 15 * n, 'text-anchor': 'middle', class: 'wg-mark halo ' + (ok ? 'ok' : 'no') }, [text]));
    }
    function clear(g) { while (g.firstChild) g.removeChild(g.firstChild); }

    function rebuild() {
      stepper.stop();
      st.r = WT.wsipp(W, { eps: st.eps, mode: st.mode, h: W.h });
      var r = st.r;
      out.innerHTML = '<b>' + (r.found ? 'Plan found, arriving at G at ' + K.sy('t') + ' = ' + r.cost : 'No plan found') + '</b> after ' +
        r.stats.expanded + ' expansions' + (r.stats.reexpanded ? ', ' + r.stats.reexpanded + ' of them a state expanded again' : '') +
        '. The best plan arrives at 13: S, D, C, B, G.' + (!r.found ? ' <b>A plan exists, and the search lost it.</b>' : '');
      stepper.setCount(r.trace.length);
      stepper.go(0);
    }

    function render(i) {
      var r = st.r;
      if (!r) return {};
      clear(gOver); clear(gTop); slots = {};
      var e = r.trace[i];
      var before = {};
      for (var k = 0; k < i; k++) before[r.trace[k].v] = true;
      W.configs.forEach(function (c) { nodeEl[c.v].setAttribute('class', 'wg-node' + (c.v === e.v ? ' exp' : before[c.v] ? ' seen' : '')); });
      // what was done with each successor
      var parts = [];
      e.items.forEach(function (it) {
        if (it.status === 'window' || it.status === 'blocked') {
          edgeMark(e.v, it.u, false, it.status === 'window' && it.side === 'before' ? 'would arrive ' + it.tlo : '');
          if (it.status === 'window' && it.side === 'before') {
            parts.push('<span class="wg-no">' + lab(it.u) + ' cannot be reached</span>: leaving ' + lab(e.v) + ' at ' + e.t + ' arrives at ' + it.tlo +
              ', after ' + lab(it.u) + ' closes at ' + it.J.b);
          }
        }
      });
      var shown = {};
      e.updates.forEach(function (u) {
        var fresh = u.status === 'new' || u.status === 'improved' || u.status === 'reopened';
        var kk = e.v + '>' + u.v;
        if (fresh) {
          if (!shown[kk]) edgeMark(e.v, u.v, true, 'g = ' + u.offered.g + (u.status === 'reopened' ? ', reopened' : ''));
          shown[kk] = true;
          parts.push(name(u) + ' gets ' + K.sy('g') + ' = ' + u.g + ', ' + K.sy('f') + ' = ' + num(u.f) + (u.status === 'improved' ? ' (better than before)' : u.status === 'reopened' ? ', and goes back into OPEN to be expanded again' : ''));
        } else if (u.lost) {
          if (!shown[kk]) edgeMark(e.v, u.v, false, 'g = ' + u.offered.g + ' lost');
          shown[kk] = true;
          parts.push('<span class="wg-no">' + name(u) + ' is reached with ' + K.sy('g') + ' = ' + u.offered.g + ', better than its ' + u.g + ', but it was expanded already and the arrival is thrown away</span>');
        }
      });
      table.innerHTML = '<tr><td>OPEN after this step, best first</td><td><i>t</i></td><td><i>g</i></td><td><i>h</i></td><td><i>f</i></td></tr>' +
        (e.open.length ? e.open.slice(0, 5).map(function (x) {
          return '<tr><td>' + name(x) + '</td><td>' + x.t + '</td><td>' + x.g + '</td><td>' + x.h + '</td><td>' + num(x.f) + '</td></tr>';
        }).join('') : '<tr><td>empty</td><td></td><td></td><td></td><td></td></tr>');
      var title = 'Expansion ' + e.n + ': ' + (e.copy ? name(e) : lab(e.v)) + (e.again ? ', again,' : '') + ' at ' + K.sy('t') + ' = ' + e.t +
        ', ' + K.sy('f') + ' = ' + num(e.f);
      if (e.goal) return { title: title, html: 'The goal: the search stops with a plan arriving at ' + e.t + '.' };
      var end = i === r.trace.length - 1 && !r.found ? ' <b>OPEN is now empty: no plan.</b>' : '';
      return { title: title, html: (parts.length ? parts.join('. ') + '.' : 'Nothing new: every successor was reached as cheaply before.') + end };
    }

    rebuild();
    K.figCaption(fig, 'Built from the numbers in the text of Yakovlev, Andreychuk and Stern (2020, Fig. 1); their drawing was not available to us, so ' +
      'this graph is ours and has only the vertices the text names. Each edge carries the time it takes, each vertex its heuristic ' + K.sy('h') +
      ', which is consistent. B is free until an obstacle arrives there at 10 and stays; every other vertex is always free. ' +
      'With ' + K.sy('ε') + ' = 2, E (' + K.sy('f') + ' = 4 + 2 · 7 = 18) goes before D (3 + 2 · 8 = 19), so C is expanded with ' + K.sy('t') +
      ' = 8 and cannot reach B in time; the arrival at 6 through D comes too late and is thrown away. Re-expanding C, or keeping a second, optimal copy of each state, recovers the plan. ' +
      'Times are timesteps; B\'s last free timestep is 9.');
  };
})(window.SIPP);
