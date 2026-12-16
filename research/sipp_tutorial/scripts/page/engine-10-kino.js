// Search code for the figure `inertia` of 10-limits.md: a robot that cannot stop instantly. It follows Ali and
// Yakovlev, "Safe Interval Path Planning With Kinodynamic Constraints" (AAAI 2023), Statement 1 and Fig. 2.
//
// The file has no page dependencies. A <script> tag puts it on window.SIPP.kino; Node gets it from require().
//
// ------------------------------------------------------------------ model
// The robot moves along a row of cells, left to right, in a world made by engine.makeWorld() (the obstacles and the
// timelines are those of engine.js, per cell). A configuration is a cell and a speed: {c, sp}, sp 0 or 1. Motions:
//   accelerate   (c, 0) -> (c + 1, 1)   takes D.acc   (2)
//   cruise       (c, 1) -> (c + 1, 1)   takes D.cruise (1)
//   decelerate   (c, 1) -> (c + 1, 0)   takes D.dec   (2)
//   wait         (c, 0) -> (c, 0)       takes 1, and only at speed 0
// A motion is checked as in engine.checkMove(): the robot must be alone in its cell when it leaves and in the next
// cell when it arrives, and it must not swap with an obstacle. The goal is a configuration {c, sp}; it counts as
// reached only in a safe interval of its cell that never ends, as in engine.js.
//
// ------------------------------------------------------------------ API (K = SIPP.kino)
//   configs(W)                  every configuration [{c, sp, key, label}]; label like '(B, 1)'
//   motions(W, q)               the motions from configuration q: [{name, to, d}]
//   heuristic(W, goal)          h[key]: the shortest duration to the goal configuration with the obstacles ignored
//   classic(W, opts)            SIPP of the 2011 paper on these configurations: a state is (configuration, safe
//                               interval) with one time, the earliest; waiting is folded into a move only at speed 0.
//                               opts: start {c, sp}, goal {c, sp}. Returns {found, plan, cost, trace, reason}.
//   sippIP(W, opts)             SIPP with interval projection (Ali and Yakovlev's SIPP-IP): a state keeps every
//                               arrival time [lo, hi] it can have, inside one safe interval, and projects it through
//                               each motion. Same options and result.
//   brute(W, opts)              Breadth-first search over (configuration, timestep) up to opts.T (default 40): the
//                               ground truth for the tests. Returns {found, cost, plan}.
//   checkPlan(W, plan, opts)    Is a plan (points [{c, sp, t}]) made of allowed motions and collision-free?
//
// A plan is {points: [{c, sp, t}], steps: [{name, from, to, t0, t1}]} with steps that include the waits. For the
// space-time diagram, plan.points map to {v: c, t}.
//
// The trace has one entry per expansion: {n, q, j, I, t (classic) or lo, hi (sippIP), g, h, f, goal, items}. An item
// is one (motion, safe interval of the target cell) pair: {name, to, d, j, J, status, tPrime (classic) or lo, hi
// (sippIP), reason}; status 'ok', 'window' (no arrival time of the reach window falls in J) or 'blocked'.
(function () {
  'use strict';
  var E = typeof window !== 'undefined' && window.SIPP && window.SIPP.engine ? window.SIPP.engine : require('./engine.js');
  var INF = Infinity;
  var D = { acc: 2, cruise: 1, dec: 2, wait: 1 };

  function key(q) { return q.c + '/' + q.sp; }
  function label(W, q) { return '(' + W.configs[q.c].label + ', ' + q.sp + ')'; }
  function configs(W) {
    var r = [];
    W.configs.forEach(function (cfg) { [0, 1].forEach(function (sp) { var q = { c: cfg.v, sp: sp }; q.key = key(q); q.label = label(W, q); r.push(q); }); });
    return r;
  }
  function motions(W, q) {
    var n = W.configs.length, r = [];
    if (q.c + 1 < n) {
      if (q.sp === 0) r.push({ name: 'accelerate', to: { c: q.c + 1, sp: 1 }, d: D.acc });
      else {
        r.push({ name: 'cruise', to: { c: q.c + 1, sp: 1 }, d: D.cruise });
        r.push({ name: 'decelerate', to: { c: q.c + 1, sp: 0 }, d: D.dec });
      }
    }
    return r;
  }
  function heuristic(W, goal) {
    var h = {}, all = configs(W);
    all.forEach(function (q) { h[q.key] = INF; });
    h[key(goal)] = 0;
    // the row only goes right, so one sweep from right to left settles every configuration
    for (var c = W.configs.length - 1; c >= 0; c--) {
      [0, 1].forEach(function (sp) {
        var q = { c: c, sp: sp };
        motions(W, q).forEach(function (m) { h[key(q)] = Math.min(h[key(q)], m.d + h[key(m.to)]); });
      });
    }
    return h;
  }
  function moveOk(W, q, tau, m) { return E.checkMove(W, q.c, tau, m.to.c, m.d).ok; }

  // ------------------------------------------------------------------ OPEN as a sorted array (the worlds are tiny)
  function Open() { this.a = []; this.seq = 0; }
  Open.prototype.push = function (n) { n.seq = this.seq++; this.a.push(n); };
  Open.prototype.pop = function () {
    var a = this.a, b = 0;
    for (var i = 1; i < a.length; i++) {
      var p = a[i], q = a[b];
      if (p.f < q.f || (p.f === q.f && (p.h < q.h || (p.h === q.h && p.seq < q.seq)))) b = i;
    }
    return a.splice(b, 1)[0];
  };

  function base(W, opts) {
    opts = opts || {};
    var tl = E.timelines(W), start = opts.start || { c: W.start, sp: 0 }, goal = opts.goal || { c: W.goal, sp: 0 };
    return { tl: tl, start: start, goal: goal, h: heuristic(W, goal), t0: W.t0 || 0 };
  }
  function isGoal(B, q, j) { return q.c === B.goal.c && q.sp === B.goal.sp && B.tl[q.c].safe[j].b === INF; }

  // ------------------------------------------------------------------ classic SIPP
  function classic(W, opts) {
    var B = base(W, opts), tl = B.tl, h = B.h, trace = [], states = new Map(), open = new Open();
    var res = { found: false, plan: null, cost: INF, trace: trace, tl: tl, h: h };
    var j0 = E.safeIndexAt(tl[B.start.c], B.t0);
    if (j0 < 0) { res.reason = 'the start is in a collision interval'; return res; }
    function sk(q, j) { return key(q) + ':' + j; }
    var s0 = { q: B.start, j: j0, t: B.t0, g: 0, h: h[key(B.start)], parent: null, via: null, closed: false };
    s0.f = s0.h;
    states.set(sk(B.start, j0), s0);
    open.push(s0);
    while (open.a.length) {
      var s = open.pop();
      if (s.closed) continue;
      s.closed = true;
      var I = tl[s.q.c].safe[s.j];
      var entry = { n: trace.length + 1, q: s.q, j: s.j, I: I, t: s.t, g: s.g, h: s.h, f: s.f, goal: false, items: [] };
      trace.push(entry);
      if (isGoal(B, s.q, s.j)) { entry.goal = true; res.found = true; res.last = s; break; }
      motions(W, s.q).forEach(function (m) {
        // waiting is possible only at speed 0, so only there can the robot leave later than t(s)
        var tlo = s.t + m.d, thi = (s.q.sp === 0 ? I.b : s.t) + m.d;
        tl[m.to.c].safe.forEach(function (J) {
          var it = { name: m.name, to: m.to, d: m.d, j: J.j, J: J, tlo: tlo, thi: thi };
          entry.items.push(it);
          if (J.a > thi || J.b < tlo) {
            it.status = 'window';
            it.reason = J.a > thi ? 'the reach window [' + tlo + ', ' + E.fmtTime(thi) + '] ends before ' + E.fmtInterval(J) + ' starts'
                                  : E.fmtInterval(J) + ' ends before the reach window starts at ' + tlo;
            return;
          }
          var hiT = Math.min(thi, J.b, Math.max(tlo, J.a) + 60);
          for (var tp = Math.max(tlo, J.a); tp <= hiT; tp++) {
            if (moveOk(W, s.q, tp - m.d, m)) { it.status = 'ok'; it.tPrime = tp; break; }
          }
          if (it.status !== 'ok') { it.status = 'blocked'; it.reason = 'every arrival collides'; return; }
          if (h[key(m.to)] === INF) { it.status = 'dead'; it.reason = 'the goal cannot be reached from ' + label(W, m.to); return; }
          var k = sk(m.to, J.j), old = states.get(k), g = s.g + (it.tPrime - s.t);
          if (old && (old.closed || old.g <= g)) { it.update = old.closed ? 'closed' : 'not-better'; return; }
          var n = old || { q: m.to, j: J.j, h: h[key(m.to)] };
          n.g = g; n.t = it.tPrime; n.f = g + n.h; n.parent = s; n.via = { name: m.name, d: m.d }; n.closed = false;
          states.set(k, n);
          open.push(n);
          it.update = old ? 'improved' : 'new';
        });
      });
    }
    if (!res.found) { res.reason = 'OPEN ran empty: no state has a successor that leads on'; return res; }
    // the path: wait at a parent (only possible at speed 0) until t' - d, then the motion
    var chain = [];
    for (var x = res.last; x; x = x.parent) chain.unshift(x);
    var pts = [{ c: chain[0].q.c, sp: chain[0].q.sp, t: chain[0].t }];
    for (var i = 1; i < chain.length; i++) {
      var p = chain[i - 1], c = chain[i], dep = c.t - c.via.d;
      if (dep > p.t) pts.push({ c: p.q.c, sp: p.q.sp, t: dep });
      pts.push({ c: c.q.c, sp: c.q.sp, t: c.t });
    }
    res.plan = makePlan(pts);
    res.cost = res.last.t - B.t0;
    return res;
  }

  // ------------------------------------------------------------------ SIPP-IP
  // A node is (configuration, safe interval j of its cell, [lo, hi]): the robot can be there at any time from lo to
  // hi. runs are the arrival times the motion into it allows; rawHi is hi before the stretch to the end of the safe interval that a speed-0 configuration gets (the robot
  // can stand there until the interval ends). A node is dropped when an earlier one of the same configuration and
  // safe interval covers its whole [lo, hi].
  function sippIP(W, opts) {
    var B = base(W, opts), tl = B.tl, h = B.h, trace = [], byState = new Map(), open = new Open();
    var res = { found: false, plan: null, cost: INF, trace: trace, tl: tl, h: h };
    var j0 = E.safeIndexAt(tl[B.start.c], B.t0);
    if (j0 < 0) { res.reason = 'the start is in a collision interval'; return res; }
    function sk(q, j) { return key(q) + ':' + j; }
    function add(n) {
      var list = byState.get(sk(n.q, n.j)) || [];
      for (var i = 0; i < list.length; i++) if (list[i].lo <= n.lo && list[i].hi >= n.hi) return list[i];
      list.push(n);
      byState.set(sk(n.q, n.j), list);
      n.g = n.lo - B.t0; n.h = h[key(n.q)]; n.f = n.g + n.h;
      open.push(n);
      return null;
    }
    var I0 = tl[B.start.c].safe[j0];
    add({ q: B.start, j: j0, lo: B.t0, rawHi: B.t0, hi: B.start.sp === 0 ? I0.b : B.t0, parent: null, via: null });
    while (open.a.length) {
      var s = open.pop();
      var entry = { n: trace.length + 1, q: s.q, j: s.j, I: tl[s.q.c].safe[s.j], lo: s.lo, hi: s.hi, g: s.g, h: s.h, f: s.f, goal: false, items: [] };
      trace.push(entry);
      if (isGoal(B, s.q, s.j)) { entry.goal = true; res.found = true; res.last = s; break; }
      motions(W, s.q).forEach(function (m) {
        var tlo = s.lo + m.d, thi = s.hi + m.d;
        tl[m.to.c].safe.forEach(function (J) {
          var it = { name: m.name, to: m.to, d: m.d, j: J.j, J: J, tlo: tlo, thi: thi };
          entry.items.push(it);
          if (J.a > thi || J.b < tlo) {
            it.status = 'window';
            it.reason = J.a > thi ? 'the projected times [' + tlo + ', ' + E.fmtTime(thi) + '] end before ' + E.fmtInterval(J) + ' starts'
                                  : E.fmtInterval(J) + ' ends before the projected times start at ' + tlo;
            return;
          }
          // the arrival times in J whose motion is collision-free, as runs of consecutive timesteps
          var from = Math.max(tlo, J.a), to = Math.min(thi, J.b, from + 60), runs = [], cur = null;
          for (var tp = from; tp <= to; tp++) {
            if (moveOk(W, s.q, tp - m.d, m)) { if (cur && cur.hi === tp - 1) cur.hi = tp; else { cur = { lo: tp, hi: tp }; runs.push(cur); } }
          }
          if (to < Math.min(thi, J.b) && cur && cur.hi === to) cur.hi = Math.min(thi, J.b);   // nothing changes after the last event
          if (!runs.length) { it.status = 'blocked'; it.reason = 'every arrival collides'; return; }
          if (h[key(m.to)] === INF) { it.status = 'dead'; it.reason = 'the goal cannot be reached from ' + label(W, m.to); return; }
          // at speed 0 the robot can stand until J ends, so one node holds every run
          var groups = m.to.sp === 0 ? [runs] : runs.map(function (r) { return [r]; });
          it.status = 'ok'; it.lo = runs[0].lo; it.hi = m.to.sp === 0 ? J.b : runs[0].hi; it.runs = runs;
          it.update = [];
          groups.forEach(function (rs) {
            var r = { lo: rs[0].lo, hi: rs[rs.length - 1].hi };
            var n = { q: m.to, j: J.j, lo: r.lo, rawHi: r.hi, runs: rs, hi: m.to.sp === 0 ? J.b : r.hi, parent: s, via: { name: m.name, d: m.d } };
            it.update.push(add(n) ? 'covered' : 'new');
          });
        });
      });
    }
    if (!res.found) { res.reason = 'OPEN ran empty'; return res; }
    // Read the plan back: be at node n at time t. At speed 0 the robot arrived at some time in [lo, rawHi] no later
    // than t and stood still until t; at speed 1 it arrived exactly at t.
    var pts = [];
    (function back(n, t) {
      var a = t;
      if (!n.parent) a = n.lo;
      else if (n.q.sp === 0) {
        // the latest arrival no later than t, then stand still until t
        n.runs.forEach(function (r) { if (r.lo <= t) a = Math.min(t, r.hi); });
      }
      if (n.parent) back(n.parent, a - n.via.d);
      pts.push({ c: n.q.c, sp: n.q.sp, t: a });
      if (t > a) pts.push({ c: n.q.c, sp: n.q.sp, t: t });
    })(res.last, res.last.lo);
    res.plan = makePlan(pts);
    res.cost = res.last.lo - B.t0;
    return res;
  }

  function makePlan(pts) {
    // one wait, not several in a row
    pts = pts.filter(function (p, i) {
      var a = pts[i - 1], b = pts[i + 1];
      return !(a && b && a.c === p.c && b.c === p.c && a.sp === p.sp && b.sp === p.sp);
    });
    var steps = [];
    for (var i = 1; i < pts.length; i++) {
      var p = pts[i - 1], q = pts[i];
      var name = p.c === q.c ? 'wait' : p.sp === 0 ? 'accelerate' : q.sp === 1 ? 'cruise' : 'decelerate';
      steps.push({ name: name, from: { c: p.c, sp: p.sp }, to: { c: q.c, sp: q.sp }, t0: p.t, t1: q.t });
    }
    return { points: pts, steps: steps, arrival: pts[pts.length - 1].t };
  }

  // ------------------------------------------------------------------ ground truth
  function brute(W, opts) {
    var B = base(W, opts), T = (opts && opts.T) || 40, seen = new Map(), queue = [];
    var res = { found: false, cost: INF, plan: null };
    if (E.safeIndexAt(B.tl[B.start.c], B.t0) < 0) return res;
    function sk(q, t) { return key(q) + '@' + t; }
    seen.set(sk(B.start, B.t0), null);
    queue.push({ q: B.start, t: B.t0 });
    // times grow by 1 or 2, so a queue sorted by time gives the earliest arrival first
    while (queue.length) {
      queue.sort(function (x, y) { return x.t - y.t; });
      var n = queue.shift(), j = E.safeIndexAt(B.tl[n.q.c], n.t);
      if (n.q.c === B.goal.c && n.q.sp === B.goal.sp && j >= 0 && B.tl[n.q.c].safe[j].b === INF) {
        var pts = [];
        for (var x = n; x; x = seen.get(sk(x.q, x.t))) pts.unshift({ c: x.q.c, sp: x.q.sp, t: x.t });
        res.found = true; res.cost = n.t - B.t0; res.plan = makePlan(pts);
        return res;
      }
      var ms = motions(W, n.q).slice();
      if (n.q.sp === 0) ms.push({ name: 'wait', to: n.q, d: D.wait });
      ms.forEach(function (m) {
        var t2 = n.t + m.d, k = sk(m.to, t2);
        if (t2 > B.t0 + T || seen.has(k)) return;
        if (!E.checkMove(W, n.q.c, n.t, m.to.c, m.d).ok) return;
        seen.set(k, n);
        queue.push({ q: m.to, t: t2 });
      });
    }
    return res;
  }

  function checkPlan(W, plan, opts) {
    var B = base(W, opts), p = plan.points, errors = [];
    if (p[0].c !== B.start.c || p[0].sp !== B.start.sp || p[0].t !== B.t0) errors.push('does not start at the start');
    for (var i = 1; i < p.length; i++) {
      var a = p[i - 1], b = p[i], dt = b.t - a.t;
      if (a.c === b.c) {
        if (a.sp !== 0 || b.sp !== 0) errors.push('waits at speed ' + a.sp + ' at ' + i);
        if (!E.checkMove(W, a.c, a.t, a.c, dt).ok) errors.push('wait collides at ' + i);
        continue;
      }
      var m = motions(W, { c: a.c, sp: a.sp }).filter(function (x) { return x.to.c === b.c && x.to.sp === b.sp; })[0];
      if (!m) { errors.push('no motion at ' + i); continue; }
      if (m.d !== dt) { errors.push('wrong duration at ' + i); continue; }
      if (!E.checkMove(W, a.c, a.t, b.c, dt).ok) errors.push('motion collides at ' + i);
    }
    var last = p[p.length - 1], j = E.safeIndexAt(B.tl[last.c], last.t);
    if (last.c !== B.goal.c || last.sp !== B.goal.sp || j < 0 || B.tl[last.c].safe[j].b !== INF) errors.push('does not end at the goal for good');
    return { ok: errors.length === 0, errors: errors };
  }

  var api = { D: D, key: key, label: label, configs: configs, motions: motions, heuristic: heuristic,
              classic: classic, sippIP: sippIP, brute: brute, checkPlan: checkPlan };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') { window.SIPP = window.SIPP || {}; window.SIPP.kino = api; }
})();
