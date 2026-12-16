"""fig_sim2: Pecos setups, site kinds and the simulation workflow (133-138).

Doc 10-simulation.html. Facts from sources/repomix-launcher.xml (launch/sim.launch.py, launcher/sim_nodes.py,
utils.py, bay_nodes.py, central_nodes.py, vecs_nodes.py, vrc_nodes.py, params/*), sources/repomix-scenario.xml
(scenario/exercise_sim_events.py, scenario/events/*.py, scenarios/*.yaml, batch_configs/*.yaml) and
sources/5675_pecos_combined.yaml. Checked against main at 067f83ae5 (2026-12-16).
"""
from __future__ import annotations

import re
from pathlib import Path

import yaml

from components import card, chip, connect, frame, label_pill
from facility import Map, NODES, STALL_L, STALL_W
from registry import figure
from svgkit import BBox, Doc, text_width, wrap
from theme import S, T

DOC = "10-simulation.html"
ROOT = Path(__file__).resolve().parents[2]
SIM, STACK, SCH, MACH, VIS = T.sky, T.violet, T.green, T.amber, T.teal


# --------------------------------------------------------------------------------------------------------------
# scenario files, read from the repomix snapshot (so the figures cannot drift from the files)
# --------------------------------------------------------------------------------------------------------------
def _scenarios() -> dict:
    raw = (ROOT / "sources" / "repomix-scenario.xml").read_text()
    out = {}
    for m in re.finditer(r'<file path="(scenarios|batch_configs)/([^"]+)\.yaml">\n(.*?)\n</file>', raw, re.S):
        out[m.group(2)] = yaml.safe_load(m.group(3))
    return out


SCEN = _scenarios()


def _box(d, x, y, w, title, sub, col, rows=(), h=None, dashed=False, title_size=13, row_size=11, mono_rows=True,
         kind=None, tag=None, title_col=None):
    h = h or (44 + 18 * len(rows) + (8 if rows else 0))
    d.rect(x, y, w, h, rx=10, fill=T.card, stroke=col, sw=1.6, dash="6 4" if dashed else None)
    tx = x + 12
    if kind:
        from icons import icon
        icon(d, kind, x + 20, y + 16, 18, col if col != T.fg2 else T.muted)
        tx = x + 36
    if tag:
        d.text(x + w - 10, y + 16, tag, size=10, fill=T.muted, anchor="end")
    d.text(tx, y + 18, title, size=title_size, family="mono", weight=700, fill=title_col or col)
    if sub:
        d.text(x + 12, y + 35, sub, size=10.5, fill=T.muted)
    yy = y + 56 if sub else y + 40
    for r in rows:
        d.text(x + 14, yy, r, size=row_size, family="mono" if mono_rows else "sans", fill=T.fg2)
        yy += 18
    return BBox(x, y, x + w, y + h)


# --------------------------------------------------------------------------------------------------------------
# --------------------------------------------------------------------------------------------------------------
# --------------------------------------------------------------------------------------------------------------
ENG_Y, QA_Y, ALL_Y = (6.7, 14.6), (15.2, 25.3), (6.7, 25.3)
X_RANGE = (20.0, 46.4)


def _occupancy(m: Map, scen: dict, *, agv_side=None):
    ic = scen["initial_conditions"]
    agv_at = {a["garage_pose"]["node_id"] for a in ic.get("agvs", [])}
    for t in ic.get("trays", []):
        nid = t["garage_pose"]["node_id"]
        m.tray(nid, f"T{t['id']}", payload="payload" in t, chip_pos="tr" if nid in agv_at else "bl")
    for a in ic.get("agvs", []):
        nid = a["garage_pose"]["node_id"]
        side = (agv_side or {}).get(a["id"], "below")
        m.agv(nid, f"AGV-{a['id']}", heading=a["garage_pose"]["heading"], label_side=side)


