// Tests of page/engine.js and page/worlds.js. Run: node research/sipp_tutorial/scripts/test_engine.mjs
// No dependencies. Prints one line per group and a summary; exits with 1 if any check failed.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('./page/engine.js');
const WS = require('./page/worlds.js');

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
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const label = (W, v) => W.configs[v].label;
const iv = (I) => E.fmtInterval(I);
const waitsOf = (plan) => E.stepsOf(plan.points).filter((s) => s.kind === 'wait');
const swapOnly = (it) => it.status === 'blocked' && it.conflicts.length > 0 &&
  it.conflicts.every((c) => c.conflicts.length > 0 && c.conflicts.every((x) => x.kind === 'swap'));

// ------------------------------------------------------------------ paper-fig6
group('paper-fig6: timelines and the expansion of S_B0 (paper Fig. 6 and 7)', () => {
  const W = WS['paper-fig6'], tl = E.timelines(W);
  const A = E.findConfig(W, 'A'), B = E.findConfig(W, 'B'), C = E.findConfig(W, 'C');
  check(same(tl[A].safe.map(iv), ['[0, 5]', '[7, ∞)']), 'A safe intervals');
  check(iv(tl[B].safe[0]) === '[0, 4]', 'B first safe interval');
  check(same(tl[C].safe.map(iv), ['[0, 1]', '[3, 3]', '[5, ∞)']), 'C safe intervals');
  check(same(tl[C].collision.map((c) => c.ks), [[1], [2]]), 'C: obstacle 1 at t = 2, obstacle 2 at t = 4');
  check(W.out[B].length === 2, 'B has two motions (up and down)');
  const items = E.getSuccessors(W, { v: B, j: 0 }, 0, tl).items;
  const by = (u, j) => items.find((it) => it.u === u && it.j === j);
  check(items.length === 5, 'five (motion, interval) pairs');
  check(by(A, 0).status === 'ok' && by(A, 0).tPrime === 1 && by(A, 0).w === 0 && by(A, 0).cost === 1, 'S_A0 at t = 1');
  check(by(A, 1).status === 'window' && by(A, 1).side === 'after' && by(A, 1).thi === 5, 'S_A1 out of the window');
  check(by(C, 0).status === 'ok' && by(C, 0).tPrime === 1, 'S_C0 at t = 1');
  check(by(C, 1).status === 'ok' && by(C, 1).tPrime === 3 && by(C, 1).w === 2 && by(C, 1).cost === 3, 'S_C1 at t = 3 after a wait of 2');
  check(swapOnly(by(C, 2)) && by(C, 2).conflicts[0].t === 5 && by(C, 2).conflicts[0].conflicts[0].k === 2, 'S_C2 rejected by the swap with obstacle 2');
  const r = E.sipp(W);
  check(r.trace[0].state.v === B && r.trace[0].updates.length === 3 &&
        r.trace[0].updates.every((u) => u.status === 'new'), 'the first trace entry adds S_A0, S_C0, S_C1');
  check(r.trace[0].open.length === 3 && r.trace[0].open[0].f <= r.trace[0].open[2].f, 'OPEN after the first step, best first');
});

// ------------------------------------------------------------------ corridor
group('corridor: the properties the teaching figures rely on', () => {
  const W = WS['corridor'], r = E.sipp(W), tl = r.tl;
  check(W.configs.length === 10 && W.grid.rows === 1, 'one row of ten cells');
  const three = tl.filter((t) => t.safe.length === 3).map((t) => label(W, t.v));
  check(three.length >= 1, 'some cell has exactly 3 safe intervals');
  check(same(tl[E.findConfig(W, '4')].safe.map(iv), ['[0, 9]', '[11, 15]', '[18, ∞)']), 'cell 4 intervals');
  check(r.found && r.cost === 20, 'time-optimal plan arrives at t = 20');
  const waits = waitsOf(r.plan);
  check(waits.length >= 2 && new Set(waits.map((w) => w.v)).size >= 2, 'the plan waits at least twice, at different cells');
  check(same(waits.map((w) => [label(W, w.v), w.t0, w.t1]), [['3', 3, 10], ['6', 13, 17]]), 'the waits are at 3 (3 to 10) and 6 (13 to 17)');
  check(E.planAsWalls(W) === null, 'treating the obstacles as walls finds no plan');
  let swaps = 0;
  r.trace.forEach((e) => (e.successors ? e.successors.items : []).forEach((it) => { if (swapOnly(it)) swaps++; }));
  check(swaps >= 1, 'a successor is rejected by the swap check alone');
  const s4 = E.getSuccessors(W, { v: E.findConfig(W, '4'), j: 0 }, 4, tl).items.find((it) => label(W, it.u) === '5' && it.j === 1);
  check(s4 && swapOnly(s4), 'from cell 4 in [0, 9] at t = 4, cell 5 in [10, inf) is a swap');
  const a = E.astarTime(W, { T: 30 });
  check(a.found && a.cost === r.cost, 'A* with time finds the same cost');
  check(a.stats.expanded >= 4 * r.stats.expanded, 'SIPP expands several times fewer states (' + r.stats.expanded + ' against ' + a.stats.expanded + ')');
  check(r.stats.expanded === 13 && a.stats.expanded === 72, 'frozen counts 13 and 72');
});

// ------------------------------------------------------------------ doorway
group('doorway: walls fail, time waits and goes through (paper Fig. 1)', () => {
  const W = WS['doorway'], r = E.sipp(W), door = E.configAt(W, 4, 2);
  check(E.planAsWalls(W) === null, 'no path with the obstacle as walls');
  check(r.found && waitsOf(r.plan).length >= 1, 'the plan waits');
  check(r.plan.points.some((p) => p.v === door), 'the plan goes through the doorway');
  check(r.cost === 11, 'arrives at t = 11');
});

