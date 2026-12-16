"""Job-expansion figures: the Plan() loop, the building-block matrix and one 2D scenario per job type.

Every per-job figure has the same four parts so they can be compared side by side:
  map      the garage as working_state sees it when the job function starts (Pecos YAML geometry,
           hypothetical occupancy). Arrows are *intent* only: job expansion plans no paths.
  request  the SchedulerJob fields the function reads and the job_index it receives.
  events   the ScheduleEvents added to ctx->event_dag, in creation order, with every edge the
           method adds and the helper that added it (ChainAfterLastEntityEvent = same asset,
           OrderAfterJobLeafEvents = earlier leaf of the same job, OrderAfterBayAndChargerEvents = tray
           into a bay/VECS waits for that resource's last event).
  steps    the function body as numbered steps, each with what happens in this example.
"""
from __future__ import annotations

import math
import re

from components import (EVENT_COLOR, chip, code_panel, connect, event_box, frame, label_pill, note, num_badge)
from facility import Map, NODES, EDGES, STALL_L, STALL_W, C_BAY, Scene
import snapshot
from registry import figure
from svgkit import BBox, Doc, text_width, wrap, pts_to_path
from theme import S, T

DOC1 = "01-software-background.html"
TRAY, AGV, BAYC, VECS = T.amber, T.green, T.violet, T.pink
LEAF_COL = T.fg2
QA_X, QA_Y = (20.4, 46.4), (15.3, 25.2)
FULL_X, FULL_Y = (20.4, 46.4), (6.9, 25.2)
W = 1120
TABLE_W = 980   # job figures: width of the function table, right of the map
ENT_COL = {"tray": TRAY, "agv": AGV, "bay": BAYC, "vecs": VECS}

# Animation of the per-job figures: step 0 is the request, step r + 1 is row r of the function table.
# job_figure fills _EV_STEP (event number -> step that creates it) before the map is drawn, so the
# numbered map marks (intent arrows, bay events) appear with their event.
_EV_STEP: dict = {}
# After the planning rows, job_figure appends "Playing the plan" steps that execute the events on the map.
# _PLAN_END = last planning step while a job figure is drawn (map previews end there); _JOB = state of the
# job figure being drawn (scene, registered bay / VECS state chips).
_PLAN_END = None
_JOB: dict = {}


class _maybe_at:
    """`with _maybe_at(d, n):` = `with d.at(step of event n)` while a job figure is being drawn.
    until=True ends it at the last planning step (map previews that the playback replaces)."""
    def __init__(self, d, n, until=False):
        last = _PLAN_END if until else None
        self.cm = d.at(_EV_STEP[n], last) if n in _EV_STEP else (d.at(0, last) if last is not None else None)

    def __enter__(self):
        if self.cm:
            self.cm.__enter__()

    def __exit__(self, *a):
        if self.cm:
            self.cm.__exit__(*a)


# --------------------------------------------------------------------------------------
# small drawing helpers
# --------------------------------------------------------------------------------------

def bay_pill(d: Doc, m: Map, nid: int, text: str, color=C_BAY, below=False):
    """Bay label above (or below) the bay. In a job figure a state label ("B21 READY_TO_INSERT ...") is
    registered instead and drawn by job_figure with the state the playback steps give it."""
    if _JOB and color == C_BAY and re.match(r"B\d+ [A-Z_]+", text):
        _JOB["marks"].append(("bay", nid, text, below))
        return
    _bay_pill(d, m, nid, text, color, below)


def _bay_pill(d, m, nid, text, color=C_BAY, below=False):
    x, y = m.P(nid)
    off = (STALL_W + 0.9) * m.s / 2 + 12
    label_pill(d, x, y + off if below else y - off, text, color=color, bg=T.bg_deep, border=color, size=10.5)


def ghost(d: Doc, m: Map, nid, text: str, color=TRAY):
    x, y = m.P(nid)
    w, h = (STALL_L - 0.5) * m.s, (STALL_W - 0.32) * m.s
    d.rect(x - w / 2, y - h / 2, w, h, rx=6, fill="none", stroke=color, sw=1.3, dash="5 4", layer="main")
    if text:
        d.text(x, y + 1, text, size=10.5, family="mono", fill=color, anchor="middle", halo=T.bg_deep, halo_w=3)


def vecs_mark(d: Doc, m: Map, nid: int, text: str):
    """Hypothetical VECS charger drawn on a parking stall (Pecos has no EV-charge node)."""
    x, y = m.P(nid)
    w, h = STALL_L * m.s - 3, STALL_W * m.s - 3
    d.rect(x - w / 2, y - h / 2, w, h, rx=4, fill="none", stroke=VECS, sw=2, dash="6 3", layer="under")
    if _JOB:
        _JOB["marks"].append(("vecs", nid, text, False))
        return
    _vecs_text(d, m, nid, text)


def _vecs_text(d, m, nid, text):
    x, y = m.P(nid)
    h = STALL_W * m.s - 3
    d.text(x, y - h / 2 - 11, text, size=10.5, family="mono", weight=600, fill=VECS, anchor="middle",
           halo=T.bg_deep, halo_w=3, layer="labels")


def odp_area(d: Doc, m: Map, nid: int, text: str, color=T.red):
    """Illustrative BAY_ODP collision area: the bay plus the apron on its garage side."""
    x, y = m.P(nid)
    x0, x1 = x - STALL_L * m.s / 2 + 4, x + (STALL_L / 2 + 3.4) * m.s
    h = (STALL_W + 1.6) * m.s
    m.clip()
    d.rect(x0, y - h / 2, x1 - x0, h, rx=10, fill=T.tint(color, 0.06, T.bg_deep), stroke=color, sw=1.4,
           dash="3 3", layer="under")
    m.unclip()
    d.text(x1 - 6, y + h / 2 - 10, text, size=10.5, family="mono", fill=color, anchor="end", halo=T.bg_deep,
           halo_w=3)


def intent(d: Doc, m: Map, src, dst, num, color, **kw):
    """Curved 'intent' arrow (no path is planned at this stage). dst=None -> arrow to a '?' bubble.
    In an animated job figure it appears at the step that creates event `num`."""
    with _maybe_at(d, num, until=True):
        _intent(d, m, src, dst, num, color, **kw)


def _intent(d: Doc, m: Map, src, dst, num, color, *, bend=0.18, q_off=(0, -40), src_off=(0, 0), dst_off=(0, 0),
            num_t=0.5, dash="7 5"):
    k = m.s / 21
    q_off, src_off, dst_off = [(a * k, b * k) for a, b in (q_off, src_off, dst_off)]
    x0, y0 = m.P(src)
    x0, y0 = x0 + src_off[0], y0 + src_off[1]
    if dst is None:
        x1, y1 = x0 + q_off[0], y0 + q_off[1]
    else:
        x1, y1 = m.P(dst)
        x1, y1 = x1 + dst_off[0], y1 + dst_off[1]
    L = math.hypot(x1 - x0, y1 - y0) or 1
    nx, ny = -(y1 - y0) / L, (x1 - x0) / L
    cx, cy = (x0 + x1) / 2 + nx * bend * L, (y0 + y1) / 2 + ny * bend * L
    end_cut = 16 if dst is None else 6
    # shorten the end so the arrowhead tip sits at the target
    tx, ty = x1 - (x1 - cx) / math.hypot(x1 - cx, y1 - cy) * end_cut, y1 - (y1 - cy) / math.hypot(x1 - cx, y1 - cy) * end_cut
    hb = 12
    bx, by = tx - (tx - cx) / math.hypot(tx - cx, ty - cy) * hb * 0.8, ty - (ty - cy) / math.hypot(tx - cx, ty - cy) * hb * 0.8
    pd = f"M{x0:.1f} {y0:.1f} Q{cx:.1f} {cy:.1f} {bx:.1f} {by:.1f}"
    bb = BBox(min(x0, x1, cx), min(y0, y1, cy), max(x0, x1, cx), max(y0, y1, cy))
    d.path(pd, stroke=T.bg_deep, sw=7, layer="over", bbox=bb)
    d.path(pd, stroke=color, sw=3, dash=dash, layer="over", bbox=bb)
    d.arrowhead((tx, ty), (cx, cy), kind="filled", color=color, size=hb, layer="over")
    if dst is None:
        d.circle(x1, y1, 13, fill=T.bg_deep, stroke=color, sw=2, layer="top")
        d.text(x1, y1 + 0.5, "?", size=15, family="mono", weight=700, fill=color, anchor="middle", layer="top")
    t = num_t
    px = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1
    py = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t * t * y1
    num_badge(d, px, py, num, color, r=11)


def agv_intent(d, m, src, dst, num, *, bend=0.15, src_off=(0, 0), dst_off=(0, 0), num_t=0.5):
    intent(d, m, src, dst, num, AGV, bend=bend, src_off=src_off, dst_off=dst_off, num_t=num_t, dash="3 4")


def state_tag(d: Doc, m: Map, nid, text, color):
    x, y = m.P(nid)
    label_pill(d, x, y, text, color=color, bg=T.bg_deep, border=color, size=10.5)


# --------------------------------------------------------------------------------------
# right column: request card + event column with rule-labelled edges
# --------------------------------------------------------------------------------------

def request_card(d: Doc, x, y, w, rows, *, title="Request"):
    pad = 14
    kw = max(text_width(k, 11, "mono") for k, _ in rows) + 14
    lines = []
    for k, v in rows:
        vl = wrap(v, w - 2 * pad - kw, 11.5, "mono")
        lines.append((k, vl))
    h = pad * 2 + 22 + sum(len(v) for _, v in lines) * 17
    d.rect(x, y, w, h, rx=10, fill=T.tint(T.sky, 0.06, T.bg), stroke=T.tint(T.sky, 0.5, T.bg), sw=1.2)
    d.text(x + pad, y + pad + 6, title, size=12.5, weight=600, fill=T.sky)
    yy = y + pad + 30
    for k, vl in lines:
        d.text(x + pad, yy, k, size=11, family="mono", fill=T.muted)
        for j, v in enumerate(vl):
            d.text(x + pad + kw, yy + j * 17, v, size=11.5, family="mono", fill=T.fg)
        yy += 17 * len(vl)
    return BBox(x, y, x + w, y + h)


# edge style per helper: chain = ChainAfterLastEntityEvent, leaf = OrderAfterJobLeafEvents,
# bay = OrderAfterBayAndChargerEvents
EDGE_STYLE = {"chain": (None, 1.8), "leaf": ("5 4", 1.5), "bay": ("2 4", 1.8)}


def event_column(d: Doc, x, y, events, edges, *, bw=290, gap=40, lane_x0=None):
    """events: list of (kind, text, job, style); numbered 1..n.
    edges: (i, j, rule, entity_or_color, label) with 1-based indices."""
    boxes = []
    yy = y
    for i, ev in enumerate(events):
        kind, text, job, style = ev[:4]
        sub = ev[4] if len(ev) > 4 else None
        k = f"{kind} · job {job}" if job is not None else kind
        with _maybe_at(d, i + 1):
            b = event_box(d, x, yy, k, text, n=i + 1, w=bw, style=style, size=11.5, sub=sub)
            if i + 1 in _EV_STEP:           # a "new" ring only while it is being added
                with d.only(_EV_STEP[i + 1]):
                    d.rect(b.x0 - 5, b.y0 - 5, b.w + 10, b.h + 10, rx=11, fill="none", stroke=T.sky, sw=1.8,
                           dash="3 3")
        boxes.append(b)
        yy = b.y1 + gap
    lane_x0 = lane_x0 or x + bw + 34
    lanes_used = []
    adj_count = {}
    for (i, j, rule, ent, *lab) in edges:
        _cm = d.at(max(_EV_STEP.get(i, 0), _EV_STEP.get(j, 0))) if (i in _EV_STEP or j in _EV_STEP) else None
        if _cm:
            _cm.__enter__()
        _edge(d, boxes, i, j, rule, ent, lab, lanes_used, adj_count, lane_x0)
        if _cm:
            _cm.__exit__(None, None, None)
    return boxes


def _edge(d, boxes, i, j, rule, ent, lab, lanes_used, adj_count, lane_x0):
    if True:
        a, b = boxes[i - 1], boxes[j - 1]
        col = ENT_COL.get(ent, ent) if rule != "leaf" else LEAF_COL
        dash, sw = EDGE_STYLE[rule]
        text = lab[0] if lab else None   # leaf edges carry no pill unless one is given
        if j == i + 1:
            k = adj_count.get(i, 0)
            adj_count[i] = k + 1
            xx = a.x0 + 46 + k * 92
            connect(d, [(xx, a.y1), (xx, b.y0)], kind="flow", color=col, size=8, sw=sw, dash=dash)
            if text:
                label_pill(d, xx + 8, (a.y1 + b.y0) / 2, text, color=col, size=10, anchor="start", bg=T.bg)
        else:
            lane = 0
            while any(l == lane and not (j <= s0 or i >= s1) for (l, s0, s1) in lanes_used):
                lane += 1
            lanes_used.append((lane, i, j))
            lx = lane_x0 + lane * 44
            ya, yb = a.cy - 6, b.cy + 6
            connect(d, [(a.x1, ya), (lx, ya), (lx, yb), (b.x1, yb)], kind="flow", color=col, size=8, sw=sw,
                    dash=dash, radius=7)
            if text:
                label_pill(d, lx, (ya + yb) / 2, text, color=col, size=10, bg=T.bg)


# --------------------------------------------------------------------------------------
# step table
# --------------------------------------------------------------------------------------

REPLAY = ("Make a scratch copy of the request's garage and apply every event already in the DAG, so the function "
          "sees the garage as earlier jobs will leave it. A replay that fails fails the job.")