@figure("133_sim_pecos_setups", "The Pecos sandboxes and the combined layout", DOC)
def sim_pecos_setups():
    d = Doc("133_sim_pecos_setups", "The Pecos sandboxes and the combined layout",
            "Plan view of the Pecos test floor. 5675_pecos_sandbox_eng and 5675_pecos_sandbox_qa are separate "
            "layouts; 5675_pecos_combined is both. Each panel shows the occupancy of that layout's "
            "full_start_in_auto scenario file.")
    s = 21
    W = (X_RANGE[1] - X_RANGE[0]) * s
    panels = [
        ("5675_pecos_sandbox_eng", "5675_pecos_sandbox_eng_full_start_in_auto", 0, 40, ENG_Y,
         "bay B7, stalls P2 P3 P5 P6, charger C10"),
        ("5675_pecos_sandbox_qa", "5675_pecos_sandbox_qa_full_start_in_auto", 0, None, QA_Y,
         "bay B21, stalls P15-P24, chargers C14 C16"),
        ("5675_pecos_combined", "5675_pecos_combined_full_start_in_auto", W + 70, 40, ALL_Y,
         "both sections, joined by edge W8-W13"),
    ]
    y_left = 40
    for lay, scen, x, y, yr, note in panels:
        if y is None:
            y = y_left
        m = Map(d, x, y, s, X_RANGE, yr)
        m.base(labels=True, zones=(lay.endswith("combined")), axes=False)
        _occupancy(m, SCEN[scen])
        d.text(x, y - 26, f"layout {lay}", size=13, family="mono", weight=700, fill=T.fg)
        d.text(x, y - 9, note, size=11, fill=T.muted)
        h = (yr[1] - yr[0]) * s
        if x == 0:
            y_left = y + h + 86
        ic = SCEN[scen]["initial_conditions"]
        d.text(x, y + h + 18, f"{scen}.yaml: {len(ic['agvs'])} AGV, {len(ic['trays'])} trays with vehicles",
               size=11, family="mono", fill=T.fg2)
    # what the other start files change
    xr = W + 70
    yb = 40 + (ALL_Y[1] - ALL_Y[0]) * s + 44
    rows = [("empty_*", "the same trays without payloads (and, for combined, AGVs at W9 and P17)"),
            ("*_no_op", "same occupancy, events: [] - Dispatch is never started"),
            ("single_agv_start_in_manual", "AGV-1 alone at W13, no trays, Dispatch in manual mode (qa, combined)")]
    for i, (k, v) in enumerate(rows):
        d.text(xr, yb + i * 20, k, size=11, family="mono", weight=600, fill=SIM)
        d.text(xr + 196, yb + i * 20, v, size=11, fill=T.fg2)
    frame(d, title="The Pecos sandboxes and the combined layout",
          subtitle="Three of the six Pecos layout files: each sandbox alone, and both joined by the edge W8-W13. "
                   "The files share node ids and coordinates, so a scenario for one sandbox uses the same P, W and "
                   "B numbers as the combined layout. Not drawn: 5675_pecos_bench (part of the eng sandbox), "
                   "5675_pecos_showcase (a BLift zone on two floors) and 5675_pecos_all (combined + showcase).",
          badge_key="yaml+scenario",
          legend=[("box", T.sky, "stall (Parking)"), ("box", T.blue, "customer bay"), ("box", T.amber, "tray"),
                  ("box", T.pink, "vehicle on a tray"), ("box", T.green, "AGV (heading 90 = facing -x)")],
          footnote="An AGV and a tray on the same stall: the AGV is lowered under the tray (initial_lifted is "
                   "false unless lift_fraction is 1).")
    return d


