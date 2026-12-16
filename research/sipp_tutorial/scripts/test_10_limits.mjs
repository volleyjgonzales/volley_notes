// Tests of the search code of 10-limits.md: engine-10-kino.js, engine-10-weighted.js, engine-10-cost.js and their
// worlds in worlds-10-limits.js. Run: node research/sipp_tutorial/scripts/test_10_limits.mjs
// Every failure the text describes is asserted here, and each search is checked against a brute-force search.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('./page/engine.js');
const K = require('./page/engine-10-kino.js');
const WT = require('./page/engine-10-weighted.js');
const C = require('./page/engine-10-cost.js');
const X = require('./page/worlds-10-limits.js');

let passed = 0, failed = 0;
function check(cond, what) { if (cond) { passed++; return; } failed++; console.log('  FAIL: ' + what); }
function group(name, fn) {
  const before = failed, p0 = passed;
  try { fn(); } catch (err) { failed++; console.log('  FAIL: ' + name + ' threw ' + (err.stack || err)); }
  console.log((failed === before ? 'ok   ' : 'FAIL ') + name + '  (' + (passed - p0) + ' checks)');
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const iv = (I) => E.fmtInterval(I);

// ------------------------------------------------------------------ no instant stop
group('kino: the row A to D has the timelines of Ali and Yakovlev, Fig. 2', () => {
  const W = X.kino(), tl = E.timelines(W);
  check(iv(tl[0].safe[0]) === '[0, 5]' && tl[0].safe.length === 1, 'A is safe during [0, 5] only');
  check(iv(tl[2].safe[0]) === '[5, ∞)', 'C becomes safe at 5');
  check(tl[1].safe.length === 1 && tl[3].safe.length === 1, 'B and D are always safe');
});

group('kino: classic SIPP fails as in Statement 1', () => {
  const W = X.kino(), r = K.classic(W);
  check(!r.found, 'no plan');
  check(r.trace.length === 2, 'two expansions');
  const [e1, e2] = r.trace;
  check(K.label(W, e1.q) === '(A, 0)' && e1.t === 0, 'first (A, 0) at 0');
  check(e1.items.length === 1 && e1.items[0].name === 'accelerate' && e1.items[0].tPrime === 2, 'only accelerating, to (B, 1) at 2');
  check(K.label(W, e2.q) === '(B, 1)' && e2.t === 2, 'then (B, 1) at 2');
  const cr = e2.items.find((i) => i.name === 'cruise'), de = e2.items.find((i) => i.name === 'decelerate');
  check(cr.status === 'window' && cr.tlo === 3 && cr.thi === 3, 'cruise would arrive at 3 only');
  check(de.status === 'window' && de.tlo === 4 && de.thi === 4, 'decelerating would arrive at 4 only');
});

group('kino: the plan that exists, and SIPP-IP finds it (Ali and Yakovlev, Section 4 trace)', () => {
  const W = X.kino(), b = K.brute(W), r = K.sippIP(W);
  check(b.found && b.cost === 7, 'a plan arriving at D at 7 exists');
  check(r.found && r.cost === 7, 'SIPP-IP arrives at 7');
  const tr = r.trace.map((e) => [K.label(W, e.q), e.lo, e.hi]);
  check(same(tr, [['(A, 0)', 0, 5], ['(B, 1)', 2, 7], ['(C, 1)', 5, 8], ['(D, 0)', 7, Infinity]]), 'intervals [0,5], [2,7], [5,8], [7,inf): ' + JSON.stringify(tr));
  check(same(r.plan.steps.map((s) => s.name), ['wait', 'accelerate', 'cruise', 'decelerate']), 'wait, accelerate, cruise, decelerate');
  check(r.plan.steps[0].t0 === 0 && r.plan.steps[0].t1 === 2, 'waits at A from 0 to 2');
  check(K.checkPlan(W, r.plan).ok, 'the plan is valid');
});

group('kino: classic SIPP fails exactly when C frees at 4 to 8; SIPP-IP always matches brute force', () => {
  for (let c = 0; c <= 12; c++) {
    const W = X.kino({ cFree: c }), cl = K.classic(W), ip = K.sippIP(W), b = K.brute(W);
    check(ip.found === b.found && ip.cost === b.cost, 'cFree ' + c + ': SIPP-IP ' + ip.cost + ' = brute ' + b.cost);
    check(cl.found === (c <= 3), 'cFree ' + c + ': classic found ' + cl.found);
    check(b.found === (c <= 8), 'cFree ' + c + ': a plan exists ' + b.found);
    if (cl.found) check(cl.cost === b.cost && K.checkPlan(W, cl.plan).ok, 'cFree ' + c + ': classic plan optimal and valid');
    if (ip.found) check(K.checkPlan(W, ip.plan).ok, 'cFree ' + c + ': SIPP-IP plan valid');
  }
});

group('kino: random rows, SIPP-IP equals brute force; classic is never better and sometimes fails', () => {
  let classicFails = 0, n = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const R = E.rng(seed), len = 4 + Math.floor(R() * 4), obstacles = [];
    for (let k = 0; k < 1 + Math.floor(R() * 3); k++) {
      const v = 1 + Math.floor(R() * (len - 1)), a = Math.floor(R() * 10), b = a + Math.floor(R() * 5);
      const path = []; for (let t = a; t <= b; t++) path.push(v);
      obstacles.push({ start: a, path });
    }
    if (R() < 0.5) obstacles.push({ start: 3 + Math.floor(R() * 6), path: [0], after: 'stay' });
    const W = E.makeWorld({ configs: Array.from({ length: len }, (_, i) => ({ label: 'c' + i, x: i })),
      motions: Array.from({ length: len - 1 }, (_, i) => [i, i + 1]), bidirectional: false, obstacles, start: 0, goal: len - 1 });
    const b = K.brute(W, { T: 60 }), ip = K.sippIP(W), cl = K.classic(W);
    n++;
    check(ip.found === b.found && ip.cost === b.cost, 'seed ' + seed + ': SIPP-IP ' + ip.cost + ' vs brute ' + b.cost);
    if (ip.found) check(K.checkPlan(W, ip.plan).ok, 'seed ' + seed + ': SIPP-IP plan valid ' + K.checkPlan(W, ip.plan).errors);
    if (cl.found) check(cl.cost >= b.cost && K.checkPlan(W, cl.plan).ok, 'seed ' + seed + ': classic plan valid');
    if (b.found && !cl.found) classicFails++;
  }
  check(classicFails > 0, 'classic SIPP misses some plans');
  console.log('       classic SIPP found no plan in ' + classicFails + ' of ' + n + ' random rows where one exists');
});

