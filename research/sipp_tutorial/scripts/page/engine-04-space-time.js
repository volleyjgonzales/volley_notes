// Search code for the figure of 04-space-time.md that engine.js does not have: A* with a time dimension whose
// collision check looks only at the two ends of a move (vertex conflicts) and not at what happens during it
// (swaps). The figure draws its plan next to the correct one to show why the ends are not enough.
//
// The file has no page dependencies. A <script> tag puts it on window.SIPP.engine04; Node gets it from require().
//
// SIPP.engine04 (Node: require('./engine-04-space-time.js'))
//   astarTimeEndsOnly(W, opts)   A* over (configuration, timestep) states like engine.astarTime(), with a wait of one
//                                timestep and every motion, up to t0 + opts.T (default 50), but a move from v at t
//                                to u at t + d is allowed when nothing is at v at t and nothing is at u at t + d.
//                                Returns {found, cost, plan: {points}, stats: {expanded, generated}}.
//   swapsOf(W, points)           The swaps a timed path makes: [{k, v, u, t}], the robot going from v to u while
//                                obstacle k goes from u to v, between t and t + 1.
(function () {
  'use strict';
  var E = typeof window !== 'undefined' && window.SIPP && window.SIPP.engine ? window.SIPP.engine : require('./engine.js');
  var INF = Infinity;

  function occupied(W, v, t) {
    for (var i = 0; i < W.obstacles.length; i++) if (E.obstacleAt(W.obstacles[i], t) === v) return true;
    return false;
  }

  function astarTimeEndsOnly(W, opts) {
    opts = opts || {};
    var T = opts.T === undefined ? 50 : opts.T, tMax = W.t0 + T, h = E.heuristic(W);
    var goalFree = E.timeline(W, W.goal).safe.filter(function (I) { return I.b === INF; })[0];
    var res = { found: false, cost: INF, plan: null, stats: { expanded: 0, generated: 0 } };
    if (occupied(W, W.start, W.t0) || h[W.start] === INF || !goalFree) return res;
    // OPEN as a sorted array: the worlds are small. Ties on f go to the smaller h, then to the older entry.
    var seen = new Map(), open = [], seq = 0;
    function key(v, t) { return v + '@' + t; }
    function push(v, t, parent) {
      var k = key(v, t);
      if (seen.has(k)) return;
      var n = { v: v, t: t, g: t - W.t0, h: h[v], f: t - W.t0 + h[v], parent: parent, seq: seq++, closed: false };
      seen.set(k, n);
      open.push(n);
    }
    push(W.start, W.t0, null);
    while (open.length) {
      open.sort(function (p, q) { return p.f - q.f || p.h - q.h || p.seq - q.seq; });
      var s = open.shift();
      s.closed = true;
      res.stats.expanded++;
      if (s.v === W.goal && s.t >= goalFree.a) {
        var pts = [];
        for (var n = s; n; n = n.parent) pts.unshift({ v: n.v, t: n.t });
        // merge consecutive waits at one configuration, as engine.js does
        var merged = [];
        pts.forEach(function (q) {
          var a = merged[merged.length - 1], b = merged[merged.length - 2];
          if (a && b && a.v === q.v && b.v === q.v) a.t = q.t; else merged.push({ v: q.v, t: q.t });
        });
        res.found = true; res.cost = s.t - W.t0; res.plan = { points: merged };
        break;
      }
      [{ u: s.v, d: 1 }].concat(W.out[s.v]).forEach(function (m) {
        var t2 = s.t + m.d;
        if (t2 > tMax || h[m.u] === INF) return;
        if (m.u === s.v) { if (occupied(W, s.v, t2)) return; }
        else if (occupied(W, m.u, t2)) return;
        push(m.u, t2, s);
      });
    }
    res.stats.generated = seen.size;
    return res;
  }

  function swapsOf(W, points) {
    var out = [];
    E.stepsOf(points).forEach(function (st) {
      if (st.kind !== 'move') return;
      W.obstacles.forEach(function (o) {
        for (var t = st.t0; t < st.t1; t++) {
          if (E.obstacleAt(o, t) === st.u && E.obstacleAt(o, t + 1) === st.v) out.push({ k: o.k, v: st.v, u: st.u, t: t });
        }
      });
    });
    return out;
  }

  var api = { astarTimeEndsOnly: astarTimeEndsOnly, swapsOf: swapsOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') { window.SIPP = window.SIPP || {}; window.SIPP.engine04 = api; }
})();
