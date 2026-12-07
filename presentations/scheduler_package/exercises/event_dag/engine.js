/* Exercise engine: replays window.EXERCISE one step at a time.
   It knows nothing about the example: every word and number on the page comes from the data file.
   The state at step n is the replay of steps 0..n; nothing else is kept between steps. */
(function () {
  'use strict';

  var SVGNS = 'http://www.w3.org/2000/svg';
  var reduced = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function motionOK() {
    return !(reduced && reduced.matches);
  }

  // ---------------------------------------------------------------- helpers
  function setAttrs(e, a) {
    if (!a) return;
    Object.keys(a).forEach(function (k) {
      var v = a[k];
      if (v == null || v === false) return;
      if (k === 'text') e.textContent = v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : String(v));
    });
  }
  function append(e, kids) {
    if (kids == null) return;
    (Array.isArray(kids) ? kids : [kids]).forEach(function (k) {
      if (k == null || k === false) return;
      e.appendChild(typeof k === 'string' || typeof k === 'number' ? document.createTextNode(String(k)) : k);
    });
  }
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    setAttrs(e, attrs);
    append(e, kids);
    return e;
  }
  function sv(tag, attrs, kids) {
    var e = document.createElementNS(SVGNS, tag);
    setAttrs(e, attrs);
    append(e, kids);
    return e;
  }
  function list(v) {
    return Array.isArray(v) ? v : v == null ? [] : [v];
  }
  function str(v) {
    return v == null ? '' : String(v);
  }
  function natCmp(a, b) {
    return String(a).localeCompare(String(b), undefined, { numeric: true });
  }
  function isObj(v) {
    return v != null && typeof v === 'object' && !Array.isArray(v);
  }
  function byId(id) {
    return document.getElementById(id);
  }
  function clear(e) {
    while (e.firstChild) e.removeChild(e.firstChild);
    return e;
  }

  // The data may hold a small subset of HTML (p, code, b, em, a, ul, li). Anything else is unwrapped to its
  // text; attributes other than a safe href are dropped.
  var ALLOWED = { P: 1, CODE: 1, B: 1, STRONG: 1, EM: 1, I: 1, A: 1, UL: 1, OL: 1, LI: 1, BR: 1 };
  function safeHTML(html) {
    var t = document.createElement('template');
    t.innerHTML = str(html);
    (function clean(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (c) {
        if (c.nodeType === 1) {
          clean(c);
          if (c.tagName === 'SCRIPT' || c.tagName === 'STYLE') {
            c.remove();
          } else if (!ALLOWED[c.tagName]) {
            while (c.firstChild) node.insertBefore(c.firstChild, c);
            c.remove();
          } else {
            Array.prototype.slice.call(c.attributes).forEach(function (a) {
              var keep = c.tagName === 'A' && a.name === 'href' && !/^\s*(javascript|data):/i.test(a.value);
              if (!keep) c.removeAttribute(a.name);
            });
          }
        } else if (c.nodeType !== 3) {
          c.remove();
        }
      });
    })(t.content);
    return t.content;
  }

  // ---------------------------------------------------------------- data
  var X = window.EXERCISE;
  var src = window.EXERCISE_SOURCE || { file: 'steps.js', loaded: true };
  var issues = []; // data problems: { step (-1 = not a step), msg }
  function issue(step, msg) {
    issues.push({ step: step, msg: msg });
  }

  if (!isObj(X)) {
    showFatal(
      src.loaded
        ? src.file + ' loaded but did not set window.EXERCISE to an object.'
        : src.file + ' could not be loaded. Is it in the same folder as index.html?'
    );
    return;
  }

  var meta = isObj(X.meta) ? X.meta : {};
  var steps = Array.isArray(X.steps) ? X.steps : [];
  var stages = Array.isArray(X.stages) ? X.stages.filter(isObj) : [];
  var nodeDefs = isObj(X.nodes) ? X.nodes : {};
  var tableDefs = Array.isArray(X.tables) ? X.tables.filter(function (t) { return isObj(t) && t.id != null; }) : [];
  var mapDef = isObj(X.map) ? X.map : null;
  var N = steps.length;
  if (!Array.isArray(X.steps)) issue(-1, 'steps is missing or not a list.');

  // Arrow origins: the legend's order first, then any origin the steps use that the legend does not name.
  var origins = Object.keys(isObj(meta.legend) ? meta.legend : {});
  steps.forEach(function (s) {
    list(s && s.dag && s.dag.add_edges).forEach(function (e) {
      if (e && e.origin != null && origins.indexOf(String(e.origin)) < 0) origins.push(String(e.origin));
    });
  });
  function originClass(o) {
    var i = o == null ? -1 : origins.indexOf(String(o));
    return i < 0 ? 'ox' : 'o' + (i % 4);
  }

  // The grid: every node has a fixed [column, row] for the whole exercise.
  var gridOf = new Map();
  var ncols = 1;
  var nrows = 1;
  (function () {
    var taken = new Map();
    var loose = [];
    Object.keys(nodeDefs).forEach(function (id) {
      var d = nodeDefs[id];
      var g = d && d.grid;
      if (Array.isArray(g) && Number.isInteger(g[0]) && Number.isInteger(g[1]) && g[0] >= 0 && g[1] >= 0) {
        var k = g[0] + ',' + g[1];
        if (taken.has(k)) {
          issue(-1, 'nodes: ' + id + ' and ' + taken.get(k) + ' share the grid cell [' + k + ']; ' + id + ' is moved to a spare row.');
          loose.push(id);
          return;
        }
        taken.set(k, id);
        gridOf.set(id, { c: g[0], r: g[1] });
        ncols = Math.max(ncols, g[0] + 1);
        nrows = Math.max(nrows, g[1] + 1);
      } else {
        issue(-1, 'nodes: ' + id + ' has no valid grid [column, row]; it is placed in a spare row.');
        loose.push(id);
      }
    });
    var row = nrows;
    loose.forEach(function (id, i) {
      var c = i % ncols;
      if (i > 0 && c === 0) row++;
      gridOf.set(id, { c: c, r: row });
      nrows = Math.max(nrows, row + 1);
    });
  })();

  // Map nodes, keyed by their id as a string. A node with a `size` ([along its heading, across], metres) is
  // drawn as that footprint; a node without one as a dot.
  var mapNodes = new Map();
  var mapAdj = new Map(); // id -> Set of neighbour ids (the graph, undirected for drawing)
  if (mapDef) {
    list(mapDef.nodes).forEach(function (n) {
      if (isObj(n) && n.id != null && isFinite(n.x) && isFinite(n.y)) {
        var size = Array.isArray(n.size) && isFinite(n.size[0]) && isFinite(n.size[1]) ? [+n.size[0], +n.size[1]] : null;
        mapNodes.set(String(n.id), {
          id: String(n.id),
          x: +n.x,
          y: +n.y,
          type: str(n.type),
          label: n.label != null ? str(n.label) : str(n.id),
          heading: Array.isArray(n.headings) && n.headings.length && isFinite(n.headings[0]) ? +n.headings[0] : 90,
          size: size,
          door: !!n.door,
          showLabel: !!n.show_label
        });
      } else {
        issue(-1, 'map.nodes: an entry lacks id, x or y: ' + JSON.stringify(n));
      }
    });
    if (mapDef.offmap != null) issue(-1, 'map.offmap is no longer drawn: every node belongs in map.nodes, with its x and y.');
  }

  // Tokens on the map. The kinds are the keys of map.kinds and map.initial (for example a plural noun); a move
  // names its token with the singular (or the same) key, so "x: 3" matches the kind "xs". map.kinds gives each
  // kind its drawing: role (a CSS class), size [length, width] in metres, label prefix, and flags.
  var initTok = mapDef && isObj(mapDef.initial) ? mapDef.initial : {};
  var kindDefs = mapDef && isObj(mapDef.kinds) ? mapDef.kinds : {};
  var kinds = Object.keys(initTok);
  Object.keys(kindDefs).forEach(function (k) { if (kinds.indexOf(k) < 0) kinds.push(k); });
  function kindOf(key) {
    key = String(key);
    for (var i = 0; i < kinds.length; i++) {
      var k = kinds[i];
      if (k === key || k === key + 's' || k === key + 'es') return k;
    }
    kinds.push(key);
    return key;
  }
  function kindDef(k) {
    return isObj(kindDefs[k]) ? kindDefs[k] : {};
  }
  function tokLabel(kind, id) {
    var p = kindDef(kind).prefix;
    return (p != null ? str(p) : kind.charAt(0).toLowerCase()) + id;
  }
  kinds.forEach(function (k) {
    var m = initTok[k];
    if (!isObj(m)) return;
    Object.keys(m).forEach(function (id) {
      if (!mapNodes.has(String(m[id]))) issue(-1, 'map.initial.' + k + '[' + id + '] stands on ' + m[id] + ', which is not a map node.');
    });
  });
  list(mapDef && mapDef.edges).forEach(function (e) {
    if (!Array.isArray(e) || !mapNodes.has(String(e[0])) || !mapNodes.has(String(e[1]))) {
      issue(-1, 'map.edges: ' + JSON.stringify(e) + ' names a node that is not on the map.');
      return;
    }
    getOr(mapAdj, String(e[0]), function () { return new Set(); }).add(String(e[1]));
    getOr(mapAdj, String(e[1]), function () { return new Set(); }).add(String(e[0]));
  });
  // A DAG node may carry `move`: the token it moves, from where to where (see the README). Checked once here.
  var moveOf = new Map();
  Object.keys(nodeDefs).forEach(function (id) {
    var mv = isObj(nodeDefs[id]) ? nodeDefs[id].move : null;
    if (mv == null) return;
    if (!isObj(mv) || mv.token == null || mv.id == null) {
      issue(-1, 'nodes.' + id + '.move needs token, id, from and to.');
      return;
    }
    var from = str(mv.from);
    var to = str(mv.to);
    if (!mapNodes.has(from) || !mapNodes.has(to)) {
      issue(-1, 'nodes.' + id + '.move: ' + (!mapNodes.has(from) ? from : to) + ' is not a map node.');
      return;
    }
    moveOf.set(id, {
      kind: kindOf(mv.token),
      id: str(mv.id),
      from: from,
      to: to,
      heading: isFinite(mv.heading) && mv.heading !== null ? +mv.heading : mapNodes.get(to).heading,
      carrier: mv.carrier_field != null ? str(mv.carrier_field) : null
    });
  });

  var tableIds = new Set(tableDefs.map(function (t) { return String(t.id); }));
  var stageIds = stages.map(function (s) { return str(s.id); });

  // ---------------------------------------------------------------- replay
  function freshState() {
    var st = { nodes: new Map(), edges: new Map(), tables: new Map(), tok: new Map(), path: null, cur: null };
    tableDefs.forEach(function (t) { st.tables.set(String(t.id), new Map()); });
    resetTokens(st);
    return st;
  }
  function resetTokens(st) {
    st.tok = new Map();
    kinds.forEach(function (k) {
      var m = initTok[k];
      if (!isObj(m)) return;
      Object.keys(m).forEach(function (id) {
        if (mapNodes.has(String(m[id]))) st.tok.set(k + ':' + id, { kind: k, id: String(id), at: String(m[id]), raised: false });
      });
    });
    // where each token stood when the stage began, for the "vacated" outlines
    st.home = new Map();
    st.tok.forEach(function (t, key) { st.home.set(key, t.at); });
    st.path = null;
  }
  function newCur(i) {
    return {
      step: i,
      newNodes: new Set(),
      changed: new Map(), // node -> Map(field -> old value)
      newEdges: new Set(),
      repeats: new Map(), // edge key -> by
      redundantNow: new Set(),
      removed: [], // edge records removed in this step
      focus: new Set(),
      tset: new Map(), // table -> Set(keys written)
      tremoved: new Map(), // table -> Map(key -> old value)
      tcleared: new Map(), // table -> Map(key -> old value)
      moved: new Set(),
      reset: false,
      pathChanged: false,
      marks: []
    };
  }
  function getOr(map, key, make) {
    if (!map.has(key)) map.set(key, make());
    return map.get(key);
  }
  function edgeKey(f, t) {
    return f + '→' + t;
  }

  // Apply one step to the state. `rep` reports data problems (a no-op outside the first full replay).
  function apply(st, s, i, rep) {
    var cur = (st.cur = newCur(i));
    if (!isObj(s)) {
      rep(i, 'the step is not an object.');
      return;
    }
    var d = isObj(s.dag) ? s.dag : {};

    function needNode(id, what) {
      id = str(id);
      if (!Object.prototype.hasOwnProperty.call(nodeDefs, id)) {
        rep(i, what + ': unknown node id "' + id + '".');
        return null;
      }
      if (!st.nodes.has(id)) {
        rep(i, what + ': node ' + id + ' is not in the DAG at this step.');
        return null;
      }
      return id;
    }
    function needEdge(e, what) {
      if (!isObj(e)) return null;
      var f = needNode(e.from, what);
      var t = needNode(e.to, what);
      if (!f || !t) return null;
      var k = edgeKey(f, t);
      if (!st.edges.has(k)) {
        rep(i, what + ': there is no arrow ' + f + ' → ' + t + ' at this step.');
        return null;
      }
      return k;
    }

    list(d.add_nodes).forEach(function (id) {
      id = str(id);
      if (!Object.prototype.hasOwnProperty.call(nodeDefs, id) || !isObj(nodeDefs[id])) {
        rep(i, 'dag.add_nodes: unknown node id "' + id + '".');
        return;
      }
      if (st.nodes.has(id)) {
        rep(i, 'dag.add_nodes: ' + id + ' is in the DAG already.');
        return;
      }
      var def = nodeDefs[id];
      st.nodes.set(id, {
        id: id,
        def: def,
        fields: list(def.fields).filter(Array.isArray).map(function (f) { return [str(f[0]), str(f[1])]; }),
        created: i
      });
      cur.newNodes.add(id);
    });

    list(d.add_edges).forEach(function (e) {
      if (!isObj(e)) return;
      var f = needNode(e.from, 'dag.add_edges');
      var t = needNode(e.to, 'dag.add_edges');
      if (!f || !t) return;
      if (f === t) {
        rep(i, 'dag.add_edges: ' + f + ' → ' + t + ' joins a node to itself.');
        return;
      }
      var k = edgeKey(f, t);
      if (st.edges.has(k)) {
        rep(i, 'dag.add_edges: ' + f + ' → ' + t + ' exists already (a call that finds it belongs in repeat_edges).');
        return;
      }
      st.edges.set(k, { key: k, from: f, to: t, by: str(e.by), origin: e.origin == null ? null : str(e.origin), created: i, redundant: -1 });
      cur.newEdges.add(k);
    });

    list(d.repeat_edges).forEach(function (e) {
      var k = needEdge(e, 'dag.repeat_edges');
      if (k) cur.repeats.set(k, str(e.by));
    });

    list(d.set_fields).forEach(function (sf) {
      if (!isObj(sf)) return;
      var id = needNode(sf.node, 'dag.set_fields');
      if (!id) return;
      var rec = st.nodes.get(id);
      var name = str(sf.field);
      var row = null;
      rec.fields.forEach(function (r) { if (r[0] === name) row = r; });
      if (!row) {
        rep(i, 'dag.set_fields: ' + id + ' has no field "' + name + '"; it is added.');
        row = [name, ''];
        rec.fields.push(row);
      }
      var olds = getOr(cur.changed, id, function () { return new Map(); });
      if (!olds.has(name)) olds.set(name, row[1]);
      row[1] = str(sf.value);
    });

    list(d.mark_redundant).forEach(function (e) {
      var k = needEdge(e, 'dag.mark_redundant');
      if (!k) return;
      st.edges.get(k).redundant = i;
      cur.redundantNow.add(k);
    });

    list(d.remove_edges).forEach(function (e) {
      var k = needEdge(e, 'dag.remove_edges');
      if (!k) return;
      var rec = Object.assign({}, st.edges.get(k), { removedAt: i });
      st.edges.delete(k);
      cur.removed.push(rec);
    });

    list(d.focus).forEach(function (id) {
      id = needNode(id, 'dag.focus');
      if (id) cur.focus.add(id);
    });

    list(s.tables).forEach(function (op) {
      if (!isObj(op)) return;
      var id = str(op.table);
      var tbl = st.tables.get(id);
      if (!tbl) {
        rep(i, 'tables: unknown table id "' + id + '".');
        return;
      }
      if (op.clear) {
        var old = getOr(cur.tcleared, id, function () { return new Map(); });
        tbl.forEach(function (v, k) { if (!old.has(k)) old.set(k, v); });
        tbl.clear();
        return;
      }
      if (op.key == null) {
        rep(i, 'tables: an entry of ' + id + ' has no key.');
        return;
      }
      var key = str(op.key);
      if (op.remove) {
        if (!tbl.has(key)) {
          rep(i, 'tables: ' + id + ' has no key ' + key + ' to remove.');
          return;
        }
        getOr(cur.tremoved, id, function () { return new Map(); }).set(key, tbl.get(key));
        tbl.delete(key);
        return;
      }
      tbl.set(key, str(op.value));
      getOr(cur.tset, id, function () { return new Set(); }).add(key);
    });

    var m = s.map;
    if (isObj(m)) {
      if (m.reset) {
        resetTokens(st);
        cur.reset = true;
      }
      list(m.move).forEach(function (mv) {
        if (!isObj(mv)) return;
        var keys = Object.keys(mv).filter(function (k) { return k !== 'to'; });
        if (keys.length !== 1) {
          rep(i, 'map.move: an entry must name one token and "to": ' + JSON.stringify(mv));
          return;
        }
        var kind = kindOf(keys[0]);
        var id = str(mv[keys[0]]);
        var to = str(mv.to);
        if (!mapNodes.has(to)) {
          rep(i, 'map.move: ' + tokLabel(kind, id) + ' moves to ' + to + ', which is not a map node.');
          return;
        }
        var t = getOr(st.tok, kind + ':' + id, function () { return { kind: kind, id: id, at: to, raised: false }; });
        t.at = to;
        cur.moved.add(kind + ':' + id);
      });
      list(m.lift).forEach(function (lf) {
        if (!isObj(lf)) return;
        var keys = Object.keys(lf).filter(function (k) { return k !== 'raised'; });
        if (keys.length !== 1) {
          rep(i, 'map.lift: an entry must name one token and "raised": ' + JSON.stringify(lf));
          return;
        }
        var key = kindOf(keys[0]) + ':' + str(lf[keys[0]]);
        var t = st.tok.get(key);
        if (!t) {
          rep(i, 'map.lift: no token ' + key + ' on the map.');
          return;
        }
        t.raised = !!lf.raised;
        cur.moved.add(key);
      });
      if (Object.prototype.hasOwnProperty.call(m, 'path')) {
        if (m.path == null) {
          st.path = null;
        } else {
          st.path = list(m.path).map(str).filter(function (id) {
            if (mapNodes.has(id)) return true;
            rep(i, 'map.path: ' + id + ' is not a map node.');
            return false;
          });
        }
        cur.pathChanged = true;
      }
      list(m.mark).forEach(function (mk) {
        if (!isObj(mk)) return;
        var id = str(mk.node);
        if (!mapNodes.has(id)) {
          rep(i, 'map.mark: ' + id + ' is not a map node.');
          return;
        }
        cur.marks.push({ node: id, label: str(mk.label) });
      });
    }
  }

  function replay(n) {
    var st = freshState();
    for (var i = 0; i <= n && i < N; i++) apply(st, steps[i], i, function () {});
    return st;
  }

  // ---------------------------------------------------------------- the check
  function nodeString(rec) {
    var tpl = rec.def && rec.def.to_string;
    var vals = {};
    rec.fields.forEach(function (f) { vals[f[0]] = f[1]; });
    if (typeof tpl !== 'string') {
      return rec.id + ' ' + rec.fields.map(function (f) { return f[0] + ': ' + f[1]; }).join(' ');
    }
    return tpl.replace(/\{([^{}]+)\}/g, function (all, name) {
      return Object.prototype.hasOwnProperty.call(vals, name) ? vals[name] : all;
    });
  }
  // Multiset difference: what `a` has more of than `b`.
  function minus(a, b) {
    var count = new Map();
    b.forEach(function (x) { count.set(x, (count.get(x) || 0) + 1); });
    var out = [];
    a.forEach(function (x) {
      var c = count.get(x) || 0;
      if (c > 0) count.set(x, c - 1);
      else out.push(x);
    });
    return out;
  }
  var PAIR = ' → ';
  // Any key of a check other than name, events and edges is a table to compare. It names the table by its id
  // or by the last part of its id ("x" matches "ctx.x"). The table's values are node ids; the check's values
  // are node strings, so the comparison goes through the node strings.
  function findTable(key) {
    if (tableIds.has(key)) return key;
    var hit = null;
    tableDefs.forEach(function (t) {
      var id = String(t.id);
      if (!hit && id.slice(-(key.length + 1)) === '.' + key) hit = id;
    });
    return hit;
  }
  function evalCheck(st, chk, i, rep) {
    var res = { name: str(chk.name), problems: [], summary: [] };
    var nodeStr = new Map();
    st.nodes.forEach(function (rec, id) { nodeStr.set(id, nodeString(rec)); });
    function nameOf(id) {
      return nodeStr.has(id) ? nodeStr.get(id) : id;
    }
    // node string -> page ids, to say which card a difference is about
    var idsOf = new Map();
    nodeStr.forEach(function (s, id) { getOr(idsOf, s, function () { return []; }).push(id); });

    if (Array.isArray(chk.events)) {
      var page = Array.from(nodeStr.values());
      var rec = chk.events.map(str);
      minus(rec, page).forEach(function (s) { res.problems.push({ kind: 'Event in the recording, not on the page', text: s }); });
      minus(page, rec).forEach(function (s) { res.problems.push({ kind: 'Event on the page, not in the recording', text: s, ids: idsOf.get(s) }); });
      res.summary.push(rec.length + (rec.length === 1 ? ' event' : ' events'));
    }
    if (Array.isArray(chk.edges)) {
      var pe = [];
      var pids = new Map();
      st.edges.forEach(function (e) {
        var s = nameOf(e.from) + PAIR + nameOf(e.to);
        pe.push(s);
        pids.set(s, e.from + ' → ' + e.to);
      });
      var re = chk.edges.filter(Array.isArray).map(function (p) { return str(p[0]) + PAIR + str(p[1]); });
      minus(re, pe).forEach(function (s) { res.problems.push({ kind: 'Arrow in the recording, not on the page', text: s }); });
      minus(pe, re).forEach(function (s) { res.problems.push({ kind: 'Arrow on the page, not in the recording', text: s, via: pids.get(s) }); });
      res.summary.push(re.length + (re.length === 1 ? ' arrow' : ' arrows'));
    }
    Object.keys(chk).forEach(function (key) {
      if (key === 'name' || key === 'events' || key === 'edges') return;
      var exp = chk[key];
      if (!isObj(exp)) return;
      var tid = findTable(key);
      if (!tid) {
        rep(i, 'check.' + key + ': there is no table with that id or id ending.');
        res.problems.push({ kind: 'No table to compare with', text: key });
        return;
      }
      var tbl = st.tables.get(tid);
      var keys = new Set(Object.keys(exp).concat(Array.from(tbl.keys())));
      Array.from(keys).sort(natCmp).forEach(function (k) {
        var want = Object.prototype.hasOwnProperty.call(exp, k) ? str(exp[k]) : null;
        var have = tbl.has(k) ? tbl.get(k) : null;
        var haveStr = have == null ? null : nameOf(have);
        if (want === haveStr) return;
        var label = tid + '[' + k + ']';
        if (want == null) res.problems.push({ kind: 'Table entry on the page, not in the recording', text: label + ' = ' + haveStr, via: have });
        else if (have == null) res.problems.push({ kind: 'Table entry in the recording, not on the page', text: label + ' = ' + want });
        else res.problems.push({ kind: 'Table entry differs', text: label + ': page ' + haveStr + '; recording ' + want, via: have });
      });
      res.summary.push(key + ' (' + Object.keys(exp).length + (Object.keys(exp).length === 1 ? ' entry)' : ' entries)'));
    });
    res.ok = res.problems.length === 0;
    return res;
  }

  // ---------------------------------------------------------------- the first full replay
  // It finds the data problems, the arrows that ever exist (their routes and attachment points stay fixed
  // for the whole exercise, so nothing jumps when a new arrow arrives) and the result of every check.
  var edgeEver = new Map();
  var checks = [];
  var stageFirst = new Map();
  var stageCount = new Map();
  (function () {
    var st = freshState();
    for (var i = 0; i < N; i++) {
      var s = steps[i];
      apply(st, s, i, issue);
      st.cur.newEdges.forEach(function (k) {
        var e = st.edges.get(k);
        if (!edgeEver.has(k)) edgeEver.set(k, { from: e.from, to: e.to });
      });
      if (isObj(s) && isObj(s.check)) checks[i] = evalCheck(st, s.check, i, issue);
      var sid = isObj(s) ? str(s.stage) : '';
      if (stageIds.indexOf(sid) < 0) issue(i, 'stage "' + sid + '" is not one of the stages.');
      else if (!stageFirst.has(sid)) stageFirst.set(sid, i);
      stageCount.set(sid, (stageCount.get(sid) || 0) + 1);
      if (isObj(s) && !s.title) issue(i, 'the step has no title.');
    }
  })();
  if (N === 0) issue(-1, 'there are no steps.');

  // ---------------------------------------------------------------- arrow routes
  // A route is decided from the grid positions alone:
  //   v  same column, neighbouring rows: bottom centre to top centre
  //   h  same row, neighbouring columns: side to side
  //   z  neighbouring columns, other rows: out of the side, along a lane in the column gap, into the side
  //   sc same column, rows apart: out of the right side, down a lane in the gap, back into the right side
  //   sr same row, columns apart: out of the bottom, along a lane in the row gap below, into the bottom
  //   zz columns and rows apart: column-gap lane, then a row-gap lane next to the target, into its top/bottom
  // Lanes lie only in the gaps, so no route crosses a card.
  function routePlan(f, t) {
    var A = gridOf.get(f);
    var B = gridOf.get(t);
    if (!A || !B) return null;
    var dc = B.c - A.c;
    var dr = B.r - A.r;
    if (dc === 0 && dr === 0) return null;
    if (dc === 0 && Math.abs(dr) === 1) return { type: 'v', ports: [[f, dr > 0 ? 'b' : 't'], [t, dr > 0 ? 't' : 'b']], lanes: [] };
    if (dr === 0 && Math.abs(dc) === 1) return { type: 'h', ports: [[f, dc > 0 ? 'r' : 'l'], [t, dc > 0 ? 'l' : 'r']], lanes: [] };
    if (dc === 0) return { type: 'sc', ports: [[f, 'r'], [t, 'r']], lanes: [['c', A.c + 1, Math.abs(dr) - 1000]] };
    if (dr === 0) return { type: 'sr', ports: [[f, 'b'], [t, 'b']], lanes: [['r', A.r + 1, Math.abs(dc) - 1000]] };
    var right = dc > 0;
    var g = right ? A.c + 1 : A.c;
    // In a column gap, the arrow with the shorter climb runs nearest to its source, so arrows that end on
    // the same card nest instead of crossing.
    var laneKey = right ? Math.abs(dr) : -Math.abs(dr);
    if (Math.abs(dc) === 1) return { type: 'z', ports: [[f, right ? 'r' : 'l'], [t, right ? 'l' : 'r']], lanes: [['c', g, laneKey]] };
    var h = dr < 0 ? B.r + 1 : B.r;
    return { type: 'zz', ports: [[f, right ? 'r' : 'l'], [t, dr < 0 ? 'b' : 't']], lanes: [['c', g, laneKey], ['r', h, Math.abs(dc)]] };
  }
  var plans = new Map();
  var portSlots = new Map(); // "node:side" -> [edge key, ...] in order along the side
  var laneSlots = new Map(); // "c:gap" or "r:gap" -> [edge key, ...] in order across the gap
  function planFor(k, f, t) {
    if (!plans.has(k)) plans.set(k, routePlan(f, t));
    return plans.get(k);
  }
  (function () {
    var ports = new Map();
    var lanes = new Map();
    edgeEver.forEach(function (e, k) {
      var p = planFor(k, e.from, e.to);
      if (!p) return;
      p.ports.forEach(function (pt, end) {
        var other = gridOf.get(end === 0 ? e.to : e.from);
        var side = pt[1];
        // Along a left or right side, order by the other end's row; along a top or bottom, by its column.
        var key = side === 'l' || side === 'r' ? other.r * 100 + other.c : other.c * 100 + other.r;
        getOr(ports, pt[0] + ':' + side, function () { return []; }).push({ k: k, key: key });
      });
      p.lanes.forEach(function (ln) {
        getOr(lanes, ln[0] + ':' + ln[1], function () { return []; }).push({ k: k, key: ln[2] });
      });
    });
    function order(a, b) {
      return a.key - b.key || natCmp(a.k, b.k);
    }
    ports.forEach(function (arr, key) { portSlots.set(key, arr.sort(order).map(function (x) { return x.k; })); });
    lanes.forEach(function (arr, key) { laneSlots.set(key, arr.sort(order).map(function (x) { return x.k; })); });
  })();

  // ---------------------------------------------------------------- page elements
  var root = document.documentElement;
  var els = {
    banner: byId('banner'),
    title: byId('title'),
    intro: byId('intro'),
    scope: byId('scope'),
    job: byId('job'),
    chips: byId('chips'),
    prev: byId('prev'),
    next: byId('next'),
    play: byId('play'),
    counter: byId('counter'),
    slider: byId('slider'),
    theme: byId('theme'),
    dagScroll: byId('dag-scroll'),
    dag: byId('dag'),
    grid: byId('dag-grid'),
    dagEmpty: byId('dag-empty'),
    svg: byId('dag-svg'),
    labels: byId('dag-labels'),
    tip: byId('tip'),
    summary: byId('dag-summary'),
    dagLegend: byId('dag-legend'),
    stepMeta: byId('step-meta'),
    stepTitle: byId('step-title'),
    stageNote: byId('stage-note'),
    dagStep: byId('dag-step'),
    stepWhere: byId('step-where'),
    stepText: byId('step-text'),
    stepInferred: byId('step-inferred'),
    stepIO: byId('step-io'),
    stepCode: byId('step-code'),
    stepCheck: byId('step-check'),
    mapPane: byId('map-pane'),
    mapSvg: byId('map-svg'),
    mapMarks: byId('map-marks'),
    mapLegend: byId('map-legend'),
    mapNote: byId('map-note'),
    mapCaption: byId('map-caption'),
    tablesPane: byId('tables-pane'),
    tables: byId('tables')
  };

  function showFatal(msg) {
    var b = document.getElementById('banner');
    if (!b) return;
    clear(b);
    append(b, [el('strong', { text: 'The exercise cannot start. ' }), msg]);
    b.hidden = false;
  }

  var current = -1;
  var state = null;

  function stepTitle(i) {
    return isObj(steps[i]) && steps[i].title ? str(steps[i].title) : 'Step ' + (i + 1);
  }
  function stageOf(i) {
    var sid = isObj(steps[i]) ? str(steps[i].stage) : '';
    var idx = stageIds.indexOf(sid);
    return { idx: idx, def: idx >= 0 ? stages[idx] : null };
  }

  // ---------------------------------------------------------------- header, banner, legends
  function renderHeader() {
    if (meta.title) {
      els.title.textContent = str(meta.title);
      document.title = str(meta.title);
    }
    clear(els.intro);
    if (meta.intro) els.intro.appendChild(safeHTML(meta.intro));
    clear(els.scope);
    var ch = isObj(meta.checked) ? meta.checked : null;
    if (meta.scope) {
      els.scope.appendChild(safeHTML(meta.scope));
    } else if (ch || meta.test) {
      var parts = [];
      if (ch && ch.sha) {
        parts.push('Checked against ', el('code', { text: str(ch.sha) }));
        if (ch.date) parts.push(' (' + str(ch.date) + ')');
        parts.push('. ');
      }
      parts.push('The steps come from reading the code; the DAG after each stage is compared with the recorded test');
      if (meta.test) parts.push(' ', el('code', { text: str(meta.test) }));
      parts.push('.');
      append(els.scope, parts);
    }
    els.scope.hidden = !els.scope.firstChild;
    if (Array.isArray(X.job) && X.job.length) {
      clear(els.job);
      var dl = el('dl', { class: 'kv' });
      X.job.forEach(function (kv) {
        if (!Array.isArray(kv)) return;
        append(dl, [el('dt', { text: str(kv[0]) }), el('dd', { text: str(kv[1]) })]);
      });
      append(els.job, [el('h2', { text: 'Job' }), dl]);
      els.job.hidden = false;
    }
  }

  function renderBanner() {
    if (!issues.length) {
      els.banner.hidden = true;
      return;
    }
    clear(els.banner);
    var ul = el('ul');
    issues.forEach(function (p) {
      var li = el('li');
      if (p.step >= 0) {
        append(li, [
          el('button', { type: 'button', class: 'linkish', text: 'Step ' + (p.step + 1), onclick: function () { go(p.step, false); } }),
          ': ' + p.msg
        ]);
      } else {
        append(li, 'Data: ' + p.msg);
      }
      ul.appendChild(li);
    });
    append(els.banner, [
      el('strong', { text: 'The data has ' + issues.length + (issues.length === 1 ? ' problem' : ' problems') + '. ' }),
      'Each is a bug in ' + src.file + '; the page shows what it can.',
      ul
    ]);
    els.banner.hidden = false;
  }

  // The tail glyph tells the origins apart without colour: square, circle, diamond, triangle.
  function tailPath(cls, x, y) {
    var r = 3.2;
    switch (cls) {
      case 'o0':
        return 'M' + (x - r) + ' ' + (y - r) + 'h' + 2 * r + 'v' + 2 * r + 'h' + -2 * r + 'z';
      case 'o1':
        return 'M' + (x - r - 0.4) + ' ' + y + 'a' + (r + 0.4) + ' ' + (r + 0.4) + ' 0 1 0 ' + 2 * (r + 0.4) + ' 0a' + (r + 0.4) + ' ' + (r + 0.4) + ' 0 1 0 ' + -2 * (r + 0.4) + ' 0z';
      case 'o2':
        return 'M' + x + ' ' + (y - r - 1) + 'l' + (r + 1) + ' ' + (r + 1) + 'l' + -(r + 1) + ' ' + (r + 1) + 'l' + -(r + 1) + ' ' + -(r + 1) + 'z';
      case 'o3':
        return 'M' + x + ' ' + (y - r - 0.5) + 'l' + (r + 0.8) + ' ' + (2 * r + 0.5) + 'h' + -2 * (r + 0.8) + 'z';
      default:
        return 'M' + (x - 1.6) + ' ' + y + 'h3.2';
    }
  }

  function legendSwatch(cls, dashed) {
    var s = sv('svg', { width: 46, height: 12, viewBox: '0 0 46 12', 'aria-hidden': 'true', class: 'edge ' + cls + (dashed ? ' is-redundant' : '') });
    append(s, [
      sv('path', { class: 'line', d: 'M6 6H38' }),
      sv('path', { class: 'tail', d: tailPath(cls, 6, 6) }),
      sv('path', { class: 'arrowhead ah-' + cls, d: 'M36 1.5 45 6 36 10.5z' })
    ]);
    return s;
  }

  function renderDagLegend() {
    clear(els.dagLegend);
    var legend = isObj(meta.legend) ? meta.legend : {};
    origins.forEach(function (o) {
      var cls = originClass(o);
      append(els.dagLegend, el('span', { class: 'legend-item' }, [
        legendSwatch(cls),
        el('span', { class: 'desc' }, [el('code', { text: o }), legend[o] ? ' ' + str(legend[o]) : ''])
      ]));
    });
    var newS = sv('svg', { width: 46, height: 12, viewBox: '0 0 46 12', 'aria-hidden': 'true', class: 'edge is-new' });
    append(newS, [sv('path', { class: 'line', d: 'M6 6H38' }), sv('path', { class: 'arrowhead ah-new', d: 'M36 1.5 45 6 36 10.5z' })]);
    append(els.dagLegend, [
      el('span', { class: 'legend-item' }, [newS, el('span', { class: 'desc', text: 'new in this step, labelled with the function that added it' })]),
      el('span', { class: 'legend-item' }, [legendSwatch('ox', true), el('span', { class: 'desc', text: 'dashed: marked redundant' })])
    ]);
  }

  // ---------------------------------------------------------------- controls
  var chipEls = [];
  function renderChips() {
    clear(els.chips);
    chipEls = stages.map(function (s, i) {
      var first = stageFirst.has(str(s.id)) ? stageFirst.get(str(s.id)) : -1;
      var count = stageCount.get(str(s.id)) || 0;
      var b = el('button', {
        type: 'button',
        class: 'chip',
        disabled: first < 0,
        title: first < 0 ? 'No steps in this stage' : count + (count === 1 ? ' step' : ' steps') + ', from step ' + (first + 1),
        onclick: function () { setPlaying(false); go(first, false); }
      }, [
        el('span', { class: 'chip-num', text: String(i + 1) }),
        el('span', { text: str(s.title || s.id) }),
        el('span', { class: 'chip-count', text: String(count) })
      ]);
      els.chips.appendChild(b);
      return b;
    });
    // tick marks at the stage boundaries on the slider
    var dlist = el('datalist', { id: 'stage-ticks' });
    stageFirst.forEach(function (i) { dlist.appendChild(el('option', { value: String(i + 1) })); });
    els.slider.parentNode.appendChild(dlist);
    els.slider.setAttribute('list', 'stage-ticks');
  }
  // which step of its stage, e.g. "4 / 37"
  function stagePos(i) {
    var sid = isObj(steps[i]) ? str(steps[i].stage) : '';
    var n = 0;
    var k = 0;
    for (var j = 0; j < N; j++) {
      if (isObj(steps[j]) && str(steps[j].stage) === sid) {
        n++;
        if (j <= i) k = n;
      }
    }
    return { k: k, n: n };
  }

  var playTimer = null;
  function setPlaying(on) {
    if (on && current >= N - 1) go(0, false);
    if (playTimer) clearInterval(playTimer);
    playTimer = null;
    if (on) {
      playTimer = setInterval(function () {
        if (current >= N - 1) setPlaying(false);
        else go(current + 1, true);
      }, 2600);
    }
    els.play.setAttribute('aria-pressed', on ? 'true' : 'false');
    els.play.querySelector('.play-label').textContent = on ? 'Pause' : 'Play';
    els.play.setAttribute('aria-label', on ? 'Pause' : 'Play');
  }

  function renderControls() {
    els.counter.textContent = 'Step ' + (current + 1) + ' / ' + N;
    els.slider.max = String(Math.max(1, N));
    els.slider.value = String(current + 1);
    els.slider.setAttribute('aria-valuetext', 'Step ' + (current + 1) + ' of ' + N + ': ' + stepTitle(current));
    els.prev.disabled = current <= 0;
    els.next.disabled = current >= N - 1;
    var sIdx = stageOf(current).idx;
    chipEls.forEach(function (b, i) {
      if (i === sIdx) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
    });
  }

  // ---------------------------------------------------------------- step pane
  function kvList(rows) {
    var dl = el('dl', { class: 'kv' });
    rows.forEach(function (kv) {
      if (!Array.isArray(kv)) return;
      append(dl, [el('dt', { text: str(kv[0]) }), el('dd', { text: str(kv[1]) })]);
    });
    return dl;
  }

  function renderStep() {
    var s = isObj(steps[current]) ? steps[current] : {};
    var sg = stageOf(current);
    var sp = stagePos(current);
    clear(els.stepMeta);
    append(els.stepMeta, [
      el('span', { text: sg.def ? 'Stage ' + (sg.idx + 1) + ' · ' + str(sg.def.title || sg.def.id) : str(s.stage) }),
      el('span', { class: 'stepno', text: 'Step ' + (current + 1) + ' of ' + N + (sp.n ? ' · ' + sp.k + ' of ' + sp.n + ' in this stage' : '') })
    ]);
    els.stepTitle.textContent = stepTitle(current);

    // the stage's note, open on the stage's first step and folded after it
    clear(els.stageNote);
    if (sg.def && sg.def.note) {
      var det = el('details', { class: 'stage-note' }, [
        el('summary', { text: 'About this stage' }),
        el('div', { class: 'prose' }, safeHTML(sg.def.note))
      ]);
      if (sp.k === 1) det.open = true;
      els.stageNote.appendChild(det);
    }
    els.stageNote.hidden = !els.stageNote.firstChild;

    // the step's title next to the DAG too, so it stays in view while the reader presses next
    clear(els.dagStep);
    append(els.dagStep, [el('span', { class: 'dag-stepno', text: String(current + 1) }), stepTitle(current)]);

    clear(els.stepWhere);
    var w = isObj(s.where) ? s.where : null;
    if (w && (w.fn || w.file)) {
      if (w.fn) els.stepWhere.appendChild(el('code', { text: str(w.fn) }));
      if (w.file) els.stepWhere.appendChild(el('span', { class: 'file', text: str(w.file) }));
    }
    els.stepWhere.hidden = !els.stepWhere.firstChild;

    clear(els.stepText);
    if (s.text) els.stepText.appendChild(safeHTML(s.text));

    clear(els.stepInferred);
    if (s.inferred) append(els.stepInferred, [el('span', { class: 'tag', text: 'Inferred' }), str(s.inferred)]);
    els.stepInferred.hidden = !s.inferred;

    clear(els.stepIO);
    if (Array.isArray(s.reads) && s.reads.length) {
      append(els.stepIO, el('div', { class: 'io-reads' }, [el('h3', { text: 'Reads' }), kvList(s.reads)]));
    }
    if (Array.isArray(s.writes) && s.writes.length) {
      append(els.stepIO, el('div', { class: 'io-writes' }, [el('h3', { text: 'Writes' }), kvList(s.writes)]));
    }

    clear(els.stepCode);
    if (s.code) {
      append(els.stepCode, el('div', { class: 'code-block' }, [
        el('h3', { text: 'Code' + (w && w.fn ? ' · ' + str(w.fn) : '') }),
        el('pre', {}, el('code', {}, str(s.code).replace(/\s+$/, '').split('\n').map(function (line, i) {
          // a line that is only "// ..." marks lines left out
          var gap = /^\s*\/\/\s*(\.\.\.|…)\s*$/.test(line);
          // one block per line; --indent lets a wrapped line hang past its own indentation
          var indent = /^\s*/.exec(line)[0].replace(/\t/g, '  ').length;
          return el('span', { class: 'code-line' + (gap ? ' gap' : ''), style: '--indent:' + indent + 'ch', text: line });
        })))
      ]));
    }

    clear(els.stepCheck);
    var c = checks[current];
    if (c) {
      var box = el('div', { class: 'check ' + (c.ok ? 'pass' : 'fail') });
      append(box, [
        el('h3', { text: 'Check against the recording' }),
        el('p', { class: 'check-head' }, [
          el('span', { class: 'tag', text: c.ok ? 'pass' : 'fail' }),
          c.ok ? 'The page matches the recording.' : 'The page differs from the recording.'
        ]),
        el('p', {}, [c.name ? el('code', { text: c.name }) : null, c.name ? ': ' : '', c.summary.join(', ') + ' compared.'])
      ]);
      if (!c.ok) {
        var groups = new Map();
        c.problems.forEach(function (p) { getOr(groups, p.kind, function () { return []; }).push(p); });
        groups.forEach(function (arr, kind) {
          var ul = el('ul');
          arr.forEach(function (p) {
            var via = p.via ? p.via : p.ids ? p.ids.join(', ') : '';
            ul.appendChild(el('li', {}, [p.text, via ? el('span', { class: 'via', text: '  (' + via + ')' }) : null]));
          });
          append(box, [el('h3', { text: kind + ' (' + arr.length + ')' }), ul]);
        });
      }
      els.stepCheck.appendChild(box);
    }
  }

  // ---------------------------------------------------------------- DAG: cards
  var cardEls = new Map();
  var cellEls = new Map();
  function buildGrid() {
    els.grid.style.gridTemplateColumns = 'repeat(' + ncols + ', minmax(var(--card-min), var(--card-max)))';
    els.grid.style.gridTemplateRows = 'repeat(' + nrows + ', auto)';
    // never narrower than the cards at their minimum width; below that the pane scrolls sideways
    els.dag.style.minWidth = 'calc(' + ncols + ' * var(--card-min) + ' + (ncols - 1) + ' * var(--col-gap) + 2 * var(--pad-x))';
    // One empty cell per grid position, so the column and row bands can be measured even where no card is.
    for (var r = 0; r < nrows; r++) {
      for (var c = 0; c < ncols; c++) {
        var cell = el('div', { class: 'cell', 'aria-hidden': 'true' });
        cell.style.gridColumn = String(c + 1);
        cell.style.gridRow = String(r + 1);
        els.grid.appendChild(cell);
        cellEls.set(c + ',' + r, cell);
      }
    }
    var ids = Object.keys(nodeDefs).filter(function (id) { return isObj(nodeDefs[id]); });
    // DOM order: row by row, so keyboard focus reads the grid left to right, top to bottom.
    ids.sort(function (a, b) {
      var A = gridOf.get(a);
      var B = gridOf.get(b);
      return A.r - B.r || A.c - B.c;
    });
    ids.forEach(function (id) {
      var g = gridOf.get(id);
      var card = el('div', { class: 'card is-future', 'data-id': id });
      card.style.gridColumn = String(g.c + 1);
      card.style.gridRow = String(g.r + 1);
      card.addEventListener('mouseenter', function (ev) { hoverNode(id, ev); });
      card.addEventListener('mousemove', function (ev) { moveTip(ev); });
      card.addEventListener('mouseleave', function () { unhover(); });
      card.addEventListener('focus', function () { hoverNode(id, null); });
      card.addEventListener('blur', function () { unhover(); });
      card.addEventListener('click', function () { jumpToNode(id); });
      card.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          jumpToNode(id);
        }
      });
      els.grid.appendChild(card);
      cardEls.set(id, card);
    });
  }

  function fillCard(card, id, rec, cur) {
    clear(card);
    var def = nodeDefs[id];
    var fields = rec ? rec.fields : list(def.fields).filter(Array.isArray).map(function (f) { return [str(f[0]), str(f[1])]; });
    var changed = rec && cur.changed.get(id);
    var badges = el('span', { class: 'card-badges' });
    if (rec && cur.newNodes.has(id)) badges.appendChild(el('span', { class: 'badge badge-new', text: 'new' }));
    else if (changed) badges.appendChild(el('span', { class: 'badge badge-changed', text: 'changed' }));
    if (rec && cur.focus.has(id)) badges.appendChild(el('span', { class: 'badge badge-focus', text: 'focus' }));
    append(card, el('div', { class: 'card-head' }, [
      el('span', { class: 'card-id', text: id }),
      el('span', { class: 'card-kind', text: str(def.kind) }),
      badges
    ]));
    var dl = el('dl', { class: 'fields' });
    fields.forEach(function (f) {
      var was = changed && changed.has(f[0]) ? changed.get(f[0]) : null;
      var cls = was != null ? 'changed' : null;
      var dd = el('dd', { class: cls });
      if (was != null) append(dd, [el('s', { text: was }), ' ', el('ins', { text: f[1] })]);
      else dd.textContent = f[1];
      append(dl, [el('dt', { class: cls, text: f[0] }), dd]);
    });
    card.appendChild(dl);
  }

  function renderCards(st) {
    var cur = st.cur;
    cardEls.forEach(function (card, id) {
      var rec = st.nodes.get(id);
      fillCard(card, id, rec, cur);
      card.classList.toggle('is-future', !rec);
      card.classList.toggle('is-new', !!rec && cur.newNodes.has(id));
      card.classList.toggle('is-focus', !!rec && cur.focus.has(id));
      card.classList.remove('is-ref', 'is-hot');
      if (rec) {
        card.setAttribute('tabindex', '0');
        card.setAttribute('role', 'button');
        card.removeAttribute('aria-hidden');
        var what = [id, str(nodeDefs[id].kind)].concat(rec.fields.map(function (f) { return f[0] + ' ' + f[1]; })).join(', ');
        card.setAttribute('aria-label', what + '. Created in step ' + (rec.created + 1) + '. Press Enter to go there.');
      } else {
        card.removeAttribute('tabindex');
        card.removeAttribute('role');
        card.removeAttribute('aria-label');
        card.setAttribute('aria-hidden', 'true');
      }
    });
    // Rows with no node yet are folded away, so the first nodes are not drawn below empty space. Columns
    // never move, and a row opens when its first node arrives.
    var open = new Set();
    st.nodes.forEach(function (rec, id) { open.add(gridOf.get(id).r); });
    var at = 0;
    var rowAt = [];
    for (var r = 0; r < nrows; r++) rowAt[r] = open.has(r) ? ++at : 0;
    els.grid.style.gridTemplateRows = 'repeat(' + Math.max(1, at) + ', auto)';
    cellEls.forEach(function (cell, key) {
      var rr = +key.split(',')[1];
      cell.hidden = !rowAt[rr];
      if (rowAt[rr]) cell.style.gridRow = String(rowAt[rr]);
    });
    cardEls.forEach(function (card, id) {
      var rr = gridOf.get(id).r;
      card.style.display = rowAt[rr] ? '' : 'none';
      if (rowAt[rr]) card.style.gridRow = String(rowAt[rr]);
    });
    els.dagEmpty.hidden = st.nodes.size > 0;
  }

  // ---------------------------------------------------------------- DAG: geometry
  var geo = null;
  function measure() {
    var rect = new Map();
    cellEls.forEach(function (cell, key) {
      if (cell.hidden) return; // a folded row
      rect.set(key, { x: cell.offsetLeft, y: cell.offsetTop, w: cell.offsetWidth, h: cell.offsetHeight });
    });
    var colL = [];
    var colR = [];
    var rowT = [];
    var rowB = [];
    rect.forEach(function (r, key) {
      var p = key.split(',');
      var c = +p[0];
      var rr = +p[1];
      colL[c] = Math.min(colL[c] == null ? Infinity : colL[c], r.x);
      colR[c] = Math.max(colR[c] == null ? -Infinity : colR[c], r.x + r.w);
      rowT[rr] = Math.min(rowT[rr] == null ? Infinity : rowT[rr], r.y);
      rowB[rr] = Math.max(rowB[rr] == null ? -Infinity : rowB[rr], r.y + r.h);
    });
    var W = els.dag.offsetWidth;
    var H = els.dag.offsetHeight;
    return {
      W: W,
      H: H,
      card: function (id) {
        var g = gridOf.get(id);
        return rect.get(g.c + ',' + g.r);
      },
      colGap: function (g) {
        return { a: g === 0 ? Math.max(0, colL[0] - 48) : colR[g - 1], b: g === ncols ? Math.min(W, colR[ncols - 1] + 48) : colL[g] };
      },
      // the gap above row g, between the nearest open rows on either side
      rowGap: function (g) {
        var a = 0;
        var b = H;
        for (var r = g - 1; r >= 0; r--) if (rowB[r] != null) { a = rowB[r]; break; }
        for (var q = g; q < nrows; q++) if (rowT[q] != null) { b = rowT[q]; break; }
        return { a: a, b: b };
      },
      bands: function () {
        var out = [];
        var seen = {};
        for (var g = 0; g <= nrows; g++) {
          var bd = this.rowGap(g);
          if (!seen[bd.a + ',' + bd.b]) out.push(bd);
          seen[bd.a + ',' + bd.b] = 1;
        }
        return out;
      }
    };
  }

  function portPoint(id, side, k) {
    var r = geo.card(id);
    var slots = portSlots.get(id + ':' + side) || [k];
    var i = Math.max(0, slots.indexOf(k));
    var n = slots.length;
    var vertical = side === 'l' || side === 'r';
    var along = vertical ? r.h : r.w;
    var sp = Math.min(vertical ? 16 : 24, along / (n + 1));
    var off = (i - (n - 1) / 2) * sp;
    if (side === 't') return { x: r.x + r.w / 2 + off, y: r.y };
    if (side === 'b') return { x: r.x + r.w / 2 + off, y: r.y + r.h };
    if (side === 'l') return { x: r.x, y: r.y + r.h / 2 + off };
    return { x: r.x + r.w, y: r.y + r.h / 2 + off };
  }

  function lanePos(kind, g, k) {
    var gap = kind === 'c' ? geo.colGap(g) : geo.rowGap(g);
    var slots = laneSlots.get(kind + ':' + g) || [k];
    var i = Math.max(0, slots.indexOf(k));
    var n = slots.length;
    var room = Math.max(0, gap.b - gap.a - 28);
    var sp = n > 1 ? Math.min(14, room / (n - 1)) : 0;
    return (gap.a + gap.b) / 2 + (i - (n - 1) / 2) * sp;
  }

  function routePoints(e) {
    var p = planFor(e.key, e.from, e.to);
    if (!p) return null;
    var a = portPoint(p.ports[0][0], p.ports[0][1], e.key);
    var b = portPoint(p.ports[1][0], p.ports[1][1], e.key);
    var L;
    switch (p.type) {
      case 'v':
        // straight down or up: both ends take the mean of the two port positions
        a.x = b.x = (a.x + b.x) / 2;
        return [a, b];
      case 'h':
        a.y = b.y = (a.y + b.y) / 2;
        return [a, b];
      case 'sc':
      case 'z':
        L = lanePos('c', p.lanes[0][1], e.key);
        return [a, { x: L, y: a.y }, { x: L, y: b.y }, b];
      case 'sr':
        L = lanePos('r', p.lanes[0][1], e.key);
        return [a, { x: a.x, y: L }, { x: b.x, y: L }, b];
      default:
        L = lanePos('c', p.lanes[0][1], e.key);
        var M = lanePos('r', p.lanes[1][1], e.key);
        return [a, { x: L, y: a.y }, { x: L, y: M }, { x: b.x, y: M }, b];
    }
  }

  // A polyline with its corners rounded (radius bounded by half of each neighbouring segment).
  function roundedPath(pts, rad) {
    var d = 'M' + pts[0].x.toFixed(1) + ' ' + pts[0].y.toFixed(1);
    for (var i = 1; i < pts.length - 1; i++) {
      var p0 = pts[i - 1];
      var p1 = pts[i];
      var p2 = pts[i + 1];
      var l1 = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      var l2 = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      var r = Math.min(rad, l1 / 2, l2 / 2);
      if (r < 0.5) {
        d += 'L' + p1.x.toFixed(1) + ' ' + p1.y.toFixed(1);
        continue;
      }
      var ax = p1.x - ((p1.x - p0.x) / l1) * r;
      var ay = p1.y - ((p1.y - p0.y) / l1) * r;
      var bx = p1.x + ((p2.x - p1.x) / l2) * r;
      var by = p1.y + ((p2.y - p1.y) / l2) * r;
      d += 'L' + ax.toFixed(1) + ' ' + ay.toFixed(1) + 'Q' + p1.x.toFixed(1) + ' ' + p1.y.toFixed(1) + ' ' + bx.toFixed(1) + ' ' + by.toFixed(1);
    }
    var last = pts[pts.length - 1];
    return d + 'L' + last.x.toFixed(1) + ' ' + last.y.toFixed(1);
  }

  // ---------------------------------------------------------------- DAG: arrows
  var edgeEls = new Map(); // key -> g, for hover
  var HEAD = 9;
  function defs() {
    var d = sv('defs');
    ['o0', 'o1', 'o2', 'o3', 'ox', 'new', 'ghost'].forEach(function (c) {
      var m = sv('marker', {
        id: 'ah-' + c,
        viewBox: '0 0 10 10',
        refX: 10,
        refY: 5,
        markerWidth: HEAD,
        markerHeight: HEAD,
        markerUnits: 'userSpaceOnUse',
        orient: 'auto'
      });
      m.appendChild(sv('path', { class: 'arrowhead ah-' + c, d: 'M0 0.6 10 5 0 9.4z' }));
      d.appendChild(m);
    });
    return d;
  }

  function edgeDesc(e, extra) {
    var o = e.origin ? ', origin ' + e.origin : '';
    return e.from + ' → ' + e.to + ', by ' + (e.by || 'unknown') + o + extra;
  }

  function drawEdge(layer, e, cls, extraLabel, allPts) {
    var pts = routePoints(e);
    if (!pts) return null;
    allPts.push({ key: e.key, pts: pts });
    var oc = originClass(e.origin);
    var g = sv('g', { class: 'edge ' + oc + ' ' + cls, 'data-key': e.key });
    var d = roundedPath(pts, 11);
    // the start glyph sits just outside the source card, on the line
    var p0 = pts[0];
    var p1 = pts[1];
    var len0 = Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1;
    var tx = p0.x + ((p1.x - p0.x) / len0) * 4.5;
    var ty = p0.y + ((p1.y - p0.y) / len0) * 4.5;
    var head = /is-new/.test(cls) ? 'new' : /is-removed/.test(cls) ? 'ghost' : oc;
    var line = sv('path', { class: 'line', d: d, 'marker-end': 'url(#ah-' + head + ')' });
    append(g, [
      sv('path', { class: 'halo', d: d }),
      line,
      sv('path', { class: 'tail', d: tailPath(head === 'new' || head === 'ghost' ? oc : oc, tx, ty) })
    ]);
    if (!/is-removed/.test(cls)) {
      var created = e.created + 1;
      var label = 'Arrow ' + edgeDesc(e, '. Created in step ' + created + (e.redundant >= 0 ? ', marked redundant in step ' + (e.redundant + 1) : '') + '. Press Enter to go there.');
      var hit = sv('path', { class: 'hit', d: d, tabindex: 0, role: 'button', 'aria-label': label });
      hit.addEventListener('mouseenter', function (ev) { hoverEdge(e, ev); });
      hit.addEventListener('mousemove', function (ev) { moveTip(ev); });
      hit.addEventListener('mouseleave', unhover);
      hit.addEventListener('focus', function () { hoverEdge(e, null, g); });
      hit.addEventListener('blur', unhover);
      hit.addEventListener('click', function () { go(e.created, false); });
      hit.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          go(e.created, false);
        }
      });
      g.appendChild(hit);
      edgeEls.set(e.key, g);
    }
    layer.appendChild(g);
    return { g: g, line: line, pts: pts, label: extraLabel };
  }

  function renderEdges(st, animate) {
    var cur = st.cur;
    geo = measure();
    clear(els.svg);
    clear(els.labels);
    edgeEls.clear();
    els.svg.setAttribute('viewBox', '0 0 ' + geo.W + ' ' + geo.H);
    els.svg.setAttribute('width', geo.W);
    els.svg.setAttribute('height', geo.H);
    els.svg.appendChild(defs());
    var layer = sv('g');
    els.svg.appendChild(layer);
    var all = [];
    var labelled = [];

    // Removed arrows are drawn first, faint, so the live arrows stay on top.
    cur.removed.forEach(function (e) {
      var r = drawEdge(layer, e, 'is-removed', null, all);
      if (r) labelled.push({ e: e, r: r, what: 'removed', cls: 'removed' });
    });
    // Old arrows, then this step's, so the newest is drawn last and on top.
    var live = Array.from(st.edges.values());
    live.sort(function (a, b) {
      var an = cur.newEdges.has(a.key) || cur.repeats.has(a.key) || cur.redundantNow.has(a.key) ? 1 : 0;
      var bn = cur.newEdges.has(b.key) || cur.repeats.has(b.key) || cur.redundantNow.has(b.key) ? 1 : 0;
      return an - bn || a.created - b.created;
    });
    live.forEach(function (e) {
      var cls = [];
      if (cur.newEdges.has(e.key)) cls.push('is-new');
      if (e.redundant >= 0) cls.push('is-redundant');
      if (cur.repeats.has(e.key)) cls.push('is-repeat');
      var r = drawEdge(layer, e, cls.join(' '), null, all);
      if (!r) return;
      if (cur.newEdges.has(e.key)) labelled.push({ e: e, r: r, what: 'new', by: e.by });
      if (cur.repeats.has(e.key)) labelled.push({ e: e, r: r, what: 'already there', by: cur.repeats.get(e.key) });
      if (cur.redundantNow.has(e.key) && !cur.newEdges.has(e.key)) labelled.push({ e: e, r: r, what: 'redundant', by: e.by });
      if (animate && motionOK() && cur.newEdges.has(e.key)) {
        var len = r.line.getTotalLength();
        r.line.style.strokeDasharray = len + ' ' + len;
        r.line.style.setProperty('--len', String(len));
      }
    });
    placeLabels(labelled, all);
  }

  // Labels go into the horizontal bands between card rows (no card is ever there). Each label is tried at
  // every point where its arrow crosses a band; the place that covers the fewest other arrows and no other
  // label wins. An arrow that never crosses a band gets its label in the nearest band, with a dotted leader.
  function placeLabels(items, all) {
    var bands = geo.bands().filter(function (b) { return b.b - b.a >= 24; });
    var placed = [];
    var leaders = sv('g');
    els.svg.appendChild(leaders);

    function segsCrossing(box, skipKey) {
      var n = 0;
      all.forEach(function (o) {
        if (o.key === skipKey) return;
        for (var i = 1; i < o.pts.length; i++) {
          var a = o.pts[i - 1];
          var b = o.pts[i];
          var x0 = Math.min(a.x, b.x);
          var x1 = Math.max(a.x, b.x);
          var y0 = Math.min(a.y, b.y);
          var y1 = Math.max(a.y, b.y);
          if (x1 >= box.x && x0 <= box.x + box.w && y1 >= box.y && y0 <= box.y + box.h) n++;
        }
      });
      return n;
    }
    function overlaps(box) {
      return placed.some(function (p) {
        return box.x < p.x + p.w + 4 && p.x < box.x + box.w + 4 && box.y < p.y + p.h + 3 && p.y < box.y + box.h + 3;
      });
    }

    items.forEach(function (it) {
      var chip = el('div', { class: 'elabel' + (it.cls ? ' ' + it.cls : '') }, [
        el('span', { class: 'what', text: it.what }),
        it.by || it.e.by ? el('span', { class: 'by', text: it.by || it.e.by }) : null
      ]);
      els.labels.appendChild(chip);
      var w = chip.offsetWidth;
      var h = chip.offsetHeight;
      var pts = it.r.pts;
      var cands = [];
      var total = 0;
      var segLen = [];
      for (var i = 1; i < pts.length; i++) {
        segLen.push(Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
        total += segLen[i - 1];
      }
      // sample the route every 6 px
      var along = 0;
      for (var s = 1; s < pts.length; s++) {
        var a = pts[s - 1];
        var b = pts[s];
        var L = segLen[s - 1];
        for (var t = 0; t <= L; t += 6) {
          var x = a.x + ((b.x - a.x) * t) / (L || 1);
          var y = a.y + ((b.y - a.y) * t) / (L || 1);
          bands.forEach(function (bd) {
            if (y >= bd.a + h / 2 && y <= bd.b - h / 2) {
              var cy = (bd.a + bd.b) / 2;
              var dd = Math.abs(along + t - total / 2);
              // on the arrow, or just beside it (then a short leader joins them)
              cands.push({ x: x - w / 2, y: cy - h / 2, dist: dd, ax: x, ay: cy });
              cands.push({ x: x + 14, y: cy - h / 2, dist: dd + 20, ax: x, ay: cy });
              cands.push({ x: x - w - 14, y: cy - h / 2, dist: dd + 20, ax: x, ay: cy });
            }
          });
        }
        along += L;
      }
      if (!cands.length) {
        // the midpoint of the route, and the nearest band above or below it
        var mid = pointAt(pts, segLen, total / 2);
        bands.forEach(function (bd) {
          var cy = (bd.a + bd.b) / 2;
          cands.push({ x: mid.x - w / 2, y: cy - h / 2, dist: Math.abs(cy - mid.y) * 3, ax: mid.x, ay: mid.y });
        });
      }
      // try sideways shifts too, so two labels in one band can sit side by side
      var more = [];
      cands.forEach(function (c) {
        [0, -1, 1, -2, 2].forEach(function (m) {
          more.push({ x: c.x + m * (w / 2 + 8), y: c.y, dist: c.dist + Math.abs(m) * 30, ax: c.ax, ay: c.ay });
        });
      });
      var best = null;
      more.forEach(function (c) {
        c.x = Math.max(4, Math.min(geo.W - w - 4, c.x));
        var box = { x: c.x, y: c.y, w: w, h: h };
        var score = c.dist * 0.2 + segsCrossing(box, it.e.key) * 10 + (overlaps(box) ? 10000 : 0);
        if (!best || score < best.score) best = { c: c, score: score, box: box };
      });
      if (!best) return;
      var c = best.c;
      chip.style.left = c.x + 'px';
      chip.style.top = c.y + 'px';
      placed.push(best.box);
      // A leader from the arrow to the label whenever the label does not sit on its arrow.
      var inX = c.ax >= c.x && c.ax <= c.x + w;
      var inY = c.ay >= c.y && c.ay <= c.y + h;
      if (!(inX && inY)) {
        var tx = inX ? c.ax : c.ax < c.x ? c.x : c.x + w;
        var ty = inY ? c.ay : c.ay < c.y ? c.y : c.y + h;
        leaders.appendChild(sv('circle', { class: 'leader-dot', cx: c.ax, cy: c.ay, r: 2.4 }));
        leaders.appendChild(sv('path', { class: 'leader', d: 'M' + c.ax.toFixed(1) + ' ' + c.ay.toFixed(1) + 'L' + tx.toFixed(1) + ' ' + ty.toFixed(1) }));
      }
    });
  }
  function pointAt(pts, segLen, d) {
    for (var i = 1; i < pts.length; i++) {
      if (d <= segLen[i - 1] || i === pts.length - 1) {
        var f = segLen[i - 1] ? Math.min(1, d / segLen[i - 1]) : 0;
        return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * f };
      }
      d -= segLen[i - 1];
    }
    return pts[0];
  }

  function renderSummary(st) {
    var cur = st.cur;
    clear(els.summary);
    function chip(b, rest, cls) {
      els.summary.appendChild(el('span', { class: 'sum' + (cls ? ' ' + cls : '') }, [el('b', { text: b }), rest]));
    }
    cur.newNodes.forEach(function (id) { chip('new node', id); });
    cur.changed.forEach(function (m, id) {
      m.forEach(function (old, f) {
        var row = st.nodes.get(id).fields.filter(function (r) { return r[0] === f; })[0];
        chip('field', id + '.' + f + ': ' + old + ' → ' + (row ? row[1] : ''));
      });
    });
    cur.newEdges.forEach(function (k) { chip('new arrow', k); });
    cur.repeats.forEach(function (by, k) { chip('already there', k); });
    cur.redundantNow.forEach(function (k) { chip('redundant', k); });
    cur.removed.forEach(function (e) { chip('removed', e.key); });
    if (!els.summary.firstChild) chip('no change', ' to the DAG in this step', 'quiet');
    if (cur.focus.size) chip('focus', Array.from(cur.focus).join(', '), 'quiet');
    var c = checks[current];
    if (c) chip(c.ok ? 'check passes' : 'check fails', c.name ? ' ' + c.name : '', c.ok ? 'ok' : 'bad');
  }

  // Keep this step's changes in view when the DAG scrolls sideways (narrow screens).
  function revealNew(st) {
    var cur = st.cur;
    var xs = [];
    cur.newNodes.forEach(function (id) {
      var r = geo.card(id);
      xs.push(r.x, r.x + r.w);
    });
    cur.changed.forEach(function (m, id) {
      var r = geo.card(id);
      xs.push(r.x, r.x + r.w);
    });
    var ends = [];
    cur.newEdges.forEach(function (k) { ends.push(st.edges.get(k)); });
    cur.repeats.forEach(function (by, k) { ends.push(st.edges.get(k)); });
    cur.redundantNow.forEach(function (k) { ends.push(st.edges.get(k)); });
    cur.removed.forEach(function (e) { ends.push(e); });
    ends.forEach(function (e) {
      [e.from, e.to].forEach(function (id) {
        var r = geo.card(id);
        if (r) xs.push(r.x, r.x + r.w);
      });
    });
    cur.focus.forEach(function (id) {
      var r = geo.card(id);
      if (r) xs.push(r.x, r.x + r.w);
    });
    if (!xs.length) return;
    var sc = els.dagScroll;
    var lo = Math.min.apply(null, xs) - 24;
    var hi = Math.max.apply(null, xs) + 24;
    if (lo < sc.scrollLeft) sc.scrollLeft = lo;
    else if (hi > sc.scrollLeft + sc.clientWidth) sc.scrollLeft = Math.min(lo, hi - sc.clientWidth);
  }

  // ---------------------------------------------------------------- DAG: hover and focus
  function showTip(html, ev, anchor) {
    var t = els.tip;
    clear(t);
    append(t, html);
    t.hidden = false;
    if (ev) moveTip(ev);
    else if (anchor) {
      var box = els.dag.getBoundingClientRect();
      var r = anchor.getBoundingClientRect();
      place(r.left - box.left + r.width / 2, r.top - box.top + r.height / 2);
    }
  }
  function moveTip(ev) {
    if (els.tip.hidden) return;
    var box = els.dag.getBoundingClientRect();
    place(ev.clientX - box.left, ev.clientY - box.top);
  }
  function place(x, y) {
    var t = els.tip;
    var w = t.offsetWidth;
    var h = t.offsetHeight;
    var W = els.dag.offsetWidth;
    var H = els.dag.offsetHeight;
    var left = x + 14;
    var top = y + 16;
    if (left + w > W - 6) left = Math.max(6, x - w - 14);
    if (top + h > H - 6) top = Math.max(6, y - h - 12);
    t.style.left = left + 'px';
    t.style.top = top + 'px';
  }
  function unhover() {
    els.tip.hidden = true;
    cardEls.forEach(function (c) { c.classList.remove('is-hot'); });
    edgeEls.forEach(function (g) { g.classList.remove('is-hot', 'is-dim', 'is-focused'); });
    mapHot(null, false);
  }
  function hoverNode(id, ev) {
    var rec = state && state.nodes.get(id);
    if (!rec) return;
    var touching = new Set();
    state.edges.forEach(function (e) { if (e.from === id || e.to === id) touching.add(e.key); });
    edgeEls.forEach(function (g, k) {
      g.classList.toggle('is-hot', touching.has(k));
      g.classList.toggle('is-dim', touching.size > 0 && !touching.has(k));
    });
    mapHot(id, true);
    var c = rec.created;
    showTip([
      el('b', { text: id }), ' ' + str(nodeDefs[id].kind),
      el('br'), 'Created in step ' + (c + 1) + ': ' + stepTitle(c),
      el('span', { class: 'hint', text: c === current ? 'This step.' : 'Click to go there.' })
    ], ev, cardEls.get(id));
  }
  function hoverEdge(e, ev, g) {
    var me = edgeEls.get(e.key);
    edgeEls.forEach(function (x, k) {
      x.classList.toggle('is-hot', k === e.key);
      x.classList.toggle('is-dim', k !== e.key);
    });
    if (g) g.classList.add('is-focused');
    [e.from, e.to].forEach(function (id) { var c = cardEls.get(id); if (c) c.classList.add('is-hot'); });
    var lines = [
      el('b', { text: e.from + ' → ' + e.to }),
      el('br'), 'By ' + (e.by || 'unknown') + (e.origin ? ' (' + e.origin + ')' : ''),
      el('br'), 'Created in step ' + (e.created + 1) + ': ' + stepTitle(e.created)
    ];
    if (e.redundant >= 0) lines.push(el('br'), 'Marked redundant in step ' + (e.redundant + 1));
    lines.push(el('span', { class: 'hint', text: e.created === current ? 'This step.' : 'Click to go there.' }));
    showTip(lines, ev, me ? me.querySelector('.line') : null);
  }
  function jumpToNode(id) {
    var rec = state && state.nodes.get(id);
    if (rec) go(rec.created, false);
  }
  // Highlight the card a table value names, from the tables pane.
  function refHover(id, on) {
    var c = cardEls.get(id);
    if (c && state && state.nodes.has(id)) c.classList.toggle('is-ref', on);
    mapHot(id, on);
  }

  // ---------------------------------------------------------------- map
  // The map is drawn to scale (map.view, in metres) in the style of the repository's ticket figures: stalls as
  // their parking window, aisles as bands under the graph, tokens as their real footprint with a chevron at the
  // front, and, for every node of the DAG that carries `move`, a curved arrow from its start to its goal.
  // Headings follow the layout: heading 0 faces +y, angles grow counter-clockwise, so 90 faces -x.
  var M = null;
  var tokEls = new Map();
  var SCALE = 22; // drawing units per metre

  function buildMap() {
    if (!mapDef || !mapNodes.size) {
      els.mapPane.hidden = true;
      return;
    }
    var v = isObj(mapDef.view) ? mapDef.view : {};
    var xs = [];
    var ys = [];
    mapNodes.forEach(function (n) { xs.push(n.x); ys.push(n.y); });
    var x0 = Array.isArray(v.x) && isFinite(v.x[0]) ? +v.x[0] : Math.min.apply(null, xs) - 4;
    var x1 = Array.isArray(v.x) && isFinite(v.x[1]) ? +v.x[1] : Math.max.apply(null, xs) + 4;
    var y0 = Array.isArray(v.y) && isFinite(v.y[0]) ? +v.y[0] : Math.min.apply(null, ys) - 3;
    var y1 = Array.isArray(v.y) && isFinite(v.y[1]) ? +v.y[1] : Math.max.apply(null, ys) + 3;
    var yUp = !!v.y_up;
    var unit = v.unit != null ? str(v.unit) : 'm';
    var tick = isFinite(v.tick) && v.tick > 0 ? +v.tick : 5;
    var s = SCALE;
    var padL = 46;
    var padT = 30;
    var padR = 16;
    var padB = 44;
    var pw = (x1 - x0) * s;
    var ph = (y1 - y0) * s;
    M = {
      s: s,
      yUp: yUp,
      W: padL + pw + padR,
      H: padT + ph + padB,
      plot: { x: padL, y: padT, w: pw, h: ph },
      X: function (x) { return padL + (x - x0) * s; },
      Y: function (y) { return padT + (yUp ? y1 - y : y - y0) * s; }
    };
    // the largest token width is the aisle band's width
    var aisle = 0;
    kinds.forEach(function (k) {
      var sz = kindDef(k).size;
      if (Array.isArray(sz) && isFinite(sz[1])) aisle = Math.max(aisle, +sz[1]);
    });
    M.aisle = (aisle || 2.2) * s;

    var svg = els.mapSvg;
    clear(svg);
    svg.setAttribute('viewBox', '0 0 ' + M.W.toFixed(0) + ' ' + M.H.toFixed(0));
    var P = M.plot;
    append(svg, sv('defs', {}, sv('clipPath', { id: 'map-clip' }, sv('rect', { x: P.x, y: P.y, width: P.w, height: P.h, rx: 10 }))));

    // plot area, grid, axes
    var gPlot = sv('g');
    gPlot.appendChild(sv('rect', { class: 'm-plot', x: P.x, y: P.y, width: P.w, height: P.h, rx: 10 }));
    var gGrid = sv('g', { 'clip-path': 'url(#map-clip)' });
    for (var gx = Math.ceil(x0); gx <= Math.floor(x1); gx++) {
      gGrid.appendChild(sv('line', { class: gx % tick === 0 ? 'm-grid major' : 'm-grid', x1: M.X(gx), y1: P.y, x2: M.X(gx), y2: P.y + P.h }));
      if (gx % tick === 0) {
        append(gPlot, [
          sv('line', { class: 'm-tick', x1: M.X(gx), y1: P.y + P.h, x2: M.X(gx), y2: P.y + P.h + 5 }),
          sv('text', { class: 'm-axis', x: M.X(gx), y: P.y + P.h + 17, 'text-anchor': 'middle', text: String(gx) })
        ]);
      }
    }
    for (var gy = Math.ceil(y0); gy <= Math.floor(y1); gy++) {
      gGrid.appendChild(sv('line', { class: gy % tick === 0 ? 'm-grid major' : 'm-grid', x1: P.x, y1: M.Y(gy), x2: P.x + P.w, y2: M.Y(gy) }));
      if (gy % tick === 0) {
        append(gPlot, [
          sv('line', { class: 'm-tick', x1: P.x - 5, y1: M.Y(gy), x2: P.x, y2: M.Y(gy) }),
          sv('text', { class: 'm-axis', x: P.x - 8, y: M.Y(gy) + 3.5, 'text-anchor': 'end', text: String(gy) })
        ]);
      }
    }
    append(gPlot, [
      sv('text', { class: 'm-axis-title', x: P.x + P.w, y: P.y + P.h + 35, 'text-anchor': 'end', text: 'x [' + unit + '] →' }),
      sv('text', { class: 'm-axis-title', x: P.x - 8, y: P.y - 12, 'text-anchor': 'start', text: 'y [' + unit + '] ' + (yUp ? '↑' : '↓') })
    ]);

    // the static garage: aisle bands, stalls and bays, graph edges, node dots, labels
    var gScene = sv('g', { 'clip-path': 'url(#map-clip)' });
    var gAisle = sv('g');
    var gFoot = sv('g');
    var gEdge = sv('g');
    var gDot = sv('g');
    var gLab = sv('g');
    list(mapDef.edges).forEach(function (e) {
      if (!Array.isArray(e)) return;
      var A = mapNodes.get(String(e[0]));
      var B = mapNodes.get(String(e[1]));
      if (!A || !B) return;
      var a = pos(A.id);
      var b = pos(B.id);
      // an edge between two nodes that are not stalls runs along an aisle
      if ((!A.size || A.door) && (!B.size || B.door)) {
        gAisle.appendChild(sv('line', { class: 'm-aisle', x1: a.x, y1: a.y, x2: b.x, y2: b.y, 'stroke-width': M.aisle.toFixed(1) }));
      }
      gEdge.appendChild(sv('line', { class: 'm-edge', x1: a.x, y1: a.y, x2: b.x, y2: b.y }));
    });
    mapNodes.forEach(function (n) {
      var p = pos(n.id);
      var tcls = 'mt-' + n.type.toLowerCase();
      if (n.size) {
        var bx = box(n.id, n.size, n.heading, 0);
        var g = sv('g', { class: 'm-foot ' + tcls + (n.door ? ' m-door-node' : '') });
        g.appendChild(rotRect(p, n.size, n.heading, n.door ? 5 : 3));
        if (n.door) {
          appendDoor(g, n, bx);
          g.appendChild(chevron(p, n.size, n.heading, 'm-chev'));
          gLab.appendChild(sv('text', { class: 'm-label m-label-door ' + tcls, x: bx.x1 + 6, y: bx.cy + 4, text: n.label }));
        } else {
          gLab.appendChild(sv('text', { class: 'm-label ' + tcls, x: bx.x0 + 3, y: bx.y1 - 4, text: n.label }));
        }
        g.appendChild(sv('title', { text: n.label + (n.type ? ' (' + n.type + ')' : '') }));
        gFoot.appendChild(g);
        gDot.appendChild(sv('circle', { class: 'm-cdot ' + tcls, cx: p.x, cy: p.y, r: 2.6 }));
      } else {
        append(gDot, sv('circle', { class: 'm-dot ' + tcls, cx: p.x, cy: p.y, r: 4.5 }, sv('title', { text: n.label + (n.type ? ' (' + n.type + ')' : '') })));
        if (n.showLabel) gLab.appendChild(sv('text', { class: 'm-label m-label-dot ' + tcls, x: p.x - 7, y: p.y - 8, 'text-anchor': 'end', text: n.label }));
      }
    });
    append(gScene, [gAisle, gFoot, gEdge, gDot]);

    // dynamic layers, bottom to top
    M.gVac = sv('g');
    M.gPath = sv('g');
    M.gTokA = sv('g'); // tokens that are carried
    M.gTokB = sv('g'); // carriers, drawn over what they stand under
    M.gMove = sv('g');
    M.gMark = sv('g');
    M.gHot = sv('g');
    // the path runs over the tokens, as routes do in the ticket figures; the move arrows run over both
    append(gScene, [M.gVac, M.gTokA, M.gTokB, gLab, M.gPath, M.gMove, M.gMark, M.gHot]);
    append(svg, [gPlot, gGrid, gScene]);
    renderMapLegend();
    els.mapCaption.textContent = mapDef.caption ? str(mapDef.caption) : '';
    els.mapCaption.hidden = !mapDef.caption;
  }

  function pos(id) {
    var n = mapNodes.get(id);
    return { x: M.X(n.x), y: M.Y(n.y) };
  }
  // Screen angle (degrees) of the front of a footprint at `heading`.
  function angleOf(heading) {
    var r = (heading * Math.PI) / 180;
    var dx = -Math.sin(r);
    var dy = Math.cos(r);
    return (Math.atan2(M.yUp ? -dy : dy, dx) * 180) / Math.PI;
  }
  // The screen box of a footprint (size [along, across] in metres) at a node, grown by `grow` units.
  function box(id, size, heading, grow) {
    var p = pos(id);
    var a = (angleOf(heading) * Math.PI) / 180;
    var L = size[0] * M.s;
    var Wd = size[1] * M.s;
    var hw = (Math.abs(Math.cos(a)) * L + Math.abs(Math.sin(a)) * Wd) / 2 + (grow || 0);
    var hh = (Math.abs(Math.sin(a)) * L + Math.abs(Math.cos(a)) * Wd) / 2 + (grow || 0);
    return { x0: p.x - hw, x1: p.x + hw, y0: p.y - hh, y1: p.y + hh, cx: p.x, cy: p.y, w: 2 * hw, h: 2 * hh };
  }
  function rotRect(p, size, heading, rx, cls) {
    var L = size[0] * M.s;
    var Wd = size[1] * M.s;
    return sv('rect', {
      class: cls || null,
      x: (-L / 2).toFixed(1),
      y: (-Wd / 2).toFixed(1),
      width: L.toFixed(1),
      height: Wd.toFixed(1),
      rx: rx,
      transform: 'translate(' + p.x.toFixed(1) + ' ' + p.y.toFixed(1) + ') rotate(' + angleOf(heading).toFixed(1) + ')'
    });
  }
  // The chevron at the front of a footprint, as the ticket figures draw it.
  function chevron(p, size, heading, cls) {
    var L = size[0] * M.s;
    var Wd = size[1] * M.s;
    var x = L / 2 - 0.13 * L;
    var d = 'M' + x.toFixed(1) + ' ' + (-0.28 * Wd).toFixed(1) + 'L' + (x + 0.08 * L).toFixed(1) + ' 0L' + x.toFixed(1) + ' ' + (0.28 * Wd).toFixed(1);
    return sv('path', { class: cls, d: d, transform: p ? 'translate(' + p.x.toFixed(1) + ' ' + p.y.toFixed(1) + ') rotate(' + angleOf(heading).toFixed(1) + ')' : null });
  }
  // A door node (a bay) shows its door on the side that faces its neighbour in the graph.
  function appendDoor(g, n, bx) {
    var nb = mapAdj.get(n.id);
    if (!nb || !nb.size) return;
    var o = pos(Array.from(nb)[0]);
    var dx = o.x - bx.cx;
    var dy = o.y - bx.cy;
    var x1;
    var y1;
    var x2;
    var y2;
    if (Math.abs(dx) >= Math.abs(dy)) {
      x1 = x2 = dx > 0 ? bx.x1 : bx.x0;
      y1 = bx.y0 + 4;
      y2 = bx.y1 - 4;
    } else {
      y1 = y2 = dy > 0 ? bx.y1 : bx.y0;
      x1 = bx.x0 + 4;
      x2 = bx.x1 - 4;
    }
    g.appendChild(sv('line', { class: 'm-door', x1: x1, y1: y1, x2: x2, y2: y2 }));
  }
  function pill(x, y, text, cls, anchor) {
    var w = 6.3 * text.length + 9;
    var x0 = anchor === 'end' ? x - w : anchor === 'start' ? x : x - w / 2;
    return sv('g', { class: 'm-pill ' + (cls || '') }, [
      sv('rect', { x: x0.toFixed(1), y: (y - 7.5).toFixed(1), width: w.toFixed(1), height: 15, rx: 7.5 }),
      sv('text', { x: (x0 + w / 2).toFixed(1), y: (y + 3.4).toFixed(1), 'text-anchor': 'middle', text: text })
    ]);
  }
  function kindSize(k) {
    var sz = kindDef(k).size;
    return Array.isArray(sz) && isFinite(sz[0]) && isFinite(sz[1]) ? [+sz[0], +sz[1]] : [3, 1.5];
  }
  function roleOf(k) {
    var r = kindDef(k).role;
    return r != null ? str(r).replace(/[^\w-]/g, '') : 'k' + (kinds.indexOf(k) % 4);
  }

  // Shortest walk through the graph (Euclidean edge lengths), for a path whose two steps are not neighbours.
  function walk(a, b) {
    var dist = new Map([[a, 0]]);
    var prev = new Map();
    var open = [a];
    while (open.length) {
      open.sort(function (p, q) { return dist.get(p) - dist.get(q); });
      var u = open.shift();
      if (u === b) break;
      (mapAdj.get(u) || new Set()).forEach(function (w) {
        var A = mapNodes.get(u);
        var B = mapNodes.get(w);
        var d = dist.get(u) + Math.hypot(A.x - B.x, A.y - B.y);
        if (!dist.has(w) || d < dist.get(w)) {
          if (!dist.has(w)) open.push(w);
          dist.set(w, d);
          prev.set(w, u);
        }
      });
    }
    if (!dist.has(b)) return null;
    var out = [b];
    while (out[0] !== a) out.unshift(prev.get(out[0]));
    return out;
  }

  // Reachability in the DAG of this step, for the order badges.
  function reaches(st, a, b) {
    var adj = new Map();
    st.edges.forEach(function (e) { getOr(adj, e.from, function () { return []; }).push(e.to); });
    var seen = new Set();
    var stack = [a];
    while (stack.length) {
      var x = stack.pop();
      var next = adj.get(x) || [];
      for (var i = 0; i < next.length; i++) {
        if (next[i] === b) return true;
        if (!seen.has(next[i])) {
          seen.add(next[i]);
          stack.push(next[i]);
        }
      }
    }
    return false;
  }
  // A move of an `ordered` kind gets a number only when the DAG orders it against every other move of its kind.
  function orderRanks(st) {
    var ranks = new Map();
    var byKind = new Map();
    st.nodes.forEach(function (rec, id) {
      var mv = moveOf.get(id);
      if (mv && kindDef(mv.kind).ordered) getOr(byKind, mv.kind, function () { return []; }).push(id);
    });
    byKind.forEach(function (ids) {
      if (ids.length < 2) return;
      ids.forEach(function (id) {
        var before = 0;
        var known = ids.every(function (o) {
          if (o === id) return true;
          if (reaches(st, o, id)) {
            before++;
            return true;
          }
          return reaches(st, id, o);
        });
        if (known) ranks.set(id, before + 1);
      });
    });
    return ranks;
  }

  function fieldNow(rec, name) {
    var v = null;
    rec.fields.forEach(function (f) { if (f[0] === name) v = f[1]; });
    return v;
  }
  function fieldAtStart(id, name) {
    var v = null;
    list(nodeDefs[id].fields).forEach(function (f) { if (Array.isArray(f) && str(f[0]) === name) v = str(f[1]); });
    return v;
  }

  // A smooth arrow from a move's start to its goal: a quadratic curve bowed to the left of the travel
  // direction (so two moves in opposite directions between the same stalls lie apart, and a move along a
  // path stays off it), cut where it leaves the start footprint and where it enters the goal footprint, so
  // the tokens at its ends stay visible.
  function movePoints(mv) {
    var A = pos(mv.from);
    var B = pos(mv.to);
    var dx = B.x - A.x;
    var dy = B.y - A.y;
    var d = Math.hypot(dx, dy) || 1;
    var bow = Math.min(Math.max(0.26 * d, 2.4 * M.s), 5 * M.s);
    // left of travel, unless the curve would leave the plot that way
    var P = M.plot;
    var side = 1;
    var apexY = (A.y + B.y) / 2 - (dx / d) * bow / 2;
    var apexX = (A.x + B.x) / 2 + (dy / d) * bow / 2;
    if (apexY < P.y + 12 || apexY > P.y + P.h - 12 || apexX < P.x + 12 || apexX > P.x + P.w - 12) side = -1;
    var cx = (A.x + B.x) / 2 + side * (dy / d) * bow;
    var cy = (A.y + B.y) / 2 - side * (dx / d) * bow;
    var size = kindSize(mv.kind);
    var fromH = mapNodes.get(mv.from).heading;
    var pts = [];
    for (var i = 0; i <= 80; i++) {
      var t = i / 80;
      var u = 1 - t;
      pts.push({ x: u * u * A.x + 2 * u * t * cx + t * t * B.x, y: u * u * A.y + 2 * u * t * cy + t * t * B.y });
    }
    var inside = function (p, c, h) {
      var a = (-angleOf(h) * Math.PI) / 180;
      var lx = (p.x - c.x) * Math.cos(a) - (p.y - c.y) * Math.sin(a);
      var ly = (p.x - c.x) * Math.sin(a) + (p.y - c.y) * Math.cos(a);
      return Math.abs(lx) <= (size[0] * M.s) / 2 + 3 && Math.abs(ly) <= (size[1] * M.s) / 2 + 3;
    };
    var i0 = 0;
    while (i0 < pts.length - 1 && inside(pts[i0], A, fromH)) i0++;
    var i1 = pts.length - 1;
    while (i1 > i0 && inside(pts[i1], B, mv.heading)) i1--;
    var cut = pts.slice(i0, i1 + 1);
    return cut.length >= 6 ? cut : pts;
  }
  function polyD(pts) {
    return pts.map(function (p, i) { return (i ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.y.toFixed(1); }).join('');
  }
  function headAt(pts, size, cls) {
    var tip = pts[pts.length - 1];
    var from = pts[Math.max(0, pts.length - 5)];
    var L = Math.hypot(tip.x - from.x, tip.y - from.y) || 1;
    var ux = (tip.x - from.x) / L;
    var uy = (tip.y - from.y) / L;
    var b = size * 0.48;
    var p1 = (tip.x - ux * size - uy * b).toFixed(1) + ' ' + (tip.y - uy * size + ux * b).toFixed(1);
    var p2 = (tip.x - ux * size + uy * b).toFixed(1) + ' ' + (tip.y - uy * size - ux * b).toFixed(1);
    return sv('path', { class: cls, d: 'M' + p1 + 'L' + tip.x.toFixed(1) + ' ' + tip.y.toFixed(1) + 'L' + p2 + 'Z' });
  }

  // The markers of a move: a ring at its start, and its goal as a dashed footprint with the front chevron.
  function moveMarkers(layer, mv, cls) {
    var size = kindSize(mv.kind);
    var A = pos(mv.from);
    var role = roleOf(mv.kind);
    // the ring hugs the footprint at the start, turned with it
    append(layer, [
      sv('ellipse', {
        class: 'mk-start ' + cls,
        rx: ((size[0] * M.s) / 2 * 1.12 + 4).toFixed(1),
        ry: ((size[1] * M.s) / 2 * 1.12 + 4).toFixed(1),
        transform: 'translate(' + A.x.toFixed(1) + ' ' + A.y.toFixed(1) + ') rotate(' + angleOf(mapNodes.get(mv.from).heading).toFixed(1) + ')'
      }),
      sv('g', { class: 'mk-goal role-' + role + ' ' + cls }, [rotRect(pos(mv.to), size, mv.heading, 4), chevron(pos(mv.to), size, mv.heading, 'mk-chev')])
    ]);
  }

  var moveEls = new Map();
  function renderMoves(st) {
    var cur = st.cur;
    clear(M.gMove);
    moveEls.clear();
    var ranks = orderRanks(st);
    var stress = new Set();
    cur.newNodes.forEach(function (id) { stress.add(id); });
    cur.focus.forEach(function (id) { stress.add(id); });
    cur.changed.forEach(function (m, id) { stress.add(id); });
    var items = [];
    st.nodes.forEach(function (rec, id) {
      var mv = moveOf.get(id);
      if (mv) items.push({ id: id, rec: rec, mv: mv });
    });
    // the stressed ones last, so they are drawn on top
    items.sort(function (a, b) { return (stress.has(a.id) ? 1 : 0) - (stress.has(b.id) ? 1 : 0) || a.rec.created - b.rec.created; });
    // places already taken by token footprints and by the pills placed so far
    var taken = [];
    st.tok.forEach(function (t) {
      var n = mapNodes.get(t.at);
      if (n) taken.push(box(t.at, kindSize(t.kind), n.heading, 2));
    });
    var placed = [];
    function spot(pts, lo, hi, w, h) {
      var best = null;
      for (var f = lo; f <= hi + 1e-9; f += 0.04) {
        var p = pts[Math.min(pts.length - 1, Math.round(f * (pts.length - 1)))];
        var b = { x0: p.x - w / 2, x1: p.x + w / 2, y0: p.y - h / 2, y1: p.y + h / 2 };
        var hit = function (o) { return b.x0 < o.x1 && o.x0 < b.x1 && b.y0 < o.y1 && o.y0 < b.y1; };
        var score = taken.filter(hit).length * 10 + placed.filter(hit).length * 100 + Math.abs(f - (lo + hi) / 2);
        if (!best || score < best.score) best = { p: p, b: b, score: score };
      }
      placed.push(best.b);
      return best.p;
    }
    items.forEach(function (it) {
      var mv = it.mv;
      var role = roleOf(mv.kind);
      var carried = mv.carrier != null && fieldNow(it.rec, mv.carrier) !== fieldAtStart(it.id, mv.carrier);
      var pts = movePoints(mv);
      var d = polyD(pts);
      var g = sv('g', { class: 'mv role-' + role + (carried ? ' carried' : '') + (stress.has(it.id) ? ' em' : ' old'), 'data-id': it.id });
      var mid = spot(pts, 0.3, 0.7, 6.3 * it.id.length + 9, 15);
      append(g, [
        sv('path', { class: 'mv-halo', d: d }),
        sv('path', { class: 'mv-line', d: d }),
        headAt(pts, 11, 'mv-head'),
        pill(mid.x, mid.y, it.id, 'mv-pill')
      ]);
      if (ranks.has(it.id)) {
        var q = spot(pts, 0.1, 0.28, 16, 16);
        append(g, sv('g', { class: 'mv-badge' }, [
          sv('circle', { cx: q.x.toFixed(1), cy: q.y.toFixed(1), r: 8 }),
          sv('text', { x: q.x.toFixed(1), y: (q.y + 3.6).toFixed(1), 'text-anchor': 'middle', text: String(ranks.get(it.id)) })
        ]));
      }
      var what = it.id + ': ' + tokLabel(mv.kind, mv.id) + ' from ' + mapNodes.get(mv.from).label + ' to ' + mapNodes.get(mv.to).label +
        (carried ? ', ' + mv.carrier + ' ' + fieldNow(it.rec, mv.carrier) : '') + '. Created in step ' + (it.rec.created + 1) + '.';
      var hit = sv('path', { class: 'mv-hit', d: d, tabindex: 0, role: 'button', 'aria-label': what + ' Press Enter to go there.' }, sv('title', { text: what }));
      hit.addEventListener('mouseenter', function () { linkHover(it.id, true); });
      hit.addEventListener('mouseleave', function () { linkHover(it.id, false); });
      hit.addEventListener('focus', function () { linkHover(it.id, true); });
      hit.addEventListener('blur', function () { linkHover(it.id, false); });
      hit.addEventListener('click', function () { jumpToNode(it.id); });
      hit.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          jumpToNode(it.id);
        }
      });
      g.appendChild(hit);
      M.gMove.appendChild(g);
      moveEls.set(it.id, g);
    });
    // at the step that creates a move: where it starts and where it ends
    clear(M.gMark);
    cur.newNodes.forEach(function (id) {
      var mv = moveOf.get(id);
      if (mv) moveMarkers(M.gMark, mv, 'is-new');
    });
  }

  // Hovering a move on the map highlights its card; hovering a card highlights its move (see hoverNode).
  function linkHover(id, on) {
    mapHot(id, on);
    var c = cardEls.get(id);
    if (c && state && state.nodes.has(id)) c.classList.toggle('is-ref', on);
  }
  function mapHot(id, on) {
    if (!M) return;
    clear(M.gHot);
    moveEls.forEach(function (g, k) {
      g.classList.toggle('hot', !!on && k === id);
      g.classList.toggle('dim', !!on && moveEls.has(id) && k !== id);
    });
    var mv = on ? moveOf.get(id) : null;
    if (mv && moveEls.has(id)) moveMarkers(M.gHot, mv, 'is-hot');
  }

  function renderTokens(st, animate) {
    var cur = st.cur;
    var live = new Set();
    var at = new Map(); // node -> kinds standing there
    st.tok.forEach(function (t) { getOr(at, t.at, function () { return new Set(); }).add(t.kind); });
    st.tok.forEach(function (t, key) {
      var n = mapNodes.get(t.at);
      if (!n) return;
      live.add(key);
      var kd = kindDef(t.kind);
      var size = kindSize(t.kind);
      var role = roleOf(t.kind);
      var p = pos(t.at);
      var ang = angleOf(n.heading);
      var g = tokEls.get(key);
      var fresh = !g;
      if (fresh) {
        var L = size[0] * M.s;
        var Wd = size[1] * M.s;
        var rot = sv('g', { class: 'tok-rot' }, [
          sv('rect', { class: 'tok-body', x: -L / 2, y: -Wd / 2, width: L, height: Wd, rx: kd.carrier ? Wd * 0.22 : 4 }),
          chevron(null, size, 0, 'tok-chev')
        ]);
        g = sv('g', { class: 'tok', 'data-key': key }, [rot, sv('g', { class: 'tok-pill' }), sv('title')]);
        (kd.carrier ? M.gTokB : M.gTokA).appendChild(g);
        tokEls.set(key, g);
        g._ang = ang;
      }
      // turn the short way round
      while (ang - g._ang > 180) ang -= 360;
      while (g._ang - ang > 180) ang += 360;
      g._ang = ang;
      var under = !!kd.carrier && !t.raised && Array.from(at.get(t.at)).some(function (k) { return k !== t.kind && !kindDef(k).carrier; });
      g.setAttribute('class', 'tok role-' + role + (kd.carrier ? ' carrier' : '') + (under ? ' under' : '') + (t.raised ? ' raised' : '') +
        (cur.moved.has(key) ? ' moved' : '') + (list(kd.emphasis).map(str).indexOf(t.id) >= 0 ? ' bold' : ''));
      // the id pill stays upright: top right of a carried token, in the middle of a carrier
      var bx = box(t.at, size, n.heading, 0);
      var pl = g.querySelector('.tok-pill');
      clear(pl);
      var label = tokLabel(t.kind, t.id) + (t.raised ? ' ▲' : '');
      if (kd.carrier) pl.appendChild(pill(0, -1, label, 'role-' + role, 'middle'));
      // a carried token's pill sits on its top edge, clear of a carrier under it; beside it when it stands upright
      else if (bx.h > bx.w) pl.appendChild(pill(bx.w / 2 + 3, -bx.h / 2 + 10, label, 'role-' + role, 'start'));
      else pl.appendChild(pill(bx.w / 2 - 2, -bx.h / 2 + 1, label, 'role-' + role, 'end'));
      var rotEl = g.querySelector('.tok-rot');
      if (fresh || !animate || !motionOK()) {
        g.style.transition = 'none';
        rotEl.style.transition = 'none';
      }
      g.style.transform = 'translate(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px)';
      rotEl.style.transform = 'rotate(' + ang.toFixed(1) + 'deg)';
      if (g.style.transition) {
        g.getBoundingClientRect();
        g.style.transition = '';
        rotEl.style.transition = '';
      }
      g.querySelector('title').textContent = kindLabel(t.kind) + ' ' + t.id + ' at ' + n.label + (t.raised ? ', lift raised' : '') + (under ? ', under a load' : '');
      g.classList.remove('gone');
    });
    tokEls.forEach(function (g, key) { if (!live.has(key)) g.classList.add('gone'); });

    // vacated: where a token of a `vacated` kind stood when the stage began, now that none stands there
    clear(M.gVac);
    st.home.forEach(function (home, key) {
      var t = st.tok.get(key);
      if (!t || t.at === home || !kindDef(t.kind).vacated) return;
      var taken = false;
      st.tok.forEach(function (o) { if (o.kind === t.kind && o.at === home) taken = true; });
      if (taken || !mapNodes.has(home)) return;
      M.gVac.appendChild(rotRect(pos(home), kindSize(t.kind), mapNodes.get(home).heading, 4, 'vac role-' + roleOf(t.kind)));
    });
  }
  function kindLabel(k) {
    return kindDef(k).name != null ? str(kindDef(k).name) : k;
  }

  // The sticky path, along the graph through node centres. Where two of its steps are not neighbours, the
  // shortest walk between them is drawn dotted: the data does not say which way it goes.
  function renderPath(st) {
    var cur = st.cur;
    clear(M.gPath);
    if (!st.path || !st.path.length) return;
    var segs = [];
    for (var i = 1; i < st.path.length; i++) {
      var a = st.path[i - 1];
      var b = st.path[i];
      if (a === b) continue;
      if (mapAdj.has(a) && mapAdj.get(a).has(b)) segs.push({ ids: [a, b], rec: true });
      else segs.push({ ids: walk(a, b) || [a, b], rec: false });
    }
    var all = [];
    segs.forEach(function (sg, k) { sg.ids.forEach(function (id, j) { if (!(k && !j)) all.push(pos(id)); }); });
    if (!all.length) all.push(pos(st.path[0]));
    var g = sv('g', { class: 'm-path' + (cur.pathChanged ? ' is-new' : '') });
    g.appendChild(sv('path', { class: 'm-path-band', d: polyD(all) }));
    segs.forEach(function (sg) {
      g.appendChild(sv('path', { class: 'm-path-line' + (sg.rec ? '' : ' unrec'), d: polyD(sg.ids.map(pos)) }));
    });
    g.appendChild(sv('circle', { class: 'm-path-start', cx: all[0].x, cy: all[0].y, r: 4.5 }));
    if (all.length > 1) g.appendChild(headAt(all, 12, 'm-path-head'));
    M.gPath.appendChild(g);
  }

  function renderMap(st, animate) {
    if (!M) return;
    var cur = st.cur;
    els.mapSvg.classList.toggle('still', !animate || !motionOK());
    renderPath(st);
    renderTokens(st, animate);
    renderMoves(st);

    // this step's marks: a ring and a numbered badge, the labels listed under the map
    clear(els.mapMarks);
    var seen = new Map();
    cur.marks.forEach(function (mk, i) {
      var n = mapNodes.get(mk.node);
      var k = seen.get(mk.node) || 0;
      seen.set(mk.node, k + 1);
      var bx = n.size ? box(n.id, n.size, n.heading, 3) : { x0: pos(n.id).x - 9, x1: pos(n.id).x + 9, y0: pos(n.id).y - 9, y1: pos(n.id).y + 9 };
      if (!k) M.gMark.appendChild(sv('rect', { class: 'm-ring', x: bx.x0, y: bx.y0, width: bx.x1 - bx.x0, height: bx.y1 - bx.y0, rx: 6 }));
      var cx = bx.x1 - 2 - k * 18;
      append(M.gMark, sv('g', { class: 'm-badge' }, [
        sv('circle', { cx: cx, cy: bx.y0, r: 8 }),
        sv('text', { x: cx, y: bx.y0 + 3.5, 'text-anchor': 'middle', text: String(i + 1) })
      ]));
      els.mapMarks.appendChild(el('li', {}, [el('code', { text: n.label }), ' ' + mk.label]));
    });

    var bits = [];
    if (cur.reset) bits.push('Back to the initial state.');
    if (cur.moved.size) {
      bits.push('Moved in this step: ' + Array.from(cur.moved).map(function (k) {
        var t = st.tok.get(k);
        return t ? tokLabel(t.kind, t.id) : k;
      }).join(', ') + '.');
    }
    els.mapNote.textContent = bits.join(' ');
  }

  // The legend: map.legend is a list of [style, text]; the style names what to draw (see the README).
  function renderMapLegend() {
    clear(els.mapLegend);
    list(mapDef.legend).forEach(function (row) {
      if (!Array.isArray(row)) return;
      var style = str(row[0]).split(':');
      var sw = sv('svg', { width: 40, height: 20, viewBox: '0 0 40 20', 'aria-hidden': 'true', class: 'map-svg m-swatch' });
      var k = style[1] != null ? kindOf(style[1]) : null;
      switch (style[0]) {
        case 'type':
          var sized = false;
          mapNodes.forEach(function (n) { if (n.type === style[1] && n.size) sized = true; });
          var tc = 'mt-' + str(style[1]).toLowerCase();
          if (sized) sw.appendChild(sv('g', { class: 'm-foot ' + tc }, sv('rect', { x: 3, y: 4, width: 34, height: 12, rx: 3 })));
          else sw.appendChild(sv('circle', { class: 'm-dot ' + tc, cx: 20, cy: 10, r: 4.5 }));
          break;
        case 'kind':
        case 'raised':
          sw.appendChild(sv('g', { class: 'tok role-' + roleOf(k) + (kindDef(k).carrier ? ' carrier' : '') + (style[0] === 'raised' ? ' raised' : '') }, [
            sv('rect', { class: 'tok-body', x: 4, y: 4, width: 32, height: 12, rx: kindDef(k).carrier ? 3 : 2 }),
            sv('path', { class: 'tok-chev', d: 'M10 6.5L7 10L10 13.5' })
          ]));
          break;
        case 'vacated':
          sw.appendChild(sv('rect', { class: 'vac role-' + roleOf(k), x: 4, y: 4, width: 32, height: 12, rx: 2 }));
          break;
        case 'path':
          append(sw, sv('g', { class: 'm-path' }, [sv('path', { class: 'm-path-band', d: 'M4 10H34' }), sv('path', { class: 'm-path-line', d: 'M4 10H22' }), sv('path', { class: 'm-path-line unrec', d: 'M22 10H30' }), sv('path', { class: 'm-path-head', d: 'M29 5L38 10L29 15Z' })]));
          break;
        case 'move':
          append(sw, sv('g', { class: 'mv em role-' + roleOf(k) + (style[2] === 'carried' ? ' carried' : '') }, [
            sv('path', { class: 'mv-line', d: 'M3 14Q18 2 30 10' }),
            sv('path', { class: 'mv-head', d: 'M27 5L37 12L26 14Z' })
          ]));
          break;
        case 'start':
          sw.appendChild(sv('ellipse', { class: 'mk-start is-new', cx: 20, cy: 10, rx: 17, ry: 8 }));
          break;
        case 'goal':
          sw.appendChild(sv('rect', { class: 'mk-goal-swatch', x: 4, y: 4, width: 32, height: 12, rx: 2 }));
          break;
        default:
          return;
      }
      append(els.mapLegend, el('span', { class: 'legend-item' }, [sw, el('span', { class: 'desc', text: str(row[1]) })]));
    });
  }

  // ---------------------------------------------------------------- tables
  function valueCell(v) {
    if (Object.prototype.hasOwnProperty.call(nodeDefs, v)) {
      return el('span', {
        class: 'noderef',
        tabindex: 0,
        title: 'Node ' + v,
        onmouseenter: function () { refHover(v, true); },
        onmouseleave: function () { refHover(v, false); },
        onfocus: function () { refHover(v, true); },
        onblur: function () { refHover(v, false); },
        text: v
      });
    }
    return document.createTextNode(v);
  }
  function renderTables(st) {
    if (!tableDefs.length) {
      els.tablesPane.hidden = true;
      return;
    }
    var cur = st.cur;
    clear(els.tables);
    var scopes = [];
    tableDefs.forEach(function (t) { if (scopes.indexOf(str(t.scope)) < 0) scopes.push(str(t.scope)); });
    scopes.forEach(function (sc) {
      var grp = el('section', { class: 'scope-group' }, sc ? el('h3', { text: sc }) : null);
      tableDefs.forEach(function (t) {
        if (str(t.scope) !== sc) return;
        var id = String(t.id);
        var tbl = st.tables.get(id);
        var set = cur.tset.get(id) || new Set();
        var removed = cur.tremoved.get(id) || new Map();
        var cleared = cur.tcleared.get(id);
        var head = el('h4', {}, [id, cleared ? el('span', { class: 'cleared', text: 'cleared in this step' }) : null]);
        var box = el('div', { class: 'tbl' }, [head, t.note ? el('p', { class: 'note', text: str(t.note) }) : null]);
        var rows = [];
        tbl.forEach(function (v, k) { rows.push({ k: k, v: v, cls: set.has(k) ? 'set' : '' }); });
        removed.forEach(function (v, k) { if (!tbl.has(k)) rows.push({ k: k, v: v, cls: 'gone' }); });
        if (cleared) cleared.forEach(function (v, k) { if (!tbl.has(k) && !removed.has(k)) rows.push({ k: k, v: v, cls: 'gone' }); });
        rows.sort(function (a, b) { return natCmp(a.k, b.k); });
        if (!rows.length) {
          box.appendChild(el('p', { class: 'empty', text: 'empty' }));
        } else {
          var table = el('table');
          var tb = el('tbody');
          rows.forEach(function (r) {
            var tag = r.cls === 'set' ? 'written' : r.cls === 'gone' ? 'removed' : null;
            tb.appendChild(el('tr', { class: r.cls || null }, [
              el('td', {}, [r.k]),
              el('td', {}, [valueCell(r.v), tag ? el('span', { class: 'rowtag', text: tag }) : null])
            ]));
          });
          table.appendChild(tb);
          box.appendChild(table);
          if (cleared && !tbl.size) box.appendChild(el('p', { class: 'empty', text: 'empty now' }));
        }
        grp.appendChild(box);
      });
      els.tables.appendChild(grp);
    });
  }

  // ---------------------------------------------------------------- navigation
  function go(n, animate) {
    if (!N) return;
    n = Math.max(0, Math.min(N - 1, n | 0));
    var step = n - current;
    current = n;
    state = replay(n);
    // animate only a single step forwards; jumps and steps back redraw at once
    var anim = !!animate && step === 1;
    renderControls();
    renderStep();
    renderCards(state);
    els.dag.classList.toggle('anim', anim && motionOK());
    renderEdges(state, anim);
    renderSummary(state);
    revealNew(state);
    renderMap(state, animate && Math.abs(step) === 1);
    renderTables(state);
    unhover();
    var h = '#step-' + (n + 1);
    if (location.hash !== h) {
      try {
        history.replaceState(null, '', h);
      } catch (e) {
        location.hash = h;
      }
    }
  }

  function stepFromHash() {
    var m = /^#step-(\d+)$/.exec(location.hash || '');
    return m ? +m[1] - 1 : 0;
  }

  function wire() {
    els.prev.addEventListener('click', function () { setPlaying(false); go(current - 1, true); });
    els.next.addEventListener('click', function () { setPlaying(false); go(current + 1, true); });
    els.play.addEventListener('click', function () { setPlaying(!playTimer); });
    els.slider.addEventListener('input', function () { setPlaying(false); go(+els.slider.value - 1, true); });
    window.addEventListener('hashchange', function () {
      var n = stepFromHash();
      if (n !== current) go(n, false);
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
      var t = ev.target;
      var tag = t && t.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
      var to = null;
      if (ev.key === 'ArrowRight') to = current + 1;
      else if (ev.key === 'ArrowLeft') to = current - 1;
      else if (ev.key === 'Home') to = 0;
      else if (ev.key === 'End') to = N - 1;
      if (to == null) return;
      ev.preventDefault();
      setPlaying(false);
      go(to, Math.abs(to - current) === 1);
    });
    els.theme.addEventListener('click', function () {
      var dark = getComputedStyle(root).colorScheme.indexOf('dark') === 0;
      var next = dark ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try {
        localStorage.setItem('exercise-theme', next);
      } catch (e) {}
    });
    // Arrows depend on the measured card positions: redraw them when the DAG changes size.
    if (window.ResizeObserver) {
      var last = '';
      new ResizeObserver(function () {
        var sig = els.dag.offsetWidth + 'x' + els.dag.offsetHeight;
        if (sig === last || !state) return;
        last = sig;
        renderEdges(state, false);
      }).observe(els.dag);
    } else {
      window.addEventListener('resize', function () { if (state) renderEdges(state, false); });
    }
  }

  // ---------------------------------------------------------------- start
  renderHeader();
  renderChips();
  renderDagLegend();
  buildGrid();
  buildMap();
  wire();
  renderBanner();
  if (N) go(stepFromHash(), false);
  else els.counter.textContent = 'No steps';
})();
