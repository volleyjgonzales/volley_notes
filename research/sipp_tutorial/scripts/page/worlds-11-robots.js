// The world of 11-many-robots.md: three robots in a corridor with two bays. scripts/test_11_prioritized.mjs asserts
// what the text says of it.
//
// SIPP.worlds11 (Node: require('./worlds-11-robots.js'))
//   bays()     {world, robots}. The world is a corridor of seven cells, a1 to g1, with two bays above it, c0 and e0;
//              it has no obstacles of its own. The robots, each with k (its number and its colour as an obstacle):
//                robot 1  a1 -> f1   along the corridor to the right
//                robot 2  d1 -> c0   into the left bay, where it stays
//                robot 3  g1 -> b1   along the corridor to the left, against robot 1
//              Alone, robot 1 needs 5 timesteps, robot 2 needs 2 and robot 3 needs 5.
//              Planned in the order 1, 2, 3 (also 1, 3, 2 and 2, 1, 3) the arrival times add up to 15: robot 3
//              steps into the bay e0 and lets robot 1 pass. In the order 3, 1, 2 they add up to 24: robot 1 hides
//              in c0 while robot 3 passes, and robot 2, planned last, has to wait in e0 until 7. In the orders
//              2, 3, 1 and 3, 2, 1 robot 1 finds no plan: robot 3 goes straight and stops for good at b1, the only
//              way out of a1, and the bay c0 where robot 1 could let it pass is already robot 2's for good.
(function () {
  'use strict';
  var E = typeof window !== 'undefined' && window.SIPP && window.SIPP.engine ? window.SIPP.engine : require('./engine.js');

  function bays() {
    var W = E.gridWorld(['##.#.##', '.......'], {
      name: 'bays', description: 'A corridor of seven cells with two bays, crossed by three robots.',
      start: 'a1', goal: 'f1'
    });
    function at(l) { return E.findConfig(W, l); }
    var robots = [
      { k: 1, name: 'robot 1', start: at('a1'), goal: at('f1') },
      { k: 2, name: 'robot 2', start: at('d1'), goal: at('c0') },
      { k: 3, name: 'robot 3', start: at('g1'), goal: at('b1') }
    ];
    return { world: W, robots: robots };
  }

  var api = { bays: bays };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') { window.SIPP = window.SIPP || {}; window.SIPP.worlds11 = api; }
})();
