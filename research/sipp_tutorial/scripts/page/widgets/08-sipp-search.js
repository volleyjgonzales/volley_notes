// Figure "sipp-search" (content/08-search.md): the whole SIPP run on the grid world, one expansion per step, and
// the same world searched by A* with a time dimension for comparison. Left: the grid, with the cell being expanded,
// the cells that got a successor or a rejection, and the number of states expanded in each cell so far. Right: the
// cells of the current step as a space-time diagram, so the reader sees which safe interval (or which timestep) a
// state is. Under them: OPEN, the lit lines of the paper's Fig. 4, and at the last step the plan played back.
(function (K) {
  'use strict';
  var S = K.S, H = K.H, E = K.engine, V = K.views, WS = K.worlds;
  var T_HORIZON = 30, T_SHOW = [0, 18];

  K.W['sipp-search'] = function (fig) {
    var W = WS.grid, L = function (v) { return W.configs[v].label; };
    var runs = { sipp: E.sipp(W), time: E.astarTime(W, { T: T_HORIZON }) };
    var st = { mode: 'sipp', pin: null, play: 0, timer: null, i: 0 };
    var tl = runs.sipp.tl, d = null;

    fig.appendChild(H('h4', {}, 'The search: SIPP on the grid world, one expansion at a time'));
    fig.appendChild(H('p', { class: 'lede' }, 'Step through the run. Click a grid cell to add its column to the space-time diagram; ' +
      'switch to A* with a time dimension to compare.'));
    var g = V.gridView(W, { labels: true, cell: 44, onClick: function (c) { st.pin = st.pin === c.v ? null : c.v; stepper.go(stepper.index()); } });
    g.svg.classList.add('ss-grid');
    fig.appendChild(g.svg);
    var stHolder = S('svg', { class: 'ss-st', viewBox: '0 0 10 10' });
    fig.appendChild(stHolder);

    // ---------------------------------------------------------------- helpers
    function stateHtml(o) {
      return st.mode === 'sipp' ? V.stateName(W, o.v, o.j) + ' = ' + E.fmtInterval(tl[o.v].safe[o.j]) : '(' + L(o.v) + ', ' + o.t + ')';
    }
    function trace() { return runs[st.mode].trace; }
    // g before an improvement: the last value this state was given before step i
    function oldG(key, i) {
      var tr = trace(), gOld = null;
      for (var k = 0; k < i; k++) tr[k].updates.forEach(function (u) { if (u.key === key && (u.status === 'new' || u.status === 'improved')) gOld = u.g; });
      return gOld;
    }
    function columnsFor(e) {
      if (e.goal) {
        var cols = [];
        runs[st.mode].plan.points.forEach(function (p) { if (cols.indexOf(p.v) < 0) cols.push(p.v); });
        return cols;
      }
      var set = [e.state.v].concat(W.out[e.state.v].map(function (m) { return m.u; }));
      if (st.pin !== null && set.indexOf(st.pin) < 0) set.push(st.pin);
      return set.sort(function (a, b) { return W.configs[a].x - W.configs[b].x || W.configs[a].y - W.configs[b].y; });
    }
    function newST(cols, goal) {
      var nd = V.spaceTime(W, { columns: cols, t: T_SHOW, intervalLabels: 'none', startGoal: true,
        ariaLabel: 'Space-time diagram of the cells involved in this step: one column per cell, time upward' });
      nd.svg.classList.add('ss-st');
      K.sectionC.widen(nd, goal ? 0 : 64);
      var old = fig.querySelector('svg.ss-st');
      old.parentNode.replaceChild(nd.svg, old);
      return nd;
    }
    function dot(v, t, cls, r) {
      if (!d.has(v) || t > d.tMax) return;
      d.layer('state').appendChild(S('circle', { cx: d.x(v), cy: d.y(t), r: r || 3.2, class: cls }));
    }

    // ---------------------------------------------------------------- one step
    function render(i) {
      st.i = i;
      stopPlay();
      var tr = trace(), e = tr[i], run = runs[st.mode], sipp = st.mode === 'sipp';
      var items = e.successors ? e.successors.items : [];
      // the grid
      g.clearHighlights();
      var count = {};
      for (var k = 0; k <= i; k++) count[tr[k].state.v] = (count[tr[k].state.v] || 0) + 1;
      for (k = 0; k < i; k++) g.highlight(tr[k].state.v, 'seen');
      var byCell = {};
      e.updates.forEach(function (u) { if (u.status === 'new' || u.status === 'improved') byCell[u.v] = 'ok'; });
      items.forEach(function (it) { if (it.status !== 'ok' && it.status !== 'horizon' && !byCell[it.u]) byCell[it.u] = 'no'; });
      Object.keys(byCell).forEach(function (v) { if (+v !== e.state.v || !e.goal) g.highlight(+v, byCell[v]); });
      g.highlight(e.state.v, 'expand');
      g.badges(count);
      if (e.goal) { g.robotAt(null); g.setPath(run.plan.points); setPlay(0); }
      else { g.setPath(null); g.robotAt(e.state.v); g.setTime(e.t); }
      playRow.hidden = !e.goal;
      // the space-time diagram of the cells involved
      d = newST(columnsFor(e), e.goal);
      var tt = code.el.querySelector('.algo-title');
      if (tt) tt.textContent = sipp ? 'A* with safe intervals (the paper\'s Fig. 4)' : 'The same loop over the states (v, t)';
      if (e.goal) {
        d.path(run.plan.points);
        d.state(e.state.v, sipp ? e.state.j : E.safeIndexAt(tl[e.state.v], e.t), e.t, { label: false });
        d.now(0);
      } else {
        // states expanded before, in these columns
        for (k = 0; k < i; k++) {
          var p = tr[k].state;
          if (!d.has(p.v)) continue;
          if (sipp) {
            var I = tl[p.v].safe[p.j], y0 = d.y(Math.min(I.b, d.tMax)) - d.rowH / 2, y1 = d.y(Math.max(I.a, d.tMin)) + d.rowH / 2;
            if (I.a <= d.tMax) d.layer('lattice').appendChild(S('rect', { x: d.x(p.v) - d.colW / 2 + 3, y: y0, width: d.colW - 6, height: y1 - y0, rx: 3, class: 'ss-seen' }));
            dot(p.v, tr[k].t, 'ss-seen-dot');
          } else dot(p.v, p.t, 'ss-seen-dot');
        }
        if (sipp) K.sectionC.drawExpansion(d, e.successors, { short: true, inside: true });
        else {
          dot(e.state.v, e.t, 'sv-state-dot', 5);
          d.layer('state').appendChild(S('text', { x: d.x(e.state.v), y: d.y(e.t) + 17, 'text-anchor': 'middle', class: 'sv-state-t halo' }, ['t = ' + e.t]));
          items.forEach(function (it) {
            if (it.status === 'horizon') return;
            var ok = it.status === 'ok';
            d.successor(it.u, it.tPrime, ok, '', { from: { v: e.state.v, t: e.t, d: it.d } });   // the caption gives the reasons
          });
        }
      }
      // OPEN
      var rows = e.open.slice(0, 6).map(function (o, n) {
        var u = e.updates.filter(function (x) { return x.key === o.key && (x.status === 'new' || x.status === 'improved'); })[0];
        return '<tr' + (n === 0 ? ' class="ss-next"' : '') + '><td>' + stateHtml(o) + (u ? ' <span class="ss-tag ' + u.status + '">' + u.status + '</span>' : '') +
          '</td><td>' + o.t + '</td><td>' + o.g + '</td><td>' + o.h + '</td><td>' + o.f + '</td></tr>';
      });
      openT.innerHTML = '<thead><tr><th>OPEN after this step, best first</th><th>' + K.sy('t') + '</th><th>' + K.sy('g') + '</th><th>' + K.sy('h') + '</th><th>' + K.sy('f') + '</th></tr></thead><tbody>' +
        (rows.length ? rows.join('') : '<tr><td colspan="5">empty</td></tr>') +
        (e.open.length > 6 ? '<tr><td colspan="5">and ' + (e.open.length - 6) + ' more</td></tr>' : '') + '</tbody>';
      // pseudo-code
      var changed = e.updates.some(function (u) { return u.status === 'new' || u.status === 'improved'; });
      var lines = e.goal ? [3, 4] : [3, 4, 5, 6].concat(e.updates.some(function (u) { return u.status === 'new'; }) ? [7, 8] : [], changed ? [9, 10, 11, 12, 13] : [9]);
      code.light(i === 0 ? [1, 2].concat(lines) : lines);
      soFar.v.innerHTML = (i + 1) + ' <small>of ' + tr.length + '</small>';
      // caption
      var title = 'Expansion ' + e.n + ': ' + stateHtml(e.state) + ', ' + K.sy('t') + (sipp ? '(s)' : '') + ' = ' + e.t + ', ' + K.sy('g') + ' = ' + e.g + ', ' +
        K.sy('h') + ' = ' + e.h + ', ' + K.sy('f') + ' = ' + e.f;
      if (e.goal) {
        var pl = run.plan, waits = pl.steps.filter(function (s) { return s.kind === 'wait'; });
        return { title: title, html: (sipp ? 'This state is the goal cell in a safe interval that never ends, so the robot can stay: the search stops (line 3). '
          : 'The goal cell at a time from which it stays safe: the search stops. ') +
          'The plan is read back from the chain of parents and arrives at ' + K.sy('t') + ' = ' + pl.arrival + ', with ' +
          waits.map(function (s) { return 'a wait at ' + L(s.v) + ' from ' + s.t0 + ' to ' + s.t1; }).join(' and ') +
          '. Press Play under the table to run it.' };
      }
      var parts = [];
      e.updates.forEach(function (u) {
        var what = u.status === 'new' ? 'new' : u.status === 'improved' ? 'improved: ' + K.sy('g') + ' ' + oldG(u.key, i) + ' → ' + u.g + ', so its time is lowered to ' + u.t + ' (updateTime)'
          : u.status === 'closed' ? 'already expanded' : 'not better than its ' + K.sy('g') + ' = ' + u.g;
        var it = u.item;
        parts.push(stateHtml(u) + ' at ' + K.sy('t') + '′ = ' + u.offered.t + (it.w ? ' (wait ' + it.w + ')' : '') + ': ' + what);
      });
      var rej = items.filter(function (it) { return it.status !== 'ok' && it.status !== 'horizon'; }).map(function (it) {
        var s = sipp ? V.stateName(W, it.u, it.j) : '(' + L(it.u) + ', ' + it.tPrime + ')';
        if (it.status === 'window') return s + ' out of the window';
        var cs = sipp ? it.conflicts[0].conflicts : it.conflicts;
        return s + (cs.every(function (c) { return c.kind === 'swap'; }) ? ' (swap)' : ' (collision)');
      });
      return { title: title, html: (parts.length ? 'Successors: ' + parts.join('; ') + '. ' : 'No successor passes. ') +
        (rej.length ? 'Rejected: ' + rej.join(', ') + '.' : '') };
    }

    // ---------------------------------------------------------------- controls
    var openT = H('table', { class: 'readout ss-open' });
    var code = V.algo(V.PSEUDO.sipp, { title: 'A* with safe intervals (the paper\'s Fig. 4)', compact: true });
    var cS = K.card('SIPP expands'), cT = K.card('A* with time expands'), soFar = K.card('Expanded so far');
    var playRow = H('div', { class: 'ss-play' });
    var playB = H('button', { type: 'button', class: 'btn' }, 'Play');
    var stepper = V.stepper(fig, { count: trace().length, render: render });
    fig.appendChild(stepper.el);
    var modeSel = K.select('Search', [['sipp', 'SIPP: states (v, I)'], ['time', 'A* with time: states (v, t), T = ' + T_HORIZON]], 'sipp', function (v) {
      var frac = st.i / Math.max(1, trace().length - 1);
      st.mode = v;
      stepper.setCount(trace().length);
      stepper.go(Math.round(frac * (trace().length - 1)));
    });
    var cards = H('div', { class: 'cards' });
    cS.v.innerHTML = runs.sipp.stats.expanded + ' <small>states</small>';
    cT.v.innerHTML = runs.time.stats.expanded + ' <small>states</small>';
    [cS, cT, soFar].forEach(function (c) { cards.appendChild(c.el); });
    fig.appendChild(H('div', { class: 'controls' }, [modeSel]));
    fig.appendChild(cards);
    // playback of the plan, at the last step
    var playSl = K.slider({ label: 'Plan time ' + K.sy('t'), min: 0, max: runs.sipp.cost + 1, step: 0.05, value: 0, digits: 2, on: function (v) { stopPlay(); setPlay(v); } });
    playB.addEventListener('click', function () {
      if (st.timer) { stopPlay(); return; }
      var end = runs[st.mode].cost + 1;
      if (st.play >= end) setPlay(0);
      playB.textContent = 'Pause';
      st.timer = setInterval(function () { if (st.play >= end) { stopPlay(); return; } setPlay(Math.min(end, Math.round((st.play + 0.05) * 100) / 100)); }, 40);
    });
    var stepB = H('button', { type: 'button', class: 'btn', onclick: function () { stopPlay(); setPlay(Math.min(runs[st.mode].cost + 1, Math.floor(st.play) + 1)); } }, 'Step');
    var resetB = H('button', { type: 'button', class: 'btn', onclick: function () { stopPlay(); setPlay(0); } }, 'Reset');
    playRow.appendChild(H('div', { class: 'controls' }, [playSl.el]));
    playRow.appendChild(H('div', { class: 'row' }, [playB, stepB, resetB]));
    function setPlay(t) {
      st.play = t; playSl.set(t); g.setTime(t);
      if (d && trace()[st.i].goal) { d.clear('now'); d.clear('robot'); d.now(t); var p = where(runs[st.mode].plan.points, t); if (p) d.robot(p.v, p.t); }
    }
    // the robot on the space-time diagram: at a configuration, or between two during a move
    function where(points, t) {
      for (var n = 1; n < points.length; n++) {
        var a = points[n - 1], b = points[n];
        if (t <= b.t) return t - a.t < (b.t - a.t) / 2 || a.v === b.v ? { v: a.v, t: Math.min(t, d.tMax) } : { v: b.v, t: Math.min(t, d.tMax) };
      }
      var l = points[points.length - 1];
      return { v: l.v, t: Math.min(t, d.tMax) };
    }
    function stopPlay() { if (st.timer) clearInterval(st.timer); st.timer = null; playB.textContent = 'Play'; }
    fig.appendChild(playRow);
    fig.appendChild(H('div', { class: 'ss-tablewrap' }, [openT]));
    fig.appendChild(code.el);
    fig.appendChild(V.legend([['expand', 'cell being expanded'], ['okcell', 'gets a new or better state'], ['nocell', 'no new or better state'],
      ['seen', 'expanded before (the number: how many states)'], ['state', 'state expanded'], ['window', 'reach window'], ['ok', 'successor'], ['no', 'rejected'],
      ['path', 'the plan'], ['obs1', 'obstacle 1'], ['obs2', 'obstacle 2']]));
    stepper.go(0);
    K.figs = K.figs || {};
    K.figs['sipp-search'] = {
      go: function (i) { stepper.go(i); }, last: function () { stepper.go(trace().length - 1); },
      mode: function (m) { modeSel.querySelector('select').value = m; modeSel.querySelector('select').dispatchEvent(new Event('change')); },
      play: function (t) { setPlay(t); }, pin: function (label) { st.pin = E.findConfig(W, label); stepper.go(stepper.index()); },
      count: function () { return trace().length; }
    };
    K.figCaption(fig, 'The run of <code>engine.sipp()</code> on the grid world, replayed from its trace. On the grid, the orange cell is being expanded, ' +
      'the blue tint marks cells expanded before, and the corner number counts the states expanded in that cell so far. The space-time diagram next to it ' +
      'shows the same step with time: one column for the expanded cell and each of its neighbours (and the cell you clicked), the orange box around the safe interval ' +
      'that the state is, the reach windows and the successors, and in pale blue the states of these cells expanded before. With A* and time, a state is one dot, ' +
      'one timestep, and the same cell is expanded again and again. At the last step the columns are the cells of the plan, and its line shows the waits as vertical runs.');
  };
})(window.SIPP);
