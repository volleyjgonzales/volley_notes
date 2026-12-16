// Tests of engine-11-prioritized.js and worlds-11-robots.js: what 11-many-robots.md says about the bays world.
// Run: node research/sipp_tutorial/scripts/test_11_prioritized.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('./page/engine.js');
const PR = require('./page/engine-11-prioritized.js');
const { bays } = require('./page/worlds-11-robots.js');

let passed = 0, failed = 0;
function check(cond, what) { if (cond) { passed++; return; } failed++; console.log('  FAIL: ' + what); }
function group(name, fn) {
  const before = failed, p0 = passed;
  try { fn(); } catch (err) { failed++; console.log('  FAIL: ' + name + ' threw ' + (err.stack || err)); }
  console.log((failed === before ? 'ok   ' : 'FAIL ') + name + '  (' + (passed - p0) + ' checks)');
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const { world: W, robots } = bays();
const lab = (v) => W.configs[v].label;
const name = (o) => o.map((i) => i + 1).join(',');
const all = Object.fromEntries(PR.orders(3).map((o) => [name(o), PR.plan(W, robots, o)]));

group('asObstacle: a plan becomes an obstacle that stays at its goal', () => {
  const o = PR.asObstacle([{ v: 0, t: 0 }, { v: 0, t: 2 }, { v: 1, t: 3 }], 'x');
  check(same(o.path, [0, 0, 0, 1]) && o.after === 'stay' && o.start === 0, 'cells per timestep, then stay');
  check(E.obstacleAt(o, 50) === 1, 'still at its goal much later');
});

group('bays: alone, each robot is quick', () => {
  check(same(robots.map((r) => E.sipp(PR.worldFor(W, r, [])).cost), [5, 2, 5]), 'robot 1: 5, robot 2: 2, robot 3: 5');
  check(PR.orders(3).length === 6, 'six orders');
});

group('bays: the orders 1,2,3 and 1,3,2 and 2,1,3 add up to 15', () => {
  ['1,2,3', '1,3,2', '2,1,3'].forEach((k) => {
    const r = all[k];
    check(r.ok && r.total === 15 && r.makespan === 8, k + ': total 15, makespan 8');
    const r3 = r.runs.find((x) => x.robot.k === 3).result.plan.points;
    check(r3.some((p) => lab(p.v) === 'e0'), k + ': robot 3 steps into the bay e0');
    check(r.runs.find((x) => x.robot.k === 1).result.plan.arrival === 5, k + ': robot 1 goes straight');
  });
});

group('bays: the order 3,1,2 adds up to 24', () => {
  const r = all['3,1,2'];
  check(r.ok && r.total === 24, 'total 24');
  const p1 = r.runs[1].result.plan, p2 = r.runs[2].result.plan;
  check(p1.points.some((p) => lab(p.v) === 'c0') && p1.arrival === 8, 'robot 1 hides in c0 and arrives at 8');
  const w = E.stepsOf(p2.points).find((s) => s.kind === 'wait');
  check(w && lab(w.v) === 'e0' && w.t1 === 7 && p2.arrival === 11, 'robot 2 waits in e0 until 7 and arrives at 11');
});

group('bays: in the orders 2,3,1 and 3,2,1 robot 1 finds no plan', () => {
  ['2,3,1', '3,2,1'].forEach((k) => {
    const r = all[k];
    check(!r.ok && r.failedAt === 2 && r.runs[2].robot.k === 1, k + ': robot 1, planned last, fails');
    const p3 = r.runs.find((x) => x.robot.k === 3).result.plan;
    check(p3.arrival === 5 && E.stepsOf(p3.points).every((s) => s.kind === 'move'), k + ': robot 3 goes straight to b1');
    // not a horizon or search artefact: A* with a time dimension finds nothing either
    check(!E.astarTime(r.runs[2].world, { T: 60, trace: false }).found, k + ': A* with time agrees');
  });
});

group('bays: in the order 3,1,2 the goal c0 of robot 2 has an interval that ends', () => {
  const W2 = all['3,1,2'].runs[2].world, f = (l) => E.findConfig(W2, l);
  check(same(E.timeline(W2, f('c0')).safe.map(E.fmtInterval), ['[0, 2]', '[5, ∞)']), 'c0 safe during [0, 2] and [5, inf) for robot 2');
  const early = E.checkPath(W2, [{ v: f('d1'), t: 0 }, { v: f('c1'), t: 1 }, { v: f('c0'), t: 2 }]);
  check(early.ok && !early.staysSafe, 'arriving at c0 at 2 is collision-free but cannot stay');
});

group('bays: every plan returned is collision-free, alone and together', () => {
  Object.entries(all).forEach(([k, r]) => {
    r.runs.forEach((x) => { if (x.result.found) check(E.checkPath(x.world, x.result.plan.points).ok, k + ': ' + x.robot.name + ' valid in its world'); });
    if (r.ok) {
      const plans = []; r.runs.forEach((x) => { plans[x.i] = x.result.plan; });
      check(PR.jointCheck(W, robots, plans).ok, k + ': the three plans avoid each other');
    }
  });
});

group('jointCheck catches a vertex conflict and a swap', () => {
  const a = { points: [{ v: 0, t: 0 }, { v: 1, t: 1 }] }, b = { points: [{ v: 1, t: 0 }, { v: 0, t: 1 }] };
  check(PR.jointCheck(W, [], [a, b]).conflicts.some((c) => c.kind === 'swap'), 'swap');
  const c2 = { points: [{ v: 2, t: 0 }, { v: 1, t: 1 }] };
  check(PR.jointCheck(W, [], [a, c2]).conflicts.some((c) => c.kind === 'vertex'), 'vertex');
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
