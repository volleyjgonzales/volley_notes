import json, re, subprocess, sys, os, concurrent.futures as cf
REPO="VolleyAutomation/volley"
jobs_file, outname, names = sys.argv[1], sys.argv[2], sys.argv[3].split(",")
rows=[r for r in json.load(open(jobs_file)) if r.get("job") in names and r.get("job_id")]
OK=re.compile(r"Z (\d+): \[ +OK +\] (\S+) \((\d+) ms\)")
FAIL=re.compile(r"Z (\d+): \[ +FAILED +\] (\S+) \((\d+) ms\)")
BIN=re.compile(r"Test +#(\d+): (\S+) \.+\s*(\*{0,3}\w[\w ]*?)\s+([\d.]+) sec")
def fetch(r):
    p=f"logs/{r['job_id']}.log"
    if not os.path.exists(p) or os.path.getsize(p)==0:
        o=subprocess.run(["gh","api",f"repos/{REPO}/actions/jobs/{r['job_id']}/logs"],capture_output=True,timeout=300)
        if o.returncode: return dict(r, log="missing")
        open(p,"wb").write(o.stdout)
    txt=open(p,errors="replace").read()
    num2bin={}; bins={}
    for m in BIN.finditer(txt):
        num2bin[m.group(1)]=m.group(2); bins[m.group(2)]=dict(status=m.group(3).strip(), sec=float(m.group(4)))
    tests=[]
    for rx,st in ((OK,"ok"),(FAIL,"failed")):
        for m in rx.finditer(txt):
            tests.append(dict(bin=num2bin.get(m.group(1),m.group(1)), test=m.group(2), ms=int(m.group(3)), status=st))
    return dict(r, log="ok", bins=bins, tests=tests)
with cf.ThreadPoolExecutor(8) as ex: out=list(ex.map(fetch, rows))
json.dump(out, open(outname,"w"))
print(names, len(out), "logs ok:", sum(o["log"]=="ok" for o in out), file=sys.stderr)
