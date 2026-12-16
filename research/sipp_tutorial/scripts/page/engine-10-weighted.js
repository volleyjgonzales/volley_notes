// Search code for the figure `weighted` of 10-limits.md: SIPP with an inflated heuristic, f = g + eps h, with the
// three ways of treating a state that is reached again with a smaller g after it was expanded. It follows Yakovlev,
// Andreychuk and Stern, "Revisiting Bounded-Suboptimal Safe Interval Path Planning" (ICAPS 2020), Section 3 and Fig. 1.
//
// The file has no page dependencies. A <script> tag puts it on window.SIPP.weighted; Node gets it from require().
//
// SIPP.weighted (Node: require('./engine-10-weighted.js'))
//   wsipp(W, opts)     A* over (configuration, safe interval) states, with successors from engine.getSuccessors(), so
//                      g is time as in SIPP. opts:
//                        eps    the inflation factor, >= 1 (default 1)
//                        h      the heuristic as an array h[v] (default engine.heuristic(W))
//                        mode   what happens when an expanded state is reached with a smaller g:
//                               'none'       nothing: the better arrival is thrown away (WSIPP)
//                               'reopen'     the state goes back into OPEN and is expanded again (WSIPPr)
//                               'duplicate'  every state has two copies (WSIPPd): an optimal one ordered by
//                                            eps (g + h), which only optimal copies generate, and a suboptimal one
//                                            ordered by g + eps h, which every expansion generates. Each copy is
//                                            expanded at most once.
//                      Returns {found, plan, cost, stats: {expanded, reexpanded}, trace, reason}.
//   The trace: one entry per expansion {n, key, v, j, copy ('opt' | 'sub' | ''), again (an expansion of a state
//   expanded before), t, g, h, f, goal, items (engine.getSuccessors items), updates, open}. An update is
//   {key, v, j, copy, status: 'new' | 'improved' | 'not-better' | 'closed' | 'reopened', g, t, f, offered: {g, t}}.
//   open is OPEN after the step, best first: [{key, v, j, copy, t, g, h, f}].
//   f values are rounded to 1e-9 so that 1.1 * 7 compares as 7.7.
(function () {
  'use strict';
  var E = typeof window !== 'undefined' && window.SIPP && window.SIPP.engine ? window.SIPP.engine : require('./engine.js');
  var INF = Infinity;
  function r9(x) { return Math.round(x * 1e9) / 1e9; }
  function better(p, q) { return p.f < q.f || (p.f === q.f && (p.h < q.h || (p.h === q.h && p.seq < q.seq))); }

  function wsipp(W, opts) {
    opts = opts || {};
    var eps = opts.eps || 1, mode = opts.mode || 'none', tl = E.timelines(W), h = opts.h || E.heuristic(W);
    var copies = mode === 'duplicate' ? ['opt', 'sub'] : [''];
    var res = { found: false, plan: null, cost: INF, trace: [], tl: tl, h: h, stats: { expanded: 0, reexpanded: 0 } };
    var j0 = E.safeIndexAt(tl[W.start], W.t0);
    if (j0 < 0) { res.reason = 'the start is in a collision interval at t0'; return res; }
    var nodes = new Map(), seq = 0, open = [];
    function key(v, j, copy) { return v + ':' + j + (copy ? ':' + copy : ''); }
    function prio(n) { return n.copy === 'opt' ? r9(eps * (n.g + n.h)) : r9(n.g + eps * n.h); }
    function snap(n) { return { key: n.key, v: n.v, j: n.j, copy: n.copy, t: n.t, g: n.g, h: n.h, f: n.f }; }
    function openList() { return open.slice().sort(function (p, q) { return better(p, q) ? -1 : 1; }).map(snap); }
    // the start: one node per copy, expanded together as one
    var starts = copies.map(function (cp) {
      var n = { key: key(W.start, j0, cp), v: W.start, j: j0, copy: cp, t: W.t0, g: 0, h: h[W.start], parent: null, via: null, closed: false, times: 0 };
      n.f = prio(n); n.seq = seq++; nodes.set(n.key, n);
      return n;
    });
    open.push(starts[0]);
    var goal = null;
    while (open.length) {
      var bi = 0;
      for (var i = 1; i < open.length; i++) if (better(open[i], open[bi])) bi = i;
      var s = open.splice(bi, 1)[0];
      var group = s === starts[0] ? starts : [s];
      group.forEach(function (x) { x.closed = true; x.times++; });
      res.stats.expanded++;
      if (s.times > 1) res.stats.reexpanded++;
      var entry = { n: res.stats.expanded, key: s.key, v: s.v, j: s.j, copy: s === starts[0] ? '' : s.copy, again: s.times > 1,
                    t: s.t, g: s.g, h: s.h, f: s.f, goal: false, items: [], updates: [] };
      res.trace.push(entry);
      if (s.v === W.goal && tl[s.v].safe[s.j].b === INF) { entry.goal = true; entry.open = openList(); goal = s; break; }
      var succ = E.getSuccessors(W, { v: s.v, j: s.j }, s.t, tl);
      entry.items = succ.items;
      // which copies of a successor this expansion offers its arrival to
      var targets = mode !== 'duplicate' ? [''] : (s === starts[0] || s.copy === 'opt') ? ['opt', 'sub'] : ['sub'];
      succ.items.forEach(function (it) {
        if (it.status !== 'ok' || h[it.u] === INF) return;
        targets.forEach(function (cp) {
          var k = key(it.u, it.j, cp), old = nodes.get(k), g = s.g + it.cost, status;
          if (old && old.closed) status = old.g > g && mode === 'reopen' ? 'reopened' : 'closed';
          else if (old && old.g <= g) status = 'not-better';
          else status = old ? 'improved' : 'new';
          var u = { key: k, v: it.u, j: it.j, copy: cp, status: status, offered: { g: g, t: it.tPrime }, item: it };
          if (status === 'new' || status === 'improved' || status === 'reopened') {
            var n = old || { key: k, v: it.u, j: it.j, copy: cp, h: h[it.u], times: 0 };
            n.g = g; n.t = it.tPrime; n.f = prio(n); n.parent = s; n.via = it; n.closed = false; n.seq = seq++;
            nodes.set(k, n);
            var at = open.indexOf(n);
            if (at >= 0) open.splice(at, 1);
            open.push(n);
          }
          var cur = nodes.get(k);
          u.g = cur.g; u.t = cur.t; u.f = cur.f;
          if (status === 'closed' && old.g > g) u.lost = true;   // a better arrival, thrown away
          entry.updates.push(u);
        });
      });
      entry.open = openList();
    }
    if (!goal) { res.reason = 'OPEN ran empty: no plan found'; return res; }
    var chain = [];
    for (var x = goal; x; x = x.parent) chain.unshift(x);
    var pts = [{ v: chain[0].v, t: chain[0].t }];
    for (var c = 1; c < chain.length; c++) {
      var p = chain[c - 1], q = chain[c], dep = q.t - q.via.d;
      if (dep > p.t) pts.push({ v: p.v, t: dep });
      pts.push({ v: q.v, t: q.t });
    }
    res.found = true;
    res.plan = { points: pts, steps: E.stepsOf(pts), arrival: goal.t, cost: goal.t - W.t0 };
    res.cost = res.plan.cost;
    res.chain = chain.map(snap);
    return res;
  }

  var api = { wsipp: wsipp };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') { window.SIPP = window.SIPP || {}; window.SIPP.weighted = api; }
})();
