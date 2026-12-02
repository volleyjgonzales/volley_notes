"""SW2-1324 figures for PR #1108's second to fourth commits, drawn with build_figure.py's layout kit.

Usage: python3 scripts/build_fix_figures.py
  -> figures/02_blift_lift.{svg,png}, 03_route_eviction.{svg,png}, 04_patron_arrival.{svg,png}

Inputs (working tree of ~/volley on jmg/SW2-1324/rebalance-bays-in-parallel; layout at origin/main):
  02  state a1_on_p170_bl148_ready_to_insert, recordings
      plan/move_job/AgvToFloorOneRidesBLiftOnlyWhenItsBayIsIdle.{ready_to_insert,ready_to_retrieve}.yaml
      (ready_to_retrieve is the route main also plans for ready to insert: main has no rule on the bay state)
  03  state car_in_b21_p15_p17_free_a1_on_charger_14, recording plan/insert_job/StallReachedPastAgvOnCharger.yaml;
      main's plan (P17 by the route through P15) from the sim error in 35t_2a and the test run without the fix
  04  schematic of scenario/events/patron_arrival_event.py and the sim-in-cloud 34t_1a run
"""
import importlib.util
import sys
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("bf", HERE / "build_figure.py")
bf = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bf)

from components import frame, label_pill, num_badge  # noqa: E402
from facility import Map  # noqa: E402
from svgkit import BBox, Doc  # noqa: E402
from theme import S, T  # noqa: E402

SCEN = bf.VOLLEY / "src/planner/scheduler/test/scenarios"
STATES = SCEN / "initial_states/5675_pecos_all"
C_FIX, C_MAIN, C_EMPTY = T.green, T.red, T.green


def recorded_agv_paths(path: Path) -> dict:
    """agv id -> list of (node path, carrying) legs; a VRC ride splits a path at the floor change."""
    nodes = yaml.safe_load(path.read_text())["output"]["response"]["schedule"]["nodes"]
    legs: dict = {}
    for n in nodes:
        if n["type"] != 1:
            continue
        c = n["agv_command"]
        src, dst = c["src"]["pose"]["node_id"], c["dst"]["pose"]["node_id"]
        carrying = bool(c["src"].get("lift")) and bool(c["dst"].get("lift"))
        agv = legs.setdefault(n["agv_id"], [])
        if agv and agv[-1][0][-1] == src and agv[-1][1] == carrying:
            if dst != src:
                agv[-1][0].append(dst)
        elif dst != src:
            agv.append(([src, dst], carrying))
    return legs


def title(d: Doc, m: Map, text: str, color) -> None:
    d.text(m.box.x0, m.box.y0 - 12, text, size=S.h, weight=600, fill=color, layer="labels")


def pill(m: Map, nid: int, text: str, color, *, dy=0) -> None:
    b = bf.footprint(m, nid, (bf.NODES[nid].window[0], bf.NODES[nid].window[1] + 0.9))
    label_pill(m.d, b.x0, b.y0 - 11 + dy, text, color=color, size=9, bg=T.bg_deep, border=color, anchor="start")


def end_arrow(m: Map, path: list, color) -> None:
    (x0, y0), (x1, y1) = m.P(path[-2]), m.P(path[-1])
    m.d.arrowhead((x1, y1), (x0 + 0.7 * (x1 - x0), y0 + 0.7 * (y1 - y0)), kind="filled", color=color, size=11,
                  layer="top")


# ---- 02: BLift ----

