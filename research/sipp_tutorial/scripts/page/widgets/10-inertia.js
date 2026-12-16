// Figure "inertia" (content/10-limits.md): Ali and Yakovlev's Statement 1 and Fig. 2. A robot on the row A to D
// that must accelerate and decelerate, and can wait only at rest. The reader picks the planner (classic SIPP or
// SIPP-IP) and when C becomes free, and steps through the search. Everything is computed by engine-10-kino.js on
// worlds10.kino() (worlds-10-limits.js).
(function (K) {
  'use strict';
  var S = K.S, H = K.H, E = K.engine, V = K.views, KI = K.kino, WS = K.worlds10;
  var T_MAX = 13;

  K.W['inertia'] = function (fig) {
    var st = { planner: 'classic', cFree: 5, W: null, r: null, b: null, d: null };
    fig.appendChild(H('h4', {}, 'No instant stop: classic SIPP and SIPP-IP on the row A to D'));
    fig.appendChild(H('p', { class: 'lede' }, 'Step through the search, switch the planner, and move the time at which C becomes free.'));
    var holder = H('div', {});
    fig.appendChild(holder);

    var stepper = V.stepper(fig, { count: 1, render: function (i) { return render(i); } });
    fig.appendChild(stepper.el);

    var plannerSel = K.select('Planner', [['classic', 'SIPP: one time per state, the earliest'], ['ip', 'SIPP-IP: an interval of arrival times per state']],
                              st.planner, function (v) { st.planner = v; rebuild(); });
    var freeS = K.slider({ label: 'C becomes free at ' + K.sy('t'), min: 0, max: 10, step: 1, value: st.cFree, on: function (v) { st.cFree = v; rebuild(); } });
    fig.appendChild(H('div', { class: 'controls' }, [plannerSel, freeS.el]));
    var out = H('p', {});
    fig.appendChild(out);
    fig.appendChild(H('table', { class: 'readout', html:
      '<tr><td>Motion</td><td>from</td><td>to</td><td>takes</td></tr>' +
      '<tr><td>accelerate</td><td>(cell, 0)</td><td>(next, 1)</td><td>' + KI.D.acc + '</td></tr>' +
      '<tr><td>cruise</td><td>(cell, 1)</td><td>(next, 1)</td><td>' + KI.D.cruise + '</td></tr>' +
      '<tr><td>decelerate</td><td>(cell, 1)</td><td>(next, 0)</td><td>' + KI.D.dec + '</td></tr>' +
      '<tr><td>wait</td><td>(cell, 0)</td><td>(cell, 0)</td><td>' + KI.D.wait + '</td></tr>' }));
    fig.appendChild(V.legend([['safe', 'safe interval'], ['obs1', 'obstacle 1, on C'], ['obs2', 'obstacle 2, comes to A and stays'],
      ['state', 'state expanded'], ['window', 'arrival times a successor can have'], ['ok', 'successor'], ['no', 'rejected: the cell is not free then'],
      ['path', 'the plan (vertical = wait)']]));

    function lab(v) { return st.W.configs[v].label; }
    function cfg(q) { return KI.label(st.W, q); }
    function line(v, t, u, t2, ok) {
      var g = st.d.layer('moves'), e = S('g', { class: 'sv-move ' + (ok ? 'ok' : 'no') });
      e.appendChild(S('polyline', { points: st.d.x(v) + ',' + st.d.y(Math.min(t, T_MAX)) + ' ' + st.d.x(u) + ',' + st.d.y(Math.min(t2, T_MAX)) }));
      g.appendChild(e);
    }
    // the interval of times the expanded SIPP-IP state holds, as a thick orange bar beside its column
    function heldBar(v, lo, hi) {
      var g = st.d.layer('state'), x = st.d.x(v) + st.d.colW * 0.5 - 6;
      g.appendChild(S('line', { x1: x, x2: x, y1: st.d.y(lo), y2: hi > T_MAX ? st.d.y(T_MAX) - st.d.rowH / 2 : st.d.y(hi), class: 'ki-held' }));
    }

    function rebuild() {
      stepper.stop();
      st.W = WS.kino({ cFree: st.cFree });
      st.r = st.planner === 'ip' ? KI.sippIP(st.W) : KI.classic(st.W);
      st.b = KI.brute(st.W);
      while (holder.firstChild) holder.removeChild(holder.firstChild);
      st.d = V.spaceTime(st.W, { t: [0, T_MAX], intervalLabels: 'none', ariaLabel: 'Space-time diagram of the cells A, B, C and D: ' +
        'obstacle 1 holds C until ' + (st.cFree - 1) + ' and obstacle 2 comes to A at 6. Overlaid: the search step and the plan.' });
      holder.appendChild(st.d.svg);
      var name = st.planner === 'ip' ? 'SIPP-IP' : 'Classic SIPP';
      var exists = st.b.found ? 'A plan exists: it arrives at D, at rest, at ' + K.sy('t') + ' = ' + st.b.cost + '.' : 'No plan exists: C becomes free too late.';
      out.innerHTML = '<b>' + name + ': ' + (st.r.found ? 'arrives at ' + K.sy('t') + ' = ' + st.r.cost + '.' : 'no plan.') + '</b> ' + exists +
        (st.b.found && !st.r.found ? ' <b>The search missed it.</b>' : '');
      stepper.setCount(st.r.trace.length + 1);
      stepper.go(0);
    }

    function render(i) {
      if (!st.d) return {};
      var d = st.d, r = st.r, tr = r.trace;
      d.clear();
      if (i >= tr.length) {
        var plan = r.found ? r.plan : st.b.found ? st.b.plan : null;
        if (plan) d.path(plan.points.map(function (p) { return { v: p.c, t: p.t }; }));
        var html = plan ? 'The plan: ' + plan.steps.map(function (s) {
          return s.name === 'wait' ? 'wait at ' + lab(s.from.c) + ' from ' + s.t0 + ' to ' + s.t1
                                   : s.name + ' to ' + cfg(s.to) + ', arriving at ' + s.t1;
        }).join(', ') + '.' : '';
        if (!r.found && st.b.found) {
          return { title: 'OPEN is empty: ' + (st.planner === 'ip' ? 'SIPP-IP' : 'classic SIPP') + ' reports no plan', html: html.replace('The plan', 'Yet a plan exists, drawn in blue') +
            ' Its first move is a wait at A, which classic SIPP never considers: it gave ' + cfg({ c: 1, sp: 1 }) + ' the earliest time, 2, and at speed 1 the robot cannot wait to make up for it.' };
        }
        if (!r.found) return { title: 'OPEN is empty: no plan', html: 'And none exists: even leaving A at 5, its last free moment, the robot reaches C at 8 at the earliest.' };
        return { title: 'The plan arrives at D at ' + r.cost, html: html };
      }
      var e = tr[i], I = e.I, ip = st.planner === 'ip';
      d.state(e.q.c, e.j, ip ? e.lo : e.t, { label: !ip });
      if (ip) heldBar(e.q.c, e.lo, e.hi);
      var t0 = ip ? e.lo : e.t;
      var title = 'Expansion ' + e.n + ': ' + cfg(e.q) + ' in ' + E.fmtInterval(I) + (ip ? ', arrival times [' + e.lo + ', ' + E.fmtTime(e.hi) + (e.hi === Infinity ? ')' : ']')
        : ', ' + K.sy('t') + '(s) = ' + e.t);
      if (e.goal) return { title: title, html: 'This is the goal: D at rest, in a safe interval that never ends. The search stops.' };
      var parts = [];
      e.items.forEach(function (it) {
        var u = it.to.c;
        if (it.status === 'ok') {
          d.window(u, ip ? it.lo : it.tPrime, ip ? it.hi : it.tPrime);
          d.successor(u, ip ? it.lo : it.tPrime, true, ip ? '' : "t′ = " + it.tPrime);
          line(e.q.c, (ip ? it.lo : it.tPrime) - it.d, u, ip ? it.lo : it.tPrime, true);
          if (ip && it.hi < Infinity) line(e.q.c, Math.min(it.hi, e.hi + it.d) - it.d, u, Math.min(it.hi, e.hi + it.d), true);
          parts.push(it.name + ' to ' + cfg(it.to) + (ip ? ': arrival times [' + it.lo + ', ' + E.fmtTime(it.hi) + (it.hi === Infinity ? ')' : ']') +
            (it.to.sp === 0 ? ', open to the end of the safe interval because the robot can stand there' : '') : ' at ' + K.sy('t') + '′ = ' + it.tPrime));
        } else if (it.status === 'window') {
          d.window(u, it.tlo, it.thi);
          d.successor(u, it.tlo, false, ip ? '' : 'C busy');
          line(e.q.c, t0, u, it.tlo, false);
          parts.push('<span class="ki-no">' + it.name + ' to ' + cfg(it.to) + ' rejected</span>: it would arrive ' +
            (it.tlo === it.thi ? 'at ' + it.tlo : 'during [' + it.tlo + ', ' + E.fmtTime(it.thi) + ']') + ', but ' + lab(u) + ' is free only from ' + it.J.a +
            (e.q.sp === 1 && !ip ? '; at speed 1 the robot cannot wait for it' : ''));
        } else if (it.status === 'dead') {
          parts.push(it.name + ' to ' + cfg(it.to) + ' is dropped: from there the robot cannot stop at D');
        } else parts.push(it.name + ' to ' + cfg(it.to) + ': every arrival collides');
      });
      var none = !e.items.some(function (it) { return it.status === 'ok'; });
      return { title: title, html: parts.join('. ') + '.' + (none ? ' <b>No successor.</b>' : '') };
    }

    rebuild();
    K.figCaption(fig, 'Ali and Yakovlev\'s example (2023, Statement 1 and Fig. 2), computed by our own code. Columns are the cells A to D, ' +
      'time goes upward. A configuration is a cell and a speed, written (cell, speed); the robot starts at A at rest and must stop at D. ' +
      'Obstacle 1 holds C until the time on the slider; obstacle 2 comes to A at 6 and stays, so A is free during [0, 5]. ' +
      'Classic SIPP gives (B, 1) the earliest time, 2, and from there every move reaches C before it is free; at speed 1 it cannot wait. ' +
      'SIPP-IP keeps every time the robot could be at B, [2, 7], and finds the plan that waits at A first. ' +
      'With C free from 4 to 8 classic SIPP fails although a plan exists; with C free by 3 both find it; from 9 on there is none.');
  };
})(window.SIPP);
