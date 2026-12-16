// Tests of page/engine-12-code.js, the model of our motion planner's safe interval search that the figures of
// "SIPP in our code" run. The first groups redo cases of the C++ unit tests (motion_planner/test/
// safe_interval_table_tests.cpp, safe_interval_path_planning_tests.cpp at commit 3c280a78d) on the model.
// Run: node research/sipp_tutorial/scripts/test_12_code.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('./page/engine.js');
const WS = require('./page/worlds.js');
const C = require('./page/engine-12-code.js');

let passed = 0, failed = 0;
const groups = [];
function check(cond, what) {
  if (cond) { passed++; return; }
  failed++;
  console.log('  FAIL: ' + what);
}
function group(name, fn) {
  const before = failed, p0 = passed;
  try { fn(); } catch (err) { failed++; console.log('  FAIL: ' + name + ' threw ' + (err.stack || err)); }
  groups.push(name);
  console.log((failed === before ? 'ok   ' : 'FAIL ') + name + '  (' + (passed - p0) + ' checks)');
}
const INF = Infinity;
const iv = (b, e) => C.Interval(b, e);
const eq = (I, b, e) => I !== null && I.b === b && I.e === e;
const K = 0, LOC = C.Ed(1, 2);

// ------------------------------------------------------------------ safe_interval_table_tests.cpp
group('SafeIntervalTable.BlockInterval (safe_interval_table_tests.cpp:17-55)', () => {
  const T = new C.SafeIntervalTable();
  check(T.GetSafeIntervals(K, LOC).length === 1, 'nothing blocked: one interval');
  T.BlockInterval(K, LOC, iv(30, 40));
  check(T.GetSafeIntervals(K, LOC).length === 2, '[30, 40] blocked: two');
  T.BlockInterval(K, LOC, iv(0, 10));
  check(T.GetSafeIntervals(K, LOC).length === 3, '[0, 10] blocked: three');
  T.BlockInterval(K, LOC, iv(1, 6));
  check(T.GetSafeIntervals(K, LOC).length === 3, 'a block inside a blocked span changes nothing');
});

group('SafeIntervalTable.FindSafeInterval (safe_interval_table_tests.cpp:57-112)', () => {
  const T = new C.SafeIntervalTable();
  check(eq(T.FindSafeInterval(K, LOC, 10, 10), -INF, INF), 'empty table: all of time');
  T.BlockInterval(K, LOC, iv(30, 40));
  check(eq(T.FindSafeInterval(K, LOC, 35, 10), 40, INF), 'from inside the block: the next interval');
  check(eq(T.FindSafeInterval(K, LOC, 45, 10), 40, INF), 'from inside the second interval: that interval');
  const U = new C.SafeIntervalTable();
  U.BlockInterval(K, LOC, iv(-INF, 0));
  U.BlockInterval(K, LOC, iv(10, 30));
  U.BlockInterval(K, LOC, iv(40, INF));
  check(U.FindSafeInterval(K, LOC, 15, 100) === null, 'longer than any interval: none');
  check(U.FindSafeInterval(K, LOC, 100, 5) === null, 'after every interval: none');
});

group('SafeIntervalTable.IsIntervalSafe (safe_interval_table_tests.cpp:114-170)', () => {
  const T = new C.SafeIntervalTable(), v = C.V(1);
  check(T.IsIntervalSafe(K, v, iv(10, 20)) && T.IsIntervalSafe(K, v, iv(0, 100)) && T.IsIntervalSafe(K, v, iv(-10, 20)),
        'empty table: everything is safe');
  const U = new C.SafeIntervalTable();
  U.BlockInterval(K, v, iv(-INF, 0));
  U.BlockInterval(K, v, iv(10, 30));
  U.BlockInterval(K, v, iv(40, INF));
  check(!U.IsIntervalSafe(K, v, iv(-10, -5)), 'before the first: not safe');
  check(!U.IsIntervalSafe(K, v, iv(40, 45)), 'after the second: not safe (touching counts as before)');
  check(U.IsIntervalSafe(K, v, iv(0, 5)), 'inside the first: safe');
  check(!U.IsIntervalSafe(K, v, iv(5, 35)), 'across two intervals: not safe');
});

