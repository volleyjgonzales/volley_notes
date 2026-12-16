"use strict";
// SW2-1457 rotation results page. Plain JavaScript, no libraries; all data is in the #data block.
// Headings: the firmware's heading is the angle of the vehicle's front from +x, counter-clockwise, in degrees.
// Volley's heading is the firmware heading minus 90 (heading 90 faces -x, west). The page shows Volley's.

const DATA = JSON.parse(document.getElementById("data").textContent);
const COLOR = {
  bg: "#FFFFFF", bgDeep: "#F1F5F9", card: "#F8FAFC", grid: "#E2E8F0", fg: "#0F172A", fg2: "#334155", muted: "#64748B",
  faint: "#94A3B8", border: "#94A3B8", borderSoft: "#CBD5E1", green: "#15803D", sky: "#0369A1", violet: "#6D28D9",
  amber: "#B45309", red: "#B91C1C", teal: "#0F766E", pink: "#BE185D", yellow: "#A16207", blue: "#1D4ED8",
};
const SVG = "http://www.w3.org/2000/svg";
const PHASE_NAMES = ["none", "rotating", "creeping onto tape", "settling on tape", "settling past target"];
const PHASE_FILL = [null, "#E0F2FE", "#FEF3C7", "#DCFCE7", "#FEE2E2"];
const REGIME_NAMES = ["no rate set", "ramp up and cruise", "ramp down to final rate", "held at final rate"];
const REGIME_FILL = [COLOR.bgDeep, "#BAE6FD", "#FDE68A", "#FCA5A5"];
const BIT = { front: 0, back: 1, left: 2, right: 3, latchFront: 4, latchBack: 5, stopRequest: 6, rotating: 7 };
const GOAL_DEG = 0.5;

// ---------------------------------------------------------------------------------------------------------------
// small helpers
// ---------------------------------------------------------------------------------------------------------------
const $ = (sel) => document.querySelector(sel);
function svgEl(tag, attrs, parent) {
  const e = document.createElementNS(SVG, tag);
  for (const k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}
function html(tag, attrs, ...children) {
  const e = document.createElement(tag);
  for (const k in attrs || {}) {
    if (k === "class") e.className = attrs[k];
    else if (k === "text") e.textContent = attrs[k];
    else if (k === "html") e.innerHTML = attrs[k];
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), attrs[k]);
    else if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]);
  }
  for (const c of children) if (c !== null && c !== undefined) e.append(c);
  return e;
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const isNum = (v) => typeof v === "number" && isFinite(v);
function fmt(v, digits = 2, unit = "", signed = false) {
  if (!isNum(v)) return "–";
  const s = v.toFixed(digits);
  return (signed && v > 0 ? "+" : "") + (s === "-0" + (digits ? "." + "0".repeat(digits) : "") ? s.slice(1) : s) + unit;
}
const deg = (v, d = 2, signed = false) => fmt(v, d, "°", signed);
const wrap180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180;
const volley = (fw) => { const v = wrap180(fw - 90); return v === -180 ? 180 : v; };
const near = (v, ref) => ref + wrap180(v - ref);
function plainNumber(v) {
  if (!isNum(v)) return "";
  return String(Number(v.toPrecision(10)));
}
function directionWord(d) { return d > 0 ? "counter-clockwise" : d < 0 ? "clockwise" : "no turn"; }
function niceTicks(lo, hi, count) {
  const span = hi - lo;
  if (!(span > 0)) return [lo];
  const raw = span / Math.max(count, 1);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || 10 * mag;
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return out;
}
function tickDigits(ticks) {
  if (ticks.length < 2) return 1;
  const step = Math.abs(ticks[1] - ticks[0]);
  return Math.max(0, Math.min(4, -Math.floor(Math.log10(step) + 1e-9) + (step / Math.pow(10, Math.floor(Math.log10(step))) === 2.5 ? 1 : 0)));
}

// ---------------------------------------------------------------------------------------------------------------
// data access
// ---------------------------------------------------------------------------------------------------------------
const RUNS = DATA.runs;
const runById = (id) => RUNS.find((r) => r.id === id);
const tickCache = new Map();
function decodeChannel(ch) {
  const out = new Array(ch.v.length);
  if (ch.d) {
    let acc = 0;
    for (let i = 0; i < ch.v.length; i++) { acc += ch.v[i]; out[i] = acc / ch.s; }
  } else {
    for (let i = 0; i < ch.v.length; i++) out[i] = ch.v[i] === null ? null : ch.v[i] / ch.s;
  }
  return out;
}
function sourceRotation(run, rot) {
  if (rot.ticks) return { run, rot };
  if (rot.same_as) {
    const r = runById(rot.same_as.run);
    return { run: r, rot: r.rotations.find((x) => x.number === rot.same_as.number) };
  }
  return { run, rot };
}
function ticksOf(run, rot) {
  const src = sourceRotation(run, rot);
  const key = src.run.id + "/" + src.rot.number;
  if (tickCache.has(key)) return tickCache.get(key);
  const p = src.rot.ticks;
  const T = { n: p.n };
  for (const k in p) if (k !== "n") T[k] = decodeChannel(p[k]);
  const on = (bit) => T.bits.map((b) => (b >> bit) & 1);
  T.onF = on(BIT.front); T.onB = on(BIT.back); T.onL = on(BIT.left); T.onR = on(BIT.right);
  T.latchF = on(BIT.latchFront); T.latchB = on(BIT.latchBack); T.stopReq = on(BIT.stopRequest);
  const sfb = run.values.mgs_distance_fb, slr = run.values.mgs_distance_lr;
  T.skewFB = T.ft.map((f, i) => (T.onF[i] && T.onB[i] ? (Math.atan2(f + T.bt[i], sfb) * 180) / Math.PI : null));
  T.skewLR = T.lt.map((l, i) => (T.onL[i] && T.onR[i] ? (Math.atan2(l + T.rt[i], slr) * 180) / Math.PI : null));
  T.halfSumFB = T.ft.map((f, i) => (T.onF[i] && T.onB[i] ? (f + T.bt[i]) / 2 : null));
  T.ftOn = T.ft.map((v, i) => (T.onF[i] ? v : null));
  T.btOn = T.bt.map((v, i) => (T.onB[i] ? v : null));
  // Volley-convention heading series (firmware minus 90), continuous
  T.vhr = T.hr.map((v) => v - 90);
  T.vhc = T.hc.map((v) => v - 90);
  tickCache.set(key, T);
  return T;
}
function indexAt(T, t) {
  let lo = 0, hi = T.n - 1;
  if (t <= T.t[0]) return 0;
  if (t >= T.t[hi]) return hi;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (T.t[mid] <= t) lo = mid; else hi = mid; }
  return lo;
}
const isRotateAction = (r) => r.source === "rotate_action";
const missedTape = (r) => isRotateAction(r) && !r.summary.are_both_on_tape_at_standstill;
const turningTime = (r) => {
  const s = r.summary;
  const parts = ["rotating_duration", "creeping_onto_tape_duration", "settling_on_tape_duration", "settling_past_target_duration"].map((k) => s[k]);
  return parts.every((v) => v === null || v === undefined) ? null : parts.reduce((a, v) => a + (isNum(v) ? v : 0), 0) / 1000;
};
const stopRequestCoast = (r) => r.flags.some((f) => f.short === "coast measured from a stop request during the turn");
function overshootEstimate(r) {
  // For a rotation that ended off the tape: how far past the end axis the tape-corrected heading ended.
  const c = r.correction;
  return r.direction * (c.corrected_end - c.end_axis);
}
function rotationLabel(run, r) {
  const parts = [String(r.number)];
  if (r.source === "pre_turn") {
    parts.push(`pre-turn before drive ${r.path_edge || ""}`.trim());
    parts.push(r.direction ? `${deg(r.summary.target_turn_angle, 1)} ${directionWord(r.direction)}` : "no turn, heading reset");
  } else {
    parts.push(r.command ? r.command : `to Volley heading ${fmt(r.order_heading, 0)}°`);
    parts.push(r.kind);
    parts.push(directionWord(r.direction));
    parts.push(r.before);
    if (missedTape(r)) parts.push("MISSED THE TAPE");
    else parts.push(deg(r.summary.overshoot_angle_at_standstill, 2, true) + " past the tape");
  }
  return parts.join(": ").replace(": ", ": ").replace(/^(\d+): /, "$1: ").split(": ").join(", ").replace(/^(\d+), /, "$1: ");
}
function runLabel(run) { return `${run.title} (${run.firmware || run.build})`; }

// ---------------------------------------------------------------------------------------------------------------
// state and URL hash
// ---------------------------------------------------------------------------------------------------------------
const S = {
  run: RUNS[0], rot: null, tab: "rotation", t: 0, playing: false, speed: 1, view: null, skew10: false,
  map: null, paramsOpen: true,
};
function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  const run = runById(p.get("run"));
  if (run) S.run = run;
  const n = Number(p.get("rot"));
  S.rot = S.run.rotations.find((r) => r.number === n) || defaultRotation(S.run);
  if (["overview", "rotation", "parameters"].includes(p.get("tab"))) S.tab = p.get("tab");
  const t = Number(p.get("t"));
  return isNum(t) && p.has("t") ? t : null;
}
function writeHash() {
  const p = new URLSearchParams({ tab: S.tab, run: S.run.id, rot: S.rot.number, t: S.t.toFixed(2) });
  history.replaceState(null, "", "#" + p.toString());
}
function defaultRotation(run) { return run.rotations.find(isRotateAction) || run.rotations[0]; }

// ---------------------------------------------------------------------------------------------------------------
// selectors and tabs
// ---------------------------------------------------------------------------------------------------------------
function fillRunSelect() {
  const sel = $("#run-select");
  sel.innerHTML = "";
  for (const run of RUNS) sel.append(html("option", { value: run.id, text: runLabel(run) }));
  sel.value = S.run.id;
}
function fillRotSelect() {
  const sel = $("#rot-select");
  sel.innerHTML = "";
  for (const r of S.run.rotations) sel.append(html("option", { value: r.number, text: rotationLabel(S.run, r) }));
  sel.value = S.rot.number;
}
function setTab(tab) {
  S.tab = tab;
  for (const b of document.querySelectorAll(".tabs button")) b.setAttribute("aria-selected", String(b.dataset.tab === tab));
  for (const id of ["overview", "rotation", "parameters"]) $("#tab-" + id).hidden = id !== tab;
  $("#timebar").style.visibility = tab === "rotation" ? "visible" : "hidden";
  if (tab === "rotation") { resizeAll(); }
  if (tab === "overview") renderOverview();
  if (tab === "parameters") renderParamsAll();
  writeHash();
}
function selectRotation(run, rot, t) {
  stop();
  S.run = run; S.rot = rot; S.view = null; S.tapeView = null;
  fillRunSelect(); fillRotSelect();
  renderRotation(t);
}

