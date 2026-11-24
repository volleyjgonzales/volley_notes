import json, sys, yaml
table = json.load(open(sys.argv[1]))["pose_pose_map"]
lay = yaml.load(open(sys.argv[2]), Loader=yaml.CSafeLoader)
req = yaml.load(open(sys.argv[3]), Loader=yaml.CSafeLoader)
N = {n["id"]: n for n in lay["nodes"]}
adj = {}
for e in lay["edges"]:
    adj.setdefault(e["src"], set()).add(e["dst"]); adj.setdefault(e["dst"], set()).add(e["src"])
trays = {t["pose"]["node_id"]: (t["id"], f'{t["pose"]["node_id"]}@{t["pose"]["heading"]}') for t in req["base_state"]["trays"]}
payload_ids = sorted({q for f in table.values() for k in f.values() for q in k if int(q) >= 4}, key=int)
print("payload ids in table:", payload_ids)
vrc1 = next(v for v in lay["vrcs"] if v["id"] == 1)
for stop in vrc1["nodes"][1:]:
    exits = [stop] + sorted(adj.get(stop, ()))
    second = sorted({m for x in exits[1:] for m in adj.get(x, ())} - set(exits))
    for q in payload_ids:
        hits = {}
        for node, (tid, key) in trays.items():
            blocked = {p["node_id"] for p in table.get("2", {}).get(key, {}).get(q, [])}
            hit = sorted(blocked & set(exits + second))
            if hit:
                hits[f"t{tid}@{node}"] = hit
        print(f"floor {N[stop]['floor']} stop {stop} exits {exits[1:]} next {second} payload {q}: blocked by {hits}")
