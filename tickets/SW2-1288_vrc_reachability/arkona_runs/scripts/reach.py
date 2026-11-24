import json, sys, yaml
from collections import deque
T = json.load(open(sys.argv[1])); lay = yaml.load(open(sys.argv[2]), Loader=yaml.CSafeLoader)
req = yaml.load(open(sys.argv[3]), Loader=yaml.CSafeLoader); pay = sys.argv[4]; root = int(sys.argv[5])
N = {n["id"]: n for n in lay["nodes"]}
blocked_nodes, blocked_edges = set(), set()
for tr in req["base_state"]["trays"]:
    if tr["id"] == root: continue
    key = f'{tr["pose"]["node_id"]}@{tr["pose"]["heading"]}'
    for fixed in ("1", "2"):
        blocked_nodes |= {p["node_id"] for p in T["pose_pose_map"].get(fixed, {}).get(key, {}).get(pay, [])}
        blocked_edges |= {(e[0]["node_id"], e[1]["node_id"]) for e in T["pose_edge_map"].get(fixed, {}).get(key, {}).get(pay, [])}
adj = {}
for e in lay["edges"]:
    adj.setdefault(e["src"], set()).add(e["dst"]); adj.setdefault(e["dst"], set()).add(e["src"])
for start in (135, 236):
    seen, q = {start}, deque([start])
    while q:
        u = q.popleft()
        for v in adj.get(u, ()):
            if v in seen or v in blocked_nodes or (u, v) in blocked_edges or N[v]["floor"] != N[start]["floor"]: continue
            seen.add(v); q.append(v)
    kinds = {}
    for v in seen: kinds.setdefault(N[v]["type"], []).append(v)
    print(f"payload {pay} from stop {start} (floor {N[start]['floor']}): reachable {len(seen)} nodes", {k: sorted(v) for k, v in kinds.items()})
