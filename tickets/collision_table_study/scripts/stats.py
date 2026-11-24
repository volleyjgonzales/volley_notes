import json, sys, time, os, resource
path = sys.argv[1]
t = time.time()
with open(path) as f:
    j = json.load(f)
print(f"file {os.path.basename(path)} size_MB {os.path.getsize(path)/1e6:.1f} py_json_load_s {time.time()-t:.1f}")
names = {0:'BAY',1:'LEGS',2:'TRAY',3:'AGV'}
tot_all = 0
poses=set(); edges=set()
for m in ("pose_pose_map","pose_edge_map","edge_pose_map","edge_edge_map"):
    mp = j[m]
    nkeys = 0; total = 0; nsets = 0; mx = 0
    per = {}
    for fr, fixed in mp.items():
        nkeys += len(fixed)
        for fk, q in fixed.items():
            (edges if fk.startswith('(') else poses).add(fk)
            for qr, lst in q.items():
                n = len(lst); total += n; nsets += 1; mx = max(mx, n)
                k = (int(fr), int(qr)); a = per.setdefault(k, [0,0]); a[0]+=1; a[1]+=n
    tot_all += total
    print(f"{m}: fixed_res {len(mp)} fixed_keys {nkeys} sets {nsets} entries {total} mean_set {total/max(nsets,1):.1f} max_set {mx}")
    top = sorted(per.items(), key=lambda kv:-kv[1][1])[:6]
    print("   top (fixed,queried): sets, entries:", [(k, v[0], v[1]) for k, v in top])
print(f"distinct fixed poses {len(poses)} distinct fixed edges {len(edges)} total_entries {tot_all} resources {sorted(int(k) for k in j['pose_pose_map'].keys())}")
# symmetry check on pose-pose
pp = j["pose_pose_map"]; asym = 0; checked = 0
for fr, fixed in pp.items():
    for fk, q in fixed.items():
        for qr, lst in q.items():
            for p in lst:
                checked += 1
                back = pp.get(qr, {}).get(f"{p['node_id']}@{p['heading']}", {}).get(fr, [])
                n, h = fk.split('@')
                if not any(b['node_id']==int(n) and b['heading']==int(h) for b in back): asym += 1
        if checked > 300000: break
print(f"pose-pose symmetry: checked {checked} asymmetric {asym}")
print(f"py_peak_rss_GB {resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1e6:.1f}")
