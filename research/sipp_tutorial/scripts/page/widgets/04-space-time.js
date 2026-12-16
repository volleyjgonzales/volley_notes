// Figure "space-time" (content/04-space-time.md): the corridor as a space-time graph, one node per (cell, timestep),
// and A* with a time dimension (engine.astarTime) stepped through on it. The reader steps the search, changes the
// horizon T and sees the counts and the outcome change, and can draw the plan of a search that checks only the two
// ends of each move (engine-04-space-time.js), which walks through the walker. Under the step controls the two lists
// of the search are written out as they are after the step shown: OPEN in the order A* takes states from it, and
// CLOSED with the latest expansion first. Both come from the trace of astarTime; pointing at a row rings its state.
(function (K) {
  'use strict';
  var S = K.S, H = K.H, E = K.engine, V = K.views, WS = K.worlds, X = K.engine04;
  var T_TOP = 28;

  K.W['space-time'] = function (fig) {
    var W = WS.corridor, nV = W.configs.length;
    var lab = function (v) { return W.configs[v].label; };
    var st = { T: 24, r: null, ends: false };

    fig.appendChild(H('h4', {}, 'The corridor as a space-time graph, searched by A* with a time dimension'));
    fig.appendChild(H('p', { class: 'lede' }, 'A column is a cell, up is later, each dot is a state. Step the search and watch it spread and its two lists change; change the horizon.'));
    var d = V.spaceTime(W, { t: [0, T_TOP], intervalLabels: 'none',
      ariaLabel: 'Space-time diagram of the corridor: ten cells across, time from 0 to ' + T_TOP + ' upward, a node for every free cell and timestep, and the states the search has reached.' });
    fig.appendChild(d.svg);
    var x0 = d.x(d.columns[0]) - d.colW / 2, x1 = d.x(d.columns[d.columns.length - 1]) + d.colW / 2;
    var cGen = K.card('States generated'), cExp = K.card('States expanded'), cN = K.card(K.sy('N', 'time') + ' = |' + K.sy('V') + '| · ' + K.sy('T')),
        cRes = K.card('Result');
    var endsNote = H('p', { class: 'note' });
    // The two lists of the search. They exist before the step controls, which draw step 0 as soon as they are made.
    var openHead = H('div', { class: 'st-list-h' }), closedHead = H('div', { class: 'st-list-h' });
    var openT = H('table', { class: 'readout st-list' }), closedT = H('table', { class: 'readout st-list' });
    var openScroll = H('div', { class: 'st-scroll', tabindex: '0', role: 'group', 'aria-label': 'OPEN, best first' }, [openT]);
    var closedScroll = H('div', { class: 'st-scroll', tabindex: '0', role: 'group', 'aria-label': 'CLOSED, latest first' }, [closedT]);
    var lists = H('div', { class: 'st-lists' }, [
      H('div', { class: 'st-listbox' }, [openHead, openScroll]), H('div', { class: 'st-listbox' }, [closedHead, closedScroll])]);
    lists.addEventListener('pointerover', function (ev) {
      var tr = ev.target.closest ? ev.target.closest('tr[data-v]') : null;
      d.clear('now');
      if (tr) circle('now', +tr.getAttribute('data-v'), +tr.getAttribute('data-t'), 8, 'st-ring');
    });
    lists.addEventListener('pointerleave', function () { d.clear('now'); });
    st.r = E.astarTime(W, { T: st.T });
    var stepper = V.stepper(fig, { count: st.r.trace.length + 1, render: render, interval: 450 });
    fig.appendChild(stepper.el);
    fig.appendChild(lists);

    var horizon = K.slider({ label: 'Horizon ' + K.sy('T') + ' (timesteps)', min: 10, max: T_TOP, step: 1, value: st.T, on: function (v) { st.T = v; run(true); } });
    var endsId = 'cb' + Math.random().toString(36).slice(2, 8);
    var endsBox = H('input', { type: 'checkbox', id: endsId });
    endsBox.addEventListener('change', function () { st.ends = endsBox.checked; stepper.go(stepper.index()); });
    fig.appendChild(H('div', { class: 'controls' }, [horizon.el,
      H('div', { class: 'ctl' }, [H('label', { for: endsId }, 'Also draw the plan of a search that checks only the two ends of each move'), endsBox])]));
    fig.appendChild(endsNote);

    fig.appendChild(H('div', { class: 'cards' }, [cGen.el, cExp.el, cN.el, cRes.el]));

    fig.appendChild(H('div', { class: 'legend sv-legend' }, [
      sw('node', 'free (cell, timestep): a state'), sw('open', 'reached, in OPEN'), sw('closed', 'expanded, in CLOSED'),
      sw('cur', 'expanded in this step'), sw('safe', 'cell free'), sw('obs1', 'walker (1)'), sw('obs2', 'crosser at 7 (2)'),
      sw('obs3', 'crosser at 4 (3)'), sw('path', 'plan: vertical = wait, slanted = move'), sw('alt', 'plan that checks only the ends'), sw('swap', 'a swap'),
      sw('horizon', 'horizon ' + K.sy('T') + ': no state above it')]));

    function sw(kind, html) {
      var s = S('svg', { viewBox: '0 0 22 16', width: 22, height: 16, class: 'sv-sw', 'aria-hidden': 'true' });
      var a = function (tag, at) { s.appendChild(S(tag, at)); };
      if (kind === 'node') a('circle', { cx: 11, cy: 8, r: 2.6, class: 'sv-node' });
      else if (kind === 'open') a('circle', { cx: 11, cy: 8, r: 4, class: 'st-open' });
      else if (kind === 'closed') a('circle', { cx: 11, cy: 8, r: 4, class: 'st-closed' });
      else if (kind === 'cur') a('circle', { cx: 11, cy: 8, r: 5, class: 'sv-state-dot' });
      else if (kind === 'safe') { a('rect', { x: 1, y: 2, width: 20, height: 12, class: 'sv-safe-fill' }); a('rect', { x: 1, y: 2, width: 20, height: 12, class: 'sv-safe-line' }); }
      else if (/^obs/.test(kind)) a('rect', { x: 1, y: 2, width: 20, height: 12, rx: 2, class: 'sv-coll ' + V.obsClass(+kind.slice(3)) });
      else if (kind === 'path') a('polyline', { points: '2,14 8,14 8,8 20,2', class: 'sv-path-line' });
      else if (kind === 'alt') { var g = S('g', { class: 'sv-path alt' }); g.appendChild(S('polyline', { points: '2,14 20,2', class: 'sv-path-line' })); s.appendChild(g); }
      else if (kind === 'swap') a('path', { d: 'M5,2l12,12m0,-12l-12,12', class: 'sv-no-x' });
      else if (kind === 'horizon') { a('rect', { x: 1, y: 1, width: 20, height: 7, class: 'st-shade' }); a('line', { x1: 1, x2: 21, y1: 8, y2: 8, class: 'st-horizon' }); }
      return H('span', {}, [s, H('span', { html: html })]);
    }

    function circle(layer, v, t, r, cls) { d.layer(layer).appendChild(S('circle', { cx: d.x(v), cy: d.y(t), r: r, class: cls })); }

    // The free nodes up to the horizon, the shade above it and the horizon line.
    function drawGraph() {
      d.clear('lattice');
      var L = d.layer('lattice'), yH = d.y(Math.min(st.T, T_TOP)) - d.rowH / 2;
      if (st.T < T_TOP) {
        L.appendChild(S('rect', { x: x0, y: d.y(T_TOP) - d.rowH / 2 - 2, width: x1 - x0, height: yH - (d.y(T_TOP) - d.rowH / 2 - 2), class: 'st-shade' }));
      }
      L.appendChild(S('line', { x1: x0 - 4, x2: x1, y1: yH, y2: yH, class: 'st-horizon' }));
      var tx = S('text', { x: x1 - 3, y: yH - 4, 'text-anchor': 'end', class: 'st-horizon-t halo' });
      tx.appendChild(S('tspan', { 'font-style': 'italic' }, ['T']));
      tx.appendChild(S('tspan', {}, [' = ' + st.T]));
      L.appendChild(tx);
      d.columns.forEach(function (v) {
        for (var t = W.t0; t <= W.t0 + st.T && t <= T_TOP; t++) {
          if (E.safeIndexAt(d.tl[v], t) >= 0) circle('lattice', v, t, 2, 'sv-node');
        }
      });
    }

    function run(toEnd) {
      st.r = E.astarTime(W, { T: st.T });
      drawGraph();
      cN.v.innerHTML = String(nV * st.T) + ' <small>= ' + nV + ' · ' + st.T + '</small>';
      cRes.v.innerHTML = st.r.found ? 'arrive ' + st.r.cost : 'no plan';
      stepper.setCount(st.r.trace.length + 1);
      if (toEnd) stepper.go(st.r.trace.length);
    }

    function itemText(it) {
      var to = it.wait ? 'wait at ' + lab(it.u) : 'move to ' + lab(it.u);
      if (it.status === 'ok') return to + ': (' + lab(it.u) + ', ' + it.tPrime + ')' + (it.update && it.update !== 'new' ? ' already reached' : '');
      if (it.status === 'horizon') return to + ': past the horizon';
      var c = it.conflicts[0];
      return to + ': <span class="st-no">' + (c.kind === 'swap' ? 'swaps with obstacle ' + c.k : 'obstacle ' + c.k + ' is at ' + lab(c.at) + ' at ' + c.t) + '</span>';
    }

    var LIST_HEAD = '<thead><tr><th>#</th><th>state (cell, ' + K.sy('t') + ')</th><th>' + K.sy('g') + '</th><th>' + K.sy('h') +
      '</th><th>' + K.sy('f') + '</th></tr></thead>';
    function listRow(n, s, cls, tag) {
      return '<tr' + (cls ? ' class="' + cls + '"' : '') + ' data-v="' + s.v + '" data-t="' + s.t + '"><td>' + n + '</td><td>(' + lab(s.v) + ', ' + s.t + ')' +
        (tag ? ' <span class="st-tag ' + tag[0] + '">' + tag[1] + '</span>' : '') + '</td><td>' + s.g + '</td><td>' + s.h + '</td><td>' + s.f + '</td></tr>';
    }
    function emptyRow(text) { return '<tr class="st-empty"><td colspan="5">' + text + '</td></tr>'; }
    function plural(n) { return n + (n === 1 ? ' state' : ' states'); }

    // OPEN and CLOSED as they are after step i. OPEN is in the order of the search (engine.js: smallest f, then
    // smallest h, then the older state), so its first row is the state the next step expands. CLOSED is the
    // expansions so far, latest first, so the row that left the top of OPEN in this step is at the top of CLOSED.
    function drawLists(i, open, e, done) {
      var tr = st.r.trace, fresh = {};
      if (e) e.updates.forEach(function (u) { if (u.status === 'new') fresh[u.key] = true; });
      var stopped = done && (st.r.found || !open.length);
      openHead.innerHTML = '<strong>OPEN: ' + plural(open.length) + '</strong> <small>best first: smallest ' + K.sy('f') +
        ', then smallest ' + K.sy('h') + ', then the older state</small>';
      openT.innerHTML = LIST_HEAD + '<tbody>' + (open.length ? open.map(function (s, n) {
        var next = n === 0 && !stopped;
        return listRow(n + 1, s, next ? 'st-next' : '', next ? ['next', 'next'] : fresh[s.key] ? ['new', 'new'] : null);
      }).join('') : emptyRow('empty: nothing is left to expand')) + '</tbody>';
      closedHead.innerHTML = '<strong>CLOSED: ' + plural(i) + '</strong> <small>latest expansion first; # is the order of expansion</small>';
      var rows = [];
      for (var k = i - 1; k >= 0; k--) {
        var c = tr[k];
        rows.push(listRow(c.n, { v: c.state.v, t: c.state.t, g: c.g, h: c.h, f: c.f }, k === i - 1 ? 'st-cur' : '',
          k === i - 1 ? (c.goal ? ['goal', 'goal'] : ['cur', 'this step']) : null));
      }
      closedT.innerHTML = LIST_HEAD + '<tbody>' + (rows.length ? rows.join('') : emptyRow('empty: nothing has been expanded')) + '</tbody>';
      openScroll.scrollTop = 0; closedScroll.scrollTop = 0;
    }

    // Step 0 is the search before its first expansion; step i shows the state after expansion i.
    function render(i) {
      var tr = st.r.trace, e = i > 0 ? tr[i - 1] : null;
      ['marks', 'path', 'robot', 'now'].forEach(function (n) { d.clear(n); });
      var h0 = st.r.h[W.start];
      var open = e ? e.open : [{ key: W.start + '@' + W.t0, v: W.start, t: W.t0, g: 0, h: h0, f: h0 }];
      for (var k = 0; k < i; k++) circle('marks', tr[k].state.v, tr[k].state.t, 4, 'st-closed');
      open.forEach(function (n) { circle('marks', n.v, n.t, 4, 'st-open'); });
      if (e) circle('robot', e.state.v, e.state.t, 5.5, 'sv-state-dot');
      var done = i === tr.length;
      drawLists(i, open, e, done);
      if (done && st.r.found) d.path(st.r.plan.points);
      endsNote.innerHTML = '';
      if (st.ends) {
        var alt = X.astarTimeEndsOnly(W, { T: st.T });
        if (!alt.found) endsNote.innerHTML = 'The search that checks only the two ends finds no plan by ' + K.sy('t') + ' = ' + st.T + ' either.';
        else {
          d.path(alt.plan.points, { cls: 'sv-path alt' });
          var sws = X.swapsOf(W, alt.plan.points);
          sws.forEach(function (s) {
            // the cross sits where the two lines cross: halfway along the move, between two timesteps
            var cx = (d.x(s.v) + d.x(s.u)) / 2, cy = d.y(s.t + 0.5), r = Math.min(7, d.rowH * 0.42);
            d.layer('marks').appendChild(S('path', { d: 'M' + (cx - r) + ',' + (cy - r) + 'l' + 2 * r + ',' + 2 * r + 'm0,-' + 2 * r + 'l-' + 2 * r + ',' + 2 * r, class: 'sv-no-x' }));
          });
          endsNote.innerHTML = 'The dashed plan checks only the two ends of each move and arrives at ' + K.sy('t') + ' = ' + alt.cost +
            (sws.length ? '. At the red cross it ' + sws.map(function (s) {
              return 'goes from cell ' + lab(s.v) + ' to cell ' + lab(s.u) + ' between ' + s.t + ' and ' + (s.t + 1) + ' while obstacle ' + s.k + ' goes the other way';
            }).join(', and ') + ': both ends are free, and the two pass through each other.' : ', without a swap.');
        }
      }
      cExp.v.textContent = String(e ? e.closed : 0);
      cGen.v.textContent = String(e ? e.closed + e.open.length : 1);
      if (!e) {
        return { title: 'Before the search: OPEN holds the start (0, 0)',
                 html: 'Each dot is one state (cell, timestep) where the cell is free. The start is cell 0 at ' + K.sy('t') + ' = 0. ' +
                       'Press Next to expand the state in OPEN with the smallest ' + K.sy('f') + ': the first row of the OPEN list below.' };
      }
      var title = 'Expansion ' + e.n + ': state (' + lab(e.state.v) + ', ' + e.state.t + '), ' + K.sy('g') + ' = ' + e.g + ', ' + K.sy('h') + ' = ' + e.h + ', ' + K.sy('f') + ' = ' + e.f;
      if (e.goal) {
        var waits = E.stepsOf(st.r.plan.points).filter(function (s) { return s.kind === 'wait'; });
        return { title: title, html: 'This is the goal, and nothing will ever come to it again, so the search stops. The plan arrives at ' +
          K.sy('t') + ' = ' + st.r.cost + ' after ' + e.closed + ' expansions' + (waits.length ? ' and waits at ' + waits.map(function (s) {
            return 'cell ' + lab(s.v) + ' from ' + s.t0 + ' to ' + s.t1; }).join(', ') : '') + '.' };
      }
      var html = e.successors.items.map(itemText).join('; ') + '.';
      if (done) html += ' OPEN is now empty: no plan reaches the goal by ' + K.sy('t') + ' = ' + st.T + '. The search has looked at every state it could reach.';
      return { title: title, html: html };
    }

    run(false);
    stepper.go(0);
    K.figCaption(fig, 'The corridor of <code>worlds.js</code> drawn as a space-time diagram. Each column is one cell, 0 to 9; time goes up, one row per timestep. ' +
      'A coloured block is an obstacle being in that cell at that time: the walker (1) comes down the corridor from cell 8 to cell 4 at one cell per timestep, ' +
      'and its moves are the slanted grey line; the two crossers (2, 3) sit in cells 7 and 4 for a few timesteps. A dot is a state of the space-time graph. ' +
      'The search is <code>astarTime</code> of <code>engine.js</code>, replayed one expansion per step. The two lists under the step controls are ' +
      'OPEN and CLOSED after the step shown: OPEN in the order in which the search takes states from it, CLOSED with the latest expansion first. ' +
      'Pointing at a row rings its state in the diagram. The blue line is the plan the search returns: ' +
      'a vertical stretch is a wait, a slanted step is a move. Nothing may be planned above the horizon ' + K.sy('T') + '.');
  };
})(window.SIPP);
