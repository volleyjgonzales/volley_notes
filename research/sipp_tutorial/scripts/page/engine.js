// The search code every figure runs: timelines, the collision check, getSuccessors, SIPP and A* with a time
// dimension. It follows Phillips and Likhachev, "SIPP: Safe Interval Path Planning for Dynamic Environments"
// (ICRA 2011), Section III: Fig. 4 is sipp(), Fig. 5 is getSuccessors().
//
// The file has no page dependencies. A <script> tag puts it on window.SIPP.engine; Node gets it from require().
//
// ------------------------------------------------------------------ model
// Time is discrete: integer timesteps. An interval is {a, b}, both ends included; b may be Infinity.
//
// A world is a plain object, made by makeWorld() or gridWorld():
//   configs    [{v, label, x, y}]       the configurations; v is the index in this list, x and y place it in a drawing
//   out        out[v] = [{u, d}]        the motions that leave v: to configuration u, taking d timesteps (d >= 1)
//   obstacles  [{k, name, start, path, before, after}]
//              k counts from 1. path[i] is the configuration obstacle k is at at time start + i, or null where it
//              is off the graph. Before start and after the last point it is 'absent' or it 'stay's where it was.
//   start, goal, t0                     v_start, v_goal and the time the robot is at v_start
//   grid       {cols, rows, at}         only for grid worlds: at[y][x] is the configuration of a cell, or -1 for a wall
//   name, description
//
// A state s is {v, j}: configuration v and its j-th safe interval. Its time t(s) is kept beside it, not in it.
// A timed path is a list of points [{v, t}] in increasing t. Two points at the same v are a wait; two points at
// different configurations are a move, and their times differ by the motion's duration d.
//
// The robot and an obstacle collide when they are at the same configuration at the same timestep (a vertex
// conflict), or when they exchange places along the same motion during the same step (a swap). The goal counts as
// reached only in a safe interval that never ends, so the robot can stay there.
//
// ------------------------------------------------------------------ API (E = SIPP.engine, W = a world)
// World building
//   makeWorld(spec)                 A world from configurations, motions and obstacles.
//       makeWorld({configs: [{label: 'A', x: 0, y: 0}, {label: 'B', x: 1, y: 0}], motions: [[0, 1]],
//                  obstacles: [{start: 2, path: [1, 1]}], start: 0, goal: 1})
//   gridWorld(rows, opts)           A 4-connected grid: '#' is a wall, '.' a free cell, a letter a free cell with
//                                   that label. Other cells are labelled column letter and row number, the row
//                                   counted from the top from 0: 'c2' is x = 2, y = 2 (opts.label(x, y) overrides).
//                                   Obstacles give cells as [x, y] (null when off the grid), start and goal [x, y]
//                                   or a label.
//       gridWorld(['....', '.#..'], {start: [0, 0], goal: [3, 1], obstacles: [{start: 0, cells: [[3, 0], [2, 0]]}]})
//   walk(from, moves)               Cells of an obstacle that starts at [x, y] and follows the letters U D L R
//                                   (one cell per timestep), '.' (wait) and 'x' (leave the grid).
//       walk([5, 0], 'LLL.x')  ->  [[5,0], [4,0], [3,0], [2,0], [2,0], null]
//   configAt(W, x, y)               Configuration of a grid cell, or -1.        E.configAt(W, 2, 3)
//   findConfig(W, label)            Configuration with that label, or -1.        E.findConfig(W, 'B')
//   randomWorld(seed, opts)         A seeded random grid world with walls and wandering obstacles.
//       E.randomWorld(7, {cols: 8, rows: 6, nObs: 4})
//   rng(seed)                       A seeded random number function in [0, 1).  var r = E.rng(1); r()
//
// Obstacles and timelines
//   obstacleAt(o, t)                Where obstacle o is at time t, or null.      E.obstacleAt(W.obstacles[0], 3)
//   obstaclesAt(W, t)               [{k, v, next}] for every obstacle present at t; next is where it is at t + 1.
//       E.obstaclesAt(W, 4)
//   timeline(W, v)                  {v, parts, collision, safe} for one configuration:
//                                     parts      [{a, b, k}] each stretch one obstacle spends at v (one "pass")
//                                     collision  [{a, b, ks}] the collision intervals, ks the obstacles in them
//                                     safe       [{a, b, j}] the safe intervals, j counting from 0
//       E.timeline(W, E.findConfig(W, 'C')).safe  ->  [{a:0,b:1,j:0}, {a:3,b:3,j:1}, {a:5,b:Infinity,j:2}]
//   timelines(W)                    timeline() of every configuration, indexed by v.       var tl = E.timelines(W)
//   safeIndexAt(tlv, t)             j of the safe interval of timeline tlv holding t, or -1. E.safeIndexAt(tl[v], 4)
//
// The search
//   checkMove(W, v, t, u, d)        Is it safe to leave v at t and arrive at u at t + d? (u === v is a wait.)
//                                   {ok, conflicts: [{kind: 'vertex' | 'swap', k, at, t}]}
//       E.checkMove(W, B, 4, C, 1)  ->  {ok: false, conflicts: [{kind: 'swap', k: 2, at: C, t: 4}]}
//   getSuccessors(W, s, t, tl)      The paper's Fig. 5 for state s = {v, j} entered at time t. One item per
//                                   (motion, safe interval of the target), each with status 'ok', 'window' (outside
//                                   [t_lo, t_hi]; side 'before' or 'after') or 'blocked' (no collision-free arrival;
//                                   conflicts lists what each arrival time hit). An 'ok' item has tPrime, w and cost.
//       E.getSuccessors(W, {v: B, j: 0}, 0).items
//   heuristic(W)                    h[v]: the shortest duration from v to the goal with the obstacles ignored
//                                   (a backward search over the motions, so walls count).   E.heuristic(W)[v]
//   sipp(W, opts)                   The paper's Fig. 4: A* over (configuration, safe interval) states.
//                                   Returns {found, plan, cost, stats: {expanded, generated}, trace, tl, h}.
//                                   opts.trace = false skips the trace (faster).
//       var r = E.sipp(W); r.plan.points; r.trace[0].successors.items
//   astarTime(W, opts)              A* over (configuration, timestep) states with a wait motion, up to the
//                                   horizon t0 + opts.T. Same result shape as sipp().    E.astarTime(W, {T: 40})
//   planAsWalls(W)                  A shortest path that treats every cell an obstacle ever visits as a wall:
//                                   a list of configurations, or null when there is none. E.planAsWalls(W)
//
// Counting and checking
//   countStates(W, T)               {nV, T, nTime: |V| T, nSipp: sum of m(v), m: [m(v)]}.  E.countStates(W, 30)
//   checkPath(W, points)            Is a timed path valid and collision-free in W?
//                                   {ok, errors: [{i, kind, v, u, t, k}], startsRight, atGoal, staysSafe}
//       E.checkPath(W, [{v: 0, t: 0}, {v: 0, t: 2}, {v: 1, t: 3}])
//   stepsOf(points)                 The points as steps [{kind: 'wait' | 'move', v, u, t0, t1}].
//   fmtTime(t), fmtInterval(I)      '∞' for Infinity; '[3, 5]' or '[5, ∞)'.
//
// The trace. sipp() and astarTime() return one entry per expansion, in order:
//   {n, state, t, g, h, f, goal, successors, updates, open, closed}
//     state       sipp: {v, j, key, I}            astarTime: {v, t, key}
//     successors  sipp: the getSuccessors() result; astarTime: {items: [{u, d, wait, tPrime, status, conflicts}]}
//                 (absent on the entry that expands the goal, where the search stops)
//     updates     one per accepted successor, in item order: {key, v, j or t, status, g, t, f, item}, where status
//                 is 'new', 'improved' (a smaller g than before, Fig. 4 lines 9 to 13), 'not-better' or 'closed'
//     open        OPEN after the step, best first: [{key, v, j or t, t, g, h, f}]
//     closed      number of states expanded so far
// OPEN is ordered by f, then by h (closer to the goal first), then by insertion order, so every run is the same.
(function () {
  'use strict';
  var INF = Infinity;

  // ------------------------------------------------------------------ worlds
  function makeWorld(spec) {
    var configs = spec.configs.map(function (c, v) {
      return { v: v, label: c.label !== undefined ? String(c.label) : String(v), x: c.x || 0, y: c.y || 0 };
    });
    var out = configs.map(function () { return []; });
    (spec.motions || []).forEach(function (m) {
      var v = m[0], u = m[1], d = m[2] || 1;
      out[v].push({ u: u, d: d });
      if (spec.bidirectional !== false) out[u].push({ u: v, d: d });
    });
    var obstacles = (spec.obstacles || []).map(function (o, i) {
      return { k: i + 1, name: o.name || 'obstacle ' + (i + 1), start: o.start || 0, path: o.path.slice(),
               before: o.before || 'absent', after: o.after || 'absent' };
    });
    return { name: spec.name || '', description: spec.description || '', configs: configs, out: out,
             obstacles: obstacles, start: spec.start, goal: spec.goal, t0: spec.t0 || 0, grid: spec.grid || null };
  }

  // rows: strings of '#', '.' or a letter. The y axis points down the rows, as on the page.
  function gridWorld(rows, opts) {
    opts = opts || {};
    var at = [], configs = [], motions = [];
    rows.forEach(function (row, y) {
      at.push([]);
      for (var x = 0; x < row.length; x++) {
        var ch = row[x];
        if (ch === '#') { at[y].push(-1); continue; }
        at[y].push(configs.length);
        configs.push({ label: /[A-Za-z]/.test(ch) ? ch : (opts.label ? opts.label(x, y) : 'abcdefghijklmnopqrstuvwxyz'[x % 26] + y), x: x, y: y });
      }
    });
    var cols = rows[0].length;
    function cell(p) {
      if (p === null || p === undefined) return null;
      if (typeof p === 'string') { var i = configs.findIndex(function (c) { return c.label === p; }); return i < 0 ? null : i; }
      var x = p[0], y = p[1];
      if (y < 0 || y >= rows.length || x < 0 || x >= cols) return null;
      return at[y][x] < 0 ? null : at[y][x];
    }
    for (var y = 0; y < rows.length; y++) {
      for (var x = 0; x < cols; x++) {
        if (at[y][x] < 0) continue;
        if (x + 1 < cols && at[y][x + 1] >= 0) motions.push([at[y][x], at[y][x + 1], 1]);
        if (y + 1 < rows.length && at[y + 1][x] >= 0) motions.push([at[y][x], at[y + 1][x], 1]);
      }
    }
    return makeWorld({
      name: opts.name, description: opts.description, configs: configs, motions: motions,
      obstacles: (opts.obstacles || []).map(function (o) {
        return { name: o.name, start: o.start, before: o.before, after: o.after, path: o.cells.map(cell) };
      }),
      start: cell(opts.start), goal: cell(opts.goal), t0: opts.t0, grid: { cols: cols, rows: rows.length, at: at }
    });
  }

  var STEP = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0], '.': [0, 0] };
  function walk(from, moves) {
    var cells = [from.slice()], p = from.slice();
    for (var i = 0; i < moves.length; i++) {
      if (moves[i] === 'x') { cells.push(null); break; }
      var s = STEP[moves[i]];
      p = [p[0] + s[0], p[1] + s[1]];
      cells.push(p.slice());
    }
    return cells;
  }

  function configAt(W, x, y) {
    if (!W.grid || y < 0 || y >= W.grid.rows || x < 0 || x >= W.grid.cols) return -1;
    return W.grid.at[y][x];
  }
  function findConfig(W, label) {
    for (var v = 0; v < W.configs.length; v++) if (W.configs[v].label === String(label)) return v;
    return -1;
  }

  // ------------------------------------------------------------------ obstacles and timelines
  function obstacleAt(o, t) {
    var i = t - o.start, n = o.path.length;
    if (i < 0) return o.before === 'stay' ? o.path[0] : null;
    if (i >= n) return o.after === 'stay' ? o.path[n - 1] : null;
    return o.path[i];
  }
  function obstaclesAt(W, t) {
    var r = [];
    W.obstacles.forEach(function (o) {
      var v = obstacleAt(o, t);
      if (v !== null && v !== undefined) r.push({ k: o.k, v: v, next: obstacleAt(o, t + 1) });
    });
    return r;
  }

  // The stretches of time obstacle o spends at v, each one a "pass" through v.
  function passes(o, v) {
    var runs = [], n = o.path.length;
    for (var i = 0; i < n; i++) {
      if (o.path[i] !== v) continue;
      var a = o.start + i;
      if (runs.length && runs[runs.length - 1].b === a - 1) runs[runs.length - 1].b = a;
      else runs.push({ a: a, b: a, k: o.k });
    }
    if (runs.length && o.before === 'stay' && o.path[0] === v) runs[0].a = -INF;
    if (runs.length && o.after === 'stay' && o.path[n - 1] === v) runs[runs.length - 1].b = INF;
    return runs.filter(function (r) { return r.b >= 0; }).map(function (r) { return { a: Math.max(0, r.a), b: r.b, k: r.k }; });
  }

  // A configuration's timeline (the paper's Fig. 3): its collision intervals, made of the obstacles' passes, and
  // the safe intervals in the gaps between them, from time 0 on.
  function timeline(W, v) {
    var parts = [];
    W.obstacles.forEach(function (o) { parts = parts.concat(passes(o, v)); });
    parts.sort(function (p, q) { return p.a - q.a || p.k - q.k; });
    var collision = [];
    parts.forEach(function (p) {
      var c = collision[collision.length - 1];
      if (c && p.a <= c.b + 1) {
        c.b = Math.max(c.b, p.b);
        if (c.ks.indexOf(p.k) < 0) c.ks.push(p.k);
      } else collision.push({ a: p.a, b: p.b, ks: [p.k] });
    });
    var safe = [], from = 0;
    collision.forEach(function (c) {
      if (c.a > from) safe.push({ a: from, b: c.a - 1, j: safe.length });
      from = c.b + 1;
    });
    if (from < INF) safe.push({ a: from, b: INF, j: safe.length });
    return { v: v, parts: parts, collision: collision, safe: safe };
  }
  function timelines(W) { return W.configs.map(function (c) { return timeline(W, c.v); }); }
  function safeIndexAt(tlv, t) {
    for (var j = 0; j < tlv.safe.length; j++) if (tlv.safe[j].a <= t && t <= tlv.safe[j].b) return j;
    return -1;
  }
  // The last time an obstacle changes place. After it nothing moves, so a search for a free arrival can stop.
  function lastEvent(W) {
    var e = 0;
    W.obstacles.forEach(function (o) { e = Math.max(e, o.start + o.path.length + 1); });
    return e;
  }

  // ------------------------------------------------------------------ the collision check of one move
  // The robot is at v at time t and at u at time t + d. It meets an obstacle if the obstacle is at v at t or at u
  // at t + d (a vertex conflict), or if the obstacle goes from u to v during the move (a swap: the two pass
  // through each other on the same edge). u === v is a wait of d timesteps, which is checked at every timestep.
  function checkMove(W, v, t, u, d) {
    d = d || 1;
    var conflicts = [];
    W.obstacles.forEach(function (o) {
      if (u === v) {
        for (var tw = t; tw <= t + d; tw++) {
          if (obstacleAt(o, tw) === v) { conflicts.push({ kind: 'vertex', k: o.k, at: v, t: tw }); return; }
        }
        return;
      }
      if (obstacleAt(o, t) === v) conflicts.push({ kind: 'vertex', k: o.k, at: v, t: t });
      for (var tau = t; tau < t + d; tau++) {
        if (obstacleAt(o, tau) === u && obstacleAt(o, tau + 1) === v) {
          conflicts.push({ kind: 'swap', k: o.k, at: u, t: tau });
          break;
        }
      }
      if (obstacleAt(o, t + d) === u) conflicts.push({ kind: 'vertex', k: o.k, at: u, t: t + d });
    });
    return { ok: conflicts.length === 0, conflicts: conflicts };
  }

  // ------------------------------------------------------------------ getSuccessors (the paper's Fig. 5)
  // s = {v, j} is entered at time t, which must lie in its safe interval I = [a, b]. For every motion (v, u, d)
  // and every safe interval J of u: the robot can arrive at u from t_lo = t + d (leave at once) to t_hi = b + d
  // (leave at the last moment of I). J is out of reach when it starts after t_hi or ends before t_lo (Fig. 5,
  // lines 9 and 10). Otherwise the earliest arrival t' in J whose move is collision-free is the successor's time
  // (lines 11 to 13), reached by waiting w = t' - d - t at v and then moving: the "wait and move" action.
  function getSuccessors(W, s, t, tl) {
    tl = tl || timelines(W);
    var I = tl[s.v].safe[s.j];
    if (!I || t < I.a || t > I.b) throw new Error('getSuccessors: time ' + t + ' is not in safe interval ' + s.j + ' of ' + W.configs[s.v].label);
    var stop = lastEvent(W), items = [];
    W.out[s.v].forEach(function (m) {
      var tlo = t + m.d, thi = I.b + m.d;
      tl[m.u].safe.forEach(function (J) {
        var it = { u: m.u, d: m.d, j: J.j, J: J, tlo: tlo, thi: thi };
        if (J.a > thi) {
          it.status = 'window'; it.side = 'after';
          it.reason = 'starts at ' + J.a + ', after the latest arrival t_hi = ' + thi;
        } else if (J.b < tlo) {
          it.status = 'window'; it.side = 'before';
          it.reason = 'ends at ' + J.b + ', before the earliest arrival t_lo = ' + tlo;
        } else {
          var from = Math.max(tlo, J.a), to = Math.min(thi, J.b, Math.max(from, stop + m.d));
          it.conflicts = [];
          for (var tp = from; tp <= to; tp++) {
            var c = checkMove(W, s.v, tp - m.d, m.u, m.d);
            if (c.ok) { it.status = 'ok'; it.tPrime = tp; it.w = tp - m.d - t; it.cost = tp - t; break; }
            it.conflicts.push({ t: tp, conflicts: c.conflicts });
          }
          if (it.status !== 'ok') {
            it.status = 'blocked';
            it.reason = 'no collision-free arrival: ' + it.conflicts.map(function (x) {
              return 'arriving at ' + x.t + ' meets ' + x.conflicts.map(function (c) {
                return (c.kind === 'swap' ? 'a swap with obstacle ' : 'obstacle ') + c.k;
              }).join(' and ');
            }).join('; ');
          } else if (it.conflicts.length === 0) delete it.conflicts;
        }
        items.push(it);
      });
    });
    return { s: { v: s.v, j: s.j }, t: t, I: I, items: items };
  }

  // ------------------------------------------------------------------ heuristic
  // The shortest duration from every configuration to the goal on the static graph (walls count, obstacles do
  // not). It never overestimates and obeys the triangle inequality, so it is consistent, as the paper requires.
  function heuristic(W) {
    var n = W.configs.length, h = new Array(n).fill(INF), back = W.configs.map(function () { return []; });
    W.out.forEach(function (ms, v) { ms.forEach(function (m) { back[m.u].push({ u: v, d: m.d }); }); });
    var done = new Array(n).fill(false);
    h[W.goal] = 0;
    for (;;) {
      var v = -1;
      for (var i = 0; i < n; i++) if (!done[i] && h[i] < INF && (v < 0 || h[i] < h[v])) v = i;
      if (v < 0) break;
      done[v] = true;
      back[v].forEach(function (m) { if (h[v] + m.d < h[m.u]) h[m.u] = h[v] + m.d; });
    }
    return h;
  }

  // ------------------------------------------------------------------ OPEN: a binary heap with lazy deletion
  function better(p, q) { return p.f < q.f || (p.f === q.f && (p.h < q.h || (p.h === q.h && p.seq < q.seq))); }
  function Heap() { this.a = []; }
  Heap.prototype.push = function (x) {
    var a = this.a, i = a.length;
    a.push(x);
    while (i > 0) { var p = (i - 1) >> 1; if (!better(a[i], a[p])) break; var tmp = a[i]; a[i] = a[p]; a[p] = tmp; i = p; }
  };
  Heap.prototype.pop = function () {
    var a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last;
      var i = 0;
      for (;;) {
        var l = 2 * i + 1, r = l + 1, m = i;
        if (l < a.length && better(a[l], a[m])) m = l;
        if (r < a.length && better(a[r], a[m])) m = r;
        if (m === i) break;
        var tmp = a[i]; a[i] = a[m]; a[m] = tmp; i = m;
      }
    }
    return top;
  };

  // The generic A* loop both searches share. expand(state) gives the accepted successors of a state as
  // [{key, cost, make(), item}]; isGoal(state) ends the search; snap(state) is what the trace shows of a state.
  function search(start, expand, isGoal, snap, keepTrace) {
    var states = new Map(), heap = new Heap(), seq = 0, trace = [], expanded = 0;
    start.g = 0; start.f = start.h; start.seq = seq++; start.closed = false; start.parent = null;
    states.set(start.key, start);
    heap.push({ key: start.key, g: 0, f: start.f, h: start.h, seq: start.seq });
    var goal = null;
    while (heap.a.length) {
      var e = heap.pop(), s = states.get(e.key);
      if (s.closed || e.g !== s.g) continue;    // a stale copy: the state was improved or expanded since
      s.closed = true;
      expanded++;
      var entry = keepTrace ? { n: expanded, state: snap(s), t: s.t, g: s.g, h: s.h, f: s.f, goal: false } : null;
      if (isGoal(s)) {
        goal = s;
        if (entry) { entry.goal = true; entry.updates = []; entry.open = openList(); entry.closed = expanded; trace.push(entry); }
        break;
      }
      var ex = expand(s), updates = [];
      ex.list.forEach(function (x) {
        var g2 = s.g + x.cost, old = states.get(x.key), status;
        if (old && old.closed) status = 'closed';
        else if (old && old.g <= g2) status = 'not-better';
        else {
          status = old ? 'improved' : 'new';
          var n = old || x.make();
          n.g = g2; n.t = x.t; n.f = g2 + n.h; n.parent = s.key; n.via = x.item; n.closed = false; n.seq = seq++;
          states.set(n.key, n);
          heap.push({ key: n.key, g: n.g, f: n.f, h: n.h, seq: n.seq });
        }
        x.item.update = status;
        if (keepTrace) {
          var cur = states.get(x.key), u = snap(cur);
          u.status = status; u.g = cur.g; u.t = cur.t; u.f = cur.f; u.offered = { g: g2, t: x.t }; u.item = x.item;
          updates.push(u);
        }
      });
      if (entry) { entry.successors = ex.result; entry.updates = updates; entry.open = openList(); entry.closed = expanded; trace.push(entry); }
    }
    function openList() {
      var l = [];
      states.forEach(function (s) { if (!s.closed) l.push(s); });
      l.sort(function (p, q) { return better(p, q) ? -1 : 1; });
      return l.map(function (s) { var o = snap(s); o.t = s.t; o.g = s.g; o.h = s.h; o.f = s.f; return o; });
    }
    return { goal: goal, states: states, trace: trace, expanded: expanded, generated: states.size };
  }

  // The timed path from the start to state `last`, following the parents. Between a parent entered at t_p and a
  // child entered at t' over a motion of duration d, the robot waits at the parent until t' - d, then moves.
  function pathTo(states, last) {
    var chain = [];
    for (var s = last; s; s = s.parent === null ? null : states.get(s.parent)) chain.unshift(s);
    var points = [{ v: chain[0].v, t: chain[0].t }];
    for (var i = 1; i < chain.length; i++) {
      var p = chain[i - 1], c = chain[i], dep = c.t - c.via.d;
      if (c.v === p.v) { points.push({ v: c.v, t: c.t }); continue; }   // a wait step of A* with time
      if (dep > p.t) points.push({ v: p.v, t: dep });
      points.push({ v: c.v, t: c.t });
    }
    // merge consecutive waits at one configuration into one
    var merged = [];
    points.forEach(function (q, i) {
      var a = merged[merged.length - 1], b = merged[merged.length - 2];
      if (a && b && a.v === q.v && b.v === q.v) a.t = q.t; else merged.push({ v: q.v, t: q.t });
    });
    return { points: merged, steps: stepsOf(merged), arrival: last.t, cost: last.t - chain[0].t };
  }

  function stepsOf(points) {
    var steps = [];
    for (var i = 1; i < points.length; i++) {
      var p = points[i - 1], q = points[i];
      steps.push({ kind: p.v === q.v ? 'wait' : 'move', v: p.v, u: q.v, t0: p.t, t1: q.t });
    }
    return steps;
  }

  // ------------------------------------------------------------------ SIPP (the paper's Fig. 4)
  function sipp(W, opts) {
    opts = opts || {};
    var tl = timelines(W), h = heuristic(W), keepTrace = opts.trace !== false;
    var j0 = safeIndexAt(tl[W.start], W.t0);
    var base = { found: false, plan: null, cost: INF, tl: tl, h: h, trace: [], stats: { expanded: 0, generated: 0 } };
    if (j0 < 0) { base.reason = 'the start is in a collision interval at t0'; return base; }
    if (h[W.start] === INF) { base.reason = 'the goal cannot be reached even without obstacles'; return base; }
    function key(v, j) { return v + ':' + j; }
    function make(v, j) { return { key: key(v, j), v: v, j: j, h: h[v] }; }
    var start = make(W.start, j0);
    start.t = W.t0;
    var r = search(start, function expand(s) {
      var res = getSuccessors(W, s, s.t, tl), list = [];
      res.items.forEach(function (it) {
        if (it.status !== 'ok' || h[it.u] === INF) return;
        list.push({ key: key(it.u, it.j), cost: it.cost, t: it.tPrime, item: it,
                    make: function () { return make(it.u, it.j); } });
      });
      return { list: list, result: res };
    }, function isGoal(s) {
      return s.v === W.goal && tl[s.v].safe[s.j].b === INF;
    }, function snap(s) {
      return { key: s.key, v: s.v, j: s.j, I: tl[s.v].safe[s.j] };
    }, keepTrace);
    base.trace = r.trace;
    base.stats = { expanded: r.expanded, generated: r.generated };
    if (!r.goal) { base.reason = 'OPEN ran empty: no collision-free path'; return base; }
    base.found = true;
    base.plan = pathTo(r.states, r.goal);
    base.cost = base.plan.cost;
    return base;
  }

  // ------------------------------------------------------------------ A* with time as a dimension
  // States are (v, t). From (v, t) the robot can wait one timestep or take any motion; each is checked with
  // checkMove(). Nothing arrives after t0 + T. g = t - t0, as in SIPP, and the heuristic is the same.
  function astarTime(W, opts) {
    opts = opts || {};
    var T = opts.T === undefined ? 50 : opts.T, tMax = W.t0 + T;
    var tl = timelines(W), h = heuristic(W), keepTrace = opts.trace !== false;
    var base = { found: false, plan: null, cost: INF, tl: tl, h: h, T: T, trace: [], stats: { expanded: 0, generated: 0 } };
    if (safeIndexAt(tl[W.start], W.t0) < 0) { base.reason = 'the start is in a collision interval at t0'; return base; }
    if (h[W.start] === INF) { base.reason = 'the goal cannot be reached even without obstacles'; return base; }
    function key(v, t) { return v + '@' + t; }
    function make(v, t) { return { key: key(v, t), v: v, t: t, h: h[v] }; }
    var start = make(W.start, W.t0);
    var goalFree = tl[W.goal].safe.filter(function (I) { return I.b === INF; })[0];
    var r = search(start, function expand(s) {
      var items = [], list = [];
      [{ u: s.v, d: 1, wait: true }].concat(W.out[s.v].map(function (m) { return { u: m.u, d: m.d, wait: false }; }))
        .forEach(function (m) {
          var it = { u: m.u, d: m.d, wait: m.wait, tPrime: s.t + m.d };
          if (it.tPrime > tMax) it.status = 'horizon';
          else {
            var c = checkMove(W, s.v, s.t, m.u, m.d);
            it.status = c.ok ? 'ok' : 'blocked';
            if (!c.ok) it.conflicts = c.conflicts;
          }
          items.push(it);
          if (it.status === 'ok' && h[it.u] < INF) {
            list.push({ key: key(it.u, it.tPrime), cost: m.d, t: it.tPrime, item: it,
                        make: function () { return make(it.u, it.tPrime); } });
          }
        });
      return { list: list, result: { items: items } };
    }, function isGoal(s) {
      return s.v === W.goal && !!goalFree && s.t >= goalFree.a;
    }, function snap(s) {
      return { key: s.key, v: s.v, t: s.t };
    }, keepTrace);
    base.trace = r.trace;
    base.stats = { expanded: r.expanded, generated: r.generated };
    if (!r.goal) { base.reason = 'no collision-free path arrives by t0 + T = ' + tMax; return base; }
    base.found = true;
    base.plan = pathTo(r.states, r.goal);
    base.cost = base.plan.cost;
    return base;
  }

  // ------------------------------------------------------------------ the obstacles as walls
  // What a planner without time does (the paper's Fig. 1a): every cell an obstacle ever visits is blocked.
  function planAsWalls(W) {
    var blocked = new Set();
    W.obstacles.forEach(function (o) { o.path.forEach(function (v) { if (v !== null) blocked.add(v); }); });
    if (blocked.has(W.start) || blocked.has(W.goal)) return null;
    var prev = new Map([[W.start, -1]]), queue = [W.start];
    while (queue.length) {
      var v = queue.shift();
      if (v === W.goal) {
        var path = [];
        for (var x = v; x !== -1; x = prev.get(x)) path.unshift(x);
        return path;
      }
      W.out[v].forEach(function (m) {
        if (!blocked.has(m.u) && !prev.has(m.u)) { prev.set(m.u, v); queue.push(m.u); }
      });
    }
    return null;
  }

  // ------------------------------------------------------------------ counting and checking
  function countStates(W, T) {
    var m = timelines(W).map(function (tl) { return tl.safe.length; });
    return { nV: W.configs.length, T: T, nTime: W.configs.length * T, nSipp: m.reduce(function (a, b) { return a + b; }, 0), m: m };
  }

  function checkPath(W, points) {
    var errors = [];
    if (!points || !points.length) return { ok: false, errors: [{ i: 0, kind: 'empty' }], startsRight: false, atGoal: false, staysSafe: false };
    function add(i, c, v, u) { errors.push({ i: i, kind: c.kind, v: v, u: u, t: c.t, k: c.k, at: c.at }); }
    var p0 = points[0];
    W.obstacles.forEach(function (o) { if (obstacleAt(o, p0.t) === p0.v) add(0, { kind: 'vertex', k: o.k, t: p0.t, at: p0.v }, p0.v, p0.v); });
    for (var i = 1; i < points.length; i++) {
      var p = points[i - 1], q = points[i], dt = q.t - p.t;
      if (dt <= 0) { errors.push({ i: i, kind: 'order', v: p.v, u: q.v, t: q.t }); continue; }
      if (p.v === q.v) {
        checkMove(W, p.v, p.t, p.v, dt).conflicts.forEach(function (c) { add(i, c, p.v, q.v); });
        continue;
      }
      var m = W.out[p.v].filter(function (x) { return x.u === q.v; })[0];
      if (!m) { errors.push({ i: i, kind: 'motion', v: p.v, u: q.v, t: p.t }); continue; }
      if (m.d !== dt) { errors.push({ i: i, kind: 'duration', v: p.v, u: q.v, t: p.t }); continue; }
      checkMove(W, p.v, p.t, q.v, dt).conflicts.forEach(function (c) {
        if (!(c.kind === 'vertex' && c.t === p.t)) add(i, c, p.v, q.v);   // the start of the move was checked already
      });
    }
    var last = points[points.length - 1], tlg = timeline(W, W.goal), j = safeIndexAt(tlg, last.t);
    return { ok: errors.length === 0, errors: errors, startsRight: p0.v === W.start && p0.t === W.t0,
             atGoal: last.v === W.goal, staysSafe: last.v === W.goal && j >= 0 && tlg.safe[j].b === INF };
  }

  // ------------------------------------------------------------------ random worlds
  // mulberry32: a small seeded generator, so a seed always gives the same world.
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var x = Math.imul(s ^ (s >>> 15), 1 | s);
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  // opts: cols, rows (default 8 by 6), walls (share of wall cells, 0.15), nObs (obstacles, 4), len ([min, max]
  // points in an obstacle's path, [6, 16]), stay (chance that an obstacle stays where its path ends, 0.2).
  function randomWorld(seed, opts) {
    opts = opts || {};
    var R = rng(seed), cols = opts.cols || 8, rows = opts.rows || 6;
    var wallShare = opts.walls === undefined ? 0.15 : opts.walls, nObs = opts.nObs === undefined ? 4 : opts.nObs;
    var len = opts.len || [6, 16], stayShare = opts.stay === undefined ? 0.2 : opts.stay;
    function pick(list) { return list[Math.floor(R() * list.length)]; }
    for (var attempt = 0; attempt < 100; attempt++) {
      var grid = [];
      for (var y = 0; y < rows; y++) {
        var row = '';
        for (var x = 0; x < cols; x++) row += R() < wallShare ? '#' : '.';
        grid.push(row);
      }
      var free = [];
      grid.forEach(function (row, y) { for (var x = 0; x < cols; x++) if (row[x] === '.') free.push([x, y]); });
      if (free.length < 4) continue;
      var start = pick(free), goal = pick(free);
      if (start[0] === goal[0] && start[1] === goal[1]) continue;
      var bare = gridWorld(grid, { start: start, goal: goal });
      if (heuristic(bare)[bare.start] === INF) continue;
      var obstacles = [];
      for (var k = 0; k < nObs; k++) {
        var n = len[0] + Math.floor(R() * (len[1] - len[0] + 1)), t = Math.floor(R() * 6), p = pick(free), cells = [p];
        for (var i = 1; i < n; i++) {
          var options = [[0, 0]].concat([[1, 0], [-1, 0], [0, 1], [0, -1]]).map(function (s) { return [p[0] + s[0], p[1] + s[1]]; })
            .filter(function (c) { return c[1] >= 0 && c[1] < rows && c[0] >= 0 && c[0] < cols && grid[c[1]][c[0]] === '.'; });
          p = R() < 0.25 ? p : pick(options);
          cells.push(p);
        }
        var o = { name: 'obstacle ' + (k + 1), start: t, cells: cells, after: R() < stayShare ? 'stay' : 'absent' };
        if (t === 0 && cells[0][0] === start[0] && cells[0][1] === start[1]) { k--; continue; }
        obstacles.push(o);
      }
      return gridWorld(grid, { name: 'random-' + seed, description: 'A random world from seed ' + seed, start: start,
                               goal: goal, obstacles: obstacles });
    }
    throw new Error('randomWorld: no usable world for seed ' + seed);
  }

  function fmtTime(t) { return t === INF ? '∞' : String(t); }
  function fmtInterval(I) { return '[' + fmtTime(I.a) + ', ' + fmtTime(I.b) + (I.b === INF ? ')' : ']'); }

  var api = {
    INF: INF, makeWorld: makeWorld, gridWorld: gridWorld, walk: walk, configAt: configAt, findConfig: findConfig,
    obstacleAt: obstacleAt, obstaclesAt: obstaclesAt, timeline: timeline, timelines: timelines, safeIndexAt: safeIndexAt,
    checkMove: checkMove, getSuccessors: getSuccessors, heuristic: heuristic, sipp: sipp, astarTime: astarTime,
    planAsWalls: planAsWalls, countStates: countStates, checkPath: checkPath, stepsOf: stepsOf, rng: rng,
    randomWorld: randomWorld, fmtTime: fmtTime, fmtInterval: fmtInterval
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') { window.SIPP = window.SIPP || {}; window.SIPP.engine = api; }
})();