// ---------------------------------------------------------------------------------------------------------------
// left panel: run summary and rotation facts
// ---------------------------------------------------------------------------------------------------------------
function rangeText(values, digits, unit, signed) {
  const v = values.filter(isNum);
  if (!v.length) return "–";
  const lo = Math.min(...v), hi = Math.max(...v);
  return lo === hi ? fmt(lo, digits, unit, signed) : `${fmt(lo, digits, unit, signed)} to ${fmt(hi, digits, unit, signed)}`;
}
const mean = (v) => { const a = v.filter(isNum); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : null; };
function runStats(run) {
  const ra = run.rotations.filter(isRotateAction);
  const onTape = ra.filter((r) => !missedTape(r));
  const coastOk = onTape.filter((r) => !stopRequestCoast(r));
  const over = onTape.map((r) => r.summary.overshoot_angle_at_standstill);
  const coastAll = coastOk.flatMap((r) => [r.summary.front_turn_angle_after_zero_command, r.summary.back_turn_angle_after_zero_command].map(Math.abs));
  const overread = ra.map((r) => r.correction.over_read_percent);
  const dur = (kind, before) => ra.filter((r) => r.kind === kind && !missedTape(r) && r.before === before).map(turningTime);
  return { ra, onTape, coastOk, over, coastAll, overread, dur };
}
function renderRunSummary() {
  const run = S.run, st = runStats(run);
  const excluded = st.onTape.filter(stopRequestCoast).map((r) => r.number);
  const missed = st.ra.filter(missedTape).map((r) => r.number);
  const durRow = (label, kind, before) => {
    const v = st.dur(kind, before);
    return v.length ? `<dt>${label}</dt><dd>${rangeText(v, 1, " s")} (${v.length})</dd>` : "";
  };
  $("#run-summary").innerHTML = `
    <h3>${esc(run.title)}</h3>
    <div class="note">${esc(run.description)}</div>
    <dl class="facts">
      <dt>Build</dt><dd class="wrap">${esc(run.build)}</dd>
      <dt>Date</dt><dd class="wrap">${esc(run.date || "")}${run.started_utc ? ` (firmware started ${esc(run.started_utc)} UTC)` : ""}</dd>
      <dt>Log file</dt><dd class="wrap"><code>${esc(run.folder)}/${esc(run.binpb)}</code></dd>
      <div class="sep"></div>
      <dt>Final turn rate, turn_min_rate</dt><dd>${fmt(run.values.turn_min_rate, 1, " °/s")}</dd>
      <dt>Highest turn rate, turn_max_rate</dt><dd>${fmt(run.values.turn_max_rate, 1, " °/s")}</dd>
      <dt>Rotate actions (pre-turns)</dt><dd>${st.ra.length} (${run.rotations.length - st.ra.length})</dd>
      <dt>Overshoot past the tape</dt><dd class="big ${st.over.every((v) => Math.abs(v) <= GOAL_DEG) ? "good" : "bad"}">${rangeText(st.over, 2, "°", true)}</dd>
      <dt>Mean overshoot</dt><dd>${deg(mean(st.over), 2, true)}</dd>
      <dt>Coast after the stop command, either wheel</dt><dd>${rangeText(st.coastAll, 2, "°")}</dd>
      <dt>Encoder over-read of the turn</dt><dd>${rangeText(st.overread, 1, " %")}</dd>
      ${["quarter-turn", "half-turn"].flatMap((k) => ["after a drive", "after a rotation", "first in the log"].map((b) => durRow(`${k[0].toUpperCase() + k.slice(1)} time, ${b}`, k, b))).join("")}
    </dl>
    <div class="note">Goal: ${GOAL_DEG}° or less either way. Overshoot and coast are the decoder's numbers over the rotate actions that ended on tape${missed.length ? ` (rotation ${missed.join(", ")} missed the tape and is left out)` : ""}${excluded.length ? `; coast leaves out rotation ${excluded.join(", ")}, whose first zero wheel command came from a stop request during the turn` : ""}. Times are the sum of the decoder's phase times.</div>`;
}
function factRow(run, label, value, column, cls) {
  const meta = column ? run.columns["rotations:" + column] : null;
  const title = meta ? `${column}${meta[0] ? " (" + meta[0] + ")" : ""}: ${meta[1]}` : "";
  return `<dt title="${esc(title)}">${label}</dt><dd class="${cls || ""}" title="${esc(title)}">${value}</dd>`;
}
function renderFacts() {
  const run = S.run, r = S.rot, s = r.summary, c = r.correction;
  const ms = (k) => (isNum(s[k]) ? fmt(s[k] / 1000, 3, " s") : "–");
  const goalCls = (v) => (isNum(v) ? (Math.abs(v) <= GOAL_DEG ? "good big" : "bad big") : "");
  const rows = [];
  rows.push(`<h3>Rotation ${r.number} of ${run.rotations.length}</h3>`);
  if (r.same_as) rows.push(`<div class="flag info">Same recording as ${esc(runById(r.same_as.run).title)}, rotation ${r.same_as.number}.</div>`);
  for (const f of r.flags) rows.push(`<div class="flag ${f.level}">${esc(f.text)}</div>`);
  if (r.note) rows.push(`<div class="note">${esc(r.note)}</div>`);
  const dl = [];
  dl.push(factRow(run, "Command (agvctl)", r.command ? `<span class="cmd">${esc(r.command)}</span>` : "not documented"));
  if (r.order_heading !== null && r.order_heading !== undefined)
    dl.push(factRow(run, "Order logged by the firmware", `node ${r.order_node}, ${deg(r.order_heading, 0)}`));
  if (r.path_edge) dl.push(factRow(run, "Drive that follows", esc(r.path_edge)));
  dl.push(factRow(run, "Kind", `${r.kind}, ${directionWord(r.direction)}`, "turn_direction"));
  dl.push(factRow(run, "What came before", esc(r.before)));
  dl.push(factRow(run, "Started at the final rate (latch carried)", r.carried_latch ? "yes" : "no", "carried_is_ramp_to_min_latched"));
  dl.push(`<div class="sep"></div>`);
  dl.push(factRow(run, "Reported heading at start", deg(volley(s.start_heading_angle), 2), "start_heading_angle"));
  dl.push(factRow(run, "Body heading at start (tape)", c.start_skew !== null ? deg(volley(c.true_start), 2) : "no tape reading"));
  dl.push(factRow(run, "Firmware's target heading", deg(volley(s.target_heading_angle), 2), "target_heading_angle"));
  dl.push(factRow(run, "Turn the firmware planned", deg(s.target_turn_angle, 2), "target_turn_angle"));
  dl.push(factRow(run, "Turn the encoders counted", deg(s.accumulated_turn_angle, 2), "accumulated_turn_angle"));
  dl.push(`<div class="sep"></div>`);
  if (isRotateAction(r) || isNum(s.overshoot_angle_at_standstill)) {
    dl.push(factRow(run, "Overshoot past the tape at standstill", missedTape(r) ? `<span class="bad big">off tape</span>` : deg(s.overshoot_angle_at_standstill, 2, true), "overshoot_angle_at_standstill", missedTape(r) ? "" : goalCls(s.overshoot_angle_at_standstill)));
  }
  if (missedTape(r)) {
    dl.push(factRow(run, "Decoder's overshoot value", deg(s.overshoot_angle_at_standstill, 2, true) + " (not a measurement)", "overshoot_angle_at_standstill"));
    dl.push(factRow(run, "Estimated stop past the tape", deg(overshootEstimate(r), 1, true) + " (encoder, run median scale)", null, "bad"));
  }
  dl.push(factRow(run, "Skew at standstill, front and back pair", deg(s.skew_angle_at_standstill, 2, true), "skew_angle_at_standstill"));
  dl.push(factRow(run, "Skew at standstill, side pair (cross-check)", deg(s.other_pair_skew_angle_at_standstill, 2, true), "other_pair_skew_angle_at_standstill"));
  dl.push(factRow(run, "Skew when both wheels had latched", deg(s.skew_angle_at_latch, 2, true), "skew_angle_at_latch"));
  if (isNum(r.stop_skew)) dl.push(factRow(run, "Skew at the stop command", deg(r.stop_skew, 2, true)));
  dl.push(factRow(run, "Coast after the stop command, front wheel", deg(s.front_turn_angle_after_zero_command, 2, true), "front_turn_angle_after_zero_command"));
  dl.push(factRow(run, "Coast after the stop command, back wheel", deg(s.back_turn_angle_after_zero_command, 2, true), "back_turn_angle_after_zero_command"));
  dl.push(`<dd class="wrap">Skew is positive when the body is counter-clockwise of the tape. Coast is each wheel's travel after its first zero command over its turning radius, signed as the decoder writes it: the front wheel's sign follows the turn direction, the back wheel's is opposite.</dd>`);
  dl.push(`<div class="sep"></div>`);
  dl.push(factRow(run, "Time rotating", ms("rotating_duration"), "rotating_duration"));
  dl.push(factRow(run, "Time creeping onto the tape", ms("creeping_onto_tape_duration"), "creeping_onto_tape_duration"));
  dl.push(factRow(run, "Time settling on the tape", ms("settling_on_tape_duration"), "settling_on_tape_duration"));
  dl.push(factRow(run, "Time settling past the target", ms("settling_past_target_duration"), "settling_past_target_duration"));
  dl.push(factRow(run, "Turning time, sum of the phases", fmt(turningTime(r), 3, " s"), null, "big"));
  dl.push(factRow(run, "How it ended", esc((s.end_reason || "–").replace(/_/g, " ").toLowerCase()), "end_reason"));
  dl.push(`<div class="sep"></div>`);
  dl.push(factRow(run, "Encoder over-read of this turn", c.over_read_percent !== null ? fmt(c.over_read_percent, 2, " %", true) : "–"));
  dl.push(factRow(run, "Scale used for the corrected heading", `${fmt(c.scale_used, 4)} (${esc(c.scale_from)})`));
  dl.push(factRow(run, "Reported minus body heading after the stop", deg(c.lag_after, 2, true), null, Math.abs(c.lag_after) > 2 ? "bad" : ""));
  dl.push(factRow(run, "Tick period, median and longest", `${fmt(s.median_tick_period, 1)} and ${fmt(s.max_tick_period, 1, " ms")}`, "max_tick_period"));
  dl.push(factRow(run, "Rejected wheel travel readings", fmt(s.drive_travel_rejected_count, 0), "drive_travel_rejected_count"));
  rows.push(`<dl class="facts">${dl.join("")}</dl>`);
  rows.push(`<div class="note">Hover a label for the decoder's column name and meaning. Numbers marked as the decoder's are copied from <code>_rotations.csv</code>; the body heading and the over-read are derived on this page (see the heading plot).</div>`);
  $("#rotation-facts").innerHTML = rows.join("");
}

