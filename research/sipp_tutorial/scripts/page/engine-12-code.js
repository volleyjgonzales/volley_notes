// A small model of our motion planner's safe interval search, for the figures of "SIPP in our code"
// (content/12-our-code.md). It follows the C++ in ~/volley/src/planner/motion_planner at commit 3c280a78d,
// function by function; each function here is named after the C++ one it mirrors and says where that one is.
// The figures run this model, not the C++.
//
// What the model leaves out, so that it stays small:
//   - the run-aware cost and the entry speed (AddTraversalNeighbors, safe_interval_path_planning.cpp:241-272): every
//     move takes its edge's duration;
//   - VRC rides and their gate time (:189-191), traversability masks and node sizes (IsTraversable, :166-184);
//   - the collision table: the model's table is filled directly with BlockInterval, not through AvoidMotionIn.
// What the model adds, only so a figure can compare: the cost parameters stepCost (kStepCost, :27, 3 s in the code)
// and waitFactor (the "/ 2" of :317, 0.5 in the code) can be changed. The defaults are the code's.
//
// Time is a number of seconds; -Infinity and Infinity stand for Timepoint::min() and max(). An interval is {b, e},
// both ends included when it is a safe interval (IsWithin, safe_interval_table.hpp:126-128).
//
// The file has no page dependencies. A <script> tag puts it on window.SIPP.code12; Node gets it from require().
//
// ------------------------------------------------------------------ API (C = SIPP.code12)
// Intervals (interval.hpp, interval.cpp)
//   C.Interval(b, e)                     {b, e}; throws if e < b (interval.cpp:86-90)
//   C.IsBefore(I, J), C.IsOverlapping(I, J), C.GetDuration(I)
//   C.SubtractInterval(list, removed)    changes the sorted list in place (interval.cpp:92-112)
// The table (safe_interval_table.hpp)
//   var T = new C.SafeIntervalTable();   locations are strings: C.V(3) for a vertex, C.Ed(3, 4) for an edge
//   T.BlockInterval(kappa, loc, I); T.FindSafeInterval(kappa, loc, earliestStart, duration) -> interval or null
//   T.IsIntervalSafe(kappa, loc, I) -> bool; T.GetSafeIntervals(kappa, loc) -> [intervals]
// The search (safe_interval_path_planning.hpp/.cpp, best_first_search.hpp)
//   C.State.Start(v, t, mode); a state is {source, target, b, e, n, mode}; C.stateKey(q) is its identity
//   C.Goal.Arrive(kappa, v), C.Goal.Wait(kappa, duration)
//   C.makeGraph({n, edges: [[v, u, d, type]], bidirectional}) -> {n, edges, out}
//   C.ComputeShortestDurations(graph) -> h[v][u]
//   var env = new C.SafeIntervalEnvironment(inputs, goal, table)    inputs: {graph, shortest, stepCost, waitFactor,
//                                                                    wheelTurn}
//   env.GetNeighbors(q), env.GetHeuristic(q), env.IsGoal(q), env.FindEarliestTraversal(edge, kappa, t)
//   C.FindEarliestTraversalTrace(table, edge, kappa, t) -> {result, steps}: every pass of the loop, for a figure
//   C.BestFirstSearch(source, env, {maxExpansions}) -> {path, stats, cost, discovered: Map, order: [keys expanded]}
//   C.FindSafeIntervalPath(inputs, start, startTime, goal, table, startMode) -> the same as BestFirstSearch
//   C.PathToTrajectory(path) -> [{kind: 'traverse' | 'wait', source, target, b, e}] (zero-length states dropped)
// For the figures only (not in the C++)
//   C.fromEngineWorld(W, E) -> {graph, table, start, goal, t0}: an engine.js world (unit moves) as our code's
//       table, built so that the code's checks give exactly the engine's collisions (see the function).
(function () {
  'use strict';
  var INF = Infinity;

  // ------------------------------------------------------------------ interval.hpp, interval.cpp
  function Interval(b, e) {
    if (b > e) throw new Error('Interval begin comes after Interval end! : [' + b + ', ' + e + ']');
    return { b: b, e: e };
  }
  function From(b) { return Interval(b, INF); }                                     // interval.hpp:18
  function GetDuration(I) { return (I.b === -INF || I.e === INF) ? INF : I.e - I.b; } // interval.hpp:23-26
  function IsBefore(I, J) { return I.e <= J.b; }                                    // interval.hpp:29
  function IsOverlapping(I, J) { return !IsBefore(I, J) && !IsBefore(J, I); }      // interval.hpp:30
  function sameInterval(I, J) { return I.b === J.b && I.e === J.e; }

  // interval.cpp:92-112. `list` is sorted by begin and does not overlap.
  function SubtractInterval(list, removed) {
    var first = 0;
    while (first < list.length && list[first].b < removed.b) first++;              // lower_bound on begin
    var last = first, kept = [];
    var isPreviousOverlapping = first > 0 && !IsBefore(list[first - 1], removed);
    if (isPreviousOverlapping) {
      first--;
      kept.push(Interval(list[first].b, removed.b));
      if (list[first].e > removed.e) kept.push(Interval(removed.e, list[first].e));
    }
    for (; last < list.length && !IsBefore(removed, list[last]); last++) {
      if (list[last].e > removed.e) kept.push(Interval(removed.e, list[last].e));
    }
    Array.prototype.splice.apply(list, [first, last - first].concat(kept));
  }

  // ------------------------------------------------------------------ safe_interval_table.hpp
  function V(v) { return 'v:' + v; }
  function Ed(v, u) { return 'e:' + v + '>' + u; }
  function AllTime() { return Interval(-INF, INF); }                                // :123
  function IsWithin(t, I) { return I.b <= t && t <= I.e; }                         // :126-128

  function SafeIntervalTable() { this.map = new Map(); }
  SafeIntervalTable.prototype.key = function (kappa, loc) { return kappa + '|' + loc; };
  SafeIntervalTable.prototype.copy = function () {                                 // the copy of safe_interval_agv_planner.cpp:104
    var T = new SafeIntervalTable();
    this.map.forEach(function (list, k) { T.map.set(k, list.map(function (I) { return { b: I.b, e: I.e }; })); });
    return T;
  };
  // :26-33. The first block at a location creates its list as all of time.
  SafeIntervalTable.prototype.BlockInterval = function (kappa, loc, blocked) {
    var k = this.key(kappa, loc);
    if (!this.map.has(k)) this.map.set(k, [AllTime()]);
    SubtractInterval(this.map.get(k), blocked);
  };
  // :35-61. The first safe interval that holds `duration` from earliestStart, or that begins later and is long
  // enough. Returns the safe interval itself, not a start time.
  SafeIntervalTable.prototype.FindSafeInterval = function (kappa, loc, earliestStart, duration) {
    var list = this.map.get(this.key(kappa, loc));
    if (!list) return AllTime();
    var earliestEnd = earliestStart + duration;
    if (list.length === 0) return null;
    if (earliestEnd > list[list.length - 1].e) return null;
    for (var i = 0; i < list.length; i++) {
      var I = list[i];
      var fitsAtEarliestStart = IsWithin(earliestStart, I) && IsWithin(earliestEnd, I);
      var fitsLater = earliestStart < I.b && GetDuration(I) >= duration;
      if (fitsAtEarliestStart || fitsLater) return I;
    }
    return null;
  };
  // :63-91. True if one safe interval holds the whole interval.
  SafeIntervalTable.prototype.IsIntervalSafe = function (kappa, loc, interval) {
    var list = this.map.get(this.key(kappa, loc));
    if (!list) return true;
    if (list.length === 0) return false;
    if (IsBefore(interval, list[0]) || IsBefore(list[list.length - 1], interval)) return false;
    for (var i = 0; i < list.length; i++) {
      var I = list[i];
      if (IsWithin(interval.b, I) && IsWithin(interval.e, I)) return true;
      if (interval.b <= I.e) return false;
    }
    return false;
  };
  // :93-98. A location nothing was blocked at is safe for all of time.
  SafeIntervalTable.prototype.GetSafeIntervals = function (kappa, loc) {
    var list = this.map.get(this.key(kappa, loc));
    return list ? list : [AllTime()];
  };

  // ------------------------------------------------------------------ safe_interval_path_planning.hpp
  var LOCOMOTE = 'LOCOMOTE', STRAFE = 'STRAFE', ROTATION = 'ROTATION';
  // State (:17-58): one step, a move from source to target, or a wait when they are equal.
  function State(source, target, interval, n, mode) {
    return { source: source, target: target, b: interval.b, e: interval.e, n: n || 0, mode: mode || LOCOMOTE };
  }
  State.Start = function (v, t, mode) { return State(v, v, Interval(t, t), 0, mode); }; // :19-22
  function isWait(q) { return q.source === q.target; }
  function IsZeroDurationWait(q) { return q.source === q.target && q.b === q.e; }       // :42
  // The identity of a state: operator== (:46-49) compares source, target, interval, predecessor count and wheel
  // mode. (The hash, StateHash in the .cpp:29-39, leaves the count out; that changes speed, not results.)
  function stateKey(q) { return q.source + '>' + q.target + '@' + q.b + ',' + q.e + '#' + q.n + '/' + q.mode; }

  var Goal = {
    Arrive: function (kappa, v) { return { kappa: kappa, target: v, wait: null }; },         // :63-65
    Wait: function (kappa, duration) { return { kappa: kappa, target: null, wait: duration }; } // :67-69
  };

  // The motion graph: directed edges {source, target, d, type}; out[v] lists the edges that leave v.
  function makeGraph(spec) {
    var edges = [], out = [];
    for (var v = 0; v < spec.n; v++) out.push([]);
    function add(s, t, d, type) {
      var e = { source: s, target: t, d: d, type: type || LOCOMOTE, id: edges.length };
      edges.push(e); out[s].push(e);
    }
    spec.edges.forEach(function (x) {
      add(x[0], x[1], x[2] === undefined ? 1 : x[2], x[3]);
      if (spec.bidirectional !== false) add(x[1], x[0], x[2] === undefined ? 1 : x[2], x[3]);
    });
    return { n: spec.n, edges: edges, out: out, labels: spec.labels || null };
  }
  function edgeLoc(edge) { return Ed(edge.source, edge.target); }

  // static_path_planning.cpp:92-99: all-pairs shortest durations over the edge durations (Floyd-Warshall).
  function ComputeShortestDurations(graph) {
    var n = graph.n, h = [];
    for (var i = 0; i < n; i++) { h.push(new Array(n).fill(INF)); h[i][i] = 0; }
    graph.edges.forEach(function (e) { h[e.source][e.target] = Math.min(h[e.source][e.target], e.d); });
    for (var k = 0; k < n; k++) for (i = 0; i < n; i++) for (var j = 0; j < n; j++) {
      if (h[i][k] + h[k][j] < h[i][j]) h[i][j] = h[i][k] + h[k][j];
    }
    return h;
  }

  // motion_cost_model.cpp:85-97: the wheels turn when the drive mode changes to or from locomote.
  function IsWheelTurnRequired(prev, curr) {
    var isWheelMode = function (t) { return t === LOCOMOTE || t === STRAFE || t === ROTATION; };
    if (!isWheelMode(prev) || !isWheelMode(curr)) return false;
    return (prev === LOCOMOTE) !== (curr === LOCOMOTE);
  }

  // ------------------------------------------------------------------ safe_interval_path_planning.cpp
  // SafeIntervalEnvironment (:41-116). inputs: {graph, shortest, stepCost, waitFactor, wheelTurn}.
  function SafeIntervalEnvironment(inputs, goal, table) {
    this.graph = inputs.graph;
    this.shortest = inputs.shortest || ComputeShortestDurations(inputs.graph);
    this.stepCost = inputs.stepCost === undefined ? 3 : inputs.stepCost;           // kStepCost, :27
    this.waitFactor = inputs.waitFactor === undefined ? 0.5 : inputs.waitFactor;   // the "/ 2" of :317
    this.wheelTurn = inputs.wheelTurn || 0;                                         // wheel_turn_duration_, :107
    this.goal = goal;
    this.table = table;
  }
  var P = SafeIntervalEnvironment.prototype;

  // :118-127
  P.GetNeighbors = function (parent) {
    var neighbors = [], traversals = this.GetTraversals(parent);
    if (this.goal.wait === null) {
      this.AddTraversalNeighbors(parent, traversals, neighbors);
      this.AddWaitForTraversalNeighbors(parent, traversals, neighbors);
    }
    this.AddWaitForGoalNeighbor(parent, neighbors);
    return neighbors;
  };
  // :129-132
  P.GetHeuristic = function (q) {
    return this.goal.target !== null ? this.shortest[q.target][this.goal.target] : 0;
  };
  // :134-149
  P.IsGoal = function (q) {
    if (this.goal.wait !== null) return isWait(q) && GetDuration(q) === this.goal.wait;
    if (this.goal.target !== null && q.target !== this.goal.target) return false;
    return this.table.IsIntervalSafe(this.goal.kappa, V(q.target), From(q.e));
  };
  // :151-164: each out-edge of the parent's target with the earliest interval it can be traversed in, from the
  // parent's end on. (IsTraversable, :166-184, is not modelled: every edge is traversable.)
  P.GetTraversals = function (parent) {
    var self = this, traversals = [];
    this.graph.out[parent.target].forEach(function (edge) {
      var interval = self.FindEarliestTraversal(edge, self.goal.kappa, parent.e);
      if (interval) traversals.push({ edge: edge, interval: interval });
    });
    return traversals;
  };
  // :186-211
  P.FindEarliestTraversal = function (edge, kappa, earliestStart) {
    return FindEarliestTraversalTrace(this.table, edge, kappa, earliestStart).result;
  };
  // :213-282, without the run-aware cost: a move takes its edge's duration.
  P.AddTraversalNeighbors = function (parent, traversals, neighbors) {
    var self = this, now = parent.e;
    traversals.forEach(function (tr) {
      if (tr.interval.b > now) return;                                              // :229-231
      var turn = IsWheelTurnRequired(parent.mode, tr.edge.type) ? self.wheelTurn : 0;
      var mode = tr.edge.type;
      var edgeCost = GetDuration(tr.interval);                                      // :249
      var interval = Interval(tr.interval.b + turn, tr.interval.b + turn + edgeCost); // :274-275
      var cost = edgeCost + turn + self.stepCost * parent.n;                        // :276
      neighbors.push({ state: State(tr.edge.source, tr.edge.target, interval, parent.n + 1, mode), cost: cost,
                       kind: 'move', edge: tr.edge });
    });
  };
  // :284-323: one wait per later safe interval of each out-edge, not chained.
  P.AddWaitForTraversalNeighbors = function (parent, traversals, neighbors) {
    if (isWait(parent) && !IsZeroDurationWait(parent)) return;                      // :288-291
    var self = this, now = parent.e, v = parent.target, kappa = this.goal.kappa;
    traversals.forEach(function (tr) {
      var d = tr.edge.d;                                                            // :299 (no VRC gate time)
      self.table.GetSafeIntervals(kappa, edgeLoc(tr.edge)).forEach(function (I) {
        var isTraversableNow = I.b <= now && I.e >= now + d;                        // :301-302
        var isTooShort = Math.max(I.b, now) + d >= I.e;                             // :303-304
        if (isTraversableNow || isTooShort) return;
        var wait = I.b - now;                                                       // :309
        var free = self.table.FindSafeInterval(kappa, V(v), now, wait);
        if (!(free && free.b <= now)) return;                                       // :310-315
        var cost = wait * self.waitFactor + self.stepCost * parent.n;               // :317
        neighbors.push({ state: State(v, v, Interval(now, now + wait), parent.n + 1, parent.mode), cost: cost,
                         kind: 'wait', edge: tr.edge, edgeInterval: I });
      });
    });
  };
  // :325-345: the wait a lift goal asks for, at no cost.
  P.AddWaitForGoalNeighbor = function (parent, neighbors) {
    var w = this.goal.wait;
    if (w === null) return;
    var v = parent.target, now = parent.e;
    var free = this.table.FindSafeInterval(this.goal.kappa, V(v), now, w);
    if (!(free && free.b <= now)) return;
    neighbors.push({ state: State(v, v, Interval(now, now + w), parent.n + 1, parent.mode), cost: 0, kind: 'goal-wait' });
  };

  // FindEarliestTraversal (:186-211) with a record of each pass of its loop. Each step is
  // {start, edgeFree, arrival, targetFree, outcome}, outcome 'done' | 'later' (the target pushes the start later)
  // | 'no-edge' | 'no-target'. (The VRC gate time of :189-191 is not modelled.)
  function FindEarliestTraversalTrace(table, edge, kappa, earliestStart) {
    var d = edge.d, steps = [], start = earliestStart;
    for (var guard = 0; guard < 1000; guard++) {
      var step = { from: start };
      steps.push(step);
      var edgeFree = table.FindSafeInterval(kappa, edgeLoc(edge), start, d);
      step.edgeFree = edgeFree;
      if (!edgeFree) { step.outcome = 'no-edge'; return { result: null, steps: steps }; }
      start = Math.max(start, edgeFree.b);
      var arrival = start + d;
      step.start = start; step.arrival = arrival;
      var targetFree = table.FindSafeInterval(kappa, V(edge.target), arrival, 0);
      step.targetFree = targetFree;
      if (!targetFree) { step.outcome = 'no-target'; return { result: null, steps: steps }; }
      if (targetFree.b <= arrival) { step.outcome = 'done'; return { result: Interval(start, arrival), steps: steps }; }
      start = targetFree.b - d;
      step.outcome = 'later'; step.next = start;
    }
    throw new Error('FindEarliestTraversalTrace: no end');
  }

  // ------------------------------------------------------------------ best_first_search.hpp:133-186
  // A* that never reopens a closed state. Ties on f go to the larger g (IsExpandedLater, :60-68); states equal on
  // both are taken in the order they were pushed (the C++ leaves that to the Fibonacci heap).
  function BestFirstSearch(source, env, opts) {
    opts = opts || {};
    var maxExpansions = opts.maxExpansions || 5000000;                              // kMaxExpansions, :51
    var heap = [], seq = 0, discovered = new Map(), order = [];
    var stats = { discovered: 0, expanded: 0, lowered: 0, open: 0 };
    function better(a, b) {
      if (a.f !== b.f) return a.f < b.f;
      if (a.g !== b.g) return a.g > b.g;
      return a.seq < b.seq;
    }
    function up(i) { while (i > 0) { var p = (i - 1) >> 1; if (!better(heap[i], heap[p])) break; var t = heap[i]; heap[i] = heap[p]; heap[p] = t; heap[i].pos = i; heap[p].pos = p; i = p; } }
    function down(i) {
      for (;;) {
        var l = 2 * i + 1, r = l + 1, m = i;
        if (l < heap.length && better(heap[l], heap[m])) m = l;
        if (r < heap.length && better(heap[r], heap[m])) m = r;
        if (m === i) return;
        var t = heap[i]; heap[i] = heap[m]; heap[m] = t; heap[i].pos = i; heap[m].pos = m; i = m;
      }
    }
    function push(node) { node.pos = heap.length; heap.push(node); up(node.pos); }
    function pop() {
      var top = heap[0], last = heap.pop();
      if (heap.length) { heap[0] = last; last.pos = 0; down(0); }
      top.pos = -1;
      return top;
    }
    function discover(state, g, pred, via) {
      var node = { key: stateKey(state), state: state, g: g, h: env.GetHeuristic(state), seq: seq++, pred: pred,
                   closed: false, via: via || null };
      node.f = node.g + node.h;
      discovered.set(node.key, node);
      push(node);
      stats.discovered++;
    }
    discover(source, 0, null);
    var goal = null;
    for (var expansions = 1; heap.length && expansions <= maxExpansions; expansions++) {
      var cur = heap[0];
      if (env.IsGoal(cur.state)) { goal = cur; break; }                              // goal test at pop, :159
      pop();
      cur.closed = true;
      stats.expanded++;
      order.push(cur.key);
      env.GetNeighbors(cur.state).forEach(function (nb) {
        var k = stateKey(nb.state), known = discovered.get(k);
        if (known && known.closed) return;                                          // never reopened, :168-171
        var g = cur.g + nb.cost;
        if (!known) discover(nb.state, g, cur.key, nb);
        else if (g < known.g) {                                                     // :177-181; the stored state is kept
          known.f -= known.g - g; known.g = g; known.pred = cur.key; known.via = nb;
          up(known.pos);
          stats.lowered++;
        }
      });
    }
    stats.open = heap.length;
    var path = null;
    if (goal) {
      path = [];
      for (var n = goal; n; n = n.pred === null ? null : discovered.get(n.pred)) path.unshift(n.state);
    }
    return { path: path, cost: goal ? goal.g : INF, stats: stats, discovered: discovered, order: order,
             goalKey: goal ? goal.key : null };
  }

  // safe_interval_path_planning.cpp:349-361
  function FindSafeIntervalPath(inputs, start, startTime, goal, table, startMode, opts) {
    var env = new SafeIntervalEnvironment(inputs, goal, table);
    var r = BestFirstSearch(State.Start(start, startTime, startMode), env, opts);
    r.env = env;
    return r;
  }

  // safe_interval_agv_planner.cpp:118-141: the zero-length start state is dropped; each other state is a motion.
  function PathToTrajectory(path) {
    return path.filter(function (q) { return q.e - q.b !== 0; }).map(function (q) {
      return { kind: isWait(q) ? 'wait' : 'traverse', source: q.source, target: q.target, b: q.b, e: q.e };
    });
  }

  // ------------------------------------------------------------------ for the figures only
  // An engine.js world as our code's table. The engine counts a collision when the robot and an obstacle are at
  // one configuration at one timestep, or swap along one motion; every motion takes one timestep. This table makes
  // the code's checks give exactly those collisions at whole-second times:
  //   - an obstacle at u during the timesteps a..b blocks the vertex u over [a - 1, b + 1], so the safe intervals
  //     of u are the engine's, with the code's closed ends: ..., [a' , a - 1], [b + 1, ...];
  //   - it also blocks every edge into u over [a - 1, b]: a move along it that would end at u during the pass.
  //     (In the code, the collision table decides which edges a resting entity blocks; this is the figure's choice.)
  //   - an obstacle going from u to v during [t, t + 1] blocks the edge (v, u) over [t, t + 1]: the swap.
  // The blocked intervals are open in effect, because a safe interval keeps the ends it touches.
  function fromEngineWorld(W, E) {
    var edges = [];
    W.out.forEach(function (ms, v) {
      ms.forEach(function (m) {
        if (m.d !== 1) throw new Error('fromEngineWorld: only unit motions');
        edges.push([v, m.u, 1]);
      });
    });
    var graph = makeGraph({ n: W.configs.length, edges: edges, bidirectional: false,
                            labels: W.configs.map(function (c) { return c.label; }) });
    var table = new SafeIntervalTable(), kappa = 0, into = [];
    for (var u = 0; u < graph.n; u++) into.push([]);
    graph.edges.forEach(function (e) { into[e.target].push(e); });
    for (u = 0; u < graph.n; u++) {
      E.timeline(W, u).parts.forEach(function (p) {
        table.BlockInterval(kappa, V(u), Interval(p.a - 1, p.b === INF ? INF : p.b + 1));
        into[u].forEach(function (e) { table.BlockInterval(kappa, edgeLoc(e), Interval(p.a - 1, p.b)); });
      });
    }
    var tEnd = 0;
    W.obstacles.forEach(function (o) { tEnd = Math.max(tEnd, o.start + o.path.length + 1); });
    W.obstacles.forEach(function (o) {
      for (var t = 0; t < tEnd; t++) {
        var p = E.obstacleAt(o, t), q = E.obstacleAt(o, t + 1);
        if (p === null || q === null || p === undefined || q === undefined || p === q) continue;
        if (graph.out[q].some(function (e) { return e.target === p; })) table.BlockInterval(kappa, Ed(q, p), Interval(t, t + 1));
      }
    });
    return { graph: graph, table: table, kappa: kappa, start: W.start, goal: W.goal, t0: W.t0 };
  }

  // The cases of the figure "earliest-traversal": one edge from v (vertex 0) to u (vertex 1) taking d seconds, and
  // what is blocked on the edge and on u. Vertex v is never blocked, so a wait at v is always free.
  //   pushed     the target u is blocked at the arrival times the edge allows, so the loop pushes the start later
  //   carried    the same, but every block of u also blocks the edge (whatever stands at u is in the way of a
  //              move along the edge): the edge's own intervals then already avoid u
  //   none-left  the edge is blocked for ever from some time on
  var TRAVERSAL_CASES = {
    pushed: { d: 2, edge: [[3, 5], [8, 10]], target: [[6, 9], [11, 13]] },
    carried: { d: 2, edge: [[3, 5], [8, 10], [6, 9], [11, 13]], target: [[6, 9], [11, 13]] },
    'none-left': { d: 2, edge: [[3, 5], [9, INF]], target: [[6, 10]] }
  };
  function traversalCase(name) {
    var c = TRAVERSAL_CASES[name], graph = makeGraph({ n: 2, edges: [[0, 1, c.d]], bidirectional: false, labels: ['v', 'u'] });
    var table = new SafeIntervalTable(), edge = graph.edges[0];
    c.edge.forEach(function (x) { table.BlockInterval(0, edgeLoc(edge), Interval(x[0], x[1])); });
    c.target.forEach(function (x) { table.BlockInterval(0, V(1), Interval(x[0], x[1])); });
    return { name: name, d: c.d, graph: graph, table: table, edge: edge };
  }
  // What our code generates at v at time `now` for that edge, and what each wait leads to: the neighbours of a
  // move that arrived at v at `now` (the parent may wait), then, for each wait, whether the move along the edge
  // follows it at once. Returns {traversal, immediate, waits: [{state, next}]}, next being the move or null.
  function traversalCaseNeighbors(cs, now) {
    var env = new SafeIntervalEnvironment({ graph: cs.graph, stepCost: 3 }, Goal.Arrive(0, 1), cs.table);
    var parent = State(0, 0, Interval(now, now), 0);                // the zero-length start: it may wait
    var nbs = env.GetNeighbors(parent);
    var move = nbs.filter(function (x) { return x.kind === 'move'; })[0] || null;
    var waits = nbs.filter(function (x) { return x.kind === 'wait'; }).map(function (w) {
      var next = env.GetNeighbors(w.state).filter(function (x) { return x.kind === 'move'; })[0] || null;
      return { state: w.state, edgeInterval: w.edgeInterval, next: next ? next.state : null,
               earliest: env.FindEarliestTraversal(cs.edge, 0, w.state.e) };
    });
    return { traversal: env.FindEarliestTraversal(cs.edge, 0, now), immediate: move ? move.state : null, waits: waits };
  }

  // The plan of a search as timed points [{v, t}], the form engine.js uses for a path.
  function pathPoints(path) {
    var pts = [{ v: path[0].target, t: path[0].e }];
    path.slice(1).forEach(function (q) {
      var last = pts[pts.length - 1];
      if (last.v !== q.source || last.t !== q.b) pts.push({ v: q.source, t: q.b });
      pts.push({ v: q.target, t: q.e });
    });
    return pts;
  }

  var api = {
    INF: INF, Interval: Interval, From: From, GetDuration: GetDuration, IsBefore: IsBefore, IsOverlapping: IsOverlapping,
    sameInterval: sameInterval, SubtractInterval: SubtractInterval, IsWithin: IsWithin, AllTime: AllTime,
    V: V, Ed: Ed, edgeLoc: edgeLoc, SafeIntervalTable: SafeIntervalTable,
    LOCOMOTE: LOCOMOTE, STRAFE: STRAFE, ROTATION: ROTATION, IsWheelTurnRequired: IsWheelTurnRequired,
    State: State, stateKey: stateKey, isWait: isWait, IsZeroDurationWait: IsZeroDurationWait, Goal: Goal,
    makeGraph: makeGraph, ComputeShortestDurations: ComputeShortestDurations,
    SafeIntervalEnvironment: SafeIntervalEnvironment, FindEarliestTraversalTrace: FindEarliestTraversalTrace,
    BestFirstSearch: BestFirstSearch, FindSafeIntervalPath: FindSafeIntervalPath, PathToTrajectory: PathToTrajectory,
    fromEngineWorld: fromEngineWorld, pathPoints: pathPoints,
    TRAVERSAL_CASES: TRAVERSAL_CASES, traversalCase: traversalCase, traversalCaseNeighbors: traversalCaseNeighbors
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') { window.SIPP = window.SIPP || {}; window.SIPP.code12 = api; }
})();