# --------------------------------------------------------------------------------------------------------------
@figure("134_sim_site_archetypes", "Two kinds of site: a bay at grade, and a bay on a VRC", DOC)
def sim_site_archetypes():
    d = Doc("134_sim_site_archetypes", "Two kinds of site",
            "Side elevations, schematic. Left: a garage whose customer bay is a node of the parking floor (the "
            "Pecos sandboxes). Right: a BLift site, where the bay carriage is also a VRC stop that takes the "
            "tray between the motor court and the parking floor (38 Gramercy).")
    G = 260

    def floor_slab(x0, x1, y, label):
        d.rect(x0, y, x1 - x0, 10, fill=T.muted_bg, stroke=T.border, sw=1)
        d.text(x1 + 8, y + 9, label, size=11, family="mono", fill=T.muted)

    def car(x, y, w=86, h=26, col=T.pink):
        d.rect(x, y - h, w, h, rx=10, fill=T.tint(col, 0.25, T.bg), stroke=col, sw=1.4)
        d.circle(x + 18, y, 7, fill=T.bg, stroke=col, sw=1.4)
        d.circle(x + w - 18, y, 7, fill=T.bg, stroke=col, sw=1.4)

    def tray(x, y, w=110):
        d.rect(x, y - 7, w, 7, rx=2, fill=T.tint(T.amber, 0.35, T.bg), stroke=T.amber, sw=1.3)

    def agv(x, y, w=74):
        d.rect(x, y - 14, w, 14, rx=4, fill=T.tint(T.green, 0.3, T.bg), stroke=T.green, sw=1.4)

    # ---- A: bay at grade
    d.text(0, 0, "A · bay at grade (Pecos sandboxes and combined)", size=13.5, weight=600, fill=T.fg)
    floor_slab(0, 520, G, "floor 0")
    # bay
    d.rect(10, G - 120, 170, 120, fill=T.tint(T.teal, 0.08, T.bg), stroke=T.teal, sw=1.4, dash="6 4")
    d.text(18, G - 104, "bay B21", size=12, family="mono", weight=700, fill=T.blue)
    d.text(18, G - 88, "patron and garage doors", size=10.5, fill=T.muted)
    tray(25, G - 2)
    car(37, G - 9)
    # parking
    for i, xx in enumerate((250, 390)):
        tray(xx, G - 18)
        agv(xx + 18, G - 2) if i == 0 else None
        car(xx + 12, G - 25)
    d.text(250, G - 82, "stalls P19, P23: trays on stands; an AGV drives", size=10.5, fill=T.muted)
    d.text(250, G - 68, "under a tray, lifts it and carries it", size=10.5, fill=T.muted)
    d.line(182, G - 30, 240, G - 30, stroke=T.green, sw=1.6, dash="5 4")
    d.arrowhead((240, G - 30), (182, G - 30), kind="filled", color=T.green, size=9)
    rowsA = ["launcher: bay::StateMachineComponent per Bay node",
             "the patron drives on and off at the bay's own level", "no floors, no vrcs entries"]
    for i, r in enumerate(rowsA):
        d.text(0, G + 40 + i * 19, r, size=11.5, family="mono" if i == 0 else "sans", fill=T.fg2)
    # ---- B: BLift
    X = 640
    d.text(X, 0, "B · BLift: the bay is a VRC stop (38 Gramercy, 360 W Broadway, Pecos showcase)", size=13.5, weight=600,
           fill=T.fg)
    top, bot = G - 150, G
    floor_slab(X + 120, X + 520, top, "floor 1: motor court")
    floor_slab(X + 120, X + 520, bot, "floor 0: parking")
    # shaft
    d.rect(X, top - 70, 110, bot - top + 80, fill=T.tint(T.violet, 0.06, T.bg), stroke=T.violet, sw=1.4,
           dash="6 4")
    d.text(X + 8, top - 54, "VRC r1 shaft", size=11, family="mono", weight=600, fill=T.violet)
    # carriage at floor 1 (bay) with car, ghost at floor 0
    d.rect(X + 6, top - 4, 98, 6, fill=T.violet)
    tray(X + 6, top - 4, 98)
    car(X + 12, top - 11, w=80)
    d.text(X + 124, top - 44, "BLift node 26: the bay is the VRC carriage", size=11, family="mono", weight=700, fill=T.blue)
    d.text(X + 124, top - 28, "the patron drives onto the tray at floor 1", size=10.5, fill=T.muted)
    d.rect(X + 6, bot - 4, 98, 6, fill=T.tint(T.violet, 0.45, T.bg))
    d.line(X + 55, top + 10, X + 55, bot - 14, stroke=T.violet, sw=1.8, dash="5 4")
    d.arrowhead((X + 55, bot - 14), (X + 55, top + 10), kind="filled", color=T.violet, size=10)
    d.text(X + 122, (top + bot) / 2 + 4, "the carriage lowers the tray", size=10.5, fill=T.violet)
    # parking on floor 0
    for xx in (X + 210, X + 360):
        tray(xx, bot - 18)
        car(xx + 12, bot - 25)
    agv(X + 140, bot - 2)
    d.line(X + 118, bot - 30, X + 200, bot - 30, stroke=T.green, sw=1.6, dash="5 4")
    d.arrowhead((X + 200, bot - 30), (X + 118, bot - 30), kind="filled", color=T.green, size=9)
    rowsB = ["launcher: bay::BliftStateMachineComponent",
             "  bay.vrc_id = 1: the bay follows /vrc/r1/report",
             "  + /vrc/r<id>/manager (VRC state machine, mock hardware driver)",
             "params: bay.floor_spec = 38_gramercy_blift"]
    for i, r in enumerate(rowsB):
        d.text(X, G + 40 + i * 19, r, size=11.5, family="mono", fill=T.fg2)
    frame(d, title="Two kinds of site: a bay at grade, and a bay on a VRC",
          subtitle="The launcher chooses the bay state machine from the node type. A Bay node gets the standard "
                   "machine; a BLift node gets the BLift machine, which reads its VRC's report, and every vrcs entry "
                   "gets a VRC node. The scheduler, not the bay, commands the VRC.",
          badge_key="schematic",
          legend=[("box", T.blue, "bay"), ("box", T.violet, "VRC"), ("box", T.amber, "tray"),
                  ("box", T.pink, "vehicle"), ("box", T.green, "AGV")],
          footnote="38 Gramercy (params_38_gramercy.yaml): the BLift is node 26 and VRC 1 takes the vehicle from "
                   "floor 1 to floor 0. 550_w21st, not drawn, has a plain bay and a VRC that carries AGVs "
                   "between five floors.")
    return d


