// Figure "prioritized" (content/11-many-robots.md): prioritized planning with SIPP. Three robots in a corridor with
// two bays (worlds11.bays()); the reader chooses the order, steps through the robots one at a time and drags the
// time. Each robot is planned by engine.sipp() in a world where the robots before it are moving obstacles
// (engine-11-prioritized.js).
(function (K) {
  'use strict';
  var H = K.H, E = K.engine, V = K.views, PR = K.prioritized;

  K.W['prioritized'] = function (fig) {
    var B = K.worlds11.bays(), W = B.world, robots = B.robots, T_MAX = 12;
    var lab = function (v) { return W.configs[v].label; };
    var cols = ['a1', 'b1', 'c1', 'c0', 'd1', 'e1', 'e0', 'f1', 'g1'].map(function (l) { return E.findConfig(W, l); });
    var orders = PR.orders(robots.length), all = {}, g = null, d = null;
    orders.forEach(function (o) { all[o.join()] = PR.plan(W, robots, o); });
    var best = Math.min.apply(null, orders.map(function (o) { return all[o.join()].total; }));
    var st = { order: '0,1,2', i: 0, t: 0 };
    function oname(o) { return o.map(function (i) { return robots[i].k; }).join(', '); }

    fig.appendChild(H('h4', {}, 'Prioritized planning: three robots, one corridor, two bays'));
    fig.appendChild(H('p', { class: 'lede' }, 'Choose the order, step through the robots one at a time, and drag the time to watch them move.'));
    var gridHolder = H('div', {}), stHolder = H('div', {}), table = H('table', { class: 'readout pr-table' });
    fig.appendChild(gridHolder);
    var stepper = V.stepper(fig, { count: robots.length, render: function (i) { st.i = i; return render(); } });
    fig.appendChild(stepper.el);
    fig.appendChild(stHolder);
    var orderSel = K.select('Order of planning', orders.map(function (o) { return [o.join(), 'robot ' + oname(o).replace(/, /g, ', then robot ')]; }), st.order,
                            function (v) { st.order = v; stepper.stop(); stepper.go(0); });
    var timeS = K.slider({ label: 'Time ' + K.sy('t'), min: 0, max: T_MAX, step: 0.05, value: 0, digits: 2, on: function (v) { st.t = v; showTime(); } });
    fig.appendChild(H('div', { class: 'controls' }, [orderSel, timeS.el]));
    fig.appendChild(table);
    fig.appendChild(V.legend([['robot', 'the robot being planned (R)'], ['path', 'its plan'], ['goal', 'its goal (G)'],
      ['obs1', 'robot 1, once planned'], ['obs2', 'robot 2, once planned'], ['obs3', 'robot 3, once planned'], ['safe', 'safe interval'], ['now', 'the time on the slider']]));

    function showTime() {
      if (g) g.setTime(st.t);
      if (d) { d.clear('now'); d.now(Math.round(st.t)); }
    }

    function render() {
      var res = all[st.order], run = res.runs[st.i];
      while (gridHolder.firstChild) gridHolder.removeChild(gridHolder.firstChild);
      while (stHolder.firstChild) stHolder.removeChild(stHolder.firstChild);
      var title, html;
      if (!run) {
        // a robot after the one that failed: it is never planned
        var failed = res.runs[res.failedAt].robot;
        title = 'R' + robots[res.order[st.i]].name.slice(1) + ' is not planned';
        html = 'Planning stopped at ' + failed.name + ', which found no plan.';
        g = null; d = null;
        gridHolder.appendChild(H('p', { class: 'note' }, title + '.'));
        renderTable();
        return { title: title, html: html };
      }
      var Wi = run.world, r = run.result;
      g = V.gridView(Wi, { labels: true, cell: 46, ariaLabel: 'The corridor a1 to g1 with the bays c0 and e0, the robots planned before ' + run.robot.name + ', and its plan.' });
      gridHolder.appendChild(g.svg);
      g.setPath(r.found ? r.plan.points : null);
      d = V.spaceTime(Wi, { columns: cols, t: [0, T_MAX], intervalLabels: 'none',
        ariaLabel: 'Space-time diagram for ' + run.robot.name + ': the cells across, time upward; the robots planned before it carve its timelines.' });
      stHolder.appendChild(d.svg);
      if (r.found) d.path(r.plan.points);
      showTime();
      var before = res.runs.slice(0, st.i).map(function (x) { return x.robot; });
      title = 'R' + run.robot.name.slice(1) + ', planned ' + ['first', 'second', 'third'][st.i] + ': from ' + lab(run.robot.start) + ' to ' + lab(run.robot.goal);
      html = (before.length ? 'It plans around ' + before.map(function (x) { return x.name; }).join(' and ') +
        ', each a moving obstacle that stays at its goal once there. ' : 'Nothing is planned before it: it plans as if alone. ');
      if (r.found) {
        var waits = E.stepsOf(r.plan.points).filter(function (s) { return s.kind === 'wait'; });
        var alone = E.sipp(PR.worldFor(W, run.robot, []), { trace: false }).cost;
        html += 'It arrives at ' + K.sy('t') + ' = ' + r.plan.arrival + (r.plan.arrival > alone ? ' (alone it would arrive at ' + alone + ')' : ', as fast as alone') +
          (waits.length ? ', waiting at ' + waits.map(function (s) { return lab(s.v) + ' from ' + s.t0 + ' to ' + s.t1; }).join(' and ') : '') + '.';
      } else {
        var parked = before.map(function (x) {
          var p = res.runs.filter(function (y) { return y.robot === x; })[0].result.plan;
          return x.name + ' stays at ' + lab(x.goal) + ' from ' + p.arrival;
        });
        if (parked.length) parked[0] = parked[0].charAt(0).toUpperCase() + parked[0].slice(1);
        var nb = Wi.out[run.robot.start].map(function (m) { return lab(m.u); });
        html += '<b class="pr-no">No plan.</b> ' + parked.join(' and ') + '. ' + lab(run.robot.start) + ' leads only to ' + nb.join(' and ') +
          ', so the robot must get past every robot ahead of it before they stop, and there is no free cell in which to let them by.';
      }
      renderTable();
      return { title: title, html: html };
    }

    function renderTable() {
      table.innerHTML = '<tr><td>Order</td><td>arrivals of robots 1, 2, 3</td><td>sum</td><td>verdict</td></tr>' + orders.map(function (o) {
        var r = all[o.join()], arr = robots.map(function (rb) {
          var x = r.runs.filter(function (y) { return y.robot === rb; })[0];
          return x && x.result.found ? String(x.result.plan.arrival) : x ? 'none' : 'not planned';
        });
        var verdict = !r.ok ? 'fails: ' + r.runs[r.failedAt].robot.name + ' has no plan' : r.total === best ? 'best' : 'worse by ' + (r.total - best);
        return '<tr class="' + (o.join() === st.order ? 'on' : '') + '"><td>' + oname(o) + '</td><td>' + arr.join(', ') + '</td><td>' +
          (r.ok ? r.total : 'none') + '</td><td>' + verdict + '</td></tr>';
      }).join('');
    }

    stepper.go(0);
    K.figCaption(fig, 'Robot 1 goes from a1 to f1, robot 3 from g1 to b1, against it, and robot 2 from d1 into the bay c0, where it stays. ' +
      'Each robot is planned with <code>engine.sipp()</code>; the robots planned before it are moving obstacles in its colour that stay at their goals, ' +
      'and the robots after it do not exist for it. The grid is the world at the time on the slider; below it, the space-time diagram of the robot being planned, ' +
      'with the bays drawn beside the corridor cell they open onto (a move between two columns that are not neighbours on the grid passes over the column between them). ' +
      'The table compares the six orders: three of them add up to the best sum, one is worse, two fail although a plan for all three exists.');
  };
})(window.SIPP);
