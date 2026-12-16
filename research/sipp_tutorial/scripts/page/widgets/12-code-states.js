// Figure "code-states" (content/12-our-code.md): the corridor planned twice, by the textbook SIPP of engine.js and by
// the model of our code's search in engine-12-code.js, drawn on the same space-time diagram. The textbook view shows
// one box per state, a whole safe interval; the code views show each step q = (v, u, [t_b, t_e]) as a segment, and
// the safe intervals of the rightward edges as lanes between the columns. Clicking a column lists the states there.
(function (K) {
  'use strict';
  var S = K.S, H = K.H, E = K.engine, V = K.views, C = K.code12, WS = K.worlds, INF = Infinity;

  function add(p, tag, attrs, kids) { var e = S(tag, attrs, kids); p.appendChild(e); return e; }
  function t2(t) { return t === INF ? '∞' : t === -INF ? '−∞' : String(t); }
  function ivs(b, e) { return '[' + t2(b) + ', ' + t2(e) + ']'; }
  // A legend entry with a swatch drawn here, for the marks this figure adds to the shared ones.
  function swatch(draw, html) {
    var sw = S('svg', { viewBox: '0 0 22 16', width: 22, height: 16, class: 'sv-sw', 'aria-hidden': 'true' });
    draw(sw);
    return H('span', {}, [sw, H('span', { html: html })]);
  }

  K.W['code-states'] = function (fig) {
    var W = WS.corridor, tMax = 24, lab = function (v) { return W.configs[v].label; };
    var sipp = E.sipp(W);
    var M = C.fromEngineWorld(W, E);
    function codeRun(timeCost) {
      var inputs = timeCost ? { graph: M.graph, stepCost: 0, waitFactor: 1 } : { graph: M.graph };
      return C.FindSafeIntervalPath(inputs, M.start, M.t0, C.Goal.Arrive(M.kappa, M.goal), M.table);
    }
    var runs = { 'code-time': codeRun(true), 'code-cost': codeRun(false) };
    // the states engine.sipp generated, with the time stored in each when the search ended
    var sippStates = new Map(), sippExpanded = new Set();
    sipp.trace.forEach(function (e) {
      sippExpanded.add(e.state.key);
      if (!sippStates.has(e.state.key)) sippStates.set(e.state.key, { v: e.state.v, j: e.state.j, t: e.t });
      (e.updates || []).forEach(function (u) {
        var o = sippStates.get(u.key);
        if (!o || u.t < o.t) sippStates.set(u.key, { v: u.v, j: u.j, t: u.t });
      });
    });
    var st = { view: 'code-cost', all: true, cell: 3 };

    fig.appendChild(H('h4', {}, 'The corridor as the textbook represents it and as our code does'));
    fig.appendChild(H('p', { class: 'lede' }, 'Switch the view, then click a column to list the states the search made at that cell.'));
    var d = V.spaceTime(W, { t: [0, tMax], intervalLabels: 'none', ariaLabel: 'Space-time diagram of the corridor with the plan and the states of one search',
      onClick: function (c) { st.cell = c.v; draw(); } });
    d.svg.classList.add('cs-st');
    fig.appendChild(d.svg);

    var info = H('div', { class: 'cs-info' });
    fig.appendChild(H('div', { class: 'controls' }, [
      K.select('View', [['textbook', 'textbook SIPP (engine.sipp), cost = time'],
                        ['code-time', 'our code\'s search (model), cost = time'],
                        ['code-cost', 'our code\'s search (model), its own cost']], st.view, function (v) { st.view = v; draw(); }),
      (function () {
        var id = 'cs-all-' + Math.random().toString(36).slice(2, 7);
        var box = H('input', { type: 'checkbox', id: id });
        box.checked = st.all;
        box.addEventListener('change', function () { st.all = box.checked; draw(); });
        return H('div', { class: 'ctl' }, [H('label', { for: id }, 'Every state the search made, not only the plan'), box]);
      })()
    ]));
    fig.appendChild(info);
    var leg = V.legend([['safe', 'safe interval of a cell'], ['obs1', 'walker (1)'], ['obs2', 'crosser at 7 (2)'], ['obs3', 'crosser at 4 (3)'],
      ['path', 'the plan'], ['state', 'a textbook state (v, ' + K.sy('I') + ') and ' + K.sy('t') + '(s)']]);
    leg.appendChild(swatch(function (g) { add(g, 'line', { x1: 11, x2: 11, y1: 1, y2: 15, class: 'cs-lane' }); }, 'safe interval of the edge to the right (code views)'));
    leg.appendChild(swatch(function (g) { add(g, 'rect', { x: 8, y: 1, width: 6, height: 14, rx: 1.5, class: 'cs-eblock' }); }, 'that edge blocked'));
    leg.appendChild(swatch(function (g) { add(g, 'polyline', { points: '3,14 9,14 9,8 19,2', class: 'cs-gen' }); }, 'a step ' + K.sy('q') + ' the search made'));
    leg.appendChild(swatch(function (g) { add(g, 'circle', { cx: 11, cy: 8, r: 3.2, class: 'cs-qend' }); }, 'end of a step of the plan'));
    leg.appendChild(swatch(function (g) { add(g, 'rect', { x: 3, y: 1, width: 16, height: 14, rx: 2, class: 'cs-colsel' }); }, 'the cell listed below'));
    fig.appendChild(leg);

    // the lanes of the rightward edges (v, v + 1), between the columns
    function drawLanes(g) {
      for (var v = 0; v + 1 < W.configs.length; v++) {
        var x = (d.x(v) + d.x(v + 1)) / 2;
        var list = M.table.GetSafeIntervals(M.kappa, C.Ed(v, v + 1)), from = -INF;
        list.concat([{ b: INF, e: INF }]).forEach(function (I) {
          // the blocked part before this safe interval, then the safe interval itself
          var a0 = Math.max(from, 0), b0 = Math.min(I.b, tMax + 0.5);
          if (b0 > a0) add(g, 'rect', { x: x - 3, y: d.y(b0), width: 6, height: d.y(a0) - d.y(b0), rx: 1.5, class: 'cs-eblock' });
          from = I.e;
          if (I.b === INF) return;
          var a = Math.max(I.b, 0), b = Math.min(I.e, tMax + 0.5);
          if (b < 0 || a > tMax) return;
          add(g, 'line', { x1: x, x2: x, y1: d.y(a), y2: d.y(b), class: 'cs-lane' });
        });
      }
    }
    function segOf(q, cls, g) {
      if (q.source === q.target) {
        if (q.e === q.b) return;
        add(g, 'line', { x1: d.x(q.target) + 6, x2: d.x(q.target) + 6, y1: d.y(q.b), y2: d.y(Math.min(q.e, tMax + 0.5)), class: cls });
      } else {
        add(g, 'line', { x1: d.x(q.source), x2: d.x(q.target), y1: d.y(q.b), y2: d.y(Math.min(q.e, tMax + 0.5)), class: cls });
      }
    }

    function draw() {
      d.clear();
      var gLat = d.layer('lattice'), gMarks = d.layer('marks'), gMoves = d.layer('moves');
      // the selected column
      var bw = d.colW - 4;
      add(gLat, 'rect', { x: d.x(st.cell) - bw / 2, y: d.y(tMax) - d.rowH / 2 - 2, width: bw, height: (tMax + 1) * d.rowH + 4, rx: 3, class: 'cs-colsel' });
      if (st.view === 'textbook') {
        sippStates.forEach(function (s, key) { if (sippExpanded.has(key)) d.state(s.v, s.j, s.t <= tMax ? s.t : null, { label: false }); });
        d.path(sipp.plan.points);
      } else {
        var r = runs[st.view];
        drawLanes(gLat);
        if (st.all) r.discovered.forEach(function (n) { segOf(n.state, 'cs-gen', gMoves); });
        d.path(C.pathPoints(r.path));
        r.path.forEach(function (q) { if (q.e <= tMax) add(gMarks, 'circle', { cx: d.x(q.target), cy: d.y(q.e), r: 3.2, class: 'cs-qend' }); });
      }
      info.innerHTML = describe();
    }

    function describe() {
      var v = st.cell, tl = E.timeline(W, v), out = '';
      if (st.view === 'textbook') {
        out += '<p class="note"><b>engine.sipp</b> expanded ' + sipp.stats.expanded + ' states and generated ' + sipp.stats.generated +
          '. Its plan arrives at ' + K.sy('t') + ' = ' + (sipp.cost + W.t0) + '.</p>';
        out += '<table class="cs-tab"><tr><th>Cell ' + lab(v) + ': state</th><th>safe interval</th><th>' + K.sy('t') + '(s)</th></tr>' +
          tl.safe.map(function (I) {
            var s = sippStates.get(v + ':' + I.j);
            return '<tr><td>' + V.stateName(W, v, I.j) + '</td><td>' + E.fmtInterval(I) + '</td><td>' +
              (s ? s.t + (sippExpanded.has(v + ':' + I.j) ? '' : ' (not expanded)') : 'never reached') + '</td></tr>';
          }).join('') + '</table>';
        return out;
      }
      var r = runs[st.view], last = r.path[r.path.length - 1];
      var here = [];
      r.discovered.forEach(function (n) { if (n.state.target === v && !(n.state.source === n.state.target && n.state.b === n.state.e)) here.push(n); });
      var onPlan = new Set(r.path.map(C.stateKey));
      here.sort(function (p, q) {
        return (onPlan.has(q.key) - onPlan.has(p.key)) || p.state.e - q.state.e || p.state.b - q.state.b || p.state.n - q.state.n;
      });
      out += '<p class="note">The search (the model of <code>BestFirstSearch</code>) expanded ' + r.stats.expanded + ' steps and discovered ' +
        r.stats.discovered + '. Its plan arrives at ' + K.sy('t') + ' = ' + last.e + ' with cost ' + r.cost +
        (st.view === 'code-cost' ? ' (' + K.sy('c', 'step') + ' = 3 s, waits at half)' : ' (no step penalty, waits in full)') + '.</p>';
      out += '<p class="note">Cell ' + lab(v) + ' has ' + tl.safe.length + ' safe interval' + (tl.safe.length > 1 ? 's' : '') + ' (' +
        tl.safe.map(E.fmtInterval).join(', ') + ') and the search made <b>' + here.length + '</b> step' + (here.length === 1 ? '' : 's') + ' that end there:</p>';
      var max = 10, rows = here.slice(0, max).map(function (n) {
        var q = n.state, kind = q.source === q.target ? 'wait' : 'move from ' + lab(q.source);
        return '<tr' + (onPlan.has(n.key) ? ' class="cs-on"' : '') + '><td>' + kind + '</td><td>' + ivs(q.b, q.e) + '</td><td>' + q.n + '</td><td>' +
          (onPlan.has(n.key) ? 'plan' : n.closed ? 'expanded' : 'open') + '</td></tr>';
      }).join('');
      out += '<table class="cs-tab"><tr><th>step ' + K.sy('q') + '</th><th>[' + K.sy('t', 'b') + ', ' + K.sy('t', 'e') + ']</th><th>' + K.sy('n', 'q') +
        '</th><th></th></tr>' + rows + (here.length > max ? '<tr><td colspan="4">and ' + (here.length - max) + ' more</td></tr>' : '') + '</table>';
      return out;
    }

    draw();
    K.figCaption(fig, 'The corridor of the earlier sections, ten cells across and time upward, planned three ways. ' +
      '<b>Textbook</b>: each orange box is one state that <code>engine.sipp</code> expanded, a cell and a whole safe interval, with its stored time as the dot. ' +
      '<b>Our code</b>: the same corridor turned into our code\'s table (vertices and edges, see the text), searched by a JavaScript model of the C++, ' +
      'not by the C++. Each grey segment is one step the search made, a move (slanted) or a wait (vertical, drawn beside the column); ' +
      'between the columns, the thin green lines are the safe intervals of the edges to the right and the dark bars the times those edges are blocked. ' +
      'With time as the cost the model returns the textbook plan; with the code\'s own cost it waits once, longer, and arrives later.');
  };
})(window.SIPP);
