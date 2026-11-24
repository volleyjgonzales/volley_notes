import json, sys
t = json.load(open(sys.argv[1]))
ppm = t["pose_pose_map"]
names = {"0": "BAY_ODP", "1": "TRAY_LEGS", "2": "TRAY", "3": "AGV"}
stops = {"1": [135, 236, 336, 410, 511], "2": [136, 237, 337, 411, 512]}
for bl in ("1", "2"):
    for fixed in ("0", "1", "2", "3"):
        for key, by_res in ppm.get(fixed, {}).items():
            if key.split("@")[0] != bl:
                continue
            hits = {p["node_id"] for p in by_res.get("3", [])}
            print(f"BL{bl} {names[fixed]:9} at {key:6} blocks AGV at stops: {sorted(hits & set(stops[bl]))}")