// ---------------------------------------------------------------------------------------------------------------
// time plots
// ---------------------------------------------------------------------------------------------------------------
class Plot {
  constructor(container, opts) {
    this.box = container; this.opts = opts;
    this.head = html("div", { class: "plot-head" }, html("h3", { text: opts.title }, opts.hint ? html("span", { class: "hint", text: " " + opts.hint }) : null), html("div", { class: "legend" }));
    this.legend = this.head.querySelector(".legend");
    this.svg = svgEl("svg", { height: opts.height });
    this.caption = html("div", { class: "plot-note" });
    container.append(this.head, this.svg, this.caption);
    this.margin = { l: 62, r: opts.y2 ? 62 : 18, t: opts.top || 8, b: (opts.strip ? 22 : 0) + 30 };
    this.svg.addEventListener("mousemove", (e) => this.hover(e));
    this.svg.addEventListener("mouseleave", () => { $("#tooltip").hidden = true; if (this.hoverLine) this.hoverLine.setAttribute("visibility", "hidden"); });
    this.svg.addEventListener("mousedown", (e) => { this.dragging = true; this.seek(e); e.preventDefault(); });
    window.addEventListener("mousemove", (e) => { if (this.dragging) this.seek(e); });
    window.addEventListener("mouseup", () => { this.dragging = false; });
    this.svg.addEventListener("wheel", (e) => { e.preventDefault(); this.opts.onZoom(this, this.timeAt(e), e.deltaY > 0 ? 1.25 : 0.8); }, { passive: false });
    this.svg.addEventListener("dblclick", () => this.opts.onZoom(this, null, null));
  }
  timeAt(e) {
    const r = this.svg.getBoundingClientRect();
    return this.x0 + ((e.clientX - r.left - this.margin.l) / this.pw) * (this.x1 - this.x0);
  }
  seek(e) { setTime(Math.max(this.dataX0, Math.min(this.dataX1, this.timeAt(e)))); }
  render(spec) {
    this.spec = spec;
    const svg = this.svg;
    svg.innerHTML = "";
    const W = this.box.clientWidth || 600, H = this.opts.height, m = this.margin;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("width", W);
    this.pw = W - m.l - m.r; this.ph = H - m.t - m.b;
    [this.x0, this.x1] = spec.x; this.dataX0 = spec.dataX[0]; this.dataX1 = spec.dataX[1];
    const T = spec.T;
    const i0 = Math.max(0, indexAt(T, this.x0) - 1), i1 = Math.min(T.n - 1, indexAt(T, this.x1) + 1);
    // y range from the visible data
    let lo = Infinity, hi = -Infinity;
    for (const s of spec.series.filter((s) => !s.y2 && !s.noFit)) for (let i = i0; i <= i1; i++) { const v = s.y[i]; if (isNum(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }
    for (const v of spec.yInclude || []) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    if (!isFinite(lo)) { lo = -1; hi = 1; }
    if (hi - lo < (spec.minSpan || 1e-3)) { const c = (hi + lo) / 2; lo = c - (spec.minSpan || 1) / 2; hi = c + (spec.minSpan || 1) / 2; }
    const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
    this.y0 = lo; this.y1 = hi;
    const X = (t) => m.l + ((t - this.x0) / (this.x1 - this.x0)) * this.pw;
    const Y = (v) => m.t + (1 - (v - lo) / (hi - lo)) * this.ph;
    this.X = X; this.Y = Y;
    svgEl("defs", {}, svg).innerHTML = `<clipPath id="clip-${this.opts.id}"><rect x="${m.l}" y="${m.t}" width="${this.pw}" height="${this.ph}"/></clipPath>`;
    const plotArea = svgEl("g", { "clip-path": `url(#clip-${this.opts.id})` }, svg);
    svgEl("rect", { x: m.l, y: m.t, width: this.pw, height: this.ph, fill: COLOR.bg, stroke: COLOR.borderSoft }, svg).parentNode.insertBefore(svg.lastChild, plotArea);
    // phase bands
    if (spec.bands) {
      let start = null;
      for (let i = i0; i <= i1 + 1; i++) {
        const ph = i <= i1 ? T.ph[i] : -1;
        if (start === null) { if (ph > 0) start = i; continue; }
        if (ph !== T.ph[start]) {
          const xa = X(T.t[start]), xb = X(T.t[Math.min(i, T.n - 1)]);
          svgEl("rect", { x: xa, y: m.t, width: Math.max(0.5, xb - xa), height: this.ph, fill: PHASE_FILL[T.ph[start]] }, plotArea);
          start = ph > 0 ? i : null;
        }
      }
    }
    // horizontal bands and lines
    for (const b of spec.hbands || []) {
      const ya = Y(b.hi), yb = Y(b.lo);
      svgEl("rect", { x: m.l, y: ya, width: this.pw, height: Math.max(0, yb - ya), fill: b.fill, opacity: b.opacity || 1 }, plotArea);
      if (b.label) svgEl("text", { x: b.left ? m.l + 4 : m.l + this.pw - 4, y: b.left ? yb - 3 : ya + 11, "text-anchor": b.left ? "start" : "end", class: "marker-label", fill: b.color || COLOR.fg2 }, plotArea).textContent = b.label;
    }
    // grid and y ticks
    const yt = niceTicks(lo, hi, Math.max(3, Math.floor(this.ph / 34)));
    const yd = tickDigits(yt);
    for (const v of yt) {
      svgEl("line", { x1: m.l, x2: m.l + this.pw, y1: Y(v), y2: Y(v), stroke: COLOR.grid }, plotArea);
      svgEl("text", { x: m.l - 6, y: Y(v) + 3.5, "text-anchor": "end", class: "tick" }, svg).textContent = spec.yTick ? spec.yTick(v, yd) : v.toFixed(yd);
    }
    const xt = niceTicks(this.x0, this.x1, Math.max(3, Math.floor(this.pw / 80)));
    const xd = tickDigits(xt);
    for (const v of xt) {
      svgEl("line", { x1: X(v), x2: X(v), y1: m.t, y2: m.t + this.ph, stroke: COLOR.grid }, plotArea);
      svgEl("text", { x: X(v), y: H - 16, "text-anchor": "middle", class: "tick" }, svg).textContent = v.toFixed(xd);
    }
    svgEl("text", { x: m.l + this.pw, y: H - 3, "text-anchor": "end", class: "axis-label" }, svg).textContent = "time since the rotation started (s)";
    const yl = svgEl("text", { x: 12, y: m.t + this.ph / 2, "text-anchor": "middle", class: "axis-label", transform: `rotate(-90 12 ${m.t + this.ph / 2})` }, svg);
    yl.textContent = spec.yLabel;
    if (spec.y2) {
      for (const v of spec.y2.ticks(lo, hi)) {
        const y = Y(v.at);
        if (y < m.t - 1 || y > m.t + this.ph + 1) continue;
        svgEl("line", { x1: m.l + this.pw, x2: m.l + this.pw + 3, y1: y, y2: y, stroke: spec.y2.color }, svg);
        svgEl("text", { x: m.l + this.pw + 7, y: y + 3.5, class: "tick", fill: spec.y2.color }, svg).textContent = v.label;
      }
      const x2 = W - 10;
      svgEl("text", { x: x2, y: m.t + this.ph / 2, "text-anchor": "middle", class: "axis-label", fill: spec.y2.color, transform: `rotate(90 ${x2} ${m.t + this.ph / 2})` }, svg).textContent = spec.y2.label;
    }
    for (const h of spec.hlines || []) {
      if (h.y < lo || h.y > hi) continue;
      svgEl("line", { x1: m.l, x2: m.l + this.pw, y1: Y(h.y), y2: Y(h.y), stroke: h.color, "stroke-dasharray": h.dash || "5 3", "stroke-width": 1.2 }, plotArea);
      svgEl("text", { x: m.l + 4, y: Y(h.y) - 3, class: "marker-label", fill: h.color }, plotArea).textContent = h.label;
    }
    // series
    for (const s of spec.series) {
      let d = "", pen = false;
      for (let i = i0; i <= i1; i++) {
        const v = s.y[i];
        if (!isNum(v)) { pen = false; continue; }
        const x = X(T.t[i]).toFixed(1), y = Y(v).toFixed(1);
        if (s.step && pen) d += `H${x}V${y}`; else d += (pen ? "L" : "M") + x + " " + y;
        pen = true;
      }
      svgEl("path", { d, fill: "none", stroke: s.color, "stroke-width": s.width || 1.5, "stroke-dasharray": s.dash, opacity: s.opacity, "stroke-linejoin": "round" }, plotArea);
    }
    // markers
    let lastLabelX = -1e9;
    for (const mk of (spec.markers || []).filter((k) => k.t >= this.x0 && k.t <= this.x1).sort((a, b) => a.t - b.t)) {
      const x = X(mk.t);
      svgEl("line", { x1: x, x2: x, y1: m.t, y2: m.t + this.ph, stroke: mk.color || COLOR.fg2, "stroke-width": 1, "stroke-dasharray": "3 3", opacity: 0.9 }, plotArea);
      if (!spec.markerLabels) continue;
      const lx = Math.max(x + 3, lastLabelX + 12);
      if (lx > m.l + this.pw - 2) continue;
      lastLabelX = lx;
      if (lx - x > 4) svgEl("line", { x1: x, x2: lx - 2, y1: m.t + 4, y2: m.t + 10, stroke: COLOR.faint }, svg);
      const tx = svgEl("text", { x: lx, y: m.t + 10, class: "marker-label", fill: mk.color || COLOR.fg2, transform: `rotate(90 ${lx} ${m.t + 10})` }, svg);
      tx.textContent = mk.short;
      svgEl("title", {}, tx).textContent = mk.label;
    }
    // annotations (text at a point)
    for (const a of spec.annotations || []) {
      const x = Math.min(m.l + this.pw - 4, Math.max(m.l + 4, X(a.t))), y = Math.min(m.t + this.ph - 6, Math.max(m.t + 12, Y(a.y)));
      const t = svgEl("text", { x, y: y + (a.dy || 0), "text-anchor": a.anchor || "end", class: "annot", fill: a.color, stroke: "#fff", "stroke-width": 3, "paint-order": "stroke" }, svg);
      t.textContent = a.text;
    }
    // regime strip
    if (this.opts.strip) {
      const ys = m.t + this.ph + 4, hs = 14;
      let start = i0;
      for (let i = i0 + 1; i <= i1 + 1; i++) {
        if (i <= i1 && T.rg[i] === T.rg[start]) continue;
        const xa = Math.max(m.l, X(T.t[start])), xb = Math.min(m.l + this.pw, X(T.t[Math.min(i, i1)]));
        if (xb > xa) {
          svgEl("rect", { x: xa, y: ys, width: xb - xa, height: hs, fill: REGIME_FILL[T.rg[start]], stroke: "#fff", "stroke-width": 0.5 }, svg);
          const name = REGIME_NAMES[T.rg[start]];
          if (xb - xa > name.length * 5.6 + 6) svgEl("text", { x: (xa + xb) / 2, y: ys + 10.5, "text-anchor": "middle", class: "marker-label" }, svg).textContent = name;
        }
        start = i;
      }
      svgEl("text", { x: m.l - 6, y: ys + 10.5, "text-anchor": "end", class: "marker-label" }, svg).textContent = "rate rule";
    }
    this.caption.textContent = spec.note || "";
    this.cursor = svgEl("line", { y1: m.t, y2: m.t + this.ph, stroke: COLOR.red, "stroke-width": 1.5 }, svg);
    this.hoverLine = svgEl("line", { y1: m.t, y2: m.t + this.ph, stroke: COLOR.faint, "stroke-width": 1, visibility: "hidden" }, svg);
    this.setCursor(S.t);
  }
  setCursor(t) {
    if (!this.spec) return;
    const inside = t >= this.x0 && t <= this.x1;
    this.cursor.setAttribute("visibility", inside ? "visible" : "hidden");
    if (inside) { const x = this.X(t); this.cursor.setAttribute("x1", x); this.cursor.setAttribute("x2", x); }
    const i = indexAt(this.spec.T, t);
    this.legend.innerHTML = this.spec.series.filter((s) => !s.noLegend).map((s) =>
      `<span><i class="swatch" style="border-top-color:${s.color};border-top-style:${s.dash ? "dashed" : "solid"};border-top-width:${Math.min(3, s.width || 1.5)}px"></i>${esc(s.name)} <span class="v">${s.fmt(s.y[i], i)}</span></span>`).join("")
      + (this.spec.legendExtra || "");
  }
  hover(e) {
    if (!this.spec) return;
    const t = this.timeAt(e);
    if (t < this.x0 || t > this.x1) return;
    const i = indexAt(this.spec.T, t), T = this.spec.T;
    const x = this.X(T.t[i]);
    this.hoverLine.setAttribute("x1", x); this.hoverLine.setAttribute("x2", x); this.hoverLine.setAttribute("visibility", "visible");
    const rows = [`<tr><td>time</td><td class="v">${fmt(T.t[i], 3, " s")}</td></tr>`, `<tr><td>tick</td><td class="v">${T.k[i]}</td></tr>`];
    for (const s of this.spec.series) rows.push(`<tr><td>${esc(s.name)}</td><td class="v">${s.fmt(s.y[i], i, true)}</td></tr>`);
    if (this.spec.bands) rows.push(`<tr><td>phase</td><td class="v">${PHASE_NAMES[T.ph[i]]}</td></tr>`);
    if (this.opts.strip) rows.push(`<tr><td>rate rule</td><td class="v">${REGIME_NAMES[T.rg[i]]}</td></tr>`);
    const tip = $("#tooltip");
    tip.innerHTML = `<table>${rows.join("")}</table>`;
    tip.hidden = false;
    const w = tip.offsetWidth;
    tip.style.left = (e.clientX + 14 + w > window.innerWidth ? e.clientX - 14 - w : e.clientX + 14) + "px";
    tip.style.top = Math.max(4, e.clientY - 20) + "px";
  }
}

let plots = null;
function zoomPlot(plot, t, factor) {
  const isTape = plot === plots.tape;
  const full = isTape ? tapeRange() : fullRange();
  let [a, b] = (isTape ? S.tapeView : S.view) || full;
  if (factor === null) { [a, b] = full; }
  else {
    const na = t - (t - a) * factor, nb = t + (b - t) * factor;
    a = Math.max(full[0], na); b = Math.min(full[1], nb);
    if (b - a < 0.2) { const c = (a + b) / 2; a = c - 0.1; b = c + 0.1; }
  }
  if (isTape) S.tapeView = [a, b]; else S.view = [a, b];
  renderPlots();
}
function fullRange() { const T = ticksOf(S.run, S.rot); return [T.t[0], T.t[T.n - 1]]; }
function tapeRange() {
  const r = S.rot, T = ticksOf(S.run, S.rot), tm = r.times;
  const anchor = isNum(tm.search) ? tm.search - 1.0 : isNum(tm.stop) ? tm.stop - 2.5 : tm.end - 3;
  const end = Math.min(T.t[T.n - 1], (isNum(tm.decoder_end) ? tm.decoder_end : tm.end) + 0.5);
  return [Math.max(T.t[0], anchor), end];
}
const SHORT = {
  start: (m) => (m.label.startsWith("pre-turn") ? "pre-turn starts" : "order accepted"),
  turning: () => "wheels start turning", slowdown: (m) => (m.label.startsWith("whole") ? "whole turn at final rate" : "slowing to final rate"),
  search: () => "tape search starts", latch_front: (m) => "front latched " + m.label.split("reading ")[1],
  latch_back: (m) => "back latched " + m.label.split("reading ")[1], stop: (m) => "stop command, " + m.label.split("), ")[1],
  standstill: () => "standstill", end: () => "rotation code done", decoder: () => "decoder reads final skew", path_end: () => "drive finished",
};
const MARKER_COLOR = { stop: COLOR.red, standstill: COLOR.green, search: COLOR.amber, latch_front: COLOR.sky, latch_back: COLOR.pink, decoder: COLOR.violet };
function markersFor(kinds) {
  return S.rot.markers.filter((m) => !kinds || kinds.includes(m.kind)).map((m) => ({ ...m, short: (SHORT[m.kind] || (() => m.label))(m), color: MARKER_COLOR[m.kind] }));
}
function renderPlots() {
  const run = S.run, r = S.rot, T = ticksOf(run, r), s = r.summary, c = r.correction;
  const full = fullRange();
  const view = S.view || full;
  const ref = c.corrected_end - 90;
  const orderV = isNum(r.order_heading_firmware) ? near(r.order_heading_firmware - 90, ref) : null;
  const targetV = isNum(s.target_heading_angle) ? near(s.target_heading_angle - 90, ref) : null;
  const constant = (v) => new Array(T.n).fill(v);
  const headingFmt = (v, i, long) => (isNum(v) ? deg(volley(v + 90), long ? 3 : 2) + (long ? `  (firmware ${fmt(((v + 90) % 360 + 360) % 360, 3, "°")})` : "") : "–");
  const series = [];
  if (orderV !== null) series.push({ name: "Volley's target", y: constant(orderV), color: COLOR.muted, dash: "6 4", width: 1.2, fmt: headingFmt });
  if (targetV !== null) series.push({ name: "firmware's target (with its nudge)", y: constant(targetV), color: COLOR.violet, dash: "2 3", width: 1.4, fmt: headingFmt });
  series.push({ name: "reported by the firmware (wheel encoders)", y: T.vhr, color: COLOR.blue, width: 1.4, fmt: headingFmt });
  series.push({ name: "body, tape-corrected", y: T.vhc, color: COLOR.green, width: 2.4, fmt: headingFmt });
  const scaleNote = c.scale_from === "tape at both ends"
    ? `body heading = reported turn × ${fmt(c.scale_used, 4)}, fitted to the tape before the start and after the stop (encoder over-read ${fmt(c.over_read_percent, 2, " %", true)})`
    : `body heading = reported turn × ${fmt(c.scale_used, 4)}, this run's median scale (no tape reading at the end)`;
  const endText = missedTape(r) ? `body about ${deg(Math.abs(overshootEstimate(r)), 1)} past the tape (estimate)` :
    isNum(s.skew_angle_at_standstill) ? `body ${deg(Math.abs(s.skew_angle_at_standstill), 2)} ${s.skew_angle_at_standstill > 0 ? "counter-clockwise" : "clockwise"} of the tape at the end` : "";
  plots.heading.render({
    T, x: view, dataX: full, series, bands: true, markerLabels: true, markers: markersFor(null),
    yLabel: "heading, Volley (°)", minSpan: 0.5, yInclude: [],
    yTick: (v, d) => fmt(volley(v + 90), d),
    annotations: endText ? [{ t: view[1], y: T.vhc[T.n - 1], text: endText, color: missedTape(r) ? COLOR.red : COLOR.green, dy: -8 }] : [],
    note: scaleNote,
    legendExtra: `<span><i class="swatch box" style="background:${PHASE_FILL[1]};border-color:${PHASE_FILL[1]}"></i>rotating</span><span><i class="swatch box" style="background:${PHASE_FILL[2]};border-color:${PHASE_FILL[2]}"></i>creeping onto tape</span><span><i class="swatch box" style="background:${PHASE_FILL[3]};border-color:${PHASE_FILL[3]}"></i>settling on tape</span><span><i class="swatch box" style="background:${PHASE_FILL[4]};border-color:${PHASE_FILL[4]}"></i>settling past target</span>`,
  });
  const rateFmt = (v) => fmt(v, 2, " °/s");
  plots.rate.render({
    T, x: view, dataX: full, bands: false, markers: markersFor(["search", "stop", "standstill", "slowdown"]), markerLabels: false,
    yLabel: "turn rate in the turn direction (°/s)", minSpan: 2,
    yInclude: [0, run.values.turn_max_rate || 0],
    series: [
      { name: "from encoder travel per tick", y: T.er, color: COLOR.faint, width: 1, fmt: rateFmt, noFit: true },
      { name: "commanded", y: T.cmd, color: COLOR.fg2, width: 1.8, step: true, fmt: rateFmt },
      { name: "measured from wheel speed feedback", y: T.wr, color: COLOR.teal, width: 1.6, fmt: rateFmt },
    ],
    hlines: [
      { y: run.values.turn_max_rate, label: `turn_max_rate ${fmt(run.values.turn_max_rate, 1, " °/s")}`, color: COLOR.sky },
      { y: run.values.turn_min_rate, label: `turn_min_rate ${fmt(run.values.turn_min_rate, 1, " °/s")}`, color: COLOR.amber },
    ],
  });
  // tape plot: front and back readings in mm; the skew on the right axis, drawn at (front + back) / 2 mm.
  const tr = S.tapeView || tapeRange();
  const half = run.values.mgs_distance_fb / 2;
  const mmOf = (d) => Math.tan((d * Math.PI) / 180) * half;
  const tol = run.values.tape_centring_tolerance;
  const finalSkew = s.skew_angle_at_standstill;
  const ann = [];
  if (isRotateAction(r) && !missedTape(r) && isNum(finalSkew)) {
    ann.push({ t: tr[1], y: mmOf(finalSkew), text: `stopped ${deg(Math.abs(s.overshoot_angle_at_standstill), 2)} ${s.overshoot_angle_at_standstill >= 0 ? "past" : "short of"} the tape centre (goal ${GOAL_DEG}°)`, color: Math.abs(s.overshoot_angle_at_standstill) <= GOAL_DEG ? COLOR.green : COLOR.red, dy: finalSkew * r.direction > 0 ? -10 : 16 });
  } else if (missedTape(r)) {
    ann.push({ t: tr[1], y: 0, text: "front and back sensors off tape at the end: no reading", color: COLOR.red });
  }
  plots.tape.render({
    T, x: tr, dataX: tapeRange(), bands: true, markerLabels: true,
    markers: markersFor(["search", "latch_front", "latch_back", "stop", "standstill", "decoder"]),
    yLabel: "tape reading (mm)", minSpan: 12, yInclude: [-(tol || 5) * 1.6, (tol || 5) * 1.6],
    hbands: [
      { lo: -mmOf(GOAL_DEG), hi: mmOf(GOAL_DEG), fill: "#DCFCE7", opacity: 0.8, label: `goal: skew within ${GOAL_DEG}°`, color: COLOR.green },
      { lo: -(tol || 5), hi: tol || 5, fill: "#E2E8F0", opacity: 0.8, label: `latch band ±${fmt(tol, 0, " mm")}`, color: COLOR.fg2, left: true },
    ],
    series: [
      { name: "front sensor", y: T.ftOn, color: COLOR.sky, width: 1.3, fmt: (v) => (isNum(v) ? fmt(v, 2, " mm", true) : "off tape") },
      { name: "back sensor", y: T.btOn, color: COLOR.pink, width: 1.3, fmt: (v) => (isNum(v) ? fmt(v, 2, " mm", true) : "off tape") },
      { name: "skew of the front and back pair (right axis)", y: T.halfSumFB, color: COLOR.green, width: 2.4, fmt: (v, i) => (isNum(T.skewFB[i]) ? deg(T.skewFB[i], 3, true) : "–") },
    ],
    y2: {
      label: "skew (°), positive counter-clockwise", color: COLOR.green,
      ticks: (lo, hi) => { const t = niceTicks(Math.atan(lo / half) * 180 / Math.PI, Math.atan(hi / half) * 180 / Math.PI, 7); const d = tickDigits(t); return t.map((v) => ({ at: mmOf(v), label: (v > 0 ? "+" : "") + v.toFixed(d) + "°" })); },
    },
    annotations: ann,
    note: `Last seconds only. Readings are drawn only while the sensor is on tape. The skew line sits at (front + back) / 2 mm on the left axis, which is the same height as its angle on the right axis.`,
  });
}

// ---------------------------------------------------------------------------------------------------------------
// map
// ---------------------------------------------------------------------------------------------------------------
const MAPD = DATA.map;
const NODE = Object.fromEntries(MAPD.nodes.map((n) => [n.id, n]));
const MAP = { svg: null, W: 0, H: 0, gStatic: null, gDyn: null };
function mapInit() {
  MAP.svg = $("#map");
  MAP.gStatic = svgEl("g", {}, MAP.svg);
  MAP.gDyn = svgEl("g", {}, MAP.svg);
  let drag = null;
  MAP.svg.addEventListener("mousedown", (e) => { drag = { x: e.clientX, y: e.clientY, cx: S.map.cx, cy: S.map.cy }; MAP.svg.classList.add("dragging"); });
  window.addEventListener("mousemove", (e) => {
    if (!drag) return;
    S.map.cx = drag.cx - (e.clientX - drag.x) / S.map.s; S.map.cy = drag.cy + (e.clientY - drag.y) / S.map.s;
    mapDrawAll();
  });
  window.addEventListener("mouseup", () => { drag = null; MAP.svg.classList.remove("dragging"); });
  MAP.svg.addEventListener("wheel", (e) => {
    e.preventDefault();
    const r = MAP.svg.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    const wx = S.map.cx + (mx - MAP.W / 2) / S.map.s, wy = S.map.cy - (my - MAP.H / 2) / S.map.s;
    mapZoom(e.deltaY > 0 ? 0.8 : 1.25, wx, wy);
  }, { passive: false });
  $("#map-zoom-in").onclick = () => mapZoom(1.6);
  $("#map-zoom-out").onclick = () => mapZoom(1 / 1.6);
  $("#map-fit-node").onclick = () => { mapFit("node"); };
  $("#map-fit-agv").onclick = () => { mapFit("agv"); };
  $("#map-fit-map").onclick = () => { mapFit("map"); };
  $("#map-skew10").onchange = (e) => { S.skew10 = e.target.checked; mapDrawDynamic(); };
}
function mapZoom(f, wx, wy) {
  const s0 = S.map.s, s1 = Math.max(4, Math.min(20000, s0 * f));
  if (wx !== undefined) { S.map.cx = wx - (wx - S.map.cx) * (s0 / s1); S.map.cy = wy - (wy - S.map.cy) * (s0 / s1); }
  S.map.s = s1;
  mapDrawAll();
}
function mapFit(what) {
  const W = MAP.W || 600, H = MAP.H || 500;
  let x0, x1, y0, y1;
  if (what === "map") {
    const xs = MAPD.nodes.map((n) => n.x), ys = MAPD.nodes.map((n) => n.y);
    x0 = Math.min(...xs) - 3.5; x1 = Math.max(...xs) + 3.5; y0 = Math.min(...ys) - 2; y1 = Math.max(...ys) + 2;
  } else if (what === "agv") {
    const T = ticksOf(S.run, S.rot), i = indexAt(T, S.t);
    const cx = T.x[i] / 1000, cy = T.y[i] / 1000;
    x0 = cx - 2.3; x1 = cx + 2.3; y0 = cy - 2.3; y1 = cy + 2.3;
  } else {
    x0 = NODE[31].x - 2.6; x1 = NODE[8].x + 2.6; y0 = NODE[8].y - 3.2; y1 = NODE[8].y + 3.2;
  }
  S.map = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, s: Math.min(W / (x1 - x0), H / (y1 - y0)) };
  mapDrawAll();
}
const SX = (x) => MAP.W / 2 + (x - S.map.cx) * S.map.s;
const SY = (y) => MAP.H / 2 - (y - S.map.cy) * S.map.s;
function tint(hex, alpha, over = COLOR.bgDeep) {
  const a = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), b = [1, 3, 5].map((i) => parseInt(over.slice(i, i + 2), 16));
  return "#" + a.map((v, i) => Math.round(b[i] + (v - b[i]) * alpha).toString(16).padStart(2, "0")).join("");
}
function mapDrawAll() { mapDrawStatic(); mapDrawDynamic(); }
function mapDrawStatic() {
  const g = MAP.gStatic;
  g.innerHTML = "";
  const s = S.map.s, W = MAP.W, H = MAP.H;
  svgEl("rect", { x: 0, y: 0, width: W, height: H, fill: COLOR.bgDeep }, g);
  const faded = svgEl("g", { opacity: 0.42 }, g);
  // grid: 1 m when zoomed in, 2 m otherwise; labels along the bottom and left
  const step = s > 120 ? 0.5 : s > 40 ? 1 : 2;
  const wx0 = S.map.cx - W / 2 / s, wx1 = S.map.cx + W / 2 / s, wy0 = S.map.cy - H / 2 / s, wy1 = S.map.cy + H / 2 / s;
  if ((wx1 - wx0) / step < 400) {
    for (let x = Math.ceil(wx0 / step) * step; x <= wx1; x += step) {
      svgEl("line", { x1: SX(x), x2: SX(x), y1: 0, y2: H, stroke: COLOR.borderSoft, "stroke-width": Math.abs(x % 2) < 1e-6 ? 0.9 : 0.5 }, g);
      svgEl("text", { x: SX(x) + 2, y: H - 4, class: "tick" }, g).textContent = (+x.toFixed(1)) + " m";
    }
    for (let y = Math.ceil(wy0 / step) * step; y <= wy1; y += step) {
      svgEl("line", { x1: 0, x2: W, y1: SY(y), y2: SY(y), stroke: COLOR.borderSoft, "stroke-width": Math.abs(y % 2) < 1e-6 ? 0.9 : 0.5 }, g);
      svgEl("text", { x: 3, y: SY(y) - 2, class: "tick" }, g).textContent = (+y.toFixed(1)) + " m";
    }
  }
  const lane = new Set(["Waypoint", "Lift", "BLift"]);
  for (const [a, b] of MAPD.edges) {
    const A = NODE[a], B = NODE[b];
    if (lane.has(A.type) && lane.has(B.type))
      svgEl("line", { x1: SX(A.x), y1: SY(A.y), x2: SX(B.x), y2: SY(B.y), stroke: "#DCE3EC", "stroke-width": MAPD.stall_w * s, "stroke-linecap": "square" }, faded);
  }
  for (const n of MAPD.nodes) {
    if (!["Parking", "Lift", "BLift", "Bay"].includes(n.type)) continue;
    const color = n.type === "Parking" ? COLOR.sky : n.type === "Bay" ? COLOR.blue : COLOR.violet;
    const w = n.stall_l * s - 3, h = n.stall_w * s - 3;
    svgEl("rect", { x: SX(n.x) - w / 2, y: SY(n.y) - h / 2, width: Math.max(1, w), height: Math.max(1, h), rx: 4, fill: tint(color, 0.1), stroke: tint(color, 0.55), "stroke-width": 1.2 }, faded);
    if (s > 14) svgEl("text", { x: SX(n.x) - w / 2 + 6, y: SY(n.y) - h / 2 + 12, class: "tick", fill: tint(color, 0.9), "font-weight": 600 }, faded).textContent = n.label + (n.type === "Bay" ? " customer bay" : n.type.includes("Lift") ? " lift" : "");
  }
  for (const [a, b] of MAPD.edges) {
    const A = NODE[a], B = NODE[b];
    const hot = (a === 8 && b === 31) || (a === 31 && b === 8);
    svgEl("line", { x1: SX(A.x), y1: SY(A.y), x2: SX(B.x), y2: SY(B.y), stroke: hot ? COLOR.fg2 : "#55657F", "stroke-width": hot ? 2.2 : 1.5 }, hot ? g : faded);
  }
  // magnetic tape: a cross at node 8 and along the edge to node 31 (its real extent is not in the layout)
  const tw = Math.max(1.5, 0.025 * s);
  const n8 = NODE[8], n31 = NODE[31];
  svgEl("line", { x1: SX(n31.x - 0.6), y1: SY(n8.y), x2: SX(n8.x + 2.4), y2: SY(n8.y), stroke: "#475569", "stroke-width": tw, opacity: 0.75 }, g);
  svgEl("line", { x1: SX(n8.x), y1: SY(n8.y - 2.4), x2: SX(n8.x), y2: SY(n8.y + 2.4), stroke: "#475569", "stroke-width": tw, opacity: 0.75 }, g);
  if (s > 30) svgEl("text", { x: SX(n8.x) + 6, y: SY(n8.y + 2.4) + 10, class: "marker-label", fill: COLOR.fg2 }, g).textContent = "magnetic tape (drawn at node 8 and along the edge to node 31)";
  for (const n of MAPD.nodes) {
    const hot = n.id === 8 || n.id === 31;
    const parent = hot ? g : faded;
    const x = SX(n.x), y = SY(n.y);
    if (n.type === "Waypoint") {
      svgEl("circle", { cx: x, cy: y, r: 4.5, fill: COLOR.fg2, stroke: COLOR.bgDeep, "stroke-width": 1.5 }, parent);
      if (n.rotation) svgEl("circle", { cx: x, cy: y, r: 8.5, fill: "none", stroke: COLOR.fg2, "stroke-width": 1.2, "stroke-dasharray": "2 2.5" }, parent);
      if (s > 9 || hot) {
        const t = svgEl("text", { x: x - 8, y: y - 10, "text-anchor": "end", class: "tick", fill: hot ? COLOR.fg : COLOR.muted, "font-weight": hot ? 700 : 400, stroke: COLOR.bgDeep, "stroke-width": 3, "paint-order": "stroke" }, parent);
        t.textContent = n.label;
      }
    } else if (n.type === "AgvCharge") {
      svgEl("circle", { cx: x, cy: y, r: 7, fill: tint(COLOR.yellow, 0.25), stroke: COLOR.yellow, "stroke-width": 1.4 }, parent);
      if (s > 14) svgEl("text", { x: x + 10, y: y + 3, class: "tick", fill: COLOR.yellow }, parent).textContent = n.label + " charger";
    } else {
      svgEl("circle", { cx: x, cy: y, r: 2.6, fill: tint(COLOR.sky, 0.8) }, parent);
    }
  }
  svgEl("text", { x: W - 8, y: H - 18, "text-anchor": "end", class: "marker-label", fill: COLOR.muted }, g).textContent = `${MAPD.name}.yaml (${MAPD.ref}), floor 0, metres; ${fmt(S.map.s, 0)} px per metre`;
}
function magnify(fw) {
  // Within 2° of a tape line the angle off the line is drawn 10 times larger; further away it is compressed so the
  // drawing stays continuous and still turns a full circle.
  if (!S.skew10) return fw;
  const axis = Math.round(fw / 90) * 90, e = fw - axis, a = Math.abs(e);
  const f = a <= 2 ? 10 * a : 20 + ((a - 2) * 25) / 43;
  return axis + Math.sign(e) * f;
}
function bodyPoints(cx, cy, fw, L, Wd) {
  const r = (fw * Math.PI) / 180, ux = Math.cos(r), uy = Math.sin(r), vx = -uy, vy = ux;
  const P = (a, b) => [SX(cx + ux * a + vx * b), SY(cy + uy * a + vy * b)];
  return { P, corners: [P(L / 2, Wd / 2), P(L / 2, -Wd / 2), P(-L / 2, -Wd / 2), P(-L / 2, Wd / 2)] };
}
function mapDrawDynamic() {
  const g = MAP.gDyn;
  g.innerHTML = "";
  const run = S.run, r = S.rot, T = ticksOf(run, r), i = indexAt(T, S.t);
  const cx = T.x[i] / 1000, cy = T.y[i] / 1000;
  const L = DATA.agv.length_m, Wd = DATA.agv.width_m;
  const pts = (p) => p.map((q) => q.join(",")).join(" ");
  // reported heading: dashed outline
  const rep = bodyPoints(cx, cy, magnify(T.hr[i]), L, Wd);
  svgEl("polygon", { points: pts(rep.corners), fill: "none", stroke: COLOR.blue, "stroke-width": 1.6, "stroke-dasharray": "6 4" }, g);
  svgEl("polyline", { points: pts([rep.P(L / 2 - 0.32, 0.3), rep.P(L / 2 - 0.12, 0), rep.P(L / 2 - 0.32, -0.3)]), fill: "none", stroke: COLOR.blue, "stroke-width": 1.6, "stroke-dasharray": "3 2" }, g);
  // body, tape-corrected: solid
  const body = bodyPoints(cx, cy, magnify(T.hc[i]), L, Wd);
  svgEl("polygon", { points: pts(body.corners), fill: tint(COLOR.green, 0.3), "fill-opacity": 0.45, stroke: COLOR.green, "stroke-width": 2.2 }, g);
  svgEl("polyline", { points: pts([body.P(L / 2 - 0.32, 0.3), body.P(L / 2 - 0.12, 0), body.P(L / 2 - 0.32, -0.3)]), fill: "none", stroke: COLOR.green, "stroke-width": 2.4, "stroke-linecap": "round" }, g);
  const [fx, fy] = body.P(L / 2 - 0.55, 0);
  if (S.map.s > 25) svgEl("text", { x: fx, y: fy + 4, "text-anchor": "middle", class: "marker-label", fill: COLOR.green, "font-weight": 700 }, g).textContent = "front";
  // tape sensors on the body
  const hf = run.values.mgs_distance_fb / 2000, hl = run.values.mgs_distance_lr / 2000, bar = 0.22;
  const sensors = [
    { name: "front", on: T.onF[i], v: T.ft[i], a: [hf, -bar / 2], b: [hf, bar / 2] },
    { name: "back", on: T.onB[i], v: T.bt[i], a: [-hf, -bar / 2], b: [-hf, bar / 2] },
    { name: "left", on: T.onL[i], v: T.lt[i], a: [-bar / 2, hl], b: [bar / 2, hl] },
    { name: "right", on: T.onR[i], v: T.rt[i], a: [-bar / 2, -hl], b: [bar / 2, -hl] },
  ];
  for (const sn of sensors) {
    const [x1, y1] = body.P(...sn.a), [x2, y2] = body.P(...sn.b);
    svgEl("line", { x1, y1, x2, y2, stroke: sn.on ? COLOR.amber : COLOR.faint, "stroke-width": sn.on ? 5 : 3, "stroke-linecap": "round" }, g);
    if (S.map.s > 90) {
      const [tx, ty] = body.P((sn.a[0] + sn.b[0]) / 2 * 0.86, (sn.a[1] + sn.b[1]) / 2 * 0.86);
      svgEl("text", { x: tx, y: ty + 3, "text-anchor": "middle", class: "marker-label", fill: sn.on ? COLOR.amber : COLOR.muted, stroke: "#fff", "stroke-width": 3, "paint-order": "stroke" }, g).textContent = sn.on ? `${sn.name} ${fmt(sn.v, 1, " mm", true)}` : `${sn.name} off tape`;
    }
  }
  svgEl("circle", { cx: SX(cx), cy: SY(cy), r: 2.5, fill: COLOR.fg }, g);
  // readout
  const skew = T.skewFB[i];
  $("#map-readout").innerHTML = `<table>
    <tr><td>time</td><td class="v">${fmt(T.t[i], 3, " s")}</td></tr>
    <tr><td style="color:${COLOR.green}">body heading, tape-corrected</td><td class="v">${deg(volley(T.hc[i]), 3)}</td></tr>
    <tr><td style="color:${COLOR.blue}">heading the firmware reported</td><td class="v">${deg(volley(T.hr[i]), 3)}</td></tr>
    <tr><td>reported minus body</td><td class="v">${deg(wrap180(T.hr[i] - T.hc[i]), 3, true)}</td></tr>
    <tr><td>skew, front and back sensors</td><td class="v">${isNum(skew) ? deg(skew, 3, true) : "not both on tape"}</td></tr>
    <tr><td>position (firmware)</td><td class="v">${fmt(cx, 3)} m, ${fmt(cy, 3)} m</td></tr>
    ${S.skew10 ? `<tr><td colspan="2" style="color:${COLOR.red}">skew ×10: angles within 2° of a tape line drawn 10 times larger</td></tr>` : ""}
  </table>`;
}
function mapLegend() {
  $("#map-legend").innerHTML = `<b style="color:${COLOR.green}">Solid green</b>: the body at its tape-corrected heading (the truth at the start and end of each rotation). <b style="color:${COLOR.blue}">Dashed blue</b>: the heading the firmware reported; the gap between them is the heading error. Bars on the body are the four tape sensors, <b style="color:${COLOR.amber}">amber</b> while on tape. The AGV is drawn to scale (157.5 in by 73.5 in, 4.00 m by 1.87 m) at the position the firmware reported. One degree moves the ends of the body by 35 mm: use "fit AGV", deep zoom or "skew ×10" to see it. Labels follow the layout figures: W waypoint (W8 is node 8, where rotation is allowed, dotted ring; W31 is node 31), P parking stall, C charger, B customer bay.`;
}