# --------------------------------------------------------------------------------------------------------------
# --------------------------------------------------------------------------------------------------------------
@figure("136_sim_two_runners", "Two ways to feed events: timed and sequential", DOC)
def sim_two_runners():
    d = Doc("136_sim_two_runners", "Two ways to feed events",
            "Timeline comparison: the Simulator fires a scenario file's events at their times; exercise_sim_events "
            "sends an events file one event at a time, each after the previous one is handled.")
    X0, PX = 210, 16.0       # x of t = 0, px per second (lane A)
    # lane A
    yA = 30
    d.text(0, yA, "A · scenario file", size=13.5, weight=600, fill=SIM)
    d.text(0, yA + 18, "events: in the scenario", size=11, fill=T.muted)
    d.text(0, yA + 34, "run by sim/sim_world (C++)", size=11, fill=T.muted)
    axis_y = yA + 80
    d.line(X0, axis_y, X0 + 52 * PX, axis_y, stroke=T.border, sw=1.4)
    for t in range(0, 51, 5):
        d.line(X0 + t * PX, axis_y, X0 + t * PX, axis_y + 6, stroke=T.border, sw=1)
        d.text(X0 + t * PX, axis_y + 19, f"{t}", size=10.5, family="mono", fill=T.muted, anchor="middle")
    d.text(X0 + 52 * PX + 8, axis_y + 4, "scenario time [s]", size=10.5, fill=T.muted)
    evA = [(0.5, "set_dispatch_mode 1 (auto)"), (0.5, "set_bay_readiness_ratio 1.0"), (1.0, "start_dispatch"),
           (5.0, "set_auto_planner on"), (40.0, "retrieve_request  (an example)")]
    rows = {0: 3, 1: 2, 2: 1, 3: 0, 4: 0}
    for i, (t, name) in enumerate(evA):
        x = X0 + t * PX
        yy = axis_y - 16 - rows[i] * 17
        d.line(x, axis_y - 5, x, yy + 5, stroke=T.tint(SIM, 0.6, T.bg), sw=1)
        d.text(x + 5, yy, f"{t:g} s  {name}", size=10.5, family="mono", fill=T.fg2)
    for t in sorted({t for t, _ in evA}):
        d.circle(X0 + t * PX, axis_y, 5, fill=SIM)
    d.text(0, yA + 50, "(<site>_empty_start_in_auto)", size=10.5, family="mono", fill=T.muted)
    d.text(X0, axis_y + 44, "Fires every event whose time has passed, on the 50 ms update; does not wait for "
                            "anything; clock starts when Dispatch is STOPPED and consistent.", size=11.5, fill=T.fg2)
    # lane B
    yB = axis_y + 100
    d.text(0, yB, "B · events file", size=13.5, weight=600, fill=SIM)
    d.text(0, yB + 18, "no layout, no initial state", size=11, fill=T.muted)
    d.text(0, yB + 34, "run by exercise_sim_events", size=11, fill=T.muted)
    d.text(0, yB + 50, "(Python, own process)", size=11, fill=T.muted)
    by = yB + 6
    blocks = [("wait", "wait for Dispatch\nRUNNING (600 s max)", 160, T.border),
              ("1", "retrieve_request\nwait_for_job_completion", 210, SIM),
              ("2", "retrieve_request\nwait_for_job_completion", 210, SIM),
              ("3", "patron_arrival\nwaits for a READY bay", 200, SIM),
              ("end", "jobs done -> CSV,\nSIGINT the stack", 150, T.border)]
    x = X0
    for k, text, w, col in blocks:
        h = 54
        d.rect(x, by, w - 10, h, rx=8, fill=T.tint(col, 0.12, T.bg), stroke=col, sw=1.4)
        lines = text.split("\n")
        d.text(x + 10, by + 20, lines[0], size=11, family="mono", weight=600, fill=col if col != T.border else T.fg2)
        if len(lines) > 1:
            d.text(x + 10, by + 38, lines[1], size=10.5, fill=T.muted)
        if k not in ("wait", "end"):
            chip(d, x + w - 14, by - 4, f"event {k}", col, anchor="end", size=10, fill=T.tint(col, 0.2, T.bg),
                 layer="labels")
        x += w
    d.text(X0, by + 80, "Starts the next event only when the previous one is handled: the service answered, its new "
                        "job appeared and, with wait_for_job_completion, that job is SUCCESS or ERROR.",
           size=11.5, fill=T.fg2)
    d.text(X0, by + 98, "Each event goes to /sim/enqueue_garage_event with time 0, so sim_world fires it on its "
                        "next update.", size=11.5, fill=T.fg2)
    frame(d, title="Two ways to feed events: timed and sequential",
          subtitle="A scenario file's events are fired by the Simulator at fixed times. An events file is fed one "
                   "event at a time by exercise_sim_events, which waits for each job and writes per-event metrics. "
                   "Batch configurations pair one scenario with one or more events files.",
          badge_key="as-built",
          legend=[("dot", SIM, "timed event (scenario file)"), ("box", SIM, "sequential event (events file)")])
    return d