# the replay row's code, shared by every job function
RE_CODE = "working_state =\n  ComputeStateAfterPlannedEvents(ctx);\n// initial_state + event_dag.ApplyEventsTo"
GENERAL = {
"40_job_move_agv": [
    REPLAY,
    "Look the AGV up in the scratch garage; a missing or disabled AGV cannot be moved.",
    "If the AGV already stands at the destination pose, succeed without adding anything.",
    "An AGV carrying a tray moves the tray with it: the destination is converted to the tray's heading, a tray "
    "with a car takes the node's retrieval heading, and the AGV's destination follows the tray.",
    "Check that the AGV's destination exists in the graph and is not kept out for its footprint (empty or "
    "carrying a tray).",
    "An AGV without a tray gets one AgvMove, chained after the AGV's previous event (AddChainedEvent).",
    "An AGV carrying a tray gets a TrayMove with this AGV already assigned, chained after the tray's previous "
    "event (AddChainedEvent).",
    "Make the new event wait for any earlier events of the same job (OrderAfterJobLeafEvents).",
],
"41_job_repark_tray": [
    "A repark needs at least a tray or a destination; with neither there is nothing to plan.",
    REPLAY,
    "Look the tray up in the scratch garage, so a tray an earlier job moved is seen where that move leaves it. "
    "Unknown or disabled trays are rejected.",
    "A tray on a VECS that is charging must stop charging first; the stop is chained after the VECS's previous "
    "event. Any other non-ready VECS state fails the job.",
    "Only when the job allows the reciprocal heading and the destination is a plain parking node: a loaded tray "
    "faces the node's retrieval heading so a later retrieve is fast; an empty tray keeps its heading if that fits. "
    "Otherwise the commanded heading is kept.",
    "If the tray is already at the destination pose, succeed without a move.",
    "Reject destinations that are a VECS not ready to charge, not in the graph, kept out for this tray, or a "
    "disabled bay.",
    "Create the TrayMove, add it to the DAG and chain it after this tray's previous event (AddChainedEvent).",
    "If the destination is a bay or VECS, also wait for that resource's last event (OrderAfterBayAndChargerEvents).",
    "Make the move wait for earlier events of the same job (OrderAfterJobLeafEvents).",
],
"42_job_retrieve": [
    REPLAY,
    "Find the car. A car that does not exist cannot be retrieved.",
    "The car's node must not be kept out for its size.",
    "A car on a charging VECS must stop charging first (chained after the VECS's previous event); a VECS in "
    "another busy state means 'try later' (is_retryable).",
    "Choose a bay: walk the layout's bay list from the back, skip unusable bays, take the first one already in "
    "retrieve mode, else remember the first one in insert mode or with a car inserted.",
    "No usable bay: fail and ask Dispatch to keep the job for later (is_retryable).",
    "If the chosen bay is not in retrieve mode yet, add the transition that switches it, on the layout's "
    "retrieve floor, chained after the bay's previous event (AddChainedEvent).",
    "If a tray already occupies the bay, plan it out of the bay; its destination is left for tray assignment.",
    "Plan the car's tray into the bay, turned so the car faces the right way.",
    "Add the hand-over: the bay processes the retrieve once the tray is in.",
    "Report success.",
],
"43_job_insert": [
    REPLAY,
    "The bay must exist and be enabled.",
    "There must be a tray in the bay, and it must carry a car: that is what is being inserted.",
    "Only these two bay states are accepted; anything else needs a different transition first.",
    "Make the tray reachable from the garage side: for a bay that awaits the insert job, add a retrieve-mode "
    "transition on its retrieve floor.",
    "Plan the loaded tray out of the bay; where it parks is decided by tray assignment.",
    "Chain the tray's departure into the bay's events too, so it is ordered with every other job's events on "
    "this bay.",
    "Report success.",
    "Context, not this function: Plan() asks Dispatch for a refill job after the insert expands, and for a "
    "clean-garage job if it fails.",
],
"44_job_ready_for_insert": [
    REPLAY,
    "Only a bay in retrieve mode can be prepared for the next insert.",
    "Work out the bay's inbound pose and whether a tray is already inside.",
    "A car in the bay that asked for charging is sent to a VECS first.",
    "Empty bay, or a bay holding a car: plan 'any empty tray -> this bay'. The tray is left blank for now. A car "
    "that did not ask for charging is moved later, as a blocking tray.",
    "Bay already holds an empty tray: nothing to move.",
    "Try to fill the blank early: replay the DAG again and pick the nearest empty tray for this job's "
    "'? -> bay' moves. If none is found, leave it for tray assignment.",
    "Switch the bay to insert mode after the tray is in.",
    "Report success.",
],
"45_job_ready_for_retrieve": [
    REPLAY,
    "Only a bay in insert or retrieve mode can be prepared for retrieval.",
    "A bay in insert mode is switched to retrieve mode first.",
    "Check whether a tray sits in the bay.",
    "A car in the bay that asked for charging goes to a VECS.",
    "Any other tray is moved out of the bay, destination left for tray assignment.",
    "Report success. No final transition: the bay stays in retrieve mode.",
],
"46_job_clean_garage": [
    REPLAY,
    "Only the first successful job of a request moves AGVs under trays (MoveAgvsUnderTrays): ask "
    "FindAgvArrangementUnderTrays (motion_planner) for one pose under a tray per AGV, unassignable AGVs excluded.",
    "If no arrangement exists, the job fails.",
    "Add one AgvMove per AGV that is not already under its tray, chained per AGV (and per bay when the pose is in a bay), and "
    "apply it to the scratch garage; a move that cannot be applied fails the job.",
    "Find trays left standing on waypoints by an earlier tier-2 stash.",
    "Plan each of them back into parking; destination left for tray assignment. Failures are only logged.",
    "Report success.",
],
"47_job_rebalance_garage": [
    REPLAY,
    "Ask which bays should switch to insert mode and which to retrieve mode, given the target fraction of "
    "insert-ready bays ('Bays, VECS and VRCs').",
    "Run the READY_FOR_INSERT recipe for each bay that should accept cars, under this job's index.",
    "Run the READY_FOR_RETRIEVE recipe for each bay that should hand cars out, under this job's index.",
    "Report success; failures of individual bays are only logged.",
],
"48_job_charge_agv": [
    REPLAY,
    "The AGV must exist and be enabled.",
    "An AGV already on a charger, facing the charger's inbound heading, needs nothing. Fixed in PR #1018: the "
    "inbound heading is now wrapped, so such an AGV is recognised instead of being sent to another charger.",
    "An AGV in a bay that is in insert mode is trapped: switch the bay to retrieve mode first and apply that to "
    "the scratch garage. Any bay state other than these two fails the job.",
    "Cost every charger with no AGV on it by travel time, using a path search that avoids current obstacles; keep "
    "the cheapest.",
    "No reachable free charger: fail with a warning about the battery.",
    "Drive the AGV to the chosen charger (reuses ExpandAgvMoveJob).",
    "If the AGV was trapped, put the bay back into insert mode (reuses ExpandBayTransitionJob).",
],
"49_job_bay_transition": [
    REPLAY,
    "The bay must exist and be enabled.",
    "The bay's ODP collision area must be clear of AGVs and trays in the scratch garage.",
    "Insert mode can only be entered from retrieve mode.",
    "Retrieve mode needs a floor (the bay's first system floor) and starts from insert mode or a car inserted.",
    "Any other command is rejected.",
    "Add the bay transition, chained after the bay's previous event (AddChainedEvent) and ordered after earlier "
    "events of the job (OrderAfterJobLeafEvents).",
],
"50_job_charge_payload": [
    REPLAY,
    "Find the car and the tray it is on.",
    "If the tray already sits on an EV charging node whose VECS is ready, no move is needed.",
    "Otherwise search for a reachable VECS spot with the parking search of tray assignment (FindTrayParkingPlan).",
    "The search must have found a node, and that node must have a VECS (an EV_CHARGE node).",
    "Plan the tray onto the VECS (reuses ExpandReparkTrayJob).",
    "Start charging once the tray is there.",
],
}


TAG_COL = {"ok": T.green, "skip": T.faint, "fail": T.red, "event": T.sky, "edge": T.fg2, "call": T.teal,
           "note": T.amber}


def step_table(d: Doc, x, y, w, steps, *, title="The function, step by step", animate=False,
               code_header="code (job_expansion.cpp)"):
    """steps: (code, general, scenario, tag_text, tag_kind). Returns bottom y."""
    c0, c4 = 34, 132
    rest = w - c0 - c4
    c1, c2 = 0.36 * rest, 0.34 * rest
    c3 = rest - c1 - c2
    d.text(x, y, title, size=13.5, weight=600, fill=T.fg)
    hy = y + 24
    xs = [x + c0, x + c0 + c1 + 10, x + c0 + c1 + c2 + 16, x + c0 + c1 + c2 + c3 + 12]
    for cx, lab in zip(xs, [code_header, "what the step does, in general", "in this example",
                            "result"]):
        d.text(cx, hy, lab, size=10.5, family="mono", weight=600, fill=T.muted, letter_spacing=0.4)
    yy = hy + 14
    for r, (code, gen, scen, tag, kind) in enumerate(steps):
        cl = []
        for part in code.split("\n"):
            cl += wrap(part, c1 - 12, 10.5, "mono")
        gl = wrap(gen, c2 - 14, 11, "sans")
        sl = wrap(scen, c3 - 14, 11, "sans")
        tl = wrap(tag, c4 - 20, 10.5, "mono") if tag else []
        n = max(len(cl), len(gl), len(sl), len(tl), 1)
        h = 12 + n * 15.5
        if r % 2 == 0:
            d.rect(x, yy, w, h, rx=5, fill=T.tint(T.card, 0.55, T.bg), layer="bg")
        if animate:
            with d.only(r + 1):
                d.rect(x - 3, yy - 1, w + 6, h + 2, rx=6, fill=T.tint(T.sky, 0.12, T.bg), stroke=T.sky, sw=1.6,
                       layer="bg")
        num_badge(d, x + 15, yy + 14, r + 1, T.tint(T.fg2, 0.85, T.bg), r=10)
        for j, ln in enumerate(cl):
            d.text(xs[0], yy + 14 + j * 15.5, ln, size=10.5, family="mono", fill=T.fg2)
        for j, ln in enumerate(gl):
            d.text(xs[1], yy + 14 + j * 15.5, ln, size=11, fill=T.fg2)
        for j, ln in enumerate(sl):
            d.text(xs[2], yy + 14 + j * 15.5, ln, size=11, fill=T.fg if kind != "skip" else T.muted)
        if tag:
            col = TAG_COL.get(kind, T.fg2)
            for j, ln in enumerate(tl):
                label_pill(d, xs[3], yy + 14 + j * 18, ln, color=col, size=10.5, anchor="start",
                           bg=T.tint(col, 0.12, T.bg), border=T.tint(col, 0.6, T.bg))
        yy += h + 2
    return yy


def notes_row(d: Doc, x, y, w, items, gap=18):
    n = len(items)
    cw = (w - gap * (n - 1)) / n
    bot = y
    for i, (title, text, acc) in enumerate(items):
        b = note(d, x + i * (cw + gap), y, cw, text, title=title, accent=acc)
        bot = max(bot, b.y1)
    return bot


REGIONS = {"qa": (QA_X, QA_Y), "full": (FULL_X, FULL_Y), "mid": (FULL_X, (9.2, 25.2))}


# --------------------------------------------------------------------------------------
# "Playing the plan": the job's events executed on the map, derived from the event texts
# --------------------------------------------------------------------------------------

_ADJ: dict = {}
for _a, _b in EDGES:
    _ADJ.setdefault(_a, []).append(_b)
    _ADJ.setdefault(_b, []).append(_a)


def _dist(a, b):
    return math.hypot(NODES[a].x - NODES[b].x, NODES[a].y - NODES[b].y)


def graph_route(a, b, blocked=()):
    """Shortest walk a -> b on the Pecos graph (Euclidean edge length). Bays and chargers are end points
    only; nodes in `blocked` (other trays, for a loaded AGV) cannot be passed. None if unreachable."""
    import heapq
    best, prev, pq = {a: 0.0}, {}, [(0.0, a)]
    while pq:
        c, u = heapq.heappop(pq)
        if u == b:
            break
        if c > best[u] + 1e-9 or (u != a and NODES[u].type in ("Bay", "AgvCharge")):
            continue
        for v in _ADJ.get(u, []):
            if v in blocked and v != b:
                continue
            nc = c + _dist(u, v) + (1.0 if NODES[v].type == "Parking" and v != b else 0.0)   # prefer aisles
            if nc < best.get(v, 1e18) - 1e-9:
                best[v], prev[v] = nc, u
                heapq.heappush(pq, (nc, v))
    if b not in best:
        return None
    path = [b]
    while path[-1] != a:
        path.append(prev[path[-1]])
    return path[::-1]


def _lab(nid):
    return NODES[nid].label


def _rt(route):
    return " -> ".join(_lab(n) for n in route)


_NEW_STATE = {"TRANSITION_TO_RETRIEVE": "READY_TO_RETRIEVE", "TRANSITION_TO_INSERT": "READY_TO_INSERT",
              "PROCESS_RETRIEVE": "PROCESS_RETRIEVE"}


def _playback(d, sc, events, play):
    """Append the playback steps for `events` (job_figure's list) and register the Scene actions.

    play: carrier = AGV used for tray moves that name none (default: the first AGV in the scene);
          dest = {event: node} for '?' destinations (illustrative); pre = {event: [(tray, node), ...]}
          blocker moves played before that event (illustrative, tray assignment adds them later);
          skip = events not played; notes = {event: text appended to its caption}.
    Returns [(step, [event numbers], dashed)] for the event-box outlines (dashed = an approach or blocker move
    done for that event), and the state-chip timeline."""
    carrier = play.get("carrier") or next((e for e in sc.order if sc.ents[e]["kind"] == "agv"), None)
    trays = {int(re.match(r"T(\d+)", e).group(1)): e for e in sc.order if sc.ents[e]["kind"] == "tray"}
    pos = {e: v["at"] for e, v in sc.ents.items()}
    carrying = {}
    for e, t in play.get("carrying", {}).items():   # AGVs that already hold a tray at the request
        carrying[e] = t
        sc.lift(0, e)
    marks = {nid: [(0, text)] for kind, nid, text, _ in _JOB["marks"]}
    pending, out, notes = [], [], play.get("notes", {})
    first = [True]

    def step(cap, hl, approach=False):
        pre = ("Playing the plan (one illustrative execution: AGV assignment and motion planning choose the real "
               "AGV and route): ") if first[0] else "Playing the plan: "
        first[0] = False
        k = d.step(pre + cap)
        for a in pending:
            sc.lower(k, a)
        pending.clear()
        out.append((k, hl, approach))
        return k

    def set_mark(nid, k, fn):
        if nid in marks:
            old = marks[nid][-1][1]
            new = fn(old)
            if new != old:
                marks[nid].append((k, new))

    def tray_at(nid):
        return [t for t, p in pos.items() if p == nid and sc.ents[t]["kind"] == "tray"]

    def move_tray(tray, dst, i, cap_tail, hl, approach_for, blocker=False):
        tn = re.match(r"T\d+", tray).group(0)   # "T9 on W25" -> T9 in the captions
        agv = next((a for a, t in carrying.items() if t == tray), None) or carrier
        if carrying.get(agv) != tray:
            if pos[agv] != pos[tray]:
                r = graph_route(pos[agv], pos[tray])
                k = step(f"{agv} drives empty {_rt(r)} and stops under {tn} (the approach for "
                         f"{approach_for}; AGV assignment adds such moves later).", hl, True)
                sc.drive(k, agv, r)
                pos[agv] = pos[tray]
            lift = True
        else:
            lift = False
        blocked = {p for t, p in pos.items() if sc.ents[t]["kind"] == "tray" and t != tray}
        r = graph_route(pos[tray], dst, blocked)
        assert r, (d.name, tray, pos[tray], dst, "carry route blocked")
        what = f"{agv} lifts {tn}, carries it" if lift else f"{agv} carries {tn}"
        k = step(f"{cap_tail}{what} {_rt(r)} and lowers it.", hl, blocker)
        if lift:
            sc.lift(k, agv)
        sc.drive(k, agv, r, color=TRAY)
        pending.append(agv)
        carrying.pop(agv, None)
        pos[agv] = pos[tray] = dst
        if NODES[dst].type == "Bay":
            set_mark(dst, k, lambda s: s.replace(" (empty)", ""))
        return k

    for i, ev in enumerate(events, 1):
        kind, text, _job, style = ev[:4]
        if style == "optional" or i in play.get("skip", ()):
            continue
        tail = (" " + notes[i]) if i in notes else ""
        for tray, dst in play.get("pre", {}).get(i, []):
            move_tray(tray, dst, i, f"blocker. {tray} stands in the way of event {i}: ", [i], f"moving {tray}", True)
            d.steps[-1] += (f" {_lab(dst)} is illustrative: this blocker move is added later by tray assignment "
                            f"(PlanRootPathClearing), not by the job function.")
        if kind == "TrayMove":
            mt = re.match(r"(?:tray_id\s+|T)(\d+):", text)
            md = re.search(r"->\s*(?:\{node_id:\s*(\d+)|[PWBCV](\d+)|(\?))", text)
            tray = trays[int(mt.group(1))]
            dst = int(md.group(1) or md.group(2)) if not md.group(3) else play["dest"][i]
            move_tray(tray, dst, i, f"event {i}. ", [i], f"event {i}")
            if md.group(3):
                d.steps[-1] += (f" The destination {_lab(dst)} is illustrative: tray assignment fills the '?' "
                                f"later.")
            d.steps[-1] += tail
        elif kind == "AgvMove":
            agv = re.match(r"(AGV-\d+):", text).group(1)
            md = re.search(r"->\s*(?:\{node_id:\s*(\d+)|[PWBCV](\d+))", text)
            dst = int(md.group(1) or md.group(2))
            r = graph_route(pos[agv], dst)
            k = step(f"event {i}. {agv} drives {_rt(r)}." + tail, [i])
            sc.drive(k, agv, r)
            pos[agv] = dst
        else:   # BayTransition / VecsTransition: the state chip changes
            mb = re.match(r"([BV])(\d+):\s*(.*)$", text)
            nid, cmd = int(mb.group(2)), mb.group(3).strip()
            new = cmd.split("->")[-1].strip() if "->" in cmd else _NEW_STATE.get(cmd, cmd)
            what = {"PROCESS_RETRIEVE": "processes the retrieve: the car is handed to the customer"}.get(
                cmd, f"switches to {new}")
            k = step(f"event {i}. {mb.group(1)}{nid} {what}." + tail, [i])
            set_mark(nid, k, lambda s, new=new: re.sub(r"^([BV]\d+) [A-Z_]+", lambda m_: f"{m_.group(1)} {new}", s))
    for a in pending:
        sc.lower(len(d.steps) - 1, a)
    if out:
        d.steps[-1] += " Every tray and AGV is now where the plan leaves it."
    return out, marks


