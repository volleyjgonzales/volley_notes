import json, sys
t = json.load(open(sys.argv[1]))["pose_pose_map"]
largest = max((k for f in t.values() for p in f.values() for k in p), key=int)
print("largest payload id:", largest)
excluded = {1: [135, 162, 164], 2: [236, 263, 265]}
cands = {1: [161, 163, 165, 166], 2: [262, 264, 266, 267]}
for floor in (1, 2):
    for q in ("4", "9", largest):
        hit = set()
        for node in excluded[floor]:
            for key, by_q in t.get(largest, {}).items():
                if key.split("@")[0] == str(node):
                    hit |= {p["node_id"] for p in by_q.get(q, [])}
        print(f"floor {floor}, tray payload {q}: cross-aisle waypoints barred by the exclusion: {sorted(hit & set(cands[floor]))} of {cands[floor]}")