// ------------------------------------------------------------------ grid
group('grid: the full-trace world (paper Fig. 9 in spirit)', () => {
  const W = WS['grid'], r = E.sipp(W);
  check(W.grid.cols === 8 && W.grid.rows === 6, '8 by 6');
  const st = E.stepsOf(r.plan.points);
  check(st[0].kind === 'wait' && st[1].kind === 'move', 'the first action is a wait and a move');
  check(waitsOf(r.plan).length >= 2, 'another wait later');
  check(r.tl.some((t) => t.safe.length === 3), 'some cell has 3 safe intervals');
  check(r.stats.expanded >= 15 && r.stats.expanded <= 40, 'between 15 and 40 expansions (' + r.stats.expanded + ')');
  check(r.cost === 15 && r.stats.expanded === 29, 'frozen: arrival 15, 29 expansions');
  const last = r.trace[r.trace.length - 1];
  check(last.goal && last.state.v === W.goal, 'the trace ends with the goal expanded');
  check(r.trace.every((e) => e.open.every((o, i) => i === 0 || e.open[i - 1].f <= o.f)), 'every OPEN snapshot is sorted by f');
  check(r.trace.every((e, i) => i === 0 || e.f >= r.trace[i - 1].f), 'f never decreases along the expansions (consistent h)');
});

// ------------------------------------------------------------------ every named world
group('named worlds: plans are valid and agree with A* with time', () => {
  WS.names.forEach((n) => {
    const W = WS[n], r = E.sipp(W), a = E.astarTime(W, { T: 40 });
    const c = E.checkPath(W, r.plan.points);
    check(c.ok && c.startsRight && c.atGoal && c.staysSafe, n + ': SIPP plan passes the checker');
    check(a.found && a.cost === r.cost, n + ': same cost as A* with time');
    check(E.checkPath(W, a.plan.points).ok, n + ': the A* plan passes the checker');
    check(W.description && W.properties.length > 0, n + ': has a description and properties');
  });
  const W = WS['paper-fig6'], B = E.findConfig(W, 'B'), C = E.findConfig(W, 'C');
  const bad = E.checkPath(W, [{ v: B, t: 0 }, { v: B, t: 4 }, { v: C, t: 5 }]);
  check(!bad.ok && bad.errors.some((e) => e.kind === 'swap' && e.k === 2), 'the checker catches the swap of S_C2');
  const bad2 = E.checkPath(W, [{ v: B, t: 0 }, { v: B, t: 6 }]);
  check(!bad2.ok && bad2.errors.some((e) => e.kind === 'vertex' && e.t === 5), 'the checker catches a wait through a collision');
  const cnt = E.countStates(W, 20);
  check(cnt.nTime === W.configs.length * 20 && cnt.nSipp === cnt.m.reduce((x, y) => x + y, 0), 'countStates');
});

// ------------------------------------------------------------------ random worlds
group('random worlds: SIPP cost equals A* with time, every plan is collision-free', () => {
  let compared = 0, both = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const W = E.randomWorld(seed, { nObs: 1 + (seed % 7), cols: 6 + (seed % 4), rows: 5 + (seed % 3) });
    const T = 40, r = E.sipp(W, { trace: false }), a = E.astarTime(W, { T, trace: false });
    compared++;
    if (r.found) {
      const c = E.checkPath(W, r.plan.points);
      check(c.ok && c.startsRight && c.staysSafe, 'seed ' + seed + ': SIPP plan is valid ' + JSON.stringify(c.errors));
    }
    if (a.found) {
      both++;
      check(r.found && r.cost === a.cost, 'seed ' + seed + ': SIPP ' + r.cost + ' against A* with time ' + a.cost);
      check(E.checkPath(W, a.plan.points).ok, 'seed ' + seed + ': A* plan is valid');
    } else if (r.found) {
      check(r.cost > T, 'seed ' + seed + ': A* with time missed a plan of cost ' + r.cost + ' within T = ' + T);
    }
  }
  console.log('      ' + compared + ' worlds, ' + both + ' solved by both');
});

// ------------------------------------------------------------------ Theorem 1
group('Theorem 1: an earlier arrival never has fewer successors', () => {
  let pairs = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const W = E.randomWorld(1000 + seed, { nObs: 3 + (seed % 4) }), tl = E.timelines(W);
    W.configs.forEach((c) => tl[c.v].safe.forEach((I) => {
      const hi = Math.min(I.b, I.a + 8);
      for (let t0 = I.a; t0 < hi; t0++) {
        const early = E.getSuccessors(W, { v: c.v, j: I.j }, t0, tl).items.filter((x) => x.status === 'ok');
        const late = E.getSuccessors(W, { v: c.v, j: I.j }, t0 + 1, tl).items.filter((x) => x.status === 'ok');
        late.forEach((x) => {
          const y = early.find((z) => z.u === x.u && z.j === x.j);
          check(y && y.tPrime <= x.tPrime, 'seed ' + seed + ': successor lost by arriving earlier');
        });
        pairs++;
      }
    }));
  }
  console.log('      ' + pairs + ' pairs of arrival times');
});

// ------------------------------------------------------------------ Theorem 3
group('Theorem 3: n passes through a configuration give at most n + 1 safe intervals', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const W = E.randomWorld(2000 + seed, { nObs: 2 + (seed % 6) });
    E.timelines(W).forEach((t) => check(t.safe.length <= t.parts.length + 1, 'seed ' + seed + ' config ' + t.v));
  }
});

console.log('\n' + groups.length + ' groups, ' + passed + ' checks passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