// ---------------------------------------------------------------------------------------------------------------
// parameters
// ---------------------------------------------------------------------------------------------------------------
const META = DATA.param_meta;
const sourceClass = (src) => src.split(":")[0];
const metaOf = (row) => META[sourceClass(row.source) + "." + row.key] || {};
const valueText = (row) => (row ? (row.text ? row.text : plainNumber(row.value)) : "absent");
const rowKey = (row) => row.source + "|" + row.key;
function paramOrder(rows, changedKeys) {
  const metaKeys = Object.keys(META);
  const groupOf = (row) => (changedKeys.has(rowKey(row)) ? 0 : metaOf(row).group === "stop" ? 1 : metaOf(row).group === "geometry" ? 2 : 3);
  const metaIndex = (row) => { const i = metaKeys.indexOf(sourceClass(row.source) + "." + row.key); return i < 0 ? 1e9 : i; };
  return rows.slice().sort((a, b) => groupOf(a) - groupOf(b) || (groupOf(a) < 3 ? metaIndex(a) - metaIndex(b) : 0) || a.key.localeCompare(b.key) || a.source.localeCompare(b.source)).map((row) => ({ row, group: groupOf(row) }));
}
const GROUP_TITLES = ["Differs from the baseline run", "Rotation stop and speed profile", "Geometry and sensors", "Everything else, alphabetical"];
function changedAgainst(run, base) {
  const changed = new Set();
  if (!base || base.id === run.id) return changed;
  const baseMap = new Map(base.config.map((r) => [rowKey(r), r]));
  const runMap = new Map(run.config.map((r) => [rowKey(r), r]));
  for (const [k, r] of runMap) { const b = baseMap.get(k); if (metaOf(r).ignore_in_diff) continue; if (!b || valueText(b) !== valueText(r)) changed.add(k); }
  for (const [k, b] of baseMap) if (!runMap.has(k) && !metaOf(b).ignore_in_diff) changed.add(k);
  return changed;
}
function renderParams() {
  const run = S.run, base = runById(DATA.baseline);
  const changed = changedAgainst(run, base);
  const baseMap = new Map(base.config.map((r) => [rowKey(r), r]));
  const rows = run.config.slice();
  for (const [k, b] of baseMap) if (changed.has(k) && !run.config.some((r) => rowKey(r) === k)) rows.push({ ...b, value: null, text: "", absent: true });
  const q = $("#params-search").value.trim().toLowerCase();
  const out = [];
  let group = -1;
  if (run.id === base.id) out.push(`<div class="note">This is the baseline run; the other runs are compared with it.</div>`);
  else if (!changed.size) out.push(`<div class="note">No value differs from the baseline run (${esc(base.title)}).</div>`);
  for (const { row, group: g } of paramOrder(rows, changed)) {
    const meta = metaOf(row);
    const hay = `${row.key} ${row.source} ${meta.name || ""} ${meta.meaning || ""} ${valueText(row)}`.toLowerCase();
    if (q && !hay.includes(q)) continue;
    if (g !== group) { out.push(`<div class="pgroup">${GROUP_TITLES[g]}</div>`); group = g; }
    const unit = meta.unit && !row.text ? " " + meta.unit : "";
    const b = baseMap.get(rowKey(row));
    out.push(`<div class="prow ${changed.has(rowKey(row)) ? "changed" : ""}">
      <span class="pval">${row.absent ? "absent" : esc(valueText(row)) + esc(unit)}</span>
      <div class="pname">${esc(meta.name || row.key)}</div>
      <div class="pkey">${esc(row.key)} · ${esc(row.source)}</div>
      ${changed.has(rowKey(row)) ? `<div class="pbase">baseline (${esc(base.title)}): ${b ? esc(valueText(b)) + esc(unit) : "absent"}</div>` : ""}
      <div class="pmean">${esc(meta.meaning || "Meaning not documented in the ticket notes.")}${meta.unit || row.text ? "" : " Unit not documented."}</div>
    </div>`);
  }
  $("#params-list").innerHTML = out.join("") || `<div class="note">No parameter matches.</div>`;
}
function renderParamsAll() {
  const base = runById(DATA.baseline);
  const all = new Map();
  for (const run of RUNS) for (const r of run.config) if (!all.has(rowKey(r))) all.set(rowKey(r), r);
  const differs = new Set();
  for (const [k, r] of all) {
    if (metaOf(r).ignore_in_diff) continue;
    const vals = RUNS.map((run) => valueText(run.config.find((x) => rowKey(x) === k)));
    if (new Set(vals).size > 1) differs.add(k);
  }
  const q = $("#params-all-search").value.trim().toLowerCase();
  const head = `<tr><th>Parameter</th><th>Key and source</th><th>Unit</th>${RUNS.map((r) => `<th title="${esc(r.title)}">${esc(r.id)}${r.id === base.id ? " (baseline)" : ""}</th>`).join("")}<th>Meaning</th></tr>`;
  const body = [];
  let group = -1;
  const titles = ["Differs between runs", ...GROUP_TITLES.slice(1)];
  for (const { row, group: g } of paramOrder([...all.values()], differs)) {
    const meta = metaOf(row);
    const k = rowKey(row);
    const hay = `${row.key} ${row.source} ${meta.name || ""} ${meta.meaning || ""}`.toLowerCase();
    if (q && !hay.includes(q)) continue;
    if (g !== group) { body.push(`<tr class="group"><td colspan="${RUNS.length + 4}">${titles[g]}</td></tr>`); group = g; }
    const baseVal = valueText(base.config.find((x) => rowKey(x) === k));
    const cells = RUNS.map((run) => { const v = valueText(run.config.find((x) => rowKey(x) === k)); return `<td class="num ${differs.has(k) && v !== baseVal ? "changed" : ""}">${esc(v)}</td>`; }).join("");
    body.push(`<tr><td>${esc(meta.name || row.key)}</td><td><code>${esc(row.key)}</code> · ${esc(row.source)}</td><td>${esc(row.text ? "text" : meta.unit || "not documented")}</td>${cells}<td>${esc(meta.meaning || "Meaning not documented in the ticket notes.")}</td></tr>`);
  }
  $("#params-all").innerHTML = head + body.join("");
  $("#params-all-note").textContent = `The values the firmware recorded when it started (<stem>_config.csv), so they are what it really used. Highlighted cells differ from the baseline run (${base.title}). Logger start time differs on every start and is not compared.`;
}