def job_figure(name, *, heading, subtitle, req, region, draw_map, map_caption, events, edges, steps,
               notes=(), outside=(), legend_extra=(), bw=320, badge="yaml+hyp", request_title="Request", scale=None,
               legend_override=None, events_title="Events added to ctx.event_dag",
               events_sub="numbered in creation order; arrows = edges this function adds", play=None,
               code_header="code (job_expansion.cpp)"):
    """play: options for the "Playing the plan" steps (see _playback); play=False adds none."""
    global _PLAN_END
    d = Doc(name, heading, subtitle)
    # ---- animation: step 0 = the request, step r + 1 = row r of the function table
    _EV_STEP.clear()
    gens0 = GENERAL.get(name, [""] * len(steps))
    d.step("Start: the request arrives. The map is working_state as the function first sees it; no events yet. "
           "Step through the function one table row at a time.")
    for r, ((code, scen, tag, kind), gen) in enumerate(zip(steps, gens0)):
        mm = re.match(r"adds ([\d, ]+)", tag or "")
        if mm:
            for n_ in re.findall(r"\d+", mm.group(1)):
                _EV_STEP.setdefault(int(n_), r + 1)
        cap = f"{gen} In this example: {scen}".strip() if gen else scen
        if tag:
            cap += f" ({tag})"
        d.step(f"Row {r + 1}. " + cap)
    xl, yl = REGIONS[region]
    s = W / (xl[1] - xl[0])
    m = Map(d, 0, 0, s, xl, yl)
    m.base(labels=True, zones=False, axes=False)
    sc = Scene(m)
    _PLAN_END = len(d.steps) - 1
    _JOB.update(marks=[], sc=sc)
    try:
        draw_map(d, m, sc)
        played, marks = _playback(d, sc, events, play or {}) if play is not False else ([], {})
        sc.draw()
        for kind, nid, _text, below in _JOB["marks"]:
            tl = marks.get(nid, [(0, _text)])
            for j, (k0, text) in enumerate(tl):
                k1 = tl[j + 1][0] - 1 if j + 1 < len(tl) else None
                with d.at(k0, k1):
                    if kind == "bay":
                        _bay_pill(d, m, nid, text, C_BAY, below)
                    else:
                        _vecs_text(d, m, nid, text)
    finally:
        _JOB.clear()
        _PLAN_END = None
    mb = m.box
    d.text(0, -16, map_caption, size=12.5, family="mono", weight=600, fill=T.fg2)
    y2 = mb.y1 + 44
    lw = 470
    rc = request_card(d, 0, y2, lw, req, title=request_title)
    yl_ = rc.y1
    for title, text in outside:
        b = note(d, 0, yl_ + 18, lw, text, title=title, accent=T.teal)
        yl_ = b.y1
    ex = lw + 50
    d.text(ex, y2 + 8, events_title, size=13, weight=600, fill=T.fg)
    d.text(ex, y2 + 27, events_sub, size=11, fill=T.muted)
    if events:
        boxes = event_column(d, ex, y2 + 50, events, edges, bw=bw)
        yr = boxes[-1].y1
        for k, hl, approach in played:   # the event the playback step executes
            for i in hl:
                b = boxes[i - 1]
                with d.only(k):
                    d.rect(b.x0 - 6, b.y0 - 6, b.w + 12, b.h + 12, rx=12, fill="none", stroke=T.sky, sw=2.2,
                           dash="5 4" if approach else None, layer="over")
    else:
        yr = y2 + 50
    # right column: the function table, then the notes (left column: map, request, events)
    tx = W + 56
    gens = GENERAL.get(name, [""] * len(steps))
    assert len(gens) == len(steps), (name, len(gens), len(steps))
    steps = [(c, g, sc, t, k) for (c, sc, t, k), g in zip(steps, gens)]
    y = step_table(d, tx, -16, TABLE_W, steps, animate=True, code_header=code_header)
    _EV_STEP.clear()
    if notes:
        y = notes_row(d, tx, y + 22, TABLE_W, notes)
    legend = [("box", TRAY, "TrayMove"), ("box", AGV, "AgvMove"), ("box", BAYC, "BayTransition"),
              ("box", VECS, "VecsTransition"), ("arrow", T.fg2,
               "ChainAfterLastEntityEvent: previous event on the same asset (colour = asset)"),
              ("dasharrow", LEAF_COL, "OrderAfterJobLeafEvents: earlier leaf of the same job"),
              ("dasharrow", BAYC, "OrderAfterBayAndChargerEvents: into a bay / VECS"), ("ring", T.fg2, "? = left for AssignTrays")]
    if legend_override is not None:
        legend = legend_override
    frame(d, title=heading, subtitle=subtitle, badge_key=badge, legend=list(legend) + list(legend_extra))
    return d


# ======================================================================================
# 36 — the expansion loop in Plan()
# ======================================================================================