def fig_blift() -> Doc:
    d = Doc("02_blift_lift", "5675_pecos_all: an AGV rides BL148's lift only while its bay is idle",
            "A: main routes through BL148 while it is ready to insert. B, C: the fix routes through VRC 1.")
    scale, gap = 15, 70
    x_lim, y0_lim, y1_lim = (13.4, 46.4), (24.6, 46.0), (24.6, 41.0)
    pw = (x_lim[1] - x_lim[0]) * scale
    idle = recorded_agv_paths(SCEN / "plan/move_job/AgvToFloorOneRidesBLiftOnlyWhenItsBayIsIdle.ready_to_retrieve.yaml")[1]
    fix = recorded_agv_paths(SCEN / "plan/move_job/AgvToFloorOneRidesBLiftOnlyWhenItsBayIsIdle.ready_to_insert.yaml")[1]
    main0, main1 = idle[0][0], idle[1][0]
    fix0, fix1 = fix[0][0], fix[1][0]
    assert main0[-1] == 148 and main1[0] == 190 and fix0[-1] == 131 and fix1[0] == 184, (idle, fix)
    assert main1[-1] == fix1[-1] == 199

    def panel(col, floor, y_lim, text, color, lines):
        bf.use_floor(floor)
        m = Map(d, col * (pw + gap), 0, scale, x_lim, y_lim)
        d.uses_map = False
        bf.draw_base(m, show_w169=False)
        title(d, m, text, color)
        bf.paragraph(d, m.box.x0, m.box.y1 + 40, lines)
        return m

    m = panel(0, 0, y0_lim, "A. Main, floor 0: a1 rides BL148's lift", C_MAIN,
              ["MOVE_AGV a1 `P170->P199` (floor 1). BL148 is ready",
               "to insert: its door is open to the patron.",
               "The plan rides BL148 (VRC 2) because the planner",
               "has no rule on the bay state. The dispatcher moves",
               "a BLift's carriage only while its bay is ready to",
               "retrieve or holds a car, so it refuses VRC 2's",
               "command forever. No job fails; the sim fill",
               "with one AGV stalled at insert 30."])
    bf.draw_agv(m, 170, "a1", under_tray=False)
    bf.leg(m, main0, C_MAIN, dash="5 4")
    end_arrow(m, main0, C_MAIN)
    pill(m, 148, "ready to insert", T.amber)
    bf.x_mark(m, m.P(148))

    m = panel(1, 0, y0_lim, "B. Fix, floor 0: a1 takes VRC 1", C_FIX,
              ["While BL148 is not ready to retrieve and holds",
               "no car, its lift's floor changes and its stops on",
               "other floors are blocked: in the traversability",
               "mask for a bay that stays put, in SIPP for one that",
               "changes during the plan. a1 drives",
               "`P170->W149->W132` into VRC 1 (131).",
               "With BL148 ready to retrieve or holding a car,",
               "a1 rides BL148 as on main."])
    bf.draw_agv(m, 170, "a1", under_tray=False)
    bf.leg(m, fix0, C_FIX, dash="5 4")
    end_arrow(m, fix0, C_FIX)
    pill(m, 148, "ready to insert: lift blocked", T.amber)
    bf.blocked(m, 148)

    m = panel(2, 1, y1_lim, "C. Floor 1: both routes to P199", T.fg,
              ["Red: main's route from BL148's upper stop 190.",
               "Green: the fix's route from VRC 1's stop 184.",
               "190 is blocked with the lift while BL148 is not",
               "idle, so no plan leaves an AGV on it.",
               "BL148 also leaves an idle state only after the",
               "AGVs planned on its lift are off it, and refuses",
               "to while an AGV or tray stays there; the action",
               "graph keeps bay commands and lift accesses in order."])
    bf.leg(m, main1, C_MAIN, dash="5 4", offset=(0, -6))
    bf.leg(m, fix1, C_FIX, dash="5 4", offset=(0, 6))
    end_arrow(m, fix1, C_FIX)
    bf.blocked(m, 190)
    bf.use_floor(0)

    frame(d, title="SW2-1324, BLift BL148: the planner routed AGVs through the lift of a bay that was not idle",
          subtitle="BL148 is a bay and a vertical conveyor in one. The dispatcher refuses to move its carriage while "
                   "the bay is ready to insert or transitioning; the planner did not know, so a plan could wait "
                   "forever on a refused VRC command. This was already the case on main.",
          legend=[("box", bf.C_BLIFT, "BLift"), ("box", bf.C_LIFT, "VRC"), ("box", T.green, "AGV"),
                  ("dash", C_MAIN, "main's route"), ("dash", C_FIX, "the fix's route"),
                  ("dasharrow", T.fg2, "arrow: route continues on the other floor")],
          footnote="Floors 0 (top half) and 1 of 5675_pecos_all at origin/main, to scale. State and routes as in "
                   "MoveJob.AgvToFloorOneRidesBLiftOnlyWhenItsBayIsIdle: B and C are the recording for "
                   "ready_to_insert; A is the recording for ready_to_retrieve, the route main plans in every bay "
                   "state (test MoveJob.AgvToFloorOneAvoidsBLiftReadyToInsert on main f575320c1). Red X: in A the refused VRC command, "
                   "in B and C the blocked lift. W waypoint, P parking, BL BLift.")
    return d


# ---- 03: route eviction ----