// ---------------------------------------------------------------------------------------------------------------
// overview
// ---------------------------------------------------------------------------------------------------------------
function overviewRotations() {
  const out = [];
  for (const run of RUNS) for (const r of run.rotations) if (!r.same_as) out.push({ run, r });
  return out;
}
function renderOverview() {
  const list = overviewRotations();
  const dupRuns = RUNS.filter((run) => run.rotations.some((r) => r.same_as));
  const ra = list.filter((x) => isRotateAction(x.r));
  $("#overview-text").innerHTML = `<p>${ra.length} rotate actions and ${list.length - ra.length} pre-turns in ${RUNS.length} logs from hito17, all rotating in place at node 8 of Pecos.
    The goal is to stop within ${GOAL_DEG}° of the tape either way. Overshoot is the decoder's <code>overshoot_angle_at_standstill</code>: the skew of the front and back tape sensors once stopped, positive when the body stopped past the tape in the direction it was turning.
    ${dupRuns.map((run) => `${esc(run.title)} repeats the recording of ${esc(runById(run.rotations.find((r) => r.same_as).same_as.run).title)}; its shared rotations are listed once, under the earlier run.`).join(" ")}</p>`;
  drawOvershootChart(ra);
  drawDurationChart(ra);
  const head = `<tr><th>Run</th><th>#</th><th>Command</th><th>Kind</th><th>Direction</th><th>What came before</th><th>Turning time</th><th>Overshoot past the tape</th><th>Coast, front wheel</th><th>Coast, back wheel</th><th>Encoder over-read</th><th>Reported minus body after</th><th>Notes</th></tr>`;
  const rows = list.map(({ run, r }) => {
    const s = r.summary, ov = s.overshoot_angle_at_standstill;
    const ovText = missedTape(r) ? `<span class="bad">off tape (decoder ${deg(ov, 2, true)})</span>` : !isNum(ov) ? "–" : isRotateAction(r) ? `<span class="${Math.abs(ov) <= GOAL_DEG ? "good" : "bad"}">${deg(ov, 2, true)}</span>` : `<span class="hint">${deg(ov, 2, true)}</span>`;
    const notes = r.flags.map((f) => f.short).join("; ");
    return `<tr class="clickable" data-run="${run.id}" data-rot="${r.number}"><td>${esc(run.id)}</td><td class="num">${r.number}</td><td>${r.command ? `<code>${esc(r.command)}</code>` : r.source === "pre_turn" ? `pre-turn, drive ${esc(r.path_edge || "")}` : "–"}</td>
      <td>${esc(r.kind)}</td><td>${directionWord(r.direction)}</td><td>${esc(r.before)}</td><td class="num">${fmt(turningTime(r), 3, " s")}</td><td class="num">${ovText}</td>
      <td class="num">${deg(s.front_turn_angle_after_zero_command, 2, true)}</td><td class="num">${deg(s.back_turn_angle_after_zero_command, 2, true)}</td>
      <td class="num">${r.correction.over_read_percent !== null ? fmt(r.correction.over_read_percent, 2, " %", true) : "–"}</td><td class="num">${deg(r.correction.lag_after, 2, true)}</td><td>${esc(notes)}</td></tr>`;
  });
  $("#overview-table").innerHTML = head + rows.join("");
  for (const tr of document.querySelectorAll("#overview-table tr.clickable")) tr.onclick = () => openRotation(tr.dataset.run, Number(tr.dataset.rot));
}
function openRotation(runId, number) {
  const run = runById(runId);
  selectRotation(run, run.rotations.find((x) => x.number === number));
  setTab("rotation");
}
function dotChart(container, groups, opts) {
  // groups: [{label, points:[{y, color, shape, title, onclick, clipped}]}]
  container.innerHTML = "";
  const W = container.clientWidth || 600, H = opts.height || 300, m = { l: 56, r: 12, t: 12, b: 64 };
  const svg = svgEl("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}` }, container);
  const pw = W - m.l - m.r, ph = H - m.t - m.b;
  const [lo, hi] = opts.y;
  const Y = (v) => m.t + (1 - (v - lo) / (hi - lo)) * ph;
  const yTicks = niceTicks(lo, hi, 6), yDigits = tickDigits(yTicks);
  for (const v of yTicks) {
    svgEl("line", { x1: m.l, x2: m.l + pw, y1: Y(v), y2: Y(v), stroke: COLOR.grid }, svg);
    svgEl("text", { x: m.l - 6, y: Y(v) + 3.5, "text-anchor": "end", class: "tick" }, svg).textContent = v.toFixed(yDigits);
  }
  svgEl("text", { x: 12, y: m.t + ph / 2, "text-anchor": "middle", class: "axis-label", transform: `rotate(-90 12 ${m.t + ph / 2})` }, svg).textContent = opts.yLabel;
  for (const h of opts.hlines || []) {
    svgEl("line", { x1: m.l, x2: m.l + pw, y1: Y(h.y), y2: Y(h.y), stroke: h.color, "stroke-dasharray": "6 4", "stroke-width": 1.4 }, svg);
    svgEl("text", { x: m.l + pw - 4, y: Y(h.y) - 4, "text-anchor": "end", class: "marker-label", fill: h.color }, svg).textContent = h.label;
  }
  const gw = pw / groups.length;
  groups.forEach((g, gi) => {
    const x0 = m.l + gi * gw;
    if (gi) svgEl("line", { x1: x0, x2: x0, y1: m.t, y2: m.t + ph, stroke: COLOR.borderSoft }, svg);
    const lines = g.label.split("\n");
    lines.forEach((line, li) => { svgEl("text", { x: x0 + gw / 2, y: m.t + ph + 16 + li * 13, "text-anchor": "middle", class: "marker-label" }, svg).textContent = line; });
    g.points.forEach((p, pi) => {
      const x = x0 + gw * (0.2 + (0.6 * (pi + 0.5)) / Math.max(g.points.length, 1));
      const yv = Math.max(lo, Math.min(hi, p.y)), y = Y(yv);
      let mark;
      if (p.clipped) {
        mark = svgEl("path", { d: `M${x - 6} ${y + 8} L${x} ${y - 2} L${x + 6} ${y + 8} Z`, fill: p.color }, svg);
        svgEl("text", { x: x + 8, y: y + 8, class: "marker-label", fill: p.color }, svg).textContent = p.clippedLabel;
      } else if (p.shape === "square") mark = svgEl("rect", { x: x - 4.5, y: y - 4.5, width: 9, height: 9, fill: p.color, stroke: "#fff" }, svg);
      else mark = svgEl("circle", { cx: x, cy: y, r: 5, fill: p.color, stroke: "#fff" }, svg);
      mark.style.cursor = "pointer";
      svgEl("title", {}, mark).textContent = p.title;
      mark.addEventListener("click", p.onclick);
    });
  });
  if (opts.legend) {
    let lx = m.l;
    for (const item of opts.legend) {
      const ly = H - 10;
      if (item.shape === "square") svgEl("rect", { x: lx, y: ly - 8, width: 9, height: 9, fill: item.color }, svg);
      else svgEl("circle", { cx: lx + 4.5, cy: ly - 3.5, r: 5, fill: item.color }, svg);
      const t = svgEl("text", { x: lx + 13, y: ly, class: "marker-label" }, svg);
      t.textContent = item.label;
      lx += 22 + item.label.length * 5.6;
    }
  }
}
function shortRun(run) { return run.title.split(":")[0]; }
function drawOvershootChart(ra) {
  const groups = RUNS.filter((run) => ra.some((x) => x.run === run)).map((run) => ({
    label: `${shortRun(run)}\n${fmt(run.values.turn_min_rate, 0)} °/s final rate`,
    points: ra.filter((x) => x.run === run).map(({ r }) => {
      const missed = missedTape(r);
      const v = missed ? overshootEstimate(r) : r.summary.overshoot_angle_at_standstill;
      return { y: v, color: missed ? COLOR.red : Math.abs(v) <= GOAL_DEG ? COLOR.green : COLOR.amber, shape: r.kind === "half-turn" ? "square" : "circle",
        clipped: missed, clippedLabel: missed ? `rotation ${r.number} missed the tape, about ${fmt(v, 0)}° past` : "",
        title: `${run.id} rotation ${r.number}: ${r.command || ""} ${r.kind}, ${r.before}, ${missed ? "off tape" : deg(v, 2, true)}`, onclick: () => openRotation(run.id, r.number) };
    }),
  }));
  dotChart($("#chart-overshoot"), groups, {
    y: [-0.1, 1.3], digits: 1, yLabel: "overshoot past the tape (°)", height: 300,
    hlines: [{ y: GOAL_DEG, label: `goal ${GOAL_DEG}°`, color: COLOR.green }],
    legend: [{ label: "quarter-turn", color: COLOR.fg2 }, { label: "half-turn", color: COLOR.fg2, shape: "square" }, { label: "red triangle: missed the tape (off the chart)", color: COLOR.red, shape: "square" }],
  });
}
function drawDurationChart(ra) {
  const groups = [];
  for (const run of RUNS) for (const kind of ["quarter-turn", "half-turn"]) {
    const pts = ra.filter((x) => x.run === run && x.r.kind === kind && !missedTape(x.r));
    if (!pts.length) continue;
    groups.push({
      label: `${shortRun(run)}\n${kind}s, ${fmt(run.values.turn_min_rate, 0)} °/s`,
      points: pts.map(({ r }) => ({ y: turningTime(r), color: r.before === "after a drive" ? COLOR.sky : r.before === "after a rotation" ? COLOR.amber : COLOR.violet, shape: "circle",
        title: `${run.id} rotation ${r.number}: ${r.command || ""}, ${r.before}, ${fmt(turningTime(r), 2, " s")}`, onclick: () => openRotation(run.id, r.number) })),
    });
  }
  const all = groups.flatMap((g) => g.points.map((p) => p.y));
  dotChart($("#chart-duration"), groups, {
    y: [0, Math.ceil(Math.max(...all) / 10) * 10 + 5], digits: 0, yLabel: "turning time (s)", height: 300,
    legend: [{ label: "after a drive", color: COLOR.sky }, { label: "after a rotation (starts at the final rate)", color: COLOR.amber }, { label: "first in the log", color: COLOR.violet }],
  });
}

// ---------------------------------------------------------------------------------------------------------------
// time control
// ---------------------------------------------------------------------------------------------------------------
let playToken = 0, lastFrame = null;
function setTime(t) {
  const T = ticksOf(S.run, S.rot);
  S.t = Math.max(T.t[0], Math.min(T.t[T.n - 1], t));
  const slider = $("#t-slider");
  slider.value = S.t;
  const i = indexAt(T, S.t);
  const phase = PHASE_NAMES[T.ph[i]];
  $("#t-readout").textContent = `t = ${fmt(S.t, 2, " s")}   tick ${T.k[i]}   ${phase}`;
  if (plots) for (const p of Object.values(plots)) p.setCursor(S.t);
  mapDrawDynamic();
  clearTimeout(setTime.hashTimer);
  setTime.hashTimer = setTimeout(writeHash, 300);
}
function play() {
  const T = ticksOf(S.run, S.rot);
  if (S.t >= T.t[T.n - 1] - 1e-6) setTime(T.t[0]);
  S.playing = true; $("#t-play").textContent = "pause"; lastFrame = null;
  const token = ++playToken;
  // A timer rather than animation frames: frames stop in a hidden or embedded page. Time advances by the real
  // elapsed time, so a slow timer only makes playback coarser, not slower.
  const next = () => setTimeout(() => step(performance.now()), 30);
  const step = (now) => {
    if (!S.playing || token !== playToken) return;
    if (lastFrame !== null) {
      const t = S.t + ((now - lastFrame) / 1000) * S.speed;
      setTime(t);
      if (t >= T.t[T.n - 1]) { stop(); return; }
    }
    lastFrame = now;
    next();
  };
  next();
}
function stop() { S.playing = false; playToken++; $("#t-play").textContent = "play"; }
function stepTick(dir) {
  stop();
  const T = ticksOf(S.run, S.rot);
  const i = indexAt(T, S.t);
  setTime(T.t[Math.max(0, Math.min(T.n - 1, i + dir))]);
}

// ---------------------------------------------------------------------------------------------------------------
// render a rotation
// ---------------------------------------------------------------------------------------------------------------
function renderRotation(t) {
  const T = ticksOf(S.run, S.rot);
  const slider = $("#t-slider");
  slider.min = T.t[0]; slider.max = T.t[T.n - 1]; slider.step = 0.001;
  S.t = isNum(t) ? t : 0;
  renderRunSummary();
  renderFacts();
  renderParams();
  renderPlots();
  if (!S.mapFitted) { mapFit("node"); S.mapFitted = true; } else mapDrawAll();
  setTime(S.t);
}
function resizeAll() {
  const wrap = $("#map-wrap");
  MAP.W = wrap.clientWidth; MAP.H = wrap.clientHeight;
  MAP.svg.setAttribute("viewBox", `0 0 ${MAP.W} ${MAP.H}`);
  if (S.map) mapDrawAll();
  if (plots && S.tab === "rotation") renderPlots();
}

function init() {
  const t = readHash();
  plots = {
    heading: new Plot($("#plot-heading"), { id: "heading", title: "Heading: target, reported and tape-corrected", hint: "wheel zooms time, double click resets, drag moves the cursor, hover a marker label for its full text", height: 270, top: 6, onZoom: zoomPlot }),
    rate: new Plot($("#plot-rate"), { id: "rate", title: "Turn rate: commanded against measured", height: 200, strip: true, onZoom: zoomPlot }),
    tape: new Plot($("#plot-tape"), { id: "tape", title: "Tape reading near the stop (zoomed)", height: 250, y2: true, onZoom: zoomPlot }),
  };
  mapInit();
  mapLegend();
  fillRunSelect(); fillRotSelect();
  $("#run-select").onchange = (e) => { const run = runById(e.target.value); selectRotation(run, defaultRotation(run)); };
  $("#rot-select").onchange = (e) => selectRotation(S.run, S.run.rotations.find((r) => r.number === Number(e.target.value)));
  for (const b of document.querySelectorAll(".tabs button")) b.onclick = () => setTab(b.dataset.tab);
  $("#t-slider").addEventListener("input", (e) => { stop(); setTime(Number(e.target.value)); });
  $("#t-play").onclick = () => (S.playing ? stop() : play());
  $("#t-prev").onclick = () => stepTick(-1);
  $("#t-next").onclick = () => stepTick(1);
  $("#t-first").onclick = () => { stop(); setTime(-1e9); };
  $("#t-last").onclick = () => { stop(); setTime(1e9); };
  $("#t-speed").onchange = (e) => { S.speed = Number(e.target.value); };
  $("#params-search").addEventListener("input", renderParams);
  $("#params-all-search").addEventListener("input", renderParamsAll);
  $("#params-toggle").onclick = () => {
    S.paramsOpen = !S.paramsOpen;
    $("#tab-rotation").classList.toggle("params-closed", !S.paramsOpen);
    $("#params-toggle").textContent = S.paramsOpen ? "hide" : "show";
    resizeAll();
  };
  document.addEventListener("keydown", (e) => {
    const tag = (e.target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "select" || tag === "textarea") return;
    if (e.key === " ") { e.preventDefault(); if (S.tab === "rotation") (S.playing ? stop() : play()); }
    else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      const list = S.run.rotations, i = list.indexOf(S.rot) + (e.key === "ArrowRight" ? 1 : -1);
      if (i >= 0 && i < list.length) selectRotation(S.run, list[i]);
    } else if (e.key === ",") stepTick(-1);
    else if (e.key === ".") stepTick(1);
  });
  new ResizeObserver(() => resizeAll()).observe($("#centre"));
  resizeAll();
  renderRotation(t);
  setTab(S.tab);
}
init();