group('SafeIntervalTable.GetSafeIntervals (safe_interval_table_tests.cpp:193-236)', () => {
  const T = new C.SafeIntervalTable();
  const all = T.GetSafeIntervals(K, LOC);
  check(all.length === 1 && eq(all[0], -INF, INF), 'nothing blocked: all of time');
  T.BlockInterval(K, LOC, iv(30, 40));
  const two = T.GetSafeIntervals(K, LOC);
  check(two.length === 2 && eq(two[0], -INF, 30) && eq(two[1], 40, INF), '[-inf, 30] and [40, inf]');
});

group('Interval conventions (interval.hpp:29-30, safe_interval_table.hpp:126-128)', () => {
  check(C.IsBefore(iv(0, 5), iv(5, 9)) && !C.IsOverlapping(iv(0, 5), iv(5, 9)), 'touching intervals do not overlap');
  const T = new C.SafeIntervalTable(), v = C.V(1);
  T.BlockInterval(K, v, iv(5, 7));
  const s = T.GetSafeIntervals(K, v);
  check(eq(s[0], -INF, 5) && eq(s[1], 7, INF), 'a safe interval keeps the ends it touches');
  check(T.IsIntervalSafe(K, v, iv(0, 5)) && T.IsIntervalSafe(K, v, iv(7, 9)), 'so a wait may end or begin at a block');
  T.BlockInterval(K, v, iv(7, 9));
  const s2 = T.GetSafeIntervals(K, v);
  check(s2.length === 2 && eq(s2[1], 9, INF), 'two touching blocks leave no instant between them');
  let threw = false;
  try { C.Interval(3, 2); } catch (e) { threw = true; }
  check(threw, 'an interval that ends before it begins throws (interval.cpp:86-90)');
});

// ------------------------------------------------------------------ safe_interval_path_planning_tests.cpp
// A line of four vertices 0 - 1 - 2 - 3, every move 2 s.
const line = () => C.makeGraph({ n: 4, edges: [[0, 1, 2], [1, 2, 2], [2, 3, 2]] });

group('UnconstrainedWait: a lift goal is the start and one wait (safe_interval_path_planning_tests.cpp:181-215)', () => {
  const g = line(), T = new C.SafeIntervalTable();
  const r = C.FindSafeIntervalPath({ graph: g }, 0, 100, C.Goal.Wait(K, 5), T);
  check(r.path && r.path.length === 2, 'two states');
  check(r.path[0].source === 0 && r.path[0].b === 100 && r.path[0].e === 100, 'the zero-length start state first');
  const w = r.path[1];
  check(w.source === 0 && w.target === 0 && w.b === 100 && w.e === 105, 'then the wait [begin, begin + 5]');
  check(r.cost === 0, 'the wait a lift goal asks for costs nothing (:341-344)');
});

group('VertexConstraint: a blocked goal and its edge delay the arrival (safe_interval_path_planning_tests.cpp:113-179)', () => {
  const g = line(), T = new C.SafeIntervalTable();
  T.BlockInterval(K, C.V(3), iv(0, 30));
  T.BlockInterval(K, C.Ed(2, 3), iv(0, 30));
  const r = C.FindSafeIntervalPath({ graph: g }, 0, 0, C.Goal.Arrive(K, 3), T);
  const last = r.path[r.path.length - 1];
  check(r.path[0].b === 0 && r.path[0].e === 0, 'starts with the start state');
  check(last.target === 3 && last.b >= 30, 'the last move begins after the block: ' + last.b);
  check(r.path.some((q) => C.isWait(q) && q.e - q.b > 0), 'by waiting once');
});

group('The test comment "Need an edge constraint as well": with the vertex alone, no wait is generated', () => {
  const g = line(), T = new C.SafeIntervalTable();
  T.BlockInterval(K, C.V(3), iv(0, 30));
  const r = C.FindSafeIntervalPath({ graph: g }, 0, 0, C.Goal.Arrive(K, 3), T);
  const waits = r.path.filter((q) => C.isWait(q) && q.e - q.b > 0);
  const moves = r.path.filter((q) => !C.isWait(q));
  check(r.path[r.path.length - 1].e >= 30, 'the goal is still reached after the block');
  check(waits.length === 0 && moves.length > 3, 'but by moving back and forth, not by waiting: ' + moves.length + ' moves');
});

