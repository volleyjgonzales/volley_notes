"""Check every layout and state fact that the SW2-1284 figures draw or state against the YAML files.

Usage: python3 -I scripts/check_figure_facts.py
Reads the fill's AS_RUN layout and BLift floor spec, the current (drain) layout, the plan requests in repro/, and the
logged routes in repro/replay_2b and repro/replay_proto. Prints one line per check and exits non-zero on a mismatch.
"""
import re
import sys
from pathlib import Path

import yaml

TICKET = Path(__file__).resolve().parent.parent
REPRO = Path.home() / "Downloads" / "SW2-1284_repro"
FILL_LAYOUT = REPRO / "fill_full_123_trays" / "203_arkona_court_AS_RUN.yaml"
DRAIN_LAYOUT = REPRO / "install_files" / "203_arkona_court.yaml"
FLOOR_SPEC = REPRO / "fill_full_123_trays" / "203_arkona_court_blift.yaml"
failures = []


def check(name, ok, detail=""):
    print(f"{'OK  ' if ok else 'FAIL'} {name}{': ' + detail if detail else ''}")
    if not ok:
        failures.append(name)


def load(path):
    return yaml.load(path.read_text(), Loader=yaml.CSafeLoader)


for label, path in (("fill AS_RUN", FILL_LAYOUT), ("drain current", DRAIN_LAYOUT)):
    lay = load(path)
    nodes = {n["id"]: n for n in lay["nodes"]}
    floor0 = sorted(i for i, n in nodes.items() if n["floor"] == 0)
    check(f"{label}: floor 0 holds only BLifts 1 and 2", floor0 == [1, 2] and all(nodes[i]["type"] == "BLift" for i in floor0),
          str(floor0))
    edges0 = [e for e in lay["edges"] if nodes[e["src"]]["floor"] == 0 or nodes[e["dst"]]["floor"] == 0]
    check(f"{label}: no AGV edges on floor 0", not edges0, f"{len(edges0)} edges")
    vrcs = {v["id"]: v for v in lay["vrcs"]}
    check(f"{label}: VRC 1 = 1, 135, 236, 336, 410, 511", vrcs[1]["nodes"] == [1, 135, 236, 336, 410, 511], str(vrcs[1]["nodes"]))
    check(f"{label}: VRC 2 = 2, 136, 237, 337, 411, 512", vrcs[2]["nodes"] == [2, 136, 237, 337, 411, 512], str(vrcs[2]["nodes"]))
    check(f"{label}: VRC roots are the BLifts", vrcs[1]["root_node"] == 1 and vrcs[2]["root_node"] == 2)
    check(f"{label}: only two VRCs", sorted(vrcs) == [1, 2])
    for vid, v in vrcs.items():
        xy = {(nodes[i]["x"], nodes[i]["y"]) for i in v["nodes"]}
        floors = [nodes[i]["floor"] for i in v["nodes"]]
        check(f"{label}: VRC {vid} stops share one x, y", len(xy) == 1, str(xy))
        check(f"{label}: VRC {vid} stops on floors 0-5 in order", floors == [0, 1, 2, 3, 4, 5], str(floors))
    gap = abs(nodes[1]["y"] - nodes[2]["y"])
    check(f"{label}: BLifts 3.99 m apart in y, same x", round(gap, 2) == 3.99 and nodes[1]["x"] == nodes[2]["x"], f"{gap:.4f}")
    check(f"{label}: BLifts insert floor 0, system floors 1-5",
          all(nodes[i]["insert_floor"] == 0 and nodes[i]["system_floors"] == [1, 2, 3, 4, 5] for i in (1, 2)))
    check(f"{label}: floors 0-5", [f["id"] for f in lay["floors"]] == [0, 1, 2, 3, 4, 5])

spec = load(FLOOR_SPEC)
floor0 = next(f for f in spec["floors"] if f["floor_number"] == 0)
check("floor spec: floor 0 insert only, patron door", floor0["insert"] and not floor0["retrieve"] and floor0["patron_doors"])
check("floor spec: floors 1-5 retrieve, system door",
      all(f["retrieve"] and f["system_doors"] and not f["insert"] for f in spec["floors"] if f["floor_number"] > 0))

