// Figure "dominance" (content/09-correctness.md): Theorem 1 on the corridor. One state, two arrival times t_early and
// t_late that the reader drags inside its safe interval, and the successors of each, drawn as wait-and-move paths on
// the space-time diagram and listed side by side, so that A(s, t_late) is seen to sit inside A(s, t_early).
(function (K) {
  'use strict';
  var S = K.S, H = K.H, E = K.engine, V = K.views, WS = K.worlds;
  var TV = 22;

  function add(p, tag, attrs, kids) { var e = S(tag, attrs, kids); p.appendChild(e); return e; }
  function subT(base, s) {
    return [S('tspan', { 'font-style': 'italic' }, [base]), S('tspan', { 'baseline-shift': 'sub', 'font-size': '75%' }, [s])];
  }

  K.W['dominance'] = function (fig) {
    var W = WS.corridor, tl = E.timelines(W), lab = function (v) { return W.configs[v].label; };
    // every state of the corridor whose safe interval ends inside the drawing
    var states = [];
    tl.forEach(function (t) { t.safe.forEach(function (I) { if (I.b <= TV) states.push({ v: t.v, j: I.j, I: I }); }); });
    var st = { k: states.findIndex(function (s) { return s.v === 4 && s.j === 0; }), te: 4, tl: 8 };

    fig.appendChild(H('h4', {}, 'Theorem 1: an earlier arrival keeps every successor of a later one'));
    fig.appendChild(H('p', { class: 'lede', html: 'Pick a state and drag the two arrival times ' + K.sy('t', 'early') + ' and ' + K.sy('t', 'late') +
      ' inside its safe interval. The right column of the table never has a successor the left one lacks.' }));

    var d = V.spaceTime(W, { t: [0, TV], intervalLabels: 'none', ariaLabel: 'Space-time diagram of the corridor with one state, two arrival times and the successors reached from each' });
    fig.appendChild(d.svg);
    var gMine = add(d.svg, 'g', { class: 'sv-over' });

    var sel = K.select('State ' + K.sy('s') + ' = (' + K.sy('v') + ', ' + K.sy('I') + ')', states.map(function (s, i) {
      return [String(i), '(' + lab(s.v) + ', I' + '₀₁₂₃₄₅₆₇₈₉'[s.j] + ') = (' + lab(s.v) + ', ' + E.fmtInterval(s.I) + ')'];
    }), String(st.k), function (x) {
      st.k = +x; var I = states[st.k].I; st.te = I.a; st.tl = I.b; setSliders(); draw();
    });
    var slE = K.slider({ label: 'Earlier arrival ' + K.sy('t', 'early'), min: 0, max: 9, step: 1, value: st.te,
      on: function (x) { st.te = x; if (st.tl < x) { st.tl = x; slL.set(x); } draw(); } });
    var slL = K.slider({ label: 'Later arrival ' + K.sy('t', 'late'), min: 0, max: 9, step: 1, value: st.tl,
      on: function (x) { st.tl = x; if (st.te > x) { st.te = x; slE.set(x); } draw(); } });
    function setSliders() {
      var I = states[st.k].I;
      [slE, slL].forEach(function (s) {
        var inp = s.el.querySelector('input');
        inp.min = I.a; inp.max = I.b;
      });
      slE.set(st.te); slL.set(st.tl);
    }
    fig.appendChild(H('div', { class: 'controls' }, [sel, slE.el, slL.el]));
    var table = H('table', { class: 'readout do-table' });
    var verdict = H('p', { class: 'do-verdict', 'aria-live': 'polite' });
    fig.appendChild(table);
    fig.appendChild(verdict);

    function cell(it) {
      if (it.status === 'ok') return '<i>t</i>′ = ' + it.tPrime + (it.w ? ' <small>(wait ' + it.w + ')</small>' : '');
      if (it.status === 'window') return '<span class="do-no">out of reach</span> <small>(' +
        (it.side === 'before' ? 'ends before ' + K.sy('t', 'lo') + ' = ' + it.tlo : 'starts after ' + K.sy('t', 'hi') + ' = ' + it.thi) + ')</small>';
      var swap = it.conflicts.every(function (c) { return c.conflicts.every(function (x) { return x.kind === 'swap'; }); });
      return '<span class="do-no">every arrival collides</span> <small>(' + (swap ? 'swap' : 'collision') + ')</small>';
    }
    function draw() {
      var s = states[st.k], te = st.te, tlt = st.tl;
      var rE = E.getSuccessors(W, s, te, tl), rL = E.getSuccessors(W, s, tlt, tl);
      d.clear();
      while (gMine.firstChild) gMine.removeChild(gMine.firstChild);
      d.state(s.v, s.j, null);
      // the wait-and-move of each successor: solid from t_early, dashed from t_late
      [[rL, 'sv-path alt'], [rE, 'sv-path']].forEach(function (p) {
        p[0].items.forEach(function (it) {
          if (it.status !== 'ok') return;
          var dep = it.tPrime - it.d, pts = [{ v: s.v, t: p[0].t }];
          if (dep > p[0].t) pts.push({ v: s.v, t: dep });
          pts.push({ v: it.u, t: it.tPrime });
          d.path(pts, { cls: p[1] });
        });
      });
      // a successor that only the earlier arrival has: a red cross where the later one would need to arrive
      rL.items.forEach(function (it, i) {
        if (it.status !== 'ok' && rE.items[i].status === 'ok') {
          d.successor(it.u, it.status === 'window' ? Math.min(it.J.b, TV) : it.conflicts[0].t, false, '');
        }
      });
      // the two arrival times, named beside the state's column
      var xL = d.x(s.v) - d.colW / 2 - 4;
      [[te, 'early', 'do-dot-e'], [tlt, 'late', 'do-dot-l']].forEach(function (a, i) {
        add(gMine, 'circle', { cx: d.x(s.v), cy: d.y(a[0]), r: 5.5, class: a[2] });
        var same = te === tlt;
        add(gMine, 'text', { x: xL, y: d.y(a[0]) + 4 + (same ? (i ? 11 : -9) : 0), 'text-anchor': 'end', class: 'do-tlab halo' }, subT('t', a[1]));
      });

      var rows = '<tr><td>successor ' + K.sy('s') + '′</td><td>from ' + K.sy('t', 'early') + ' = ' + te + '</td><td>from ' + K.sy('t', 'late') + ' = ' + tlt + '</td></tr>';
      var subset = true, notLater = true, lost = [];
      rE.items.forEach(function (a, i) {
        var b = rL.items[i];
        if (b.status === 'ok' && a.status !== 'ok') subset = false;
        if (b.status === 'ok' && a.status === 'ok' && a.tPrime > b.tPrime) notLater = false;
        if (a.status === 'ok' && b.status !== 'ok') lost.push(V.stateName(W, a.u, a.j));
        rows += '<tr' + (a.status === 'ok' && b.status !== 'ok' ? ' class="do-lost"' : '') + '><td>' + V.stateName(W, a.u, a.j) + ' = ' + E.fmtInterval(a.J) +
          '</td><td>' + cell(a) + '</td><td>' + cell(b) + '</td></tr>';
      });
      table.innerHTML = rows;
      var nE = rE.items.filter(function (x) { return x.status === 'ok'; }).length, nL = rL.items.filter(function (x) { return x.status === 'ok'; }).length;
      verdict.innerHTML = (subset && notLater
        ? '<b class="do-yes">Theorem 1 holds here.</b> ' : '<b class="do-no">Theorem 1 fails here.</b> ') +
        K.sy('A') + '(' + K.sy('s') + ', ' + K.sy('t', 'late') + ') has ' + nL + ' state' + (nL === 1 ? '' : 's') + ', ' +
        K.sy('A') + '(' + K.sy('s') + ', ' + K.sy('t', 'early') + ') has ' + nE + ', and every state in the first is in the second with a ' +
        K.sy('t') + '′ that is no later. ' +
        (te === tlt ? 'The two times are equal, so the two sets are the same.' : lost.length ? 'Arriving at ' + tlt + ' instead of ' + te + ' loses ' + lost.join(' and ') + '.' : 'Here the later arrival loses no successor, but its successors are reached no earlier.');
    }
    fig.appendChild(V.legend([['state', 'the state ' + K.sy('s')], ['path', 'wait and move from ' + K.sy('t', 'early')],
      ['path-alt', 'wait and move from ' + K.sy('t', 'late')], ['no', 'a successor lost by arriving late'],
      ['safe', 'safe interval'], ['obs1', 'walker (1)']]));
    // the legend has no swatch for the dashed path: draw it like the diagram does
    var alt = fig.querySelector('.sv-legend > span:nth-child(3) svg');
    if (alt) add(add(alt, 'g', { class: 'sv-path alt' }), 'polyline', { points: '2,13 8,13 8,8 20,3', class: 'sv-path-line' });
    setSliders();
    draw();
    K.figCaption(fig, 'The corridor\'s space-time diagram with one state ' + K.sy('s') + ' framed in orange. The two dots on its column are the ' +
      'arrival times; from each, every successor is drawn as the robot would reach it: up the column while it waits, then a slanted ' +
      'line for the move. Solid lines start at ' + K.sy('t', 'early') + ', dashed ones at ' + K.sy('t', 'late') + '. A red cross marks a ' +
      'successor the later arrival can no longer reach. The table lists every safe interval of every neighbour, as ' +
      '<code>engine.getSuccessors()</code> returns them for each time.');
  };
})(window.SIPP);
