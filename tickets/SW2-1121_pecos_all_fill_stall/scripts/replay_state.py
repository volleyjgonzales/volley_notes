"""Replay a 5675_pecos_all fill run's garage state from its launch_test log, up to a marker.

Usage: python3 -I scripts/replay_state.py <launch.log> <fill_5675_pecos_all.yaml> [--stop "<marker>"] [--yaml OUT]

Starts from the generated fill scenario (trays on the node with their id, the AGVs' start poses). Each
garage_tracker "AGV aN pose changed: ... -> node X@h (carrying tT@h')" line moves the AGV, and the tray it
carries. VRC floors follow "VrcStateChanged completed action ... requested_floor=F". "Received request to place payload P in bay bN" puts P on the tray standing on node N. Bay states are
each bay state machine's last ready_to_insert / ready_to_retrieve / awaiting_insert_job (vehicle inserted). Stops before the first line that contains
--stop (default: the first failed REBALANCE_GARAGE plan). Prints AGVs, trays (empty or with a payload) and bays;
--yaml writes a scheduler initial state (test/scenarios/initial_states format).
"""
import argparse
import json
import re

ANSI = re.compile(r"\x1b\[[0-9;]*m")
POSE = re.compile(r"AGV a(\d+) pose changed: node (\d+)@(-?\d+) -> node (\d+)@(-?\d+)(?: \(carrying t(\d+)@(-?\d+)\))?")
PLACE = re.compile(r"Received request to place payload (\S+) in bay b(\d+)")
BAY = re.compile(r"\[bay\.b(\d+)\.bay_state_machine\].*-> '(ready_to_insert|ready_to_retrieve|awaiting_insert_job)'$")
VRC = re.compile(r"VrcStateChanged completed action for vrc(\d+): .*requested_floor=(\d+)\)")
BAY_STATE = {"ready_to_retrieve": (2, "ready to retrieve"), "ready_to_insert": (3, "ready to insert"),
             "awaiting_insert_job": (9, "vehicle inserted")}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("log")
    ap.add_argument("scenario")
    ap.add_argument("--stop", default="Failed to plan REBALANCE_GARAGE")
    ap.add_argument("--stop-line", type=int, default=None, help="stop before this 1-based log line instead")
    ap.add_argument("--yaml", default=None)
    args = ap.parse_args()

    scenario = json.load(open(args.scenario))
    init = scenario["initial_conditions"]
    trays = {t["id"]: [t["garage_pose"]["node_id"], t["garage_pose"]["heading"], None] for t in init["trays"]}
    agvs = {a["id"]: [a["garage_pose"]["node_id"], a["garage_pose"]["heading"]] for a in init["agvs"]}
    sizes = {e["payload_id"]: (e["length_m"], e["width_m"]) for e in scenario["events"] if e["type"] == "patron_arrival"}
    bays = {}
    vrc_floors = {1: 0, 2: 0} | {v["id"]: v["initial_floor"] for v in init.get("vrcs", [])}  # pecos_all: VRC 1, 2
    stop_line = None
    with open(args.log, errors="replace") as f:
        for n, raw in enumerate(f, 1):
            line = ANSI.sub("", raw.rstrip("\n"))
            if (args.stop_line is not None and n >= args.stop_line) or (args.stop_line is None and args.stop in line):
                stop_line = n
                break
            if m := POSE.search(line):
                agv, node, heading, tray = int(m[1]), int(m[4]), int(m[5]), m[6]
                agvs[agv] = [node, heading]
                if tray:
                    trays[int(tray)][:2] = [node, int(m[7])]
            elif m := PLACE.search(line):
                on_bay = [t for t, (node, _, _) in trays.items() if node == int(m[2])]
                assert len(on_bay) == 1, (n, line, on_bay)
                trays[on_bay[0]][2] = m[1]
            elif m := VRC.search(line):
                vrc_floors[int(m[1])] = int(m[2])
            elif m := BAY.search(line):
                bays[int(m[1])] = m[2]

    print(f"stopped at line {stop_line}: " + (f"--stop-line" if args.stop_line else repr(args.stop)))
    print("AGVs:", ", ".join(f"a{a} {node}@{h}" for a, (node, h) in sorted(agvs.items())))
    print("VRC floors:", ", ".join(f"r{v} {f}" for v, f in sorted(vrc_floors.items())))
    print("bays:", ", ".join(f"b{b} {s}" for b, s in sorted(bays.items())))
    loaded = sum(1 for *_, p in trays.values() if p)
    print(f"trays: {len(trays)}, with payload {loaded}, empty {len(trays) - loaded}")
    for tid, (node, h, p) in sorted(trays.items(), key=lambda kv: kv[1][0]):
        print(f"  node {node:>3}: t{tid}@{h}" + (f"  payload {p[-2:]}" if p else "  EMPTY"))

    if args.yaml:
        out = ["agvs:"]
        for a, (node, h) in sorted(agvs.items()):
            out += [f"- id: {a}", "  state: 4  # stopped", f"  pose: {{node_id: {node}, heading: {h}}}"]
        out.append("trays:")
        for tid, (node, h, p) in sorted(trays.items()):
            out += [f"- id: {tid}", f"  pose: {{node_id: {node}, heading: {h}}}"] + ([f"  payload_id: {p}"] if p else [])
        out.append("bays:")
        for b, s in sorted(bays.items()):
            code, name = BAY_STATE[s]
            out += [f"- id: {b}", f"  state: {code}  # {name}"]
        out.append("vertical_conveyors:")
        for v, f in sorted(vrc_floors.items()):
            out += [f"- id: {v}", "  state: {value: 1}  # idle", f"  current_floor: {f}", f"  requested_floor: {f}"]
        out.append("payloads:")
        for tid, (_, _, p) in sorted(trays.items()):
            if p:
                length, width = sizes[p]
                out += ["- payload:", f"    id: {p}", "    mass: 1000.0", f"    length_m: {length}",
                        f"    width_m: {width}", "    height_m: 1.5", f"  tray_id: {tid}"]
        open(args.yaml, "w").write("\n".join(out) + "\n")
        print(f"wrote {args.yaml}")


if __name__ == "__main__":
    main()
