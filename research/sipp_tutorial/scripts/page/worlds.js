// The example worlds the figures use. Each one is fixed: its numbers were found by trying and are asserted by
// scripts/test_engine.mjs, so a change here that breaks what a figure relies on fails the tests.
//
// SIPP.worlds (Node: require('./worlds.js'))
//   names                    the world names, in this order: 'paper-fig6', 'corridor', 'doorway', 'grid'
//   get(name)                a fresh copy of a world, safe to change (a figure that moves an obstacle uses this)
//   ['corridor'], ...        the shared copy of each world; read it, do not change it
//   random(seed, opts)       engine.randomWorld(): a seeded random grid world (opts: cols, rows, walls, nObs, len, stay)
//
// Every world has name, description (one line) and properties (the facts its figures rely on, as sentences).
// Example: var W = SIPP.worlds.get('corridor'); var r = SIPP.engine.sipp(W);
(function () {
  'use strict';
  var E = typeof window !== 'undefined' && window.SIPP && window.SIPP.engine ? window.SIPP.engine : require('./engine.js');

  // An obstacle that holds one cell from time a to time b and is elsewhere before and after: traffic that
  // crosses the corridor.
  function crosser(x, a, b, name) {
    var cells = [];
    for (var t = a; t <= b; t++) cells.push([x, 0]);
    return { name: name, start: a, cells: cells };
  }

  var BUILD = {
    // The paper's Fig. 6 and 7. A, B and C are one column; the walls beside B leave the robot two motions, up
    // and down. Obstacle 1 crosses C sideways at t = 2; obstacle 2 moves up the column: C at 4, B at 5, A at 6.
    'paper-fig6': function () {
      return E.gridWorld([
        '.....',
        '..A..',
        '.#B#.',
        '..C..',
        '.....',
        '.....',
        '.....',
        '.....'
      ], {
        name: 'paper-fig6',
        description: 'The expansion example of the paper (Fig. 6 and 7): the robot at B, two obstacles moving one cell per timestep.',
        start: 'B', goal: [2, 7], t0: 0,
        obstacles: [
          { name: 'obstacle 1 (sideways through C)', start: 0, cells: E.walk([0, 3], 'RRRR') },
          { name: 'obstacle 2 (up the column)', start: 0, cells: E.walk([2, 7], 'UUUUUUU') }
        ]
      });
    },

    // The main teaching world: one row of ten cells, crossed from cell 0 to cell 9. The walker appears at cell 8
    // at t = 6, walks toward the robot to cell 4 and leaves sideways at t = 11. Two crossers hold cell 7 during
    // [14, 17] and cell 4 during [16, 17].
    'corridor': function () {
      return E.gridWorld(['..........'], {
        name: 'corridor',
        description: 'A corridor of ten cells: a walker comes toward the robot and two crossers block one cell each for a while.',
        label: function (x) { return String(x); },
        start: [0, 0], goal: [9, 0], t0: 0,
        obstacles: [
          { name: 'walker', start: 6, cells: E.walk([8, 0], 'LLLL') },
          crosser(7, 14, 17, 'crosser at 7'),
          crosser(4, 16, 17, 'crosser at 4')
        ]
      });
    },

    // The paper's Fig. 1: two rooms and one doorway cell between them. The obstacle comes up the right room,
    // goes through the doorway into the left room and leaves at its top edge.
    'doorway': function () {
      return E.gridWorld([
        '....#....',
        '....#....',
        '.........',
        '....#....',
        '....#....'
      ], {
        name: 'doorway',
        description: 'Two rooms joined by one doorway, which an obstacle passes through (the paper\'s Fig. 1).',
        start: [0, 2], goal: [8, 2], t0: 0,
        obstacles: [{ name: 'obstacle', start: 0, cells: E.walk([6, 4], 'UULLLUU') }]
      });
    },

    // In the spirit of the paper's Fig. 9: obstacle 1 runs left along the bottom row and back, then leaves at the
    // corner; obstacle 2 moves up next to the robot and leaves at the left edge.
    'grid': function () {
      return E.gridWorld([
        '........',
        '.##..#..',
        '.....#..',
        '..#.....',
        '..#..##.',
        '........'
      ], {
        name: 'grid',
        description: 'An 8 by 6 room with walls and two obstacles, for following a whole search.',
        start: [0, 4], goal: [7, 5], t0: 0,
        obstacles: [
          { name: 'obstacle 1 (along the bottom and back)', start: 0, cells: E.walk([7, 5], 'LLLLLLLRRRRRRR') },
          { name: 'obstacle 2 (up, then out to the left)', start: 0, cells: E.walk([1, 5], 'UUUL') }
        ]
      });
    }
  };

  var PROPS = {
    'paper-fig6': [
      'Timelines: A has [0, 5] and [7, inf); B begins with [0, 4]; C has [0, 1], [3, 3] and [5, inf).',
      'Expanding S_B0 at t = 0 gives S_A0 (t\' = 1), S_C0 (t\' = 1) and S_C1 (t\' = 3, wait 2).',
      'S_A1 is out of the window (it starts at 7, after t_hi = 5); S_C2 is rejected by the swap with obstacle 2.'
    ],
    'corridor': [
      'Cell 4 has exactly 3 safe intervals: [0, 9], [11, 15], [18, inf) (walker at 10, crosser during [16, 17]). Cell 7 has 3 too: [0, 6], [8, 13], [18, inf).',
      'The time-optimal plan arrives at t = 20 and waits twice: at cell 3 from 3 to 10, at cell 6 from 13 to 17.',
      'Treating the obstacles as walls leaves no path.',
      'Expanding cell 4 in [0, 9] at t = 4, the successor in cell 5 during [10, inf) is rejected by the swap check alone: leaving 4 at 9 meets the walker going from 5 to 4.',
      'SIPP expands 13 states; A* with a time dimension expands 72 at T = 30.'
    ],
    'doorway': [
      'Treating the obstacle\'s cells as walls closes the doorway: no path.',
      'With time, the robot waits at c2 from 2 to 5 and then goes through the doorway, arriving at t = 11.'
    ],
    'grid': [
      'The plan arrives at t = 15. Its first action waits one step at the start and moves right; it later waits at h4 from 12 to 14.',
      'The cells b5 to g5 of the bottom row have 3 safe intervals each.',
      'SIPP expands 29 states; A* with a time dimension expands 70 at T = 30.'
    ]
  };

  var api = { names: Object.keys(BUILD), random: E.randomWorld };
  api.get = function (name) {
    if (!BUILD[name]) throw new Error('no world named ' + name + '; the worlds are ' + api.names.join(', '));
    var W = BUILD[name]();
    W.properties = PROPS[name].slice();
    return W;
  };
  api.names.forEach(function (n) { api[n] = api.get(n); });

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') { window.SIPP = window.SIPP || {}; window.SIPP.worlds = api; }
})();