def fig_route_eviction() -> Doc:
    d = Doc("03_route_eviction", "5675_pecos_all: a parked AGV on the only route to a stall",
            "A: main picks P17 past a1 on C14 and validation fails. B: the fix moves a1 first.")
    scale, gap = 15, 70
    x_lim, y_lim = (13.4, 46.4), (6.4, 25.6)
    pw = (x_lim[1] - x_lim[0]) * scale
    state = yaml.safe_load((STATES / "car_in_b21_p15_p17_free_a1_on_charger_14.yaml").read_text())
    trays = {t["pose"]["node_id"] for t in state["trays"]}
    agvs = {a["pose"]["node_id"]: a["id"] for a in state["agvs"]}
    assert agvs == {14: 1, 21: 2} and 15 not in trays and 17 not in trays, (agvs, trays)
    legs = recorded_agv_paths(SCEN / "plan/insert_job/StallReachedPastAgvOnCharger.yaml")
    (evict, _), = legs[1]
    (car, carrying), = legs[2]
    assert evict[0] == 14 and evict[-1] == 10 and car[0] == 21 and car[-1] == 15 and carrying, legs
    main_route = bf.shortest(21, 17)
    assert 15 in main_route, main_route

    def panel(col, text, color, lines, *, a1_at, car_at, vacated=()):
        m = Map(d, col * (pw + gap), 0, scale, x_lim, y_lim)
        d.uses_map = False
        bf.draw_base(m, show_w169=False)
        for nid in trays:
            if nid in bf.NODES and y_lim[0] < bf.NODES[nid].y < y_lim[1] and nid not in (21, car_at):
                bf.draw_tray(m, nid, None)
        for nid in vacated:
            bf.ghost_tray(m, nid)
        bf.draw_tray(m, car_at, "car", emphasis=True, payload=True, chip_pos="tr")
        bf.draw_agv(m, car_at, "", under_tray=True)
        bf.draw_agv(m, a1_at, "a1", under_tray=False)
        title(d, m, text, color)
        bf.paragraph(d, m.box.x0, m.box.y1 + 40, lines)
        return m

    m = panel(0, "A. Main: P17 is chosen past a1 on C14", C_MAIN,
              ["INSERT at B21: a2 under the car's tray; P15 and P17",
               "are free; a1 is parked on charger C14, under P15.",
               "Tray assignment ignores AGVs when it searches",
               "routes, and moves only AGVs on the stall itself.",
               "It skips P15 (a1 overlaps it) and picks P17,",
               "whose only way in is through P15.",
               "Validation sees a1: \"Cannot find path from 21@90",
               "to 17@-90\", and the insert is dropped."], a1_at=14, car_at=21)
    bf.leg(m, main_route, C_MAIN, dash="6 4")
    end_arrow(m, main_route, C_MAIN)
    bf.x_mark(m, (bf.footprint(m, 14, bf.AGV).x0 - 4, m.P(15)[1]))
    pill(m, 21, "vehicle inserted", bf.C_BAY)

    m = panel(1, "B. Fix: a1 leaves the route first", C_FIX,
              ["The chosen stall cannot be reached past parked",
               "AGVs, so those on the tray's route move to",
               "chargers off it first, and the stall is chosen",
               "again. Reachable plans are unchanged.",
               f"1  a1 `C14->C10`",
               f"2  a2 carries the car `B21->P15`",
               "The car parks on P15, now that a1 has left it."],
              a1_at=10, car_at=15, vacated=(21,))
    bf.leg(m, evict, C_EMPTY, dash="5 4", num=1, at=0.75, offset=(0, -6))
    bf.leg(m, car, bf.C_ROUTE, num=2, at=0.45, offset=(0, 6))

    frame(d, title="SW2-1324, a parked AGV on the only route to a stall: the insert was dropped",
          subtitle="Chargers sit under stalls. Tray assignment moved only AGVs parked on the destination, so a stall "
                   "behind a parked AGV failed validation. With one or two AGVs the fill's standby parks an AGV on "
                   "C14 and reaches this; production charging can too, so it was already the case on main.",
          legend=[("box", T.amber, "empty tray"), ("box", T.amber, "car's tray (bold)"), ("dashbox", T.amber, "vacated"),
                  ("box", T.green, "AGV (dashed: under a tray)"), ("box", bf.C_BAY, "bay"),
                  ("dash", C_MAIN, "main's tray route"), ("dash", C_EMPTY, "AGV travelling empty"),
                  ("route", bf.C_ROUTE, "AGV carrying the car (number: order)")],
          footnote="Bottom of floor 0 of 5675_pecos_all at origin/main, to scale. State and plan as in "
                   "InsertJob.StallReachedPastAgvOnCharger (state car_in_b21_p15_p17_free_a1_on_charger_14), taken "
                   "from the sim-in-cloud 35-tray two-AGV fill. A: main's route is the layout's shortest to P17; the "
                   "error is the sim's. B: the recorded plan. P parking, B bay, C charger.")
    return d


