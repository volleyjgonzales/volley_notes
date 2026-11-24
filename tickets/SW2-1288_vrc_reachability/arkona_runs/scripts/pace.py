import datetime as dt, sys
def series(p, t0):
    out = []
    for l in open(p):
        parts = l.split()
        if len(parts) < 2 or not parts[1].startswith("inserts="): continue
        t = dt.datetime.strptime(parts[0], "%H:%M:%S"); out.append(((t - t0).seconds / 60, int(parts[1].split("=")[1])))
    return out
D = "/home/jon-gonzales/volley/artifacts/sw2_arkona_matrix/"
ref = series(D + "fill_ratio10/watch.log", dt.datetime.strptime("01:02:08", "%H:%M:%S"))
cur = series(D + "fill_ratio10_exits_clear/watch.log", dt.datetime.strptime("02:12:35", "%H:%M:%S"))
at = lambda s, m: max([n for t, n in s if t <= m] or [0])
now, n = cur[-1]
r = at(ref, now) if now <= ref[-1][0] else None
last_change = max(t for t, k in cur if k == n) if n else 0
first_at_n = min(t for t, k in cur if k == n)
flags = []
if r is not None and now >= 5 and n < 0.6 * r: flags.append("BEHIND")
if now - first_at_n >= 5: flags.append("NO-INSERT-5MIN")
print(f"{now:.1f} min: inserts {n} vs reference {r if r is not None else 'n/a (past reference end, ref stalled at 24)'} {' '.join(flags)}")
