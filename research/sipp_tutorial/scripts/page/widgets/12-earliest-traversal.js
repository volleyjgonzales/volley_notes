// Figure "earliest-traversal" (content/12-our-code.md): the loop of FindEarliestTraversal
// (safe_interval_path_planning.cpp:186-211) stepped through on one edge (v, u) and its target u, as the model in
// engine-12-code.js runs it; below it, the waits our code generates at v and whether a move follows each.
(function (K) {
  'use strict';
  var S = K.S, H = K.H, V = K.views, C = K.code12, INF = Infinity;

  function add(p, tag, attrs, kids) { var e = S(tag, attrs, kids); p.appendChild(e); return e; }
  function t2(t) { return t === INF ? '∞' : t === -INF ? '−∞' : String(t); }
  function ivs(I) { return I ? '[' + t2(I.b) + ', ' + t2(I.e) + ']' : 'nothing'; }
  function it(s) { return S('tspan', { 'font-style': 'italic' }, [s]); }
  function swatch(draw, html) {
    var sw = S('svg', { viewBox: '0 0 22 16', width: 22, height: 16, class: 'sv-sw', 'aria-hidden': 'true' });
    draw(sw);
    return H('span', {}, [sw, H('span', { html: html })]);
  }

  var CASES = [['pushed', 'the target pushes the start later'], ['carried', 'the edge carries the target\'s blocks'],
               ['none-left', 'no edge interval is left']];
  var CODE = [
    'start = now',
    'loop:',
    '  edge_free = FindSafeInterval(edge, start, d)',
    '  if there is none: return nothing',
    '  start = max(start, begin(edge_free))',
    '  arrival = start + d',
    '  target_free = FindSafeInterval(u, arrival, 0)',
    '  if there is none: return nothing',
    '  if begin(target_free) <= arrival: return [start, arrival]',
    '  start = begin(target_free) - d'
  ];
  var LIT = { later: [3, 5, 6, 7, 9, 10], done: [3, 5, 6, 7, 9], 'no-edge': [3, 4], 'no-target': [3, 5, 6, 7, 8] };

  K.W['earliest-traversal'] = function (fig) {
    var st = { name: 'pushed', now: 2 };
    var T0 = 0, T1 = 16, L = 96, R = 14, px = 22, WV = L + (T1 - T0) * px + R;
    var rows = { edge: 34, target: 88, waits: 142 }, bh = 24, HV = 196;
    function x(t) { return L + (Math.max(T0, Math.min(T1, t)) - T0) * px; }

    fig.appendChild(H('h4', {}, 'The earliest traversal of one edge, pass by pass'));
    fig.appendChild(H('p', { class: 'lede' }, 'Pick a case and the time the robot reaches v, then step through the loop.'));
    var svg = S('svg', { viewBox: '0 0 ' + WV + ' ' + HV, role: 'img', class: 'sv et-svg',
                         'aria-label': 'Timelines of an edge from v to u and of the vertex u, with the candidate start of the move sliding later' });
    svg.style.setProperty('--svmax', Math.round(WV * 1.3) + 'px');
    fig.appendChild(svg);
    var base = add(svg, 'g', {}), over = add(svg, 'g', { class: 'sv-over' });

    // the axis and the row names
    for (var t = T0; t <= T1; t++) {
      add(base, 'line', { x1: x(t), x2: x(t), y1: rows.edge - 6, y2: rows.waits + bh + 4, class: 'sv-grid' + (t % 2 ? ' et-minor' : '') });
      if (t % 2 === 0) add(base, 'text', { x: x(t), y: HV - 14, 'text-anchor': 'middle', class: 'sv-tick' }, [String(t)]);
    }
    add(base, 'text', { x: WV - R, y: HV - 1, 'text-anchor': 'end', class: 'sv-axis' }, [it('t'), ' (s)']);
    add(base, 'text', { x: L - 8, y: rows.edge + 16, 'text-anchor': 'end', class: 'sv-axis' }, ['edge (', it('v'), ', ', it('u'), ')']);
    add(base, 'text', { x: L - 8, y: rows.target + 16, 'text-anchor': 'end', class: 'sv-axis' }, ['vertex ', it('u')]);
    add(base, 'text', { x: L - 8, y: rows.waits + 16, 'text-anchor': 'end', class: 'sv-axis' }, ['waits at ', it('v')]);
    var gBlocks = add(base, 'g', {});

    var info = H('div', { class: 'note et-info' });
    var code = V.algo(CODE, { title: 'FindEarliestTraversal (:186-211), shortened', compact: true });
    var cs, trace, nb;

    function blocksRow(list, y) {
      list.forEach(function (I) {
        var a = Math.max(I.b, T0), b = Math.min(I.e, T1);
        if (b <= T0 || a >= T1) return;
        add(gBlocks, 'rect', { x: x(a), y: y, width: x(b) - x(a), height: bh, class: 'sv-safe-fill' });
        add(gBlocks, 'rect', { x: x(a), y: y, width: x(b) - x(a), height: bh, class: 'sv-safe-line' });
      });
      // what is not safe, drawn as a collision block
      var from = T0;
      list.concat([{ b: INF, e: INF }]).forEach(function (I) {
        var a = Math.max(from, T0), b = Math.min(I.b, T1);
        if (b > a) add(gBlocks, 'rect', { x: x(a), y: y + 3, width: x(b) - x(a), height: bh - 6, rx: 2, class: 'sv-coll obs-1' });
        from = I.e;
      });
    }
    function setup() {
      cs = C.traversalCase(st.name);
      trace = C.FindEarliestTraversalTrace(cs.table, cs.edge, 0, st.now);
      nb = C.traversalCaseNeighbors(cs, st.now);
      while (gBlocks.firstChild) gBlocks.removeChild(gBlocks.firstChild);
      blocksRow(cs.table.GetSafeIntervals(0, C.edgeLoc(cs.edge)), rows.edge);
      blocksRow(cs.table.GetSafeIntervals(0, C.V(1)), rows.target);
    }
    function mark(ok, cx, cy) {
      var g = add(over, 'g', { class: ok ? 'sv-ok' : 'sv-no' }), r = 6;
      if (ok) {
        add(g, 'circle', { cx: cx, cy: cy, r: r, class: 'sv-ok-dot' });
        add(g, 'path', { d: 'M' + (cx - r * 0.5) + ',' + cy + 'l' + r * 0.35 + ',' + r * 0.4 + 'l' + r * 0.6 + ',-' + r * 0.8, class: 'sv-ok-tick' });
      } else add(g, 'path', { d: 'M' + (cx - r) + ',' + (cy - r) + 'l' + 2 * r + ',' + 2 * r + 'm0,-' + 2 * r + 'l-' + 2 * r + ',' + 2 * r, class: 'sv-no-x' });
    }
    function outline(I, y) {
      if (!I) return;
      var a = Math.max(I.b, T0), b = Math.min(I.e, T1);
      if (b <= a) return;
      add(over, 'rect', { x: x(a) - 1, y: y - 3, width: x(b) - x(a) + 2, height: bh + 6, rx: 3, class: 'et-found' });
    }
    // the move tried in a pass; earlier passes are drawn thinner and higher, so they do not hide the current one
    function bar(a, b, y, cls, dy) {
      var h = dy ? 4 : 8;
      add(over, 'rect', { x: x(a), y: y + bh / 2 - h / 2 + dy, width: Math.max(2, x(b) - x(a)), height: h, rx: 2, class: cls });
    }

    function drawWaits() {
      if (!nb.waits.length) {
        var right = st.now <= (T0 + T1) / 2;
        add(over, 'text', { x: x(st.now) + (right ? 6 : -6), y: rows.waits + 16, 'text-anchor': right ? 'start' : 'end', class: 'et-small' },
            [nb.immediate ? 'none: the move starts now' : 'none']);
        return;
      }
      nb.waits.forEach(function (w, i) {
        var y = rows.waits + 4 + i * 10;
        add(over, 'line', { x1: x(w.state.b), x2: x(w.state.e), y1: y + 4, y2: y + 4, class: 'et-wait' });
        var cx = x(w.state.e), cy = y + 4, ok = !!w.next, r = 4;
        if (ok) add(over, 'circle', { cx: cx, cy: cy, r: r, class: 'sv-ok-dot' });
        else add(over, 'path', { d: 'M' + (cx - r) + ',' + (cy - r) + 'l' + 2 * r + ',' + 2 * r + 'm0,-' + 2 * r + 'l-' + 2 * r + ',' + 2 * r, class: 'sv-no-x' });
      });
    }

    function render(i) {
      while (over.firstChild) over.removeChild(over.firstChild);
      add(over, 'line', { x1: x(st.now), x2: x(st.now), y1: rows.edge - 12, y2: rows.waits + bh + 4, class: 'sv-now-line' });
      add(over, 'text', { x: x(st.now), y: rows.edge - 15, 'text-anchor': 'middle', class: 'et-small et-now' }, ['now']);
      drawWaits();
      if (i === 0) {
        code.light([1]);
        return { title: 'The robot is at ' + K.sy('v') + ' at ' + st.now + ' s; the move takes ' + K.sy('d') + ' = ' + cs.d + ' s',
                 html: 'The loop looks for the earliest start from now at which the edge is free for the whole move and ' + K.sy('u') + ' is free at the arrival.' };
      }
      for (var k = 0; k < i; k++) {
        var s = trace.steps[k], cur = k === i - 1;
        if (cur) { outline(s.edgeFree, rows.edge); outline(s.targetFree, rows.target); }
        if (s.start === undefined) continue;
        if (cur || s.outcome === 'done') bar(s.start, s.arrival, rows.edge, s.outcome === 'done' ? 'et-move done' : 'et-move', 0);
        else bar(s.start, s.arrival, rows.edge, 'et-move old', -(i - 1 - k) * 5 - 5);
        if (cur || s.outcome === 'done') mark(s.outcome === 'done', x(s.arrival), rows.target + bh / 2);
      }
      var s2 = trace.steps[i - 1];
      code.light(LIT[s2.outcome]);
      var html = 'The edge\'s safe interval found from ' + s2.from + ' s is ' + ivs(s2.edgeFree) + '. ';
      if (s2.outcome === 'no-edge') html += 'None can hold the move from there, so the edge cannot be taken: the loop returns nothing.';
      else {
        html += 'The start becomes ' + s2.start + ' s and the arrival ' + s2.arrival + ' s. ';
        html += 'The safe interval of ' + K.sy('u') + ' found from the arrival is ' + ivs(s2.targetFree) + '. ';
        if (s2.outcome === 'done') html += 'It holds the arrival, so the move is ' + ivs(trace.result) + '.';
        else if (s2.outcome === 'later') html += 'It begins after the arrival, so the start moves to ' + s2.targetFree.b + ' − ' + cs.d + ' = ' + s2.next + ' s and the loop runs again.';
        else html += 'There is none, so the loop returns nothing.';
      }
      return { title: 'Pass ' + i + ' of the loop', html: html };
    }

    function summary() {
      var tr = nb.traversal, out = '<b>What the search does with it.</b> ';
      out += tr ? 'From ' + st.now + ' s the earliest traversal is ' + ivs(tr) + '. ' : 'From ' + st.now + ' s the edge cannot be traversed. ';
      if (nb.immediate) out += 'It starts now, so <code>AddTraversalNeighbors</code> makes the move a successor (:229-231). ';
      else if (tr) out += 'It does not start now, and <code>AddTraversalNeighbors</code> keeps a move only if it does (:229-231). ';
      if (!nb.waits.length) out += '<code>AddWaitForTraversalNeighbors</code> makes no wait: no later safe interval of the edge is long enough (:301-307).';
      else {
        out += '<code>AddWaitForTraversalNeighbors</code> makes ' + nb.waits.length + ' wait' + (nb.waits.length > 1 ? 's' : '') + ' at ' + K.sy('v') +
          ', to the beginning of each later safe interval of the edge (:298-321): ';
        out += nb.waits.map(function (w) {
          return 'to ' + w.state.e + ' s, then the earliest traversal is ' + ivs(w.earliest) + (w.next ? ' (a move follows at once)' : ' (later than the wait\'s end: a dead end)');
        }).join('; ') + '.';
        if (nb.waits.some(function (w) { return !w.next; })) out += ' A dead end, because a move is kept only if it starts when the wait ends, and a wait cannot be followed by a wait (:288-291).';
      }
      return out;
    }

    setup();
    var stepper = V.stepper(fig, { count: trace.steps.length + 1, start: trace.steps.length, render: render });
    function rebuild() {
      setup();
      stepper.setCount(trace.steps.length + 1);
      stepper.go(trace.steps.length);
      info.innerHTML = summary();
    }
    fig.appendChild(stepper.el);
    fig.appendChild(H('div', { class: 'controls' }, [
      K.select('Case', CASES, st.name, function (v) { st.name = v; rebuild(); }),
      K.slider({ label: 'The robot is at ' + K.sy('v') + ' at', min: 0, max: 14, step: 1, value: st.now, unit: 's', on: function (v) { st.now = v; rebuild(); } }).el
    ]));
    fig.appendChild(info);
    fig.appendChild(code.el);
    var leg = V.legend([['safe', 'safe interval'], ['obs1', 'blocked'], ['now', 'now'], ['ok', 'arrival free / a move follows'], ['no', 'arrival blocked / dead end']]);
    leg.appendChild(swatch(function (g) { add(g, 'rect', { x: 1, y: 4, width: 20, height: 8, rx: 3, class: 'et-move' }); }, 'the move being tried'));
    leg.appendChild(swatch(function (g) { add(g, 'rect', { x: 1, y: 2, width: 20, height: 12, rx: 3, class: 'et-found' }); }, 'interval <code>FindSafeInterval</code> returned'));
    leg.appendChild(swatch(function (g) { add(g, 'line', { x1: 1, x2: 21, y1: 8, y2: 8, class: 'et-wait' }); }, 'a wait our code generates'));
    fig.appendChild(leg);
    rebuild();
    K.figCaption(fig, 'One edge from ' + K.sy('v') + ' to ' + K.sy('u') + ' taking 2 s, its safe intervals (top) and those of ' + K.sy('u') +
      ' (middle), as our code\'s table holds them. Each pass of the loop tries a move (blue bar) and checks ' + K.sy('u') + ' at the arrival only. ' +
      'The bottom row shows the waits our code generates at ' + K.sy('v') + ', each ending where a later safe interval of the edge begins. ' +
      'The figure runs the JavaScript model of the C++ in <code>engine-12-code.js</code>, not the C++.');
  };
})(window.SIPP);
