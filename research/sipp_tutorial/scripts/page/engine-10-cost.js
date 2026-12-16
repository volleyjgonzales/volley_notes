// Search code for "A cost that is not time" in 10-limits.md: SIPP when a wait costs less than a move of the same
// length. engine.sipp() keeps one time per state because its cost is time; here the cost of a wait-and-move is
// alpha w + d, so the earliest arrival at a state and the cheapest one can be two different arrivals.
//
// The file has no page dependencies. A <script> tag puts it on window.SIPP.cost; Node gets it from require().
//
// SIPP.cost (Node: require('./engine-10-cost.js'))
//   sippCost(W, opts)   A* over (configuration, safe interval) states with successors from engine.getSuccessors().
//                       opts:
//                         alpha  the cost of one timestep of waiting (default 1, which is SIPP itself); a move of
//                                duration d costs d
//                         mode   'one'    one arrival per state, the one with the smallest g, as the paper's Fig. 4
//                                         does (lines 9 to 13): a cheaper arrival replaces an earlier one
//                                'labels' every arrival {t, g} that no other arrival at the same state beats: an
//                                         arrival at t1 with cost g1 beats one at t2 >= t1 with cost g2 when
//                                         g1 + alpha (t2 - t1) <= g2, because the robot can arrive at t1 and wait.
//                                         Only for alpha <= 1: when waiting is dearer than moving, pacing back and
//                                         forth makes ever later arrivals that nothing beats, and the list never ends
//                       Returns {found, plan, cost (the sum of the step costs), arrival, stats: {expanded}, trace}.
//                       trace: [{n, v, j, t, g, f, goal, updates: [{v, j, t, g, status}]}]
//   brute(W, opts)      Dijkstra over (configuration, timestep) with the same costs, up to t0 + opts.T (default 40):
//                       the ground truth for the tests. Returns {found, cost, arrival, plan}.
//   costOf(W, points, alpha)   The cost of a timed path.
(function () {
  'use strict';
  var E = typeof window !== 'undefined' && window.SIPP && window.SIPP.engine ? window.SIPP.engine : require('./engine.js');
  var INF = Infinity;
  function r9(x) { return Math.round(x * 1e9) / 1e9; }
  function better(p, q) { return p.f < q.f || (p.f === q.f && (p.h < q.h || (p.h === q.h && p.seq < q.seq))); }

  function sippCost(W, opts) {
    opts = opts || {};
    var alpha = opts.alpha === undefined ? 1 : opts.alpha, mode = opts.mode || 'one';
    var tl = E.timelines(W), h = E.heuristic(W), trace = [], open = [], seq = 0, byState = new Map();
    var res = { found: false, plan: null, cost: INF, trace: trace, stats: { expanded: 0 } };
    if (mode === 'labels' && alpha > 1) throw new Error('sippCost: mode labels needs alpha <= 1');
    var j0 = E.safeIndexAt(tl[W.start], W.t0);
    if (j0 < 0) { res.reason = 'the start is in a collision interval'; return res; }
    function sk(v, j) { return v + ':' + j; }
    function beats(a, b) { return a.t <= b.t && r9(a.g + alpha * (b.t - a.t)) <= b.g; }
    // offer an arrival; returns its status
    function offer(n) {
      var list = byState.get(sk(n.v, n.j)) || [];
      byState.set(sk(n.v, n.j), list);
      if (mode === 'one') {
        var old = list[0];
        if (old && old.closed) return 'closed';
        if (old && old.g <= n.g) return 'not-better';
        if (old) { open.splice(open.indexOf(old), 1); list.length = 0; }
        list.push(n);
        n.f = r9(n.g + n.h); n.seq = seq++; open.push(n);
        return old ? 'improved' : 'new';
      }
      for (var i = 0; i < list.length; i++) if (beats(list[i], n)) return 'beaten';
      for (i = list.length - 1; i >= 0; i--) {
        if (!list[i].closed && beats(n, list[i])) { open.splice(open.indexOf(list[i]), 1); list.splice(i, 1); }
      }
      list.push(n);
      n.f = r9(n.g + n.h); n.seq = seq++; open.push(n);
      return 'new';
    }
    offer({ v: W.start, j: j0, t: W.t0, g: 0, h: h[W.start], parent: null, via: null });
    var goal = null;
    while (open.length) {
      var bi = 0;
      for (var i = 1; i < open.length; i++) if (better(open[i], open[bi])) bi = i;
      var s = open.splice(bi, 1)[0];
      s.closed = true;
      res.stats.expanded++;
      var entry = { n: res.stats.expanded, v: s.v, j: s.j, t: s.t, g: s.g, f: s.f, goal: false, updates: [] };
      trace.push(entry);
      if (s.v === W.goal && tl[s.v].safe[s.j].b === INF) { entry.goal = true; goal = s; break; }
      E.getSuccessors(W, { v: s.v, j: s.j }, s.t, tl).items.forEach(function (it) {
        if (it.status !== 'ok' || h[it.u] === INF) return;
        var n = { v: it.u, j: it.j, t: it.tPrime, g: r9(s.g + alpha * it.w + it.d), h: h[it.u], parent: s, via: it };
        entry.updates.push({ v: n.v, j: n.j, t: n.t, g: n.g, status: offer(n) });
      });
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
    res.plan = { points: pts, steps: E.stepsOf(pts) };
    res.cost = goal.g;
    res.arrival = goal.t;
    return res;
  }

  function costOf(W, points, alpha) {
    var c = 0;
    E.stepsOf(points).forEach(function (s) { c += s.kind === 'wait' ? alpha * (s.t1 - s.t0) : s.t1 - s.t0; });
    return r9(c);
  }

  function brute(W, opts) {
    opts = opts || {};
    var alpha = opts.alpha === undefined ? 1 : opts.alpha, T = opts.T || 40, tMax = W.t0 + T;
    var tl = E.timelines(W), h = E.heuristic(W), dist = new Map(), prev = new Map(), done = new Set(), open = [];
    var res = { found: false, cost: INF, plan: null };
    if (E.safeIndexAt(tl[W.start], W.t0) < 0) return res;
    function k(v, t) { return v + '@' + t; }
    dist.set(k(W.start, W.t0), 0);
    open.push({ v: W.start, t: W.t0, g: 0 });
    while (open.length) {
      var bi = 0;
      for (var i = 1; i < open.length; i++) if (open[i].g < open[bi].g || (open[i].g === open[bi].g && open[i].t < open[bi].t)) bi = i;
      var n = open.splice(bi, 1)[0], nk = k(n.v, n.t);
      if (done.has(nk)) continue;
      done.add(nk);
      var j = E.safeIndexAt(tl[n.v], n.t);
      if (n.v === W.goal && j >= 0 && tl[n.v].safe[j].b === INF) {
        var pts = [];
        for (var x = nk; x; x = prev.get(x)) { var p = x.split('@'); pts.unshift({ v: +p[0], t: +p[1] }); }
        res.found = true; res.cost = n.g; res.arrival = n.t; res.plan = { points: pts };
        return res;
      }
      [{ u: n.v, d: 1, c: alpha }].concat(W.out[n.v].map(function (m) { return { u: m.u, d: m.d, c: m.d }; })).forEach(function (m) {
        var t2 = n.t + m.d, k2 = k(m.u, t2), g2 = r9(n.g + m.c);
        if (t2 > tMax || done.has(k2) || !E.checkMove(W, n.v, n.t, m.u, m.d).ok) return;
        if (dist.has(k2) && dist.get(k2) <= g2) return;
        if (h[m.u] === INF) return;
        dist.set(k2, g2); prev.set(k2, nk);
        open.push({ v: m.u, t: t2, g: g2 });
      });
    }
    return res;
  }

  var api = { sippCost: sippCost, brute: brute, costOf: costOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') { window.SIPP = window.SIPP || {}; window.SIPP.cost = api; }
})();
