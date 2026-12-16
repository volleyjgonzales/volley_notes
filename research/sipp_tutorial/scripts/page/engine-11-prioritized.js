// Prioritized planning on top of engine.sipp(), for the figure `prioritized` of 11-many-robots.md. The robots are
// planned one at a time in a given order; each finished plan becomes a moving obstacle for the robots after it, and
// the robot stays at its goal after it arrives.
//
// The file has no page dependencies. A <script> tag puts it on window.SIPP.prioritized; Node gets it from require().
//
// SIPP.prioritized (Node: require('./engine-11-prioritized.js'))
//   asObstacle(points, name)     A timed path as an obstacle of engine.js: its cell at every timestep from the
//                                path's first time to its last, then it stays ('after: stay'). Moves must take 1.
//   worldFor(base, robot, done)  The world robot {name, start, goal} plans in: base's configurations and motions, base's
//                                obstacles, then one obstacle per planned robot in done ([{robot, plan}]). Its number
//                                k is robot.k when the robot has one (so a robot keeps its colour whatever the
//                                order), otherwise the next free number.
//   plan(base, robots, order)    Plan robots[order[0]], then robots[order[1]], ... with engine.sipp().
//                                Returns {ok, order, runs: [{i, robot, world, result}], total, makespan, failedAt}.
//                                ok is false when a robot finds no plan; the robots after it are not planned and
//                                failedAt is its position in the order. total is the sum of the arrival times and
//                                makespan the latest one (both Infinity when ok is false).
//   orders(n)                    Every order of n robots, as arrays of indices: orders(3) has 6.
//   jointCheck(base, robots, plans)  Do these plans (points per robot) avoid each other: no two robots in one cell
//                                at one timestep, no swap, a robot that has arrived stays? {ok, conflicts}
(function () {
  'use strict';
  var E = typeof window !== 'undefined' && window.SIPP && window.SIPP.engine ? window.SIPP.engine : require('./engine.js');

  // the configuration a timed path is at at every timestep from its first time to its last
  function cellsOf(points) {
    var cells = [], i = 0;
    for (var t = points[0].t; t <= points[points.length - 1].t; t++) {
      while (i + 1 < points.length && points[i + 1].t <= t) i++;
      var p = points[i], q = points[i + 1];
      if (q && q.v !== p.v && t > p.t) throw new Error('asObstacle: a move longer than one timestep');
      cells.push(p.v);
    }
    return cells;
  }
  function asObstacle(points, name) {
    return { name: name, start: points[0].t, path: cellsOf(points), before: 'absent', after: 'stay' };
  }

  function worldFor(base, robot, done) {
    var W = {
      name: base.name + ': ' + robot.name, description: base.description, configs: base.configs, out: base.out, grid: base.grid,
      start: robot.start, goal: robot.goal, t0: base.t0 || 0, obstacles: []
    };
    base.obstacles.forEach(function (o) { W.obstacles.push(Object.assign({}, o, { k: W.obstacles.length + 1 })); });
    done.forEach(function (d) {
      var o = asObstacle(d.plan.points, d.robot.name);
      o.k = d.robot.k || W.obstacles.length + 1;
      o.robot = d.robot.name;
      W.obstacles.push(o);
    });
    return W;
  }

  function plan(base, robots, order) {
    var done = [], runs = [], res = { ok: true, order: order.slice(), runs: runs, total: 0, makespan: 0, failedAt: -1 };
    for (var n = 0; n < order.length; n++) {
      var robot = robots[order[n]], W = worldFor(base, robot, done), r = E.sipp(W, { trace: false });
      runs.push({ i: order[n], robot: robot, world: W, result: r });
      if (!r.found) { res.ok = false; res.failedAt = n; res.total = res.makespan = Infinity; break; }
      done.push({ robot: robot, plan: r.plan });
      res.total += r.plan.arrival;
      res.makespan = Math.max(res.makespan, r.plan.arrival);
    }
    return res;
  }

  function orders(n) {
    if (n === 0) return [[]];
    var r = [];
    orders(n - 1).forEach(function (o) { for (var i = 0; i <= o.length; i++) r.push(o.slice(0, i).concat([n - 1], o.slice(i))); });
    return r.sort(function (a, b) { return a.join() < b.join() ? -1 : 1; });
  }

  function jointCheck(base, robots, plans) {
    var conflicts = [], T = 0, at = plans.map(function (p) { return asObstacle(p.points, ''); });
    plans.forEach(function (p) { T = Math.max(T, p.points[p.points.length - 1].t); });
    for (var t = 0; t <= T + 1; t++) {
      for (var a = 0; a < at.length; a++) {
        for (var b = a + 1; b < at.length; b++) {
          var pa = E.obstacleAt(at[a], t), pb = E.obstacleAt(at[b], t);
          if (pa !== null && pa === pb) conflicts.push({ kind: 'vertex', a: a, b: b, t: t, v: pa });
          var na = E.obstacleAt(at[a], t + 1), nb = E.obstacleAt(at[b], t + 1);
          if (pa !== null && pb !== null && pa !== na && pa === nb && pb === na) conflicts.push({ kind: 'swap', a: a, b: b, t: t });
        }
      }
    }
    return { ok: conflicts.length === 0, conflicts: conflicts };
  }

  var api = { asObstacle: asObstacle, worldFor: worldFor, plan: plan, orders: orders, jointCheck: jointCheck };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') { window.SIPP = window.SIPP || {}; window.SIPP.prioritized = api; }
})();
