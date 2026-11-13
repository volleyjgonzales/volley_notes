import json, sys
s = json.load(open(sys.argv[1]))
out = ["agvs:"]
for a, (node, hd) in sorted(s["agvs"].items()):
    out += [f"- id: {a}", "  state: 4  # stopped", f"  pose: {{node_id: {node}, heading: {hd}}}"]
out.append("trays:")
for tid, t in sorted(s["trays"].items(), key=lambda kv: int(kv[0])):
    out += [f"- id: {tid}", f"  pose: {{node_id: {t['node']}, heading: {t['heading']}}}"]
    if t["payload"]:
        out.append(f"  payload_id: {t['payload']}")
names = {2: "ready to retrieve", 3: "ready to insert"}
out += ["bays:", "- id: 148", f"  state: {s['bay']}  # {names[s['bay']]}", "vertical_conveyors:"]
s["vrc"].setdefault("1", 0)
for v, floor in sorted(s["vrc"].items()):
    out += [f"- id: {v}", "  state: {value: 1}  # idle", f"  current_floor: {floor}", f"  requested_floor: {floor}"]
out.append("payloads:")
for tid, t in sorted(s["trays"].items(), key=lambda kv: int(kv[0])):
    if t["payload"]:
        d = s["dims"][t["payload"]]
        out += ["- payload:", f"    id: {t['payload']}", "    mass: 1000.0", f"    length_m: {d['length_m']}",
                f"    width_m: {d['width_m']}", "    height_m: 1.5", f"  tray_id: {tid}"]
        if s["recip"].get(t["payload"]):
            out.append("  reciprocal_to_tray: true")
open(sys.argv[2], "w").write("\n".join(out) + "\n")