// ------------------------------------------------------------------ an inflated heuristic
const WW = X.weighted();
const lab = (v) => WW.configs[v].label;
const run = (eps, mode) => WT.wsipp(WW, { eps, mode, h: WW.h });

group('weighted: the world matches the numbers in the text of Yakovlev, Andreychuk and Stern', () => {
  const tl = E.timelines(WW);
  check(iv(tl[E.findConfig(WW, 'B')].safe[0]) === '[0, 9]' && tl[E.findConfig(WW, 'B')].safe.length === 1, 'B safe until the obstacle comes at 10');
  const r = run(2, 'none'), first = r.trace[0];
  const D = first.updates.find((u) => lab(u.v) === 'D'), Ee = first.updates.find((u) => lab(u.v) === 'E');
  check(D.g === 3 && D.f === 19 && Ee.g === 4 && Ee.f === 18, 'g(D) = 3, f = 3 + 2 * 8; g(E) = 4, f = 4 + 2 * 7');
  // the heuristic is consistent: h(v) <= d(v, u) + h(u) on every motion
  let ok = true;
  WW.out.forEach((ms, v) => ms.forEach((m) => { if (WW.h[v] > m.d + WW.h[m.u]) ok = false; }));
  check(ok, 'h is consistent');
});

group('weighted: eps = 2 without re-expansion loses the plan', () => {
  const r = run(2, 'none');
  check(!r.found, 'no plan');
  check(same(r.trace.map((e) => lab(e.v) + e.g), ['S0', 'E4', 'C8', 'D3']), 'expands S, E, C (g = 8), D: ' + r.trace.map((e) => lab(e.v) + e.g));
  const c = r.trace[2], toB = c.items.find((it) => lab(it.u) === 'B');
  check(toB.status === 'window' && toB.tlo === 11, 'from C at 8 the earliest arrival at B is 11, after B closes at 9');
  const d = r.trace[3], lost = d.updates.find((u) => lab(u.v) === 'C');
  check(lost.status === 'closed' && lost.lost && lost.offered.g === 6 && lost.g === 8, 'D reaches C at 6, but C is closed with 8');
  check(run(1, 'none').found && run(1, 'none').cost === 13, 'with eps = 1 the plan arrives at 13');
  check(!run(3, 'none').found && run(1.5, 'none').found, 'eps = 3 fails too; eps = 1.5 does not');
});

