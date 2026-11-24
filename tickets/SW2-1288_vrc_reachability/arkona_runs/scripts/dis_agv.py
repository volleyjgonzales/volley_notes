import json, sys
T = json.load(open(sys.argv[1]))
area = {127: {135, 162, 164}, 227: {236, 263, 265}, 327: {336, 363, 365}, 408: {410, 417, 419}, 409: {410, 417, 419}, 508: {511, 518, 520}, 509: {511, 518, 520}}
for spot, nodes in area.items():
    for key in (f"{spot}@90", f"{spot}@-90"):
        poses = {p["node_id"] for p in T["pose_pose_map"].get("14", {}).get(key, {}).get("3", [])}
        edges = {(e[0]["node_id"], e[1]["node_id"]) for e in T["pose_edge_map"].get("14", {}).get(key, {}).get("3", [])}
        hit_p = sorted(poses & nodes); hit_e = sorted(e for e in edges if e[0] in nodes or e[1] in nodes)
        if hit_p or hit_e: print(f"disabled {key}: blocks AGV at {hit_p}, AGV edges {hit_e}")
print("done")