fill_nodes = {n["id"]: n for n in load(FILL_LAYOUT)["nodes"]}
req = load(TICKET / "repro" / "fill" / "plan_0028_request.yaml")
st = req["base_state"]
trays = {t["pose"]["node_id"]: (t["id"], any(t["payload_id"]["bytes"])) for t in st["trays"]}
agvs = {a["id"]: a for a in st["agvs"]}
bays = {b["id"]: b["state"] for b in st["bays"]}
check("#28: one INSERT job for b1", [(j["type_name"], j["bay_id"]) for j in req["pending_jobs"]] == [("INSERT", 1)])
check("#28: BL1 holds tray-408 with a payload", trays.get(1) == (408, True), str(trays.get(1)))
check("#28: BL2 holds empty tray-133", trays.get(2) == (133, False), str(trays.get(2)))
check("#28: agv-3 in BL1, agv-2 in BL2, lifts down",
      agvs[3]["pose"]["node_id"] == 1 and agvs[2]["pose"]["node_id"] == 2 and agvs[3]["tray_id"] == 0 and agvs[2]["tray_id"] == 0)
check("#28: b1 vehicle inserted (9), b2 ready to insert (3)", bays == {1: 9, 2: 3}, str(bays))
check("#28: both VRC platforms at floor 0", all(v["current_floor"] == 0 for v in st["vrcs"]), str([v["current_floor"] for v in st["vrcs"]]))
floors = {a["id"]: fill_nodes[a["pose"]["node_id"]]["floor"] for a in st["agvs"]}
check("#28: no AGV on floor 2; a1 fl 4, a4 fl 3, a5 fl 5", floors == {1: 4, 2: 0, 3: 0, 4: 3, 5: 5}, str(floors))
for nid, (tid, payload) in sorted(trays.items()):
    if nid in (231, 232, 233, 230, 234):
        print(f"     floor-2 tray drawn: P{nid} tray-{tid} {'payload' if payload else 'empty'}")
check("#28: P235 and W258 are free", 235 not in trays and 258 not in trays)

edges = {(e["src"], e["dst"]) for e in load(FILL_LAYOUT)["edges"]}
edges |= {(b, a) for a, b in edges}
OPEN = re.compile(r"SW2-1284 open-space t(\d+) .*?-> (\d+)@-?\d+: (.*)$")
POSE = re.compile(r"(\d+)@(-?\d+)\[")


def floor2_path(log, marker, index):
    lines = (TICKET / "repro" / log / "fill" / "scheduler_node.log").read_text(errors="replace").splitlines()
    start = next(i for i, l in enumerate(lines) if marker in l)
    found = [m for l in lines[start:] if (m := OPEN.search(l))][index]
    nodes = [int(p) for p, _ in POSE.findall(found[3])]
    path = [n for n in nodes if fill_nodes[n]["floor"] == 2]
    return [n for i, n in enumerate(path) if i == 0 or n != path[i - 1]]


for name, (log, marker, index, expected) in {
    "main: tray-131 escape 231 > 261 > 262 > 264 > 237": ("replay_2b", "open-space t408 (cid 5) immobile=0 -> 235", 3, [231, 261, 262, 264, 237]),
    "fix: tray-131 231 > 261 > 260 > 259 > 258": ("replay_proto", "open-space t408 (cid 5) immobile=1 -> 235", 2, [231, 261, 260, 259, 258]),
    "fix: tray-408 236 > 263 > 262 > 261 > 231": ("replay_proto", "open-space t408 (cid 5) immobile=1 -> 235", 3, [236, 263, 262, 261, 231]),
}.items():
    path = floor2_path(log, marker, index)
    check(f"route {name}", path == expected, str(path))
    check(f"route {name}: every step is a layout edge", all((a, b) in edges for a, b in zip(path, path[1:])))

print(f"\n{len(failures)} failure(s)" + (": " + "; ".join(failures) if failures else ""))
sys.exit(1 if failures else 0)