group('weighted: re-expansion and duplicate states recover the plan', () => {
  const r = run(2, 'reopen');
  check(r.found && r.cost === 13 && r.stats.reexpanded === 1, 'WSIPPr: 13 with one re-expansion');
  check(same(r.trace.map((e) => lab(e.v) + e.g), ['S0', 'E4', 'C8', 'D3', 'C6', 'B9', 'G13']), 'C is expanded again with g = 6');
  const d = run(2, 'duplicate');
  check(d.found && d.cost === 13 && d.stats.reexpanded === 0, 'WSIPPd: 13, no copy expanded twice');
  check(d.trace.some((e) => lab(e.v) === 'C' && e.copy === 'opt' && e.g === 6), 'the optimal copy of C is expanded with g = 6');
});

group('weighted: eps = 1.1 reproduces the expansion counts and f values in the paper\'s text', () => {
  const d = run(1.1, 'duplicate'), r = run(1.1, 'reopen');
  check(d.stats.expanded === 9, 'WSIPPd expands 9 (' + d.stats.expanded + ')');
  check(r.stats.expanded === 6 && r.stats.reexpanded === 0, 'WSIPPr expands 6 with no re-expansion');
  check(same(r.trace.map((e) => lab(e.v)), ['S', 'E', 'D', 'C', 'B', 'G']), 'WSIPPr order S, E, D, C, B, G');
  const fs = d.trace.map((e) => lab(e.v) + (e.copy || '') + '=' + e.f);
  ['Esub=11.7', 'Dsub=11.8', 'Csub=11.5', 'Dopt=12.1', 'Eopt=12.1', 'Copt=12.1', 'Bsub=13.4', 'Gsub=13'].forEach((x) => check(fs.includes(x), x + ' in ' + fs));
  const gen = d.trace.flatMap((e) => e.updates.map((u) => lab(u.v) + u.copy + '=' + u.f));
  ['Csub=13.5', 'Copt=12.1', 'Bopt=14.3'].forEach((x) => check(gen.includes(x), x + ' generated'));
});

group('weighted: random worlds, re-expansion and duplicates stay within eps of the optimum', () => {
  let lostPlans = 0, n = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const W = E.randomWorld(seed, { cols: 7, rows: 5, nObs: 4 }), opt = E.sipp(W, { trace: false });
    for (const eps of [1.5, 2, 3]) {
      n++;
      for (const mode of ['reopen', 'duplicate']) {
        const r = WT.wsipp(W, { eps, mode });
        check(r.found === opt.found, 'seed ' + seed + ' ' + mode + ' found');
        if (r.found) check(r.cost <= eps * opt.cost + 1e-9 && E.checkPath(W, r.plan.points).ok, 'seed ' + seed + ' ' + mode + ' cost ' + r.cost + ' within ' + eps + ' x ' + opt.cost);
      }
      const none = WT.wsipp(W, { eps, mode: 'none' });
      if (none.found) check(E.checkPath(W, none.plan.points).ok, 'seed ' + seed + ' none: valid plan');
      if (opt.found && (!none.found || none.cost > eps * opt.cost)) lostPlans++;
    }
  }
  console.log('       without re-expansion, the plan or the bound was lost in ' + lostPlans + ' of ' + n + ' runs');
});

