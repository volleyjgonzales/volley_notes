// Figure "state-count" (content/09-correctness.md): random worlds from the seeded generator. The reader sets the number
// of obstacles, the horizon T and the world; the figure shows the world with m(v) in the corners and the plan, and a
// bar chart on a log axis of N_time, N_sipp and the expansions of both searches, all computed by engine.js.
(function (K) {
  'use strict';
  var S = K.S, H = K.H, E = K.engine, V = K.views, WS = K.worlds;

  function add(p, tag, attrs, kids) { var e = S(tag, attrs, kids); p.appendChild(e); return e; }
  function subT(base, s, rest) {
    var k = [S('tspan', { 'font-style': 'italic' }, [base]), S('tspan', { 'baseline-shift': 'sub', 'font-size': '75%' }, [s])];
    if (rest) k.push(S('tspan', {}, [rest]));
    return k;
  }

  K.W['state-count'] = function (fig) {
    var st = { seed: 22, nObs: 4, T: 60 };
    fig.appendChild(H('h4', {}, 'How many states: random worlds, both searches'));
    fig.appendChild(H('p', { class: 'lede' }, 'Set the number of obstacles, the horizon and the world. The bars count the states of each graph and the states each search expands.'));

    var gridSvg = null;

    // ---- the chart: four bars on a log axis
    var CW = 384, CH = 206, L = 120, R = 46, PW = CW - L - R, DEC = 4;
    var chart = S('svg', { viewBox: '0 0 ' + CW + ' ' + CH, role: 'img', class: 'sv sc-chart',
                           'aria-label': 'Bar chart on a logarithmic axis: states of the space-time graph and of SIPP, and the states each search expands' });
    chart.style.setProperty('--svmax', Math.round(CW * 1.45) + 'px');
    function xs(n) { return L + Math.log10(Math.max(1, n)) / DEC * PW; }
    var AY = 160;
    for (var e = 0; e <= DEC; e++) {
      var v = Math.pow(10, e);
      add(chart, 'line', { x1: xs(v), x2: xs(v), y1: 8, y2: AY, class: 'sv-grid' });
      add(chart, 'text', { x: xs(v), y: AY + 14, 'text-anchor': 'middle', class: 'sv-tick' }, [String(v)]);
      for (var m = 2; m < 10 && e < DEC; m++) add(chart, 'line', { x1: xs(m * v), x2: xs(m * v), y1: AY - 3, y2: AY, class: 'sv-axisline' });
    }
    add(chart, 'line', { x1: L, x2: L + PW, y1: AY, y2: AY, class: 'sv-axisline' });
    add(chart, 'text', { x: L + PW / 2, y: AY + 32, 'text-anchor': 'middle', class: 'sc-axis' }, ['number of states (logarithmic axis)']);
    add(chart, 'text', { x: 6, y: 16, class: 'sc-group' }, ['States in the graph']);
    add(chart, 'text', { x: 6, y: 92, class: 'sc-group' }, ['States expanded']);
    var bars = [
      { y: 22, lab: subT('N', 'time', ' = |V| T'), cls: 'sc-time' },
      { y: 46, lab: subT('N', 'sipp', ' = Σ m(v)'), cls: 'sc-sipp' },
      { y: 98, lab: ['A* with time'], cls: 'sc-time' },
      { y: 122, lab: ['SIPP'], cls: 'sc-sipp' }
    ];
    bars.forEach(function (b) {
      add(chart, 'text', { x: L - 8, y: b.y + 14, 'text-anchor': 'end', class: 'sc-lab' }, b.lab);
      b.rect = add(chart, 'rect', { x: L, y: b.y, width: 0, height: 19, class: b.cls });
      b.val = add(chart, 'text', { x: L, y: b.y + 14, class: 'sc-val' }, ['']);
    });
    fig.appendChild(chart);

    // ---- controls
    var slN = K.slider({ label: 'Obstacles ' + K.sy('n', 'obs'), min: 0, max: 12, step: 1, value: st.nObs, on: function (x) { st.nObs = x; draw(); } });
    var slT = K.slider({ label: 'Horizon ' + K.sy('T') + ' of A* with time', min: 20, max: 200, step: 5, value: st.T, on: function (x) { st.T = x; draw(); } });
    var slS = K.slider({ label: 'World (seed)', min: 1, max: 40, step: 1, value: st.seed, on: function (x) { st.seed = x; draw(); } });
    fig.appendChild(H('div', { class: 'controls' }, [slN.el, slT.el, slS.el]));
    var info = H('div', { class: 'sc-info', 'aria-live': 'polite' });
    fig.appendChild(info);

    function draw() {
      var W = WS.random(st.seed, { nObs: st.nObs });
      var c = E.countStates(W, st.T), tl = E.timelines(W);
      var rs = E.sipp(W, { trace: false }), ra = E.astarTime(W, { T: st.T, trace: false });
      var vals = [c.nTime, c.nSipp, ra.stats.expanded, rs.stats.expanded];
      bars.forEach(function (b, i) {
        var w = Math.max(1.5, xs(vals[i]) - L);
        b.rect.setAttribute('width', w);
        b.val.setAttribute('x', L + w + 5);
        b.val.textContent = String(vals[i]);
      });
      // the world, with m(v) where it is more than 1, and the SIPP plan
      var g = V.gridView(W, { cell: 30, ariaLabel: 'The random world: walls, obstacles at t = 0, the robot, the goal and the plan' });
      var badges = {};
      tl.forEach(function (t) { if (t.safe.length > 1) badges[t.v] = t.safe.length; });
      g.badges(badges);
      if (rs.found) g.setPath(rs.plan.points);
      if (gridSvg) gridSvg.parentNode.replaceChild(g.svg, gridSvg); else fig.insertBefore(g.svg, chart);
      gridSvg = g.svg;

      var n = Math.max.apply(null, tl.map(function (t) { return t.parts.length; }));
      var mMax = Math.max.apply(null, c.m);
      var waits = rs.found ? E.stepsOf(rs.plan.points).filter(function (s) { return s.kind === 'wait'; }) : [];
      var wsum = waits.reduce(function (a, s) { return a + s.t1 - s.t0; }, 0);
      var plan = rs.found
        ? 'SIPP\'s plan arrives at ' + K.sy('t') + ' = ' + rs.cost + (waits.length ? ', with ' + waits.length + ' wait' + (waits.length > 1 ? 's' : '') + ' of ' + wsum + ' timestep' + (wsum > 1 ? 's' : '') + ' in all' : ', without waiting') + '. '
        : 'There is no plan: SIPP stops when ' + 'OPEN is empty. ';
      var astar = ra.found ? (rs.found && ra.cost === rs.cost ? 'A* with time finds a plan with the same arrival.' : 'A* with time arrives at ' + ra.cost + '.')
        : rs.found ? 'A* with time finds no plan: the plan needs more than ' + K.sy('T') + ' = ' + st.T + ' timesteps.'
        : 'A* with time finds no plan either, after expanding every state it can reach before ' + K.sy('T') + ' = ' + st.T + '.';
      info.innerHTML = '<p>' + plan + astar + '</p>' +
        '<p>Theorem 3 on this world: the busiest cell is passed ' + K.sy('n', 'pass') + ' = ' + n + ' time' + (n === 1 ? '' : 's') +
        ', the most safe intervals at one cell is ' + mMax + ' &le; ' + K.sy('n', 'pass') + ' + 1 = ' + (n + 1) +
        ', and ' + K.sy('N', 'sipp') + ' = ' + c.nSipp + ' &le; |<i>V</i>| (' + K.sy('n', 'pass') + ' + 1) = ' + c.nV + ' &middot; ' + (n + 1) + ' = ' + c.nV * (n + 1) + '.</p>';
    }
    fig.appendChild(V.legend([['robot', 'robot (R)'], ['goal', 'goal (G)'], ['path', 'SIPP\'s plan; a dashed ring is a wait'], ['wall', 'wall']]));
    draw();
    K.figCaption(fig, 'Top: a random world from <code>engine.randomWorld()</code> with the chosen seed and number of obstacles, drawn at ' +
      '<i>t</i> = 0; the numbered squares are the obstacles that are already there at that time. The number in the corner of a cell is its count of safe intervals ' + K.sy('m') + '(' + K.sy('v') + ') where it is more than 1. ' +
      'Bottom: grey bars are the search with a time dimension, green bars SIPP, on a logarithmic axis, so each grid line is ten times the one before. ' +
      'The first pair counts the states of each graph, the second the states each search expands before it stops.');
  };
})(window.SIPP);
