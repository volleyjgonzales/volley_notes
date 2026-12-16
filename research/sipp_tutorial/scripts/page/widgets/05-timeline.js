// Figure "timeline" (content/05-safe-intervals.md): the corridor's space-time diagram with the timeline strip of the
// cell the reader clicks. The reader moves the walker and the crosser at 4 in time, removes the crosser at 7 and
// puts a crosser of their own anywhere, and sees the selected cell's safe intervals split, shrink, merge and
// disappear, with m(v) and the list S(v) written out.
(function (K) {
  'use strict';
  var S = K.S, H = K.H, E = K.engine, V = K.views, WS = K.worlds;
  var TMAX = 24;
  var CAL_S = '<span class="cal">\uD835\uDCAE</span>', CAL_C = '<span class="cal">\uD835\uDC9E</span>';

  function checkbox(label, on, change) {
    var id = 'tl-cb' + Math.random().toString(36).slice(2, 8);
    var box = H('input', { type: 'checkbox', id: id });
    box.checked = on;
    box.addEventListener('change', function () { change(box.checked); });
    return { el: H('div', { class: 'ctl' }, [H('label', { for: id, html: label }), box]), box: box };
  }
  function list(items) { return '(' + items.join(', ') + ')'; }

  K.W['timeline'] = function (fig) {
    var W = WS.get('corridor');
    var walker = W.obstacles[0], c7 = W.obstacles[1], c4 = W.obstacles[2];
    var DEF = { walker: walker.start, c4: c4.start };
    var mine = { k: 4, name: 'your crosser', start: 0, path: [0, 0], before: 'absent', after: 'absent' };
    var st = { v: 4, t: 12, c7: true, mine: false, before: null, change: '' };
    var lab = function (v) { return W.configs[v].label; };

    fig.appendChild(H('h4', {}, 'Timelines: how the obstacles cut a cell\'s time into safe intervals'));
    fig.appendChild(H('p', { class: 'lede' }, 'Click a block of the diagram to pick a cell and a time. Then move the obstacles in time, or put a crosser of your own where you clicked, and watch the cell\'s timeline.'));

    var d = null, strip = null;
    var readout = H('div', { class: 'tl-read', 'aria-live': 'polite' });

    function obstaclesNow() {
      var obs = [walker];
      if (st.c7) obs.push(c7);
      obs.push(c4);
      if (st.mine) obs.push(mine);
      return obs;
    }
    function safeText(tlv) {
      return list(tlv.safe.map(function (I) { return E.fmtInterval(I); }));
    }

    function draw() {
      W.obstacles = obstaclesNow();
      var nd = V.spaceTime(W, { t: [0, TMAX], intervalLabels: 'index', onClick: function (c) {
        st.v = c.v; st.t = c.t; st.change = ''; st.before = null; draw();
      }, ariaLabel: 'Space-time diagram of the corridor: cells 0 to 9 across, time 0 to ' + TMAX + ' upward, safe intervals in green and obstacles in colour' });
      if (d) d.svg.parentNode.replaceChild(nd.svg, d.svg); else fig.insertBefore(nd.svg, controls);
      d = nd;
      // the selected cell: an ink frame around its column and around the clicked timestep
      var g = S('g', { class: 'sv-over' });
      var x0 = d.x(st.v) - d.colW / 2 + 1, top = d.y(TMAX) - d.rowH / 2 - 3, bot = d.y(0) + d.rowH / 2 + 3;
      g.appendChild(S('rect', { x: x0, y: top, width: d.colW - 2, height: bot - top, rx: 5, class: 'tl-col' }));
      g.appendChild(S('rect', { x: x0 + 2, y: d.y(st.t) - d.rowH / 2, width: d.colW - 6, height: d.rowH, rx: 3, class: 'tl-cell' }));
      d.svg.appendChild(g);

      var ns = V.timelineStrip(W, st.v, { tMax: TMAX, label: lab(st.v),
        ariaLabel: 'Timeline of cell ' + lab(st.v) + ' from t = 0 to ' + TMAX + ', time to the right' });
      if (strip) strip.svg.parentNode.replaceChild(ns.svg, strip.svg); else d.svg.parentNode.insertBefore(ns.svg, d.svg.nextSibling);
      strip = ns;
      strip.mark(st.t);

      var tlv = E.timeline(W, st.v), v = lab(st.v), j = E.safeIndexAt(tlv, st.t);
      var names = {};
      W.obstacles.forEach(function (o) { names[o.k] = o.name; });
      var where = j >= 0
        ? 'At ' + K.sy('t') + ' = ' + st.t + ' cell ' + v + ' is in its safe interval ' + K.sy('I', String(j)) + ' = ' + E.fmtInterval(tlv.safe[j]) + '.'
        : 'At ' + K.sy('t') + ' = ' + st.t + ' cell ' + v + ' is in a collision interval: ' +
          tlv.parts.filter(function (p) { return p.a <= st.t && st.t <= p.b; }).map(function (p) { return names[p.k] + ' (' + p.k + ')'; }).join(' and ') + ' is there.';
      var coll = tlv.collision.length ? list(tlv.collision.map(function (c) {
        return E.fmtInterval(c) + ' ' + c.ks.map(function (k) { return names[k]; }).join(' and ');
      })) : '(): no obstacle ever passes';
      readout.innerHTML =
        '<p class="tl-big">' + CAL_S + '(' + v + ') = ' + safeText(tlv) + ',&nbsp; ' + K.sy('m') + '(' + v + ') = ' + tlv.safe.length + '</p>' +
        '<p>' + CAL_C + '(' + v + ') = ' + coll + '</p>' +
        '<p>' + where + '</p>' +
        (st.change ? '<p class="tl-change">' + st.change + '</p>' : '');
      putB.textContent = 'Put your crosser at cell ' + v + ', t = ' + st.t + ' and ' + (st.t + 1);
      remB.disabled = !st.mine;
    }

    // Every change is described by what it did to the selected cell's safe intervals.
    function change(fn) {
      var before = E.timeline(W, st.v).safe;
      fn();
      W.obstacles = obstaclesNow();
      var after = E.timeline(W, st.v).safe, v = lab(st.v);
      var b = list(before.map(E.fmtInterval)), a = list(after.map(E.fmtInterval));
      if (a === b) st.change = 'That change did not touch cell ' + v + ': its timeline is the same.';
      else {
        var what = after.length > before.length ? 'one more safe interval: one was split' :
          after.length < before.length ? 'one safe interval fewer: two merged or one disappeared' : 'the same number of safe intervals, with other bounds';
        st.change = 'Cell ' + v + ' had ' + b + ', ' + K.sy('m') + ' = ' + before.length + '; now ' + a + ', ' + K.sy('m') + ' = ' + after.length + ': ' + what + '.';
      }
      draw();
    }

    var slW = K.slider({ label: 'Walker reaches cell 8 at ' + K.sy('t'), min: 0, max: 14, step: 1, value: DEF.walker,
      on: function (x) { change(function () { walker.start = x; }); } });
    var slC = K.slider({ label: 'Crosser at 4 arrives at ' + K.sy('t') + ' (stays 2 steps)', min: 0, max: 22, step: 1, value: DEF.c4,
      on: function (x) { change(function () { c4.start = x; }); } });
    var cb7 = checkbox('Crosser at 7 (from 14 to 17)', true, function (on) { change(function () { st.c7 = on; }); });
    var putB = H('button', { type: 'button', class: 'btn', onclick: function () {
      change(function () { mine.path = [st.v, st.v]; mine.start = st.t; st.mine = true; });
    } }, 'Put your crosser here');
    var remB = H('button', { type: 'button', class: 'btn', onclick: function () { change(function () { st.mine = false; }); } }, 'Remove your crosser');
    var resetB = H('button', { type: 'button', class: 'btn', onclick: function () {
      walker.start = DEF.walker; c4.start = DEF.c4; st.c7 = true; st.mine = false; st.v = 4; st.t = 12; st.change = '';
      slW.set(DEF.walker); slC.set(DEF.c4); cb7.box.checked = true; draw();
    } }, 'Reset');
    var controls = H('div', { class: 'controls' }, [slW.el, slC.el, cb7.el]);
    fig.appendChild(controls);
    fig.appendChild(H('div', { class: 'row' }, [putB, remB, resetB]));
    fig.appendChild(readout);
    fig.appendChild(V.legend([['safe', 'safe interval'], ['obs1', 'walker (1)'], ['obs2', 'crosser at 7 (2)'], ['obs3', 'crosser at 4 (3)'], ['obs4', 'your crosser (4)']]));
    draw();
    K.figCaption(fig, 'Top: the corridor as a space-time diagram, cells across and time upward; each column is one cell\'s timeline drawn ' +
      'upright, and the framed column is the cell you picked. Bottom: the same timeline lying down, time to the right, as in the paper\'s Fig. 3; ' +
      'the numbers under it are the bounds of its intervals, and the arrow is the time you clicked. Green stretches are safe intervals, ' +
      'coloured ones the time an obstacle is in the cell. Each timestep is one band or one cell of the bar, and an interval ' +
      '[<i>a</i>, <i>b</i>] includes both of its end steps. Every list is computed by <code>engine.timeline()</code> from the obstacles as they are set.');
  };
})(window.SIPP);