group('StrafeStartPaysWheelTurn: starting in another drive mode costs one wheel turn (:346-394)', () => {
  const g = line(), T = new C.SafeIntervalTable(), inputs = { graph: g, wheelTurn: 1.5 };
  const end = (mode) => { const r = C.FindSafeIntervalPath(inputs, 0, 0, C.Goal.Arrive(K, 3), T, mode); return r.path[r.path.length - 1].e; };
  check(end(C.STRAFE) - end(C.LOCOMOTE) === 1.5, 'the difference is the wheel turn');
  const r = C.FindSafeIntervalPath(inputs, 0, 0, C.Goal.Arrive(K, 3), T, C.STRAFE);
  check(r.path[1].b === 1.5, 'the first move starts 1.5 s late (:274-275)');
});

// ------------------------------------------------------------------ the parts of the search, one at a time
group('FindEarliestTraversal: the loop of the figure "earliest-traversal" (:186-211)', () => {
  const P = C.traversalCase('pushed');
  const tr = C.FindEarliestTraversalTrace(P.table, P.edge, K, 2);
  check(eq(tr.result, 11, 13), 'from 2: crosses during [11, 13]');
  check(tr.steps.length === 3 && tr.steps[0].outcome === 'later' && tr.steps[1].outcome === 'later' && tr.steps[2].outcome === 'done',
        'in three passes, the target pushing the start twice');
  check(tr.steps[0].start === 5 && tr.steps[0].arrival === 7 && tr.steps[0].next === 7, 'pass 1: start 5, arrive 7 in a block, next 7');
  check(tr.steps[1].start === 10 && tr.steps[1].next === 11, 'pass 2: the edge moves it to 10, the target to 11');
  check(eq(C.FindEarliestTraversalTrace(P.table, P.edge, K, 0).result, 0, 2), 'from 0: at once');
  const N = C.traversalCase('none-left');
  const tn = C.FindEarliestTraversalTrace(N.table, N.edge, K, 5);
  check(tn.result === null, 'none-left from 5: no traversal');
  check(tn.steps.length === 2 && tn.steps[0].outcome === 'later' && tn.steps[1].outcome === 'no-edge', 'none-left: the target pushes once, then no edge interval is left');
});

group('Waits aim at the edge, not at the found traversal: a dead end when the target pushes', () => {
  const P = C.traversalCase('pushed'), n = C.traversalCaseNeighbors(P, 2);
  check(n.immediate === null, 'from 2 the move cannot start at once');
  check(n.waits.length === 2 && n.waits[0].state.e === 5 && n.waits[1].state.e === 10, 'one wait per later edge interval: to 5 and to 10');
  check(n.waits.every((w) => w.next === null), 'no move follows either wait: the target pushes the start past the wait');
  const Q = C.traversalCase('carried'), m = C.traversalCaseNeighbors(Q, 2);
  check(m.waits.length === 1 && m.waits[0].state.e === 13 && m.waits[0].next !== null && m.waits[0].next.b === 13,
        'when the edge carries the target\'s blocks, the wait to 13 is followed by the move at 13');
});

group('Waits are not chained, and cost half their length plus the step penalty (:288-291, :317)', () => {
  const P = C.traversalCase('carried');
  const env = new C.SafeIntervalEnvironment({ graph: P.graph }, C.Goal.Arrive(K, 1), P.table);
  const parent = C.State(0, 0, iv(2, 2), 4);
  const w = env.GetNeighbors(parent).filter((x) => x.kind === 'wait')[0];
  check(w.cost === (13 - 2) * 0.5 + 3 * 4, 'cost = w / 2 + kStepCost * n_q');
  check(env.GetNeighbors(w.state).every((x) => x.kind !== 'wait'), 'a wait gets no wait');
});

