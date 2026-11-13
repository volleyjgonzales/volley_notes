import json, subprocess, sys, concurrent.futures as cf
from datetime import datetime
REPO = "VolleyAutomation/volley"
def gh(path):
    out = subprocess.run(["gh","api","--paginate",path], capture_output=True, text=True, timeout=300)
    if out.returncode: raise RuntimeError(out.stderr)
    # paginate concatenates JSON objects
    dec = json.JSONDecoder(); s = out.stdout; i = 0; objs = []
    while i < len(s):
        while i < len(s) and s[i].isspace(): i += 1
        if i >= len(s): break
        o, i = dec.raw_decode(s, i); objs.append(o)
    return objs
runs = []
QUERY, OUT = sys.argv[1], sys.argv[2]
for o in gh(f"repos/{REPO}/actions/workflows/ci.yml/runs?{QUERY}&per_page=100"):
    runs += o["workflow_runs"]
print("runs", len(runs), file=sys.stderr)
def ts(x): return datetime.fromisoformat(x.replace("Z","+00:00")) if x else None
def jobs_for(r):
    try:
        objs = gh(f"repos/{REPO}/actions/runs/{r['id']}/attempts/{r['run_attempt']}/jobs?per_page=100")
    except Exception as e:
        return [{"run_id": r["id"], "error": str(e)[:200]}]
    rows = []
    for o in objs:
        for j in o["jobs"]:
            if not j["name"].startswith("unit-tests / all"): continue
            step = next((s for s in j["steps"] if s["name"]=="colcon test"), None)
            d = lambda a,b: (ts(b)-ts(a)).total_seconds() if a and b else None
            rows.append(dict(run_id=r["id"], job_id=j["id"], event=r["event"], branch=r["head_branch"], sha=r["head_sha"], created=r["created_at"], attempt=r["run_attempt"],
                run_conclusion=r["conclusion"], job=j["name"].split(" / ")[-1], job_conclusion=j["conclusion"],
                runner=j.get("runner_name"), job_s=d(j["started_at"], j["completed_at"]),
                test_s=d(step["started_at"], step["completed_at"]) if step else None,
                test_conclusion=step["conclusion"] if step else None))
    return rows
out = []
with cf.ThreadPoolExecutor(8) as ex:
    for rows in ex.map(jobs_for, runs): out += rows
json.dump(out, open(OUT,"w"))
print("rows", len(out), file=sys.stderr)
