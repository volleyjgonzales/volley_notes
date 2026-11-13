"""Rebuild the Pecos Showcase garage state at a line of the Nov 10 drain log."""
import json, re, sys

ic_log, log, start, stop = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
ic = json.loads(next(l for l in open(ic_log) if l.startswith("IC="))[3:])
wrap = lambda h: ((h + 180) % 360) - 180 or (180 if h % 360 == 180 else 0)
trays = {t["id"]: {"node": t["garage_pose"]["node_id"], "heading": wrap(t["garage_pose"]["heading"]),
                   "payload": t.get("payload", {}).get("id")} for t in ic["trays"]}
dims = {t["payload"]["id"]: t["payload"] for t in ic["trays"] if "payload" in t}
recip, agv, carry, vrc, bay = {}, {}, {}, {v["id"]: v["initial_floor"] for v in ic["vrcs"]}, None
POSE = re.compile(r"AGV a(\d) pose changed: node (\d+)@(-?\d+) -> node (\d+)@(-?\d+)(?: \(carrying t(\d+)@(-?\d+)\))?")
ADD = re.compile(r"add payload (\S+) to tray (\d+) with reciprocal_to_tray = (\d)")
FIX = re.compile(r"correcting t(\d+) from node (\d+) to node (\d+)")
VRC = re.compile(r"\[vrc\.r(\d)\.manager\]: Moved to floor '(\d)'")
BAY = re.compile(r"Bay 148 has changed state from \d+ to (\d+)")
for ln, line in enumerate(open(log, errors="replace"), 1):
    if ln < start:
        continue
    if ln >= stop:
        break
    if m := ADD.search(line):
        recip[m[1]] = m[3] == "1"
        assert trays[int(m[2])]["payload"] == m[1], line
    elif m := POSE.search(line):
        a, node, hd, tray = int(m[1]), int(m[4]), int(m[5]), m[6] and int(m[6])
        prev = carry.get(a)
        if prev and tray != prev:
            trays[prev]["node"] = agv[a][0]
        agv[a], carry[a] = (node, hd), tray
        if tray:
            trays[tray].update(node=node, heading=int(m[7]))
    elif m := FIX.search(line):
        trays[int(m[1])]["node"] = int(m[3])
    elif m := VRC.search(line):
        vrc[int(m[1])] = int(m[2])
    elif m := BAY.search(line):
        bay = int(m[1])
    elif "remove payload from bay b148" in line:
        on_bay = [t for t in trays.values() if t["node"] in (148, 190) and t["payload"]]
        assert len(on_bay) == 1, (ln, on_bay)
        on_bay[0]["payload"] = None
print("agvs", agv, "last carried", carry)
print("bay 148 state", bay, "vrc floors", vrc)
for tid, t in sorted(trays.items()):
    print(f"t{tid} node {t['node']}@{t['heading']} payload {t['payload'] and t['payload'][-2:]} recip {recip.get(t['payload'])}")
json.dump({"agvs": agv, "trays": trays, "recip": recip, "dims": dims, "vrc": vrc, "bay": bay}, open(sys.argv[5], "w"))
