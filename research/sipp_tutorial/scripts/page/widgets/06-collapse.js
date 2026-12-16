// Figure "collapse" (content/06-state.md): the corridor's space-time diagram with one node per free (cell, timestep)
// or one node per safe interval. Folding moves every small node of a safe interval onto the one node that replaces
// it. Under the diagram, N_time and N_sipp on one axis, counted live as the reader changes the horizon T.
(function (K) {
  'use strict';
  var S = K.S, H = K.H, E = K.engine, V = K.views, WS = K.worlds;
  var TV = 24;                 // the diagram shows t = 0 .. TV
  var TMIN = 25, TMAX = 200;   // the horizon slider

  function add(p, tag, attrs, kids) { var e = S(tag, attrs, kids); p.appendChild(e); return e; }
  function sub(base, s) {
    return [S('tspan', { 'font-style': 'italic' }, [base]), S('tspan', { 'baseline-shift': 'sub', 'font-size': '75%' }, [s])];
  }

  K.W['collapse'] = function (fig) {
    var W = WS.corridor, tl = E.timelines(W), nV = W.configs.length;
    var st = { mode: 'time', T: 30 };

    fig.appendChild(H('h4', {}, 'Folding the space-time graph: one node per safe interval'));
    fig.appendChild(H('p', { class: 'lede' }, 'Switch between the two graphs and drag the horizon. Watch the two counts.'));

    // ---- the diagram, with a layer of our own for the nodes so that they can move
    var d = V.spaceTime(W, { t: [0, TV], intervalLabels: 'none', ariaLabel: 'Space-time diagram of the corridor with the nodes of the search graph' });
    fig.appendChild(d.svg);
    var gLinks = add(d.layer('lattice'), 'g', { class: 'co-links' });
    var gSmall = add(d.layer('lattice'), 'g', { class: 'co-small' });
    var gBig = add(d.layer('lattice'), 'g', { class: 'co-big' });
    var small = [];
    W.configs.forEach(function (c) {
      var v = c.v;
      tl[v].safe.forEach(function (I) {
        if (I.a > TV) return;
        var top = Math.min(I.b, TV), y0 = d.y(top) - d.rowH / 2, y1 = d.y(I.a) + d.rowH / 2, cy = (y0 + y1) / 2;
        var r = Math.min(9, d.colW * 0.24, (y1 - y0) / 2);
        add(gBig, 'circle', { cx: d.x(v), cy: cy, r: r, class: 'co-node-big' });
        // the waits of the time graph: a link between two nodes of the same interval, one timestep apart
        for (var t = I.a; t <= top; t++) {
          if (t < top) add(gLinks, 'line', { x1: d.x(v), x2: d.x(v), y1: d.y(t), y2: d.y(t + 1), class: 'co-link' });
          var n = add(gSmall, 'circle', { cx: d.x(v), cy: d.y(t), r: Math.min(3, d.rowH * 0.18), class: 'co-node' });
          small.push({ el: n, dy: cy - d.y(t) });
        }
      });
    });

    // ---- the counts: two bars on one axis
    var CW = 380, CH = 124, L = 104, R = 52, PW = CW - L - R, AX = TMAX * nV;
    var chart = S('svg', { viewBox: '0 0 ' + CW + ' ' + CH, role: 'img', class: 'sv co-chart',
                           'aria-label': 'Bar chart: the number of states with a time dimension and with safe intervals, for the horizon on the slider' });
    chart.style.setProperty('--svmax', Math.round(CW * 1.5) + 'px');
    function xs(n) { return L + n / AX * PW; }
    var rows = [{ y: 8, label: 'time dimension', sym: ['N', 'time'], cls: 'co-bar-time' },
                { y: 54, label: 'safe intervals', sym: ['N', 'sipp'], cls: 'co-bar-sipp' }];
    for (var k = 0; k <= AX; k += 500) {
      add(chart, 'line', { x1: xs(k), x2: xs(k), y1: 4, y2: 84, class: 'sv-grid' });
      add(chart, 'text', { x: xs(k), y: 100, 'text-anchor': 'middle', class: 'sv-tick' }, [String(k)]);
    }
    add(chart, 'text', { x: L + PW / 2, y: 119, 'text-anchor': 'middle', class: 'co-axis' }, ['number of states']);
    rows.forEach(function (r) {
      add(chart, 'text', { x: L - 8, y: r.y + 10, 'text-anchor': 'end', class: 'co-lab' }, sub(r.sym[0], r.sym[1]));
      add(chart, 'text', { x: L - 8, y: r.y + 30, 'text-anchor': 'end', class: 'co-lab2' }, [r.label]);
      r.bar = add(chart, 'rect', { x: L, y: r.y + 4, width: 0, height: 24, class: r.cls });
      r.val = add(chart, 'text', { x: L, y: r.y + 21, class: 'co-val' }, ['']);
    });
    add(chart, 'line', { x1: L, x2: L, y1: 2, y2: 86, class: 'sv-axisline' });
    fig.appendChild(chart);

    // ---- controls
    function modeBtn(mode, label) {
      return H('button', { type: 'button', class: 'btn', 'aria-pressed': 'false', onclick: function () { st.mode = mode; draw(); } }, label);
    }
    var bTime = modeBtn('time', 'One node per timestep'), bInt = modeBtn('interval', 'One node per safe interval');
    var slT = K.slider({ label: 'Horizon ' + K.sy('T') + ' (timesteps)', min: TMIN, max: TMAX, step: 5, value: st.T,
      on: function (x) { st.T = x; counts(); } });
    var cTime = K.card(K.sy('N', 'time') + ' = |<i>V</i>| &middot; <i>T</i>'), cSipp = K.card(K.sy('N', 'sipp') + ' = &Sigma; <i>m</i>(<i>v</i>)');
    fig.appendChild(H('div', { class: 'row co-modes', role: 'group', 'aria-label': 'Which graph to show' }, [bTime, bInt]));
    fig.appendChild(H('div', { class: 'controls' }, [slT.el]));
    fig.appendChild(H('div', { class: 'cards' }, [cTime.el, cSipp.el]));
    var note = H('p', { class: 'note' });
    fig.appendChild(note);

    function counts() {
      var c = E.countStates(W, st.T);
      cTime.v.innerHTML = nV + ' &middot; ' + st.T + ' = ' + c.nTime;
      cSipp.v.innerHTML = c.m.join(' + ') + ' = ' + c.nSipp;
      rows[0].n = c.nTime; rows[1].n = c.nSipp;
      rows.forEach(function (r) {
        var w = Math.max(1.5, xs(r.n) - L);
        r.bar.setAttribute('width', w);
        r.val.setAttribute('x', L + w + 5);
        r.val.textContent = String(r.n);
      });
      note.innerHTML = 'The diagram shows the first ' + (TV + 1) + ' timesteps; the space-time graph goes on to ' + K.sy('T') + ' = ' + st.T +
        '. Its ' + c.nTime + ' nodes are ' + K.sy('N', 'time') + ' = |<i>V</i>| ' + K.sy('T') + ' as in the section on time as a dimension; ' +
        'the drawing leaves out the ones inside a collision interval, which no search can enter.';
    }
    function draw() {
      var folded = st.mode === 'interval';
      fig.classList.toggle('co-folded', folded);
      small.forEach(function (s) { s.el.style.transform = folded ? 'translate(0px, ' + s.dy + 'px)' : ''; });
      bTime.setAttribute('aria-pressed', String(!folded)); bInt.setAttribute('aria-pressed', String(folded));
      bTime.classList.toggle('btn-primary', !folded); bInt.classList.toggle('btn-primary', folded);
      counts();
    }
    fig.appendChild(V.legend([['safe', 'safe interval'], ['obs1', 'walker (1)'], ['obs2', 'crosser at 7 (2)'], ['obs3', 'crosser at 4 (3)']]));
    draw();
    K.figCaption(fig, 'The corridor\'s space-time diagram, cells across and time upward. With one node per timestep, every free ' +
      '(cell, timestep) pair is a small dot, and the thin vertical links are the one-step waits between them. With one node per safe ' +
      'interval, the dots of each green block slide onto the one ring that replaces them. The links never cross a coloured block, so ' +
      'two safe intervals of one cell are never joined. The bars count the states of each graph up to the horizon ' + K.sy('T') +
      ' on the slider, both on the same axis: ' + K.sy('N', 'time') + ' grows with ' + K.sy('T') + ', ' + K.sy('N', 'sipp') + ' does not move.');
  };
})(window.SIPP);
