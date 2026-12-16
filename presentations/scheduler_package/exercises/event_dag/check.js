// Replay check for the event DAG exercise: node check.js [path to a steps file]
//
// Replays steps.js (next to this file, unless another file is given) the way the page does and checks that
// it is consistent: every node, arrow, field, table and map id it uses exists when it is used, no arrow is
// added twice, the map is drawn to scale (no off-map boxes, every node inside map.view, sizes for footprints
// and token kinds, known legend styles), every node's `move` starts where its token stands when the node is
// created and some later step puts the token at its goal, the step text stays within 90 words, the arrows the steps remove are exactly the transitive
// reduction of the arrows they add, and the DAG and first_event_by_tray at the three steps with a `check`
// equal the recorded ones. It reads nothing outside this folder. Exit code 0 when everything passes, 1
// otherwise. Step numbers in the output are the page's (#step-N, counting from 1).
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const file = path.resolve(process.argv[2] || path.join(__dirname, "steps.js"));
console.log(`replaying ${path.relative(process.cwd(), file) || file}`);
const src = fs.readFileSync(file, "utf8");
const sandbox = { window: {} };
vm.runInNewContext(src, sandbox);
const EX = sandbox.window.EXERCISE;
JSON.parse(JSON.stringify(EX)); // JSON-compatible

const nodeIds = new Set(Object.keys(EX.nodes));
const tableIds = new Set(EX.tables.map(t => t.id));
const stageIds = new Set(EX.stages.map(s => s.id));
const mapIds = new Set(EX.map.nodes.map(n => n.id));
const origins = new Set(["tray", "agv-chain", "agv-route"]);
const fail = [];
const ok = (cond, msg) => { if (!cond) fail.push(msg); };

// grid: unique positions
const grids = new Set();
for (const [id, n] of Object.entries(EX.nodes)) {
  const g = n.grid.join(",");
  ok(!grids.has(g), `grid clash ${id}`); grids.add(g);
  for (const m of n.to_string.matchAll(/\{([^}]+)\}/g))
    ok(n.fields.some(f => f[0] === m[1]), `${id} to_string uses unknown field ${m[1]}`);
}
for (const e of EX.map.edges) ok(mapIds.has(e[0]) && mapIds.has(e[1]), `map edge ${e}`);
// the map is drawn to scale: no off-map boxes, every node has x and y, footprints and kinds have sizes
ok(!("offmap" in EX.map), "map.offmap is left over: every node belongs in map.nodes");
for (const n of EX.map.nodes) {
  ok(Number.isFinite(n.x) && Number.isFinite(n.y), `map node ${n.id} without x, y`);
  if (n.size) ok(n.size.length === 2 && n.size.every(Number.isFinite), `map node ${n.id} size`);
}
const kindKeys = Object.keys(EX.map.initial);
const kindOf = k => kindKeys.find(x => x === k || x === k + "s" || x === k + "es");
for (const [k, d] of Object.entries(EX.map.kinds || {})) {
  ok(kindKeys.includes(k), `map.kinds.${k} has no entry in map.initial`);
  ok(Array.isArray(d.size) && d.size.length === 2 && d.size.every(Number.isFinite), `map.kinds.${k}.size`);
}
const v = EX.map.view || {};
for (const ax of ["x", "y"]) ok(Array.isArray(v[ax]) && v[ax][0] < v[ax][1], `map.view.${ax}`);
for (const n of EX.map.nodes) ok(n.x >= v.x[0] && n.x <= v.x[1] && n.y >= v.y[0] && n.y <= v.y[1], `map node ${n.id} outside map.view`);
const styles = /^(type:\w+|kind:\w+|raised:\w+|vacated:\w+|path|move:\w+(:carried)?|start|goal)$/;
for (const [style] of EX.map.legend || []) ok(styles.test(style), `map.legend style ${style}`);
// per-node move: names a token kind and two map nodes; its carrier field exists
const moves = {};
for (const [id, n] of Object.entries(EX.nodes)) {
  if (!n.move) continue;
  const mv = n.move;
  ok(kindOf(String(mv.token)), `${id}.move.token ${mv.token} is not a kind of map.initial`);
  ok(mapIds.has(mv.from) && mapIds.has(mv.to), `${id}.move from ${mv.from} to ${mv.to}: not map nodes`);
  ok(mv.from !== mv.to, `${id}.move goes nowhere`);
  if (mv.heading != null) ok(Number.isFinite(mv.heading), `${id}.move.heading`);
  if (mv.carrier_field != null) ok(n.fields.some(f => f[0] === mv.carrier_field), `${id}.move.carrier_field ${mv.carrier_field}`);
  moves[id] = { kind: kindOf(String(mv.token)), id: String(mv.id), from: mv.from, to: mv.to };
}
// token positions, replayed alongside the DAG: a move must start where its token stands when it is created,
// and some step must later put the token at its goal
const tokens = {};
const resetTokens = () => { for (const k of kindKeys) for (const [id, at] of Object.entries(EX.map.initial[k])) tokens[`${k}:${id}`] = at; };
resetTokens();
const pendingGoals = {};
for (const [k, v] of Object.entries(EX.map.initial.trays)) ok(mapIds.has(v), `initial tray ${k}`);
for (const [k, v] of Object.entries(EX.map.initial.agvs)) ok(mapIds.has(v), `initial agv ${k}`);