# ---- 04: patron arrival harness ----

def fig_patron_arrival() -> Doc:
    d = Doc("04_patron_arrival", "Sim harness: a patron seated in a bay that opened after the request",
            "Timeline of two bays and the patron_arrival event.")
    x0, w, lane_h, lanes_y = 150, 980, 46, 40
    t = lambda f: x0 + f * w
    lanes = [("BL148", bf.C_BLIFT), ("B21", bf.C_BAY)]
    # (lane, start, end, label, color)
    bars = [(0, 0.0, 1.0, 0.6, "ready to insert the whole time", T.amber),
            (1, 0.0, 0.40, 0.0, "transitioning to insert", T.faint),
            (1, 0.40, 0.55, 0.40, "ready to insert", T.amber),
            (1, 0.55, 1.0, 0.55, "left ready to insert: the patron's car is in", bf.C_BAY)]
    for i, (name, color) in enumerate(lanes):
        y = lanes_y + i * (lane_h + 18)
        d.text(x0 - 14, y + lane_h / 2, name, size=13, family="mono", weight=700, fill=color, anchor="end",
               baseline="middle")
    for lane, a, b, at, label, color in bars:
        y = lanes_y + lane * (lane_h + 18)
        d.rect(t(a), y, (b - a) * w, lane_h, rx=5, fill=T.tint(color, 0.18, T.bg), stroke=color, sw=1.4)
        d.text(t(at) + 10, y + lane_h / 2, label, size=12, fill=T.fg2, baseline="middle")
    bottom = lanes_y + 2 * (lane_h + 18)
    marks = [(0.30, "1", "The patron is requested while only BL148 is ready to insert; the event remembers BL148.", T.fg2),
             (0.40, "2", "B21 opens, under a second later.", bf.C_BAY),
             (0.55, "3", "The sim seats the patron in B21, the scheduler's INSERT job appears, and the car goes in.",
              T.green)]
    for i, (f, num, label, color) in enumerate(marks):
        d.line(t(f), lanes_y - 10, t(f), bottom + 4, stroke=color, sw=1.5, dash="4 3")
        num_badge(d, t(f), bottom + 16, num, color, r=10)
        num_badge(d, x0 + 10, bottom + 56 + i * 26, num, color, r=10)
        d.text(x0 + 28, bottom + 56 + i * 26, label, size=12.5, fill=T.fg2, baseline="middle")
    y = bottom + 150
    d.text(x0, y, "Main harness: the event is handled only when a bay it watched leaves ready to insert. BL148 never "
                  "does, so the run waits forever although the insert finished.", size=13, fill=C_MAIN)
    d.text(x0, y + 24, "Fix: the event is also handled once its INSERT job appears (3).", size=13, fill=C_FIX,
           weight=600)
    frame(d, title="SW2-1324, sim harness: a patron arrival never counted as handled",
          subtitle="exercise_sim_events sends a patron when a bay is ready to insert and remembers which bays were. "
                   "With the fix, bays open within a second of each other, and the sim can seat the patron in one "
                   "that opened just after the request.",
          legend=[], footnote="Schematic, not to scale: the sim-in-cloud 34-tray one-AGV fill, first patron. "
                              "scenario/scenario/events/patron_arrival_event.py; the same harness runs in sim-in-cloud.")
    return d


if __name__ == "__main__":
    out_dir = bf.TICKET / "figures"
    failed = False
    for doc in (fig_blift(), fig_route_eviction(), fig_patron_arrival()):
        out = out_dir / f"{doc.name}.svg"
        out.write_text(doc.render(interactive=False), encoding="utf-8")
        bf.export_png(out, doc.canvas.w, doc.canvas.h)
        overlaps = doc.text_overlaps()
        failed |= bool(overlaps)
        print(f"{out.name} and .png  {doc.canvas.w:.0f} x {doc.canvas.h:.0f}"
              + (f"  !! overlaps: {overlaps[:8]}" if overlaps else ""))
    sys.exit(1 if failed else 0)