@figure("36_expansion_loop", "Job expansion: the loop in Plan()", DOC1)
def expansion_loop():
    d = Doc("36_expansion_loop", "Job expansion: the loop in Plan(), step by step",
            "Three pending jobs. Each row shows the code that runs for one loop iteration and the three containers "
            "after it. One job can create several events; all of them carry that job's index.")
    CX = {"code": 0, "jobs": 384, "ev": 602, "res": 960}
    CW = {"jobs": 198, "ev": 338, "res": 160}
    for t, k in (("loop iteration and the code that runs", "code"), ("ctx->scheduled_jobs", "jobs"),
                 ("ctx->event_dag  (one box = one event)", "ev"), ("response.scheduled_jobs", "res")):
        d.text(CX[k], 0, t, size=11.5, family="mono", weight=600, fill=T.muted)

    def jobs_box(y, items, h):
        x = CX["jobs"]
        d.rect(x, y, CW["jobs"], h, rx=8, fill=T.bg_deep, stroke=T.tint(T.green, 0.5, T.bg), sw=1.1)
        if not items:
            d.text(x + 12, y + 18, "{ }  size() = 0", size=11, family="mono", fill=T.faint)
            return
        for k, (lab, new) in enumerate(items):
            yy = y + 18 + k * 22
            d.text(x + 12, yy, f"[{k}]", size=11, family="mono", weight=700, fill=T.green)
            d.text(x + 44, yy, lab, size=11, family="mono", fill=T.fg if new else T.fg2)
            if new:
                label_pill(d, x + CW["jobs"] - 10, yy, "new", color=T.green, size=9.5, anchor="end",
                           bg=T.tint(T.green, 0.15, T.bg))
        d.text(x + 12, y + h - 12, f"size() = {len(items)}", size=10.5, family="mono", fill=T.muted)

    EW, EH = 150, 34

    def events_box(y, groups, h):
        """groups: list of (title, [(kind, text, job)], new)."""
        x = CX["ev"]
        d.rect(x, y, CW["ev"], h, rx=8, fill=T.bg_deep, stroke=T.tint(T.amber, 0.5, T.bg), sw=1.1)
        if not groups:
            d.text(x + 12, y + 18, "empty DAG", size=11, family="mono", fill=T.faint)
            return
        gy = y + 8
        for title, evs, new in groups:
            rows = (len(evs) + 1) // 2
            gh = 20 + rows * (EH + 6)
            d.rect(x + 6, gy, CW["ev"] - 12, gh, rx=7, fill="none",
                   stroke=T.tint(T.fg2, 0.55 if new else 0.25, T.bg), sw=1, dash="4 3")
            d.text(x + 14, gy + 10, title, size=9.5, family="mono", fill=T.fg2 if new else T.faint)
            for k, (kind, text, job) in enumerate(evs):
                col = EVENT_COLOR[kind]
                ex, ey = x + 14 + (k % 2) * (EW + 8), gy + 18 + (k // 2) * (EH + 6)
                d.rect(ex, ey, EW, EH, rx=6, fill=T.card, stroke=col, sw=1.5 if new else 1,
                       opacity=None if new else 0.55)
                d.text(ex + 8, ey + 11, text, size=9.5, family="mono", fill=T.fg if new else T.muted)
                d.text(ex + 8, ey + 25, f"job_index = {job}", size=9.5, family="mono", weight=700, fill=col)
            gy += gh + 6

    def ev_height(groups):
        return 16 + sum(20 + ((len(e) + 1) // 2) * (EH + 6) + 6 for _, e, _ in groups)

    def result_box(y, items, h):
        x = CX["res"]
        d.rect(x, y, CW["res"], h, rx=8, fill=T.bg_deep, stroke=T.tint(T.red, 0.45, T.bg), sw=1.1)
        if not items:
            d.text(x + 12, y + 18, "{ }", size=11, family="mono", fill=T.faint)
        for k, (lab, col) in enumerate(items):
            d.text(x + 12, y + 18 + k * 22, lab, size=10.5, family="mono", fill=col)

    RET = [("BayTransition", "B21 TO_RETRIEVE", 0), ("TrayMove", "T21: B21 -> ?", 0),
           ("TrayMove", "T17: P17 -> B21", 0), ("BayTransition", "B21 PROCESS_RETRIEVE", 0)]
    G_RET = "ExpandRetrieveJob(.., 0) made these 4"
    G_REP = "ExpandReparkTrayJob(.., 1) made this 1"
    REP = [("TrayMove", "T19: P19 -> P24", 1)]
    # ---- animation: one step per phase of an iteration, then the tail of the figure
    S_PRE = d.step("Before the loop: Plan() builds ctx from the validated request_data.base_state. scheduled_jobs "
                   "and the event DAG are empty; three jobs are pending.")
    S_R0 = d.step("i = 0, RETRIEVE: ExpandJob() copies the plan and takes job_index = scheduled_jobs.size() = 0. "
                  "ExpandRetrieveJob succeeds and adds four events to the copy's event DAG, every one constructed "
                  "with job_index 0; Plan() adopts the copy.")
    S_P0 = d.step("Plan() appends the RETRIEVE to ctx->scheduled_jobs (AddScheduledJob), so it now sits at [0], the "
                  "slot its four events point to.")
    S_R1 = d.step("i = 1, INSERT: job_index = size() = 1. ExpandInsertJob fails (the bay has no tray in a discrete "
                  "state). ExpandJob() drops its copy and Plan() keeps its own plan, so scheduled_jobs and the DAG "
                  "are as they were, even for a job that fails after adding events.")
    S_F1 = d.step("The failure goes straight into response.scheduled_jobs as MakeFailedJob(job, message, "
                  "is_retryable, logger) with STATE_ERROR, and only for INSERT Plan() also calls clean_garage_request_fn().")
    S_R2 = d.step("i = 2, REPARK_TRAY: job_index = size() is 1 again, because the INSERT never got a slot. "
                  "ExpandReparkTrayJob adds one event with job_index 1.")
    S_P2 = d.step("The REPARK_TRAY is appended at [1], matching its event's job_index. With i (= 2) the event "
                  "would point past the end of scheduled_jobs.")
    S_T0 = d.step("After the loop, the index stays on everything that belongs to the job: job [0] -> its four "
                  "events after expansion.")
    S_T1 = d.step("Tray and AGV assignment add blocker TrayMoves and AgvMoves with the same job_index; "
                  "BuildActionGraph() turns each motion into an ActionNode with scheduled_jobs[job_index].job.guid.")
    S_T2 = d.step("The final result: failures first in loop order, then the successful jobs with their "
                  "node_indices. And the reason the index is size(), not i.")
    rows = [
        ("before the loop", [
            ("ctx built from request_data.base_state", T.fg2, S_PRE),
            ("pending_jobs = [RETRIEVE, INSERT, REPARK_TRAY]", T.fg2, S_PRE)],
         [], [], [], None, (S_PRE, S_PRE, S_PRE, S_PRE)),
        ("i = 0  ·  TYPE_RETRIEVE (car on T17)", [
            ("ExpandJob: copy plan; job_index = size() -> 0", T.teal, S_R0),
            ("ExpandRetrieveJob(services, ctx, job.payload_id, 0)", T.sky, S_R0),
            ("-> success. ONE job, FOUR events, each", T.green, S_R0),
            ("   constructed with job_index 0", T.green, S_R0),
            ("adopt the copy; AddScheduledJob(job)  -> [0]", T.sky, S_P0)],
         [("RETRIEVE", True)], [(G_RET, RET, True)], [], T.green, (S_R0, S_P0, S_R0, S_R0)),
        ("i = 1  ·  TYPE_INSERT (bay B7)", [
            ("ExpandJob: job_index = scheduled_jobs.size() -> 1", T.teal, S_R1),
            ("ExpandInsertJob(services, ctx, job.bay_id, 1)", T.sky, S_R1),
            ("-> fails: \"... the bay has no tray in", T.red, S_R1),
            ("   discrete state.\"  the copy is dropped", T.red, S_R1),
            ("response.scheduled_jobs.push_back(MakeFailedJob(...))", T.sky, S_F1),
            ("clean_garage_request_fn()   // INSERT only", T.sky, S_F1)],
         [("RETRIEVE", False)], [(G_RET, RET, False)], [("INSERT  STATE_ERROR", T.red)], T.red,
         (S_R1, S_R1, S_R1, S_F1)),
        ("i = 2  ·  TYPE_REPARK_TRAY (T19 -> P24)", [
            ("ExpandJob: job_index = size() -> 1   (again)", T.teal, S_R2),
            ("ExpandReparkTrayJob(services, ctx, {...}, 1)", T.sky, S_R2),
            ("-> success. ONE job, ONE event, job_index 1", T.green, S_R2),
            ("adopt the copy; AddScheduledJob(job)  -> [1]", T.sky, S_P2)],
         [("RETRIEVE", False), ("REPARK_TRAY", True)], [(G_RET, RET, False), (G_REP, REP, True)],
         [("INSERT  STATE_ERROR", T.red)], T.green, (S_R2, S_P2, S_R2, S_R2)),
    ]
    row_last = [S_R0 - 1, S_R1 - 1, S_R2 - 1, S_P2]
    y = 22
    for r, (title, code, jobs, groups, res, col, (s_row, s_jobs, s_ev, s_res)) in enumerate(rows):
        h = max(18 + len(code) * 19 + 26, ev_height(groups) + 16, 96)
        d.rect(-10, y, W + 20, h, rx=10, fill=T.tint(T.card, 0.45, T.bg), layer="bg")
        with d.at(s_row, row_last[r]):   # "current iteration" outline
            d.rect(-13, y - 3, W + 26, h + 6, rx=12, fill="none", stroke=T.sky, sw=1.8, layer="bg")
        if col:
            with d.at(s_row):
                d.rect(-10, y, 4, h, rx=2, fill=col, layer="bg")
        d.text(0, y + 16, title, size=12.5, family="mono", weight=700, fill=T.fg)
        for k, (ln, c, sk) in enumerate(code):
            with d.at(sk):
                d.text(0, y + 38 + k * 19, ln, size=10.5, family="mono", fill=c)
        with d.at(s_jobs):
            jobs_box(y + 8, jobs, h - 16)
        with d.at(s_ev):
            events_box(y + 8, groups, h - 16)
        if s_res > s_row:   # unchanged until the step that writes it
            with d.at(s_row, s_res - 1):
                result_box(y + 8, rows[r - 1][4], h - 16)
        with d.at(s_res):
            result_box(y + 8, res, h - 16)
        y += h + 12

    # ---- one job -> many events -> many actions ----
    y += 14
    h = 214
    with d.at(S_T0):
        d.text(0, y, "One job, many events, many actions: how the index ties them together to the end", size=13,
               weight=600, fill=T.fg)
        d.rect(-10, y + 16, W + 20, h, rx=10, fill=T.tint(T.sky, 0.05, T.bg), stroke=T.tint(T.sky, 0.35, T.bg),
               sw=1, layer="bg")
    y += 16
    stages = [
        ("job", ["scheduled_jobs[0]", "RETRIEVE", "guid = g_ret"], T.green, 0, 170, S_T0),
        ("after job expansion", ["4 events", "job_index = 0"], T.amber, 200, 190, S_T0),
        ("after tray + AGV assignment", ["the 4, plus any blocker", "TrayMoves and AgvMoves", "(approach, lift, lower)",
                                          "all job_index = 0"], T.amber, 420, 240, S_T1),
        ("in the response", ["N ActionNodes,", "job_id = g_ret", "node_indices = [..]"], T.sky, 690, 200, S_T1),
    ]
    by = y + 34
    prev = None
    for title, lines, col, x, w, sk in stages:
        with d.at(sk):
            bh = 30 + 17 * len(lines)
            d.text(x + 10, by - 10, title, size=10.5, family="mono", weight=600, fill=T.muted)
            d.rect(x + 10, by, w, bh, rx=8, fill=T.card, stroke=col, sw=1.4)
            for k, ln in enumerate(lines):
                d.text(x + 22, by + 18 + k * 17, ln, size=10.5, family="mono", fill=T.fg)
            if prev:
                connect(d, [(prev, by + 24), (x + 10, by + 24)], kind="flow", color=T.faint, size=8, sw=1.4)
        prev = x + 10 + w
    with d.at(S_T1):
        d.text(910, by + 6, "lookup in BuildActionGraph:", size=10, family="mono", fill=T.faint)
        d.text(910, by + 22, "ctx->scheduled_jobs[", size=10, family="mono", fill=T.faint)
        d.text(910, by + 38, "  event->GetJobIndex()]", size=10, family="mono", fill=T.faint)
        d.text(910, by + 54, "  .job.guid", size=10, family="mono", fill=T.faint)
    lines = [("Later stages keep the tag: a blocker TrayMove is built as MakeTrayMove(move->GetJobIndex(), ...) and "
              "an AGV approach as MakeAgvPoseMove(root_event->GetJobIndex(), ...), so they belong to the job whose "
              "move needed them.", T.fg2, S_T1),
             ("Final response.scheduled_jobs = [INSERT STATE_ERROR, RETRIEVE STATE_EXECUTING, REPARK_TRAY "
              "STATE_EXECUTING]: failures first, in loop order, then successes in request order with their "
              "node_indices.", T.fg, S_T2),
             ("Why size() and not i: the index must point into scheduled_jobs, which only holds successful jobs. "
              "With i, the REPARK's event would say 2, and scheduled_jobs[2] does not exist.", T.amber, S_T2)]
    yy = by + 112
    for t, c, sk in lines:
        with d.at(sk):
            for ln in wrap(t, W - 20, 11.5):
                d.text(10, yy, ln, size=11.5, fill=c)
                yy += 17
        yy += 4
    frame(d, title="Job expansion: the loop in Plan(), step by step",
          subtitle="job_index is the job's position in ctx->scheduled_jobs (jobs that have succeeded so far), "
                   "not its position in the request (i). A job usually creates several events; every one of them is "
                   "constructed with the same job_index, and so are the events later stages add for that job. A job "
                   "that fails leaves no events: ExpandJob() expands a copy of the plan, which Plan() adopts only on success.",
          badge_key="as-built",
          legend=[("box", TRAY, "TrayMove"), ("box", BAYC, "BayTransition"), ("dashbox", T.fg2, "events made by one job call"),
                  ("fill", T.green, "job succeeded"), ("fill", T.red, "job failed"),
                  ("fill", T.teal, "where job_index comes from")])
    return d


# ======================================================================================
# 37 — building blocks matrix (computed from the src/*.cpp files of the snapshot)
# ======================================================================================

ENTRY_METHODS = ["ExpandAgvMoveJob", "ExpandRetrieveJob", "ExpandReparkTrayJob", "ExpandInsertJob",
                 "ExpandReadyForInsertJob", "ExpandReadyForRetrieveJob", "ExpandClearWaypointsJob",
                 "ExpandRebalanceGarageJob", "ExpandAgvChargeJob", "ExpandBayTransitionJob", "ExpandChargePayloadJob",
                 "AddBayTransitionToRetrieve", "MoveAgvsUnderTrays", "ReparkWaypointStashedTrays", "AssignTraysToBayFillMoves"]
JOB_TYPES = {"ExpandAgvMoveJob": "MOVE_AGV", "ExpandRetrieveJob": "RETRIEVE",
             "ExpandReparkTrayJob": "REPARK_TRAY, MOVE_TRAY", "ExpandInsertJob": "INSERT",
             "ExpandReadyForInsertJob": "READY_FOR_INSERT", "ExpandReadyForRetrieveJob": "READY_FOR_RETRIEVE",
             "ExpandClearWaypointsJob": "CLEAN_GARAGE", "ExpandRebalanceGarageJob": "REBALANCE_GARAGE",
             "ExpandAgvChargeJob": "CHARGE_AGV", "ExpandBayTransitionJob": "TRANSITION_BAY_TO_*",
             "ExpandChargePayloadJob": "CHARGE_PAYLOAD", "AddBayTransitionToRetrieve": "(helper)",
             "MoveAgvsUnderTrays": "(helper)", "ReparkWaypointStashedTrays": "(helper)",
             "AssignTraysToBayFillMoves": "(helper)"}
CALL_COLS = ["ExpandReparkTrayJob", "ExpandAgvMoveJob", "ExpandBayTransitionJob", "AddBayTransitionToRetrieve",
             "ExpandChargePayloadJob", "ExpandReadyForInsertJob", "ExpandReadyForRetrieveJob",
             "MoveAgvsUnderTrays", "ReparkWaypointStashedTrays", "AssignTraysToBayFillMoves", "FindTrayParkingPlan",
             "ChooseEmptyTray", "ResolveTrayParkingPose", "MakeChargingStop", "FindAgvArrangementUnderTrays",
             "ComputeBayRebalancingActions"]
SHORT = {"ExpandReparkTrayJob": "Repark", "ExpandAgvMoveJob": "AgvMove", "ExpandBayTransitionJob": "BayTrans",
         "AddBayTransitionToRetrieve": "ToRet", "ExpandChargePayloadJob": "ChgPay", "ExpandReadyForInsertJob": "RdyIns",
         "ExpandReadyForRetrieveJob": "RdyRet", "ReparkWaypointStashedTrays": "Stash",
         "AssignTraysToBayFillMoves": "Fill", "FindTrayParkingPlan": "Park",
         "ChooseEmptyTray": "Empty", "ResolveTrayParkingPose": "PkPose", "MakeChargingStop": "StopChg",
         "FindAgvArrangementUnderTrays": "Arrange", "MoveAgvsUnderTrays": "Under", "ComputeBayRebalancingActions": "Rebal",
         "ChainAfterLastEntityEvent": "Chain", "OrderAfterJobLeafEvents": "Leaf",
         "OrderAfterBayAndChargerEvents": "BayChg"}
# event type -> how a function creates one itself (constructor or the move_events.hpp builder)
MAKE_COLS = [("TrayMove", r"make_shared<TrayMove>|\bMakeTrayMove\("),
             ("AgvMove", r"make_shared<AgvMove>|\bMakeAgvPoseMove\("),
             ("BayTransition", r"make_shared<BayTransition>"), ("VecsTransition", r"make_shared<VecsTransition>")]
MAKE_RE = dict(MAKE_COLS)
# edge helpers: PlanContext / job_expansion.cpp functions that add each kind of edge
RULE_RE = {"ChainAfterLastEntityEvent": r"\b(AddChainedEvent|ChainAfterLastEntityEvent)\(",
           "OrderAfterJobLeafEvents": r"\bOrderAfterJobLeafEvents\(",
           "OrderAfterBayAndChargerEvents": r"\bOrderAfterBayAndChargerEvents\("}


def job_method_bodies():
    """Comment-blanked bodies of the job functions, from every src/*.cpp of the snapshot."""
    bodies = snapshot.bodies()
    return {name: bodies[name] for name in ENTRY_METHODS}


@figure("37_job_building_blocks", "Job functions and their building blocks", DOC1)
def building_blocks():
    d = Doc("37_job_building_blocks", "Job functions are built from a few shared pieces",
            "Matrix computed from src/task_planning/job_expansion/job_expansion.cpp: which job functions and helpers each Expand<Type>Job calls, "
            "which events it creates itself, and which edge helpers it calls itself.")
    bodies = job_method_bodies()
    name_w, cw, rh = 300, 50, 30
    cols = [(c, "call") for c in CALL_COLS] + [(k, "make") for k, _ in MAKE_COLS] + \
           [(r, "rule") for r in RULE_RE]

    def hit_of(name, c, kind):
        b = bodies[name]
        if kind == "call":
            return re.search(r"\b" + c + r"\(", b) is not None and c != name
        if kind == "make":
            return re.search(MAKE_RE[c], b) is not None
        return re.search(RULE_RE[c], b) is not None

    n_repark = sum(hit_of(nm, "ExpandReparkTrayJob", "call") for nm in ENTRY_METHODS)
    n_helpers = sum(JOB_TYPES[nm] == "(helper)" for nm in ENTRY_METHODS)
    # ---- animation: one column group per step, then the workhorse column
    S_ROWS = d.step(f"The {len(ENTRY_METHODS)} job functions, one per row. Eleven implement a job type and are "
                    f"dispatched by ExpandJob(); the last {n_helpers} are helpers that other functions call.")
    S_CALL = d.step("Calls: which other job functions and helpers each function calls directly. Composite jobs pass "
                    "their own job_index down, so the callee's events belong to the caller's job.")
    S_MAKE = d.step("Creates directly: which event types a function constructs itself, with make_shared<...> or the "
                    "MakeTrayMove / MakeAgvPoseMove builders. Many functions create no TrayMove themselves; they get "
                    "one from a callee.")
    S_RULE = d.step("Edge helpers: whether a function calls AddChainedEvent / ChainAfterLastEntityEvent, "
                    "OrderAfterJobLeafEvents or OrderAfterBayAndChargerEvents itself rather than through a callee.")
    S_WORK = d.step(f"ExpandReparkTrayJob is the workhorse: {n_repark} other functions create their TrayMoves through "
                    "it, so OrderAfterBayAndChargerEvents, the heading policy and the VECS checks live in one place.")
    group_step = {"call": S_CALL, "make": S_MAKE, "rule": S_RULE}
    # group header
    groups = [("calls", len(CALL_COLS), T.teal, S_CALL), ("creates directly", len(MAKE_COLS), T.amber, S_MAKE),
              ("edge helpers", len(RULE_RE), T.fg2, S_RULE)]
    x = name_w
    for g, n, col, sk in groups:
        d.rect(x + 2, 0, n * cw - 4, 22, rx=6, fill=T.tint(col, 0.16, T.bg), stroke=T.tint(col, 0.6, T.bg), sw=1)
        d.text(x + n * cw / 2, 11, g, size=11, weight=600, fill=col, anchor="middle")
        with d.only(sk):   # "this group now" outline
            d.rect(x - 1, -3, n * cw + 2, 64 + len(ENTRY_METHODS) * rh, rx=8, fill="none", stroke=T.sky, sw=1.8,
                   layer="under")
        x += n * cw
    for i, (c, kind) in enumerate(cols):
        cx = name_w + i * cw + cw / 2
        lab = SHORT.get(c, {"TrayMove": "Tray", "AgvMove": "Agv", "BayTransition": "Bay", "VecsTransition": "Vecs"}.get(c, c))
        d.text(cx, 34 if i % 2 == 0 else 48, lab, size=10.5, family="mono", weight=600, fill=T.fg2,
               anchor="middle")   # staggered: neighbouring labels are wider than a column
    rep_i = CALL_COLS.index("ExpandReparkTrayJob")
    with d.at(S_WORK):   # the workhorse column, kept in the final picture
        d.rect(name_w + rep_i * cw + 3, 26, cw - 6, 35 + len(ENTRY_METHODS) * rh, rx=7,
               fill=T.tint(T.teal, 0.14, T.bg), stroke=T.teal, sw=1.6, layer="under")
    y = 62
    for r, name in enumerate(ENTRY_METHODS):
        if r % 2 == 0:
            d.rect(0, y - 4, name_w + len(cols) * cw, rh, rx=4, fill=T.tint(T.card, 0.6, T.bg), layer="bg")
        if JOB_TYPES[name] == "(helper)":
            with d.only(S_ROWS):
                d.rect(-4, y - 3, name_w - 6, rh - 1, rx=5, fill="none", stroke=T.sky, sw=1.6, layer="under")
        if name == "ExpandReparkTrayJob":
            with d.at(S_WORK):
                d.rect(-4, y - 3, name_w + len(cols) * cw + 8, rh - 1, rx=5, fill="none", stroke=T.teal, sw=1.4,
                       dash="5 3", layer="under")
        d.text(0, y + 7, name + "()", size=11.5, family="mono", weight=600, fill=T.fg)
        d.text(0, y + 21, JOB_TYPES[name], size=9.5, family="mono", fill=T.muted)
        for i, (c, kind) in enumerate(cols):
            cx = name_w + i * cw + cw / 2
            col = T.teal if kind == "call" else EVENT_COLOR[c] if kind == "make" else T.fg2
            if hit_of(name, c, kind):
                with d.at(0, group_step[kind] - 1):
                    d.circle(cx, y + 11, 2, fill=T.border_soft)
                with d.at(group_step[kind]):
                    d.circle(cx, y + 11, 7, fill=col)
            else:
                d.circle(cx, y + 11, 2, fill=T.border_soft)
        y += rh
    d.text(0, y + 14, "Column key: Repark / AgvMove / BayTrans / ChgPay = Expand{ReparkTray,AgvMove,BayTransition,"
                      "ChargePayload}Job, ToRet = AddBayTransitionToRetrieve, RdyIns / RdyRet = "
                      "ExpandReadyFor{Insert,Retrieve}Job,", size=10.5, fill=T.muted)
    d.text(0, y + 30, "Stash = ReparkWaypointStashedTrays, Fill = AssignTraysToBayFillMoves, Park = FindTrayParkingPlan, "
                      "Empty = ChooseEmptyTray, PkPose = ResolveTrayParkingPose (tray_assignment), StopChg = "
                      "MakeChargingStop,", size=10.5, fill=T.muted)
    d.text(0, y + 46, "Under = MoveAgvsUnderTrays, Arrange = FindAgvArrangementUnderTrays (motion_planner), Rebal = ComputeBayRebalancingActions. "
                      "Chain = AddChainedEvent / ChainAfterLastEntityEvent, Leaf = OrderAfterJobLeafEvents, "
                      "BayChg = OrderAfterBayAndChargerEvents.", size=10.5, fill=T.muted)
    frame(d, title="Job functions are built from a few shared pieces",
          subtitle=f"Read a row to see what one job function does itself and what it delegates. ExpandReparkTrayJob is "
                   f"the workhorse: {n_repark} other functions create their TrayMoves through it, so "
                   f"OrderAfterBayAndChargerEvents and the "
                   f"heading policy live in one place.",
          badge_key="as-built",
          legend=[("dot", T.teal, "calls"), ("dot", TRAY, "creates a TrayMove"), ("dot", AGV, "AgvMove"),
                  ("dot", BAYC, "BayTransition"), ("dot", VECS, "VecsTransition"),
                  ("dot", T.fg2, "calls an edge helper itself")],
          footnote="Generated by scripts/diagrams/fig_jobs.py from sources/repomix-scheduler.xml (src/*.cpp, comments "
                   "stripped, text match on each function body). Calls made by a callee are not repeated on the "
                   "caller's row.")
    return d


# ======================================================================================
# per-job scenario figures
# ======================================================================================

def bay_events(d: Doc, m: Map, nid: int, items, *, dy=0, dx=0):
    """Numbered BayTransition / VecsTransition markers stacked under a bay (or node)."""
    x, y = m.P(nid)
    y0 = y + (STALL_W + 0.9) * m.s / 2 + 16 + dy
    for k, (n, text, col) in enumerate(items):
        yy = y0 + k * 24
        with _maybe_at(d, n):
            num_badge(d, x - 50 + dx, yy, n, col, r=10)
            d.text(x - 36 + dx, yy, text, size=10.5, family="mono", fill=col, halo=T.bg_deep, halo_w=3)


@figure("42_job_retrieve", "TYPE_RETRIEVE: ExpandRetrieveJob", DOC1)
def job_retrieve():
    def draw(d, m, sc):
        sc.tray("T15", 15, chip_pos="bl")
        sc.tray("T17", 17, payload=True, emphasis=True, chip_pos="bl")
        sc.tray("T20", 20, payload=True, chip_pos="bl")
        sc.tray("T21", 21, chip_pos="tr")
        sc.agv("AGV-1", 11, heading=90, label_side="above")
        bay_pill(d, m, 21, "B21 READY_TO_INSERT")
        bay_pill(d, m, 7, "B7 disabled", color=T.red)
        intent(d, m, 21, None, 2, TRAY, q_off=(118, -30), bend=0.1, num_t=0.78, src_off=(30, -8))
        intent(d, m, 17, 21, 3, TRAY, bend=-0.16, dst_off=(40, -6), src_off=(-20, 0), num_t=0.62)
        bay_events(d, m, 21, [(1, "TRANSITION_TO_RETRIEVE", BAYC), (4, "PROCESS_RETRIEVE", BAYC)], dx=10)

    return job_figure(
        "42_job_retrieve", heading="TYPE_RETRIEVE  ->  ExpandRetrieveJob()",
        subtitle="Bring the car on tray T17 to a customer bay. The function picks the bay, opens it for retrieval, "
                 "plans the empty tray out and the car's tray in, then hands the car over.",
        req=[("job.type", "TYPE_RETRIEVE"), ("job.payload_id", "<GUID of the car on T17>"),
             ("job_index", "0 (first job, DAG empty)"),
             ("call", "ExpandRetrieveJob(services, ctx, job.payload_id, 0)"),
             ("returns", "stdx::Expected<void, JobFailure>")],
        region="mid", draw_map=draw, map_caption="working_state at the start of the job (= request)",
        events=[("BayTransition", "B21: TRANSITION_TO_RETRIEVE", 0, "solid"),
                ("TrayMove", "T21: B21 -> ?", 0, "solid", "via ExpandReparkTrayJob, no destination"),
                ("TrayMove", "T17: P17 -> B21", 0, "solid", "via ExpandReparkTrayJob, heading set"),
                ("BayTransition", "B21: PROCESS_RETRIEVE", 0, "solid")],
        edges=[(1, 2, "leaf", "bay"), (2, 3, "leaf", "bay"), (3, 4, "leaf", "bay"), (1, 3, "bay", "bay", "into B21"),
               (1, 4, "chain", "bay", "B21")],
        steps=[
            (RE_CODE, "First job, so the DAG is empty and working_state equals the request.", "replay", "ok"),
            ("payload_opt = working_state.GetPayload(payload_id)\nmissing -> Fail(...)",
             "The car is on tray T17 at P17.", "found", "ok"),
            ("ctx.FindKeepOutMask(payload footprint)\n  .IsEnabled(tray vertex), else Fail(...)",
             "P17 is not kept out.", "passes", "ok"),
            ("VECS at the tray's node ->\n  CheckTrayCanLeaveCharger(...), else\n  JobFailure, is_retryable;\n"
             "  CHARGING -> MakeChargingStop,\n  AddChainedEvent",
             "P17 has no VECS.", "skipped", "skip"),
            ("bay_opt = FindBayForRetrieve(services,\n  working_state, payload)\n  reverse(bay_prioritization); skip missing,\n"
             "  disabled or too small; READY_TO_RETRIEVE ->\n  take it; else first READY_TO_INSERT\n"
             "  or AWAITING_INSERT_JOB",
             "Assume the layout prioritises [B7, B21]. Walking from the back: B21 is READY_TO_INSERT, so it is "
             "remembered; B7 is disabled and skipped. No bay is READY_TO_RETRIEVE, so B21 is used.",
             "bay = B21", "ok"),
            ("no bay -> JobFailure{\"No Bay available for\n  retrieve!\", is_retryable = true}",
             "A bay was found.", "skipped", "skip"),
            ("bay READY_TO_INSERT or AWAITING_INSERT_JOB ->\n  BayTransition(TRANSITION_TO_RETRIEVE,\n"
             "  retrieve floor); AddChainedEvent",
             "B21 must switch to retrieve mode before trays can go in or out on the garage side.", "adds 1", "event"),
            ("GetTrayOnNode(bay) -> ExpandReparkTrayJob(\n  services, ctx, {.tray_id = tray},\n  job_index)   // no dest",
             "Empty tray T21 occupies B21. It must leave first; where it goes is decided later.",
             "adds 2 · 1 -> 2", "event"),
            ("dest = MakeBayInboundPose(bay), reversed\n  unless payload.reciprocal_to_tray;\n"
             "ExpandReparkTrayJob(services, ctx, {.tray_id =\n  payload tray, .dest = dest}, job_index)",
             "T17 goes into B21, turned so the car faces the right way for the customer. Inside the call: "
             "OrderAfterJobLeafEvents (after 2) and OrderAfterBayAndChargerEvents (after B21's last event, 1).",
             "adds 3 · 2 edges", "event"),
            ("BayTransition(PROCESS_RETRIEVE);\nAddChainedEvent;\nOrderAfterJobLeafEvents",
             "The bay hands the car over once T17 is inside.", "adds 4 · 2 edges", "event"),
            ("return {}", "ExpandJob() returns the copy; Plan() adopts it and appends the job to scheduled_jobs.", "success", "ok"),
        ],
        notes=[("Why two tray moves?", "A bay holds one tray. The empty tray T21 has to leave before T17 can enter, "
                "so the function plans that move explicitly instead of leaving it to the blocking-tray search.", T.amber),
               ("is_retryable", "Only RETRIEVE marks a failure retryable: when no bay is available, or the car sits "
                "on a VECS in an unexpected state. MakeFailedJob() copies it into job.retain_job, so Dispatch keeps "
                "the job and retries later.", T.sky),
               ("Not decided yet", "Where T21 parks, which trays block T17's path, which AGV does the work and the "
                "exact route are all chosen by the later stages (tray assignment, AGV assignment, motion planning). "
                "The playback shows one plausible outcome.", T.border)],
        bw=300, play=dict(dest={2: 23}, pre={3: [("T15", 19)]}))


def cost_tag(d, m, nid, text, color, *, dx=0, dy=-26):
    k = m.s / 21
    dx, dy = dx * k, dy * k
    x, y = m.P(nid)
    label_pill(d, x + dx, y + dy, text, color=color, bg=T.bg_deep, border=color, size=10)


# --------------------------------------------------------------------------------------
@figure("40_job_move_agv", "TYPE_MOVE_AGV: ExpandAgvMoveJob", DOC1)
def job_move_agv():
    def draw(d, m, sc):
        sc.tray("T9", 18, chip_pos="bl")
        sc.agv("AGV-1", 26, heading=90, label_side="above")
        sc.agv("AGV-2", 18, heading=90, label_side="left")
        sc.tray("T15", 15, chip_pos="bl")
        sc.tray("T20", 20, payload=True, chip_pos="bl")
        with d.at(0, _PLAN_END):
            x, y = m.P(26)
            label_pill(d, x + 34, y - 0.55 * m.s - 16, "empty", color=AGV, size=10, anchor="start", bg=T.bg_deep,
                       border=AGV)
            x, y = m.P(18)
            label_pill(d, x - 0.5 * STALL_L * m.s + 4, y - 0.5 * STALL_W * m.s - 12, "AGV-2 carries T9", color=AGV,
                       size=10, anchor="start", bg=T.bg_deep, border=AGV)
        agv_intent(d, m, 26, 13, 1, bend=0.25, num_t=0.45)
        intent(d, m, 18, 24, 2, TRAY, bend=-0.25, src_off=(30, -6), num_t=0.55)
        bay_pill(d, m, 21, "B21 READY_TO_INSERT")

    return job_figure(
        "40_job_move_agv", heading="TYPE_MOVE_AGV  ->  ExpandAgvMoveJob()",
        subtitle="Two MOVE_AGV jobs in one request. An empty AGV produces an AgvMove; an AGV that is carrying a tray "
                 "produces a TrayMove whose AGV is already fixed.",
        req=[("job 0", "TYPE_MOVE_AGV, agv_id = AGV-1, destination = {node_id: 13, heading: 90}"),
             ("job 1", "TYPE_MOVE_AGV, agv_id = AGV-2, destination = {node_id: 24, heading: 90}"),
             ("call", "ExpandAgvMoveJob(services, ctx, job.agv_id,\n  job.destination, job_index)"),
             ("returns", "stdx::Expected<void, JobFailure>")],
        region="qa", draw_map=draw, map_caption="request state (job 1 also sees AGV-1 at W13 after replay)",
        events=[("AgvMove", "AGV-1: {node_id: 26, heading: 90} -> {node_id: 13, heading: 90}", 0, "solid"),
                ("TrayMove", "T9: W18 -> P24, agv = AGV-2", 1, "solid",
                 "AGV preset by MakeTrayMove(..., agv_id); heading may change")],
        edges=[],
        steps=[
            (RE_CODE, "Job 0: empty DAG. Job 1: replays event 1, so AGV-1 is already at W13.", "replay", "ok"),
            ("agv_opt = working_state.GetAgv(agv_id);\nmissing or disabled -> Fail(...)",
             "AGV-1 and AGV-2 exist and are enabled.", "passes", "ok"),
            ("agv.pose == dest -> return {}", "Neither AGV is at its destination.", "no early exit", "skip"),
            ("IsCarryingTray(agv) ->\n  tray_dest = ResolveCarriedTrayDestination(\n  dest, agv, tray, payload);\n"
             "  agv_dest = tray_dest, reversed if the tray\n  sits reversed on the AGV",
             "Job 0: AGV-1 is empty, so agv_dest = dest. Job 1: AGV-2 carries T9, which has no car, so no retrieval "
             "heading applies and both keep heading 90.", "dest set", "ok"),
            ("services.motion_graph.GetVertexFromPose(\n  agv_dest) must exist; ctx.FindKeepOutMask(\n"
             "  CollisionEntityIdFromAgvState(agv))\n  must enable it",
             "The footprint depends on whether the AGV carries a tray. W13 and P24 are enabled.", "passes", "ok"),
            ("empty -> MakeAgvPoseMove(job_index, agv_id,\n  agv.pose, agv_dest);\nctx.AddChainedEvent(new_event)",
             "Job 0: AGV-1 is empty. AGV-1 has no earlier event, so AddChainedEvent adds no edge.", "adds 1", "event"),
            ("carrying -> MakeTrayMove(job_index, agv.tray_id,\n  tray_dest, agv_id);\nAddChainedEvent  // keyed by the tray",
             "Job 1: AGV-2 carries T9, so the event is a TrayMove with its AGV already set.", "adds 2", "event"),
            ("ctx.OrderAfterJobLeafEvents(new_event)", "Each job has only one event, so there is no leaf to order after.",
             "no edge", "skip"),
        ],
        notes=[("No edges here", "The two events belong to different jobs and touch different entities, so "
                "nothing orders them yet. Occupancy edges (who must leave a node first) are added by the later "
                "stages.", T.border),
               ("A TrayMove with an AGV", "This is the only job function that creates a TrayMove with the AGV "
                "already set: the tray is on that AGV, so no other AGV can carry it.", T.amber),
               ("Not checked here", "Whether the path is free, whether other AGVs are in the way and how long "
                "the move takes. Those come from motion planning.", T.border)],
        bw=460, play=dict(carrying={"AGV-2": "T9"},
                          notes={2: "No approach drive: T9 was already on AGV-2."}))


# --------------------------------------------------------------------------------------
@figure("41_job_repark_tray", "TYPE_REPARK_TRAY / MOVE_TRAY: ExpandReparkTrayJob", DOC1)
def job_repark():
    def draw(d, m, sc):
        sc.tray("T19", 19, payload=True, emphasis=True, chip_pos="bl")
        with d.at(0, _PLAN_END):
            ghost(d, m, 24, "")
            d.text(m.P(24)[0] + 20, m.P(24)[1] - 4, "T19 after job 0", size=10.5, family="mono", fill=TRAY,
                   anchor="middle", halo=T.bg_deep, halo_w=3)
        sc.tray("T15", 15, chip_pos="bl")
        sc.tray("T17", 17, payload=True, chip_pos="bl")
        sc.agv("AGV-1", 26, heading=90, label_side="above")   # invented: job expansion assigns no AGV
        intent(d, m, 19, 24, 1, TRAY, bend=-0.3, num_t=0.5)
        intent(d, m, 24, 23, 2, TRAY, bend=0.45, num_t=0.5)
        bay_pill(d, m, 21, "B21 READY_TO_RETRIEVE")

    return job_figure(
        "41_job_repark_tray", heading="TYPE_REPARK_TRAY / TYPE_MOVE_TRAY  ->  ExpandReparkTrayJob()",
        subtitle="Move one tray to a parking node. Two jobs move the same tray, so AddChainedEvent chains them. Six other "
                 "job functions create their tray moves through this function.",
        req=[("job 0", "TYPE_REPARK_TRAY, tray_id = 19, destination = P24,\n  allow_reciprocal = true"),
             ("job 1", "TYPE_MOVE_TRAY, tray_id = 19, destination = P23"),
             ("call", "ExpandReparkTrayJob(services, ctx, {.tray_id =\n  job.tray_id, .dest = job.destination,\n  .is_reciprocal_heading_allowed =\n  job.allow_reciprocal}, job_index)"),
             ("note", "from Plan() the destination is always present")],
        region="qa", draw_map=draw, map_caption="request state; dashed = where job 0 leaves T19",
        events=[("TrayMove", "T19: P19 -> P24@retrieval", 0, "solid",
                 "heading = P24's retrieval heading"),
                ("TrayMove", "T19: P24 -> P23 (as commanded)", 1, "solid")],
        edges=[(1, 2, "chain", "tray", "T19")],
        steps=[
            ("if(!tray_id && !dest) return Fail(...)", "Both are given.", "passes", "ok"),
            (RE_CODE, "Job 1 replays event 1, so working_state has T19 at P24.", "replay", "ok"),
            ("tray_opt = working_state.GetTray(*tray_id);\n  absent -> ctx.initial_state.GetTray(...);\n"
             "missing or disabled -> Fail(...)",
             "Job 0 reads T19 at P19; job 1 reads it at P24, where job 0 leaves it. The initial_state fallback is "
             "only for a tray that an earlier move without a destination took out of the planned state.",
             "passes", "ok"),
            ("VECS at the tray's node ->\n  CheckTrayCanLeaveCharger(...), else Fail;\n"
             "  CHARGING -> MakeChargingStop,\n  AddChainedEvent",
             "P19 has no VECS.", "skipped", "skip"),
            ("allowed -> dest = ResolveTrayParkingPose(\n  services, working_state, tray, dest):\n"
             "  parking node, no bay or VECS in the state:\n  loaded -> retrieval heading;\n"
             "  empty -> KeepTrayHeadingIfEquivalent",
             "Job 0: P24 is parking and T19 carries a car, so the heading becomes P24's retrieval heading. "
             "Job 1 has allow_reciprocal = false, so its commanded heading is kept.", "heading set", "ok"),
            ("tray_opt->pose == *dest -> return {}",
             "Job 0: P19 against P24; job 1: P24 against P23. Neither job is a no-op.", "no early exit", "skip"),
            ("CheckReparkDestination(services, ctx,\n  working_state, tray_opt, *dest): VECS not READY_TO_CHARGE,\n"
             "  no vertex, kept out for the tray's\n  footprint, or a disabled bay -> Fail",
             "P24 and P23 are plain, enabled parking.", "passes", "ok"),
            ("tray_move = MakeTrayMove(job_index, tray_id, dest);\nctx.AddChainedEvent(tray_move)",
             "Job 0: T19 has no earlier event. Job 1: T19's last event is 1, so edge 1 -> 2.", "adds 1, 2",
             "event"),
            ("dest -> OrderAfterBayAndChargerEvents(ctx,\n  working_state, *dest, tray_move);\nfill move -> after FindBayDeparture",
             "Neither destination is a bay or VECS.", "skipped", "skip"),
            ("ctx.OrderAfterJobLeafEvents(tray_move)\n// parallel fill: FindFillMovePredecessors", "Each job has one event, so there is no leaf to order after.",
             "no edge",
             "skip"),
        ],
        notes=[("When is the destination '?'", "Never from Plan(): job.destination is always passed. Internal callers "
                "(RETRIEVE, INSERT, READY_FOR_RETRIEVE, ReparkWaypointStashedTrays) call it without a destination, "
                "and AssignTrays() chooses one later.", T.amber),
               ("The planned pose, not the request", "The tray is read from working_state, so job 1 starts at "
                "P24 and its 'already there' check compares with where job 0 leaves T19.", T.sky),
               ("allow_reciprocal", "False for a manual MOVE_TRAY or REPARK_TRAY from the NOC: the tray is "
                "parked exactly at the commanded pose, even when the node has a retrieval heading.", T.border)],
        bw=300, play=dict(notes={2: "No approach drive: AGV-1 is still under T19 after event 1."}))


# --------------------------------------------------------------------------------------
@figure("43_job_insert", "TYPE_INSERT: ExpandInsertJob", DOC1)
def job_insert():
    def draw(d, m, sc):
        sc.tray("T21", 21, payload=True, emphasis=True, chip_pos="tr")
        bay_pill(d, m, 21, "B21 AWAITING_INSERT_JOB")
        sc.tray("T15", 15, chip_pos="bl")
        sc.tray("T20", 20, payload=True, chip_pos="bl")
        sc.tray("T23", 23, chip_pos="bl")
        sc.agv("AGV-1", 26, heading=90, label_side="above")   # invented: job expansion assigns no AGV
        intent(d, m, 21, None, 2, TRAY, q_off=(118, 52), bend=-0.1, src_off=(30, 8))
        bay_events(d, m, 21, [(1, "TRANSITION_TO_RETRIEVE", BAYC)], dx=10)

    return job_figure(
        "43_job_insert", heading="TYPE_INSERT  ->  ExpandInsertJob()",
        subtitle="A customer has driven onto tray T21 in bay B21. Make the bay accessible from the garage side and "
                 "move the loaded tray out. Where it parks is decided later.",
        req=[("job.type", "TYPE_INSERT"), ("job.bay_id", "21"), ("job_index", "0"),
             ("call", "ExpandInsertJob(services, ctx, job.bay_id, 0)"), ("returns", "stdx::Expected<void, JobFailure>")],
        region="qa", draw_map=draw, map_caption="working_state at the start of the job",
        events=[("BayTransition", "B21: TRANSITION_TO_RETRIEVE", 0, "solid",
                 "via AddBayTransitionToRetrieve, retrieve floor"),
                ("TrayMove", "T21: B21 -> ?", 0, "solid", "via ExpandReparkTrayJob, no destination")],
        edges=[(1, 2, "leaf", "bay"), (1, 2, "chain", "bay", "B21")],
        outside=[("Not an event: a callback", "After the insert expands, Plan() calls bay_to_insert_request_fn(21), "
                  "which asks Dispatch (through SchedulerRos) for a separate job that refills B21 with an empty "
                  "tray.")],
        steps=[
            (RE_CODE, "Empty DAG.", "replay", "ok"),
            ("bay_opt = working_state.GetBay(bay_id);\nmissing or disabled -> Fail(...)", "B21 exists and is enabled.",
             "passes", "ok"),
            ("tray_opt = GetTrayOnNode(bay.id);\nno tray -> Fail; !HasPayload(tray) -> Fail",
             "T21 is in the bay and carries the customer's car.", "passes", "ok"),
            ("state must be AWAITING_INSERT_JOB or READY_TO_RETRIEVE", "B21 is AWAITING_INSERT_JOB.", "passes", "ok"),
            ("not READY_TO_RETRIEVE ->\n  AddBayTransitionToRetrieve(services, ctx,\n  bay, job_index): GetBayRetrieveFloorOrError\n"
             "  (none -> fail); BayTransition(TO_RETRIEVE);\n  AddChainedEvent; OrderAfterJobLeafEvents",
             "B21 awaits the insert job. A bay already READY_TO_RETRIEVE gets no transition.", "adds 1", "event"),
            ("ExpandReparkTrayJob(services, ctx,\n  {.tray_id = tray.id}, job_index)\n// no destination",
             "T21 leaves the bay. OrderAfterJobLeafEvents orders it after 1.", "adds 2 · 1 -> 2", "event"),
            ("departure = ctx.last_event_by_entity[t21];\nctx.ChainAfterLastEntityEvent(BayId(bay),\n  departure)",
             "The departure is chained into B21's events too: after 1 here, and before any later transition of "
             "B21 or tray entering it.", "edge 1 -> 2", "edge"),
            ("return {}", "", "success", "ok"),
            ("// in Plan(), only for INSERT:\nsuccess -> bay_to_insert_request_fn(bay_id)\nfailure -> clean_garage_request_fn()",
             "The insert expanded, so Plan() asks Dispatch for a separate job that refills B21. Had it failed, "
             "Plan() would drop the copy and ask for a CLEAN_GARAGE job instead.", "callback", "call"),
        ],
        notes=[("Why a retrieve transition?", "The code reuses TRANSITION_TO_RETRIEVE (helper "
                "AddBayTransitionToRetrieve) to make the tray in the bay reachable from the garage before an AGV "
                "lifts it.", T.violet),
               ("Why not refill the bay here?", "As a separate job, a missing empty tray or an AGV conflict cannot "
                "fail this insert. A separate job can fail on its own.", T.teal),
               ("Not decided yet", "Where T21 parks (AssignTrays, with ChooseTrayParkingPlan), which AGV and "
                "which route. The playback shows one plausible outcome.", T.border)],
        bw=300, play=dict(dest={2: 19}))


# --------------------------------------------------------------------------------------
@figure("44_job_ready_for_insert", "TYPE_READY_FOR_INSERT: ExpandReadyForInsertJob", DOC1)
def job_ready_for_insert():
    def draw(d, m, sc):
        bay_pill(d, m, 21, "B21 READY_TO_RETRIEVE (empty)")
        sc.tray("T23", 23, emphasis=True, chip_pos="bl")
        sc.tray("T15", 15, chip_pos="bl")
        sc.tray("T17", 17, payload=True, chip_pos="bl")
        sc.tray("T20", 20, payload=True, chip_pos="bl")
        sc.agv("AGV-1", 27, heading=90, label_side="above")   # invented: job expansion assigns no AGV
        intent(d, m, 23, 21, 1, TRAY, bend=0.3, dst_off=(40, 0), num_t=0.5)
        with d.at(0, _PLAN_END):
            cost_tag(d, m, 23, "nearest empty tray", TRAY, dy=-32)
        bay_events(d, m, 21, [(2, "TRANSITION_TO_INSERT", BAYC)], dx=10)

    return job_figure(
        "44_job_ready_for_insert", heading="TYPE_READY_FOR_INSERT  ->  ExpandReadyForInsertJob()",
        subtitle="Put an empty tray into bay B21 and switch the bay to insert mode, so the next customer can drive "
                 "in. The tray is chosen early, inside this function, when possible.",
        req=[("job.type", "TYPE_READY_FOR_INSERT"), ("job.bay_id", "21"), ("job_index", "0"),
             ("call", "ExpandReadyForInsertJob(services, ctx,\n  job.bay_id, 0, logger)"),
             ("returns", "stdx::Expected<void, JobFailure>")],
        region="qa", draw_map=draw, map_caption="working_state at the start of the job",
        events=[("TrayMove", "T23: P23 -> B21", 0, "solid", "created as '? -> B21', tray filled in step 7"),
                ("BayTransition", "B21: TRANSITION_TO_INSERT", 0, "solid")],
        edges=[(1, 2, "leaf", "bay")],
        steps=[
            (RE_CODE, "Empty DAG.", "replay", "ok"),
            ("bay must exist and be READY_TO_RETRIEVE,\nelse Fail(...)", "B21 is READY_TO_RETRIEVE.", "passes", "ok"),
            ("empty_tray_dest = MakeBayInboundPose(bay.id);\ntray_in_bay_opt = GetTrayOnNode(bay.id)",
             "B21 is empty.", "no tray", "ok"),
            ("loaded tray && IsEvChargeRequested(...) ->\n  ExpandChargePayloadJob(services, ctx, payload,\n  job_index)",
             "Not this case: there is no tray in the bay.", "skipped", "skip"),
            ("no tray or a loaded tray ->\n  ExpandReparkTrayJob(services, ctx,\n"
             "  {.dest = empty_tray_dest}, job_index)\n  // tray unknown; waits for FindBayDeparture",
             "A TrayMove with a destination but no tray: '? -> B21'. A loaded tray that is not for charging stays "
             "put: AssignTrays() later treats it as blocking the destination and moves it.", "adds 1", "event"),
            ("empty tray already in bay -> nothing to move", "Not this case.", "skipped", "skip"),
            ("AssignTraysToBayFillMoves(services, ctx,\n  job_index, logger):\n  replay again; for this job's TrayMoves with\n"
             "  a dest but no tray, in topological order:\n  ChooseEmptyTray(services, fill_state, dest);\n"
             "  SetTrayId, SetDestination from the choice",
             "Nearest empty tray by graph search: T23 (illustrative). The move is chained after T23's last event now (ChainAfterLastEntityEvent). If no tray "
             "is found, the move stays '? -> B21' for AssignTrays().", "tray = T23", "ok"),
            ("BayTransition(TRANSITION_TO_INSERT);\nAddChainedEvent; OrderAfterJobLeafEvents",
             "After the tray is in.", "adds 2 · 1 -> 2", "event"),
            ("return {}", "", "success", "ok"),
        ],
        notes=[("Two ways to get a tray", "Early, here, with ChooseEmptyTray; or late, in AssignTrays(), "
                "which sees trays freed by every other job too. Failing early is only a warning.", T.amber),
               ("A loaded tray in the bay", "If the car asked for EV charging, ExpandChargePayloadJob() sends it to "
                "a VECS first. Otherwise nothing moves it explicitly; it is cleared as a blocking tray.", T.pink),
               ("Fixed in PR #1018", "ExpandReparkTrayJob() is called with no tray here. Its 'already at "
                "destination' check used to read tray_opt->pose without testing tray_opt (undefined behaviour); it "
                "now runs only when a tray is known.", T.green)],
        bw=300, play={})


# --------------------------------------------------------------------------------------
@figure("45_job_ready_for_retrieve", "TYPE_READY_FOR_RETRIEVE: ExpandReadyForRetrieveJob", DOC1)
def job_ready_for_retrieve():
    def draw(d, m, sc):
        sc.tray("T21", 21, emphasis=True, chip_pos="tr")
        bay_pill(d, m, 21, "B21 READY_TO_INSERT")
        sc.tray("T15", 15, chip_pos="bl")
        sc.tray("T17", 17, payload=True, chip_pos="bl")
        sc.tray("T24", 24, payload=True, chip_pos="bl")
        sc.agv("AGV-1", 26, heading=90, label_side="above")   # invented: job expansion assigns no AGV
        intent(d, m, 21, None, 2, TRAY, q_off=(118, 52), bend=-0.1, src_off=(30, 8))
        bay_events(d, m, 21, [(1, "TRANSITION_TO_RETRIEVE", BAYC)], dx=10)

    return job_figure(
        "45_job_ready_for_retrieve", heading="TYPE_READY_FOR_RETRIEVE  ->  ExpandReadyForRetrieveJob()",
        subtitle="Prepare bay B21 for a future retrieve: switch it to retrieve mode and clear the tray inside. Unlike "
                 "READY_FOR_INSERT, there is no final bay transition.",
        req=[("job.type", "TYPE_READY_FOR_RETRIEVE"), ("job.bay_id", "21"), ("job_index", "0"),
             ("call", "ExpandReadyForRetrieveJob(services, ctx,\n  job.bay_id, 0)"),
             ("returns", "stdx::Expected<void, JobFailure>")],
        region="qa", draw_map=draw, map_caption="working_state at the start of the job",
        events=[("BayTransition", "B21: TRANSITION_TO_RETRIEVE", 0, "solid", "via AddBayTransitionToRetrieve"),
                ("TrayMove", "T21: B21 -> ?", 0, "solid", "via ExpandReparkTrayJob, no destination")],
        edges=[(1, 2, "leaf", "bay")],
        steps=[
            (RE_CODE, "Empty DAG.", "replay", "ok"),
            ("bay must exist; state READY_TO_INSERT or\nREADY_TO_RETRIEVE, else Fail(...)", "B21 is READY_TO_INSERT.",
             "passes", "ok"),
            ("READY_TO_INSERT ->\n  AddBayTransitionToRetrieve(services, ctx,\n  bay, job_index)",
             "BayTransition TRANSITION_TO_RETRIEVE on the first system floor.", "adds 1", "event"),
            ("tray_in_bay_opt = GetTrayOnNode(bay.id)", "Empty tray T21 is inside.", "found", "ok"),
            ("IsEvChargeRequested(working_state, payload) ->\n  ExpandChargePayloadJob(services, ctx,\n  payload, job_index)",
             "T21 has no payload.", "skipped", "skip"),
            ("else -> ExpandReparkTrayJob(services, ctx,\n  {.tray_id = tray}, job_index)   // no destination",
             "T21 leaves the bay; OrderAfterJobLeafEvents orders it after 1.", "adds 2 · 1 -> 2", "event"),
            ("return {}", "The bay stays READY_TO_RETRIEVE.", "success", "ok"),
        ],
        notes=[("Same first half as INSERT", "Both call AddBayTransitionToRetrieve() and then move the tray out "
                "with no destination. INSERT requires a loaded tray; this job accepts any tray, or none.", T.violet),
               ("EV payload in the bay", "Goes to a VECS through ExpandChargePayloadJob() instead of an ordinary "
                "repark.", T.pink),
               ("Usually not requested directly", "REBALANCE_GARAGE calls this function for each bay it wants in "
                "retrieve mode.", T.border)],
        bw=300, play=dict(dest={2: 23}))


# --------------------------------------------------------------------------------------
@figure("46_job_clean_garage", "TYPE_CLEAN_GARAGE: ExpandClearWaypointsJob", DOC1)
def job_clean_garage():
    def draw(d, m, sc):
        sc.tray("T24", 24, chip_pos="bl")
        sc.tray("T15", 15, chip_pos="bl")
        sc.tray("T20", 20, payload=True, chip_pos="bl")
        sc.tray("T9", 25, chip_pos="bl")
        with d.at(0, _PLAN_END):
            x, y = m.P(25)
            label_pill(d, x + (STALL_L - 0.5) * m.s / 2 + 8, y, "on W25 (stash)", color=TRAY, size=10,
                       anchor="start", bg=T.bg_deep, border=TRAY)
        sc.agv("AGV-1", 27, heading=90, label_side="left")
        sc.agv("AGV-2", 13, heading=90, label_side="left")
        agv_intent(d, m, 27, 24, 1, bend=-0.6, num_t=0.5)
        agv_intent(d, m, 13, 15, 2, bend=0.35, num_t=0.5)
        intent(d, m, 25, None, 3, TRAY, q_off=(-6, 64), src_off=(30, 6), bend=-0.3)
        bay_pill(d, m, 21, "B21 READY_TO_INSERT")

    return job_figure(
        "46_job_clean_garage", heading="TYPE_CLEAN_GARAGE  ->  ExpandClearWaypointsJob()",
        subtitle="Tidy up when there is no other work: park idle AGVs out of the way under trays, and put trays "
                 "that an earlier plan left on waypoints back into parking.",
        req=[("job.type", "TYPE_CLEAN_GARAGE"), ("job_index", "0 (needed to move AGVs)"),
             ("call", "ExpandClearWaypointsJob(services, ctx, 0, logger)"), ("returns", "stdx::Expected<void, JobFailure>")],
        region="qa", draw_map=draw, map_caption="working_state at the start of the job",
        events=[("AgvMove", "AGV-1: W27 -> P24 (under T24)", 0, "solid"),
                ("AgvMove", "AGV-2: W13 -> P15 (under T15)", 0, "solid"),
                ("TrayMove", "T9: W25 -> ?", 0, "solid", "via ReparkWaypointStashedTrays")],
        edges=[(2, 3, "leaf", "bay"), (1, 3, "leaf", "bay")],
        steps=[
            (RE_CODE, "Empty DAG.", "replay", "ok"),
            ("if(job_index == 0): MoveAgvsUnderTrays(...):\n  arrangement = FindAgvArrangementUnderTrays(\n"
             "  working_state, services.collision_table,\n  ctx.unassignable_agvs)",
             "First job, so AGVs move under trays. FindAgvArrangementUnderTrays (motion_planner) returns the first "
             "arrangement it finds, one pose under a tray per AGV (AGV-1 -> P24, AGV-2 -> P15 here, illustrative).",
             "poses found", "ok"),
            ("nullopt -> Fail(\"Failed to find a pose under\n  a tray for every AGV\")", "It succeeded.", "skipped", "skip"),
            ("for each (agv, dest) with agv.pose != dest:\n  MakeAgvPoseMove; AddChainedEvent (AGV);\n"
             "  dest is a bay -> ChainAfterLastEntityEvent(\n    BayId(dest.node_id), agv_move);\n  agv_move->ApplyTo(working_state), else Fail",
             "No OrderAfterJobLeafEvents: the AGV moves do not wait for each other.", "adds 1, 2", "event"),
            ("ReparkWaypointStashedTrays(services, ctx,\n  job_index, logger):\n  replay; enabled trays on TYPE_WAYPOINT nodes",
             "T9 was left on waypoint W25 by an earlier tier-2 stash.", "T9 found", "ok"),
            ("  for each: ExpandReparkTrayJob(services, ctx,\n  {.tray_id = tray_id}, job_index)\n  // no dest; failures logged",
             "OrderAfterJobLeafEvents: both AGV moves are leaves of this job, so 3 waits for 1 and 2.",
             "adds 3 · 2 edges", "event"),
            ("return {}   // stash failures are only logged", "", "success", "ok"),
        ],
        notes=[("job_index == 0", "Means the first job that succeeded in this request, not the first in the list. "
                "If an earlier job failed, CLEAN_GARAGE can still get index 0.", T.amber),
               ("Why under trays?", "An AGV parked under a tray takes no extra space and is out of the aisles. "
                "If the pose is in a bay, the bay's next transition waits for the AGV (ChainAfterLastEntityEvent on the bay).",
                T.green),
               ("Waypoint stash", "When FindTrayParkingPlan() finds no parking it may leave a blocker on a "
                "waypoint (tier 2, 'Tray assignment'). CLEAN_GARAGE is what puts it back.", T.border)],
        bw=300, play=dict(carrier="AGV-2", dest={3: 23},
                          notes={3: "AGV-2 ends under a tray again, now under T9."}))


# --------------------------------------------------------------------------------------
@figure("47_job_rebalance_garage", "TYPE_REBALANCE_GARAGE: ExpandRebalanceGarageJob", DOC1)
def job_rebalance():
    def draw(d, m, sc):
        bay_pill(d, m, 7, "B7 READY_TO_RETRIEVE (empty)")
        sc.tray("T21", 21, chip_pos="tr")
        bay_pill(d, m, 21, "B21 READY_TO_INSERT")
        sc.tray("T5", 5, emphasis=True, chip_pos="bl")
        sc.tray("T15", 15, chip_pos="bl")
        sc.tray("T20", 20, payload=True, chip_pos="bl")
        sc.tray("T6", 6, payload=True, chip_pos="bl")
        sc.agv("AGV-1", 11, heading=90, label_side="above")   # invented: job expansion assigns no AGV
        intent(d, m, 5, 7, 1, TRAY, bend=-0.25, dst_off=(40, 0), num_t=0.62)
        intent(d, m, 21, None, 4, TRAY, q_off=(118, 48), bend=-0.1, src_off=(30, 8))
        bay_events(d, m, 7, [(2, "TRANSITION_TO_INSERT", BAYC)], dx=10)
        bay_events(d, m, 21, [(3, "TRANSITION_TO_RETRIEVE", BAYC)], dx=10)

    return job_figure(
        "47_job_rebalance_garage", heading="TYPE_REBALANCE_GARAGE  ->  ExpandRebalanceGarageJob()",
        subtitle="Keep the right share of bays in insert mode. The function asks ComputeBayRebalancingActions() "
                 "which bays to switch, then runs the READY_FOR_INSERT and READY_FOR_RETRIEVE recipes with the "
                 "same job_index.",
        req=[("job.type", "TYPE_REBALANCE_GARAGE"), ("job_index", "0"),
             ("call", "ExpandRebalanceGarageJob(services, ctx, 0,\n  target_insert_ready_bay_fraction, logger)"),
             ("input", "the Scheduler's target_insert_ready_bay_fraction_\n  (set by the set_bay_readiness_ratio service)"),
             ("returns", "stdx::Expected<void, JobFailure>;\n  fails only if the replay fails")],
        region="mid", draw_map=draw, map_caption="working_state at the start of the job",
        events=[("TrayMove", "T5: P5 -> B7", 0, "solid", "READY_FOR_INSERT recipe for B7"),
                ("BayTransition", "B7: TRANSITION_TO_INSERT", 0, "solid"),
                ("BayTransition", "B21: TRANSITION_TO_RETRIEVE", 0, "solid", "READY_FOR_RETRIEVE recipe for B21"),
                ("TrayMove", "T21: B21 -> ?", 0, "solid")],
        edges=[(1, 2, "leaf", "bay"), (2, 3, "leaf", "bay", "across bays"), (3, 4, "leaf", "bay")],
        steps=[
            (RE_CODE, "Empty DAG.", "replay", "ok"),
            ("auto [transition_to_insert_bays,\n  transition_to_retrieve_bays] =\n"
             "  ComputeBayRebalancingActions(working_state,\n  services.layout.GetBayPrioritization(),\n"
             "  target_insert_ready_bay_fraction.load());\n"
             "fewer free AGVs than insert bays ->\n  parallel_fill_job_indices.insert(job_index)",
             "Illustrative result: B7 should become insert-ready, B21 retrieve-ready. 'Bays, VECS and VRCs' explains "
             "the classification and the target fraction.", "[B7], [B21]", "ok"),
            ("for bay in transition_to_insert_bays:\n  ExpandReadyForInsertJob(services, ctx, bay,\n  job_index, logger)\n"
             "  failure -> log and continue",
             "Empty tray T5 (nearest, illustrative) into B7, then B7 to insert mode.", "adds 1, 2", "event"),
            ("for bay in transition_to_retrieve_bays:\n  ExpandReadyForRetrieveJob(services, ctx, bay,\n  job_index)\n"
             "  failure -> log and continue",
             "B21 to retrieve mode, then T21 out. OrderAfterJobLeafEvents links 3 to 2 because both recipes share "
             "job_index 0.", "adds 3, 4", "event"),
            ("return {}   // per-bay failures never fail the job", "", "success", "ok"),
        ],
        notes=[("One job_index serialises the bays", "Every sub-recipe uses the same job_index, so the first event "
                "of B21's recipe waits for the leaves of B7's (OrderAfterJobLeafEvents). Bays are rebalanced one after another, not in "
                "parallel.", T.fg2),
               ("Almost never fails", "Per-bay failures are logged and skipped, and their partial events stay: "
                "Plan() only rolls back a job that fails as a whole. The job fails only if the replay fails; it may "
                "succeed with no events at all.", T.amber),
               ("AGVs stay where they are", "Unlike CLEAN_GARAGE, rebalancing assumes more work is coming, so AGVs stay "
                "where they are.", T.border)],
        bw=300, play=dict(dest={4: 23}))


# --------------------------------------------------------------------------------------
@figure("48_job_charge_agv", "TYPE_CHARGE_AGV: ExpandAgvChargeJob", DOC1)
def job_charge_agv():
    def draw(d, m, sc):
        sc.agv("AGV-1", 21, heading=90, label_side="right")
        with d.at(0, _PLAN_END):
            x, y = m.P(21)
            label_pill(d, x, y + 0.55 * m.s + 16, "trapped", color=AGV, size=10, bg=T.bg_deep, border=AGV)
        bay_pill(d, m, 21, "B21 READY_TO_INSERT")
        sc.agv("AGV-2", 16, heading=90, label_side="left")
        sc.tray("T15", 15, chip_pos="bl")
        sc.tray("T5", 5, payload=True, chip_pos="bl")
        agv_intent(d, m, 21, 14, 2, bend=-0.2, src_off=(40, 0), num_t=0.5)
        cost_tag(d, m, 14, "C14 free · 31 s · best", AGV, dy=26)
        cost_tag(d, m, 10, "C10 free · 48 s", T.fg2, dx=-80, dy=0)
        cost_tag(d, m, 16, "C16 has AGV-2: skipped", T.red, dy=26)
        bay_events(d, m, 21, [(1, "TRANSITION_TO_RETRIEVE", BAYC), (3, "TRANSITION_TO_INSERT", BAYC)], dx=10)

    return job_figure(
        "48_job_charge_agv", heading="TYPE_CHARGE_AGV  ->  ExpandAgvChargeJob()",
        subtitle="Send AGV-1 to the cheapest free charger. AGV-1 is trapped in bay B21 (insert mode), so the bay is "
                 "switched to retrieve mode to let it out and switched back afterwards.",
        req=[("job.type", "TYPE_CHARGE_AGV"), ("job.agv_id", "AGV-1"), ("job_index", "0"),
             ("call", "ExpandAgvChargeJob(services, ctx, job.agv_id,\n  0, logger)"), ("returns", "stdx::Expected<void, JobFailure>")],
        region="mid", draw_map=draw, map_caption="working_state at the start (costs illustrative)",
        events=[("BayTransition", "B21: TRANSITION_TO_RETRIEVE", 0, "solid"),
                ("AgvMove", "AGV-1: B21 -> C14@inbound", 0, "solid", "via ExpandAgvMoveJob"),
                ("BayTransition", "B21: TRANSITION_TO_INSERT", 0, "solid", "via ExpandBayTransitionJob")],
        edges=[(1, 2, "leaf", "bay"), (2, 3, "leaf", "bay"), (1, 3, "chain", "bay", "B21")],
        steps=[
            (RE_CODE, "Empty DAG.", "replay", "ok"),
            ("AGV must exist and not be disabled, else Fail", "AGV-1 is enabled.", "passes", "ok"),
            ("on a TYPE_AGV_CHARGE node and\nagv.pose == MakeInboundPose(node) -> return {}", "AGV-1 is in a bay.",
             "no early exit", "skip"),
            ("on a bay node:\n  READY_TO_INSERT -> BayTransition(TO_RETRIEVE),\n"
             "    AddChainedEvent, ApplyTo(working_state);\n  READY_TO_RETRIEVE -> fine; other -> Fail",
             "B21 is READY_TO_INSERT, so AGV-1 is trapped until the bay switches.", "adds 1", "event"),
            ("FindNearestUnoccupiedCharger(services, ctx,\n  working_state, agv, logger): each TYPE_AGV_CHARGE\n"
             "  node with no AGV; pose = MakeInboundPose(node),\n  not kept out; ComputeTravelDuration(...,\n"
             "  traversability mask); first by travel time",
             "C16 is skipped (AGV-2). C14 and C10 are costed; C14 is cheaper. 'Free' only means no AGV on the "
             "node, not that its surroundings are clear.", "best = C14", "ok"),
            ("no charger -> Fail(\"Caution: No available ...\")", "C14 was found.", "skipped", "skip"),
            ("ExpandAgvMoveJob(services, ctx, agv_id, best,\n  job_index)",
             "Replays event 1 (bay now READY_TO_RETRIEVE), adds the move, AddChainedEvent (AGV-1) and "
             "OrderAfterJobLeafEvents (after 1).",
             "adds 2 · 1 -> 2", "event"),
            ("trapped -> ExpandBayTransitionJob(services, ctx,\n  bay, TRANSITION_TO_INSERT, job_index)",
             "Puts B21 back into insert mode: chained after 1 (AddChainedEvent) and ordered after 2 "
             "(OrderAfterJobLeafEvents).", "adds 3 · 2 edges", "event"),
        ],
        notes=[("Composite job", "Two of the three events come from other job functions. That is why the matrix "
                "of building blocks shows AgvMove and BayTrans calls on this row.", T.teal),
               ("Cost, not distance", "ComputeTravelDuration() asks the motion cost model for the travel time, with "
                "a traversability mask so a path must exist (travel_duration.cpp). AGV assignment uses the same helper, "
                "and its standby move the same charger lookup.", T.green),
               ("Not checked", "Whether the charger area is free of trays or other conflicts: 'unoccupied' only "
                "means no AGV on the node.", T.border)],
        bw=300, play={})


# --------------------------------------------------------------------------------------
@figure("49_job_bay_transition", "TYPE_TRANSITION_BAY_TO_*: ExpandBayTransitionJob", DOC1)
def job_bay_transition():
    def draw(d, m, sc):
        bay_pill(d, m, 21, "B21 READY_TO_INSERT")
        sc.tray("T21", 21, chip_pos="tr")
        bay_pill(d, m, 7, "B7 READY_TO_RETRIEVE")
        odp_area(d, m, 7, "BAY_ODP area (extent illustrative)")
        sc.agv("AGV-3", 31, heading=90, label_side="above")
        sc.tray("T15", 15, chip_pos="bl")
        sc.tray("T5", 5, payload=True, chip_pos="bl")
        bay_events(d, m, 21, [(1, "TRANSITION_TO_RETRIEVE", BAYC)], dx=10)
        x, y = m.P(7)
        d.text(x - 110, y + 96, "job 1 rejected: area occupied", size=10.5, family="mono", fill=T.red,
               halo=T.bg_deep, halo_w=3)

    return job_figure(
        "49_job_bay_transition", heading="TYPE_TRANSITION_BAY_TO_INSERT / _TO_RETRIEVE  ->  ExpandBayTransitionJob()",
        subtitle="Command one bay to change mode. Job 0 succeeds; job 1 is rejected because an AGV stands in the "
                 "bay's ODP collision area, so it adds no event.",
        req=[("job 0", "TYPE_TRANSITION_BAY_TO_RETRIEVE, bay_id = 21"),
             ("job 1", "TYPE_TRANSITION_BAY_TO_INSERT, bay_id = 7"),
             ("call", "ExpandBayTransitionJob(services, ctx, job.bay_id,\n  COMMAND_TYPE_TRANSITION_TO_*, job_index)"),
             ("returns", "stdx::Expected<void, JobFailure>")],
        region="mid", draw_map=draw, map_caption="working_state at the start of job 0",
        events=[("BayTransition", "B21: TRANSITION_TO_RETRIEVE", 0, "solid", "cmd.floor = GetBayRetrieveFloorOrError(layout, 21)")],
        edges=[],
        outside=[("Job 1: MakeFailedJob, no event", "\"Requested to transition b7 but the ODP's area is occupied.\" "
                  "ExpandJob() drops its copy and Plan() appends MakeFailedJob(job, message, ...) to response.scheduled_jobs; "
                  "job 1's index is not used.")],
        steps=[
            (RE_CODE, "Job 1 replays event 1 first.", "replay", "ok"),
            ("bay must exist and not be disabled, else Fail", "B21 and B7 are enabled.", "passes", "ok"),
            ("!IsBayOdpAreaClear(services, bay_id,\n  working_state) -> Fail\n  // BuildTraversabilityMask(BAY_ODP, ...)\n"
             "  //   .IsEnabled(bay inbound pose)",
             "Job 0: nothing near B21. Job 1: AGV-3 stands in B7's ODP area, so job 1 fails here.",
             "job 1 fails", "fail"),
            ("TO_INSERT: bay must be READY_TO_RETRIEVE", "Job 1 never gets here.", "not reached", "skip"),
            ("TO_RETRIEVE: floor = GetBayRetrieveFloorOrError(\n  layout, bay) (none -> Fail); bay must be\n  READY_TO_INSERT"
             "  or AWAITING_INSERT_JOB", "Job 0: B21 is READY_TO_INSERT.", "passes", "ok"),
            ("other command type -> Fail", "", "skipped", "skip"),
            ("BayTransition(MakeBayCommand(cmd, ..., floor));\nAddChainedEvent; OrderAfterJobLeafEvents",
             "Job 0 only.", "adds 1", "event"),
        ],
        notes=[("Also used inside other jobs", "ExpandAgvChargeJob() calls it to put a bay back into insert mode. "
                "Retrieve, insert and ready-for-retrieve create their bay transitions directly or through "
                "AddBayTransitionToRetrieve(), which skips the ODP check.", T.violet),
               ("Floor", "Retrieve transitions made here or in AddBayTransitionToRetrieve() carry the bay's first "
                "system floor; those RETRIEVE and CHARGE_AGV build inline carry the layout's retrieve floor (0 if "
                "none). Insert transitions send floor 0.", T.border),
               ("Traversability mask", "BuildTraversabilityMask() marks graph vertices blocked by entities in "
                "working_state for the given collision entity, here BAY_ODP.", T.border)],
        bw=300, play=dict(notes={1: "Job 1 has no event, so nothing else happens: AGV-3 stays in B7's ODP area."}))


# --------------------------------------------------------------------------------------
@figure("50_job_charge_payload", "TYPE_CHARGE_PAYLOAD: ExpandChargePayloadJob", DOC1)
def job_charge_payload():
    def draw(d, m, sc):
        vecs_mark(d, m, 23, "V23 READY_TO_CHARGE (invented VECS)")
        sc.tray("T20 (EV)", 20, payload=True, emphasis=True, chip_pos="bl")
        sc.tray("T15", 15, chip_pos="bl")
        sc.tray("T17", 17, payload=True, chip_pos="bl")
        sc.tray("T24", 24, chip_pos="bl")
        sc.agv("AGV-1", 26, heading=90, label_side="right")   # invented: job expansion assigns no AGV
        intent(d, m, 20, 23, 1, TRAY, bend=0.3, num_t=0.5, dst_off=(10, 6), src_off=(-10, -6))
        x, y = m.P(23)
        with _maybe_at(d, 2, until=True):
            num_badge(d, x - 40, y + 6, 2, VECS, r=10)
            d.text(x - 26, y + 6, "-> CHARGING", size=10.5, family="mono", fill=VECS, halo=T.bg_deep, halo_w=3)
        bay_pill(d, m, 21, "B21 READY_TO_INSERT")

    return job_figure(
        "50_job_charge_payload", heading="TYPE_CHARGE_PAYLOAD  ->  ExpandChargePayloadJob()",
        subtitle="Charge an electric car. If its tray is not already on a ready VECS, find one, plan the tray move, "
                 "then switch the VECS to CHARGING.",
        req=[("job.type", "TYPE_CHARGE_PAYLOAD"), ("job.payload_id", "<GUID of the car on T20>"),
             ("job_index", "0"), ("call", "ExpandChargePayloadJob(services, ctx,\n  job.payload_id, 0)"),
             ("returns", "stdx::Expected<void, JobFailure>")],
        region="qa", draw_map=draw,
        map_caption="working_state at the start (Pecos has no VECS; V23 is invented)",
        events=[("TrayMove", "T20: P20 -> V23", 0, "solid", "via ExpandReparkTrayJob; heading from the search"),
                ("VecsTransition", "V23: READY_TO_CHARGE -> CHARGING", 0, "solid")],
        edges=[(1, 2, "leaf", "bay")],
        steps=[
            (RE_CODE, "Empty DAG.", "replay", "ok"),
            ("payload must exist (else Fail);\ntray = GetTray(payload.tray_id)", "The car is on T20 at P20.", "found",
             "ok"),
            ("tray on a TYPE_EV_CHARGE node whose VECS is\nREADY_TO_CHARGE -> use it, no tray move",
             "P20 is plain parking.", "no", "skip"),
            ("plan_or = tray_assignment::FindTrayParkingPlan(\n  services, working_state, {.tray_id = tray.id})\n"
             "// TrayParkingPlan: only .destination is used",
             "The open-space search only accepts a spot with a VECS for an EV-charge payload "
             "(tray_path_search::FindPathToOpenSpace): V23 here.", "dest = V23", "ok"),
            ("no plan -> Fail; destination has no VECS -> Fail", "V23 is a VECS.", "passes", "ok"),
            ("ExpandReparkTrayJob(services, ctx, {.tray_id =\n  tray.id, .dest = dest}, job_index)",
             "Adds the TrayMove with AddChainedEvent (T20); OrderAfterBayAndChargerEvents would wait for V23's last "
             "event (none yet).",
             "adds 1", "event"),
            ("VecsTransition(READY_TO_CHARGE -> CHARGING);\nAddChainedEvent; OrderAfterJobLeafEvents",
             "Starts after the tray arrives.", "adds 2 · 1 -> 2", "event"),
        ],
        notes=[("Also called by bay jobs", "READY_FOR_INSERT and READY_FOR_RETRIEVE call it when the car in the "
                "bay asked for EV charging, so the car goes to a VECS instead of ordinary parking.", T.pink),
               ("Discarded unblocking moves", "FindTrayParkingPlan() also returns the moves needed to reach the "
                "VECS (TrayParkingPlan::tray_moves). They are ignored here; AssignTrays() finds blockers "
                "again later.", T.amber),
               ("Stop-charging events", "RETRIEVE and REPARK add the opposite transition (CHARGING -> "
                "READY_TO_CHARGE) through MakeChargingStop(). Since PR #1018 it is chained after the "
                "VECS's previous event (AddChainedEvent), so it is ordered after this one.", T.border)],
        bw=300, play=dict(notes={2: "The car on T20 is charging."}))


# ======================================================================================
# 38 — reads / mutates / returns for one job function
# ======================================================================================

def _panel(d, x, y, w, title, items, col, *, sub=None, size=11):
    """items: list of (mono_text, sans_note or None)."""
    pad = 12
    rows = []
    for code, nt in items:
        cl = wrap(code, w - 2 * pad, size, "mono")
        nl = wrap(nt, w - 2 * pad - 10, 10.5, "sans") if nt else []
        rows.append((cl, nl))
    sl = wrap(sub, w - 2 * pad, 10.5, "sans") if sub else []
    h = pad + 24 + len(sl) * 15 + sum(len(c) * 16 + len(n) * 14 + 8 for c, n in rows) + pad - 4
    d.rect(x, y, w, h, rx=10, fill=T.tint(col, 0.07, T.bg), stroke=col, sw=1.5)
    d.text(x + pad, y + pad + 6, title, size=12.5, weight=600, fill=col)
    yy = y + pad + 26
    for ln in sl:
        d.text(x + pad, yy, ln, size=10.5, fill=T.muted)
        yy += 15
    for cl, nl in rows:
        for ln in cl:
            d.text(x + pad, yy, ln, size=size, family="mono", fill=T.fg)
            yy += 16
        for ln in nl:
            d.text(x + pad + 10, yy - 2, ln, size=10.5, fill=T.fg2)
            yy += 14
        yy += 8
    return BBox(x, y, x + w, y + h)


@figure("38_job_method_dataflow", "What a job function reads, changes and returns", DOC1)
def job_method_dataflow():
    d = Doc("38_job_method_dataflow", "What ExpandRetrieveJob reads, changes and returns",
            "Read-only inputs, the context it changes in place, local scratch state, the return value, and the "
            "requests to Dispatch that Plan() sends around expansion.")
    MUT, RO, OUT, LOC, EXT = T.amber, T.sky, T.green, T.fg2, T.red
    # ---- animation: follow the data through one call, then the effects outside the signature
    S_SIG = d.step("The declaration: the garage services, a reference to the plan copy, the job's payload id and "
                   "its job_index go in; a stdx::Expected<void, JobFailure> comes out. That is all the signature "
                   "tells you.")
    S_RO = d.step("Read-only inputs flow in: the GarageServices (layout, motion graph), the job's fields, "
                  "ctx.initial_state and the keep-out masks, read through the const ctx.FindKeepOutMask().")
    S_LOC = d.step("Inside, the function builds a local working_state: a copy of initial_state with the existing events "
                   "applied (ComputeStateAfterPlannedEvents). Its edits (e.g. setting the bay to READY_TO_RETRIEVE) "
                   "touch only this copy.")
    S_CTX = d.step("The PlanContext copy that ExpandJob made is read and written through ctx while the function "
                   "runs: before this first job, ctx.event_dag and last_event_by_entity are empty.")
    S_AFT = d.step("After the call: four new events (all job_index 0), five edges and three last_event_by_entity "
                   "entries. This is the real output, and none of it appears in the return type.")
    S_RET = d.step("The return value only reports the outcome: {} on success, or a JobFailure {message, "
                   "is_retryable} so Dispatch can keep a job that cannot run yet. On failure ExpandJob drops the copy, "
                   "so the job's events go too.")
    S_EXT = d.step("Job functions send nothing outside the plan. Plan() does, around ExpandJob: a bay-to-insert "
                   "request after an INSERT expands, a clean-garage request after an INSERT fails.")
    S_PURE = d.step("How ExpandJob wraps every job function: the plan comes in const, the job is expanded into a copy, "
                    "and the copy is returned for Plan() to adopt, or dropped on failure.")
    _sig = [("[[nodiscard]] stdx::Expected<void, JobFailure>", "// RETURNED: {} or {message, is_retryable}"),
            ("ExpandRetrieveJob(const GarageServices& services,", "// read-only: graph, collision table, costs, layout"),
            ("    PlanContext& ctx,", "// the copy ExpandJob made: CHANGED"),
            ("    const interfaces::msg::Guid& payload_id,", "// read-only"),
            ("    size_t job_index);", "// read-only copy")]
    sig = code_panel(d, 0, 0, W, [a.ljust(58) + b for a, b in _sig
], title="src/task_planning/job_expansion/job_expansion.cpp (file-local)", size=11.5)
    y0 = sig.y1 + 34
    # ---- left: read-only ----
    lw = 330
    with d.at(S_RO):
        ro = _panel(d, 0, y0, lw, "Read-only inputs", [
            ("services.layout", "bay prioritisation, inbound heading, retrieve floor, resource windows"),
            ("services.motion_graph", "pose -> graph vertex, retrieval headings"),
            ("payload_id, job_index", "the job's fields, by const& / by value"),
            ("ctx.initial_state", "copied, never changed"),
            ("ctx.FindKeepOutMask(id)", "const lookup in keep_out_masks; a missing footprint is a "
                                           "failure (it used to insert an empty filter)"),
        ], RO)
    # ---- centre: the function and its local scratch ----
    cx, cw = lw + 50, 330
    d.rect(cx, y0, cw, 228, rx=12, fill=T.card, stroke=T.fg2, sw=1.6)
    d.text(cx + cw / 2, y0 + 22, "ExpandRetrieveJob(...)", size=13.5, family="mono", weight=700, fill=T.fg,
           anchor="middle")
    d.text(cx + cw / 2, y0 + 42, "plus nested ExpandReparkTrayJob calls", size=11, fill=T.muted, anchor="middle")
    with d.at(S_LOC):
        d.rect(cx + 16, y0 + 62, cw - 32, 150, rx=8, fill=T.bg_deep, stroke=LOC, sw=1, dash="4 3")
        d.text(cx + 28, y0 + 80, "local scratch (gone at return)", size=11, weight=600, fill=LOC)
        for k, ln in enumerate(["working_state =", "  ComputeStateAfterPlannedEvents(ctx);",
                                "payload_opt, tray, bay_opt, command,", "payload_tray_dest ...",
                                "planned_bay.state = READY_TO_RETRIEVE;", "  // edits the local copy only"]):
            d.text(cx + 28, y0 + 102 + k * 17, ln, size=10.5, family="mono", fill=T.fg2 if k < 5 else T.faint)
    fb = BBox(cx, y0, cx + cw, y0 + 228)
    # ---- right: returned ----
    rx = cx + cw + 50
    rw = W - rx
    with d.at(S_RET):
        out = _panel(d, rx, y0, rw, "Returned", [
            ("{}", "success; ExpandJob returns the copy, Plan() adopts it and appends the job"),
            ("JobFailure{message, is_retryable}", "failure; ExpandJob drops the copy, and MakeFailedJob() copies "
                                                  "is_retryable into retain_job so Dispatch keeps the job (no bay "
                                                  "free, VECS busy)"),
        ], OUT, sub="the only output visible in the signature")
        connect(d, [(fb.x1, y0 + 60), (out.x0, y0 + 60)], kind="flow", color=OUT, size=9, sw=2)
    with d.at(S_RO):
        connect(d, [(ro.x1, y0 + 60), (fb.x0, y0 + 60)], kind="flow", color=RO, size=9, sw=2)
    # ---- bottom: mutated in place ----
    my = max(ro.y1, fb.y1, out.y1) + 56
    mh = 236
    with d.at(S_CTX):
        connect(d, [(fb.cx - 30, my), (fb.cx - 30, fb.y1)], kind="flow", color=MUT, size=9, sw=2)
        connect(d, [(fb.cx + 30, fb.y1), (fb.cx + 30, my)], kind="flow", color=MUT, size=9, sw=2)
        label_pill(d, fb.cx + 40, (fb.y1 + my) / 2, "read and written through ctx (the copy)", color=MUT, size=10.5,
                   anchor="start", bg=T.bg)
        d.rect(0, my, W, mh, rx=12, fill=T.tint(MUT, 0.06, T.bg), stroke=MUT, sw=1.6)
        d.text(14, my + 20, "Changed in place through ctx: the real output, not visible in the return type", size=12.5,
               weight=600, fill=MUT)
    hx = [14, 270, 560]
    for k_, (x, h) in enumerate(zip(hx, ["member of ctx", "before the call (first job)", "after the call"])):
        with d.at(S_AFT if k_ == 2 else S_CTX):
            d.text(x, my + 46, h, size=10.5, family="mono", weight=600, fill=T.muted)
    rows = [("ctx.event_dag", "{ }  (no events, no edges)",
             ["+4 events, all job_index 0:", "  e1 B21 TO_RETRIEVE   e2 T21 -> ?", "  e3 T17 -> B21        e4 B21 PROCESS_RETRIEVE",
              "+5 edges: e1->e2, e2->e3, e1->e3, e3->e4, e1->e4"]),
            ("ctx.last_event_by_entity", "{ }",
             ["{ B21 -> e4,  T21 -> e2,  T17 -> e3 }", "(read by ChainAfterLastEntityEvent in later jobs)"]),
            ("ctx.keep_out_masks", "one entry per footprint",
             ["unchanged: FindKeepOutMask() is const"])]
    yy = my + 68
    for name, before, after in rows:
        with d.at(S_CTX):
            d.text(hx[0], yy, name, size=11.5, family="mono", weight=700, fill=T.fg)
            d.text(hx[1], yy, before, size=11, family="mono", fill=T.muted)
        with d.at(S_AFT):
            for k, ln in enumerate(after):
                d.text(hx[2], yy + k * 17, ln, size=11, family="mono", fill=T.fg)
        yy += 17 * max(1, len(after)) + 10
    with d.at(S_CTX):
        d.text(14, my + mh - 16, "Not touched by job functions: ctx.scheduled_jobs (Plan() appends after success), "
                                 "ctx.first_event_by_tray (tray assignment), ctx.initial_state.", size=11, fill=T.fg2)
    # ---- external side effects + pure alternative ----
    ey = my + mh + 26
    with d.at(S_EXT):
        _panel(d, 0, ey, 420, "Requests outside the plan (sent by Plan(), not by job functions)", [
            ("INSERT expanded -> bay_to_insert_request_fn(bay_id)",
             "an async request to Dispatch (/central/transition_bay_to_insert), sent inside the expansion loop, "
             "even if a later stage fails the plan"),
            ("INSERT failed -> clean_garage_request_fn()", "an async Trigger request to Dispatch "
             "(/central/clean_garage); both are GarageRequestCallbacks"),
        ], EXT)
    with d.at(S_PURE):
        code_panel(d, 450, ey, W - 450, [
            "// ExpandJob(services, const PlanContext& current, job, fraction, logger)",
            "auto expanded_ctx = std::make_unique<PlanContext>(current);",
            "if(const auto expansion = ExpandJobInto(services, *expanded_ctx,",
            "       job, target_insert_ready_bay_fraction, logger); !expansion) {",
            "  return stdx::Unexpected(expansion.error());  // the copy is dropped",
            "}",
            "return expanded_ctx;                           // Plan() adopts it",
        ], title="ExpandJob: const plan in, expanded copy out (job_expansion.cpp)", size=10.5)
    frame(d, title="What ExpandRetrieveJob reads, changes and returns",
          subtitle="The return type only says whether the job worked. The events, the edges and the entity "
                   "bookkeeping are written into ExpandJob's copy of the PlanContext as the function runs, including "
                   "from nested job-function calls. The same pattern holds for every Expand<Type>Job.",
          badge_key="as-built",
          legend=[("box", RO, "read-only input"), ("box", MUT, "changed in place (through ctx)"),
                  ("box", OUT, "returned"), ("dashbox", LOC, "local copy, discarded"),
                  ("box", EXT, "leaves the process (sent by Plan())")])
    return d