// replay
const present = new Set();
const fields = {};
const edges = new Map(); // "A>B" -> {redundant}
const tables = {};
for (const t of tableIds) tables[t] = new Map();
const toString = id => EX.nodes[id].to_string.replace(/\{([^}]+)\}/g, (_, f) => fields[id][f]);
const needNode = (id, ctx) => { ok(nodeIds.has(id), `${ctx}: unknown node ${id}`); ok(present.has(id), `${ctx}: node ${id} not yet added`); };
const multiset = arr => { const m = new Map(); for (const x of arr) m.set(x, (m.get(x) || 0) + 1); return m; };
const sameMultiset = (a, b) => { const ma = multiset(a), mb = multiset(b); if (ma.size !== mb.size) return false; for (const [k, v] of ma) if (mb.get(k) !== v) return false; return true; };

let checks = 0;
EX.steps.forEach((s, i) => {
  const at = `step ${i + 1} (${s.title})`;
  ok(stageIds.has(s.stage), `${at}: stage`);
  for (const k of ["title", "where", "text"]) ok(s[k], `${at}: missing ${k}`);
  if (s.code) ok(s.code.split("\n").length <= 12, `${at}: code too long`);
  const words = s.text.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
  ok(words <= 90, `${at}: ${words} words`);
  const d = s.dag || {};
  if ((s.map || {}).reset) resetTokens();
  for (const id of d.add_nodes || []) {
    const mv = moves[id];
    if (mv) {
      ok(tokens[`${mv.kind}:${mv.id}`] === mv.from, `${at}: ${id} moves ${mv.kind} ${mv.id} from ${mv.from}, but it stands on ${tokens[`${mv.kind}:${mv.id}`]}`);
      pendingGoals[id] = mv;
    }
    ok(nodeIds.has(id), `${at}: unknown node ${id}`);
    ok(!present.has(id), `${at}: node ${id} added twice`);
    present.add(id);
    fields[id] = Object.fromEntries(EX.nodes[id].fields.map(f => [f[0], f[1]]));
  }
  for (const e of d.add_edges || []) {
    needNode(e.from, at); needNode(e.to, at);
    ok(origins.has(e.origin), `${at}: origin ${e.origin}`);
    ok(e.by, `${at}: edge without by`);
    const k = `${e.from}>${e.to}`;
    ok(!edges.has(k), `${at}: arrow ${k} added twice`);
    edges.set(k, { redundant: false });
  }
  for (const e of d.repeat_edges || []) ok(edges.has(`${e.from}>${e.to}`), `${at}: repeat of absent ${e.from}>${e.to}`);
  for (const f of d.set_fields || []) {
    needNode(f.node, at);
    ok(fields[f.node] && f.field in fields[f.node], `${at}: unknown field ${f.field}`);
    if (fields[f.node]) fields[f.node][f.field] = f.value;
  }
  for (const e of d.mark_redundant || []) {
    const k = `${e.from}>${e.to}`;
    ok(edges.has(k), `${at}: redundant mark of absent ${k}`);
    if (edges.has(k)) edges.get(k).redundant = true;
  }
  for (const e of d.remove_edges || []) {
    const k = `${e.from}>${e.to}`;
    ok(edges.has(k), `${at}: removing absent ${k}`);
    edges.delete(k);
  }
  for (const id of d.focus || []) needNode(id, at);
  for (const t of s.tables || []) {
    ok(tableIds.has(t.table), `${at}: undeclared table ${t.table}`);
    const tb = tables[t.table]; if (!tb) continue;
    if (t.clear) tb.clear();
    else if (t.remove) { ok(tb.has(t.key), `${at}: remove absent ${t.table}[${t.key}]`); tb.delete(t.key); }
    else tb.set(t.key, t.value);
  }
  const m = s.map || {};
  for (const mv of m.move || []) {
    ok(mapIds.has(mv.to), `${at}: map move to ${mv.to}`);
    const key = Object.keys(mv).find(k => k !== "to");
    tokens[`${kindOf(key)}:${mv[key]}`] = mv.to;
    for (const [id, g] of Object.entries(pendingGoals)) if (g.kind === kindOf(key) && g.id === String(mv[key]) && g.to === mv.to) delete pendingGoals[id];
  }
  for (const p of m.path || []) ok(mapIds.has(p), `${at}: path node ${p}`);
  for (const mk of m.mark || []) ok(mapIds.has(mk.node), `${at}: mark node ${mk.node}`);
  for (const l of m.lift || []) ok(String(l.agv) in EX.map.initial.agvs, `${at}: lift agv ${l.agv}`);
  if (s.check) {
    checks++;
    const ev = [...present].map(toString);
    const ed = [...edges.keys()].map(k => k.split(">")).map(([a, b]) => toString(a) + " -> " + toString(b));
    const recEd = s.check.edges.map(([a, b]) => a + " -> " + b);
    ok(sameMultiset(ev, s.check.events), `${at}: events differ\n  ours ${JSON.stringify(ev.sort())}\n  rec  ${JSON.stringify([...s.check.events].sort())}`);
    ok(sameMultiset(ed, recEd), `${at}: edges differ\n  ours ${JSON.stringify(ed.sort())}\n  rec  ${JSON.stringify(recEd.sort())}`);
    const fe = Object.fromEntries([...tables["ctx.first_event_by_tray"]].map(([k, v]) => [k, toString(v)]));
    ok(JSON.stringify(Object.entries(fe).sort()) === JSON.stringify(Object.entries((s.check["ctx.first_event_by_tray"] || {})).sort()),
      `${at}: first_event_by_tray differs ${JSON.stringify(fe)}`);
    const match = sameMultiset(ev, s.check.events) && sameMultiset(ed, recEd) &&
      JSON.stringify(Object.entries(fe).sort()) === JSON.stringify(Object.entries((s.check["ctx.first_event_by_tray"] || {})).sort());
    console.log(`check "${s.check.name}" at step ${i + 1}: ${ev.length} events, ${ed.length} edges, first_event_by_tray ${JSON.stringify(Object.keys(fe))} -> ${match ? "match" : "MISMATCH"}`);
  }
});

