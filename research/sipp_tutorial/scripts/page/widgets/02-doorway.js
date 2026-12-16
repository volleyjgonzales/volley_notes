// Figure "doorway" (content/02-problem.md): the paper's Fig. 1. The same world planned two ways: with every cell
// the obstacle will visit turned into a wall (engine.planAsWalls), and with time (engine.sipp). The reader scrubs
// or plays time and shifts when the obstacle sets off, and sees the wait grow, shrink or vanish.
(function (K) {
  'use strict';
  var H = K.H, E = K.engine, V = K.views, WS = K.worlds;
  var T_END = 16;

  K.W['doorway'] = function (fig) {
    var W = WS.get('doorway'), o = W.obstacles[0], start0 = o.start;
    var lab = function (v) { return W.configs[v].label; };
    var st = { mode: 'time', t: 0, timer: null, r: null, walls: null };
    var free = E.heuristic(W)[W.start];

    fig.appendChild(H('h4', {}, 'A doorway: the obstacle\'s trajectory as walls, or planning with time'));
    fig.appendChild(H('p', { class: 'lede' }, 'Switch the planner, then play or drag the time. Shift when the obstacle sets off and watch the wait change.'));
    var g = V.gridView(W, { labels: true, ariaLabel: 'Two rooms joined by the doorway e2. The robot starts at a2, the goal is i2, and one obstacle passes through the doorway.' });
    fig.appendChild(g.svg);

    var timeS = K.slider({ label: 'Time ' + K.sy('t'), min: 0, max: T_END, step: 0.05, value: 0, digits: 2, on: function (v) { stop(); setT(v); } });
    var startS = K.slider({ label: 'The obstacle is at g4 at time', min: -2, max: 6, step: 1, value: start0, on: function (v) { o.start = v; plan(); } });
    var modeSel = K.select('Planner', [['walls', 'obstacle\'s trajectory as walls'], ['time', 'plan with time']], st.mode,
                           function (v) { st.mode = v; plan(); });
    fig.appendChild(H('div', { class: 'controls' }, [modeSel, startS.el, timeS.el]));

    var playB = H('button', { type: 'button', class: 'btn', onclick: function () {
      if (st.timer) { stop(); return; }
      if (st.t >= T_END) setT(0);
      playB.textContent = 'Pause';
      st.timer = setInterval(function () {
        if (st.t >= T_END) { stop(); return; }
        setT(Math.min(T_END, Math.round((st.t + 0.05) * 100) / 100));
      }, 40);
    } }, 'Play');
    fig.appendChild(H('div', { class: 'row' }, [playB,
      H('button', { type: 'button', class: 'btn', onclick: function () { stop(); setT(Math.min(T_END, Math.floor(st.t + 1e-9) + 1)); } }, 'Step'),
      H('button', { type: 'button', class: 'btn', onclick: function () { stop(); setT(0); } }, 'Reset')]));

    var out = H('p', {});
    fig.appendChild(out);
    fig.appendChild(V.legend([['robot', 'robot (R), its start S'], ['path', 'its plan; a dashed ring is a wait'], ['goal', 'goal (G)'],
      ['obs1', 'the obstacle; the arrow points to its next cell'], ['nocell', 'a cell the obstacle ever visits, as a wall'], ['wall', 'wall']]));

    function stop() { if (st.timer) clearInterval(st.timer); st.timer = null; playB.textContent = 'Play'; }
    function setT(t) { st.t = t; timeS.set(t); g.setTime(t); }

    function plan() {
      g.clearHighlights();
      var cells = [];
      o.path.forEach(function (v) { if (v !== null && cells.indexOf(v) < 0) cells.push(v); });
      if (st.mode === 'walls') {
        cells.forEach(function (v) { g.highlight(v, 'no'); });
        st.walls = E.planAsWalls(W);
        g.setPath(null);
        out.innerHTML = st.walls
          ? 'A path exists around the obstacle\'s cells.'
          : '<b>No path.</b> The obstacle visits ' + cells.map(lab).join(', ') + '. Made into walls, they include the doorway e2, ' +
            'the only way into the right room. Where the obstacle starts makes no difference: the walls are the same.';
      } else {
        st.r = E.sipp(W);
        g.setPath(st.r.found ? st.r.plan.points : null);
        if (!st.r.found) { out.textContent = 'No plan: ' + st.r.reason + '.'; }
        else {
          var waits = E.stepsOf(st.r.plan.points).filter(function (s) { return s.kind === 'wait'; });
          var extra = st.r.cost - free;
          out.innerHTML = '<b>Arrives at i2 at ' + K.sy('t') + ' = ' + st.r.cost + '</b>, ' +
            (extra ? extra + ' timestep' + (extra > 1 ? 's' : '') + ' later than in an empty world (' + free + '). ' : 'as fast as in an empty world. ') +
            (waits.length
              ? 'It waits at ' + waits.map(function (s) { return lab(s.v) + ' from ' + s.t0 + ' to ' + s.t1; }).join(' and ') + ', then goes through the doorway after the obstacle.'
              : extra ? 'It does not wait: it takes a longer way round the obstacle.' : 'It does not wait: it is through the doorway before the obstacle gets there.');
        }
      }
      setT(st.t);
    }
    plan();
    K.figCaption(fig, 'The paper\'s Fig. 1 as a grid. The robot R starts at a2 and must reach the goal G at i2; the only way between the ' +
      'two rooms is the doorway e2. The obstacle walks up the right room, through the doorway, and out at the top of the left room, ' +
      'one cell per timestep. With its trajectory as walls (red dashed cells) the doorway is closed and the planner reports no path. ' +
      'Planned with time, and with the obstacle at g4 at time 0, the robot walks toward the doorway, waits at c2 while the obstacle comes through and turns away, then goes on. ' +
      'Both results are computed: <code>planAsWalls</code> and <code>sipp</code> of <code>engine.js</code>.');
  };
})(window.SIPP);
