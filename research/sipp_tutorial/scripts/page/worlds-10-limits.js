// The example worlds of 10-limits.md. Each is fixed; scripts/test_10_limits.mjs asserts what the text says of them.
//
// SIPP.worlds10 (Node: require('./worlds-10-limits.js'))
//   kino(opts)      The row A, B, C, D of Ali and Yakovlev (AAAI 2023), Statement 1 and Fig. 2, for engine-10-kino.js.
//                   The robot starts at A at rest and must stop at D. Obstacle 1 holds C from t = 0 until
//                   opts.cFree - 1 (default cFree = 5, so C's safe interval starts at 5, as in the paper); obstacle 2
//                   comes to A at opts.aClose + 1 (default aClose = 5, so A is safe during [0, 5], as in the paper) and
//                   stays. B and D are always free.
//   weighted()      The example of Yakovlev, Andreychuk and Stern (ICAPS 2020), Fig. 1, built from the numbers in
//                   their text: S to D takes 3, S to E 4, D to C 3, E to C 4, C to B 3, B to the goal G 4 (motions go
//                   both ways). An obstacle comes to B at t = 10 and stays, so B is safe during [0, 9]. weighted.h is
//                   the paper's heuristic: h(S) = 11, h(D) = 8, h(E) = 7, h(C) = 5, h(B) = 4, h(G) = 0.
//   cost()          The smallest example we found where a cheaper, later arrival hides an earlier one: S, Q, R, X,
//                   Y, G. S to Q 1, Q to X 1, S to R 2, R to X 3, X to Y 1, Y to G 1. Obstacle 1 holds Q during
//                   [0, 4]; obstacle 2 comes to Y at t = 7 and stays, so Y is safe during [0, 6].
(function () {
  'use strict';
  var E = typeof window !== 'undefined' && window.SIPP && window.SIPP.engine ? window.SIPP.engine : require('./engine.js');

  function hold(v, a, b) { var p = []; for (var t = a; t <= b; t++) p.push(v); return p; }

  function kino(opts) {
    opts = opts || {};
    var cFree = opts.cFree === undefined ? 5 : opts.cFree, aClose = opts.aClose === undefined ? 5 : opts.aClose;
    var obstacles = [];
    if (cFree > 0) obstacles.push({ name: 'obstacle 1 (on C until ' + (cFree - 1) + ')', start: 0, path: hold(2, 0, cFree - 1) });
    obstacles.push({ name: 'obstacle 2 (comes to A at ' + (aClose + 1) + ')', start: aClose + 1, path: [0], after: 'stay' });
    return E.makeWorld({
      name: 'kino', description: 'A row of four cells that the robot crosses from A, at rest, to D, at rest.',
      configs: ['A', 'B', 'C', 'D'].map(function (l, i) { return { label: l, x: i, y: 0 }; }),
      motions: [[0, 1], [1, 2], [2, 3]], bidirectional: false,
      obstacles: obstacles, start: 0, goal: 3, t0: 0
    });
  }

  function weighted() {
    // S D E C B G, placed for the drawing: S left, D above and E below, C, then B and G to the right
    var W = E.makeWorld({
      name: 'weighted', description: 'The example of Yakovlev, Andreychuk and Stern (2020), Fig. 1, from the numbers in its text.',
      configs: [{ label: 'S', x: 0, y: 1 }, { label: 'D', x: 1, y: 0 }, { label: 'E', x: 1, y: 2 }, { label: 'C', x: 2, y: 1 },
                { label: 'B', x: 3, y: 1 }, { label: 'G', x: 4, y: 1 }],
      motions: [[0, 1, 3], [0, 2, 4], [1, 3, 3], [2, 3, 4], [3, 4, 3], [4, 5, 4]],
      obstacles: [{ name: 'obstacle (comes to B at 10)', start: 10, path: [4], after: 'stay' }],
      start: 0, goal: 5, t0: 0
    });
    W.h = [11, 8, 7, 5, 4, 0];
    return W;
  }

  function cost() {
    return E.makeWorld({
      name: 'cost', description: 'Two ways to X: an early, dear one through R and a late, cheap one that waits for Q.',
      configs: [{ label: 'S', x: 0, y: 1 }, { label: 'Q', x: 1, y: 0 }, { label: 'R', x: 1, y: 2 }, { label: 'X', x: 2, y: 1 },
                { label: 'Y', x: 3, y: 1 }, { label: 'G', x: 4, y: 1 }],
      motions: [[0, 1, 1], [1, 3, 1], [0, 2, 2], [2, 3, 3], [3, 4, 1], [4, 5, 1]],
      obstacles: [{ name: 'obstacle 1 (on Q during [0, 4])', start: 0, path: hold(1, 0, 4) },
                  { name: 'obstacle 2 (comes to Y at 7)', start: 7, path: [4], after: 'stay' }],
      start: 0, goal: 5, t0: 0
    });
  }

  var api = { kino: kino, weighted: weighted, cost: cost };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') { window.SIPP = window.SIPP || {}; window.SIPP.worlds10 = api; }
})();