// independent transitive-reduction check on the DAG just before the AGV-stage reduction
// (rebuild: every edge ever added, minus nothing) and compare with what the steps remove
{
  const all = [];
  for (const s of EX.steps) for (const e of (s.dag || {}).add_edges || []) all.push([e.from, e.to]);
  const adj = {}; for (const [a, b] of all) (adj[a] = adj[a] || []).push(b);
  const reach = (a, b, skip) => { const st = [a], seen = new Set(); while (st.length) { const x = st.pop(); for (const y of adj[x] || []) { if (x === a && y === skip) continue; if (y === b) return true; if (!seen.has(y)) { seen.add(y); st.push(y); } } } return false; };
  const redundant = all.filter(([a, b]) => reach(a, b, b)).map(e => e.join(">")).sort();
  const removed = []; for (const s of EX.steps) for (const e of (s.dag || {}).remove_edges || []) removed.push(`${e.from}>${e.to}`);
  ok(JSON.stringify(redundant) === JSON.stringify(removed.sort()), `reduction mismatch: computed ${redundant}, steps ${removed}`);
  console.log(`transitive reduction of all ${all.length} arrows: redundant ${JSON.stringify(redundant)}; steps remove ${JSON.stringify(removed)}`);
}
ok(checks === 3, `expected 3 checks, found ${checks}`);
ok(Object.keys(pendingGoals).length === 0, `moves whose token no step puts at its goal: ${Object.keys(pendingGoals)}`);
console.log(`map: ${EX.map.nodes.length} nodes, ${EX.map.edges.length} edges; moves on ${Object.keys(moves).join(", ")}: each starts where its token stands and reaches its goal`);
console.log(`${EX.steps.length} steps; ${present.size} nodes; ${edges.size} arrows at the end; ${checks} checks`);
if (fail.length) { console.log("FAIL\n" + fail.join("\n")); process.exit(1); }
console.log("ALL CHECKS PASSED");