// ------------------------------------------------------------------ a cost that is not time
group('cost: a cheaper, later arrival hides the earlier one that the plan needs', () => {
  const W = X.cost(), S = (l) => E.findConfig(W, l);
  const tl = E.timelines(W);
  check(iv(tl[S('Y')].safe[0]) === '[0, 6]' && tl[S('Y')].safe.length === 1, 'Y is safe until 6 only');
  check(same(tl[S('Q')].safe.map(iv), ['[5, ∞)']), 'Q is free from 5');
  const time = E.sipp(W);
  check(time.found && time.cost === 7, 'with time as the cost SIPP arrives at 7');
  const one = C.sippCost(W, { alpha: 0.5, mode: 'one' });
  check(!one.found, 'with a wait at half price, one arrival per state finds nothing');
  const atX = one.trace.find((e) => e.v === S('X'));
  check(atX && atX.t === 6 && atX.g === 4, 'X is expanded with the cheap arrival: t = 6, g = 4');
  const viaR = one.trace.flatMap((e) => e.updates).find((u) => u.v === S('X') && u.t === 5);
  check(viaR && viaR.g === 5 && (viaR.status === 'closed' || viaR.status === 'not-better'), 'the arrival at 5 through R (g = 5) is thrown away');
  const lab2 = C.sippCost(W, { alpha: 0.5, mode: 'labels' }), b = C.brute(W, { alpha: 0.5 });
  check(lab2.found && lab2.cost === 7 && b.found && b.cost === 7, 'keeping both arrivals finds the plan, cost 7, as brute force');
  check(C.costOf(W, lab2.plan.points, 0.5) === 7 && E.checkPath(W, lab2.plan.points).ok, 'its plan is valid and costs 7');
});

group('cost: random worlds, keeping every unbeaten arrival matches brute force (alpha <= 1)', () => {
  let missed = 0, n = 0;
  for (let seed = 1; seed <= 80; seed++) {
    const W = E.randomWorld(seed, { cols: 5, rows: 4, nObs: 3 });
    for (const alpha of [0, 0.5, 2]) {
      const b = C.brute(W, { alpha, T: 30 }), o = C.sippCost(W, { alpha, mode: 'one' });
      n++;
      if (o.found) check(o.cost >= b.cost - 1e-9 && E.checkPath(W, o.plan.points).ok, 'seed ' + seed + ': one-arrival plan valid');
      if (b.found && (!o.found || o.cost > b.cost + 1e-9)) missed++;
      if (alpha > 1) continue;
      const l = C.sippCost(W, { alpha, mode: 'labels' });
      check(l.found === b.found && (!b.found || Math.abs(l.cost - b.cost) < 1e-9), 'seed ' + seed + ' alpha ' + alpha + ': labels ' + l.cost + ' vs brute ' + b.cost);
      if (l.found) check(E.checkPath(W, l.plan.points).ok, 'seed ' + seed + ': labels plan valid');
    }
    const s = E.sipp(W, { trace: false }), one = C.sippCost(W, { alpha: 1, mode: 'one' });
    check(s.found === one.found && (!s.found || s.cost === one.cost), 'seed ' + seed + ': alpha = 1 is SIPP');
  }
  console.log('       one arrival per state missed the cheapest plan in ' + missed + ' of ' + n + ' runs');
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
