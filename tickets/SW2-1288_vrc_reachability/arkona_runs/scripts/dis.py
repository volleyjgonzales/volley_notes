import json, sys
T = json.load(open(sys.argv[1]))
for spot, exits in ((127, {135, 162, 164, 161, 163, 165, 166}), (227, {236, 263, 265, 262, 264, 266, 267})):
    for key in (f"{spot}@90", f"{spot}@-90"):
        poses = {p["node_id"] for p in T["pose_pose_map"].get("14", {}).get(key, {}).get("9", [])}
        edges = {(e[0]["node_id"], e[1]["node_id"]) for e in T["pose_edge_map"].get("14", {}).get(key, {}).get("9", [])}
        print(f"disabled {key} (largest payload): blocks exit poses {sorted(poses & exits)}, exit edges {sorted(e for e in edges if e[0] in exits and e[1] in exits)}")
