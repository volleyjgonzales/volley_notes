// Tests of page/engine-04-space-time.js and of the facts the figures of 02-problem.md and 04-space-time.md show.
// Run: node research/sipp_tutorial/scripts/test_04_space_time.mjs. Exits with 1 if any check failed.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('./page/engine.js');
const WS = require('./page/worlds.js');
const X = require('./page/engine-04-space-time.js');

let passed = 0, failed = 0;
function check(cond, what) { if (cond) { passed++; return; } failed++; console.log('  FAIL: ' + what); }
function group(name, fn) {
  const before = failed, p0 = passed;
  try { fn(); } catch (err) { failed++; console.log('  FAIL: ' + name + ' threw ' + (err.stack || err)); }
  console.log((failed === before ? 'ok   ' : 'FAIL ') + name + '  (' + (passed - p0) + ' checks)');
}

group('doorway: walls give no path, time gives a valid plan, for every start of the obstacle the figure offers', () => {
  for (let s = -2; s <= 6; s++) {
    const W = WS.get('doorway');
    W.obstacles[0].start = s;
    check(E.planAsWalls(W) === null, 'walls leave no path at start ' + s);
    const r = E.sipp(W), a = E.astarTime(W, { T: 30 });
    check(r.found && E.checkPath(W, r.plan.points).ok, 'sipp plan valid at start ' + s);
    check(a.found && a.cost === r.cost, 'astarTime agrees with sipp at start ' + s);
  }
  const W = WS.get('doorway'), r = E.sipp(W);
  const waits = E.stepsOf(r.plan.points).filter((x) => x.kind === 'wait');
  check(r.cost === 11 && waits.length === 1 && W.configs[waits[0].v].label === 'c2' && waits[0].t0 === 2 && waits[0].t1 === 5,
        'default doorway: wait at c2 from 2 to 5, arrive at 11');
});

group('corridor: the horizon T', () => {
  const W = WS.corridor;
  for (let T = 10; T <= 19; T++) check(!E.astarTime(W, { T }).found, 'no plan by T = ' + T);
  for (let T = 20; T <= 36; T++) {
    const a = E.astarTime(W, { T });
    check(a.found && a.cost === 20 && E.checkPath(W, a.plan.points).ok, 'plan of cost 20 at T = ' + T);
  }
  check(E.astarTime(W, { T: 30 }).stats.expanded === 72, '72 expansions at T = 30');
});

group('corridor: checking only the two ends of a move lets the plan swap with the walker', () => {
  const W = WS.corridor, r = X.astarTimeEndsOnly(W, { T: 30 });
  check(r.found && r.cost < 20, 'the ends-only search finds a shorter plan');
  const sw = X.swapsOf(W, r.plan.points);
  check(sw.length === 1 && sw[0].k === 1, 'that plan swaps once with the walker');
  const errs = E.checkPath(W, r.plan.points).errors;
  check(errs.length > 0 && errs.every((e) => e.kind === 'swap'), 'checkPath rejects it for the swap and nothing else');
  check(X.swapsOf(W, E.astarTime(W, { T: 30 }).plan.points).length === 0, 'the correct plan makes no swap');
});

group('random worlds: the ends-only search is a relaxation', () => {
  for (let seed = 1; seed <= 150; seed++) {
    const W = WS.random(seed), a = E.astarTime(W, { T: 40, trace: false }), r = X.astarTimeEndsOnly(W, { T: 40 });
    if (a.found) check(r.found && r.cost <= a.cost, 'seed ' + seed + ': ends-only cost <= true cost');
    if (r.found) {
      const errs = E.checkPath(W, r.plan.points).errors;
      check(errs.every((e) => e.kind === 'swap'), 'seed ' + seed + ': only swaps are missed');
      check((errs.length === 0) === (X.swapsOf(W, r.plan.points).length === 0), 'seed ' + seed + ': swapsOf agrees with checkPath');
    }
  }
});

console.log(passed + ' checks passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