# --------------------------------------------------------------------------------------------------------------
@figure("137_sim_scenario_families", "The per-site scenario family", DOC)
def sim_scenario_families():
    d = Doc("137_sim_scenario_families", "The per-site scenario family",
            "The start files and events files a site gets, and how they pair: an empty garage is filled, a "
            "full garage is drained; the single-AGV and no-op files are for driving by hand and for system tests.")
    # start files (left), events files (right), resulting state
    def start(x, y, name, rows, col=T.fg2):
        return _box(d, x, y, 340, name, None, col, rows, h=48 + 18 * len(rows), kind="file", tag="start file",
                    title_col=T.fg, title_size=12)

    def events(x, y, name, rows, col=T.fg2, dashed=False):
        return _box(d, x, y, 340, name, None, col, rows, h=48 + 18 * len(rows), dashed=dashed, kind="file",
                    tag="events file", title_col=T.fg if col == T.fg2 else col, title_size=12)

    s1 = start(0, 0, "<site>_empty_start_in_auto", ["trays without vehicles", "mode 1 (auto) at 0.5 s",
                                                   "bay_readiness_ratio 1.0", "auto planner on at 5 s"])
    e1 = events(420, 0, "<site>_events_fill_from_empty", ["patron_arrival x stalls", "wait_for_job_completion"])
    s2 = start(0, 150, "<site>_full_start_in_auto", ["trays with vehicles", "mode 1 (auto) at 0.5 s",
                                                    "bay_readiness_ratio 0.0", "auto planner on at 5 s"])
    e2 = events(420, 150, "<site>_events_drain_from_full", ["retrieve_request x vehicles",
                                                           "wait_for_job_completion"])
    s3 = start(0, 300, "<site>_single_agv_start_in_manual", ["AGV-1 only, no trays", "mode 2 (manual) at 0.5 s",
                                                            "no auto planner"])
    s4 = start(0, 440, "<site>_empty_no_op  /  _full_no_op", ["events: []", "Dispatch stays STOPPED"], col=T.fg2)
    for a, b, lab in ((s1, e1, "+"), (s2, e2, "+")):
        connect(d, [(a.x1, a.cy), (b.x0, a.cy)], kind="line", color=T.border, sw=1.4)
        d.circle((a.x1 + b.x0) / 2, a.cy, 11, fill=T.bg, stroke=T.border, sw=1.2)
        d.text((a.x1 + b.x0) / 2, a.cy + 1, lab, size=14, weight=600, fill=T.fg2, anchor="middle")
    # results
    rx = 820
    r1 = _box(d, rx, e1.y0, 260, "garage full", "every stall holds a vehicle", T.fg2, h=60)
    r2 = _box(d, rx, e2.y0, 260, "garage empty", "every vehicle retrieved", T.fg2, h=60)
    r3 = _box(d, rx, s3.y0, 260, "driven by hand", "manual mode; send actions yourself", T.fg2, h=60)
    r4 = _box(d, rx, s4.y0, 260, "start of a system test", "the test script sends the events", T.fg2, h=60)
    for a, b in ((e1, r1), (e2, r2)):
        connect(d, [(a.x1, a.y0 + 30), (b.x0, a.y0 + 30)], kind="assoc", color=T.border, sw=1.5)
    connect(d, [(s3.x1, s3.y0 + 30), (r3.x0, s3.y0 + 30)], kind="assoc", color=T.fg2, sw=1.4)
    connect(d, [(s4.x1, s4.y0 + 30), (r4.x0, s4.y0 + 30)], kind="assoc", color=T.fg2, sw=1.4)
    # fill <-> drain loop
    connect(d, [(r1.cx, r1.y1), (r1.cx, r2.y0)], kind="assoc", color=T.muted, sw=1.2, dash="4 4",
            label="same vehicles: drain undoes fill", label_at=(r1.cx, (r1.y1 + r2.y0) / 2))
    # batch note
    yb = r4.y1 + 30
    d.rect(0, yb, 1080, 58, rx=10, fill=T.card, stroke=T.border, sw=1.2, dash="6 4")
    d.text(14, yb + 22, "batch_configs/standardized_tests/pecos_sandbox_qa.yaml: scenario <site>_empty_start_in_auto, "
                        "events 3 x <site>_events_fill_and_drain", size=11.5, family="mono", fill=T.fg2)
    d.text(14, yb + 42, "Cloud runs read their events files from S3; *_events_fill_and_drain is not in the "
                        "repository's scenario folder.", size=11.5, fill=T.fg2)
    frame(d, title="The per-site scenario family",
          subtitle="Start files carry the layout, the initial state and timed set-up events; events files carry "
                   "the workload and are fed by exercise_sim_events. 38_gramercy, 175_e82nd, 275_sunrise_b, "
                   "360_w_broadway, 550_w21st and the Pecos eng, qa and combined layouts have a family; not every "
                   "site has every file.",
          badge_key="as-built",
          legend=[("icon:file", T.muted, "file in scenario/scenarios"), ("box", T.fg2, "file or resulting state"),
                  ("dashbox", T.border, "cloud batch configuration")])
    return d


