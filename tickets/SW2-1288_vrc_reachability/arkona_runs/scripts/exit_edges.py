import json, sys, yaml
t = json.load(open(sys.argv[1]))["pose_edge_map"]
req = yaml.load(open(sys.argv[2]), Loader=yaml.CSafeLoader)
trays = {t_["pose"]["node_id"]: f'{t_["pose"]["node_id"]}@{t_["pose"]["heading"]}' for t_ in req["base_state"]["trays"]}
exits = {1: {135, 162, 164, 161, 165}, 2: {236, 263, 265, 262, 266}}
pay = sys.argv[3]
for floor, nodes in exits.items():
    hits = {}
    for node, key in trays.items():
        for edge in t.get("2", {}).get(key, {}).get(pay, []):
            a, b = edge[0]["node_id"], edge[1]["node_id"]
            if a in nodes and b in nodes:
                hits.setdefault(node, set()).add((a, b))
    print(f"floor {floor}: parked trays whose footprint blocks payload {pay} edges between exit nodes:", {k: sorted(v) for k, v in hits.items()})