// ------------------------------------------------------------------ against engine.js
group('Same arrival as engine.sipp when the cost is time (stepCost 0, waits in full)', () => {
  const run = (W) => {
    const M = C.fromEngineWorld(W, E);
    const r = C.FindSafeIntervalPath({ graph: M.graph, stepCost: 0, waitFactor: 1 }, M.start, M.t0, C.Goal.Arrive(K, M.goal),
                                     M.table, undefined, { maxExpansions: 100000 });
    return r.path ? r.path[r.path.length - 1].e : null;
  };
  WS.names.forEach((n) => { const s = E.sipp(WS[n], { trace: false }); check(run(WS[n]) === s.cost + WS[n].t0, n + ': ' + s.cost); });
  // Random worlds, skipping those with a safe interval of one timestep: the code's table has no instants (two
  // touching blocks leave nothing between them), so the conversion cannot represent those.
  let n = 0;
  for (let seed = 1; seed <= 3000; seed++) {
    const W = E.randomWorld(seed, { cols: 7, rows: 5, nObs: 3 });
    if (E.timelines(W).some((t) => t.safe.some((I) => I.a === I.b))) continue;
    const s = E.sipp(W, { trace: false });
    if (!s.found) continue;
    n++;
    check(run(W) === s.cost + W.t0, 'random seed ' + seed);
  }
  check(n >= 50, 'enough random worlds compared: ' + n);
});

group('The corridor with the code\'s cost: a later arrival with fewer steps', () => {
  const W = WS.corridor, M = C.fromEngineWorld(W, E);
  const r = C.FindSafeIntervalPath({ graph: M.graph }, M.start, M.t0, C.Goal.Arrive(K, M.goal), M.table);
  const last = r.path[r.path.length - 1];
  const waits = r.path.filter((q) => C.isWait(q) && q.e > q.b);
  check(last.e === 23, 'arrives at 23, not 20');
  check(waits.length === 1 && waits[0].target === 3 && waits[0].b === 3 && waits[0].e === 17, 'one wait, at cell 3 from 3 to 17');
  check(r.cost === 151, 'its cost is 151');
  const t = C.FindSafeIntervalPath({ graph: M.graph, stepCost: 0, waitFactor: 1 }, M.start, M.t0, C.Goal.Arrive(K, M.goal), M.table);
  const tw = t.path.filter((q) => C.isWait(q) && q.e > q.b);
  check(t.path[t.path.length - 1].e === 20 && tw.length === 2 && tw[0].e === 10 && tw[1].b === 13 && tw[1].e === 17,
        'with time as the cost: arrives at 20, waiting at 3 until 10 and at 6 from 13 to 17, as engine.sipp');
  // The textbook plan, costed as the code costs it: 9 moves, waits 7 and 4, 11 steps.
  check(9 + (7 + 4) * 0.5 + 3 * (10 * 11 / 2) === 179.5, 'the time-optimal plan would cost 179.5 under the code\'s cost');
  const M2 = C.fromEngineWorld(W, E);
  const vtl = M2.table.GetSafeIntervals(K, C.V(4));
  check(vtl.length === 3 && eq(vtl[0], -INF, 9) && eq(vtl[1], 11, 15) && eq(vtl[2], 18, INF), 'cell 4 has the engine\'s safe intervals');
  const etl = M2.table.GetSafeIntervals(K, C.Ed(3, 4));
  check(etl.length === 3 && eq(etl[0], -INF, 9) && eq(etl[1], 10, 15) && eq(etl[2], 17, INF), 'edge 3 to 4: [-inf, 9], [10, 15], [17, inf]');
});

group('Closed states are not reopened; ties go to the larger g (best_first_search.hpp:60-68, :168-171)', () => {
  // Two ways into vertex 1 at the same time: the same state, kept once.
  const g = C.makeGraph({ n: 3, edges: [[0, 1, 1], [1, 2, 1]] }), T = new C.SafeIntervalTable();
  const r = C.FindSafeIntervalPath({ graph: g }, 0, 0, C.Goal.Arrive(K, 2), T);
  check(r.path.length === 3 && r.cost === 1 + 1 + 3, 'two moves: 1, then 1 + 3 * 1');
  let keys = new Set(); let dup = false;
  r.order.forEach((k) => { if (keys.has(k)) dup = true; keys.add(k); });
  check(!dup, 'no state is expanded twice');
});

console.log('\n' + groups.length + ' groups, ' + passed + ' checks passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