# --------------------------------------------------------------------------------------------------------------
@figure("138_sim_workflow", "Running a simulation, end to end", DOC)
def sim_workflow():
    from icons import icon
    d = Doc("138_sim_workflow", "Running a simulation, end to end",
            "Seven steps from choosing a layout to comparing results, with the command or file for each.")
    N = T.fg2
    steps = [
        ("Choose the layout", "the map; Layout file tab", "file",
         ["ros2 run launcher layout_plotter \\", "  <layout> -o map.png [--show]", "-> a picture with every node id"]),
        ("Write or pick a scenario", "scenario/scenarios/*.yaml", "file",
         ["layout, AGVs and trays on node ids,", "set-up events, parameter overrides"]),
        ("Launch", "terminal 1; keeps running", "terminal",
         ["ros2 launch launcher sim.launch.py \\", "  scenario:=<file>.yaml", "  real_time_factor:=4"]),
        ("Drive it", "terminal 2; optional", "terminal",
         ["ros2 run scenario exercise_sim_events \\", "  -l <layout> -e <events name>",
          "or one event: section Recipes"]),
        ("Watch", "while it runs", "eye",
         ["RViz or Foxglove (vis:=true, default)", "ros2 topic echo /sim/report", "pause: real_time_factor 0"]),
        ("Collect", "after the run", "record",
         ["record_artifacts:=true -> mcap file of", "  every topic, ~/.ros/artifacts/<UTC>/sim",
          "exerciser: /tmp/sim_results/", "  events_summary.csv"]),
        ("Check", "Checking a scheduler change", "gear",
         ["system tests: launch_test <test>.py", "compare exerciser CSVs between builds",
          "bagplay.launch.py bagfile:=<dir>"]),
    ]
    W, H, gx = 330, 138, 26
    for i, (t, sub, ik, rows) in enumerate(steps):
        r, c = divmod(i, 3) if i < 6 else (2, 0)
        x, y = c * (W + gx), r * (H + 46)
        d.rect(x, y, W, H, rx=10, fill=T.card, stroke=T.border, sw=1.4)
        icon(d, ik, x + 22, y + 22, 22, N)
        d.text(x + 44, y + 21, f"{i + 1} · {t}", size=13.5, weight=600, fill=T.fg)
        d.text(x + 44, y + 39, sub, size=10.5, fill=T.muted)
        for k, row in enumerate(rows):
            d.text(x + 16, y + 64 + 18 * k, row, size=10.5, family="mono" if not row.startswith("->") else "sans",
                   fill=T.fg2)
        if i < 6:
            nr, nc = divmod(i + 1, 3) if i + 1 < 6 else (2, 0)
            nx, ny = nc * (W + gx), nr * (H + 46)
            if nr == r:
                connect(d, [(x + W, y + H / 2), (nx, ny + H / 2)], kind="flow", color=T.border, sw=1.5, size=8)
            else:
                connect(d, [(x + W / 2, y + H), (x + W / 2, y + H + 22), (nx + W / 2, y + H + 22), (nx + W / 2, ny)],
                        kind="flow", color=T.border, sw=1.5, size=8)
    x, y = 1 * (W + gx) + 20, 2 * (H + 46)
    notes = ["Steps 1-2 prepare files; nothing runs yet.",
             "Steps 3-5 run: the launch starts every node, and",
             "terminal 2 feeds work into the running simulation.",
             "Steps 6-7 use what the run left behind.",
             "A batch configuration repeats steps 3-4 for a list of",
             "events files in AWS Batch (sim_metrics/aws_batch_cli.py)."]
    for k, n in enumerate(notes):
        d.text(x, y + 20 + 18 * k, n, size=11, fill=T.muted)
    frame(d, title="Running a simulation, end to end",
          subtitle="Prepare the files, launch the stack in one terminal, optionally feed it work from a second, "
                   "watch, and keep the recording. The same steps serve exploration by hand and checking a change.",
          badge_key="as-built",
          legend=[("icon:file", N, "file to read or write"), ("icon:terminal", N, "command in a terminal"),
                  ("icon:eye", N, "watch"), ("icon:record", N, "recording"), ("icon:gear", N, "analysis")])
    return d
